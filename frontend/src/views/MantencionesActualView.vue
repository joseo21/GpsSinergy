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
            abiertas · {{ monthCost }} este mes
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
        <!--
          LA MISMA BARRA QUE FLOTA Y CONFIGURACION (`ui/SegmentedTabs`).
          Hasta el 20-10-2026 esto era una copia, con dos defectos que la
          copia de Flota tambien tenia: el contenedor llevaba `px-1 pt-1`
          --sin relleno abajo-- y la solapa activa `rounded-t-lg
          border-b-0 translate-y-px`, que es el dibujo de una carpeta
          contra una caja cerrada, asi que se veia cortada; y el radio de
          la solapa no calzaba con el del contenedor.
        -->
        <SegmentedTabs :items="solapas" :active="activeTab" @select="activeTab = $event">
          <template #icono="{ item }">
            <MaintenanceTabIcon :name="item.icon" />
          </template>
        </SegmentedTabs>
      </nav>

      <div class="flex min-h-0 flex-1 flex-col gap-2 p-2">
        <!-- =====================================================
             LO QUE URGE Y LAS CUATRO TARJETAS
             Las tarjetas no informan: filtran la lista de abajo.
             ===================================================== -->
        <template v-if="activeTab === 'fleet'">
          <MaintenanceActionBanner
            :banner="banner"
            :can-manage="canManage"
            @action="handleBannerAction"
          />

          <MaintenanceStatusCards
            :cards="fleetCards"
            :active-id="statusFilter === 'all' ? null : statusFilter"
            @select="statusFilter = $event || 'all'"
          />
        </template>

        <!-- Barra de filtros -->
        <div
          class="flex shrink-0 flex-wrap items-center gap-1.5 rounded-lg border border-[#d8dee8] bg-white px-2 py-1.5"
        >
          <input
            v-model="search"
            type="search"
            class="h-7 min-w-[180px] flex-1 rounded border border-[#cfd8e6] bg-white px-2 text-[11px] font-bold text-[#102372] outline-none placeholder:font-semibold placeholder:text-slate-400 focus:border-[#ff6600]"
            :placeholder="
              activeTab === 'fleet'
                ? 'Buscar patente, vehículo o mantención...'
                : 'Buscar activo, patente u OT...'
            "
          />

          <!-- Por tipo de mantencion: solo los que alguien aplico de
               verdad. Ofrecer los del catalogo llevaria a listas vacias. -->
          <select v-if="activeTab !== 'orders'" v-model="typeFilter" :class="selectClass">
            <option value="">Todas las mantenciones</option>
            <option v-for="tipo in typeOptions" :key="tipo.key" :value="tipo.key">
              {{ tipo.label }} ({{ tipo.assetCount }})
            </option>
          </select>

          <select v-model="assetFilter" :class="selectClass">
            <option value="">Todos los activos</option>
            <option v-for="activo in companyAssets" :key="activo.id" :value="activo.id">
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

          <!-- Se lleva LO QUE SE ESTA VIENDO, y el archivo lo aclara en
               su cabecera: un export que trae la flota entera cuando la
               pantalla mostraba tres camiones es una trampa. -->
          <MaintenanceExportMenu
            v-if="activeTab !== 'orders'"
            :context-label="exportContextLabel"
            :busy="exporting"
            :disabled="!visibleFleetRows.length"
            @select="onExportSelect"
          />
        </div>

        <MaintenanceContextSummary v-if="activeTab !== 'orders'" :summary="contextSummary" />

        <p
          v-if="error"
          class="shrink-0 rounded border border-red-200 bg-red-50 px-2.5 py-1.5 text-[10.5px] font-bold text-red-700"
        >
          {{ error }}
        </p>

        <!-- ===================================================== -->
        <!-- CUERPO: la flota + el detalle al costado              -->
        <!-- ===================================================== -->
        <div class="flex min-h-0 flex-1 gap-2">
          <div class="min-w-0 flex-1">
            <MaintenanceFleetList
              v-if="activeTab === 'fleet'"
              :rows="visibleFleetRows"
              :total-count="fleetRows.length"
              :selected-id="selectedRow?.assetId"
              :can-manage="canManage"
              :type-label="typeLabel"
              :empty-label="
                fleetRows.length
                  ? 'Ningún vehículo coincide con el filtro.'
                  : 'No hay activos visibles en esta empresa.'
              "
              @select="selectRow"
              @new-plan="openPlanForAsset"
            />

            <!--
              Los graficos miran lo mismo que la lista: si alguien
              filtro por un tipo, el analisis es de ese tipo. Dos
              pantallas del mismo modulo contando universos distintos es
              como se pierde la confianza en los numeros.
            -->
            <MaintenanceCharts
              v-else-if="activeTab === 'analysis'"
              v-model:range="projectionRange"
              v-model:order="panelOrder"
              :rows="visibleFleetRows"
              :orders="orders"
              :usage-rates="usageRates"
              :type-rank="typeRank"
              :fleet-size="fleetRows.length"
              class="h-full"
            />

            <div v-else class="flex h-full min-h-0 flex-col gap-2">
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
        </div>
      </div>
    </main>

    <MaintenanceReportConfigModal
      v-if="showReportConfig"
      :rows="visibleFleetRows"
      :context-label="exportContextLabel"
      :busy="exporting"
      @close="showReportConfig = false"
      @download="descargarInforme"
    />

    <MaintenanceAssetModal
      v-if="selectedRow"
      :row="selectedRow"
      :orders="selectedRowOrders"
      :can-manage="canManage"
      @close="selectedAssetId = null"
      @edit="openPlanModal"
      @open-order="openOrderModal"
      @new-plan="openPlanForAsset"
    />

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
      @reorder="handleReorderTypes"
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

