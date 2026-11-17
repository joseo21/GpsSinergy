/*
 * LOS ARCHIVOS DE UNA LICENCIA, CON LA INTERFAZ DEL DISEÑO (17-11-2026).
 *
 * En el repo de Sebastián este archivo guardaba fotos y comprobantes en
 * IndexedDB del navegador. Aca viven en la API (migracion 0066), y como un
 * archivo solo se puede subir a una licencia que ya existe, el flujo de su
 * pantalla --primero «guardar» los archivos, despues guardar el conductor--
 * se respeta asi:
 *
 *   saveMaintenanceEvidenceFile   deja el archivo PENDIENTE en memoria y
 *                                 devuelve su ficha (`pendiente-…`)
 *   driverLicenseStore.save       lo sube a la licencia que corresponde
 *   getMaintenanceEvidence        un pendiente sale de memoria; uno guardado
 *                                 (`api-<id>`), de la API
 *   deleteMaintenanceEvidence     suelta un pendiente (su pantalla lo llama
 *                                 si el guardado falla); uno guardado no se
 *                                 toca desde aca
 */
import { traerArchivoDeLicencia } from "../conductores/apiConductoresService.js"

const pendientes = new Map()
// Un contador y no `crypto.randomUUID`: el id es local y efimero, y
// `randomUUID` solo existe en contexto seguro (https).
let siguiente = 0

export const archivoPendiente = (storageId) => pendientes.get(String(storageId)) || null

export const idDeArchivoGuardado = (storageId) => {
  const m = String(storageId || "").match(/^api-(\d+)$/)
  return m ? Number(m[1]) : null
}

export const saveMaintenanceEvidenceFile = async (file) => {
  siguiente += 1
  const storageId = `pendiente-${Date.now()}-${siguiente}`
  pendientes.set(storageId, file)
  return { storageId, name: file.name, type: file.type, size: file.size }
}

export const getMaintenanceEvidence = async (storageId) => {
  const pendiente = archivoPendiente(storageId)
  if (pendiente) return pendiente
  const id = idDeArchivoGuardado(storageId)
  return id ? traerArchivoDeLicencia(id) : null
}

export const deleteMaintenanceEvidence = async (storageId) => {
  pendientes.delete(String(storageId))
}

export const putMaintenanceEvidence = async () => {
  throw new Error("Los archivos se guardan con el conductor.")
}
