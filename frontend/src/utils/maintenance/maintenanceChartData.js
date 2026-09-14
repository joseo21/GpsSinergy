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

export const PROJECTION_WINDOWS = [
  { id: "vencidas", label: "Ya vencidas", color: MAINTENANCE_CHART_COLORS.vencida },
  { id: "30", label: "En 30 días", color: MAINTENANCE_CHART_COLORS.proxima },
  { id: "60", label: "En 60 días", color: "#2f6fd0" },
  { id: "90", label: "En 90 días", color: "#5b8ede" },
]

/**
 * Que se viene en el trimestre.
 *
 * Es el unico grafico que dice algo que la pantalla no dice ya: las
 * tarjetas cuentan lo de hoy, esto cuenta con cuanto hay que contar. Lo
 * que no se puede proyectar se informa aparte en vez de contarse como
 * "no vence".
 */
export const buildDueProjection = (rows = [], { usageRates = {} } = {}) => {
  const cubetas = { vencidas: 0, 30: 0, 60: 0, 90: 0 }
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

      if (dias < 0) cubetas.vencidas += 1
      else if (dias <= 30) cubetas["30"] += 1
      else if (dias <= 60) cubetas["60"] += 1
      else if (dias <= 90) cubetas["90"] += 1
      else masAlla += 1
    })
  })

  return {
    buckets: PROJECTION_WINDOWS.map((ventana) => ({
      ...ventana,
      value: cubetas[ventana.id],
    })),
    unknown: sinRitmo,
    beyond: masAlla,
    total: Object.values(cubetas).reduce((suma, valor) => suma + valor, 0),
  }
}

/**
 * Cuanto camina cada vehiculo por dia.
 *
 * Esto no lo puede dibujar un sistema donde el kilometraje se tipea:
 * sale del odometro del equipo. Contesta por que a un camion se le vence
 * todo antes que al resto.
 */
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
