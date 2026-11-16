// Guía de crianza de pollo de engorde.
//
// FUENTE PRINCIPAL: «Guía Práctica para el Productor de Pollos Parrilleros».
// Ministerio de Agricultura y Ganadería del Paraguay, Viceministerio de Ganadería,
// Proyecto AIESRP (Unión Europea). San Lorenzo, 2014. Elaboración: MV Edilson Barrios.
// Copia en docs/fuentes/guia-pollos-parrilleros.pdf
//
// Cada sección lleva `fuente`:
//   'guia'        → sacado de la guía (con su página).
//   'complemento' → la guía no lo trata; son prácticas estándar de manejo de pollo de
//                   engorde añadidas para que la app esté completa. La app lo muestra marcado.
//
// Toda la app lee de aquí: etapas, temas, el chat y el plan de recordatorios.

export const FUENTE = {
  titulo: 'Guía Práctica para el Productor de Pollos Parrilleros',
  autor: 'Ministerio de Agricultura y Ganadería del Paraguay (MAG), 2014',
};

export const AVISO_REFERENCIA =
  'Valores de la guía del MAG para líneas Cobb y Ross. Son una meta orientativa: ' +
  'en galpón abierto o clima cálido es normal quedar un poco por debajo.';

// Temperatura de confort por edad (guía, págs. 23 y 32).
// Recepción en el círculo: 32 a 33 °C; luego bajar 2 a 3 °C por semana.
export const TABLA_TEMPERATURA = [
  { desde: 0, hasta: 2, min: 32, max: 33, texto: 'Recepción (círculo)' },
  { desde: 3, hasta: 7, min: 29, max: 31, texto: 'Semana 1' },
  { desde: 8, hasta: 14, min: 26, max: 28, texto: 'Semana 2' },
  { desde: 15, hasta: 21, min: 24, max: 26, texto: 'Semana 3' },
  { desde: 22, hasta: 28, min: 23, max: 25, texto: 'Semana 4' },
  { desde: 29, hasta: 999, min: 20, max: 24, texto: 'Semana 5 en adelante' },
];
export const HUMEDAD = { min: 60, max: 70 };

// Peso por ave y consumo diario de balanceado por ave (guía, págs. 39 y 42).
// `acumulado` no está en la guía: se calcula sumando el consumo diario de la tabla.
export const TABLA_PESO = [
  { dia: 0, peso: 39, diario: 10, acumulado: 0 },
  { dia: 7, peso: 164, diario: 27, acumulado: 130 },
  { dia: 14, peso: 430, diario: 61, acumulado: 438 },
  { dia: 21, peso: 840, diario: 108, acumulado: 1029 },
  { dia: 28, peso: 1397, diario: 160, acumulado: 1967 },
  { dia: 35, peso: 2017, diario: 190, acumulado: 3192 },
  { dia: 42, peso: 2541, diario: 201, acumulado: 4561 },
];

// Consumo aproximado de agua por cada 100 pollos, litros por día (guía, pág. 25).
export const TABLA_AGUA = [4, 10, 21, 27, 33, 39, 43, 45]; // semanas 1 a 8

// Tipos de balanceado (guía, págs. 21 y 22).
export const BALANCEADOS = [
  { nombre: 'Iniciador', dias: '1 a 20', desde: 0, hasta: 20, kgPorAve: 1, proteina: 22, calcio: 1.05, fosforo: 0.5 },
  { nombre: 'Crecimiento', dias: '21 a 30', desde: 21, hasta: 30, kgPorAve: 2, proteina: 20, calcio: 0.9, fosforo: 0.45 },
  { nombre: 'Terminador', dias: '31 a la venta', desde: 31, hasta: 999, kgPorAve: 2.15, proteina: 18, calcio: 0.85, fosforo: 0.42 },
];

export function temperaturaIdeal(dia) {
  const d = Math.max(0, dia);
  return TABLA_TEMPERATURA.find((t) => d >= t.desde && d <= t.hasta);
}

export function balanceadoPorDia(dia) {
  return BALANCEADOS.find((b) => dia >= b.desde && dia <= b.hasta) || BALANCEADOS[0];
}

// Litros de agua por día para `aves` pollos de `dia` días.
export function aguaIdeal(dia, aves) {
  const semana = Math.min(Math.max(Math.ceil(Math.max(dia, 1) / 7), 1), 8);
  return (TABLA_AGUA[semana - 1] * aves) / 100;
}

// Interpola la tabla de peso para un día cualquiera.
export function referenciaDia(dia) {
  const d = Math.max(0, Math.min(dia, 42));
  for (let i = 0; i < TABLA_PESO.length - 1; i++) {
    const a = TABLA_PESO[i], b = TABLA_PESO[i + 1];
    if (d >= a.dia && d <= b.dia) {
      const f = (d - a.dia) / (b.dia - a.dia);
      const lerp = (k) => a[k] + (b[k] - a[k]) * f;
      return { peso: lerp('peso'), acumulado: lerp('acumulado'), diario: lerp('diario') };
    }
  }
  return TABLA_PESO[TABLA_PESO.length - 1];
}

