/*
  Mi Granja — Sensores del galpón (ESP32)
  =========================================
  - 2 sondas DS18B20: "Redondel" (círculo de crianza) y "Galpón".
  - Pantalla OLED 128x64 (SSD1306, I2C): temperaturas, día del lote y rango ideal.
  - Buzzer + LED rojo: alarma si la temperatura se sale del rango de la guía.
  - LED verde: todo bien.
  - Relé: calefacción o ventilador automático (opcional, se elige desde la app).
  - Botón BOOT de la placa: silencia la alarma 30 minutos.
  - WiFi propio "MiGranja-Sensores": la app de Android se conecta y descarga
    las lecturas guardadas (una cada 10 minutos, hasta 7 días).

  Conexiones: ver docs/sensores.md
  Librerías (Arduino IDE → Herramientas → Administrar bibliotecas):
    OneWire, DallasTemperature, Adafruit SSD1306, Adafruit GFX Library, ArduinoJson (v7)
  Placa: "ESP32 Dev Module" (paquete esp32 de Espressif).
*/

#include <WiFi.h>
#include <WebServer.h>
#include <Preferences.h>
#include <Wire.h>
#include <OneWire.h>
#include <DallasTemperature.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>
#include <ArduinoJson.h>

// ============================ AJUSTES ============================
// Red WiFi propia del equipo (la app se conecta a esta red).
const char* RED_PROPIA = "MiGranja-Sensores";
const char* CLAVE_PROPIA = "pollos1234";  // mínimo 8 caracteres

// Red WiFi de la granja (opcional). Si la deja vacía, solo usa la red propia.
const char* RED_GRANJA = "";
const char* CLAVE_GRANJA = "";

// Pines (ver docs/sensores.md)
const int PIN_SONDA_REDONDEL = 32;
const int PIN_SONDA_GALPON = 33;
const int PIN_BUZZER = 27;
const int PIN_LED_VERDE = 19;
const int PIN_LED_ROJO = 23;
const int PIN_RELE = 26;
const int PIN_BOTON = 0;            // botón BOOT de la placa
const bool RELE_ACTIVO_EN_BAJO = true;  // la mayoría de módulos de relé se activan con LOW

const uint8_t OLED_DIRECCION = 0x3C;  // si la pantalla no enciende, pruebe 0x3D

const uint32_t CADA_LECTURA_MS = 10000;      // medir cada 10 s
const uint32_t CADA_GUARDADO_S = 600;        // guardar una muestra cada 10 min
const uint32_t SILENCIO_MS = 30UL * 60UL * 1000UL;  // botón: silenciar 30 min
const uint32_t RELE_MINIMO_MS = 60000;       // no cambiar el relé más de 1 vez por minuto
const float MARGEN_GRAVE = 2.0;              // °C fuera del rango para que suene el pito
// =================================================================

const char* VERSION = "1.0";
const int N_SONDAS = 2;
const char* SONDA_ID[N_SONDAS] = {"redondel", "galpon"};
const char* SONDA_NOMBRE[N_SONDAS] = {"Redondel", "Galpon"};
const int16_t SIN_DATO = INT16_MIN;

OneWire busRedondel(PIN_SONDA_REDONDEL), busGalpon(PIN_SONDA_GALPON);
DallasTemperature sondaRedondel(&busRedondel), sondaGalpon(&busGalpon);
DallasTemperature* sondas[N_SONDAS] = {&sondaRedondel, &sondaGalpon};

Adafruit_SSD1306 pantalla(128, 64, &Wire, -1);
bool hayPantalla = false;
WebServer servidor(80);
Preferences prefs;

// ---------- Historial en memoria (se pierde si se corta la luz) ----------
struct Muestra {
  uint32_t seq;      // número de muestra desde el arranque
  uint32_t t;        // segundos desde el arranque
  int16_t c[N_SONDAS];  // centésimas de °C
};
const int HISTORIAL = 1008;  // 7 días a 1 muestra cada 10 min
Muestra historial[HISTORIAL];
uint32_t totalMuestras = 0;  // también es el próximo `seq`
uint32_t arranque = 0;       // identificador aleatorio de este encendido

// ---------- Estado actual ----------
float actual[N_SONDAS] = {NAN, NAN};
float suma[N_SONDAS] = {0, 0};
int cuenta[N_SONDAS] = {0, 0};
uint32_t ultimoGuardadoS = 0;
bool midiendo = false;
uint32_t pedidoMs = 0, ultimaLecturaMs = 0;

