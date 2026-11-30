# Sensores del galpón — armado paso a paso

Equipo con ESP32 que mide la temperatura del **redondel** y del **galpón** y la **humedad**. Avisa con luces
y pito si algo se sale del rango de la guía y puede prender solo la **calefacción** y el **ventilador**.
La app de Android descarga las lecturas por WiFi, sin internet.

![Diagrama de conexiones](sensores-diagrama.png)

## Qué se usa

| Del kit | Para qué |
|---|---|
| Placa ESP32 | El cerebro: mide, avisa y crea la red WiFi |
| 2 sondas DS18B20 (10 m) | Temperatura del redondel y del galpón |
| Módulo DHT11 | Humedad del galpón (la guía pide 60 a 70 %) |
| Pantalla OLED 0,96" | Muestra día del lote, rango ideal, temperaturas y humedad |
| LED verde, amarillo y rojo + 3 resistencias de **220 Ω** | Semáforo: bien / atención / alarma |
| Buzzer **activo** (el que tiene la etiqueta) | Pito de alarma |
| 1 pulsador | Silenciar el pito 30 minutos |
| 4 resistencias de **10 kΩ** | Resistencias de las sondas (2 en paralelo por sonda = 5 kΩ) |
| Módulo de 2 relés de 5 V | Canal 1: calefacción · Canal 2: ventilador |
| Protoboard, cables Dupont, conectores de palanca | Uniones sin soldar |
| Cable micro-USB + cargador de celular de 5 V y 1 A o más | Alimentación |

No se usan: sensor PIR, sensor de obstáculos, fotorresistencia, potenciómetro, buzzer pasivo y LED RGB
(ver «Ideas para después»).

## Conexiones

Dibujo de montaje de los primeros pasos (placa, protoboard y pantalla): [montaje-paso2y3.png](montaje-paso2y3.png)

> Todo va a **3V3** (3,3 V) menos el módulo de relés, que va a **VIN** (5 V).
> Una regla para no perderse: todos los **GND** se unen entre sí.

| Componente | Cable / pata | Va a la placa ESP32 |
|---|---|---|
| **Sonda Redondel** (DS18B20) | Rojo | 3V3 |
| | Negro | GND |
| | Amarillo (datos) | **GPIO 32** |
| | Resistencia 5 kΩ (dos de 10 kΩ en paralelo) | entre GPIO 32 y 3V3 |
| **Sonda Galpón** (DS18B20) | Rojo | 3V3 |
| | Negro | GND |
| | Amarillo (datos) | **GPIO 33** |
| | Resistencia 5 kΩ (dos de 10 kΩ en paralelo) | entre GPIO 33 y 3V3 |
| **DHT11** (módulo de 3 patas) | `+` o VCC | 3V3 |
| | `-` o GND | GND |
| | `S` u OUT | **GPIO 25** |
| **Pantalla OLED** | GND | GND |
| | VCC | 3V3 |
| | SCL | **GPIO 22** |
| | SDA | **GPIO 21** |
| **LED verde** | Pata larga (+) → resistencia 220 Ω → | **GPIO 19** |
| | Pata corta (−) | GND |
| **LED amarillo** | Pata larga → resistencia 220 Ω → | **GPIO 18** |
| | Pata corta | GND |
| **LED rojo** | Pata larga → resistencia 220 Ω → | **GPIO 23** |
| | Pata corta | GND |
| **Buzzer activo** | Pata `+` (la larga) | **GPIO 27** |
| | Pata `−` | GND |
| **Pulsador** | Una pata | **GPIO 13** |
| | La pata del lado contrario (en diagonal) | GND |
| **Módulo de relés** | VCC | **VIN (5 V)** |
| | GND | GND |
| | IN1 (calefacción) | **GPIO 26** |
| | IN2 (ventilador) | **GPIO 16** |
| | Puente JD-VCC / VCC | dejarlo puesto |

**Resistencia de 5 kΩ con dos de 10 kΩ:** ponga las dos resistencias una al lado de la otra en la protoboard,
con sus dos patas en las mismas filas: una fila conectada al cable amarillo de la sonda y la otra a 3V3.
Si con los 10 m de cable la sonda falla («--.-» en la pantalla), agregue una tercera en paralelo (3,3 kΩ).

**Cables largos de las sondas:** únalos a cables Dupont con los conectores de palanca. Corte un cable Dupont
macho-macho por la mitad, pele 1 cm de la punta y métala en el conector junto al cable de la sonda del mismo color.

**La placa en la protoboard:** la ESP32 es ancha y tapa casi toda la protoboard. Lo más cómodo es usar
cables Dupont **hembra-macho** desde las patas de la placa hasta la protoboard, y usar la protoboard
solo para las resistencias, los LED y las líneas de 3V3 y GND.

## El relé y la corriente de 110/220 V

⚠️ **Lo que se conecta del lado de los tornillos del relé (COM, NO, NC) es corriente de la casa y puede
matar.** Esa parte debe hacerla un electricista.

- Se usa **COM** y **NO** (normalmente abierto): el aparato solo se prende cuando el relé se activa.
- Cada relé aguanta 10 A. Revise el consumo del aparato (calefactor, focos infrarrojos, ventilador).
- **No sirve para criadoras a gas.** Para eso se necesita una válvula especial; no lo improvise.
- Los relés vienen **apagados**; se activan desde la app, en *Sensores → Calefacción y ventilador automáticos*.
- Si la sonda del redondel falla, el equipo apaga los dos relés y suena la alarma.

