/**
 * Los datos de los graficos de Mantenciones.
 *
 * Aca no se dibuja: se calculan las series. Las mismas las consume la
 * pantalla (chart.js) y el informe PDF (la imagen del mismo canvas), asi
 * que el grafico de la web y el del archivo no pueden discrepar.
 *
 * PALETA
 * Pasada por el validador de daltonismo con `--pairs all`, porque en un
 * semaforo cualquier par puede aparecer junto:
 *
 *   vencida  #c2321f   proxima #bf8a12   al-dia #117a4f   taller #2563eb
 *
 * El par mas duro es verde/rojo: ΔE 8.5 en deuteranopia y 7.4 en
 * tritanopia. Entre 6 y 8 solo es legal con un segundo canal, y por eso
 * TODOS estos graficos llevan la etiqueta escrita al lado del color.
 * El ambar quedo oscuro (#bf8a12 y no un amarillo) por contraste contra
 * el blanco: el amarillo de las pastillas daba 1.8:1 y desaparecia.
 *
 * Los dos grises no son categorias: son ausencia de dato, y el gris es
 * como se dice "no se sabe".
 */

import { typeRankOf } from "./formatoMantencionesActual.js"
import { formatearMesAnio } from "../formatoHora.js"

const AUSENCIA = "#64748b"

/**
 * Los tres criterios, con el mismo peso.
 *
 * Una mantencion no es "por kilometraje o nada": la revision tecnica
 * vence por calendario y un grupo electrogeno por horas de motor. Tratar
 * la falta de odometro como un problema general convertia en alarma a un
 * vehiculo que esta perfectamente cubierto por tiempo.
 *
 * Los colores son categoricos, NO del semaforo: pintar "por tiempo" de
 * rojo lo haria leer como vencido. Azul, naranja y teal pasan el
 * validador con --pairs all y no chocan con ningun estado.
 */
export const CRITERION_META = {
  odometro: {
    id: "odometro",
    label: "Por kilometraje",
    short: "km",
    unit: "km/día",
    reading: "odómetro",
    rateKey: "kmPerDay",
    color: "#2f6fd0",
  },
  horometro: {
    id: "horometro",
    label: "Por horómetro",
    short: "h",
    unit: "h/día",
    reading: "horómetro",
    rateKey: "hoursPerDay",
    color: "#c76a00",
  },
  fecha: {
    id: "fecha",
    label: "Por tiempo",
    short: "días",
    unit: "",
    reading: "",
    rateKey: null,
    color: "#0d9488",
  },
}

export const CRITERION_ORDER = ["odometro", "horometro", "fecha"]

/** Un plan por tiempo no necesita que el equipo reporte nada. */
export const criterionNeedsReading = (criterion) => criterion !== "fecha"

const tasaDe = (rate, criterion) => {
  const clave = CRITERION_META[criterion]?.rateKey

  if (!clave) return null

  const valor = Number(rate?.[clave])

  return Number.isFinite(valor) && valor > 0 ? valor : null
}

export const MAINTENANCE_CHART_COLORS = {
  vencida: "#c2321f",
  proxima: "#bf8a12",
  "al-dia": "#117a4f",
  "en-taller": "#2563eb",
  "sin-lectura": AUSENCIA,
  "sin-configurar": "#9aa4b2",
}

export const CHART_INK = {
  navy: "#102372",
  orange: "#ff6600",
  track: "#e6ebf3",
  muted: AUSENCIA,
}

const ESTADOS = [
  { id: "vencida", label: "Vencidas" },
  { id: "proxima", label: "Próximas" },
  { id: "en-taller", label: "En taller" },
  { id: "sin-lectura", label: "Sin lectura" },
  { id: "al-dia", label: "Al día" },
  { id: "sin-configurar", label: "Sin mantención" },
]

const DIA = 86400000

/**
 * Los planes que cuenta un grafico.
 *
 * Con un tipo filtrado, la fila ES ese plan y se cuenta ese. Sin filtro
 * hay que contarlos todos: `focusPlan` es el mas urgente, elegido para
 * mostrarlo en la lista, y tomarlo como si fuera el unico dejaba afuera
 * las otras mantenciones del mismo camion.
 */
const planesDe = (row) => {
  if (row.typeFocused) return row.focusPlan ? [row.focusPlan] : []

  return row.plans || []
}

/**
 * La foto de la flota por estado.
 *
 * En pantalla no va: las cuatro tarjetas ya son esto y ademas filtran.
 * Va en el PDF, donde nadie puede hacer clic y conviene ver la forma.
 * Los estados en cero no se dibujan: un segmento de largo cero es una
 * linea que el ojo igual busca.
 */
