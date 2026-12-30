<template>
  <!--
    POR DEBAJO DE `xl` LA PANTALLA SE DESPLAZA: la lista arriba y el mapa
    abajo, cada uno con su alto. Hasta el 10-11-2026 los dos se repartian
    el alto de la pantalla y la lista se quedaba con todo lo que pedia:
    en un telefono el mapa quedaba de 136 px, debajo de la paginacion.
    Ahora la lista tiene un tope y el mapa un piso de 320 px (344 con el
    margen de su envoltorio), y se llega a el desplazando, que es como
    lo resuelve tambien el diseño de Sebastián. En `xl` queda como estaba: lado a lado y sin desplazar.
  -->
  <section class="h-full min-h-0 overflow-y-auto bg-[#eef2f7] xl:overflow-hidden">
    <div
      ref="layoutRef"
      class="grid min-h-0 grid-cols-1 xl:h-full xl:grid-cols-[var(--fleet-grid)]"
      :class="tablaCompleta ? 'h-full' : ''"
      :style="{
        '--fleet-grid': tablaCompleta ? 'minmax(0, 1fr)' : `${leftPanelWidth}px 8px minmax(0, 1fr)`,
      }"
    >
      <div
        class="relative flex min-h-0 flex-col overflow-hidden bg-white xl:h-auto"
        :class="tablaCompleta ? 'h-full' : 'h-[min(72svh,640px)]'"
        data-prueba="panel-de-flota"
      >
        <FleetListPanel
          ref="fleetListRef"
          @sort-change="setFleetSortState"
          :activos="personalFilteredActivos"
          :all-activos="personalTableActivos"
          :company-id="activeCompanyId"
          :itinerary-activos="normalizedActivos"
          :geofences="permittedGeofences"
          :geofence-groups="geofenceGroups"
          :selected-geofence-id="selectedGeofenceId"
          :selected-id="selectedId"
          :active-filter="statusFilter"
          :active-section="activeSidebarSection"
          :search="sidebarSearch"
          :allowed-sections="allowedSidebarSections"
          :can-manage-assets="canManageAssets"
          :can-create-assets="canCreateAssets"
          :can-view-itineraries="canViewItineraries"
          :can-view-geofences="canViewGeofences"
          :can-view-maintenance="canViewMaintenance"
          :has-active-daily-summary="hasActiveDailySummary"
          :can-edit-geofences="canEditGeofences"
          :use-geofence-location-address="useGeofenceLocationAddress"
          :column-preferences="fleetTableColumnPreferences"
          :tabla-completa="tablaCompleta"
          :anchos-de-persona="anchosDePersona"
          @anchos-de-persona="guardarAnchosDePersona"
          @alternar-tabla-completa="tablaCompleta = !tablaCompleta"
          :itinerary-context-request="itineraryContextRequest"
          class="min-h-0 flex-1"
          @select="selectActivo"
          @select-filter="setStatusFilter"
          @ver-todos="verTodosLosActivos"
          @update:search="setSidebarSearch"
          @update:active-section="setSidebarSection"
          @route-selected="handleItineraryRouteSelected"
          @point-selected="handleItineraryPointSelected"
          @clear-route="handleClearItineraryRouteState"
          @alertas-itinerario="handleItineraryAlertas"
          @open-add-activo="openAddActivoModal"
          @device-action="manejarAccionDeActivo"
          @geofence-selected="handleSidebarGeofenceSelected"
          @geofence-edit="handleSidebarGeofenceEdit"
          @geofence-history="abrirHistorialDeGeocerca"
          @geofence-delete="handleGeofenceDeleted"
          @geofence-delete-many="handleGeofencesDeleted"
          @geofence-export="handleGeofenceExported"
          @geofence-import="handleGeofencesImported"
          @geofence-group-create="handleGeofenceGroupCreated"
          @geofence-group-delete="handleGeofenceGroupDeleted"
          @geofence-group-rename="handleGeofenceGroupRenamed"
          @geofence-group-assign="handleGeofencesAssignedToGroup"
          @update:use-geofence-location-address="setUseGeofenceLocationAddress"
          @select-city-asset-group="selectCityAssetGroup"
          @select-vehicle-asset-group="selectVehicleAssetGroup"
          @update:column-preferences="setFleetTableColumnPreferences"
        />
      </div>

      <!--
        `data-prueba` porque `cursor-col-resize` NO alcanza para
        encontrarla: las cabeceras de columna de la tabla de flota traen
        la misma clase en su tirador, y en el orden del DOM van ANTES,
        asi que un `.first()` arrastraba una columna y el panel se
        quedaba igual.
      -->
      <div
        v-show="!tablaCompleta"
        data-prueba="barra-panel"
        class="group hidden cursor-col-resize bg-[#d8dee8] transition hover:bg-[#FF6600] xl:block"
        @pointerdown="startFleetResize"
      >
        <div class="relative h-full w-full">
          <div
            class="absolute left-1/2 top-0 h-full w-px -translate-x-1/2 bg-[#b9c2d0] group-hover:bg-[#FF6600]"
          ></div>

          <div
            class="absolute left-1/2 top-1/2 flex h-12 w-3 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-[#cbd5e1] bg-white shadow-sm"
          >
            <span class="h-7 w-[2px] rounded-full bg-[#102372] group-hover:bg-[#FF6600]"></span>
          </div>
        </div>
      </div>

      <div
        v-show="!tablaCompleta"
        class="flex h-[max(344px,62svh)] min-h-0 flex-col overflow-hidden bg-[#eef2f7] xl:h-auto"
      >
        <div class="relative grid min-h-0 flex-1 overflow-hidden p-3">
          <ActivosMapPanel
            ref="mapPanelRef"
            :activos="activosDibujadosEnMapa"
            :activos-para-elegir="permittedMapActivos"
            :eleccion-del-mapa="eleccionDelMapa"
            :error-del-mapa="errorDelMapa"
            @update:eleccion-del-mapa="cambiarEleccionDelMapa"
            :all-activos="permittedMapStatsActivos"
            :selected-id="selectedId"
            :selected-geofence-id="selectedGeofenceId"
            :geofences="permittedGeofences"
            :geofence-groups="geofenceGroups"
            :itinerary-route="selectedItineraryRoute"
            :itinerary-alertas="itineraryAlertas"
            :alertas-por-equipo="alertasPorEquipo"
            @ir-a-alertas="irALasAlertasDel"
            :itinerary-alerta-elegida-id="itineraryAlertaElegidaId"
            :selected-itinerary-point="selectedItineraryPoint"
            :active-filter="statusFilter"
            :app-sidebar-open="props.appSidebarOpen"
            :background-paused="isRouteComparisonModalOpen"
            :can-view-geofences="canViewGeofences"
            :can-edit-geofences="canEditGeofences"
            :can-create-geofences="accionesDeFlota.geocercaCrear"
            :use-geofence-location-address="useGeofenceLocationAddress"
            class="min-h-0"
            @select="selectActivo"
            @select-filter="setStatusFilter"
            @geofence-created="handleGeofenceCreated"
            @geocerca-en-edicion="soltarVehiculoParaGeocerca"
            @geofence-updated="handleGeofenceUpdated"
            @geofence-deleted="handleGeofenceDeleted"
            @clear-geofence-selection="handleClearGeofenceSelection"
            @open-geofence-section="setSidebarSection('geocercas')"
            :can-manage-assets="canManageAssets"
            :can-view-itineraries="canViewItineraries"
            :can-view-maintenance="canViewMaintenance"
            :has-active-daily-summary="hasActiveDailySummary"
            @map-view-change="setMapViewState"
            @alcance-change="setTelemetryAlcance"
            @device-action="manejarAccionDeActivo"
          />
        </div>
      </div>
    </div>

    <AddActivoModal
      v-if="showActivoModal || hasMountedActivoModal"
      v-model="showActivoModal"
      :asset-tags="activeAssetTags"
      :imei-inicial="imeiParaAlta"
      :activos="permittedMapActivos"
      :empresa="activeCompanyId"
      @add-activo="handleAddActivo"
    />

    <FleetEditModal
      v-if="showEditActivoModal || hasMountedEditActivoModal"
      v-model="showEditActivoModal"
      :activo="editingActivo"
      :asset-tags="activeAssetTags"
      :activos="permittedMapActivos"
      @update-activo="handleUpdateActivo"
    />

    <FleetTerminalModal
      v-if="showTerminalModal || hasMountedTerminalModal"
      v-model="showTerminalModal"
      :activo="terminalActivo"
      :history="terminalHistory"
      :cargando="terminalCargando"
      :precarga="terminalPrecarga"
      @send-command="handleTerminalCommand"
    />

    <GeofenceHistoryModal
      v-if="historialGeocercaAbierto"
      v-model="historialGeocercaAbierto"
      :geofence="historialGeocerca"
      :events="historialEventos"
    />

    <ConfirmDialog
      v-model="confirmDialog.isOpen"
      :title="confirmDialog.title"
      :message="confirmDialog.message"
      :detail="confirmDialog.detail"
      :confirm-label="confirmDialog.confirmLabel"
      :cancel-label="confirmDialog.cancelLabel"
      :variant="confirmDialog.variant"
      @confirm="confirmAction"
      @cancel="cancelAction"
    />
  </section>
