import assert from "node:assert/strict"
import test from "node:test"

import {
  STATUS_CHART_COLORS,
  buildActionBanner,
  buildAttentionRows,
  buildDashboardCards,
  buildCostSummary,
  buildCriterionBreakdown,
  buildDashboardKpis,
  buildFleetComposition,
  buildTypeCoverage,
  buildUpcoming,
} from "./maintenanceChartUtils.js"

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

test("fleet composition drops empty states instead of drawing zero segments", () => {
  const serie = buildFleetComposition([fila("vencida"), fila("al-dia"), fila("al-dia")])

  assert.deepEqual(
    serie.map((item) => [item.id, item.value]),
    [
      ["vencida", 1],
      ["al-dia", 2],
    ],
  )
  assert.equal(
    serie.some((item) => item.value === 0),
    false,
  )
})

test("fleet composition keeps the urgency order, worst first", () => {
  const serie = buildFleetComposition([
    fila("al-dia"),
    fila("sin-configurar"),
    fila("vencida"),
    fila("proxima"),
  ])

  assert.deepEqual(
    serie.map((item) => item.id),
    ["vencida", "proxima", "al-dia", "sin-configurar"],
  )
})

test("every status has a colour and none repeats", () => {
  const colores = Object.values(STATUS_CHART_COLORS)

  assert.equal(colores.length, new Set(colores).size)
  assert.equal(STATUS_CHART_COLORS.vencida, "#d03b3b")
  assert.equal(STATUS_CHART_COLORS["al-dia"], "#0ca30c")
})

test("type coverage groups by type and counts the vehicles it reaches", () => {
  const cobertura = buildTypeCoverage(
    [
      plan({ assetId: "1", status: "al-dia" }),
      plan({ assetId: "2", status: "vencida" }),
      plan({
        typeId: "revision-tecnica",
        name: "Revisión técnica",
        assetId: "1",
        criterion: "fecha",
      }),
    ],
    { fleetSize: 6 },
  )

  const aceite = cobertura.find((tipo) => tipo.id === "cambio-aceite")

  assert.equal(aceite.total, 2)
  assert.equal(aceite.assetCount, 2)
  // Cuatro de los seis equipos no tienen este plan: eso es informacion,
  // no un hueco en la barra.
  assert.equal(aceite.uncovered, 4)
  assert.deepEqual(
    aceite.segments.map((segmento) => [segmento.id, segmento.value]),
    [
      ["vencida", 1],
      ["al-dia", 1],
    ],
  )
})

test("a plan created by hand is a type of its own, grouped by name", () => {
  // "Los tipos que se creen y agreguen al sistema": si alguien cargó
  // "Cambio de correa" en dos camiones, eso ES un tipo del sistema.
  const cobertura = buildTypeCoverage(
    [
      plan({ typeId: null, name: "Cambio de correa", assetId: "1" }),
      plan({ typeId: null, name: "cambio de correa", assetId: "2" }),
    ],
    { fleetSize: 4 },
  )

  assert.equal(cobertura.length, 1)
  assert.equal(cobertura[0].custom, true)
  assert.equal(cobertura[0].assetCount, 2)
})

test("types with overdue plans come first, whatever their coverage", () => {
  const cobertura = buildTypeCoverage(
    [
      plan({ typeId: "revision-tecnica", name: "Revisión", assetId: "1", status: "al-dia" }),
      plan({ typeId: "revision-tecnica", name: "Revisión", assetId: "2", status: "al-dia" }),
      plan({ typeId: "frenos", name: "Frenos", assetId: "3", status: "vencida" }),
    ],
    { fleetSize: 3 },
  )

  assert.deepEqual(
    cobertura.map((tipo) => tipo.label),
    ["Frenos", "Revisión"],
  )
})

test("two plans of the same type on one vehicle never over-cover the fleet", () => {
  const [tipo] = buildTypeCoverage([plan({ assetId: "1" }), plan({ assetId: "1" })], {
    fleetSize: 1,
  })

  assert.equal(tipo.assetCount, 1)
  assert.equal(tipo.uncovered, 0)
})

