/*
 * ICONOS Y COLORES PERSONALIZADOS (30-12-2026, funcion a864202d).
 *
 * Detras de un interruptor POR EMPRESA, apagado por defecto
 * (`GET /api/iconos-personalizados`). Apagado, el mapa dibuja como siempre:
 * el icono de su tipo y sin color, aunque el vehiculo tenga algo guardado.
 *
 * Encendido, cada vehiculo usa SU icono (`mapIcon`) y, si tiene `colorIcono`,
 * la carroceria pintada de ese color (`utils/activos/colorDeCarroceria.js`
 * sobre un canvas). El pintado es asincrono --hay que cargar el PNG--: hasta
 * que esta listo se dibuja el de siempre, y `version` sube cuando termina para
 * que el mapa vuelva a dibujar los marcadores.
 */
import { ref } from "vue"

import { pedirAutenticado } from "../../../../services/auth/apiAuthAdapter.js"
import { colorValido, pintarCarroceria } from "../../../../utils/activos/colorDeCarroceria.js"

export const iconosPersonalizados = ref(false)
export const versionDeIconos = ref(0)

const pintados = new Map()
let empresaDelInterruptor = ""

/** Lee el interruptor de la empresa (una vez por empresa). */
export const cargarInterruptorDeIconos = async (companyId) => {
  if (!companyId || companyId === empresaDelInterruptor) return iconosPersonalizados.value
  empresaDelInterruptor = companyId
  try {
    const r = await pedirAutenticado(`/api/iconos-personalizados?companyId=${encodeURIComponent(companyId)}`)
    iconosPersonalizados.value = Boolean(r?.activo)
  } catch {
    iconosPersonalizados.value = false
  }
  versionDeIconos.value += 1
  return iconosPersonalizados.value
}

/** Para Avanzado: despues de cambiarlo, que el mapa lo note sin recargar. */
export const fijarInterruptorDeIconos = (companyId, activo) => {
  empresaDelInterruptor = companyId
  iconosPersonalizados.value = Boolean(activo)
  versionDeIconos.value += 1
}

const pintar = (url, color) =>
  new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas")
        canvas.width = img.naturalWidth
        canvas.height = img.naturalHeight
        const ctx = canvas.getContext("2d")
        ctx.drawImage(img, 0, 0)
        const datos = ctx.getImageData(0, 0, canvas.width, canvas.height)
        datos.data.set(pintarCarroceria(datos.data, color))
        ctx.putImageData(datos, 0, 0)
        resolve(canvas.toDataURL("image/png"))
      } catch (e) {
        reject(e)
      }
    }
    img.onerror = reject
    img.src = url
  })

/**
 * La imagen pintada si ya esta; si no, la pide y devuelve null (se dibuja la de
 * siempre hasta que este, y entonces sube `versionDeIconos`).
 */
export const urlPintada = (clave, urlBase, color) => {
  if (!colorValido(color) || !urlBase) return null
  const k = `${clave}|${String(color).toLowerCase()}`
  const hecho = pintados.get(k)
  if (typeof hecho === "string") return hecho
  if (hecho === undefined && typeof document !== "undefined") {
    pintados.set(k, null)
    pintar(urlBase, color)
      .then((u) => { pintados.set(k, u); versionDeIconos.value += 1 })
      .catch(() => pintados.set(k, false))
  }
  return null
}

/** Para la vista previa del formulario: espera la imagen pintada. */
export const imagenPintada = async (clave, urlBase, color) => {
  if (!colorValido(color)) return urlBase
  const lista = urlPintada(clave, urlBase, color)
  if (lista) return lista
  try {
    return await pintar(urlBase, color)
  } catch {
    return urlBase
  }
}
