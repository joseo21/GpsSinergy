/**
 * Mantenciones, dicho en el idioma del motor de reportes.
 *
 * Habia dos implementaciones de lo mismo: el PDF de Reportes -- con su
 * logo centrado, su bajada, sus datos generales y su pie -- y uno hecho
 * aparte para Mantenciones. Dos implementaciones de un informe terminan
 * como dos implementaciones de cualquier cosa: una se arregla y la otra
 * no.
 *
 * Aca no se dibuja nada. Se arma el mismo objeto `report` que consumen
 * `exportItineraryPdfReport` y `createItineraryExcelWorkbook`, que es
 * por donde salen todos los informes de la plataforma.
 */

import {
  formatRemaining,
  formatReading,
  formatDate,
  getPlanStatus,
} from "../../maintenance/maintenanceFormatUtils.js"
import { planTypeKey } from "../../maintenance/maintenanceFleetUtils.js"
import { typeRankOf } from "../../maintenance/maintenanceFormatUtils.js"

/* Un layout que no es el viejo apaisado: usa la portada operativa. */
export const MAINTENANCE_PDF_LAYOUT = "maintenance-operational"

const ESTADO_EQUIPO = {
  moving: "En ruta",
  idle: "Motor encendido",
  stopped: "Detenido",
  offline: "Sin señal",
}

const nf = new Intl.NumberFormat("es-CL", { maximumFractionDigits: 0 })

const numero = (valor) => (valor === null || valor === undefined ? "-" : nf.format(valor))

const estadoDelEquipo = (row) => {
  if (row.onRoute) return row.speed ? `En ruta · ${row.speed} km/h` : "En ruta"

  return ESTADO_EQUIPO[row.state] || "Sin reporte"
}

/* "Por odometro" es como se elige el criterio; en una columna angosta se
   lee mejor el sustantivo solo. */
const CRITERIO = {
  odometro: "Odometro",
  horometro: "Horometro",
  fecha: "Tiempo",
}

const criterioLabel = (criterion) => CRITERIO[criterion] || "-"

export const MAINTENANCE_ASSET_COLUMNS = [
  { key: "patente", label: "Patente", weight: 1.1, style: "primary" },
  { key: "vehiculo", label: "Vehiculo", weight: 1.8 },
  { key: "equipo", label: "Estado del equipo", weight: 1.4, style: "center" },
  { key: "odometro", label: "Odometro (km)", weight: 1.1, style: "center" },
  { key: "horas", label: "Horas motor", weight: 1, style: "center" },
  { key: "planes", label: "Planes", weight: 0.7, style: "center" },
  { key: "estado", label: "Estado", weight: 1.1, style: "badge" },
]

export const MAINTENANCE_DETAIL_COLUMNS = [
  { key: "patente", label: "Patente", width: 18 },
  { key: "vehiculo", label: "Vehiculo", width: 26 },
  { key: "criterio", label: "Criterio", width: 16, align: "center" },
  { key: "ultima", label: "Ultima", width: 18, align: "center" },
  { key: "proxima", label: "Proxima", width: 18, align: "center" },
  { key: "faltante", label: "Faltante", width: 26 },
  { key: "estado", label: "Estado", width: 16, align: "center" },
]

/** Una fila por vehiculo para la tabla "Activos incluidos". */
const filaDeActivo = (row) => ({
  patente: row.assetPatente || "Sin patente",
  vehiculo: row.assetName || "-",
  equipo: estadoDelEquipo(row),
  // Vacio, no cero: el equipo que no reporta no recorrio 0 km.
  odometro: numero(row.odometerKm),
  horas: numero(row.engineHours),
  planes: String(row.planCount || 0),
  estado: getPlanStatus(row.status).label,
  tone: row.status,
})

/** Una fila por PLAN para el detalle: es lo que se va a hacer. */
const filaDePlan = (row, plan) => ({
  tone: plan.status,
  values: {
    patente: row.assetPatente || "Sin patente",
    vehiculo: row.assetName || "-",
    criterio: criterioLabel(plan.criterion),
    ultima:
      plan.criterion === "fecha"
        ? formatDate(plan.baseDate)
        : formatReading(plan.baseValue, plan.criterion),
    proxima:
      plan.criterion === "fecha"
        ? formatDate(plan.nextAt)
        : formatReading(plan.nextAt, plan.criterion),
    faltante: formatRemaining(plan.remaining, plan.criterion),
    estado: getPlanStatus(plan.status).label,
  },
})

const contar = (planes, estado) => planes.filter((plan) => plan.status === estado).length

/**
 * El detalle en bloques, uno por tipo de mantencion.
 *
 * El ultimo bloque son los vehiculos sin ningun plan. Esconderlos seria
 * lo peor que puede hacer este informe: son los que nadie esta mirando.
 */
