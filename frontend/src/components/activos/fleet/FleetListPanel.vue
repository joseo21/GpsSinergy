<template>
  <aside
    class="fleet-readable @container/panel flex h-full min-h-0 flex-col overflow-hidden bg-white"
  >
    <FleetPanelHeader
      :active-section="localActiveSection"
      :sections="menuSections"
      :search="localSearch"
      :search-placeholder="searchPlaceholder"
      :coincidencias="localActiveSection === 'activos' && localSearch ? (activos?.length ?? 0) : null"
      :sort-column-key="sortColumnKey"
      :can-create-assets="canCreateAssets"
      :show-columns="showColumns"
      :posicion-columnas="posicionColumnas"
      :visible-columns="activeHeaderVisibleColumns"
      :configurable-columns="activeHeaderConfigurableColumns"
      :filtered-configurable-columns="activeHeaderFilteredConfigurableColumns"
      :visible-column-keys="activeHeaderVisibleColumnKeys"
      :column-search="columnSearch"
      :show-search-actions="localActiveSection !== 'geocercas'"
      :fuel-period-id="fuelPeriodId"
      :fuel-periods="PERIODOS_DE_CONSUMO"
      :show-fuel-period="hayColumnaDePeriodo"
      @update:fuel-period-id="fuelPeriodId = $event"
      @set-section="setSection"
      @search-input="handleSearchInput"
      @clear-search="clearSearch"
      @clear-sort="clearSort"
      @open-add-activo="$emit('open-add-activo')"
      @toggle-columns="toggleColumnsDropdown"
      :tabla-completa="tablaCompleta"
      @alternar-tabla-completa="$emit('alternar-tabla-completa')"
      @reset-columns="handleResetColumns"
      @tidy-columns="handleTidyColumns"
      @update-column-search="columnSearch = $event"
      @toggle-column-key="toggleColumnKey"
    />

    <!--
      Solo sobre la lista de activos, y solo para el administrador interno:
      un IMEI rechazado todavia no tiene empresa, asi que no hay a quien
      acotarlo. Si no hay ninguno, el componente no dibuja nada.
    -->
    <FleetRejectedBanner
      v-if="localActiveSection === 'activos'"
      :visible="esAdminDePlataforma"
      @dar-de-alta="$emit('open-add-activo', $event)"
    />

    <FleetSectionContent
      :tabla-completa="tablaCompleta"
      @alternar-tabla-completa="$emit('alternar-tabla-completa')"
      :fuel-by-asset-id="fuelPorActivo"
      :active-section="localActiveSection"
      :allowed-sections="allowedSections"
      :sorted-activos="activeSortedActivos"
      :visible-columns="activeTableVisibleColumns"
      :selected-id="selectedId"
      :first-visible-column-key="activeFirstVisibleColumnKey"
      :sort-column-key="sortColumnKey"
      :get-sort-icon="getSortIcon"
      :get-cell-value="getCellValue"
      :itinerary-activos="activeItineraryActivos"
      :itinerary-context-request="itineraryContextRequest"
      :activos="activeSectionActivos"
      :all-activos="activeSectionAllActivos"
      :company-id="companyId"
      :search="localSearch"
      :geofences="activeSectionGeofences"
      :geofence-groups="geofenceGroups"
      :filtered-geofences="activeFilteredGeofences"
      :selected-geofence-id="selectedGeofenceId"
      :can-edit-geofences="canEditGeofences"
      :use-geofence-location-address="useGeofenceLocationAddress"
      @select="handleRowClick"
      @toggle-sort="handleToggleSort"
      @resize-column="handleSetColumnWidth"
      @abrir-columnas="abrirColumnasEn"
      @move-column="handleMoveColumn"
      @open-context-menu="handleTableContextMenu"
      @route-selected="$emit('route-selected', $event)"
      @point-selected="$emit('point-selected', $event)"
      @clear-route="$emit('clear-route', $event)"
      @alertas-itinerario="$emit('alertas-itinerario', $event)"
      @select-geofence="handleGeofenceSelect"
      @edit-geofence="handleGeofenceEdit"
      @geofence-history="$emit('geofence-history', $event)"
      @delete-geofence="confirmDeleteGeofence"
      @delete-geofences="confirmDeleteGeofences"
      @export-geofences="$emit('geofence-export', $event)"
      @import-geofences="$emit('geofence-import', $event)"
      @create-geofence-group="$emit('geofence-group-create', $event)"
      @delete-geofence-group="$emit('geofence-group-delete', $event)"
      @rename-geofence-group="$emit('geofence-group-rename', $event)"
      @assign-geofences-to-group="$emit('geofence-group-assign', $event)"
      @update:search="handleSearchUpdate"
      @update:use-geofence-location-address="$emit('update:use-geofence-location-address', $event)"
    />

    <div
      v-if="localActiveSection === 'activos' && allowedSections.includes('activos')"
      class="shrink-0 border-t border-[#d8dee8] bg-[#f8fafc] px-3 py-2"
    >
      <button
        type="button"
        class="w-full cursor-pointer rounded-lg border border-[#d8dee8] bg-white px-3 py-2 text-[11px] font-black text-[#102372] transition hover:border-[#FF6600] hover:text-[#FF6600]"
        @click="handleShowAllAssets"
      >
        Ver todos los activos →
      </button>
    </div>

    <FleetContextMenu
      v-if="canOpenDeviceContextMenu"
      :is-open="deviceContextMenu.isOpen"
      :x="deviceContextMenu.x"
      :y="deviceContextMenu.y"
      :activo="deviceContextMenu.activo"
      :can-manage-assets="canManageAssets"
      :can-view-itineraries="canViewItineraries"
      :can-view-maintenance="canViewMaintenance"
      :can-view-geofences="canViewGeofences"
      :has-active-daily-summary="hasActiveDailySummary"
      @close="closeDeviceContextMenu"
      @action="handleDeviceAction"
    />
  </aside>
