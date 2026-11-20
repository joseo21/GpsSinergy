import { formatearFecha } from "../formatoHora.js"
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

  return formatearFecha(fecha)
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

const ORDEN_DE_FLOTA = [...ORDEN_DE_URGENCIA, "sin-configurar"]

/**
 * La lectura viva del equipo.
 *
 * `/api/assets` manda 0 cuando el equipo no reporta odometro y el stream
 * manda null: las dos cosas significan lo mismo -- no hay lectura -- y
 * un 0 en la pantalla se lee como "camion nuevo", que es peor que no
 * decir nada. El odometro de un GPS es acumulado y nunca vuelve a 0.
 */
export const readAssetTelemetry = (asset = {}) => {
  const km = Number(asset.odometer)
  const horas = Number(asset.engineHours)
  const velocidad = Number(asset.speed)

  return {
    odometerKm: Number.isFinite(km) && km > 0 ? km : null,
    engineHours: Number.isFinite(horas) && horas > 0 ? horas : null,
    speed: Number.isFinite(velocidad) ? velocidad : 0,
    state: asset.estado || null,
    // En ruta AHORA: no es lo mismo un vencido en el patio que uno
    // andando. Al del patio lo metes al taller hoy.
    onRoute: asset.estado === "moving",
  }
}

/**
 * Como se llama un vehiculo en pantalla.
 *
 * Media flota no tiene patente ni nombre cargado, asi que el nombre ES
 * el IMEI: quince digitos que no se leen y que encima empiezan igual
 * entre equipos hermanos. Se muestran los ultimos siete, que es lo que
 * los distingue, y el numero completo queda en el `title`.
 *
 * No se inventa un nombre: si no hay patente, se dice que no hay.
 */
const ES_IMEI = /^\d{14,17}$/

export const formatAssetLabel = ({ assetPatente = "", assetName = "" } = {}) => {
  // EL NOMBRE DE FLOTA ARRIBA Y LA PATENTE DEBAJO, SOLO SI ESTA CARGADA
  // (20-11-2026, pedido del usuario: el vehiculo se muestra igual en toda
  // la plataforma). El IMEI completo, como en la columna «Activo» de Flota.
  const patente = String(assetPatente || "").trim()
  const nombre = String(assetName || "").trim()

  return {
    primary: nombre || patente || "Sin identificar",
    secondary: patente && patente !== nombre ? patente : "",
    title: ES_IMEI.test(nombre) ? `IMEI ${nombre}` : nombre || patente,
  }
}

export const formatOdometer = (km) => {
  if (km === null || km === undefined) return null

  return `${nf(0).format(Number(km))} km`
}

export const formatEngineHours = (horas) => {
  if (horas === null || horas === undefined) return null

  return `${nf(0).format(Number(horas))} h`
}

/**
 * El resumen es el registro de la FLOTA, no la lista de planes.
 *
 * Listar planes deja la pantalla vacia hasta que alguien cargue el
 * primero, y un modulo que arranca en blanco no se entiende: no se sabe
 * si no hay nada configurado o si no cargo. Un camion sin ningun plan es
 * informacion -- probablemente la mas importante del tablero -- asi que
 * aparece como "sin configurar" en vez de no aparecer.
 *
 * De cada equipo se muestra su peor estado: tener la revision tecnica al
 * dia no arregla que los frenos esten vencidos.
 */