import MaintenanceActionBanner from "../components/maintenance/MaintenanceActionBanner.vue"
import MaintenanceContextSummary from "../components/maintenance/MaintenanceContextSummary.vue"
import MaintenanceExportMenu from "../components/maintenance/MaintenanceExportMenu.vue"
import MaintenanceFleetList from "../components/maintenance/MaintenanceFleetList.vue"
import MaintenanceOrderList from "../components/maintenance/MaintenanceOrderList.vue"
import MaintenanceStatusCards from "../components/maintenance/MaintenanceStatusCards.vue"
import SegmentedTabs from "../components/ui/SegmentedTabs.vue"
import MaintenanceTabIcon from "../components/maintenance/MaintenanceTabIcon.vue"
import { useAccessControl } from "../composables/auth/useAccessControl.js"
import { useMaintenanceWorkspaceState } from "../composables/maintenance/useMaintenanceWorkspaceState.js"
import { useWorkspaceViewState } from "../composables/workspaces/useWorkspaceViewState.js"
import { useMaintenanceModule } from "../composables/maintenance/useMantencionesActual.js"
import { MAINTENANCE_PANELS } from "../utils/maintenance/dashboardLayoutUtils.js"
import { DEFAULT_PROJECTION_RANGE } from "../utils/maintenance/maintenanceChartData.js"
import {
  buildActionBanner,
  buildCostSummary,
} from "../utils/maintenance/maintenanceSummaryUtils.js"
import { ORDER_STATUSES, formatCurrency } from "../utils/maintenance/formatoMantencionesActual.js"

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
/* El detalle del equipo no se abre al entrar: cuesta lo que cuesta
   recien cuando alguien aprieta "Ver". */
const MaintenanceAssetModal = defineAsyncComponent(
  () => import("../components/maintenance/MaintenanceAssetModal.vue"),
)
const MaintenanceReportConfigModal = defineAsyncComponent(
  () => import("../components/maintenance/MaintenanceReportConfigModal.vue"),
)
/* chart.js pesa: la solapa de analisis se carga cuando se abre. */
const MaintenanceCharts = defineAsyncComponent(
  () => import("../components/maintenance/MaintenanceCharts.vue"),
)

const route = useRoute()
const { publishWorkspaceViewState, pendingWorkspaceViewRestore } = useWorkspaceViewState()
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
      assetType: activo.assetType,
      mapIcon: activo.mapIcon,
      // La lectura viva del equipo. No se pide aparte: ya viaja en cada
      // activo, odometro del tracker y horas de motor del CAN.
      odometer: activo.odometer,
      engineHours: activo.engineHours,
      estado: activo.estado,
      speed: activo.speed,
    }))
})

const {
  activeTab,
  tabs,
  search,
  statusFilter,
  typeFilter,
  typeOptions,
  typeLabel,
  typeRank,
  orderStatusFilter,
  assetFilter,
  planTypes,
  error,
  plans,
  orders,
  usageRates,
  fleetRows,
  visibleFleetRows,
  fleetCards,
  contextSummary,
  orderView,
  orderViews,
  orderViewRows,
  summary,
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
  savePlanTypeOrder,
} = useMaintenanceModule({ companyId, focusAssetId, assets: companyAssets })

/*
 * La barra de solapas habla de `key` y el modulo de mantenciones de
 * `id`. Se traduce aca, en una linea, en vez de cambiarle el nombre a
 * un contrato que ya usan el espacio de trabajo guardado y tres
 * pantallas.
 */
const solapas = computed(() => {
  return tabs.map((tab) => ({ key: tab.id, label: tab.label, icon: tab.icon }))
})

/* La banda mira la flota entera, no lo filtrado: lo que urge no deja de
   urgir porque alguien escribio algo en el buscador. */
const banner = computed(() => buildActionBanner(fleetRows.value, plans.value))

/* El gasto no se fue del modulo, se fue de su propia tarjeta: vive en la
   barra de arriba, que es donde se mira de reojo. */
const monthCost = computed(() => formatCurrency(buildCostSummary(orders.value).thisMonth))

const exporting = ref(false)
const showReportConfig = ref(false)

/* La ventana de la proyeccion vive aca y no dentro del panel: el informe
   tiene que salir con el mismo rango que quedo elegido en pantalla, y el
   espacio de trabajo tiene que poder guardar los dos. */
const projectionRange = ref(DEFAULT_PROJECTION_RANGE)
const panelOrder = ref([])

