<template>
  <section class="h-full min-h-0 overflow-hidden bg-[#eef2f7]">
    <main class="flex h-full min-h-0 flex-col overflow-hidden">
      <!-- ===================================================== -->
      <!-- BARRA DE MODULO                                       -->
      <!-- Delgada y con las acciones a la derecha: el titulo no  -->
      <!-- necesita 22px ni tres lineas, necesita no estorbar.    -->
      <!-- ===================================================== -->
      <header
        class="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#cbd5e1] bg-white px-4 py-2"
      >
        <div class="flex min-w-0 items-baseline gap-2">
          <h1 class="text-[13px] font-black text-[#102372]">Mantenciones</h1>
          <span class="text-[10px] font-bold text-slate-400">/</span>
          <span class="text-[11px] font-bold text-slate-500">
            {{ tabs.find((tab) => tab.id === activeTab)?.label }}
          </span>
        </div>

        <div class="flex flex-wrap items-center gap-1.5">
          <span class="mr-1 text-[10px] font-bold tabular-nums text-slate-500">
            {{ summary.plans }} planes · {{ summary.assets }} activos · {{ summary.openOrders }} OT
            abiertas
          </span>

          <template v-if="canManage">
            <button
              type="button"
              class="inline-flex h-7 items-center gap-1.5 rounded border border-[#cfd8e6] bg-white px-3 text-[10.5px] font-black text-[#102372] transition hover:border-[#ff6600] hover:text-[#ff6600]"
              @click="openPlanModal()"
            >
              <MaintenanceTabIcon name="plus" />
              Nuevo plan
            </button>

            <button
              type="button"
              class="inline-flex h-7 items-center gap-1.5 rounded border border-[#cfd8e6] bg-white px-3 text-[10.5px] font-black text-[#102372] transition hover:border-[#ff6600] hover:text-[#ff6600]"
              @click="showTypesModal = true"
            >
              <MaintenanceTabIcon name="types" />
              Tipos
            </button>

            <button
              type="button"
              class="h-7 rounded bg-[#ff6600] px-3 text-[10.5px] font-black text-white transition hover:bg-[#e65c00]"
              @click="openOrderModal()"
            >
              Nueva OT
            </button>
          </template>
        </div>
      </header>

      <!--
        Solapas reales, como las de Activos: rail gris con borde, la
        activa rellena en azul corporativo y con su icono. El subrayado
        de antes se leía como menú de texto, no como módulo.
      -->
      <nav class="shrink-0 border-b border-[#cbd5e1] bg-white px-3 py-2">
        <div class="inline-flex rounded-xl border border-[#d8dee8] bg-[#f8fafc] px-1 pt-1">
          <button
            v-for="tab in tabs"
            :key="tab.id"
            type="button"
            class="flex h-8 min-w-[96px] items-center justify-center gap-1.5 rounded-t-lg border border-b-0 px-3 text-[10.5px] font-black transition"
            :class="
              activeTab === tab.id
                ? 'translate-y-px border-[#102372] bg-[#102372] text-white shadow-sm'
                : 'border-transparent bg-transparent text-[#102372] hover:bg-white hover:text-[#ff6600]'
            "
            @click="activeTab = tab.id"
          >
            <MaintenanceTabIcon :name="tab.icon" />
            {{ tab.label }}
          </button>
        </div>
      </nav>

      <div class="flex min-h-0 flex-1 flex-col gap-2 p-2">
        <MaintenanceKpiBar
          v-if="activeTab === 'overview'"
          :metrics="kpis"
          :active-id="statusFilter === 'all' ? null : statusFilter"
          @select="statusFilter = $event || 'all'"
        />

        <!-- Barra de filtros. El tablero mira la flota entera: filtrarlo
             dejaria unos KPI que no son los de nadie. -->
        <div
          v-if="activeTab !== 'dashboard'"
          class="flex shrink-0 flex-wrap items-center gap-1.5 rounded border border-[#d8dee8] bg-white px-2 py-1.5"
        >
          <input
            v-model="search"
            type="search"
            class="h-7 min-w-[180px] flex-1 rounded border border-[#cfd8e6] bg-white px-2 text-[11px] font-bold text-[#102372] outline-none placeholder:font-semibold placeholder:text-slate-400 focus:border-[#ff6600]"
            placeholder="Buscar activo, patente, plan u OT..."
          />

          <select v-model="assetFilter" :class="selectClass">
            <option value="">Todos los activos</option>
            <option v-for="activo in assetsWithMaintenance" :key="activo.id" :value="activo.id">
              {{ activo.name }}{{ activo.patente ? ` · ${activo.patente}` : "" }}
            </option>
          </select>

          <select v-if="activeTab === 'orders'" v-model="orderStatusFilter" :class="selectClass">
            <option value="all">Todos los estados</option>
            <option v-for="estado in orderStatuses" :key="estado.id" :value="estado.id">
              {{ estado.label }}
            </option>
          </select>

          <button
            v-if="hayFiltros"
            type="button"
            class="h-7 rounded border border-[#cfd8e6] bg-white px-2.5 text-[10px] font-black text-slate-600 hover:border-[#ff6600] hover:text-[#ff6600]"
            @click="limpiarFiltros"
          >
            Limpiar
          </button>
        </div>

        <p
          v-if="error"
          class="shrink-0 rounded border border-red-200 bg-red-50 px-2.5 py-1.5 text-[10.5px] font-bold text-red-700"
        >
          {{ error }}
        </p>

        <!-- ===================================================== -->
        <!-- CUERPO: grilla + detalle al costado                   -->
        <!-- ===================================================== -->
        <div class="flex min-h-0 flex-1 gap-2">
          <div class="min-w-0 flex-1">
            <MaintenanceDashboard
              v-if="activeTab === 'dashboard'"
              :fleet-rows="fleetRows"
              :plans="plans"
              :orders="orders"
              :can-manage="canManage"
              @open-order="openOrderModal"
              @new-plan="openPlanForAsset"
              @action="handleDashboardAction"
            />

            <MaintenancePlanGrid
              v-else-if="activeTab === 'overview'"
              :rows="sortedFleetRows"
              :columns="fleetColumns"
              :total-count="fleetRows.length"
              :plan-count="plans.length"
              :selected-id="selectedRow?.assetId"
              :sort-key="sortKey"
              :sort-dir="sortDir"
              :empty-label="
                fleetRows.length
                  ? 'Ningún activo coincide con el filtro.'
                  : 'No hay activos visibles en esta empresa.'
              "
              @select="selectRow"
              @sort="toggleSort"
            />

            <div v-else-if="activeTab === 'orders'" class="flex h-full min-h-0 flex-col gap-2">
              <!-- Calendario e Historial eran pestañas casi vacías: son
                   la misma lista mirada distinto. -->
              <div class="flex shrink-0 flex-wrap items-center gap-1">
                <button
                  v-for="vista in orderViews"
                  :key="vista.id"
                  type="button"
                  class="h-7 rounded border px-3 text-[10px] font-black transition"
                  :class="
                    orderView === vista.id
                      ? 'border-[#102372] bg-[#102372] text-white'
                      : 'border-[#cfd8e6] bg-white text-slate-600 hover:border-[#ff6600]'
                  "
                  @click="orderView = vista.id"
                >
                  {{ vista.label }}
                </button>
              </div>

              <MaintenanceOrderList
                :orders="orderViewRows"
                :can-manage="canManage && orderView !== 'history'"
                :show-closed="orderView === 'history'"
                :empty-label="emptyOrdersLabel"
                class="min-h-0 flex-1"
                @change-status="handleChangeStatus"
                @open-costs="openCosts"
                @delete="handleDeleteOrder"
              />
            </div>
          </div>

          <div
            v-if="activeTab === 'overview' && selectedRow"
            class="w-[320px] shrink-0 xl:w-[360px]"
          >
            <MaintenanceDetailRail
              :row="selectedRow"
              :orders="selectedRowOrders"
              :can-manage="canManage"
              @close="selectedAssetId = null"
              @edit="openPlanModal"
              @open-order="openOrderModal"
              @new-plan="openPlanForAsset"
            />
          </div>
        </div>
      </div>
    </main>

    <MaintenancePlanModal
      v-if="showPlanModal"
      v-model="showPlanModal"
      :plan="editingPlan"
      :preset-asset-id="presetAssetId"
      :plan-types="planTypes"
      :assets="companyAssets"
      @save="handleSavePlan"
      @delete="handleDeletePlan"
    />

    <MaintenanceOrderModal
      v-if="showOrderModal"
      v-model="showOrderModal"
      :plan="orderSourcePlan"
      :assets="companyAssets"
      @save="handleSaveOrder"
    />

    <MaintenanceTypesModal
      v-if="showTypesModal"
      v-model="showTypesModal"
      :types="planTypes"
      :plans="plans"
      :assets="companyAssets"
      :can-manage="canManage"
      @create="handleCreateType"
      @update="handleUpdateType"
      @delete="handleDeleteType"
      @apply="handleApplyType"
    />

    <MaintenanceCostsModal
      v-if="costsOrder"
      :order="costsOrder"
      :can-manage="canManage"
      :load-items="getOrderItems"
      @close="costsOrder = null"
      @add="handleAddItem"
      @delete="handleDeleteItem"
    />
  </section>
