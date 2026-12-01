import { avisarPedido } from "../../utils/red/pedidoCortado.js"
import { ref } from "vue"

import { pedirAutenticado } from "../auth/apiAuthAdapter.js"

/**
 * Que se puede acotar y en que modulo va.
 *
 * Viene del servidor y no escrito a mano en el frontend a proposito:
 * `scopable_objects` es una tabla, asi que sumar "grupos de geocerca" o
 * "etiquetas" al selector es una fila, no un despliegue del frontend.
 *
 * `enforcedByServer` distingue dos cosas que conviene no mezclar:
 * geocercas son filas de la base y el servidor filtra la lista y rechaza
 * editar lo que no corresponde; las plantillas de fabrica viven en el
 * catalogo del frontend, asi que acotarlas decide QUE SE LE OFRECE, no a
 * que datos llega. La UI lo dice con esas palabras.
 */

const scopableObjects = ref([])
const error = ref(null)

let cargaInicial = null

export const recargarObjetosAcotables = async () => {
  error.value = null

  try {
    scopableObjects.value = (await pedirAutenticado("/api/scopable-objects")) || []
  } catch (e) {
    error.value = e.message
    avisarPedido("[alcance] no se pudo cargar que es acotable:", e)
  }

  return scopableObjects.value
}

export const asegurarObjetosAcotables = () => {
  if (!cargaInicial) cargaInicial = recargarObjetosAcotables()

  return cargaInicial
}

export const createApiScopableObjectsAdapter = () => {
  return {
    scopableObjects,
    error,
    recargar: recargarObjetosAcotables,
  }
}
