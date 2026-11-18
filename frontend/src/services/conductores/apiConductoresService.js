import { pedirArchivoAutenticado, pedirAutenticado } from "../auth/apiAuthAdapter.js"

/**
 * CONDUCTORES (paquete 8, 12-11-2026). Las escrituras DEVUELVEN el
 * conductor como quedo en la base --con su estado de licencia calculado
 * por la API-- y tiran el error tal cual: el editor espera la respuesta y,
 * si la API rechaza, se queda abierto con el motivo.
 */
export const traerConductores = async (companyId) => {
  const query = companyId ? `?companyId=${encodeURIComponent(companyId)}` : ""
  return (await pedirAutenticado(`/api/conductores${query}`)) || { conductores: [] }
}

export const crearConductor = (cuerpo) =>
  pedirAutenticado("/api/conductores", { method: "POST", body: JSON.stringify(cuerpo) })

export const editarConductor = (id, cambios) =>
  pedirAutenticado(`/api/conductores/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(cambios),
  })

export const renovarLicencia = (id, licencia) =>
  pedirAutenticado(`/api/conductores/${encodeURIComponent(id)}/renovaciones`, {
    method: "POST",
    body: JSON.stringify(licencia),
  })

/*
 * FOTOS, COMPROBANTES Y CORRECCIONES (0066, 17-11-2026). El archivo viaja
 * CRUDO --el cuerpo es el archivo-- y el servidor decide su tipo por los
 * primeros bytes. Los ids de la ruta son numeros desnudos.
 */
export const subirArchivoDeLicencia = (conductorId, licenciaId, tipo, archivo) =>
  pedirAutenticado(
    `/api/conductores/${encodeURIComponent(conductorId)}/licencias/${encodeURIComponent(licenciaId)}` +
      `/archivos?tipo=${encodeURIComponent(tipo)}&nombre=${encodeURIComponent(archivo.name || "Archivo")}`,
    { method: "POST", body: archivo, headers: { "Content-Type": archivo.type || "application/octet-stream" } },
  )

export const traerArchivoDeLicencia = (archivoId) =>
  pedirArchivoAutenticado(`/api/conductores/archivos/${encodeURIComponent(archivoId)}`)

export const borrarArchivoDeLicencia = (archivoId) =>
  pedirAutenticado(`/api/conductores/archivos/${encodeURIComponent(archivoId)}`, { method: "DELETE" })

export const corregirLicencia = (conductorId, correccion) =>
  pedirAutenticado(`/api/conductores/${encodeURIComponent(conductorId)}/correcciones`, {
    method: "POST",
    body: JSON.stringify(correccion),
  })

// Borra de verdad al conductor, sus licencias y archivos, y quita sus datos
// de la Auditoria. La API pide que se escriba su nombre.
export const eliminarConductorDefinitivamente = (conductorId, nombre) =>
  pedirAutenticado(`/api/conductores/${encodeURIComponent(conductorId)}/eliminacion`, {
    method: "POST",
    body: JSON.stringify({ nombre }),
  })
