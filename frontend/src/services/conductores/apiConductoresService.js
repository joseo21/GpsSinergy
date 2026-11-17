import { pedirAutenticado } from "../auth/apiAuthAdapter.js"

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
