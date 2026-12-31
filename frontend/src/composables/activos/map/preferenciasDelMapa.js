/*
 * LO QUE CADA PERSONA QUIERE VER EN EL MAPA (30-12-2026, funciones 0c91ea38 /
 * f8d7fb43 «que las alertas aparezcan si el usuario lo requiere, y que no
 * moleste» y 1d684524 «etiqueta con patente»). Dos interruptores en la columna
 * de herramientas del mapa, ENCENDIDOS por defecto (asi nadie ve un cambio que
 * no pidio), guardados en la cuenta (`user_preferences`).
 */
import { ref } from "vue"

import { asegurarPreferencias, guardarPreferencia, leerPreferencia } from "../../../services/preferences/apiPreferencesAdapter.js"
import { versionDeIconos } from "./assetMarkers/iconosPintados.js"
import { PREFERENCIA_POR_DEFECTO, preferenciaValida } from "../../../utils/activos/etiquetasDelMapa.js"

export const mostrarAlertasEnMapa = ref(true)
export const mostrarPatentesEnMapa = ref(true)
/*
 * LAS ETIQUETAS (30-12-2026, funcion 23cb9fbb): reemplazan a la patente dentro
 * del icono --la etiqueta ya puede mostrar la patente--. Quien habia apagado
 * «Patentes» empieza con las etiquetas apagadas.
 */
export const etiquetasDelMapa = ref({ ...PREFERENCIA_POR_DEFECTO })

let cargado = false
export const cargarPreferenciasDelMapa = async () => {
  if (cargado) return
  cargado = true
  try {
    await asegurarPreferencias()
    mostrarAlertasEnMapa.value = leerPreferencia("mapa-alertas", true) !== false
    mostrarPatentesEnMapa.value = leerPreferencia("mapa-patentes", true) !== false
    const guardadas = leerPreferencia("mapa-etiquetas", null)
    etiquetasDelMapa.value = preferenciaValida(guardadas && typeof guardadas === "object" ? guardadas : { mostrar: mostrarPatentesEnMapa.value })
    versionDeIconos.value += 1
  } catch {
    // Sin preferencias, todo encendido: como siempre.
  }
}

const guardar = (clave, valor) => guardarPreferencia(clave, valor).catch(() => {})

export const alternarAlertasEnMapa = () => {
  mostrarAlertasEnMapa.value = !mostrarAlertasEnMapa.value
  guardar("mapa-alertas", mostrarAlertasEnMapa.value)
}

export const alternarPatentesEnMapa = () => {
  mostrarPatentesEnMapa.value = !mostrarPatentesEnMapa.value
  versionDeIconos.value += 1
  guardar("mapa-patentes", mostrarPatentesEnMapa.value)
}

export const cambiarEtiquetasDelMapa = (parcial) => {
  etiquetasDelMapa.value = preferenciaValida({ ...etiquetasDelMapa.value, ...parcial })
  guardar("mapa-etiquetas", etiquetasDelMapa.value)
}