const G = 'guia', C = 'complemento';

// ---------------------------------------------------------------------------
// ETAPAS: la app acompaña al lote según el día en que va.
// ---------------------------------------------------------------------------
export const ETAPAS = [
  {
    id: 'preparacion',
    nombre: 'Antes de la llegada',
    icono: '🧹',
    desde: -60,
    hasta: -1,
    resumen: 'Galpón limpio, desinfectado, con vacío sanitario y el círculo listo y caliente.',
    secciones: [
      {
        titulo: 'Limpieza y desinfección del galpón', fuente: G, pag: '11-12, 28-30',
        puntos: [
          'Al terminar cada lote, saque la cama y limpie a fondo: techos, mallas, puertas, muros y toda la estructura.',
          'Es inútil desinfectar si el galpón no está limpio: primero limpie y después desinfecte.',
          'Use un desinfectante que no sea tóxico, corrosivo ni irritante, aplicado con manguera y pulverizador.',
          'Encale los pisos y los muros laterales, por dentro y por fuera.',
          'Lave y desinfecte los tanques de agua y las tuberías.',
          'Aproveche que el galpón está vacío para controlar ratas y destruir las madrigueras de comadrejas.',
          'Anote qué limpió y qué productos usó.',
        ],
      },
      {
        titulo: 'Vacío sanitario', fuente: G, pag: '12',
        puntos: [
          'Deje el galpón vacío entre 15 y 20 días antes de que lleguen los nuevos pollitos BB.',
          'Respete el «todo dentro, todo fuera»: todas las aves entran con la misma edad y salen al mismo tiempo.',
          'Haga estas tareas con anticipación para que todo esté limpio y desinfectado antes de la llegada.',
        ],
      },
      {
        titulo: 'Alrededores del galpón', fuente: G, pag: '29',
        puntos: [
          'Mantenga el pasto de los alrededores bien cortado y sin yuyos (maleza).',
          'Pode las ramas bajas de los árboles hasta la altura del techo para que no frenen la corriente de aire.',
          'No deje acumular polvo en las mallas ni en las paredes.',
        ],
      },
      {
        titulo: 'Círculo protector y cama', fuente: G, pag: '23',
        puntos: [
          'Dentro del círculo protector ponga 10 cm de cama de cascarilla de arroz cubierta con papel de diario u otro material absorbente.',
          'Prepare bebederos y comederos para pollitos BB dentro del círculo.',
          'Revise que todos los equipos estén completos y funcionen bien.',
          'Prevea los cortes de luz: tenga cómo dar calor si se va la energía.',
        ],
      },
      {
        titulo: 'Precalentar', fuente: C,
        puntos: [
          'Encienda la calefacción unas 24 horas antes de la llegada para que el círculo esté a 32 o 33 °C cuando lleguen los pollitos.',
          'Toque la cama con la mano: si se siente fría, los pollitos también la sentirán.',
        ],
      },
    ],
  },
  {
    id: 'recepcion',
    nombre: 'Recepción (días 0 a 10)',
    icono: '🐣',
    desde: 0,
    hasta: 10,
    resumen: 'Pollitos al círculo caliente cuanto antes: primero agua con vitaminas y luego alimento.',
    secciones: [
      {
        titulo: 'Al llegar los pollitos BB', fuente: G, pag: '11, 23, 26, 40',
        puntos: [
          'Compre los pollitos BB solo a proveedores autorizados o certificados.',
          'Póngalos lo antes posible en el círculo protector, a 32 o 33 °C.',
          'Pese una muestra: el pollito BB debe pesar entre 37 y 40 gramos en promedio.',
          'Durante las primeras 2 a 3 horas deles solo agua con vitaminas y minerales; después, el alimento.',
          'Anote cuántos llegaron, el proveedor y el precio.',
        ],
      },
      {
        titulo: 'Temperatura del círculo', fuente: G, pag: '23, 32',
        puntos: [
          'En la recepción, el círculo debe estar a 32 o 33 °C.',
          'Luego baje la temperatura de 2 a 3 °C por semana hasta la cuarta semana de vida.',
          'Semana 1: de 29 a 31 °C. La humedad del ambiente debe estar entre 60 % y 70 %.',
        ],
      },
      {
        titulo: 'Cómo saber si tienen frío o calor', fuente: C,
        puntos: [
          'Amontonados debajo de la fuente de calor y piando fuerte: tienen frío. Suba la temperatura.',
          'Lejos del calor, con el pico abierto, jadeando y con las alas separadas: tienen calor. Baje la temperatura o ventile.',
          'Todos juntos hacia un solo lado: hay una corriente de aire. Cierre la cortina de ese lado.',
          'Repartidos por todo el círculo, comiendo, bebiendo y durmiendo tranquilos: la temperatura está bien.',
        ],
      },
      {
        titulo: 'Vitaminas de los primeros días', fuente: G, pag: '15',
        puntos: [
          'La guía indica dar vitaminas con antibióticos en el bebedero los primeros 4 días de vida a los lotes nuevos, y repetir al sexto día.',
          'Los antibióticos solo deben usarse con receta del veterinario (vea «Medicamentos»).',
        ],
      },
      {
        titulo: 'Agrandar el círculo', fuente: G, pag: '24, 26',
        puntos: [
          'Agrande el círculo a medida que crecen y cambie poco a poco los bebederos y comederos BB por los de adulto.',
          'Entre el cuarto y el quinto día ponga los bebederos de adulto para que se vayan acostumbrando.',
          'A los 10 días ya se puede retirar el círculo y dejar que los pollitos ocupen todo el galpón.',
        ],
      },
      {
        titulo: 'Luz la primera semana', fuente: C,
        puntos: [
          'Dé 23 horas de luz y 1 hora de oscuridad para que aprendan a encontrar el agua y la comida.',
          'Desde el día 7 deles entre 4 y 6 horas seguidas de oscuridad cada noche: descansan mejor y tienen menos problemas de patas.',
        ],
      },
    ],
  },
  {
    id: 'crecimiento',
    nombre: 'Crecimiento (días 11 a 30)',
    icono: '🐥',
    desde: 11,
    hasta: 30,
    resumen: 'Vacunas a tiempo, pesaje semanal, cambio a balanceado de crecimiento el día 21 y menos calor cada semana.',
    secciones: [
      {
        titulo: 'Temperatura semana a semana', fuente: G, pag: '32',
        puntos: [
          'Semana 2: de 26 a 28 °C.',
          'Semana 3: de 24 a 26 °C.',
          'Semana 4: de 23 a 25 °C.',
          'Mantenga la temperatura pareja durante el día y bájela poco a poco a medida que crecen.',
        ],
      },
      {
        titulo: 'Comederos y bebederos', fuente: G, pag: '24, 26',
        puntos: [
          'Use 1 bebedero automático tipo campana por cada 80 pollos.',
          'Use 1 comedero tipo tolva de 12 a 15 kg por cada 30 pollos.',
          'El borde del comedero debe quedar debajo del buche del pollo parado.',
          'El bebedero de adulto va a una altura entre el lomo y los ojos del pollo: el pollo no debe bajar la cabeza para tomar agua.',
          'Deje de 80 a 100 cm entre la línea de comederos y la de bebederos.',
          'Ningún pollo debe caminar más de 2 o 3 metros para llegar al agua.',
        ],
      },
      {
        titulo: 'Cambio de balanceado', fuente: G, pag: '21, 24',
        puntos: [
          'Iniciador del día 1 al 20; crecimiento del día 21 al 30; terminador del día 31 a la venta.',
          'Evite el cambio brusco: haga el cambio de forma gradual, mezclando los dos balanceados unos días.',
        ],
      },
      {
        titulo: 'Pesaje semanal', fuente: G, pag: '39-40',
        puntos: [
          'Pese las aves una vez por semana.',
          'Pese el 10 % del lote tomado al azar: si tiene 1.000 pollos, pese 100.',
          'Pesos de referencia: día 7, 164 g; día 14, 430 g; día 21, 840 g; día 28, 1.397 g.',
          'Manéjelas con mucho cuidado al pesarlas para no estresarlas, porque comerían menos.',
          'El pesaje sirve para ver si la conversión del alimento es la adecuada.',
        ],
      },
      {
        titulo: 'Ventilación', fuente: G, pag: '36-37',
        puntos: [
          'Ventile para renovar el aire, bajar la humedad y el polvo y sacar los gases que causan mal olor.',
          'Si el ambiente no es cómodo, los pollos comen menos y crecen menos.',
          'Si al entrar le arden los ojos o huele fuerte a amoníaco, falta ventilación.',
        ],
      },
    ],
  },
  {
    id: 'terminacion',
    nombre: 'Terminación (día 31 a la venta)',
    icono: '🐔',
    desde: 31,
    hasta: 70,
    resumen: 'Balanceado terminador, mucha agua y ventilación, cuidar el calor y preparar la venta (42 a 45 días).',
    secciones: [
      {
        titulo: 'Balanceado terminador y vitaminas', fuente: G, pag: '15, 21',
        puntos: [
          'Desde el día 31 dé balanceado terminador hasta la venta (faena).',
          'A los 31 días repita las vitaminas en el bebedero.',
          'Respete los días de retiro de cualquier medicamento antes de vender (lo dice la etiqueta).',
        ],
      },
      {
        titulo: 'Peso para la venta', fuente: G, pag: '9, 39',
        puntos: [
          'Los pollos se venden a partir de los 42 a 45 días.',
          'Pesos de referencia: día 35, 2.017 g; día 42, 2.541 g.',
        ],
      },
      {
        titulo: 'Espacio por ave', fuente: G, pag: '33',
        puntos: [
          'En galpones rústicos se recomiendan de 8 a 10 aves por metro cuadrado.',
          'En verano, 8 aves por metro cuadrado; en invierno, 10.',
        ],
      },
      {
        titulo: 'Manejo del calor', fuente: G, pag: '25, 37',
        puntos: [
          'El agua regula la temperatura del cuerpo del pollo: con calor beben mucho más.',
          'En verano o en zonas calurosas, aumentar la velocidad del aire ayuda a bajar la temperatura.',
          'Los ventiladores y extractores son la parte principal del enfriamiento del galpón.',
        ],
      },
      {
        titulo: 'Preparar la venta', fuente: C,
        puntos: [
          'Retire el alimento entre 8 y 12 horas antes de sacar las aves (ayuno). El agua se deja hasta el final.',
          'Saque las aves en horas frescas, con poca luz para que estén tranquilas.',
          'Agárrelas con cuidado por el cuerpo o por las dos patas; nunca por las alas o el cuello.',
          'Anote a quién vendió, cuántas aves, los kilos y el precio (trazabilidad).',
        ],
      },
    ],
  },
  {
    id: 'cierre',
    nombre: 'Cierre del lote',
    icono: '📒',
    desde: 71,
    hasta: 99999,
    resumen: 'Sacar las cuentas, aprender del lote y dejar el galpón listo para el siguiente.',
    secciones: [
      {
        titulo: 'Resultado del lote', fuente: G, pag: '7',
        puntos: [
          'Con los registros diarios sabrá el resultado de su producción y si las ganancias son mayores que la inversión.',
          'Revise en Cuentas la ganancia, el costo por pollo y por kilo, la conversión y la mortalidad.',
          'Compare con el lote anterior: ¿qué salió mejor y qué salió peor?',
        ],
      },
      {
        titulo: 'Después de la venta', fuente: G, pag: '12, 17, 28',
        puntos: [
          'Saque la cama: la cama usada sirve para el compost.',
          'Limpie, desinfecte y encale el galpón, y respete el vacío sanitario de 15 a 20 días.',
          'Cierre el lote en la app para que quede guardado en el historial.',
        ],
      },
    ],
  },
];

