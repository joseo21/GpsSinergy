/*
 * EL CALENDARIO, UNO SOLO PARA TODA LA PLATAFORMA (17-12-2026). Cada
 * `CampoFecha` lo pide con su ancla y su valor; lo dibuja
 * `CalendarioFlotante.vue`, montado una vez en `App.vue`. Asi el campo sigue
 * siendo UN `<input>` --con las clases y el CSS de cada pantalla intactos-- y
 * el calendario va a la capa superior del navegador, encima de los dialogos.
 */
import { shallowRef } from "vue"

export const calendarioAbierto = shallowRef(null)

export const abrirCalendario = ({ ancla, valor = "", min = "", max = "", elegir }) => {
  calendarioAbierto.value = { ancla, valor, min, max, elegir }
}
export const cerrarCalendario = () => { calendarioAbierto.value = null }
