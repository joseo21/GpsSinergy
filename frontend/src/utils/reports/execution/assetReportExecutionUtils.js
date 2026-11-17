import { normalizeReportId } from "./assetReportColumnUtils.js"
import { getCurrentDateOnly } from "./assetReportDateUtils.js"
import { buildReportRow } from "./assetReportRowBuilderUtils.js"
import { sortAssetReportRowsByVehicle } from "./assetReportRowPostProcessingUtils.js"
import { buildRouteHistoryTripRows } from "./assetReportTripUtils.js"
import {
  buildReportTimeline,
  getCoordinateValue,
  isTimelineItemInsideRange,
} from "./assetReportValueUtils.js"
import { CONSTRUCTORES_DE_EVENTOS } from "./assetReportEventUtils.js"
import { resumirPorDia, valoresDelDia } from "./assetReportDailySummaryUtils.js"
import {
  ROUTE_HISTORY_REPORT_TYPE_ID,
  STOPS_REPORT_TYPE_ID,
} from "./assetReportRenderModelUtils.js"

/* Re-exportaciones que la pantalla y el generador de informes ya usaban. */
export {
  getAssetHistoryId,
  getAssetLabel,
  getAssetSearchText,
  normalizeReportText,
} from "./assetReportAssetUtils.js"
export {
  ASSET_REPORT_COLUMN_LABELS,
  DEFAULT_ASSET_REPORT_COLUMNS,
  REPORT_AUTO_COLUMN_KEYS,
  REPORT_REALTIME_COLUMN_KEYS,
  createReportColumns,
  dropUnconfiguredAssetColumns,
  normalizeReportId,
} from "./assetReportColumnUtils.js"

/*
 * Estos cuatro eran LOCALES del bloque que se fue con el motor de reglas
 * del navegador, y el codigo que quedo los sigue usando. Son de este
 * archivo, no del que se borro.
 */
const firstReportText = (...values) => {
  return values.map((value) => String(value ?? "").trim()).find((value) => value && value !== "-")
}

const isRouteHistoryReportTemplate = (template = {}) => {
  return normalizeReportId(template.reportTypeId) === ROUTE_HISTORY_REPORT_TYPE_ID
}

const isMileageReportTemplate = (template = {}) => {
  const tipo = String(template?.reportTypeId || "")

  // Horas motor se resume igual que kilometraje: una fila por dia. La
  // diferencia esta en las columnas, no en como se agrupa.
  return tipo === "mileage" || tipo === "engine-hours"
}
export { getCurrentDateOnly, toDateInputValue } from "./assetReportDateUtils.js"
export { sortAssetReportRowsByVehicle } from "./assetReportRowPostProcessingUtils.js"

const buildDailyMileageRows = ({
  asset,
  reportTimeline,
  dateFrom,
  dateTo,
  reportColumns,
  companyNameById,
}) => {
  const reportes = reportTimeline.map((item) => item.report).filter(Boolean)
  const dias = resumirPorDia({ reportes, desde: dateFrom, hasta: dateTo })

  if (!dias.length) return []

  const ultimo = reportes[reportes.length - 1]
  const odometroFinal = ultimo?.odometer ?? ultimo?.odometro ?? null

  return dias.map((resumen, index) => {
    /*
     * Cada dia lleva SU propio reporte, no el ultimo de todos. La clave
     * con que se deduplican las filas es [activo, regla, reporte de
     * origen]: con el mismo reporte para los siete dias, seis filas se
     * descartaban y el reporte mostraba una sola.
     */
    const base = buildReportRow({
      asset,
      report: resumen.ultimoReporteCrudo || ultimo,
      index,
      reportColumns,
      companyNameById,
      dateTo,
    })

    const delDia = valoresDelDia(resumen, odometroFinal)

    return {
      ...base,
      id: `${base.id}-${resumen.dia}`,
      timestamp: resumen.ultimoReporte?.toISOString?.() || base.timestamp,
      // Solo se pisan las columnas que el resumen sabe calcular: el resto
      // (patente, vehiculo, empresa) ya vino del activo.
      values: Object.fromEntries(
        Object.entries(base.values || {}).map(([clave, valor]) => {
          return [clave, clave in delDia ? delDia[clave] : valor]
        }),
      ),
      resumenDiario: resumen,
    }
  })
}