## Cargar el programa

1. Instale **Arduino IDE 2** (arduino.cc/en/software).
2. *Archivo → Preferencias → Gestor de URLs adicionales de tarjetas*, pegue
   `https://espressif.github.io/arduino-esp32/package_esp32_index.json`
3. *Herramientas → Placa → Gestor de tarjetas*: busque **esp32** (de Espressif) e instálelo.
4. *Herramientas → Administrar bibliotecas*: instale **OneWire**, **DallasTemperature**,
   **Adafruit SSD1306**, **Adafruit GFX Library**, **DHT sensor library** (Adafruit),
   **Adafruit Unified Sensor** y **ArduinoJson**. Si pregunta por dependencias, elija «Instalar todo».
5. Abra `sensores/esp32-granja/esp32-granja.ino`.
6. Arriba del archivo puede cambiar la clave del WiFi (`CLAVE_PROPIA`, mínimo 8 letras o números).
7. *Herramientas → Placa*: **ESP32 Dev Module**. *Puerto*: el que aparece al conectar el cable USB.
8. Pulse **Subir** (la flecha →). Si se queda en «Connecting…», mantenga apretado el botón **BOOT**
   de la placa hasta que empiece a subir.
9. *Herramientas → Monitor serie* a **115200**: debe decir `Sonda Redondel: 1 encontrada(s)` y
   `Sonda Galpon: 1 encontrada(s)`.

Si el computador no reconoce la placa, instale el controlador **CP210x** o **CH340**, según el chip
USB de su placa (está escrito en el chip pequeño junto al conector).

## Primera prueba

- Al encender, se prenden los tres LED y suena un pitido corto: luces y pito funcionan.
- La pantalla dice «Sin lote: abra la app» hasta la primera conexión con la app.
- Conecte el teléfono a la red WiFi **MiGranja-Sensores** (clave `pollos1234`). Si avisa que la red
  no tiene internet, elija **mantener la conexión**.
- En la app: *Hoy* o *☰ → Sensores del galpón → Leer sensores*. La app le manda al equipo la fecha,
  el día del lote y la tabla de temperaturas de la guía, y descarga las lecturas.
- También se pueden ver los valores desde cualquier navegador en `http://192.168.4.1`.

## Dónde poner cada cosa

- **Sonda Redondel:** a la altura de los pollitos (unos 5 cm sobre la cama), en el borde del círculo,
  **no** justo debajo de la fuente de calor. Amárrela para que no la picoteen ni la pisen.
- **Sonda Galpón:** en el centro del galpón, a unos 30 cm del piso, lejos de cortinas y de sol directo.
  Cuando se retire el círculo (día 10), puede llevar la sonda del redondel a otra zona del galpón.
- **Equipo (placa, pantalla, relés):** en una caja plástica cerrada, colgada fuera del alcance de las
  aves, lejos de bebederos y goteras. El amoníaco y la humedad dañan los circuitos.
- **DHT11:** debe quedar **fuera de la caja** o junto a unas ranuras, para medir el aire del galpón.

## Qué muestra el equipo

| Luz | Significa |
|---|---|
| 🟢 Verde | Todo bien |
| 🟡 Amarillo | Temperatura un poco fuera del rango, o humedad fuera de 50 a 80 % |
| 🔴 Rojo + pito | Más de 2 °C fuera del rango, o una sonda desconectada |

El pulsador (o el botón BOOT) silencia el pito 30 minutos; el LED rojo sigue prendido.

## Cómo guarda los datos

- Mide cada 10 segundos y guarda el promedio cada **10 minutos**, hasta **7 días**.
- Si se va la luz, el historial se pierde (la configuración del lote no).
- Después de un corte de luz, el día del lote queda aproximado hasta que la app vuelva a conectarse.
- La app pide los datos sola al abrir *Hoy* (como mucho cada 2 minutos) cuando el teléfono está en
  la red del equipo.

## Para programadores

Rutas HTTP del ESP32 (`http://192.168.4.1`):

| Ruta | Qué hace |
|---|---|
| `GET /api/estado` | Valores actuales, rango ideal, alarma y relés |
| `GET /api/lecturas?arranque=X&desde=N` | Muestras guardadas desde la N (200 por pedido). Filas `[seq, t, redondel, galpon, humedad]` en centésimas |
| `POST /api/config` | `{ahora, ingreso, tabla, calor, ventilador}`: hora local en segundos, inicio del lote, tabla de temperaturas y relés |
| `GET /` | Página sencilla con los valores |

En la app, `app/sensores.js` sincroniza y guarda las lecturas en la tabla `lecturas` con
`origen: 'sensor'` y `sensorId` (`redondel`, `galpon`, `humedad`). En Android usa el cliente HTTP
nativo de Capacitor (`android:usesCleartextTraffic="true"` permite hablar por `http` con el equipo).

## Ideas para después (con lo que sobra del kit)

- **Fotorresistencia:** comprobar el programa de luz (horas de luz y de oscuridad).
- **Sensor PIR:** aviso si entra un animal (comadrejas, perros) de noche.
- **Sensor de agua o caudalímetro** (no viene en el kit): consumo de agua diario, que la guía tabula.
- **Celda de carga + HX711** (no viene en el kit): pesaje automático.
