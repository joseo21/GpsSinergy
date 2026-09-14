import assert from "node:assert/strict"
import test from "node:test"

import {
  MAINTENANCE_EXPORT_COLUMNS,
  buildMaintenanceExportContext,
  buildMaintenanceExportFilename,
  buildMaintenanceExportRows,
} from "./maintenanceExportUtils.js"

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
  planCount: 2,
  focusPlan: { name: "Cambio de aceite", criterion: "odometro", remaining: 800 },
  plans: [],
  ...extra,
})

test("el odometro y las horas salen como numeros, no como texto", () => {
  // Un Excel con "95.099 km" en la celda no se suma ni se ordena, que es
  // la unica razon por la que alguien pide un Excel.
  const [row] = buildMaintenanceExportRows([fila()])

  assert.equal(row.odometro, 95099)
  assert.equal(row.horas, 1151)
  assert.equal(typeof row.odometro, "number")
})

test("un equipo sin lectura exporta vacio, no cero", () => {
  const [row] = buildMaintenanceExportRows([fila({ odometerKm: null, engineHours: null })])

  assert.equal(row.odometro, null)
  assert.equal(row.horas, null)
})

test("cada fila dice que esta haciendo el vehiculo", () => {
  const conVelocidad = buildMaintenanceExportRows([fila()])[0]
  const detenido = buildMaintenanceExportRows([
    fila({ onRoute: false, state: "stopped", speed: 0 }),
  ])[0]
  const desconocido = buildMaintenanceExportRows([fila({ onRoute: false, state: null })])[0]

  assert.equal(conVelocidad.equipo, "En ruta · 91 km/h")
  assert.equal(detenido.equipo, "Detenido")
  assert.equal(desconocido.equipo, "Sin reporte")
})

test("un vehiculo sin plan lo dice en vez de dejar la celda vacia", () => {
  const [row] = buildMaintenanceExportRows([
    fila({ focusPlan: null, nextPlan: null, status: "sin-configurar", planCount: 0 }),
  ])

  assert.equal(row.mantencion, "Sin mantención configurada")
  assert.equal(row.estado, "Sin configurar")
  assert.equal(row.restante, "—")
})

test("sin patente se dice, no se inventa", () => {
  const [row] = buildMaintenanceExportRows([
    fila({ assetPatente: "", assetName: "863719067362203" }),
  ])

  assert.equal(row.patente, "Sin patente")
  assert.equal(row.vehiculo, "863719067362203")
})

test("la cabecera del archivo repite el filtro que estaba puesto", () => {
  const contexto = buildMaintenanceExportContext({
    rows: [fila(), fila({ status: "vencida" })],
    fleetSize: 7,
    typeLabel: "Cambio de aceite",
    statusLabel: "Vencidas",
    generatedAt: new Date("2026-09-14T15:30:00"),
  })

  assert.match(contexto.subtitle, /2 de 7 vehículos/)
  assert.match(contexto.subtitle, /mantención “Cambio de aceite”/)
  assert.match(contexto.subtitle, /estado “Vencidas”/)
  assert.equal(contexto.breakdown, "1 vencidas · 1 al día")
  assert.equal(contexto.rowCount, 2)
})

test("sin filtros la cabecera lo dice igual, para que el archivo no mienta por omision", () => {
  const contexto = buildMaintenanceExportContext({ rows: [fila()], fleetSize: 7 })

  assert.match(contexto.subtitle, /1 de 7 vehículos · sin filtros/)
})

test("el nombre del archivo lleva la fecha, no un correlativo", () => {
  assert.equal(
    buildMaintenanceExportFilename("xlsx", new Date("2026-09-14T10:00:00")),
    "mantenciones-flota-2026-09-14.xlsx",
  )
})

test("las columnas numericas estan marcadas para que el Excel las alinee", () => {
  const numericas = MAINTENANCE_EXPORT_COLUMNS.filter((columna) => columna.numeric).map(
    (columna) => columna.key,
  )

  assert.deepEqual(numericas, ["odometro", "horas", "planes"])
})