</template>

<script setup>
import { computed, defineAsyncComponent, ref } from "vue"
import { useRoute } from "vue-router"

import MaintenanceDashboard from "../components/maintenance/MaintenanceDashboard.vue"
import MaintenanceTabIcon from "../components/maintenance/MaintenanceTabIcon.vue"
import MaintenanceDetailRail from "../components/maintenance/MaintenanceDetailRail.vue"
import MaintenanceKpiBar from "../components/maintenance/MaintenanceKpiBar.vue"
import MaintenanceOrderList from "../components/maintenance/MaintenanceOrderList.vue"
import MaintenancePlanGrid from "../components/maintenance/MaintenancePlanGrid.vue"
import { useAccessControl } from "../composables/auth/useAccessControl.js"
import { useMaintenanceModule } from "../composables/maintenance/useMaintenanceModule.js"
import { ORDER_STATUSES, PLAN_STATUSES } from "../utils/maintenance/maintenanceFormatUtils.js"

const MaintenancePlanModal = defineAsyncComponent(
  () => import("../components/maintenance/MaintenancePlanModal.vue"),
)
const MaintenanceOrderModal = defineAsyncComponent(
  () => import("../components/maintenance/MaintenanceOrderModal.vue"),
)
const MaintenanceTypesModal = defineAsyncComponent(
  () => import("../components/maintenance/MaintenanceTypesModal.vue"),
)
const MaintenanceCostsModal = defineAsyncComponent(
  () => import("../components/maintenance/MaintenanceCostsModal.vue"),
)

