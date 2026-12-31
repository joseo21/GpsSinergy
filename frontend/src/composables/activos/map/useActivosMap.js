import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue"
import L from "leaflet"

import { posicionDeActivo } from "../../../utils/activos/posicionDeActivo.js"
import { normalizeId } from "../../../utils/idUtils.js"

import { createGeofenceMapController } from "./geofences/useMapGeofences.js"
import { createItineraryMapController } from "./useMapItinerary.js"
import { createMovementTrailController } from "./useMapMovementTrails.js"
import { createAssetAlertBadges } from "./assetAlertBadges.js"
import { createAssetMarkerController } from "./useMapAssetMarkers.js"
import { versionDeIconos } from "./assetMarkers/iconosPintados.js"
import { abrirGlobo, cerrarGlobo, globoCerrado } from "./globoDelMapa.js"
import { crearCapaDeEtiquetas } from "./capaDeEtiquetas.js"
import { etiquetasDelMapa } from "./preferenciasDelMapa.js"
import { createPlannedRouteMapEditorController } from "./useMapPlannedRouteEditor.js"
import { usePlannedRouteMapEditor } from "../routes/usePlannedRouteMapEditor.js"

import {
  buildGeofencesSignature,
  buildItineraryAlertasSignature,
  buildItineraryRouteSignature,
  buildSelectedItineraryPointSignature,
} from "./mapSignatures.js"
import { normalizeSignatureValue } from "../../../utils/mapSignatureUtils.js"

const MAP_TILE_LAYERS = {
  standard: {
    url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    options: {
      maxZoom: 19,
      attribution: "&copy; OpenStreetMap",
    },
  },
  satellite: {
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    options: {
      maxZoom: 19,
      attribution: "Tiles &copy; Esri",
    },
  },
  /*
   * Estas dos estaban en CartoDB y quedaron inservibles: sus rastertiles
   * dejaron de servirse sin clave y devuelven 200 con un PNG que tiene
   * "API KEY REQUIRED" estampado en diagonal. Como la respuesta es 200 y
   * la imagen existe, nada fallaba: el cartel se dibujaba sobre el mapa.
   *
   * Se pasan a dos estilos de OpenStreetMap que no piden clave.
   */
  light: {
    url: "https://{s}.tile.openstreetmap.de/{z}/{x}/{y}.png",
    options: {
      maxZoom: 19,
      attribution: "&copy; OpenStreetMap",
    },
  },
  voyager: {
    url: "https://{s}.tile.openstreetmap.fr/osmfr/{z}/{x}/{y}.png",
    options: {
      maxZoom: 19,
      attribution: "&copy; OpenStreetMap France",
    },
  },
  hot: {
    url: "https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png",
    options: {
      maxZoom: 19,
      attribution: "&copy; OpenStreetMap contributors, Tiles style by HOT",
    },
  },
}

const requestMapWorkFrame = (callback) => {
  if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
    return window.requestAnimationFrame(callback)
  }

  return setTimeout(callback, 16)
}

const cancelMapWorkFrame = (frameId) => {
  if (frameId === null || frameId === undefined) return

  if (typeof window !== "undefined" && typeof window.cancelAnimationFrame === "function") {
    window.cancelAnimationFrame(frameId)
    return
  }

  clearTimeout(frameId)
}

const buildItineraryFitKey = (route) => {
  if (!route) return ""

  const sourceRoutes = Array.isArray(route.routes) && route.routes.length ? route.routes : [route]
  const routeIds = sourceRoutes
    .map((item) => {
      return item.asset?.id || item.asset?.activoId || item.id || ""
    })
    .join("|")

  return [route.queryKey, route.id, route.asset?.id, route.asset?.activoId, routeIds]
    .map((value) => String(value ?? ""))
    .join(":")
}

