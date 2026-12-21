import { computed } from "vue"

import { normalizeGeofenceColor } from "../../../../utils/geofenceUtils.js"
import { normalizeId } from "../../../../utils/idUtils.js"
import { gruposAlElegir } from "../../../../utils/activos/edicionDeGeocerca.js"

/*
 * `alEmpezar` se llama al entrar a crear o editar una geocerca (14-12-2026):
 * la vista suelta el vehiculo seleccionado --se cierra su ficha y el mapa deja
 * de seguirlo-- para que no se mueva el mapa ni se abra nada mientras se marcan
 * puntos. Al salir no se vuelve a seleccionar solo.
 */
export function useMapPanelGeofenceActions({ props, state, mapController, alEmpezar = () => {} }) {
  const editingColor = computed(() => {
    return normalizeGeofenceColor(mapController.editingDraft.value?.color)
  })

  const editingPreviewName = computed(() => {
    return mapController.editingDraft.value?.name || "Geocerca sin nombre"
  })

  const canRemoveLastEditPoint = computed(() => {
    if (mapController.editingDraft.value?.type === "polygon") {
      return mapController.editingDraft.value.coordinates.length > 3
    }

    if (mapController.editingDraft.value?.type === "route") {
      const marcados = mapController.editingDraft.value.marcados
      return (Array.isArray(marcados) && marcados.length >= 2 ? marcados : mapController.editingDraft.value.coordinates).length > 2
    }

    return false
  })

  const handleEditingGeofenceMeta = (field, value) => {
    if (!mapController.editingDraft.value) return
    if (typeof mapController.updateEditingGeofenceMeta !== "function") return

    // Cambiar algo limpia el error del intento anterior.
    if (mapController.errorDeEdicionGeocerca) mapController.errorDeEdicionGeocerca.value = null

    if (field === "groupName") {
      mapController.updateEditingGeofenceMeta(
        gruposAlElegir(mapController.editingDraft.value, value, props.geofenceGroups || []),
      )
      return
    }

    mapController.updateEditingGeofenceMeta({
      [field]: value,
    })
  }

  const handleUpdateEditAddPoint = (value) => {
    mapController.editAddPoint.value = value
  }

  const handleToggleGeofenceVisibility = () => {
    state.toggleGeofenceVisibility(mapController.editingDraft.value)
  }

  const handleCreateCircle = () => {
    if (!state.prepareCreateGeofence("circle")) return
    alEmpezar()

    mapController.startCircleDraw()
  }

  const handleCreatePolygon = () => {
    if (!state.prepareCreateGeofence("polygon")) return
    alEmpezar()

    mapController.startPolygonDraw()
  }

  const handleCreateRoute = () => {
    if (!state.prepareCreateGeofence("route")) return
    alEmpezar()

    mapController.startRouteDraw()
  }

  const selectGeofenceToEdit = (geofenceId) => {
    if (!props.canEditGeofences) return

    alEmpezar()
    state.resetHistoryState()
    state.activeGeofenceId.value = geofenceId
    state.showGeofenceModal.value = false
    state.showGeofences.value = true
    mapController.startEditGeofence(geofenceId)
  }

  const handleExternalGeofenceSelection = (geofenceSelection) => {
    if (!props.canViewGeofences) return

    if (!geofenceSelection) {
      state.clearActiveGeofenceSelection(false)
      return
    }

    const geofence =
      typeof geofenceSelection === "object"
        ? geofenceSelection
        : state.getGeofenceById(geofenceSelection)

    if (!geofence?.id) return

    const isSameActiveGeofence =
      normalizeId(state.activeGeofenceId.value) === normalizeId(geofence.id)

    if (isSameActiveGeofence) {
      state.resetHistoryState()
      state.showGeofenceModal.value = false
      state.showGeofences.value = true
      mapController.focusGeofence?.(geofence)
      return
    }

    if (mapController.drawMode.value) {
      mapController.cancelAll()
    }

    if (
      mapController.editingDraft.value &&
      normalizeId(mapController.editingDraft.value.id) !== normalizeId(geofence.id)
    ) {
      mapController.stopEditing?.()
    }

    state.resetHistoryState()
    state.activeGeofenceId.value = geofence.id
    state.showGeofenceModal.value = false
    state.showGeofences.value = true

    mapController.focusGeofence?.(geofence)
  }

  const handleSaveEditing = () => {
    state.clearActiveGeofenceSelection()
    mapController.saveEditing?.()
  }

  const handleCancelEditing = () => {
    state.clearActiveGeofenceSelection()
    mapController.stopEditing()
  }

  const handleCancel = () => {
    state.clearActiveGeofenceSelection()
    state.resetHistoryState()
    mapController.cancelAll()
  }

  const handleDeleteGeofence = (geofenceId) => {
    if (!props.canEditGeofences) return

    if (normalizeId(state.activeGeofenceId.value) === normalizeId(geofenceId)) {
      state.clearActiveGeofenceSelection()
    }

    mapController.deleteGeofence(geofenceId)
  }

  return {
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
    handleDeleteGeofence,
  }
}
