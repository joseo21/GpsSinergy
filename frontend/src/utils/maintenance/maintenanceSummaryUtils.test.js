import assert from "node:assert/strict"
import test from "node:test"

import { buildActionBanner, buildCostSummary } from "./maintenanceSummaryUtils.js"

const fila = (status) => ({ assetId: String(Math.random()), status })

const plan = (extra = {}) => ({
  id: String(Math.random()),
  assetId: "1",
  name: "Cambio de aceite",
  typeId: "cambio-aceite",
  criterion: "odometro",
  status: "al-dia",
  remaining: 1000,
  ...extra,
})

test("cost summary compares months and refuses to invent a variation", () => {
  const hoy = new Date("2026-09-15T12:00:00Z")
  const resumen = buildCostSummary(
    [
      { status: "finalizada", closedAt: "2026-09-02T10:00:00Z", total: 120000 },
      { status: "finalizada", closedAt: "2026-08-10T10:00:00Z", total: 100000 },
      { status: "finalizada", closedAt: "2026-03-10T10:00:00Z", total: 50000 },
      // Abierta: todavía puede sumar repuestos.
      { status: "en-proceso", closedAt: null, total: 999999 },
    ],
    { today: hoy },
  )

  assert.equal(resumen.thisMonth, 120000)
  assert.equal(resumen.lastMonth, 100000)
  assert.equal(resumen.year, 270000)
  assert.equal(Math.round(resumen.delta * 100), 20)
})

test("with no previous month there is no percentage, not a fake +100%", () => {
  const resumen = buildCostSummary(
    [{ status: "finalizada", closedAt: "2026-09-02T10:00:00Z", total: 50000 }],
    { today: new Date("2026-09-15T12:00:00Z") },
  )

  assert.equal(resumen.delta, null)
})

test("the action banner leads with whatever is worst, not with a fixed metric", () => {
  const sinConfigurar = [fila("sin-configurar"), fila("sin-configurar"), fila("al-dia")]

  // Nada vencido todavía: lo que urge es que dos vehículos no tienen nada.
  const cobertura = buildActionBanner(sinConfigurar, [plan({ status: "al-dia" })])

  assert.equal(cobertura.level, "warning")
  assert.equal(cobertura.action, "types")
  assert.match(cobertura.title, /2 de 3 vehículos sin ninguna mantención/)

  // Con algo vencido, eso pasa al frente aunque siga faltando cobertura.
  const vencido = buildActionBanner(sinConfigurar, [
    plan({ assetId: "1", status: "vencida" }),
    plan({ assetId: "2", status: "vencida" }),
  ])

  assert.equal(vencido.level, "critical")
  assert.equal(vencido.action, "attention")
  assert.match(vencido.title, /2 mantenciones vencidas/)
  assert.match(vencido.detail, /2 vehículos/)
})

test("with everything configured and nothing due, the banner says so", () => {
  const banner = buildActionBanner([fila("al-dia")], [plan({ status: "al-dia" })])

  assert.equal(banner.level, "ok")
  assert.equal(banner.action, null)
  assert.match(banner.detail, /ninguno vencido/)
})

test("blind plans surface once coverage is solved", () => {
  const banner = buildActionBanner([fila("sin-lectura")], [plan({ status: "sin-lectura" })])

  assert.equal(banner.action, "blind")
  assert.match(banner.title, /1 plan sin lectura/)
})
