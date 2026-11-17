import { normalizeReportId } from "./assetReportColumnUtils.js"

export const normalizeReportText = (value) => {
  return String(value || "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
}

export const getAssetLabel = (asset) => {
  return (
    asset?.nombrePantalla ||
    asset?.vehiculo ||
    asset?.name ||
    asset?.patente ||
    asset?.patent ||
    `Activo ${asset?.id || ""}`
  )
}

export const getAssetSearchText = (asset, companyName) => {
  return normalizeReportText(
    [
      getAssetLabel(asset),
      asset?.patente,
      asset?.patent,
      asset?.imei,
      asset?.conductor,
      asset?.estado,
      companyName,
    ]
      .filter(Boolean)
      .join(" "),
  )
}

export const getAssetHistoryId = (asset) => {
  return normalizeReportId(
    asset.id || asset.activoId || asset.deviceId || asset.patente || asset.patent,
  )
}

/*
 * La clave que identifica la LECTURA de la que sale una fila.
 *
 * Vivia en `assetReportRuleUtils.js`, que se fue con el motor de reglas
 * del navegador el 21-10-2026. No es logica de reglas: es la identidad
 * de un punto del historial, y la usan el armado de filas y la
 * deduplicacion.
 */
export const getReportEventSourceKey = (report = {}) => {
  return [
    report.id,
    report.assetId,
    report.timestamp,
    report.lat,
    report.lng,
    report.speed,
    report.velocidad_kmh,
  ]
    .map((value) => String(value ?? ""))
    .join("|")
}