</template>

<script setup>
import { cargarInterruptorDeIconos } from "../composables/activos/map/assetMarkers/iconosPintados.js"
import { claveDeActivosEnMapa, normalizarEleccion, seVe, SIN_ELECCION } from "../utils/activos/activosEnElMapa.js"
import { asegurarPreferencias, guardarPreferencia, leerPreferencia } from "../services/preferences/apiPreferencesAdapter.js"
import { avisarPedido } from "../utils/red/pedidoCortado.js"
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, ref, watch } from "vue"
import { useRoute, useRouter } from "vue-router"
import { idDeEquipo } from "../utils/ids.js"
import { useAccionesPermitidas } from "../composables/auth/useAccionesPermitidas.js"

import { normalizeId } from "../utils/idUtils.js"

import FleetListPanel from "../components/activos/fleet/FleetListPanel.vue"
import ConfirmDialog from "../components/ui/ConfirmDialog.vue"

import { useFleetTerminal } from "../composables/activos/fleet/useFleetTerminal"
import { useFleetTelemetry } from "../composables/activos/fleet/useFleetTelemetry.js"
import { useGeofences } from "../composables/activos/geocercas/useGeofences.js"
import { useAuditTrail } from "../composables/audit/useAuditTrail.js"
import { rutaDeConfiguracion } from "../composables/configuracion/useConfiguracionSections.js"
import { useConfirmDialog } from "../composables/ui/useConfirmDialog.js"
import { useGeofenceHistory } from "../composables/activos/geocercas/useGeofenceHistory.js"
import { seguirAlertasDeFlota, useAlertas } from "../composables/alertas/useAlertas.js"
import { usePersistedFleetLayout } from "../composables/activos/fleet/usePersistedFleetLayout.js"
import { useAccessControl } from "../composables/auth/useAccessControl.js"
import { useAuthSession } from "../composables/auth/useAuthSession.js"
import { createApiAssetTagsAdapter } from "../services/activos/apiAssetTagsAdapter.js"
import { useActivosService } from "../services/activos/useActivosService.js"
import { asegurarFlotaDe } from "../services/activos/apiActivosAdapter.js"
import { asegurarActivosDe } from "../services/access/apiAccessAdapter.js"

