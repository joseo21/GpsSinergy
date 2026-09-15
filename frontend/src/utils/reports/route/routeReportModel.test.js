import assert from "node:assert/strict"
import test from "node:test"

import {
  buildDistanceMeters,
  buildRouteReportMetrics,
  buildSpeedRanges,
  buildStops,
  findTopSpeedPoint,
  normalizeRoutePoints,
} from "./routeReportModel.js"

const BASE = new Date("2026-09-14T12:00:00Z")

/** Un punto cada `minuto`, a `speed`, corrido `metros` hacia el este. */
const punto = (minuto, speed, metrosAlEste = 0) => ({
  timestamp: new Date(BASE.getTime() + minuto * 60000).toISOString(),
  lat: -33.45,
  // 0.00001 grados de longitud son ~0.93 m en esta latitud; se usa un
  // paso grande para que la distancia sea legible en la prueba.
  lng: -70.66 + metrosAlEste / 92800,
  speed,
})

test("descarta el punto sin hora y el punto sin coordenada", () => {
  const puntos = normalizeRoutePoints([
    punto(0, 10),
    { speed: 20, lat: -33.4, lng: -70.6 },
    { timestamp: BASE.toISOString(), speed: 30 },
    punto(1, 40),
  ])

  assert.equal(puntos.length, 2)
  assert.deepEqual(
    puntos.map((item) => item.speed),
    [10, 40],
  )
})

test("ordena por hora aunque lleguen desordenados", () => {
  const puntos = normalizeRoutePoints([punto(5, 50), punto(1, 10), punto(3, 30)])

  assert.deepEqual(
    puntos.map((item) => item.speed),
    [10, 30, 50],
  )
})

test("el tiempo de cada tramo va al rango del punto de llegada", () => {
  // Diez minutos a 80, despues diez minutos detenido.
  const puntos = normalizeRoutePoints([punto(0, 80), punto(10, 80), punto(20, 0)])
  const { ranges, total } = buildSpeedRanges(puntos)

  const porId = Object.fromEntries(ranges.map((rango) => [rango.id, rango.minutes]))

  assert.equal(total, 20)
  assert.equal(porId["60-90"], 10)
  assert.equal(porId.detenido, 10)
  assert.equal(porId["3-30"], 0)
})

test("un salto largo sin senal no se le regala a ningun rango", () => {
  // Seis horas sin reportar: sumarlas al rango en que estaba lo haria el
  // numero mas grande del informe, y seria mentira.
  const puntos = normalizeRoutePoints([punto(0, 80), punto(360, 80), punto(370, 80)])
  const { ranges, total, skippedMinutes } = buildSpeedRanges(puntos)

  assert.equal(total, 10)
  assert.equal(skippedMinutes, 360)
  assert.equal(ranges.find((rango) => rango.id === "60-90").minutes, 10)
})

test("los porcentajes suman uno", () => {
  const puntos = normalizeRoutePoints([punto(0, 0), punto(10, 20), punto(20, 70), punto(30, 100)])
  const { ranges } = buildSpeedRanges(puntos)
  const suma = ranges.reduce((total, rango) => total + rango.share, 0)

  assert.equal(Math.round(suma * 1000) / 1000, 1)
})

test("una detencion cuenta recien a los diez minutos", () => {
  const corta = normalizeRoutePoints([punto(0, 40), punto(1, 0), punto(6, 0), punto(7, 40)])
  const larga = normalizeRoutePoints([punto(0, 40), punto(1, 0), punto(21, 0), punto(22, 40)])

  assert.deepEqual(buildStops(corta), [])
  assert.equal(buildStops(larga).length, 1)
  assert.equal(buildStops(larga)[0].minutes, 20)
})

test("la detencion abierta al final del recorrido igual se cierra", () => {
  // El camion quedo estacionado: el informe tiene que mostrarlo.
  const puntos = normalizeRoutePoints([punto(0, 40), punto(1, 0), punto(31, 0)])
  const detenciones = buildStops(puntos)

  assert.equal(detenciones.length, 1)
  assert.equal(detenciones[0].minutes, 30)
})

test("la distancia es la suma de los tramos", () => {
  const puntos = normalizeRoutePoints([punto(0, 40, 0), punto(1, 40, 1000), punto(2, 40, 2000)])
  const metros = buildDistanceMeters(puntos)

  assert.ok(Math.abs(metros - 2000) < 60, `esperaba ~2000 m y dio ${Math.round(metros)}`)
})

test("el punto mas rapido se devuelve entero, para poder decir donde fue", () => {
  const puntos = normalizeRoutePoints([punto(0, 40), punto(1, 118), punto(2, 60)])
  const masRapido = findTopSpeedPoint(puntos)

  assert.equal(masRapido.speed, 118)
  assert.equal(masRapido.fecha.toISOString(), new Date(BASE.getTime() + 60000).toISOString())
})

test("el promedio es sobre el tiempo en marcha, no sobre el total", () => {
  // 1 km en 60 minutos de marcha, mas 60 minutos detenido. El promedio
  // en marcha es 1 km/h; sobre el total daria 0,5 y no describiria nada.
  const puntos = normalizeRoutePoints([punto(0, 20, 0), punto(60, 20, 1000), punto(120, 0, 1000)])
  const metricas = buildRouteReportMetrics(puntos, { maxGapMinutes: 120 })

  assert.equal(Math.round(metricas.averageMovingSpeed * 100) / 100, 1)
  assert.equal(metricas.movingMinutes, 60)
  assert.equal(metricas.stoppedMinutes, 60)
})

test("sin puntos no inventa metricas", () => {
  const metricas = buildRouteReportMetrics([])

  assert.equal(metricas.points, 0)
  assert.equal(metricas.distanceKm, 0)
  assert.equal(metricas.topSpeed, 0)
  assert.equal(metricas.averageMovingSpeed, 0)
  assert.equal(metricas.firstAt, null)
})

test("el color del trazado va de azul a naranja segun la velocidad", async () => {
  const { colorPorVelocidad } = await import("./routeSpeedMapImage.js")

  assert.equal(colorPorVelocidad(0, 120), "rgb(47, 111, 208)")
  assert.equal(colorPorVelocidad(120, 120), "rgb(255, 102, 0)")
  // Por encima del maximo no se pasa de naranja, y por debajo de cero no
  // se sale de azul: un dato raro no rompe la escala.
  assert.equal(colorPorVelocidad(400, 120), "rgb(255, 102, 0)")
  assert.equal(colorPorVelocidad(-10, 120), "rgb(47, 111, 208)")
  // Sin maximo conocido no se divide por cero.
  assert.equal(colorPorVelocidad(0, 0), "rgb(47, 111, 208)")
})
