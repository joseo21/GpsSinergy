import { normalizeReportText } from "./assetReportAssetUtils.js"
import { SESSION_AGGREGATED_EVENT_RULE_IDS, normalizeReportId } from "./assetReportColumnUtils.js"
import {
  formatTimestamp,
  getCurrentDateOnly,
  getSourceDateOnly,
  getSourceTimestamp,
  isDateInsideRange,
} from "./assetReportDateUtils.js"
import { buildReportRow, buildRuleReportRow } from "./assetReportRowBuilderUtils.js"
import {
  addAccumulatedRouteMetrics,
  dedupeReportRows,
  dedupeRowsWithSameValues,
  filterInvalidSpeedingRows,
  getAggregatedHistoryRuleKey,
  getAggregatedHistoryRuleKeys,
  sortAssetReportRowsByVehicle,
} from "./assetReportRowPostProcessingUtils.js"
import {
  doesRuleApplyToAssetGroup,
  doesTimelineItemMatchRule,
  getEventRuleIds,
} from "./assetReportRuleUtils.js"
import { buildRouteHistoryTripRows } from "./assetReportTripUtils.js"
import {
  REPORT_BEHAVIOR_OPTION_IDS,
  isReportBehaviorOptionEnabled,
} from "../config/reportBehaviorOptions.js"
import {
  buildReportTimeline,
  getExistingDurationLabel,
  getCoordinateValue,
  getReportDurationLabel,
  getTimelineDurationLabel,
  formatDurationLabel,
  isTimelineItemInsideRange,
} from "./assetReportValueUtils.js"
import { doesReportMatchEventRule } from "../event-rules/reportEventRuleEngine.js"
import {
  getAssetGeofencePoint,
  getContainingGeofence,
  getGeofenceGroupName,
  getGeofenceLocationLabel,
} from "../../activos/geofenceMembershipUtils.js"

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
import { resumirPorDia, valoresDelDia } from "./assetReportDailySummaryUtils.js"
import { CONSTRUCTORES_DE_EVENTOS } from "./assetReportEventUtils.js"
export { getCurrentDateOnly, toDateInputValue } from "./assetReportDateUtils.js"
export { sortAssetReportRowsByVehicle } from "./assetReportRowPostProcessingUtils.js"

const getHistoricalReportEventsForAsset = ({
  asset,
  dateFrom,
  dateTo,
  getReportEventsForAsset,
  template,
  eventRulesById,
}) => {
  if (typeof getReportEventsForAsset !== "function") return []

  const eventRuleIds = getEventRuleIds(template)
  const eventRuleIdSet = new Set(eventRuleIds)

  return getReportEventsForAsset(asset)
    .map((event, index) => ({
      event,
      index,
      timestamp: getSourceTimestamp({
        source: event,
        fallbackSource: event.report || asset,
        referenceDate: dateTo || getCurrentDateOnly(),
      }),
      dateOnly: getSourceDateOnly({
        source: event,
        fallbackSource: event.report || asset,
        referenceDate: dateTo || getCurrentDateOnly(),
      }),
    }))
    .filter(({ event, timestamp, dateOnly }) => {
      const rule = eventRulesById?.get?.(String(event.ruleId))
      const ruleExists = !eventRulesById || Boolean(rule)
      const matchesRule = ruleExists
        ? doesReportMatchEventRule({
            report: event.report,
            asset,
            rule,
          }) &&
          doesRuleApplyToAssetGroup({
            report: event.report,
            asset,
            rule,
          })
        : true

      return (
        eventRuleIdSet.has(String(event.ruleId)) &&
        ruleExists &&
        matchesRule &&
        isDateInsideRange({
          date: timestamp,
          dateOnly,
          fromDate: dateFrom,
          toDate: dateTo,
        })
      )
    })
    .sort((firstItem, secondItem) => {
      return secondItem.timestamp.getTime() - firstItem.timestamp.getTime()
    })
}