import { useActivosCrud } from "../composables/activos/view/useActivosCrud.js"
import { useActivosDeviceActions } from "../composables/activos/view/useActivosDeviceActions.js"
import { useActivosFilters } from "../composables/activos/view/useActivosFilters.js"
import { useActivosFleetModals } from "../composables/activos/view/useActivosFleetModals.js"
import { useActivosGeofenceActions } from "../composables/activos/view/useActivosGeofenceActions.js"
import { useActivosLayout } from "../composables/activos/view/useActivosLayout.js"
import { useActivosMapTelemetryBridge } from "../composables/activos/view/useActivosMapTelemetryBridge.js"
import { useActivosPermissions } from "../composables/activos/view/useActivosPermissions.js"
import { useActivosSelection } from "../composables/activos/view/useActivosSelection.js"
import { useActivosTelemetrySync } from "../composables/activos/view/useActivosTelemetrySync.js"
import { useActivosWorkspacePersistence } from "../composables/activos/view/useActivosWorkspacePersistence.js"
import { normalizeMapViewState } from "../utils/activos/mapViewStateUtils.js"
import { useAssetCityFilter } from "../composables/activos/fleet/useAssetCityFilter.js"
import { useAssetVehicleGroupFilter } from "../composables/activos/fleet/useAssetVehicleGroupFilter.js"
import { useAssetVehicleGroupManagement } from "../composables/activos/fleet/useAssetVehicleGroupManagement.js"
import { useRouteComparisonUiState } from "../composables/activos/routes/useRouteComparisonUiState.js"
import { useWorkspaceViewState } from "../composables/workspaces/useWorkspaceViewState.js"
import { createCityAssetGroups } from "../utils/activos/assetCityUtils.js"
import { createVehicleAssetGroups } from "../utils/activos/assetVehicleGroupUtils.js"

const GeofenceHistoryModal = defineAsyncComponent(
  () => import("../components/activos/geocercas/GeofenceHistoryModal.vue"),
)

const ActivosMapPanel = defineAsyncComponent(
  () => import("../components/activos/map/ActivosMapPanel.vue"),
)

const props = defineProps({
  appSidebarOpen: {
    type: Boolean,
    default: false,
  },
})

const route = useRoute()
const router = useRouter()
const { currentUser, isPlatformAdmin } = useAuthSession()
const { visibleAssets, canAccessFunction } = useAccessControl()
const { isRouteComparisonModalOpen } = useRouteComparisonUiState()

const { assetTags } = createApiAssetTagsAdapter()

/*
 * El stream de telemetria. Se llamaba "mock" porque hasta hace poco lo
 * era: inventaba posiciones cada intervalo. Hoy es el WebSocket de la
 * API, asi que apagarlo deja el mapa y la tabla congelados en lo que
 * vino de /api/assets.
 *
 * intervalMs y batchSize ya no generan nada: marcan cada cuanto se
 * vuelca a la vista lo acumulado y cuantos activos entran por vuelta.
 */
const TELEMETRY_STREAM_ENABLED = true
const TELEMETRY_STREAM_INTERVAL_MS = 5000
const TELEMETRY_STREAM_BATCH_SIZE = 18
const TABLE_SYNC_INTERVAL_MS = 2500

const {
  createActivo: createActivoRecord,
  updateActivo: updateActivoRecord,
  deleteActivo: deleteActivoRecord,
} = useActivosService()

const activeCompanyId = computed(() => String(route.params.empresaId || ""))
// El interruptor de iconos y colores de la empresa (30-12-2026, funcion a864202d).
watch(activeCompanyId, (empresa) => { if (empresa) cargarInterruptorDeIconos(empresa) }, { immediate: true })

// La flota es la de la empresa de la direccion: si la pantalla se reusa para
// otra empresa (o se llega desde Empresas), se vuelve a pedir.
watch(
  activeCompanyId,
  (empresa) => {
    asegurarActivosDe(empresa)
    asegurarFlotaDe(empresa)
  },
  { immediate: true },
)

const activeAssetTags = computed(() => {
  if (!activeCompanyId.value) return []

  return assetTags.value.filter((tag) => {
    return String(tag.companyId) === activeCompanyId.value && tag.active !== false
  })
})

/**
 * Los activos reales de la empresa activa, ya filtrados por permisos en
 * el servidor. Se llamaba `baseMockActivos` de cuando salian de la
 * semilla; el nombre sobrevivio a la migracion y hacia dudar de si lo
 * que se ve en pantalla es de verdad.
 */
const activosDeLaEmpresa = computed(() => {
  if (!activeCompanyId.value) return []

  return visibleAssets.value.filter((activo) => {
    return String(activo.companyId) === activeCompanyId.value
  })
})

const getRouteSelectedActivoId = () => {
  return normalizeId(route.query.activoId || route.query.assetId || route.query.asset)
}

const { recordAudit } = useAuditTrail({
  companyId: activeCompanyId,
})

