/*
 * `grow` marca la columna que se queda con el espacio que sobra.
 *
 * Sin eso, el sobrante se reparte entre todas y Direccion -- la unica con
 * texto largo de verdad -- seguia cortada con puntos suspensivos mientras
 * Estado y Vel. se estiraban sin tener nada que mostrar.
 *
 * Una sola por tabla: dos columnas peleando por el mismo sobrante lo
 * parten al medio y ninguna termina de entrar.
 */

import { DEVICE_TELEMETRY_COLUMNS } from "./deviceTelemetryColumns.js"
import { estaOffline } from "./velocidadVigente.js"
export const FLEET_TELEMETRY_COLUMNS = [
  /*
   * Las del equipo salen del catalogo compartido: estaban repetidas aca y
   * en Itinerarios, y ya se habian separado. Lo de abajo es lo propio de
   * esta tabla, donde cada fila es un activo con su ultimo estado.
   */
  ...DEVICE_TELEMETRY_COLUMNS,

  // 120 px: «Nunca reportó» entra entero (29-12-2026).
  { key: "estado", label: "Estado", width: "120px", locked: true },
  // Activo y Direccion se quedan con el espacio que sobra (29-12-2026).
  { key: "vehiculo", label: "Activo", width: "160px", locked: true, grow: true, minWidth: "160px" },
  { key: "velocidad", label: "Vel.", width: "82px", align: "right" },
  { key: "lastPosition", label: "Direccion", width: "240px", grow: true, minWidth: "180px" },
  { key: "datosUlt", label: "Ult. reporte", width: "205px" },
  { key: "canSummary", label: "Resumen CAN", width: "175px", defaultVisible: false },
  { key: "coordinates", label: "Coord.", width: "145px", defaultVisible: false },
  { key: "gpsFix", label: "Fix GPS", width: "90px", defaultVisible: false },
  {
    key: "trackerModelLabel",
    label: "Modelo GPS",
    width: "135px",
    defaultVisible: false,
  },
  { key: "imei", label: "IMEI", width: "140px", defaultVisible: false },
  { key: "protocol", label: "Protocolo", width: "90px", defaultVisible: false },
  { key: "fechaIngreso", label: "Ingreso", width: "105px", defaultVisible: false },
]

export const normalizeText = (value) => {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
}

const getNestedValue = (row, path) => {
  return path.split(".").reduce((value, key) => value?.[key], row)
}

const getFirstDefined = (...values) => {
  return values.find((value) => value !== null && value !== undefined && value !== "")
}

const parseTelemetryNumber = (value, fallback = null) => {
  if (Number.isFinite(Number(value))) return Number(value)

  const match = String(value ?? "").match(/-?\d[\d.,]*/)

  if (!match) return fallback

  const rawNumber = match[0]
  const hasComma = rawNumber.includes(",")
  const hasDot = rawNumber.includes(".")
  const normalizedNumber =
    hasComma && hasDot
      ? rawNumber.replace(/\./g, "").replace(",", ".")
      : hasComma
        ? rawNumber.replace(",", ".")
        : hasDot && (rawNumber.split(".").length > 2 || rawNumber.split(".").at(-1)?.length === 3)
          ? rawNumber.replace(/\./g, "")
          : rawNumber
  const parsedValue = Number(normalizedNumber)

  return Number.isFinite(parsedValue) ? parsedValue : fallback
}

const formatTelemetryPercent = (value) => {
  const numberValue = parseTelemetryNumber(value)

  if (numberValue === null) return "-"

  return `${Math.round(numberValue)}%`
}

const formatTelemetryKilometers = (value) => {
  const numberValue = parseTelemetryNumber(value)

  if (numberValue === null) return "-"

  return `${Number(numberValue.toFixed(1)).toLocaleString("es-CL")} km`
}

const formatTelemetryHours = (value) => {
  const numberValue = parseTelemetryNumber(value)

  if (numberValue === null) return "-"

  return `${Number(numberValue.toFixed(1)).toLocaleString("es-CL")} h`
}

const formatTelemetryLiters = (value) => {
  const numberValue = parseTelemetryNumber(value)

  if (numberValue === null) return "-"

  return `${Number(numberValue.toFixed(1)).toLocaleString("es-CL")} L`
}