const buildIdleRuleRows = ({
  asset,
  reportTimeline,
  rule,
  ruleIndex,
  referenceDate,
  dateFrom,
  dateTo,
  reportColumns,
  companyNameById,
}) => {
  const rows = []
  let activeSession = []

  const pushSessionRow = (endItem = null) => {
    if (!activeSession.length) return

    const startItem = activeSession[0]
    const lastItem = activeSession[activeSession.length - 1]

    if (isTimelineItemInsideRange({ item: startItem, dateFrom, dateTo })) {
      rows.push(
        buildRuleReportRow({
          asset,
          report: startItem.report,
          reportIndex: startItem.reportIndex,
          rule,
          ruleIndex,
          referenceDate,
          durationLabel:
            getExistingDurationLabel(startItem.report) ||
            getTimelineDurationLabel({
              startItem,
              endItem: endItem || lastItem,
            }),
          reportColumns,
          companyNameById,
          dateTo,
        }),
      )
    }

    activeSession = []
  }

  reportTimeline.forEach((item) => {
    const matchesRule = doesTimelineItemMatchRule({ item, asset, rule })

    if (!matchesRule) {
      pushSessionRow(item)
      return
    }

    const existingDuration = getExistingDurationLabel(item.report)

    if (existingDuration && existingDuration !== "-") {
      pushSessionRow()

      if (isTimelineItemInsideRange({ item, dateFrom, dateTo })) {
        rows.push(
          buildRuleReportRow({
            asset,
            report: item.report,
            reportIndex: item.reportIndex,
            rule,
            ruleIndex,
            referenceDate,
            durationLabel: existingDuration,
            reportColumns,
            companyNameById,
            dateTo,
          }),
        )
      }

      return
    }

    activeSession.push(item)
  })

  pushSessionRow()

  return rows
}

const getExplicitGeofenceText = (source = {}) => {
  const explicitText =
    source.geofenceLocationLabel ||
    source.geofenceGroupName ||
    source.geofenceGroup ||
    source.grupoGeocerca ||
    source.geocerca ||
    source.geofence ||
    source.geofenceName ||
    ""
  const normalizedText = String(explicitText || "").trim()

  if (!normalizedText || normalizedText === "-") return ""

  return normalizedText
}

const hasExplicitGeofenceEventText = (source = {}) => {
  const eventText = normalizeReportText(
    [source.event, source.evento, source.alerta, source.alert].filter(Boolean).join(" "),
  )

  return (
    eventText.includes("geocerca") ||
    eventText.includes("entrada") ||
    eventText.includes("salida") ||
    eventText.includes("permanencia")
  )
}

const getExplicitTimelineGeofence = (source = {}) => {
  const label = getExplicitGeofenceText(source)

  if (!label && !hasExplicitGeofenceEventText(source)) return null

  const fallbackLabel = label || "Geocerca detectada"
  const groupName = String(
    source.geofenceGroupName || source.geofenceGroup || source.grupoGeocerca || "",
  ).trim()

  return {
    id: `explicit-${normalizeReportId(fallbackLabel)}`,
    name: source.geofenceName || fallbackLabel,
    groupName: groupName || fallbackLabel,
  }
}

const getTimelineGeofence = ({ item, asset, geofences }) => {
  const reportPoint = getAssetGeofencePoint(item.report)
  const source = reportPoint ? item.report : item.report === asset ? asset : null

  if (source && Array.isArray(geofences) && geofences.length) {
    const containingGeofence = getContainingGeofence(source, geofences)

    if (containingGeofence) return containingGeofence
  }

  return getExplicitTimelineGeofence(item.report)
}

const getGeofenceSessionKey = (geofence = {}) => {
  const sourceGeofence = geofence || {}

  return normalizeReportId(
    getGeofenceGroupName(sourceGeofence) ||
      sourceGeofence.id ||
      sourceGeofence.name ||
      sourceGeofence.label,
  )
}

const getTimelineTimeLabel = (item) => {
  if (!item?.timestamp) return "-"

  const formattedTimestamp = formatTimestamp(item.timestamp)

  return formattedTimestamp.includes(" ") ? formattedTimestamp.split(" ")[1] : formattedTimestamp
}

const buildGeofenceSessionReport = ({ session, endItem }) => {
  const startItem = session.items[0]
  const lastItem = session.items[session.items.length - 1]
  const exitItem = endItem || lastItem
  const locationLabel = getGeofenceLocationLabel(session.geofence)
  const groupName = getGeofenceGroupName(session.geofence)
  const durationLabel =
    getExistingDurationLabel(startItem.report) ||
    getTimelineDurationLabel({
      startItem,
      endItem: exitItem,
    })

  return {
    ...startItem.report,
    geocerca: locationLabel,
    geofence: locationLabel,
    geofenceName: session.geofence?.name || locationLabel,
    geofenceGroupName: groupName,
    geofenceEntryTime: getTimelineTimeLabel(startItem),
    geofenceEntryAt: startItem.timestamp?.toISOString?.() || "",
    geofenceExitTime: getTimelineTimeLabel(exitItem),
    geofenceExitAt: exitItem?.timestamp?.toISOString?.() || "",
    event: "Paso por geocerca",
    evento: "Paso por geocerca",
    duracion: durationLabel,
    duration: durationLabel,
  }
}

