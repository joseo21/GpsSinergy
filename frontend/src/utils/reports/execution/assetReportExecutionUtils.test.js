import assert from "node:assert/strict"
import test from "node:test"

import {
  buildAssetReportRows,
  createReportColumns,
  REPORT_REALTIME_COLUMN_KEYS,
} from "../execution/assetReportExecutionUtils.js"
import {
  dropUnconfiguredAssetColumns,
  getPdfHiddenReportColumns,
  getPdfVisibleReportColumns,
} from "./assetReportColumnUtils.js"
import {
  createAssetReportExcelBuffer,
  exportAssetReportPdf,
} from "../export/assetReportExportUtils.js"
import { getRouteTripMapRoutes } from "../route-map/routeTripMapRouteUtils.js"
import { dedupeRowsWithSameValues } from "./assetReportRowPostProcessingUtils.js"

test("asset report columns respect the selected template variables", () => {
  const reportColumns = createReportColumns({
    columns: ["patente", "vehiculo", "ultimoDato"],
  })
  const reportColumnKeys = reportColumns.map((column) => column.key)

  assert.deepEqual(reportColumnKeys, ["fecha", "patente", "vehiculo", "ultimoDato"])
  assert.equal(reportColumnKeys.includes("deviceId"), false)
  assert.equal(reportColumnKeys.includes("canRpm"), false)
  assert.equal(reportColumnKeys.includes("address"), false)
})

test("patente and conductor drop out when no selected asset has them configured", () => {
  const reportColumns = createReportColumns({
    columns: ["patente", "vehiculo", "conductor", "velocidad"],
  })
  const assets = [
    { id: "1", nombrePantalla: "Camion 1", deviceId: "DEV-1" },
    { id: "2", nombrePantalla: "Camion 2", deviceId: "DEV-2", patente: "  ", conductor: "-" },
  ]
  const columnKeys = dropUnconfiguredAssetColumns(reportColumns, assets).map((column) => column.key)

  assert.deepEqual(columnKeys, ["fecha", "vehiculo", "velocidad"])
})

test("patente stays when at least one selected asset has it configured", () => {
  const reportColumns = createReportColumns({
    columns: ["patente", "vehiculo", "conductor"],
  })
  const assets = [
    { id: "1", nombrePantalla: "Camion 1", deviceId: "DEV-1" },
    { id: "2", nombrePantalla: "Camion 2", deviceId: "DEV-2", patente: "AA-10" },
  ]
  const columnKeys = dropUnconfiguredAssetColumns(reportColumns, assets).map((column) => column.key)

  assert.deepEqual(columnKeys, ["fecha", "patente", "vehiculo"])
})

test("columns are left untouched when there are no assets to judge", () => {
  const reportColumns = createReportColumns({
    columns: ["patente", "vehiculo", "conductor"],
  })

  assert.deepEqual(dropUnconfiguredAssetColumns(reportColumns, []), reportColumns)
})

test("pdf report columns keep a compact readable subset", () => {
  const reportColumns = createReportColumns({
    columns: [
      "patente",
      "vehiculo",
      "deviceId",
      "conductor",
      "estado",
      "ultimoDato",
      "velocidad",
      "address",
      "gpsSatellites",
    ],
  })
  const visibleColumnKeys = getPdfVisibleReportColumns(reportColumns).map((column) => column.key)
  const hiddenColumnKeys = getPdfHiddenReportColumns(reportColumns).map((column) => column.key)

  assert.deepEqual(visibleColumnKeys, [
    "fecha",
    "patente",
    "vehiculo",
    "deviceId",
    "conductor",
    "estado",
  ])
  assert.deepEqual(hiddenColumnKeys, ["ultimoDato", "velocidad", "address", "gpsSatellites"])
})

test("idle-time report columns keep the operational ralenti fields", () => {
  const reportColumns = createReportColumns({
    reportTypeId: "idle-time",
    eventRuleIds: ["idle"],
    columns: ["patente", "vehiculo", "conductor", "duracion", "ultimoDato"],
  })
  const reportColumnKeys = reportColumns.map((column) => column.key)

  assert.deepEqual(reportColumnKeys, [
    "fecha",
    "timestamp",
    "patente",
    "duracion",
    "vehiculo",
    "conductor",
    "ultimoDato",
  ])
})

test("custom ralenti report columns use the same operational fields", () => {
  const reportColumns = createReportColumns({
    name: "Reporte de ralenti",
    eventRuleIds: ["idle"],
    columns: ["patente", "vehiculo", "conductor", "duracion", "ultimoDato"],
  })
  const reportColumnKeys = reportColumns.map((column) => column.key)

  assert.deepEqual(reportColumnKeys, [
    "fecha",
    "timestamp",
    "patente",
    "duracion",
    "vehiculo",
    "conductor",
    "ultimoDato",
  ])
})

