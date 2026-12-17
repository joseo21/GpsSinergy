<template>
  <section class="maintenance-view h-full min-h-0 bg-[#f4f7fb] text-slate-900">
    <p v-if="saving" role="status" class="px-4 py-2">Guardando cambios...</p>
    <div class="flex h-full min-h-0 flex-col" :inert="saving || undefined">
      <div v-if="activeTab !== 'drivers'" class="maintenance-navigation-bar">
      <nav class="maintenance-module-nav" aria-label="Vistas de mantenciones">
        <button
          v-for="tab in tabs"
          :key="tab.id"
          type="button"
          :class="{ active: activeTab === tab.id }"
          :aria-current="activeTab === tab.id ? 'page' : undefined"
          @click="activeTab = tab.id"
        >
          {{ tab.label }}
        </button>
      </nav>
      <!-- Las licencias son nuestra pantalla Conductores (la suya, desde el 18-11-2026). -->
      <button type="button" class="maintenance-documentation-link" title="Licencias de conducir" data-prueba="ir-a-conductores" @click="router.push(`/app/${route.params.empresaId}/conductores`)"><SvgIcon name="reporte" />Licencias de conducir<SvgIcon name="chevron-right" /></button>
      </div>
      <div v-else class="maintenance-documentation-header">
        <button type="button" @click="activeTab = documentationReturnTab"><SvgIcon name="chevron-left" />Volver a Mantenciones</button>
        <strong>Licencias de conducir</strong>
      </div>
      <div v-if="activeTab === 'overview' || activeTab === 'costs'" class="maintenance-context-toolbar">
        <div v-if="activeTab === 'overview'" class="maintenance-module-actions">
          <div class="fleet-toolbar-summary"></div>
          <button type="button" @click="openFleetExport">Exportar</button>
          <button v-if="canEditPlans" type="button" @click="openMaintenanceModal('maintenance-type')">
            Tipos de mantención
          </button>
          <button v-if="canEditPlans" type="button" class="primary" @click="openMaintenanceModal('maintenance')">
            + Nuevo plan de mantención
          </button>
        </div>
        <div v-else-if="activeTab === 'costs'" class="maintenance-module-actions analysis-actions">
          <span>Análisis de costos</span>
          <select v-model="analysisPeriod" aria-label="Periodo de analisis">
            <option v-for="[value, label] in analysisPeriodOptions" :key="value" :value="value">{{ label }}</option>
          </select>
          <template v-if="analysisPeriod === 'custom'">
            <label class="analysis-date-field">Desde <CampoFecha v-model="analysisFrom" :max="analysisTo || analysisToday" /></label>
            <label class="analysis-date-field">Hasta <CampoFecha v-model="analysisTo" :min="analysisFrom" :max="analysisToday" /></label>
          </template>
          <button type="button" class="primary" @click="analysisTab?.exportAnalysis()">
            Exportar
          </button>
        </div>
      </div>

      <header
        v-if="activeTab !== 'overview' && activeTab !== 'costs' && activeTab !== 'drivers'"
        class="maintenance-context-header shrink-0 border-b border-[#d8e0eb] bg-white px-4 py-3 sm:px-5"
      >
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div v-if="activeTab === 'orders'" class="maintenance-analysis-sections">
            <button
              type="button"
              :class="{ active: orderSection === 'work-orders' }"
              @click="orderSection = 'work-orders'"
            >
              Órdenes de trabajo
            </button>
            <button
              type="button"
              :class="{ active: orderSection === 'without-order' }"
              @click="orderSection = 'without-order'"
            >
              Planes sin OT
            </button>
          </div>
          <div v-else class="flex items-center gap-2 text-[12px] font-black">
            <span class="text-[#102372]">Mantenciones</span><span class="text-slate-300">/</span
            ><span class="text-slate-500">{{ activeCompanyLabel }}</span>
          </div>
          <div class="maintenance-context-actions flex flex-wrap items-center gap-2">
            <span v-if="orderSection === 'work-orders'" class="mr-2 text-[12px] font-semibold text-slate-500"
              >{{ activeTab === 'orders' && orderSection === 'work-orders' ? `${visibleWorkOrders.length} ordenes` : `${maintenanceItems.length} vehiculos` }}</span
            >
          </div>
        </div>
      </header>

      <Teleport to="body">
      <div v-if="maintenanceFeedbackMessage" class="maintenance-result" role="status" aria-live="polite">
        <div class="maintenance-result-icon" aria-hidden="true"><SvgIcon name="bell" /></div>
        <div class="maintenance-result-content">
        <strong>Mantenciones</strong>
        <span>{{ maintenanceFeedbackMessage }}</span>
        <button v-if="maintenanceFeedbackAction" class="maintenance-result-action" type="button" @click="continueMaintenanceResult">
          {{ maintenanceFeedbackAction.label }}
        </button>
        </div>
        <button type="button" aria-label="Descartar mensaje" title="Cerrar notificacion" @click="dismissMaintenanceResult">
          <SvgIcon name="close" />
        </button>
      </div>
      </Teleport>
      <div v-if="fleetOrderContext && activeTab === 'orders'" class="fleet-order-context">
        <button type="button" @click="returnToFleetPlan">Volver al plan en Flota</button>
        <span><strong>{{ fleetOrderContext.vehicle }}</strong> / {{ fleetOrderContext.plan }} / {{ fleetOrderContext.orderId }}</span>
      </div>
      <main
        ref="maintenanceMain"
        class="min-h-0 flex-1"
        :class="
          activeTab === 'overview'
            ? 'overflow-hidden p-0 maintenance-overview-main'
            : [
                'overflow-y-auto px-4 py-4 sm:px-6',
                {
                  'maintenance-drivers-main': activeTab === 'drivers',
                  'maintenance-analysis-main': activeTab === 'costs',
                  'maintenance-pending-plans-main': activeTab === 'orders' && orderSection === 'without-order',
                  'maintenance-work-orders-main':
                    activeTab === 'orders' && orderSection === 'work-orders',
                },
              ]
        "
      >
        <KeepAlive :max="1">
          <MaintenanceDriversTab
            v-if="activeTab === 'drivers'"
            :key="String(route.params.empresaId || '')"
            :company-id="String(route.params.empresaId || '')"
            :company-name="activeCompanyLabel"
            :target-driver-id="String(route.query.driverId || '')"
          />
        </KeepAlive>
        <KeepAlive :key="String(route.params.empresaId || '')" :max="6">
        <MaintenanceOverviewTab
          :can-edit-plans="canEditPlans"
          :can-edit-orders="canEditOrders"
          ref="fleetTable"
          :get-order-status-label="getOrderStatusLabel"
          v-if="activeTab === 'overview'"
          :filtered-maintenance-items="filteredMaintenanceItems"
          :get-status-class="getStatusClass"
          :get-status-icon-class="getStatusIconClass"
          :get-status-label="getStatusLabel"
          :get-status-text-class="getStatusTextClass"
          :get-summary-metric-card-class="getSummaryMetricCardClass"
          :get-summary-metric-icon="getSummaryMetricIcon"
          :get-vehicle-maintenance-plans="getVehicleMaintenancePlans"
          :has-hour-meter-data="hasHourMeterData"
          :maintenance-items="maintenanceItems"
          :maintenance-summary-metrics="maintenanceSummaryMetrics"
          :maintenance-types="maintenanceTypes"
          :active-company-label="activeCompanyLabel"
          :open-order-count="visibleWorkOrders.length"
          :work-orders="workOrders"
          :overview-maintenance-items="overviewMaintenanceItems"
          :search-term="searchTerm"
          :selected-status="selectedStatus"
          :selected-type="selectedType"
          :selected-workshop="selectedWorkshop"
          :status-filters="statusFilters"
          :workshop-options="workshopOptions"
          @apply-metric-filter="applyMetricFilter"
          @clear-filters="clearFilters"
          @configure-maintenance="configureVehicleMaintenance"
          @create-work-order="openCreateWorkOrder"
          @open-orders="activeTab = 'orders'"
          @open-vehicle-costs="openVehicleCosts"
          @open-vehicle-maintenance-plans="openVehicleMaintenancePlans"
          @delete-maintenance-plan="openDeleteMaintenancePlan"
          @open-work-order="openLinkedOrder"
          @renew-maintenance="openRenewMaintenance"
          @update:search-term="searchTerm = $event"
          @update:selected-status="selectedStatus = $event"
          @update:selected-type="selectedType = $event"
          @update:selected-workshop="selectedWorkshop = $event"
        />

        <MaintenanceWorkOrdersTab
          :can-edit-orders="canEditOrders"
          v-else-if="activeTab === 'orders' && orderSection === 'work-orders'"
          :work-orders="workOrders"
          :filtered-work-orders="filteredWorkOrders"
          :get-order-status-class="getOrderStatusClass"
          :get-order-status-icon="getOrderStatusIcon"
          :get-order-status-icon-class="getOrderStatusIconClass"
          :get-order-status-label="getOrderStatusLabel"
          :get-order-summary-metric-class="getOrderSummaryMetricClass"
          :get-priority-class="getPriorityClass"
          :get-task-status-class="getTaskStatusClass"
          :order-priority-options="orderPriorityOptions"
          :order-search-term="orderSearchTerm"
          :order-status-filters="orderStatusFilters"
          :order-summary-metrics="orderSummaryMetrics"
          :selected-order="selectedOrder"
          :focused-order-id="focusedOrderId"
          :selected-order-details="selectedOrderDetails"
          :selected-order-priority="selectedOrderPriority"
          :selected-order-status="selectedOrderStatus"
          :selected-order-task-rows="selectedOrderTaskRows"
          :selected-order-vehicle="selectedOrderVehicle"
          :selected-order-workshop="selectedOrderWorkshop"
          :visible-work-orders="visibleWorkOrders"
          :work-order-workshop-options="workOrderWorkshopOptions"
          @apply-order-metric-filter="applyOrderMetricFilter"
          @clear-order-filters="clearOrderFilters"
          @open-maintenance-modal="openMaintenanceModal"
          @open-work-order-action-modal="openWorkOrderActionModal"
          @open-work-order-vehicle-maintenance-plans="openWorkOrderVehicleMaintenancePlans"
          @select-work-order="selectWorkOrder"
          @update:order-search-term="orderSearchTerm = $event"
          @update:selected-order-priority="selectedOrderPriority = $event"
          @update:selected-order-status="selectedOrderStatus = $event"
          @update:selected-order-workshop="selectedOrderWorkshop = $event"
        />

        <MaintenanceCostsTab
          v-else-if="activeTab === 'orders' && orderSection === 'without-order'"
          key="without-order"
          :can-edit-orders="canEditOrders"
          :maintenance-items="maintenanceItems"
          :maintenance-types="maintenanceTypes"
          :get-vehicle-maintenance-plans="getVehicleMaintenancePlans"
          :work-orders="workOrders"
          section="without-order"
          @create-work-order="openCreateWorkOrder"
          @filter-maintenance-status="openFleetWithStatus"
          @filter-maintenance-vehicle="openFleetWithVehicle"
          @filter-work-orders="openOrdersWithStatus"
        />

        <MaintenanceCostsTab
          v-else-if="activeTab === 'costs'"
          ref="analysisTab"
          key="analysis"
          :maintenance-items="maintenanceItems"
          :maintenance-types="maintenanceTypes"
          :get-vehicle-maintenance-plans="getVehicleMaintenancePlans"
          :period-mode="analysisPeriod"
          :date-from="analysisFrom"
          :date-to="analysisTo"
          :work-orders="workOrders"
          section="summary"
          @create-work-order="openCreateWorkOrder"
          @filter-maintenance-status="openFleetWithStatus"
          @filter-maintenance-vehicle="openFleetWithVehicle"
          @filter-work-orders="openOrdersWithStatus"
          @update:period-months="analysisPeriod = $event"
        />
        </KeepAlive>
      </main>
    </div>

    <MaintenanceFleetExportModal
      v-if="fleetExportRows"
      :rows="fleetExportRows"
      :initial-ids="fleetExportInitialIds"
      :busy="isExportingFleet"
      :error="fleetExportError"
      @close="closeFleetExport"
      @export="exportFleet"
    />
    <MaintenanceActionModal
      :can-edit-plans="canEditPlans"
      :closing-plan-preview="closingPlanPreview"
      :saving="saving"
      :can-edit-orders="canEditOrders"
      v-if="activeMaintenanceModal"
      :key="`${activeMaintenanceModal}-${selectedVehicle?.id || 'none'}`"
      :get-maintenance-plan-details="getMaintenancePlanDetails"
      :get-maintenance-plan-pill-class="getMaintenancePlanPillClass"
      :get-maintenance-plan-status-class="getMaintenancePlanStatusClass"
      :get-maintenance-plan-status-message="getMaintenancePlanStatusMessage"
      :get-order-status-label="getOrderStatusLabel"
      :get-status-label="getStatusLabel"
      :get-summary-metric-icon="getSummaryMetricIcon"
      :is-base-maintenance-plan="isBaseMaintenancePlan"
      :is-maintenance-template-used="isMaintenanceTemplateUsed"
      :get-maintenance-reading-at-date="getMaintenanceReadingAtDate"
      :maintenance-items="maintenanceItems"
      :maintenance-reading-sources="maintenanceReadingSources"
      :maintenance-type-criterion-options="maintenanceTypeCriterionOptions"
      :maintenance-types="maintenanceTypes"
      :modal-action-message="modalActionMessage"
      :maintenance-type-origins="maintenanceTypeOrigins"
      :maintenance-type-reading-sources="maintenanceTypeReadingSources"
      :modal-description="modalDescription"
      :modal-draft="modalDraft"
      :order-creation-context="workOrderCreationContext"
      :modal-kicker="modalKicker"
      :modal-primary-action="modalPrimaryAction"
      :modal-title="modalTitle"
      :modal-type="activeMaintenanceModal"
      :modal-vehicle-maintenance-plans="modalVehicleMaintenancePlans"
      :order-priority-options="orderPriorityOptions"
      :order-status-filters="orderStatusFilters"
      :selected-vehicle="selectedVehicle"
      :selected-vehicle-maintenance-plans="selectedVehicleMaintenancePlans"
      :status-filters="statusFilters"
      :work-orders="workOrders"
      :cleanup-evidence="cleanupMaintenanceEvidence"
      @manage-work-order="(id, type, status) => openWorkOrderActionModal(id, type, status, 'order-detail')"
      @manage-work-order-cost="(id) => openWorkOrderCostModal(id, 'order-detail')"
      :fleet-order-context="fleetOrderContext"
      @return-to-fleet-plan="returnToFleetPlan"
      @close="closeMaintenanceModal"
      @create-work-order-from-maintenance-plan="
        (plan) => openCreateWorkOrder(plan.vehicleId || selectedVehicle.id, plan.id, plan.name)
      "
      @delete-maintenance-type="deleteMaintenanceType"
      @copy-maintenance-type="copyMaintenanceType"
      @open-delete-maintenance-plan="openDeleteMaintenancePlan"
      @open-edit-maintenance-plan="openEditMaintenancePlan"
      @open-maintenance-modal="openMaintenanceModal"
      @open-order-in-table="openLinkedOrder"
      @edit-before-renewal="editBeforeRenewal"
      @renew-maintenance="openRenewMaintenance"
      @submit="submitMaintenanceModal"
      @sync-maintenance-type-draft="syncMaintenanceTypeDraft"
      @sync-maintenance-vehicle-draft="syncMaintenanceVehicleDraft"
      @sync-order-maintenance-plan-draft="syncOrderMaintenancePlanDraft"
      @sync-order-vehicle-draft="syncOrderVehicleDraft"
      @update-maintenance-type="updateMaintenanceType"
    />
  </section>
