// Guía de crianza de pollo de engorde.
// Base redactada con valores de manejo estándar para líneas comerciales (Cobb, Ross).
// PENDIENTE: cotejar y completar con la guía PDF de El Sitio Avícola
// ("16X22 Pollo - FINAL.pdf") cuando esté disponible en el repositorio.
//
// Toda la app lee de aquí: las etapas, los temas, el buscador del chat
// y el plan automático de recordatorios.

export const AVISO_REFERENCIA =
  'Valores de referencia aproximados para pollos de líneas comerciales en buenas condiciones. ' +
  'En galpón abierto o clima cálido es normal quedar un poco por debajo. ' +
  'Ante dudas de salud o vacunas, consulte a su veterinario.';

// Temperatura recomendada a la altura de los pollitos, por edad (días).
export const TABLA_TEMPERATURA = [
  { desde: 0, hasta: 3, min: 31, max: 33 },
  { desde: 4, hasta: 7, min: 29, max: 31 },
  { desde: 8, hasta: 14, min: 27, max: 29 },
  { desde: 15, hasta: 21, min: 24, max: 27 },
  { desde: 22, hasta: 28, min: 21, max: 24 },
  { desde: 29, hasta: 999, min: 18, max: 22 },
];

// Peso vivo promedio (g), consumo acumulado de alimento por ave (g) y consumo diario (g).
export const TABLA_PESO = [
  { dia: 0, peso: 42, acumulado: 0, diario: 0 },
  { dia: 7, peso: 190, acumulado: 165, diario: 35 },
  { dia: 14, peso: 480, acumulado: 560, diario: 75 },
  { dia: 21, peso: 950, acumulado: 1250, diario: 115 },
  { dia: 28, peso: 1550, acumulado: 2250, diario: 150 },
  { dia: 35, peso: 2150, acumulado: 3450, diario: 185 },
  { dia: 42, peso: 2750, acumulado: 4750, diario: 200 },
  { dia: 49, peso: 3300, acumulado: 6150, diario: 210 },
];

export function temperaturaIdeal(dia) {
  const d = Math.max(0, dia);
  return TABLA_TEMPERATURA.find((t) => d >= t.desde && d <= t.hasta);
}