export const buildMaintenanceDetailGroups = (rows = [], typeRank = null) => {
  const porTipo = new Map()
  const sinPlan = []

  rows.forEach((row) => {
    // Igual que en los graficos: con un tipo filtrado la fila es ese
    // plan; sin filtro, el detalle los lleva todos.
    const planes = row.typeFocused ? (row.focusPlan ? [row.focusPlan] : []) : row.plans || []

    if (!planes.length) {
      sinPlan.push(row)

      return
    }

    planes.forEach((plan) => {
      const clave = planTypeKey(plan)

      if (!porTipo.has(clave)) {
        porTipo.set(clave, { title: plan.name, rows: [], planes: [], plan })
      }

      porTipo.get(clave).rows.push(filaDePlan(row, plan))
      porTipo.get(clave).planes.push(plan)
    })
  })

  const grupos = [...porTipo.values()]
    .map((grupo) => {
      const vencidas = contar(grupo.planes, "vencida")
      const proximas = contar(grupo.planes, "proxima")
      const detalle = [
        `${grupo.planes.length} ${grupo.planes.length === 1 ? "vehiculo" : "vehiculos"}`,
        vencidas ? `${vencidas} vencidas` : "",
        proximas ? `${proximas} proximas` : "",
      ].filter(Boolean)

      return {
        title: grupo.title,
        subtitle: detalle.join("  ·  "),
        rows: grupo.rows,
        // El orden del catalogo es la prioridad que declaro la empresa y
        // manda. Donde no hay orden definido, lo que mas urge arriba.
        rank: typeRankOf(grupo.plan, typeRank),
        urgencia: vencidas * 1000 + proximas,
      }
    })
    .sort((primero, segundo) => {
      return primero.rank - segundo.rank || segundo.urgencia - primero.urgencia
    })
    .map((grupo) => ({ title: grupo.title, subtitle: grupo.subtitle, rows: grupo.rows }))

  if (sinPlan.length) {
    grupos.push({
      title: "Sin mantencion configurada",
      subtitle: `${sinPlan.length} ${sinPlan.length === 1 ? "vehiculo" : "vehiculos"}`,
      rows: sinPlan.map((row) => ({
        tone: "sin-configurar",
        values: {
          patente: row.assetPatente || "Sin patente",
          vehiculo: row.assetName || "-",
          criterio: "-",
          ultima: "-",
          proxima: "-",
          faltante: "Sin plan cargado",
          estado: "Sin configurar",
        },
      })),
    })
  }

  return grupos
}

/**
 * El informe completo.
 *
 * `pdfLayout` no es el apaisado viejo, asi que el motor lo dibuja con la
 * portada operativa: logo centrado, bajada, datos generales, tarjetas de
 * resumen, activos incluidos, detalle y pie con paginacion.
 */
export const buildMaintenanceReportModel = ({
  rows = [],
  fleetSize = 0,
  typeLabel = "",
  statusLabel = "",
  search = "",
  typeRank = null,
  generatedAt = new Date(),
  includeAssets = true,
  includeDetail = true,
  chartImages = [],
} = {}) => {
  const criterios = []

  if (typeLabel) criterios.push(`mantencion "${typeLabel}"`)
  if (statusLabel) criterios.push(`estado "${statusLabel}"`)
  if (search) criterios.push(`busqueda "${search}"`)

  const planes = rows.flatMap((row) =>
    row.typeFocused ? (row.focusPlan ? [row.focusPlan] : []) : row.plans || [],
  )
  const fecha = formatDate(generatedAt)
  const sello = new Intl.DateTimeFormat("es-CL", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(generatedAt)

  const grupos = buildMaintenanceDetailGroups(rows, typeRank)

  return {
    filename: `mantenciones-flota-${generatedAt.toISOString().slice(0, 10)}`,
    pdfLayout: MAINTENANCE_PDF_LAYOUT,
    headerTitle: "Informe de mantenciones",
    title: "Informe de mantenciones",
    detailTitle: "Detalle por tipo de mantencion",
    detailSheetName: "Mantenciones",
    detailColumns: MAINTENANCE_DETAIL_COLUMNS,
    detailToneColumn: "estado",
    detailGroups: includeDetail ? grupos : [],
    hideDetail: !includeDetail,
    rows: includeDetail ? grupos.flatMap((grupo) => grupo.rows) : [],
    rowsLabel: rows.length === 1 ? "vehiculo" : "vehiculos",
    // Sin rango de fechas que consultar: un informe de mantenciones es
    // una foto de hoy, no un periodo.
    fromDate: fecha,
    toDate: fecha,
    generatedAt: sello,
    selectedAssetsSummary: criterios.length
      ? `${rows.length} de ${fleetSize} vehiculos · ${criterios.join(" y ")}`
      : `${rows.length} de ${fleetSize} vehiculos · sin filtros`,
    metricsTitle: "Resumen",
    metrics: [
      { label: "Vehiculos", value: String(rows.length), colorKey: "navy" },
      { label: "Mantenciones", value: String(planes.length), colorKey: "blue" },
      { label: "Al dia", value: String(contar(planes, "al-dia")), colorKey: "green" },
      { label: "Proximas", value: String(contar(planes, "proxima")), colorKey: "orange" },
      { label: "Vencidas", value: String(contar(planes, "vencida")), colorKey: "red" },
    ],
    assetColumns: MAINTENANCE_ASSET_COLUMNS,
    assets: includeAssets ? rows.map(filaDeActivo) : [],
    /*
     * Los graficos viajan como imagen: el motor los pega tal cual. Sin
     * ninguno, `enabled` en false y el informe no deja el hueco.
     */
    charts: { enabled: chartImages.length > 0, items: chartImages },
  }
}
