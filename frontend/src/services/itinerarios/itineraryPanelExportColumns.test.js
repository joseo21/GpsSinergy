import assert from "node:assert/strict"
import test from "node:test"

import {
  buildItineraryExportReportData,
  createItineraryExportContext,
  getItineraryExportColumnFlags,
} from "./itineraryPanelExportService.js"

const contextoCon = (assets, rows = []) => {
  return createItineraryExportContext({
    routeResult: { assets, rows },
    fromDate: "2026-09-08",
    toDate: "2026-09-14",
    generatedAt: "hoy",
  })
}

test("sin patente ni conductor cargados, las dos columnas se caen", () => {
  // La flota real: nombre igual al IMEI, ficha vacia.
  const contexto = contextoCon([
    { id: "1", displayName: "863719067362203", deviceId: "863719067362203" },
    { id: "2", displayName: "863719067669425", deviceId: "863719067669425" },
  ])

  assert.deepEqual(getItineraryExportColumnFlags(contexto), {
    patente: false,
    conductor: false,
  })
  assert.deepEqual(buildItineraryExportReportData(contexto).hiddenColumns, ["patent", "driver"])
})

test("basta un activo con patente para que la columna valga la pena", () => {
  const contexto = contextoCon([
    { id: "1", displayName: "Camión 1" },
    { id: "2", displayName: "Camión 2", patente: "ABCD12" },
  ])

  assert.equal(getItineraryExportColumnFlags(contexto).patente, true)
  assert.deepEqual(buildItineraryExportReportData(contexto).hiddenColumns, ["driver"])
})

test("un guion no es una patente", () => {
  // La API devuelve "-" para el conductor sin cargar, no cadena vacia.
  const contexto = contextoCon([{ id: "1", patente: "-", conductor: "-" }])

  assert.deepEqual(getItineraryExportColumnFlags(contexto), {
    patente: false,
    conductor: false,
  })
})

test("la patente puede venir en la fila aunque la ficha este vacia", () => {
  const contexto = contextoCon(
    [{ id: "1", displayName: "Camión 1" }],
    [{ assetId: "1", assetPatente: "ABCD12" }],
  )

  assert.equal(getItineraryExportColumnFlags(contexto).patente, true)
})

test("un equipo que se llama por su IMEI se imprime como en Flota: el IMEI entero", () => {
  // 20-11-2026: los informes nombran igual que la columna «Activo» de Flota.
  const contexto = contextoCon([
    { id: "1", displayName: "863719067362203", deviceId: "863719067362203" },
  ])

  assert.equal(buildItineraryExportReportData(contexto).assets[0].name, "863719067362203")
})
