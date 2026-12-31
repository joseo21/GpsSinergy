<template>
  <section
    ref="panelRef"
    class="min-h-0 overflow-hidden bg-[#dbe3ee] shadow-sm"
    :class="
      isFullscreen
        ? 'fixed inset-0 z-[4200] h-screen w-screen rounded-none border-0'
        : 'relative h-full rounded-xl border border-[#d8dee8]'
    "
  >
    <div ref="mapRef" class="absolute inset-0"></div>

    <!--
      LAS VARIABLES CALCULADAS DEL VEHICULO ELEGIDO.

      Abajo a la DERECHA: arriba viven las herramientas flotantes y abajo
      a la izquierda los indicadores, y esto no puede taparlos. Con
      `pointer-events-none` en el envoltorio el mapa se sigue arrastrando
      por los huecos; la tarjeta misma vuelve a escuchar.

      `right-14` y no `right-3`: a ras del borde tapaba los botones de
      zoom de Leaflet, que viven en esa esquina. Se vio en la captura, no
      leyendo el CSS.

      Si el vehiculo no tiene ninguna variable activa, el componente no
      dibuja nada: hoy hay CERO definiciones, asi que el mapa queda
      exactamente como estaba.
    -->
    <div class="pointer-events-none absolute bottom-3 right-14 z-[530]">
      <AssetVariablesCard
        :seleccionado="selectedId"
        :titulo="nombreDelSeleccionado"
      />
    </div>

    <!--
      LOS CONTADORES MIDEN EL ALTO DEL MAPA, no el de la pantalla.

      La columna de seis mide 318 px, y arriba a la izquierda vive el
      boton del menu del mapa. En el telefono el mapa queda de ~300 px
      de alto y la columna le subia encima (visto en la captura del
      10-11-2026). Este envoltorio cubre el mapa y declara su tamaño
      como contenedor, asi `TopStatsBar` pasa a FILA cuando el mapa es
      bajo, sea por el telefono, por una ventana chata o por el panel.
    -->
    <div
      v-if="showKpis"
      class="pointer-events-none absolute inset-0 z-[520] [container:contadores-mapa/size]"
    >
      <TopStatsBar
        :vehiculos-con-alertas="alertasPorEquipo.size"
        :activos="mapStatsActivos"
        :active-filter="activeFilter"
        class="pointer-events-auto"
        @select-filter="handleSelectFilter"
      />
    </div>

    <MapFloatingTools
      :show-kpis="showKpis"
      :show-geofences="showGeofences"
      :draw-mode="drawMode"
      :can-save-polygon="canSavePolygon"
      :can-save-route="canSaveRoute"
      :draft-polygon-points="draftPolygonPoints"
      :draft-route-points="draftRoutePoints"
      :map-type="mapType"
      :map-type-options="mapTypeOptions"
      :is-fullscreen="isFullscreen"
      :can-view-geofences="canViewGeofences"
      :can-edit-geofences="canEditGeofences"
      :can-create-geofences="canCreateGeofences"
      :mostrar-alertas="mostrarAlertasEnMapa"
      :mostrar-patentes="mostrarPatentesEnMapa"
      @toggle-alertas="alternarAlertasEnMapa"
      @toggle-patentes="alternarPatentesEnMapa"
      @toggle-kpis="toggleKpis"
      @toggle-fullscreen="toggleFullscreen"
      @create-circle="handleCreateCircle"
      @create-polygon="handleCreatePolygon"
      @create-route="handleCreateRoute"
      @open-geofence-section="openGeofenceSection"
      @toggle-geofence-visibility="handleToggleGeofenceVisibility"
      @finish-polygon="finishPolygon"
      @finish-route="finishRoute"
      @undo-polygon-point="undoPolygonPoint"
      @undo-route-point="undoRoutePoint"
      @cancel="handleCancel"
      @change-map-type="handleChangeMapType"
      @abrir-activos-mapa="selectorDeActivosAbierto = true"
    />

    <ActivosEnElMapa
      v-if="selectorDeActivosAbierto"
      :activos="activosParaElegir"
      :eleccion="eleccionDelMapa"
      :error="errorDelMapa"
      @update:eleccion="$emit('update:eleccion-del-mapa', $event)"
      @cerrar="selectorDeActivosAbierto = false"
    />

    <div
      v-if="plannedRouteMapDraft"
      class="pointer-events-none absolute left-3 right-3 top-3 z-[540] flex justify-center"
    >
      <div
        class="pointer-events-auto flex max-w-[560px] flex-wrap items-center justify-between gap-2 rounded-xl border border-white/70 bg-white/95 px-3 py-2 text-[10px] shadow-xl backdrop-blur-md"
      >
        <div class="min-w-0">
          <p class="font-black uppercase tracking-[0.12em] text-slate-400">Editando ruta</p>
          <p class="mt-0.5 truncate font-black text-[#102372]">
            {{ plannedRouteMapDraft.routeName }}
          </p>
          <p
            class="mt-0.5 font-semibold"
            :class="plannedRouteMapNotice ? 'text-[#ff6600]' : 'text-slate-500'"
          >
            {{
              plannedRouteMapNotice ||
              "Click en una calle habilitada para agregar paradas. Arrastra los puntos para moverlos."
            }}
          </p>
        </div>

        <div class="flex flex-wrap gap-2">
          <button
            type="button"
            class="h-8 rounded-lg border border-[#d8dee8] bg-white px-3 text-[10px] font-black uppercase tracking-[0.08em] text-[#102372] transition hover:border-[#ff6600] hover:text-[#ff6600]"
            @click="togglePlannedRoutePanelHidden"
          >
            {{ isPlannedRoutePanelHidden ? "Mostrar panel" : "Ocultar panel" }}
          </button>

          <button
            type="button"
            class="h-8 rounded-lg bg-[#ff6600] px-3 text-[10px] font-black uppercase tracking-[0.08em] text-white transition hover:bg-[#e65c00]"
            @click="stopPlannedRouteMapEditing"
          >
            Terminar
          </button>
        </div>
      </div>
    </div>

    <GeofenceEditorPanel
      v-if="drawMode || editingDraft"
      :draw-mode="drawMode"
      :editing-draft="editingDraft"
      :helper-title="helperTitle"
      :helper-text="helperText"
      :draft-geofence-form="draftGeofenceForm"
      :geocercas-existentes="props.geofences || []"
      :geofence-groups="geofenceGroups"
      :draft-geofence-preview-name="draftGeofencePreviewName"
      :edit-add-point="editAddPoint"
      :editing-color="editingColor"
      :editing-preview-name="editingPreviewName"
      :can-remove-last-edit-point="canRemoveLastEditPoint"
      :error-de-edicion="errorDeEdicionGeocerca"
      :guardando="guardandoGeocerca"
      :puntos-del-borrador="drawMode === 'polygon' ? draftPolygonPoints : drawMode === 'route' ? draftRoutePoints : []"
      :centro-del-borrador="draftCircleCenter"
      :radio-del-borrador="draftCircleRadius"
      @radio-borrador="setDraftCircleRadius"
      @terminar-borrador="terminarBorrador"
      @deshacer-punto="drawMode === 'polygon' ? undoPolygonPoint() : undoRoutePoint()"
      @cancelar-borrador="handleCancel"
      @update-draft-field="handleDraftGeofenceField"
      @update-editing-meta="handleEditingGeofenceMeta"
      @update-edit-add-point="handleUpdateEditAddPoint"
      @remove-last-edit-point="removeLastEditPoint"
      @save-editing="handleSaveEditing"
      @cancel-editing="handleCancelEditing"
    />

    <RouteToGeofencePanel
      v-if="rutaAbierta"
      :activo="activoDeLaRuta"
      :geocercas="geocercasCercanas"
      :geocerca-elegida="geocercaDeLaRuta"
      :calculando="calculandoRuta"
      :error="errorDeLaRuta"
      :resumen="resumenDeLaRuta"
      @cerrar="cerrarRutaAGeocerca"
      @elegir="elegirGeocercaDeRuta"
      @centrar="centrarRuta"
      @resaltar="resaltarGeocerca"
    />

    <!--
      El MISMO componente que el panel de Activos. `contexto="mapa"` es lo
      unico distinto: agrega las acciones que solo tienen sentido con un mapa
      a la vista.
    -->
    <FleetContextMenu
      :is-open="deviceContextMenu.isOpen"
      :x="deviceContextMenu.x"
      :y="deviceContextMenu.y"
      :activo="deviceContextMenu.activo"
      :can-manage-assets="props.canManageAssets"
      :can-view-itineraries="props.canViewItineraries"
      :can-view-maintenance="props.canViewMaintenance"
      :can-view-geofences="props.canViewGeofences"
      :has-active-daily-summary="props.hasActiveDailySummary"
      contexto="mapa"
      @close="closeDeviceContextMenu"
      @action="manejarAccionDelMapa"
    />
  </section>