// ---------------------------------------------------------------------------
// TEMAS: consulta en cualquier momento.
// ---------------------------------------------------------------------------
export const TEMAS = [
  {
    id: 'vacunacion',
    nombre: 'Calendario sanitario y vacunas',
    icono: '💉',
    secciones: [
      {
        titulo: 'Calendario sanitario para pollos parrilleros', fuente: G, pag: '15',
        puntos: [
          'Días 1 a 4: vitaminas con antibióticos en el bebedero (lotes nuevos). Repetir al sexto día.',
          'Día 7: vacuna Newcastle HB1 y Gumboro intermedia, en el agua.',
          'Día 14: Gumboro intermedia en el agua de bebida.',
          'Día 14: antiparasitario en el agua, si es necesario.',
          'Día 21: vacuna Newcastle La Sota en el agua de bebida.',
          'Día 31: vitaminas en el bebedero.',
          'El programa de vacunación se ajusta a los riesgos de enfermedad de cada zona: confírmelo con su veterinario.',
        ],
      },
      {
        titulo: 'Cómo vacunar en el agua', fuente: G, pag: '12-13, 15',
        puntos: [
          'Las aves no deben beber agua de 2 a 4 horas antes de vacunar; en días de calor, como máximo 2 horas sin agua.',
          'El agua no debe tener cloro ni otro desinfectante.',
          'Prepare la vacuna en recipientes de plástico: los de aluminio inactivan la vacuna.',
          'Lave los bebederos con agua sin desinfectante y ponga un 50 % más de bebederos para que todas tomen al mismo tiempo.',
          'La vacunación debe durar como máximo 2 horas.',
          'No vacune en las horas de más calor.',
          'Aplique la dosis que indica el fabricante; no fraccione la dosis.',
        ],
      },
      {
        titulo: 'Cuidado de las vacunas', fuente: G, pag: '12-13, 20',
        puntos: [
          'Guarde las vacunas entre 2 y 8 °C, en un lugar exclusivo para ellas.',
          'No exponga la vacuna directamente al sol.',
          'No vacune aves que estén enfermas.',
          'No dé antibióticos el día antes ni el día después de vacunar.',
          'Observe la reacción del lote durante los 7 días siguientes.',
          'Anote cada vacunación en la planilla de registro.',
        ],
      },
    ],
  },
  {
    id: 'agua',
    nombre: 'Agua',
    icono: '💧',
    secciones: [
      {
        titulo: 'Calidad del agua', fuente: G, pag: '25-26',
        puntos: [
          'El agua debe ser potable: limpia, fresca, sin gérmenes ni contaminantes, como la que usted quisiera beber.',
          'Debe estar disponible en todo momento de la producción.',
          'El pollito es 85 % agua y el pollo adulto, 70 %: cualquier baja en el consumo de agua afecta al rendimiento.',
          'El agua sucia transmite muchas enfermedades a los pollos.',
          'Lave los bebederos por lo menos una vez al día.',
          'Haga análisis del agua (bacteriológicos y fisicoquímicos) de vez en cuando.',
        ],
      },
      {
        titulo: 'Consumo de agua por cada 100 pollos', fuente: G, pag: '25',
        puntos: TABLA_AGUA.map((l, i) => `Semana ${i + 1}: unos ${l} litros al día por cada 100 pollos.`)
          .concat(['El consumo de agua sube con el calor y con la edad de los pollos.']),
      },
      {
        titulo: 'Tanque y tuberías', fuente: G, pag: '11, 23',
        puntos: [
          'Cada galpón necesita un tanque de al menos 200 ml por pollo: para 10.000 aves, un tanque de 2.000 litros.',
          'Lave y desinfecte tanques y tuberías; revise las tuberías dos veces por semana.',
        ],
      },
    ],
  },
  {
    id: 'alimentacion',
    nombre: 'Alimentación',
    icono: '🌾',
    secciones: [
      {
        titulo: 'Tipos de balanceado', fuente: G, pag: '21-22',
        puntos: BALANCEADOS.map((b) => `${b.nombre} (días ${b.dias}): unos ${String(b.kgPorAve).replace('.', ',')} kg por ave, ${b.proteina} % de proteína.`)
          .concat(['Comprar balanceado comercial es la forma más simple de alimentar a los pollos; hay uno para cada etapa.']),
      },
      {
        titulo: 'Composición del balanceado', fuente: G, pag: '21-22',
        puntos: [
          'Proteína: iniciador 22 %, crecimiento 20 %, terminador 18 % (a base de expeler de soja).',
          'Calcio: 1,05 %, 0,90 % y 0,85 %. Fósforo disponible: 0,50 %, 0,45 % y 0,42 %.',
          'La energía (maíz, sorgo o trigo) es del 40 al 65 % de la fórmula; vitaminas y minerales, del 2 al 4 %.',
          'El tamaño de la partícula del balanceado cambia según la edad del pollo.',
        ],
      },
      {
        titulo: 'Consumo diario por ave', fuente: G, pag: '42',
        puntos: TABLA_PESO.filter((p) => p.dia > 0).map((p) => `Día ${p.dia}: unos ${p.diario} g de balanceado por ave al día.`),
      },
      {
        titulo: 'Buenas prácticas con el alimento', fuente: G, pag: '23-24',
        puntos: [
          'Transporte y guarde el alimento de forma que no se dañe ni se contamine.',
          'No cambie el alimento de golpe: hágalo poco a poco.',
          'Si el galpón no es cómodo (calor, frío, mal aire), los pollos comen menos.',
        ],
      },
    ],
  },
  {
    id: 'bioseguridad',
    nombre: 'Bioseguridad',
    icono: '🛡️',
    secciones: [
      {
        titulo: 'Reglas de bioseguridad', fuente: G, pag: '16',
        puntos: [
          'Ponga carteles visibles y un cerco con una sola entrada y salida a la granja.',
          'No tenga perros, gatos ni otras aves domésticas en la granja; no deje entrar aves silvestres a los galpones.',
          'Tenga pediluvios (para el calzado) y rodoluvios (para las ruedas de los vehículos) en todas las entradas y salidas.',
          'Los objetos personales solo entran al galpón si se desinfectaron.',
          'Las visitas no deben haber estado con otras aves en las 48 horas anteriores.',
          'Las visitas firman un registro de entrada que se guarda al menos un año.',
          'Para entrar se usa ropa y botas limpias de la granja.',
        ],
      },
      {
        titulo: 'Qué hacer con las aves muertas', fuente: G, pag: '17',
        puntos: [
          'No deje pollos muertos de un día para otro en la cama, los pasillos ni alrededor del galpón.',
          'Use una fosa con tapa o una compostera.',
          'Una fosa con tapa de 1,80 m de diámetro y 2 m de profundidad alcanza para 15.000 pollos; debe estar a 100 m o más del galpón.',
          'Los envases de medicamentos y vacunas y las jeringas también van a una fosa especial, lejos de la producción.',
        ],
      },
      {
        titulo: 'Compost de aves muertas', fuente: G, pag: '17-18',
        puntos: [
          'El compost no da mal olor, no atrae moscas, cuesta poco y da un buen abono.',
          'Capas en orden: piso de cemento, viruta nueva, cama de aves, aves muertas, cama de aves, aves muertas y por encima viruta o paja.',
          'Calcule el tamaño para una mortalidad normal del 4 o 5 % del lote.',
          'El trabajo se puede hacer al final del día.',
        ],
      },
    ],
  },
  {
    id: 'medicamentos',
    nombre: 'Medicamentos',
    icono: '💊',
    secciones: [
      {
        titulo: 'Uso responsable de medicamentos', fuente: G, pag: '19',
        puntos: [
          'Los medicamentos y vacunas los receta solo un médico veterinario registrado.',
          'Use solo productos registrados y aprobados por la autoridad sanitaria de su país.',
          'Siga al pie de la letra la etiqueta: dosis, tiempo de uso y forma de aplicación.',
        ],
      },
      {
        titulo: 'Qué anotar de cada tratamiento', fuente: G, pag: '19-20',
        puntos: [
          'Por qué se aplicó (receta o diagnóstico del veterinario).',
          'Qué lote se trató, el nombre del producto y si es medicamento o vacuna.',
          'Fecha, dosis, cantidad, vía de aplicación y quién lo aplicó.',
          'Guarde estos registros al menos 3 años.',
        ],
      },
      {
        titulo: 'Botiquín veterinario', fuente: G, pag: '20',
        puntos: [
          'Guarde los medicamentos en un lugar fresco, bien tapados y fuera del alcance de los niños.',
          'Use los productos dentro de su fecha de vencimiento y descarte los vencidos.',
          'Lave y desinfecte los equipos de aplicación después de usarlos.',
          'Deseche de forma segura el material descartable (jeringas, frascos).',
        ],
      },
    ],
  },
  {
    id: 'instalaciones',
    nombre: 'Galpón e instalaciones',
    icono: '🏠',
    secciones: [
      {
        titulo: 'Dónde construir el galpón', fuente: G, pag: '31',
        puntos: [
          'Lejos de otras granjas: 30 m entre galpones y de 500 a 1.000 m de otras granjas y de zonas urbanas.',
          'En un lugar que no se inunde: la humedad estresa a las aves y favorece las enfermedades.',
          'Con luz eléctrica y agua potable constantes, y caminos que se puedan usar todo el año.',
          'Lejos de rutas con mucho tránsito: el ruido estresa a las aves.',
        ],
      },
      {
        titulo: 'Cómo debe ser el galpón', fuente: G, pag: '31-32',
        puntos: [
          'El largo del galpón va de Este a Oeste, para que entre menos sol.',
          'De 10 a 12 m de ancho y hasta 100 m de largo, según la cantidad de aves.',
          'Piso de cemento para facilitar la limpieza.',
          'En zonas cálidas, techo de láminas de aluminio para bajar la temperatura interna.',
          'Mallas, ventiladores y extractores; instalaciones eléctricas seguras.',
        ],
      },
      {
        titulo: 'Cama', fuente: C,
        puntos: [
          'La cama debe estar suelta y seca. Prueba del puño: apriete un puñado; si queda hecho una bola, está muy húmeda.',
          'Retire la cama mojada y reemplácela por material seco (esto también lo pide la guía, pág. 29).',
          'La cama húmeda produce amoníaco, problemas de patas y coccidiosis.',
        ],
      },
    ],
  },
  {
    id: 'enfermedades',
    nombre: 'Enfermedades y síntomas',
    icono: '🩺',
    secciones: [
      {
        titulo: 'Cuándo llamar al veterinario', fuente: G, pag: '8, 15',
        puntos: [
          'Si aparece un problema sanitario, consulte de inmediato a un veterinario o técnico.',
          'Avise a las autoridades sanitarias ante cualquier sospecha de una enfermedad de declaración obligatoria (por ejemplo Newcastle).',
          'Señales de alarma: las muertes suben de golpe, las aves dejan de comer o de beber, respiran con dificultad o tienen diarrea con sangre.',
        ],
      },
      {
        titulo: 'Newcastle', fuente: C,
        puntos: [
          'Síntomas: estornudos, dificultad para respirar, diarrea verdosa, cuello torcido, aves que caminan en círculos y muchas muertes.',
          'Prevención: vacunación (días 7 y 21) y bioseguridad.',
        ],
      },
      {
        titulo: 'Gumboro (bursitis infecciosa)', fuente: C,
        puntos: [
          'Aparece sobre todo entre las 3 y 6 semanas.',
          'Síntomas: aves decaídas, plumas erizadas, diarrea blanca y aguada, y muertes durante unos pocos días.',
          'Prevención: vacunación (días 7 y 14) y buena limpieza entre lotes.',
        ],
      },
      {
        titulo: 'Coccidiosis', fuente: C,
        puntos: [
          'Síntomas: diarrea con sangre o con moco, aves tristes, plumas erizadas y bajo crecimiento.',
          'Está ligada a la cama húmeda: mantenga la cama seca.',
          'Se trata con el medicamento que indique el veterinario.',
        ],
      },
      {
        titulo: 'Bronquitis y problemas respiratorios', fuente: C,
        puntos: [
          'Síntomas: estornudos, ronquidos, ojos llorosos o hinchados y aves agrupadas buscando calor.',
          'Empeoran con el amoníaco, el polvo y los cambios bruscos de temperatura: mejore la ventilación.',
        ],
      },
      {
        titulo: 'Ascitis (agua en el abdomen)', fuente: C,
        puntos: [
          'Síntomas: abdomen hinchado con líquido, cresta morada y aves que respiran con dificultad.',
          'Es más frecuente en zonas altas y frías y en pollos que crecen muy rápido.',
        ],
      },
      {
        titulo: 'Muerte súbita y problemas de patas', fuente: C,
        puntos: [
          'Muerte súbita: aves grandes y sanas que aparecen muertas boca arriba, sobre todo machos.',
          'Patas: aves cojas o sentadas que no quieren caminar; influyen la cama húmeda y la falta de horas de oscuridad.',
        ],
      },
    ],
  },
  {
    id: 'bienestar',
    nombre: 'Bienestar y trazabilidad',
    icono: '🤝',
    secciones: [
      {
        titulo: 'Bienestar animal', fuente: G, pag: '34',
        puntos: [
          'Libres de hambre, sed y mala nutrición.',
          'Libres de incomodidad y malestar.',
          'Libres para comportarse con normalidad, con espacio suficiente y la compañía de otras aves.',
          'Libres de miedo y angustia.',
          'Libres de dolor, heridas y enfermedades.',
        ],
      },
      {
        titulo: 'Trazabilidad', fuente: G, pag: '35',
        puntos: [
          'Es poder seguir el pollo desde su origen hasta la venta, con todo anotado.',
          'Anote quién le vendió cada cosa (pollitos, alimento, medicamentos) y a quién le vendió los pollos.',
          'El animal queda trazado cuando está identificado por lote desde su origen hasta la venta final.',
        ],
      },
      {
        titulo: 'Medio ambiente', fuente: G, pag: '36',
        puntos: [
          'No contamine el agua ni la tierra con basura; separe lo reciclable.',
          'No desperdicie agua y proteja las nacientes.',
        ],
      },
    ],
  },
  {
    id: 'indicadores',
    nombre: 'Registros y cómo medir el lote',
    icono: '📊',
    secciones: [
      {
        titulo: 'Qué anotar', fuente: G, pag: '7, 40-45',
        puntos: [
          'Mortalidad de cada día, con el motivo.',
          'Peso semanal y consumo de balanceado.',
          'Vacunas y medicamentos aplicados.',
          'Entrada de insumos y de medicamentos.',
          'Entrada de personas y de vehículos a la granja.',
          'Control de roedores.',
          'Si lleva el registro cada día, la información no se pierde.',
        ],
      },
      {
        titulo: 'Conversión alimenticia', fuente: C,
        puntos: [
          'Dice cuántos kilos de alimento se gastaron para producir 1 kilo de pollo.',
          'Se calcula así: kilos de alimento consumidos ÷ kilos de pollo producidos.',
          'Cuanto más baja, mejor. Según la tabla de la guía, a los 42 días ronda 1,8.',
        ],
      },
      {
        titulo: 'Mortalidad', fuente: C,
        puntos: [
          'Mortalidad = aves muertas ÷ pollitos recibidos × 100.',
          'La guía calcula una mortalidad normal del 4 al 5 % en todo el lote (pág. 17).',
          'En la primera semana debería ser menor del 1 %.',
        ],
      },
      {
        titulo: 'Índice de eficiencia productiva (IEP)', fuente: C,
        puntos: [
          'Junta en un solo número la supervivencia, el peso, la edad y la conversión.',
          'IEP = (porcentaje de aves vivas × peso promedio en kg) ÷ (edad en días × conversión) × 100.',
          'Más de 300 es un buen resultado.',
        ],
      },
    ],
  },
];

