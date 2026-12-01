/**
 * Rutas esperadas contra la API.
 *
 * Antes vivian en `localStorage` bajo `activos.planned-routes.v1`, que
 * para una preferencia de pantalla estaria bien pero para esto no: una
 * ruta esperada es el plan de reparto. Lo arma una persona y lo consulta
 * otra, y en el navegador la segunda no lo veia nunca.
 *
 * Son de la EMPRESA, no del usuario: quien tiene acceso a la empresa las
 * ve y las edita, como las geocercas.
 */

import { avisarPedido } from "../../utils/red/pedidoCortado.js"
import { ref, shallowRef } from "vue"

import { pedirAutenticado } from "../auth/apiAuthAdapter.js"
import { readJsonStorage, writeJsonStorage } from "../storage/browserStorage.js"

export const ROUTE_PLAN_STORAGE_KEY = "activos.planned-routes.v1"
const MIGRATED_STORAGE_KEY = "activos.planned-routes.migradas"

const plannedRoutes = shallowRef([])
const cargando = ref(false)
const error = ref(null)

let cargadas = null

const ruta = (companyId) => {
  const empresa = String(companyId || "").trim()

  return empresa
    ? `/api/planned-routes?companyId=${encodeURIComponent(empresa)}`
    : "/api/planned-routes"
}

export const recargarRutasPlanificadas = async (companyId = "") => {
  cargando.value = true

  try {
    plannedRoutes.value = (await pedirAutenticado(ruta(companyId))) || []
    error.value = null
  } catch (e) {
    error.value = e.message
    avisarPedido("[rutas esperadas] no se pudieron cargar:", e)
  } finally {
    cargando.value = false
  }

  return plannedRoutes.value
}

export const asegurarRutasPlanificadas = (companyId = "") => {
  if (!cargadas) cargadas = recargarRutasPlanificadas(companyId)

  return cargadas
}

export const guardarRutaPlanificada = async (route, companyId = "") => {
  const guardada = await pedirAutenticado(`/api/planned-routes/${encodeURIComponent(route.id)}`, {
    method: "PUT",
    body: JSON.stringify({ ...route, companyId: route.companyId || companyId }),
  })

  await recargarRutasPlanificadas(companyId)

  return guardada
}

export const borrarRutaPlanificada = async (routeId, companyId = "") => {
  await pedirAutenticado(
    `/api/planned-routes/${encodeURIComponent(routeId)}${
      companyId ? `?companyId=${encodeURIComponent(companyId)}` : ""
    }`,
    { method: "DELETE" },
  )

  await recargarRutasPlanificadas(companyId)
}

/**
 * Sube una sola vez lo que quedo en el navegador.
 *
 * Se marca como migrado aunque alguna ruta falle: reintentar en cada
 * carga significaria pelearse para siempre con la que no entra, y las
 * que si subieron ya estan. Lo que no se pudo subir queda en el
 * navegador, que es de donde salio.
 */
export const migrarRutasDelNavegador = async (companyId = "") => {
  if (readJsonStorage(MIGRATED_STORAGE_KEY, false)) return []

  const guardadas = readJsonStorage(ROUTE_PLAN_STORAGE_KEY, [])
  const pendientes = Array.isArray(guardadas) ? guardadas : []

  if (!pendientes.length) {
    writeJsonStorage(MIGRATED_STORAGE_KEY, true)

    return []
  }

  const subidas = []

  for (const rutaLocal of pendientes) {
    try {
      subidas.push(
        await pedirAutenticado(`/api/planned-routes/${encodeURIComponent(rutaLocal.id)}`, {
          method: "PUT",
          body: JSON.stringify({ ...rutaLocal, companyId: rutaLocal.companyId || companyId }),
        }),
      )
    } catch (e) {
      avisarPedido(`[rutas esperadas] no se pudo subir «${rutaLocal.name}»:`, e)
    }
  }

  writeJsonStorage(MIGRATED_STORAGE_KEY, true)
  await recargarRutasPlanificadas(companyId)

  return subidas
}

export const usePlannedRoutesService = () => ({ plannedRoutes, cargando, error })

/** Solo para las pruebas: el cache de modulo sobrevive entre casos. */
export const resetPlannedRoutesServiceForTest = () => {
  plannedRoutes.value = []
  cargadas = null
  error.value = null
}
