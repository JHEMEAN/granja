// Conexión con los sensores del galpón (ESP32, ver sensores/esp32-granja).
// El ESP32 crea su propia red WiFi "MiGranja-Sensores" y responde en http://192.168.4.1
// - GET  /api/estado    temperaturas actuales, rango ideal, alarma y relé
// - GET  /api/lecturas  muestras guardadas (una cada 10 min, hasta 7 días)
// - POST /api/config    hora, día del lote, tabla de temperaturas de la guía y modo del relé
// Las muestras se guardan en la tabla `lecturas` con origen 'sensor'.

import { db } from './db.js';
import { TABLA_TEMPERATURA } from './datos/guia.js';
import { esNativo, fechaISO } from './recordatorios.js';

export const SONDAS = {
  redondel: { nombre: 'Redondel', tipo: 'temperatura', unidad: '°C', color: '#c2571a' },
  galpon: { nombre: 'Galpón', tipo: 'temperatura', unidad: '°C', color: '#2a6f86' },
  humedad: { nombre: 'Humedad', tipo: 'humedad', unidad: '%', color: '#6b5fb5' },
};

const CLAVE = 'sensores';
export function ajustes() {
  let a = {};
  try { a = JSON.parse(localStorage.getItem(CLAVE) || '{}'); } catch {}
  return { direccion: '192.168.4.1', ...a };
}
export function guardarAjustes(cambios) {
  try { localStorage.setItem(CLAVE, JSON.stringify({ ...ajustes(), ...cambios })); } catch {}
}

// Hora local expresada en segundos (el ESP32 no maneja zonas horarias).
const ahoraLocal = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 1000);
const inicioDelDia = (iso) => { const [a, m, d] = iso.split('-').map(Number); return Date.UTC(a, m - 1, d) / 1000; };

async function pedir(ruta, cuerpo) {
  const url = `http://${ajustes().direccion}${ruta}`;
  if (esNativo()) {
    // En Android se usa el cliente nativo: permite hablar con el ESP32 por http.
    const r = await window.Capacitor.nativePromise('CapacitorHttp', 'request', {
      url, method: cuerpo ? 'POST' : 'GET', headers: cuerpo ? { 'Content-Type': 'application/json' } : {},
      data: cuerpo, connectTimeout: 4000, readTimeout: 8000, responseType: 'json',
    });
    if (r.status >= 400) throw new Error('El sensor respondió con un error.');
    return typeof r.data === 'string' ? JSON.parse(r.data) : r.data;
  }
  const control = new AbortController();
  const espera = setTimeout(() => control.abort(), 5000);
  try {
    const r = await fetch(url, {
      method: cuerpo ? 'POST' : 'GET', signal: control.signal,
      body: cuerpo ? JSON.stringify(cuerpo) : undefined,
      headers: cuerpo ? { 'Content-Type': 'text/plain' } : undefined,
    });
    if (!r.ok) throw new Error('El sensor respondió con un error.');
    return await r.json();
  } finally {
    clearTimeout(espera);
  }
}

let ultimoEstado = null;
try { ultimoEstado = JSON.parse(localStorage.getItem('sensores-estado') || 'null'); } catch {}
export const estadoGuardado = () => ultimoEstado;

// Habla con el ESP32: le manda los datos del lote y descarga las muestras nuevas.
export async function sincronizar(lote) {
  let estado = await pedir('/api/estado');
  if (estado.equipo !== 'mi-granja-sensores') throw new Error('Ese equipo no es el sensor de Mi Granja.');

  const activo = lote && lote.estado !== 'cerrado' ? lote : null;
  const config = { ahora: ahoraLocal() };
  if (activo) {
    config.ingreso = inicioDelDia(activo.fechaIngreso);
    config.tabla = TABLA_TEMPERATURA.map((t) => [t.desde, Math.min(t.hasta, 999), t.min, t.max]);
  }
  const { calor, ventilador } = ajustes();
  if (calor != null) config.calor = calor;
  if (ventilador != null) config.ventilador = ventilador;
  estado = await pedir('/api/config', config);

  const a = ajustes();
  let desde = a.arranque === estado.arranque ? a.desde || 0 : 0;
  let nuevas = 0;
  for (let vuelta = 0; vuelta < 12; vuelta++) {
    const res = await pedir(`/api/lecturas?arranque=${estado.arranque}&desde=${desde}`);
    const ahoraMs = Date.now();
    const filas = [];
    for (const [seq, t, ...valores] of res.lecturas) {
      desde = seq + 1;
      if (!activo) continue;
      const cuando = new Date(ahoraMs - (res.uptime - t) * 1000);
      const fecha = fechaISO(cuando);
      if (fecha < activo.fechaIngreso) continue;
      const hora = cuando.toTimeString().slice(0, 5);
      valores.forEach((v, i) => {
        if (v == null) return;
        const sensorId = res.columnas[i];
        const tipo = SONDAS[sensorId]?.tipo || sensorId;
        filas.push({ id: `sensor-${res.arranque}-${seq}-${sensorId}`, loteId: activo.id, tipo, valor: v / 100, fecha, hora, origen: 'sensor', sensorId });
      });
    }
    await db.guardarVarios('lecturas', filas);
    nuevas += filas.length;
    if (!res.mas) break;
  }
  guardarAjustes({ arranque: estado.arranque, desde, ultima: Date.now() });
  ultimoEstado = { ...estado, leido: Date.now() };
  try { localStorage.setItem('sensores-estado', JSON.stringify(ultimoEstado)); } catch {}
  return { estado, nuevas };
}
// Activa o desactiva un relé automático: `cual` es 'calor' o 'ventilador'.
export async function cambiarRele(cual, activo, lote) {
  guardarAjustes({ [cual]: activo });
  return sincronizar(lote);
}

// Lectura automática y silenciosa (como mucho cada 2 minutos).
let ultimoIntento = 0, enCurso = null;
export function sincronizarSiToca(lote) {
  if (enCurso || Date.now() - ultimoIntento < 120000) return null;
  ultimoIntento = Date.now();
  enCurso = sincronizar(lote).catch(() => null).finally(() => { enCurso = null; });
  return enCurso;
}