const buildGeofenceRuleRows = ({
  asset,
  reportTimeline,
  rule,
  ruleIndex,
  referenceDate,
  dateFrom,
  dateTo,
  reportColumns,
  companyNameById,
  geofences,
}) => {
  const rows = []
  let activeSession = null

  const pushSessionRow = (endItem = null) => {
    if (!activeSession?.items?.length) return

    const startItem = activeSession.items[0]
    const sessionReport = buildGeofenceSessionReport({
      session: activeSession,
      endItem,
    })

    if (
      isTimelineItemInsideRange({ item: startItem, dateFrom, dateTo }) &&
      doesRuleApplyToAssetGroup({
        report: sessionReport,
        asset,
        rule,
      }) &&
      doesReportMatchEventRule({
        report: sessionReport,
        asset,
        rule,
      })
    ) {
      rows.push(
        buildRuleReportRow({
          asset,
          report: sessionReport,
          reportIndex: startItem.reportIndex,
          rule: {
            ...rule,
            label: sessionReport.evento || "Paso por geocerca",
          },
          ruleIndex,
          referenceDate,
          durationLabel: "",
          reportColumns,
          companyNameById,
          dateTo,
        }),
      )
    }

    activeSession = null
  }

  reportTimeline.forEach((item) => {
    const geofence = getTimelineGeofence({ item, asset, geofences })
    const geofenceKey = getGeofenceSessionKey(geofence)

    if (!geofenceKey) {
      pushSessionRow(item)
      return
    }

    if (!activeSession) {
      activeSession = {
        geofence,
        key: geofenceKey,
        items: [item],
      }
      return
    }

    if (activeSession.key !== geofenceKey) {
      pushSessionRow(item)
      activeSession = {
        geofence,
        key: geofenceKey,
        items: [item],
      }
      return
    }

    activeSession.items.push(item)
  })

  pushSessionRow()

  return rows
}

const ROUTE_HISTORY_REPORT_TYPE_ID = "route-history"
const STOPS_REPORT_TYPE_ID = "stops"
const MIN_STOP_SESSION_DURATION_MS = 30000

const isRouteHistoryReportTemplate = (template = {}) => {
  return normalizeReportId(template.reportTypeId) === ROUTE_HISTORY_REPORT_TYPE_ID
}

/**
 * El reporte de kilometraje. Se reconoce por el tipo y no por sus
 * reglas: la regla `movement` la usan tambien viajes y detenciones, que
 * si necesitan el detalle punto a punto.
 */
const isMileageReportTemplate = (template = {}) => {
  const tipo = String(template?.reportTypeId || "")

  // Horas motor se resume igual que kilometraje: una fila por dia. La
  // diferencia esta en las columnas, no en como se agrupa.
  return tipo === "mileage" || tipo === "engine-hours"
}

/**
 * Una fila por dia con lo recorrido, la velocidad maxima y el tiempo en
 * movimiento. Las columnas que la plantilla pida y que no sean del
 * resumen -- patente, vehiculo, empresa -- salen del propio activo.
 */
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

const shouldSkipGeneratedStopsEventRows = ({ template, ruleId, getReportsForAsset, event }) => {
  if (!isStopsReportTemplate(template)) return false
  if (normalizeReportId(ruleId) !== STOPS_REPORT_TYPE_ID) return false
  if (typeof getReportsForAsset !== "function") return false

  return !getExistingDurationLabel(event?.report || {})
}

const getTimelineItemDurationMs = ({ startItem, endItem }) => {
  if (!startItem || !endItem) return 0

  const durationMs = endItem.timestamp.getTime() - startItem.timestamp.getTime()

  return Number.isFinite(durationMs) ? Math.max(0, durationMs) : 0
}

const buildStopSessionReport = ({ sessionItems, endItem }) => {
  const startItem = sessionItems[0]
  const lastItem = sessionItems[sessionItems.length - 1]
  const durationMs = getTimelineItemDurationMs({
    startItem,
    endItem: endItem || lastItem,
  })
  const durationLabel =
    getExistingDurationLabel(startItem.report) || formatDurationLabel(durationMs)

  return {
    ...startItem.report,
    event: "Detencion",
    evento: "Detencion",
    duracion: durationLabel,
    duration: durationLabel,
    durationMs,
    durationMilliseconds: durationMs,
  }
}

