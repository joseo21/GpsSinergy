import assert from "node:assert/strict"
import test from "node:test"

import {
  ALCANCE_REBOTE_MS,
  crearAvisoDeAlcance,
  normalizarAlcance,
} from "./alcanceDelMapa.js"

const SANTIAGO = { norte: -33.4, sur: -33.5, este: -70.6, oeste: -70.7 }

/* Un socket falso y un temporizador que se dispara a mano. */
const armar = ({ readyState = 1 } = {}) => {
  const socket = { readyState, enviados: [], send: (t) => socket.enviados.push(JSON.parse(t)) }
  const pendientes = []
  const temporizador = {
    set: (cb) => pendientes.push(cb) - 1,
    clear: (i) => {
      pendientes[i] = null
    },
  }
  const aviso = crearAvisoDeAlcance({ getSocket: () => socket, temporizador })

  return { socket, aviso, correrRebote: () => pendientes.splice(0).forEach((cb) => cb?.()) }
}

test("normaliza los nombres en castellano y los de Leaflet", () => {
  assert.deepEqual(normalizarAlcance(SANTIAGO), SANTIAGO)
  assert.deepEqual(
    normalizarAlcance({ north: -33.4, south: -33.5, east: -70.6, west: -70.7 }),
    SANTIAGO,
  )
})

test("media caja no se manda", () => {
  // El servidor la rechazaria y el filtro quedaria en un estado que nadie
  // pidio: mejor no mandarla.
  assert.equal(normalizarAlcance({ norte: -33.4, sur: -33.5, este: -70.6 }), null)
  assert.equal(normalizarAlcance({ ...SANTIAGO, sur: null }), null)
  assert.equal(normalizarAlcance({ ...SANTIAGO, oeste: "abc" }), null)
  assert.equal(normalizarAlcance(null), null)
})

test("un cero es una coordenada valida, no un dato que falta", () => {
  // El ecuador y el meridiano de Greenwich son 0: descartarlos con un
  // `if (!valor)` seria el mismo error que Number(null) dando 0 al reves.
  assert.deepEqual(normalizarAlcance({ norte: 0, sur: 0, este: 0, oeste: 0 }), {
    norte: 0,
    sur: 0,
    este: 0,
    oeste: 0,
  })
})

test("el rebote manda UNA vez por mas movimientos que haya", () => {
  const { socket, aviso, correrRebote } = armar()

  aviso.programar(SANTIAGO)
  aviso.programar({ norte: -33.3, sur: -33.6, este: -70.5, oeste: -70.8 })
  aviso.programar({ norte: -33.2, sur: -33.7, este: -70.4, oeste: -70.9 })

  assert.equal(socket.enviados.length, 0, "nada antes del rebote")

  correrRebote()

  // La regresion que esto cuida: sin rebote, arrastrar el mapa haria que el
  // servidor contestara con una foto por cada evento, y mover el mapa
  // costaria mas trafico del que el alcance ahorra.
  assert.equal(socket.enviados.length, 1, "un solo envio para tres movimientos")
  assert.deepEqual(socket.enviados[0], {
    tipo: "alcance",
    norte: -33.2,
    sur: -33.7,
    este: -70.4,
    oeste: -70.9,
  })
})

test("sin socket abierto no se manda, y se puede reenviar despues", () => {
  const { socket, aviso, correrRebote } = armar({ readyState: 0 })

  aviso.programar(SANTIAGO)
  correrRebote()
  assert.equal(socket.enviados.length, 0)

  // Al abrir el socket, `enviarAhora` lo reenvia. Es lo que restaura el
  // filtro despues de una reconexion: el servidor OLVIDA el alcance al
  // cerrarse el socket, asi que sin esto volveria a mandar la flota entera.
  socket.readyState = 1
  assert.equal(aviso.enviarAhora(), true)
  assert.equal(socket.enviados.length, 1)
})

test("sin alcance previo, reenviar no manda nada", () => {
  const { socket, aviso } = armar()

  assert.equal(aviso.enviarAhora(), false)
  assert.equal(socket.enviados.length, 0)
})

test("cancelar evita el envio pendiente", () => {
  const { socket, aviso, correrRebote } = armar()

  aviso.programar(SANTIAGO)
  aviso.cancelar()
  correrRebote()

  assert.equal(socket.enviados.length, 0)
})

test("el rebote son 300 ms", () => {
  assert.equal(ALCANCE_REBOTE_MS, 300)
})
