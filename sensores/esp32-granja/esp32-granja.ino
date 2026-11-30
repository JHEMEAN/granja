/*
  Mi Granja — Sensores del galpón (ESP32)
  =========================================
  - 2 sondas DS18B20 (cable de 10 m): "Redondel" (círculo de crianza) y "Galpón".
  - DHT11: humedad del galpón (la guía pide 60 a 70 %).
  - Pantalla OLED 0,96" (SSD1306, I2C): día del lote, rango ideal, temperaturas y humedad.
  - Semáforo de LEDs: verde = bien, amarillo = atención, rojo = alarma.
  - Buzzer activo: suena en alarma grave (mucho frío o calor, o sonda desconectada).
  - Pulsador (o el botón BOOT de la placa): silencia el buzzer 30 minutos.
  - Relé de 2 canales: canal 1 = calefacción automática, canal 2 = ventilador automático.
    Se activan desde la app (vienen apagados).
  - WiFi propio "MiGranja-Sensores": la app de Android se conecta y descarga las
    lecturas guardadas (una cada 10 minutos, hasta 7 días). También se pueden ver
    desde cualquier navegador en http://192.168.4.1

  Conexiones paso a paso: docs/sensores.md
  Librerías (Arduino IDE → Herramientas → Administrar bibliotecas):
    OneWire, DallasTemperature, Adafruit SSD1306, Adafruit GFX Library,
    DHT sensor library (Adafruit), Adafruit Unified Sensor, ArduinoJson (v7)
  Placa: "ESP32 Dev Module" (paquete esp32 de Espressif).
*/

#include <WiFi.h>
#include <WebServer.h>
#include <Preferences.h>
#include <Wire.h>
#include <OneWire.h>
#include <DallasTemperature.h>
#include <DHT.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>
#include <ArduinoJson.h>

// ============================ AJUSTES ============================
// Red WiFi propia del equipo (el teléfono se conecta a esta red).
const char* RED_PROPIA = "MiGranja-Sensores";
const char* CLAVE_PROPIA = "pollos1234";  // mínimo 8 caracteres

// Red WiFi de la granja (opcional). Si la deja vacía, solo usa la red propia.
const char* RED_GRANJA = "";
const char* CLAVE_GRANJA = "";

// Pines (ver docs/sensores.md)
const int PIN_SONDA_REDONDEL = 32;
const int PIN_SONDA_GALPON = 33;
const int PIN_DHT = 25;
const int PIN_LED_VERDE = 19;
const int PIN_LED_AMARILLO = 18;
const int PIN_LED_ROJO = 23;
const int PIN_BUZZER = 27;
const int PIN_PULSADOR = 13;           // pulsador a GND
const int PIN_BOTON_BOOT = 0;          // botón BOOT de la placa (hace lo mismo)
const int PIN_RELE_CALOR = 26;         // IN1 del módulo de relés
const int PIN_RELE_VENTILADOR = 16;    // IN2 del módulo de relés
const bool RELE_ACTIVO_EN_BAJO = true; // los módulos de relé de 5 V se activan con LOW

const uint8_t OLED_DIRECCION = 0x3C;   // si la pantalla no enciende, pruebe 0x3D

const uint32_t CADA_LECTURA_MS = 10000;            // medir cada 10 s
const uint32_t CADA_GUARDADO_S = 600;              // guardar una muestra cada 10 min
const uint32_t SILENCIO_MS = 30UL * 60UL * 1000UL; // pulsador: silenciar 30 min
const uint32_t RELE_MINIMO_MS = 60000;             // no cambiar un relé más de 1 vez por minuto
const float MARGEN_GRAVE = 2.0;                    // °C fuera del rango para que suene el buzzer
const float HUMEDAD_MIN = 60, HUMEDAD_MAX = 70;    // guía MAG, pág. 32
const float HUMEDAD_MARGEN = 10;                   // fuera de 50-80 %: LED amarillo
// =================================================================

const char* VERSION = "1.1";

// Valores que se miden y se guardan: 2 temperaturas y la humedad.
const int N_VALORES = 3;
const int I_REDONDEL = 0, I_GALPON = 1, I_HUMEDAD = 2;
const char* VALOR_ID[N_VALORES] = {"redondel", "galpon", "humedad"};
const char* VALOR_NOMBRE[N_VALORES] = {"Redondel", "Galpon", "Humedad"};
const int16_t SIN_DATO = INT16_MIN;

