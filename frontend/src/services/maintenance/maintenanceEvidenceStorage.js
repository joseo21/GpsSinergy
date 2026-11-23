/*
 * LAS EVIDENCIAS DE UNA OT, EN S3 (etapa 5, 23-11-2026). NUESTRO, con su
 * interfaz.
 *
 * Su modulo guardaba las fotos y documentos del cierre en el IndexedDB del
 * navegador: solo los veia quien cerraba. Ahora cada archivo se sube a la
 * API al elegirlo (queda «en espera»), se adjunta a la OT en la misma
 * transaccion que la cierra, y si se descarta se BORRA de S3 (decision del
 * usuario: borrado real). Se lee con un enlace firmado de 5 minutos.
 *
 *   saveMaintenanceEvidenceFile   sube el archivo; devuelve su storageId
 *   deleteMaintenanceEvidence     lo borra de S3 y de la base
 *   enlaceDeEvidencia             el enlace firmado para descargarlo
 *   putMaintenanceEvidence        su guardado de fondo: aca no hay
 *
 * El archivo viaja CRUDO (el cuerpo es el archivo), como las fotos de una
 * licencia, y el servidor decide el tipo por los primeros bytes.
 */
import { pedirAutenticado } from "../auth/apiAuthAdapter.js"
import { datosCargados } from "./estadoDeMantencionesApi.js"

export const saveMaintenanceEvidenceFile = async (file) => {
  const empresa = datosCargados().empresa
  const r = await pedirAutenticado(
    `/api/maintenance-evidence?companyId=${encodeURIComponent(empresa)}&nombre=${encodeURIComponent(file.name || "Archivo")}`,
    { method: "POST", body: file, headers: { "Content-Type": file.type || "application/octet-stream" } },
  )
  return { storageId: r.storageId, name: r.name, size: r.size, type: r.type }
}

export const deleteMaintenanceEvidence = (storageId) =>
  pedirAutenticado(`/api/maintenance-evidence/${encodeURIComponent(storageId)}`, { method: "DELETE" })

export const enlaceDeEvidencia = async (storageId) =>
  (await pedirAutenticado(`/api/maintenance-evidence/${encodeURIComponent(storageId)}/enlace`))?.url || ""

// Su almacenamiento de fondo copiaba los archivos al guardar el estado; con
// la API el archivo ya esta en S3 desde que se eligio.
export const putMaintenanceEvidence = async () => {}

// Su lectura devolvia el archivo; con S3 se descarga por el enlace firmado
// (`enlaceDeEvidencia`), que no pasa el archivo por la memoria del navegador.
export const getMaintenanceEvidence = async () => null
