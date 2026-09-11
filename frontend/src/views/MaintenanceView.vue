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
              class="h-7 rounded border border-[#cfd8e6] bg-white px-3 text-[10.5px] font-black text-[#102372] transition hover:border-[#ff6600] hover:text-[#ff6600]"
              @click="openPlanModal()"
            >
              Nuevo plan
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

      <!-- Pestañas: subrayado, no botones. -->
      <nav class="flex shrink-0 items-center gap-0 border-b border-[#cbd5e1] bg-white px-3">
        <button
          v-for="tab in tabs"
          :key="tab.id"
          type="button"
          class="border-b-2 px-3 py-1.5 text-[11px] font-black transition"
          :class="
            activeTab === tab.id
              ? 'border-[#ff6600] text-[#102372]'
              : 'border-transparent text-slate-500 hover:text-[#102372]'
          "
          @click="activeTab = tab.id"
        >
          {{ tab.label }}
        </button>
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

            <MaintenanceOrderList
              v-else-if="activeTab === 'orders'"
              :orders="visibleOrders"
              :can-manage="canManage"
              empty-label="Todavía no hay órdenes de trabajo."
              @change-status="handleChangeStatus"
              @open-costs="openCosts"
              @delete="handleDeleteOrder"
            />

            <div
              v-else-if="activeTab === 'calendar'"
              class="h-full overflow-auto rounded border border-[#d8dee8] bg-white"
            >
              <article
                v-for="orden in scheduledOrders"
                :key="orden.id"
                class="flex flex-wrap items-center justify-between gap-3 border-b border-[#eef2f7] px-3 py-2 last:border-b-0 hover:bg-[#f8fafc]"
              >
                <div class="flex min-w-0 items-center gap-3">
                  <div
                    class="w-[54px] shrink-0 rounded border border-[#e2e8f0] bg-[#f8fafc] py-1 text-center"
                  >
                    <p class="text-[9px] font-black uppercase text-slate-500">
                      {{ mesCorto(orden.scheduledFor) }}
                    </p>
                    <p class="text-[16px] font-black leading-none tabular-nums text-[#102372]">
                      {{ diaDelMes(orden.scheduledFor) }}
                    </p>
                  </div>

                  <div class="min-w-0">
                    <p class="truncate text-[11.5px] font-black text-[#102372]">
                      OT-{{ orden.number }} · {{ orden.title }}
                    </p>
                    <p class="text-[10px] font-bold text-slate-500">
                      {{ orden.assetName }}
                      <span v-if="orden.assignedTo">· {{ orden.assignedTo }}</span>
                    </p>
                  </div>
                </div>

                <span
                  class="shrink-0 rounded px-1.5 py-0.5 text-[9.5px] font-black"
                  :class="getOrderStatus(orden.status).class"
                >
                  {{ getOrderStatus(orden.status).label }}
                </span>
              </article>

              <p
                v-if="!scheduledOrders.length"
                class="px-4 py-10 text-center text-[11.5px] font-bold text-slate-500"
              >
                No hay órdenes con fecha programada.
              </p>
            </div>

            <MaintenanceOrderList
              v-else-if="activeTab === 'history'"
              :orders="historyOrders"
              :can-manage="false"
              show-closed
              empty-label="Todavía no se cerró ninguna orden."
              @open-costs="openCosts"
            />

            <div v-else class="flex h-full min-h-0 flex-col gap-2">
              <div class="grid shrink-0 gap-2 sm:grid-cols-3">
                <article
                  v-for="dato in costKpis"
                  :key="dato.label"
                  class="rounded border border-[#d8dee8] bg-white px-3 py-2"
                >
                  <p class="text-[9px] font-black uppercase tracking-[0.09em] text-slate-500">
                    {{ dato.label }}
                  </p>
                  <p class="mt-0.5 text-[17px] font-black leading-none tabular-nums text-[#102372]">
                    {{ dato.value }}
                  </p>
                </article>
              </div>

              <div class="min-h-0 flex-1 overflow-auto rounded border border-[#d8dee8] bg-white">
                <table class="min-w-full border-collapse text-left text-[11.5px]">
                  <thead class="sticky top-0 bg-[#f1f5f9] text-[9px] uppercase tracking-[0.07em]">
                    <tr class="border-b border-[#cbd5e1]">
                      <th class="px-2.5 py-1.5 font-black text-slate-600">OT</th>
                      <th class="px-2.5 py-1.5 font-black text-slate-600">Activo</th>
                      <th class="px-2.5 py-1.5 font-black text-slate-600">Estado</th>
                      <th class="px-2.5 py-1.5 text-right font-black text-slate-600">Ítems</th>
                      <th class="px-2.5 py-1.5 text-right font-black text-slate-600">Total</th>
                      <th class="px-2.5 py-1.5"></th>
                    </tr>
                  </thead>

                  <tbody>
                    <tr
                      v-for="orden in ordersWithCost"
                      :key="orden.id"
                      class="border-b border-[#eef2f7] hover:bg-[#f8fafc]"
                    >
                      <td class="px-2.5 py-1.5 font-black tabular-nums text-[#102372]">
                        OT-{{ orden.number }}
                      </td>
                      <td class="px-2.5 py-1.5 font-semibold text-slate-700">
                        {{ orden.assetName }}
                      </td>
                      <td class="px-2.5 py-1.5">
                        <span
                          class="rounded px-1.5 py-0.5 text-[9.5px] font-black"
                          :class="getOrderStatus(orden.status).class"
                        >
                          {{ getOrderStatus(orden.status).label }}
                        </span>
                      </td>
                      <td
                        class="px-2.5 py-1.5 text-right font-semibold tabular-nums text-slate-600"
                      >
                        {{ orden.itemCount }}
                      </td>
                      <td class="px-2.5 py-1.5 text-right font-black tabular-nums text-[#102372]">
                        {{ formatCurrency(orden.total) }}
                      </td>
                      <td class="px-2.5 py-1.5 text-right">
                        <button
                          type="button"
                          class="h-6 rounded border border-[#cfd8e6] bg-white px-2 text-[9.5px] font-black text-[#102372] hover:border-[#ff6600]"
                          @click="openCosts(orden)"
                        >
                          Detalle
                        </button>
                      </td>
                    </tr>
                  </tbody>

                  <!-- Fila de totales: un ERP cierra sus columnas. -->
                  <tfoot v-if="ordersWithCost.length" class="sticky bottom-0">
                    <tr class="border-t-2 border-[#cbd5e1] bg-[#f1f5f9]">
                      <td
                        colspan="4"
                        class="px-2.5 py-1.5 text-right text-[10px] font-black text-slate-600"
                      >
                        Total
                      </td>
                      <td
                        class="px-2.5 py-1.5 text-right text-[12px] font-black tabular-nums text-[#102372]"
                      >
                        {{ formatCurrency(costTotal) }}
                      </td>
                      <td></td>
                    </tr>
                  </tfoot>
                </table>

                <p
                  v-if="!ordersWithCost.length"
                  class="px-4 py-10 text-center text-[11.5px] font-bold text-slate-500"
                >
                  Todavía no hay costos cargados en ninguna orden.
                </p>
              </div>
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
import MaintenanceDetailRail from "../components/maintenance/MaintenanceDetailRail.vue"
import MaintenanceKpiBar from "../components/maintenance/MaintenanceKpiBar.vue"
import MaintenanceOrderList from "../components/maintenance/MaintenanceOrderList.vue"
import MaintenancePlanGrid from "../components/maintenance/MaintenancePlanGrid.vue"
import { useAccessControl } from "../composables/auth/useAccessControl.js"
import { useMaintenanceModule } from "../composables/maintenance/useMaintenanceModule.js"
import {
  ORDER_STATUSES,
  PLAN_STATUSES,
  formatCurrency,
  getOrderStatus,
} from "../utils/maintenance/maintenanceFormatUtils.js"