</template>

<script setup>
import { computed, onMounted, ref, watch } from "vue"
import FleetContextMenu from "./FleetContextMenu.vue"
import FleetPanelHeader from "./FleetPanelHeader.vue"
import FleetRejectedBanner from "./FleetRejectedBanner.vue"
import { useAuthSession } from "../../../composables/auth/useAuthSession.js"
import FleetSectionContent from "./FleetSectionContent.vue"
import { useFleetColumns } from "../../../composables/activos/fleet/useFleetColumns"
import { useFleetDeviceContextMenu } from "../../../composables/activos/fleet/useFleetDeviceContextMenu.js"
import { useFleetPanelGeofences } from "../../../composables/activos/fleet/useFleetPanelGeofences.js"
import { useFleetPanelSearch } from "../../../composables/activos/fleet/useFleetPanelSearch.js"
import { useFleetPanelSections } from "../../../composables/activos/fleet/useFleetPanelSections.js"
import { useFleetSorting } from "../../../composables/activos/fleet/useFleetSorting"
import {
  FLEET_TELEMETRY_COLUMNS,
  getCellValue,
  normalizeText,
} from "../../../utils/activos/fleetTelemetryColumns.js"
import {
  analyzeReportedVariables,
  buildDeviceVariableColumns,
} from "../../../utils/activos/deviceVariableColumns.js"
import { columnasDisponibles } from "../../../utils/activos/availableColumns.js"
import {
  PERIODOS_DE_CONSUMO,
  useFleetFuelConsumption,
} from "../../../composables/activos/fleet/useFleetFuelConsumption.js"
import {
  cargarDefinicionesIo,
  definicionesDeModelo,
  normalizarModelo,
  useIoDefinitions,
} from "../../../services/activos/apiIoDefinitionsService.js"

/* El panel de rechazados lo ve SOLO el administrador interno de Sinergy. */
const { isPlatformAdmin: esAdminDePlataforma } = useAuthSession()

