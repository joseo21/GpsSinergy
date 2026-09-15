import assert from "node:assert/strict"
import test from "node:test"

import { buildAssetReportRenderModel } from "./assetReportRenderModelUtils.js"

/**
 * El total de kilometros de la vista previa.
 *
 * Sumaba la etiqueta de la columna "distancia", que cuando la fila no
 * tiene distancia propia cae al ODOMETRO ABSOLUTO del equipo. Con 201
 * viajes de camiones con 156.000 km de odometro, el reporte anunciaba
 * 31.393.707,6 km recorridos en una semana.
 */
const plantilla = { id: "viajes", reportTypeId: "route-history", name: "Reporte de viajes" }

const fila = (extra = {}) => ({
  id: String(Math.random()),
  asset: { id: "asset-1", patente: "ABCD12" },
  values: { fecha: "2026-09-14", patente: "ABCD12", ...extra.values },
  report: extra.report,
})

test("no suma el odometro absoluto como si fuera distancia recorrida", () => {
  // Tres filas sin distancia propia, con el odometro del camion en la
  // columna. El total no puede ser medio millon de kilometros.
  const modelo = buildAssetReportRenderModel({
    template: plantilla,
    reportColumns: [
      { key: "fecha", label: "Fecha" },
      { key: "odometro", label: "Odometro" },
    ],
    reportRows: [
      fila({ values: { odometro: "156.000,0 km" } }),
      fila({ values: { odometro: "156.100,0 km" } }),
      fila({ values: { odometro: "156.200,0 km" } }),
    ],
    dateFrom: "2026-09-08",
    dateTo: "2026-09-14",
  })

  const total = modelo.metrics.find((metrica) => metrica.label === "Km total")

  assert.equal(total.value, "-")
})

test("suma las distancias de cada viaje cuando las hay", () => {
  const modelo = buildAssetReportRenderModel({
    template: plantilla,
    reportColumns: [{ key: "fecha", label: "Fecha" }],
    reportRows: [
      fila({ report: { accumulatedDistanceKm: 120.5 } }),
      fila({ report: { accumulatedDistanceKm: 80.25 } }),
    ],
    dateFrom: "2026-09-08",
    dateTo: "2026-09-14",
  })

  const total = modelo.metrics.find((metrica) => metrica.label === "Km total")

  assert.equal(total.value, "200,8 km")
})

test("una fila sin distancia propia no arrastra el total de las que si la tienen", () => {
  const modelo = buildAssetReportRenderModel({
    template: plantilla,
    reportColumns: [
      { key: "fecha", label: "Fecha" },
      { key: "odometro", label: "Odometro" },
    ],
    reportRows: [
      fila({ report: { accumulatedDistanceKm: 50 } }),
      fila({ values: { odometro: "980.000,0 km" } }),
    ],
    dateFrom: "2026-09-08",
    dateTo: "2026-09-14",
  })

  const total = modelo.metrics.find((metrica) => metrica.label === "Km total")

  assert.equal(total.value, "50 km")
})
