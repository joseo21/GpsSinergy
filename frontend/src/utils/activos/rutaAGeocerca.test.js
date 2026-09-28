import assert from "node:assert/strict"
import test from "node:test"

import {
  MAX_METROS_A_CALLE,
  MENSAJES,
  MOTIVOS,
  MULTIPLICADOR_POR_TIPO,
  TIPOS_CON_RESTRICCIONES,
  ajustarDuracion,
  candidatosDeDestino,
  centroDeGeocerca,
  formatearDistancia,
  formatearDuracion,
  ordenarGeocercasPorCercania,
  posicionDelVehiculo,
  resumenDeRuta,
} from "./rutaAGeocerca.js"

const SANTIAGO = { lat: -33.4489, lng: -70.6693 }

test("el resumen es el formato acordado", () => {
  const r = resumenDeRuta({ distanceMeters: 18420, durationSeconds: 1500, assetType: "car" })

  assert.equal(r.resumen, "18,4 km · 25 min aprox.")
  assert.equal(r.distancia, "18,4 km")
})

test("los kilometros van con UN decimal y coma", () => {
  assert.equal(formatearDistancia(18420), "18,4 km")
  assert.equal(formatearDistancia(1000), "1,0 km")
  assert.equal(formatearDistancia(123456), "123,5 km")
  // Debajo del kilometro, metros: "0,8 km" para 840 m es menos claro.
  assert.equal(formatearDistancia(840), "840 m")
  assert.equal(formatearDistancia(null), "-")
})

test("el tiempo pasa a horas cuando corresponde", () => {
  assert.equal(formatearDuracion(1500), "25 min")
  assert.equal(formatearDuracion(8100), "2 h 15 min")
  // Nunca "0 min": una ruta de 20 segundos sigue siendo un minuto.
  assert.equal(formatearDuracion(20), "1 min")
  assert.equal(formatearDuracion(null), "-")
})

test("una distancia o un tiempo AUSENTES no valen cero", () => {
  /*
   * `Number(null)` es 0, asi que sin guarda una distancia ausente se muestra
   * como "0 m" -- un numero que parece medido y no lo esta. Se volvio a
   * escribir el bug en este mismo archivo y lo detecto la prueba del formato.
   */
  for (const vacio of [null, undefined, "", "abc", Number.NaN]) {
    assert.equal(formatearDistancia(vacio), "-", `distancia ${String(vacio)}`)
    assert.equal(formatearDuracion(vacio), "-", `duracion ${String(vacio)}`)
  }
  // Y un cero DE VERDAD sigue siendo cero: el vehiculo ya esta ahi.
  assert.equal(formatearDistancia(0), "0 m")
  assert.equal(ajustarDuracion(null, "truck").segundos, null)
})

test("el tiempo se ajusta por tipo de activo", () => {
  const base = 1500

  assert.equal(ajustarDuracion(base, "car").segundos, 1500)
  assert.equal(ajustarDuracion(base, "bus").segundos, 1800)
  assert.equal(ajustarDuracion(base, "truck").segundos, 1950)
  assert.equal(ajustarDuracion(base, "trailer").segundos, 2175)
  // El perfil de OSRM es de auto: un bus o un camion tardan mas.
  assert.ok(MULTIPLICADOR_POR_TIPO.truck > MULTIPLICADOR_POR_TIPO.car)
  assert.ok(MULTIPLICADOR_POR_TIPO.trailer > MULTIPLICADOR_POR_TIPO.truck)
})

test("un tipo desconocido NO se penaliza, y se avisa", () => {
  // Asumir 1,45 sobre un activo del que no sabemos nada daria un tiempo
  // inventado. Se asume auto y el panel lo dice.
  for (const tipo of [null, undefined, "", "moto", "lancha"]) {
    const a = ajustarDuracion(1500, tipo)

    assert.equal(a.segundos, 1500, `${String(tipo)} se penalizo`)
    assert.equal(a.asumeAuto, true)
  }
  assert.ok(resumenDeRuta({ distanceMeters: 1000, durationSeconds: 60 }).notas.some((n) =>
    n.includes("se asume auto"),
  ))
})

