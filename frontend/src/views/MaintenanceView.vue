<template>
  <section class="h-full min-h-0 overflow-hidden bg-[#f5f8fc]">
    <main class="flex h-full min-h-0 flex-col overflow-hidden px-4 py-3 sm:px-5 lg:px-6">
      <!-- ===================================================== -->
      <!-- ENCABEZADO                                            -->
      <!-- ===================================================== -->
      <header class="shrink-0 border-b border-[#d8dee8] pb-3">
        <div class="flex flex-wrap items-end justify-between gap-3">
          <div class="min-w-0">
            <p class="text-[11px] font-black uppercase tracking-[0.18em] text-[#ff6600]">
              Mantenciones
            </p>

            <h1 class="mt-1.5 text-[22px] font-black leading-tight text-[#102372]">
              Control de la flota
            </h1>

            <p class="mt-0.5 text-[12px] font-semibold text-slate-600">
              {{ summary.plans }} planes sobre {{ summary.assets }} activos ·
              {{ summary.openOrders }} órdenes abiertas
            </p>
          </div>

          <div v-if="canManage" class="flex flex-wrap items-center gap-2">
            <button
              type="button"
              class="h-10 rounded-lg border border-[#cfd8e6] bg-white px-5 text-[12px] font-black text-[#102372] shadow-sm transition hover:border-[#ff6600] hover:text-[#ff6600]"
              @click="openPlanModal()"
            >
              Nuevo plan
            </button>

            <button
              type="button"
              class="h-10 rounded-lg bg-[#ff6600] px-5 text-[12px] font-black text-white shadow-sm transition hover:bg-[#e65c00]"
              @click="openOrderModal()"
            >
              Nueva orden
            </button>
          </div>
        </div>

        <nav class="mt-3 flex flex-wrap items-center gap-2">
          <button
            v-for="tab in tabs"
            :key="tab.id"
            type="button"
            class="h-8 rounded-lg border px-3.5 text-[11px] font-black transition"
            :class="
              activeTab === tab.id
                ? 'border-[#ff6600] bg-[#fff7ed] text-[#c2410c]'
                : 'border-[#cfd8e6] bg-white text-slate-600 hover:border-[#ff6600]/60'
            "
            @click="activeTab = tab.id"
          >
            {{ tab.label }}
          </button>
        </nav>
      </header>

      <!-- ===================================================== -->
      <!-- FILTROS                                               -->
      <!-- ===================================================== -->
      <div class="mt-3 flex shrink-0 flex-wrap items-center gap-2">
        <input
          v-model="search"
          type="search"
          class="h-9 min-w-[200px] flex-1 rounded-lg border border-[#cfd8e6] bg-white px-3 text-[12px] font-bold text-[#102372] outline-none placeholder:text-slate-400 focus:border-[#ff6600]"
          placeholder="Buscar por activo, patente, plan u OT..."
        />

        <select
          v-model="assetFilter"
          class="h-9 rounded-lg border border-[#cfd8e6] bg-white px-3 text-[12px] font-bold text-[#102372] outline-none focus:border-[#ff6600]"
        >
          <option value="">Todos los activos</option>
          <option v-for="activo in assetsWithMaintenance" :key="activo.id" :value="activo.id">
            {{ activo.name }}{{ activo.patente ? ` · ${activo.patente}` : "" }}
          </option>
        </select>

        <select
          v-if="activeTab === 'overview'"
          v-model="statusFilter"
          class="h-9 rounded-lg border border-[#cfd8e6] bg-white px-3 text-[12px] font-bold text-[#102372] outline-none focus:border-[#ff6600]"
        >
          <option value="all">Todos los estados</option>
          <option v-for="estado in planStatuses" :key="estado.id" :value="estado.id">
            {{ estado.label }}
          </option>
        </select>

        <select
          v-if="activeTab === 'orders'"
          v-model="orderStatusFilter"
          class="h-9 rounded-lg border border-[#cfd8e6] bg-white px-3 text-[12px] font-bold text-[#102372] outline-none focus:border-[#ff6600]"
        >
          <option value="all">Todos los estados</option>
          <option v-for="estado in orderStatuses" :key="estado.id" :value="estado.id">
            {{ estado.label }}
          </option>
        </select>
      </div>

      <p
        v-if="error"
        class="mt-2 shrink-0 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-bold text-red-700"
      >
        {{ error }}
      </p>

      <!-- ===================================================== -->
      <!-- CONTENIDO                                             -->
      <!-- ===================================================== -->
      <div class="mt-3 min-h-0 flex-1 overflow-auto">
        <!-- RESUMEN: los planes, ordenados por urgencia -->
        <template v-if="activeTab === 'overview'">
          <div class="mb-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
            <article
              v-for="estado in planStatuses"
              :key="estado.id"
              class="rounded-xl border border-[#d8dee8] bg-white px-3 py-2.5"
            >
              <div class="flex items-center gap-1.5">
                <span class="h-2 w-2 rounded-full" :class="estado.dotClass"></span>
                <span class="text-[10px] font-black uppercase tracking-[0.08em] text-slate-500">
                  {{ estado.label }}
                </span>
              </div>

              <p class="mt-1 text-[20px] font-black leading-none text-[#102372]">
                {{ summary.byStatus[estado.id] || 0 }}
              </p>
            </article>
          </div>

          <div class="overflow-hidden rounded-xl border border-[#d8dee8] bg-white">
            <table class="min-w-full border-collapse text-left text-[12px]">
              <thead class="bg-[#f6f8fb] text-[10px] uppercase tracking-[0.06em] text-slate-500">
                <tr>
                  <th class="px-3 py-2 font-black">Activo</th>
                  <th class="px-3 py-2 font-black">Plan</th>
                  <th class="px-3 py-2 font-black">Cada</th>
                  <th class="px-3 py-2 font-black">Lectura actual</th>
                  <th class="px-3 py-2 font-black">Estado</th>
                  <th class="px-3 py-2"></th>
                </tr>
              </thead>

              <tbody>
                <tr
                  v-for="plan in visiblePlans"
                  :key="plan.id"
                  class="border-t border-[#eef2f7] hover:bg-[#f8fafc]"
                >
                  <td class="px-3 py-2">
                    <p class="font-black text-[#102372]">{{ plan.assetName }}</p>
                    <p v-if="plan.assetPatente" class="text-[10px] font-bold text-slate-500">
                      {{ plan.assetPatente }}
                    </p>
                  </td>

                  <td class="px-3 py-2 font-bold text-slate-700">{{ plan.name }}</td>

                  <td class="px-3 py-2 font-semibold text-slate-600">
                    {{ formatReading(plan.interval, plan.criterion) }}
                  </td>

                  <td class="px-3 py-2 font-semibold text-slate-600">
                    {{ formatReading(plan.currentReading, plan.criterion) }}
                  </td>

                  <td class="px-3 py-2">
                    <div class="flex items-center gap-1.5">
                      <span
                        class="h-2 w-2 shrink-0 rounded-full"
                        :class="getPlanStatus(plan.status).dotClass"
                      ></span>
                      <span class="font-black" :class="getPlanStatus(plan.status).textClass">
                        {{ getPlanStatus(plan.status).label }}
                      </span>
                    </div>

                    <p class="mt-0.5 text-[10px] font-bold text-slate-500">
                      {{ formatRemaining(plan.remaining, plan.criterion) }}
                    </p>
                  </td>

                  <td class="px-3 py-2 text-right">
                    <div v-if="canManage" class="flex justify-end gap-1.5">
                      <button
                        type="button"
                        class="h-7 rounded-md border border-[#cfd8e6] bg-white px-2.5 text-[10px] font-black text-[#102372] hover:border-[#ff6600]"
                        @click="openOrderModal(plan)"
                      >
                        Abrir OT
                      </button>

                      <button
                        type="button"
                        class="h-7 rounded-md border border-[#cfd8e6] bg-white px-2.5 text-[10px] font-black text-[#102372] hover:border-[#ff6600]"
                        @click="openPlanModal(plan)"
                      >
                        Editar
                      </button>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>

            <p
              v-if="!visiblePlans.length"
              class="px-4 py-8 text-center text-[12px] font-bold text-slate-500"
            >
              {{
                plans.length
                  ? "Ningún plan coincide con el filtro."
                  : "Todavía no hay planes de mantención cargados."
              }}
            </p>
          </div>
        </template>

        <!-- ORDENES DE TRABAJO -->
        <MaintenanceOrderList
          v-else-if="activeTab === 'orders'"
          :orders="visibleOrders"
          :can-manage="canManage"
          empty-label="Todavía no hay órdenes de trabajo."
          @change-status="handleChangeStatus"
          @open-costs="openCosts"
          @delete="handleDeleteOrder"
        />

        <!-- CALENDARIO: lo programado, por fecha -->
        <template v-else-if="activeTab === 'calendar'">
          <div class="overflow-hidden rounded-xl border border-[#d8dee8] bg-white">
            <article
              v-for="orden in scheduledOrders"
              :key="orden.id"
              class="flex flex-wrap items-center justify-between gap-3 border-b border-[#eef2f7] px-4 py-3 last:border-b-0"
            >
              <div class="min-w-0">
                <p class="text-[11px] font-black text-[#ff6600]">
                  {{ formatDate(orden.scheduledFor) }}
                </p>
                <p class="mt-0.5 text-[13px] font-black text-[#102372]">
                  OT-{{ orden.number }} · {{ orden.title }}
                </p>
                <p class="text-[11px] font-bold text-slate-500">
                  {{ orden.assetName }}
                  <span v-if="orden.assignedTo">· {{ orden.assignedTo }}</span>
                </p>
              </div>

              <span
                class="shrink-0 rounded px-2 py-0.5 text-[10px] font-black"
                :class="getOrderStatus(orden.status).class"
              >
                {{ getOrderStatus(orden.status).label }}
              </span>
            </article>

            <p
              v-if="!scheduledOrders.length"
              class="px-4 py-8 text-center text-[12px] font-bold text-slate-500"
            >
              No hay órdenes con fecha programada.
            </p>
          </div>
        </template>

        <!-- HISTORIAL: lo cerrado -->
        <MaintenanceOrderList
          v-else-if="activeTab === 'history'"
          :orders="historyOrders"
          :can-manage="false"
          show-closed
          empty-label="Todavía no se cerró ninguna orden."
          @open-costs="openCosts"
        />

        <!-- COSTOS -->
        <template v-else>
          <div class="mb-3 grid gap-2 sm:grid-cols-3">
            <article class="rounded-xl border border-[#d8dee8] bg-white px-4 py-3">
              <p class="text-[10px] font-black uppercase tracking-[0.08em] text-slate-500">
                Total cerrado
              </p>
              <p class="mt-1 text-[20px] font-black leading-none text-[#102372]">
                {{ formatCurrency(summary.closedCost) }}
              </p>
            </article>

            <article class="rounded-xl border border-[#d8dee8] bg-white px-4 py-3">
              <p class="text-[10px] font-black uppercase tracking-[0.08em] text-slate-500">
                Órdenes con costo
              </p>
              <p class="mt-1 text-[20px] font-black leading-none text-[#102372]">
                {{ ordersWithCost.length }}
              </p>
            </article>

            <article class="rounded-xl border border-[#d8dee8] bg-white px-4 py-3">
              <p class="text-[10px] font-black uppercase tracking-[0.08em] text-slate-500">
                Promedio por orden
              </p>
              <p class="mt-1 text-[20px] font-black leading-none text-[#102372]">
                {{ formatCurrency(averageCost) }}
              </p>
            </article>
          </div>

          <div class="overflow-hidden rounded-xl border border-[#d8dee8] bg-white">
            <table class="min-w-full border-collapse text-left text-[12px]">
              <thead class="bg-[#f6f8fb] text-[10px] uppercase tracking-[0.06em] text-slate-500">
                <tr>
                  <th class="px-3 py-2 font-black">OT</th>
                  <th class="px-3 py-2 font-black">Activo</th>
                  <th class="px-3 py-2 font-black">Estado</th>
                  <th class="px-3 py-2 font-black">Ítems</th>
                  <th class="px-3 py-2 text-right font-black">Total</th>
                  <th class="px-3 py-2"></th>
                </tr>
              </thead>

              <tbody>
                <tr
                  v-for="orden in ordersWithCost"
                  :key="orden.id"
                  class="border-t border-[#eef2f7] hover:bg-[#f8fafc]"
                >
                  <td class="px-3 py-2 font-black text-[#102372]">OT-{{ orden.number }}</td>
                  <td class="px-3 py-2 font-bold text-slate-700">{{ orden.assetName }}</td>
                  <td class="px-3 py-2">
                    <span
                      class="rounded px-2 py-0.5 text-[10px] font-black"
                      :class="getOrderStatus(orden.status).class"
                    >
                      {{ getOrderStatus(orden.status).label }}
                    </span>
                  </td>
                  <td class="px-3 py-2 font-semibold text-slate-600">{{ orden.itemCount }}</td>
                  <td class="px-3 py-2 text-right font-black text-[#102372]">
                    {{ formatCurrency(orden.total) }}
                  </td>
                  <td class="px-3 py-2 text-right">
                    <button
                      type="button"
                      class="h-7 rounded-md border border-[#cfd8e6] bg-white px-2.5 text-[10px] font-black text-[#102372] hover:border-[#ff6600]"
                      @click="openCosts(orden)"
                    >
                      Ver detalle
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>

            <p
              v-if="!ordersWithCost.length"
              class="px-4 py-8 text-center text-[12px] font-bold text-slate-500"
            >
              Todavía no hay costos cargados en ninguna orden.
            </p>
          </div>
        </template>
      </div>
    </main>

    <MaintenancePlanModal
      v-if="showPlanModal"
      v-model="showPlanModal"
      :plan="editingPlan"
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

