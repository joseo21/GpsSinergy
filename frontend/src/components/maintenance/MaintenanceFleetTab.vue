<template>
  <!-- RESPONSIVO (24-11-2026): por debajo de 1.400 px los filtros se pliegan
       en el boton «Filtros» de la tabla y se abren ENCIMA de ella, como en
       Sin reporte; la tabla conserva todo el ancho. -->
  <section class="overview-layout" :class="{ 'filtros-abiertos': filtrosAbiertos }" @keydown.esc="filtrosAbiertos = false">
    <button
      v-if="filtrosAbiertos"
      type="button"
      class="filtros-fondo"
      aria-label="Cerrar filtros"
      tabindex="-1"
      @click="filtrosAbiertos = false"
    />
    <aside class="filter-panel" :class="{ 'filtros-desplegados': filtrosAbiertos }" data-prueba="filtros-flota">
      <header>
        <h2><SvgIcon name="filter-main" /> Filtros</h2>
        <button type="button" class="clear-header" title="Limpiar filtros" @click="clearLocalFilters">
          Limpiar
        </button>
      </header>
      <div class="filter-body">
        <label class="filter-search">
          <SvgIcon name="search" />
          <input v-model="searchModel" type="search" placeholder="Buscar vehiculo..." />
        </label>
        <label class="select-field"
          ><span>Tipo de mantencion</span
          ><select v-model="selectedTypeModel">
            <option value="all">Todas</option>
            <option v-for="type in maintenanceTypes" :key="type" :value="type">{{ type }}</option>
          </select></label
        >
        <!-- SOLO CON PLANES (28-12-2026, funcion autorizada «f»): esconde los
             vehiculos sin ningun plan; se recuerda en este navegador. -->
        <label class="solo-con-planes" data-prueba="solo-con-planes">
          <input v-model="soloConPlanes" type="checkbox" />
          <span>Solo vehículos con planes</span>
        </label>
        <fieldset>
          <legend>Estado de mantencion</legend>
          <button
            v-for="option in statusOptions"
            :key="option.key"
            type="button"
            :class="{ active: activeStatuses.includes(option.key) }"
            @click="selectStatus(option.key)"
          >
            <span class="status-option-label"><i :class="option.color" />{{ option.label }}</span>
            <span class="status-option-count">{{ statusCount(option.key) }}</span>
          </button>
        </fieldset>
        <fieldset class="date-range-field">
          <legend>Fecha de vencimiento</legend>
          <label><span>Desde</span><CampoFecha v-model="dueDateFrom" /></label>
          <label><span>Hasta</span><CampoFecha v-model="dueDateTo" /></label>
        </fieldset>
      </div>
    </aside>

    <main class="overview-main">
      <section class="maintenance-table">
        <header>
          <div>
            <h2>Planes por vehiculo</h2>
          </div>
          <div ref="columnMenuRoot" class="table-controls">
            <button
              type="button"
              class="columns-button filtros-boton"
              :class="{ 'filtros-boton--activo': filtrosAbiertos }"
              :aria-expanded="filtrosAbiertos"
              data-prueba="abrir-filtros-flota"
              @click="filtrosAbiertos = !filtrosAbiertos"
            >
              <SvgIcon name="filter-main" /> Filtros
            </button>
            <button
              type="button"
              class="columns-button"
              :aria-expanded="showColumnMenu"
              @click="toggleColumnMenu"
            >
              <SvgIcon name="tables" /> Columnas
              <SvgIcon name="chevron-right" class="columns-chevron" />
            </button>
            <!-- Desde el encabezado de la tabla (clic derecho o mantener
                 presionado, 29-12-2026) se abre junto al punto, en el `body`. -->
            <Teleport to="body" :disabled="!columnMenuPos">
            <div
              v-if="showColumnMenu"
              ref="columnMenuPanel"
              class="columns-menu"
              :class="{ 'columns-menu--fijo': columnMenuPos, 'columns-menu--arriba': menuArriba }"
              :style="[columnMenuPos ? { left: `${Math.min(columnMenuPos.x, innerWidthActual - 218)}px`, top: `${menuY}px` } : null, menuAlto ? { maxHeight: `${menuAlto}px`, overflowY: 'auto' } : null]"
              data-prueba="panel-columnas"
            >
              <strong>Columnas visibles</strong>
              <button
                v-for="column in configurableColumns"
                :key="column.key"
                type="button"
                :class="{ active: isColumnVisible(column.key) }"
                @click="toggleColumn(column.key)"
              >
                <span><SvgIcon v-if="isColumnVisible(column.key)" name="check" /></span>
                {{ column.label }}
              </button>
            </div>
            </Teleport>
          </div>
        </header>
        <div ref="tableScroll" class="table-scroll">
          <table>
            <colgroup>
              <col class="col-vehicle" />
              <col v-if="isColumnVisible('due')" class="col-maintenance" />
              <col v-if="isColumnVisible('status')" class="col-status" />
              <col v-if="isColumnVisible('due')" class="col-interval" />
              <col v-if="isColumnVisible('mileage')" class="col-mileage" />
              <col v-if="isColumnVisible('actions')" class="col-actions" />
            </colgroup>
            <thead
              @contextmenu.prevent="abrirColumnasEn({ x: $event.clientX, y: $event.clientY })"
              @pointerdown="pulsacion.empezar($event)"
              @pointermove="pulsacion.mover($event)"
              @pointerup="pulsacion.cancelar()"
              @pointercancel="pulsacion.cancelar()"
            >
              <tr>
                <th v-for="column in visibleSortableColumns" :key="column.key" :class="`columna-${column.key}`" :aria-sort="fleetSort.key === column.key ? (fleetSort.direction === 1 ? 'ascending' : 'descending') : 'none'">
                  <button type="button" class="fleet-sort-button" @click="sortFleet(column.key)">
                    {{ column.label }}
                    <SvgIcon :name="fleetSort.key === column.key && fleetSort.direction === 1 ? 'chevron-up' : 'chevron-down'" />
                  </button>
                </th>
                <th v-if="isColumnVisible('actions')" class="actions-column">Acciones</th>
              </tr>
            </thead>
            <tbody>
              <template v-for="{ item, index } in fleetPagination.rows" :key="item.id">
                <tr :data-vehicle-id="item.id" :class="{ 'vehicle-row-expanded': isVehicleExpanded(item.id) }">
                  <td>
                    <div class="vehicle-cell">
                      <span>
                        <img
                          v-if="loadedVehicleImages.includes(getVehicleImage(item))"
                          :src="getVehicleImage(item)"
                          width="46"
                          height="36"
                          decoding="async"
                          alt=""
                        />
                        <SvgIcon v-else name="vehiculos" class="vehicle-image-placeholder" />
                      </span>
                      <div>
                        <strong>{{ item.plate }}</strong
                        ><b v-if="item.assetName || item.vehicleTypeLabel">{{
                          [item.assetName, item.vehicleTypeLabel].filter(Boolean).join(" · ")
                        }}</b><small v-if="isColumnVisible('mileage')" class="lectura-en-vehiculo">{{ item.odometerLabel }}</small>
                      </div>
                    </div>
                  </td>
                  <td v-if="isColumnVisible('due')">
                    <strong>{{ vehicleMaintenances(item, index).length }} {{ vehicleMaintenances(item, index).length === 1 ? 'plan' : 'planes' }}</strong>
                    <small v-if="planSummary(item).withoutOrder" class="plans-attention-count">{{ planSummary(item).withoutOrder }} {{ planSummary(item).withoutOrder === 1 ? 'pendiente' : 'pendientes' }} sin OT</small>
                    <small v-if="planSummary(item).withOpenOrder">{{ planSummary(item).withOpenOrder }} con OT abierta</small>
                    <small v-if="planSummary(item).renewal" class="plans-attention-count">{{ planSummary(item).renewal }} por renovar</small>
                    <small v-if="planSummary(item).unconfigured">{{ planSummary(item).unconfigured }} por configurar</small>
                  </td>
                  <td v-if="isColumnVisible('status')">
                    <span
                      class="status-pill"
                      :class="getStatusClass(priorityMaintenance(item, index).status)"
                      >● {{ getStatusLabel(priorityMaintenance(item, index).status) }}</span
                    >
                  </td>
                  <td v-if="isColumnVisible('due')">
                    <div class="next-maintenance-cell">
                      <strong>{{ priorityMaintenance(item, index).name }}</strong>
                      <span v-if="priorityMaintenance(item, index).date !== '-' && priorityMaintenance(item, index).date !== priorityMaintenance(item, index).detail">{{ priorityMaintenance(item, index).date }}</span>
                      <small :class="getStatusTextClass(priorityMaintenance(item, index).status)">
                        {{ priorityMaintenance(item, index).detail }}
                      </small>
                    </div>
                  </td>
                  <td v-if="isColumnVisible('mileage')" class="columna-mileage">
                    <div class="mileage-cell">
                      <div>
                        <strong>{{ item.odometerLabel }}</strong
                        ><small>Ultimo registro</small>
                      </div>
                    </div>
                  </td>
                  <td v-if="isColumnVisible('actions')" class="actions-column">
                    <div class="row-actions">
                      <button
                        type="button"
                        class="review-plans-button"
                        :aria-label="`${isVehicleExpanded(item.id) ? 'Ocultar planes' : 'Ver planes'}: ${item.plate}`"
                        :aria-expanded="isVehicleExpanded(item.id)"
                        :aria-controls="`vehicle-plans-${encodeURIComponent(String(item.id))}`"
                        @click="toggleVehiclePlans(item.id)"
                      >
                        <span class="review-plans-label">{{ isVehicleExpanded(item.id) ? 'Ocultar planes' : 'Ver planes' }}</span>
                        <SvgIcon class="review-plans-icon" :name="isVehicleExpanded(item.id) ? 'chevron-up' : 'chevron-down'" />
                      </button>
                    </div>
                  </td>
                </tr>
                <tr v-if="isVehicleExpanded(item.id)" class="vehicle-plans-row">
                  <td :colspan="visibleColumnCount">
                    <section :id="`vehicle-plans-${encodeURIComponent(String(item.id))}`" class="vehicle-plans-panel">
                      <header>
                        <h3>Planes de mantención - {{ item.plate }}</h3>
                      </header>
                      <div class="vehicle-plans-table-wrap">
                        <table class="vehicle-plans-table">
                          <thead>
                            <tr>
                              <th>Mantención</th>
                              <th>Criterio</th>
                              <th>Última ejecución</th>
                              <th>Próximo vencimiento</th>
                              <th>Restante</th>
                              <th>Estado</th>
                              <th>Siguiente acción</th>
                              <th>Gestion</th>
                            </tr>
                          </thead>
                          <tbody>
                            <tr
                              v-if="!vehicleMaintenances(item, index).length"
                              class="vehicle-plans-empty-row"
                            >
                              <td colspan="8">
                                <div class="vehicle-plans-empty">
                                  <span>Este vehículo aún no tiene planes de mantención.</span>
                                  <button
                                    v-if="canEditPlans"
                                    type="button"
                                    class="plan-action-button primary"
                                    @click="emit('configure-maintenance', item.id)"
                                  >
                                    Agregar primer plan
                                  </button>
                                </div>
                              </td>
                            </tr>
                            <tr v-for="plan in vehicleMaintenances(item, index)" :key="plan.id">
                              <td>
                                <button
                                  type="button"
                                  class="plan-detail-link"
                                  :disabled="!canEditPlans"
                                  @click.stop="emit('open-vehicle-maintenance-plans', item.id, plan.id)"
                                >
                                  {{ plan.name }}
                                </button>
                              </td>
                              <td>{{ plan.criterion }}</td>
                              <td>{{ plan.lastReading }}</td>
                              <td :class="getStatusTextClass(plan.status)">{{ plan.date }}</td>
                              <td :class="getStatusTextClass(plan.status)">{{ plan.detail }}</td>
                              <td>
                                <span class="status-pill" :class="getStatusClass(plan.status)"
                                  >● {{ getStatusLabel(plan.status) }}</span
                                >
                              </td>
                              <td>
                                <div class="fleet-plan-actions">
                                <!-- Lo que no puede hacer no se le muestra (01-12-2026):
                                     «Crear OT», «Configurar plan» y «Renovar plan» solo
                                     con permiso; «Ver OT» siempre. -->
                                <span
                                  v-if="nextPlanAction(plan).type === 'none' || !puedeAccionDelPlan(plan)"
                                  class="plan-no-action"
                                >
                                  {{ nextPlanAction(plan).type === 'none' ? 'Sin acción' : '—' }}
                                </span>
                                <button
                                  v-else
                                  type="button"
                                  class="plan-action-button"
                                  :class="{ primary: nextPlanAction(plan).primary }"
                                  @click="runPlanAction(item, plan)"
                                >
                                  {{ nextPlanAction(plan).label }}
                                </button>
                                </div>
                              </td>
                              <td class="fleet-plan-tools-cell">
                                <div v-if="canEditPlans" class="fleet-plan-tools">
                                <button type="button" class="fleet-plan-edit" :aria-label="`Editar ${plan.name}`" :title="`Editar ${plan.name}`" @click.stop="emit('open-vehicle-maintenance-plans', item.id, plan.id)">
                                  <SvgIcon name="pencil" />
                                </button>
                                <button type="button" class="fleet-plan-delete" :aria-label="`Eliminar ${plan.name}`" :title="`Eliminar ${plan.name}`" @click.stop="emit('delete-maintenance-plan', { id: plan.id, name: plan.name, vehicleId: item.id, plate: item.plate })">
                                  <SvgIcon name="trash" />
                                </button>
                                </div>
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    </section>
                  </td>
                </tr>
              </template>
              <tr v-if="!fleetPagination.total">
                <td :colspan="visibleColumnCount" class="fleet-empty-result">No se encontraron vehiculos.</td>
              </tr>
            </tbody>
          </table>
        </div>
        <footer>
          <span
            >Mostrando {{ fleetPagination.start }} a {{ fleetPagination.end }} de
            {{ fleetPagination.total }} vehiculos</span
          >
          <div>
            <button type="button" title="Pagina anterior" aria-label="Pagina anterior" :disabled="fleetPagination.page === 1" @click="fleetPage--"><SvgIcon name="chevron-left" /></button>
            <button v-for="number in fleetPageNumbers" :key="number" type="button" :class="{ active: fleetPagination.page === number }" :aria-current="fleetPagination.page === number ? 'page' : undefined" :aria-label="'Pagina ' + number" @click="fleetPage = number">{{ number }}</button>
            <span class="fleet-page-count">{{ fleetPagination.page }} / {{ fleetPagination.pageCount }}</span>
            <button type="button" title="Pagina siguiente" aria-label="Pagina siguiente" :disabled="fleetPagination.page === fleetPagination.pageCount" @click="fleetPage++"><SvgIcon name="chevron-right" /></button>
            <select v-model.number="fleetPageSize" aria-label="Vehiculos por pagina">
              <option v-for="size in [10, 20, 50]" :key="size" :value="size">{{ size }} por pagina</option>
            </select>
          </div>
        </footer>
      </section>
    </main>
  </section>
