import { db, uid } from './db.js';
import {
  ETAPAS, TEMAS, TABLA_TEMPERATURA, TABLA_PESO, TABLA_AGUA, BALANCEADOS, HUMEDAD, AVISO_REFERENCIA, FUENTE,
  etapaPorDia, temperaturaIdeal, referenciaDia, aguaIdeal, balanceadoPorDia, fragmentosGuia,
} from './datos/guia.js';
import { crearBuscador } from './buscador.js';
import * as rec from './recordatorios.js';
import * as sens from './sensores.js';

const { hoyISO, diasEntre, sumarDias } = rec;
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const num = (n, d = 1) => (n == null || !isFinite(n) ? '—' : Number(n).toLocaleString('es-CO', { maximumFractionDigits: d }));
const dinero = (n) => (n < 0 ? '- ' : '') + '$ ' + Math.round(Math.abs(n || 0)).toLocaleString('es-CO');
const fechaCorta = (iso) => new Date(iso + 'T12:00').toLocaleDateString('es', { day: 'numeric', month: 'short' });
const fechaLarga = (iso) => new Date(iso + 'T12:00').toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' });
const horaAhora = () => new Date().toTimeString().slice(0, 5);

const buscador = crearBuscador(fragmentosGuia());

const CATEGORIAS_GASTO = [
  ['alimento', '🌾 Alimento'], ['vacunas', '💉 Vacunas y medicinas'], ['cama', '🪵 Cama'],
  ['calefaccion', '🔥 Gas / calefacción'], ['servicios', '💡 Luz y agua'], ['mano_obra', '👷 Mano de obra'],
  ['transporte', '🚚 Transporte'], ['equipo', '🧰 Equipos'], ['otro', '📦 Otro'],
];
const nombreCategoria = (c) => (CATEGORIAS_GASTO.find((x) => x[0] === c) || [c, c])[1];

const REGISTROS = {
  mortalidad: { icono: '💀', titulo: 'Aves muertas', pregunta: '¿Cuántas aves murieron?', unidad: 'aves', decimales: false },
  alimento: { icono: '🌾', titulo: 'Comida', pregunta: '¿Cuántos kilos de comida les dio?', unidad: 'kg', decimales: true, ayuda: 'Un bulto suele pesar 40 kg.' },
  agua: { icono: '💧', titulo: 'Agua', pregunta: '¿Cuántos litros de agua tomaron?', unidad: 'litros', decimales: true },
  temperatura: { icono: '🌡️', titulo: 'Temperatura', pregunta: '¿Qué temperatura hay en el galpón?', unidad: '°C', decimales: true },
  peso: { icono: '⚖️', titulo: 'Peso promedio', pregunta: '¿Cuánto pesan en promedio?', unidad: 'gramos', decimales: false, ayuda: 'Pese el 10 % del lote al azar y saque el promedio en gramos (1 kg = 1000 g).' },
};
const TIPOS_SANIDAD = [['vacuna', '💉 Vacuna'], ['vitaminas', '🧪 Vitaminas'], ['medicamento', '💊 Medicamento'], ['antiparasitario', '🪱 Antiparasitario']];
const VIAS = [['agua', 'En el agua'], ['ojo', 'Gota en el ojo'], ['alimento', 'En el alimento'], ['inyeccion', 'Inyección'], ['otra', 'Otra']];
const etiqueta = (lista, v) => (lista.find((x) => x[0] === v) || [v, v])[1];

// Marca de dónde sale cada parte de la guía.
function marcaFuente(s) {
  return s.fuente === 'guia'
    ? `<span class="fuente-guia">📗 Guía MAG${s.pag ? ', pág. ' + esc(s.pag) : ''}</span>`
    : '<span class="fuente-comp">➕ Complemento (no está en la guía)</span>';
}

// ---------------------------------------------------------------------------
// Datos y cálculos del lote
// ---------------------------------------------------------------------------
async function lotes() {
  return (await db.todos('lotes')).sort((a, b) => b.fechaIngreso.localeCompare(a.fechaIngreso));
}

async function loteActivo() {
  const todos = await lotes();
  let id = null;
  try { id = localStorage.getItem('loteActivo'); } catch {}
  return todos.find((l) => l.id === id) || todos.find((l) => l.estado !== 'cerrado') || null;
}

function elegirLote(id) {
  try { localStorage.setItem('loteActivo', id); } catch {}
}

async function resumen(lote) {
  const [movs, lecs] = await Promise.all([db.porLote('movimientos', lote.id), db.porLote('lecturas', lote.id)]);
  const hoy = hoyISO();
  const dia = diasEntre(lote.fechaIngreso, lote.estado === 'cerrado' && lote.fechaCierre ? lote.fechaCierre : hoy);
  const suma = (arr, k) => arr.reduce((s, x) => s + (Number(x[k]) || 0), 0);
  const deTipo = (t) => lecs.filter((l) => l.tipo === t);

  const muertos = suma(deTipo('mortalidad'), 'valor');
  const muertosHoy = suma(deTipo('mortalidad').filter((l) => l.fecha === hoy), 'valor');
  const ventas = movs.filter((m) => m.tipo === 'venta');
  const gastos = movs.filter((m) => m.tipo === 'gasto');
  const vendidas = suma(ventas, 'cantidad');
  const kgVendidos = suma(ventas, 'kg');
  const vivas = lote.cantidad - muertos - vendidas;

  const costoPollitos = (lote.precioPollito || 0) * lote.cantidad;
  const porCategoria = { pollitos: costoPollitos };
  for (const g of gastos) porCategoria[g.categoria] = (porCategoria[g.categoria] || 0) + Number(g.monto || 0);
  const totalGastos = Object.values(porCategoria).reduce((a, b) => a + b, 0);
  const ingresos = suma(ventas, 'monto');

  const pesos = deTipo('peso').sort((a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora));
  const ultimoPeso = pesos[pesos.length - 1] || null;
  const temps = deTipo('temperatura').sort((a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora));
  const ultimaTemp = temps[temps.length - 1] || null;

  const kgAlimentoConsumido = suma(deTipo('alimento'), 'valor');
  const kgAlimentoComprado = suma(gastos.filter((g) => g.categoria === 'alimento'), 'kg');
  const kgAlimento = kgAlimentoConsumido || kgAlimentoComprado;

  // Kilos de pollo producidos: lo vendido + lo que sigue vivo (según el último peso).
  const kgEnPie = ultimoPeso && vivas > 0 ? (vivas * ultimoPeso.valor) / 1000 : 0;
  const kgProducidos = kgVendidos + kgEnPie;
  const conversion = kgAlimento && kgProducidos ? kgAlimento / kgProducidos : null;

  const pctMortalidad = lote.cantidad ? (muertos / lote.cantidad) * 100 : 0;
  const producidas = lote.cantidad - muertos;
  const pesoPromVenta = vendidas ? kgVendidos / vendidas : ultimoPeso ? ultimoPeso.valor / 1000 : null;
  const iep = vendidas && conversion && pesoPromVenta && dia > 0 ? ((100 - pctMortalidad) * pesoPromVenta) / (dia * conversion) * 100 : null;

  return {
    dia, movs, lecs, gastos, ventas, muertos, muertosHoy, vendidas, kgVendidos, vivas,
    porCategoria, totalGastos, ingresos, ganancia: ingresos - totalGastos,
    costoPorPollo: producidas > 0 ? totalGastos / producidas : null,
    costoPorKg: kgProducidos ? totalGastos / kgProducidos : null,
    kgAlimento, conversion, pctMortalidad, iep, ultimoPeso, ultimaTemp,
  };
}