const getActivoAuditName = (activo = {}) => {
  return (
    activo.vehiculo ||
    activo.nombrePantalla ||
    activo.name ||
    activo.patente ||
    activo.id ||
    "Activo"
  )
}

const {
  allowedSidebarSections,
  canCreateAssets,
  canEditGeofences,
  canManageAssets,
  canViewGeofences,
  canViewGps,
  canViewItineraries,
  canViewMaintenance,
} = useActivosPermissions({
  activeCompanyId,
  canAccessFunction,
  isPlatformAdmin,
})

/*
 * La ADMINISTRACION de etiquetas --crear, editar, borrar y aplicar su
 * lista de equipos, con su auditoria-- se fue a
 * `composables/activos/etiquetas/useAssetTagsAdmin.js` cuando la
 * pantalla se mudo a Configuracion (20-10-2026). Esta vista sigue
 * LEYENDO las etiquetas, que es lo que necesitan el alta y la edicion de
 * un vehiculo.
 */

const currentUserId = computed(() => {
  return currentUser.value?.id || ""
})

const cityAssetGroups = computed(() => {
  return createCityAssetGroups(activosDeLaEmpresa.value)
})

const { selectedCityAssetGroupId, selectCityAssetGroup, filterActivosBySelectedCityGroup } =
  useAssetCityFilter({
    userId: currentUserId,
    companyId: activeCompanyId,
    availableActivos: activosDeLaEmpresa,
    cityGroups: cityAssetGroups,
  })

const { managedVehicleGroups } = useAssetVehicleGroupManagement({
  contextId: activeCompanyId,
  availableActivos: activosDeLaEmpresa,
})

const vehicleAssetGroups = computed(() => {
  return createVehicleAssetGroups({
    assets: activosDeLaEmpresa.value,
    groups: managedVehicleGroups.value,
  })
})

const {
  selectedVehicleAssetGroupId,
  selectVehicleAssetGroup,
  filterActivosBySelectedVehicleGroup,
} = useAssetVehicleGroupFilter({
  userId: currentUserId,
  contextId: activeCompanyId,
  availableActivos: activosDeLaEmpresa,
  vehicleGroups: vehicleAssetGroups,
})

const {
  geofences,
  geofenceGroups,
  createGeofence,
  createGeofenceGroup,
  updateGeofence,
  deleteGeofence,
  deleteGeofences,
  deleteGeofenceGroup,
  renameGeofenceGroup,
  assignGeofencesToGroup,
  importGeofences,
  checkGeofenceImport,
} = useGeofences({
  companyId: activeCompanyId,
})

const historialGeocercaAbierto = ref(false)
const historialGeocerca = ref(null)

const { eventos: historialEventos, cargar: cargarHistorialGeocerca } = useGeofenceHistory()

/**
 * El historial se calcula sobre el rango que ya tiene pedido el activo,
 * no sobre lo que quedo en memoria del WebSocket: por eso pasa por
 * /api/history y no por el buffer del vivo.
 */
const abrirHistorialDeGeocerca = async (geocerca) => {
  if (!geocerca?.id || !canViewGeofences.value) return

  historialGeocerca.value = geocerca
  historialGeocercaAbierto.value = true

  await cargarHistorialGeocerca({
    geocerca,
    activos: activosDeLaEmpresa.value,
  })
}

const permittedGeofences = computed(() => {
  return activeCompanyId.value && canViewGeofences.value ? geofences.value : []
})

const { confirmDialog, openConfirmDialog, confirmAction, cancelAction } = useConfirmDialog()

const { leftPanelWidth, persistPanelWidth } = usePersistedFleetLayout()

const {
  activos: telemetryActivos,
  replaceFleetSnapshot,
  startTelemetryStream: startFleetTelemetryStream,
  stopTelemetryStream: stopFleetTelemetryStream,
  // El rectangulo visible del mapa. El servidor filtra por ahi y contesta
  // con una foto de la zona, asi que al mover el mapa no falta ninguno.
  setTelemetryAlcance,
} = useFleetTelemetry([], {
  intervalMs: TELEMETRY_STREAM_INTERVAL_MS,
  batchSize: TELEMETRY_STREAM_BATCH_SIZE,
})

let isTelemetryStreamRunning = false

const startTelemetryStream = (...args) => {
  if (!TELEMETRY_STREAM_ENABLED || isTelemetryStreamRunning) return

  const result = startFleetTelemetryStream(...args)

  isTelemetryStreamRunning = true

  return result
}

const stopTelemetryStream = (...args) => {
  if (!isTelemetryStreamRunning) return

  try {
    return stopFleetTelemetryStream(...args)
  } finally {
    isTelemetryStreamRunning = false
  }
}

const {
  showTerminalModal,
  terminalActivo,
  terminalHistory,
  terminalCargando,
  terminalPrecarga,
  openTerminalModal: openFleetTerminalModal,
  closeTerminalModal,
  handleTerminalCommand,
  removeTerminalHistory,
  appendTelemetryPulses,
} = useFleetTerminal()

const { layoutRef, refreshMapLayout, startFleetResize, cleanupLayout } = useActivosLayout({
  leftPanelWidth,
  persistPanelWidth,
})

let telemetrySync = null
let selection = null
let personalMapActivos = null

const { mapPanelRef, applyMapTelemetryBatch, flushPendingMapTelemetryBatch } =
  useActivosMapTelemetryBridge()

/*
 * El encuadre del mapa, para el espacio de trabajo. Lo publica el panel
 * con retardo -- arrastrar dispara `move` decenas de veces por segundo --
 * y aca solo se guarda para que la persistencia lo vea.
 */