OneWire busRedondel(PIN_SONDA_REDONDEL), busGalpon(PIN_SONDA_GALPON);
DallasTemperature sondaRedondel(&busRedondel), sondaGalpon(&busGalpon);
DallasTemperature* sondas[2] = {&sondaRedondel, &sondaGalpon};
DHT dht(PIN_DHT, DHT11);

Adafruit_SSD1306 pantalla(128, 64, &Wire, -1);
bool hayPantalla = false;
WebServer servidor(80);
Preferences prefs;

// ---------- Historial en memoria (se pierde si se corta la luz) ----------
struct Muestra {
  uint32_t seq;            // número de muestra desde el encendido
  uint32_t t;              // segundos desde el encendido
  int16_t v[N_VALORES];    // centésimas (°C o %)
};
const int HISTORIAL = 1008;  // 7 días a 1 muestra cada 10 min
Muestra historial[HISTORIAL];
uint32_t totalMuestras = 0;  // también es el próximo `seq`
uint32_t arranque = 0;       // identificador aleatorio de este encendido

// ---------- Estado actual ----------
float actual[N_VALORES] = {NAN, NAN, NAN};
float suma[N_VALORES] = {0, 0, 0};
int cuenta[N_VALORES] = {0, 0, 0};
bool hayDHT = false;         // se activa con la primera lectura válida de humedad
uint32_t ultimoGuardadoS = 0;
bool midiendo = false;
uint32_t pedidoMs = 0, ultimaLecturaMs = 0;

// ---------- Configuración que manda la app ----------
struct Fila { int16_t desde, hasta; float min, max; };
Fila tabla[10];
int filas = 0;
int64_t ingreso = 0;     // inicio del lote (segundos, hora local); 0 = sin lote
int64_t horaRef = 0;     // hora local recibida de la app (segundos)
uint32_t uptimeRef = 0;  // segundos desde el encendido cuando se recibió
bool tieneHora = false;
bool calorAuto = false, ventiladorAuto = false;  // relés automáticos activados desde la app

bool calorEncendido = false, ventiladorEncendido = false;
uint32_t calorCambioMs = 0, ventiladorCambioMs = 0;
uint32_t silencioHastaMs = 0;
bool silenciado = false;
int nivelAlarma = 0;     // 0 bien, 1 atención, 2 alarma grave
String motivoAlarma = "";

uint32_t segundos() { return millis() / 1000; }
int64_t horaActual() { return horaRef + (int64_t)(segundos() - uptimeRef); }

int diaLote() {
  if (ingreso == 0 || horaRef == 0) return -1;
  int64_t d = horaActual() - ingreso;
  return d < 0 ? -1 : (int)(d / 86400);
}

// Rango ideal para el día del lote (tabla de la guía que manda la app).
bool rangoIdeal(float& mn, float& mx) {
  int dia = diaLote();
  if (dia < 0 || filas == 0) { mn = 18; mx = 35; return false; }  // sin lote: solo extremos
  for (int i = 0; i < filas; i++) {
    if (dia >= tabla[i].desde && dia <= tabla[i].hasta) { mn = tabla[i].min; mx = tabla[i].max; return true; }
  }
  mn = tabla[filas - 1].min;
  mx = tabla[filas - 1].max;
  return true;
}

// ----------------------------- Memoria -----------------------------
void guardarConfig() {
  prefs.begin("granja", false);
  prefs.putLong64("ingreso", ingreso);
  prefs.putLong64("hora", horaActual());
  prefs.putBool("calor", calorAuto);
  prefs.putBool("vent", ventiladorAuto);
  prefs.putInt("filas", filas);
  if (filas > 0) prefs.putBytes("tabla", tabla, sizeof(Fila) * filas);
  prefs.end();
}

void cargarConfig() {
  prefs.begin("granja", true);
  ingreso = prefs.getLong64("ingreso", 0);
  horaRef = prefs.getLong64("hora", 0);  // última hora conocida: aproximada hasta que la app sincronice
  uptimeRef = 0;
  calorAuto = prefs.getBool("calor", false);
  ventiladorAuto = prefs.getBool("vent", false);
  filas = prefs.getInt("filas", 0);
  if (filas < 0 || filas > 10) filas = 0;
  if (filas > 0) prefs.getBytes("tabla", tabla, sizeof(Fila) * filas);
  prefs.end();
}

// ----------------------------- Sensores -----------------------------
void pedirLectura() {
  for (int i = 0; i < 2; i++) sondas[i]->requestTemperatures();
  pedidoMs = millis();
  midiendo = true;
}

void anotar(int i, float valor) {
  actual[i] = valor;
  if (!isnan(valor)) { suma[i] += valor; cuenta[i]++; }
}