test("the criterion breakdown surfaces how many plans cannot be read", () => {
  const desglose = buildCriterionBreakdown([
    plan({ criterion: "odometro", status: "sin-lectura" }),
    plan({ criterion: "odometro", status: "al-dia" }),
    plan({ criterion: "fecha", status: "al-dia" }),
  ])

  assert.deepEqual(
    desglose.map((item) => [item.id, item.value, item.blind]),
    [
      ["fecha", 1, 0],
      ["odometro", 2, 1],
    ],
  )
})

test("upcoming lists only what needs doing, most urgent first", () => {
  const proximas = buildUpcoming([
    plan({ status: "al-dia", remaining: 5000 }),
    plan({ status: "vencida", remaining: -100 }),
    // En taller ya lo está atendiendo alguien: no es pendiente.
    plan({ status: "en-taller", remaining: -900 }),
    plan({ status: "proxima", remaining: 400 }),
    plan({ status: "vencida", remaining: -900 }),
  ])

  assert.deepEqual(
    proximas.map((item) => [item.status, item.remaining]),
    [
      ["vencida", -900],
      ["vencida", -100],
      ["proxima", 400],
    ],
  )
})

test("the dashboard leads with the maintenance programme, not the money", () => {
  const kpis = buildDashboardKpis(
    [fila("vencida"), fila("al-dia"), fila("sin-configurar")],
    [
      plan({ assetId: "1", status: "vencida" }),
      plan({ assetId: "1", typeId: "revision-tecnica", name: "Revisión", status: "proxima" }),
      plan({ assetId: "2", status: "sin-lectura" }),
    ],
    [{ status: "en-proceso" }, { status: "finalizada" }],
  )

  assert.equal(kpis.plans, 3)
  assert.equal(kpis.types, 2)
  assert.equal(kpis.coveredAssets, 2)
  assert.equal(kpis.fleetSize, 3)
  assert.equal(kpis.overdue, 1)
  assert.equal(kpis.dueSoon, 1)
  assert.equal(kpis.blind, 1)
  assert.equal(kpis.openOrders, 1)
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

test("the attention table lists plans, not vehicles", () => {
  // A un camión le pueden vencer dos cosas distintas: son dos trabajos.
  const filas = buildAttentionRows([
    plan({ assetId: "1", name: "Frenos", status: "vencida", remaining: -800 }),
    plan({ assetId: "1", name: "Aceite", status: "vencida", remaining: -100 }),
    plan({ assetId: "2", status: "al-dia", remaining: 9000 }),
    plan({ assetId: "3", status: "en-taller", remaining: -50 }),
  ])

  assert.deepEqual(
    filas.map((item) => item.name),
    ["Frenos", "Aceite", "Cambio de aceite"],
  )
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

test("each card carries the line that turns its number into a decision", () => {
  const hoy = new Date("2026-09-15T12:00:00Z")
  const tarjetas = buildDashboardCards(
    [
      plan({ assetId: "1", status: "vencida" }),
      plan({
        assetId: "1",
        name: "Frenos",
        status: "proxima",
        remaining: 400,
        assetName: "Camión 3",
      }),
      plan({ assetId: "2", name: "Aceite", status: "proxima", remaining: 900 }),
    ],
    [
      { status: "en-proceso", createdAt: "2026-09-11T10:00:00Z" },
      { status: "finalizada", closedAt: "2026-09-02T10:00:00Z", total: 50000 },
    ],
    { today: hoy },
  )

  const porId = Object.fromEntries(tarjetas.map((t) => [t.id, t]))

  assert.equal(porId.overdue.value, 1)
  assert.equal(porId.overdue.support, "en 1 vehículo")
  // La más urgente de las próximas, nombrada: sin eso el número no decide.
  assert.equal(porId["due-soon"].value, 2)
  assert.equal(porId["due-soon"].support, "la próxima: Frenos")
  assert.equal(porId.workshop.value, 1)
  assert.equal(porId.workshop.support, "la más vieja, hace 4 días")
  assert.equal(porId.cost.value, 50000)
})

test("a card with nothing to show says so instead of leaving the line empty", () => {
  const tarjetas = buildDashboardCards([], [], { today: new Date("2026-09-15T12:00:00Z") })

  assert.deepEqual(
    tarjetas.map((t) => t.support),
    [
      "ninguna vencida",
      "ninguna cerca",
      "sin órdenes abiertas",
      "sin mes anterior con qué comparar",
    ],
  )
  assert.equal(
    tarjetas.every((t) => t.action === null),
    true,
  )
})