const props = defineProps({
  // Los anchos de columna de la persona (/api/me/preferences), ganan a los de la vista.
  anchosDePersona: { type: Object, default: () => ({}) },
  tablaCompleta: { type: Boolean, default: false },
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
  itineraryActivos: {
    type: Array,
    default: () => [],
  },
  itineraryContextRequest: {
    type: Object,
    default: null,
  },
  geofences: {
    type: Array,
    default: () => [],
  },
  geofenceGroups: {
    type: Array,
    default: () => [],
  },
  selectedGeofenceId: {
    type: [String, Number],
    default: null,
  },
  selectedId: {
    type: [Number, String],
    default: null,
  },
  search: {
    type: String,
    default: "",
  },
  activeFilter: {
    type: String,
    default: "all",
  },
  activeSection: {
    type: String,
    default: "activos",
  },
  allowedSections: {
    type: Array,
    default: () => ["activos", "reportes", "itinerarios", "geocercas"],
  },
  canManageAssets: {
    type: Boolean,
    default: false,
  },
  canCreateAssets: {
    type: Boolean,
    default: false,
  },
  canViewGeofences: { type: Boolean, default: false },
  canViewItineraries: {
    type: Boolean,
    default: false,
  },
  canViewMaintenance: {
    type: Boolean,
    default: false,
  },
  hasActiveDailySummary: {
    type: Boolean,
    default: false,
  },
  canEditGeofences: {
    type: Boolean,
    default: false,
  },
  useGeofenceLocationAddress: {
    type: Boolean,
    default: true,
  },
  columnPreferences: {
    type: Object,
    default: null,
  },
})

const emit = defineEmits([
  "sort-change",
  "select",
  "update:search",
  "select-filter",
  "ver-todos",
  "update:active-section",
  "select-section",
  "route-selected",
  "point-selected",
  "clear-route",
  "alertas-itinerario",
  "open-add-activo",
  "device-action",
  "geofence-selected",
  "geofence-edit",
  "geofence-history",
  "geofence-delete",
  "geofence-delete-many",
  "geofence-export",
  "geofence-import",
  "geofence-group-create",
  "geofence-group-delete",
  "geofence-group-rename",
  "geofence-group-assign",
  "update:use-geofence-location-address",
  "select-city-asset-group",
  "select-vehicle-asset-group",
  "update:column-preferences",
  "alternar-tabla-completa",
  "anchos-de-persona",
])

const showColumns = ref(false)
const localActiveSection = ref(props.activeSection || "activos")

const canOpenDeviceContextMenu = computed(() => {
  return props.canManageAssets || props.canViewItineraries || props.canViewMaintenance
})

const { deviceContextMenu, closeDeviceContextMenu, handleTableContextMenu, handleDeviceAction } =
  useFleetDeviceContextMenu({
    canOpenDeviceContextMenu: () => canOpenDeviceContextMenu.value,
    closeColumns: () => {
      showColumns.value = false
    },
    onDeviceAction: (payload) => {
      emit("device-action", payload)
    },
  })

const { localSearch, searchPlaceholder, clearSearch, handleSearchInput } = useFleetPanelSearch({
  activeSection: localActiveSection,
  emitSearch: (value) => {
    emit("update:search", value)
  },
  search: computed(() => props.search),
})

const handleSearchUpdate = (value) => {
  localSearch.value = value
  emit("update:search", value)
}

// Igual que en el itinerario: el selector ofrecia solo campos derivados
// y ya formateados, no las variables que reporta el equipo.
const { definiciones: ioDefinitions } = useIoDefinitions()

onMounted(() => {
  cargarDefinicionesIo()
})

/**
 * Aca cada fila es un activo con su ultimo estado, no una serie de
 * puntos: "presente" significa que ese equipo lo reporto en su ultimo
 * aviso, y "util" que al menos uno de los equipos listados lo trae con
 * algo distinto de 0/false.
 */
const deviceVariableColumns = computed(() => {
  const filas = props.activos || []

  if (!filas.length) return []

  const modelos = Array.from(
    new Set(filas.map((activo) => normalizarModelo(activo?.trackerModel)).filter(Boolean)),
  )
  const porModelo = modelos.flatMap((modelo) => definicionesDeModelo(modelo))
  const fuente = porModelo.length
    ? porModelo
    : ioDefinitions.value.filter((definicion) => !definicion.column)

  const porNombre = new Map()

  fuente.forEach((definicion) => {
    const previa = porNombre.get(definicion.name)

    if (!previa) {
      porNombre.set(definicion.name, definicion)
      return
    }

    // Unidad distinta entre modelos: mejor sin unidad que con una mal.
    if (previa.unit !== definicion.unit) {
      porNombre.set(definicion.name, { ...previa, unit: null })
    }
  })

  const { presentes, utiles } = analyzeReportedVariables(filas)

  return buildDeviceVariableColumns({
    definitions: Array.from(porNombre.values()),
    presentes: filas.length > 1 ? utiles : presentes,
  })
})

