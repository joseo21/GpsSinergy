import assert from "node:assert/strict"
import test from "node:test"

import {
  analizarRecorrido,
  estaEnElCorredor,
  etiquetaDeAvance,
  medirRuta,
  resumenDeRuta,
  sentidoEntre,
  ubicarEnRuta,
} from "./routeGeofenceUtils.js"

/**
 * Ruta recta hacia el este sobre el paralelo -33.45. A esa latitud un
 * grado de longitud son unos 92,9 km, asi que 0.01 grados es cerca de
 * 929 m. Se usan tolerancias holgadas para que las pruebas midan la
 * logica y no el redondeo de la proyeccion.
 */
const RUTA_RECTA = [
  { lat: -33.45, lng: -70.7 },
  { lat: -33.45, lng: -70.69 },
  { lat: -33.45, lng: -70.68 },
]

const geocercaRuta = (extra = {}) => ({
  id: "geofence-1",
  name: "Ruta Norte",
  type: "route",
  coordinates: RUTA_RECTA,
  toleranceMeters: 100,
  ...extra,
})

test("medirRuta acumula la distancia por vertice", () => {
  const medida = medirRuta(RUTA_RECTA)

  assert.equal(medida.puntos.length, 3)
  assert.equal(medida.acumulado[0], 0)
  assert.ok(medida.acumulado[1] > 900 && medida.acumulado[1] < 950)
  assert.ok(medida.largoMetros > 1800 && medida.largoMetros < 1900)
})

test("una ruta con menos de dos puntos no se puede ubicar", () => {
  assert.equal(ubicarEnRuta({ lat: -33.45, lng: -70.7 }, []), null)
  assert.equal(ubicarEnRuta({ lat: -33.45, lng: -70.7 }, [{ lat: -33.45, lng: -70.7 }]), null)
})

test("una posicion invalida no se ubica", () => {
  assert.equal(ubicarEnRuta(null, RUTA_RECTA), null)
  assert.equal(ubicarEnRuta({ lat: "x", lng: null }, RUTA_RECTA), null)
})

/**
 * Las dos distancias de la proyeccion responden preguntas distintas:
 * cuan lejos esta del camino, y cuanto lleva recorrido sobre el.
 */
test("ubicarEnRuta separa distancia al corredor de avance sobre la ruta", () => {
  // Justo sobre el vertice del medio.
  const enElMedio = ubicarEnRuta({ lat: -33.45, lng: -70.69 }, RUTA_RECTA)

  assert.ok(enElMedio.distanciaAlCorredorMetros < 1)
  assert.ok(Math.abs(enElMedio.avanceRatio - 0.5) < 0.01)

  // Mismo avance, pero desplazado al norte: cambia solo la transversal.
  const aUnCostado = ubicarEnRuta({ lat: -33.4482, lng: -70.69 }, RUTA_RECTA)

  assert.ok(aUnCostado.distanciaAlCorredorMetros > 150)
  assert.ok(Math.abs(aUnCostado.avanceRatio - 0.5) < 0.01)
})

/**
 * Sin recortar la proyeccion al segmento, algo parado mas alla del final
 * figuraria pasado el 100% de la ruta.
 */
test("una posicion mas alla del final no supera el largo de la ruta", () => {
  const pasado = ubicarEnRuta({ lat: -33.45, lng: -70.6 }, RUTA_RECTA)

  assert.ok(pasado.avanceRatio <= 1)
  assert.equal(pasado.restanteMetros, 0)
})

test("estaEnElCorredor usa la tolerancia de la geocerca", () => {
  const alCostado = { lat: -33.4482, lng: -70.69 }

  assert.equal(estaEnElCorredor(alCostado, geocercaRuta({ toleranceMeters: 100 })), false)
  assert.equal(estaEnElCorredor(alCostado, geocercaRuta({ toleranceMeters: 400 })), true)
})

test("el sentido sale de comparar el avance de dos posiciones", () => {
  const a = ubicarEnRuta({ lat: -33.45, lng: -70.7 }, RUTA_RECTA)
  const b = ubicarEnRuta({ lat: -33.45, lng: -70.69 }, RUTA_RECTA)

  assert.equal(sentidoEntre(a, b), "avanza")
  assert.equal(sentidoEntre(b, a), "retrocede")
  assert.equal(sentidoEntre(null, b), "desconocido")
})

/**
 * Un vehiculo detenido reporta posiciones que oscilan unos metros por
 * ruido del GPS. Sin umbral alternaria entre avanza y retrocede en cada
 * reporte.
 */
test("un movimiento menor al umbral es detenido, no marcha", () => {
  const a = ubicarEnRuta({ lat: -33.45, lng: -70.69 }, RUTA_RECTA)
  const b = ubicarEnRuta({ lat: -33.45, lng: -70.68995 }, RUTA_RECTA)

  assert.equal(sentidoEntre(a, b), "detenido")
})

const recorrido = (posiciones) => {
  return posiciones.map(([lng, minuto], indice) => ({
    id: `p-${indice}`,
    lat: -33.45,
    lng,
    timestamp: new Date(Date.UTC(2026, 8, 9, 12, minuto)).toISOString(),
  }))
}

