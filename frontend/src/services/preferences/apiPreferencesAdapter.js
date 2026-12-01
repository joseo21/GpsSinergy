/**
 * Como cada usuario acomoda su pantalla.
 *
 * Va contra la API y no contra localStorage: el mismo usuario entra
 * desde el escritorio y desde el celular y espera encontrar SU tablero,
 * y lo que vive en el navegador se pierde el dia que alguien limpia la
 * cache sin saber que estaba borrando su trabajo.
 *
 * Es del usuario, no de la empresa. El orden del catalogo de tipos es una
 * decision de la empresa y viaja por otro lado; esto es "yo miro primero
 * los costos", que no le sirve al de al lado.
 */

import { avisarPedido } from "../../utils/red/pedidoCortado.js"
import { ref } from "vue"

import { pedirAutenticado } from "../auth/apiAuthAdapter.js"

const preferencias = ref({})
let cargadas = null

export const cargarPreferencias = async () => {
  try {
    preferencias.value = (await pedirAutenticado("/api/me/preferences")) || {}
  } catch (e) {
    // Sin preferencias la pantalla sale como viene de fabrica, que es un
    // resultado perfectamente valido: no vale la pena romper por esto.
    avisarPedido("[preferencias] no se pudieron cargar:", e)
    preferencias.value = {}
  }

  return preferencias.value
}

export const asegurarPreferencias = () => {
  if (!cargadas) cargadas = cargarPreferencias()

  return cargadas
}

export const leerPreferencia = (clave, porDefecto = null) => {
  const valor = preferencias.value[clave]

  return valor === undefined || valor === null ? porDefecto : valor
}

export const guardarPreferencia = async (clave, valor) => {
  // Se guarda de una en el estado local: la pantalla tiene que responder
  // al instante, y si el servidor la rechaza quien llama decide que hacer.
  preferencias.value = { ...preferencias.value, [clave]: valor }

  await pedirAutenticado(`/api/me/preferences/${encodeURIComponent(clave)}`, {
    method: "PUT",
    body: JSON.stringify({ value: valor }),
  })

  return valor
}

export const olvidarPreferencia = async (clave) => {
  const resto = { ...preferencias.value }

  delete resto[clave]
  preferencias.value = resto

  await pedirAutenticado(`/api/me/preferences/${encodeURIComponent(clave)}`, {
    method: "DELETE",
  })
}

/** Solo para las pruebas: el cache de modulo sobrevive entre casos. */
export const resetPreferencesForTest = () => {
  preferencias.value = {}
  cargadas = null
}

export const usePreferences = () => ({
  preferencias,
  asegurar: asegurarPreferencias,
  leer: leerPreferencia,
  guardar: guardarPreferencia,
  olvidar: olvidarPreferencia,
})
