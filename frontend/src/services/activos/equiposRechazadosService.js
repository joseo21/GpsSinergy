/**
 * Los equipos que intentan conectarse y no estan dados de alta.
 *
 * El rechazo del ingestor ya funcionaba y es correcto: un IMEI que no esta
 * en `devices` se rechaza y el equipo guarda su dato. Lo que faltaba era
 * VERLO. Hasta el 02-10-2026 solo se notaba leyendo el log de un contenedor
 * por SSH, y asi un equipo estuvo golpeando 42.031 veces en 24 h --27 por
 * minuto, dia y noche-- sin que nadie se enterara.
 */

import { pedirAutenticado } from "../auth/apiAuthAdapter.js"

export const traerEquiposRechazados = async ({ todos = false } = {}) => {
  const query = todos ? "?todos=true" : ""
  const r = await pedirAutenticado(`/api/admin/equipos-rechazados${query}`)

  return Array.isArray(r?.equipos) ? r.equipos : []
}

/**
 * Saca un IMEI de la vista, o lo vuelve a traer.
 *
 * No lo borra: si sigue intentando, a los 30 dias reaparece solo. Un
 * "ignorar para siempre" esconderia el equipo que alguien instala de verdad
 * meses despues de haber descartado al del vecino.
 */
export const ignorarEquipoRechazado = async (imei, { deshacer = false } = {}) => {
  return pedirAutenticado(
    `/api/admin/equipos-rechazados/${encodeURIComponent(imei)}/ignorar${deshacer ? "?deshacer=true" : ""}`,
    { method: "POST" },
  )
}
