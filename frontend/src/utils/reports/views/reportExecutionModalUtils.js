export const REPORT_PREVIEW_LIMIT = 200
export const REPORT_ADDRESS_PREVIEW_RESOLVE_LIMIT = 40
export const REPORT_CHART_LIMIT = 300
export const REPORT_MAP_PREVIEW_LIMIT = 80

const normalizeEmptyReportKey = (value = "") => {
  return String(value || "")
    .trim()
    .toLowerCase()
}

export const getEmptyReportContext = (template = {}) => {
  const reportTypeId = normalizeEmptyReportKey(template?.reportTypeId)
  const eventRuleIds = Array.isArray(template?.eventRuleIds)
    ? template.eventRuleIds
    : template?.eventRuleId
      ? [template.eventRuleId]
      : []
  const eventRuleSet = new Set(eventRuleIds.map(normalizeEmptyReportKey))

  const hasRule = (...ruleIds) => {
    return ruleIds.some((ruleId) => eventRuleSet.has(normalizeEmptyReportKey(ruleId)))
  }

  if (reportTypeId === "speed" || hasRule("speeding")) {
    return {
      title: "No se han encontrado excesos de velocidad",
      detail: "El rango y los activos seleccionados no tienen eventos sobre el limite configurado.",
    }
  }

  if (reportTypeId === "geofences" || hasRule("geofence")) {
    return {
      title: "No se han encontrado pasos por geocerca",
      detail: "No hay entradas, salidas o permanencias en geocercas para la seleccion actual.",
    }
  }

  if (reportTypeId === "idle-time" || hasRule("idle")) {
    return {
      title: "No se han encontrado eventos de ralenti",
      detail: "No hay periodos con motor encendido y velocidad baja para la seleccion actual.",
    }
  }

  if (reportTypeId === "stops" || hasRule("stops")) {
    return {
      title: "No se han encontrado detenciones",
      detail: "No hay paradas registradas para el rango y activos seleccionados.",
    }
  }

  if (reportTypeId === "route-history" || reportTypeId === "mileage" || hasRule("movement")) {
    return {
      title: "No se han encontrado recorridos",
      detail: "No hay posiciones o eventos de movimiento para el rango seleccionado.",
    }
  }

  if (reportTypeId === "alerts" || hasRule("alerts")) {
    return {
      title: "No se han encontrado alertas",
      detail: "No hay alertas operativas para el rango y activos seleccionados.",
    }
  }

  if (reportTypeId === "gps-signal" || hasRule("gpssignal")) {
    return {
      title: "No se han encontrado eventos de senal GPS",
      detail: "No hay eventos de perdida o recuperacion de senal en la seleccion actual.",
    }
  }

  if (reportTypeId === "fuel" || hasRule("fuel")) {
    return {
      title: "No se han encontrado eventos de combustible",
      detail: "No hay variaciones o registros de combustible para la seleccion actual.",
    }
  }

  if (reportTypeId === "can" || hasRule("can")) {
    return {
      title: "No se han encontrado datos CAN",
      detail: "No hay telemetria CAN disponible para el rango y activos seleccionados.",
    }
  }

  if (reportTypeId === "engine-hours" || hasRule("engine")) {
    return {
      title: "No se han encontrado eventos de motor",
      detail: "No hay actividad de motor para el rango y activos seleccionados.",
    }
  }

  if (reportTypeId === "ignition" || hasRule("ignition")) {
    return {
      title: "No se han encontrado cambios de encendido",
      detail: "No hay cambios de contacto para el rango y activos seleccionados.",
    }
  }

  return {
    title: "No se han encontrado datos",
    detail: `No hay resultados para ${template?.name || "este informe"} con la seleccion actual.`,
  }
}

export const isRouteHistoryReport = (template = {}) => {
  return normalizeEmptyReportKey(template?.reportTypeId) === "route-history"
}

export const isStopsReport = (template = {}) => {
  return normalizeEmptyReportKey(template?.reportTypeId) === "stops"
}

export const isRouteMapReport = (template = {}) => {
  return isRouteHistoryReport(template) || isStopsReport(template)
}