// ---------------------------------------------------------------------------
// PLAN DE RECORDATORIOS: se crean solos al registrar un lote nuevo.
// `dia` es relativo a la llegada; `venta` es relativo al día de venta.
// ---------------------------------------------------------------------------
export const PLAN_TAREAS = [
  { dia: -20, hora: '08:00', titulo: 'Limpiar y desinfectar el galpón', detalle: 'Empieza el vacío sanitario (15 a 20 días).', guia: 'etapa/preparacion' },
  { dia: -2, hora: '08:00', titulo: 'Armar el círculo protector', detalle: '10 cm de cascarilla con papel encima; bebederos y comederos BB.', guia: 'etapa/preparacion' },
  { dia: -1, hora: '08:00', titulo: 'Encender la calefacción', detalle: 'El círculo debe estar a 32 o 33 °C al llegar los pollitos.', guia: 'etapa/preparacion' },
  { dia: 0, hora: '07:00', titulo: 'Llegan los pollitos', detalle: 'Al círculo enseguida. 2 a 3 h solo agua con vitaminas, después alimento. Pesar una muestra (37 a 40 g).', guia: 'etapa/recepcion' },
  { dia: 0, hora: '08:00', titulo: 'Vitaminas (días 1 a 4)', detalle: 'En el bebedero. Antibióticos solo con receta del veterinario.', guia: 'tema/vacunacion' },
  { dia: 4, hora: '08:00', titulo: 'Poner bebederos de adulto', detalle: 'Que se vayan acostumbrando.', guia: 'etapa/recepcion' },
  { dia: 6, hora: '08:00', titulo: 'Repetir vitaminas', detalle: 'En el bebedero.', guia: 'tema/vacunacion' },
  { dia: 7, hora: '07:00', titulo: 'Vacuna Newcastle HB1 + Gumboro', detalle: 'En el agua. Agua sin cloro, recipiente de plástico, máx. 2 h.', guia: 'tema/vacunacion' },
  { dia: 7, hora: '09:00', titulo: 'Pesar el 10 % del lote', detalle: 'Meta: 164 g.', guia: 'etapa/crecimiento' },
  { dia: 10, hora: '08:00', titulo: 'Retirar el círculo', detalle: 'Los pollitos ya pueden ocupar todo el galpón.', guia: 'etapa/recepcion' },
  { dia: 14, hora: '07:00', titulo: 'Vacuna Gumboro intermedia', detalle: 'En el agua. Antiparasitario si es necesario.', guia: 'tema/vacunacion' },
  { dia: 14, hora: '09:00', titulo: 'Pesar el 10 % del lote', detalle: 'Meta: 430 g.', guia: 'etapa/crecimiento' },
  { dia: 21, hora: '07:00', titulo: 'Vacuna Newcastle La Sota', detalle: 'En el agua de bebida.', guia: 'tema/vacunacion' },
  { dia: 21, hora: '08:00', titulo: 'Cambiar a balanceado de crecimiento', detalle: 'Poco a poco, mezclando con el iniciador.', guia: 'etapa/crecimiento' },
  { dia: 21, hora: '09:00', titulo: 'Pesar el 10 % del lote', detalle: 'Meta: 840 g.', guia: 'etapa/crecimiento' },
  { dia: 28, hora: '09:00', titulo: 'Pesar el 10 % del lote', detalle: 'Meta: 1.397 g.', guia: 'etapa/crecimiento' },
  { dia: 31, hora: '08:00', titulo: 'Cambiar a balanceado terminador', detalle: 'Poco a poco. Vitaminas en el bebedero.', guia: 'etapa/terminacion' },
  { dia: 35, hora: '09:00', titulo: 'Pesar el 10 % del lote', detalle: 'Meta: 2.017 g.', guia: 'etapa/terminacion' },
  { venta: -1, hora: '18:00', titulo: 'Retirar el alimento (ayuno)', detalle: '8 a 12 h antes de sacar las aves. El agua se deja.', guia: 'etapa/terminacion' },
  { venta: 0, hora: '05:00', titulo: 'Día de venta', detalle: 'Anotar cliente, aves, kilos y precio en Cuentas.', guia: 'etapa/terminacion' },
];