test("el tiempo SIEMPRE dice que es un estimado sin trafico", () => {
  for (const tipo of ["car", "bus", "truck", "trailer", null]) {
    const notas = resumenDeRuta({ distanceMeters: 1000, durationSeconds: 600, assetType: tipo }).notas

    assert.ok(
      notas.some((n) => n.toLowerCase().includes("sin tráfico")),
      `falta el aviso de trafico para ${String(tipo)}`,
    )
  }
})

test("camion y remolque avisan que la ruta NO considera peso ni altura", () => {
  // El multiplicador corrige el TIEMPO, no la RUTA: el perfil de auto puede
  // mandar un camion por un puente con limite de peso. El aviso es la unica
  // proteccion que tenemos hasta que haya un perfil de camion.
  /*
   * Los tipos se nombran ANTES de iterar. Con solo el bucle, vaciar
   * TIPOS_CON_RESTRICCIONES hacia que la prueba pasara sola: `for` sobre un
   * array vacio no ejecuta nada y `assert` nunca corre. Es el mismo vacio que
   * ya dejo pasar defectos tres veces en este proyecto.
   */
  assert.ok(TIPOS_CON_RESTRICCIONES.includes("truck"), "falta truck en la lista")
  assert.ok(TIPOS_CON_RESTRICCIONES.includes("trailer"), "falta trailer en la lista")

  for (const tipo of TIPOS_CON_RESTRICCIONES) {
    const notas = resumenDeRuta({ distanceMeters: 1000, durationSeconds: 600, assetType: tipo }).notas

    assert.ok(
      notas.some((n) => n.includes("peso") && n.includes("altura")),
      `falta el aviso de restricciones para ${tipo}`,
    )
  }
  // Y un auto NO lo lleva: un aviso que sale siempre no se lee.
  const auto = resumenDeRuta({ distanceMeters: 1000, durationSeconds: 600, assetType: "car" }).notas

  assert.ok(!auto.some((n) => n.includes("peso")))
})

test("un vehiculo sin posicion valida no rutea", () => {
  assert.equal(posicionDelVehiculo({}), null)
  assert.equal(posicionDelVehiculo({ lat: null, lng: -70.6 }), null)
  assert.equal(posicionDelVehiculo({ lat: 0, lng: 0 }), null, "el (0,0) del golfo de Guinea")
  assert.equal(posicionDelVehiculo({ lat: 500, lng: -70.6 }), null)
  // Un punto sin fix rutea desde donde el vehiculo no esta, y eso es peor
  // que no dibujar nada.
  assert.equal(posicionDelVehiculo({ ...SANTIAGO, gpsFix: "Sin fix" }), null)
  assert.equal(posicionDelVehiculo({ ...SANTIAGO, gpsFix: false }), null)
  assert.deepEqual(posicionDelVehiculo({ ...SANTIAGO, gpsFix: "Fix 3D" }), SANTIAGO)
  assert.deepEqual(posicionDelVehiculo(SANTIAGO), SANTIAGO, "sin fix declarado se acepta")
})

test("las geocercas se ordenan por cercania y las inactivas quedan afuera", () => {
  const lejos = { id: 1, nombre: "Puerto Montt", center: { lat: -41.47, lng: -72.94 }, radius: 300 }
  const cerca = { id: 2, nombre: "Maipu", center: { lat: -33.51, lng: -70.76 }, radius: 300 }
  const media = { id: 3, nombre: "Rancagua", center: { lat: -34.17, lng: -70.74 }, radius: 300 }
  const apagada = { id: 4, nombre: "Apagada", center: SANTIAGO, radius: 300, activo: false }

  const orden = ordenarGeocercasPorCercania([lejos, media, cerca, apagada], SANTIAGO)

  assert.deepEqual(orden.map((o) => o.geocerca.id), [2, 3, 1])
  assert.ok(orden[0].metros < orden[1].metros)
  assert.ok(!orden.some((o) => o.geocerca.id === 4), "una geocerca inactiva se ofrecio")
})