/* Lo que dice el menu y lo que va a decir el archivo: la misma frase. */
const exportContextLabel = computed(() => {
  const criterios = []

  if (typeLabel.value) criterios.push(`mantención “${typeLabel.value}”`)

  const tarjeta = fleetCards.value.find((item) => item.id === statusFilter.value)

  if (tarjeta) criterios.push(`estado “${tarjeta.label}”`)
  if (search.value) criterios.push(`búsqueda “${search.value}”`)

  const base = `${visibleFleetRows.value.length} de ${fleetRows.value.length} vehículos`

  return criterios.length ? `${base} · ${criterios.join(" y ")}` : `${base} · sin filtros`
})

const opcionesDeExport = (extra = {}) => ({
  rows: visibleFleetRows.value,
  orders: orders.value,
  usageRates: usageRates.value,
  projectionRange: projectionRange.value,
  typeRank: typeRank.value,
  fleetSize: fleetRows.value.length,
  typeLabel: typeLabel.value,
  // La misma etiqueta que dice la tarjeta apretada, no la del catalogo:
  // el archivo tiene que nombrar el filtro como lo vio quien lo genero.
  statusLabel: fleetCards.value.find((tarjeta) => tarjeta.id === statusFilter.value)?.label || "",
  search: search.value,
  ...extra,
})

/*
 * El motor de reportes pesa mas que la pantalla entera, asi que se carga
 * recien cuando alguien elige un formato.
 */
const exportar = async (formato, extra = {}) => {
  if (exporting.value || !visibleFleetRows.value.length) return

  exporting.value = true

  try {
    const { exportMaintenanceFleetExcel, exportMaintenanceFleetPdf } =
      await import("../services/maintenance/maintenanceExportService.js")

    const opciones = opcionesDeExport(extra)

    if (formato === "pdf") {
      await exportMaintenanceFleetPdf(opciones)
    } else {
      await exportMaintenanceFleetExcel(opciones)
    }

    showReportConfig.value = false
  } catch (e) {
    avisar(e)
  } finally {
    exporting.value = false
  }
}

const onExportSelect = (opcion) => {
  if (opcion === "config") {
    showReportConfig.value = true

    return
  }

  exportar(opcion)
}

const descargarInforme = (opciones) => exportar("pdf", opciones)

const hayFiltros = computed(() => {
  return (
    Boolean(search.value || assetFilter.value || typeFilter.value) || statusFilter.value !== "all"
  )
})

const limpiarFiltros = () => {
  search.value = ""
  assetFilter.value = ""
  typeFilter.value = ""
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
  selectedAssetId.value = fila.assetId
}

/* Dar de alta un plan con el equipo ya elegido: un paso menos. */
const openPlanForAsset = (fila) => {
  editingPlan.value = null
  presetAssetId.value = fila?.assetId || ""
  selectedAssetId.value = null
  showPlanModal.value = true
}

/*
 * La banda lleva a donde se resuelve cada cosa. Un cartel que solo
 * informa obliga a buscar despues la pantalla correcta, y ese paso es
 * donde se abandona.
 */
const handleBannerAction = (accion) => {
  if (accion === "types") {
    showTypesModal.value = true

    return
  }

  if (accion === "orders") {
    activeTab.value = "orders"
    orderView.value = "open"

    return
  }

  // "attention" y "blind" ya estan en esta pantalla: es apretar la tarjeta.
  activeTab.value = "fleet"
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

const handleReorderTypes = (typeIds, control) => {
  if (!canManage.value) return

  return conResultado(() => savePlanTypeOrder(typeIds), control).catch(() => {})
}

const showPlanModal = ref(false)
const editingPlan = ref(null)
const presetAssetId = ref("")
const showOrderModal = ref(false)
const orderSourcePlan = ref(null)
const costsOrder = ref(null)

/*
 * Editar un plan o abrir una OT sale DESDE el detalle del equipo, asi
 * que el detalle se cierra: dos modales encimados oscurecen el fondo el
 * doble y no se sabe cual se esta contestando.
 */
const openPlanModal = (plan = null) => {
  editingPlan.value = plan
  presetAssetId.value = plan ? "" : selectedRow.value?.assetId || ""
  selectedAssetId.value = null
  showPlanModal.value = true
}

const openOrderModal = (plan = null) => {
  orderSourcePlan.value = plan
  selectedAssetId.value = null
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

/*
 * Mantenciones dentro del espacio de trabajo.
 *
 * Va al final a proposito: recibe refs que se declaran mas arriba, y una
 * de ellas leida antes de tiempo deja el modulo en blanco. Ya nos paso
 * en Reportes.
 */
useMaintenanceWorkspaceState({
  route,
  companyId,
  activeTab,
  search,
  statusFilter,
  typeFilter,
  assetFilter,
  orderView,
  orderStatusFilter,
  projectionRange,
  panelOrder,
  panelOrderDefault: MAINTENANCE_PANELS,
  selectedAssetId,
  publishWorkspaceViewState,
  pendingWorkspaceViewRestore,
})
</script>