export function etapaPorDia(dia) {
  return ETAPAS.find((e) => dia >= e.desde && dia <= e.hasta) || (dia < 0 ? ETAPAS[0] : ETAPAS[ETAPAS.length - 1]);
}

// Lista plana de fragmentos para el buscador del chat.
export function fragmentosGuia() {
  const out = [];
  const agregar = (prefijo, origen, s, i) =>
    out.push({ id: `${prefijo}#${i}`, ruta: prefijo, origen, titulo: s.titulo, puntos: s.puntos, fuente: s.fuente, pag: s.pag });
  for (const e of ETAPAS) e.secciones.forEach((s, i) => agregar(`etapa/${e.id}`, e.nombre, s, i));
  for (const t of TEMAS) t.secciones.forEach((s, i) => agregar(`tema/${t.id}`, t.nombre, s, i));
  out.push({
    id: 'tablas#temperatura', ruta: 'tablas', origen: 'Tablas de referencia', fuente: G, pag: '32',
    titulo: 'Tabla de temperatura de confort por edad',
    puntos: TABLA_TEMPERATURA.map((t) => `${t.texto}: ${t.min} a ${t.max} °C.`).concat([`Humedad: ${HUMEDAD.min} a ${HUMEDAD.max} %.`]),
  });
  out.push({
    id: 'tablas#peso', ruta: 'tablas', origen: 'Tablas de referencia', fuente: G, pag: '39, 42',
    titulo: 'Tabla de peso y consumo de balanceado por edad',
    puntos: TABLA_PESO.filter((p) => p.dia > 0).map((p) => `Día ${p.dia}: peso ${p.peso} g, consumo de ${p.diario} g de balanceado por ave al día.`),
  });
  return out;
}