const mapViewState = ref(normalizeMapViewState({}))

const setMapViewState = (estado) => {
  mapViewState.value = normalizeMapViewState(estado)
}

/* El criterio de orden de la lista de flota, para el espacio. */
const fleetListRef = ref(null)
const fleetSortState = ref({ columnKey: "", direction: "asc" })

const setFleetSortState = (estado) => {
  fleetSortState.value = {
    columnKey: String(estado?.columnKey || ""),
    direction: estado?.direction === "desc" ? "desc" : "asc",
  }
}

const filters = useActivosFilters({
  refreshMapLayout,
  getAlertasPorEquipo: () => alertasPorEquipo.value,

  onLeaveItinerarios: () => {
    selection?.clearSelectedItinerary()
  },

  onFilterChanged: async () => {
    selection?.ensureSelectedActivo()
  },
})

const {
  statusFilter,
  activeSidebarSection,
  sectionSearch,
  sidebarSearch,
  filterActivosByCurrentState,
  setSidebarSearch,
  setSidebarSection,
  setStatusFilter,
} = filters

// QUE ACTIVOS SE VEN EN EL MAPA (28-12-2026, funcion autorizada «j»): por
// persona y por empresa, en `/api/me/preferences`. Se escribe solo cuando la
// persona cambia algo (entrar no escribe nada). El vehiculo ELEGIDO se dibuja
// aunque este escondido: elegirlo en la tabla es pedir verlo.
const eleccionDelMapa = ref(SIN_ELECCION)
const errorDelMapa = ref("")
const claveDelMapa = computed(() => claveDeActivosEnMapa(activeCompanyId.value))
watch(claveDelMapa, async (clave) => {
  await asegurarPreferencias()
  eleccionDelMapa.value = normalizarEleccion(leerPreferencia(clave))
}, { immediate: true })
let relojDelMapa
const cambiarEleccionDelMapa = (eleccion) => {
  eleccionDelMapa.value = eleccion
  errorDelMapa.value = ""
  clearTimeout(relojDelMapa)
  const clave = claveDelMapa.value
  relojDelMapa = setTimeout(async () => {
    try {
      await guardarPreferencia(clave, eleccion)
    } catch (e) {
      errorDelMapa.value = `No se pudo guardar tu elección: ${e?.message || e}. Se mantiene en esta pantalla.`
    }
  }, 600)
}
onBeforeUnmount(() => clearTimeout(relojDelMapa))
const activosDibujadosEnMapa = computed(() =>
  permittedMapActivos.value.filter((a) => seVe(eleccionDelMapa.value, a.id) || String(a.id) === String(selectedId.value)))

// LOS ANCHOS DE COLUMNA DE LA PERSONA (29-12-2026, fleet-0): se recuerdan en
// `/api/me/preferences` sin tener que guardar la vista, y solo al arrastrar.
// `-v2` (29-12-2026): la primera version guardaba TODOS los anchos al primer
// arrastre (los congelaba) y con eso la tabla ya no se estiraba.
const CLAVE_ANCHOS = "flota-anchos-columnas-v2"
const anchosDePersona = ref({})
asegurarPreferencias().then(() => {
  const guardados = leerPreferencia(CLAVE_ANCHOS)
  if (guardados && typeof guardados === "object" && !Array.isArray(guardados)) anchosDePersona.value = guardados
}).catch(() => {})
let relojAnchos
const guardarAnchosDePersona = (anchos) => {
  clearTimeout(relojAnchos)
  relojAnchos = setTimeout(() => {
    guardarPreferencia(CLAVE_ANCHOS, anchos || {}).catch((e) => avisarPedido("[anchos] no se pudieron guardar:", e))
  }, 600)
}
onBeforeUnmount(() => clearTimeout(relojAnchos))

// LA TABLA EN PANTALLA COMPLETA (28-12-2026, funcion autorizada «h»): esconde
// el mapa (v-show: no se desmonta) y vuelve con Esc o al salir de Activos.
const tablaCompleta = ref(false)
// Al cambiar de seccion (Activos, Itinerarios...) se vuelve al mapa.
watch(activeSidebarSection, () => {
  tablaCompleta.value = false
})
const salirConEsc = (e) => {
  if (e.key === "Escape" && tablaCompleta.value && !document.querySelector("dialog[open], [role=dialog]")) tablaCompleta.value = false
}
onMounted(() => window.addEventListener("keydown", salirConEsc))
onBeforeUnmount(() => window.removeEventListener("keydown", salirConEsc))

/*
 * AL CAMBIAR DE EMPRESA SE EMPIEZA DE CERO (17-12-2026): la búsqueda, el
 * filtro de estado y el vehículo elegido eran de la empresa anterior, y la
 * nueva mostraba «No se encontraron activos» por un texto que nadie escribió
 * para ella. Los filtros de la cabecera (grupos, ciudades) ya se guardan por
 * empresa y vuelven solos a los de la nueva.
 */
watch(activeCompanyId, (nueva, anterior) => {
  if (!anterior || nueva === anterior) return
  sectionSearch.value = Object.fromEntries(Object.keys(sectionSearch.value).map((k) => [k, ""]))
  statusFilter.value = "all"
  if (selection) selection.selectedId.value = null
})

selection = useActivosSelection({
  baseSelectedId: getRouteSelectedActivoId() || activosDeLaEmpresa.value[0]?.id || null,
  getMapActivos: () => personalMapActivos?.value || telemetrySync?.mapActivos.value || [],
  activeSidebarSection,
  refreshMapLayout,
})