</template>

<script setup>
import { usePulsacionLarga } from "../../composables/ui/usePulsacionLarga.js"
import CampoFecha from "../ui/CampoFecha.vue"
import { computed, nextTick, onActivated, onDeactivated, onBeforeUnmount, onMounted, ref, watch } from "vue"
const filtrosAbiertos = ref(false)
import SvgIcon from "../icons/SvgIcon.vue"
import vehicleBlueCar from "../../assets/map/vehicle-blue-car.png"
import { getAssetImageMarkerVariant } from "../../composables/activos/map/assetMarkers/assetMarkerIcons.js"
import vehicleBlueTruck from "../../assets/map/vehicle-blue-truck.png"
import { buildFleetOrderIndex, findFleetOpenOrder } from "./fleetOrderIndex.js"
import { getFleetPage } from "./fleetPagination.js"
import { getFleetPlanSummary } from "./fleetVehicleAction.js"
import { sortFleetPlansByPriority } from './fleetPlanPriority.js'

const props = defineProps({
  canEditPlans: { type: Boolean, default: false },
  canEditOrders: { type: Boolean, default: false },
  activeCompanyLabel: { type: String, default: "Flota" },
  filteredMaintenanceItems: { type: Array, default: () => [] },
  getStatusClass: { type: Function, required: true },
  getStatusLabel: { type: Function, required: true },
  getStatusTextClass: { type: Function, required: true },
  getVehicleMaintenancePlans: { type: Function, required: true },
  getOrderStatusLabel: { type: Function, required: true },
  maintenanceItems: { type: Array, default: () => [] },
  maintenanceTypes: { type: Array, default: () => [] },
  openOrderCount: { type: Number, default: 0 },
  searchTerm: { type: String, default: "" },
  selectedType: { type: String, default: "all" },
  selectedStatus: { type: String, default: "all" },
  workOrders: { type: Array, default: () => [] },
})
const emit = defineEmits([
  "clear-filters",
  "configure-maintenance",
  "create-work-order",
  "open-orders",
  "renew-maintenance",
  "open-vehicle-maintenance-plans",
  "delete-maintenance-plan",
  "open-work-order",
  "update:search-term",
  "update:selected-status",
  "update:selected-type",
])
const activeStatuses = ref(["all"])
const showColumnMenu = ref(false)
const columnMenuRoot = ref(null)
const activeMaintenanceMenu = ref(null)
const expandedVehicleIds = ref([])
const selectedMaintenanceByVehicle = ref({})
const dueDateFrom = ref("")
const dueDateTo = ref("")
const configurableColumns = [
  { key: "due", label: "Planes y mantencion prioritaria" },
  { key: "mileage", label: "Kilometraje" },
  { key: "status", label: "Estado del plan" },
]
const visibleColumns = ref(configurableColumns.map((column) => column.key))
const visibleColumnCount = computed(
  () =>
    1 +
    (isColumnVisible("due") ? 2 : 0) +
    (isColumnVisible("mileage") ? 1 : 0) +
    (isColumnVisible("status") ? 1 : 0) +
    (isColumnVisible("actions") ? 1 : 0),
)
const isColumnVisible = (columnKey) => columnKey === 'actions' || visibleColumns.value.includes(columnKey)
const toggleColumn = (columnKey) => {
  visibleColumns.value = isColumnVisible(columnKey)
    ? visibleColumns.value.filter((key) => key !== columnKey)
    : [...visibleColumns.value, columnKey]
}
const toggleColumnMenu = () => {
  activeMaintenanceMenu.value = null
  columnMenuPos.value = null
  showColumnMenu.value = !showColumnMenu.value
}
const columnMenuPos = ref(null)
const columnMenuPanel = ref(null)
const innerWidthActual = typeof window === "undefined" ? 1440 : window.innerWidth
const abrirColumnasEn = (punto) => {
  activeMaintenanceMenu.value = null
  columnMenuPos.value = punto
  showColumnMenu.value = true
}
const pulsacion = usePulsacionLarga(abrirColumnasEn)
const cerrarColumnasConEsc = (e) => { if (e.key === "Escape") showColumnMenu.value = false }
// Nunca cortado por el borde (29-12-2026): arriba si no cabe abajo, o alto
// maximo con desplazamiento si tampoco.
const menuArriba = ref(false)
const menuAlto = ref(0)
const menuY = ref(0)
const acomodarMenuDeColumnas = async () => {
  menuArriba.value = false
  menuAlto.value = 0
  menuY.value = columnMenuPos.value?.y || 0
  await nextTick()
  const el = columnMenuPanel.value
  if (!el) return
  const alto = el.scrollHeight
  const ancla = columnMenuPos.value
    ? { top: columnMenuPos.value.y, bottom: columnMenuPos.value.y }
    : (() => { const r = columnMenuRoot.value.getBoundingClientRect(); return { top: r.top, bottom: r.bottom + 7 } })()
  const abajo = window.innerHeight - ancla.bottom - 8
  const arriba = ancla.top - 8
  const subir = alto > abajo && arriba > abajo
  const lugar = subir ? arriba : abajo
  if (alto > lugar) menuAlto.value = Math.max(140, lugar)
  if (columnMenuPos.value) menuY.value = subir ? Math.max(8, ancla.top - Math.min(alto, lugar)) : ancla.bottom
  else menuArriba.value = subir
}
watch(showColumnMenu, (abierto) => {
  window.removeEventListener("keydown", cerrarColumnasConEsc)
  if (abierto) {
    window.addEventListener("keydown", cerrarColumnasConEsc)
    acomodarMenuDeColumnas()
  }
})
onBeforeUnmount(() => window.removeEventListener("keydown", cerrarColumnasConEsc))
const closeMenusOnOutsideClick = (event) => {
  if (showColumnMenu.value && !columnMenuRoot.value?.contains(event.target) && !columnMenuPanel.value?.contains(event.target)) {
    showColumnMenu.value = false
  }
  if (!event.target.closest?.(".maintenance-selector")) {
    activeMaintenanceMenu.value = null
  }
}