</template>

<script setup>
import CampoFecha from "../components/ui/CampoFecha.vue"
import { computed, defineAsyncComponent, nextTick, ref, watch } from "vue"
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRoute, useRouter } from "vue-router"

import SvgIcon from "../components/icons/SvgIcon.vue"
import { analysisPeriodOptions } from "../utils/maintenance/maintenanceAnalysisRange.js"
import { maintenanceDay } from "../utils/maintenance/maintenanceHistoricalReading.js"
import MaintenanceOverviewTab from "../components/maintenance/MaintenanceFleetTab.vue"
import MaintenanceDriversTab from "../components/maintenance/MaintenanceDriversTab.vue"
import MaintenanceWorkOrdersTab from "../components/maintenance/MaintenanceWorkOrdersTab.vue"
import MaintenanceCostsTab from "../components/maintenance/MaintenanceCostsTab.vue"
import { useMaintenanceModule } from "../composables/maintenance/useMaintenanceModule.js"
import { useFleetOrderNavigation } from "../composables/maintenance/useFleetOrderNavigation.js"
import "../components/maintenance/maintenance.css"
import { useAccessControl } from "../composables/auth/useAccessControl.js"
import { permisosDeMantenciones } from "../utils/maintenance/permisosDeMantenciones.js"

const loadMaintenanceActionModal = () =>
  import("../components/maintenance/MaintenanceActionModal.vue")

