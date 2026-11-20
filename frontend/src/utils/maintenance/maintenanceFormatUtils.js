const numberFormatter = new Intl.NumberFormat("es-CL")
const decimalFormatter = new Intl.NumberFormat("es-CL", { maximumFractionDigits: 1 })
const shortDateFormatter = new Intl.DateTimeFormat("es-CL", { dateStyle: "short" })

export const normalizeText = (value) => {
  return String(value || "")
    .trim()
    .toLowerCase()
}

export const parseNumber = (value) => {
  const normalizedValue = String(value ?? "")
    .replace(/[^\d.,-]/g, "")
    .replace(/\./g, "")
  const number = Number(normalizedValue.replace(",", "."))

  return Number.isFinite(number) ? number : 0
}

export const formatNumber = (value) => {
  return numberFormatter.format(Math.round(Number(value) || 0))
}

export const formatDecimalNumber = (value) => decimalFormatter.format(value)

export const formatCurrency = (value) => {
  return `$ ${formatNumber(value)}`
}

export const getDateInputDaysAgo = (days) => {
  const date = new Date()

  date.setDate(date.getDate() - days)

  return date.toISOString().split("T")[0]
}

export const formatDateLabel = (value) => {
  const date = new Date(value)

  if (Number.isNaN(date.getTime())) return value || "-"

  return shortDateFormatter.format(date)
}

export const addDays = (value, days) => {
  const date = new Date(value)

  if (Number.isNaN(date.getTime())) return null

  date.setDate(date.getDate() + Number(days || 0))

  return date
}

/*
 * EL NOMBRE DEL VEHICULO ES EL DE FLOTA (20-11-2026, pedido del usuario).
 *
 * Sus pantallas usan `plate` como TITULO del vehiculo y `assetName` debajo.
 * En esta flota casi ningun vehiculo tiene patente cargada (al 15-10-2026,
 * ninguno de 103), asi que el titulo decia «Sin patente» en todos. Ahora el
 * titulo es lo que muestra la columna «Activo» de Flota (`vehiculo`: el
 * nombre del equipo, o su IMEI) y debajo va la patente SOLO si existe.
 */
export const getAssetName = (asset = {}) => {
  return String(asset.patente || asset.patent || "").trim()
}

export const getAssetPlate = (asset = {}) => {
  return asset.vehiculo || asset.nombrePantalla || asset.name || asset.imei || String(asset.id ?? "")
}

export const getInitials = (value = "") => {
  return String(value || "MT")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase()
}

export const getReadingUnit = (source) => {
  if (source === "Horometro") return "hrs"
  if (source === "Fecha/Hora") return "dias"

  return "km"
}

export const formatMaintenanceIntervalLabel = (source, value) => {
  const unit = getReadingUnit(source)


  return `${formatNumber(parseNumber(value))} ${unit}`
}