</template>

<script setup>
import {
  alternarAlertasEnMapa,
  alternarPatentesEnMapa,
  cargarPreferenciasDelMapa,
  mostrarAlertasEnMapa,
  mostrarPatentesEnMapa,
} from "../../../composables/activos/map/preferenciasDelMapa.js"
const SIN_ALERTAS = new Map()
cargarPreferenciasDelMapa()
import ActivosEnElMapa from "./ActivosEnElMapa.vue"
import { idDesnudo } from "../../../utils/ids.js"
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue"
import FleetContextMenu from "../fleet/FleetContextMenu.vue"
import RouteToGeofencePanel from "./RouteToGeofencePanel.vue"
import { useFleetDeviceContextMenu } from "../../../composables/activos/fleet/useFleetDeviceContextMenu.js"
import { useRouteToGeofence } from "../../../composables/activos/map/useRouteToGeofence.js"
import { crearDibujanteDeRuta } from "../../../composables/activos/map/routeToGeofenceLayer.js"
import "leaflet/dist/leaflet.css"
import "../../../assets/styles/activos-map.css"
import { normalizeMapViewState } from "../../../utils/activos/mapViewStateUtils.js"
import { posicionDeActivo } from "../../../utils/activos/posicionDeActivo.js"

import AssetVariablesCard from "./AssetVariablesCard.vue"
import MapFloatingTools from "./MapFloatingTools.vue"
import TopStatsBar from "./TopStatsBar.vue"
import GeofenceEditorPanel from "../geocercas/GeofenceEditorPanel.vue"
import { useActivosMap } from "../../../composables/activos/map/useActivosMap.js"
import {
  useMapPanelGeofenceActions,
  useMapPanelGeofenceState,
} from "../../../composables/activos/map/useMapPanelGeofences.js"
import { useMapPanelFullscreen } from "../../../composables/activos/map/useMapPanelFullscreen.js"
import { normalizeId } from "../../../utils/idUtils.js"
import { usePlannedRouteMapEditor } from "../../../composables/activos/routes/usePlannedRouteMapEditor.js"