// ---------- Configuración que manda la app ----------
struct Fila { int16_t desde, hasta; float min, max; };
Fila tabla[10];
int filas = 0;
int64_t ingreso = 0;        // inicio del lote (segundos, hora local); 0 = sin lote
int64_t horaRef = 0;        // hora local recibida de la app (segundos)
uint32_t uptimeRef = 0;     // segundos desde el arranque cuando se recibió
bool tieneHora = false;
int modoRele = 0;           // 0 apagado, 1 calefacción, 2 ventilación

bool releEncendido = false;
uint32_t releCambioMs = 0;
uint32_t silencioHastaMs = 0;
bool silenciado = false;
int nivelAlarma = 0;        // 0 bien, 1 fuera de rango, 2 grave o sonda dañada
String motivoAlarma = "";

uint32_t segundos() { return millis() / 1000; }

int64_t horaActual() { return horaRef + (int64_t)(segundos() - uptimeRef); }

int diaLote() {
  if (ingreso == 0 || horaRef == 0) return -1;
  int64_t d = horaActual() - ingreso;
  return d < 0 ? (int)((d - 86399) / 86400) : (int)(d / 86400);
}

// Rango ideal para el día del lote (tabla de la guía que manda la app).
bool rangoIdeal(float& mn, float& mx) {
  int dia = diaLote();
  if (dia < 0 || filas == 0) { mn = 18; mx = 35; return false; }  // sin lote: solo extremos
  for (int i = 0; i < filas; i++) {
    if (dia >= tabla[i].desde && dia <= tabla[i].hasta) { mn = tabla[i].min; mx = tabla[i].max; return true; }
  }
  mn = tabla[filas - 1].min; mx = tabla[filas - 1].max;
  return true;
}

// ----------------------------- Memoria -----------------------------
void guardarConfig() {
  prefs.begin("granja", false);
  prefs.putLong64("ingreso", ingreso);
  prefs.putLong64("hora", horaActual());
  prefs.putInt("rele", modoRele);
  prefs.putInt("filas", filas);
  prefs.putBytes("tabla", tabla, sizeof(Fila) * filas);
  prefs.end();
}

void cargarConfig() {
  prefs.begin("granja", true);
  ingreso = prefs.getLong64("ingreso", 0);
  horaRef = prefs.getLong64("hora", 0);  // última hora conocida: aproximada hasta que la app sincronice
  uptimeRef = 0;
  modoRele = prefs.getInt("rele", 0);
  filas = prefs.getInt("filas", 0);
  if (filas > 10) filas = 0;
  if (filas > 0) prefs.getBytes("tabla", tabla, sizeof(Fila) * filas);
  prefs.end();
}

// ----------------------------- Sondas -----------------------------
void pedirLectura() {
  for (int i = 0; i < N_SONDAS; i++) sondas[i]->requestTemperatures();
  pedidoMs = millis();
  midiendo = true;
}

void leerSondas() {
  for (int i = 0; i < N_SONDAS; i++) {
    float c = sondas[i]->getTempCByIndex(0);
    // -127 = sonda desconectada; 85 = lectura de encendido no válida
    if (c == DEVICE_DISCONNECTED_C || c < -40 || c > 80 || c == 85.0) {
      actual[i] = NAN;
    } else {
      actual[i] = c;
      suma[i] += c;
      cuenta[i]++;
    }
  }
  midiendo = false;
  ultimaLecturaMs = millis();
}

void guardarMuestra() {
  Muestra& m = historial[totalMuestras % HISTORIAL];
  m.seq = totalMuestras;
  m.t = segundos();
  for (int i = 0; i < N_SONDAS; i++) {
    m.c[i] = cuenta[i] ? (int16_t)lroundf(suma[i] / cuenta[i] * 100) : SIN_DATO;
    suma[i] = 0;
    cuenta[i] = 0;
  }
  totalMuestras++;
  ultimoGuardadoS = segundos();
}

// ------------------------ Alarma y relé ------------------------
void evaluarAlarma() {
  float mn, mx;
  rangoIdeal(mn, mx);
  nivelAlarma = 0;
  motivoAlarma = "";
  for (int i = 0; i < N_SONDAS; i++) {
    float c = actual[i];
    int nivel = 0;
    String m = "";
    if (isnan(c)) { nivel = 2; m = String(SONDA_NOMBRE[i]) + ": sin sonda"; }
    else if (c < mn - MARGEN_GRAVE) { nivel = 2; m = String(SONDA_NOMBRE[i]) + ": FRIO"; }
    else if (c > mx + MARGEN_GRAVE) { nivel = 2; m = String(SONDA_NOMBRE[i]) + ": CALOR"; }
    else if (c < mn) { nivel = 1; m = String(SONDA_NOMBRE[i]) + ": algo frio"; }
    else if (c > mx) { nivel = 1; m = String(SONDA_NOMBRE[i]) + ": algo caliente"; }
    if (nivel > nivelAlarma) { nivelAlarma = nivel; motivoAlarma = m; }
  }
}

