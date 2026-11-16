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
| 🔔 **Avisos** | Plan automático de la guía (vacunas, pesajes, cambios de alimento, ayuno…) y recordatorios propios |

## Cómo abrirla
Es una app web instalable (PWA). Para probarla en el computador:

```bash
cd app && python3 -m http.server 8080
```

Abra `http://localhost:8080`. Para instalarla en el celular hay que publicarla en una dirección `https`
(por ejemplo GitHub Pages) y, desde Chrome, tocar **«Agregar a la pantalla principal»**.
Desde ese momento funciona sin internet.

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
```