test("geofence reports use pass-through and dwell time columns", () => {
  const reportColumns = createReportColumns({
    reportTypeId: "geofences",
    eventRuleIds: ["geofence"],
    columns: ["patente", "vehiculo", "geocerca", "evento", "ultimoDato"],
  })
  const reportColumnKeys = reportColumns.map((column) => column.key)

  assert.deepEqual(reportColumnKeys, [
    "fecha",
    "timestamp",
    "patente",
    "vehiculo",
    "geocerca",
    "geofenceEntryTime",
    "geofenceExitTime",
    "evento",
    "duracion",
    "ultimoDato",
  ])
})

test("route-history reports use configured trip columns even when idle is enabled", () => {
  const reportColumns = createReportColumns({
    reportTypeId: "route-history",
    eventRuleIds: ["movement", "stops", "idle"],
    columns: [
      "fecha",
      "patente",
      "vehiculo",
      "tripStart",
      "tripEnd",
      "tripDistanceKm",
      "tripEvents",
    ],
  })
  const reportColumnKeys = reportColumns.map((column) => column.key)

  assert.deepEqual(reportColumnKeys, [
    "fecha",
    "patente",
    "vehiculo",
    "tripStart",
    "tripEnd",
    "tripDistanceKm",
    "tripEvents",
  ])
})

test("route-history reports fall back to full trip columns when the template has no columns", () => {
  const reportColumns = createReportColumns({
    reportTypeId: "route-history",
    eventRuleIds: ["movement", "stops", "idle"],
    columns: [],
  })
  const reportColumnKeys = reportColumns.map((column) => column.key)

  assert.deepEqual(reportColumnKeys, [
    "fecha",
    "patente",
    "vehiculo",
    "tripStart",
    "tripEnd",
    "tripDuration",
    "tripOrigin",
    "tripDestination",
    "tripDistanceKm",
    "tripMaxSpeed",
    "tripStops",
    "tripEvents",
  ])
})

test("speeding reports include speed limit and over-limit columns", () => {
  const reportColumns = createReportColumns({
    reportTypeId: "speed",
    eventRuleIds: ["speeding"],
    columns: [
      "fecha",
      "timestamp",
      "patente",
      "vehiculo",
      "velocidad",
      "speedLimit",
      "speedingDelta",
      "evento",
    ],
  })
  const reportColumnKeys = reportColumns.map((column) => column.key)

  assert.deepEqual(reportColumnKeys, [
    "fecha",
    "timestamp",
    "patente",
    "vehiculo",
    "velocidad",
    "speedLimit",
    "speedingDelta",
    "evento",
  ])
})

test("reports that mix stops and ralenti use the same operational fields", () => {
  const reportColumns = createReportColumns({
    reportTypeId: "stops",
    eventRuleIds: ["stops", "idle"],
    columns: ["patente", "vehiculo", "conductor", "duracion", "ultimoDato"],
  })
  const reportColumnKeys = reportColumns.map((column) => column.key)

  assert.deepEqual(reportColumnKeys, [
    "fecha",
    "timestamp",
    "patente",
    "duracion",
    "address",
    "lat",
    "lng",
    "vehiculo",
    "conductor",
    "ultimoDato",
  ])
})

test("stops reports ignore short telemetry stop pulses", () => {
  const asset = {
    id: "asset-stop-short",
    companyId: "company-1",
    patente: "STOP-002",
    nombrePantalla: "Camion microdetenciones",
    estado: "moving",
  }
  const template = {
    reportTypeId: "stops",
    eventRuleIds: ["stops"],
    columns: [],
  }
  const reports = [
    {
      id: "move-1",
      assetId: "asset-stop-short",
      timestamp: "2026-06-25T12:00:00.000Z",
      speed: 42,
      lat: -33.44,
      lng: -70.66,
    },
    {
      id: "stop-short",
      assetId: "asset-stop-short",
      timestamp: "2026-06-25T12:00:05.000Z",
      speed: 0,
      lat: -33.4401,
      lng: -70.6601,
      address: "Microdetencion",
    },
    {
      id: "move-2",
      assetId: "asset-stop-short",
      timestamp: "2026-06-25T12:00:10.000Z",
      speed: 35,
      lat: -33.441,
      lng: -70.661,
    },
  ]
  const rows = buildAssetReportRows({
    selectedAssets: [asset],
    reportColumns: createReportColumns(template),
    companyNameById: new Map([["company-1", "Nodus"]]),
    dateFrom: "2026-06-25",
    dateTo: "2026-06-25",
    getReportsForAsset: () => reports,
    template,
    eventRulesById: new Map([
      [
        "stops",
        {
          id: "stops",
          label: "Detencion",
          active: true,
          conditions: [
            {
              field: "speed",
              operator: "equals",
              value: "0",
            },
          ],
        },
      ],
    ]),
  })

  assert.equal(rows.length, 0)
})

