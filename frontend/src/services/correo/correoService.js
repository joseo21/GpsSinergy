import { pedirAutenticado } from "../auth/apiAuthAdapter.js"

/**
 * El correo, contra `/api/correo`. HTTP y nada más, sin Vue y sin estado.
 *
 * LOS IDS VIAJAN DESNUDOS: los usuarios como su número (`dbId`) y los
 * vehículos de una programación como números separados por coma. Es la
 * regla de `utils/ids.js` --ningún id con prefijo en un query ni en un
 * cuerpo--, y el endpoint de candidatos compara números.
 */
const BASE = "/api/correo"

const conEmpresa = (ruta, empresaId) => {
  const e = String(empresaId || "").trim()
  return e ? `${ruta}${ruta.includes("?") ? "&" : "?"}companyId=${encodeURIComponent(e)}` : ruta
}

/** `objeto` es "regla" o "programacion". */
export const traerCandidatosDeCorreo = (objeto, empresaId, { id = "", equipos = [] } = {}) => {
  const q = new URLSearchParams({ objeto })
  if (id) q.set("id", String(id))
  if (equipos.length) q.set("equipos", equipos.join(","))

  return pedirAutenticado(conEmpresa(`${BASE}/candidatos?${q}`, empresaId))
}

export const traerCorreo = (objeto, id) =>
  pedirAutenticado(`${BASE}/${objeto}/${encodeURIComponent(id)}`)

export const guardarCorreo = (objeto, id, datos) =>
  pedirAutenticado(`${BASE}/${objeto}/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: JSON.stringify(datos),
  })

export const traerResumenDeCorreo = (empresaId) =>
  pedirAutenticado(conEmpresa(`${BASE}/resumen`, empresaId))

export const traerMisAvisos = () => pedirAutenticado(`${BASE}/mis-avisos`)

/** `suscripcionId` null es «todos los correos». */
export const cambiarMisAvisos = (suscripcionId, recibir) =>
  pedirAutenticado(`${BASE}/mis-avisos`, {
    method: "PUT",
    body: JSON.stringify({ suscripcionId, recibir }),
  })
