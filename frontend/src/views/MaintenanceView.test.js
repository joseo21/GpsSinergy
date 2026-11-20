import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync, existsSync } from "node:fs"
import { parse, compileScript, compileTemplate } from "@vue/compiler-sfc"

test("retired calendar and prefabricated history stay disconnected without removing current histories", () => {
  const source = readFileSync(new URL("./MaintenanceView.vue", import.meta.url), "utf8")
  assert.doesNotMatch(source, /MaintenanceCalendarTab|MaintenanceHistoryTab|prepareMaintenanceTab|activeTab === '(calendar|history)'/)
  const derived = readFileSync(new URL("../composables/maintenance/useMaintenanceDerivedData.js", import.meta.url), "utf8")
  assert.doesNotMatch(derived, /calendarDays|upcomingOrders|maintenanceHistory|costSummary|MAINTENANCE_BASE_COST_ROWS/)
  for (const file of ['MaintenanceCalendarTab', 'MaintenanceHistoryTab', 'MaintenanceUpcomingOrdersPanel', 'MaintenanceVehicleHeaderCard']) {
    assert.equal(existsSync(new URL(`../components/maintenance/${file}.vue`, import.meta.url)), false)
  }
  assert.ok(existsSync(new URL("../composables/maintenance/useMaintenanceVehicleHistory.js", import.meta.url)))
  assert.ok(existsSync(new URL("../components/maintenance/MaintenanceDriversTab.vue", import.meta.url)))
})

test("retired history export modal and tab loader stay removed while direct export remains", () => {
  for (const path of [
    "../components/maintenance/MaintenanceHistoryExportModal.vue",
    "../components/maintenance/MaintenanceTabLoading.vue",
    "../composables/maintenance/useHistoryExportSelection.js",
  ]) assert.equal(existsSync(new URL(path, import.meta.url)), false)
  const view = readFileSync(new URL("./MaintenanceView.vue", import.meta.url), "utf8")
  const modal = readFileSync(new URL("../components/maintenance/MaintenanceActionModal.vue", import.meta.url), "utf8")
  assert.doesNotMatch(view + modal, /MaintenanceHistoryExportModal|MaintenanceTabLoading|useHistoryExportSelection/)
  assert.equal(existsSync(new URL("../components/maintenance/MaintenanceVehicleHistory.vue", import.meta.url)), false)
  assert.doesNotMatch(view, /open-vehicle-history|history-request|MaintenanceVehicleHistory/)
  const fleet = readFileSync(new URL("../components/maintenance/MaintenanceFleetTab.vue", import.meta.url), "utf8")
  assert.doesNotMatch(fleet, /open-vehicle-history|vehicle-history-button/)
  const orders = readFileSync(new URL("../components/maintenance/MaintenanceWorkOrdersTab.vue", import.meta.url), "utf8")
  assert.match(orders, /selectOrderList\('finished'\)/)
})

test("maintenance exports use actual downloads instead of the retired simulation", () => {
  const source = readFileSync(new URL("./MaintenanceView.vue", import.meta.url), "utf8")
  const module = readFileSync(new URL("../composables/maintenance/useMaintenanceModule.js", import.meta.url), "utf8")
  const modal = readFileSync(new URL("../components/maintenance/MaintenanceActionModal.vue", import.meta.url), "utf8")
  const costs = readFileSync(new URL("../components/maintenance/MaintenanceCostsTab.vue", import.meta.url), "utf8")
  assert.doesNotMatch(source, /openMaintenanceModal\('export'\)/)
  assert.doesNotMatch(module, /Exportacion preparada|includeDocuments|includeCosts/)
  assert.doesNotMatch(modal, /modalType === 'export'/)
  assert.match(source, /@click="openFleetExport"/)
  assert.match(source, /analysisTab\?\.exportAnalysis\(\)/)
  assert.match(source, /exportMaintenanceFleetExcel/)
  assert.match(costs, /downloadBlob\(new Blob/)
  assert.match(modal, /exportWorkOrderPdf/)
  assert.doesNotMatch(source, /MaintenanceVehicleHistory/)
})

test("maintenance separates navigation from contextual actions and preserves action handlers", () => {
  const source = readFileSync(new URL("./MaintenanceView.vue", import.meta.url), "utf8")
  const { descriptor } = parse(source)
  const script = compileScript(descriptor, { id: "maintenance-layout" })
  const template = compileTemplate({ source: descriptor.template.content, filename: "MaintenanceView.vue", id: "maintenance-layout", compilerOptions: { bindingMetadata: script.bindings } })
  assert.deepEqual(template.errors, [])
  const nav = descriptor.template.content.split("</nav>")[0]
  assert.ok(!nav.includes("maintenance-module-actions"))
  assert.ok(source.includes('class="maintenance-context-toolbar"'))
  for (const handler of ['@click="openFleetExport"', '@click="openMaintenanceModal(\'maintenance\')"', '@create-work-order="openCreateWorkOrder"', 'v-model="analysisPeriod"']) assert.ok(source.includes(handler))
  assert.doesNotMatch(source, /@click="openCreateWorkOrder\(\)"/)
  assert.match(source, /\.maintenance-header-button\s*\{[^}]*height: 38px/)
})