test("route-history reports group movement, stops and idle points into trips", () => {
  const selectedAsset = {
    id: "asset-1",
    companyId: "company-1",
    patente: "RTE-001",
    nombrePantalla: "Activo recorrido",
    estado: "moving",
  }
  const template = {
    reportTypeId: "route-history",
    eventRuleIds: ["movement", "stops", "idle"],
    columns: [
      "fecha",
      "patente",
      "vehiculo",
      "tripStart",
      "tripEnd",
      "tripDuration",
      "tripOrigin",
      "tripDestination",
      "tripDistanceKm",
      "tripMaxSpeed",
      "tripStops",
      "tripEvents",
    ],
  }
  const reportColumns = createReportColumns(template)
  const reportsByAssetId = new Map([
    [
      "asset-1",
      [
        {
          id: "moving-point",
          assetId: "asset-1",
          timestamp: "2026-06-25T12:00:00.000Z",
          speed: 35,
          ignition: true,
          estado: "moving",
          lat: -33.44,
          lng: -70.66,
        },
        {
          id: "idle-point",
          assetId: "asset-1",
          timestamp: "2026-06-25T12:05:00.000Z",
          speed: 0,
          ignition: true,
          estado: "stopped",
          lat: -33.45,
          lng: -70.67,
        },
        {
          id: "stop-point",
          assetId: "asset-1",
          timestamp: "2026-06-25T12:10:00.000Z",
          speed: 0,
          ignition: false,
          estado: "stopped",
          lat: -33.46,
          lng: -70.68,
        },
      ],
    ],
  ])

  const rows = buildAssetReportRows({
    selectedAssets: [selectedAsset],
    reportColumns,
    companyNameById: new Map([["company-1", "Nodus"]]),
    dateFrom: "2026-06-25",
    dateTo: "2026-06-25",
    getReportsForAsset: (asset) => reportsByAssetId.get(asset.id) || [],
    template,
    eventRulesById: new Map([
      [
        "movement",
        {
          id: "movement",
          label: "Movimiento",
          active: true,
          conditions: [
            {
              field: "speed",
              operator: "greaterThan",
              value: "0",
            },
          ],
        },
      ],
      [
        "stops",
        {
          id: "stops",
          label: "Detenciones",
          active: true,
          conditions: [
            {
              field: "speed",
              operator: "equals",
              value: "0",
            },
          ],
        },
      ],
      [
        "idle",
        {
          id: "idle",
          label: "Ralenti",
          active: true,
          conditions: [
            {
              field: "ignition",
              operator: "equals",
              value: "true",
            },
            {
              field: "speed",
              operator: "lessThanOrEqual",
              value: "3",
            },
          ],
        },
      ],
    ]),
  })

  assert.equal(rows.length, 1)
  assert.equal(rows[0].values.tripMaxSpeed, "35 km/h")
  assert.equal(rows[0].values.tripStops, "1 parada")
  assert.match(rows[0].values.tripEvents, /1 detencion/)
  assert.match(rows[0].values.tripEvents, /1 ralenti/)
  assert.notEqual(rows[0].values.tripDistanceKm, "0 km")
  assert.notEqual(rows[0].values.tripOrigin, "-")
  assert.notEqual(rows[0].values.tripDestination, "-")
  assert.match(rows[0].values.tripOrigin, /-33\.440000, -70\.660000/)
  assert.match(rows[0].values.tripDestination, /-33\.460000, -70\.680000/)
  assert.equal(rows[0].event, "Viaje")
  assert.ok(Array.isArray(rows[0].routeTrip.points))
  assert.ok(rows[0].routeTrip.points.length >= 2)
})

