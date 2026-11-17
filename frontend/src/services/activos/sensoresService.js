/**
 * LOS SENSORES DE UN EQUIPO: cómo se llama cada sonda y cada entrada, y
 * entre qué temperaturas tiene que estar la carga.
 *
 * El informe no puede decir "dallas_temp_2", y la ficha tampoco: la API
 * devuelve el nombre por defecto ya traducido --«Sonda 1», «Entrada 3»--
 * y la clave cruda viaja sólo porque es con lo que se guarda.
 *
 * Se llamaba `senalesService` cuando existía la pantalla «Señales». Ahora
 * los sensores se configuran en la ficha del vehículo y se copian de un
 * vehículo YA configurado a los que tienen los mismos sensores; no hay
 * carga masiva desde un formulario en blanco, que es lo que dejó 39
 * etiquetas sin verificar el 14-10-2026.
 */

import { pedirAutenticado } from "../auth/apiAuthAdapter.js"
import { empresaActiva } from "../reports/empresaActiva.js"

const conEmpresa = (ruta) => {
  const id = empresaActiva()
  return id ? `${ruta}${ruta.includes("?") ? "&" : "?"}empresa=${id}` : ruta
}

/** Las sondas y entradas que ESTE equipo manda, con nombre y rango. */
export const traerSensores = (assetId) => pedirAutenticado(`/api/assets/${assetId}/senales`)

export const guardarSensores = (assetId, { etiquetas = [], rangos = [] } = {}) =>
  pedirAutenticado(`/api/assets/${assetId}/senales`, {
    method: "PUT",
    body: JSON.stringify({ etiquetas, rangos }),
  })

/**
 * A qué vehículos se les puede copiar esta configuración: los de la
 * MISMA forma de sensores, cada uno con lo que ya tiene cargado, para
 * poder decir qué se va a pisar antes de pisarlo.
 */
export const traerDestinosDeCopia = (assetId) =>
  pedirAutenticado(`/api/assets/${assetId}/senales/destinos`)

/**
 * `nombres` arrastra la fila entera: el nombre, cuál entrada es la puerta
 * y en qué nivel está abierta. No se separan porque el nombre es
 * obligatorio en la tabla, así que copiar sólo la puerta obligaría a
 * inventarle un nombre al vehículo destino.
 */
export const copiarSensores = (assetId, { deviceIds = [], nombres = true, rangos = true } = {}) =>
  pedirAutenticado(`/api/assets/${assetId}/senales/copiar`, {
    method: "POST",
    body: JSON.stringify({ deviceIds, nombres, rangos }),
  })

/**
 * Cuántas sondas no tienen rango propio, y en qué vehículos eso es
 * peligroso. Lo usa el formulario del informe para avisar ANTES de
 * generar que un rango único va a caer sobre sondas de regímenes
 * distintos.
 */
export const contarSondasSinRango = () =>
  pedirAutenticado(conEmpresa("/api/rangos-temperatura/resumen"))