void leerSensores() {
  for (int i = 0; i < 2; i++) {
    float c = sondas[i]->getTempCByIndex(0);
    // -127 = sonda desconectada; 85 = lectura de encendido no válida
    bool mala = c == DEVICE_DISCONNECTED_C || c < -40 || c > 80 || c == 85.0;
    anotar(i, mala ? NAN : c);
  }
  float h = dht.readHumidity();
  if (!isnan(h) && h >= 0 && h <= 100) hayDHT = true;
  anotar(I_HUMEDAD, (isnan(h) || h < 0 || h > 100) ? NAN : h);
  midiendo = false;
  ultimaLecturaMs = millis();
}

void guardarMuestra() {
  Muestra& m = historial[totalMuestras % HISTORIAL];
  m.seq = totalMuestras;
  m.t = segundos();
  for (int i = 0; i < N_VALORES; i++) {
    m.v[i] = cuenta[i] ? (int16_t)lroundf(suma[i] / cuenta[i] * 100) : SIN_DATO;
    suma[i] = 0;
    cuenta[i] = 0;
  }
  totalMuestras++;
  ultimoGuardadoS = segundos();
}

// ------------------------ Alarma y relés ------------------------
void subirAlarma(int nivel, const String& motivo) {
  if (nivel > nivelAlarma) { nivelAlarma = nivel; motivoAlarma = motivo; }
}

void evaluarAlarma() {
  float mn, mx;
  rangoIdeal(mn, mx);
  nivelAlarma = 0;
  motivoAlarma = "";
  for (int i = 0; i < 2; i++) {
    float c = actual[i];
    String n = VALOR_NOMBRE[i];
    if (isnan(c)) subirAlarma(2, n + ": sin sonda");
    else if (c < mn - MARGEN_GRAVE) subirAlarma(2, n + ": FRIO");
    else if (c > mx + MARGEN_GRAVE) subirAlarma(2, n + ": CALOR");
    else if (c < mn) subirAlarma(1, n + ": algo frio");
    else if (c > mx) subirAlarma(1, n + ": algo caliente");
  }
  float h = actual[I_HUMEDAD];
  if (hayDHT) {
    if (isnan(h)) subirAlarma(1, "Humedad: sin sensor");
    else if (h < HUMEDAD_MIN - HUMEDAD_MARGEN) subirAlarma(1, "Ambiente muy seco");
    else if (h > HUMEDAD_MAX + HUMEDAD_MARGEN) subirAlarma(1, "Ambiente muy humedo");
  }
}

void escribirRele(int pin, bool encender) {
  digitalWrite(pin, (encender ^ RELE_ACTIVO_EN_BAJO) ? HIGH : LOW);
}

void ponerRele(int pin, bool& estado, uint32_t& cambioMs, bool encender) {
  if (encender == estado) return;
  if (cambioMs != 0 && millis() - cambioMs < RELE_MINIMO_MS) return;
  estado = encender;
  cambioMs = millis();
  escribirRele(pin, encender);
}

// Los relés se guían por la sonda del redondel (la más cercana a los pollitos).
// Si la sonda falla, se apagan por seguridad (y suena la alarma).
void controlarReles() {
  float c = actual[I_REDONDEL];
  float mn, mx;
  rangoIdeal(mn, mx);
  float medio = (mn + mx) / 2;

  if (!calorAuto || isnan(c)) ponerRele(PIN_RELE_CALOR, calorEncendido, calorCambioMs, false);
  else if (c < mn) ponerRele(PIN_RELE_CALOR, calorEncendido, calorCambioMs, true);
  else if (c >= medio) ponerRele(PIN_RELE_CALOR, calorEncendido, calorCambioMs, false);

  if (!ventiladorAuto || isnan(c)) ponerRele(PIN_RELE_VENTILADOR, ventiladorEncendido, ventiladorCambioMs, false);
  else if (c > mx) ponerRele(PIN_RELE_VENTILADOR, ventiladorEncendido, ventiladorCambioMs, true);
  else if (c <= medio) ponerRele(PIN_RELE_VENTILADOR, ventiladorEncendido, ventiladorCambioMs, false);
}

