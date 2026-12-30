<template>
  <FleetTable
    v-if="activeSection === 'activos' && allowedSections.includes('activos')"
    :activos="sortedActivos"
    :visible-columns="visibleColumns"
    :fuel-by-asset-id="fuelByAssetId"
    :selected-id="selectedId"
    :first-visible-column-key="firstVisibleColumnKey"
    :sort-column-key="sortColumnKey"
    :get-sort-icon="getSortIcon"
    :get-cell-value="getCellValue"
    :geofences="geofences"
    :use-geofence-location-address="useGeofenceLocationAddress"
    @select="emit('select', $event)"
    @toggle-sort="emit('toggle-sort', $event)"
    @resize-column="emitResizeColumn"
    @move-column="emitMoveColumn"
    @open-context-menu="emit('open-context-menu', $event)"
  />

  <div
    v-else-if="activeSection === 'itinerarios' && allowedSections.includes('itinerarios')"
    class="min-h-0 flex-1 overflow-hidden bg-[#eef2f7]"
  >
    <ItineraryPanel
      :activos="itineraryActivos"
      :use-geofence-location-address="useGeofenceLocationAddress"
      :context-request="itineraryContextRequest"
      class="h-full min-h-0 rounded-none border-0 shadow-none"
      @route-selected="emit('route-selected', $event)"
      @point-selected="emit('point-selected', $event)"
      @clear-route="emit('clear-route', $event)"
      @alertas-itinerario="emit('alertas-itinerario', $event)"
      :tabla-completa="tablaCompleta"
      @alternar-tabla-completa="emit('alternar-tabla-completa')"
    />
  </div>

  <div
    v-else-if="activeSection === 'reportes' && allowedSections.includes('reportes')"
    class="min-h-0 flex-1 overflow-hidden bg-[#eef2f7]"
  >
    <!--
      LA MISMA BIBLIOTECA QUE LA PANTALLA INFORMES (19-11-2026): con los
      activos que Flota tiene filtrados --o todos si no hay filtro, como
      hacía su panel--, sus geocercas y el buscador de su cabecera.
    -->
    <BibliotecaDeInformes
      :activos="allActivos.length ? allActivos : activos"
      :company-id="companyId"
      :geofences="geofences"
      :busqueda="search || ''"
      class="h-full min-h-0"
    />
  </div>

  <FleetGeofencePanel
    v-else-if="activeSection === 'geocercas' && allowedSections.includes('geocercas')"
    :geofences="geofences"
    :geofence-groups="geofenceGroups"
    :filtered-geofences="filteredGeofences"
    :search="search"
    :selected-geofence-id="selectedGeofenceId"
    :can-edit-geofences="canEditGeofences"
    :use-geofence-location-address="useGeofenceLocationAddress"
    @update:use-geofence-location-address="emit('update:use-geofence-location-address', $event)"
    @update:search="emit('update:search', $event)"
    @select-geofence="emit('select-geofence', $event)"
    @edit-geofence="emit('edit-geofence', $event)"
    @geofence-history="emit('geofence-history', $event)"
    @delete-geofence="emit('delete-geofence', $event)"
    @delete-geofences="emit('delete-geofences', $event)"
    @export-geofences="emit('export-geofences', $event)"
    @import-geofences="emit('import-geofences', $event)"
    @create-geofence-group="emit('create-geofence-group', $event)"
    @delete-geofence-group="emit('delete-geofence-group', $event)"
    @rename-geofence-group="emit('rename-geofence-group', $event)"
    @assign-geofences-to-group="emit('assign-geofences-to-group', $event)"
  />

  <div v-else class="flex min-h-0 flex-1 items-center justify-center bg-[#eef2f7] p-4 text-center">
    <p class="text-[11px] font-black text-[#102372]">Sin funciones habilitadas</p>
  </div>
</template>

<script setup>
import { cuandoLaRedEsteLibre } from "../../../utils/red/redLibre.js"
import { defineAsyncComponent, h, onBeforeUnmount, onMounted, watch } from "vue"

import FleetTable from "./FleetTable.vue"

const FleetSectionLoading = {
  name: "FleetSectionLoading",

  setup() {
    return () =>
      h(
        "div",
        {
          class:
            "flex h-full min-h-[220px] flex-1 flex-col items-center justify-center bg-[#eef2f7] p-4 text-center",
        },
        [
          h("span", {
            class: "h-7 w-7 animate-spin rounded-full border-2 border-[#d8dee8] border-t-[#FF6600]",
            "aria-hidden": "true",
          }),
          h(
            "p",
            {
              class: "mt-3 text-[11px] font-black text-[#102372]",
            },
            "Cargando modulo...",
          ),
        ],
      )
  },
}

const loadItineraryPanel = () => import("../itinerarios/ItineraryPanel.vue")
const loadFleetGeofencePanel = () => import("./FleetGeofencePanel.vue")
const loadFleetReportsPanel = () => import("../../reports/BibliotecaDeInformes.vue")

const createAsyncFleetSection = (loader) =>
  defineAsyncComponent({
    loader,
    loadingComponent: FleetSectionLoading,
    delay: 80,
    suspensible: false,
  })

const ItineraryPanel = createAsyncFleetSection(loadItineraryPanel)
const FleetGeofencePanel = createAsyncFleetSection(loadFleetGeofencePanel)
const BibliotecaDeInformes = createAsyncFleetSection(loadFleetReportsPanel)

