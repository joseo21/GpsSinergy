import assert from "node:assert/strict"
import test from "node:test"

import {
  MAINTENANCE_CHART_COLORS,
  buildCostByAsset,
  buildCostByMonth,
  buildDueProjection,
  buildStatusDistribution,
  buildTypeCoverage,
  buildUsageRanking,
  daysUntilDue,
  indexUsageRates,
} from "./maintenanceChartData.js"

const plan = (extra = {}) => ({
  id: String(Math.random()),
  name: "Cambio de aceite",
  typeId: "cambio-aceite",
  criterion: "odometro",
  status: "al-dia",
  remaining: 1000,
  ...extra,
})

const fila = (extra = {}) => ({
  assetId: "1",
  assetName: "Camión 1",
  assetPatente: "ABCD12",
  status: "al-dia",
  plans: [plan()],
  focusPlan: null,
  ...extra,
})

test("la distribucion no dibuja los estados en cero", () => {
  const serie = buildStatusDistribution([fila(), fila({ status: "vencida" }), fila()])

  assert.deepEqual(
    serie.map((item) => [item.id, item.value]),
    [
      ["vencida", 1],
      ["al-dia", 2],
    ],
  )
  assert.equal(serie[0].color, MAINTENANCE_CHART_COLORS.vencida)
})

test("la cobertura cuenta vehiculos, no planes, y dice cuantos faltan", () => {
  const cobertura = buildTypeCoverage(
    [
      fila({ assetId: "1", plans: [plan(), plan()] }),
      fila({ assetId: "2", plans: [plan()] }),
      fila({ assetId: "3", plans: [] }),
    ],
    { fleetSize: 7 },
  )

  assert.equal(cobertura.length, 1)
  // Dos planes del mismo tipo en un camion no cuentan dos veces.
  assert.equal(cobertura[0].covered, 2)
  assert.equal(cobertura[0].missing, 5)
})

test("un tipo con algo vencido se pinta por lo peor que tiene", () => {
  const [tipo] = buildTypeCoverage([fila({ plans: [plan({ status: "vencida" })] })], {
    fleetSize: 1,
  })

  assert.equal(tipo.color, MAINTENANCE_CHART_COLORS.vencida)
})

test("los dias hasta vencer salen del ritmo de uso cuando el plan es por odometro", () => {
  // 2.000 km por delante a 28,35 km/dia son 71 dias.
  assert.equal(daysUntilDue(plan({ remaining: 2000 }), { kmPerDay: 28.35 }), 71)
  assert.equal(daysUntilDue(plan({ criterion: "fecha", remaining: 45 }), undefined), 45)
  assert.equal(
    daysUntilDue(plan({ criterion: "horometro", remaining: 26 }), { hoursPerDay: 1.3 }),
    20,
  )
})

test("sin ritmo conocido no se sabe cuando vence, y eso no es no vencer", () => {
  assert.equal(daysUntilDue(plan({ remaining: 2000 }), undefined), null)
  assert.equal(daysUntilDue(plan({ remaining: 2000 }), { kmPerDay: 0 }), null)
  assert.equal(daysUntilDue(plan({ remaining: null }), { kmPerDay: 30 }), null)
})

test("la proyeccion reparte en bandas y separa lo que no se puede proyectar", () => {
  const ritmos = indexUsageRates([{ assetId: "1", kmPerDay: 100 }])
  const proyeccion = buildDueProjection(
    [
      fila({
        assetId: "1",
        plans: [
          plan({ remaining: -500 }),
          plan({ remaining: 1500 }),
          plan({ remaining: 5500 }),
          plan({ remaining: 8500 }),
          plan({ remaining: 20000 }),
        ],
      }),
      // Este no reporta odometro: sus planes no se pueden proyectar.
      fila({ assetId: "2", plans: [plan(), plan()] }),
    ],
    { usageRates: ritmos, range: "90" },
  )

  assert.deepEqual(
    proyeccion.buckets.map((cubeta) => [cubeta.label, cubeta.value]),
    [
      ["Ya vencidas", 1],
      ["Hasta 30 días", 1],
      ["30 a 60 días", 1],
      ["60 a 90 días", 1],
    ],
  )
  assert.equal(proyeccion.beyond, 1)
  assert.equal(proyeccion.unknown, 2)
  assert.equal(proyeccion.total, 4)
})

test("cambiar el rango cambia las bandas y mueve los planes de lugar", () => {
  const ritmos = indexUsageRates([{ assetId: "1", kmPerDay: 100 }])
  // 4.000 km a 100 km/dia son 40 dias.
  const filas = [fila({ assetId: "1", plans: [plan({ remaining: 4000 })] })]

  const quince = buildDueProjection(filas, { usageRates: ritmos, range: "15" })

  assert.equal(quince.total, 0)
  assert.equal(quince.beyond, 1)
  assert.deepEqual(
    quince.buckets.map((cubeta) => cubeta.label),
    ["Ya vencidas", "Hasta 5 días", "5 a 10 días", "10 a 15 días"],
  )

  const sesenta = buildDueProjection(filas, { usageRates: ritmos, range: "60" })

  assert.equal(sesenta.beyond, 0)
  assert.equal(sesenta.buckets.at(-1).value, 1)
})