const getItineraryRouteAssetIds = (route) => {
  if (!route) return []

  const routeItems = Array.isArray(route.routes) ? route.routes : []
  const routeAssets = Array.isArray(route.assets) ? route.assets : []
  const assetIds = new Set()

  const addAssetId = (assetId) => {
    const normalizedAssetId = normalizeId(assetId)

    if (normalizedAssetId) {
      assetIds.add(normalizedAssetId)
    }
  }

  addAssetId(route.asset?.id)
  addAssetId(route.asset?.activoId)

  routeAssets.forEach((asset) => {
    addAssetId(asset?.id)
    addAssetId(asset?.activoId)
  })

  routeItems.forEach((item) => {
    addAssetId(item.asset?.id)
    addAssetId(item.asset?.activoId)
    addAssetId(item.id)
  })

  if (assetIds.size) {
    return Array.from(assetIds)
  }

  if (Array.isArray(route.rows)) {
    route.rows.forEach((row) => {
      addAssetId(row.assetId)
      addAssetId(row.asset?.id)
      addAssetId(row.asset?.activoId)
    })
  }

  return Array.from(assetIds)
}

export function useActivosMap({ props, emit, mapRef }) {
  const drawMode = ref(null)
  const draftPolygonPoints = ref([])
  const draftRoutePoints = ref([])
  const draftCircleCenter = ref(null)
  // EL RADIO DE UN CIRCULO NUEVO (30-12-2026, 547d2092): sigue al mouse hasta
  // que se escribe en el panel; desde ahi queda fijo.
  const draftCircleRadius = ref(0)
  const draftCircleRadiusFixed = ref(false)
  const editingDraft = ref(null)
  // Lo que la API respondio al guardar la edicion (tanda 5): el panel sigue
  // abierto y lo muestra junto al campo.
  const errorDeEdicionGeocerca = ref(null)
  const guardandoGeocerca = ref(false)
  const editAddPoint = ref(false)
  const leafletMap = ref(null)
  const { isEditingPlannedRouteOnMap } = usePlannedRouteMapEditor()

  let map = null
  let currentTileLayer = null
  let itineraryRenderer = null
  let lastItineraryFitKey = ""
  let needsTileLayerRefresh = false
  let markerSyncFrame = null
  let markerRefreshFrame = null
  let pendingMarkerSyncOptions = null

  const layers = {
    markerLayer: null,
    movementTrailLayer: null,
    geofenceLayer: null,
    itineraryLayer: null,
    // Las marcas de alertas pendientes sobre los vehiculos. Capa propia:
    // ver el comentario de `assetAlertBadges.js`.
    alertBadgeLayer: null,
    etiquetasLayer: null,
    draftLayer: null,
    editLayer: null,
    plannedRouteEditLayer: null,
  }

  const activosMarkerMetadataSignature = computed(() => {
    const geofenceAddressMode = normalizeSignatureValue(props.useGeofenceLocationAddress !== false)
    const assetSignature = (props.activos || [])
      .map((activo) => {
        return [
          normalizeId(activo?.id),
          activo?.vehiculo,
          activo?.patente,
          activo?.patent,
          activo?.name,
          activo?.nombrePantalla,
          activo?.displayName,
          activo?.deviceId,
          activo?.imei,
          activo?.trackerModelLabel,
          activo?.trackerManufacturer,
          activo?.protocol,
          activo?.sucursalId,
          activo?.driver,
          activo?.assetType,
          activo?.tipoActivo,
          activo?.mapIcon,
          activo?.markerIcon,
          activo?.iconType,
        ]
          .map(normalizeSignatureValue)
          .join(":")
      })
      .join("|")

    return [geofenceAddressMode, assetSignature].join("|")
  })

  /*
   * LAS MARCAS DE ALERTAS. Se crean con `layers` --que se llena al armar
   * el mapa-- y no necesitan el mapa todavia: `dibujar` se llama recien
   * en la primera sincronizacion de marcadores.
   */
  const alertBadges = createAssetAlertBadges({
    layers,
    alIrAAlertas: (activo) => emit("ir-a-alertas", activo),
  })

  const redibujarMarcasDeAlertas = () => {
    if (!layers.alertBadgeLayer) return

    alertBadges.dibujar(props.activos, props.alertasPorEquipo)
    redibujarEtiquetas()
  }

  // LAS ETIQUETAS van despues de los marcadores y de las marcas: las esquivan.
  let capaDeEtiquetas = null
  const redibujarEtiquetas = () => capaDeEtiquetas?.dibujar()

  const getActivoLatLng = posicionDeActivo

  const focusedRouteActivoIds = computed(() => {
    if (!isEditingPlannedRouteOnMap.value) return []

    const itineraryAssetIds = getItineraryRouteAssetIds(props.itineraryRoute)

    if (itineraryAssetIds.length) return itineraryAssetIds
    if (props.selectedId) return [props.selectedId]

    return []
  })

  const focusedRouteActivoSignature = computed(() => {
    return focusedRouteActivoIds.value.map(normalizeId).sort().join("|")
  })

  const getSafeMapType = () => {
    return MAP_TILE_LAYERS[props.mapType] ? props.mapType : "standard"
  }

  const isBackgroundPaused = () => {
    return Boolean(props.backgroundPaused)
  }

  const setMapInteractionPaused = (paused) => {
    if (!map) return

    const method = paused ? "disable" : "enable"
    const handlers = [
      map.dragging,
      map.touchZoom,
      map.doubleClickZoom,
      map.scrollWheelZoom,
      map.boxZoom,
      map.keyboard,
      map.tap,
    ]

    handlers.forEach((handler) => {
      handler?.[method]?.()
    })
  }

  const refreshMapAfterBackgroundPause = () => {
    if (!map || isBackgroundPaused()) return

    if (needsTileLayerRefresh) {
      applyTileLayer()
      needsTileLayerRefresh = false
    }

    map.invalidateSize({
      pan: false,
    })

    assetMarkers.syncActivoMarkers(props.activos, {
      fit: false,
      trackTrail: false,
    })
    movementTrails.redrawAllMovementTrails()
    geofenceMap.syncAndRenderGeofences()

    const nextItineraryFitKey = buildItineraryFitKey(props.itineraryRoute)

    lastItineraryFitKey = nextItineraryFitKey
    itineraryMap.renderItineraryRoute({
      fit: false,
    })
    itineraryMap.renderSelectedItineraryPoint()
  }

  const createTileLayer = () => {
    const selectedMapType = getSafeMapType()
    const tileConfig = MAP_TILE_LAYERS[selectedMapType]

    return L.tileLayer(tileConfig.url, {
      ...tileConfig.options,
      updateWhenIdle: true,
      updateWhenZooming: false,
      keepBuffer: 4,
    })
  }

  const applyTileLayer = () => {
    if (!map) return

    if (currentTileLayer) {
      map.removeLayer(currentTileLayer)
      currentTileLayer = null
    }

    currentTileLayer = createTileLayer()
    currentTileLayer.addTo(map)
    currentTileLayer.bringToBack()

    map.invalidateSize()
  }

  const handleResize = () => {
    if (!map) return

    map.invalidateSize()
  }

  /*
   * EL MAPA SIGUE A SU CAJA, NO SOLO A LA VENTANA (17-12-2026). Ocultar la
   * barra compacta, arrastrar el panel de Flota o una transición de CSS
   * cambian el tamaño del mapa SIN un `resize` de la ventana, y Leaflet seguía
   * con el tamaño viejo: la vista se corría (medido: el vehículo pasaba de 36
   * a 74 px del centro al ocultar la barra) y lo nuevo quedaba sin teselas.
   * Un `ResizeObserver` sobre el contenedor avisa en el cuadro siguiente,
   * conservando el CENTRO (`pan: true`), que es «no perder la vista».
   */
  let observadorDeTamano = null
  let cuadroPendiente = 0
  const seguirElTamano = () => {
    if (!map || typeof ResizeObserver === "undefined") return
    observadorDeTamano = new ResizeObserver(() => {
      if (cuadroPendiente) return
      cuadroPendiente = requestAnimationFrame(() => {
        cuadroPendiente = 0
        if (!map || isBackgroundPaused()) return
        map.invalidateSize({ pan: true, animate: false, debounceMoveend: true })
      })
    })
    observadorDeTamano.observe(map.getContainer())
  }

  const setLayerGroupVisibility = (layer, visible) => {
    if (!layer?.eachLayer) return

    layer.eachLayer((childLayer) => {
      const element = childLayer.getElement?.()

      if (element) {
        element.classList.toggle("sinergy-map-layer-hidden", !visible)
      }

      setLayerGroupVisibility(childLayer, visible)
    })
  }

  const movementTrails = createMovementTrailController({
    L,
    getMap: () => map,
    getMapType: () => props.mapType,
    layers,
    getActivoLatLng,
    normalizeId,
    getSelectedActivoId: () => props.selectedId,
    getFocusedActivoIds: () => focusedRouteActivoIds.value,
  })

  const assetMarkers = createAssetMarkerController({
    L,
    props,
    emit,
    getMap: () => map,
    layers,
    getActivoLatLng,
    normalizeId,
    movementTrails,
    drawMode,
    editingDraft,
    getFocusedActivoIds: () => focusedRouteActivoIds.value,
  })

  const geofenceMap = createGeofenceMapController({
    props,
    emit,
    getMap: () => map,
    layers,
    state: {
      drawMode,
      draftPolygonPoints,
      draftRoutePoints,
      draftCircleCenter,
      draftCircleRadius,
      draftCircleRadiusFixed,
      editingDraft,
      editAddPoint,
      errorDeEdicionGeocerca,
      guardandoGeocerca,
    },
  })

  const itineraryMap = createItineraryMapController({
    props,
    getMap: () => map,
    getRenderer: () => itineraryRenderer,
    layers,
  })

  const plannedRouteMapEditor = createPlannedRouteMapEditorController({
    L,
    getMap: () => map,
    layers,
  })

  const cancelScheduledMarkerRefresh = () => {
    if (markerRefreshFrame === null || markerRefreshFrame === undefined) return

    cancelMapWorkFrame(markerRefreshFrame)
    markerRefreshFrame = null
  }

  const cancelScheduledMarkerSync = () => {
    if (markerSyncFrame === null || markerSyncFrame === undefined) return

    cancelMapWorkFrame(markerSyncFrame)
    markerSyncFrame = null
    pendingMarkerSyncOptions = null
  }

  const scheduleActivoMarkerSync = ({ fit = false, trackTrail = false } = {}) => {
    if (isBackgroundPaused()) return

    cancelScheduledMarkerRefresh()

    pendingMarkerSyncOptions = {
      fit: Boolean(pendingMarkerSyncOptions?.fit || fit),
      trackTrail: Boolean(pendingMarkerSyncOptions?.trackTrail || trackTrail),
    }

    if (markerSyncFrame !== null && markerSyncFrame !== undefined) return

    markerSyncFrame = requestMapWorkFrame(() => {
      markerSyncFrame = null

      const syncOptions = pendingMarkerSyncOptions || {
        fit: false,
        trackTrail: false,
      }

      pendingMarkerSyncOptions = null

      if (isBackgroundPaused()) return

      assetMarkers.syncActivoMarkers(props.activos, syncOptions)
      // LAS MARCAS VAN CON LOS MARCADORES, en la misma tanda: si se
      // dibujaran aparte, al moverse un vehiculo la marca se quedaria un
      // cuadro atras y se veria despegada del icono.
      redibujarMarcasDeAlertas()
    })
  }

  const scheduleActivoMarkerRefresh = () => {
    if (isBackgroundPaused()) return
    if (markerSyncFrame !== null && markerSyncFrame !== undefined) return
    if (markerRefreshFrame !== null && markerRefreshFrame !== undefined) return

    markerRefreshFrame = requestMapWorkFrame(() => {
      markerRefreshFrame = null

      if (isBackgroundPaused()) return

      assetMarkers.refreshActivoMarkers()
    })
  }

  const handleMapZoomEnd = () => {
    if (isBackgroundPaused()) return

    scheduleActivoMarkerRefresh()
    itineraryMap.renderItineraryRoute()
    requestAnimationFrame(redibujarEtiquetas)
  }

  const handleMapMoveEnd = () => {
    if (isBackgroundPaused()) return

    setLayerGroupVisibility(layers.movementTrailLayer, true)
    setLayerGroupVisibility(layers.itineraryLayer, true)

    scheduleActivoMarkerRefresh()
    itineraryMap.renderItineraryRoute()
    requestAnimationFrame(redibujarEtiquetas)
  }

  const handleMapMoveStart = () => {
    if (isBackgroundPaused()) return

    setLayerGroupVisibility(layers.movementTrailLayer, false)
    setLayerGroupVisibility(layers.itineraryLayer, false)
  }

  onMounted(async () => {
    await nextTick()

    itineraryMap.ensureItineraryMapStyles()

    map = L.map(mapRef.value, {
      zoomControl: false,
      attributionControl: false,
      preferCanvas: true,
      inertia: true,
      inertiaDeceleration: 2600,
      inertiaMaxSpeed: 1600,
      easeLinearity: 0.22,
      zoomAnimation: true,
      fadeAnimation: true,
      markerZoomAnimation: false,
    }).setView([-33.4489, -70.6693], 13)

    leafletMap.value = map

    itineraryRenderer = L.svg({
      padding: 0.5,
    })

    L.control
      .zoom({
        position: "bottomright",
      })
      .addTo(map)

    movementTrails.ensureMovementTrailPane()

    layers.movementTrailLayer = L.layerGroup().addTo(map)
    layers.markerLayer = L.layerGroup().addTo(map)
    layers.geofenceLayer = L.featureGroup().addTo(map)
    layers.itineraryLayer = L.featureGroup().addTo(map)
    layers.alertBadgeLayer = L.layerGroup().addTo(map)
    layers.etiquetasLayer = L.layerGroup().addTo(map)
    capaDeEtiquetas = crearCapaDeEtiquetas({
      layers,
      getMap: () => map,
      marcadoresVisibles: () => assetMarkers.marcadoresVisibles(),
      getSelectedId: () => normalizeId(props.selectedId),
      getPreferencia: () => etiquetasDelMapa.value,
    })
    layers.draftLayer = L.featureGroup().addTo(map)
    layers.editLayer = L.featureGroup().addTo(map)
    layers.plannedRouteEditLayer = L.featureGroup().addTo(map)

    applyTileLayer()

    map.on("click", geofenceMap.handleMapClick)
    map.on("click", plannedRouteMapEditor.handleMapClick)
    // UN CLIC EN EL FONDO DEL MAPA CIERRA EL GLOBO del elegido (24e25951).
    map.on("click", () => {
      if (drawMode.value || globoCerrado.value) return
      cerrarGlobo()
      scheduleActivoMarkerSync()
    })
    map.on("mousemove", geofenceMap.handleMapMouseMove)
    map.on("dblclick", geofenceMap.handleMapDoubleClick)
    map.on("zoomend", handleMapZoomEnd)
    map.on("movestart", handleMapMoveStart)
    map.on("moveend", handleMapMoveEnd)

    geofenceMap.renderGeofences()
    plannedRouteMapEditor.renderPlannedRouteEditor()

    lastItineraryFitKey = buildItineraryFitKey(props.itineraryRoute)

    itineraryMap.renderItineraryRoute({
      fit: Boolean(props.itineraryRoute),
    })

    redibujarMarcasDeAlertas()

    assetMarkers.syncActivoMarkers(props.activos, {
      fit: true,
    })

    assetMarkers.centerSelected()

    setMapInteractionPaused(isBackgroundPaused())

    setTimeout(() => {
      map?.invalidateSize()
    }, 200)

    window.addEventListener("resize", handleResize)
    seguirElTamano()
  })

  // Esc cierra el globo (si no se esta escribiendo ni hay un cuadro abierto).
  const alEscDelGlobo = (e) => {
    if (e.key !== "Escape" || globoCerrado.value) return
    if (e.target?.closest?.("input, textarea, select, [role='dialog'], dialog")) return
    cerrarGlobo()
    scheduleActivoMarkerSync()
  }
  if (typeof document !== "undefined") document.addEventListener("keydown", alEscDelGlobo)

  onBeforeUnmount(() => {
    if (typeof document !== "undefined") document.removeEventListener("keydown", alEscDelGlobo)
    window.removeEventListener("resize", handleResize)
    observadorDeTamano?.disconnect()
    if (cuadroPendiente) cancelAnimationFrame(cuadroPendiente)

    if (map) {
      map.off("click", geofenceMap.handleMapClick)
      map.off("click", plannedRouteMapEditor.handleMapClick)
      map.off("mousemove", geofenceMap.handleMapMouseMove)
      map.off("dblclick", geofenceMap.handleMapDoubleClick)
      map.off("zoomend", handleMapZoomEnd)
      map.off("movestart", handleMapMoveStart)
      map.off("moveend", handleMapMoveEnd)
    }

    cancelScheduledMarkerSync()
    cancelScheduledMarkerRefresh()
    assetMarkers.clearMarkerCache()
    movementTrails.cleanupMovementTrails()
    geofenceMap.cancelAll()
    geofenceMap.clearGeofenceCache?.()
    plannedRouteMapEditor.cleanupPlannedRouteEditor()
    itineraryMap.clearItineraryRoute()

    if (currentTileLayer) {
      currentTileLayer.remove()
      currentTileLayer = null
    }

    if (map) {
      map.remove()
      map = null
    }

    leafletMap.value = null
    itineraryRenderer = null
  })

  watch(
    () => props.mapType,
    () => {
      if (isBackgroundPaused()) {
        needsTileLayerRefresh = true
        return
      }

      applyTileLayer()
      movementTrails.refreshMovementTrailStyle()
      itineraryMap.renderItineraryRoute()
    },
  )

  /*
    Importante:
    No observar props.activos completo, porque cambia con cada pulso GPS.
    El batch incremental ya mueve marcadores por applyActivoTelemetryBatch().
    Este full sync queda solo para cambios estructurales o metadatos visibles:
    - cambia la cantidad de activos visibles
    - cambia el conjunto de IDs visibles
    - cambia filtro/grupo/empresa y por eso cambia la lista de IDs
    - cambia nombre, patente, dispositivo, modelo o sucursal del activo
  */
  watch(activosMarkerMetadataSignature, () => {
    if (isBackgroundPaused()) return

    scheduleActivoMarkerSync({
      fit: false,
      trackTrail: false,
    })
  })

  watch(focusedRouteActivoSignature, () => {
    if (isBackgroundPaused()) return

    scheduleActivoMarkerSync({
      fit: false,
      trackTrail: false,
    })
    movementTrails.refreshMovementTrailVisibility()
  })

  watch(
    () => props.selectedId,
    (selectedId, previousSelectedId) => {
      // Elegir otro vehiculo vuelve a abrir su globo.
      abrirGlobo()
      if (isBackgroundPaused()) return

      const hasSelectedActivo = Boolean(normalizeId(selectedId))

      assetMarkers.refreshActivoMarkers()

      if (hasSelectedActivo) {
        assetMarkers.centerSelected()
      }

      movementTrails.refreshMovementTrailSelection({
        previousId: previousSelectedId,
        nextId: selectedId,
      })
    },
  )

  watch(
    () => buildGeofencesSignature(props.geofences),
    () => {
      if (isBackgroundPaused()) return

      geofenceMap.syncAndRenderGeofences()
      scheduleActivoMarkerRefresh()
    },
  )

  watch(
    () => buildItineraryRouteSignature(props.itineraryRoute),
    () => {
      if (isBackgroundPaused()) return

      const nextItineraryFitKey = buildItineraryFitKey(props.itineraryRoute)
      const shouldFit = Boolean(props.itineraryRoute) && nextItineraryFitKey !== lastItineraryFitKey

      lastItineraryFitKey = nextItineraryFitKey

      itineraryMap.renderItineraryRoute({
        fit: shouldFit,
      })
    },
  )

  /*
   * LAS ALERTAS SE DIBUJAN CON EL RECORRIDO, asi que al cambiar el filtro
   * hay que volver a dibujarlo entero. No se hace `fit`: la persona
   * esta mirando una parte del mapa y mover la vista por apretar un
   * filtro es perderle el lugar.
   */
  /*
   * LA MARCA SE VA CUANDO SE ATIENDE. Sin este watch habria que esperar
   * a que el vehiculo se mueva para que la capa se repinte, y un
   * vehiculo detenido con su alerta ya cerrada se quedaria marcado.
   */
  // UN ICONO PINTADO QUEDO LISTO, o cambio el interruptor de la empresa: se
  // vuelven a dibujar los marcadores (30-12-2026, funcion a864202d).
  watch(versionDeIconos, () => scheduleActivoMarkerSync())
  watch(etiquetasDelMapa, () => redibujarEtiquetas(), { deep: true })

  watch(
    () => props.alertasPorEquipo,
    () => {
      if (isBackgroundPaused()) return

      redibujarMarcasDeAlertas()
    },
  )

  watch(
    () =>
      buildItineraryAlertasSignature(
        props.itineraryAlertas,
        props.itineraryAlertaElegidaId,
      ),
    () => {
      if (isBackgroundPaused()) return

      itineraryMap.renderItineraryRoute()
    },
  )

  watch(
    () => buildSelectedItineraryPointSignature(props.selectedItineraryPoint),
    () => {
      if (isBackgroundPaused()) return

      itineraryMap.renderSelectedItineraryPoint()
      itineraryMap.centerItineraryPoint()
    },
  )

  watch(
    () => props.backgroundPaused,
    (isPaused) => {
      setMapInteractionPaused(isPaused)

      if (isPaused) return

      refreshMapAfterBackgroundPause()
    },
  )

  return {
    geofences: geofenceMap.geofences,
    drawMode,
    draftPolygonPoints,
    draftRoutePoints,
    editingDraft,
    editAddPoint,
    errorDeEdicionGeocerca,
    guardandoGeocerca,

    canSavePolygon: geofenceMap.canSavePolygon,
    canSaveRoute: geofenceMap.canSaveRoute,

    helperTitle: geofenceMap.helperTitle,
    helperText: geofenceMap.helperText,

    startCircleDraw: geofenceMap.startCircleDraw,
    startPolygonDraw: geofenceMap.startPolygonDraw,
    startRouteDraw: geofenceMap.startRouteDraw,

    finishPolygon: geofenceMap.finishPolygon,
    finishCircleDraft: geofenceMap.finishCircleDraft,
    redrawDraft: geofenceMap.redrawDraft,
    setDraftCircleRadius: geofenceMap.setDraftCircleRadius,
    draftCircleCenter,
    draftCircleRadius,
    finishRoute: geofenceMap.finishRoute,

    undoPolygonPoint: geofenceMap.undoPolygonPoint,
    undoRoutePoint: geofenceMap.undoRoutePoint,

    cancelAll: geofenceMap.cancelAll,

    startEditGeofence: geofenceMap.startEditGeofence,
    focusGeofence: geofenceMap.focusGeofence,
    saveEditing: geofenceMap.saveEditing,
    stopEditing: geofenceMap.stopEditing,
    removeLastEditPoint: geofenceMap.removeLastEditPoint,
    deleteGeofence: geofenceMap.deleteGeofence,
    updateEditingGeofenceMeta: geofenceMap.updateEditingGeofenceMeta,

    syncActivoMarkers: assetMarkers.syncActivoMarkers,
    applyActivoTelemetryBatch: assetMarkers.applyActivoTelemetryBatch,
    upsertActivoMarker: assetMarkers.upsertActivoMarker,
    removeActivoMarker: assetMarkers.removeActivoMarker,

    leafletMap,
    mapInstance: leafletMap,

    showMovementTrails: movementTrails.showMovementTrails,
    toggleMovementTrails: movementTrails.toggleMovementTrails,
    clearMovementTrails: movementTrails.clearMovementTrails,
  }
}
