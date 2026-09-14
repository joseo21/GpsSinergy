import assert from "node:assert/strict"
import test from "node:test"

import {
  MAINTENANCE_PDF_LAYOUT,
  buildMaintenanceDetailGroups,
  buildMaintenanceReportModel,
} from "./maintenanceReportModel.js"

const plan = (extra = {}) => ({
  id: String(Math.random()),
  name: "Cambio de aceite",
  typeId: "cambio-aceite",
  criterion: "odometro",
  status: "al-dia",
  remaining: 800,
  baseValue: 90000,
  nextAt: 100000,
  ...extra,
})

const fila = (extra = {}) => ({
  assetId: "1",
  assetName: "Camión 1",
  assetPatente: "ABCD12",
  odometerKm: 95099,
  engineHours: 1151,
  state: "moving",
  onRoute: true,
  speed: 91,
  status: "al-dia",
  planCount: 1,
  plans: [plan()],
  focusPlan: null,
  ...extra,
})

test("el informe sale por la portada operativa, no por el apaisado viejo", () => {
  const informe = buildMaintenanceReportModel({ rows: [fila()], fleetSize: 7 })

  assert.equal(informe.pdfLayout, MAINTENANCE_PDF_LAYOUT)
  // Ni "legacy-landscape" ni el de detenciones: el motor cae en la rama
  // generica, que es la que trae logo centrado y datos generales.
  assert.notEqual(informe.pdfLayout, "legacy-landscape")
  assert.notEqual(informe.pdfLayout, "stops-operational")
  assert.equal(informe.charts.enabled, false)
})

test("los cinco contadores del resumen, en orden de urgencia creciente", () => {
  const informe = buildMaintenanceReportModel({
    rows: [
      fila({ plans: [plan(), plan({ status: "vencida" })], planCount: 2 }),
      fila({ assetId: "2", plans: [plan({ status: "proxima" })] }),
    ],
    fleetSize: 7,
  })

  assert.deepEqual(
    informe.metrics.map((metrica) => [metrica.label, metrica.value]),
    [
      ["Vehiculos", "2"],
      ["Mantenciones", "3"],
      ["Al dia", "1"],
      ["Proximas", "1"],
      ["Vencidas", "1"],
    ],
  )
})

test("el detalle va en bloques por tipo, lo mas urgente primero", () => {
  const grupos = buildMaintenanceDetailGroups([
    fila({ plans: [plan({ typeId: "revision", name: "Revisión técnica" })] }),
    fila({
      assetId: "2",
      plans: [plan({ typeId: "frenos", name: "Frenos", status: "vencida" })],
    }),
  ])

  assert.deepEqual(
    grupos.map((grupo) => grupo.title),
    ["Frenos", "Revisión técnica"],
  )
  assert.match(grupos[0].subtitle, /1 vehiculo/)
  assert.match(grupos[0].subtitle, /1 vencidas/)
})

test("cada fila del detalle lleva su tono para que el motor la tiña", () => {
  const [grupo] = buildMaintenanceDetailGroups([
    fila({ plans: [plan({ status: "vencida", remaining: -800 })] }),
  ])

  assert.equal(grupo.rows[0].tone, "vencida")
  assert.equal(grupo.rows[0].values.faltante, "Vencido hace 800 km")
  assert.equal(grupo.rows[0].values.estado, "Vencida")
})

test("los vehiculos sin plan no se esconden: son un bloque al final", () => {
  const grupos = buildMaintenanceDetailGroups([
    fila(),
    fila({
      assetId: "2",
      assetName: "Camión 2",
      plans: [],
      planCount: 0,
      status: "sin-configurar",
    }),
  ])

  assert.equal(grupos.at(-1).title, "Sin mantencion configurada")
  assert.equal(grupos.at(-1).rows[0].values.faltante, "Sin plan cargado")
  assert.equal(grupos.at(-1).rows[0].tone, "sin-configurar")
})

test("con un tipo filtrado el detalle habla de ese tipo y no de todos", () => {
  const grupos = buildMaintenanceDetailGroups([
    fila({
      focusPlan: plan({ typeId: "frenos", name: "Frenos" }),
      typeFocused: true,
      plans: [plan(), plan({ typeId: "frenos", name: "Frenos" })],
    }),
  ])

  assert.deepEqual(
    grupos.map((grupo) => grupo.title),
    ["Frenos"],
  )
})

test("la cabecera repite el filtro y el pie lo repite con ella", () => {
  const informe = buildMaintenanceReportModel({
    rows: [fila()],
    fleetSize: 7,
    typeLabel: "Cambio de aceite",
    statusLabel: "Vencidas",
  })

  assert.match(informe.selectedAssetsSummary, /1 de 7 vehiculos/)
  assert.match(informe.selectedAssetsSummary, /mantencion "Cambio de aceite"/)
  assert.match(informe.selectedAssetsSummary, /estado "Vencidas"/)
})

test("sin filtros el informe lo dice, para no mentir por omision", () => {
  const informe = buildMaintenanceReportModel({ rows: [fila()], fleetSize: 7 })

  assert.match(informe.selectedAssetsSummary, /sin filtros/)
})

test("el equipo sin lectura deja la celda en guion, no en cero", () => {
  const informe = buildMaintenanceReportModel({
    rows: [fila({ odometerKm: null, engineHours: null })],
    fleetSize: 1,
  })

  assert.equal(informe.assets[0].odometro, "-")
  assert.equal(informe.assets[0].horas, "-")
})

test("la tabla de activos dice que esta haciendo cada vehiculo ahora", () => {
  const informe = buildMaintenanceReportModel({ rows: [fila()], fleetSize: 1 })

  assert.equal(informe.assets[0].equipo, "En ruta · 91 km/h")
})

test("se pueden apagar las secciones sin romper el informe", () => {
  const informe = buildMaintenanceReportModel({
    rows: [fila()],
    fleetSize: 1,
    includeAssets: false,
    includeDetail: false,
  })

  assert.deepEqual(informe.assets, [])
  assert.deepEqual(informe.detailGroups, [])
  assert.deepEqual(informe.rows, [])
  // El resumen sigue: es lo unico que no se puede sacar de un informe.
  assert.equal(informe.metrics.length, 5)
})

test("el nombre del archivo lleva la fecha", () => {
  const informe = buildMaintenanceReportModel({
    rows: [],
    generatedAt: new Date("2026-09-14T12:00:00Z"),
  })

  assert.equal(informe.filename, "mantenciones-flota-2026-09-14")
})