void actualizarAvisos() {
  if (silenciado && (long)(millis() - silencioHastaMs) > 0) silenciado = false;
  if (nivelAlarma < 2) silenciado = false;
  digitalWrite(PIN_LED_VERDE, nivelAlarma == 0 ? HIGH : LOW);
  digitalWrite(PIN_LED_AMARILLO, nivelAlarma == 1 ? HIGH : LOW);
  digitalWrite(PIN_LED_ROJO, nivelAlarma == 2 ? HIGH : LOW);
  // Buzzer: 1 s sí, 2 s no; solo en alarma grave y si no está silenciado.
  bool pito = nivelAlarma == 2 && !silenciado && (millis() / 1000) % 3 == 0;
  digitalWrite(PIN_BUZZER, pito ? HIGH : LOW);
}

void revisarBotones() {
  static bool antes = HIGH;
  bool ahora = digitalRead(PIN_PULSADOR) && digitalRead(PIN_BOTON_BOOT);
  if (antes == HIGH && ahora == LOW && nivelAlarma == 2) {
    silenciado = true;
    silencioHastaMs = millis() + SILENCIO_MS;
  }
  antes = ahora;
}

// ----------------------------- Pantalla -----------------------------
String texto(float v) { return isnan(v) ? String("--.-") : String(v, 1); }

void dibujar() {
  if (!hayPantalla) return;
  float mn, mx;
  bool conLote = rangoIdeal(mn, mx);
  pantalla.clearDisplay();
  pantalla.setTextColor(SSD1306_WHITE);
  pantalla.setTextSize(1);
  pantalla.setCursor(0, 0);
  if (conLote) pantalla.printf("Dia %d  Ideal %.0f-%.0fC", diaLote(), mn, mx);
  else pantalla.print("Sin lote: abra la app");

  for (int i = 0; i < 2; i++) {
    int y = 12 + i * 18;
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
  pantalla.setCursor(0, 47);
  if (hayDHT) pantalla.printf("Humedad %s%%", isnan(actual[I_HUMEDAD]) ? "--" : String(actual[I_HUMEDAD], 0).c_str());
  if (calorAuto || ventiladorAuto) {
    pantalla.setCursor(80, 47);
    pantalla.print(calorEncendido ? "CAL " : "");
    pantalla.print(ventiladorEncendido ? "VEN" : "");
  }

  pantalla.setCursor(0, 56);
  if (nivelAlarma > 0) {
    pantalla.print(silenciado ? "(mudo) " : "! ");
    pantalla.print(motivoAlarma);
  } else if ((millis() / 4000) % 2 == 0) {
    pantalla.print("Todo bien");
  } else {
    pantalla.print("WiFi ");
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
  JsonObject r = doc["reles"].to<JsonObject>();
  r["calorAuto"] = calorAuto;
  r["calorEncendido"] = calorEncendido;
  r["ventiladorAuto"] = ventiladorAuto;
  r["ventiladorEncendido"] = ventiladorEncendido;
  JsonArray s = doc["valores"].to<JsonArray>();
  for (int i = 0; i < N_VALORES; i++) {
    if (i == I_HUMEDAD && !hayDHT) continue;
    JsonObject o = s.add<JsonObject>();
    o["id"] = VALOR_ID[i];
    o["nombre"] = VALOR_NOMBRE[i];
    if (isnan(actual[i])) o["valor"] = nullptr;
    else o["valor"] = roundf(actual[i] * 10) / 10;
  }
}

void rutaEstado() {
  JsonDocument doc;
  llenarEstado(doc);
  enviarJson(doc);
}

// GET /api/lecturas?arranque=X&desde=N  → muestras guardadas a partir de N (máx. 200 por pedido)
// Cada fila: [seq, segundos desde el encendido, redondel, galpon, humedad] (centésimas o null)
void rutaLecturas() {
  uint32_t desde = 0;
  if (servidor.hasArg("arranque") && (uint32_t)servidor.arg("arranque").toInt() == arranque && servidor.hasArg("desde"))
    desde = servidor.arg("desde").toInt();
  uint32_t primera = totalMuestras > HISTORIAL ? totalMuestras - HISTORIAL : 0;
  if (desde < primera) desde = primera;
  if (desde > totalMuestras) desde = totalMuestras;
  uint32_t hasta = desde + 200 < totalMuestras ? desde + 200 : totalMuestras;

  JsonDocument doc;
  doc["arranque"] = arranque;
  doc["uptime"] = segundos();
  doc["muestras"] = totalMuestras;
  doc["mas"] = hasta < totalMuestras;
  JsonArray ids = doc["columnas"].to<JsonArray>();
  for (int i = 0; i < N_VALORES; i++) ids.add(VALOR_ID[i]);
  JsonArray lista = doc["lecturas"].to<JsonArray>();
  for (uint32_t k = desde; k < hasta; k++) {
    Muestra& m = historial[k % HISTORIAL];
    JsonArray f = lista.add<JsonArray>();
    f.add(m.seq);
    f.add(m.t);
    for (int i = 0; i < N_VALORES; i++) {
      if (m.v[i] == SIN_DATO) f.add(nullptr);
      else f.add(m.v[i]);
    }
  }
  enviarJson(doc);
}

// POST /api/config  {ahora, ingreso, tabla: [[desde, hasta, min, max], ...], calor, ventilador}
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
      tabla[filas].desde = f[0].as<int>();
      tabla[filas].hasta = f[1].as<int>();
      tabla[filas].min = f[2].as<float>();
      tabla[filas].max = f[3].as<float>();
      filas++;
    }
  }
  if (entrada["calor"].is<bool>()) calorAuto = entrada["calor"].as<bool>();
  if (entrada["ventilador"].is<bool>()) ventiladorAuto = entrada["ventilador"].as<bool>();
  guardarConfig();
  evaluarAlarma();
  controlarReles();
  JsonDocument doc;
  llenarEstado(doc);
  enviarJson(doc);
}

