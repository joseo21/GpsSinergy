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
import { normalizeReportEventRuleId } from "./useReportEventRules.js"
import {
  canDeleteReportTemplate,
  hasRunnableReportTemplateRules,
  mergeStoredDefaultTemplate,
  normalizeReportTemplateEventRuleIds,
  normalizeReportTemplateStoredEventRuleIds,
  resolveReportTemplateWidgets,
  useReportTemplates,
} from "./useReportTemplates.js"

test("report templates keep associated event rules separate from runnable active rules", () => {
  const template = {
    eventRuleIds: ["movement", "all", "inactive-rule", "movement"],
  }

  assert.deepEqual(normalizeReportTemplateStoredEventRuleIds(template), [
    "movement",
    "inactive-rule",
  ])
  assert.deepEqual(normalizeReportTemplateEventRuleIds(template, new Set(["movement"])), [
    "movement",
  ])
  assert.equal(hasRunnableReportTemplateRules(template, new Set(["movement"])), true)
  assert.equal(hasRunnableReportTemplateRules(template, new Set(["speeding"])), false)
})

test("report event rule ids preserve system casing after edits", () => {
  assert.equal(normalizeReportEventRuleId("gpssignal"), "gpsSignal")
  assert.equal(normalizeReportEventRuleId("gps-signal"), "gpsSignal")
  assert.equal(normalizeReportEventRuleId("gpsSignal"), "gpsSignal")
})

test("report templates migrate old gps signal rule ids", () => {
  const template = {
    eventRuleIds: ["gpssignal"],
  }

  assert.deepEqual(normalizeReportTemplateStoredEventRuleIds(template), ["gpsSignal"])
  assert.deepEqual(normalizeReportTemplateEventRuleIds(template, new Set(["gpsSignal"])), [
    "gpsSignal",
  ])
  assert.equal(hasRunnableReportTemplateRules(template, new Set(["gpsSignal"])), true)
})

test("default report templates can be deleted", () => {
  const defaultTemplate = defaultReportTemplates.find((template) => template.isDefault)

  assert.ok(defaultTemplate)
  assert.equal(canDeleteReportTemplate(defaultTemplate), true)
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
    "daily-km-basic", "daily-km-pro", "speeding-basic", "speeding-pro",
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

  assert.equal(porFamilia.size, 2, "dos familias: kilometraje y excesos")

  for (const [familia, [a, b]] of porFamilia) {
    assert.deepEqual(a.filters, b.filters, `${familia}: mismos filtros`)
    assert.equal(a.reportTypeId, b.reportTypeId, `${familia}: mismo tipo`)
    assert.deepEqual(a.eventRuleIds, b.eventRuleIds, `${familia}: mismas reglas`)
    assert.deepEqual(a.parametros, b.parametros, `${familia}: mismos parametros`)
  }
})

test("el informe de excesos pide sus dos parametros al cliente", () => {
  for (const id of ["speeding-basic", "speeding-pro"]) {
    const p = defaultReportTemplates.find((x) => x.id === id)
    assert.deepEqual(p.parametros, ["limiteVelocidad", "duracionMinima"])
  }
})