export const buildStatusDistribution = (rows = []) => {
  const conteo = rows.reduce((acumulado, row) => {
    acumulado[row.status] = (acumulado[row.status] || 0) + 1

    return acumulado
  }, {})

  return ESTADOS.filter((estado) => conteo[estado.id]).map((estado) => ({
    id: estado.id,
    label: estado.label,
    value: conteo[estado.id],
    color: MAINTENANCE_CHART_COLORS[estado.id],
  }))
}

/**
 * Cobertura por tipo.
 *
 * No "cuantos planes hay de cada tipo", que es inventario: cuantos
 * vehiculos de la flota TIENEN cada tipo y cuantos no. Lo segundo es el
 * trabajo pendiente, y es la mitad que se suele esconder.
 */
export const buildTypeCoverage = (rows = [], { fleetSize = rows.length, typeRank = null } = {}) => {
  const porTipo = new Map()

  rows.forEach((row) => {
    planesDe(row).forEach((plan) => {
      const clave = plan.typeId || `nombre:${String(plan.name || "").toLowerCase()}`

      if (!porTipo.has(clave)) {
        porTipo.set(clave, { label: plan.name, assetIds: new Set(), peor: "al-dia", plan })
      }

      const tipo = porTipo.get(clave)

      tipo.assetIds.add(String(row.assetId))

      if (plan.status === "vencida") tipo.peor = "vencida"
      else if (plan.status === "proxima" && tipo.peor !== "vencida") tipo.peor = "proxima"
    })
  })

  return (
    [...porTipo.values()]
      .map((tipo) => ({
        label: tipo.label,
        covered: tipo.assetIds.size,
        missing: Math.max(0, fleetSize - tipo.assetIds.size),
        fleetSize,
        color: MAINTENANCE_CHART_COLORS[tipo.peor],
        rank: typeRankOf(tipo.plan, typeRank),
      }))
      // El orden del catalogo primero: es la prioridad que declaro la
      // empresa. Entre los que no estan en el, el que cubre mas.
      .sort((primero, segundo) => {
        return primero.rank - segundo.rank || segundo.covered - primero.covered
      })
  )
}

/**
 * Cuantos dias faltan para que venza un plan.
 *
 * Por fecha es una resta. Por odometro u horometro depende de cuanto
 * usen el vehiculo, y ese ritmo sale del historial de telemetria: sin
 * ritmo conocido devuelve null, que NO es lo mismo que "no vence".
 */
export const daysUntilDue = (plan, rate) => {
  if (plan.remaining === null || plan.remaining === undefined) return null

  const restante = Number(plan.remaining)

  if (!Number.isFinite(restante)) return null
  if (plan.criterion === "fecha") return restante

  const porDia = plan.criterion === "horometro" ? Number(rate?.hoursPerDay) : Number(rate?.kmPerDay)

  if (!Number.isFinite(porDia) || porDia <= 0) return null

  return Math.round(restante / porDia)
}

/**
 * Los rangos que se pueden mirar hacia adelante.
 *
 * Cada uno parte su ventana en tres tramos, y los tramos no son tercios
 * iguales: mirando a un ano lo que importa es separar "este trimestre"
 * de "el que viene", no tener tres cortes parejos. Los cortes estan
 * escritos a mano por eso.
 */
export const PROJECTION_RANGES = [
  { id: "15", label: "15 días", days: 15, edges: [5, 10, 15] },
  { id: "30", label: "30 días", days: 30, edges: [10, 20, 30] },
  { id: "60", label: "60 días", days: 60, edges: [15, 30, 60] },
  { id: "90", label: "90 días", days: 90, edges: [30, 60, 90] },
  { id: "180", label: "6 meses", days: 180, edges: [30, 90, 180] },
  { id: "365", label: "1 año", days: 365, edges: [90, 180, 365] },
]

export const DEFAULT_PROJECTION_RANGE = "90"

export const getProjectionRange = (id) => {
  return PROJECTION_RANGES.find((rango) => rango.id === String(id)) || PROJECTION_RANGES[3]
}

/**
 * La unidad la decide el RANGO, no cada corte.
 *
 * Mezclarlas dentro de una misma ventana daba "30 días a 2 meses", que
 * obliga a convertir de cabeza para comparar dos barras vecinas.
 */
