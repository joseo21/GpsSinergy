/*
 * LO OPERACIONAL DE LA BUSQUEDA GLOBAL (28-12-2026, search-1): las OT de
 * Mantenciones y los conductores con su licencia, de la API y de la empresa
 * elegida. En el diseño de Sebastián salian del localStorage; aca cada lista
 * se pide solo si la persona tiene el permiso (maintenance-view, drivers-view)
 * y solo cuando la busqueda la necesita (2 letras o el tipo elegido).
 */
import { pedirAutenticado } from "../auth/apiAuthAdapter.js"

const ESTADOS_DE_OT = {
  programada: "Programada", "en-proceso": "En ejecución", "en-espera": "En espera",
  finalizada: "Finalizada", cancelada: "Anulada",
}
export const estadoDeOT = (estado) => ESTADOS_DE_OT[estado] || "Sin estado"

const lista = (x, clave) => (Array.isArray(x) ? x : Array.isArray(x?.[clave]) ? x[clave] : [])

export const traerDatosOperacionales = async ({ empresaId, puedeVerOT, puedeVerConductores }) => {
  const errores = []
  const consulta = `companyId=${encodeURIComponent(empresaId)}`
  const [ordenes, conductores] = await Promise.all([
    puedeVerOT ? pedirAutenticado(`/api/maintenance-work-orders?${consulta}`).catch(() => { errores.push("OT"); return [] }) : [],
    puedeVerConductores ? pedirAutenticado(`/api/conductores?${consulta}`).catch(() => { errores.push("licencias"); return [] }) : [],
  ])
  return { empresaId, ordenes: lista(ordenes, "items"), conductores: lista(conductores, "conductores"), errores }
}