const {
  selectedId,
  selectedGeofenceId,
  selectedItineraryRoute,
  itineraryAlertas,
  itineraryAlertaElegidaId,
  handleItineraryAlertas,
  selectedItineraryPoint,
  ensureSelectedActivo,
  selectActivo,
  handleClearGeofenceSelection,
  handleSidebarGeofenceSelected: selectSidebarGeofence,
  handleItineraryRouteSelected,
  handleItineraryPointSelected,
  handleClearItineraryRoute,
} = selection

watch(
  () => route.query.activoId || route.query.assetId || route.query.asset,
  async () => {
    const routeActivoId = getRouteSelectedActivoId()

    if (!routeActivoId || normalizeId(selectedId.value) === routeActivoId) return

    selectedId.value = routeActivoId
    await refreshMapLayout(true)
  },
)

const { publishWorkspaceViewState, pendingWorkspaceViewRestore } = useWorkspaceViewState()

const {
  fleetTableColumnPreferences,
  setFleetTableColumnPreferences,
  setUseGeofenceLocationAddress,
  useGeofenceLocationAddress,
} = useActivosWorkspacePersistence({
  activeCompanyId,
  applyMapViewState: (estado) => mapPanelRef.value?.applyMapViewState?.(estado),
  mapViewState,
  applyFleetSortState: (estado) => fleetListRef.value?.applySortState?.(estado),
  fleetSortState,
  activeSidebarSection,
  ensureSelectedActivo,
  /*
   * Un espacio de trabajo guardado en una solapa que se mudo a
   * Configuracion (20-10-2026) lleva a la pantalla nueva en vez de caer
   * en Activos sin decir nada. `replace` y no `push`: el espacio no es
   * un paso de navegacion, asi que «atras» tiene que volver a donde
   * estaba la persona.
   */
  onSeccionMudada: (seccion) => {
    const destino = rutaDeConfiguracion(activeCompanyId.value, seccion)

    if (destino) router.replace(destino)
  },
  leftPanelWidth,
  pendingWorkspaceViewRestore,
  persistPanelWidth,
  publishWorkspaceViewState,
  refreshMapLayout,
  route,
  sectionSearch,
  selectCityAssetGroup,
  selectVehicleAssetGroup,
  selectedGeofenceId,
  selectedId,
  selectedCityAssetGroupId,
  selectedVehicleAssetGroupId,
  statusFilter,
})

const {
  handleGeofenceCreated,
  handleGeofenceDeleted,
  handleGeofencesDeleted,
  handleGeofenceExported,
  handleGeofenceGroupCreated,
  handleGeofenceGroupDeleted,
  handleGeofenceGroupRenamed,
  handleGeofencesAssignedToGroup,
  handleGeofencesImported,
  handleGeofenceUpdated,
  handleSidebarGeofenceEdit,
  handleSidebarGeofenceSelected,
} = useActivosGeofenceActions({
  activeSidebarSection,
  canEditGeofences,
  createGeofence,
  createGeofenceGroup,
  deleteGeofence,
  deleteGeofences,
  deleteGeofenceGroup,
  geofences,
  geofenceGroups,
  importGeofences,
  checkGeofenceImport,
  mapPanelRef,
  recordAudit,
  refreshMapLayout,
  renameGeofenceGroup,
  assignGeofencesToGroup,
  selectedGeofenceId,
  selectSidebarGeofence,
  updateGeofence,
})

const {
  baseNormalizedActivos,
  showActivoModal,
  showEditActivoModal,
  editingActivo,
  openAddActivoModal: openAddActivoModalBase,
  handleAddActivo: handleAddActivoBase,
  handleUpdateActivo: handleUpdateActivoBase,
  handleDeviceAction: handleDeviceActionBase,
} = useActivosCrud({
  activosDeLaEmpresa,

  getNormalizedActivos: () => telemetrySync?.normalizedActivos.value || [],
  getMapActivos: () => telemetrySync?.mapActivos.value || [],

  selectedId,
  statusFilter,
  activeSidebarSection,
  sectionSearch,

  openConfirmDialog,
  removeTerminalHistory,
  terminalActivo,
  closeTerminalModal,
  openFleetTerminalModal,
  refreshMapLayout,

  // Las tres operaciones son peticiones a la API, no cambios en memoria:
  // hay que esperarlas antes de auditar. Sin el await, `createdActivo`
  // era la promesa y el registro salia con assetId indefinido.
  createActivo: async (activo) => {
    if (!canCreateAssets.value) return

    const createdActivo = await createActivoRecord({
      activo,
      companyId: activeCompanyId.value,
    }).catch((error) => {
      avisarPedido("[activos] no se pudo crear:", error)

      throw error
    })

    if (createdActivo) {
      recordAudit({
        module: "activos",
        action: "asset:create",
        entityType: "activo",
        entityName: getActivoAuditName(createdActivo),
        description: "Se creo un activo en la flota.",
        metadata: {
          assetId: createdActivo.id,
          patent: createdActivo.patente || createdActivo.patent || "",
        },
      })
    }
  },

  updateActivo: async (assetId, changes) => {
    if (!canManageAssets.value) return

    // El error SUBE (17-12-2026): el formulario lo muestra junto al campo y
    // se queda abierto con lo escrito.
    const updatedActivo = await updateActivoRecord(assetId, changes).catch((error) => {
      avisarPedido("[activos] no se pudo actualizar:", error)

      throw error
    })

    if (updatedActivo) {
      recordAudit({
        module: "activos",
        action: "asset:update",
        entityType: "activo",
        entityName: getActivoAuditName(updatedActivo),
        description: "Se actualizo la ficha de un activo.",
        metadata: {
          assetId: updatedActivo.id,
          changedFields: Object.keys(changes || {}),
        },
      })
    }
  },

  removeActivo: async (assetId) => {
    if (!canManageAssets.value) return

    const activo = activosDeLaEmpresa.value.find((item) => {
      return normalizeId(item.id) === normalizeId(assetId)
    })

    const eliminado = await deleteActivoRecord(assetId).catch((error) => {
      avisarPedido("[activos] no se pudo eliminar:", error)

      return false
    })

    if (!eliminado) return

    recordAudit({
      module: "activos",
      action: "asset:delete",
      entityType: "activo",
      entityName: getActivoAuditName(activo) || String(assetId),
      severity: "warning",
      description: "Se elimino un activo de la flota.",
      metadata: {
        assetId,
      },
    })
  },
})

