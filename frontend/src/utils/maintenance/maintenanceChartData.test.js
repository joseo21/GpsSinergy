import assert from "node:assert/strict"
import test from "node:test"

import {
  MAINTENANCE_CHART_COLORS,
  buildCostByAsset,
  buildCostByMonth,
  buildDueProjection,
  buildStatusDistribution,
  buildTypeCoverage,
  buildCriterionMix,
  buildReadingGaps,
  buildUsageSeries,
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
    [
      fila({
        focusPlan: plan({ criterion: "fecha", remaining: 10 }),
        typeFocused: true,
        plans: [plan(), plan()],
      }),
    ],
    { usageRates: {}, range: "90" },
  )

  assert.equal(proyeccion.total, 1)
  assert.equal(proyeccion.unknown, 0)
})

test("cada equipo va en su unidad, y las dos series no se mezclan", () => {
  // Kilometros y horas no comparten escala. La retroexcavadora hace 12
  // km y trabaja 6 horas: en un eje de kilometros queda ultima cuando es
  // la que mas trabaja.
  const ritmos = indexUsageRates([
    { assetId: "1", kmPerDay: 285, hoursPerDay: 6.5 },
    { assetId: "2", kmPerDay: 110, hoursPerDay: null },
    { assetId: "3", kmPerDay: 12, hoursPerDay: 6 },
  ])
  const series = buildUsageSeries(
    [
      fila({ assetId: "1", assetPatente: "JKLP-34" }),
      fila({ assetId: "2", assetPatente: "NDPR-42" }),
      fila({ assetId: "3", assetPatente: "STLM-29" }),
    ],
    ritmos,
  )

  assert.deepEqual(
    series.km.items.map((item) => [item.label, item.value]),
    [
      ["JKLP-34", 285],
      ["NDPR-42", 110],
      ["STLM-29", 12],
    ],
  )
  assert.deepEqual(
    series.hours.items.map((item) => [item.label, item.value]),
    [
      ["JKLP-34", 6.5],
      ["STLM-29", 6],
    ],
  )
  assert.equal(series.km.unit, "km/día")
  assert.equal(series.hours.unit, "h/día")
})

test("el ranking dice cuantos quedaron afuera", () => {
  const filas = Array.from({ length: 14 }, (unused, indice) =>
    fila({ assetId: String(indice), assetPatente: `P-${indice}` }),
  )
  const ritmos = indexUsageRates(
    filas.map((item, indice) => ({ assetId: String(indice), kmPerDay: 10 + indice })),
  )

  const series = buildUsageSeries(filas, ritmos)

  assert.equal(series.km.items.length, 10)
  assert.equal(series.km.total, 14)
  assert.equal(series.km.truncated, 4)
})

test("un vehiculo sin odometro pero con todo por tiempo NO es una carencia", () => {
  // Es el bug que hacia sonar la alarma: estaba perfectamente cubierto y
  // el panel lo contaba como equipo que "no reporta".
  const huecos = buildReadingGaps(
    [
      fila({
        assetId: "1",
        assetPatente: "RHJK-07",
        plans: [plan({ criterion: "fecha", remaining: 120 })],
      }),
    ],
    {},
  )

  assert.equal(huecos.count, 0)
})

test("un plan por kilometraje sin odometro si es una carencia, y se dice cual", () => {
  const huecos = buildReadingGaps(
    [
      fila({ assetId: "1", assetPatente: "PGTS-83", plans: [plan({ criterion: "odometro" })] }),
      fila({ assetId: "2", assetPatente: "STLM-29", plans: [plan({ criterion: "horometro" })] }),
      // Este tiene el dato: no falta nada.
      fila({ assetId: "3", assetPatente: "JKLP-34", plans: [plan({ criterion: "odometro" })] }),
    ],
    indexUsageRates([{ assetId: "3", kmPerDay: 285 }]),
  )

  assert.equal(huecos.count, 2)
  assert.deepEqual(huecos.byCriterion, { odometro: 1, horometro: 1 })
  assert.deepEqual(huecos.items[0], { label: "PGTS-83", criteria: ["odometro"] })
})

test("la proyeccion desglosa que lectura falta, y nunca culpa a los planes por tiempo", () => {
  const proyeccion = buildDueProjection(
    [
      fila({ assetId: "1", plans: [plan({ criterion: "odometro" })] }),
      fila({ assetId: "2", plans: [plan({ criterion: "horometro", remaining: 40 })] }),
      fila({ assetId: "3", plans: [plan({ criterion: "fecha", remaining: 20 })] }),
    ],
    { usageRates: {}, range: "90" },
  )

  assert.equal(proyeccion.unknown, 2)
  assert.deepEqual(proyeccion.unknownByCriterion, { odometro: 1, horometro: 1 })
  // El plan por tiempo se ubico igual: no necesita que el equipo reporte.
  assert.equal(proyeccion.total, 1)
})

test("la mezcla por criterio cuenta planes, vehiculos y los que estan ciegos", () => {
  const mezcla = buildCriterionMix(
    [
      fila({
        assetId: "1",
        plans: [plan({ criterion: "odometro" }), plan({ criterion: "fecha", remaining: 90 })],
      }),
      fila({ assetId: "2", plans: [plan({ criterion: "odometro" })] }),
      fila({ assetId: "3", plans: [plan({ criterion: "horometro" })] }),
    ],
    indexUsageRates([{ assetId: "1", kmPerDay: 200 }]),
  )

  assert.deepEqual(
    mezcla.map((item) => [item.id, item.value, item.assetCount, item.blind]),
    [
      ["odometro", 2, 2, 1],
      ["horometro", 1, 1, 1],
      ["fecha", 1, 1, 0],
    ],
  )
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

test("sin filtro por tipo los graficos cuentan TODOS los planes del vehiculo", () => {
  // El bug: `focusPlan` es el mas urgente, elegido para mostrarlo en la
  // lista. Tomarlo como si fuera el unico dejaba afuera las otras
  // mantenciones del mismo camion, y la mezcla por criterio contaba un
  // plan por vehiculo en vez de todos.
  const filaConTres = {
    ...fila({
      assetId: "1",
      plans: [
        plan({ criterion: "odometro" }),
        plan({ criterion: "fecha", remaining: 90 }),
        plan({ criterion: "horometro", remaining: 40 }),
      ],
    }),
    focusPlan: plan({ criterion: "odometro" }),
    typeFocused: false,
  }

  const mezcla = buildCriterionMix([filaConTres], indexUsageRates([]))

  assert.equal(
    mezcla.reduce((suma, item) => suma + item.value, 0),
    3,
  )
})

test("con un tipo filtrado cuenta solo ese plan", () => {
  const filaEnfocada = {
    ...fila({ assetId: "1", plans: [plan(), plan({ criterion: "fecha", remaining: 90 })] }),
    focusPlan: plan({ criterion: "fecha", remaining: 90 }),
    typeFocused: true,
  }

  const mezcla = buildCriterionMix([filaEnfocada], indexUsageRates([]))

  assert.deepEqual(
    mezcla.map((item) => [item.id, item.value]),
    [["fecha", 1]],
  )
})