onMounted(() => document.addEventListener("pointerdown", closeMenusOnOutsideClick))
onActivated(() => document.addEventListener("pointerdown", closeMenusOnOutsideClick))
onDeactivated(() => {
  vehicleFocusRequest++
  document.removeEventListener("pointerdown", closeMenusOnOutsideClick)
  showColumnMenu.value = false
  activeMaintenanceMenu.value = null
})
onBeforeUnmount(() => {
  vehicleFocusRequest++
  document.removeEventListener("pointerdown", closeMenusOnOutsideClick)
})
const searchModel = computed({
  get: () => props.searchTerm,
  set: (value) => emit("update:search-term", value),
})
const selectedTypeModel = computed({
  get: () => props.selectedType,
  set: (value) => emit("update:selected-type", value),
})
watch(
  () => props.selectedStatus,
  (status) => {
    activeStatuses.value = [status || "all"]
  },
  { immediate: true },
)
const statusOptions = [
  { key: "all", label: "Todos", color: "bg-blue-600" },
  { key: "renewal-pending", label: "Sin renovar", color: "bg-violet-500" },
  { key: "current", label: "Al dia", color: "bg-emerald-500" },
  { key: "due", label: "Proxima", color: "bg-amber-500" },
  { key: "overdue", label: "Vencida", color: "bg-rose-600" },
  { key: "unconfigured", label: "Sin configurar", color: "bg-slate-400" },
]
/*
 * LAS TARJETAS SIGUEN A LOS FILTROS (10-12-2026): cuentan los vehiculos que
 * la tabla mostraria al elegirlas --con el buscador, el tipo y el
 * vencimiento Desde/Hasta puestos--. Hasta esa fecha contaban la flota
 * entera, y con fechas puestas «Todos» decia otra cosa que la tabla.
 */
