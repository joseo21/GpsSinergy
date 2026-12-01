/**
 * Espacios de trabajo contra la API.
 *
 * Antes vivian en localStorage y eso tenia dos costos: el espacio no
 * seguia al usuario a otra maquina, y "compartir" era codigo muerto --
 * el espacio compartido se quedaba en el navegador del dueno y el otro
 * no lo veia nunca.
 *
 * El id del espacio activo NO es parte del espacio: es una preferencia
 * de pantalla del usuario, asi que viaja por `user_preferences`.
 */

import { avisarPedido } from "../../utils/red/pedidoCortado.js"
import { ref } from "vue"

import { pedirAutenticado } from "../auth/apiAuthAdapter.js"

export const ACTIVE_WORKSPACE_PREFERENCE = "espacios.activo"

const workspaces = ref([])
const cargando = ref(false)
const error = ref(null)

let cargados = null

export const recargarEspacios = async () => {
  cargando.value = true

  try {
    workspaces.value = (await pedirAutenticado("/api/workspaces")) || []
    error.value = null
  } catch (e) {
    error.value = e.message
    avisarPedido("[espacios] no se pudieron cargar:", e)
  } finally {
    cargando.value = false
  }

  return workspaces.value
}

export const asegurarEspacios = () => {
  if (!cargados) cargados = recargarEspacios()

  return cargados
}

const conRecarga = async (peticion) => {
  const resultado = await peticion

  await recargarEspacios()

  return resultado
}

export const crearEspacio = (datos) => {
  return conRecarga(
    pedirAutenticado("/api/workspaces", { method: "POST", body: JSON.stringify(datos) }),
  )
}

export const actualizarEspacio = (id, cambios) => {
  return conRecarga(
    pedirAutenticado(`/api/workspaces/${id}`, {
      method: "PATCH",
      body: JSON.stringify(cambios),
    }),
  )
}

export const borrarEspacio = (id) => {
  return conRecarga(pedirAutenticado(`/api/workspaces/${id}`, { method: "DELETE" }))
}

export const useWorkspacesService = () => ({ workspaces, cargando, error })

/** Solo para las pruebas: el cache de modulo sobrevive entre casos. */
export const resetWorkspacesServiceForTest = () => {
  workspaces.value = []
  cargados = null
  error.value = null
}
