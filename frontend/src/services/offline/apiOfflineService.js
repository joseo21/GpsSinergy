import { ref } from "vue"

import { pedirAutenticado } from "../auth/apiAuthAdapter.js"

/**
 * Equipos sin reporte reciente.
 *
 * El alcance lo resuelve la API con `activos_autorizados`, la misma
 * funcion que usa el WebSocket: el navegador no filtra nada ni puede
 * pedir de mas.
 */

const REFRESCO_MS = 60 * 1000

export const traerEquiposSinReporte = async (companyId) => {
  const query = companyId ? `?companyId=${encodeURIComponent(companyId)}` : ""

  return (await pedirAutenticado(`/api/offline${query}`)) || { equipos: [], resumen: {} }
}

/**
 * Los silencios TERMINADOS del periodo (`/api/offline/historial`). Salen
 * de la misma cuenta que la condicion «sin reportar» de las alertas, y
 * con el alcance del usuario. Si el periodo no entro entero en el
 * presupuesto de la API, `recorte` dice cuantos dias se miraron.
 */
export const traerHistorialSinReporte = async (companyId, dias = 30) => {
  const params = new URLSearchParams({ dias: String(dias) })
  if (companyId) params.set("companyId", companyId)

  return (await pedirAutenticado(`/api/offline/historial?${params}`)) || { episodios: [] }
}

/**
 * LO QUE SE REGISTRA DE UN EQUIPO SIN REPORTE (0065, 17-11-2026): las
 * consultas, las notas, las fallas y el contacto de la empresa. Cada
 * registro viaja con `canEdit`/`canDelete` que decide la API, y
 * `permisos.registrar` dice si se ofrece «Registrar consulta».
 */
export const traerRegistrosSinReporte = async (companyId) => {
  const query = companyId ? `?companyId=${encodeURIComponent(companyId)}` : ""

  return (
    (await pedirAutenticado(`/api/offline/registros${query}`)) || {
      permisos: {},
      contacto: {},
      consultas: [],
      notas: [],
    }
  )
}

const enviar = (ruta, metodo, cuerpo) =>
  pedirAutenticado(ruta, {
    method: metodo,
    ...(cuerpo ? { body: JSON.stringify(cuerpo) } : {}),
  })

// `equipo` es el id NUMERICO del dispositivo (`dbId`): un id prefijado no
// viaja en un cuerpo (ver utils/ids.js).
export const registrarConsultaSinReporte = (companyId, equipo, datos) =>
  enviar("/api/offline/consultas", "POST", { ...datos, companyId, equipo })
export const editarConsultaSinReporte = (id, datos) =>
  enviar(`/api/offline/consultas/${encodeURIComponent(id)}`, "PATCH", datos)
export const borrarConsultaSinReporte = (id) =>
  enviar(`/api/offline/consultas/${encodeURIComponent(id)}`, "DELETE")
export const registrarNotaSinReporte = (companyId, equipo, tipo, text) =>
  enviar("/api/offline/notas", "POST", { companyId, equipo, tipo, text })
export const editarNotaSinReporte = (id, text) =>
  enviar(`/api/offline/notas/${encodeURIComponent(id)}`, "PATCH", { text })
export const borrarNotaSinReporte = (id) =>
  enviar(`/api/offline/notas/${encodeURIComponent(id)}`, "DELETE")

export const traerResumenSinReporte = async (companyId) => {
  const sep = companyId ? `?companyId=${encodeURIComponent(companyId)}&` : "?"

  return (await pedirAutenticado(`/api/offline${sep}resumen=1`)) || {}
}

/**
 * El contador del menu, por empresa.
 *
 * Se pide el RESUMEN y no la lista: el menu necesita un numero, y traerse
 * la lista entera de cada empresa cada minuto para contarla seria pagar
 * la consulta completa por un entero.
 */
const contadores = ref({})
const timers = new Map()

export const contadorSinReporte = (companyId) => {
  const clave = String(companyId || "")

  const refrescar = async () => {
    try {
      const resumen = await traerResumenSinReporte(companyId)
      // LO QUE LISTA LA PANTALLA (11-12-2026): `sinReportar` es la misma
      // regla que «Equipos sin reportar» (`sin_reportar.sin_reportar_ahora`
      // en la API). `requiereRevision` contaba otra cosa --los cortes de
      // alimentacion desde 30 min, sin los que nunca reportaron hace menos
      // de 7 dias-- y el numero de la barra no coincidia con la lista.
      contadores.value = { ...contadores.value, [clave]: resumen?.sinReportar ?? resumen?.requiereRevision ?? 0 }
    } catch {
      // Un contador que no se pudo actualizar no tiene por que romper el
      // menu: se deja el ultimo valor conocido.
    }
  }

  if (!timers.has(clave)) {
    timers.set(clave, setInterval(refrescar, REFRESCO_MS))
    refrescar()
  }

  return contadores
}

export const detenerContadores = () => {
  timers.forEach((t) => clearInterval(t))
  timers.clear()
}