void ponerRele(bool encender) {
  if (encender == releEncendido) return;
  if (millis() - releCambioMs < RELE_MINIMO_MS && releCambioMs != 0) return;
  releEncendido = encender;
  releCambioMs = millis();
  digitalWrite(PIN_RELE, (encender ^ RELE_ACTIVO_EN_BAJO) ? HIGH : LOW);
}

// El relé se guía por la sonda del redondel (la más cercana a los pollitos).
void controlarRele() {
  float c = actual[0];
  if (modoRele == 0 || isnan(c)) { ponerRele(false); return; }  // sin sonda: apagado por seguridad
  float mn, mx;
  rangoIdeal(mn, mx);
  float medio = (mn + mx) / 2;
  if (modoRele == 1) {         // calefacción
    if (c < mn) ponerRele(true);
    else if (c >= medio) ponerRele(false);
  } else if (modoRele == 2) {  // ventilación
    if (c > mx) ponerRele(true);
    else if (c <= medio) ponerRele(false);
  }
}

void actualizarAvisos() {
  if (silenciado && millis() > silencioHastaMs) silenciado = false;
  if (nivelAlarma == 0) silenciado = false;
  bool parpadeo = (millis() / 500) % 2;
  digitalWrite(PIN_LED_VERDE, nivelAlarma == 0 ? HIGH : LOW);
  digitalWrite(PIN_LED_ROJO, nivelAlarma == 0 ? LOW : (nivelAlarma == 2 ? HIGH : parpadeo));
  // Pito: 1 s sí / 2 s no, solo en alarma grave y si no está silenciado.
  bool pito = nivelAlarma == 2 && !silenciado && (millis() / 1000) % 3 == 0;
  digitalWrite(PIN_BUZZER, pito ? HIGH : LOW);
}

void revisarBoton() {
  static bool antes = HIGH;
  bool ahora = digitalRead(PIN_BOTON);
  if (antes == HIGH && ahora == LOW && nivelAlarma > 0) {
    silenciado = true;
    silencioHastaMs = millis() + SILENCIO_MS;
  }
  antes = ahora;
}

// ----------------------------- Pantalla -----------------------------
String texto(float c) { return isnan(c) ? String("--.-") : String(c, 1); }

void dibujar() {
  if (!hayPantalla) return;
  float mn, mx;
  bool conLote = rangoIdeal(mn, mx);
  pantalla.clearDisplay();
  pantalla.setTextColor(SSD1306_WHITE);
  pantalla.setTextSize(1);
  pantalla.setCursor(0, 0);
  int dia = diaLote();
  if (conLote && dia >= 0) pantalla.printf("Dia %d  Ideal %.0f-%.0fC", dia, mn, mx);
  else pantalla.print("Sin lote: abra la app");

  for (int i = 0; i < N_SONDAS; i++) {
    int y = 13 + i * 19;
    pantalla.setTextSize(1);
    pantalla.setCursor(0, y + 4);
    pantalla.print(i == 0 ? "Red." : "Galp");
    pantalla.setTextSize(2);
    pantalla.setCursor(30, y);
    pantalla.print(texto(actual[i]));
    pantalla.setTextSize(1);
    pantalla.print(" C");
  }

  pantalla.setTextSize(1);
  pantalla.setCursor(0, 54);
  if (nivelAlarma > 0) {
    pantalla.print(silenciado ? "(silencio) " : "! ");
    pantalla.print(motivoAlarma);
  } else if ((millis() / 4000) % 2 == 0) {
    pantalla.print("Todo bien");
    if (modoRele) pantalla.printf("  Rele:%s", releEncendido ? "ON" : "off");
  } else {
    pantalla.print("WiFi: ");
    pantalla.print(RED_PROPIA);
  }
  pantalla.display();
}

// ----------------------------- Servidor web -----------------------------
void cabeceras() {
  servidor.sendHeader("Access-Control-Allow-Origin", "*");
  servidor.sendHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  servidor.sendHeader("Access-Control-Allow-Headers", "Content-Type");
  servidor.sendHeader("Cache-Control", "no-store");
}

void enviarJson(JsonDocument& doc) {
  String salida;
  serializeJson(doc, salida);
  cabeceras();
  servidor.send(200, "application/json", salida);
}

