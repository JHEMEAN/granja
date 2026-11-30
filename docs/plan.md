# Plan de la app «Mi Granja»

## Alcance acordado
- Solo **pollo de engorde**.
- Uso **personal**: sin conexión a WhatsApp ni a otros servicios por ahora.
- Debe funcionar **sin internet y sin costos** (incluido el chat).
- Uso en **celular y computador**.
- Interfaz sencilla y limpia para personas poco acostumbradas a la tecnología.
- App **provisional**: después se conectarán sensores (IoT) para registrar los datos automáticamente.

## La app organizada como una guía
El lote sabe en qué día va y abre la etapa que toca. Cada etapa reúne lo que dice la guía,
las tareas (recordatorios) y los registros del momento.

| Etapa | Días |
|---|---|
| Antes de la llegada | -30 a -1 |
| Recepción | 0 a 7 |
| Crecimiento | 8 a 24 |
| Engorde | 25 a la venta |
| Cierre del lote | después de la venta |

## Chat «Pregúntele a la guía»
- **Ahora:** búsqueda inteligente sin internet (BM25 con raíces de palabras en español y sinónimos del campo:
  «comida» encuentra «alimento», «muriendo» encuentra «mortalidad»…). Muestra el texto exacto de la guía y de qué
  sección salió. **No inventa respuestas**, algo importante en temas de salud animal.
- **Después (opcional):** un modelo de IA pequeño que corra en local (por ejemplo en la Raspberry Pi del IoT)
  y redacte la respuesta usando esos mismos fragmentos.

## Contenido de la guía
Fuente principal: **«Guía Práctica para el Productor de Pollos Parrilleros»**, Ministerio de Agricultura y
Ganadería del Paraguay (MAG), proyecto AIESRP con fondos de la Unión Europea, 2014
(`docs/fuentes/guia-pollos-parrilleros-MAG-2014.pdf`).

Se tomó de la guía: temperatura de confort por semana, humedad, pesos de referencia (días 7 a 42), consumo
diario de balanceado, consumo de agua por cada 100 pollos, tipos de balanceado (iniciador días 1-20, crecimiento
21-30, terminador 31 a la venta), calendario sanitario (vitaminas, Newcastle HB1 + Gumboro día 7, Gumboro día 14,
La Sota día 21), reglas de vacunación, bioseguridad, fosa y compost, medicamentos y registros, instalaciones,
densidad (8 a 10 aves/m²), bienestar animal y trazabilidad.

La guía **no** trata algunos temas que la app necesita; se añadieron como **complemento** (prácticas estándar)
y la app los marca así: programa de luz, señales de frío o calor, ayuno antes de la venta, síntomas de
enfermedades comunes, cama, conversión e IEP. Cada sección de `app/datos/guia.js` lleva `fuente: 'guia'` (con su
página) o `fuente: 'complemento'`.

## Notificaciones
- Plan automático al crear un lote: preparar el galpón, precalentar, recepción, revisión de buches,
  pesajes semanales, vacunas (orientativas), cambios de alimento, luz, ayuno y venta. También un aviso
  diario a las 18:00 para «Anotar el día».
- Recordatorios propios: una vez, todos los días o cada semana.
- **Limitación de la versión web:** el aviso salta cuando la app está abierta o en segundo plano.
  Si el teléfono la cierra del todo, las tareas aparecen al abrirla (en «Hoy» y en «Avisos»).
- **App de Android (hecho):** la misma app empaquetada con Capacitor. `recordatorios.js` detecta que corre
  dentro de Android y programa los avisos de los próximos 30 días en el sistema con `LocalNotifications`,
  así llegan aunque la app esté cerrada (y se reprograman tras reiniciar el teléfono).

## Preparada para IoT
Todos los registros del día a día van a la tabla `lecturas`:

```
{ id, loteId, tipo, valor, fecha, hora, origen: 'manual' | 'sensor', sensorId }
tipo ∈ mortalidad | alimento | agua | temperatura | peso | (futuro: humedad, amoniaco)
```

Hoy se llenan a mano y, con el equipo de sensores, también solas.

**Equipo de sensores (hecho, ver `docs/sensores.md`):** ESP32 con 2 sondas DS18B20 (redondel y galpón),
DHT11 (humedad), pantalla OLED, semáforo de LEDs, buzzer, pulsador y relé de 2 canales (calefacción y
ventilador automáticos). Crea su propia red WiFi; la app de Android descarga las lecturas (cada 10 min,
hasta 7 días) y le manda el día del lote y la tabla de temperaturas de la guía.

**Siguientes pasos posibles:** caudalímetro de agua, báscula (celda de carga + HX711), sensor de amoníaco,
fotorresistencia para el programa de luz y PIR contra depredadores.

## Ideas descartadas o aplazadas
- Integración con WhatsApp y facturas: no por ahora (uso personal).
- Ponedoras: fuera de alcance.
- Varios usuarios: no por ahora.
