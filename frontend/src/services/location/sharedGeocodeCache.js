/**
 * El cache de direcciones que comparten todos.
 *
 * Cada navegador tenia el suyo en `localStorage`: 800 entradas y nada
 * compartido, asi que dos personas mirando la misma flota resolvian las
 * mismas coordenadas dos veces, y al cerrar la pestana se perdia el
 * trabajo. Contra Nominatim publico -- un pedido por segundo -- eso no
 * escala: un informe de 200 filas tardaba mas de tres minutos solo en
 * direcciones.
 *
 * Aca se consulta el cache de la base ANTES de salir a pedir, y lo que se
 * resuelve se deja para los demas. El que resuelve sigue siendo el
 * navegador: mover eso al servidor es el paso siguiente.
 *
 * Si la API no responde, no pasa nada grave: se sigue resolviendo como
 * antes contra el proveedor. Un cache caido tiene que hacer las cosas
 * lentas, no rotas.
 */

import { avisarPedido } from "../../utils/red/pedidoCortado.js"
import { pedirAutenticado } from "../auth/apiAuthAdapter.js"

/* La misma grilla que usa la clave local, para que coincidan. */
const GRILLA = 10000

/* El tope que acepta la API. Lotes mas grandes se parten. */
const MAX_LOTE = 500

/*
 * REDONDEAR COMO EL SERVIDOR (23-11-2026). La API arma la clave con
 * `round()` de Python, que lleva un ,5 exacto al PAR (−707.151,5 → −707.152),
 * y `Math.round` lo lleva hacia arriba (→ −707.151). Una coordenada con cinco
 * decimales terminada en 5 (−70,71515) quedaba con otra clave: estaba en el
 * cache y el navegador no la reconocia, y la esperaba hasta el tope. Los dos
 * hacen la misma multiplicacion en punto flotante, asi que redondeando igual
 * dan la misma clave.
 */
export const redondearComoElServidor = (x) => {
  const piso = Math.floor(x)
  const resto = x - piso
  if (resto < 0.5) return piso
  if (resto > 0.5) return piso + 1
  return piso % 2 === 0 ? piso : piso + 1
}

const claveDeServidor = (lat, lng) => {
  return `${redondearComoElServidor(lat * GRILLA)},${redondearComoElServidor(lng * GRILLA)}`
}

const enPedazos = (lista, tamano) => {
  const pedazos = []

  for (let inicio = 0; inicio < lista.length; inicio += tamano) {
    pedazos.push(lista.slice(inicio, inicio + tamano))
  }

  return pedazos
}

/**
 * Las direcciones que el cache compartido ya tiene.
 *
 * Devuelve un Map de `"lat,lng"` -- con el mismo redondeo que la clave
 * local -- a direccion. Lo que NO esta queda encolado del lado del
 * servidor en el mismo viaje, con la prioridad que se pase: `urgent`
 * para lo que alguien esta mirando ahora, `background` para el relleno.
 *
 * Quien pregunta no espera por lo encolado. Lo resuelve el worker a una
 * consulta por segundo y aparece la proxima vez.
 */
export const buscarEnCacheCompartido = async (coordenadas = [], { priority = "urgent" } = {}) => {
  const encontradas = new Map()

  if (!coordenadas.length) return encontradas

  for (const pedazo of enPedazos(coordenadas, MAX_LOTE)) {
    try {
      const respuesta = await pedirAutenticado("/api/geocode/lookup", {
        method: "POST",
        body: JSON.stringify({
          coordinates: pedazo.map(({ lat, lng }) => ({ lat, lon: lng })),
          priority,
        }),
      })

      Object.entries(respuesta || {}).forEach(([clave, direccion]) => {
        encontradas.set(clave, direccion)
      })
    } catch (error) {
      // Sin cache se sigue resolviendo como antes: lento, no roto.
      avisarPedido("[geocodificacion] no se pudo consultar el cache compartido:", error, "warn")

      return encontradas
    }
  }

  return encontradas
}

/**
 * Deja en el cache lo que este navegador resolvio.
 *
 * No se espera la respuesta para seguir: guardar es un favor para el
 * proximo, no algo de lo que dependa esta pantalla.
 */
export const guardarEnCacheCompartido = async (direcciones = []) => {
  const utiles = direcciones.filter((item) => item?.address && Number.isFinite(item.lat))

  if (!utiles.length) return

  for (const pedazo of enPedazos(utiles, MAX_LOTE)) {
    try {
      await pedirAutenticado("/api/geocode/store", {
        method: "POST",
        body: JSON.stringify({
          addresses: pedazo.map(({ lat, lng, address, provider }) => ({
            lat,
            lon: lng,
            address,
            provider,
          })),
        }),
      })
    } catch (error) {
      avisarPedido("[geocodificacion] no se pudo guardar en el cache compartido:", error, "warn")

      return
    }
  }
}

export const claveCompartida = claveDeServidor