const MaintenanceActionModal = defineAsyncComponent(loadMaintenanceActionModal)
const MaintenanceFleetExportModal = defineAsyncComponent(
  () => import("../components/maintenance/MaintenanceFleetExportModal.vue"),
)

const route = useRoute()
const router = useRouter()
const orderSection = ref("work-orders")
const focusedOrderId = ref("")
const maintenanceMain = ref(null)
const analysisPeriod = ref('6')
const analysisTab = ref(null)
const analysisToday = maintenanceDay(new Date())
const analysisFrom = ref(analysisToday.slice(0, 7) + '-01')
const analysisTo = ref(analysisToday)
const fleetTable = ref(null)
const fleetExportRows = ref(null)
const fleetExportInitialIds = ref([])
const openFleetExport = () => {
  fleetExportError.value = ""
  fleetExportInitialIds.value = (fleetTable.value?.getExportRows() || []).map((row) => row.id)
  fleetExportRows.value = fleetTable.value?.getExportRows(true) || []
}
const closeFleetExport = () => {
  if (!isExportingFleet.value) fleetExportRows.value = null
}
const isExportingFleet = ref(false)
const fleetExportError = ref("")
const exportFleet = async ({ format, rows }) => {
  if (isExportingFleet.value) return
  fleetExportError.value = ""
  if (!rows?.length) {
    fleetExportError.value = "No hay vehiculos para exportar."
    return
  }
  isExportingFleet.value = true
  try {
    const context = {
      company: activeCompanyLabel.value,
      reportWidthPx: Math.max(
        1000,
        Math.min(2560, (window.screen?.availWidth || window.innerWidth) - 24),
      ),
    }
    if (format === "pdf") {
      const { exportMaintenanceFleetPdf } =
        await import("../services/maintenance/maintenanceFleetPdfExportService.js")
      await exportMaintenanceFleetPdf(rows, context)
    } else {
      const { exportMaintenanceFleetExcel } =
        await import("../services/maintenance/maintenanceFleetExportService.js")
      await exportMaintenanceFleetExcel(rows, context)
    }
    fleetExportRows.value = null
  } catch {
    fleetExportError.value = "No fue posible exportar la flota. Intenta nuevamente."
  } finally {
    isExportingFleet.value = false
  }
}
const { visibleAssets: assets, accessibleCompanies: companies, canAccessFunction } = useAccessControl()