const route = useRoute()
const { canAccessFunction, visibleAssets } = useAccessControl()

const companyId = computed(() => String(route.params.empresaId || ""))
const focusAssetId = computed(() => String(route.query.assetId || ""))

const orderStatuses = ORDER_STATUSES

const selectClass =
  "h-7 rounded border border-[#cfd8e6] bg-white px-2 text-[11px] font-bold text-[#102372] outline-none focus:border-[#ff6600]"

const canManage = computed(() => {
  return canAccessFunction("maintenance-manage", companyId.value, "edit")
})

/*
 * VA ANTES del composable, no despues: se le pasa como argumento, asi
 * que se evalua durante el setup. Declarado mas abajo estaria en su zona
 * muerta temporal y el modulo entero quedaria en blanco -- le paso a
 * Reportes por exactamente esto.
 *
 * Son TODOS los activos de la empresa, no solo los que ya tienen
 * mantenciones: el registro de flota los lista a todos, y el primer plan
 * de un camion se carga cuando ese camion no aparece en ninguna lista.
 */
const companyAssets = computed(() => {
  return (visibleAssets.value || [])
    .filter((activo) => !companyId.value || String(activo.companyId) === companyId.value)
    .map((activo) => ({
      id: String(activo.id),
      name: activo.nombrePantalla || activo.vehiculo || activo.name || String(activo.id),
      patente: activo.patente || "",
    }))
})

