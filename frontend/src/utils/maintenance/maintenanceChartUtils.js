import { OPEN_ORDER_STATUSES, PLAN_STATUSES, sortPlansByUrgency } from "./maintenanceFormatUtils.js"

/**
 * Datos y colores de los graficos del tablero.
 *
 * LA PALETA ESTA VALIDADA, no elegida a ojo. Se paso por el validador de
 * la guia de visualizacion contra fondo blanco y estos son los
 * resultados que importan:
 *
 *   separacion CVD           PASS  (peor par ΔE 17.2 deutan)
 *   piso de vision normal    PASS  (peor par ΔE 24.1)
 *
 * Los dos avisos que quedan son a proposito:
 *
 *   - `#fab219` (proxima) y `#d03b3b`, `#0ca30c` son la paleta de ESTADO
 *     de la guia, que es fija y no se tematiza. En fondo claro el ambar
 *     queda bajo 3:1 por diseno; la compensacion obligatoria es que el
 *     color nunca va solo: cada segmento lleva su etiqueta y su valor.
 *   - Los dos grises son de-enfasis deliberado. "Sin lectura" y "sin
 *     configurar" no son una categoria mas: son la ausencia de dato, y
 *     tienen que quedarse atras.
 *
 * El azul corporativo `#102372` NO se usa como marca: L 0.303 lo deja
 * fuera de la banda de luminosidad y se empasta con el fondo oscuro de
 * los tooltips. Queda para texto y cromos, que es donde funciona.
 */

export const STATUS_CHART_COLORS = {
  vencida: "#d03b3b", // estado: critico
  proxima: "#fab219", // estado: advertencia
  "en-taller": "#2563eb", // informativo, no severidad
  "sin-lectura": "#94a3b8", // de-enfasis: falta el dato
  "al-dia": "#0ca30c", // estado: bien
  "sin-configurar": "#cbd5e1", // de-enfasis: no hay nada cargado
}

/**
 * Una sola serie, donde haga falta: naranja corporativo un punto mas
 * oscuro. `#ff6600` mide 2.94:1 contra blanco -- justo por debajo del
 * minimo. `#e65c00` pasa y es el mismo naranja que ya usa la aplicacion
 * al pasar el mouse, asi que no introduce un color nuevo.
 */
export const SERIES_COLOR = "#e65c00"

/**
 * Composicion de la flota: una barra apilada, no una torta.
 *
 * Part-to-whole con seis segmentos como maximo y nombres largos: barra
 * apilada horizontal. Una torta obliga a comparar angulos, que es
 * justamente lo que nadie sabe hacer.
 *
 * Solo viajan los estados con al menos un equipo: un segmento de cero no
 * se ve y su etiqueta en la leyenda hace ruido.
 */
export const buildFleetComposition = (fleetRows = []) => {
  const conteo = new Map()

  fleetRows.forEach((fila) => {
    conteo.set(fila.status, (conteo.get(fila.status) || 0) + 1)
  })

  const orden = ["vencida", "proxima", "en-taller", "sin-lectura", "al-dia", "sin-configurar"]
  const total = fleetRows.length

  return orden
    .filter((estado) => conteo.get(estado))
    .map((estado) => ({
      id: estado,
      label: PLAN_STATUSES.find((actual) => actual.id === estado)?.label || estado,
      value: conteo.get(estado),
      color: STATUS_CHART_COLORS[estado],
      share: total ? conteo.get(estado) / total : 0,
    }))
}

/** El fondo de la barra: los equipos que NO tienen ese plan. */
export const TRACK_COLOR = "#eef2f7"

/**
 * Cobertura y estado POR TIPO DE MANTENCION.
 *
 * Es la pregunta del modulo: que mantenciones hay cargadas en el
 * sistema, sobre cuantos equipos, y como estan. Una fila por tipo, y la
 * barra llega hasta el tamano de la flota: lo que falta para completarla
 * son los equipos a los que nunca se les cargo ese plan, que es
 * informacion y no un hueco.
 *
 * Los planes hechos a mano (sin tipo de fabrica) se agrupan por nombre:
 * si alguien creo "Cambio de correa" en cuatro camiones, eso ES un tipo
 * de mantencion del sistema aunque no venga del catalogo.
 */
export const buildTypeCoverage = (plans = [], { fleetSize = 0 } = {}) => {
  const porTipo = new Map()

  plans.forEach((plan) => {
    const clave = plan.typeId || `libre:${String(plan.name || "").toLowerCase()}`

    if (!porTipo.has(clave)) {
      porTipo.set(clave, {
        id: clave,
        label: plan.name,
        custom: !plan.typeId,
        criterion: plan.criterion,
        assets: new Set(),
        byStatus: {},
        total: 0,
      })
    }

    const tipo = porTipo.get(clave)

    tipo.assets.add(String(plan.assetId))
    tipo.byStatus[plan.status] = (tipo.byStatus[plan.status] || 0) + 1
    tipo.total += 1
  })

  const orden = ["vencida", "proxima", "en-taller", "sin-lectura", "al-dia"]

  return [...porTipo.values()]
    .map((tipo) => ({
      id: tipo.id,
      label: tipo.label,
      custom: tipo.custom,
      criterion: tipo.criterion,
      total: tipo.total,
      assetCount: tipo.assets.size,
      // Lo que falta para cubrir la flota. Nunca negativo: un equipo
      // puede tener dos planes del mismo tipo y eso no "sobra-cubre".
      uncovered: Math.max(0, fleetSize - tipo.assets.size),
      segments: orden
        .filter((estado) => tipo.byStatus[estado])
        .map((estado) => ({
          id: estado,
          label: PLAN_STATUSES.find((actual) => actual.id === estado)?.label || estado,
          value: tipo.byStatus[estado],
          color: STATUS_CHART_COLORS[estado],
        })),
    }))
    .sort((primero, segundo) => {
      // Lo que mas urge arriba: primero por vencidos, despues por
      // cobertura. Un tipo con tres vencidos importa mas que uno
      // cargado en toda la flota y al dia.
      const vencidos = (tipo) => tipo.segments.find((s) => s.id === "vencida")?.value || 0

      return (
        vencidos(segundo) - vencidos(primero) ||
        segundo.assetCount - primero.assetCount ||
        String(primero.label).localeCompare(String(segundo.label), "es")
      )
    })
}