/*
 * Solo las columnas que estos equipos reportan.
 *
 * Las variables del equipo ya se filtraban asi; las fijas no, asi que el
 * selector ofrecia las del CAN a cualquier dispositivo y al encenderlas
 * quedaban vacias. Es la misma funcion que usa Itinerarios: la pregunta
 * es la misma, lo que cambia es que aca cada fila es un activo con su
 * ultimo estado en vez de un punto de un recorrido.
 *
 * "Fecha" no aplica: esta tabla no tiene rango, muestra el ahora.
 */
/*
 * El consumo y el rendimiento de cada activo en el periodo elegido. La
 * base los suma; aca solo se decide que fuente usar, con la misma regla
 * que el informe de recorrido.
 */
const {
  periodId: fuelPeriodId,
  periodo: fuelPeriodo,
  porActivo: fuelPorActivo,
} = useFleetFuelConsumption({
  companyId: computed(() => props.companyId),
  activos: computed(() => props.activos || []),
})

const columnasFijasDisponibles = computed(() => {
  const filas = props.activos || []

  if (!filas.length) return FLEET_TELEMETRY_COLUMNS

  const { presentes, utiles } = analyzeReportedVariables(filas)

  return columnasDisponibles(FLEET_TELEMETRY_COLUMNS, {
    rows: filas,
    reportedVariables: filas.length > 1 ? utiles : presentes,
    multiDay: true,
    /*
     * Ahora SI hay tramo: el selector de periodo le da uno. Sin el, lo
     * acumulado no tenia desde donde y se ofrecia una columna que nunca
     * podia tener valor.
     */
    hasPeriod: true,
  })
})

/*
 * El encabezado dice de que periodo habla.
 *
 * "Eficiencia" a secas invita a leer un rendimiento de treinta dias como
 * si fuera el de hoy: es otro dato con el mismo aspecto. El periodo va en
 * el titulo de la columna y no solo en el selector, porque la columna se
 * mira sola -- y se exporta sola.
 */
const conPeriodo = (columna) => {
  if (!columna.requiresPeriod) return columna

  return { ...columna, label: `${columna.label} (${fuelPeriodo.value.corto})` }
}

const fleetColumns = computed(() => {
  return [...columnasFijasDisponibles.value.map(conPeriodo), ...deviceVariableColumns.value]
})

const {
  columnSearch,
  visibleColumnKeys,
  configurableColumns,
  filteredConfigurableColumns,
  visibleColumns,
  firstVisibleColumnKey,
  resetColumns,
  tidyColumns,
  getColumnPreferences,
  applyColumnPreferences,
  setColumnWidth,
  moveColumn,
} = useFleetColumns({
  columns: fleetColumns,
  normalizeText,
})

/* El selector solo aparece si hay alguna columna que lo use: un control
 * que no cambia nada visible confunde mas de lo que ayuda. */
const hayColumnaDePeriodo = computed(() => {
  return visibleColumns.value.some((columna) => columna.requiresPeriod)
})

const { sortColumnKey, sortDirection, sortedActivos, toggleSort, clearSort, getSortIcon } =
  useFleetSorting({
    activos: computed(() => props.activos),
    columns: fleetColumns,
    getCellValue,
    normalizeText,
  })

/*
 * El criterio de orden es parte de como quedo armada la vista, asi que
 * sale hacia arriba para que el espacio de trabajo lo guarde. Va como
 * aviso y no como prop: el duenio del orden sigue siendo esta lista.
 */
watch(
  [sortColumnKey, sortDirection],
  ([columna, direccion]) => {
    emit("sort-change", { columnKey: columna || "", direction: direccion || "asc" })
  },
  { immediate: true },
)

const applySortState = (estado = {}) => {
  const columna = String(estado.columnKey || "")

  if (!columna) {
    clearSort()

    return
  }

  if (sortColumnKey.value !== columna) toggleSort(columna)

  // `toggleSort` deja la columna en ascendente; si se guardo al reves,
  // un segundo toque la da vuelta.
  if (sortDirection.value !== (estado.direction === "desc" ? "desc" : "asc")) {
    toggleSort(columna)
  }
}

