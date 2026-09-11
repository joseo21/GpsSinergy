/**
 * Etiquetas, unidades y cuentas del modulo de Mantenciones.
 *
 * El ESTADO de un plan no se calcula aca: lo da el servidor
 * (`estado_de_plan`). Esto solo lo traduce a algo legible. Calcularlo de
 * nuevo en el cliente seria tener dos respuestas para la misma pregunta,
 * y tarde o temprano no coinciden.
 */

export const PLAN_STATUSES = [
  { id: "al-dia", label: "Al día", dotClass: "bg-emerald-500", textClass: "text-emerald-700" },
  { id: "proxima", label: "Próxima", dotClass: "bg-amber-500", textClass: "text-amber-700" },
  { id: "vencida", label: "Vencida", dotClass: "bg-rose-500", textClass: "text-rose-700" },
  { id: "en-taller", label: "En taller", dotClass: "bg-blue-500", textClass: "text-blue-700" },
  {
    id: "sin-lectura",
    label: "Sin lectura",
    dotClass: "bg-slate-400",
    textClass: "text-slate-600",
  },
  {
    id: "sin-configurar",
    label: "Sin configurar",
    dotClass: "bg-slate-300",
    textClass: "text-slate-500",
  },
]

export const ORDER_STATUSES = [
  { id: "programada", label: "Programada", class: "bg-slate-100 text-slate-700" },
  { id: "en-proceso", label: "En proceso", class: "bg-blue-100 text-blue-700" },
  { id: "en-espera", label: "En espera", class: "bg-amber-100 text-amber-700" },
  { id: "finalizada", label: "Finalizada", class: "bg-emerald-100 text-emerald-700" },
  { id: "cancelada", label: "Cancelada", class: "bg-slate-100 text-slate-500" },
]

/** Una orden abierta es la que todavia le ocupa tiempo a alguien. */
export const OPEN_ORDER_STATUSES = ["programada", "en-proceso", "en-espera"]

export const ORDER_PRIORITIES = [
  { id: "baja", label: "Baja", class: "text-slate-600" },
  { id: "media", label: "Media", class: "text-blue-700" },
  { id: "alta", label: "Alta", class: "text-amber-700" },
  { id: "critica", label: "Crítica", class: "text-rose-700" },
]

export const COST_TYPES = [
  { id: "repuesto", label: "Repuesto" },
  { id: "mano-obra", label: "Mano de obra" },
  { id: "servicio", label: "Servicio" },
  { id: "otro", label: "Otro" },
]

export const CRITERIA = [
  { id: "odometro", label: "Por odómetro", unit: "km" },
  { id: "horometro", label: "Por horómetro", unit: "h" },
  { id: "fecha", label: "Por tiempo", unit: "días" },
]

const porId = (lista) => new Map(lista.map((item) => [item.id, item]))

const PLAN_STATUS_BY_ID = porId(PLAN_STATUSES)
const ORDER_STATUS_BY_ID = porId(ORDER_STATUSES)
const PRIORITY_BY_ID = porId(ORDER_PRIORITIES)
const CRITERION_BY_ID = porId(CRITERIA)

export const getPlanStatus = (statusId) => {
  return PLAN_STATUS_BY_ID.get(statusId) || PLAN_STATUS_BY_ID.get("sin-configurar")
}

export const getOrderStatus = (statusId) => {
  return ORDER_STATUS_BY_ID.get(statusId) || ORDER_STATUS_BY_ID.get("programada")
}

export const getPriority = (priorityId) => {
  return PRIORITY_BY_ID.get(priorityId) || PRIORITY_BY_ID.get("media")
}

export const getCriterionUnit = (criterion) => CRITERION_BY_ID.get(criterion)?.unit || ""

const nf = (maximumFractionDigits = 0) => {
  return new Intl.NumberFormat("es-CL", { maximumFractionDigits })
}

export const formatReading = (value, criterion) => {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return "-"

  const unidad = getCriterionUnit(criterion)
  const decimales = criterion === "horometro" ? 1 : 0

  return `${nf(decimales).format(Number(value))} ${unidad}`.trim()
}

