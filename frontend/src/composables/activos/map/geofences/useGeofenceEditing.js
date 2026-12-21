import L from "leaflet"

import {
  cloneGeofence,
  getCircleEdgePoint,
  normalizePoint,
} from "../../../../utils/geofenceMapUtils.js"
import {
  getFallbackGeofenceName,
  removeLegacyGeofenceColorFields,
} from "../../../../utils/geofenceUtils.js"

import {
  geofenceStyle,
  getEditRouteStyle,
  getEditShapeStyle,
  getGeofenceMapColor,
} from "./geofenceMapStyles.js"

const getCircleEdgeLatLng = (center, radiusMeters) => {
  const edgePoint = getCircleEdgePoint(center, radiusMeters)

  return L.latLng(edgePoint.lat, edgePoint.lng)
}

const hasColorUpdate = (updates = {}) => {
  return (
    updates.color !== undefined ||
    updates.strokeColor !== undefined ||
    updates.fillColor !== undefined
  )
}

export function createGeofenceEditingController({
  props,
  emit,
  layers,
  editingDraft,
  editAddPoint,
  createVertexIcon,
}) {
  const clearEditLayers = () => {
    layers.editLayer?.clearLayers()
  }

  // `onResultado({ ok, mensaje, campo })` lo llama quien guarda (la vista).
  const emitUpdatedGeofence = (onResultado = () => {}) => {
    if (!editingDraft.value) return onResultado({ ok: true })

    emit("geofence-updated", cloneGeofence(editingDraft.value), { onResultado })
  }

  const redrawEditCircle = () => {
    const center = L.latLng(editingDraft.value.center.lat, editingDraft.value.center.lng)
    const radius = Number(editingDraft.value.radius) || 10
    const edgeLatLng = getCircleEdgeLatLng(center, radius)

    const circle = L.circle(center, {
      ...getEditShapeStyle(editingDraft.value),
      radius,
    }).addTo(layers.editLayer)

    const centerMarker = L.marker(center, {
      draggable: true,
      icon: createVertexIcon(true),
    }).bindTooltip("Mover centro", {
      direction: "top",
      className: "sinergy-geofence-tooltip",
    })

    const radiusMarker = L.marker(edgeLatLng, {
      draggable: true,
      icon: createVertexIcon(),
    }).bindTooltip("Cambiar radio", {
      direction: "top",
      className: "sinergy-geofence-tooltip",
    })

    centerMarker.on("drag", (event) => {
      const nextCenter = event.target.getLatLng()
      const currentRadius = Number(editingDraft.value.radius) || 10

      editingDraft.value.center = normalizePoint(nextCenter)

      circle.setLatLng(nextCenter)
      radiusMarker.setLatLng(getCircleEdgeLatLng(nextCenter, currentRadius))
    })

    radiusMarker.on("drag", (event) => {
      const nextEdge = event.target.getLatLng()
      const currentCenter = L.latLng(editingDraft.value.center.lat, editingDraft.value.center.lng)

      const nextRadius = Math.max(10, Math.round(currentCenter.distanceTo(nextEdge)))

      editingDraft.value.radius = nextRadius
      circle.setRadius(nextRadius)
    })

    centerMarker.addTo(layers.editLayer)
    radiusMarker.addTo(layers.editLayer)
    circle.bringToBack?.()
  }

  const redrawEditPolygon = () => {
    const points = editingDraft.value.coordinates.map((point) => [point.lat, point.lng])
    const polygon = L.polygon(points, getEditShapeStyle(editingDraft.value)).addTo(layers.editLayer)

    editingDraft.value.coordinates.forEach((point, index) => {
      const marker = L.marker([point.lat, point.lng], {
        draggable: true,
        icon: createVertexIcon(index === 0),
      })

      marker.on("drag", (event) => {
        const next = event.target.getLatLng()

        editingDraft.value.coordinates[index] = normalizePoint(next)

        polygon.setLatLngs(editingDraft.value.coordinates.map((item) => [item.lat, item.lng]))
      })

      marker
        .bindTooltip(`Mover punto ${index + 1}`, {
          direction: "top",
          className: "sinergy-geofence-tooltip",
        })
        .addTo(layers.editLayer)
    })
  }

  /*
   * UNA RUTA CON SUS PUNTOS MARCADOS se edita por ELLOS (14-12-2026): se ven
   * los clics --4, no los 34 del trazado-- y el trazado por calles se vuelve
   * a pedir al guardar (`saveEditing`). Mientras tanto el trazado guardado se
   * ve tenue y los marcados unidos por rectas.
   */
  const conMarcados = () => Array.isArray(editingDraft.value?.marcados) && editingDraft.value.marcados.length >= 2

  const redrawEditRouteMarcados = () => {
    const trazado = editingDraft.value.coordinates.map((point) => [point.lat, point.lng])
    L.polyline(trazado, { ...getEditRouteStyle(editingDraft.value), opacity: 0.35 }).addTo(layers.editLayer)
    const linea = L.polyline(
      editingDraft.value.marcados.map((point) => [point.lat, point.lng]),
      { ...getEditRouteStyle(editingDraft.value), dashArray: "6 6" },
    ).addTo(layers.editLayer)

    editingDraft.value.marcados.forEach((point, index) => {
      const marker = L.marker([point.lat, point.lng], {
        draggable: true,
        icon: createVertexIcon(index === 0),
      })

      marker.on("drag", (event) => {
        editingDraft.value.marcados[index] = normalizePoint(event.target.getLatLng())
        linea.setLatLngs(editingDraft.value.marcados.map((item) => [item.lat, item.lng]))
      })

      marker
        .bindTooltip(index === 0 ? "Mover inicio" : `Mover punto ${index + 1}`, {
          direction: "top",
          className: "sinergy-geofence-tooltip",
        })
        .addTo(layers.editLayer)
    })
  }

  const redrawEditRoute = () => {
    if (conMarcados()) return redrawEditRouteMarcados()
    const points = editingDraft.value.coordinates.map((point) => [point.lat, point.lng])
    const route = L.polyline(points, getEditRouteStyle(editingDraft.value)).addTo(layers.editLayer)

    editingDraft.value.coordinates.forEach((point, index) => {
      const marker = L.marker([point.lat, point.lng], {
        draggable: true,
        icon: createVertexIcon(index === 0),
      })

      marker.on("drag", (event) => {
        const next = event.target.getLatLng()

        editingDraft.value.coordinates[index] = normalizePoint(next)

        route.setLatLngs(editingDraft.value.coordinates.map((item) => [item.lat, item.lng]))
      })

      marker
        .bindTooltip(index === 0 ? "Mover inicio" : `Mover punto ${index + 1}`, {
          direction: "top",
          className: "sinergy-geofence-tooltip",
        })
        .addTo(layers.editLayer)
    })
  }

  const redrawEditLayer = () => {
    if (!layers.editLayer || !editingDraft.value) return

    layers.editLayer.clearLayers()

    if (editingDraft.value.type === "circle") {
      redrawEditCircle()
    }

    if (editingDraft.value.type === "polygon") {
      redrawEditPolygon()
    }

    if (editingDraft.value.type === "route") {
      redrawEditRoute()
    }
  }

  const updateEditingGeofenceMeta = (updates = {}) => {
    if (!editingDraft.value) return

    const currentType = editingDraft.value.type
    const fallbackName = getFallbackGeofenceName(props.geofences || [], currentType)
    const cleanUpdates = removeLegacyGeofenceColorFields(updates)

    const nextColor = hasColorUpdate(updates)
      ? getGeofenceMapColor(updates, geofenceStyle.color)
      : getGeofenceMapColor(editingDraft.value, geofenceStyle.color)

    editingDraft.value = {
      ...editingDraft.value,
      ...cleanUpdates,
      name:
        updates.name !== undefined
          ? String(updates.name).trim() || fallbackName
          : editingDraft.value.name,
      color: nextColor,
    }

    redrawEditLayer()
  }

  const removeLastEditPoint = () => {
    if (!editingDraft.value) return

    if (editingDraft.value.type === "polygon") {
      if (editingDraft.value.coordinates.length <= 3) return
    } else if (editingDraft.value.type === "route") {
      if (conMarcados()) {
        if (editingDraft.value.marcados.length <= 2) return
        editingDraft.value.marcados.pop()
        redrawEditLayer()
        return
      }
      if (editingDraft.value.coordinates.length <= 2) return
    } else {
      return
    }

    editingDraft.value.coordinates.pop()
    redrawEditLayer()
  }

  const addEditPoint = (latlng) => {
    if (!editingDraft.value) return

    if (editingDraft.value.type !== "polygon" && editingDraft.value.type !== "route") return

    if (editingDraft.value.type === "route" && conMarcados()) editingDraft.value.marcados.push(normalizePoint(latlng))
    else editingDraft.value.coordinates.push(normalizePoint(latlng))

    editAddPoint.value = false
    redrawEditLayer()
  }

  return {
    clearEditLayers,
    redrawEditLayer,
    updateEditingGeofenceMeta,
    removeLastEditPoint,
    emitUpdatedGeofence,
    addEditPoint,
  }
}