test("un recorrido limpio da 100% de cumplimiento y ningun desvio", () => {
  const { resumen, tramosDesvio } = analizarRecorrido({
    geocerca: geocercaRuta(),
    puntos: recorrido([
      [-70.7, 0],
      [-70.695, 5],
      [-70.69, 10],
      [-70.685, 15],
      [-70.68, 20],
    ]),
  })

  assert.equal(resumen.cumplimiento, 100)
  assert.equal(resumen.puntosFuera, 0)
  assert.deepEqual(tramosDesvio, [])
  assert.equal(resumen.sentido, "avanza")
  assert.ok(Math.abs(resumen.avanceRatio - 1) < 0.01)
})

/**
 * Un desvio es un episodio, no una suma de puntos sueltos: se salio,
 * estuvo afuera un rato, y volvio. Contar puntos daria "3 desvios" para
 * lo que la persona vio como uno.
 */
test("los puntos fuera del corredor se agrupan en un solo tramo", () => {
  const puntos = recorrido([
    [-70.7, 0],
    [-70.695, 5],
    [-70.69, 10],
    [-70.685, 20],
    [-70.68, 25],
  ])

  // Tres reportes seguidos se van al norte y despues vuelve.
  puntos[1].lat = -33.44
  puntos[2].lat = -33.44
  puntos[3].lat = -33.44

  const { resumen, tramosDesvio } = analizarRecorrido({
    geocerca: geocercaRuta(),
    puntos,
  })

  assert.equal(tramosDesvio.length, 1)
  assert.equal(tramosDesvio[0].puntos, 3)
  assert.equal(resumen.tramosDesvio, 1)
  assert.equal(resumen.puntosFuera, 3)
  assert.equal(resumen.cumplimiento, 40)
  assert.ok(resumen.maxDesvioMetros > 1000)
  assert.equal(tramosDesvio[0].minutos, 15)
})

test("dos salidas separadas son dos tramos", () => {
  const puntos = recorrido([
    [-70.7, 0],
    [-70.6975, 5],
    [-70.695, 10],
    [-70.6925, 15],
    [-70.69, 20],
  ])

  puntos[1].lat = -33.44
  puntos[3].lat = -33.44

  const { tramosDesvio } = analizarRecorrido({ geocerca: geocercaRuta(), puntos })

  assert.equal(tramosDesvio.length, 2)
})

/**
 * Muchas operaciones son de ida y vuelta por el mismo camino. Volver no
 * puede contar como infraccion, asi que el resumen lo llama "mixto" en
 * vez de "retrocede".
 */
test("un recorrido de ida y vuelta se informa como mixto", () => {
  const { resumen } = analizarRecorrido({
    geocerca: geocercaRuta(),
    puntos: recorrido([
      [-70.7, 0],
      [-70.69, 5],
      [-70.68, 10],
      [-70.69, 15],
      [-70.7, 20],
    ]),
  })

  assert.equal(resumen.sentido, "mixto")
  // El avance maximo es el punto mas lejano alcanzado, no el ultimo.
  assert.ok(Math.abs(resumen.avanceRatio - 1) < 0.01)
})

test("una geocerca sin ruta utilizable no produce resumen", () => {
  const { resumen, puntos } = analizarRecorrido({
    geocerca: geocercaRuta({ coordinates: [{ lat: -33.45, lng: -70.7 }] }),
    puntos: recorrido([[-70.7, 0]]),
  })

  assert.equal(resumen, null)
  assert.deepEqual(puntos, [])
})

test("la etiqueta de avance agrega el porcentaje solo para rutas", () => {
  assert.equal(etiquetaDeAvance(geocercaRuta(), { lat: -33.45, lng: -70.69 }), "Ruta Norte · 50%")
  assert.equal(
    etiquetaDeAvance({ name: "Planta", type: "circle" }, { lat: -33.45, lng: -70.69 }),
    "Planta",
  )
  assert.equal(etiquetaDeAvance(geocercaRuta(), null), "Ruta Norte")
})

test("resumenDeRuta describe largo y tolerancia", () => {
  const resumen = resumenDeRuta(geocercaRuta({ toleranceMeters: 250 }))

  assert.equal(resumen.puntos, 3)
  assert.equal(resumen.toleranciaMetros, 250)
  assert.match(resumen.largoLabel, /^1\.[89] km$/)
})

test("la etiqueta con avance solo aparece si el activo esta sobre una ruta", async () => {
  const { getRouteProgressLabelForAsset } = await import("./geofenceMembershipUtils.js")

  const ruta = geocercaRuta({ toleranceMeters: 200 })
  const circulo = {
    id: "geofence-2",
    name: "Planta",
    type: "circle",
    center: { lat: -33.5, lng: -70.8 },
    radius: 500,
  }

  // Sobre la ruta, a mitad de camino.
  assert.equal(
    getRouteProgressLabelForAsset({ lat: -33.45, lng: -70.69 }, [ruta, circulo]),
    "Ruta Norte · 50%",
  )

  // Dentro del circulo: no hay ruta que reportar.
  assert.equal(getRouteProgressLabelForAsset({ lat: -33.5, lng: -70.8 }, [ruta, circulo]), "")

  // Fuera de todo.
  assert.equal(getRouteProgressLabelForAsset({ lat: 0, lng: 0 }, [ruta, circulo]), "")
})
