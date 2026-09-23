import assert from "node:assert/strict"
import test from "node:test"

import { buildOfflineExportRows } from "./offlineExportModel.js"

const EQUIPO = {
  etiqueta: "Corte de alimentación",
  nombre: "PLFL53",
  patente: "ABCD12",
  imei: "866948060136291",
  ultimoReporte: "2026-09-22T14:03:11Z",
  segundosMudo: 22 * 3600,
  estadoAlCortarse: "Motor apagado",
  voltajeExterno: 0,
  voltajeBateria: 3.41,
  voltajeBateriaHabitual: 4.15,
  direccion: "Ruta 5 Sur, Lautaro",
  lat: -33.448,
  lng: -70.6702,
  altaEn: "2026-09-07T12:00:00Z",
}

test("la exportacion lleva fechas absolutas, no relativas", () => {
  const [f] = buildOfflineExportRows([EQUIPO])

  assert.equal(f.ultimoReporte, "22-09-2026 11:03:11")
  assert.equal(f.alta, "07-09-2026 09:00:00")
  assert.ok(!f.ultimoReporte.includes("Ayer"))
})

test("el tiempo mudo va igual, al lado de la fecha que lo hace verificable", () => {
  assert.equal(buildOfflineExportRows([EQUIPO])[0].tiempoMudo, "22 horas")
})

test("0 V de alimentacion es un dato y se exporta como tal", () => {
  // No "Sin dato": el equipo reporto cero, que es justamente la senal.
  assert.equal(buildOfflineExportRows([EQUIPO])[0].alimentacion, "0,00 V")
})

test("lo que el equipo no reporta dice Sin dato, nunca 0", () => {
  const [f] = buildOfflineExportRows([
    { ...EQUIPO, voltajeExterno: null, voltajeBateria: null, voltajeBateriaHabitual: null },
  ])

  assert.equal(f.alimentacion, "Sin dato")
  assert.equal(f.bateria, "Sin dato")
})

test("el que nunca reporto lo dice, no muestra una duracion vacia", () => {
  const [f] = buildOfflineExportRows([
    { ...EQUIPO, ultimoReporte: null, segundosMudo: null, direccion: null, lat: null, lng: null },
  ])

  assert.equal(f.ultimoReporte, "Nunca")
  assert.equal(f.tiempoMudo, "Nunca reportó")
  assert.equal(f.direccion, "Sin dirección resuelta")
  assert.equal(f.lat, "")
})
