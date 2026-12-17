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
 * (`CAMPOS_EDITABLES` de `api/main.py`). La API guarda UN nombre (`nombre`):
 * el formulario tiene «Nombre interno» y «Nombre en pantalla», y se guarda
 * el que se cambió (si cambian los dos, el de pantalla, que es el que se ve).
 * Las fechas y las métricas iniciales no tienen dónde guardarse y el
 * formulario las muestra deshabilitadas con su motivo.
 */
const texto = (v) => String(v ?? "").trim()
const ids = (lista) => [...new Set((Array.isArray(lista) ? lista : []).map(String))].sort()
const numeroOVacio = (v) => (v === "" || v === null || v === undefined ? null : Number(v))

export const cuerpoDeEdicionDeActivo = (form = {}, original = {}) => {
  const cuerpo = {}
  const nombrePantalla = texto(form.displayName)
  const nombreInterno = texto(form.name)
  if (nombrePantalla && nombrePantalla !== texto(original.displayName)) cuerpo.vehiculo = nombrePantalla
  else if (nombreInterno && nombreInterno !== texto(original.name)) cuerpo.vehiculo = nombreInterno

  if (form.assetType && form.assetType !== original.assetType) {
    cuerpo.assetType = form.assetType
    if (form.mapIcon) cuerpo.mapIcon = form.mapIcon
  }
  if (texto(form.trackerModel) && form.trackerModel !== "-" && form.trackerModel !== original.trackerModel)
    cuerpo.modelo = form.trackerModel
  if (texto(form.imei) !== texto(original.imei)) cuerpo.imei = texto(form.imei)
  if (texto(form.description) !== texto(original.description)) cuerpo.notas = texto(form.description) || null
  if (texto(form.sucursalId) !== texto(original.sucursalId)) cuerpo.sucursalId = texto(form.sucursalId) || null
  for (const marca of ["noMideMotor", "ralentiOperativo"]) {
    if (Boolean(form[marca]) !== Boolean(original[marca])) cuerpo[marca] = Boolean(form[marca])
  }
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
  if (m.includes("capacidad") || m.includes("estanque")) return "capacidadEstanqueL"
  if (m.includes("nombre")) return "displayName"
  return ""
}