const props = defineProps({
  // Que activos se ven en el mapa (28-12-2026): la lista entera para elegir,
  // la eleccion de la persona y el error si no se pudo guardar.
  activosParaElegir: { type: Array, default: () => [] },
  eleccionDelMapa: { type: Object, default: () => ({ modo: "ocultos", ids: [] }) },
  errorDelMapa: { type: String, default: "" },
  // Los permisos que filtran las acciones del menu contextual del mapa. Van
  // escritos aca y no en una constante: `defineProps` se iza fuera de
  // `setup()` y no puede referenciar variables locales.
  canManageAssets: { type: Boolean, default: false },
  canViewItineraries: { type: Boolean, default: false },
  canViewMaintenance: { type: Boolean, default: false },
  hasActiveDailySummary: { type: Boolean, default: false },
  activos: {
    type: Array,
    default: () => [],
  },
  allActivos: {
    type: Array,
    default: () => [],
  },
  selectedId: {
    type: [Number, String],
    default: null,
  },
  selectedGeofenceId: {
    type: [Number, String],
    default: null,
  },
  activeFilter: {
    type: String,
    default: "all",
  },
  geofences: {
    type: Array,
    default: () => [],
  },
  geofenceGroups: {
    type: Array,
    default: () => [],
  },
  itineraryRoute: {
    type: Object,
    default: null,
  },
  selectedItineraryPoint: {
    type: Object,
    default: null,
  },
  // Las alertas del período del itinerario, ya filtradas por el panel.
  itineraryAlertas: {
    type: Array,
    default: () => [],
  },
  /*
   * LOS VEHICULOS CON ALERTAS PENDIENTES, como Map de id -> {pendientes,
   * nivel}. Un Map y no un array: la capa de marcas lo consulta una vez
   * por vehiculo en cada tanda de telemetria, y a 2.049 equipos un
   * `find` por vehiculo son cuatro millones de comparaciones por tanda.
   */
  alertasPorEquipo: {
    type: Map,
    default: () => new Map(),
  },
  itineraryAlertaElegidaId: {
    type: String,
    default: "",
  },
  telemetryBatch: {
    type: Array,
    default: () => [],
  },
  appSidebarOpen: {
    type: Boolean,
    default: false,
  },
  backgroundPaused: {
    type: Boolean,
    default: false,
  },
  canViewGeofences: {
    type: Boolean,
    default: false,
  },
  canEditGeofences: {
    type: Boolean,
    default: false,
  },
  canCreateGeofences: {
    type: Boolean,
    default: false,
  },
  useGeofenceLocationAddress: {
    type: Boolean,
    default: true,
  },
})