const {
  AddActivoModal,
  FleetEditModal,
  FleetTerminalModal,
  hasMountedActivoModal,
  hasMountedEditActivoModal,
  hasMountedTerminalModal,
  preloadFleetModals,
} = useActivosFleetModals({
  showActivoModal,
  showEditActivoModal,
  showTerminalModal,
})

const imeiParaAlta = ref("")

/*
 * `imei` llega cuando el alta se abre desde el panel de equipos rechazados.
 * Ese equipo ya golpeo la puerta quince mil veces: hacer que alguien copie
 * sus quince digitos a mano es como se tipea uno mal y queda rechazado otra
 * vez, ahora por un digito.
 */
const openAddActivoModal = (imei = "") => {
  if (!canCreateAssets.value) return

  imeiParaAlta.value = typeof imei === "string" ? imei : ""
  openAddActivoModalBase()
}

const handleAddActivo = (payload) => {
  if (!canCreateAssets.value) {
    payload?.onResultado?.("No tienes permiso para crear activos")
    return
  }

  handleAddActivoBase(payload)
}

const handleUpdateActivo = (payload) => {
  if (!canManageAssets.value) {
    payload?.onResultado?.("No tienes permiso para editar activos")
    return
  }

  handleUpdateActivoBase(payload)
}

const {
  hasActiveDailySummary,
  itineraryContextRequest,
  handleClearItineraryRouteState,
  handleDeviceAction,
  openActivoItinerary,
} = useActivosDeviceActions({
  activeCompanyId,
  canManageAssets,
  canViewItineraries,
  canViewMaintenance,
  handleClearItineraryRoute,
  handleDeviceActionBase,
  router,
  selectedId,
  setSidebarSection,
})

// «Cómo llegar» desde la TABLA (30-12-2026, 9ed4cf8d): la ruta se dibuja en el
// mapa de al lado. Lo demas, como siempre.
const manejarAccionDeActivo = (payload) => {
  if (payload?.action === "route-to-geofence" && mapPanelRef.value?.abrirRutaAGeocerca) {
    mapPanelRef.value.abrirRutaAGeocerca(payload.activo)
    return
  }
  handleDeviceAction(payload)
}

telemetrySync = useActivosTelemetrySync({
  telemetryActivos,
  baseNormalizedActivos,
  filterActivosByCurrentState,
  statusFilter,
  sectionSearch,
  replaceFleetSnapshot,
  startTelemetryStream,
  stopTelemetryStream,
  appendTelemetryPulses,
  ensureSelectedActivo,
  getPriorityTelemetryIds: () => {
    const terminalActivoId = normalizeId(terminalActivo.value?.id)

    return terminalActivoId ? [terminalActivoId] : []
  },
  recordTelemetryReports: false,

  onTelemetryBatch: (batch) => {
    applyMapTelemetryBatch(batch)
  },

  telemetryStreamEnabled: TELEMETRY_STREAM_ENABLED,
  telemetryStreamIntervalMs: TELEMETRY_STREAM_INTERVAL_MS,
  telemetryStreamBatchSize: TELEMETRY_STREAM_BATCH_SIZE,
  tableSyncIntervalMs: TABLE_SYNC_INTERVAL_MS,
})

const { normalizedActivos, tableActivos, mapActivos, filteredActivos, cleanupTelemetrySync } =
  telemetrySync

personalMapActivos = computed(() => {
  return filterActivosBySelectedCityGroup(filterActivosBySelectedVehicleGroup(mapActivos.value))
})

const personalFilteredActivos = computed(() => {
  return filterActivosBySelectedCityGroup(
    filterActivosBySelectedVehicleGroup(filteredActivos.value),
  )
})

const personalTableActivos = computed(() => {
  return filterActivosBySelectedCityGroup(filterActivosBySelectedVehicleGroup(tableActivos.value))
})

const personalMapActivoIdsSignature = computed(() => {
  return personalMapActivos.value
    .map((activo) => normalizeId(activo?.id))
    .filter(Boolean)
    .join("|")
})

const permittedMapActivos = computed(() => {
  return canViewGps.value ? personalMapActivos.value : []
})

// LOS CONTADORES SIGUEN A LA BUSQUEDA (14-12-2026): cuentan lo que el texto
// deja --sin el filtro de estado, que es justo lo que ellos eligen-- y no la
// flota entera con la tabla mostrando dos.
const permittedMapStatsActivos = computed(() => {
  return canViewGps.value ? filters.filterActivosByText(personalTableActivos.value) : []
})

watch(personalMapActivoIdsSignature, () => {
  ensureSelectedActivo()
})

