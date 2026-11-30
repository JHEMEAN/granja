# 🐔 Mi Granja

App para llevar la crianza de **pollo de engorde**: cuentas del lote, guía de crianza paso a paso,
un chat que responde con la información de la guía y recordatorios con aviso en el teléfono.

- **Funciona sin internet** y sin costos: todo queda guardado en el propio teléfono o computador.
- **Interfaz sencilla:** botones grandes, pocas opciones por pantalla y lenguaje de granja.
- **Preparada para IoT:** los registros (temperatura, agua, peso…) usan el mismo formato que usarán los sensores.

## Pantallas
| | |
|---|---|
| 🏠 **Hoy** | Día del lote, etapa en la que va, alertas (frío, calor, mortalidad), tareas de hoy y botones para anotar rápido |
| 📖 **Guía** | Etapas del lote (preparación → recepción → crecimiento → engorde → cierre), temas (bioseguridad, vacunas, enfermedades…) y tablas de referencia |
| 💬 **Preguntar** | Chat sin internet: busca la respuesta en la guía y muestra de qué parte salió |
| 💰 **Cuentas** | Ganancia, gastos por categoría, ventas, costo por pollo y por kilo, conversión, mortalidad e IEP |
| 🌡️ **Sensores** | Temperatura del redondel y del galpón, humedad, gráfica de 24 h y calefacción/ventilador automáticos (equipo ESP32) |
| 🔔 **Avisos** | Plan automático de la guía (vacunas, pesajes, cambios de alimento, ayuno…) y recordatorios propios |

## Cómo instalarla
- **Celular Android:** descargar `MiGranja.apk` de la pestaña **Actions** → «APK de Android» → última ejecución →
  *Artifacts*. Abrirlo en el teléfono y permitir «instalar apps de origen desconocido». Con la app de Android
  los avisos llegan aunque la app esté cerrada.
- **Computador:** versión web publicada con GitHub Pages (flujo «Versión web»). Se activa una vez en
  *Settings → Pages → Source: GitHub Actions*. Desde Chrome o Edge se puede instalar con «Instalar app».
- **Para probar en local:** `npm run servir` y abrir `http://localhost:8080`.

## Compilar el APK a mano (opcional)
Requiere Node 22, JDK 21 y el SDK de Android:

```bash
npm ci
npm run android:apk   # deja el APK en android/app/build/outputs/apk/debug/
```

## Estructura
```
app/
  index.html, estilos.css   interfaz
  app.js                    pantallas y cálculos
  db.js                     base de datos local (IndexedDB) + copia de seguridad
  buscador.js               el chat de la guía (búsqueda BM25 sin internet)
  recordatorios.js          plan automático y notificaciones
  datos/guia.js             contenido de la guía (única fuente: pantallas, chat y plan)
  sw.js, manifest           funcionamiento sin internet e instalación
docs/plan.md                diseño, decisiones y siguientes pasos (IoT)
docs/sensores.md            armado del equipo de sensores (conexiones, programa, instalación)
sensores/esp32-granja/      programa del ESP32 (Arduino)
android/                    proyecto Android generado con Capacitor (la app web va dentro)
assets/                     ícono y pantalla de inicio de la app Android
.github/workflows/          compilación del APK y publicación de la versión web
```
