import { computed } from "vue"

import { cloneGeofence } from "../../../../utils/geofenceMapUtils.js"
import { normalizeId } from "../../../../utils/idUtils.js"

import { createGeofenceDrawingController } from "./useGeofenceDrawing.js"
import { createGeofenceEditingController } from "./useGeofenceEditing.js"
import { createGeofenceRendererController } from "./useGeofenceRenderer.js"

import {
  createCircleGeofence,
  createPolygonGeofence,
  createRouteGeofence,
} from "./geofenceCreation.js"
import { calculateOsrmRoute } from "../../../../services/routing/osrmRouteService.js"
import { focusGeofenceOnMap } from "./geofenceFocus.js"
import { bordeAlNorte } from "../../../../utils/geocercas/medidasDeGeocerca.js"

/**
 * El trazado por calles usa el servidor publico de demostracion de OSRM
 * (por el proxy `/api/rutas` de la API, que controla el ritmo). El corte
 * evita que dibujar una ruta se quede colgado esperandolo: pasado ese
 * plazo se guarda con los puntos marcados.
 *
 * Para uso serio conviene apuntar VITE_OSRM_BASE_URL a un OSRM propio.
 */
const SNAP_TIMEOUT_MS = 8000

export function createGeofenceMapController({ props, emit, getMap, layers, state }) {
  const {
    drawMode,
    draftPolygonPoints,
    draftRoutePoints,
    draftCircleCenter,
    draftCircleRadius = { value: 0 },
    draftCircleRadiusFixed = { value: false },
    editingDraft,
    editAddPoint,
    errorDeEdicionGeocerca = { value: null },
    guardandoGeocerca = { value: false },
  } = state

  const geofences = computed(() => props.geofences || [])

  const canSavePolygon = computed(() => {
    return draftPolygonPoints.value.length >= 3
  })

  const canSaveRoute = computed(() => {
    return draftRoutePoints.value.length >= 2
  })

  const helperTitle = computed(() => {
    if (editingDraft.value) return `Editando ${editingDraft.value.name}`
    if (drawMode.value === "circle") return "Nueva geocerca por radio"
    if (drawMode.value === "polygon") return "Nueva geocerca poligonal"
    if (drawMode.value === "route") return "Nueva geocerca de ruta"
    return ""
  })

  const helperText = computed(() => {
    if (editingDraft.value?.type === "circle") {
      return "Arrastra el punto central para moverla o el punto exterior para cambiar el radio. Guarda o cancela para salir."
    }

    if (editingDraft.value?.type === "polygon") {
      if (editAddPoint.value) return "Haz clic en el mapa para agregar un nuevo punto."
      return "Arrastra los puntos para ajustar la forma. Tambien puedes agregar o quitar puntos. Guarda o cancela para salir."
    }

    if (editingDraft.value?.type === "route") {
      if (editAddPoint.value) return "Haz clic en el mapa para agregar un nuevo punto a la ruta."
      return "Arrastra los puntos para ajustar el recorrido. Tambien puedes agregar o quitar puntos. Guarda o cancela para salir."
    }

    if (drawMode.value === "circle") {
      return draftCircleCenter.value
        ? "Haz clic en el borde para definir el tamaño."
        : "Haz clic en el centro de la geocerca."
    }

    if (drawMode.value === "polygon") {
      const points = draftPolygonPoints.value.length

      if (points === 0) return "Haz clic en el mapa para marcar el primer punto."
      if (points < 3) return `Marca mínimo 3 puntos. Actual: ${points}.`
      return "Haz clic en el primer punto para cerrar, doble clic o presiona ✓ para guardar."
    }

    if (drawMode.value === "route") {
      const points = draftRoutePoints.value.length

      if (points === 0) return "Haz clic en el mapa para marcar el inicio de la ruta."
      if (points < 2) return `Marca mínimo 2 puntos. Actual: ${points}.`
      return "Sigue marcando el recorrido o presiona ✓ para guardar la ruta."
    }

    return ""
  })

  const drawing = createGeofenceDrawingController({
    props,
    layers,
    state: {
      draftPolygonPoints,
      draftRoutePoints,
      draftCircleCenter,
      draftCircleRadius,
    },
    onFinishPolygon: () => finishPolygon(),
  })

  const editing = createGeofenceEditingController({
    props,
    emit,
    layers,
    editingDraft,
    editAddPoint,
    createVertexIcon: drawing.createVertexIcon,
  })

  const renderer = createGeofenceRendererController({
    props,
    getMap,
    layers,
    editingDraft,
    normalizeId,
  })

  const resetDraftState = () => {
    draftPolygonPoints.value = []
    draftRoutePoints.value = []
    draftCircleCenter.value = null
    draftCircleRadius.value = 0
    draftCircleRadiusFixed.value = false
    drawing.clearDraftLayers()
  }

  const activateDrawCursor = () => {
    const map = getMap()

    map?.getContainer()?.classList.add("geofence-draw-active", "geocerca-marcando")
    map?.doubleClickZoom?.disable()
  }

  const deactivateDrawCursor = () => {
    const map = getMap()

    map?.getContainer()?.classList.remove("geofence-draw-active")
    if (!editingDraft.value) map?.getContainer()?.classList.remove("geocerca-marcando")
    map?.doubleClickZoom?.enable()
  }

  const stopEditing = () => {
    if (!drawMode.value) getMap()?.getContainer()?.classList.remove("geocerca-marcando")
    editingDraft.value = null
    editAddPoint.value = false
    errorDeEdicionGeocerca.value = null
    guardandoGeocerca.value = false
    editing.clearEditLayers()
    renderer.renderGeofences()
  }

  /*
   * GUARDAR ESPERA LA RESPUESTA (tanda 5, 21-12-2026). Antes se cerraba la
   * edicion al emitir y un 400 de la API se perdia con todo lo escrito y la
   * forma dibujada. Ahora quien guarda contesta por `onResultado`: si fallo, el
   * panel sigue abierto con el borrador y el mensaje junto al campo.
   */
  const saveEditing = async () => {
    if (props.canEditGeofences === false || !editingDraft.value || guardandoGeocerca.value) return
    guardandoGeocerca.value = true
    errorDeEdicionGeocerca.value = null

    // Una ruta con sus puntos marcados se vuelve a trazar desde ELLOS: se
    // editan los clics, no los cientos de puntos del camino.
    const draft = editingDraft.value
    if (draft.type === "route" && Array.isArray(draft.marcados) && draft.marcados.length >= 2) {
      draft.coordinates = await trazarPorCalles(draft.marcados.map((p) => ({ lat: p.lat, lng: p.lng })))
    }

    const resultado = await new Promise((resolve) => editing.emitUpdatedGeofence(resolve))
    guardandoGeocerca.value = false

    if (resultado && resultado.ok === false) {
      errorDeEdicionGeocerca.value = { mensaje: resultado.mensaje, campo: resultado.campo || "" }
      return
    }

    stopEditing()
  }

  const startPolygonDraw = () => {
    if (props.canEditGeofences === false) return

    stopEditing()
    resetDraftState()
    drawMode.value = "polygon"
    activateDrawCursor()
  }

  const startRouteDraw = () => {
    if (props.canEditGeofences === false) return

    stopEditing()
    resetDraftState()
    drawMode.value = "route"
    activateDrawCursor()
  }

  const startCircleDraw = () => {
    if (props.canEditGeofences === false) return

    stopEditing()
    resetDraftState()
    drawMode.value = "circle"
    activateDrawCursor()
  }

  const cancelDraw = () => {
    drawMode.value = null
    deactivateDrawCursor()
    resetDraftState()
  }

  const cancelAll = () => {
    cancelDraw()
    stopEditing()
  }

  const undoPolygonPoint = () => {
    draftPolygonPoints.value.pop()
    drawing.redrawDraftPolygon()
  }

  const undoRoutePoint = () => {
    draftRoutePoints.value.pop()
    drawing.redrawDraftRoute()
  }

  const finishPolygon = () => {
    if (draftPolygonPoints.value.length < 3) return

    emit(
      "geofence-created",
      createPolygonGeofence({
        props,
        points: draftPolygonPoints.value,
      }),
    )

    cancelDraw()
  }

  /**
   * Al cerrar la ruta se pide el trazado por calles entre los puntos
   * marcados. Sin esto la geocerca son rectas entre clic y clic: en un
   * camino con curvas eso corta las curvas, y para que el corredor no
   * reporte desvios falsos hay que agrandarlo tanto que deja de vigilar
   * nada.
   *
   * Si el servicio de ruteo no responde se usan los puntos marcados tal
   * cual. Es peor geometria, pero es lo que habia antes y no deja a la
   * persona sin poder guardar lo que dibujo.
   */
  /*
   * LA RUTA GUARDA LAS DOS COSAS (14-12-2026): los puntos MARCADOS --lo que se
   * ve, se edita y se cuenta: 4 clics son «Ruta - 4 puntos»-- y el TRAZADO por
   * calles en `coordinates`, que es lo que usa la deteccion. Antes guardaba
   * solo el trazado, y una ruta de 4 clics aparecia con 34 puntos.
   */
  const trazarPorCalles = async (marcados) => {
    let puntos = marcados

    try {
      const controlador = new AbortController()
      const corte = setTimeout(() => controlador.abort(), SNAP_TIMEOUT_MS)

      try {
        const trazado = await calculateOsrmRoute({
          points: marcados,
          // Sin limite de ajuste: al dibujar una geocerca se hace clic
          // donde sea y al zoom que sea. Con el radio por defecto de 80 m,
          // un clic lejos de un camino hacia fallar la peticion entera con
          // NoSegment y la ruta quedaba en rectas.
          snapRadiusMeters: null,
          signal: controlador.signal,
        })

        if (trazado?.points?.length >= 2) puntos = trazado.points
      } finally {
        clearTimeout(corte)
      }
    } catch (error) {
      console.warn(
        "[geocercas] sin trazado por calles, se usan los puntos marcados:",
        error.message,
      )
    }

    return puntos
  }

  const finishRoute = async () => {
    if (draftRoutePoints.value.length < 2) return

    const marcados = draftRoutePoints.value.map((punto) => ({
      lat: punto.lat,
      lng: punto.lng,
    }))

    emit(
      "geofence-created",
      createRouteGeofence({
        props,
        points: await trazarPorCalles(marcados),
        marcados,
      }),
    )

    cancelDraw()
  }

  // VISTA PREVIA REAL: cambiar el color o el relleno redibuja lo marcado.
  const redrawDraft = () => {
    if (drawMode.value === "polygon") drawing.redrawDraftPolygon()
    else if (drawMode.value === "route") drawing.redrawDraftRoute()
    else if (drawMode.value === "circle" && draftCircleCenter.value) drawing.redrawDraftCircle()
  }

  const setDraftCircleRadius = (metros) => {
    const m = Number(metros)
    if (!Number.isFinite(m) || m <= 0) return
    draftCircleRadiusFixed.value = true
    draftCircleRadius.value = Math.round(m)
    drawing.redrawDraftCircle()
  }

  // «Guardar geocerca» del panel con el centro marcado y el radio puesto.
  const finishCircleDraft = () => {
    if (!draftCircleCenter.value || !(draftCircleRadius.value > 0)) return
    finishCircle(draftCircleCenter.value, bordeAlNorte(draftCircleCenter.value, draftCircleRadius.value))
  }

  const finishCircle = (center, edge) => {
    const geofence = createCircleGeofence({
      props,
      center,
      edge,
    })

    if (!geofence) return

    emit("geofence-created", geofence)
    cancelDraw()
  }

  const focusGeofence = (geofence) => {
    focusGeofenceOnMap({
      map: getMap(),
      geofence,
    })
  }

  const startEditGeofence = (geofenceId) => {
    if (props.canEditGeofences === false) return

    cancelDraw()

    const geofence = (props.geofences || []).find((item) => {
      return normalizeId(item.id) === normalizeId(geofenceId)
    })

    if (!geofence) return

    editingDraft.value = cloneGeofence(geofence)
    editAddPoint.value = false
    getMap()?.getContainer()?.classList.add("geocerca-marcando")

    renderer.renderGeofences()
    editing.redrawEditLayer()
    focusGeofence(geofence)
  }

  const resolveGeofence = (geofenceOrId) => {
    if (geofenceOrId && typeof geofenceOrId === "object") return geofenceOrId

    return (props.geofences || []).find((item) => {
      return normalizeId(item.id) === normalizeId(geofenceOrId)
    })
  }

  const focusGeofenceById = (geofenceOrId) => {
    const geofence = resolveGeofence(geofenceOrId)

    if (!geofence) return

    focusGeofence(geofence)
  }

  const deleteGeofence = (id) => {
    if (props.canEditGeofences === false) return

    if (normalizeId(editingDraft.value?.id) === normalizeId(id)) {
      stopEditing()
    }

    renderer.removeCachedGeofenceLayer(normalizeId(id))
    emit("geofence-deleted", id)
  }

  /*
   * UN CLIC NO AGREGA DOS PUNTOS (14-12-2026). El doble clic que termina un
   * poligono son dos clics en el mismo lugar: el segundo caia hasta ahora
   * sobre el marcador recien puesto, que lo atrapaba, y por eso no sumaba un
   * punto de mas; dependia de eso. Un clic a menos de 4 px del ultimo punto
   * (en pantalla, asi vale a cualquier zoom) es el mismo punto.
   */
  const esElMismoPunto = (lista, latlng) => {
    const ultimo = lista[lista.length - 1]
    const map = getMap()
    if (!ultimo || !map?.latLngToContainerPoint) return false
    return map.latLngToContainerPoint(ultimo).distanceTo(map.latLngToContainerPoint(latlng)) < 4
  }

  const handleMapClick = (event) => {
    if (props.canEditGeofences === false) return

    if (
      (editingDraft.value?.type === "polygon" || editingDraft.value?.type === "route") &&
      editAddPoint.value
    ) {
      editing.addEditPoint(event.latlng)
      return
    }

    if (!drawMode.value) return

    if (drawMode.value === "polygon") {
      if (esElMismoPunto(draftPolygonPoints.value, event.latlng)) return
      draftPolygonPoints.value.push(event.latlng)
      drawing.redrawDraftPolygon()
      return
    }

    if (drawMode.value === "route") {
      if (esElMismoPunto(draftRoutePoints.value, event.latlng)) return
      draftRoutePoints.value.push(event.latlng)
      drawing.redrawDraftRoute()
      return
    }

    if (drawMode.value === "circle") {
      if (!draftCircleCenter.value) {
        draftCircleCenter.value = event.latlng
        drawing.redrawDraftCircle()
        return
      }

      // Con el radio escrito en el panel, el segundo clic guarda ESE radio.
      finishCircle(
        draftCircleCenter.value,
        draftCircleRadiusFixed.value ? bordeAlNorte(draftCircleCenter.value, draftCircleRadius.value) : event.latlng,
      )
    }
  }

  const handleMapMouseMove = (event) => {
    if (drawMode.value !== "circle" || !draftCircleCenter.value || !layers.draftLayer) return
    if (draftCircleRadiusFixed.value) return

    draftCircleRadius.value = Math.round(draftCircleCenter.value.distanceTo(event.latlng))
    drawing.redrawDraftCircle(event.latlng)
  }

  const handleMapDoubleClick = () => {
    if (drawMode.value === "polygon" && draftPolygonPoints.value.length >= 3) {
      finishPolygon()
    }

    if (drawMode.value === "route" && draftRoutePoints.value.length >= 2) {
      finishRoute()
    }
  }

  const syncAndRenderGeofences = () => {
    if (editingDraft.value) {
      const updated = (props.geofences || []).find((item) => {
        return normalizeId(item.id) === normalizeId(editingDraft.value.id)
      })

      if (!updated) {
        stopEditing()
        return
      }

      editingDraft.value = cloneGeofence(updated)
      editing.redrawEditLayer()
    }

    renderer.renderGeofences()
  }

  return {
    geofences,
    canSavePolygon,
    canSaveRoute,
    helperTitle,
    helperText,

    startCircleDraw,
    startPolygonDraw,
    startRouteDraw,

    finishPolygon,
    finishRoute,

    undoPolygonPoint,
    undoRoutePoint,
    cancelAll,

    renderGeofences: renderer.renderGeofences,
    syncAndRenderGeofences,
    clearGeofenceCache: renderer.clearGeofenceCache,

    startEditGeofence,
    focusGeofence: focusGeofenceById,
    saveEditing,
    stopEditing,
    removeLastEditPoint: editing.removeLastEditPoint,
    deleteGeofence,
    updateEditingGeofenceMeta: editing.updateEditingGeofenceMeta,
    finishCircleDraft,
    setDraftCircleRadius,
    redrawDraft,

    handleMapClick,
    handleMapMouseMove,
    handleMapDoubleClick,
  }
}