const {
  activeTab,
  tabs,
  search,
  statusFilter,
  orderStatusFilter,
  assetFilter,
  planTypes,
  error,
  plans,
  orders,
  fleetRows,
  visibleFleetRows,
  orderView,
  orderViews,
  orderViewRows,
  summary,
  assetsWithMaintenance,
  createPlan,
  updatePlan,
  deletePlan,
  createOrder,
  updateOrder,
  deleteOrder,
  addOrderItem,
  deleteOrderItem,
  getOrderItems,
  createPlanType,
  updatePlanType,
  deletePlanType,
  applyPlanType,
} = useMaintenanceModule({ companyId, focusAssetId, assets: companyAssets })

const fleetColumns = [
  { id: "assetName", label: "Activo", width: "w-[24%]" },
  { id: "planCount", label: "Planes", align: "right", width: "w-[9%]" },
  { id: "nextPlan", label: "Próxima mantención", sortable: false, width: "w-[25%]" },
  { id: "reading", label: "Lectura", align: "right", sortable: false, width: "w-[14%]" },
  { id: "remaining", label: "Restante", align: "right", sortable: false, width: "w-[13%]" },
  { id: "status", label: "Estado", sortable: false, width: "w-[15%]" },
]

/*
 * La grilla se ordena por columna, pero el orden por defecto sigue
 * siendo el de urgencia que arma el composable: lo primero que hay que
 * ver al entrar es lo vencido, no la A de Ana.
 */
const sortKey = ref("")
const sortDir = ref("asc")

const toggleSort = (columna) => {
  if (sortKey.value === columna) {
    sortDir.value = sortDir.value === "asc" ? "desc" : "asc"

    return
  }

  sortKey.value = columna
  sortDir.value = "asc"
}

const sortedFleetRows = computed(() => {
  if (!sortKey.value) return visibleFleetRows.value

  const signo = sortDir.value === "asc" ? 1 : -1

  return [...visibleFleetRows.value].sort((primero, segundo) => {
    const a = primero[sortKey.value]
    const b = segundo[sortKey.value]

    if (a === null || a === undefined) return 1
    if (b === null || b === undefined) return -1

    if (typeof a === "number" && typeof b === "number") return (a - b) * signo

    return String(a).localeCompare(String(b), "es") * signo
  })
})

const kpis = computed(() => {
  return PLAN_STATUSES.filter((estado) => estado.id !== "sin-configurar").map((estado) => ({
    id: estado.id,
    label: estado.label,
    dotClass: estado.dotClass,
    value: summary.value.byStatus[estado.id] || 0,
  }))
})

const hayFiltros = computed(() => {
  return Boolean(search.value || assetFilter.value) || statusFilter.value !== "all"
})

const limpiarFiltros = () => {
  search.value = ""
  assetFilter.value = ""
  statusFilter.value = "all"
  orderStatusFilter.value = "all"
}

const selectedAssetId = ref(null)

const selectedRow = computed(() => {
  return (
    fleetRows.value.find((fila) => String(fila.assetId) === String(selectedAssetId.value)) || null
  )
})

/** Las órdenes del EQUIPO, no las de un plan: el detalle es el equipo. */
const selectedRowOrders = computed(() => {
  if (!selectedRow.value) return []

  return orders.value.filter((orden) => {
    return String(orden.assetId) === String(selectedRow.value.assetId)
  })
})

const selectRow = (fila) => {
  selectedAssetId.value =
    String(fila.assetId) === String(selectedAssetId.value) ? null : fila.assetId
}

/* Dar de alta un plan con el equipo ya elegido: un paso menos. */
const openPlanForAsset = (fila) => {
  editingPlan.value = null
  presetAssetId.value = fila?.assetId || ""
  showPlanModal.value = true
}

/*
 * La banda y las tarjetas del tablero llevan a donde se resuelve cada
 * cosa. Un tablero que solo informa obliga a buscar despues la pantalla
 * correcta, y ese paso es donde se abandona.
 */
