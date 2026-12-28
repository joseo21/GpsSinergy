/*
 * EL AVISO FLOTANTE (28-12-2026): uno solo para toda la plataforma, encima de
 * todo (capa `--capa-aviso`) y sin ocupar espacio en la pagina. Lo dibuja
 * `components/ui/AvisoFlotante.vue`, montado una vez en `App.vue`.
 *
 *   avisar(texto, { tipo, ms, prueba })
 *     tipo    "aviso" (ambar), "exito" (verde) o "error" (rojo)
 *     ms      cuanto queda a la vista; 0 = hasta que lo cierren
 *     prueba  el `data-prueba` del aviso, para las pruebas
 *
 * Lo usan: el aviso de una empresa sin acceso (antes una franja fija arriba de
 * cada pantalla) y la confirmacion de «vista guardada».
 */
import { shallowRef } from "vue"

export const avisoFlotante = shallowRef(null)
let temporizador = null

export const cerrarAviso = () => {
  clearTimeout(temporizador)
  avisoFlotante.value = null
}

export const avisar = (texto, { tipo = "aviso", ms = 8000, prueba = "aviso-flotante" } = {}) => {
  if (!texto) return
  clearTimeout(temporizador)
  avisoFlotante.value = { texto, tipo, prueba, id: Date.now() }
  if (ms) temporizador = setTimeout(cerrarAviso, ms)
}