/**
 * Con que se controla la flota: odometro, horometro o fecha.
 *
 * Importa mas de lo que parece en esta plataforma. Un plan por odometro
 * sobre un equipo que no lo reporta no se puede evaluar, asi que ver
 * cuantos planes dependen de una lectura -- y cuantos de esos estan sin
 * ella -- dice si el programa de mantencion realmente esta funcionando.
 */
export const buildCriterionBreakdown = (plans = []) => {
  const etiquetas = { odometro: "Por odómetro", horometro: "Por horómetro", fecha: "Por fecha" }

  return ["fecha", "odometro", "horometro"]
    .map((criterio) => {
      const suyos = plans.filter((plan) => plan.criterion === criterio)

      return {
        id: criterio,
        label: etiquetas[criterio],
        value: suyos.length,
        blind: suyos.filter((plan) => plan.status === "sin-lectura").length,
      }
    })
    .filter((item) => item.value > 0)
}

/**
 * Lo que hay que hacer proximo. Se excluye lo que ya esta en taller:
 * de eso ya se ocupo alguien.
 */
export const buildUpcoming = (plans = [], { limit = 8 } = {}) => {
  return sortPlansByUrgency(
    plans.filter((plan) => ["vencida", "proxima"].includes(plan.status)),
  ).slice(0, limit)
}

const claveDeMes = (fecha) =>
  `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, "0")}`

/**
 * Lo que cuesta mantener la flota, como lo pregunta un dueno de empresa:
 * este mes, el anterior, y el acumulado del ano.
 *
 * Solo cuentan las ordenes FINALIZADAS. Una orden abierta todavia puede
 * sumar repuestos, y un numero que cambia hacia atras no sirve para
 * comparar meses.
 */
export const buildCostSummary = (orders = [], { today = new Date() } = {}) => {
  const cerradas = orders.filter((orden) => orden.status === "finalizada" && orden.closedAt)

  const mesActual = claveDeMes(today)
  const mesAnterior = claveDeMes(new Date(today.getFullYear(), today.getMonth() - 1, 1))
  const anio = String(today.getFullYear())

  const sumar = (filtro) => {
    return cerradas.filter(filtro).reduce((total, orden) => total + (Number(orden.total) || 0), 0)
  }

  const esteMes = sumar((orden) => claveDeMes(new Date(orden.closedAt)) === mesActual)
  const anterior = sumar((orden) => claveDeMes(new Date(orden.closedAt)) === mesAnterior)
  const delAnio = sumar((orden) => String(new Date(orden.closedAt).getFullYear()) === anio)

  return {
    thisMonth: esteMes,
    lastMonth: anterior,
    // Sin mes anterior no hay variacion que mostrar: null, no 0%. Decir
    // "+100%" contra cero es inventar una comparacion.
    delta: anterior > 0 ? (esteMes - anterior) / anterior : null,
    year: delAnio,
    closedOrders: cerradas.length,
  }
}

/**
 * Los equipos que hay que atender, del mas urgente al menos.
 *
 * Es la tabla que el jefe de flota mira primero, asi que devuelve una
 * fila por PLAN y no por equipo: si a un camion le vencen dos cosas
 * distintas, son dos trabajos.
 */
export const buildAttentionRows = (plans = [], { limit = 12 } = {}) => {
  return sortPlansByUrgency(
    plans.filter((plan) => ["vencida", "proxima", "en-taller"].includes(plan.status)),
  ).slice(0, limit)
}

/**
 * Los numeros que encabezan el tablero.
 *
 * Hablan del PROGRAMA de mantencion, no del gasto: cuantos planes hay
 * cargados, sobre cuantos equipos, de cuantos tipos distintos, y cuanto
 * de eso esta vencido. El costo tiene su propia pestana.
 */
export const buildDashboardKpis = (fleetRows = [], plans = [], orders = []) => {
  const tipos = new Set(
    plans.map((plan) => plan.typeId || `libre:${String(plan.name || "").toLowerCase()}`),
  )

  return {
    overdue: plans.filter((plan) => plan.status === "vencida").length,
    dueSoon: plans.filter((plan) => plan.status === "proxima").length,
    blind: plans.filter((plan) => plan.status === "sin-lectura").length,
    plans: plans.length,
    types: tipos.size,
    coveredAssets: new Set(plans.map((plan) => String(plan.assetId))).size,
    fleetSize: fleetRows.length,
    openOrders: orders.filter((orden) => OPEN_ORDER_STATUSES.includes(orden.status)).length,
  }
}