test("route-history reports split trips when ignition is off and speed is zero", () => {
  const selectedAsset = {
    id: "asset-1",
    companyId: "company-1",
    patente: "RTE-002",
    nombrePantalla: "Activo con cortes",
    estado: "moving",
  }
  const template = {
    reportTypeId: "route-history",
    eventRuleIds: ["movement", "stops", "tripEnd"],
    columns: [
      "fecha",
      "patente",
      "vehiculo",
      "tripStart",
      "tripEnd",
      "tripOrigin",
      "tripDestination",
      "tripDistanceKm",
      "tripMaxSpeed",
      "tripStops",
    ],
  }
  const reportColumns = createReportColumns(template)
  const reportsByAssetId = new Map([
    [
      "asset-1",
      [
        {
          id: "trip-1-start",
          assetId: "asset-1",
          timestamp: "2026-06-25T08:00:00.000Z",
          speed: 28,
          ignition: true,
          estado: "moving",
          lat: -33.44,
          lng: -70.66,
        },
        {
          id: "trip-1-end",
          assetId: "asset-1",
          timestamp: "2026-06-25T08:12:00.000Z",
          speed: 0,
          ignition: false,
          estado: "stopped",
          lat: -33.45,
          lng: -70.67,
        },
        {
          id: "parked-after-trip-1",
          assetId: "asset-1",
          timestamp: "2026-06-25T08:20:00.000Z",
          speed: 0,
          ignition: false,
          estado: "stopped",
          lat: -33.45,
          lng: -70.67,
        },
        {
          id: "trip-2-start",
          assetId: "asset-1",
          timestamp: "2026-06-25T08:28:00.000Z",
          speed: 22,
          ignition: true,
          estado: "moving",
          lat: -33.46,
          lng: -70.68,
        },
        {
          id: "trip-2-end",
          assetId: "asset-1",
          timestamp: "2026-06-25T08:36:00.000Z",
          speed: 0,
          ignition: false,
          estado: "stopped",
          lat: -33.47,
          lng: -70.69,
        },
      ],
    ],
  ])

  const rows = buildAssetReportRows({
    selectedAssets: [selectedAsset],
    reportColumns,
    companyNameById: new Map([["company-1", "Nodus"]]),
    dateFrom: "2026-06-25",
    dateTo: "2026-06-25",
    getReportsForAsset: (asset) => reportsByAssetId.get(asset.id) || [],
    template,
    eventRulesById: new Map([
      [
        "movement",
        {
          id: "movement",
          label: "Movimiento",
          active: true,
          conditions: [
            {
              field: "speed",
              operator: "greaterThan",
              value: "0",
            },
          ],
        },
      ],
      [
        "tripEnd",
        {
          id: "tripEnd",
          label: "Fin de viaje",
          active: true,
          conditions: [
            {
              field: "ignition",
              operator: "equals",
              value: "false",
            },
            {
              field: "speed",
              operator: "equals",
              value: "0",
            },
          ],
        },
      ],
      [
        "stops",
        {
          id: "stops",
          label: "Detenciones",
          active: true,
          conditions: [
            {
              field: "speed",
              operator: "equals",
              value: "0",
            },
          ],
        },
      ],
    ]),
  })

  const tripsByStart = [...rows].sort((firstRow, secondRow) => {
    return (
      new Date(firstRow.routeTrip.startTimestamp).getTime() -
      new Date(secondRow.routeTrip.startTimestamp).getTime()
    )
  })

  assert.equal(tripsByStart.length, 2)
  assert.equal(tripsByStart[0].values.patente, "RTE-002")
  assert.equal(tripsByStart[1].values.patente, "RTE-002")
  assert.match(tripsByStart[0].values.tripOrigin, /-33\.440000, -70\.660000/)
  assert.match(tripsByStart[0].values.tripDestination, /-33\.450000, -70\.670000/)
  assert.match(tripsByStart[1].values.tripOrigin, /-33\.460000, -70\.680000/)
  assert.match(tripsByStart[1].values.tripDestination, /-33\.470000, -70\.690000/)
  assert.equal(tripsByStart[0].routeTrip.pointCount, 2)
  assert.equal(tripsByStart[1].routeTrip.pointCount, 2)
})