const emit = defineEmits([
  "update:eleccion-del-mapa",
  "select",
  "select-filter",
  "ir-a-alertas",
  "geofence-created",
  "geofence-updated",
  "geofence-deleted",
  "clear-geofence-selection",
  "open-geofence-section",
  // Se entro a crear o editar una geocerca: la vista suelta el vehiculo.
  "geocerca-en-edicion",
  "map-view-change",
  "alcance-change",
  // El menu contextual del mapa emite la MISMA accion que la fila del panel
  // de Activos, para que ActivosView la maneje con el mismo handler.
  "device-action",
])

/*
 * El menu contextual del vehiculo en el mapa.
 *
 * Es el MISMO componente y el MISMO composable que usa la fila del panel de
 * Activos: lo unico que cambia es `contexto="mapa"`, que agrega las acciones
 * que solo tienen sentido con un mapa a la vista. La lista comun vive en
 * `utils/activos/fleetContextMenuActions.js` y hay una prueba que falla si
 * las dos dejan de coincidir.
 */
const puedeAbrirMenuDelMapa = computed(() => {
  return (
    props.canManageAssets ||
    props.canViewItineraries ||
    props.canViewMaintenance ||
    props.canViewGeofences
  )
})

const {
  deviceContextMenu,
  closeDeviceContextMenu,
  handleTableContextMenu: abrirMenuDelMapa,
  handleDeviceAction: manejarAccionDelMapa,
} = useFleetDeviceContextMenu({
  canOpenDeviceContextMenu: () => puedeAbrirMenuDelMapa.value,
  onDeviceAction: (payload) => {
    /*
     * "Como llegar" se atiende ACA y no sube: la ruta se dibuja sobre este
     * mapa, asi que la vista de arriba no tiene nada que hacer con ella. Todo
     * lo demas sigue subiendo igual, para que el panel de Activos y el mapa
     * hagan lo mismo con las acciones comunes.
     */
    if (payload?.action === "route-to-geofence") {
      abrirRutaAGeocerca(payload.activo)
      return
    }

    emit("device-action", payload)
  },
})

const panelRef = ref(null)
const mapRef = ref(null)
const showKpis = ref(true)
const selectorDeActivosAbierto = ref(false)
const mapType = ref("standard")
const {
  plannedRouteMapDraft,
  isPlannedRoutePanelHidden,
  plannedRouteMapNotice,
  stopPlannedRouteMapEditing,
  togglePlannedRoutePanelHidden,
} = usePlannedRouteMapEditor()

let pendingSidebarBatch = null
let skipNextSelectedGeofenceFocusId = null

const { isFullscreen, toggleFullscreen } = useMapPanelFullscreen(panelRef)

const geofencePanel = useMapPanelGeofenceState({ props, emit })

const {
  showGeofences,
  draftGeofenceForm,
  visibleGeofences,
  draftGeofencePreviewName,
  draftGeofenceOptions,
  handleDraftGeofenceField,
} = geofencePanel

const mapTypeOptions = [
  {
    value: "standard",
    label: "Estándar",
    icon: "mapa",
  },
  {
    value: "satellite",
    label: "Satelital",
    icon: "satelital",
  },
  {
    value: "light",
    label: "Claro",
    icon: "claro",
  },
  {
    value: "voyager",
    label: "Urbano",
    icon: "urbano",
  },
  {
    value: "hot",
    label: "Simple",
    icon: "simple",
  },
]