const enElRangoDeVencimiento = (item, index) => {
  const from = dueDateFrom.value ? new Date(`${dueDateFrom.value}T00:00:00`) : null
  const to = dueDateTo.value ? new Date(`${dueDateTo.value}T23:59:59`) : null
  if (!from && !to) return true
  const selectedDueDate = parseDisplayDate(selectedMaintenance(item, index).date)
  return (!from || selectedDueDate >= from) && (!to || selectedDueDate <= to)
}
const CLAVE_SOLO_CON_PLANES = "sinergy.mantenciones.soloConPlanes"
const leerSoloConPlanes = () => {
  try { return localStorage.getItem(CLAVE_SOLO_CON_PLANES) === "1" } catch { return false }
}
const soloConPlanes = ref(leerSoloConPlanes())
watch(soloConPlanes, (v) => {
  try { localStorage.setItem(CLAVE_SOLO_CON_PLANES, v ? "1" : "0") } catch { /* sin almacenamiento */ }
})
const tienePlanes = (item) => (fleetRows.value.get(item.id)?.plans?.length || 0) > 0
const baseDeLasCuentas = computed(() =>
  props.filteredMaintenanceItems.filter((item, index) =>
    (!soloConPlanes.value || tienePlanes(item)) && enElRangoDeVencimiento(item, index)))
const statusCount = (status) =>
  status === "all"
    ? baseDeLasCuentas.value.length
    : baseDeLasCuentas.value.filter((item) => {
        if (status === "renewal-pending") {
          return fleetRows.value.get(item.id)?.pendingRenewal
        }
        return item.status === status
      }).length
const displayedItems = computed(() => {
  const statuses =
    activeStatuses.value.includes("all") || !activeStatuses.value.length ? [] : activeStatuses.value
  const from = dueDateFrom.value ? new Date(`${dueDateFrom.value}T00:00:00`) : null
  const to = dueDateTo.value ? new Date(`${dueDateTo.value}T23:59:59`) : null
  return props.filteredMaintenanceItems.filter((item, index) => {
    const selectedDueDate = parseDisplayDate(selectedMaintenance(item, index).date)

    return (
      (!soloConPlanes.value || tienePlanes(item)) &&
      (!statuses.length ||
        statuses.includes(item.status) ||
        (statuses.includes("renewal-pending") &&
          fleetRows.value.get(item.id)?.pendingRenewal)) &&
      (!from || selectedDueDate >= from) &&
      (!to || selectedDueDate <= to)
    )
  })
})
const loadedVehicleImages = ref([])
const fleetSort = ref({ key: '', direction: 1 })
const visibleSortableColumns = computed(() => [
  { key: 'plate', label: 'Vehiculo' },
  ...(isColumnVisible('due') ? [{ key: 'plans', label: 'Planes' }] : []),
  ...(isColumnVisible('status') ? [{ key: 'status', label: 'Estado del plan' }] : []),
  ...(isColumnVisible('due') ? [{ key: 'due', label: 'Mantencion prioritaria' }] : []),
  ...(isColumnVisible('mileage') ? [{ key: 'odometer', label: 'Lectura actual' }] : []),
])
const sortFleet = (key) => {
  fleetSort.value = { key, direction: fleetSort.value.key === key ? -fleetSort.value.direction : 1 }
}
const sortedFleetItems = computed(() => {
  if (!fleetSort.value.key) return displayedItems.value
  const valueFor = (item) => {
    const index = fleetRows.value.get(item.id)?.index ?? 0
    switch (fleetSort.value.key) {
      case 'plans': return vehicleMaintenances(item, index).length
      case 'status': return props.getStatusLabel(priorityMaintenance(item, index).status)
      case 'due': {
        const value = priorityMaintenance(item, index).date
        const date = parseDisplayDate(value)
        return Number.isNaN(date.getTime()) ? Number.POSITIVE_INFINITY : date.getTime()
      }
      case 'odometer': return Number(item.odometer || 0)
      default: return String(item.plate || '')
    }
  }
  return displayedItems.value.map((item) => ({ item, value: valueFor(item) })).sort((first, second) => {
    const a = first.value
    const b = second.value
    return fleetSort.value.direction * (typeof a === 'number' ? (a === b ? 0 : a < b ? -1 : 1) : a.localeCompare(b, 'es', { numeric: true }))
  }).map(({ item }) => item)
})
// LA IMAGEN DEL TIPO DE VEHICULO (20-11-2026): la misma del mapa y de Sin
// reporte (`vehicleImage`, de `getAssetImageMarkerVariant`). Antes salia de
// buscar «camion» en el nombre y casi todo quedaba como auto.
const getVehicleImage = (item) => getAssetImageMarkerVariant(item.imageMarker || {})?.url || vehicleBlueCar
defineExpose({
  showVehiclePlans: (vehicleId) => {
    const index = sortedFleetItems.value.findIndex((item) => String(item.id) === String(vehicleId))
    if (index < 0) return
    const id = sortedFleetItems.value[index].id
    expandedVehicleIds.value = [id]
    fleetPage.value = Math.floor(index / fleetPageSize.value) + 1
    void centerVehiclePlans(id)
  },
  getScrollPosition: () => ({
    top: tableScroll.value?.scrollTop || 0,
    left: tableScroll.value?.scrollLeft || 0,
  }),
  restoreScrollPosition: (position) => {
    if (!tableScroll.value || !position) return
    tableScroll.value.scrollTop = position.top
    tableScroll.value.scrollLeft = position.left
  },
  getExportRows: (all = false) => (all ? props.maintenanceItems : sortedFleetItems.value).map((item) => {
    const index = fleetRows.value.get(item.id)?.index ?? 0
    return {
      plate: item.plate,
      id: item.id,
      name: item.assetName,
      company: item.companyName || props.activeCompanyLabel,
      odometer: item.odometer,
      hourMeter: item.hourMeterLabel || "-",
      plans: vehicleMaintenances(item, index).map(plan => ({
        name: plan.name,
        criterion: plan.criterion,
        interval: plan.interval || "-",
        alert: plan.alert || "-",
        currentReading: plan.currentReading || "-",
        lastReading: plan.lastReading,
        nextDue: plan.date,
        remaining: plan.detail,
        status: props.getStatusLabel(plan.status),
        statusCode: plan.status,
        order: plan.order?.id || "Sin OT",
        orderStatus: plan.order ? props.getOrderStatusLabel(plan.order.status) : "-",
      })),
    }
  }),
})
onMounted(() => {
  const imagenes = new Set([vehicleBlueCar, vehicleBlueTruck, ...props.maintenanceItems.map(getVehicleImage)])
  for (const source of imagenes) {
    const preview = new Image()
    preview.onload = async () => {
      try {
        await preview.decode()
      } catch {
        // A loaded image can still render when decoding is unsupported.
      }
      loadedVehicleImages.value = [...loadedVehicleImages.value, source]
    }
    preview.src = source
  }
})
const dueDate = (index) => ["17/08/2026", "20/08/2026", "07/08/2026"][index % 3]
const parseDisplayDate = (value) => {
  const [day, month, year] = String(value).split("/").map(Number)
  return new Date(year, month - 1, day)
}
const dueDetail = (item, index) =>
  String(item.nextDueLabel || "")
    .replace(dueDate(index), "")
    .trim()
    .replace(/^[-·]\s*/, "")