/**
 * Cuanto falta, dicho como lo diria una persona.
 *
 * El signo importa mas que el numero: "vencido hace 800 km" y "faltan
 * 800 km" son situaciones opuestas y el reporte tiene que distinguirlas
 * sin que haya que mirar un color.
 */
export const formatRemaining = (remaining, criterion) => {
  if (remaining === null || remaining === undefined) return "Sin lectura"

  const valor = Number(remaining)

  if (Number.isNaN(valor)) return "Sin lectura"

  const unidad = criterion === "fecha" ? "días" : getCriterionUnit(criterion)
  const decimales = criterion === "horometro" ? 1 : 0
  const absoluto = nf(decimales).format(Math.abs(valor))

  if (valor < 0) return `Vencido hace ${absoluto} ${unidad}`

  return `Faltan ${absoluto} ${unidad}`
}

export const formatCurrency = (value) => {
  const numero = Number(value)

  if (Number.isNaN(numero)) return "$0"

  return new Intl.NumberFormat("es-CL", {
    style: "currency",
    currency: "CLP",
    maximumFractionDigits: 0,
  }).format(numero)
}

export const formatDate = (value) => {
  if (!value) return "-"

  const fecha = new Date(value)

  if (Number.isNaN(fecha.getTime())) return "-"

  return new Intl.DateTimeFormat("es-CL", { dateStyle: "medium" }).format(fecha)
}

/**
 * El resumen de la flota.
 *
 * Cuenta PLANES por estado, no equipos: un camion puede tener la
 * revision tecnica al dia y los frenos vencidos, y esconder lo segundo
 * detras de un solo estado por equipo es justo lo que no hay que hacer.
 */
export const buildMaintenanceSummary = (plans = [], orders = []) => {
  const porEstado = PLAN_STATUSES.reduce((conteo, estado) => {
    conteo[estado.id] = 0

    return conteo
  }, {})

  plans.forEach((plan) => {
    const estado = PLAN_STATUS_BY_ID.has(plan.status) ? plan.status : "sin-configurar"

    porEstado[estado] += 1
  })

  const abiertas = orders.filter((orden) => OPEN_ORDER_STATUSES.includes(orden.status))
  const equiposConPlan = new Set(plans.map((plan) => plan.assetId))

  return {
    plans: plans.length,
    assets: equiposConPlan.size,
    byStatus: porEstado,
    openOrders: abiertas.length,
    // El costo se cuenta sobre lo que ya se cerro: una orden abierta
    // todavia puede sumar repuestos.
    closedCost: orders
      .filter((orden) => orden.status === "finalizada")
      .reduce((total, orden) => total + (Number(orden.total) || 0), 0),
  }
}

/** Agrupa costos por tipo, para la pestana de costos. */
export const buildCostBreakdown = (items = []) => {
  const porTipo = new Map()

  items.forEach((item) => {
    const tipo = COST_TYPES.some((actual) => actual.id === item.type) ? item.type : "otro"
    const total = (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0)

    porTipo.set(tipo, (porTipo.get(tipo) || 0) + total)
  })

  return COST_TYPES.filter((tipo) => porTipo.has(tipo.id)).map((tipo) => ({
    ...tipo,
    total: porTipo.get(tipo.id),
  }))
}

/**
 * Ordena los planes por urgencia y no alfabeticamente: lo vencido
 * primero, y dentro de lo vencido lo que hace mas tiempo que vencio.
 */
const ORDEN_DE_URGENCIA = ["vencida", "proxima", "en-taller", "sin-lectura", "al-dia"]

export const sortPlansByUrgency = (plans = []) => {
  return [...plans].sort((primero, segundo) => {
    const posicion = (plan) => {
      const indice = ORDEN_DE_URGENCIA.indexOf(plan.status)

      return indice === -1 ? ORDEN_DE_URGENCIA.length : indice
    }

    const diferencia = posicion(primero) - posicion(segundo)

    if (diferencia !== 0) return diferencia

    const restante = (plan) => {
      return plan.remaining === null || plan.remaining === undefined
        ? Number.POSITIVE_INFINITY
        : Number(plan.remaining)
    }

    return restante(primero) - restante(segundo)
  })
}
