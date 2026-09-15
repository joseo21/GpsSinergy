/**
 * Ajustar el trazado a las calles.
 *
 * Unir los puntos GPS con rectas hace que en cada curva el recorrido
 * corte camino, y con reportes espaciados el dibujo pasa por encima de
 * manzanas enteras. OSRM devuelve el camino real entre dos puntos, que es
 * lo que el mapa de la plataforma ya muestra.
 *
 * Tres cosas que no son obvias y estan resueltas aca:
 *
 * 1. OSRM no acepta miles de puntos en una URL. Se muestrea y se parte en
 *    tramos con un punto de solape, para que no queden costuras.
 * 2. Un tramo que falla NO invalida el informe: ese pedazo queda en linea
 *    recta y se informa cuantos quedaron asi. Degradar en silencio seria
 *    mentir sobre la precision del dibujo.
 * 3. Un salto largo -- el equipo apagado y movido, o sin senal media hora
 *    -- no se manda a OSRM: pedirle el camino entre dos puntos a 200 km
 *    inventa una ruta que nunca ocurrio.
 */

import { calculateOsrmRoute } from "../../../services/routing/osrmRouteService.js"
import { haversineDistanceMeters } from "../../activos/routeComparisonUtils.js"

/** Waypoints por pedido: por encima, la URL se vuelve impracticable. */
export const MAX_WAYPOINTS_POR_TRAMO = 60

/** Mas lejos que esto entre dos puntos, no hay camino que reconstruir. */
export const MAX_SALTO_METROS = 5000

/** Puntos consecutivos mas cerca que esto no aportan al trazado. */
const MIN_SEPARACION_METROS = 15

/**
 * Menos puntos, mismo recorrido.
 *
 * Se descartan los que estan pegados al anterior: un camion detenido
 * reporta cien veces desde la misma esquina, y mandarlos todos a OSRM es
 * gastar la cuota en cien veces el mismo metro.
 */
export const muestrearParaOsrm = (puntos = [], { minSeparacion = MIN_SEPARACION_METROS } = {}) => {
  const salida = []

  puntos.forEach((punto, indice) => {
    if (!indice || indice === puntos.length - 1) {
      salida.push(punto)

      return
    }

    const ultimo = salida[salida.length - 1]

    if (haversineDistanceMeters(ultimo, punto) >= minSeparacion) salida.push(punto)
  })

  return salida
}

/**
 * Corta la lista donde el salto es tan grande que no hay camino posible.
 * Cada pedazo se ajusta por separado y entre pedazos queda la recta, que
 * es honesta: ahi no sabemos por donde fue.
 */
export const partirPorSaltos = (puntos = [], { maxSalto = MAX_SALTO_METROS } = {}) => {
  const tramos = []
  let actual = []

  puntos.forEach((punto, indice) => {
    if (!indice) {
      actual = [punto]

      return
    }

    if (haversineDistanceMeters(puntos[indice - 1], punto) > maxSalto) {
      if (actual.length > 1) tramos.push(actual)

      actual = [punto]

      return
    }

    actual.push(punto)
  })

  if (actual.length > 1) tramos.push(actual)

  return tramos
}

/** Parte un tramo largo en pedidos, con un punto de solape. */
export const partirEnPedidos = (puntos = [], { maximo = MAX_WAYPOINTS_POR_TRAMO } = {}) => {
  if (puntos.length <= maximo) return [puntos]

  const pedidos = []

  for (let inicio = 0; inicio < puntos.length - 1; inicio += maximo - 1) {
    pedidos.push(puntos.slice(inicio, inicio + maximo))
  }

  return pedidos.filter((pedido) => pedido.length > 1)
}

/**
 * Le devuelve la velocidad al trazado ajustado.
 *
 * La geometria que devuelve OSRM son coordenadas de calle, sin dato de
 * velocidad: hay que volver a colgarsela para poder pintarla. Se hace por
 * avance relativo -- que fraccion del recorrido lleva cada punto -- que
 * es exacto mientras los dos recorran el mismo camino en el mismo orden,
 * que es justo lo que garantiza haber ajustado tramo por tramo.
 */
export const asignarVelocidades = (ajustados = [], originales = []) => {
  if (!ajustados.length) return []
  if (originales.length < 2) {
    return ajustados.map((punto) => ({ ...punto, speed: originales[0]?.speed || 0 }))
  }

  const acumulado = (lista) => {
    let total = 0

    return lista.map((punto, indice) => {
      if (indice) total += haversineDistanceMeters(lista[indice - 1], punto)

      return total
    })
  }

  const avanceOriginal = acumulado(originales)
  const avanceAjustado = acumulado(ajustados)
  const largoOriginal = avanceOriginal.at(-1) || 1
  const largoAjustado = avanceAjustado.at(-1) || 1

  let cursor = 0

  return ajustados.map((punto, indice) => {
    const fraccion = avanceAjustado[indice] / largoAjustado

    while (
      cursor < originales.length - 1 &&
      avanceOriginal[cursor + 1] / largoOriginal <= fraccion
    ) {
      cursor += 1
    }

    return { ...punto, speed: originales[cursor]?.speed || 0 }
  })
}

/**
 * El trazado ajustado a calles.
 *
 * Devuelve siempre algo dibujable: en el peor caso, los mismos puntos que
 * entraron. `snapped` dice si se logro y `failedSegments` cuantos pedazos
 * quedaron en linea recta, para que el informe lo pueda decir.
 */
export const snapRouteToStreets = async (
  puntos = [],
  { maxWaypoints = MAX_WAYPOINTS_POR_TRAMO, maxSalto = MAX_SALTO_METROS, signal } = {},
) => {
  if (puntos.length < 2) {
    return { points: puntos, snapped: false, failedSegments: 0, requests: 0, skippedJumps: 0 }
  }

  const muestreados = muestrearParaOsrm(puntos)
  const tramos = partirPorSaltos(muestreados, { maxSalto })
  const saltos = Math.max(0, tramos.length - 1)

  const salida = []
  let fallados = 0
  let pedidos = 0

  for (const tramo of tramos) {
    for (const pedido of partirEnPedidos(tramo, { maximo: maxWaypoints })) {
      pedidos += 1

      try {
        // Sin radio: el punto GPS puede caer en la vereda y OSRM tiene
        // que poder buscar la calle mas cercana sin limite.
        const ruta = await calculateOsrmRoute({ points: pedido, snapRadiusMeters: null, signal })

        salida.push(...ruta.points)
      } catch {
        fallados += 1
        salida.push(...pedido.map((punto) => ({ lat: punto.lat, lng: punto.lng })))
      }
    }
  }

  if (!salida.length) {
    return {
      points: puntos,
      snapped: false,
      failedSegments: pedidos,
      requests: pedidos,
      skippedJumps: saltos,
    }
  }

  return {
    points: salida,
    snapped: fallados < pedidos,
    failedSegments: fallados,
    requests: pedidos,
    skippedJumps: saltos,
  }
}
