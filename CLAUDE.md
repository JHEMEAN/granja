# Mi Granja — instrucciones para Claude

App web instalable (PWA) en español para la crianza de pollo de engorde. Sin frameworks ni paso de compilación:
HTML + CSS + módulos JS en `app/`. Ver `docs/plan.md` para el alcance y las decisiones.

- Usuarios poco acostumbrados a la tecnología: textos cortos, tratamiento de «usted», botones grandes y nada de jerga técnica en la interfaz.
- Todo debe funcionar sin internet: nada de CDNs ni APIs externas en la app.
- El contenido de la guía vive solo en `app/datos/guia.js` (de ahí salen las pantallas, el chat y el plan de recordatorios).
- Los registros del día a día van a la tabla `lecturas` con `origen`, pensando en los sensores IoT.
- Al cambiar archivos de `app/`, sube `VERSION` en `app/sw.js` para que los teléfonos reciban la actualización.
- Probar: `cd app && python3 -m http.server 8080`.
- App de Android: proyecto Capacitor en `android/` (la web se copia con `npx cap sync android`). El APK lo compila GitHub Actions (`.github/workflows/apk.yml`); aquí no hay SDK de Android.
- En Android los complementos nativos se llaman con `window.Capacitor.nativePromise(plugin, método, opciones)` (no hay empaquetador).
- Sensores: programa del ESP32 en `sensores/esp32-granja/` (lo compila `.github/workflows/esp32.yml`; aquí no hay toolchain). La app lo lee con `app/sensores.js`. Si cambia el formato de `/api/*`, cambie los dos lados y `docs/sensores.md`.
