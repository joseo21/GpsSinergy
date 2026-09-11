import { OPEN_ORDER_STATUSES, PLAN_STATUSES } from "./maintenanceFormatUtils.js"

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
 * Una sola serie: naranja corporativo un punto mas oscuro.
 *
 * `#ff6600` mide 2.94:1 contra blanco -- justo por debajo del minimo.
 * `#e65c00` pasa y es el mismo naranja que ya usa la aplicacion al pasar
 * el mouse, asi que no introduce un color nuevo.
 */
export const SERIES_COLOR = "#e65c00"
export const SERIES_SOFT = "#f4a26a"

const MESES_CORTOS = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "sep",
  "oct",
  "nov",
  "dic",
]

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

const claveDeMes = (fecha) =>
  `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, "0")}`

/**
 * Costo por mes: lo que se cerro, mes a mes.
 *
 * Se cuentan las ordenes FINALIZADAS por su fecha de cierre. Una orden
 * abierta todavia puede sumar repuestos, asi que meterla en el mes
 * haria que el grafico cambie hacia atras cada vez que alguien carga un
 * costo.
 *
 * Los meses sin gasto van igual, con cero: un hueco en una serie de
 * tiempo se lee como "no hay dato", que es otra cosa.
 */
export const buildMonthlyCost = (orders = [], { months = 6, today = new Date() } = {}) => {
  const porMes = new Map()

  orders
    .filter((orden) => orden.status === "finalizada" && orden.closedAt)
    .forEach((orden) => {
      const fecha = new Date(orden.closedAt)

      if (Number.isNaN(fecha.getTime())) return

      const clave = claveDeMes(fecha)

      porMes.set(clave, (porMes.get(clave) || 0) + (Number(orden.total) || 0))
    })

  const serie = []

  for (let atras = months - 1; atras >= 0; atras -= 1) {
    const fecha = new Date(today.getFullYear(), today.getMonth() - atras, 1)
    const clave = claveDeMes(fecha)

    serie.push({
      key: clave,
      label: MESES_CORTOS[fecha.getMonth()],
      value: porMes.get(clave) || 0,
    })
  }

  return serie
}

/**
 * En que equipos se va la plata. Solo los que gastaron, los mas caros
 * primero, y el resto agrupado: mas de seis barras dejan de compararse.
 */
export const buildCostByAsset = (orders = [], { top = 6 } = {}) => {
  const porActivo = new Map()

  orders.forEach((orden) => {
    const total = Number(orden.total) || 0

    if (total <= 0) return

    const clave = orden.assetName || orden.assetId

    porActivo.set(clave, (porActivo.get(clave) || 0) + total)
  })

  const ordenados = [...porActivo.entries()]
    .map(([label, value]) => ({ label, value }))
    .sort((primero, segundo) => segundo.value - primero.value)

  if (ordenados.length <= top) return ordenados

  const visibles = ordenados.slice(0, top)
  const resto = ordenados.slice(top).reduce((suma, item) => suma + item.value, 0)

  return [...visibles, { label: `Otros (${ordenados.length - top})`, value: resto, isRest: true }]
}

/**
 * Los numeros que encabezan el tablero.
 *
 * `overdue` va primero y es el numero grande: es lo unico que obliga a
 * hacer algo hoy.
 */
export const buildDashboardKpis = (fleetRows = [], orders = [], { today = new Date() } = {}) => {
  const vencidos = fleetRows.filter((fila) => fila.status === "vencida").length
  const proximos = fleetRows.filter((fila) => fila.status === "proxima").length
  const sinConfigurar = fleetRows.filter((fila) => fila.status === "sin-configurar").length
  const abiertas = orders.filter((orden) => OPEN_ORDER_STATUSES.includes(orden.status))

  const mesActual = claveDeMes(today)
  const costoDelMes = orders
    .filter((orden) => orden.status === "finalizada" && orden.closedAt)
    .filter((orden) => claveDeMes(new Date(orden.closedAt)) === mesActual)
    .reduce((suma, orden) => suma + (Number(orden.total) || 0), 0)

  return {
    overdue: vencidos,
    dueSoon: proximos,
    unconfigured: sinConfigurar,
    openOrders: abiertas.length,
    monthCost: costoDelMes,
    fleetSize: fleetRows.length,
  }
}