test("los rangos largos se dicen en meses, no en un numero de dias que nadie lee", () => {
  const anio = buildDueProjection([], { range: "365" })

  assert.deepEqual(
    anio.buckets.map((cubeta) => cubeta.label),
    ["Ya vencidas", "Hasta 3 meses", "3 a 6 meses", "6 a 12 meses"],
  )
  assert.equal(anio.range.days, 365)
})

test("un rango desconocido cae en el trimestre en vez de romper", () => {
  const proyeccion = buildDueProjection([], { range: "inventado" })

  assert.equal(proyeccion.range.id, "90")
})

test("con un tipo filtrado la proyeccion mira ese plan y no todos", () => {
  const proyeccion = buildDueProjection(
    [fila({ focusPlan: plan({ criterion: "fecha", remaining: 10 }), plans: [plan(), plan()] })],
    { usageRates: {}, range: "90" },
  )

  assert.equal(proyeccion.total, 1)
  assert.equal(proyeccion.unknown, 0)
})

test("el ranking de uso ordena por km diarios y cuenta a los que no reportan", () => {
  const ritmos = indexUsageRates([
    { assetId: "1", kmPerDay: 28.35, hoursPerDay: 1.3, days: 10 },
    { assetId: "2", kmPerDay: 140.2, hoursPerDay: null, days: 30 },
  ])
  const ranking = buildUsageRanking(
    [
      fila({ assetId: "1", assetPatente: "ABCD12" }),
      fila({ assetId: "2", assetPatente: "XYZW98" }),
      fila({ assetId: "3", assetPatente: "", assetName: "863719067362203" }),
    ],
    ritmos,
  )

  assert.deepEqual(
    ranking.items.map((item) => [item.label, item.kmPerDay]),
    [
      ["XYZW98", 140.2],
      ["ABCD12", 28.35],
    ],
  )
  assert.equal(ranking.withoutRate, 1)
})

test("el gasto mensual rellena los meses sin movimiento, pero avisa si no hay nada", () => {
  const hoy = new Date("2026-09-14T12:00:00")
  const vacio = buildCostByMonth([], { today: hoy })

  assert.equal(vacio.hasData, false)
  assert.equal(vacio.items.length, 6)
  assert.equal(
    vacio.items.every((item) => item.value === 0),
    true,
  )

  const conDatos = buildCostByMonth(
    [
      { status: "finalizada", closedAt: "2026-09-02T10:00:00Z", total: 120000 },
      { status: "finalizada", closedAt: "2026-08-10T10:00:00Z", total: 100000 },
      // Abierta: no cuenta hasta que se cierre.
      { status: "en-proceso", closedAt: null, total: 999999 },
    ],
    { today: hoy },
  )

  assert.equal(conDatos.hasData, true)
  assert.equal(conDatos.closedOrders, 2)
  assert.equal(conDatos.items.at(-1).value, 120000)
  assert.equal(conDatos.items.at(-2).value, 100000)
})

test("el gasto por vehiculo ordena de mas caro a mas barato y descarta los ceros", () => {
  const resumen = buildCostByAsset([
    { status: "finalizada", assetPatente: "ABCD12", total: 50000 },
    { status: "finalizada", assetPatente: "XYZW98", total: 120000 },
    { status: "finalizada", assetPatente: "ABCD12", total: 30000 },
    { status: "finalizada", assetPatente: "LMNO45", total: 0 },
    { status: "en-proceso", assetPatente: "XYZW98", total: 999999 },
  ])

  assert.deepEqual(
    resumen.items.map((item) => [item.label, item.value]),
    [
      ["XYZW98", 120000],
      ["ABCD12", 80000],
    ],
  )
  assert.equal(resumen.hasData, true)
  assert.equal(buildCostByAsset([]).hasData, false)
})

test("el ranking dice cuantos quedaron afuera en vez de mostrar diez barras mudas", () => {
  const filas = Array.from({ length: 14 }, (unused, indice) =>
    fila({ assetId: String(indice), assetPatente: `P-${indice}` }),
  )
  const ritmos = indexUsageRates(
    filas.map((item, indice) => ({ assetId: String(indice), kmPerDay: 10 + indice })),
  )

  const ranking = buildUsageRanking(filas, ritmos)

  assert.equal(ranking.items.length, 10)
  assert.equal(ranking.withRate, 14)
  assert.equal(ranking.truncated, 4)
  assert.equal(ranking.withoutRate, 0)
})