const buildStopsRuleRows = ({
  asset,
  reportTimeline,
  rule,
  ruleIndex,
  referenceDate,
  dateFrom,
  dateTo,
  reportColumns,
  companyNameById,
}) => {
  const rows = []
  let activeSession = []

  const pushSessionRow = (endItem = null) => {
    if (!activeSession.length) return

    const startItem = activeSession[0]
    const lastItem = activeSession[activeSession.length - 1]
    const durationMs = getTimelineItemDurationMs({
      startItem,
      endItem: endItem || lastItem,
    })

    if (
      durationMs >= MIN_STOP_SESSION_DURATION_MS &&
      isTimelineItemInsideRange({ item: startItem, dateFrom, dateTo })
    ) {
      rows.push(
        buildRuleReportRow({
          asset,
          report: buildStopSessionReport({
            sessionItems: activeSession,
            endItem: endItem || lastItem,
          }),
          reportIndex: startItem.reportIndex,
          rule,
          ruleIndex,
          referenceDate,
          durationLabel: "",
          reportColumns,
          companyNameById,
          dateTo,
        }),
      )
    }

    activeSession = []
  }

  reportTimeline.forEach((item) => {
    const matchesRule = doesTimelineItemMatchRule({ item, asset, rule })

    if (!matchesRule) {
      pushSessionRow(item)
      return
    }

    const existingDuration = getExistingDurationLabel(item.report)

    if (existingDuration && existingDuration !== "-") {
      pushSessionRow()

      if (isTimelineItemInsideRange({ item, dateFrom, dateTo })) {
        rows.push(
          buildRuleReportRow({
            asset,
            report: item.report,
            reportIndex: item.reportIndex,
            rule,
            ruleIndex,
            referenceDate,
            durationLabel: existingDuration,
            reportColumns,
            companyNameById,
            dateTo,
          }),
        )
      }

      return
    }

    activeSession.push(item)
  })

  pushSessionRow()

  return rows
}

const firstReportText = (...values) => {
  return values.map((value) => String(value ?? "").trim()).find((value) => value && value !== "-")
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

const attachStopsRouteTripContext = ({ rows, routeTrip }) => {
  if (!routeTrip || !Array.isArray(rows) || !rows.length) return rows

  return rows.map((row) => ({
    ...row,
    routeTrip,
  }))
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

const buildAssetReportRowsFromHistory = ({
  selectedAssets,
  reportColumns,
  companyNameById,
  dateFrom,
  dateTo,
  getReportsForAsset,
  template,
  eventRulesById,
  geofences = [],
}) => {
  if (typeof getReportsForAsset !== "function") return null

  const eventRuleIds = getEventRuleIds(template)

  if (!eventRuleIds.length) return []

  const rows = selectedAssets.flatMap((asset) => {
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
     * Kilometraje: una fila por vehiculo y por dia, no una por posicion.
     *
     * Emitia 1680 filas para un vehiculo en una semana, y la columna
     * `odometro` traia el odometro absoluto del equipo en vez de lo
     * recorrido. Un reporte que se llama "Kilometraje por activo" tiene
     * que decir cuanto anduvo.
     */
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
        eventRulesById,
        template,
      })
    }

    const assetRows = eventRuleIds.flatMap((ruleId, ruleIndex) => {
      const rule = eventRulesById?.get?.(String(ruleId))

      if (!rule) return []

      if (
        String(rule.id) === "geofence" &&
        isReportBehaviorOptionEnabled(template, REPORT_BEHAVIOR_OPTION_IDS.groupGeofenceSessions)
      ) {
        return buildGeofenceRuleRows({
          asset,
          reportTimeline,
          rule,
          ruleIndex,
          referenceDate,
          dateFrom,
          dateTo,
          reportColumns,
          companyNameById,
          geofences,
        })
      }

      if (String(rule.id) === "idle") {
        return buildIdleRuleRows({
          asset,
          reportTimeline,
          rule,
          ruleIndex,
          referenceDate,
          dateFrom,
          dateTo,
          reportColumns,
          companyNameById,
        })
      }

      if (String(rule.id) === "stops") {
        return buildStopsRuleRows({
          asset,
          reportTimeline,
          rule,
          ruleIndex,
          referenceDate,
          dateFrom,
          dateTo,
          reportColumns,
          companyNameById,
        })
      }

      return reportTimeline.flatMap((item) => {
        if (!isTimelineItemInsideRange({ item, dateFrom, dateTo })) return []
        if (!doesTimelineItemMatchRule({ item, asset, rule })) return []

        return buildRuleReportRow({
          asset,
          report: item.report,
          reportIndex: item.reportIndex,
          rule,
          ruleIndex,
          referenceDate,
          durationLabel: getReportDurationLabel({
            report: item.report,
            reportIndex: item.reportIndex,
            reportTimeline,
          }),
          reportColumns,
          companyNameById,
          dateTo,
        })
      })
    })

    // Dos reglas que miran el mismo dato emitian la misma lectura dos
    // veces. Ver dedupeRowsWithSameValues.
    const assetRowsUnicas = dedupeRowsWithSameValues(assetRows)

    if (!isStopsReportTemplate(template)) return assetRowsUnicas

    return attachStopsRouteTripContext({
      rows: assetRowsUnicas,
      routeTrip: buildStopsRouteTrip({
        asset,
        reportTimeline,
        dateFrom,
        dateTo,
      }),
    })
  })

  return rows
}