// Interpola la tabla para un día cualquiera.
export function referenciaDia(dia) {
  const d = Math.max(0, Math.min(dia, 49));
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

// ---------------------------------------------------------------------------
// ETAPAS: la app acompaña al lote según el día en que va.
// ---------------------------------------------------------------------------
export const ETAPAS = [
  {
    id: 'preparacion',
    nombre: 'Antes de la llegada',
    icono: '🧹',
    desde: -30,
    hasta: -1,
    resumen: 'Deje el galpón limpio, seco, desinfectado y caliente antes de que lleguen los pollitos.',
    secciones: [
      {
        titulo: 'Limpieza y desinfección del galpón',
        puntos: [
          'Saque toda la cama vieja y el estiércol del lote anterior.',
          'Lave pisos, paredes, cortinas, comederos y bebederos con agua y jabón; luego aplique desinfectante.',
          'Deje el galpón vacío y cerrado entre 10 y 15 días (vacío sanitario) para cortar las enfermedades.',
          'Controle ratas y ratones antes de que entren las aves: son transmisores de enfermedades.',
          'Revise que el techo no tenga goteras y que las cortinas cierren bien.',
        ],
      },
      {
        titulo: 'Cama',
        puntos: [
          'Use viruta de madera, cascarilla de arroz u otro material seco, limpio y sin moho.',
          'Extienda una capa pareja de 5 a 10 cm de grosor.',
          'Una cama húmeda o con hongos enferma a los pollitos: guárdela bajo techo.',
        ],
      },
      {
        titulo: 'Círculo de crianza y equipos',
        puntos: [
          'Arme el círculo o cerco de crianza cerca de la fuente de calor, para unos 30 a 40 pollitos por metro cuadrado.',
          'Coloque papel sobre la cama dentro del círculo y riegue alimento encima los primeros días.',
          'Ponga 1 bebedero de inicio y 1 bandeja de comida por cada 50 a 100 pollitos, repartidos por todo el círculo.',
          'Llene los bebederos unas horas antes de la llegada para que el agua no esté fría.',
        ],
      },
      {
        titulo: 'Precalentar',
        puntos: [
          'Encienda la calefacción (criadoras o campanas) 24 horas antes de la llegada.',
          'Al llegar los pollitos, el aire debe estar entre 31 y 33 °C y la cama tibia (unos 28 a 30 °C).',
          'Ponga la mano o el pie descalzo sobre la cama: si se siente fría, los pollitos también la sentirán.',
          'Procure una humedad entre 60 % y 70 % los primeros días.',
        ],
      },
    ],
  },
  {
    id: 'recepcion',
    nombre: 'Recepción (días 0 a 7)',
    icono: '🐣',
    desde: 0,
    hasta: 7,
    resumen: 'La primera semana decide el lote: calor, agua y comida al alcance desde el primer minuto.',
    secciones: [
      {
        titulo: 'Al llegar los pollitos',
        puntos: [
          'Cuente los pollitos y revise que estén activos, secos y con el ombligo cerrado.',
          'Sáquelos de las cajas con cuidado y suéltelos cerca del agua y la comida.',
          'Anote cuántos llegaron, cuántos venían muertos y el precio por pollito.',
          'Pregunte al proveedor qué vacunas ya traen de la incubadora.',
        ],
      },
      {
        titulo: 'Agua y alimento la primera semana',
        puntos: [
          'El agua debe estar limpia, fresca y siempre disponible. Lave los bebederos todos los días.',
          'Use alimento de inicio (preinicio) en migaja, en las bandejas y sobre el papel.',
          'Revise el buche: a las 8 horas al menos 8 de cada 10 pollitos deben tener el buche lleno y blando; a las 24 horas, casi todos.',
          'Si muchos tienen el buche vacío o duro, revise la temperatura, el agua y que alcancen la comida.',
        ],
      },
      {
        titulo: 'Cómo saber si tienen frío o calor',
        puntos: [
          'Amontonados debajo de la fuente de calor y piando fuerte: tienen frío. Suba la temperatura.',
          'Lejos del calor, con el pico abierto, jadeando y con las alas separadas: tienen calor. Baje la temperatura o ventile.',
          'Todos juntos hacia un solo lado: hay una corriente de aire. Cierre la cortina de ese lado.',
          'Repartidos por todo el círculo, comiendo, bebiendo y durmiendo tranquilos: la temperatura está bien.',
        ],
      },
      {
        titulo: 'Luz la primera semana',
        puntos: [
          'Dé 23 horas de luz y 1 hora de oscuridad para que aprendan a encontrar el agua y la comida.',
          'Use luz fuerte (unos 30 a 40 lux) en la zona del círculo.',
        ],
      },
      {
        titulo: 'Ampliar el espacio',
        puntos: [
          'Desde el día 3 o 4, agrande el círculo poco a poco según crezcan.',
          'Hacia el día 7 a 10 retire el papel y las bandejas de inicio y pase a comederos de tolva.',
        ],
      },
      {
        titulo: 'Mortalidad normal de la primera semana',
        puntos: [
          'Lo normal es que mueran menos de 1 de cada 100 pollitos (menos del 1 %) en la primera semana.',
          'Si mueren más, revise temperatura, agua y calidad del pollito, y avise al proveedor y al veterinario.',
        ],
      },
    ],
    tareas: [],
  },
  {
    id: 'crecimiento',
    nombre: 'Crecimiento (días 8 a 24)',
    icono: '🐥',
    desde: 8,
    hasta: 24,
    resumen: 'Bajar el calor poco a poco, dar más espacio, vacunar a tiempo y pesar cada semana.',
    secciones: [
      {
        titulo: 'Temperatura y ventilación',
        puntos: [
          'Baje la temperatura unos 2 a 3 °C por semana (vea la tabla de temperaturas).',
          'Abra las cortinas en las horas calientes para sacar el aire húmedo y el amoníaco.',
          'Si al entrar al galpón le arden los ojos o huele fuerte a amoníaco, falta ventilación.',
          'Retire la calefacción cuando el ambiente se mantenga por encima de 24 °C de día y de noche.',
        ],
      },
      {
        titulo: 'Comederos y bebederos',
        puntos: [
          'Use 1 comedero de tolva por cada 30 a 35 aves.',
          'Use 1 bebedero de campana por cada 80 a 100 aves, o 1 niple por cada 10 a 12 aves.',
          'Suba los comederos a medida que crecen: el borde debe quedar a la altura del lomo del ave.',
          'Los niples deben quedar a la altura de la cabeza, de modo que el ave estire un poco el cuello para beber.',
          'Un ave bebe más o menos el doble de agua que de alimento, y mucho más cuando hace calor.',
        ],
      },
      {
        titulo: 'Cambio de alimento',
        puntos: [
          'Alrededor del día 11 pase del alimento de inicio al de crecimiento.',
          'Haga el cambio mezclando los dos alimentos durante 2 o 3 días para no estresarlos.',
        ],
      },
      {
        titulo: 'Luz después de la primera semana',
        puntos: [
          'Desde el día 7 deles entre 4 y 6 horas seguidas de oscuridad cada noche: descansan mejor y tienen menos problemas de patas.',
          'Basta con una luz más suave (unos 5 a 10 lux) el resto del día.',
        ],
      },
      {
        titulo: 'Pesaje semanal',
        puntos: [
          'Una vez por semana pese al menos 50 aves (o 1 de cada 100) tomadas de distintos puntos del galpón.',
          'Calcule el promedio y compárelo con la tabla de pesos.',
          'Si el lote se ve muy disparejo (unos muy grandes y otros muy pequeños), revise el espacio en los comederos y bebederos.',
        ],
      },
    ],
  },
  {
    id: 'engorde',
    nombre: 'Engorde (día 25 a la venta)',
    icono: '🐔',
    desde: 25,
    hasta: 60,
    resumen: 'Mucha ventilación, agua fresca, cuidar el calor y preparar la venta.',
    secciones: [
      {
        titulo: 'Alimento de finalización',
        puntos: [
          'Alrededor del día 25 cambie al alimento de engorde o finalización, mezclando 2 o 3 días.',
          'Respete los días de retiro de cualquier medicamento antes de la venta (lo dice la etiqueta).',
        ],
      },
      {
        titulo: 'Espacio por ave',
        puntos: [
          'En galpón abierto y clima cálido calcule de 8 a 10 aves por metro cuadrado al final.',
          'En clima templado o con buena ventilación pueden ser de 10 a 12 aves por metro cuadrado.',
          'Con demasiadas aves por metro cuadrado crecen menos, se ensucia la cama y suben las muertes por calor.',
        ],
      },
      {
        titulo: 'Manejo del calor',
        puntos: [
          'Las aves grandes sufren mucho con el calor. Abra las cortinas y use ventiladores en las horas más calientes.',
          'Asegure agua fresca y abundante; si puede, dé sombra al tanque y a las tuberías.',
          'En días muy calientes retire el alimento en las horas de más calor (más o menos de 11 a.m. a 3 p.m.) y deles de comer en la mañana temprano y en la tarde.',
          'Puede usar electrolitos en el agua en días de calor fuerte.',
          'No mueva ni moleste a las aves en las horas calientes.',
        ],
      },
      {
        titulo: 'Preparar la venta',
        puntos: [
          'Retire el alimento entre 8 y 12 horas antes de sacar las aves (ayuno). El agua se deja hasta el final.',
          'Saque las aves en horas frescas (de noche o al amanecer), con poca luz para que estén tranquilas.',
          'Agárrelas con cuidado por el cuerpo o por las dos patas; nunca por las alas o el cuello.',
          'Anote cuántas aves salieron, los kilos totales y el precio de venta.',
          'Antes del sacrificio vuelva a darles 23 horas de luz los últimos 3 días para que estén tranquilas al cargarlas.',
        ],
      },
    ],
  },
  {
    id: 'cierre',
    nombre: 'Cierre del lote',
    icono: '📒',
    desde: 61,
    hasta: 9999,
    resumen: 'Sacar las cuentas, aprender del lote y dejar el galpón listo para el siguiente.',
    secciones: [
      {
        titulo: 'Cuentas del lote',
        puntos: [
          'Revise en Cuentas la ganancia, el costo por pollo, el costo por kilo y la conversión.',
          'Compare con el lote anterior: ¿qué salió mejor y qué salió peor?',
          'Cierre el lote en la app para que quede guardado en el historial.',
        ],
      },
      {
        titulo: 'Después de la venta',
        puntos: [
          'Saque la cama y el estiércol (pueden servir de abono si se compostan).',
          'Lave y desinfecte todo, y respete el vacío sanitario antes del próximo lote.',
          'Cría siempre aves de una sola edad en el galpón: todo entra junto y todo sale junto.',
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
    id: 'bioseguridad',
    nombre: 'Bioseguridad',
    icono: '🛡️',
    secciones: [
      {
        titulo: 'Reglas básicas de bioseguridad',
        puntos: [
          'Ponga un pediluvio (bandeja con desinfectante) en la entrada del galpón y cambie el líquido cada pocos días.',
          'Use ropa y botas que solo se usen dentro del galpón.',
          'Lávese las manos al entrar y al salir.',
          'Evite las visitas. Si alguien entra, que se cambie las botas y anote su nombre.',
          'No tenga aves de patio, patos ni cerdos cerca del galpón de pollos.',
          'Ponga malla en las ventanas para que no entren pájaros silvestres.',
          'Controle ratas, ratones e insectos todo el tiempo.',
        ],
      },
      {
        titulo: 'Qué hacer con las aves muertas',
        puntos: [
          'Recoja las aves muertas todos los días, varias veces al día.',
          'Anote cuántas murieron y, si puede, por qué.',
          'Entiérrelas en una fosa con cal o llévelas a una compostera, lejos del galpón y de fuentes de agua.',
          'Nunca las tire al río ni se las dé a otros animales.',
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
        titulo: 'Calidad y cantidad de agua',
        puntos: [
          'Sin agua las aves dejan de comer: el agua es el nutriente más importante.',
          'Un ave bebe más o menos el doble de agua que de alimento; con calor puede beber hasta el triple o el cuádruple.',
          'Lave bebederos y tanques con frecuencia; el agua sucia transmite enfermedades.',
          'Una baja repentina en el consumo de agua suele ser la primera señal de que algo anda mal.',
          'Si el agua es de pozo o de río, hágala analizar y clórela.',
        ],
      },
    ],
  },
  {
    id: 'cama',
    nombre: 'Cama',
    icono: '🪵',
    secciones: [
      {
        titulo: 'Cuidado de la cama',
        puntos: [
          'La cama debe estar suelta y seca. Prueba del puño: apriete un puñado; si queda hecha bola, está muy húmeda.',
          'Retire y cambie la cama mojada que queda debajo de bebederos con goteras.',
          'Remueva la cama si se forma costra.',
          'La cama húmeda produce amoníaco, problemas de patas, pechugas lastimadas y coccidiosis.',
        ],
      },
    ],
  },
  {
    id: 'vacunacion',
    nombre: 'Vacunación',
    icono: '💉',
    secciones: [
      {
        titulo: 'Plan de vacunación orientativo',
        puntos: [
          'El plan depende de su zona y de las enfermedades que haya en ella: confírmelo siempre con su veterinario y con la autoridad sanitaria local.',
          'Marek y, muchas veces, Newcastle y Bronquitis se aplican en la incubadora: pregunte al proveedor.',
          'Días 7 a 10: Newcastle + Bronquitis (si no vinieron vacunados), en agua o en gota en el ojo.',
          'Días 12 a 16: Gumboro.',
          'Días 18 a 21: refuerzo de Newcastle (y de Gumboro si el veterinario lo indica).',
          'Anote cada vacuna en la app: fecha, nombre, lote de la vacuna y forma de aplicación.',
        ],
      },
      {
        titulo: 'Cómo vacunar en el agua',
        puntos: [
          'Desde el día anterior no ponga cloro ni desinfectante en el agua: mata la vacuna.',
          'Retire el agua 1 a 2 horas antes para que las aves tengan sed.',
          'Mezcle la vacuna con agua limpia y fresca y agregue leche en polvo descremada (unos 2 g por litro) o el estabilizador que indique el fabricante.',
          'Prepare solo la cantidad de agua que consumirán en 1 a 2 horas.',
          'Use la vacuna enseguida, protegida del sol, y deseche los frascos de forma segura.',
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
        titulo: 'Cuándo llamar al veterinario',
        puntos: [
          'Si las muertes suben de golpe de un día a otro.',
          'Si las aves dejan de comer o de beber.',
          'Si ve aves con problemas para respirar, torcidas o con diarrea con sangre.',
          'No medique a ciegas: un antibiótico mal usado cuesta dinero y no cura los virus.',
        ],
      },
      {
        titulo: 'Newcastle',
        puntos: [
          'Síntomas: estornudos, dificultad para respirar, diarrea verdosa, cuello torcido, aves que caminan en círculos y muchas muertes.',
          'Prevención: vacunación y bioseguridad. Si sospecha Newcastle, avise a la autoridad sanitaria.',
        ],
      },
      {
        titulo: 'Gumboro (bursitis infecciosa)',
        puntos: [
          'Aparece sobre todo entre las 3 y 6 semanas.',
          'Síntomas: aves decaídas, plumas erizadas, diarrea blanca y aguada, y muertes durante unos pocos días.',
          'Prevención: vacunación a tiempo y buena limpieza entre lotes.',
        ],
      },
      {
        titulo: 'Bronquitis infecciosa',
        puntos: [
          'Síntomas: estornudos, ronquidos, ojos llorosos y aves agrupadas buscando calor.',
          'Prevención: vacunación, buena ventilación y evitar el frío.',
        ],
      },
      {
        titulo: 'Coccidiosis',
        puntos: [
          'Síntomas: diarrea con sangre o con moco, aves tristes, plumas erizadas y bajo crecimiento.',
          'Está ligada a la cama húmeda: mantenga la cama seca.',
          'Se previene con anticoccidiales en el alimento y se trata con el medicamento que indique el veterinario.',
        ],
      },
      {
        titulo: 'Ascitis (agua en el abdomen)',
        puntos: [
          'Síntomas: abdomen hinchado con líquido, cresta morada, aves que respiran con dificultad.',
          'Es más frecuente en zonas altas y frías y en pollos que crecen muy rápido.',
          'Prevención: buena ventilación sin enfriar a las aves y, en zonas altas, controlar el crecimiento con el programa de luz y de alimento.',
        ],
      },
      {
        titulo: 'Muerte súbita',
        puntos: [
          'Aves grandes y sanas que aparecen muertas boca arriba.',
          'Es más común en machos de crecimiento rápido.',
          'Ayuda dar horas de oscuridad cada noche y no estresar a las aves.',
        ],
      },
      {
        titulo: 'Problemas respiratorios (CRD, colibacilosis)',
        puntos: [
          'Síntomas: estornudos, ruidos al respirar, ojos hinchados y bajo consumo.',
          'Suelen empeorar con el amoníaco, el polvo y los cambios bruscos de temperatura.',
          'Mejore la ventilación y consulte al veterinario para el tratamiento.',
        ],
      },
      {
        titulo: 'Problemas de patas',
        puntos: [
          'Aves cojas o sentadas que no quieren caminar.',
          'Causas frecuentes: cama húmeda, crecimiento muy rápido y falta de horas de oscuridad.',
        ],
      },
    ],
  },
  {
    id: 'indicadores',
    nombre: 'Cómo medir el lote',
    icono: '📊',
    secciones: [
      {
        titulo: 'Conversión alimenticia',
        puntos: [
          'Dice cuántos kilos de alimento se gastaron para producir 1 kilo de pollo.',
          'Se calcula así: kilos de alimento consumidos ÷ kilos de pollo producidos.',
          'Cuanto más baja, mejor. A los 42 días un buen lote está cerca de 1,7.',
        ],
      },
      {
        titulo: 'Mortalidad',
        puntos: [
          'Mortalidad = aves muertas ÷ pollitos recibidos × 100.',
          'Lo normal: menos del 1 % la primera semana y menos del 4 a 5 % en todo el lote.',
        ],
      },
      {
        titulo: 'Índice de eficiencia productiva (IEP)',
        puntos: [
          'Junta en un solo número la supervivencia, el peso, la edad y la conversión.',
          'IEP = (porcentaje de aves vivas × peso promedio en kg) ÷ (edad en días × conversión) × 100.',
          'Más de 300 es un buen resultado; más de 350 es excelente.',
        ],
      },
      {
        titulo: 'Qué anotar todos los días',
        puntos: [
          'Aves muertas.',
          'Alimento consumido (kg o bultos).',
          'Temperatura mínima y máxima del galpón.',
          'Agua consumida, si tiene cómo medirla.',
          'Vacunas y medicamentos aplicados.',
          'Una vez por semana: el peso promedio.',
        ],
      },
    ],
  },
];

// ---------------------------------------------------------------------------
// PLAN DE RECORDATORIOS: se crean solos al registrar un lote nuevo.
// `dia` es relativo a la fecha de llegada. `venta` = relativo al día de venta.
// ---------------------------------------------------------------------------
export const PLAN_TAREAS = [
  { dia: -2, hora: '08:00', titulo: 'Preparar el galpón', detalle: 'Cama nueva, círculo de crianza, comederos y bebederos listos.', guia: 'etapa/preparacion' },
  { dia: -1, hora: '08:00', titulo: 'Encender la calefacción', detalle: 'Precalentar 24 h antes de la llegada (31 a 33 °C).', guia: 'etapa/preparacion' },
  { dia: 0, hora: '07:00', titulo: 'Llegan los pollitos', detalle: 'Contarlos, revisarlos y soltarlos cerca del agua y la comida.', guia: 'etapa/recepcion' },
  { dia: 1, hora: '08:00', titulo: 'Revisar buches', detalle: 'Casi todos deben tener el buche lleno y blando.', guia: 'etapa/recepcion' },
  { dia: 3, hora: '08:00', titulo: 'Agrandar el círculo', detalle: 'Dar más espacio poco a poco.', guia: 'etapa/recepcion' },
  { dia: 7, hora: '08:00', titulo: 'Pesar las aves (semana 1)', detalle: 'Pesar al menos 50 aves. Meta aproximada: 190 g.', guia: 'etapa/crecimiento' },
  { dia: 7, hora: '18:00', titulo: 'Cambiar la luz', detalle: 'Desde hoy, 4 a 6 horas de oscuridad cada noche.', guia: 'etapa/crecimiento' },
  { dia: 8, hora: '07:00', titulo: 'Vacuna Newcastle + Bronquitis', detalle: 'Si no vinieron vacunados. Confirmar con el veterinario.', guia: 'tema/vacunacion' },
  { dia: 10, hora: '08:00', titulo: 'Quitar papel y bandejas de inicio', detalle: 'Pasar a comederos de tolva.', guia: 'etapa/recepcion' },
  { dia: 11, hora: '08:00', titulo: 'Cambiar a alimento de crecimiento', detalle: 'Mezclar con el de inicio 2 o 3 días.', guia: 'etapa/crecimiento' },
  { dia: 14, hora: '07:00', titulo: 'Vacuna Gumboro', detalle: 'Días 12 a 16 según el veterinario. Agua sin cloro.', guia: 'tema/vacunacion' },
  { dia: 14, hora: '08:00', titulo: 'Pesar las aves (semana 2)', detalle: 'Meta aproximada: 480 g.', guia: 'etapa/crecimiento' },
  { dia: 21, hora: '07:00', titulo: 'Refuerzo Newcastle', detalle: 'Según el plan del veterinario.', guia: 'tema/vacunacion' },
  { dia: 21, hora: '08:00', titulo: 'Pesar las aves (semana 3)', detalle: 'Meta aproximada: 950 g.', guia: 'etapa/crecimiento' },
  { dia: 25, hora: '08:00', titulo: 'Cambiar a alimento de engorde', detalle: 'Mezclar con el anterior 2 o 3 días.', guia: 'etapa/engorde' },
  { dia: 28, hora: '08:00', titulo: 'Pesar las aves (semana 4)', detalle: 'Meta aproximada: 1,55 kg.', guia: 'etapa/engorde' },
  { dia: 35, hora: '08:00', titulo: 'Pesar las aves (semana 5)', detalle: 'Meta aproximada: 2,15 kg.', guia: 'etapa/engorde' },
  { venta: -3, hora: '18:00', titulo: 'Volver a 23 h de luz', detalle: 'Faltan 3 días para la venta.', guia: 'etapa/engorde' },
  { venta: -1, hora: '18:00', titulo: 'Retirar el alimento (ayuno)', detalle: '8 a 12 h antes de sacar las aves. El agua se deja.', guia: 'etapa/engorde' },
  { venta: 0, hora: '05:00', titulo: 'Día de venta', detalle: 'Anotar aves, kilos y precio en Cuentas.', guia: 'etapa/engorde' },
];

export function etapaPorDia(dia) {
  return ETAPAS.find((e) => dia >= e.desde && dia <= e.hasta) || ETAPAS[ETAPAS.length - 1];
}

// Lista plana de fragmentos para el buscador del chat.
export function fragmentosGuia() {
  const out = [];
  for (const e of ETAPAS) {
    out.push({ id: `etapa/${e.id}#resumen`, ruta: `etapa/${e.id}`, origen: e.nombre, titulo: e.nombre, puntos: [e.resumen] });
    e.secciones.forEach((s, i) =>
      out.push({ id: `etapa/${e.id}#${i}`, ruta: `etapa/${e.id}`, origen: e.nombre, titulo: s.titulo, puntos: s.puntos })
    );
  }
  for (const t of TEMAS) {
    t.secciones.forEach((s, i) =>
      out.push({ id: `tema/${t.id}#${i}`, ruta: `tema/${t.id}`, origen: t.nombre, titulo: s.titulo, puntos: s.puntos })
    );
  }
  out.push({
    id: 'tablas#temperatura',
    ruta: 'tablas',
    origen: 'Tablas de referencia',
    titulo: 'Tabla de temperatura por edad',
    puntos: TABLA_TEMPERATURA.map((t) =>
      t.hasta > 100 ? `Desde el día ${t.desde}: ${t.min} a ${t.max} °C.` : `Días ${t.desde} a ${t.hasta}: ${t.min} a ${t.max} °C.`
    ),
  });
  out.push({
    id: 'tablas#peso',
    ruta: 'tablas',
    origen: 'Tablas de referencia',
    titulo: 'Tabla de peso y consumo de alimento por edad',
    puntos: TABLA_PESO.filter((p) => p.dia > 0).map(
      (p) => `Día ${p.dia}: peso ${p.peso} g, alimento acumulado ${p.acumulado} g por ave, consumo diario ${p.diario} g.`
    ),
  });
  return out;
}