const handleDashboardAction = (accion) => {
  if (accion === "types") {
    showTypesModal.value = true

    return
  }

  if (accion === "orders") {
    activeTab.value = "orders"
    orderView.value = "open"

    return
  }

  // "attention" y "blind" viven en la flota, filtrada por lo que urge.
  activeTab.value = "overview"
  statusFilter.value = accion === "blind" ? "sin-lectura" : "vencida"
}

const emptyOrdersLabel = computed(() => {
  const porVista = {
    open: "No hay órdenes abiertas.",
    scheduled: "No hay órdenes con fecha programada.",
    history: "Todavía no se cerró ninguna orden.",
    all: "Todavía no hay órdenes de trabajo.",
  }

  return porVista[orderView.value] || porVista.all
})

const showTypesModal = ref(false)

/*
 * Los emits del modal traen un control para resolver la promesa: hace
 * falta saber si el servidor acepto y con que id quedo el tipo.
 */
const conResultado = async (accion, control) => {
  try {
    const resultado = await accion()

    control?.resolve?.(resultado)

    return resultado
  } catch (e) {
    control?.reject?.(e)

    throw e
  }
}

const handleCreateType = (datos, control) => {
  if (!canManage.value) return

  return conResultado(() => createPlanType(datos), control).catch(() => {})
}

const handleUpdateType = (typeId, cambios, control) => {
  if (!canManage.value) return

  return conResultado(() => updatePlanType(typeId, cambios), control).catch(() => {})
}

const handleDeleteType = (typeId, control) => {
  if (!canManage.value) return

  return conResultado(() => deletePlanType(typeId), control).catch(() => {})
}

const handleApplyType = (typeId, assetIds, control) => {
  if (!canManage.value) return

  return conResultado(() => applyPlanType(typeId, assetIds), control).catch(() => {})
}

const showPlanModal = ref(false)
const editingPlan = ref(null)
const presetAssetId = ref("")
const showOrderModal = ref(false)
const orderSourcePlan = ref(null)
const costsOrder = ref(null)

const openPlanModal = (plan = null) => {
  editingPlan.value = plan
  presetAssetId.value = plan ? "" : selectedRow.value?.assetId || ""
  showPlanModal.value = true
}

const openOrderModal = (plan = null) => {
  orderSourcePlan.value = plan
  showOrderModal.value = true
}

const openCosts = (orden) => {
  costsOrder.value = orden
}

const avisar = (e) => {
  window.alert(e?.message || "No se pudo completar la operación")
}

const handleSavePlan = async (datos) => {
  try {
    if (editingPlan.value) {
      await updatePlan(editingPlan.value.id, datos)
    } else {
      await createPlan(datos)
    }

    showPlanModal.value = false
  } catch (e) {
    avisar(e)
  }
}

const handleDeletePlan = async () => {
  if (!editingPlan.value) return

  try {
    await deletePlan(editingPlan.value.id)
    selectedAssetId.value = null
    showPlanModal.value = false
  } catch (e) {
    avisar(e)
  }
}

const handleSaveOrder = async (datos) => {
  try {
    await createOrder(datos)
    showOrderModal.value = false
  } catch (e) {
    avisar(e)
  }
}

const handleChangeStatus = async (orden, status) => {
  try {
    await updateOrder(orden.id, { status })
  } catch (e) {
    avisar(e)
  }
}

const handleDeleteOrder = async (orden) => {
  if (!window.confirm(`¿Eliminar la OT-${orden.number}? Se van también sus costos.`)) return

  try {
    await deleteOrder(orden.id)
  } catch (e) {
    avisar(e)
  }
}

const handleAddItem = async (item) => {
  if (!costsOrder.value) return

  try {
    await addOrderItem(costsOrder.value.id, item)
  } catch (e) {
    avisar(e)
  }
}

const handleDeleteItem = async (itemId) => {
  try {
    await deleteOrderItem(itemId)
  } catch (e) {
    avisar(e)
  }
}
</script>