const openOrderIndex = computed(() => buildFleetOrderIndex(props.workOrders))
const buildVehicleMaintenances = (item, index) => {
  const actualPlans = props.getVehicleMaintenancePlans(item)

  if (actualPlans.length) {
    return actualPlans.map((plan) => {
      const order = findFleetOpenOrder(openOrderIndex.value, item.id, plan.id, plan.name || plan.type)

      return {
        id: plan.id,
        interval: plan.intervalLabel || "-",
        alert: plan.alertLabel || "-",
        currentReading: plan.actualLabel || "-",
        name: plan.name || plan.type,
        status: plan.status,
        criterion:
          plan.readingSourceLabel === "Fecha/Hora"
            ? "Tiempo"
            : plan.readingSourceLabel || "Odometro",
        date: plan.nextLabel || "-",
        detail: plan.remainingLabel || plan.summaryLabel || "-",
        lastReading:
          plan.lastLabel && plan.lastLabel !== "Dato base" ? plan.lastLabel : "Sin ejecuciones",
        order,
        orderState: plan.orderState,
      }
    })
  }

  return []
}
const fleetRows = computed(() => {
  return new Map(props.maintenanceItems.map((item, index) => {
    const plans = sortFleetPlansByPriority(buildVehicleMaintenances(item, index))
    const primary = plans[0] || {
      id: "",
      name: "Sin planes configurados",
      status: "unconfigured",
      date: "-",
      detail: "Agrega el primer plan",
    }
    return [item.id, {
      index,
      plans,
      primary,
      pendingRenewal: plans.some((plan) => plan.orderState === "pending-renewal"),
      summary: getFleetPlanSummary(plans),
    }]
  }))
})
const vehicleMaintenances = (item) => fleetRows.value.get(item.id)?.plans || []
const priorityMaintenance = (item) => fleetRows.value.get(item.id)?.primary
const nextPlanAction = (plan) => {
  if (plan.orderState === "pending-renewal") {
    return { label: "Renovar plan", primary: true, type: "renew" }
  }
  if (plan.order) {
    return {
      label: "Ver OT",
      primary: false,
      type: "order",
    }
  }
  if (plan.status === "unconfigured") {
    return { label: "Configurar plan", primary: true, type: "configure" }
  }
  if (["overdue", "due"].includes(plan.status)) {
    return { label: "Crear OT", primary: true, type: "create-order" }
  }
  return { label: "Sin acción requerida", primary: false, type: "none" }
}
const puedeAccionDelPlan = (plan) => {
  const tipo = nextPlanAction(plan).type
  if (tipo === "order") return true
  return tipo === "create-order" ? props.canEditOrders : props.canEditPlans
}
const runPlanAction = (item, plan) => {
  const action = nextPlanAction(plan)

  if (action.type === "order") {
    emit("open-work-order", plan.order.id)
    return
  }
  if (action.type === "create-order") {
    emit("create-work-order", item.id, plan.id, plan.name)
    return
  }
  if (action.type === "configure") {
    if (plan.id) emit("open-vehicle-maintenance-plans", item.id, plan.id)
    else emit("configure-maintenance", item.id)
    return
  }
  if (action.type === "renew") {
    emit("renew-maintenance", item.id, plan.id)
    return
  }
  if (action.type === "none") return
  emit("open-vehicle-maintenance-plans", item.id)
}
const planSummary = (item) => fleetRows.value.get(item.id)?.summary || {}
const isVehicleExpanded = (itemId) => expandedVehicleIds.value.includes(itemId)
let vehicleFocusRequest = 0
const centerVehiclePlans = async (vehicleId) => {
  const request = ++vehicleFocusRequest
  await nextTick()
  if (request !== vehicleFocusRequest || !isVehicleExpanded(vehicleId)) return
  const container = tableScroll.value
  const row = Array.from(container?.querySelectorAll('[data-vehicle-id]') || [])
    .find((element) => element.dataset.vehicleId === String(vehicleId))
  if (!container || !row) return
  const headerHeight = container.querySelector('thead')?.getBoundingClientRect().height || 0
  const top = container.scrollTop + row.getBoundingClientRect().top - container.getBoundingClientRect().top - headerHeight - 8
  const reducedMotion = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  container.scrollTo({ top: Math.max(0, top), behavior: reducedMotion ? 'auto' : 'smooth' })
}
const toggleVehiclePlans = (itemId) => {
  if (isVehicleExpanded(itemId)) {
    expandedVehicleIds.value = []
    vehicleFocusRequest++
    return
  }
  expandedVehicleIds.value = [itemId]
  void centerVehiclePlans(itemId)
}
const selectedMaintenanceId = (item, index) =>
  selectedMaintenanceByVehicle.value[item.id] || vehicleMaintenances(item, index)[0]?.id || ""
const selectedMaintenance = (item, index) => {
  const options = vehicleMaintenances(item, index)
  return (
    options.find((option) => option.id === selectedMaintenanceId(item, index)) ||
    options[0] ||
    priorityMaintenance(item, index)
  )
}
const toggleMaintenanceMenu = (itemId) => {
  showColumnMenu.value = false
  activeMaintenanceMenu.value = activeMaintenanceMenu.value === itemId ? null : itemId
}
const selectMaintenance = (itemId, maintenanceId) => {
  selectedMaintenanceByVehicle.value[itemId] = maintenanceId
  activeMaintenanceMenu.value = null
}
const selectStatus = (status) => {
  activeStatuses.value = [status]
  emit("update:selected-status", status)
}
const clearLocalFilters = () => {
  activeStatuses.value = ["all"]
  soloConPlanes.value = false
  dueDateFrom.value = ""
  dueDateTo.value = ""
  emit("clear-filters")
}
const fleetPage = ref(1)
const fleetPageSize = ref(20)
const tableScroll = ref(null)
const fleetPagination = computed(() => getFleetPage(sortedFleetItems.value, fleetPage.value, fleetPageSize.value))
const fleetPageNumbers = computed(() => {
  const { page, pageCount } = fleetPagination.value
  const start = Math.max(1, Math.min(page - 2, pageCount - 4))
  return Array.from({ length: Math.min(5, pageCount) }, (_, index) => start + index)
})
watch([sortedFleetItems, fleetPageSize], () => {
  fleetPage.value = 1
})
watch([fleetPage, fleetPageSize, sortedFleetItems], () => {
  if (tableScroll.value) tableScroll.value.scrollTop = 0
  activeMaintenanceMenu.value = null
}, { flush: "post" })
</script>

<style scoped>
.solo-con-planes {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 36px;
  font-size: 13px;
  font-weight: 600;
  color: #102372;
  cursor: pointer;
}
.solo-con-planes input {
  width: 16px;
  height: 16px;
  accent-color: #ff6600;
}