const MaintenancePlanModal = defineAsyncComponent(
  () => import("../components/maintenance/MaintenancePlanModal.vue"),
)
const MaintenanceOrderModal = defineAsyncComponent(
  () => import("../components/maintenance/MaintenanceOrderModal.vue"),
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
  visibleOrders,
  historyOrders,
  scheduledOrders,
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

const ordersWithCost = computed(() => {
  return visibleOrders.value
    .filter((orden) => Number(orden.total) > 0)
    .sort((primera, segunda) => Number(segunda.total) - Number(primera.total))
})

const costTotal = computed(() => {
  return ordersWithCost.value.reduce((suma, orden) => suma + Number(orden.total), 0)
})

const costKpis = computed(() => {
  const cantidad = ordersWithCost.value.length

  return [
    { label: "Total cerrado", value: formatCurrency(summary.value.closedCost) },
    { label: "Órdenes con costo", value: cantidad },
    {
      label: "Promedio por orden",
      value: formatCurrency(cantidad ? costTotal.value / cantidad : 0),
    },
  ]
})

const MESES = ["ENE", "FEB", "MAR", "ABR", "MAY", "JUN", "JUL", "AGO", "SEP", "OCT", "NOV", "DIC"]

const mesCorto = (fecha) => (fecha ? MESES[new Date(`${fecha}T00:00:00`).getMonth()] : "")
const diaDelMes = (fecha) => (fecha ? new Date(`${fecha}T00:00:00`).getDate() : "")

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
