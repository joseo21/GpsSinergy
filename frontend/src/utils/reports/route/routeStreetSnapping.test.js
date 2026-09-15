import assert from "node:assert/strict"
import test from "node:test"

import {
  MAX_WAYPOINTS_POR_TRAMO,
  muestrearParaOsrm,
  partirEnPedidos,
  partirPorSaltos,
} from "./routeStreetSnapping.js"

/** Un punto corrido `metros` hacia el este desde Santiago. */
const punto = (metros) => ({ lat: -33.45, lng: -70.66 + metros / 92800 })

test("descarta los puntos pegados: un camion detenido reporta cien veces la misma esquina", () => {
  const puntos = [punto(0), punto(2), punto(4), punto(6), punto(500), punto(1000)]
  const muestra = muestrearParaOsrm(puntos)

  // Quedan el primero, el que se alejo de verdad, y siempre el ultimo.
  assert.ok(muestra.length < puntos.length)
  assert.equal(muestra[0], puntos[0])
  assert.equal(muestra.at(-1), puntos.at(-1))
})

test("el primero y el ultimo nunca se descartan", () => {
  const puntos = [punto(0), punto(1), punto(2)]
  const muestra = muestrearParaOsrm(puntos)

  assert.equal(muestra[0], puntos[0])
  assert.equal(muestra.at(-1), puntos.at(-1))
})

test("un salto imposible parte el trazado en dos", () => {
  // Doscientos kilometros entre dos reportes: el equipo viajo apagado o
  // se quedo sin senal. Pedirle a OSRM el camino inventaria una ruta.
  const puntos = [punto(0), punto(500), punto(200000), punto(200500)]
  const tramos = partirPorSaltos(puntos)

  assert.equal(tramos.length, 2)
  assert.equal(tramos[0].length, 2)
  assert.equal(tramos[1].length, 2)
})

test("sin saltos queda un solo tramo", () => {
  const tramos = partirPorSaltos([punto(0), punto(500), punto(1000)])

  assert.equal(tramos.length, 1)
  assert.equal(tramos[0].length, 3)
})

test("un tramo de un solo punto no se devuelve: no hay recorrido", () => {
  assert.deepEqual(partirPorSaltos([punto(0)]), [])
  assert.deepEqual(partirPorSaltos([]), [])
})

test("los pedidos se parten con un punto de solape, para que no queden costuras", () => {
  const puntos = Array.from({ length: 150 }, (unused, indice) => punto(indice * 100))
  const pedidos = partirEnPedidos(puntos, { maximo: 60 })

  assert.ok(pedidos.length > 1)
  pedidos.forEach((pedido) => assert.ok(pedido.length <= 60))
  // El ultimo punto de un pedido es el primero del siguiente.
  assert.deepEqual(pedidos[0].at(-1), pedidos[1][0])
  // Y no se pierde ningun punto por el camino.
  assert.deepEqual(pedidos.at(-1).at(-1), puntos.at(-1))
})

test("si entra poco, va en un solo pedido", () => {
  const puntos = Array.from({ length: 10 }, (unused, indice) => punto(indice * 100))

  assert.equal(partirEnPedidos(puntos, { maximo: MAX_WAYPOINTS_POR_TRAMO }).length, 1)
})

test("el trazado ajustado recupera la velocidad del punto original que le toca", async () => {
  const { asignarVelocidades } = await import("./routeStreetSnapping.js")

  const originales = [
    { ...punto(0), speed: 10 },
    { ...punto(1000), speed: 90 },
  ]
  // OSRM devuelve mas puntos que los que se le mandaron: la calle tiene
  // curvas que los reportes GPS no vieron.
  const ajustados = [punto(0), punto(250), punto(500), punto(750), punto(1000)]

  const conVelocidad = asignarVelocidades(ajustados, originales)

  assert.equal(conVelocidad.length, 5)
  assert.equal(conVelocidad[0].speed, 10)
  // Pasada la mitad del recorrido ya manda el segundo punto original.
  assert.equal(conVelocidad.at(-1).speed, 90)
  assert.ok(conVelocidad.every((p) => Number.isFinite(p.speed)))
})

test("con un solo punto original no se rompe", async () => {
  const { asignarVelocidades } = await import("./routeStreetSnapping.js")

  const conVelocidad = asignarVelocidades([punto(0), punto(100)], [{ ...punto(0), speed: 44 }])

  assert.deepEqual(
    conVelocidad.map((p) => p.speed),
    [44, 44],
  )
})