defineExpose({ applySortState })

const {
  activeFirstVisibleColumnKey,
  activeHeaderConfigurableColumns,
  activeHeaderFilteredConfigurableColumns,
  activeHeaderVisibleColumnKeys,
  activeHeaderVisibleColumns,
  isActivosSection,
  activeItineraryActivos,
  activeReportActivos,
  activeReportAllActivos,
  activeSortedActivos,
  activeTableVisibleColumns,
  isGeocercasSection,
  isReportesSection,
  menuSections,
  setSection,
} = useFleetPanelSections({
  activeSection: localActiveSection,
  activos: computed(() => props.activos),
  allActivos: computed(() => props.allActivos),
  allowedSections: computed(() => props.allowedSections),
  closeDeviceContextMenu,
  columnSearch,
  configurableColumns,
  emitSectionSelected: (section) => {
    emit("update:active-section", section)
    emit("select-section", section)
  },
  filteredConfigurableColumns,
  firstVisibleColumnKey,
  geofences: computed(() => props.geofences),
  itineraryActivos: computed(() => props.itineraryActivos),
  showColumns,
  sourceActiveSection: computed(() => props.activeSection),
  sortedActivos,
  visibleColumnKeys,
  visibleColumns,
})

/*
 * Antes esto desviaba para «etiquetas», que necesitaba la flota entera y
 * no la de informes. Esa solapa se fue a Configuracion el 20-10-2026,
 * asi que queda un solo caso.
 */
const activeSectionActivos = computed(() => activeReportActivos.value)
const activeSectionAllActivos = computed(() => activeReportAllActivos.value)

const {
  activeFilteredGeofences,
  activeSectionGeofences,
  confirmDeleteGeofence,
  confirmDeleteGeofences,
  handleGeofenceEdit,
  handleGeofenceSelect,
} = useFleetPanelGeofences({
  emitDeleteGeofence: (geofenceId) => {
    emit("geofence-delete", geofenceId)
  },
  emitDeleteGeofences: (geofenceIds) => {
    emit("geofence-delete-many", geofenceIds)
  },
  emitEditGeofence: (geofence) => {
    emit("geofence-edit", geofence)
  },
  emitSelectGeofence: (geofence) => {
    emit("geofence-selected", geofence)
  },
  geofences: computed(() => props.geofences),
  isActivosSection,
  isGeocercasSection,
  isReportesSection,
  normalizeText,
  search: computed(() => props.search),
})

const posicionColumnas = ref(null)
const toggleColumnsDropdown = () => {
  closeDeviceContextMenu()
  posicionColumnas.value = null
  showColumns.value = !showColumns.value
}
// Desde el encabezado de la tabla (clic derecho o mantener presionado).
const abrirColumnasEn = (punto) => {
  closeDeviceContextMenu()
  posicionColumnas.value = punto
  showColumns.value = true
}

const emitColumnPreferences = () => {
  emit("update:column-preferences", getColumnPreferences())
}

// LOS ANCHOS DE CADA PERSONA (29-12-2026): viajan aparte de la vista guardada
// para que se recuerden sin tener que guardar la vista.
const emitAnchosDePersona = () => emit("anchos-de-persona", { ...getColumnPreferences().columnWidthsByKey })

const handleResetColumns = () => {
  resetColumns()
  emitColumnPreferences()
  emitAnchosDePersona()
}

// Reacomoda conservando la seleccion; hay que persistir igual, porque el
// orden y los anchos tambien viajan en las preferencias guardadas.
const handleTidyColumns = () => {
  tidyColumns()
  emitColumnPreferences()
  emitAnchosDePersona()
}

const toggleColumnKey = (columnKey) => {
  const column = configurableColumns.value.find((item) => item.key === columnKey)

  if (!column || column.locked) return

  if (visibleColumnKeys.value.includes(columnKey)) {
    visibleColumnKeys.value = visibleColumnKeys.value.filter((key) => key !== columnKey)
    emitColumnPreferences()
    return
  }

  visibleColumnKeys.value = [...visibleColumnKeys.value, columnKey]
  emitColumnPreferences()
}

const handleSetColumnWidth = (columnKey, width) => {
  setColumnWidth(columnKey, width)
  emitColumnPreferences()
  emitAnchosDePersona()
}


