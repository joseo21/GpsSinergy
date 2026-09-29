import { computed, ref, watch } from "vue"

import {
  buildFleetEditPayload,
  createEmptyFleetEditForm,
  createFleetEditFormFromActivo,
  fleetCreateFormSteps,
  fleetAssetTypeOptions,
  fleetTrackerModelOptions,
  normalizeFleetAssetTagIds,
} from "../../../utils/activos/fleetAssetFormUtils.js"
import { getAssetTypeMapIcon, getAssetTypeOption } from "../../../utils/activos/assetTypeOptions.js"
import { getOperationalProfile } from "../../../utils/activos/operationalProfileOptions.js"
import {
  conModeloActual,
  modelosSinDiccionario,
  opcionesDeModelo,
} from "../../../utils/activos/modelosConDiccionario.js"
import {
  cargarDefinicionesIo,
  useIoDefinitions,
} from "../../../services/activos/apiIoDefinitionsService.js"
import { useFleetFormWizard } from "./useFleetFormWizard.js"

export function useFleetEditForm({ props, emit }) {
  const steps = fleetCreateFormSteps
  const { definiciones } = useIoDefinitions()

  cargarDefinicionesIo()

  /*
   * Igual que en el alta, con una diferencia: el modelo YA GUARDADO del
   * equipo se sigue ofreciendo aunque su diccionario ya no exista. Si no,
   * entrar a cambiarle la patente a un equipo viejo le cambiaria el modelo
   * sin que nadie lo pida, solo porque el selector no lo encuentra.
   */
  const trackerModelOptions = computed(() =>
    conModeloActual(
      opcionesDeModelo({
        definiciones: definiciones.value,
        catalogo: fleetTrackerModelOptions,
      }),
      props?.activo?.modelo || props?.activo?.model || "",
    ),
  )
  const modelosOcultos = computed(() =>
    modelosSinDiccionario({
      definiciones: definiciones.value,
      catalogo: fleetTrackerModelOptions,
    }),
  )
  const assetTypeOptions = fleetAssetTypeOptions

  const {
    currentStep,
    currentStepConfig,
    progressWidth,
    goToStep,
    nextStep,
    previousStep,
    resetWizard,
  } = useFleetFormWizard(steps)

  const form = ref(createEmptyFleetEditForm())

  const selectedTrackerModel = computed(() => {
    return trackerModelOptions.value.find((option) => option.value === form.value.trackerModel) || null
  })

  const selectedTrackerModelLabel = computed(() => {
    if (selectedTrackerModel.value) {
      return `${selectedTrackerModel.value.manufacturer} ${selectedTrackerModel.value.label}`
    }

    return form.value.trackerModelLabel || ""
  })

  const selectedAssetType = computed(() => {
    return getAssetTypeOption(form.value.assetType || form.value.mapIcon)
  })

  const selectedOperationalProfile = computed(() => {
    return getOperationalProfile(selectedAssetType.value?.value)
  })

  const selectedAssetTagIds = computed(() => {
    return normalizeFleetAssetTagIds(form.value.assetTagIds)
  })

  const selectedAssetTags = computed(() => {
    const selectedTagIdSet = new Set(selectedAssetTagIds.value)

    return (props.assetTags || []).filter((tag) => {
      return selectedTagIdSet.has(String(tag.id))
    })
  })

  const selectedAssetTagNames = computed(() => {
    return selectedAssetTags.value.map((tag) => tag.name).filter(Boolean)
  })

  const selectedAssetTagLabel = computed(() => {
    if (!selectedAssetTagNames.value.length) return "Sin etiquetas"

    return selectedAssetTagNames.value.join(", ")
  })

  const isAssetStepValid = computed(() => {
    return Boolean(form.value.name.trim() && form.value.displayName.trim())
  })

  const isDeviceStepValid = computed(() => {
    return Boolean(form.value.imei.trim())
  })

  const canSaveActivo = computed(() => {
    return Boolean(isAssetStepValid.value && isDeviceStepValid.value)
  })

  const requiredStatus = computed(() => [
    {
      label: "Activo",
      done: isAssetStepValid.value,
    },
    {
      label: "Dispositivo",
      done: isDeviceStepValid.value,
    },
  ])

  const summaryItems = computed(() => [
    {
      label: "Activo",
      value: form.value.displayName,
    },
    {
      label: "Tipo",
      value: selectedAssetType.value?.label,
    },
    {
      label: "Perfil",
      value: selectedOperationalProfile.value?.label,
    },
    {
      label: "Etiquetas",
      value: selectedAssetTagLabel.value,
    },
    {
      label: "Modelo",
      value: selectedTrackerModelLabel.value,
    },
    {
      label: "IMEI",
      value: form.value.imei,
    },
    {
      label: "Protocolo",
      value: form.value.protocol.toUpperCase(),
    },
    {
      label: "Ingreso",
      value: form.value.entryDate,
    },
    {
      label: "Odómetro",
      value: form.value.odometer,
    },
  ])

  const resetModal = () => {
    resetWizard()

    if (props.activo) {
      form.value = createFleetEditFormFromActivo(props.activo, trackerModelOptions.value)
      return
    }

    form.value = createEmptyFleetEditForm()
  }

  watch(
    () => [props.modelValue, props.activo],
    () => {
      if (props.modelValue) {
        resetModal()
      }
    },
    {
      immediate: true,
    },
  )

  watch(
    () => props.assetTags,
    (assetTags) => {
      if (!props.modelValue) return

      const availableTagIdSet = new Set(
        (assetTags || []).map((tag) => {
          return String(tag.id)
        }),
      )

      form.value.assetTagIds = normalizeFleetAssetTagIds(form.value.assetTagIds).filter((tagId) => {
        return availableTagIdSet.has(String(tagId))
      })
    },
    {
      deep: true,
    },
  )

  const isStepCompleted = (index) => {
    if (index === 0) {
      return isAssetStepValid.value
    }

    if (index === 1) {
      return selectedAssetTagIds.value.length > 0
    }

    if (index === 2) {
      return isDeviceStepValid.value
    }

    if (index === 3) {
      return Boolean(
        form.value.entryDate || form.value.deactivationDate || form.value.suspensionDate,
      )
    }

    if (index === 4) {
      return Boolean(form.value.dailyHourmeter || form.value.totalHourmeter || form.value.odometer)
    }

    return false
  }

  const closeModal = () => {
    emit("update:modelValue", false)
  }

  const selectAssetType = (assetType) => {
    const assetTypeOption = getAssetTypeOption(assetType)

    form.value.assetType = assetTypeOption.value
    form.value.assetTypeLabel = assetTypeOption.label
    form.value.mapIcon = getAssetTypeMapIcon(assetTypeOption.value)
  }

  const buildPayload = () => {
    return buildFleetEditPayload({
      form: {
        ...form.value,
        assetTagIds: normalizeFleetAssetTagIds(form.value.assetTagIds),
      },
      activo: props.activo,
      selectedTrackerModel: selectedTrackerModel.value,
      selectedTrackerModelLabel: selectedTrackerModelLabel.value,
    })
  }

  const submitForm = () => {
    if (!canSaveActivo.value || !props.activo) return

    emit("update-activo", {
      id: props.activo.id,
      data: buildPayload(),
    })

    closeModal()
  }

  return {
    steps,
    trackerModelOptions,
    modelosOcultos,
    assetTypeOptions,
    currentStep,
    currentStepConfig,
    progressWidth,
    goToStep,
    nextStep,
    previousStep,
    form,
    selectedTrackerModel,
    selectedTrackerModelLabel,
    selectedAssetType,
    selectedOperationalProfile,
    selectedAssetTagIds,
    selectedAssetTags,
    selectedAssetTagNames,
    selectedAssetTagLabel,
    canSaveActivo,
    requiredStatus,
    summaryItems,
    isStepCompleted,
    closeModal,
    selectAssetType,
    submitForm,
  }
}