// Semáforos: verde, amarillo o rojo con una frase sencilla.
function semaforoTemperatura(valor, dia) {
  const t = temperaturaIdeal(dia);
  if (valor < t.min - 2) return ['rojo', `Hace mucho frío para su edad. Lo ideal: ${t.min} a ${t.max} °C.`];
  if (valor < t.min) return ['amarillo', `Un poco frío. Lo ideal: ${t.min} a ${t.max} °C.`];
  if (valor > t.max + 2) return ['rojo', `Hace mucho calor para su edad. Lo ideal: ${t.min} a ${t.max} °C.`];
  if (valor > t.max) return ['amarillo', `Un poco caliente. Lo ideal: ${t.min} a ${t.max} °C.`];
  return ['verde', `Bien. Lo ideal: ${t.min} a ${t.max} °C.`];
}
function semaforoPeso(gramos, dia) {
  const ref = referenciaDia(dia).peso;
  const pct = (gramos / ref) * 100;
  const txt = `La referencia para el día ${dia} es de unos ${num(ref, 0)} g.`;
  if (pct >= 90) return ['verde', `Buen peso. ${txt}`];
  if (pct >= 80) return ['amarillo', `Un poco bajo. ${txt}`];
  return ['rojo', `Peso bajo. ${txt} Revise comida, agua y temperatura.`];
}
function semaforoMortalidad(r, lote) {
  const pctHoy = (r.muertosHoy / lote.cantidad) * 100;
  if (pctHoy > 0.5) return ['rojo', 'Hoy murieron más aves de lo normal. Si sigue así, llame al veterinario.'];
  if (r.dia <= 7 && r.pctMortalidad > 1) return ['amarillo', 'Más del 1 % de muertes en la primera semana. Revise el calor y el agua.'];
  if (r.pctMortalidad > 5) return ['amarillo', 'La mortalidad del lote pasa del 5 %.'];
  return ['verde', 'Mortalidad dentro de lo normal.'];
}

// ---------------------------------------------------------------------------
// Utilidades de interfaz
// ---------------------------------------------------------------------------
let temporizadorAviso;
function aviso(texto, deshacer) {
  const el = $('#aviso');
  el.innerHTML = `<span class="crece">${esc(texto)}</span>${deshacer ? '<button type="button">Deshacer</button>' : ''}`;
  el.classList.add('ver');
  clearTimeout(temporizadorAviso);
  if (deshacer) $('button', el).onclick = async () => { el.classList.remove('ver'); await deshacer(); render(); };
  temporizadorAviso = setTimeout(() => el.classList.remove('ver'), deshacer ? 7000 : 4000);
}