const handleMoveColumn = (sourceColumnKey, targetColumnKey) => {
  moveColumn(sourceColumnKey, targetColumnKey)
  emitColumnPreferences()
}

const handleRowClick = (activo) => {
  closeDeviceContextMenu()
  emit("select", activo.id)
}

const handleToggleSort = (columnKey) => {
  closeDeviceContextMenu()
  toggleSort(columnKey)
}

/*
 * «VER TODOS LOS ACTIVOS» (14-12-2026): la flota completa de la empresa --sin
 * grupos, sin filtro de estado, sin busqueda y sin seleccion-- y el mapa
 * encuadrando a todos (`ver-todos`, en ActivosView). Hasta esa fecha dejaba
 * la busqueda puesta, y con «HWFY29» escrito seguia mostrando uno.
 */
const handleShowAllAssets = () => {
  emit("select-city-asset-group", null)
  emit("select-vehicle-asset-group", null)
  emit("select-filter", "all")
  clearSearch()
  emit("ver-todos")
}

const aplicarAnchosDePersona = () => {
  if (props.anchosDePersona && Object.keys(props.anchosDePersona).length) {
    applyColumnPreferences({ columnWidthsByKey: props.anchosDePersona })
  }
}

watch(
  () => props.columnPreferences,
  (preferences) => {
    applyColumnPreferences(preferences)
    aplicarAnchosDePersona()
  },
  {
    deep: true,
    immediate: true,
  },
)
watch(() => props.anchosDePersona, aplicarAnchosDePersona, { deep: true })

onMounted(() => {
  emitColumnPreferences()
})
</script>

<style scoped>
/*
 * EL PANEL SE MIDE A SI MISMO, NO A LA VENTANA
 *
 * El ancho de este panel lo decide la barra naranja que lo separa del
 * mapa, no el tamano de la pantalla. Por eso las media queries no
 * servian: en un monitor grande seguian diciendo "pantalla ancha"
 * mientras el panel estaba en 320 px, y cada bloque se acomodaba para un
 * espacio que no tenia. De ahi salian las pestanas cortadas
 * ("Itinera..."), las tarjetas ilegibles ("DI...", "M...") y la
 * paginacion encima del titulo.
 *
 * `@container/panel` en el elemento de arriba deja que los hijos
 * pregunten por el ancho REAL del panel. Cada bloque se reacomoda en su
 * propio componente con variantes `@max-*\/panel:`; aca queda solo lo que
 * vale para todo el panel.
 */

/*
 * NO va aca una regla de ancho para todas las tablas.
 *
 * Hubo un `min-width: max-content` global. Pisaba el `min-w-full` que
 * cada tabla ya traia -- gana por especificidad -- y el resultado era que
 * con pocas columnas la tabla se quedaba en su ancho natural: media
 * pantalla de tabla y media en blanco, con el encabezado azul terminando
 * a la mitad.
 *
 * Cada tabla resuelve su propio ancho: `w-full table-fixed` con un
 * `min-width` calculado desde sus columnas visibles
 * (`utils/activos/tableColumnWidths.js`). Asi llega siempre al borde del
 * panel, el sobrante va a la columna marcada `grow` -- la de texto
 * largo -- y cuando el panel se achica aparece el desplazamiento del
 * contenedor que la envuelve.
 */

.fleet-readable :deep(.text-\[8px\]) {
  font-size: 9px !important;
  line-height: 0.95rem !important;
}

.fleet-readable :deep(.text-\[9px\]) {
  font-size: 10px !important;
  line-height: 1rem !important;
}

.fleet-readable :deep(.text-\[10px\]) {
  font-size: 11px !important;
  line-height: 1.1rem !important;
}

.fleet-readable :deep(.text-\[11px\]),
.fleet-readable :deep(.text-xs) {
  font-size: 12px !important;
  line-height: 1.2rem !important;
}

.fleet-readable :deep(.text-\[12px\]) {
  font-size: 13px !important;
  line-height: 1.3rem !important;
}

.fleet-readable :deep(.text-\[13px\]),
.fleet-readable :deep(.text-sm) {
  font-size: 14px !important;
  line-height: 1.4rem !important;
}
</style>
