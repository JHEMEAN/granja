// Recordatorios y notificaciones.
// - Plan automático: al crear un lote se generan las tareas de la guía (PLAN_TAREAS).
// - Recordatorios propios: una vez, todos los días o cada semana.
// - Avisos: notificación del sistema cuando llega la hora (con la app abierta o en
//   segundo plano). Para avisos con la app totalmente cerrada hay que empaquetarla
//   como app Android (ver docs/plan.md, sección Notificaciones).

import { db, uid } from './db.js';
import { PLAN_TAREAS } from './datos/guia.js';

const z = (n) => String(n).padStart(2, '0');
export const fechaISO = (d) => `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
export const hoyISO = () => fechaISO(new Date());
export const diasEntre = (a, b) => Math.round((new Date(b + 'T12:00') - new Date(a + 'T12:00')) / 86400000);
export function sumarDias(iso, n) {
  const d = new Date(iso + 'T12:00');
  d.setDate(d.getDate() + n);
  return fechaISO(d);
}
const horaActual = () => { const d = new Date(); return `${z(d.getHours())}:${z(d.getMinutes())}`; };

export async function generarPlan(lote) {
  const venta = lote.edadVenta || 42;
  for (const t of PLAN_TAREAS) {
    const dia = t.venta !== undefined ? venta + t.venta : t.dia;
    if (t.dia !== undefined && t.dia >= venta - 1) continue; // tareas que ya no aplican si se vende antes
    const fecha = sumarDias(lote.fechaIngreso, dia);
    await db.guardar('recordatorios', {
      id: uid(), loteId: lote.id, titulo: t.titulo, detalle: t.detalle, guia: t.guia,
      fecha, hora: t.hora, repetir: 'no',
      // Si el lote se registra cuando ya empezó, lo anterior a hoy no se marca como atrasado.
      hecho: fecha < hoyISO(), ultimoHecho: null, notificado: null, origen: 'plan',
    });
  }
  await db.guardar('recordatorios', {
    id: uid(), loteId: lote.id, titulo: 'Anotar el día', detalle: 'Muertos, comida y temperatura de hoy.',
    fecha: lote.fechaIngreso, hora: '18:00', repetir: 'diario', hasta: sumarDias(lote.fechaIngreso, venta),
    hecho: false, ultimoHecho: null, notificado: null, origen: 'plan',
  });
}

// ¿Este recordatorio toca en la fecha `dia`?
export function tocaEl(r, dia) {
  if (r.hasta && dia > r.hasta) return false;
  const d = diasEntre(r.fecha, dia);
  if (d < 0) return false;
  if (r.repetir === 'diario') return true;
  if (r.repetir === 'semanal') return d % 7 === 0;
  return d === 0;
}

export function estaHecho(r, dia) {
  return r.repetir === 'no' ? r.hecho : r.ultimoHecho === dia;
}

async function activos() {
  const [todos, lotes] = await Promise.all([db.todos('recordatorios'), db.todos('lotes')]);
  const cerrados = new Set(lotes.filter((l) => l.estado === 'cerrado').map((l) => l.id));
  return todos.filter((r) => !r.loteId || !cerrados.has(r.loteId));
}

const orden = (a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora);

// Tareas de hoy y atrasadas sin hacer.
export async function pendientes() {
  const hoy = hoyISO();
  return (await activos())
    .filter((r) => (r.repetir === 'no' ? !r.hecho && r.fecha <= hoy : tocaEl(r, hoy) && !estaHecho(r, hoy)))
    .map((r) => ({ ...r, atrasado: r.repetir === 'no' && r.fecha < hoy }))
    .sort(orden);
}

// Próximos días (sin contar hoy).
export async function proximos(dias = 14) {
  const hoy = hoyISO();
  const out = [];
  for (const r of await activos()) {
    for (let i = 1; i <= dias; i++) {
      const d = sumarDias(hoy, i);
      if (tocaEl(r, d) && r.repetir !== 'diario') { out.push({ ...r, fecha: d }); if (r.repetir === 'no') break; }
    }
  }
  return out.sort(orden);
}

export async function marcarHecho(id, hecho = true) {
  const r = await db.obtener('recordatorios', id);
  if (!r) return;
  if (r.repetir === 'no') r.hecho = hecho;
  else r.ultimoHecho = hecho ? hoyISO() : null;
  await db.guardar('recordatorios', r);
}

// ---------------------------------------------------------------------------
// Notificaciones
//  - App de Android (Capacitor): se programan en el sistema del teléfono con el
//    complemento LocalNotifications, así llegan aunque la app esté cerrada.
//  - Navegador: aviso del sistema cuando la app está abierta o en segundo plano.
// ---------------------------------------------------------------------------
export const esNativo = () => window.Capacitor?.isNativePlatform?.() === true;
const nativo = (metodo, opciones) => window.Capacitor.nativePromise('LocalNotifications', metodo, opciones);
let permisoNativo = 'prompt';

export const avisosDisponibles = () => esNativo() || 'Notification' in window;
export const avisosActivos = () =>
  esNativo() ? permisoNativo === 'granted' : 'Notification' in window && Notification.permission === 'granted';

// Número entero estable a partir de un texto (el sistema pide ids numéricos).
function idNumerico(texto) {
  let h = 7;
  for (let i = 0; i < texto.length; i++) h = (h * 31 + texto.charCodeAt(i)) | 0;
  return Math.abs(h) % 2000000000 || 1;
}

export async function pedirPermiso() {
  if (esNativo()) {
    const r = await nativo('requestPermissions');
    permisoNativo = r.display;
    if (permisoNativo === 'granted') {
      await nativo('schedule', { notifications: [{ id: 1, title: 'Avisos activados', body: 'Le avisaremos aquí cuando toque una tarea.', schedule: { at: new Date(Date.now() + 2000).toISOString() } }] });
      await sincronizarNativo();
    }
    return permisoNativo;
  }
  if (!avisosDisponibles()) return 'no-disponible';
  const p = await Notification.requestPermission();
  if (p === 'granted') await mostrar('Avisos activados', 'Le avisaremos aquí cuando toque una tarea.', 'prueba');
  return p;
}

// Reprograma en el teléfono los avisos de los próximos 30 días.
async function sincronizarNativo() {
  if (permisoNativo !== 'granted') return;
  const pendientesSistema = (await nativo('getPending')).notifications || [];
  if (pendientesSistema.length) await nativo('cancel', { notifications: pendientesSistema.map((n) => ({ id: n.id })) });
  const hoy = hoyISO(), ahora = new Date(), lista = [];
  for (const r of await activos()) {
    if (r.repetir === 'no' && r.hecho) continue;
    for (let i = 0; i <= 30; i++) {
      const dia = sumarDias(hoy, i);
      if (!tocaEl(r, dia) || (i === 0 && estaHecho(r, dia))) continue;
      const cuando = new Date(`${dia}T${r.hora}:00`);
      if (cuando <= ahora) continue;
      lista.push({
        id: idNumerico(r.id + dia), title: '🐔 ' + r.titulo, body: r.detalle || 'Toque para abrir la app.',
        schedule: { at: cuando.toISOString(), allowWhileIdle: true }, cuando,
      });
    }
  }
  lista.sort((a, b) => a.cuando - b.cuando);
  const notifications = lista.slice(0, 60).map(({ cuando, ...n }) => n);
  if (notifications.length) await nativo('schedule', { notifications });
}

async function mostrar(titulo, cuerpo, etiqueta) {
  const opciones = { body: cuerpo, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: etiqueta, data: { url: './#/hoy' } };
  const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : null;
  if (reg) await reg.showNotification(titulo, opciones);
  else new Notification(titulo, opciones);
}

// Navegador: revisa si algún recordatorio ya llegó a su hora y no se ha avisado.
// Android: vuelve a programar los avisos (se llama cada vez que algo cambia).
let esperaNativo, revisando = false;
export async function revisarAvisos() {
  if (esNativo()) {
    clearTimeout(esperaNativo);
    esperaNativo = setTimeout(() => sincronizarNativo().catch(() => {}), 800);
    return;
  }
  if (!avisosActivos() || revisando) return;
  revisando = true;
  try {
  const hoy = hoyISO(), ahora = horaActual();
  for (const r of await activos()) {
    if (estaHecho(r, hoy)) continue;
    const ocurre = r.repetir === 'no' ? r.fecha <= hoy : tocaEl(r, hoy);
    if (!ocurre || ((r.fecha === hoy || r.repetir !== 'no') && r.hora > ahora)) continue;
    const clave = r.repetir === 'no' ? r.fecha : hoy;
    if (r.notificado === clave) continue;
    await mostrar('🐔 ' + r.titulo, r.detalle || 'Toque para abrir la app.', r.id);
    r.notificado = clave;
    await db.guardar('recordatorios', r);
  }
  } finally { revisando = false; }
}

export async function iniciarAvisos() {
  if (esNativo()) {
    try { permisoNativo = (await nativo('checkPermissions')).display; } catch {}
    revisarAvisos();
    return;
  }
  revisarAvisos();
  setInterval(revisarAvisos, 60 * 1000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) revisarAvisos(); });
}