/*
 * LAS ALERTAS PENDIENTES DE LA FLOTA.
 *
 * Alimentan tres cosas del mapa: el contador, la marca sobre el icono de
 * cada vehiculo y el filtro. El seguimiento se enciende al montar y se
 * apaga al salir -- con cuenta de interesados, asi que abrir la bandeja
 * al mismo tiempo no lo apaga.
 */
const { alertasPorEquipo } = useAlertas()
let dejarDeSeguirAlertas = null

/**
 * El clic en la marca lleva a LA BANDEJA FILTRADA POR ESE VEHICULO.
 *
 * La marca aparece sobre un vehiculo con algo PENDIENTE, y lo que sigue
 * es atenderlo. El itinerario --que muestra donde paso cada una-- queda
 * a un clic desde ahi, y contesta otra pregunta: que hizo este camion.
 */
const irALasAlertasDel = (activo) => {
  const equipo = String(activo?.dbId ?? activo?.id ?? "").replace(/^asset-/, "")
  const empresa = activeCompanyId.value

  if (!empresa) return

  router.push({
    path: `/app/${empresa}/alertas`,
    query: equipo ? { equipo } : {},
  })
}

/*
 * «VER RECORRIDO» DE LA BANDEJA (20-11-2026): llega como
 * `?ver=itinerario&equipo=<device_id>&fecha=YYYY-MM-DD&alerta=<id>` y abre
 * la solapa Itinerarios con ESE vehiculo, ESE dia y la alerta marcada. Se
 * espera a que la flota este cargada --el vehiculo tiene que estar en la
 * lista--, se atiende UNA vez y se saca de la direccion, asi «atras» y una
 * recarga no lo repiten.
 */
// Lo que la API acepta en ESTA empresa (`utils/auth/accionesPermitidas.js`).
const accionesDeFlota = useAccionesPermitidas(activeCompanyId)

let recorridoAtendido = ""
watch(
  [() => route.query, normalizedActivos],
  ([query, lista]) => {
    if (query?.ver !== "itinerario") return
    const equipo = String(query.equipo || "").replace(/^asset-/, "")
    const clave = `${equipo}|${query.fecha || ""}|${query.alerta || ""}`
    if (!equipo || recorridoAtendido === clave) return
    const activo = (lista || []).find((a) => idDeEquipo(a) === equipo)
    if (!activo) return
    recorridoAtendido = clave
    openActivoItinerary({ activo, fecha: String(query.fecha || ""), alertaId: String(query.alerta || "") })
    const { ver, equipo: _e, fecha, alerta, ...resto } = query
    void ver, _e, fecha, alerta
    router.replace({ query: resto })
  },
  { immediate: true },
)

/*
 * LA DIRECCION MANDA (11-12-2026): `?activoId=` selecciona ESE vehiculo
 * cuando la flota termina de cargar --el mapa se centra en el y la tabla
 * deja su fila a la vista--, y `?buscar=` deja la tabla filtrada por ese
 * texto, con el texto en su buscador. Es lo que abre la barra de busqueda
 * global. Se aplica UNA vez por pedido: despues manda la persona.
 */
let pedidoDeRutaAplicado = ""
watch(
  () => [getRouteSelectedActivoId(), String(route.query.buscar || ""), (personalMapActivos.value || []).length],
  async ([idRuta, buscar, cuantos]) => {
    const pedido = `${idRuta}|${buscar}`
    if ((!idRuta && !buscar) || !cuantos || pedidoDeRutaAplicado === pedido) return
    if (idRuta && !(personalMapActivos.value || []).some((a) => normalizeId(a.id) === idRuta)) return
    pedidoDeRutaAplicado = pedido
    if (buscar) {
      setSidebarSection("activos")
      filters.statusFilter.value = "all"
      setSidebarSearch(buscar)
    }
    if (idRuta) {
      if (normalizeId(selectedId.value) !== idRuta) selectedId.value = idRuta
      await refreshMapLayout(true)
    }
  },
  { immediate: true },
)

// «Ver todos los activos» (14-12-2026): sin filtro, sin busqueda, sin
// seleccion --tampoco la de la direccion-- y el mapa encuadrando a todos.
// Al crear o editar una geocerca se suelta el vehiculo (14-12-2026): se cierra
// su ficha, el mapa deja de seguirlo y la direccion deja de nombrarlo, asi no
// vuelve a elegirse solo.
const soltarVehiculoParaGeocerca = async () => {
  const { activoId, assetId, asset, ...resto } = route.query
  if (activoId || assetId || asset) router.replace({ query: resto })
  await selection.soltarActivo()
}

const verTodosLosActivos = async () => {
  filters.statusFilter.value = "all"
  setSidebarSearch("")
  if (selectedId.value) await selection.selectActivo(selectedId.value)
  const { activoId, assetId, asset, buscar, ...resto } = route.query
  if (activoId || assetId || asset || buscar) router.replace({ query: resto })
  await refreshMapLayout()
  // La busqueda se aplica con un respiro (180 ms): se encuadra despues.
  setTimeout(() => mapPanelRef.value?.encuadrarTodos?.(), 450)
}

onMounted(() => {
  preloadFleetModals()
  flushPendingMapTelemetryBatch()
  dejarDeSeguirAlertas = seguirAlertasDeFlota()
})

onBeforeUnmount(() => {
  dejarDeSeguirAlertas?.()
  dejarDeSeguirAlertas = null
  cleanupTelemetrySync()
  cleanupLayout()
})
</script>