const {
  saving,
  closingPlanPreview,
  canEditPlans,
  canEditOrders,
  activeTab,
  activeCompanyLabel,
  activeMaintenanceModal,
  applyMetricFilter,
  applyOrderMetricFilter,
  clearFilters,
  clearOrderFilters,
  closeMaintenanceModal,
  cleanupMaintenanceEvidence,
  maintenanceTypeOrigins,
  maintenanceTypeReadingSources,
  createWorkOrderFromMaintenancePlan,
  deleteMaintenanceType,
  copyMaintenanceType,
  filteredMaintenanceItems,
  filteredWorkOrders,
  getMaintenancePlanDetails,
  getMaintenancePlanPillClass,
  getMaintenancePlanStatusClass,
  getMaintenancePlanStatusMessage,
  getOrderStatusClass,
  getOrderStatusIcon,
  getOrderStatusIconClass,
  getOrderStatusLabel,
  getOrderSummaryMetricClass,
  getPriorityClass,
  getStatusClass,
  getStatusIconClass,
  getStatusLabel,
  getStatusTextClass,
  getSummaryMetricCardClass,
  getSummaryMetricIcon,
  getVehicleMaintenancePlans,
  getTaskStatusClass,
  hasHourMeterData,
  isBaseMaintenancePlan,
  isMaintenanceTemplateUsed,
  getMaintenanceReadingAtDate,
  maintenanceFeedbackMessage,
  maintenanceFeedbackAction,
  maintenanceItems,
  maintenanceReadingSources,
  maintenanceSummaryMetrics,
  maintenanceTypeCriterionOptions,
  maintenanceTypes,
  modalActionMessage,
  modalDescription,
  modalDraft,
  modalKicker,
  modalPrimaryAction,
  modalTitle,
  modalVehicleMaintenancePlans,
  openDeleteMaintenancePlan,
  openCreateWorkOrder,
  workOrderCreationContext,
  openEditMaintenancePlan,
  openMaintenanceModal,
  openRenewMaintenance,
  openWorkOrderCostModal,
  openVehicleCosts,
  openVehicleMaintenancePlans,
  fleetPlanFocus,
  openWorkOrderActionModal,
  openWorkOrderVehicleMaintenancePlans,
  editBeforeRenewal,
  orderPriorityOptions,
  orderSearchTerm,
  orderStatusFilters,
  orderSummaryMetrics,
  overviewMaintenanceItems,
  searchTerm,
  selectWorkOrder,
  selectedOrder,
  selectedOrderDetails,
  selectedOrderPriority,
  selectedOrderStatus,
  selectedOrderTaskRows,
  selectedOrderVehicle,
  selectedOrderWorkshop,
  selectedStatus,
  selectedType,
  selectedVehicle,
  selectedVehicleMaintenancePlans,
  selectedWorkshop,
  statusFilters,
  submitMaintenanceModal,
  updateMaintenanceType,
  syncMaintenanceTypeDraft,
  syncMaintenanceVehicleDraft,
  syncOrderMaintenancePlanDraft,
  syncOrderVehicleDraft,
  tabs,
  visibleWorkOrders,
  workOrders,
  workOrderWorkshopOptions,
  workshopOptions,
} = useMaintenanceModule({
  assets,
  companies,
  route,
  // NUESTROS PERMISOS (ver `permisosDeMantenciones`) y sin datos de
  // demostración: la fuente es la API.
  canAccessFunction: permisosDeMantenciones(canAccessFunction),
  allowDemo: false,
})