/**
 * Una fila por evento detectado. El evento manda la fecha, la etiqueta y
 * el detalle; el resto de las columnas -- patente, vehiculo, empresa --
 * salen del activo.
 */
const buildTelemetryEventRows = ({
  asset,
  reportTimeline,
  dateFrom,
  dateTo,
  reportColumns,
  companyNameById,
  construirEventos,
}) => {
  const reportes = reportTimeline.map((item) => item.report).filter(Boolean)
  const eventos = construirEventos(reportes).filter((evento) => {
    const dia = String(evento.timestamp).slice(0, 10)

    if (dateFrom && dia < dateFrom) return false
    if (dateTo && dia > dateTo) return false

    return true
  })

  if (!eventos.length) return []

  // Cada evento necesita su propio reporte de origen: las filas se
  // deduplican por [activo, regla, reporte de origen] y con uno
  // compartido se descartarian todas menos la primera.
  const reportePorFecha = new Map(
    reportes.map((reporte) => [String(reporte?.timestamp || ""), reporte]),
  )

  return eventos.map((evento, index) => {
    const origen = reportePorFecha.get(String(evento.timestamp)) || reportes[index] || null

    const base = buildReportRow({
      asset,
      report: origen,
      index,
      reportColumns,
      companyNameById,
      dateTo,
    })

    return {
      ...base,
      id: `${base.id}-${evento.tipo}-${index}`,
      timestamp: evento.timestamp,
      values: Object.fromEntries(
        Object.entries(base.values || {}).map(([clave, valor]) => {
          return [clave, clave in evento ? evento[clave] : valor]
        }),
      ),
      eventoTelemetria: evento,
    }
  })
}

const isStopsReportTemplate = (template = {}) => {
  return normalizeReportId(template.reportTypeId) === STOPS_REPORT_TYPE_ID
}

const getTimelineItemRoutePoint = (item = {}) => {
  const report = item.report || {}
  const lat = getCoordinateValue(report.lat ?? report.latitude)
  const lng = getCoordinateValue(report.lng ?? report.lon ?? report.longitude)

  if (lat === null || lng === null) return null

  return {
    lat,
    lng,
    timestamp: item.timestamp.toISOString(),
  }
}

const getTimelineItemLocationLabel = (item = {}) => {
  const report = item.report || {}

  return firstReportText(
    report.address,
    report.direccion,
    report.lastPosition,
    report.locationLabel,
    report.locationName,
  )
}

const buildStopsRouteTrip = ({ asset, reportTimeline, dateFrom, dateTo }) => {
  const routeItems = reportTimeline.filter((item) => {
    return isTimelineItemInsideRange({ item, dateFrom, dateTo }) && getTimelineItemRoutePoint(item)
  })
  const points = routeItems.map(getTimelineItemRoutePoint)
  const startItem = routeItems[0]
  const endItem = routeItems.at(-1)

  if (!points.length) return null

  return {
    stopMarkerMode: true,
    startTimestamp: startItem.timestamp.toISOString(),
    endTimestamp: endItem.timestamp.toISOString(),
    startAddress: getTimelineItemLocationLabel(startItem) || "Inicio del recorrido",
    endAddress: getTimelineItemLocationLabel(endItem) || "Fin del recorrido",
    points,
    pointCount: points.length,
    assetId: asset?.id || asset?.deviceId || asset?.patente || "",
  }
}

const getStopsRouteTripCacheKey = (asset = {}) => {
  return normalizeReportId(
    asset.id || asset.activoId || asset.assetId || asset.deviceId || asset.imei || asset.patente,
  )
}

const attachStopsRouteTripContextToRows = ({
  rows,
  selectedAssets,
  dateFrom,
  dateTo,
  getReportsForAsset,
}) => {
  if (!Array.isArray(rows) || !rows.length || typeof getReportsForAsset !== "function") {
    return rows
  }

  const routeTripByAssetKey = new Map()

  selectedAssets.forEach((asset) => {
    const assetReports = getReportsForAsset(asset)
    const sourceReports =
      Array.isArray(assetReports) && assetReports.length ? assetReports : [asset]
    const referenceDate = dateTo || getCurrentDateOnly()
    const reportTimeline = buildReportTimeline({
      sourceReports,
      asset,
      referenceDate,
    })

    routeTripByAssetKey.set(
      getStopsRouteTripCacheKey(asset),
      buildStopsRouteTrip({
        asset,
        reportTimeline,
        dateFrom,
        dateTo,
      }),
    )
  })

  return rows.map((row) => {
    if (Array.isArray(row.routeTrip?.points) && row.routeTrip.points.length) return row

    const routeTrip = routeTripByAssetKey.get(getStopsRouteTripCacheKey(row.asset || {}))

    return routeTrip ? { ...row, routeTrip } : row
  })
}

