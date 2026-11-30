// Almacenamiento local (IndexedDB). Todo queda en el dispositivo, sin internet.
//
// Tablas:
//   lotes          {id, nombre, fechaIngreso, cantidad, raza, precioPollito, galpon, edadVenta, estado}
//   movimientos    {id, loteId, tipo: 'gasto'|'venta', categoria, descripcion, cantidad, kg, monto, fecha}
//   lecturas       {id, loteId, tipo, valor, fecha, hora, origen: 'manual'|'sensor', sensorId}
//   recordatorios  {id, loteId, titulo, detalle, fecha, hora, repetir, hecho, ultimoHecho, notificado, origen, guia}
//
// `lecturas` está pensada para el IoT: hoy se llena a mano (origen 'manual');
// mañana los sensores escribirán en la misma tabla (origen 'sensor').

const NOMBRE = 'granja';
const VERSION = 1;
export const TABLAS = ['lotes', 'movimientos', 'lecturas', 'recordatorios'];

let conexion;
function abrir() {
  if (!conexion) {
    conexion = new Promise((ok, falla) => {
      const r = indexedDB.open(NOMBRE, VERSION);
      r.onupgradeneeded = () => {
        const d = r.result;
        for (const t of TABLAS) {
          if (!d.objectStoreNames.contains(t)) {
            const os = d.createObjectStore(t, { keyPath: 'id' });
            if (t !== 'lotes') os.createIndex('loteId', 'loteId');
          }
        }
      };
      r.onsuccess = () => ok(r.result);
      r.onerror = () => falla(r.error);
    });
  }
  return conexion;
}

async function operar(tabla, modo, fn) {
  const d = await abrir();
  return new Promise((ok, falla) => {
    const t = d.transaction(tabla, modo);
    const peticion = fn(t.objectStore(tabla));
    t.oncomplete = () => ok(peticion ? peticion.result : undefined);
    t.onerror = () => falla(t.error);
  });
}

export function uid() {
  return crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2);
}

export const db = {
  todos: (tabla) => operar(tabla, 'readonly', (os) => os.getAll()),
  obtener: (tabla, id) => operar(tabla, 'readonly', (os) => os.get(id)),
  async guardar(tabla, obj) {
    if (!obj.id) obj.id = uid();
    await operar(tabla, 'readwrite', (os) => os.put(obj));
    return obj;
  },
  // Guarda muchos registros en una sola operación (lecturas de sensores).
  async guardarVarios(tabla, lista) {
    if (!lista.length) return;
    await operar(tabla, 'readwrite', (os) => { for (const o of lista) os.put(o); });
  },
  borrar: (tabla, id) => operar(tabla, 'readwrite', (os) => os.delete(id)),
  porLote: (tabla, loteId) => operar(tabla, 'readonly', (os) => os.index('loteId').getAll(loteId)),

  // Copia de seguridad completa en un objeto JSON.
  async exportar() {
    const copia = { app: 'granja', version: VERSION, fecha: new Date().toISOString() };
    for (const t of TABLAS) copia[t] = await db.todos(t);
    return copia;
  },
  async importar(copia) {
    if (copia?.app !== 'granja') throw new Error('El archivo no es una copia de esta app.');
    for (const t of TABLAS) {
      await operar(t, 'readwrite', (os) => os.clear());
      for (const fila of copia[t] || []) await operar(t, 'readwrite', (os) => os.put(fila));
    }
  },
};