const openGeofenceSection = async () => {
  if (isFullscreen.value) {
    await toggleFullscreen()
  }

  emit("open-geofence-section")
}

/*
 * EL NOMBRE DEL VEHICULO ELEGIDO, para la cabecera de la tarjeta de
 * variables. Sale de la lista que el mapa YA tiene en memoria: pedirselo
 * al servidor seria una consulta por clic para un dato que esta a mano.
 */
const nombreDelSeleccionado = computed(() => {
  const id = props.selectedId
  if (id === null || id === undefined) return "Variables calculadas"
  const pelado = idDesnudo(id)
  const a = (props.allActivos || []).concat(props.activos || []).find(
    (x) => idDesnudo(x?.id) === pelado)
  return a?.name || a?.nombre || a?.patente || "Variables calculadas"
})

const mapStatsActivos = computed(() => {
  return props.allActivos.length ? props.allActivos : props.activos
})

const mapProps = {
  get activos() {
    return props.activos
  },
  get selectedId() {
    return props.selectedId
  },
  get geofences() {
    return visibleGeofences.value
  },
  get itineraryRoute() {
    return props.itineraryRoute
  },
  get selectedItineraryPoint() {
    return props.selectedItineraryPoint
  },
  get itineraryAlertas() {
    return props.itineraryAlertas
  },
  // Con «Alertas» apagado en el mapa (preferencia de la persona), sin marcas.
  get alertasPorEquipo() {
    return mostrarAlertasEnMapa.value ? props.alertasPorEquipo : SIN_ALERTAS
  },
  get itineraryAlertaElegidaId() {
    return props.itineraryAlertaElegidaId
  },
  get mapType() {
    return mapType.value
  },
  get backgroundPaused() {
    return props.backgroundPaused
  },
  get draftGeofenceOptions() {
    return draftGeofenceOptions.value
  },
  get canEditGeofences() {
    return props.canEditGeofences
  },
  get useGeofenceLocationAddress() {
    return props.useGeofenceLocationAddress
  },
}

const {
  drawMode,
  draftPolygonPoints,
  draftRoutePoints,
  editingDraft,
  editAddPoint,
  errorDeEdicionGeocerca,
  guardandoGeocerca,
  canSavePolygon,
  canSaveRoute,
  helperTitle,
  helperText,

  startCircleDraw,
  startPolygonDraw,
  startRouteDraw,

  finishPolygon,
  finishRoute,
  finishCircleDraft,
  setDraftCircleRadius,
  redrawDraft,
  draftCircleCenter,
  draftCircleRadius,

  undoPolygonPoint,
  undoRoutePoint,
  cancelAll,

  startEditGeofence,
  focusGeofence,
  saveEditing,
  stopEditing,
  removeLastEditPoint,
  deleteGeofence,
  updateEditingGeofenceMeta,

  applyActivoTelemetryBatch,
  leafletMap,
  showMovementTrails,
  toggleMovementTrails,
} = useActivosMap({
  props: mapProps,
  /*
   * El `context-menu` del marcador se atiende ACA y no se reenvia hacia
   * arriba: el menu se dibuja sobre el mapa, asi que quien lo abre tiene que
   * ser este componente. Todo lo demas sigue subiendo igual.
   */
  emit: (nombre, ...args) => {
    if (nombre === "context-menu") {
      abrirMenuDelMapa(args[0] || {})
      return
    }

    emit(nombre, ...args)
  },
  mapRef,
})

/*
 * Va DESPUES de `useActivosMap` porque necesita `leafletMap`, que sale de
 * ahi. El `onDeviceAction` de mas arriba lo nombra: eso corre cuando alguien
 * hace clic en el menu, mucho despues de que el setup termino.
 *
 * Las geocercas se leen con una funcion y no se pasan una vez: la lista llega
 * por props y cambia mientras el panel esta abierto.
 */
const {
  abierto: rutaAbierta,
  activo: activoDeLaRuta,
  geocercaElegida: geocercaDeLaRuta,
  geocercasCercanas,
  calculando: calculandoRuta,
  error: errorDeLaRuta,
  resumen: resumenDeLaRuta,
  abrir: abrirRutaAGeocerca,
  cerrar: cerrarRutaAGeocerca,
  elegirGeocerca: elegirGeocercaDeRuta,
  centrarRuta,
  resaltarGeocerca,
} = useRouteToGeofence({
  dibujante: crearDibujanteDeRuta(leafletMap),
  getGeofences: () => props.geofences || [],
})

