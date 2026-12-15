import { strict as assert } from "node:assert"
import { test } from "node:test"

import { nombreDeDescarga, parteDeNombre } from "./nombreDeDescarga.js"

test("informe, empresa y periodo, sin tildes ni espacios", () => {
  assert.equal(
    nombreDeDescarga({ informe: "Horas de motor y ralentí — informe profesional", empresa: "Sinergy Interno",
      desde: "2026-12-08", hasta: "2026-12-14", extension: "pdf" }),
    "Horas-de-motor-y-ralenti-informe-profesional_Sinergy-Interno_2026-12-08_2026-12-14.pdf",
  )
})

test("la ñ, los simbolos y las fechas con hora", () => {
  assert.equal(parteDeNombre("Compañía  «Año» / 2"), "Compania-Ano-2")
  assert.equal(
    nombreDeDescarga({ informe: "Kilometraje diario", empresa: "Transportes Peña", desde: "2026-12-01T00:00:00", hasta: "2026-12-07", extension: ".xlsx" }),
    "Kilometraje-diario_Transportes-Pena_2026-12-01_2026-12-07.xlsx",
  )
})

test("sin empresa no deja un guion bajo de mas, y el programado dice cuando se genero", () => {
  assert.equal(nombreDeDescarga({ informe: "Viajes", desde: "2026-12-01", hasta: "2026-12-02", extension: "pdf" }), "Viajes_2026-12-01_2026-12-02.pdf")
  assert.equal(
    nombreDeDescarga({ informe: "Viajes", empresa: "Sinergy", desde: "2026-12-01", hasta: "2026-12-02", generado: "2026-12-15 03:00", extension: "pdf" }),
    "Viajes_Sinergy_2026-12-01_2026-12-02_generado-2026-12-15-03-00.pdf",
  )
})