export const buildFleetRows = (assets = [], plans = [], typeRank = null) => {
  const planesPorActivo = new Map()

  plans.forEach((plan) => {
    const clave = String(plan.assetId)

    if (!planesPorActivo.has(clave)) planesPorActivo.set(clave, [])

    planesPorActivo.get(clave).push(plan)
  })

  const filas = assets.map((activo) => {
    const suyos = sortPlansByUrgency(planesPorActivo.get(String(activo.id)) || [], typeRank)
    const peor = suyos[0] || null
    const lectura = readAssetTelemetry(activo)

    return {
      assetId: String(activo.id),
      assetName: activo.name,
      assetPatente: activo.patente || "",
      // El tipo y el icono del mapa viajan con la fila: el mismo camion
      // tiene que dibujarse igual en las dos pantallas.
      assetType: activo.assetType || "",
      mapIcon: activo.mapIcon || "",
      ...lectura,
      plans: suyos,
      planCount: suyos.length,
      status: peor?.status || "sin-configurar",
      // El plan que manda: el mas urgente. Es lo que hay que hacer con
      // ese equipo, y por eso es la unica columna de "proxima".
      nextPlan: peor,
    }
  })

  // Equipos que tienen planes pero que ya no estan en la lista de
  // activos visibles -- alcance distinto, equipo dado de baja -- no se
  // pierden: se muestran igual, con lo que se sabe de ellos.
  const conocidos = new Set(filas.map((fila) => fila.assetId))

  planesPorActivo.forEach((suyos, assetId) => {
    if (conocidos.has(assetId)) return

    const ordenados = sortPlansByUrgency(suyos, typeRank)

    filas.push({
      assetId,
      assetName: ordenados[0]?.assetName || assetId,
      assetPatente: ordenados[0]?.assetPatente || "",
      assetType: "",
      mapIcon: "",
      ...readAssetTelemetry({}),
      plans: ordenados,
      planCount: ordenados.length,
      status: ordenados[0]?.status || "sin-configurar",
      nextPlan: ordenados[0] || null,
    })
  })

  return filas.sort((primera, segunda) => {
    const posicion = (fila) => {
      const indice = ORDEN_DE_FLOTA.indexOf(fila.status)

      return indice === -1 ? ORDEN_DE_FLOTA.length : indice
    }

    return (
      posicion(primera) - posicion(segunda) ||
      String(primera.assetName).localeCompare(String(segunda.assetName), "es")
    )
  })
}

/**
 * El orden que eligio la empresa, como numero comparable.
 *
 * El catalogo viene ordenado del servidor; esto lo convierte en un rango
 * para que cualquier lista de planes pueda respetarlo. Un plan cargado a
 * mano, sin tipo del catalogo, va al final: no participa de un orden que
 * nadie definio para el.
 */
export const buildTypeRank = (planTypes = []) => {
  const rangos = new Map()

  planTypes.forEach((tipo, indice) => {
    rangos.set(tipo.id, indice)
    // Los planes sueltos se agrupan por nombre, asi que el nombre
    // tambien tiene que poder encontrar su lugar.
    rangos.set(
      `nombre:${String(tipo.name || "")
        .trim()
        .toLowerCase()}`,
      indice,
    )
  })

  return rangos
}

export const typeRankOf = (plan, typeRank) => {
  if (!typeRank || !typeRank.size) return Number.POSITIVE_INFINITY

  const porId = plan?.typeId ? typeRank.get(plan.typeId) : undefined

  if (porId !== undefined) return porId

  const porNombre = typeRank.get(
    `nombre:${String(plan?.name || "")
      .trim()
      .toLowerCase()}`,
  )

  return porNombre === undefined ? Number.POSITIVE_INFINITY : porNombre
}

/**
 * Lo urgente primero, y a igualdad de urgencia el orden del catalogo.
 *
 * El orden que eligio la empresa NO puede pasar por encima de un
 * vencimiento: un plan vencido va antes que uno al dia aunque la empresa
 * lo haya puesto ultimo. Entra como desempate, que es donde una
 * preferencia tiene sentido.
 */
export const sortPlansByUrgency = (plans = [], typeRank = null) => {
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

    const diferenciaDeRestante = restante(primero) - restante(segundo)

    if (diferenciaDeRestante !== 0) return diferenciaDeRestante

    return typeRankOf(primero, typeRank) - typeRankOf(segundo, typeRank)
  })
}