const sectionLoaders = {
  reportes: loadFleetReportsPanel,
  itinerarios: loadItineraryPanel,
  geocercas: loadFleetGeofencePanel,
}

const preloadedSectionKeys = new Set()

let idlePreloadId = null
let preloadTimer = null

const props = defineProps({
  tablaCompleta: { type: Boolean, default: false },
  activeSection: {
    type: String,
    default: "activos",
  },
  allowedSections: {
    type: Array,
    default: () => [],
  },
  sortedActivos: {
    type: Array,
    default: () => [],
  },
  visibleColumns: {
    type: Array,
    default: () => [],
  },
  fuelByAssetId: {
    type: Map,
    default: () => new Map(),
  },
  selectedId: {
    type: [Number, String],
    default: null,
  },
  firstVisibleColumnKey: {
    type: String,
    default: "",
  },
  sortColumnKey: {
    type: String,
    default: "",
  },
  getSortIcon: {
    type: Function,
    required: true,
  },
  getCellValue: {
    type: Function,
    required: true,
  },
  itineraryActivos: {
    type: Array,
    default: () => [],
  },
  itineraryContextRequest: {
    type: Object,
    default: null,
  },
  activos: {
    type: Array,
    default: () => [],
  },
  allActivos: {
    type: Array,
    default: () => [],
  },
  companyId: {
    type: [String, Number],
    default: "",
  },
  search: {
    type: String,
    default: "",
  },
  geofences: {
    type: Array,
    default: () => [],
  },
  geofenceGroups: {
    type: Array,
    default: () => [],
  },
  filteredGeofences: {
    type: Array,
    default: () => [],
  },
  selectedGeofenceId: {
    type: [String, Number],
    default: null,
  },
  canEditGeofences: {
    type: Boolean,
    default: false,
  },
  useGeofenceLocationAddress: {
    type: Boolean,
    default: true,
  },
})

const emit = defineEmits([
  "alternar-tabla-completa",
  "select",
  "toggle-sort",
  "resize-column",
  "move-column",
  "open-context-menu",
  "route-selected",
  "point-selected",
  "clear-route",
  "alertas-itinerario",
  "select-geofence",
  "edit-geofence",
  "geofence-history",
  "delete-geofence",
  "delete-geofences",
  "export-geofences",
  "import-geofences",
  "create-geofence-group",
  "delete-geofence-group",
  "rename-geofence-group",
  "assign-geofences-to-group",
  "update:search",
  "update:use-geofence-location-address",
])

const emitResizeColumn = (columnKey, width) => {
  emit("resize-column", columnKey, width)
}

const emitMoveColumn = (sourceColumnKey, targetColumnKey) => {
  emit("move-column", sourceColumnKey, targetColumnKey)
}

const preloadSection = (sectionKey) => {
  const loader = sectionLoaders[sectionKey]

  if (!loader || preloadedSectionKeys.has(sectionKey)) {
    return
  }

  preloadedSectionKeys.add(sectionKey)

  loader().catch(() => {
    preloadedSectionKeys.delete(sectionKey)
  })
}

const preloadAllowedSections = () => {
  props.allowedSections.forEach((sectionKey) => {
    if (
      sectionKey === "activos" ||
      sectionKey === "etiquetas" ||
      sectionKey === props.activeSection
    ) {
      return
    }

    preloadSection(sectionKey)
  })
}

let cancelarEsperaDeRed = null

const cancelScheduledPreload = () => {
  if (typeof window === "undefined") return

  if (cancelarEsperaDeRed) {
    cancelarEsperaDeRed()
    cancelarEsperaDeRed = null
  }

  if (idlePreloadId !== null && typeof window.cancelIdleCallback === "function") {
    window.cancelIdleCallback(idlePreloadId)
  }

  if (preloadTimer !== null) {
    window.clearTimeout(preloadTimer)
  }

  idlePreloadId = null
  preloadTimer = null
}

const scheduleAllowedSectionPreload = () => {
  cancelScheduledPreload()

  if (typeof window === "undefined") return

  // Las secciones que no se ven esperan a que la RED este libre, no solo el
  // procesador (23-11-2026): ver utils/red/redLibre.js.
  cancelarEsperaDeRed = cuandoLaRedEsteLibre(() => {
    cancelarEsperaDeRed = null
    programarConElProcesadorLibre()
  })
}

const programarConElProcesadorLibre = () => {
  if (typeof window.requestIdleCallback === "function") {
    idlePreloadId = window.requestIdleCallback(
      () => {
        idlePreloadId = null
        preloadAllowedSections()
      },
      {
        timeout: 2200,
      },
    )

    return
  }

  preloadTimer = window.setTimeout(() => {
    preloadTimer = null
    preloadAllowedSections()
  }, 700)
}

watch(
  () => props.activeSection,
  (sectionKey) => {
    preloadSection(sectionKey)
  },
  {
    immediate: true,
  },
)

watch(
  () => props.allowedSections.join("|"),
  () => {
    scheduleAllowedSectionPreload()
  },
)

onMounted(() => {
  scheduleAllowedSectionPreload()
})

onBeforeUnmount(() => {
  cancelScheduledPreload()
})
</script>