export const buildAssetReportRows = ({
  selectedAssets,
  reportColumns,
  companyNameById,
  dateFrom,
  dateTo,
  getReportsForAsset,
  getReportEventsForAsset,
  template,
  eventRulesById,
  geofences = [],
}) => {
  const historyRows =
    buildAssetReportRowsFromHistory({
      selectedAssets,
      reportColumns,
      companyNameById,
      dateFrom,
      dateTo,
      getReportsForAsset,
      template,
      eventRulesById,
      geofences,
    }) || []

  const eventRuleIds = getEventRuleIds(template)

  if (!eventRuleIds.length) return []

  /*
   * Estos reportes YA dijeron todo lo que tenian que decir.
   *
   * Un reporte se arma con dos fuentes: las filas del historial y las de
   * los eventos generados por sus reglas. Sumarlas tiene sentido cuando
   * el reporte quiere el detalle punto a punto, pero no cuando ya
   * resumio.
   *
   * Kilometraje devuelve una fila por dia; agregarle los eventos de la
   * regla `movement` volvia a llenarlo de tramos, que es justo lo que se
   * quiso sacar -- y ese detalle es el que corresponde al reporte de
   * viajes. Lo mismo para los reportes de eventos de telemetria, que ya
   * eligieron que eventos informar.
   *
   * Viajes ya cortaba aca por la misma razon.
   */
  if (
    isRouteHistoryReportTemplate(template) ||
    isMileageReportTemplate(template) ||
    CONSTRUCTORES_DE_EVENTOS[String(template?.reportTypeId || "")]
  ) {
    return sortAssetReportRowsByVehicle(historyRows)
  }

  const aggregatedHistoryRuleKeys = getAggregatedHistoryRuleKeys(historyRows)

  const eventRows = selectedAssets.flatMap((asset) => {
    const historicalEvents = getHistoricalReportEventsForAsset({
      asset,
      dateFrom,
      dateTo,
      getReportEventsForAsset,
      template,
      eventRulesById,
    })

    return historicalEvents.flatMap(({ event, index }) => {
      const ruleId = normalizeReportId(event.ruleId)

      if (
        shouldSkipGeneratedStopsEventRows({
          template,
          ruleId,
          getReportsForAsset,
          event,
        })
      ) {
        return []
      }

      if (
        SESSION_AGGREGATED_EVENT_RULE_IDS.has(ruleId) &&
        aggregatedHistoryRuleKeys.has(
          getAggregatedHistoryRuleKey({
            asset,
            ruleId,
          }),
        )
      ) {
        return []
      }

      const rule = eventRulesById?.get?.(String(event.ruleId)) || null

      return [
        buildReportRow({
          asset,
          generatedEvent: event,
          rule,
          index,
          reportColumns,
          companyNameById,
          dateTo,
        }),
      ]
    })
  })

  const rows = sortAssetReportRowsByVehicle(
    filterInvalidSpeedingRows(
      addAccumulatedRouteMetrics(dedupeReportRows([...historyRows, ...eventRows])),
    ),
  )

  return isStopsReportTemplate(template)
    ? attachStopsRouteTripContextToRows({
        rows,
        selectedAssets,
        dateFrom,
        dateTo,
        getReportsForAsset,
      })
    : rows
}