import MaintenanceOrderList from "../components/maintenance/MaintenanceOrderList.vue"
import { useAccessControl } from "../composables/auth/useAccessControl.js"
import { useMaintenanceModule } from "../composables/maintenance/useMaintenanceModule.js"
import {
  ORDER_STATUSES,
  PLAN_STATUSES,
  formatCurrency,
  formatDate,
  formatReading,
  formatRemaining,
  getOrderStatus,
  getPlanStatus,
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

const planStatuses = PLAN_STATUSES
const orderStatuses = ORDER_STATUSES

const canManage = computed(() => {
  return canAccessFunction("maintenance-manage", companyId.value, "edit")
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
  visiblePlans,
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
} = useMaintenanceModule({ companyId, focusAssetId })

/*
 * Para los selectores de alta hacen falta TODOS los activos de la
 * empresa, no solo los que ya tienen mantenciones: el primer plan de un
 * camion se carga cuando el camion todavia no aparece en ninguna lista.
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

const ordersWithCost = computed(() => {
  return visibleOrders.value
    .filter((orden) => Number(orden.total) > 0)
    .sort((primera, segunda) => Number(segunda.total) - Number(primera.total))
})

const averageCost = computed(() => {
  if (!ordersWithCost.value.length) return 0

  const total = ordersWithCost.value.reduce((suma, orden) => suma + Number(orden.total), 0)

  return total / ordersWithCost.value.length
})

const showPlanModal = ref(false)
const editingPlan = ref(null)
const showOrderModal = ref(false)
const orderSourcePlan = ref(null)
const costsOrder = ref(null)

const openPlanModal = (plan = null) => {
  editingPlan.value = plan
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

/*
 * Finalizar mueve la base del plan, y eso lo hace el servidor. Aca solo
 * se manda el estado nuevo.
 */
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
