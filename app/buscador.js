// "Pregúntele a la guía": buscador sin internet (BM25) sobre los fragmentos de la guía.
// No inventa respuestas: siempre muestra lo que dice la guía y de dónde lo sacó.

const VACIAS = new Set(
  ('a al algo algun alguna algunos ante antes como con cual cuales cuanto cuantos cuanta cuantas de del desde donde ' +
    'el ella ellos en entre era es esa ese eso esta este esto estan estar hay hace hacer la las le les lo los mas me mi mis ' +
    'muy no o otra otro para pero poco por porque puede pueden puedo que quiero se sea ser si sin sobre son su sus tan tengo ' +
    'tiene tienen todo todos tu un una uno unos y ya debo deben debe cada qué cómo cuál dia dias saber tener mucho mucha muchos muchas ' +
    'estan esta estoy hago haga hacer hace hacen me mis les nos hay dar dan ser estar tiempo cosa bien mal ' +
    'pollo pollos pollito pollitos ave aves animales necesito necesita necesitan quiero').split(' ')
);

// Palabras del campo que la gente usa y la guía dice de otra forma.
const SINONIMOS = {
  muerto: ['mortalidad', 'fosa', 'compost'], muere: ['mortalidad', 'muerte'], muriendo: ['mortalidad', 'veterinario', 'alarma'], estornudan: ['estornudo'], toman: ['agua'],
  comida: ['alimento'], concentrado: ['alimento'], purina: ['alimento'], comer: ['alimento', 'comedero'], bulto: ['alimento'],
  beber: ['agua', 'bebedero'], tomar: ['agua'],
  calor: ['temperatura', 'calefaccion'], frio: ['temperatura', 'calefaccion'], calentar: ['calefaccion', 'temperatura'],
  luz: ['iluminacion', 'oscuridad'], bombillo: ['luz'], foco: ['luz'], noche: ['oscuridad'],
  vacunar: ['vacuna'], vacunacion: ['vacuna'], cuando: ['dia', 'calendario', 'edad'], grado: ['temperatura', 'guardar'], construir: ['lugar', 'granja'],
  enfermo: ['sintoma', 'enfermedad', 'veterinario'], enfermedad: ['sintoma'], triste: ['decaida'], decaido: ['decaida'],
  diarrea: ['sintoma'], moco: ['respirar'], tos: ['estornudo', 'respirar'], estornuda: ['estornudo'],
  pesar: ['peso'], pesa: ['peso'], kilo: ['peso', 'kg'], gramo: ['peso'], grande: ['peso'],
  galpon: ['galpon'], caseta: ['galpon'], gallinero: ['galpon'], nave: ['galpon'],
  viruta: ['cama'], cascarilla: ['cama'], aserrin: ['cama'], humedad: ['humeda', 'cama'],
  vender: ['venta', 'sacrificio'], matar: ['sacrificio', 'venta'], sacrificar: ['sacrificio'], beneficio: ['sacrificio'],
  ayunar: ['ayuno'], limpiar: ['limpieza', 'desinfeccion'], desinfectar: ['desinfeccion'],
  espacio: ['metro', 'densidad'], cuantos: ['metro'], olor: ['amoniaco'], ojo: ['amoniaco'],
  ganancia: ['cuenta'], plata: ['cuenta'], dinero: ['cuenta'], conversion: ['conversion', 'alimento'],
  rata: ['raton', 'roedor'], visita: ['bioseguridad'],
};