// Formulario en ventana. `campos`: [{nombre, etiqueta, tipo, valor, opciones, ayuda, requerido, paso}]
function formulario({ titulo, texto, campos, botonGuardar = 'Guardar', alGuardar }) {
  const modal = $('#modal');
  const html = campos.map((c) => {
    const id = 'f_' + c.nombre;
    const ayuda = c.ayuda ? `<div class="ayuda">${esc(c.ayuda)}</div>` : '';
    if (c.tipo === 'select')
      return `<label for="${id}">${esc(c.etiqueta)}</label><select id="${id}" name="${c.nombre}">${c.opciones
        .map(([v, t]) => `<option value="${esc(v)}" ${v === c.valor ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>${ayuda}`;
    if (c.tipo === 'checkbox')
      return `<label class="casilla"><input type="checkbox" name="${c.nombre}" ${c.valor ? 'checked' : ''}> ${esc(c.etiqueta)}</label>${ayuda}`;
    const extra = c.tipo === 'number'
      ? `inputmode="${c.paso === 1 ? 'numeric' : 'decimal'}" step="${c.paso || 'any'}" min="${c.min ?? 0}"`
      : '';
    return `<label for="${id}">${esc(c.etiqueta)}</label><input id="${id}" name="${c.nombre}" type="${c.tipo || 'text'}" ${extra}
      value="${esc(c.valor ?? '')}" ${c.requerido ? 'required' : ''} placeholder="${esc(c.placeholder || '')}">${ayuda}`;
  }).join('');
  modal.innerHTML = `<form method="dialog"><h2>${esc(titulo)}</h2>${texto ? `<p>${esc(texto)}</p>` : ''}${html}
    <div class="acciones"><button type="button" class="btn" data-cerrar>Cancelar</button>
    <button type="submit" class="btn primario">${esc(botonGuardar)}</button></div></form>`;
  const form = $('form', modal);
  $('[data-cerrar]', modal).onclick = () => modal.close();
  form.onsubmit = async (e) => {
    e.preventDefault();
    const vals = {};
    for (const c of campos) {
      const el = form.elements[c.nombre];
      vals[c.nombre] = c.tipo === 'checkbox' ? el.checked : c.tipo === 'number' ? (el.value === '' ? null : Number(el.value)) : el.value.trim();
    }
    const ok = await alGuardar(vals);
    if (ok !== false) { modal.close(); render(); }
  };
  modal.showModal();
  const primero = $('input:not([type=checkbox]), select', modal);
  if (primero) setTimeout(() => primero.focus(), 50);
}

function confirmar(titulo, texto, botonSi, alAceptar) {
  const modal = $('#modal');
  modal.innerHTML = `<h2>${esc(titulo)}</h2><p>${esc(texto)}</p>
    <div class="acciones"><button class="btn" data-no>No</button><button class="btn primario" data-si>${esc(botonSi)}</button></div>`;
  $('[data-no]', modal).onclick = () => modal.close();
  $('[data-si]', modal).onclick = async () => { modal.close(); await alAceptar(); render(); };
  modal.showModal();
}

// ---------------------------------------------------------------------------
// Acciones
// ---------------------------------------------------------------------------
async function registrar(tipo) {
  const lote = await loteActivo();
  if (!lote) return (location.hash = '#/lote-nuevo');
  const cfg = REGISTROS[tipo];
  const dia = diasEntre(lote.fechaIngreso, hoyISO());
  let ayuda = cfg.ayuda || '';
  if (tipo === 'temperatura') { const t = temperaturaIdeal(dia); ayuda = `Para el día ${dia}, lo ideal es de ${t.min} a ${t.max} °C.`; }
  const vivas = (await resumen(lote)).vivas;
  if (tipo === 'alimento') ayuda += ` Según la guía, hoy unos ${num((referenciaDia(dia).diario * vivas) / 1000, 0)} kg para todo el lote (${balanceadoPorDia(dia).nombre.toLowerCase()}).`;
  if (tipo === 'agua') ayuda = `Según la guía, hoy unos ${num(aguaIdeal(dia, vivas), 0)} litros para todo el lote (más si hace calor).`;
  if (tipo === 'peso') ayuda += ` Meta de la guía para el día ${dia}: unos ${num(referenciaDia(dia).peso, 0)} g.`;
  const campos = [
    { nombre: 'valor', etiqueta: `${cfg.pregunta} (${cfg.unidad})`, tipo: 'number', paso: cfg.decimales ? 'any' : 1, requerido: true, ayuda, min: tipo === 'temperatura' ? -10 : 0 },
  ];
  if (tipo === 'mortalidad') campos.push({ nombre: 'motivo', etiqueta: 'Motivo (si lo sabe)', placeholder: 'Ej.: calor, aplastados, enfermos…' });
  campos.push({ nombre: 'fecha', etiqueta: 'Fecha', tipo: 'date', valor: hoyISO() });
  formulario({
    titulo: `${cfg.icono} ${cfg.titulo}`,
    campos,
    alGuardar: async ({ valor, fecha, motivo }) => {
      if (valor == null || valor < 0 && tipo !== 'temperatura') return false;
      const l = await db.guardar('lecturas', { id: uid(), loteId: lote.id, tipo, valor, ...(motivo ? { motivo } : {}), fecha: fecha || hoyISO(), hora: horaAhora(), origen: 'manual', sensorId: null });
      let msg = `Guardado: ${num(valor)} ${cfg.unidad}.`;
      const d = diasEntre(lote.fechaIngreso, l.fecha);
      if (tipo === 'temperatura') msg = semaforoTemperatura(valor, d)[1];
      if (tipo === 'peso') msg = semaforoPeso(valor, d)[1];
      aviso(msg, () => db.borrar('lecturas', l.id));
    },
  });
}

async function nuevaSanidad() {
  const lote = await loteActivo();
  if (!lote) return (location.hash = '#/lote-nuevo');
  formulario({
    titulo: '💉 Vacuna o medicina',
    texto: 'La guía pide anotar cada vacuna y cada medicamento aplicado.',
    campos: [
      { nombre: 'clase', etiqueta: '¿Qué aplicó?', tipo: 'select', opciones: TIPOS_SANIDAD, valor: 'vacuna' },
      { nombre: 'producto', etiqueta: 'Nombre del producto', requerido: true, placeholder: 'Ej.: Newcastle La Sota' },
      { nombre: 'via', etiqueta: '¿Cómo lo aplicó?', tipo: 'select', opciones: VIAS, valor: 'agua' },
      { nombre: 'dosis', etiqueta: 'Dosis y cantidad (opcional)', placeholder: 'Ej.: 1 frasco de 1.000 dosis' },
      { nombre: 'motivo', etiqueta: 'Motivo o receta (opcional)', placeholder: 'Ej.: calendario, receta del Dr. …' },
      { nombre: 'responsable', etiqueta: '¿Quién lo aplicó? (opcional)' },
      { nombre: 'fecha', etiqueta: 'Fecha', tipo: 'date', valor: hoyISO() },
    ],
    alGuardar: async (v) => {
      if (!v.producto) return false;
      const l = await db.guardar('lecturas', { id: uid(), loteId: lote.id, tipo: 'sanidad', valor: null, ...v, fecha: v.fecha || hoyISO(), hora: horaAhora(), origen: 'manual', sensorId: null });
      aviso(`Anotado: ${v.producto}.`, () => db.borrar('lecturas', l.id));
    },
  });
}

async function nuevoGasto() {
  const lote = await loteActivo();
  if (!lote) return (location.hash = '#/lote-nuevo');
  formulario({
    titulo: '➖ Anotar un gasto',
    campos: [
      { nombre: 'categoria', etiqueta: '¿En qué gastó?', tipo: 'select', opciones: CATEGORIAS_GASTO, valor: 'alimento' },
      { nombre: 'monto', etiqueta: '¿Cuánto pagó? ($)', tipo: 'number', paso: 'any', requerido: true },
      { nombre: 'kg', etiqueta: 'Si es alimento: ¿cuántos kilos compró?', tipo: 'number', paso: 'any', ayuda: 'Opcional. Sirve para calcular la conversión.' },
      { nombre: 'descripcion', etiqueta: 'Nota (opcional)', placeholder: 'Ej.: 3 bultos de iniciación' },
      { nombre: 'fecha', etiqueta: 'Fecha', tipo: 'date', valor: hoyISO() },
    ],
    alGuardar: async (v) => {
      if (!v.monto) return false;
      const m = await db.guardar('movimientos', { id: uid(), loteId: lote.id, tipo: 'gasto', ...v, kg: v.categoria === 'alimento' ? v.kg : null, fecha: v.fecha || hoyISO() });
      aviso(`Gasto guardado: ${dinero(v.monto)}`, () => db.borrar('movimientos', m.id));
    },
  });
}

async function nuevaVenta() {
  const lote = await loteActivo();
  if (!lote) return (location.hash = '#/lote-nuevo');
  formulario({
    titulo: '➕ Anotar una venta',
    campos: [
      { nombre: 'cantidad', etiqueta: '¿Cuántas aves vendió?', tipo: 'number', paso: 1, requerido: true },
      { nombre: 'kg', etiqueta: '¿Cuántos kilos en total?', tipo: 'number', paso: 'any', requerido: true },
      { nombre: 'monto', etiqueta: '¿Cuánto le pagaron en total? ($)', tipo: 'number', paso: 'any', requerido: true },
      { nombre: 'descripcion', etiqueta: 'Cliente o nota (opcional)' },
      { nombre: 'fecha', etiqueta: 'Fecha', tipo: 'date', valor: hoyISO() },
    ],
    alGuardar: async (v) => {
      if (!v.cantidad || !v.monto) return false;
      const m = await db.guardar('movimientos', { id: uid(), loteId: lote.id, tipo: 'venta', categoria: 'venta', ...v, fecha: v.fecha || hoyISO() });
      aviso(`Venta guardada: ${dinero(v.monto)}`, () => db.borrar('movimientos', m.id));
    },
  });
}

async function nuevoLote() {
  const n = (await lotes()).length + 1;
  formulario({
    titulo: '🐣 Lote nuevo',
    texto: 'Anote los datos de los pollitos que va a criar.',
    campos: [
      { nombre: 'nombre', etiqueta: 'Nombre del lote', valor: `Lote ${n}` },
      { nombre: 'fechaIngreso', etiqueta: '¿Qué día llegan (o llegaron) los pollitos?', tipo: 'date', valor: hoyISO(), requerido: true },
      { nombre: 'cantidad', etiqueta: '¿Cuántos pollitos?', tipo: 'number', paso: 1, requerido: true },
      { nombre: 'precioPollito', etiqueta: '¿Cuánto costó cada pollito? ($)', tipo: 'number', paso: 'any' },
      { nombre: 'raza', etiqueta: 'Raza o línea', tipo: 'select', opciones: [['Cobb 500', 'Cobb 500'], ['Ross 308', 'Ross 308'], ['Otra', 'Otra / no sé']], valor: 'Cobb 500' },
      { nombre: 'galpon', etiqueta: 'Galpón (opcional)', placeholder: 'Ej.: Galpón 1' },
      { nombre: 'edadVenta', etiqueta: '¿A los cuántos días piensa vender?', tipo: 'number', paso: 1, valor: 42 },
      { nombre: 'plan', etiqueta: 'Crear los recordatorios de la guía (vacunas, pesajes, cambios de comida…)', tipo: 'checkbox', valor: true },
    ],
    botonGuardar: 'Crear lote',
    alGuardar: async (v) => {
      if (!v.cantidad || !v.fechaIngreso) return false;
      const { plan, ...datos } = v;
      const lote = await db.guardar('lotes', { id: uid(), ...datos, edadVenta: datos.edadVenta || 42, estado: 'activo', creado: new Date().toISOString() });
      elegirLote(lote.id);
      if (plan) { await rec.generarPlan(lote); rec.revisarAvisos(); }
      location.hash = '#/hoy';
      aviso(plan ? 'Lote creado con su plan de recordatorios.' : 'Lote creado.');
    },
  });
}

async function nuevoRecordatorio() {
  const lote = await loteActivo();
  formulario({
    titulo: '🔔 Nuevo recordatorio',
    campos: [
      { nombre: 'titulo', etiqueta: '¿Qué hay que hacer?', requerido: true, placeholder: 'Ej.: Comprar comida' },
      { nombre: 'fecha', etiqueta: 'Día', tipo: 'date', valor: hoyISO(), requerido: true },
      { nombre: 'hora', etiqueta: 'Hora', tipo: 'time', valor: '08:00', requerido: true },
      { nombre: 'repetir', etiqueta: 'Repetir', tipo: 'select', opciones: [['no', 'Solo una vez'], ['diario', 'Todos los días'], ['semanal', 'Cada semana']], valor: 'no' },
      { nombre: 'detalle', etiqueta: 'Nota (opcional)' },
    ],
    alGuardar: async (v) => {
      if (!v.titulo) return false;
      await db.guardar('recordatorios', { id: uid(), loteId: lote?.id || null, ...v, hecho: false, ultimoHecho: null, notificado: null, origen: 'usuario' });
      aviso('Recordatorio guardado.');
      rec.revisarAvisos();
    },
  });
}

async function activarAvisos() {
  const r = await rec.pedirPermiso();
  if (r === 'granted') aviso('Avisos activados.');
  else if (r === 'no-disponible') aviso('Este navegador no permite avisos.');
  else aviso('No se dieron permisos. Puede activarlos en los ajustes del navegador.');
  render();
}

async function exportar() {
  const copia = await db.exportar();
  const texto = JSON.stringify(copia, null, 1);
  const nombre = `granja-copia-${hoyISO()}.json`;
  if (rec.esNativo()) {
    // En la app de Android se guarda el archivo y se abre «Compartir» (Drive, WhatsApp, correo…).
    try {
      const cap = window.Capacitor;
      const { uri } = await cap.nativePromise('Filesystem', 'writeFile', { path: nombre, data: texto, directory: 'CACHE', encoding: 'utf8' });
      await cap.nativePromise('Share', 'share', { title: 'Copia de Mi Granja', text: 'Copia de seguridad de Mi Granja', url: uri, dialogTitle: '¿Dónde guarda la copia?' });
    } catch (e) {
      if (!/cancel/i.test(e?.message || '')) aviso('No se pudo guardar la copia: ' + (e?.message || e));
    }
    return;
  }
  const blob = new Blob([texto], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nombre;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  aviso('Copia guardada en Descargas.');
}

function importar() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'application/json,.json';
  input.onchange = async () => {
    try {
      const copia = JSON.parse(await input.files[0].text());
      confirmar('¿Recuperar la copia?', 'Se reemplazarán todos los datos actuales por los de la copia.', 'Sí, recuperar', async () => {
        await db.importar(copia);
        aviso('Copia recuperada.');
      });
    } catch (e) {
      aviso('No se pudo leer el archivo: ' + e.message);
    }
  };
  input.click();
}

const ACCIONES = {
  registro: (el) => registrar(el.dataset.tipo),
  gasto: nuevoGasto,
  sanidad: nuevaSanidad,
  venta: nuevaVenta,
  'lote-nuevo': nuevoLote,
  recordatorio: nuevoRecordatorio,
  'activar-avisos': activarAvisos,
  exportar,
  importar,
  hecho: async (el) => {
    const hecho = !el.classList.contains('hecho');
    await rec.marcarHecho(el.dataset.id, hecho);
    if (hecho) aviso('¡Hecho!', () => rec.marcarHecho(el.dataset.id, false));
    render();
  },
  'borrar-rec': (el) => confirmar('¿Borrar recordatorio?', el.dataset.titulo, 'Borrar', () => db.borrar('recordatorios', el.dataset.id)),
  'borrar-mov': (el) => confirmar('¿Borrar este movimiento?', el.dataset.texto, 'Borrar', () => db.borrar('movimientos', el.dataset.id)),
  'borrar-lec': (el) => confirmar('¿Borrar este registro?', el.dataset.texto, 'Borrar', () => db.borrar('lecturas', el.dataset.id)),
  'elegir-lote': (el) => { elegirLote(el.dataset.id); location.hash = '#/hoy'; },
  'cerrar-lote': async (el) => {
    confirmar('¿Cerrar el lote?', 'Úselo cuando ya vendió todas las aves. Quedará guardado en el historial.', 'Cerrar lote', async () => {
      const l = await db.obtener('lotes', el.dataset.id);
      l.estado = 'cerrado'; l.fechaCierre = hoyISO();
      await db.guardar('lotes', l);
      aviso('Lote cerrado.');
    });
  },
  'reabrir-lote': async (el) => {
    const l = await db.obtener('lotes', el.dataset.id);
    l.estado = 'activo'; delete l.fechaCierre;
    await db.guardar('lotes', l); render();
  },
  pregunta: (el) => preguntar(el.dataset.texto),
  'limpiar-chat': () => { chat = []; guardarChat(); render(); },
  'leer-sensores': leerSensoresAhora,
};

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-accion]');
  if (!el) return;
  e.preventDefault();
  ACCIONES[el.dataset.accion]?.(el);
});
document.addEventListener('change', async (e) => {
  if (e.target.id === 'selector-lote') { elegirLote(e.target.value); render(); }
  if (e.target.id === 'direccion-sensor') { sens.guardarAjustes({ direccion: e.target.value.trim() || '192.168.4.1' }); aviso('Dirección guardada.'); }
  if (e.target.dataset.rele) {
    const cual = e.target.dataset.rele, activo = e.target.checked;
    aviso('Enviando al equipo…');
    try {
      await sens.cambiarRele(cual, activo, await loteActivo());
      aviso(activo ? 'Activado.' : 'Desactivado.');
    } catch {
      aviso('Guardado. Se enviará al equipo la próxima vez que se conecte.');
    }
    render();
  }
});

// ---------------------------------------------------------------------------
// Sensores del galpón
// ---------------------------------------------------------------------------
function haceCuanto(ms) {
  const min = Math.round((Date.now() - ms) / 60000);
  if (min < 1) return 'hace un momento';
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  return h < 24 ? `hace ${h} h` : `hace ${Math.round(h / 24)} días`;
}

function semaforoValor(id, valor, dia) {
  if (valor == null) return ['rojo', 'Sin lectura: revise el sensor.'];
  if (id === 'humedad') {
    if (valor < HUMEDAD.min - 10 || valor > HUMEDAD.max + 10) return ['rojo', `Lo ideal: ${HUMEDAD.min} a ${HUMEDAD.max} %.`];
    if (valor < HUMEDAD.min || valor > HUMEDAD.max) return ['amarillo', `Lo ideal: ${HUMEDAD.min} a ${HUMEDAD.max} %.`];
    return ['verde', `Bien. Lo ideal: ${HUMEDAD.min} a ${HUMEDAD.max} %.`];
  }
  return semaforoTemperatura(valor, Math.max(0, dia));
}

// Lectura automática: si hay datos nuevos, vuelve a dibujar la pantalla.
function leerSensoresEnSegundoPlano(lote) {
  const p = sens.sincronizarSiToca(lote);
  if (!p) return;
  const ruta = location.hash;
  p.then((r) => { if (r && location.hash === ruta && !$('#modal').open) render(); });
}

async function leerSensoresAhora() {
  const lote = await loteActivo();
  aviso('Leyendo los sensores…');
  try {
    const { nuevas } = await sens.sincronizar(lote);
    aviso(nuevas ? `Listo: ${nuevas} lecturas nuevas guardadas.` : 'Listo: sensores leídos.');
  } catch (e) {
    aviso('No se pudo conectar. ¿El teléfono está en la red WiFi «MiGranja-Sensores»?');
  }
  render();
}

// Gráfica de las últimas 24 horas con la franja ideal.
function grafica(lecturas, ids, rango, unidad) {
  const desde = Date.now() - 24 * 3600 * 1000;
  const series = ids.map((id) => ({
    id, color: sens.SONDAS[id].color,
    puntos: lecturas.filter((l) => l.sensorId === id)
      .map((l) => ({ t: new Date(`${l.fecha}T${l.hora}`).getTime(), v: l.valor }))
      .filter((p) => p.t >= desde).sort((a, b) => a.t - b.t),
  })).filter((s) => s.puntos.length);
  if (!series.length) return '<p class="nota">Todavía no hay lecturas de las últimas 24 horas.</p>';
  const valores = series.flatMap((s) => s.puntos.map((p) => p.v)).concat(rango ? [rango.min, rango.max] : []);
  let mn = Math.floor(Math.min(...valores) - 1), mx = Math.ceil(Math.max(...valores) + 1);
  const W = 320, H = 150, iz = 30, ab = 18;
  const x = (t) => iz + ((t - desde) / (24 * 3600 * 1000)) * (W - iz - 6);
  const y = (v) => 6 + (1 - (v - mn) / (mx - mn)) * (H - ab - 6);
  const marcas = [mn, Math.round((mn + mx) / 2), mx];
  const horas = [0, 6, 12, 18, 24].map((h) => desde + h * 3600 * 1000);
  return `<svg viewBox="0 0 ${W} ${H}" class="grafica" role="img" aria-label="Gráfica de las últimas 24 horas">
    ${rango ? `<rect x="${iz}" y="${y(rango.max)}" width="${W - iz - 6}" height="${y(rango.min) - y(rango.max)}" class="franja"/>` : ''}
    ${marcas.map((m) => `<line x1="${iz}" x2="${W - 6}" y1="${y(m)}" y2="${y(m)}" class="rejilla-g"/><text x="${iz - 4}" y="${y(m) + 4}" text-anchor="end">${m}</text>`).join('')}
    ${horas.map((t, i) => `<text x="${x(t)}" y="${H - 4}" text-anchor="${i === 0 ? 'start' : i === 4 ? 'end' : 'middle'}">${i === 4 ? 'ahora' : new Date(t).getHours() + 'h'}</text>`).join('')}
    ${series.map((s) => `<polyline fill="none" stroke="${s.color}" stroke-width="2.5" stroke-linejoin="round" points="${s.puntos.map((p) => `${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ')}"/>`).join('')}
  </svg>
  <div class="leyenda">${series.map((s) => `<span><i style="background:${s.color}"></i>${sens.SONDAS[s.id].nombre}</span>`).join('')}
    ${rango ? `<span><i class="franja-l"></i>Ideal (${rango.min} a ${rango.max} ${unidad})</span>` : ''}</div>`;
}

function tarjetaSensoresHoy(estado, dia) {
  if (!estado) return '';
  const vals = (estado.valores || []).map((v) => {
    const [c] = semaforoValor(v.id, v.valor, dia);
    const u = sens.SONDAS[v.id]?.unidad || '';
    return `<div><div class="etiqueta">${esc(sens.SONDAS[v.id]?.nombre || v.nombre)}</div>
      <div class="grande-num" style="font-size:1.5rem">${v.valor == null ? '—' : num(v.valor)}<small> ${u}</small></div>
      <span class="semaforo ${c}">${c === 'verde' ? 'bien' : c === 'amarillo' ? 'atención' : 'revisar'}</span></div>`;
  }).join('');
  return `<a class="tarjeta enlace-tarjeta" href="#/sensores" style="display:block">
    <div class="fila" style="align-items:center"><b>🌡️ Sensores del galpón</b><span class="nota" style="text-align:right">${haceCuanto(estado.leido)} →</span></div>
    <div class="rejilla rejilla-3" style="margin:10px 0 0">${vals}</div></a>`;
}

async function vistaSensores() {
  const lote = await loteActivo();
  const estado = sens.estadoGuardado();
  const aj = sens.ajustes();
  const dia = lote ? diasEntre(lote.fechaIngreso, hoyISO()) : 0;
  const lecs = lote ? (await db.porLote('lecturas', lote.id)).filter((l) => l.origen === 'sensor') : [];
  const t = temperaturaIdeal(Math.max(0, dia));
  const hoy = hoyISO();
  const extremos = (id) => {
    const v = lecs.filter((l) => l.sensorId === id && l.fecha === hoy).map((l) => l.valor);
    return v.length ? `mín. ${num(Math.min(...v))} · máx. ${num(Math.max(...v))}` : '';
  };
  const enWeb = !rec.esNativo() && location.protocol === 'https:';

  const actuales = estado ? (estado.valores || []).map((v) => {
    const [c, txt] = semaforoValor(v.id, v.valor, dia);
    const u = sens.SONDAS[v.id]?.unidad || '';
    return `<div class="tarjeta" style="margin:0"><div class="etiqueta">${esc(sens.SONDAS[v.id]?.nombre || v.nombre)}</div>
      <div class="grande-num">${v.valor == null ? '—' : num(v.valor)}<small> ${u}</small></div>
      <span class="semaforo ${c}">${c === 'verde' ? 'bien' : c === 'amarillo' ? 'atención' : 'revisar'}</span>
      <p class="nota" style="margin:6px 0 0">${esc(txt)}</p>
      ${extremos(v.id) ? `<p class="nota" style="margin:4px 0 0">Hoy: ${extremos(v.id)}</p>` : ''}</div>`;
  }).join('') : '';

  return `<a href="#/hoy" class="nota">← Hoy</a><h1 style="margin-top:8px">🌡️ Sensores del galpón</h1>
    ${enWeb ? `<div class="tarjeta alerta">Los sensores se leen desde la <b>app de Android</b>. Esta versión web no puede conectarse a ellos.</div>` : ''}
    ${estado ? `<p class="nota">Última lectura: ${haceCuanto(estado.leido)}${estado.alarma ? ` · ⚠️ ${esc(estado.motivo)}` : ''}</p>
      <div class="rejilla">${actuales}</div>`
    : `<section class="tarjeta"><h2>Cómo conectar</h2><ol class="guia-puntos">
        <li>Encienda el equipo de sensores en el galpón.</li>
        <li>En el teléfono, abra los ajustes de WiFi y conéctese a la red <b>MiGranja-Sensores</b> (clave <b>pollos1234</b>).</li>
        <li>Si el teléfono dice que esa red «no tiene internet», elija <b>mantener la conexión</b>.</li>
        <li>Vuelva aquí y toque <b>Leer sensores</b>.</li></ol></section>`}
    <button class="btn primario ancho" data-accion="leer-sensores" style="margin-bottom:16px">🔄 Leer sensores</button>

    <section class="tarjeta"><h2>Temperatura: últimas 24 horas</h2>
      ${grafica(lecs, ['redondel', 'galpon'], lote ? t : null, '°C')}</section>
    ${lecs.some((l) => l.sensorId === 'humedad') ? `<section class="tarjeta"><h2>Humedad: últimas 24 horas</h2>${grafica(lecs, ['humedad'], HUMEDAD, '%')}</section>` : ''}

    <section class="tarjeta"><h2>Calefacción y ventilador automáticos</h2>
      <p class="nota">El equipo prende y apaga solo la calefacción o el ventilador según la temperatura del redondel y la edad del lote.</p>
      <label class="casilla"><input type="checkbox" data-rele="calor" ${aj.calor ?? estado?.reles?.calorAuto ? 'checked' : ''}> 🔥 Calefacción automática ${estado?.reles?.calorEncendido ? '<span class="semaforo amarillo">prendida</span>' : ''}</label>
      <p class="ayuda">Se prende si hace menos de ${t.min} °C y se apaga al llegar a ${num((t.min + t.max) / 2)} °C.</p>
      <label class="casilla"><input type="checkbox" data-rele="ventilador" ${aj.ventilador ?? estado?.reles?.ventiladorAuto ? 'checked' : ''}> 🌀 Ventilador automático ${estado?.reles?.ventiladorEncendido ? '<span class="semaforo amarillo">prendido</span>' : ''}</label>
      <p class="ayuda">Se prende si hace más de ${t.max} °C y se apaga al bajar a ${num((t.min + t.max) / 2)} °C.</p>
      <p class="nota">⚠️ Lo que se conecta al relé (110/220 V) debe instalarlo un electricista.</p>
    </section>

    <details class="tarjeta"><summary><b>Ajustes de conexión</b></summary>
      <label for="direccion-sensor">Dirección del equipo</label>
      <input id="direccion-sensor" value="${esc(aj.direccion)}" inputmode="decimal">
      <p class="ayuda">Normalmente 192.168.4.1. Cámbiela solo si conectó el equipo a la red WiFi de la granja.</p>
    </details>`;
}

// ---------------------------------------------------------------------------
// Vistas
// ---------------------------------------------------------------------------
function filaRecordatorio(r, { conBorrar = false, mostrarFecha = false } = {}) {
  const hecho = rec.estaHecho(r, hoyISO());
  const cuando = mostrarFecha ? `${fechaCorta(r.fecha)} · ` : r.atrasado ? `<b style="color:var(--rojo)">Atrasado (${fechaCorta(r.fecha)})</b> · ` : '';
  const repite = r.repetir === 'diario' ? ' · todos los días' : r.repetir === 'semanal' ? ' · cada semana' : '';
  return `<li>
    ${mostrarFecha ? '<span style="font-size:1.6rem">📅</span>' : `<button class="check ${hecho ? 'hecho' : ''}" data-accion="hecho" data-id="${r.id}" aria-label="Marcar como hecho">✓</button>`}
    <div class="crece"><div><b>${esc(r.titulo)}</b></div>
      <div class="sub">${cuando}${esc(r.hora)}${repite}${r.detalle ? ' · ' + esc(r.detalle) : ''}</div>
      ${r.guia ? `<a href="#/guia/${r.guia}" class="sub">📖 Ver en la guía</a>` : ''}</div>
    ${conBorrar ? `<button class="icono-btn" data-accion="borrar-rec" data-id="${r.id}" data-titulo="${esc(r.titulo)}" aria-label="Borrar">🗑️</button>` : ''}
  </li>`;
}

async function vistaHoy() {
  const lote = await loteActivo();
  if (!lote)
    return `<section class="vacio"><div class="emoji">🐣</div><h1>¡Bienvenido!</h1>
      <p>Para empezar, registre el lote de pollitos que va a criar.</p>
      <button class="btn primario ancho" data-accion="lote-nuevo">Empezar un lote nuevo</button>
      <p class="separador"><a href="#/guia">O lea primero la guía de crianza →</a></p></section>`;

  const r = await resumen(lote);
  const etapa = etapaPorDia(r.dia);
  const pend = await rec.pendientes();
  const [colorM, textoM] = semaforoMortalidad(r, lote);
  const cerrado = lote.estado === 'cerrado';
  const diaTxt = r.dia < 0 ? `Faltan ${-r.dia} ${r.dia === -1 ? 'día' : 'días'} para la llegada` : `Día ${r.dia}`;

  const alertas = [];
  if (!cerrado && r.dia >= 0 && r.ultimaTemp?.fecha === hoyISO()) {
    const [c, t] = semaforoTemperatura(r.ultimaTemp.valor, r.dia);
    if (c !== 'verde') alertas.push([c, `🌡️ ${num(r.ultimaTemp.valor)} °C: ${t}`]);
  }
  if (!cerrado && colorM !== 'verde') alertas.push([colorM, '💀 ' + textoM]);
  if (!cerrado) leerSensoresEnSegundoPlano(lote);

  return `
    <section class="tarjeta destacada">
      <div class="etiqueta">${esc(lote.nombre)}${lote.galpon ? ' · ' + esc(lote.galpon) : ''}${cerrado ? ' · cerrado' : ''}</div>
      <h1>${diaTxt}</h1>
      <a class="enlace-tarjeta" href="#/guia/etapa/${etapa.id}"><span class="ico">${etapa.icono}</span>
        <span><b>${esc(etapa.nombre)}</b><br><span class="nota">${esc(etapa.resumen)}</span></span></a>
      ${!cerrado && r.dia >= 0 ? `<p class="nota" style="margin:10px 0 0">🌾 Balanceado: <b>${balanceadoPorDia(r.dia).nombre}</b> · 🌡️ Ideal: <b>${temperaturaIdeal(r.dia).min} a ${temperaturaIdeal(r.dia).max} °C</b></p>` : ''}
    </section>

    ${alertas.map(([c, t]) => `<div class="tarjeta alerta ${c === 'rojo' ? 'roja' : ''}">${esc(t)}</div>`).join('')}

    ${cerrado ? '' : tarjetaSensoresHoy(sens.estadoGuardado(), r.dia)}

    <div class="rejilla rejilla-3">
      <div class="tarjeta" style="margin:0"><div class="etiqueta">Aves vivas</div><div class="grande-num">${num(r.vivas, 0)}</div></div>
      <div class="tarjeta" style="margin:0"><div class="etiqueta">Muertas</div><div class="grande-num">${num(r.muertos, 0)}</div><span class="semaforo ${colorM}">${num(r.pctMortalidad)} %</span></div>
      <div class="tarjeta" style="margin:0"><div class="etiqueta">Gastado</div><div class="grande-num" style="font-size:1.3rem">${dinero(r.totalGastos)}</div></div>
    </div>

    <section class="tarjeta">
      <h2>Tareas de hoy</h2>
      ${pend.length ? `<ul class="lista">${pend.map((p) => filaRecordatorio(p)).join('')}</ul>` : '<p class="nota">No hay tareas pendientes para hoy. 👍</p>'}
      <a href="#/recordatorios" class="nota">Ver todos los recordatorios →</a>
    </section>

    ${cerrado ? '' : `<h2>Anotar rápido</h2>
    <div class="rejilla rejilla-3">
      ${Object.entries(REGISTROS).map(([k, c]) => `<button class="rapido" data-accion="registro" data-tipo="${k}"><span>${c.icono}</span>${c.titulo}</button>`).join('')}
      <button class="rapido" data-accion="sanidad"><span>💉</span>Vacuna o medicina</button>
      <button class="rapido" data-accion="gasto"><span>➖</span>Gasto</button>
      <button class="rapido" data-accion="venta"><span>➕</span>Venta</button>
    </div>
`}

    <p class="separador"><a href="#/preguntar" class="btn ancho">💬 Preguntarle a la guía</a></p>`;
}

function vistaGuia() {
  return loteActivo().then((lote) => {
    const dia = lote && lote.estado !== 'cerrado' ? diasEntre(lote.fechaIngreso, hoyISO()) : null;
    const actual = dia != null ? etapaPorDia(dia).id : null;
    return `<h1>📖 Guía de crianza</h1>
      <p class="nota">Pollo de engorde, paso a paso. Toque una etapa para leerla.</p>
      <p class="nota">📗 Basada en la <i>${esc(FUENTE.titulo)}</i> (${esc(FUENTE.autor)}). Lo marcado como «complemento» son prácticas estándar que la guía no trata.</p>
      <h2 class="separador">Etapas del lote</h2>
      ${ETAPAS.map((e) => `<a class="tarjeta enlace-tarjeta ${e.id === actual ? 'destacada' : ''}" href="#/guia/etapa/${e.id}">
        <span class="ico">${e.icono}</span><span class="crece"><b>${esc(e.nombre)}</b> ${e.id === actual ? '<span class="ahora">AHORA</span>' : ''}<br>
        <span class="nota">${esc(e.resumen)}</span></span></a>`).join('')}
      <h2 class="separador">Temas</h2>
      <div class="rejilla">
        ${TEMAS.map((t) => `<a class="rapido" href="#/guia/tema/${t.id}" style="text-decoration:none"><span>${t.icono}</span>${esc(t.nombre)}</a>`).join('')}
        <a class="rapido" href="#/guia/tablas" style="text-decoration:none"><span>📋</span>Tablas de referencia</a>
      </div>`;
  });
}

function secciones(lista) {
  return lista.map((s) => `<section class="tarjeta"><h2>${esc(s.titulo)}</h2>${marcaFuente(s)}
    <ul class="guia-puntos">${s.puntos.map((p) => `<li>${esc(p)}</li>`).join('')}</ul></section>`).join('');
}

async function vistaEtapa(id) {
  const e = ETAPAS.find((x) => x.id === id);
  if (!e) return vistaGuia();
  const i = ETAPAS.indexOf(e);
  const ant = ETAPAS[i - 1], sig = ETAPAS[i + 1];
  return `<a href="#/guia" class="nota">← Guía</a>
    <h1 style="margin-top:8px">${e.icono} ${esc(e.nombre)}</h1>
    <p>${esc(e.resumen)}</p>
    ${secciones(e.secciones)}
    <div class="fila">${ant ? `<a class="btn" href="#/guia/etapa/${ant.id}">← ${esc(ant.nombre.split(' (')[0])}</a>` : '<span></span>'}
    ${sig ? `<a class="btn primario" href="#/guia/etapa/${sig.id}">${esc(sig.nombre.split(' (')[0])} →</a>` : '<span></span>'}</div>`;
}

function vistaTema(id) {
  const t = TEMAS.find((x) => x.id === id);
  if (!t) return vistaGuia();
  return `<a href="#/guia" class="nota">← Guía</a><h1 style="margin-top:8px">${t.icono} ${esc(t.nombre)}</h1>${secciones(t.secciones)}`;
}

function vistaTablas() {
  return `<a href="#/guia" class="nota">← Guía</a><h1 style="margin-top:8px">📋 Tablas de referencia</h1>
    <p class="nota">${esc(AVISO_REFERENCIA)}</p>
    <section class="tarjeta"><h2>🌡️ Temperatura de confort</h2>${marcaFuente({ fuente: 'guia', pag: '23, 32' })}<table><tr><th>Edad</th><th>Temperatura</th></tr>
      ${TABLA_TEMPERATURA.map((t) => `<tr><td>${esc(t.texto)}<br><span class="nota">${t.hasta > 100 ? `día ${t.desde} en adelante` : `días ${t.desde} a ${t.hasta}`}</span></td><td>${t.min} a ${t.max} °C</td></tr>`).join('')}</table>
      <p class="nota" style="margin-top:8px">Humedad: ${HUMEDAD.min} a ${HUMEDAD.max} %.</p></section>
    <section class="tarjeta"><h2>⚖️ Peso y balanceado por ave</h2>${marcaFuente({ fuente: 'guia', pag: '39, 42' })}<table><tr><th>Día</th><th>Peso</th><th>Balanceado al día</th></tr>
      ${TABLA_PESO.filter((p) => p.dia > 0).map((p) => `<tr><td>${p.dia}</td><td>${num(p.peso, 0)} g</td><td>${p.diario} g</td></tr>`).join('')}</table>
      <p class="nota" style="margin-top:8px">Pollito BB al llegar: 37 a 40 g.</p></section>
    <section class="tarjeta"><h2>💧 Agua por cada 100 pollos</h2>${marcaFuente({ fuente: 'guia', pag: '25' })}<table><tr><th>Semana</th><th>Litros al día</th></tr>
      ${TABLA_AGUA.map((l, i) => `<tr><td>${i + 1}</td><td>${l} L</td></tr>`).join('')}</table></section>
    <section class="tarjeta"><h2>🌾 Tipos de balanceado</h2>${marcaFuente({ fuente: 'guia', pag: '21-22' })}<table><tr><th>Tipo</th><th>Días</th><th>Por ave</th><th>Proteína</th></tr>
      ${BALANCEADOS.map((b) => `<tr><td>${b.nombre}</td><td>${b.dias}</td><td>${num(b.kgPorAve, 2)} kg</td><td>${b.proteina} %</td></tr>`).join('')}</table></section>`;
}

// --- Chat con la guía ---
let chat = [];
try { chat = JSON.parse(sessionStorage.getItem('chat') || '[]'); } catch {}
function guardarChat() { try { sessionStorage.setItem('chat', JSON.stringify(chat.slice(-30))); } catch {} }

const SUGERENCIAS = [
  '¿A qué temperatura deben estar los pollitos?', '¿Cómo sé si tienen frío?', '¿Cuántos pollos por metro cuadrado?',
  '¿Cuándo se vacuna contra Newcastle?', '¿Cómo se vacuna en el agua?', '¿Cuánto deben pesar a los 21 días?',
  '¿Cuánta agua toman 100 pollos?', '¿Cuándo cambio de balanceado?', '¿Qué hago con los pollos muertos?',
];

function preguntar(texto) {
  texto = (texto || '').trim();
  if (!texto) return;
  const res = buscador.buscar(texto, 3);
  chat.push({ de: 'yo', texto });
  if (!res.length) {
    chat.push({ de: 'guia', vacio: true });
  } else {
    const [mejor, ...otros] = res;
    chat.push({ de: 'guia', titulo: mejor.titulo, origen: mejor.origen, ruta: mejor.ruta, puntos: mejor.destacados, fuente: mejor.fuente, pag: mejor.pag,
      otros: otros.filter((o) => o.puntaje > mejor.puntaje * 0.45).map((o) => ({ titulo: o.titulo, ruta: o.ruta, origen: o.origen })) });
  }
  guardarChat();
  render().then(() => {
    const burbujas = document.querySelectorAll('.burbuja');
    burbujas[burbujas.length - 1]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
}

function vistaPreguntar() {
  const burbujas = chat.map((m) => {
    if (m.de === 'yo') return `<div class="burbuja yo">${esc(m.texto)}</div>`;
    if (m.vacio) return `<div class="burbuja guia">No encontré eso en la guía. 🤔<br>Pruebe con otras palabras, por ejemplo: «temperatura», «vacuna», «diarrea» o «peso».</div>`;
    return `<div class="burbuja guia"><b>${esc(m.titulo)}</b>
      <ul class="guia-puntos" style="margin-top:6px">${m.puntos.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>
      <div class="fuente">${m.fuente === 'complemento' ? '➕ Complemento (no está en la guía)' : `📗 Guía MAG${m.pag ? ', pág. ' + esc(m.pag) : ''}`} · <a href="#/guia/${m.ruta}">${esc(m.origen)}</a></div>
      ${m.otros?.length ? `<div class="fuente">También puede servirle: ${m.otros.map((o) => `<a href="#/guia/${o.ruta}">${esc(o.titulo)}</a>`).join(' · ')}</div>` : ''}</div>`;
  }).join('');
  return `<h1>💬 Pregúntele a la guía</h1>
    <p class="nota">Las respuestas salen de la guía guardada en el teléfono. Funciona sin internet.</p>
    ${chat.length ? '' : `<div class="chips">${SUGERENCIAS.map((s) => `<button class="chip" data-accion="pregunta" data-texto="${esc(s)}">${esc(s)}</button>`).join('')}</div>`}
    <div class="chat">${burbujas}</div>
    ${chat.length ? '<p><button class="btn chico" data-accion="limpiar-chat">Borrar conversación</button></p>' : ''}
    <form class="preguntar" id="form-pregunta">
      <input id="pregunta" autocomplete="off" placeholder="Escriba su pregunta…" aria-label="Pregunta">
      <button class="btn primario" type="submit" aria-label="Preguntar">➤</button>
    </form>`;
}

async function vistaCuentas() {
  const todos = await lotes();
  const lote = await loteActivo();
  if (!lote) return `<section class="vacio"><div class="emoji">💰</div><h1>Sin cuentas todavía</h1><p>Cree un lote para empezar a anotar gastos y ventas.</p>
    <button class="btn primario ancho" data-accion="lote-nuevo">Empezar un lote nuevo</button></section>`;
  const r = await resumen(lote);
  const cats = Object.entries(r.porCategoria).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const maxCat = Math.max(1, ...cats.map(([, v]) => v));
  const movs = [...r.movs].sort((a, b) => b.fecha.localeCompare(a.fecha));
  const lecs = r.lecs.filter((l) => l.origen !== 'sensor').sort((a, b) => (b.fecha + b.hora).localeCompare(a.fecha + a.hora)).slice(0, 30);
  const colorGan = r.ganancia >= 0 ? 'var(--verde)' : 'var(--rojo)';
  const conv = r.conversion;
  const semConv = conv == null ? '' : conv <= 1.9 ? 'verde' : conv <= 2.2 ? 'amarillo' : 'rojo';

  return `<h1>💰 Cuentas</h1>
    ${todos.length > 1 ? `<label for="selector-lote">Lote</label><select id="selector-lote">${todos.map((l) => `<option value="${l.id}" ${l.id === lote.id ? 'selected' : ''}>${esc(l.nombre)}${l.estado === 'cerrado' ? ' (cerrado)' : ''}</option>`).join('')}</select><p></p>` : ''}

    <section class="tarjeta destacada">
      <div class="etiqueta">${r.ingresos ? 'Ganancia del lote' : 'Ganancia (todavía sin ventas)'}</div>
      <div class="grande-num" style="color:${colorGan}">${dinero(r.ganancia)}</div>
      <div class="fila" style="margin-top:12px">
        <div><div class="etiqueta">Ventas</div><b>${dinero(r.ingresos)}</b></div>
        <div><div class="etiqueta">Gastos</div><b>${dinero(r.totalGastos)}</b></div>
      </div>
    </section>

    <div class="fila" style="margin-bottom:16px">
      <button class="btn" data-accion="gasto">➖ Gasto</button>
      <button class="btn primario" data-accion="venta">➕ Venta</button>
    </div>

    <section class="tarjeta"><h2>Cómo va el lote</h2><table>
      <tr><td>Día del lote</td><td><b>${Math.max(0, r.dia)}</b></td></tr>
      <tr><td>Pollitos recibidos</td><td><b>${num(lote.cantidad, 0)}</b></td></tr>
      <tr><td>Aves vivas</td><td><b>${num(r.vivas, 0)}</b></td></tr>
      <tr><td>Aves vendidas</td><td><b>${num(r.vendidas, 0)}</b> ${r.kgVendidos ? `(${num(r.kgVendidos)} kg)` : ''}</td></tr>
      <tr><td>Mortalidad</td><td><b>${num(r.pctMortalidad)} %</b></td></tr>
      <tr><td>Costo por pollo</td><td><b>${r.costoPorPollo ? dinero(r.costoPorPollo) : '—'}</b></td></tr>
      <tr><td>Costo por kilo</td><td><b>${r.costoPorKg ? dinero(r.costoPorKg) : '—'}</b></td></tr>
      <tr><td>Comida usada</td><td><b>${num(r.kgAlimento)} kg</b></td></tr>
      <tr><td>Conversión <span class="nota">(kg de comida por kg de pollo)</span></td><td><b>${num(conv, 2)}</b> ${semConv ? `<span class="semaforo ${semConv}">${semConv === 'verde' ? 'buena' : semConv === 'amarillo' ? 'regular' : 'alta'}</span>` : ''}</td></tr>
      ${r.iep ? `<tr><td>Índice de eficiencia (IEP)</td><td><b>${num(r.iep, 0)}</b></td></tr>` : ''}
      ${r.ultimoPeso ? `<tr><td>Último peso</td><td><b>${num(r.ultimoPeso.valor, 0)} g</b> <span class="nota">(${fechaCorta(r.ultimoPeso.fecha)})</span></td></tr>` : ''}
    </table>
    ${conv == null ? '<p class="nota" style="margin-top:8px">Para ver la conversión, anote la comida y el peso de las aves.</p>' : ''}
    <a class="nota" href="#/guia/tema/indicadores">¿Qué significan estos números? →</a></section>

    <section class="tarjeta"><h2>¿En qué se fue la plata?</h2>
      ${cats.map(([c, v]) => `<div style="margin-bottom:10px"><div class="fila"><span>${c === 'pollitos' ? '🐣 Pollitos' : esc(nombreCategoria(c))}</span><b style="text-align:right">${dinero(v)}</b></div>
        <div class="barra-gasto" style="width:${(v / maxCat) * 100}%"></div></div>`).join('') || '<p class="nota">Sin gastos todavía.</p>'}
    </section>

    <section class="tarjeta"><h2>Gastos y ventas</h2>
      ${movs.length ? `<ul class="lista">${movs.map((m) => {
        const t = m.tipo === 'venta' ? `Venta: ${num(m.cantidad, 0)} aves, ${num(m.kg)} kg` : nombreCategoria(m.categoria);
        return `<li><div class="crece"><b>${esc(t)}</b><div class="sub">${fechaCorta(m.fecha)}${m.descripcion ? ' · ' + esc(m.descripcion) : ''}</div></div>
          <b style="color:${m.tipo === 'venta' ? 'var(--verde)' : 'var(--tinta)'}">${m.tipo === 'venta' ? '+' : '-'}${dinero(m.monto)}</b>
          <button class="icono-btn" data-accion="borrar-mov" data-id="${m.id}" data-texto="${esc(t + ' · ' + dinero(m.monto))}" aria-label="Borrar">🗑️</button></li>`;
      }).join('')}</ul>` : '<p class="nota">Nada anotado todavía.</p>'}
    </section>

    <section class="tarjeta"><h2>Registros del día a día</h2>
      ${lecs.length ? `<ul class="lista">${lecs.map((l) => {
        const c = REGISTROS[l.tipo] || { icono: l.tipo === 'sanidad' ? '💉' : '📟', titulo: l.tipo, unidad: '' };
        const t = l.tipo === 'sanidad'
          ? `${etiqueta(TIPOS_SANIDAD, l.clase).replace(/^\S+ /, '')}: ${l.producto} (${etiqueta(VIAS, l.via).toLowerCase()})`
          : `${c.titulo}: ${num(l.valor)} ${c.unidad}${l.motivo ? ' · ' + l.motivo : ''}`;
        return `<li><span style="font-size:1.4rem">${l.tipo === 'sanidad' ? '💉' : c.icono}</span><div class="crece"><b>${esc(t)}</b>
          <div class="sub">${fechaCorta(l.fecha)} · ${esc(l.hora || '')}${l.origen === 'sensor' ? ' · sensor' : ''}</div></div>
          <button class="icono-btn" data-accion="borrar-lec" data-id="${l.id}" data-texto="${esc(t)}" aria-label="Borrar">🗑️</button></li>`;
      }).join('')}</ul>` : '<p class="nota">Nada anotado todavía.</p>'}
    </section>

    ${lote.estado === 'cerrado'
      ? `<button class="btn ancho" data-accion="reabrir-lote" data-id="${lote.id}">Reabrir este lote</button>`
      : `<button class="btn peligro ancho" data-accion="cerrar-lote" data-id="${lote.id}">Cerrar lote (ya vendí todo)</button>`}`;
}

async function vistaRecordatorios() {
  const [pend, prox, todos] = await Promise.all([rec.pendientes(), rec.proximos(14), db.todos('recordatorios')]);
  const propios = todos.filter((r) => r.origen === 'usuario').sort((a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora));
  let banner = '';
  if (!rec.avisosDisponibles()) banner = `<div class="tarjeta alerta">Este navegador no permite avisos. Los recordatorios se verán aquí y en «Hoy».</div>`;
  else if (!rec.avisosActivos())
    banner = `<div class="tarjeta alerta"><p><b>Active los avisos</b> para que el teléfono le recuerde las tareas.</p>
      <button class="btn primario ancho" data-accion="activar-avisos">🔔 Activar avisos</button></div>`;
  return `<h1>🔔 Recordatorios</h1>${banner}
    <button class="btn primario ancho" data-accion="recordatorio" style="margin-bottom:16px">➕ Nuevo recordatorio</button>
    <section class="tarjeta"><h2>Hoy</h2>${pend.length ? `<ul class="lista">${pend.map((p) => filaRecordatorio(p)).join('')}</ul>` : '<p class="nota">Nada pendiente. 👍</p>'}</section>
    <section class="tarjeta"><h2>Próximos 14 días</h2>${prox.length ? `<ul class="lista">${prox.map((p) => filaRecordatorio(p, { mostrarFecha: true })).join('')}</ul>` : '<p class="nota">Nada programado.</p>'}</section>
    <section class="tarjeta"><h2>Mis recordatorios</h2>${propios.length ? `<ul class="lista">${propios.map((p) => filaRecordatorio(p, { conBorrar: true, mostrarFecha: true })).join('')}</ul>` : '<p class="nota">Aún no ha creado recordatorios propios.</p>'}</section>
    ${rec.esNativo() ? '' : '<p class="nota">En el navegador, los avisos llegan cuando la app está abierta o en segundo plano. Con la app de Android llegan siempre.</p>'}`;
}

async function vistaLotes() {
  const todos = await lotes();
  const activo = await loteActivo();
  return `<h1>🐔 Mis lotes</h1>
    <button class="btn primario ancho" data-accion="lote-nuevo" style="margin-bottom:16px">➕ Lote nuevo</button>
    ${todos.map((l) => `<div class="tarjeta ${activo && l.id === activo.id ? 'destacada' : ''}">
      <div class="fila"><div class="crece"><b>${esc(l.nombre)}</b> ${l.estado === 'cerrado' ? '<span class="semaforo amarillo">cerrado</span>' : '<span class="semaforo verde">activo</span>'}
      <div class="sub nota">${num(l.cantidad, 0)} pollitos · llegaron el ${fechaCorta(l.fechaIngreso)} · ${esc(l.raza || '')}</div></div></div>
      ${activo && l.id === activo.id ? '<p class="nota" style="margin:8px 0 0">Es el lote que está viendo.</p>' : `<button class="btn chico" style="margin-top:8px" data-accion="elegir-lote" data-id="${l.id}">Ver este lote</button>`}
    </div>`).join('') || '<p class="nota">Todavía no hay lotes.</p>'}
    <a class="btn ancho separador" href="#/sensores">🌡️ Sensores del galpón</a>
    <h2 class="separador">Copia de seguridad</h2>
    <p class="nota">Los datos se guardan solo en este teléfono. Guarde una copia de vez en cuando por si se pierde o se cambia el teléfono.</p>
    <div class="fila"><button class="btn" data-accion="exportar">💾 Guardar copia</button><button class="btn" data-accion="importar">📂 Recuperar copia</button></div>`;
}

// ---------------------------------------------------------------------------
// Rutas
// ---------------------------------------------------------------------------
async function render() {
  const partes = (location.hash.replace(/^#\/?/, '') || 'hoy').split('/');
  const [sec, a, b] = partes;
  let html;
  if (sec === 'guia' && a === 'etapa') html = await vistaEtapa(b);
  else if (sec === 'guia' && a === 'tema') html = vistaTema(b);
  else if (sec === 'guia' && a === 'tablas') html = vistaTablas();
  else if (sec === 'guia') html = await vistaGuia();
  else if (sec === 'preguntar') html = vistaPreguntar();
  else if (sec === 'cuentas') html = await vistaCuentas();
  else if (sec === 'recordatorios') html = await vistaRecordatorios();
  else if (sec === 'lotes') html = await vistaLotes();
  else if (sec === 'sensores') html = await vistaSensores();
  else if (sec === 'lote-nuevo') { html = await vistaHoy(); setTimeout(nuevoLote, 0); history.replaceState(null, '', '#/hoy'); }
  else html = await vistaHoy();

  const vista = $('#vista');
  vista.innerHTML = html;
  rec.revisarAvisos();
  document.querySelectorAll('.menu a').forEach((x) => x.classList.toggle('activo', x.dataset.sec === sec || (sec === 'lote-nuevo' && x.dataset.sec === 'hoy')));
  const form = $('#form-pregunta');
  if (form) form.onsubmit = (e) => { e.preventDefault(); preguntar($('#pregunta').value); };
}

let ultimaRuta = '';
window.addEventListener('hashchange', () => {
  $('#aviso').classList.remove('ver');
  const ruta = location.hash;
  render().then(() => { if (ruta !== ultimaRuta) window.scrollTo(0, 0); ultimaRuta = ruta; });
});

render();
rec.iniciarAvisos();
if ('serviceWorker' in navigator && !rec.esNativo()) navigator.serviceWorker.register('sw.js').catch(() => {});

// Para depurar y para la futura conexión IoT desde la consola.
window.granja = { db, rec, sens, buscador, resumen };
