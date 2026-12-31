import { computed, ref } from "vue"

import { DEFAULT_GEOFENCE_COLOR, normalizeGeofenceColor } from "../../../../utils/geofenceUtils.js"
import { normalizeId } from "../../../../utils/idUtils.js"
import { TOLERANCIA_RUTA_POR_DEFECTO } from "./geofenceCreation.js"

export function useMapPanelGeofenceState({ props, emit }) {
  const showGeofenceModal = ref(false)
  const activeGeofenceId = ref(null)
  const showGeofences = ref(true)
  const currentDraftType = ref("circle")

  const draftGeofenceForm = ref({
    name: "",
    groupName: "",
    color: DEFAULT_GEOFENCE_COLOR,
    toleranceMeters: TOLERANCIA_RUTA_POR_DEFECTO,
    opacity: null,
    description: "",
  })

  const geofenceItems = computed(() => {
    return props.canViewGeofences ? props.geofences || [] : []
  })

  const visibleGeofences = computed(() => {
    if (!props.canViewGeofences) return []

    const allGeofences = props.geofences || []

    if (showGeofences.value) {
      return allGeofences
    }

    if (activeGeofenceId.value) {
      return allGeofences.filter((geofence) => {
        return normalizeId(geofence.id) === normalizeId(activeGeofenceId.value)
      })
    }

    return []
  })

  const getGeofenceById = (geofenceId) => {
    return geofenceItems.value.find((geofence) => {
      return normalizeId(geofence.id) === normalizeId(geofenceId)
    })
  }

  const getNextGeofenceName = (type) => {
    const nextNumber = (props.geofences || []).length + 1

    if (type === "route") return `Ruta ${nextNumber}`

    return `Geocerca ${nextNumber}`
  }

  const resetDraftGeofenceForm = (type) => {
    currentDraftType.value = type

    draftGeofenceForm.value = {
      name: getNextGeofenceName(type),
      groupName: "",
      color: DEFAULT_GEOFENCE_COLOR,
      toleranceMeters: TOLERANCIA_RUTA_POR_DEFECTO,
    }
  }

  const draftGeofencePreviewName = computed(() => {
    return draftGeofenceForm.value.name.trim() || getNextGeofenceName(currentDraftType.value)
  })

  const draftGeofenceOptions = computed(() => {
    return {
      name: draftGeofencePreviewName.value,
      groupName: String(draftGeofenceForm.value.groupName || "").trim(),
      color: normalizeGeofenceColor(draftGeofenceForm.value.color),
      // Solo la usa una ruta; para los otros tipos viaja y se ignora.
      toleranceMeters: draftGeofenceForm.value.toleranceMeters,
      opacity: draftGeofenceForm.value.opacity,
      description: draftGeofenceForm.value.description,
    }
  })

  const resetHistoryState = () => {}

  const clearActiveGeofenceSelection = (notifyParent = true) => {
    activeGeofenceId.value = null

    if (notifyParent) {
      emit("clear-geofence-selection")
    }
  }

  const handleDraftGeofenceField = (field, value) => {
    draftGeofenceForm.value = {
      ...draftGeofenceForm.value,
      [field]: value,
    }
  }

  const prepareCreateGeofence = (type) => {
    if (!props.canEditGeofences) return false

    showGeofences.value = true
    showGeofenceModal.value = false
    clearActiveGeofenceSelection()
    resetHistoryState()
    resetDraftGeofenceForm(type)

    return true
  }

  const toggleGeofenceVisibility = (editingDraft) => {
    const nextValue = !showGeofences.value

    if (!nextValue) {
      if (editingDraft?.id) {
        activeGeofenceId.value = editingDraft.id
      } else {
        clearActiveGeofenceSelection()
      }
    }

    showGeofences.value = nextValue
  }

  return {
    showGeofenceModal,
    activeGeofenceId,
    showGeofences,
    draftGeofenceForm,

    geofenceItems,
    visibleGeofences,
    draftGeofencePreviewName,
    draftGeofenceOptions,

    getGeofenceById,
    resetHistoryState,
    clearActiveGeofenceSelection,
    handleDraftGeofenceField,
    prepareCreateGeofence,
    toggleGeofenceVisibility,
  }
}