onBeforeRouteLeave(() => !saving.value)
onBeforeRouteUpdate(() => !saving.value)
const documentationReturnTab = ref('overview')
watch(activeTab, (next, previous) => {
  if (next === 'drivers' && tabs.some(tab => tab.id === previous)) documentationReturnTab.value = previous
})

const configureVehicleMaintenance = (vehicleId) => {
  openVehicleMaintenancePlans(vehicleId)
  openMaintenanceModal("maintenance", "maintenance-detail")
}
watch(fleetPlanFocus, async (request) => {
  if (!request) return
  await nextTick()
  if (request === fleetPlanFocus.value) fleetTable.value?.showVehiclePlans(request.vehicleId)
})

const openOrderInTable = async (orderId) => {
  closeMaintenanceModal()
  clearOrderFilters()
  selectWorkOrder(orderId)
  focusedOrderId.value = orderId
  orderSection.value = "work-orders"
  activeTab.value = "orders"
  await nextTick()
  maintenanceMain.value?.scrollTo({ top: 0 })
}

const {
  context: fleetOrderContext,
  open: openLinkedOrder,
  back: returnToFleetPlan,
  clear: clearFleetOrderContext,
} = useFleetOrderNavigation({
  activeTab,
  orders: workOrders,
  fleetTable,
  closeModal: closeMaintenanceModal,
  openOrder: openWorkOrderActionModal,
  showOrders: openOrderInTable,
})

watch(() => route.params.empresaId, clearFleetOrderContext)
watch(activeTab, (tab) => {
  if (tab !== 'orders') clearFleetOrderContext()
})

const openFleetWithStatus = (status) => {
  selectedStatus.value = status
  activeTab.value = "overview"
}

const openFleetWithVehicle = (plate) => {
  clearFilters()
  searchTerm.value = plate
  activeTab.value = "overview"
}

const openOrdersWithStatus = (status) => {
  clearOrderFilters()
  selectedOrderStatus.value = status
  orderSection.value = "work-orders"
  activeTab.value = "orders"
}

const dismissMaintenanceResult = () => {
  maintenanceFeedbackMessage.value = ""
  maintenanceFeedbackAction.value = null
}
const continueMaintenanceResult = () => {
  const action = maintenanceFeedbackAction.value
  if (!action) return
  if (action.type === 'order') {
    if (workOrders.value.some((order) => String(order.id) === String(action.orderId))) {
      void openLinkedOrder(action.orderId)
    }
  } else if (maintenanceItems.value.some((item) => String(item.id) === String(action.vehicleId))) {
    if (action.type === 'renew') openRenewMaintenance(action.vehicleId, action.planId)
    else openVehicleMaintenancePlans(action.vehicleId)
  }
  dismissMaintenanceResult()
}
watch(() => route.params.empresaId, dismissMaintenanceResult)

