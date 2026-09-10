import { REPORT_EVENT_RULES } from "../../../data/reportCatalog.js"
import {
  DEFAULT_ACTIVATION,
  DEFAULT_ALERT_TYPE_BY_RULE_ID,
  DEFAULT_RULE_CONDITIONS,
  DEFAULT_SCHEDULE,
  REPORT_EVENT_RULE_ALERT_TYPE_OPTIONS,
  REPORT_EVENT_RULE_NOTIFICATION_OPTIONS,
} from "../../../data/reportEventRuleConfig.js"

/**
 * Las reglas de evento de fabrica, armadas desde el catalogo del
 * producto.
 *
 * Vivian dentro de `useReportEventRules.js`, que importa Vue. Estan aca
 * porque tienen que poder construirse fuera del navegador: el proceso
 * que genera los reportes programados necesita exactamente las mismas
 * reglas, y tener dos definiciones seria tener dos respuestas posibles
 * para el mismo reporte.
 *
 * Todo lo de este archivo es puro: sin Vue, sin estado y sin red.
 */

export const inferExpressionType = (condition = {}) => {
  if (condition.field === "geofence") return "geofence"
  if (condition.field === "poi") return "poi"
  if (condition.field === "script") return "script"
  if (condition.field === "http") return "http"
  if (condition.field === "driver") return "driverLogin"
  if (condition.field === "driverGroup") return "driverGroup"
  if (["rendezvous", "rendezvousDistance"].includes(condition.field)) return "rendezvous"
  if (["speeding", "speedingDelta", "speedLimit"].includes(condition.field)) return "speeding"
  if (
    ["ignition", "gpsFix", "digitalInput1", "digitalInput2", "speeding"].includes(condition.field)
  ) {
    return "digital"
  }
  if (condition.field === "state" && condition.value === "offline") return "offline"
  if (
    [
      "speed",
      "speedLimit",
      "speedingDelta",
      "fuel",
      "can",
      "satellites",
      "engineHours",
      "duration",
      "odometer",
      "canRpm",
      "canEngineTemp",
      "canBatteryVoltage",
      "canEngineLoad",
      "canThrottle",
      "canFuelRate",
      "canFuelUsed",
      "canOilPressure",
      "canAdBlueLevel",
      "canDtcCount",
      "rendezvousDistance",
    ].includes(condition.field)
  ) {
    return "analog"
  }

  return "custom"
}

export const cloneConditions = (conditions) => {
  return Array.isArray(conditions)
    ? conditions.map((condition) => ({
        expressionType: condition?.expressionType || inferExpressionType(condition),
        field: condition?.field || "event",
        operator: condition?.operator || "exists",
        value: condition?.value ?? "",
      }))
    : []
}

export const makeRuleConfigId = () => {
  return (
    globalThis.crypto?.randomUUID?.() ||
    `rule-config-${Date.now()}-${Math.random().toString(16).slice(2)}`
  )
}

export const normalizeAlertType = (value) => {
  const normalizedValue = String(value || "").trim()

  return REPORT_EVENT_RULE_ALERT_TYPE_OPTIONS.some((option) => option.id === normalizedValue)
    ? normalizedValue
    : "warning"
}

export const normalizeNotificationType = (value) => {
  const normalizedValue = String(value || "").trim()

  return REPORT_EVENT_RULE_NOTIFICATION_OPTIONS.some((option) => option.id === normalizedValue)
    ? normalizedValue
    : "text"
}

export const cloneNotifications = (notifications) => {
  return Array.isArray(notifications)
    ? notifications
        .map((notification) => ({
          id: String(notification?.id || makeRuleConfigId()),
          type: normalizeNotificationType(notification?.type),
          target: String(notification?.target || "").trim(),
          message: String(notification?.message || "").trim(),
          enabled: notification?.enabled !== false,
        }))
        .filter((notification) => notification.type)
    : []
}

export const createSeedRules = () => {
  return REPORT_EVENT_RULES.map((rule) => ({
    ...rule,
    source: "system",
    active: true,
    alertType: normalizeAlertType(
      rule.alertType || rule.severity || DEFAULT_ALERT_TYPE_BY_RULE_ID[rule.id],
    ),
    schedule: DEFAULT_SCHEDULE,
    activation: DEFAULT_ACTIVATION,
    vehicleGroupIds: [],
    notifications: cloneNotifications(rule.notifications),
    conditions: cloneConditions(DEFAULT_RULE_CONDITIONS[rule.id]),
  }))
}