// Página sencilla para ver los datos desde cualquier navegador: http://192.168.4.1
void rutaInicio() {
  float mn, mx;
  rangoIdeal(mn, mx);
  String h;
  h.reserve(1500);
  h += F("<!doctype html><html lang=es><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'>"
         "<meta http-equiv=refresh content=15><title>Sensores</title><style>body{font:20px system-ui;margin:16px;background:#f7f6f1;color:#1f2a1f}"
         ".t{background:#fff;border:1px solid #dcdfd6;border-radius:16px;padding:16px;margin:12px 0}.n{font-size:48px;font-weight:800}</style>"
         "<h2>&#x1F414; Sensores del galp&oacute;n</h2><p>");
  int dia = diaLote();
  if (dia >= 0) { h += F("D&iacute;a "); h += dia; h += F(" &middot; "); }
  h += F("Ideal: ");
  h += String(mn, 0);
  h += F(" a ");
  h += String(mx, 0);
  h += F(" &deg;C</p>");
  for (int i = 0; i < N_VALORES; i++) {
    if (i == I_HUMEDAD && !hayDHT) continue;
    h += F("<div class=t>");
    h += VALOR_NOMBRE[i];
    h += F("<div class=n>");
    h += texto(actual[i]);
    h += i == I_HUMEDAD ? F(" %") : F(" &deg;C");
    h += F("</div></div>");
  }
  h += F("<p>");
  if (nivelAlarma) { h += F("&#9888;&#65039; "); h += motivoAlarma; }
  else h += F("&#9989; Todo bien");
  h += F("</p>");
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
  // Relés apagados antes que nada.
  pinMode(PIN_RELE_CALOR, OUTPUT);
  pinMode(PIN_RELE_VENTILADOR, OUTPUT);
  escribirRele(PIN_RELE_CALOR, false);
  escribirRele(PIN_RELE_VENTILADOR, false);
  pinMode(PIN_BUZZER, OUTPUT);
  pinMode(PIN_LED_VERDE, OUTPUT);
  pinMode(PIN_LED_AMARILLO, OUTPUT);
  pinMode(PIN_LED_ROJO, OUTPUT);
  pinMode(PIN_PULSADOR, INPUT_PULLUP);
  pinMode(PIN_BOTON_BOOT, INPUT_PULLUP);

  // Prueba de luces y buzzer al encender.
  digitalWrite(PIN_LED_VERDE, HIGH);
  digitalWrite(PIN_LED_AMARILLO, HIGH);
  digitalWrite(PIN_LED_ROJO, HIGH);
  digitalWrite(PIN_BUZZER, HIGH);
  delay(200);
  digitalWrite(PIN_BUZZER, LOW);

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

  for (int i = 0; i < 2; i++) {
    sondas[i]->begin();
    sondas[i]->setResolution(11);  // 0,125 °C, ~375 ms por lectura
    sondas[i]->setWaitForConversion(false);
    Serial.printf("Sonda %s: %d encontrada(s)\n", VALOR_NOMBRE[i], sondas[i]->getDeviceCount());
  }
  dht.begin();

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

  delay(800);
  digitalWrite(PIN_LED_VERDE, LOW);
  digitalWrite(PIN_LED_AMARILLO, LOW);
  digitalWrite(PIN_LED_ROJO, LOW);
  pedirLectura();
}

void loop() {
  servidor.handleClient();
  revisarBotones();

  if (midiendo && millis() - pedidoMs >= 800) {
    leerSensores();
    evaluarAlarma();
    controlarReles();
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