.overview-layout {
  display: grid;
  height: 100%;
  min-height: 0;
  grid-template-columns: 260px minmax(0, 1fr);
  gap: 16px;
  margin: 0;
  padding: 12px 16px 16px 24px;
  background: #f5f8fc;
  font-family: inherit;
  font-size: 12px;
}
.overview-layout button,
.overview-layout input,
.overview-layout select,
.overview-layout table {
  font: inherit;
}
.filter-panel {
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  min-height: 0;
  align-self: stretch;
  max-height: 100%;
  overflow: hidden;
  border: 1px solid #d8e0eb;
  border-radius: 8px;
  background: #fff;
  box-shadow: 0 2px 8px rgb(16 35 114 / 5%);
}
.filter-panel header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-bottom: 1px solid #edf1f5;
  min-height: 52px;
  padding: 0 1rem;
  color: #102372;
}
.filter-panel h2 {
  display: inline-flex;
  align-items: center;
  gap: 0.55rem;
}
.filter-panel h2 :deep(svg) {
  width: 20px;
  height: 20px;
}
.filter-panel header button {
  height: 32px;
  border: 1px solid #cfd8e6;
  border-radius: 6px;
  background: #fff;
  padding: 0 0.8rem;
  color: #102372;
  font-size: 12px;
  font-weight: 700;
}
.filter-panel h2 {
  font-size: 16px;
  font-weight: 800;
}
.filter-body {
  display: grid;
  min-height: 0;
  align-content: start;
  overflow-y: auto;
  overscroll-behavior: contain;
  gap: 16px;
  padding: 14px 16px 16px;
}
.filter-body fieldset:first-of-type {
  margin-top: 0;
}
.filter-search,
.select-field select,
.date-range-field input {
  width: 100%;
  height: 2.25rem;
  border: 1px solid #cfd8e6;
  border-radius: 0.45rem;
  padding: 0 0.7rem;
  color: #102372;
  font-size: 12px;
  font-weight: 600;
}
.filter-search {
  position: relative;
  display: flex;
  align-items: center;
}
.filter-search > svg {
  position: absolute;
  left: 0.7rem;
  width: 16px;
  height: 16px;
  color: #526b94;
}
.filter-search input {
  width: 100%;
  height: 100%;
  border: 0;
  outline: 0;
  padding: 0 0.7rem 0 2.15rem;
  background: transparent;
  color: #102372;
}
.filter-body fieldset {
  display: grid;
  min-width: 0;
  gap: 0.35rem;
}
.filter-body legend,
.select-field span,
.date-range-field label span {
  margin-bottom: 0.4rem;
  color: #29456f;
  font-size: 11px;
  font-weight: 800;
}
.filter-body fieldset button {
  display: flex;
  align-items: center;
  gap: 0.55rem;
  justify-content: space-between;
  width: 100%;
  min-height: 30px;
  border-radius: 6px;
  padding: 0.25rem 0.4rem;
  color: #526b94;
  font-size: 12px;
  font-weight: 600;
}
.status-option-label {
  display: inline-flex;
  align-items: center;
  gap: 0.55rem;
}
.status-option-count {
  min-width: 24px;
  border-radius: 999px;
  background: #f0f3f8;
  padding: 0.15rem 0.4rem;
  color: #526b94;
  text-align: center;
  font-size: 11px;
  font-weight: 800;
}
.filter-body fieldset button.active .status-option-count {
  background: #dce6fb;
  color: #102372;
}
.filter-body fieldset button:hover {
  background: #f2f6fc;
  color: #102372;
}
.filter-body fieldset button.active {
  background: #eef3ff;
  color: #102372;
  font-weight: 800;
}
.filter-body fieldset i {
  width: 10px;
  height: 10px;
  border-radius: 50%;
}
.select-field {
  display: grid;
}
.date-range-field {
  grid-template-columns: minmax(0, 1fr);
  gap: 8px !important;
}
.date-range-field legend {
  grid-column: 1 / -1;
}
.date-range-field label {
  display: grid;
  grid-template-columns: 36px minmax(0, 1fr);
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.date-range-field label span {
  margin-bottom: 0;
  color: #7184a3;
  font-size: 10px;
}
.date-range-field input {
  min-width: 0;
  padding: 0 0.45rem;
}
.clear-button {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  justify-self: start;
  color: #1677ff;
  font-size: 12px;
  font-weight: 700;
}
.clear-button svg {
  width: 15px;
  height: 15px;
}
.overview-main {
  display: grid;
  grid-template-rows: minmax(0, 1fr);
  gap: 12px;
  min-width: 0;
  min-height: 0;
  padding: 0;
}
.overview-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 42px;
  margin-bottom: 0.65rem;
  color: #526b94;
  font-size: 12px;
  font-weight: 600;
}
.overview-heading-copy,
.overview-heading-actions,
.breadcrumb {
  display: flex;
  align-items: center;
  gap: 0.55rem;
}
.overview-heading strong {
  color: #102372;
  font-weight: 800;
}
.overview-heading button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.4rem;
  height: 2.1rem;
  border: 1px solid #cfd8e6;
  border-radius: 0.45rem;
  background: #fff;
  padding: 0 0.8rem;
  color: #102372;
  font-weight: 700;
}
.overview-heading button svg,
.maintenance-table header button svg {
  width: 15px;
  height: 15px;
}
.overview-heading button.primary {
  border-color: #ff6600;
  background: #ff6600;
  color: #fff;
}
.maintenance-table {
  display: grid;
  grid-template-rows: auto minmax(0, 1fr) auto;
  min-height: 0;
  margin-top: 0;
  overflow: hidden;
  border: 1px solid #d8e0eb;
  border-radius: 8px;
  background: #fff;
  box-shadow: none;
}
.maintenance-table > header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.85rem 1rem;
}
.maintenance-table h2 {
  color: #102372;
  font-size: 16px;
  font-weight: 800;
}
.maintenance-table p {
  color: #60789f;
  font-size: 12px;
}
.maintenance-table header > div {
  display: flex;
  align-items: center;
  gap: 0.55rem;
}
.maintenance-table header > div:first-child {
  display: block;
}
.table-controls {
  position: relative;
}
.maintenance-table header input {
  width: 230px;
  height: 2.1rem;
  border: 1px solid #cfd8e6;
  border-radius: 0.4rem;
  padding: 0 0.7rem;
  font-size: 12px;
}
.maintenance-table header button {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  height: 2.1rem;
  border: 1px solid #cfd8e6;
  border-radius: 0.4rem;
  padding: 0 0.8rem;
  color: #102372;
  font-size: 12px;
  font-weight: 700;
}
.columns-button .columns-chevron {
  width: 12px;
  height: 12px;
  margin-left: 0.1rem;
  transition: transform 150ms ease;
  transform: rotate(90deg);
}
.columns-button[aria-expanded="true"] .columns-chevron {
  transform: rotate(-90deg);
}
.columns-menu.columns-menu--arriba {
  top: auto;
  bottom: calc(100% + 0.45rem);
}
.columns-menu.columns-menu--fijo {
  position: fixed;
  right: auto;
  z-index: var(--capa-menu-contextual);
}
.columns-menu {
  position: absolute;
  z-index: 20;
  top: calc(100% + 0.45rem);
  right: 0;
  display: grid;
  width: 210px;
  gap: 0.2rem;
  border: 1px solid #d8e0eb;
  border-radius: 8px;
  background: #fff;
  padding: 0.5rem;
  box-shadow: 0 12px 30px rgb(15 35 90 / 16%);
}
.columns-menu > strong {
  padding: 0.35rem 0.5rem 0.45rem;
  color: #526b94;
  font-size: 11px;
  text-transform: uppercase;
}
.maintenance-table header .columns-menu button {
  display: flex;
  width: 100%;
  height: 34px;
  justify-content: flex-start;
  border: 0;
  border-radius: 6px;
  padding: 0 0.5rem;
  color: #29456f;
  font-weight: 600;
}
.maintenance-table header .columns-menu button:hover {
  background: #f3f6fb;
}
.maintenance-table header .columns-menu button.active {
  color: #102372;
  font-weight: 800;
}
.columns-menu button > span {
  display: grid;
  width: 20px;
  height: 20px;
  flex: 0 0 20px;
  place-items: center;
  border: 1px solid #cfd8e6;
  border-radius: 5px;
  color: #1677ff;
}
.columns-menu button > span :deep(svg) {
  width: 13px;
  height: 13px;
}
.table-scroll {
  min-height: 0;
  max-height: calc(100dvh - 330px);
  overflow: auto;
  background: #fff;
}
.table-scroll > table > thead {
  position: sticky;
  top: 0;
  z-index: 2;
}
.fleet-sort-button {
  display: flex;
  align-items: center;
  gap: 5px;
  width: 100%;
  text-align: left;
  font: inherit;
  text-transform: inherit;
}
.fleet-sort-button :deep(svg) {
  width: 12px;
  height: 12px;
}
table {
  width: 100%;
  min-width: 1080px;
  border-collapse: collapse;
}
th {
  background: #f5f8fc;
  color: #526b94;
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
}
th,
td {
  border: 1px solid #e5eaf1;
  padding: 1rem 0.75rem;
  text-align: left;
}
thead th {
  padding-top: 0.8rem;
  padding-bottom: 0.8rem;
}
tbody tr {
  height: 88px;
}
tbody td {
  padding-top: 0.8rem;
  padding-bottom: 0.8rem;
}
.col-vehicle {
  width: 18%;
}
.col-maintenance {
  width: 10%;
}
.col-interval {
  width: 22%;
}
.col-mileage {
  width: 21%;
}
.col-status {
  width: 13%;
}
.col-actions {
  width: 160px;
}
.actions-column {
  width: 160px;
  min-width: 160px;
  text-align: center;
}
td {
  color: #29456f;
  font-size: 12px;
}
td strong,
td small {
  display: block;
}
td strong {
  color: #102372;
  font-size: 13px;
  font-weight: 800;
}
td small {
  margin-top: 0.25rem;
  color: #7184a3;
}
.vehicle-cell,
.due-cell {
  display: flex;
  align-items: center;
  gap: 0.7rem;
}
.plans-attention-count {
  display: block;
  margin-top: 3px;
  color: #d85a00;
  font-size: 10px;
  font-weight: 700;
}
.next-maintenance-cell {
  display: grid;
  gap: 2px;
}
.next-maintenance-cell strong {
  color: #102372;
}
.next-maintenance-cell span,
.next-maintenance-cell small {
  font-size: 10px;
}
.vehicle-row-expanded {
  background: #eef5ff;
}
.vehicle-plans-row > td {
  padding: 10px 12px 12px;
  background: #eef5ff;
}
.vehicle-plans-panel {
  overflow: hidden;
  border: 1px solid #cbd9eb;
  border-radius: 4px;
  background: #f8fbff;
}
.vehicle-plans-panel > header {
  display: flex;
  height: 32px;
  align-items: center;
  justify-content: space-between;
  padding: 0 10px;
}
.vehicle-plans-panel h3 {
  margin: 0;
  color: #102372;
  font-size: 11px;
  font-weight: 900;
}
.plan-action-button {
  height: 26px;
  border: 1px solid #c4d2e4;
  border-radius: 4px;
  background: #fff;
  padding: 0 9px;
  color: #102372;
  font-size: 11px;
  font-weight: 900;
}
.plan-action-button.primary {
  border-color: #102372;
  background: #102372;
  color: #fff;
}
.plan-no-action {
  color: #64748b;
  font-size: 10px;
  font-weight: 700;
}
.vehicle-plans-table-wrap {
  margin: 0 6px 6px;
  overflow-x: auto;
  border: 1px solid #d9e3ef;
}
.vehicle-plans-table {
  width: 100%;
  min-width: 900px;
  border-collapse: collapse;
  table-layout: fixed;
}
.vehicle-plans-table thead,
.vehicle-plans-table thead tr {
  height: 25px !important;
}
.vehicle-plans-table th {
  border: 1px solid #dfe7f1;
  background: #edf3f9;
  height: 25px !important;
  padding: 4px 8px !important;
  color: #526b94;
  font-size: 9px;
  line-height: 1.25;
  text-align: left;
  text-transform: uppercase;
  vertical-align: middle;
}
.vehicle-plans-table tbody tr {
  height: 34px !important;
}
.vehicle-plans-table td {
  border: 1px solid #dfe7f1;
  background: #fff;
  height: 34px !important;
  padding: 4px 8px !important;
  font-size: 11px;
  line-height: 1.35;
}
.vehicle-plans-table td.text-rose-600 {
  color: #e11d48;
  font-weight: 800;
}
.vehicle-plans-table td.text-amber-600 {
  color: #ea580c;
  font-weight: 800;
}
.vehicle-plans-table td.text-blue-600 {
  color: #2563eb;
  font-weight: 800;
}
.vehicle-plans-table td.text-slate-500 {
  color: #102372;
  font-weight: 500;
}
.vehicle-plans-table th:nth-child(1) {
  width: 20%;
}
.vehicle-plans-table th:nth-child(2) {
  width: 10%;
}
.vehicle-plans-table th:nth-child(3) {
  width: 14%;
}
.vehicle-plans-table th:nth-child(4) {
  width: 17%;
}
.vehicle-plans-table th:nth-child(5) {
  width: 15%;
}
.vehicle-plans-table th:nth-child(6) {
  width: 11%;
}
.vehicle-plans-table th:nth-child(7) {
  width: 110px;
}
.vehicle-plans-table th:nth-child(8) { width: 80px; }
.vehicle-plans-table { min-width: 900px; }
.vehicle-plans-table .plan-action-button,
.vehicle-plans-table .plan-no-action { white-space: nowrap; }
.vehicle-plans-table .fleet-plan-tools { justify-content: center; }
.vehicle-plans-table .status-pill {
  padding: 0.3rem 0.6rem;
  font-size: 10px;
}
.vehicle-plans-table .vehicle-plans-empty-row,
.vehicle-plans-table .vehicle-plans-empty-row td {
  height: 58px !important;
}
.vehicle-plans-empty {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  color: #526b94;
  font-size: 11px;
  font-weight: 700;
}
.plan-detail-link {
  border: 0;
  background: transparent;
  color: #102372;
  font-size: 11px;
  font-weight: 700;
  line-height: 1.35;
  text-align: left;
}
.vehicle-cell > span {
  display: grid;
  width: 52px;
  height: 52px;
  flex-shrink: 0;
  place-items: center;
  border: 1px solid #d8e0eb;
  border-radius: 0.5rem;
  background: #f5f8fc;
}
.vehicle-cell > div {
  display: grid;
  gap: 0.2rem;
}
.vehicle-cell b {
  color: #29456f;
  font-size: 12px;
}
.vehicle-cell img {
  object-fit: contain;
  max-width: 46px;
  max-height: 36px;
}
.vehicle-image-placeholder {
  width: 24px;
  height: 24px;
  color: #526b94;
}
.due-cell > .maintenance-symbol {
  display: grid;
  width: 44px;
  height: 44px;
  flex: 0 0 44px;
  place-items: center;
  border-radius: 50%;
  background: #eef3ff;
  color: #1677ff;
}
.due-cell > .maintenance-symbol :deep(svg) {
  display: block;
  width: 20px;
  height: 20px;
}
.due-cell > div {
  display: grid;
  min-width: 0;
  gap: 0.2rem;
}
.maintenance-selector {
  position: relative;
  width: min(240px, 100%);
}
.maintenance-select-trigger {
  display: grid;
  width: 100%;
  height: 38px;
  grid-template-columns: minmax(0, 1fr) 16px;
  align-items: center;
  gap: 0.5rem;
  border: 1px solid #cfd9e8;
  border-radius: 6px;
  background: #fff;
  padding: 0 0.65rem 0 0.75rem;
  color: #102372;
  font-size: 13px;
  font-weight: 800;
  text-align: left;
  cursor: pointer;
}
.maintenance-select-trigger > span:first-child {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.maintenance-select-trigger :deep(svg) {
  width: 16px;
  height: 16px;
  color: #526b94;
  transition: transform 150ms ease;
}
.maintenance-select-trigger[aria-expanded="true"] :deep(svg) {
  transform: rotate(180deg);
}
.maintenance-select-trigger:hover,
.maintenance-select-trigger:focus-visible {
  border-color: #1677ff;
  background: #f8fbff;
}
.maintenance-select-trigger:focus-visible {
  outline: 2px solid rgb(22 119 255 / 12%);
}
.maintenance-status-dot {
  width: 9px;
  height: 9px;
  border-radius: 50%;
}
.status-dot-current {
  background: #10b981;
}
.status-dot-due {
  background: #f59e0b;
}
.status-dot-overdue {
  background: #f01446;
}
.status-dot-unconfigured {
  background: #94a3b8;
}
.maintenance-options {
  position: absolute;
  z-index: 30;
  top: calc(100% + 4px);
  left: 0;
  width: max(100%, 220px);
  overflow: hidden;
  border: 1px solid #d8e0eb;
  border-radius: 7px;
  background: #fff;
  padding: 0.3rem;
  box-shadow: 0 10px 24px rgb(15 35 90 / 16%);
}
.maintenance-options button {
  display: grid;
  width: 100%;
  min-height: 34px;
  grid-template-columns: 10px minmax(0, 1fr);
  align-items: center;
  gap: 0.5rem;
  border: 0;
  border-radius: 5px;
  background: #fff;
  padding: 0.35rem 0.55rem;
  color: #29456f;
  font-weight: 700;
  text-align: left;
}
.maintenance-options button:hover,
.maintenance-options button.active {
  background: #f3f6fb;
  color: #102372;
}
.interval-cell {
  display: flex;
  align-items: center;
  gap: 0.7rem;
}
.interval-cell > :deep(svg) {
  width: 20px;
  height: 20px;
  flex: 0 0 20px;
  color: #1677ff;
}
.interval-cell > div {
  display: grid;
}
.mileage-cell {
  display: grid;
  align-items: center;
}
.mileage-cell > div {
  display: grid;
  gap: 0.15rem;
}
.status-pill {
  display: inline-flex !important;
  width: max-content;
  border-radius: 1rem;
  padding: 0.45rem 0.8rem;
  font-weight: 700;
}
.row-actions {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
}
.row-actions button {
  display: inline-grid;
  place-items: center;
  height: 38px;
  min-width: 32px;
  border: 1px solid #d8e0eb;
  border-radius: 0.4rem;
  background: #fff;
  color: #526b94;
  font-weight: 700;
  padding: 0 10px;
  white-space: nowrap;
  flex-shrink: 0;
}
.row-actions button svg,
.maintenance-table footer button svg {
  width: 15px;
  height: 15px;
}
.row-actions button.review-plans-button {
  display: inline-flex;
  width: 124px;
  height: 38px;
  min-width: 0;
  max-width: 100%;
  gap: 6px;
  padding: 0 8px;
  align-items: center;
  justify-content: center;
  border-color: #c4d2e4;
  border-radius: 6px;
  background: #fff;
  color: #102372;
  line-height: 1.2;
}
.review-plans-button > .review-plans-label {
  flex: 1;
  min-width: 0;
  white-space: nowrap;
}
.review-plans-button > .review-plans-icon {
  flex: 0 0 15px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 15px;
}
.review-plans-icon :deep(svg) {
  width: 15px;
  height: 15px;
}
tbody tr {
  transition: background 150ms ease;
}
tbody tr:hover {
  background: #f8faff;
}
.maintenance-table > footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.6rem 1rem;
  min-height: 56px;
  color: #526b94;
  font-size: 12px;
  font-weight: 600;
}
.maintenance-table footer > div {
  display: flex;
  gap: 0.4rem;
  align-items: center;
  flex-wrap: wrap;
}
.maintenance-table > footer { flex-wrap: wrap; gap: 10px; }
.fleet-page-count { white-space: nowrap; padding: 0 4px; }
.fleet-empty-result { text-align: center; padding: 24px; color: #64748b; }
.maintenance-table footer button:disabled { opacity: 0.45; cursor: not-allowed; }
.maintenance-table footer button,
.maintenance-table footer select {
  height: 32px;
  border: 1px solid #d8e0eb;
  border-radius: 0.4rem;
  background: #fff;
  padding: 0 0.7rem;
  color: #526b94;
}
.maintenance-table footer button.active {
  background: #102372;
  color: #fff;
}
@media (max-width: 1200px) {
  .overview-layout {
    grid-template-columns: 250px minmax(0, 1fr);
    padding-left: 16px;
  }
  .overview-heading {
    align-items: flex-start;
  }
  .overview-heading > div:last-child {
    flex-wrap: wrap;
    justify-content: flex-end;
  }
}

/*
 * RESPONSIVO (etapa 6, 24-11-2026). A 1.920 nada cambia.
 *
 * 1. Los filtros se pliegan por debajo de 1.400 px en «Filtros» y se abren
 *    encima de la tabla (mismo criterio que Sin reporte).
 * 2. La tabla de vehiculos no tiene ancho minimo fijo: sus pisos bajan y el
 *    texto baja de linea; con el CONTENEDOR angosto, «Planes» y «Lectura
 *    actual» pasan a la celda del vehiculo (`@container`).
 * 3. La tabla de planes de un vehiculo tampoco: con `table-layout: fixed`
 *    sus columnas se reparten el ancho y el texto baja de linea.
 */
.filtros-fondo,
/* Con la especificidad de `.maintenance-table header button`, que lo mostraba
   tambien con el panel a la vista (maintenance-1, 29-12-2026). */
.maintenance-table header .filtros-boton {
  display: none;
}
.filtros-boton--activo {
  border-color: #102372;
  background: #eaf2ff;
}
@media (max-width: 1399px) {
  .overview-layout {
    position: relative;
    grid-template-columns: minmax(0, 1fr);
  }
  .maintenance-table header .filtros-boton {
    display: inline-flex;
  }
  .filter-panel {
    display: none;
  }
  .filter-panel.filtros-desplegados {
    position: absolute;
    top: 12px;
    bottom: 16px;
    left: 16px;
    z-index: 30;
    display: block;
    width: min(280px, calc(100% - 32px));
    overflow: auto;
    box-shadow: 0 18px 40px rgb(15 35 80 / 22%);
  }
  .filtros-fondo {
    position: absolute;
    inset: 0;
    z-index: 20;
    display: block;
    border: 0;
    background: rgb(15 35 80 / 18%);
    cursor: pointer;
  }
}
.maintenance-table {
  container: tabla-flota / inline-size;
}
table {
  min-width: 0;
}
.vehicle-plans-table {
  min-width: 0;
}
.vehicle-plans-table th,
.vehicle-plans-table td {
  overflow-wrap: anywhere;
}
.lectura-en-vehiculo {
  display: none;
}
@container tabla-flota (max-width: 900px) {
  .columna-mileage,
  .columna-odometer,
  col.col-mileage {
    display: none;
  }
  .lectura-en-vehiculo {
    display: block;
  }
}
/*
 * 4. CON POCO ALTO SE DESPLAZA LA PAGINA (zoom 150 % en un notebook son
 *    512 px): la tabla con su alto propio quedaba en una fila visible.
 */
@media (max-height: 640px) {
  .overview-layout {
    height: auto;
  }
  .table-scroll {
    max-height: none;
  }
}
@container tabla-flota (max-width: 900px) {
  .status-pill {
    width: auto;
    max-width: 100%;
    padding: 0.35rem 0.55rem;
    white-space: normal;
    text-align: center;
  }
}
/* En el telefono la tabla se desplaza dentro de su caja y nada se aprieta. */
@media (max-width: 760px) {
  table {
    min-width: 720px;
  }
  .vehicle-plans-table {
    min-width: 760px;
  }
}
</style>
