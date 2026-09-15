/**
 * El mapa del recorrido, con el trazado pintado segun la velocidad.
 *
 * El mapa que ya existia pinta una linea por vehiculo, de un color: sirve
 * para comparar dos camiones, no para ver donde uno fue rapido. Este
 * pinta tramo por tramo, de azul a naranja, que es lo que convierte al
 * mapa en algo que se lee y no solo se mira.
 *
 * Reusa la proyeccion y las teselas del mapa que ya estaba: son la misma
 * cuenta y el mismo servidor de imagenes.
 */

import { createRouteTripMapProjection } from "../route-map/routeTripMapProjectionUtils.js"
import { TILE_ATTRIBUTION, drawTiles } from "../route-map/routeTripMapTileUtils.js"

const ANCHO = 1000
const ALTO = 620

/* El degrade de la escala: lento azul, rapido naranja. */
const LENTO = [47, 111, 208]
const RAPIDO = [255, 102, 0]

export const colorPorVelocidad = (velocidad, maxima) => {
  const tope = Math.max(1, Number(maxima) || 0)
  const proporcion = Math.min(1, Math.max(0, (Number(velocidad) || 0) / tope))

  const canal = (indice) => {
    return Math.round(LENTO[indice] + (RAPIDO[indice] - LENTO[indice]) * proporcion)
  }

  return `rgb(${canal(0)}, ${canal(1)}, ${canal(2)})`
}

const puedeDibujar = () => {
  return typeof document !== "undefined" && typeof document.createElement === "function"
}

const dibujarTrazado = ({ context, puntos, projectPoint, maxima }) => {
  // Primero el contorno blanco entero: sobre una foto satelital o una
  // calle oscura, una linea de color sola se pierde.
  context.save()
  context.lineJoin = "round"
  context.lineCap = "round"
  context.strokeStyle = "rgba(255, 255, 255, 0.85)"
  context.lineWidth = 9
  context.beginPath()

  puntos.forEach((punto, indice) => {
    const proyectado = projectPoint(punto)

    if (!indice) context.moveTo(proyectado.x, proyectado.y)
    else context.lineTo(proyectado.x, proyectado.y)
  })

  context.stroke()
  context.restore()

  // Y despues tramo por tramo, cada uno con el color de su velocidad de
  // llegada -- la misma regla que usa la tabla de rangos.
  context.save()
  context.lineJoin = "round"
  context.lineCap = "round"
  context.lineWidth = 4.8

  puntos.forEach((punto, indice) => {
    if (!indice) return

    const desde = projectPoint(puntos[indice - 1])
    const hasta = projectPoint(punto)

    context.beginPath()
    context.strokeStyle = colorPorVelocidad(punto.speed, maxima)
    context.moveTo(desde.x, desde.y)
    context.lineTo(hasta.x, hasta.y)
    context.stroke()
  })

  context.restore()
}

/* OpenStreetMap no pide clave, pero si atribucion visible. */
const dibujarAtribucion = ({ context, width, height }) => {
  context.save()
  context.font = "12px system-ui, sans-serif"

  const texto = TILE_ATTRIBUTION
  const ancho = context.measureText(texto).width + 10

  context.fillStyle = "rgba(255, 255, 255, 0.78)"
  context.fillRect(width - ancho - 6, height - 22, ancho, 16)
  context.fillStyle = "#475569"
  context.textAlign = "left"
  context.textBaseline = "middle"
  context.fillText(texto, width - ancho - 1, height - 14)
  context.restore()
}

const dibujarExtremos = ({ context, puntos, projectPoint }) => {
  const marcas = [
    { punto: puntos[0], relleno: "#16a34a", etiqueta: "A" },
    { punto: puntos.at(-1), relleno: "#102372", etiqueta: "B" },
  ]

  marcas.forEach(({ punto, relleno, etiqueta }) => {
    const proyectado = projectPoint(punto)

    context.beginPath()
    context.arc(proyectado.x, proyectado.y, 11, 0, Math.PI * 2)
    context.fillStyle = relleno
    context.fill()
    context.lineWidth = 3.5
    context.strokeStyle = "#ffffff"
    context.stroke()

    context.fillStyle = "#ffffff"
    context.font = "bold 12px system-ui, sans-serif"
    context.textAlign = "center"
    context.textBaseline = "middle"
    context.fillText(etiqueta, proyectado.x, proyectado.y + 0.5)
  })
}

/**
 * Devuelve el PNG en data URL, o "" si no se puede dibujar. Un informe
 * sin mapa sigue siendo un informe; uno que revienta, no.
 */
/**
 * `track` es el trazado ya ajustado a calles, si se pudo. Se dibuja ese y
 * se encuadra con ese: encuadrar solo con los puntos GPS podria dejar una
 * curva ajustada cortada por el borde.
 */
export const buildRouteSpeedMapImage = async (
  puntos = [],
  { width = ANCHO, height = ALTO, track = [] } = {},
) => {
  if (puntos.length < 2 || !puedeDibujar()) return ""

  const trazado = Array.isArray(track) && track.length > 1 ? track : puntos

  try {
    const ruta = { points: trazado.map((punto) => ({ lat: punto.lat, lng: punto.lng })) }
    const proyeccion = createRouteTripMapProjection({ routes: [ruta], width, height })

    if (!proyeccion) return ""

    const canvas = document.createElement("canvas")

    canvas.width = width
    canvas.height = height

    const context = canvas.getContext("2d")

    context.fillStyle = "#eef2f7"
    context.fillRect(0, 0, width, height)

    try {
      await drawTiles({
        context,
        center: proyeccion.center,
        zoom: proyeccion.zoom,
        width,
        height,
      })
    } catch {
      // Sin teselas queda el trazado sobre el fondo gris, que igual
      // muestra la forma del recorrido.
    }

    const maxima = puntos.reduce((mayor, punto) => Math.max(mayor, punto.speed || 0), 0)

    dibujarTrazado({
      context,
      puntos: trazado.length > 1 ? trazado : puntos,
      projectPoint: proyeccion.projectPoint,
      maxima,
    })
    // Los extremos van sobre los puntos GPS de verdad, no sobre la calle
    // ajustada: donde arranco y donde termino es dato del equipo.
    dibujarExtremos({ context, puntos, projectPoint: proyeccion.projectPoint })
    dibujarAtribucion({ context, width, height })

    return canvas.toDataURL("image/png")
  } catch (error) {
    /*
     * Un informe sin mapa sigue siendo un informe, pero callarse el
     * motivo hace que el recuadro diga "Mapa no disponible" sin que nadie
     * pueda averiguar por que. Esta misma falla tapo un ReferenceError
     * durante un dia entero.
     */
    console.error("[informe] no se pudo dibujar el mapa del recorrido:", error)

    return ""
  }
}
