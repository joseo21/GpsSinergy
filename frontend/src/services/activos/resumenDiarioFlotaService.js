/*
 * El resumen del dia de Itinerarios: `/api/flota/resumen-diario`, una fila por
 * vehiculo y dia de `resumen_diario`. Los equipos viajan DESNUDOS (el
 * `device_id`), nunca `asset-N` ni el IMEI.
 */
import { idDeEquipo } from "../../utils/ids.js"
import { pedirAutenticado } from "../auth/apiAuthAdapter.js"
import { empresaActiva } from "../reports/empresaActiva.js"

export const traerResumenDeFlota = async ({ assets = [], desde, hasta } = {}) => {
  const equipos = assets.map(idDeEquipo).filter(Boolean)
  if (!equipos.length) return { dias: [] }
  const q = new URLSearchParams({ desde, hasta, equipos: equipos.join(",") })
  const empresa = empresaActiva()
  if (empresa) q.set("empresa", empresa)
  const r = await pedirAutenticado(`/api/flota/resumen-diario?${q}`)
  return { dias: Array.isArray(r?.dias) ? r.dias : [], calculadoAlVuelo: r?.calculadoAlVuelo || [] }
}