const etiquetasDeBanda = (edges, dias) => {
  const enMeses = dias > 90
  const valor = (corte) => (enMeses ? Math.round(corte / 30) : corte)
  const unidad = (corte) => {
    if (!enMeses) return "días"

    return valor(corte) === 1 ? "mes" : "meses"
  }

  return edges.map((corte, indice) => {
    if (indice === 0) return `Hasta ${valor(corte)} ${unidad(corte)}`

    return `${valor(edges[indice - 1])} a ${valor(corte)} ${unidad(corte)}`
  })
}

const BANDA_COLORS = ["#bf8a12", "#2f6fd0", "#5b8ede"]

/**
 * Que se viene en la ventana elegida.
 *
 * Es el unico grafico que dice algo que la pantalla no dice ya: las
 * tarjetas cuentan lo de hoy, esto cuenta con cuanto hay que contar. Lo
 * que no se puede proyectar se informa aparte en vez de contarse como
 * "no vence".
 */
export const buildDueProjection = (
  rows = [],
  { usageRates = {}, range = DEFAULT_PROJECTION_RANGE } = {},
) => {
  const ventana = getProjectionRange(range)
  const etiquetas = etiquetasDeBanda(ventana.edges, ventana.days)
  const bandas = ventana.edges.map((corte, indice) => ({
    id: `banda-${indice}`,
    label: etiquetas[indice],
    color: BANDA_COLORS[indice] || BANDA_COLORS.at(-1),
    limit: corte,
    value: 0,
  }))

  let vencidas = 0
  let sinRitmo = 0
  let masAlla = 0
  const sinRitmoPorCriterio = { odometro: 0, horometro: 0 }

  rows.forEach((row) => {
    const rate = usageRates[String(row.assetId)]

    planesDe(row).forEach((plan) => {
      const dias = daysUntilDue(plan, rate)

      if (dias === null) {
        // Un plan por tiempo nunca cae aca: no necesita que el equipo
        // reporte nada. Si cayera seria un dato roto, no un equipo mudo.
        sinRitmo += 1

        if (sinRitmoPorCriterio[plan.criterion] !== undefined) {
          sinRitmoPorCriterio[plan.criterion] += 1
        }

        return
      }

      if (dias < 0) {
        vencidas += 1

        return
      }

      const banda = bandas.find((item) => dias <= item.limit)

      if (banda) banda.value += 1
      else masAlla += 1
    })
  })

  const buckets = [
    {
      id: "vencidas",
      label: "Ya vencidas",
      color: MAINTENANCE_CHART_COLORS.vencida,
      value: vencidas,
    },
    ...bandas,
  ]

  return {
    range: ventana,
    buckets,
    unknown: sinRitmo,
    // Desglosado, porque el aviso tiene que decir QUE lectura falta:
    // "dos planes por kilometraje" no es lo mismo que "dos planes".
    unknownByCriterion: sinRitmoPorCriterio,
    beyond: masAlla,
    total: buckets.reduce((suma, cubeta) => suma + cubeta.value, 0),
  }
}

/**
 * Como esta armada la estrategia de mantencion.
 *
 * Cuantos planes se cuentan por kilometraje, cuantos por horas de motor
 * y cuantos por calendario. Contesta algo que no estaba en ningun lado:
 * si una flota tiene todo por tiempo, no le falta odometro -- eligio no
 * depender de el.
 */
export const buildCriterionMix = (rows = [], usageRates = {}) => {
  const conteo = CRITERION_ORDER.reduce((acumulado, id) => {
    acumulado[id] = { plans: 0, assets: new Set(), blind: 0 }

    return acumulado
  }, {})

  rows.forEach((row) => {
    const rate = usageRates[String(row.assetId)]

    planesDe(row).forEach((plan) => {
      const grupo = conteo[plan.criterion]

      if (!grupo) return

      grupo.plans += 1
      grupo.assets.add(String(row.assetId))

      if (criterionNeedsReading(plan.criterion) && tasaDe(rate, plan.criterion) === null) {
        grupo.blind += 1
      }
    })
  })

  return CRITERION_ORDER.filter((id) => conteo[id].plans).map((id) => ({
    ...CRITERION_META[id],
    value: conteo[id].plans,
    assetCount: conteo[id].assets.size,
    blind: conteo[id].blind,
  }))
}

/**
 * Cuanto se usa cada vehiculo, en la unidad que le corresponde.
 *
 * Van dos series separadas y no una mezclada: kilometros y horas no
 * comparten escala, y meterlos en el mismo eje es el peor error que se
 * puede cometer en un grafico. Una retroexcavadora hace 12 km y trabaja
 * 6 horas: ordenada junto a los camiones por kilometros queda ultima
 * cuando es la que mas trabaja.
 */