test("asset report Excel exports a dashboard and a complete data sheet", async () => {
  const zipModule = await import("jszip")
  const JSZip = zipModule.default || zipModule
  const reportColumns = createReportColumns({
    columns: ["patente", "vehiculo", "deviceId", "ultimoDato"],
  })
  const getValues = (deviceId, patent, vehicle) => ({
    ...Object.fromEntries(reportColumns.map((column) => [column.key, column.key])),
    deviceId,
    patente: patent,
    vehiculo: vehicle,
  })
  const buffer = await createAssetReportExcelBuffer({
    template: {
      name: "Reporte test",
    },
    reportColumns,
    reportRows: [
      {
        id: "row-1",
        asset: {
          estado: "moving",
          address: "Av. Exportacion 200",
        },
        values: getValues("DEV-200", "ZZ-99", "Camion Z"),
      },
      {
        id: "row-2",
        asset: {
          estado: "moving",
          address: "Av. Exportacion 100",
        },
        values: getValues("DEV-100", "AA-01", "Camion A"),
      },
    ],
    charts: {
      enabled: true,
      items: [
        {
          id: "chart-1",
          type: "bar",
          key: "canRpm",
          label: "RPM",
          unit: "rpm",
          decimals: 0,
          color: "#dc2626",
          labels: ["Activo 1"],
          values: [2150],
        },
      ],
    },
  })
  const zip = await JSZip.loadAsync(buffer)
  const workbookXml = await zip.file("xl/workbook.xml").async("string")
  const dashboardSheetXml = await zip.file("xl/worksheets/sheet1.xml").async("string")
  const drawingXml = await zip.file("xl/drawings/drawing1.xml").async("string")
  const detailSheetXml = await zip.file("xl/worksheets/sheet2.xml").async("string")
  const dataSheetXml = await zip.file("xl/worksheets/sheet5.xml").async("string")
  const chartXml = await zip.file("xl/charts/chart1.xml").async("string")
  const sharedStringsXml = await zip.file("xl/sharedStrings.xml").async("string")
  const excelModule = await import("exceljs")
  const ExcelJS = excelModule.default || excelModule
  const workbook = new ExcelJS.Workbook()

  await workbook.xlsx.load(buffer)

  const dataSheet = workbook.getWorksheet("Datos informe")
  const deviceColumnIndex = reportColumns.findIndex((column) => column.key === "deviceId") + 1

  assert.match(workbookXml, /name="Informe"/)
  assert.match(workbookXml, /name="Detalle GPS"/)
  assert.match(workbookXml, /name="Activos"/)
  assert.match(workbookXml, /name="DatosGraficos"/)
  assert.match(workbookXml, /name="Datos informe"/)
  assert.match(dashboardSheetXml, /<dimension ref="B1:N44"/)
  assert.doesNotMatch(dashboardSheetXml, /<autoFilter /)
  assert.match(dashboardSheetXml, /<mergeCell ref="B42:D42"\/>/)
  assert.match(dashboardSheetXml, /<mergeCell ref="M42:N42"\/>/)
  assert.match(detailSheetXml, /<autoFilter ref="A5:F5"/)
  assert.match(dataSheetXml, /<autoFilter ref="A5:E5"/)
  assert.doesNotMatch(dashboardSheetXml, /<pane /)
  assert.match(chartXml, /<c:barChart>/)
  assert.match(drawingXml, /Grafico de RPM/)
  assert.match(
    drawingXml,
    /<xdr:oneCellAnchor><xdr:from><xdr:col>2<\/xdr:col><xdr:colOff>0<\/xdr:colOff><xdr:row>14<\/xdr:row>[\s\S]*?Grafico de RPM/,
  )
  assert.doesNotMatch(drawingXml, /<xdr:row>7<\/xdr:row>[\s\S]*?Grafico de RPM/)
  assert.match(sharedStringsXml, /Detalle GPS/)
  assert.match(sharedStringsXml, /Dispositivo/)
  assert.doesNotMatch(sharedStringsXml, /Direccion/)
  assert.doesNotMatch(sharedStringsXml, /Av\. Exportacion 100/)
  assert.doesNotMatch(sharedStringsXml, /Av\. Exportacion 200/)
  assert.doesNotMatch(sharedStringsXml, /Cons\. L\/h/)
  assert.doesNotMatch(sharedStringsXml, /Pres\. aceite/)
  assert.equal(dataSheet.getCell("A1").fill.fgColor.argb, "FFFFFFFF")
  assert.equal(dataSheet.getCell("A1").font.color.argb, "FF102372")
  assert.equal(dataSheet.getRow(6).getCell(deviceColumnIndex).value, "DEV-100")
  assert.equal(dataSheet.getRow(7).getCell(deviceColumnIndex).value, "DEV-200")
  assert.equal(dataSheet.getRow(6).getCell("E").value, "ultimoDato")
  assert.equal(dataSheet.getRow(7).getCell("E").value, "ultimoDato")
})