const formatTelemetryLitersPerHour = (value) => {
  const numberValue = parseTelemetryNumber(value)

  if (numberValue === null) return "-"

  return `${Number(numberValue.toFixed(1)).toLocaleString("es-CL")} L/h`
}

const formatTelemetryPsi = (value) => {
  const numberValue = parseTelemetryNumber(value)

  if (numberValue === null) return "-"

  return `${Math.round(numberValue)} psi`
}

const ACTIVE_STATE_VALUES = new Set([
  "1",
  "true",
  "on",
  "si",
  "yes",
  "active",
  "activo",
  "activa",
  "encendido",
  "encendida",
])

const INACTIVE_STATE_VALUES = new Set([
  "0",
  "false",
  "off",
  "no",
  "inactive",
  "inactivo",
  "inactiva",
  "apagado",
  "apagada",
])

const normalizeTelemetryStateText = (value) => {
  return normalizeText(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
}

const formatTelemetryState = (
  value,
  { activeLabel = "Activa", inactiveLabel = "Inactiva" } = {},
) => {
  const resolvedValue = getFirstDefined(value)

  if (resolvedValue === undefined) return "-"
  if (typeof resolvedValue === "boolean") return resolvedValue ? activeLabel : inactiveLabel

  const numberValue = Number(resolvedValue)

  if (Number.isFinite(numberValue)) return numberValue > 0 ? activeLabel : inactiveLabel

  const normalizedValue = normalizeTelemetryStateText(resolvedValue)

  if (ACTIVE_STATE_VALUES.has(normalizedValue)) return activeLabel
  if (INACTIVE_STATE_VALUES.has(normalizedValue)) return inactiveLabel

  return String(resolvedValue)
}

const formatCoordinates = (activo) => {
  const lat = parseTelemetryNumber(getFirstDefined(activo.lat, activo.latitude, activo.latitud))
  const lng = parseTelemetryNumber(
    getFirstDefined(activo.lng, activo.lon, activo.longitude, activo.longitud),
  )

  if (lat === null || lng === null) return "-"

  return `${lat.toFixed(5)}, ${lng.toFixed(5)}`
}

const formatCoordinateValue = (value) => {
  const coordinate = parseTelemetryNumber(value)

  if (coordinate === null) return "-"

  return coordinate.toFixed(6)
}

const formatLastPosition = (activo) => {
  return (
    getFirstDefined(
      activo.resolvedAddress,
      activo.address,
      activo.direccion,
      activo.lastPosition,
      activo.ultimaPosicion,
      activo.location,
    ) || "-"
  )
}

const formatCanSummary = (activo) => {
  if (activo.canSummary) return String(activo.canSummary)

  const rpm = parseTelemetryNumber(activo.canRpm)
  const temp = parseTelemetryNumber(activo.canEngineTemp)
  const load = parseTelemetryNumber(activo.canEngineLoad)

  if (rpm === null && temp === null && load === null) return activo.canStatus || "-"

  return `RPM ${rpm === null ? "-" : Math.round(rpm).toLocaleString("es-CL")} / ${
    temp === null ? "-" : `${Math.round(temp)} C`
  } / ${load === null ? "-" : `${Math.round(load)}%`}`
}

export const getCellValue = (activo, column) => {
  if (typeof column.formatter === "function") {
    return column.formatter(activo)
  }

  if (column.key === "ignition") {
    /*
     * Decia "true" y "false", que es el valor crudo del protocolo y no
     * una palabra. Lo lee gente que mira una flota, no el que escribio el
     * parser.
     */
    return formatTelemetryState(
      getFirstDefined(activo.ignition, activo.ignicion, activo.contacto, activo.ignitionStatus),
      {
        activeLabel: "Encendido",
        inactiveLabel: "Apagado",
      },
    )
  }

  if (column.key === "digitalInput1") {
    return formatTelemetryState(getFirstDefined(activo.digitalInput1, activo.input1, activo.di1))
  }

  if (column.key === "digitalInput2") {
    return formatTelemetryState(getFirstDefined(activo.digitalInput2, activo.input2, activo.di2))
  }

  if (column.key === "lat") {
    return formatCoordinateValue(getFirstDefined(activo.lat, activo.latitude, activo.latitud))
  }

  if (column.key === "lng") {
    return formatCoordinateValue(
      getFirstDefined(activo.lng, activo.lon, activo.longitude, activo.longitud),
    )
  }

  if (column.key === "lastPosition") return formatLastPosition(activo)

  if (column.key === "coordinates") return formatCoordinates(activo)

  if (column.key === "velocidad") {
    // Offline: la ultima velocidad no es la de ahora (utils/activos/velocidadVigente.js).
    if (estaOffline(activo)) return "—"
    const value = getFirstDefined(activo.velocidad, activo.velocidad_kmh, activo.speed)
    const numberValue = parseTelemetryNumber(value)

    if (numberValue === null) return value || "-"

    return `${Number(numberValue.toFixed(1)).toLocaleString("es-CL")} km/h`
  }

  if (column.key === "gpsSignal") {
    return formatTelemetryPercent(getFirstDefined(activo.gpsSignal, activo.gpsSignalLabel))
  }

  if (column.key === "gpsSatellites") {
    const value = parseTelemetryNumber(
      getFirstDefined(activo.gpsSatellites, activo.satellites, activo.satelites),
    )

    return value === null ? "-" : `${Math.round(value)} sat`
  }

  if (column.key === "combustible") {
    return formatTelemetryPercent(
      getFirstDefined(activo.fuelPercent, activo.combustibleNivel, activo.combustible),
    )
  }

  if (column.key === "canSummary") return formatCanSummary(activo)

  if (column.key === "canRpm") {
    const value = parseTelemetryNumber(getFirstDefined(activo.canRpm, activo.rpm))

    return value === null ? "-" : `${Math.round(value).toLocaleString("es-CL")} rpm`
  }

  if (column.key === "canEngineTemp") {
    const value = parseTelemetryNumber(
      getFirstDefined(activo.canEngineTemp, activo.temperaturaMotor),
    )

    return value === null ? "-" : `${Math.round(value)} C`
  }

  if (column.key === "canBatteryVoltage") {
    const value = parseTelemetryNumber(
      getFirstDefined(activo.canBatteryVoltage, activo.batteryVoltage, activo.voltajeBateria),
    )

    return value === null ? "-" : `${Number(value.toFixed(1)).toLocaleString("es-CL")} V`
  }

  if (column.key === "canEngineLoad") {
    return formatTelemetryPercent(getFirstDefined(activo.canEngineLoad, activo.engineLoad))
  }

  if (column.key === "canThrottle") {
    return formatTelemetryPercent(getFirstDefined(activo.canThrottle, activo.throttle))
  }

  if (column.key === "canFuelRate") {
    return formatTelemetryLitersPerHour(getFirstDefined(activo.canFuelRate, activo.fuelRate))
  }

  if (column.key === "canFuelUsed") {
    /*
     * Lo consumido en ESTE periodo, no el contador de fabrica.
     *
     * Mostraba 803,2 L en la primera fila y 861,8 en la ultima: el
     * acumulado historico del vehiculo, que no dice nada del viaje y
     * ademas repetia la columna cruda `can_fuel_consumed` de al lado.
     * `fuelUsedPeriodL` lo calcula el itinerario desde el primer punto.
     */
    if (Number.isFinite(activo.fuelUsedPeriodL)) {
      return formatTelemetryLiters(activo.fuelUsedPeriodL)
    }

    return formatTelemetryLiters(getFirstDefined(activo.canFuelUsed, activo.fuelUsed))
  }

  if (column.key === "canOilPressure") {
    return formatTelemetryPsi(getFirstDefined(activo.canOilPressure, activo.oilPressure))
  }

  if (column.key === "canAdBlueLevel") {
    return formatTelemetryPercent(getFirstDefined(activo.canAdBlueLevel, activo.adBlueLevel))
  }

  if (column.key === "canDtcCount") {
    const value = parseTelemetryNumber(activo.canDtcCount)

    return value === null ? "-" : `${Math.round(value)}`
  }

  if (column.key === "horometroDiario") {
    return formatTelemetryHours(getFirstDefined(activo.engineHoursDaily, activo.horometroDiario))
  }

  if (column.key === "horometroTotal") {
    return formatTelemetryHours(getFirstDefined(activo.engineHours, activo.horometroTotal))
  }

  if (column.key === "odometro") {
    return formatTelemetryKilometers(getFirstDefined(activo.odometer, activo.odometro))
  }

  const value = getNestedValue(activo, column.key)

  if (value === null || value === undefined || value === "") {
    return "-"
  }

  return String(value)
}