// La vista previa de una geocerca nueva sigue al color y al relleno.
watch(() => [draftGeofenceOptions.value.color, draftGeofenceOptions.value.opacity], () => redrawDraft?.())

// «Guardar geocerca» del panel de una geocerca nueva (30-12-2026, 547d2092).
const terminarBorrador = () => {
  if (drawMode.value === "polygon") finishPolygon()
  else if (drawMode.value === "route") finishRoute()
  else if (drawMode.value === "circle") finishCircleDraft()
}

const mapController = {
  drawMode,
  editingDraft,
  editAddPoint,
  errorDeEdicionGeocerca,
  startCircleDraw,
  startPolygonDraw,
  startRouteDraw,
  cancelAll,
  startEditGeofence,
  focusGeofence,
  saveEditing,
  stopEditing,
  deleteGeofence,
  updateEditingGeofenceMeta,
}

const {
  editingColor,
  editingPreviewName,
  canRemoveLastEditPoint,
  handleEditingGeofenceMeta,
  handleUpdateEditAddPoint,
  handleToggleGeofenceVisibility,
  handleCreateCircle,
  handleCreatePolygon,
  handleCreateRoute,
  selectGeofenceToEdit,
  handleExternalGeofenceSelection,
  handleSaveEditing,
  handleCancelEditing,
  handleCancel,
} = useMapPanelGeofenceActions({
  props,
  state: geofencePanel,
  mapController,
  alEmpezar: () => emit("geocerca-en-edicion"),
})

const handleSelectFilter = (filter) => {
  emit("select-filter", filter)
}

const toggleKpis = () => {
  showKpis.value = !showKpis.value
}

const handleChangeMapType = (type) => {
  const exists = mapTypeOptions.some((option) => option.value === type)

  if (!exists) return

  mapType.value = type
}

const handleTelemetryBatch = (batch = []) => {
  if (!Array.isArray(batch) || !batch.length) return []

  return applyActivoTelemetryBatch(batch)
}

const shouldQueueMapTelemetry = () => {
  return props.appSidebarOpen || props.backgroundPaused
}

const flushPendingTelemetryBatch = () => {
  if (shouldQueueMapTelemetry() || !pendingSidebarBatch) return

  handleTelemetryBatch(pendingSidebarBatch)
  pendingSidebarBatch = null
}

const applyTelemetryBatchFromOutside = (batch = []) => {
  if (shouldQueueMapTelemetry()) {
    pendingSidebarBatch = batch
    return []
  }

  return handleTelemetryBatch(batch)
}

const focusGeofenceSelection = (geofenceSelection) => {
  handleExternalGeofenceSelection(geofenceSelection)
}

const editGeofenceSelection = (geofenceSelection) => {
  const geofenceId =
    geofenceSelection && typeof geofenceSelection === "object"
      ? geofenceSelection.id
      : geofenceSelection

  if (!geofenceId) return

  skipNextSelectedGeofenceFocusId = normalizeId(geofenceId)
  selectGeofenceToEdit(geofenceId)
}

watch(
  () => props.telemetryBatch,
  (batch) => {
    applyTelemetryBatchFromOutside(batch)
  },
  {
    deep: false,
  },
)

watch(
  () => props.appSidebarOpen,
  () => {
    flushPendingTelemetryBatch()
  },
)

watch(
  () => props.backgroundPaused,
  () => {
    flushPendingTelemetryBatch()
  },
)

watch(
  () => props.selectedGeofenceId,
  (geofenceId) => {
    if (
      geofenceId &&
      skipNextSelectedGeofenceFocusId &&
      normalizeId(geofenceId) === skipNextSelectedGeofenceFocusId
    ) {
      skipNextSelectedGeofenceFocusId = null
      return
    }

    skipNextSelectedGeofenceFocusId = null
    handleExternalGeofenceSelection(geofenceId)
  },
)

