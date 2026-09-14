/**
 * Lo que se lleva el Excel y el PDF de mantenciones.
 *
 * Esta mitad es pura a proposito: que columnas hay, que dice cada celda
 * y que aclara la cabecera del archivo. Los dos escritores -- exceljs y
 * jspdf -- consumen esto mismo, asi que el .xlsx y el .pdf no pueden
 * decir cosas distintas.
 *
 * La regla de fondo: **se exporta lo que se esta viendo**. Un archivo
 * que trae la flota entera cuando la pantalla mostraba tres camiones es
 * una trampa, porque nadie vuelve a contar las filas.
 */

import { formatRemaining, getPlanStatus, formatAssetLabel } from "./maintenanceFormatUtils.js"

export const MAINTENANCE_EXPORT_COLUMNS = [
  { key: "patente", label: "Patente", width: 16 },
  { key: "vehiculo", label: "Vehículo", width: 26 },
  { key: "equipo", label: "Estado del equipo", width: 20 },
  { key: "odometro", label: "Odómetro (km)", width: 16, numeric: true },
  { key: "horas", label: "Horas motor", width: 14, numeric: true },
  { key: "mantencion", label: "Mantención", width: 28 },
  { key: "estado", label: "Estado", width: 16 },
  { key: "restante", label: "Restante", width: 24 },
  { key: "planes", label: "Planes", width: 9, numeric: true },
]

const ESTADO_EQUIPO = {
  moving: "En ruta",
  idle: "Motor encendido",
  stopped: "Detenido",
  offline: "Sin señal",
}

const estadoDelEquipo = (row) => {
  if (row.onRoute) return row.speed ? `En ruta · ${row.speed} km/h` : "En ruta"

  return ESTADO_EQUIPO[row.state] || "Sin reporte"
}

/**
 * Una fila por vehiculo, igual que en pantalla.
 *
 * Los numeros salen como numeros y no como texto: un Excel donde el
 * odometro es "95.099 km" no se puede sumar ni ordenar, que es la unica
 * razon por la que alguien pide un Excel.
 */
export const buildMaintenanceExportRows = (rows = []) => {
  return rows.map((row) => {
    const plan = row.focusPlan || row.nextPlan || null
    const etiqueta = formatAssetLabel(row)

    return {
      patente: row.assetPatente || "Sin patente",
      vehiculo: row.assetName || etiqueta.primary,
      equipo: estadoDelEquipo(row),
      odometro: row.odometerKm ?? null,
      horas: row.engineHours ?? null,
      mantencion: plan?.name || "Sin mantención configurada",
      estado: getPlanStatus(row.status).label,
      restante: plan ? formatRemaining(plan.remaining, plan.criterion) : "—",
      planes: row.planCount || 0,
      // No se imprime: lo usan los escritores para teñir la celda.
      status: row.status,
    }
  })
}

const CONTEO = [
  { id: "vencida", label: "vencidas" },
  { id: "proxima", label: "próximas" },
  { id: "al-dia", label: "al día" },
  { id: "en-taller", label: "en taller" },
  { id: "sin-lectura", label: "sin lectura" },
  { id: "sin-configurar", label: "sin mantención" },
]

const fecha = (valor) => {
  return new Intl.DateTimeFormat("es-CL", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(valor)
}

/**
 * La cabecera del archivo: que es esto, de cuando y -- sobre todo -- que
 * filtro estaba puesto. Un export sin esa linea se manda por correo y a
 * la semana nadie sabe si eran todos los camiones o algunos.
 */
export const buildMaintenanceExportContext = ({
  rows = [],
  fleetSize = 0,
  typeLabel = "",
  statusLabel = "",
  search = "",
  generatedAt = new Date(),
} = {}) => {
  const criterios = []

  if (typeLabel) criterios.push(`mantención “${typeLabel}”`)
  if (statusLabel) criterios.push(`estado “${statusLabel}”`)
  if (search) criterios.push(`búsqueda “${search}”`)

  const conteo = rows.reduce((acumulado, row) => {
    acumulado[row.status] = (acumulado[row.status] || 0) + 1

    return acumulado
  }, {})

  const desglose = CONTEO.filter((item) => conteo[item.id]).map(
    (item) => `${conteo[item.id]} ${item.label}`,
  )

  return {
    title: "Mantenciones de flota",
    subtitle: criterios.length
      ? `${rows.length} de ${fleetSize} vehículos · filtrado por ${criterios.join(" y ")}`
      : `${rows.length} de ${fleetSize} vehículos · sin filtros`,
    breakdown: desglose.join(" · "),
    generatedAt: fecha(generatedAt),
    rowCount: rows.length,
    fleetSize,
  }
}

export const buildMaintenanceExportFilename = (extension, generatedAt = new Date()) => {
  const dia = [
    generatedAt.getFullYear(),
    String(generatedAt.getMonth() + 1).padStart(2, "0"),
    String(generatedAt.getDate()).padStart(2, "0"),
  ].join("-")

  return `mantenciones-flota-${dia}.${extension}`
}