export function normalizar(t) {
  return t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

// Formas irregulares que la raíz simple confundiría (p. ej. «muriendo» con «muros»).
const FORMAS = {
  muriendo: 'muerto', murieron: 'muerto', muere: 'muerto', mueren: 'muerto', murio: 'muerto', muertos: 'muerto', muertas: 'muerto', muerte: 'muerto', muertes: 'muerto',
  construyo: 'construir', construye: 'construir', pongo: 'poner', doy: 'dar', bebe: 'beber', beben: 'beber', come: 'comer', comen: 'comer',
};

// Raíz muy simple para español: quita plurales y algunas terminaciones.
function raiz(p) {
  if (/^\d+$/.test(p)) return p;
  if (FORMAS[p]) p = FORMAS[p];
  if (p.length > 6) p = p.replace(/(aciones|iciones|amiento|imiento)$/, '');
  if (p.length > 6) p = p.replace(/(amos|emos|aron|ieron|an|en)$/, '');
  if (p.length > 5) p = p.replace(/(cion|mente|ando|iendo|ados|idas|idos|adas)$/, '');
  if (p.length > 4) p = p.replace(/(es|as|os)$/, '');
  if (p.length > 4) p = p.replace(/(ar|er|ir)$/, '');
  if (p.length > 3) p = p.replace(/[sao]$/, '');
  return p;
}

function palabras(t) {
  return normalizar(t).split(/[^a-z0-9ñ]+/).filter((p) => p && p.length > 1 && !VACIAS.has(p));
}

function terminos(t, expandir = false) {
  const out = [];
  for (const p of palabras(t)) {
    out.push(raiz(p));
    if (expandir) {
      const sin = SINONIMOS[p] || SINONIMOS[raiz(p)] || SINONIMOS[p.replace(/s$/, '')];
      if (sin) for (const s of sin) out.push(raiz(s));
    }
  }
  return out;
}

export function crearBuscador(fragmentos) {
  const docs = fragmentos.map((f) => {
    // El título cuenta triple.
    const tokens = [...terminos(f.titulo), ...terminos(f.titulo), ...terminos(f.titulo), ...terminos(f.origen), ...terminos(f.puntos.join(' '))];
    const tf = new Map();
    for (const tk of tokens) tf.set(tk, (tf.get(tk) || 0) + 1);
    return { f, tf, largo: tokens.length };
  });
  const N = docs.length;
  const promedio = docs.reduce((s, d) => s + d.largo, 0) / N;
  const df = new Map();
  for (const d of docs) for (const tk of d.tf.keys()) df.set(tk, (df.get(tk) || 0) + 1);
  const k1 = 1.4, b = 0.75;

  function puntuar(d, consulta) {
    let s = 0;
    for (const [tk, peso] of consulta) {
      const f = d.tf.get(tk);
      if (!f) continue;
      const idf = Math.log(1 + (N - df.get(tk) + 0.5) / (df.get(tk) + 0.5));
      s += peso * idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * d.largo) / promedio)));
    }
    return s;
  }

  // Dentro del fragmento, elige los puntos que más se parecen a la pregunta.
  function puntosRelevantes(f, consulta) {
    const conPuntaje = f.puntos.map((p, i) => {
      const ts = new Set(terminos(p));
      let s = 0;
      for (const [tk, peso] of consulta) if (ts.has(tk)) s += peso;
      return { p, i, s };
    });
    const max = Math.max(...conPuntaje.map((x) => x.s));
    if (max === 0 || f.puntos.length <= 4) return f.puntos;
    return conPuntaje.filter((x) => x.s >= max * 0.8).sort((a, b) => a.i - b.i).map((x) => x.p);
  }

  return {
    buscar(pregunta, n = 3) {
      const consulta = new Map();
      for (const tk of terminos(pregunta)) consulta.set(tk, 1);
      for (const tk of terminos(pregunta, true)) if (!consulta.has(tk)) consulta.set(tk, 0.5);
      if (!consulta.size) return [];
      const res = docs
        .map((d) => ({ f: d.f, s: puntuar(d, consulta) }))
        .filter((r) => r.s > 0)
        .sort((a, b) => b.s - a.s)
        .slice(0, n);
      if (!res.length || res[0].s < 1.2) return [];
      return res.map((r) => ({ ...r.f, puntaje: r.s, destacados: puntosRelevantes(r.f, consulta) }));
    },
  };
}