void llenarEstado(JsonDocument& doc) {
  float mn, mx;
  bool conLote = rangoIdeal(mn, mx);
  doc["equipo"] = "mi-granja-sensores";
  doc["version"] = VERSION;
  doc["arranque"] = arranque;
  doc["uptime"] = segundos();
  doc["muestras"] = totalMuestras;
  doc["cadaGuardado"] = CADA_GUARDADO_S;
  doc["tieneHora"] = tieneHora;
  doc["dia"] = diaLote();
  doc["conLote"] = conLote;
  doc["min"] = mn;
  doc["max"] = mx;
  doc["alarma"] = nivelAlarma;
  doc["motivo"] = motivoAlarma;
  doc["silenciado"] = silenciado;
  JsonObject r = doc["rele"].to<JsonObject>();
  r["modo"] = modoRele;
  r["encendido"] = releEncendido;
  JsonArray s = doc["sondas"].to<JsonArray>();
  for (int i = 0; i < N_SONDAS; i++) {
    JsonObject o = s.add<JsonObject>();
    o["id"] = SONDA_ID[i];
    o["nombre"] = SONDA_NOMBRE[i];
    if (isnan(actual[i])) o["temp"] = nullptr; else o["temp"] = roundf(actual[i] * 10) / 10;
  }
}

void rutaEstado() {
  JsonDocument doc;
  llenarEstado(doc);
  enviarJson(doc);
}

// GET /api/lecturas?arranque=X&desde=N  → muestras guardadas a partir de N (máx. 200 por pedido)
void rutaLecturas() {
  uint32_t desde = 0;
  if (servidor.hasArg("arranque") && (uint32_t)servidor.arg("arranque").toInt() == arranque && servidor.hasArg("desde"))
    desde = servidor.arg("desde").toInt();
  uint32_t primera = totalMuestras > HISTORIAL ? totalMuestras - HISTORIAL : 0;
  if (desde < primera) desde = primera;
  uint32_t hasta = min(totalMuestras, desde + 200);

  JsonDocument doc;
  doc["arranque"] = arranque;
  doc["uptime"] = segundos();
  doc["muestras"] = totalMuestras;
  doc["mas"] = hasta < totalMuestras;
  JsonArray ids = doc["sondas"].to<JsonArray>();
  for (int i = 0; i < N_SONDAS; i++) ids.add(SONDA_ID[i]);
  JsonArray lista = doc["lecturas"].to<JsonArray>();
  for (uint32_t k = desde; k < hasta; k++) {
    Muestra& m = historial[k % HISTORIAL];
    JsonArray f = lista.add<JsonArray>();
    f.add(m.seq);
    f.add(m.t);
    for (int i = 0; i < N_SONDAS; i++) {
      if (m.c[i] == SIN_DATO) f.add(nullptr); else f.add(m.c[i]);
    }
  }
  enviarJson(doc);
}

// POST /api/config  {ahora, ingreso, tabla: [[desde, hasta, min, max], ...], rele}
void rutaConfig() {
  JsonDocument entrada;
  if (deserializeJson(entrada, servidor.arg("plain"))) {
    cabeceras();
    servidor.send(400, "application/json", "{\"error\":\"JSON no valido\"}");
    return;
  }
  // Se leen como double para no depender del soporte de enteros de 64 bits.
  if (!entrada["ahora"].isNull()) {
    horaRef = (int64_t)entrada["ahora"].as<double>();
    uptimeRef = segundos();
    tieneHora = true;
  }
  if (!entrada["ingreso"].isNull()) ingreso = (int64_t)entrada["ingreso"].as<double>();
  if (entrada["tabla"].is<JsonArray>()) {
    filas = 0;
    for (JsonArray f : entrada["tabla"].as<JsonArray>()) {
      if (filas >= 10 || f.size() < 4) break;
      tabla[filas++] = {(int16_t)f[0].as<int>(), (int16_t)f[1].as<int>(), f[2].as<float>(), f[3].as<float>()};
    }
  }
  if (entrada["rele"].is<int>()) modoRele = constrain(entrada["rele"].as<int>(), 0, 2);
  guardarConfig();
  evaluarAlarma();
  JsonDocument doc;
  llenarEstado(doc);
  enviarJson(doc);
}

