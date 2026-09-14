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

const AUSENCIA = "#64748b"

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

const planesDe = (row) => (row.focusPlan ? [row.focusPlan] : row.plans || [])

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
export const buildTypeCoverage = (rows = [], { fleetSize = rows.length } = {}) => {
  const porTipo = new Map()

  rows.forEach((row) => {
    planesDe(row).forEach((plan) => {
      const clave = plan.typeId || `nombre:${String(plan.name || "").toLowerCase()}`

      if (!porTipo.has(clave)) {
        porTipo.set(clave, { label: plan.name, assetIds: new Set(), peor: "al-dia" })
      }

      const tipo = porTipo.get(clave)

      tipo.assetIds.add(String(row.assetId))

      if (plan.status === "vencida") tipo.peor = "vencida"
      else if (plan.status === "proxima" && tipo.peor !== "vencida") tipo.peor = "proxima"
    })
  })

  return [...porTipo.values()]
    .map((tipo) => ({
      label: tipo.label,
      covered: tipo.assetIds.size,
      missing: Math.max(0, fleetSize - tipo.assetIds.size),
      fleetSize,
      color: MAINTENANCE_CHART_COLORS[tipo.peor],
    }))
    .sort((primero, segundo) => segundo.covered - primero.covered)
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

  rows.forEach((row) => {
    const rate = usageRates[String(row.assetId)]

    planesDe(row).forEach((plan) => {
      const dias = daysUntilDue(plan, rate)

      if (dias === null) {
        sinRitmo += 1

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
    beyond: masAlla,
    total: buckets.reduce((suma, cubeta) => suma + cubeta.value, 0),
  }
}

export const buildUsageRanking = (rows = [], usageRates = {}, { limit = 10 } = {}) => {
  const conRitmo = rows
    .map((row) => ({ row, rate: usageRates[String(row.assetId)] }))
    .filter((item) => Number.isFinite(Number(item.rate?.kmPerDay)))
    .map((item) => ({
      label: item.row.assetPatente || item.row.assetName,
      kmPerDay: Number(item.rate.kmPerDay),
      hoursPerDay: Number.isFinite(Number(item.rate.hoursPerDay))
        ? Number(item.rate.hoursPerDay)
        : null,
      days: item.rate.days,
    }))
    .sort((primero, segundo) => segundo.kmPerDay - primero.kmPerDay)

  return {
    items: conRitmo.slice(0, limit),
    // Cuantos tienen ritmo en total, no cuantos entraron en el grafico:
    // sin esto una flota de cuarenta camiones mostraria diez barras sin
    // decir que son las diez primeras.
    withRate: conRitmo.length,
    truncated: Math.max(0, conRitmo.length - limit),
    withoutRate: rows.length - conRitmo.length,
  }
}

const claveDeMes = (fecha) =>
  `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, "0")}`

const ETIQUETA_MES = new Intl.DateTimeFormat("es-CL", { month: "short", year: "2-digit" })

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
      label: ETIQUETA_MES.format(fecha),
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
