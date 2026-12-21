/**
 * Viajes y detenciones, del SERVIDOR (30-10-2026).
 *
 * Hasta esa fecha las paradas las contaba el navegador (`buildStops`), y
 * el informe de viajes y detenciones las habria contado otra vez en el
 * servidor: dos definiciones que se separan solas. Ahora hay una sola,
 * `api/viajes.py`, y el itinerario la PIDE: `/api/viajes` pasa por la misma
 * puerta que el informe, asi que los dos dicen lo mismo del mismo vehiculo
 * y el mismo dia.
 *
 * Se pide UNA vez por busqueda y para todos los vehiculos elegidos, al
 * lado del historial: el itinerario no espera dos veces. Un dia de un
 * vehiculo que se esta moviendo son 24 a 42 ms en el servidor.
 *
 * Si el pedido falla, el itinerario NO calcula las paradas por su cuenta:
 * dice que no las pudo traer. Calcularlas aca seria volver a tener dos.
 */

import { diaDeChile } from "../../utils/diaDeChile.js"
import { avisarPedido } from "../../utils/red/pedidoCortado.js"
import { pedirAutenticado } from "../auth/apiAuthAdapter.js"
import { idDeEquipo } from "../../utils/ids.js"
import { empresaActiva } from "../reports/empresaActiva.js"

const SOLO_FECHA = /^\d{4}-\d{2}-\d{2}$/

/* La fecha de Chile que pide la API: «2026-10-30», no un instante. */
export const fechaLocal = (valor) => {
  if (!valor) return ""
  const texto = String(valor).trim()
  if (SOLO_FECHA.test(texto)) return texto
  const fecha = valor instanceof Date ? valor : new Date(texto)
  if (Number.isNaN(fecha.getTime())) return ""
  // El dia de CHILE del instante, no el del navegador (17-12-2026).
  return diaDeChile(fecha)
}

const cache = new Map()
const clave = (equipo, desde, hasta) => `${equipo}|${desde}|${hasta}`

/**
 * Trae los tramos de todos los vehiculos de una vez y los deja listos para
 * `obtenerViajes`. Se vuelve a pedir en cada busqueda: el dia de hoy cambia
 * minuto a minuto, y pedirlo cuesta milisegundos.
 */
export const precargarViajes = async ({ assets = [], desde, hasta }) => {
  const d1 = fechaLocal(desde)
  const d2 = fechaLocal(hasta || desde)
  const equipos = [...new Set(assets.map((a) => idDeEquipo(a)).filter(Boolean))]
  if (!d1 || !d2 || !equipos.length) return

  try {
    const q = new URLSearchParams({ desde: d1, hasta: d2, equipos: equipos.join(",") })
    // LA EMPRESA DE LA DIRECCION (10-12-2026): sin ella la API contesta la
    // PRIMERA empresa del usuario, y para quien tiene mas de una --la cuenta
    // de plataforma, el verificador-- volvia vacio: Movimiento, Detenido y
    // las detenciones del itinerario decian 0.
    const empresa = empresaActiva()
    if (empresa) q.set("empresa", empresa)
    const r = await pedirAutenticado(`/api/viajes?${q}`)
    for (const e of equipos) {
      cache.set(clave(e, d1, d2), {
        tramos: (r?.tramos || []).filter((t) => String(t.equipoId) === String(e)),
        resumen: (r?.resumen || []).filter((x) => String(x.equipoId) === String(e)),
        minDetencionS: r?.minDetencionS ?? null,
        corteM: r?.corteM ?? null,
      })
    }
  } catch (error) {
    avisarPedido("[viajes] no se pudieron traer:", error)
    for (const e of equipos) cache.set(clave(e, d1, d2), null)
  }
}

/** Lo precargado de un vehiculo, o `null` si no se pudo traer. */
export const obtenerViajes = (asset, desde, hasta) => {
  const e = idDeEquipo(asset)
  if (!e) return null
  return cache.get(clave(e, fechaLocal(desde), fechaLocal(hasta || desde))) ?? null
}

/** Para el informe de recorrido, que es de UN vehiculo y se arma solo. */
export const traerViajesDeActivo = async ({ asset, desde, hasta }) => {
  await precargarViajes({ assets: [asset], desde, hasta })
  return obtenerViajes(asset, desde, hasta)
}
