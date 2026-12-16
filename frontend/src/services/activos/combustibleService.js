/**
 * El consumo en ralenti por tipo de vehiculo, por empresa.
 *
 * Como los limites de velocidad, la API devuelve el valor y si es PROPIO
 * o de fabrica: "3,49 porque alguien lo escribio" y "3,49 porque es el
 * valor por defecto" no son lo mismo -- el segundo cambia si cambiamos la
 * semilla.
 *
 * El PRECIO del litro NO esta aca: cambia todas las semanas y cada
 * empresa paga distinto, asi que lo escribe quien pide el informe y se
 * guarda el ultimo. Esta pantalla muestra cual fue, nada mas.
 *
 * Y LOS UMBRALES TAMPOCO estan aca desde el 15-10-2026: son
 * calibraciones medidas por nosotros, no decisiones de la flota, y se
 * configuran en «Avanzado» con cuenta de plataforma
 * (`ajustesAvanzadosService.js`). La API ya no los devuelve en este GET:
 * un valor que el cliente no puede cambiar tampoco necesita llegarle.
 */

import { pedirAutenticado } from "../auth/apiAuthAdapter.js"
import { empresaActiva } from "../reports/empresaActiva.js"

export const traerCombustible = async (empresa) => {
  const id = empresa || empresaActiva()
  const q = id ? `?empresa=${encodeURIComponent(id)}` : ""

  return pedirAutenticado(`/api/combustible${q}`)
}

export const guardarConsumo = async (assetType, litrosHora, empresa) => {
  const id = empresa || empresaActiva()
  const q = id ? `?empresa=${encodeURIComponent(id)}` : ""

  return pedirAutenticado(`/api/combustible/${encodeURIComponent(assetType)}${q}`, {
    method: "PUT",
    // null vuelve al valor de la plataforma (16-12-2026).
    body: JSON.stringify({ litrosHora: litrosHora === null || litrosHora === "" ? null : Number(litrosHora) }),
  })
}
