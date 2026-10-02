/**
 * Los limites de velocidad por tipo de vehiculo, por empresa.
 *
 * La API devuelve el limite PROPIO y el de FABRICA por separado, para que
 * la pantalla pueda distinguir "90 porque alguien lo escribio" de "90
 * porque es el valor por defecto". No es lo mismo: el de fabrica cambia si
 * cambiamos la semilla, el propio no.
 */

import { pedirAutenticado } from "../auth/apiAuthAdapter.js"
import { empresaActiva } from "../reports/empresaActiva.js"

export const NOMBRE_DE_TIPO = {
  truck: "Camión",
  trailer: "Remolque",
  bus: "Bus",
  car: "Auto",
  pickup: "Camioneta",
  van: "Furgón",
  motorcycle: "Moto",
}

export const traerLimites = async (empresa) => {
  const id = empresa || empresaActiva()
  const q = id ? `?empresa=${encodeURIComponent(id)}` : ""

  return pedirAutenticado(`/api/limites-velocidad${q}`)
}

/** `limite` nulo borra el propio y vuelve al de fabrica. */
export const guardarLimite = async (assetType, limite, empresa) => {
  const id = empresa || empresaActiva()
  const q = id ? `?empresa=${encodeURIComponent(id)}` : ""

  return pedirAutenticado(`/api/limites-velocidad/${encodeURIComponent(assetType)}${q}`, {
    method: "PUT",
    body: JSON.stringify({ limite_kmh: limite === "" || limite === null ? null : Number(limite) }),
  })
}
