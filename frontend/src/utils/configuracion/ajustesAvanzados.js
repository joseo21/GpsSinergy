/*
 * LOS AJUSTES AVANZADOS DE SU DISEÑO, SOBRE NUESTRA API (19-11-2026).
 *
 * Copiado de su `utils/layout/advancedConfiguration.js`: los grupos, los
 * textos, la validación y la cuenta de cambios, tal cual. Lo que cambió:
 *
 *   los ids      son las claves de `/api/umbrales-informe`
 *                (`margenVueltaC`, `cargaMinPts`, ...)
 *   los rangos   los del formulario que ya estaba, que son los que la API
 *                acepta: ofrecer 1 punto donde la API pide 3 es ofrecer lo
 *                que va a rechazar
 *   la fábrica   NO va escrita acá: la manda el servidor (`fabrica`), que
 *                es quien la decide (`db/semillas/umbrales_informe.sql`)
 *   lo guardado  en la base, no en `localStorage`: se sacaron la lectura,
 *                la escritura y el historial locales
 */
export const ADVANCED_GROUPS = [
  {
    id: "temperature",
    category: "Temperatura",
    title: "Cuándo se cierra una excursión de temperatura",
    description:
      "Una excursión termina cuando la temperatura vuelve adentro del rango con margen de sobra, en los dos sentidos. Sin margen, una sonda que oscila sobre el límite parte una misma excursión en varias.",
    reference:
      "Medido sobre la flota: sin margen salen 303 excursiones en vez de 286, y la mediana de duración baja de 129 a 112 minutos. No borra excursiones: junta los pedazos de una misma.",
    fields: [
      {
        id: "margenVueltaC",
        label: "Margen de retorno",
        prefix: "Vuelve adentro por",
        suffix: "°C o más",
        unit: "°C",
        min: 0,
        max: 10,
        step: 0.1,
      },
    ],
  },
  {
    id: "fuelLoad",
    category: "Consumo",
    title: "Cuándo una subida de nivel es una carga de combustible",
    description:
      "Con el vehículo detenido y sin avanzar. Se acota por arriba en tiempo porque una carga es rápida: una subida repartida en dos días no es una carga, es el nivel asentándose o la temperatura.",
    reference:
      "Medido: RHDR12 pasó de 30 % a 99 % en dos minutos. Con estos valores salen 70 cargas en 30 días sobre los 15 equipos que reportan nivel.",
    fields: [
      {
        id: "cargaMinPts",
        label: "Subida minima de nivel",
        prefix: "El nivel sube",
        suffix: "puntos",
        unit: "puntos",
        min: 3,
        max: 100,
        step: 1,
      },
      {
        id: "cargaVentanaMin",
        label: "Tiempo maximo",
        prefix: "en hasta",
        suffix: "minutos",
        unit: "min",
        min: 1,
        max: 1440,
        step: 1,
      },
    ],
  },
  {
    id: "fuelDrop",
    category: "Consumo",
    title: "Cuándo una bajada de nivel es sospechosa",
    description:
      "Tolera el ruido del GPS —hasta 3 km/h y 50 m— porque acá el error caro es el otro: una caída perdida es un robo que no se avisa. El techo de ritmo es un techo y no un piso: más rápido que eso es el sensor.",
    reference:
      "Medido: HWFY29 bajó de 90 % a 42 % en un minuto, dos veces, y medio estanque no se sifona en sesenta segundos. Con estos valores salen 4 caídas en 30 días; creyendo los ceros del sensor salían 18, de las cuales 14 eran falsas.",
    fields: [
      {
        id: "caidaMinPts",
        label: "Bajada minima de nivel",
        prefix: "El nivel baja",
        suffix: "puntos",
        unit: "puntos",
        min: 3,
        max: 100,
        step: 1,
      },
      {
        id: "caidaPtsMin",
        label: "Ritmo maximo de bajada",
        prefix: "a no más de",
        suffix: "puntos por minuto",
        unit: "puntos/min",
        min: 0.1,
        max: 100,
        step: 0.1,
      },
    ],
  },
  {
    id: "ignition",
    category: "Horas de motor",
    title: "Cuándo se sospecha que la ignición está mal conectada",
    description:
      "Un equipo que pasa casi todo su tiempo de motor en ralentí y casi no se mueve puede tener la ignición mal conectada. Sólo se señalan los que no tienen contador CAN: el que lo tiene y marca consumo real está midiendo bien.",
    reference:
      "Conservador a propósito: con estos valores, sobre la semana del 29-09 al 05-10-2026 no señala a ningún equipo. Prefiere no molestar al taller con falsos positivos.",
    fields: [
      {
        id: "fallaRalentiPct",
        label: "Mas del tiempo en ralenti",
        prefix: "Más del",
        suffix: "% en ralentí",
        unit: "%",
        min: 50,
        max: 100,
        step: 1,
      },
      {
        id: "fallaMarchaMin",
        label: "Menos tiempo en marcha",
        prefix: "y menos de",
        suffix: "min en marcha",
        unit: "min",
        min: 0,
        max: 600,
        step: 1,
      },
    ],
  },
]
export const ADVANCED_FIELDS = ADVANCED_GROUPS.flatMap((group) => group.fields)

export function validateAdvancedConfiguration(values) {
  const errors = {}
  for (const field of ADVANCED_FIELDS) {
    const raw = values?.[field.id]
    const value = Number(raw)
    const steps = (value - field.min) / field.step
    if (
      raw === "" ||
      raw === null ||
      raw === undefined ||
      !["string", "number"].includes(typeof raw) ||
      (typeof raw === "string" && !raw.trim()) ||
      !Number.isFinite(value) ||
      value < field.min ||
      value > field.max ||
      Math.abs(steps - Math.round(steps)) > 1e-7
    )
      errors[field.id] =
        `Ingresa un valor entre ${field.min} y ${field.max}, en incrementos de ${field.step}.`
  }
  return errors
}
export const sameAdvancedConfiguration = (left, right) =>
  ADVANCED_FIELDS.every((field) => left[field.id] === right[field.id])

export const advancedChanges = (before, after) =>
  ADVANCED_FIELDS.filter((field) => Number(before[field.id]) !== Number(after[field.id])).map(
    (field) => ({
      fieldId: field.id,
      before: Number(before[field.id]),
      after: Number(after[field.id]),
    }),
  )
