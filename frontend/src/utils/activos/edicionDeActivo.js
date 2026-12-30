import { getAssetTypeMapIcon } from "./assetTypeOptions.js"
/*
 * LO QUE «GUARDAR CAMBIOS» DE UN ACTIVO MANDA A LA API (17-12-2026).
 *
 * Hasta esa fecha el formulario pasaba por `buildActivoDataFromForm`, que
 * arma el activo para la PANTALLA, y eso se mandaba tal cual al PATCH:
 *
 *   el nombre       iba como `name`, que la API no conoce: no se guardaba
 *   el estanque, las marcas de medición y el modelo del GPS
 *                   no iban: esa función no los conoce
 *   la descripción  iba como `descripcion`; la API la guarda como `notas`
 *   y además        «-» en las fechas, horómetros y descripción vacíos
 *
 * Ahora va SOLO lo que cambió, con el nombre de campo de la API
 * (`CAMPOS_EDITABLES` de `api/main.py`). La API guarda UN nombre (`nombre`)
 * y desde el 29-12-2026 el formulario tiene un solo campo «Nombre», mas la
 * patente. Las fechas y métricas iniciales se sacaron del formulario.
 */
const texto = (v) => String(v ?? "").trim()
const ids = (lista) => [...new Set((Array.isArray(lista) ? lista : []).map(String))].sort()
const numeroOVacio = (v) => (v === "" || v === null || v === undefined ? null : Number(v))

export const cuerpoDeEdicionDeActivo = (form = {}, original = {}) => {
  const cuerpo = {}
  // UN SOLO «NOMBRE» (29-12-2026, decision de José): el formulario ya no tiene
  // «Nombre interno»; lo escrito en «Nombre» es el nombre del activo.
  const nombre = texto(form.displayName)
  if (nombre && nombre !== texto(original.displayName)) cuerpo.vehiculo = nombre
  // La patente (0075): en mayusculas y sin espacios de mas; vacia es null.
  const patente = texto(form.patente).replace(/\s+/g, " ").toUpperCase()
  if (patente !== texto(original.patente).replace(/\s+/g, " ").toUpperCase()) cuerpo.patente = patente || null

  if (form.assetType && form.assetType !== original.assetType) {
    cuerpo.assetType = form.assetType
    if (form.mapIcon) cuerpo.mapIcon = form.mapIcon
  }
  // ICONO Y COLOR PROPIOS (30-12-2026, funcion a864202d). Vacio = el del tipo.
  if (texto(form.iconoPropio) !== texto(original.iconoPropio)) cuerpo.mapIcon = texto(form.iconoPropio) || getAssetTypeMapIcon(form.assetType || original.assetType)
  if (texto(form.colorIcono).toLowerCase() !== texto(original.colorIcono).toLowerCase()) cuerpo.colorIcono = texto(form.colorIcono).toLowerCase() || null
  if (texto(form.trackerModel) && form.trackerModel !== "-" && form.trackerModel !== original.trackerModel)
    cuerpo.modelo = form.trackerModel
  if (texto(form.imei) !== texto(original.imei)) cuerpo.imei = texto(form.imei)
  if (texto(form.description) !== texto(original.description)) cuerpo.notas = texto(form.description) || null
  if (texto(form.sucursalId) !== texto(original.sucursalId)) cuerpo.sucursalId = texto(form.sucursalId) || null
  for (const marca of ["noMideMotor", "ralentiOperativo"]) {
    if (Boolean(form[marca]) !== Boolean(original[marca])) cuerpo[marca] = Boolean(form[marca])
  }
  // Si tiene CAN (0076). La lectura al instalar no viaja: no se edita.
  if (typeof form.tieneCan === "boolean" && form.tieneCan !== original.tieneCan) cuerpo.tieneCan = form.tieneCan
  if (numeroOVacio(form.capacidadEstanqueL) !== numeroOVacio(original.capacidadEstanqueL))
    cuerpo.capacidadEstanqueL = numeroOVacio(form.capacidadEstanqueL)
  if (JSON.stringify(ids(form.assetTagIds)) !== JSON.stringify(ids(original.assetTagIds)))
    cuerpo.assetTagIds = ids(form.assetTagIds)
  return cuerpo
}

/*
 * EN QUÉ CAMPO VA UN ERROR DE LA API, para mostrarlo al lado y abrir su paso.
 * Lo que no se reconoce va solo en el aviso de arriba.
 */
export const campoDelError = (mensaje = "") => {
  const m = String(mensaje).toLowerCase()
  if (m.includes("imei")) return "imei"
  if (m.includes("patente")) return "patente"
  if (m.includes("odómetro al instalar") || m.includes("odometro al instalar")) return "odometroInicial"
  if (m.includes("capacidad") || m.includes("estanque")) return "capacidadEstanqueL"
  if (m.includes("nombre")) return "displayName"
  return ""
}