test("asset report Excel exports address only when the report includes the address column", async () => {
  const zipModule = await import("jszip")
  const JSZip = zipModule.default || zipModule
  const reportColumns = createReportColumns({
    columns: ["patente", "vehiculo", "deviceId", "address", "ultimoDato"],
  })
  const getValues = (deviceId, patent, vehicle, address) => ({
    ...Object.fromEntries(reportColumns.map((column) => [column.key, column.key])),
    address,
    deviceId,
    patente: patent,
    vehiculo: vehicle,
  })
  const buffer = await createAssetReportExcelBuffer({
    template: {
      name: "Reporte con direccion",
    },
    reportColumns,
    reportRows: [
      {
        id: "row-1",
        asset: {
          estado: "moving",
          address: "Av. Exportacion 200",
        },
        values: getValues("DEV-200", "ZZ-99", "Camion Z", "Av. Exportacion 200"),
      },
      {
        id: "row-2",
        asset: {
          estado: "moving",
          address: "Av. Exportacion 100",
        },
        values: getValues("DEV-100", "AA-01", "Camion A", "Av. Exportacion 100"),
      },
    ],
    charts: {
      enabled: false,
    },
  })
  const zip = await JSZip.loadAsync(buffer)
  const sharedStringsXml = await zip.file("xl/sharedStrings.xml").async("string")
  const excelModule = await import("exceljs")
  const ExcelJS = excelModule.default || excelModule
  const workbook = new ExcelJS.Workbook()

  await workbook.xlsx.load(buffer)

  const dataSheet = workbook.getWorksheet("Datos informe")
  const addressColumnIndex = reportColumns.findIndex((column) => column.key === "address") + 1

  assert.match(sharedStringsXml, /Direccion/)
  assert.match(sharedStringsXml, /Av\. Exportacion 100/)
  assert.match(sharedStringsXml, /Av\. Exportacion 200/)
  assert.equal(dataSheet.getRow(6).getCell(addressColumnIndex).value, "Av. Exportacion 100")
  assert.equal(dataSheet.getRow(7).getCell(addressColumnIndex).value, "Av. Exportacion 200")
})

test("asset report PDF without charts keeps content below summary cards", async () => {
  const { jsPDF } = await import("jspdf")
  const originalAddImage = jsPDF.API.addImage
  const originalSave = jsPDF.API.save
  const originalText = jsPDF.API.text
  const textPlacements = []
  const reportColumns = createReportColumns({
    columns: ["patente", "vehiculo", "deviceId", "ultimoDato"],
  })
  const values = Object.fromEntries(reportColumns.map((column) => [column.key, column.key]))

  jsPDF.API.addImage = function addImage() {
    return this
  }

  jsPDF.API.text = function text(...args) {
    const [value, x, y] = args

    textPlacements.push({
      value: Array.isArray(value) ? value.join(" ") : String(value),
      x,
      y,
    })

    if (typeof originalText === "function") {
      return originalText.apply(this, args)
    }

    return this
  }

  jsPDF.API.save = function save() {
    return this
  }

  try {
    await exportAssetReportPdf({
      template: {
        name: "Reporte test",
        description: "Reporte sin graficos",
      },
      reportColumns,
      reportRows: [
        {
          id: "row-1",
          asset: {
            estado: "moving",
          },
          values: {
            ...values,
            patente: "CNRT-10",
            vehiculo: "Camion tolva",
            deviceId: "868123450010",
            ultimoDato: "10:52:28",
          },
        },
      ],
      charts: {
        enabled: false,
      },
    })
  } finally {
    jsPDF.API.addImage = originalAddImage
    jsPDF.API.text = originalText
    jsPDF.API.save = originalSave
  }

  assert.ok(
    textPlacements.some((placement) => {
      return placement.value === "Activos incluidos" && placement.y >= 80
    }),
  )
})

test("asset report PDF keeps compacted columns in an additional detail table", async () => {
  const { jsPDF } = await import("jspdf")
  const originalAddImage = jsPDF.API.addImage
  const originalSave = jsPDF.API.save
  const originalText = jsPDF.API.text
  const textPlacements = []
  const reportColumns = createReportColumns({
    columns: [
      "patente",
      "vehiculo",
      "deviceId",
      "conductor",
      "estado",
      "ultimoDato",
      "velocidad",
      "address",
      "gpsSatellites",
    ],
  })
  const values = Object.fromEntries(reportColumns.map((column) => [column.key, column.key]))

  jsPDF.API.addImage = function addImage() {
    return this
  }

  jsPDF.API.text = function text(...args) {
    const [value] = args

    textPlacements.push(Array.isArray(value) ? value.join(" ") : String(value))

    if (typeof originalText === "function") {
      return originalText.apply(this, args)
    }

    return this
  }

  jsPDF.API.save = function save() {
    return this
  }

  try {
    await exportAssetReportPdf({
      template: {
        name: "Reporte compacto",
        description: "Reporte con muchas columnas",
      },
      reportColumns,
      reportRows: [
        {
          id: "row-1",
          asset: {
            estado: "moving",
          },
          values: {
            ...values,
            patente: "CNRT-10",
            vehiculo: "Camion tolva",
          },
        },
      ],
      charts: {
        enabled: false,
      },
    })
  } finally {
    jsPDF.API.addImage = originalAddImage
    jsPDF.API.text = originalText
    jsPDF.API.save = originalSave
  }

  assert.ok(
    textPlacements.some((value) => {
      return value.includes("4 columnas adicionales se agregan en Detalle adicional")
    }),
  )
  assert.ok(textPlacements.includes("Detalle adicional"))
})

