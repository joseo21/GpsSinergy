import { computed, ref, watch } from "vue"
import { campoDelError, cuerpoDeEdicionDeActivo } from "../../../utils/activos/edicionDeActivo.js"

import {
  createEmptyFleetEditForm,
  createFleetEditFormFromActivo,
  fleetCreateFormSteps,
  fleetAssetTypeOptions,
  fleetTrackerModelOptions,
  normalizeFleetAssetTagIds,
} from "../../../utils/activos/fleetAssetFormUtils.js"
import { getAssetTypeMapIcon, getAssetTypeOption } from "../../../utils/activos/assetTypeOptions.js"
import { getOperationalProfile } from "../../../utils/activos/operationalProfileOptions.js"
import { avisosDeFicha, fechaDeAlta, normalizarPatente, primerFaltante } from "../../../utils/activos/fichaDelActivo.js"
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

  // UN SOLO «NOMBRE» (29-12-2026): la API guarda un nombre.
  const isAssetStepValid = computed(() => {
    return Boolean(String(form.value.displayName || "").trim())
  })

  // Los avisos contra la flota de la empresa: nombre repetido (no bloquea) y
  // patente repetida (la API la rechaza con 409).
  const avisos = computed(() => avisosDeFicha({
    nombre: form.value.displayName,
    patente: form.value.patente,
    id: props.activo?.id,
    empresa: props.activo?.companyId,
    activos: props.activos,
  }))
  const fechaDeAltaTexto = computed(() => fechaDeAlta(props.activo?.fechaIngreso))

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
      label: "Patente",
      value: normalizarPatente(form.value.patente) || "Sin patente",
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
      label: "Alta",
      value: fechaDeAltaTexto.value,
    },
  ])

  // Lo que vino del servidor, para mandar SOLO lo que cambió, y el estado
  // del guardado: el formulario espera la respuesta (17-12-2026).
  const formOriginal = ref({})
  const guardando = ref(false)
  const errorDeGuardado = ref("")
  const campoConError = ref("")

  const resetModal = () => {
    resetWizard()
    guardando.value = false
    errorDeGuardado.value = ""
    campoConError.value = ""

    if (props.activo) {
      form.value = createFleetEditFormFromActivo(props.activo, trackerModelOptions.value)
      formOriginal.value = createFleetEditFormFromActivo(props.activo, trackerModelOptions.value)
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

  /*
   * GUARDAR ESPERA LA RESPUESTA (17-12-2026). Antes cerraba al emitir: si la
   * API rechazaba (un IMEI repetido, por ejemplo), el formulario ya no estaba
   * y lo escrito se perdía, con el error solo en la consola. Ahora se queda
   * abierto, el error va arriba y junto a su campo, y se abre el paso donde
   * está ese campo para que no quede fuera de la vista.
   */
  const PASO_DEL_CAMPO = { displayName: 0, patente: 0, capacidadEstanqueL: 0, imei: 2 }
  // «GUARDAR CAMBIOS» ESTA EN TODOS LOS PASOS (29-12-2026): si falta algo,
  // dice que y abre el paso donde esta, en vez de quedar apagado sin explicar.
  const submitForm = () => {
    if (!props.activo || guardando.value) return
    const falta = primerFaltante(form.value)
    if (falta) {
      errorDeGuardado.value = falta.mensaje
      campoConError.value = falta.campo
      currentStep.value = falta.paso
      return
    }
    if (avisos.value.patenteRepetida) {
      errorDeGuardado.value = `La patente ${normalizarPatente(form.value.patente)} ya la tiene «${avisos.value.patenteRepetida}» en esta empresa.`
      campoConError.value = "patente"
      currentStep.value = 0
      return
    }

    const cuerpo = cuerpoDeEdicionDeActivo(form.value, formOriginal.value)
    if (!Object.keys(cuerpo).length) {
      closeModal()
      return
    }
    guardando.value = true
    errorDeGuardado.value = ""
    campoConError.value = ""
    emit("update-activo", {
      id: props.activo.id,
      cuerpo,
      onResultado: (error) => {
        guardando.value = false
        if (!error) {
          closeModal()
          return
        }
        errorDeGuardado.value = String(error)
        campoConError.value = campoDelError(error)
        const paso = PASO_DEL_CAMPO[campoConError.value]
        if (paso !== undefined) currentStep.value = paso
      },
    })
  }

  return {
    avisos,
    fechaDeAltaTexto,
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
    guardando,
    errorDeGuardado,
    campoConError,
  }
}
