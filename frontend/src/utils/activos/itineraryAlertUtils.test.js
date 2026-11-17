import assert from "node:assert/strict"
import test from "node:test"

import { idDeEquipo, inicioDeLaAlerta, tramoDeLaAlerta } from "./itineraryAlertUtils.js"

/*
 * EL TRAMO DE LA ALERTA SOBRE EL RECORRIDO.
 *
 * Es lo único de este módulo que se puede equivocar en silencio: un corte
 * mal hecho dibuja un tramo resaltado al lado del camino, o uno que no
 * corresponde a la alerta, y en el mapa las dos cosas se ven igual de
 * plausibles. Lo demás --el filtro, la cuenta-- se nota al mirar.
 *
 *     node --test src/composables/activos/itinerarios/useItineraryAlertas.test.js
 */

const punto = (minuto, lat = -33.3, lng = -70.5) => ({
  id: `p-${minuto}`,
  timestamp: `2026-10-22T14:${String(minuto).padStart(2, "0")}:00.000Z`,
  lat,
  lng,
})

const recorrido = [punto(0), punto(1), punto(2), punto(3), punto(4), punto(5), punto(6)]

const alerta = {
  id: "7",
  inicio: "2026-10-22T14:02:00.000Z",
  fin: "2026-10-22T14:04:00.000Z",
  posicion: {
    inicio: { lat: -33.1, lng: -70.1 },
    fin: { lat: -33.2, lng: -70.2 },
  },
}

test("el tramo son los puntos del recorrido entre el inicio y el fin", () => {
  const { puntos, aproximado } = tramoDeLaAlerta(alerta, recorrido)

  assert.equal(aproximado, false, "con telemetría el trazo es real, no aproximado")
  assert.deepEqual(
    puntos.map((p) => p.id),
    ["p-2", "p-3", "p-4"],
    "los extremos ENTRAN: el punto del instante de inicio es parte del tramo",
  )
})

test("el marcador va en el PRIMER punto del tramo, no en la posición guardada", () => {
  /*
   * Mientras la telemetría exista, el marcador tiene que caer sobre el
   * trazo dibujado. Si saliera de `posicion.inicio` quedaría a unos
   * metros --o a cien, con un punto que llegó tarde-- y se vería como un
   * error del mapa.
   */
  assert.equal(inicioDeLaAlerta(alerta, recorrido).id, "p-2")
})

test("sin puntos cae a la posición guardada y lo DICE", () => {
  const { puntos, aproximado } = tramoDeLaAlerta(alerta, [])

  assert.equal(aproximado, true, "el que dibuja tiene que saber que es una recta")
  assert.deepEqual(puntos, [alerta.posicion.inicio, alerta.posicion.fin])
})

test("un solo punto adentro también cae al respaldo: con uno no hay línea", () => {
  /*
   * Un tramo de dos minutos en un equipo que reporta cada cinco puede
   * tener UN punto adentro. Dibujar una polilínea de un punto no dibuja
   * nada, así que se usa la posición guardada, que sí tiene dos.
   */
  const corto = { ...alerta, fin: "2026-10-22T14:02:30.000Z" }
  const { puntos, aproximado } = tramoDeLaAlerta(corto, recorrido)

  assert.equal(aproximado, true)
  assert.equal(puntos.length, 2)
})

test("sin telemetría y sin posición no se inventa un punto", () => {
  const sinPosicion = { ...alerta, posicion: { inicio: null, fin: null } }
  const { puntos } = tramoDeLaAlerta(sinPosicion, [])

  assert.deepEqual(puntos, [], "una alerta vieja sin posición no se dibuja")
  assert.equal(inicioDeLaAlerta(sinPosicion, []), null)
})

test("con solo el inicio guardado se dibuja el marcador y nada más", () => {
  const soloInicio = {
    ...alerta,
    posicion: { inicio: { lat: -33.1, lng: -70.1 }, fin: null },
  }
  const { puntos, aproximado } = tramoDeLaAlerta(soloInicio, [])

  assert.equal(aproximado, true)
  assert.equal(puntos.length, 1, "un punto: marcador sí, línea no")
})

test("una fila sin instante no entra en ningún tramo", () => {
  const conBasura = [...recorrido, { id: "p-x", timestamp: "", lat: -33.3, lng: -70.5 }]
  const { puntos } = tramoDeLaAlerta(alerta, conBasura)

  assert.ok(
    !puntos.some((p) => p.id === "p-x"),
    "un punto sin hora no se puede ubicar en el tiempo, así que no se incluye",
  )
})

/*
 * EL ID DEL EQUIPO, que es lo que se equivocó la primera vez.
 *
 * `deviceId` en esta plataforma es el IMEI, no el `device_id`, y pedir
 * las alertas con un IMEI no da error: da CERO alertas. Lo encontró
 * `itinerario_alertas.mjs`, no la revisión del código -- los dos campos
 * se llaman parecido y los dos traen un número largo.
 */
test("el id del equipo sale de dbId o del id del activo, nunca del IMEI", () => {
  assert.equal(idDeEquipo({ id: "asset-11", dbId: 11 }), "11")
  assert.equal(idDeEquipo({ id: "asset-11" }), "11", "del `asset-<id>` cuando no hay dbId")
  assert.equal(idDeEquipo({ id: "7" }), "7")
  assert.equal(
    idDeEquipo({ id: "asset-3", dbId: 3, deviceId: "865124072000001" }),
    "3",
    "el IMEI está ahí al lado y NO se usa",
  )
  assert.equal(idDeEquipo(null), "", "sin activo no se inventa un id")
  assert.equal(idDeEquipo({ id: "Selección múltiple" }), "", "ni de un rótulo")
})