/**
 * Las filas se generan por regla: por cada regla de la plantilla se
 * recorre la linea de tiempo y se emite una fila por punto que coincida.
 * Una plantilla que mira el mismo dato con dos reglas -- "Combustible"
 * usa `fuel` y `can` -- emitia cada lectura dos veces.
 */
test("una plantilla con dos reglas no repite la misma lectura", () => {
  const asset = { id: "asset-1", patente: "TEST-01", vehiculo: "Camion", companyId: "company-001" }
  const reports = [
    { id: "r1", assetId: "asset-1", timestamp: "2026-09-09T12:00:00.000Z", fuelPercent: 40 },
    { id: "r2", assetId: "asset-1", timestamp: "2026-09-09T12:10:00.000Z", fuelPercent: 39 },
  ]

  const template = {
    id: "combustible",
    reportTypeId: "fuel",
    eventRuleIds: ["fuel", "can"],
    columns: ["patente", "combustible"],
  }

  const eventRulesById = new Map([
    ["fuel", { id: "fuel", label: "Combustible", active: true }],
    ["can", { id: "can", label: "CAN", active: true }],
  ])

  const rows = buildAssetReportRows({
    selectedAssets: [asset],
    reportColumns: createReportColumns(template),
    companyNameById: new Map([["company-001", "Sinergy"]]),
    dateFrom: "2026-09-09",
    dateTo: "2026-09-09",
    getReportsForAsset: () => reports,
    getReportEventsForAsset: () => [],
    template,
    eventRulesById,
    geofences: [],
  })

  const firmas = rows.map((row) => JSON.stringify(row.values))

  assert.equal(new Set(firmas).size, firmas.length, "no puede haber dos filas identicas")
  assert.ok(
    rows.length <= reports.length,
    `se esperaba una fila por lectura, salieron ${rows.length}`,
  )
})

/**
 * El otro lado: cuando cada regla produce algo distinto -- un viaje, una
 * detencion -- las filas NO se colapsan aunque vengan de la misma
 * posicion.
 */
test("filas de reglas distintas con valores distintos se conservan", () => {
  const asset = { id: "asset-1" }
  const filas = [
    { asset, ruleId: "stops", values: { duracion: "8 h" } },
    { asset, ruleId: "idle", values: { duracion: "20 seg" } },
    { asset, ruleId: "can", values: { duracion: "8 h" } },
  ]

  assert.equal(dedupeRowsWithSameValues(filas).length, 2)
})

/**
 * El reporte de kilometraje emitia una fila por posicion -- 1680 para un
 * vehiculo en una semana -- y la columna `odometro` traia el odometro
 * absoluto del equipo en vez de lo recorrido.
 */
test("el reporte de kilometraje da una fila por dia con lo recorrido", () => {
  const asset = { id: "asset-1", patente: "TEST-01", vehiculo: "Camion", companyId: "company-001" }

  // Dos dias, con un tramo medible cada uno.
  const reports = [
    {
      id: "a",
      assetId: "asset-1",
      lat: -33.45,
      lng: -70.7,
      speed: 60,
      timestamp: new Date(2026, 8, 8, 10).toISOString(),
    },
    {
      id: "b",
      assetId: "asset-1",
      lat: -33.45,
      lng: -70.6,
      speed: 60,
      timestamp: new Date(2026, 8, 8, 11).toISOString(),
    },
    {
      id: "c",
      assetId: "asset-1",
      lat: -33.45,
      lng: -70.6,
      speed: 60,
      timestamp: new Date(2026, 8, 9, 10).toISOString(),
    },
    {
      id: "d",
      assetId: "asset-1",
      lat: -33.45,
      lng: -70.5,
      speed: 60,
      timestamp: new Date(2026, 8, 9, 11).toISOString(),
    },
  ]

  const template = {
    id: "km",
    reportTypeId: "mileage",
    eventRuleIds: ["movement"],
    columns: ["patente", "odometro"],
  }

  const rows = buildAssetReportRows({
    selectedAssets: [asset],
    reportColumns: createReportColumns(template),
    companyNameById: new Map([["company-001", "Sinergy"]]),
    dateFrom: "2026-09-08",
    dateTo: "2026-09-09",
    getReportsForAsset: () => reports,
    getReportEventsForAsset: () => [],
    template,
    eventRulesById: new Map([["movement", { id: "movement", label: "Movimiento", active: true }]]),
    geofences: [],
  })

  /*
   * Dos filas y no una: las filas se deduplican por [activo, regla,
   * reporte de origen], asi que si todos los dias comparten el mismo
   * reporte de origen se descartan todos menos uno.
   */
  assert.equal(rows.length, 2, `se esperaba una fila por dia, salieron ${rows.length}`)

  const porFecha = new Map(rows.map((row) => [row.values.fecha, row.values.odometro]))

  assert.deepEqual([...porFecha.keys()].sort(), ["2026-09-08", "2026-09-09"])
  // ~9,3 km por dia: no puede ser el odometro absoluto del equipo.
  for (const km of porFecha.values()) assert.match(km, /^9,\d km$/)
})