/*
 * LAS FILAS DE UN INFORME, DESDE EL HISTORIAL.
 *
 * Tres caminos, uno por familia, y ninguno pasa por una regla de
 * evento. Hasta el 21-10-2026 habia un cuarto --el que armaba una fila
 * por cada evento que el motor del navegador generaba-- y con el se fue
 * el guard `if (!eventRuleIds.length) return []`, que era la razon por
 * la que las once plantillas de fabrica llevaban
 * `eventRuleIds: ["movement"]`: no la usaban para nada, la llevaban para
 * pasar por ahi. Sin ese guard, una plantilla sin reglas devolvia CERO
 * filas.
 */
const buildAssetReportRowsFromHistory = ({
  selectedAssets,
  reportColumns,
  companyNameById,
  dateFrom,
  dateTo,
  getReportsForAsset,
  template,
}) => {
  if (typeof getReportsForAsset !== "function") return null

  return selectedAssets.flatMap((asset) => {
    const assetReports = getReportsForAsset(asset)
    const sourceReports =
      Array.isArray(assetReports) && assetReports.length ? assetReports : [asset]
    const referenceDate = dateTo || getCurrentDateOnly()
    const reportTimeline = buildReportTimeline({
      sourceReports,
      asset,
      referenceDate,
    })

    /*
     * Senal GPS, Combustible y CAN: que PASO, no que se midio.
     *
     * Volcaban una fila por posicion -- 3097 para un vehiculo en una
     * semana -- repitiendo el mismo valor cientos de veces.
     */
    const construirEventos = CONSTRUCTORES_DE_EVENTOS[String(template?.reportTypeId || "")]

    if (construirEventos) {
      return buildTelemetryEventRows({
        asset,
        reportTimeline,
        dateFrom,
        dateTo,
        reportColumns,
        companyNameById,
        construirEventos,
      })
    }

    /*
     * Kilometraje: una fila por vehiculo y por dia, no una por posicion.
     *
     * Emitia 1680 filas para un vehiculo en una semana, y la columna
     * `odometro` traia el odometro absoluto del equipo en vez de lo
     * recorrido. Un reporte que se llama "Kilometraje por activo" tiene
     * que decir cuanto anduvo.
     */
    if (isMileageReportTemplate(template)) {
      return buildDailyMileageRows({
        asset,
        reportTimeline,
        dateFrom,
        dateTo,
        reportColumns,
        companyNameById,
      })
    }

    if (isRouteHistoryReportTemplate(template)) {
      return buildRouteHistoryTripRows({
        asset,
        reportTimeline,
        dateFrom,
        dateTo,
        reportColumns,
        companyNameById,
        template,
      })
    }

    return []
  })
}

/*
 * Las filas de un informe que se arma EN EL NAVEGADOR.
 *
 * Los once informes del catalogo NO pasan por aca: cada uno tiene su
 * `pdfRenderer` y los arma el servidor desde `resumen_diario`,
 * `temperatura_horaria` o los contadores de CAN. Esto queda para el
 * itinerario (`route-detail`) y para lo que se arme desde el historial.
 */
export const buildAssetReportRows = ({
  selectedAssets,
  reportColumns,
  companyNameById,
  dateFrom,
  dateTo,
  getReportsForAsset,
  template,
}) => {
  const rows =
    buildAssetReportRowsFromHistory({
      selectedAssets,
      reportColumns,
      companyNameById,
      dateFrom,
      dateTo,
      getReportsForAsset,
      template,
    }) || []

  if (!isStopsReportTemplate(template)) return sortAssetReportRowsByVehicle(rows)

  return attachStopsRouteTripContextToRows({
    rows: sortAssetReportRowsByVehicle(rows),
    selectedAssets,
    dateFrom,
    dateTo,
    getReportsForAsset,
  })
}