onMounted(() => {
  if (!props.selectedGeofenceId) return

  window.setTimeout(() => {
    handleExternalGeofenceSelection(props.selectedGeofenceId)
  }, 0)
})

/**
 * El encuadre del mapa, para el espacio de trabajo.
 *
 * Lo lee de Leaflet en el momento y no de una copia: el mapa se mueve
 * por inercia, por un "centrar en el activo" o por el propio usuario, y
 * mantener un espejo al dia seria mantener dos verdades.
 */
const getMapViewState = () => {
  const mapa = leafletMap.value
  const centro = mapa?.getCenter?.()

  return normalizeMapViewState({
    mapType: mapType.value,
    center: centro ? { lat: centro.lat, lng: centro.lng } : null,
    zoom: mapa?.getZoom?.() ?? null,
    showGeofences: showGeofences.value,
    showKpis: showKpis.value,
    showMovementTrails: showMovementTrails.value,
  })
}

const applyMapViewState = (estado) => {
  const deseado = normalizeMapViewState(estado)

  handleChangeMapType(deseado.mapType)
  showKpis.value = deseado.showKpis

  if (showGeofences.value !== deseado.showGeofences) handleToggleGeofenceVisibility()
  if (showMovementTrails.value !== deseado.showMovementTrails) toggleMovementTrails()

  const mapa = leafletMap.value

  // Sin centro guardado no se toca el encuadre: mejor dejar donde esta
  // que saltar a un default que nadie eligio.
  if (mapa && deseado.center && deseado.zoom !== null) {
    mapa.setView([deseado.center.lat, deseado.center.lng], deseado.zoom, { animate: false })
  }
}

/*
 * Avisar afuera cuando cambia el encuadre. Va con retardo porque
 * arrastrar el mapa dispara `move` decenas de veces por segundo y cada
 * una encenderia el boton Guardar.
 */
let avisoPendiente = null

/*
 * El rectangulo que se esta mirando, para que el servidor mande solo eso
 * por el WebSocket. Va aparte de `map-view-change` a proposito: ese estado
 * se GUARDA en el espacio de trabajo y son centro, zoom y capa; el
 * rectangulo no se guarda, se usa y se descarta.
 */
const getAlcanceVisible = () => {
  const limites = leafletMap.value?.getBounds?.()

  if (!limites) return null

  return {
    norte: limites.getNorth(),
    sur: limites.getSouth(),
    este: limites.getEast(),
    oeste: limites.getWest(),
  }
}

const avisarCambioDeVista = () => {
  window.clearTimeout(avisoPendiente)
  avisoPendiente = window.setTimeout(() => {
    emit("map-view-change", getMapViewState())

    const alcance = getAlcanceVisible()

    if (alcance) emit("alcance-change", alcance)
  }, 400)
}

watch(
  leafletMap,
  (mapa, anterior) => {
    anterior?.off?.("moveend", avisarCambioDeVista)
    anterior?.off?.("zoomend", avisarCambioDeVista)

    if (!mapa) return

    mapa.on("moveend", avisarCambioDeVista)
    mapa.on("zoomend", avisarCambioDeVista)
    avisarCambioDeVista()
  },
  { immediate: true },
)

watch([mapType, showGeofences, showKpis, showMovementTrails], avisarCambioDeVista)

onBeforeUnmount(() => {
  window.clearTimeout(avisoPendiente)
  leafletMap.value?.off?.("moveend", avisarCambioDeVista)
  leafletMap.value?.off?.("zoomend", avisarCambioDeVista)
})

/*
 * «VER TODOS LOS ACTIVOS» (14-12-2026): el mapa encuadra a todos los que
 * tienen posicion. Los que nunca reportaron no tienen donde ir.
 */
const encuadrarTodos = () => {
  const mapa = leafletMap.value
  if (!mapa) return
  const puntos = (props.activos || []).map(posicionDeActivo).filter(Boolean)
  if (!puntos.length) return
  mapa.invalidateSize({ pan: false })
  mapa.fitBounds(puntos, { padding: [30, 30], maxZoom: 14 })
}

defineExpose({
  abrirRutaAGeocerca,
  applyTelemetryBatch: applyTelemetryBatchFromOutside,
  encuadrarTodos,
  editGeofenceSelection,
  focusGeofenceSelection,
  getMapViewState,
  applyMapViewState,
})
</script>