/*
 * EL FORMATO DE LAS COLUMNAS, POR EL CAMINO QUE QUEDO.
 *
 * Esta prueba reemplaza a «asset reports include and format realtime GPS
 * and CAN columns», que armaba la fila desde un EVENTO GENERADO por el
 * motor de reglas del navegador. Ese motor se saco el 21-10-2026, pero
 * lo que la prueba verificaba de verdad --que la columna diga
 * «52,5 km/h» y no `52.5`, «Encendido» y no `true`, «11 sat» y no `11`--
 * vive en `buildReportRow`, que sigue ahi.
 *
 * Ahora entra por `CONSTRUCTORES_DE_EVENTOS`, que es el camino real de
 * los informes de CAN, combustible y encendido: una fila por lo que
 * PASO y no una por posicion.
 */
test("las columnas de CAN y de tiempo real se formatean para una persona", () => {
  const asset = {
    id: "asset-1",
    companyId: "company-1",
    patente: "MOCK-027",
    nombrePantalla: "Camion prueba",
    deviceId: "1234598765432",
  }
  const base = {
    assetId: "asset-1",
    lat: -33.448779,
    lng: -70.669335,
    address: "Av. Central 120",
    satellites: 11,
    gpsSignal: 88,
    odometer: 12345.6,
    engineHours: 840.5,
    horometroDiario: 6.3,
    ignition: true,
  }
  const template = {
    reportTypeId: "can",
    columns: ["patente", "vehiculo", "ultimoDato", "deviceId", ...REPORT_REALTIME_COLUMN_KEYS],
  }
  const reportColumns = createReportColumns(template)

  assert.ok(reportColumns.map((column) => column.key).includes("deviceId"))

  const rows = buildAssetReportRows({
    selectedAssets: [asset],
    reportColumns,
    companyNameById: new Map([["company-1", "Nodus"]]),
    dateFrom: "2026-06-25",
    dateTo: "2026-06-25",
    /*
     * `eventosCan` informa lo que PASO: una falla que aparece, la
     * bateria que baja, el motor que se calienta. No informa cada
     * lectura, asi que la fixture tiene que hacer APARECER algo -- aca,
     * un codigo de falla que pasa de 0 a 1. Con dos lecturas iguales no
     * hay evento y no hay fila, que es el comportamiento correcto y
     * costo una corrida descubrirlo.
     */
    getReportsForAsset: () => [
      {
        ...base,
        timestamp: "2026-06-25T14:22:10.000Z",
        speed: 52.5,
        canDtcCount: 0,
      },
      {
        ...base,
        timestamp: "2026-06-25T14:25:10.000Z",
        speed: 52.5,
        canDtcCount: 1,
      },
    ],
    template,
  })

  assert.ok(rows.length >= 1, "el informe de CAN tiene que dar al menos una fila")

  const fila = rows[rows.length - 1]

  assert.equal(fila.values.deviceId, "1234598765432")
  assert.equal(fila.values.velocidad, "52,5 km/h")
  // «Encendido» y no «true»: el valor crudo del protocolo no es una
  // palabra, y esta columna la lee gente que mira una flota.
  assert.equal(fila.values.ignition, "Encendido")
  assert.equal(fila.values.gpsSatellites, "11 sat")
  assert.equal(fila.values.gpsSignal, "88%")
  assert.equal(fila.values.odometro, "12.345,6 km")
  assert.equal(fila.values.horometroTotal, "840,5 h")
})