watch(orderSection, async () => {
  await nextTick()
  maintenanceMain.value?.scrollTo({ top: 0 })
})
watch(
  () => route.query.tab,
  (value) => {
    if (value === 'drivers' || tabs.some((tab) => tab.id === value)) activeTab.value = value
  },
  { immediate: true },
)
watch(activeTab, (value) => {
  if (route.query.tab !== value) {
    const query = { ...route.query, tab: value }
    if (value !== 'orders') delete query.orderId
    if (value !== 'drivers') delete query.driverId
    void router.replace({ query })
  }
})
const handledSearchOrder = ref('')
watch([() => route.params.empresaId, () => route.query.orderId, workOrders], async ([companyId, orderId]) => {
  if (!orderId) { handledSearchOrder.value = ''; return }
  const signature = `${companyId}:${orderId}`
  if (handledSearchOrder.value === signature || !workOrders.value.some(order => String(order.id) === String(orderId))) return
  handledSearchOrder.value = signature
  await nextTick()
  if (String(route.params.empresaId) === String(companyId) && String(route.query.orderId) === String(orderId)) void openLinkedOrder(String(orderId))
}, { immediate: true })
</script>

<style scoped>
.analysis-date-field { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; }
.analysis-date-field input { min-width: 0; height: 38px; padding: 0 8px; border: 1px solid #ccd8eb; border-radius: 5px; background: white; color: #102372; }
.fleet-toolbar-summary {
  display: flex;
  flex: 1 1 300px;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px 16px;
  min-width: 0;
}
.maintenance-context-actions .legacy-order-toggle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-width: 48px;
  padding: 0 8px;
  color: #9a5700;
  border-color: #e8cda8;
}
.legacy-order-toggle :deep(svg) { width: 16px; height: 16px; }
.legacy-review-backdrop { position: fixed; inset: 0; z-index: 3100; display: flex; align-items: center; justify-content: center; padding: 16px; background: rgb(15 23 42 / 55%); }
.legacy-review-dialog { display: flex; flex-direction: column; width: min(900px, 100%); max-height: calc(100dvh - 32px); border: 1px solid #dce3ee; border-radius: 8px; background: #fff; color: #10234c; box-shadow: 0 24px 80px rgb(15 23 42 / 24%); overflow: hidden; }
.legacy-review-dialog > header { display: flex; flex-shrink: 0; align-items: center; justify-content: space-between; gap: 12px; padding: 20px 24px; border-bottom: 1px solid #dce3ee; background: #f7f9fc; }
.legacy-review-heading { display: flex; align-items: center; gap: 12px; min-width: 0; }
.legacy-review-symbol { display: inline-flex; align-items: center; justify-content: center; width: 48px; height: 48px; flex-shrink: 0; border-radius: 8px; background: #edf2ff; color: #1460df; }
.legacy-review-dialog .legacy-review-symbol :deep(svg) { width: 24px; height: 24px; }
.legacy-review-dialog h2 { margin: 0; font-size: 20px; line-height: 1.3; font-weight: 800; overflow-wrap: anywhere; }
.legacy-review-subtitle { margin-top: 5px; font-size: 12px; color: #52658c; }
.legacy-review-subtitle > span { padding: 0 4px; }
.legacy-review-dialog button { display: inline-flex; align-items: center; justify-content: center; width: 36px; height: 36px; flex-shrink: 0; border: 1px solid #cfd8e6; border-radius: 6px; background: #fff; color: #102372; cursor: pointer; }
.legacy-review-dialog button:hover { background: #f4f7fb; }
.legacy-review-dialog button:focus-visible { outline: 2px solid #1460df; outline-offset: 2px; }
.legacy-review-dialog :deep(svg) { width: 16px; height: 16px; }
.legacy-review-body { display: flex; flex-direction: column; min-height: 0; padding: 20px 24px 24px; overflow: auto; }
.legacy-review-notice { display: flex; align-items: flex-start; gap: 10px; padding-left: 12px; border-left: 3px solid #ff6600; }
.legacy-review-notice > :deep(.svg-icon-wrapper) { flex: 0 0 18px; margin-top: 2px; color: #52658c; }
.legacy-review-notice p { margin: 0; padding: 0; font-size: 13px; font-weight: 400; line-height: 1.6; color: #52658c; }
.legacy-review-list-heading { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px; margin: 22px 0 10px; }
.legacy-review-list-heading h3 { margin: 0; font-size: 13px; font-weight: 700; color: #102372; }
.legacy-review-list-heading h3 > span { display: inline-block; margin-left: 6px; padding: 2px 7px; border-radius: 4px; background: #edf2ff; font-size: 11px; }
.legacy-review-state { padding: 4px 8px; border-radius: 4px; background: #fff7e6; color: #995700; font-size: 11px; font-weight: 600; }
.legacy-order-review { min-height: 0; max-height: 260px; overflow: auto; overscroll-behavior: contain; border: 1px solid #d8e0eb; border-radius: 6px; font-size: 12px; }
.legacy-order-review table { width: 100%; border-collapse: collapse; text-align: left; }
.legacy-order-review th, .legacy-order-review td { padding: 13px 14px; border-bottom: 1px solid #e5eaf1; vertical-align: top; overflow-wrap: anywhere; }
.legacy-order-review th { position: sticky; top: 0; background: #edf3f9; color: #52658c; font-size: 11px; font-weight: 700; }
.legacy-order-review td { color: #52658c; }
.legacy-order-review td strong { color: #102372; font-weight: 700; }
.legacy-order-review tbody tr:last-child td { border-bottom: 0; }
.legacy-review-dialog > footer { display: flex; flex-shrink: 0; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; padding: 14px 24px; border-top: 1px solid #d8e0eb; background: #f7f9fc; }
.legacy-review-dialog > footer > span { font-size: 11px; color: #52658c; }
.legacy-review-dialog button.legacy-review-done { width: auto; min-width: 110px; height: 38px; padding: 0 16px; background: #ff6600; border-color: #ff6600; color: #fff; font-size: 12px; font-weight: 700; }
.legacy-review-dialog button.legacy-review-done:hover { background: #e65c00; }
@media (max-width: 480px) {
  .legacy-review-dialog > header, .legacy-review-body, .legacy-review-dialog > footer { padding: 16px; }
  .legacy-review-dialog h2 { font-size: 18px; }
  .legacy-review-symbol { width: 40px; height: 40px; }
  .legacy-order-review th, .legacy-order-review td { padding: 10px; }
}
@media (max-width: 640px) {
  .fleet-toolbar-summary { grid-column: 1 / -1; }
}
.maintenance-result {
  position: fixed;
  z-index: 3100;
  top: 88px;
  left: 50%;
  transform: translateX(-50%);
  width: min(480px, calc(100vw - 32px));
  display: flex;
  flex-shrink: 0;
  align-items: flex-start;
  gap: 12px;
  padding: 16px;
  background: #fff;
  border: 1px solid #b8cbea;
  border-top: 3px solid #102372;
  border-radius: 8px;
  box-shadow: 0 8px 28px rgb(16 35 114 / 16%);
  color: #102372;
  font-size: 12px;
}
.maintenance-result-icon { display: grid; place-items: center; width: 36px; height: 36px; flex: 0 0 36px; background: #eef4ff; color: #102372; border-radius: 8px; }
.maintenance-result-content { flex: 1; min-width: 0; display: grid; gap: 5px; }
.maintenance-result-content > strong { font-size: 13px; font-weight: 700; }
.maintenance-result-content > span { color: #102372; font-size: 14px; font-weight: 600; line-height: 1.5; overflow-wrap: anywhere; }
.maintenance-result .maintenance-result-action { cursor: pointer; justify-self: start; margin-top: 5px; border: 0; padding: 0; background: transparent; font-size: 12px; font-weight: 700; color: #102372; text-decoration: underline; text-underline-offset: 3px; }
.maintenance-result button[aria-label="Descartar mensaje"] { display: grid; place-items: center; width: 26px; height: 26px; padding: 0; flex-shrink: 0; border: 0; border-radius: 4px; background: transparent; color: #7184a3; }
.maintenance-result button[aria-label="Descartar mensaje"]:hover { background: #f3f7fc; color: #102372; }
.maintenance-result button:focus-visible { outline: 2px solid #086cff; outline-offset: 3px; }
@media (max-width: 600px) { .maintenance-result { top: 76px; } }
.maintenance-result :deep(svg) { width: 16px; height: 16px; }
.fleet-order-context {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  padding: 10px 20px;
  border-bottom: 1px solid #d8e0eb;
  background: #fff;
  color: #52688f;
  font-size: 12px;
}
.fleet-order-context button {
  padding: 7px 12px;
  border: 1px solid #cad6ed;
  border-radius: 6px;
  color: #102372;
  background: #fff;
}
.fleet-order-context span { overflow-wrap: anywhere; }
.maintenance-drivers-main {
  padding-bottom: 12px;
  overflow: hidden;
}
.maintenance-pending-plans-main { overflow: hidden; }
@media (max-width: 600px) {
  .maintenance-drivers-main {
    overflow-y: auto;
  }
}
.maintenance-view :deep(button:not(:disabled)),
.maintenance-view :deep(select:not(:disabled)),
.maintenance-view :deep([role="button"]:not([aria-disabled="true"])) {
  cursor: pointer;
}

.maintenance-view :deep(button:disabled),
.maintenance-view :deep(select:disabled),
.maintenance-view :deep([aria-disabled="true"]) {
  cursor: not-allowed;
}

.maintenance-module-nav {
  display: flex;
  min-height: 48px;
  flex-shrink: 0;
  align-items: flex-end;
  gap: 0.25rem;
  border-bottom: 1px solid #d8e0eb;
  background: #f7f9fc;
  padding: 0 20px;
}
.maintenance-navigation-bar { display: flex; align-items: stretch; justify-content: space-between; min-width: 0; flex-shrink: 0; background: #f7f9fc; border-bottom: 1px solid #d8e0eb; }
.maintenance-navigation-bar .maintenance-module-nav { min-width: 0; border-bottom: 0; }
.maintenance-documentation-link { display: inline-flex; align-items: center; justify-content: center; gap: 8px; flex-shrink: 0; min-height: 36px; margin: 6px 20px 6px 12px; padding: 0 12px; border: 1px solid #7d9fda; border-radius: 6px; background: #edf3fc; color: #214b90; font-size: 12px; font-weight: 700; white-space: nowrap; transition: background 150ms ease; }
.maintenance-documentation-link:hover { background: #e2ebf8; border-color: #527fc4; }
.maintenance-documentation-link:focus-visible { outline: 2px solid #ff6600; outline-offset: 2px; }
.maintenance-documentation-link :deep(svg), .maintenance-documentation-header button :deep(svg) { width: 16px; height: 16px; flex-shrink: 0; }
.maintenance-documentation-header { display: flex; flex-shrink: 0; flex-wrap: wrap; align-items: center; gap: 10px 20px; min-height: 48px; padding: 8px 20px; border-bottom: 1px solid #d8e0eb; background: #fff; font-size: 12px; color: #52658c; }
.maintenance-documentation-header button { display: inline-flex; align-items: center; gap: 6px; min-height: 32px; color: #102372; font-weight: 600; }
.maintenance-documentation-header strong { color: #102372; }
@media (max-width: 640px) {
  .maintenance-documentation-link { margin-right: 8px; padding-inline: 8px; gap: 4px; }
  .maintenance-documentation-header { padding-inline: 16px; }
}
.maintenance-context-toolbar {
  flex-shrink: 0;
  padding: 12px 20px;
  border-bottom: 1px solid #d8e0eb;
  background: white;
}
.maintenance-context-header { padding: 12px 20px; }
.maintenance-module-actions {
  display: flex;
  min-height: 38px;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.55rem;
  width: 100%;
}
.maintenance-module-actions span {
  margin-right: auto;
  color: #526b94;
  font-size: 12px;
  font-weight: 600;
}
.maintenance-context-toolbar .maintenance-module-actions button {
  min-width: auto;
  height: 38px;
  border: 1px solid #cfd8e6;
  border-radius: 6px;
  background: #fff;
  padding: 0 0.85rem;
  color: #102372;
  white-space: nowrap;
  font-size: 12px;
  font-weight: 600;
}
.maintenance-context-toolbar .maintenance-module-actions button.primary {
  border-color: #ff6600;
  background: #ff6600;
  color: #fff;
}
.maintenance-context-toolbar .analysis-actions select {
  width: 180px;
  height: 38px;
  border: 1px solid #cfd8e6;
  border-radius: 6px;
  background: #fff;
  padding: 0 12px;
  color: #102372;
  font-size: 12px;
  font-weight: 600;
}
.maintenance-context-toolbar .analysis-actions button.primary {
  min-width: 126px;
  border-color: #102372;
  background: #102372;
}
.maintenance-module-nav > button {
  min-width: 112px;
  height: 44px;
  border-bottom: 2px solid transparent;
  color: #64748b;
  font-size: 12px;
  font-weight: 800;
  padding-inline: 12px;
}
.maintenance-module-nav button:hover {
  color: #102372;
}
.maintenance-module-nav button.active {
  border-bottom-color: #ff6600;
  color: #102372;
}
.maintenance-header-button {
  display: inline-flex;
  height: 38px;
  align-items: center;
  justify-content: center;
  border: 1px solid #cfd8e6;
  border-radius: 0.4rem;
  background: #fff;
  padding: 0 0.8rem;
  color: #102372;
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
}
.maintenance-header-button.is-primary {
  border-color: #ff6600;
  background: #ff6600;
  color: #fff;
}
.maintenance-analysis-sections {
  display: flex;
  align-items: center;
  align-self: stretch;
  gap: 24px;
}
.maintenance-analysis-sections button {
  position: relative;
  min-height: 38px;
  border: 0;
  background: transparent;
  color: #536783;
  font-size: 12px;
  font-weight: 700;
}
.maintenance-analysis-sections button.active {
  color: #102372;
}
.maintenance-analysis-sections button.active::after {
  position: absolute;
  right: 0;
  bottom: -13px;
  left: 0;
  height: 2px;
  background: #ff6600;
  content: "";
}

@media (min-width: 761px) {
  .maintenance-work-orders-main {
    overflow-y: hidden !important;
  }
}

@media (max-width: 1100px) {
  .maintenance-module-nav {
    min-height: 0;
    flex-wrap: wrap;
    align-items: center;
    padding: 0 1rem;
  }

  .maintenance-module-nav > button {
    height: 48px;
  }

  .maintenance-module-actions {
    width: 100%;
    height: auto;
    justify-content: flex-end;
    margin-left: 0;
    padding: 0;
  }
}

@media (max-width: 640px) {
  .maintenance-module-nav {
    padding: 0 0.75rem;
    flex-wrap: nowrap;
    overflow-x: auto;
  }

  .maintenance-module-nav > button {
    min-width: 80px;
    flex: 0 0 auto;
  }

  .maintenance-module-actions {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .maintenance-module-actions span {
    grid-column: 1 / -1;
    margin: 0;
  }

  .maintenance-context-toolbar .maintenance-module-actions button {
    width: 100%;
    padding: 0 0.55rem;
  }

  .maintenance-module-actions .primary {
    grid-column: 1 / -1;
  }
  .maintenance-context-toolbar, .maintenance-context-header { padding: 12px; }
  .maintenance-context-actions { width: 100%; }
}

/* Con poco alto (zoom 150 % en un notebook: 512 px) se desplaza la pagina y
   no la tabla de Flota, que quedaba en una fila visible (24-11-2026). */
@media (max-height: 640px) {
  .maintenance-overview-main { overflow-y: auto !important; }
}
</style>
