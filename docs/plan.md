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
`app/datos/guia.js` está redactado con valores de manejo estándar de pollo de engorde (Cobb/Ross).
**Pendiente:** cotejarlo con la guía de El Sitio Avícola
(`https://www.elsitioavicola.com/uploads/files/articles/16X22%20Pollo%20-%20FINAL.pdf`), que no se pudo
descargar desde el entorno de desarrollo. Para incorporarla:
1. Subir el PDF a `docs/fuentes/` del repositorio.
2. Pedir a Claude que lo extraiga y actualice `app/datos/guia.js`. Las pantallas, el chat y el plan
   de recordatorios se actualizan solos.

## Notificaciones
- Plan automático al crear un lote: preparar el galpón, precalentar, recepción, revisión de buches,
  pesajes semanales, vacunas (orientativas), cambios de alimento, luz, ayuno y venta. También un aviso
  diario a las 18:00 para «Anotar el día».
- Recordatorios propios: una vez, todos los días o cada semana.
- **Limitación de la versión web:** el aviso salta cuando la app está abierta o en segundo plano.
  Si el teléfono la cierra del todo, las tareas aparecen al abrirla (en «Hoy» y en «Avisos»).
- **Siguiente paso para avisos con la app cerrada:** empaquetar la misma app como APK de Android con
  Capacitor y su complemento `LocalNotifications`, que programa los avisos en el sistema del teléfono.
  No hace falta rehacer nada: `recordatorios.js` es el único archivo que cambia.

## Preparada para IoT
Todos los registros del día a día van a la tabla `lecturas`:

```
{ id, loteId, tipo, valor, fecha, hora, origen: 'manual' | 'sensor', sensorId }
tipo ∈ mortalidad | alimento | agua | temperatura | peso | (futuro: humedad, amoniaco)
```

Hoy se llenan a mano. Con IoT:
1. **Sensores:** ESP32 con temperatura y humedad (DHT22/SHT31), amoníaco (MQ-137), caudalímetro de agua
   y báscula (celda de carga + HX711).
2. **Centro local:** una Raspberry Pi en la granja recibe los datos por WiFi (MQTT), los guarda y sirve
   la app en la red local, sin depender de internet.
3. La app sincroniza las lecturas `origen: 'sensor'` desde la Raspberry, y las alertas de temperatura
   que ya existen funcionan igual.

## Ideas descartadas o aplazadas
- Integración con WhatsApp y facturas: no por ahora (uso personal).
- Ponedoras: fuera de alcance.
- Varios usuarios: no por ahora.