export const getReportBusyTitle = ({ isExportingExcel = false, isExportingPdf = false } = {}) => {
  if (isExportingExcel) return "Exportando Excel"
  if (isExportingPdf) return "Exportando PDF"

  return "Generando informe"
}

export const getReportBusyDetail = ({ isExportingExcel = false, isExportingPdf = false } = {}) => {
  if (isExportingExcel) {
    return "Preparando el archivo con todos los datos y graficos configurados."
  }

  if (isExportingPdf) {
    return "Creando el PDF con la misma estructura del informe de itinerario."
  }

  return "Aplicando reglas de evento y preparando la vista previa."
}

export const parseReportMetricNumber = (value) => {
  const match = String(value ?? "").match(/-?\d[\d.,]*/)

  if (!match) return 0

  const rawNumber = match[0]
  const normalizedNumber =
    rawNumber.includes(",") && rawNumber.includes(".")
      ? rawNumber.replace(/\./g, "").replace(",", ".")
      : rawNumber.replace(",", ".")
  const number = Number(normalizedNumber)

  return Number.isFinite(number) ? number : 0
}

export const formatTripDistance = (value) => {
  return `${Number(Number(value || 0).toFixed(1)).toLocaleString("es-CL")} km`
}

export const formatTripDuration = (milliseconds) => {
  // Sin dato no es "0 min": cero minutos es una duracion legitima y hay
  // que poder distinguirla de no saber cuanto duro.
  if (milliseconds === null || milliseconds === undefined) return "-"

  const totalMinutes = Math.max(0, Math.round(Number(milliseconds || 0) / 60000))

  if (!totalMinutes) return "0 min"

  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60

  if (hours > 0) return `${hours} h ${minutes} min`

  return `${minutes} min`
}

export const getTripRowAssetKey = (row = {}) => {
  return String(
    row.asset?.id || row.asset?.patente || row.values?.patente || row.values?.vehiculo || row.id,
  )
}

/**
 * Cuanto duro el viaje, o `null` si no se puede saber.
 *
 * Con `|| 0` la fecha que falta se volvia el 1-1-1970 y un viaje sin
 * hora de INICIO informaba 497.292 horas: 56,7 anos. No es un redondeo
 * feo, es un dato inventado que ademas parece enorme y creible como
 * error de otra cosa.
 *
 * Devuelve `null` y no 0 porque cero es una duracion legitima (un viaje
 * que empieza y termina en el mismo instante) y hay que poder
 * distinguirla de "no se sabe".
 */
export const getTripRowDurationMs = (row = {}) => {
  const inicio = row.routeTrip?.startTimestamp
  const fin = row.routeTrip?.endTimestamp

  if (!inicio || !fin) return null

  const start = new Date(inicio).getTime()
  const end = new Date(fin).getTime()

  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return null

  return end - start
}

export const buildTripPreviewSummary = (rows = []) => {
  const distanceKm = rows.reduce((total, row) => {
    return (
      total +
      (Number(row.routeTrip?.distanceKm) || parseReportMetricNumber(row.values?.tripDistanceKm))
    )
  }, 0)
  // Solo se suman las duraciones CONOCIDAS. Sumar los desconocidos como
  // cero daria un total mas chico sin decir que falta algo, que es la
  // misma mentira de antes con otro signo.
  const duraciones = rows.map(getTripRowDurationMs).filter((d) => d !== null)
  const durationMs = duraciones.length
    ? duraciones.reduce((total, d) => total + d, 0)
    : null
  const sinDuracion = rows.length - duraciones.length
  const assetCount = new Set(rows.map(getTripRowAssetKey).filter(Boolean)).size

  return {
    trips: rows.length,
    distanceLabel: formatTripDistance(distanceKm),
    durationLabel: formatTripDuration(durationMs),
    // Cuantos viajes no tienen con que calcular la duracion, para que la
    // pantalla pueda decirlo en vez de dejar creer que el total es de
    // todos.
    tripsWithoutDuration: sinDuracion,
    assets: assetCount,
  }
}

export const getEmptyExportCharts = () => {
  return {
    enabled: false,
    items: [],
  }
}
