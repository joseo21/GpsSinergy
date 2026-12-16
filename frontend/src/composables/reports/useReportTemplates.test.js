import assert from "node:assert/strict"
import test from "node:test"

import { defaultReportTemplates } from "../../data/reportCatalog.js"
import {
  DEFAULT_REPORT_REVERSE_GEOCODE_EXPORT_LIMIT,
  REPORT_BEHAVIOR_OPTION_IDS,
} from "../../utils/reports/config/reportBehaviorOptions.js"
import { REPORT_OUTPUT_OPTION_IDS } from "../../utils/reports/config/reportOutputOptions.js"
import { REPORT_WIDGET_IDS } from "../../utils/reports/config/reportWidgetUtils.js"
import { createEmptyReportDraft } from "./useReportBuilder.js"
import {
  canDeleteReportTemplate,
  mergeStoredDefaultTemplate,
  resolveReportTemplateWidgets,
  useReportTemplates,
} from "./useReportTemplates.js"

test("los informes del catalogo no se eliminan; los propios si (16-12-2026)", () => {
  const defaultTemplate = defaultReportTemplates.find((template) => template.isDefault)

  assert.ok(defaultTemplate)
  assert.equal(canDeleteReportTemplate(defaultTemplate), false)
  assert.equal(canDeleteReportTemplate({ id: "mi-informe-1a2b", type: "custom", isDefault: false }), true)
  assert.equal(canDeleteReportTemplate({ id: "x", origin: "fabrica" }), false)
})

test("new custom report drafts start without charts to keep previews lightweight", () => {
  const draft = createEmptyReportDraft()

  assert.equal(draft.widgets.includes(REPORT_WIDGET_IDS.charts), false)
})

test("new report drafts start with platform output options enabled", () => {
  const draft = createEmptyReportDraft()

  assert.equal(draft.outputOptions[REPORT_OUTPUT_OPTION_IDS.excelExport], true)
  assert.equal(draft.outputOptions[REPORT_OUTPUT_OPTION_IDS.pdfExport], true)
  assert.equal(draft.outputOptions[REPORT_OUTPUT_OPTION_IDS.previewTripMap], true)
})

test("new report drafts start with platform behavior options enabled", () => {
  const draft = createEmptyReportDraft()

  assert.equal(draft.behaviorOptions[REPORT_BEHAVIOR_OPTION_IDS.resolveAddresses], true)
  assert.equal(draft.behaviorOptions[REPORT_BEHAVIOR_OPTION_IDS.resolveTripEndpoints], true)
  assert.equal(
    draft.behaviorOptions[REPORT_BEHAVIOR_OPTION_IDS.reverseGeocodeExportLimit],
    DEFAULT_REPORT_REVERSE_GEOCODE_EXPORT_LIMIT,
  )
})

/**
 * El reporte de senal paso de volcar una fila por posicion con el numero
 * de satelites de cada instante -- 3097 filas para un vehiculo en una
 * semana -- a mostrar los PROBLEMAS de senal: huecos sin reportar y
 * caidas de satelites. Por eso ya no lleva la columna `gpsSatellites`,
 * que solo tenia sentido en el volcado crudo.
 */
test("default alerts report is not part of the base catalog", () => {
  const { reportTemplates } = useReportTemplates()

  assert.equal(
    defaultReportTemplates.some((template) => template.id === "alerts-report"),
    false,
  )
  assert.equal(
    reportTemplates.value.some((template) => template.id === "alerts-report"),
    false,
  )
})

/*
 * Las plantillas de fabrica se rehicieron el 02-10-2026. Las pruebas que
 * describian a las trece anteriores --sus columnas, sus reglas, sus
 * widgets-- se fueron con ellas: estaban comprobando el contenido de un
 * catalogo que ya no existe, no el mecanismo. Las que quedan son las del
 * MECANISMO, que es lo que tiene que seguir andando con cualquier
 * catalogo.
 */
test("el catalogo son los informes nuevos, en sus dos versiones", () => {
  const ids = defaultReportTemplates.map((plantilla) => plantilla.id).sort()

  assert.deepEqual(ids, [
    "daily-km-basic", "daily-km-pro",
    "engine-hours-basic", "engine-hours-pro",
    "fuel-basic", "fuel-pro",
    "geofence-visits-basic", "geofence-visits-pro",
    "rule-events-basic", "rule-events-pro",
    "speeding-basic", "speeding-pro",
    "temperature-basic", "temperature-log", "temperature-pro",
    "trips-stops-basic", "trips-stops-pro",
  ])
})

test("cada version tiene su propio dibujante de PDF", () => {
  for (const p of defaultReportTemplates) {
    assert.equal(p.pdfRenderer, p.id, `${p.id} dibuja con su propio renderer`)
  }
})

test("las dos versiones de un informe leen lo MISMO", () => {
  /*
   * Si una pidiera filtros o parametros distintos, el mismo informe daria
   * numeros distintos segun la version elegida, que es justo lo que no
   * puede pasar: son dos salidas del MISMO calculo.
   */
  const porFamilia = new Map()
  for (const p of defaultReportTemplates) {
    const familia = p.id.replace(/-(basic|pro)$/, "")
    if (!porFamilia.has(familia)) porFamilia.set(familia, [])
    porFamilia.get(familia).push(p)
  }

  assert.equal(
    porFamilia.size, 9,
    "ocho familias en dos versiones mas el registro de temperatura, que va solo",
  )

  /*
   * EL REGISTRO DE TEMPERATURA VA SOLO, y es la unica excepcion
   * permitida. No es una tercera version del informe de temperatura:
   * los otros dos resumen --en intervalos y en excursiones-- y este no
   * resume nada, se pide por vehiculo y no tiene ni piso ni intervalo.
   * La lista esta escrita para que agregar otro informe suelto sin
   * pensarlo falle aca y haya que venir a justificarlo.
   */
  const SOLOS = ["temperature-log"]
  const sueltas = [...porFamilia.entries()]
    .filter(([, versiones]) => versiones.length === 1)
    .map(([familia]) => familia)
  assert.deepEqual(sueltas, SOLOS, "los informes de una sola version son los previstos")

  for (const [familia, versiones] of porFamilia) {
    if (versiones.length === 1) continue
    const [a, b] = versiones
    assert.deepEqual(a.filters, b.filters, `${familia}: mismos filtros`)
    assert.equal(a.reportTypeId, b.reportTypeId, `${familia}: mismo tipo`)
    assert.deepEqual(a.parametros, b.parametros, `${familia}: mismos parametros`)
  }
})

test("el informe de excesos pide sus dos parametros al cliente", () => {
  for (const id of ["speeding-basic", "speeding-pro"]) {
    const p = defaultReportTemplates.find((x) => x.id === id)
    assert.deepEqual(p.parametros, ["limiteVelocidad", "duracionMinima", "vehiculosDelInforme"])
  }
})

// LOS VEHICULOS ELEGIDOS (01-12-2026): todo informe que se programa por
// flota deja elegir sus vehiculos, y el generador los manda.
test("todo informe programable deja elegir sus vehiculos", () => {
  const DE_VEHICULOS = ["vehiculos", "vehiculosDeEventos", "vehiculosDeVisitas",
    "vehiculosDeViajes", "vehiculosDelInforme"]
  for (const p of defaultReportTemplates) {
    assert.ok((p.parametros || []).some((x) => DE_VEHICULOS.includes(x)),
      `${p.id}: la programacion no deja elegir vehiculos`)
  }
})