export const buildUsageSeries = (rows = [], usageRates = {}, { limit = 10 } = {}) => {
  const serie = (criterion) => {
    const meta = CRITERION_META[criterion]
    const items = rows
      .map((row) => ({ row, valor: tasaDe(usageRates[String(row.assetId)], criterion) }))
      .filter((item) => item.valor !== null)
      .map((item) => ({
        label: item.row.assetPatente || item.row.assetName,
        value: item.valor,
        unit: meta.unit,
      }))
      .sort((primero, segundo) => segundo.value - primero.value)

    return {
      id: criterion,
      label: meta.label,
      unit: meta.unit,
      color: meta.color,
      items: items.slice(0, limit),
      total: items.length,
      truncated: Math.max(0, items.length - limit),
    }
  }

  return { km: serie("odometro"), hours: serie("horometro") }
}

/**
 * Los equipos a los que les falta la lectura QUE NECESITAN.
 *
 * No "los que no reportan odometro": un vehiculo con todas sus
 * mantenciones por tiempo y sin odometro esta perfectamente cubierto, y
 * contarlo como carencia convertia el panel en una alarma falsa.
 */
export const buildReadingGaps = (rows = [], usageRates = {}) => {
  const faltantes = []
  const porCriterio = { odometro: 0, horometro: 0 }

  rows.forEach((row) => {
    const rate = usageRates[String(row.assetId)]
    const necesita = new Set()

    planesDe(row).forEach((plan) => {
      if (!criterionNeedsReading(plan.criterion)) return
      if (tasaDe(rate, plan.criterion) !== null) return

      necesita.add(plan.criterion)
    })

    if (!necesita.size) return

    necesita.forEach((criterion) => {
      porCriterio[criterion] += 1
    })

    faltantes.push({ label: row.assetPatente || row.assetName, criteria: [...necesita] })
  })

  return { items: faltantes, count: faltantes.length, byCriterion: porCriterio }
}

const claveDeMes = (fecha) =>
  `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, "0")}`

/* La etiqueta de mes sale del formateador unico. */

/**
 * El gasto mes a mes.
 *
 * Solo cuentan las ordenes FINALIZADAS: una abierta todavia puede sumar
 * repuestos, y un numero que cambia hacia atras no sirve para comparar.
 *
 * Devuelve `hasData` en false cuando no hay ninguna cerrada. Con cero
 * datos este grafico es una linea plana en $0 durante seis meses, que no
 * ensena "gastamos poco" sino "esto no funciona": la pantalla no lo
 * dibuja hasta que haya algo que mostrar.
 */
export const buildCostByMonth = (orders = [], { today = new Date(), months = 6 } = {}) => {
  const cerradas = orders.filter((orden) => orden.status === "finalizada" && orden.closedAt)
  const porMes = new Map()

  cerradas.forEach((orden) => {
    const fecha = new Date(orden.closedAt)

    if (Number.isNaN(fecha.getTime())) return

    const clave = claveDeMes(fecha)

    porMes.set(clave, (porMes.get(clave) || 0) + (Number(orden.total) || 0))
  })

  const items = []

  for (let atras = months - 1; atras >= 0; atras -= 1) {
    const fecha = new Date(today.getFullYear(), today.getMonth() - atras, 1)

    items.push({
      key: claveDeMes(fecha),
      label: formatearMesAnio(fecha),
      value: porMes.get(claveDeMes(fecha)) || 0,
    })
  }

  return { items, hasData: cerradas.length > 0, closedOrders: cerradas.length }
}

/** Que vehiculo sale mas caro, sobre lo ya cerrado. */
export const buildCostByAsset = (orders = [], { limit = 8 } = {}) => {
  const cerradas = orders.filter((orden) => orden.status === "finalizada")
  const porActivo = new Map()

  cerradas.forEach((orden) => {
    const clave = orden.assetPatente || orden.assetName || String(orden.assetId)

    porActivo.set(clave, (porActivo.get(clave) || 0) + (Number(orden.total) || 0))
  })

  const items = [...porActivo.entries()]
    .map(([label, value]) => ({ label, value }))
    .filter((item) => item.value > 0)
    .sort((primero, segundo) => segundo.value - primero.value)

  return { items: items.slice(0, limit), hasData: items.length > 0 }
}

export const indexUsageRates = (rates = []) => {
  return rates.reduce((indice, rate) => {
    indice[String(rate.assetId)] = rate

    return indice
  }, {})
}

export const DAY_MS = DIA