// Página sencilla para ver los datos desde cualquier navegador: http://192.168.4.1
void rutaInicio() {
  float mn, mx;
  rangoIdeal(mn, mx);
  String h = F("<!doctype html><html lang=es><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'>"
               "<meta http-equiv=refresh content=15><title>Sensores</title><style>body{font:20px system-ui;margin:16px;background:#f7f6f1;color:#1f2a1f}"
               ".t{background:#fff;border:1px solid #dcdfd6;border-radius:16px;padding:16px;margin:12px 0}.n{font-size:48px;font-weight:800}</style>"
               "<h2>&#x1F414; Sensores del galp&oacute;n</h2>");
  int dia = diaLote();
  h += "<p>" + (dia >= 0 ? "D&iacute;a " + String(dia) + " &middot; " : String("")) + "Ideal: " + String(mn, 0) + " a " + String(mx, 0) + " &deg;C</p>";
  for (int i = 0; i < N_SONDAS; i++)
    h += "<div class=t>" + String(SONDA_NOMBRE[i]) + "<div class=n>" + texto(actual[i]) + " &deg;C</div></div>";
  h += "<p>" + (nivelAlarma ? "&#9888;&#65039; " + motivoAlarma : String("&#9989; Todo bien")) + "</p>";
  cabeceras();
  servidor.send(200, "text/html", h);
}

void rutaOpciones() {
  cabeceras();
  servidor.send(204);
}

// ----------------------------- Arranque -----------------------------
void setup() {
  Serial.begin(115200);
  pinMode(PIN_BUZZER, OUTPUT);
  pinMode(PIN_LED_VERDE, OUTPUT);
  pinMode(PIN_LED_ROJO, OUTPUT);
  pinMode(PIN_RELE, OUTPUT);
  pinMode(PIN_BOTON, INPUT_PULLUP);
  digitalWrite(PIN_RELE, RELE_ACTIVO_EN_BAJO ? HIGH : LOW);  // relé apagado al arrancar

  arranque = esp_random() & 0x7FFFFFFF;
  cargarConfig();

  Wire.begin(21, 22);
  hayPantalla = pantalla.begin(SSD1306_SWITCHCAPVCC, OLED_DIRECCION);
  if (hayPantalla) {
    pantalla.clearDisplay();
    pantalla.setTextColor(SSD1306_WHITE);
    pantalla.setTextSize(2);
    pantalla.setCursor(4, 16);
    pantalla.print("Mi Granja");
    pantalla.setTextSize(1);
    pantalla.setCursor(4, 40);
    pantalla.print("Iniciando...");
    pantalla.display();
  } else {
    Serial.println("No se encontro la pantalla OLED");
  }

  for (int i = 0; i < N_SONDAS; i++) {
    sondas[i]->begin();
    sondas[i]->setResolution(11);  // 0,125 °C, ~375 ms por lectura
    sondas[i]->setWaitForConversion(false);
    Serial.printf("Sonda %s: %d encontrada(s)\n", SONDA_NOMBRE[i], sondas[i]->getDeviceCount());
  }

  bool conGranja = strlen(RED_GRANJA) > 0;
  WiFi.mode(conGranja ? WIFI_AP_STA : WIFI_AP);
  WiFi.softAP(RED_PROPIA, CLAVE_PROPIA);
  if (conGranja) WiFi.begin(RED_GRANJA, CLAVE_GRANJA);
  Serial.printf("Red propia: %s  IP: %s\n", RED_PROPIA, WiFi.softAPIP().toString().c_str());

  servidor.on("/", HTTP_GET, rutaInicio);
  servidor.on("/api/estado", HTTP_GET, rutaEstado);
  servidor.on("/api/lecturas", HTTP_GET, rutaLecturas);
  servidor.on("/api/config", HTTP_POST, rutaConfig);
  servidor.on("/api/config", HTTP_OPTIONS, rutaOpciones);
  servidor.onNotFound([]() { cabeceras(); servidor.send(404, "text/plain", "No encontrado"); });
  servidor.begin();

  pedirLectura();
}

void loop() {
  servidor.handleClient();
  revisarBoton();

  if (midiendo && millis() - pedidoMs >= 800) {
    leerSondas();
    evaluarAlarma();
    controlarRele();
  }
  if (!midiendo && millis() - ultimaLecturaMs >= CADA_LECTURA_MS) pedirLectura();
  if (segundos() - ultimoGuardadoS >= CADA_GUARDADO_S) guardarMuestra();

  actualizarAvisos();

  static uint32_t ultimoDibujo = 0;
  if (millis() - ultimoDibujo >= 500) {
    dibujar();
    ultimoDibujo = millis();
  }

  static bool avisoRed = false;
  if (strlen(RED_GRANJA) > 0 && WiFi.status() == WL_CONNECTED && !avisoRed) {
    Serial.printf("Conectado a %s  IP: %s\n", RED_GRANJA, WiFi.localIP().toString().c_str());
    avisoRed = true;
  }
}