test("el destino NO es el centro geometrico", () => {
  const circulo = { tipo: "circle", center: { lat: -38.7359, lng: -72.5904 }, radius: 300 }
  const candidatos = candidatosDeDestino(circulo, { lat: -38.7, lng: -72.55 })

  // El centro de una bodega cae en medio de la nave y ahi no llega ninguna
  // calle: se prueban puntos del BORDE primero.
  const centro = centroDeGeocerca(circulo)

  assert.notDeepEqual(candidatos[0], centro, "el primer candidato es el centro")
  assert.deepEqual(candidatos.at(-1), centro, "el centro tiene que quedar ULTIMO, como red")
  assert.equal(candidatos.length, 17, "16 puntos de borde + el centro")
})

test("el primer candidato es el mas cercano al vehiculo", () => {
  const circulo = { tipo: "circle", center: { lat: -38.7359, lng: -72.5904 }, radius: 1000 }
  const desdeElNorte = candidatosDeDestino(circulo, { lat: -38.70, lng: -72.5904 })
  const desdeElSur = candidatosDeDestino(circulo, { lat: -38.78, lng: -72.5904 })

  assert.ok(desdeElNorte[0].lat > circulo.center.lat, "viniendo del norte entra por el norte")
  assert.ok(desdeElSur[0].lat < circulo.center.lat, "viniendo del sur entra por el sur")
})

test("un poligono prueba vertices y puntos medios", () => {
  const poligono = {
    tipo: "polygon",
    coordinates: [
      { lat: -33.44, lng: -70.66 },
      { lat: -33.44, lng: -70.65 },
      { lat: -33.45, lng: -70.65 },
      { lat: -33.45, lng: -70.66 },
    ],
  }
  const c = candidatosDeDestino(poligono, SANTIAGO)

  // 4 vertices + 3 puntos medios + el centro. En un poligono grande el acceso
  // suele estar en medio de un lado, no en un vertice.
  assert.equal(c.length, 8)
})

test("una geocerca sin geometria no da candidatos", () => {
  assert.deepEqual(candidatosDeDestino({}, SANTIAGO), [])
  assert.deepEqual(candidatosDeDestino({ coordinates: [] }, SANTIAGO), [])
  assert.equal(centroDeGeocerca({}), null)
})

test("los tres mensajes de error dicen QUE pasa, no 'no se pudo'", () => {
  assert.equal(Object.keys(MOTIVOS).length, 4)
  for (const motivo of Object.values(MOTIVOS)) {
    const m = MENSAJES[motivo]

    assert.ok(m, `falta el mensaje de ${motivo}`)
    assert.ok(m.length > 25, `el mensaje de ${motivo} es demasiado corto: ${m}`)
  }
  // Nunca una linea recta: el mensaje tiene que decir que NO hay ruta.
  assert.ok(MENSAJES[MOTIVOS.SIN_RUTA].includes("No hay ruta"))
  assert.ok(MENSAJES[MOTIVOS.SIN_POSICION].includes("no tiene posición"))
  assert.ok(MENSAJES[MOTIVOS.VEHICULO_LEJOS].includes("60 m"))
})

test("el umbral de calle es el mismo que el mensaje dice", () => {
  // Si el numero del mensaje y el del codigo se separan, el usuario lee una
  // distancia y el sistema aplica otra.
  assert.equal(MAX_METROS_A_CALLE, 60)
  assert.ok(MENSAJES[MOTIVOS.VEHICULO_LEJOS].includes(String(MAX_METROS_A_CALLE)))
})
