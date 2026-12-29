import { computed, ref, watch } from "vue"
import { campoDelError } from "../../../utils/activos/edicionDeActivo.js"
import { avisosDeFicha, normalizarPatente, primerFaltante } from "../../../utils/activos/fichaDelActivo.js"

import {
  buildFleetCreatePayload,
  createEmptyFleetCreateForm,
  fleetAssetTypeOptions,
  fleetCreateFormSteps,
  fleetTrackerModelOptions,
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

export function useFleetCreateForm({ props, emit }) {
  const steps = fleetCreateFormSteps
  /*
   * Los modelos que se ofrecen salen del DICCIONARIO, no del catalogo
   * escrito a mano. Dar de alta un equipo con un modelo sin diccionario no
   * rompe nada visible --conecta, reporta, aparece en el mapa-- pero ninguno
   * de sus IO se traduce y sus reportes salen vacios. Ver
   * `utils/activos/modelosConDiccionario.js`.
   */
  const { definiciones } = useIoDefinitions()

  cargarDefinicionesIo()

  const trackerModelOptions = computed(() =>
    opcionesDeModelo({
      definiciones: definiciones.value,
      catalogo: fleetTrackerModelOptions,
    }),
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

  const createFormState = () => {
    const emptyForm = createEmptyFleetCreateForm()

    return {
      ...emptyForm,
      /*
       * El IMEI puede venir puesto cuando el alta se abre desde el panel de
       * equipos rechazados: ese es el 90 % de los casos, y hacer que alguien
       * copie quince digitos a mano es como se tipea uno mal.
       */
      imei: String(props.imeiInicial || emptyForm.imei || ""),
      assetTagIds: Array.isArray(emptyForm.assetTagIds) ? [...emptyForm.assetTagIds] : [],
    }
  }

  const form = ref(createFormState())

  const selectedTrackerModel = computed(() => {
    return trackerModelOptions.value.find((option) => option.value === form.value.trackerModel) || null
  })

  const selectedTrackerModelLabel = computed(() => {
    if (!selectedTrackerModel.value) return ""

    return `${selectedTrackerModel.value.manufacturer} ${selectedTrackerModel.value.label}`
  })

  const selectedAssetType = computed(() => {
    return getAssetTypeOption(form.value.assetType || form.value.mapIcon)
  })

  const selectedOperationalProfile = computed(() => {
    return getOperationalProfile(selectedAssetType.value?.value)
  })

  const activeAssetTagOptions = computed(() => {
    return (props.assetTags || []).filter((tag) => tag.active !== false)
  })

  const selectedAssetTagIds = computed(() => {
    if (!Array.isArray(form.value.assetTagIds)) return []

    return form.value.assetTagIds.map((tagId) => String(tagId))
  })

  const selectedAssetTags = computed(() => {
    const selectedIds = new Set(selectedAssetTagIds.value)

    return activeAssetTagOptions.value.filter((tag) => {
      return selectedIds.has(String(tag.id))
    })
  })

  const selectedAssetTagNames = computed(() => {
    return selectedAssetTags.value.map((tag) => tag.name)
  })

  const selectedAssetTagLabel = computed(() => {
    if (!selectedAssetTagNames.value.length) {
      return "Sin etiquetas"
    }

    return selectedAssetTagNames.value.join(" · ")
  })

  // UN SOLO «NOMBRE» (29-12-2026).
  const isAssetStepValid = computed(() => {
    return Boolean(String(form.value.displayName || "").trim())
  })

  const avisos = computed(() => avisosDeFicha({
    nombre: form.value.displayName,
    patente: form.value.patente,
    empresa: props.empresa,
    activos: props.activos,
  }))

  const isDeviceStepValid = computed(() => {
    return Boolean(form.value.trackerModel && form.value.imei.trim())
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
      value: form.value.protocol?.toUpperCase() || "",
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

  // El guardado espera la respuesta de la API (17-12-2026).
  const guardando = ref(false)
  const errorDeGuardado = ref("")
  const campoConError = ref("")

  const resetModal = () => {
    resetWizard()
    form.value = createFormState()
    guardando.value = false
    errorDeGuardado.value = ""
    campoConError.value = ""
  }

  watch(
    () => props.modelValue,
    (isOpen) => {
      if (isOpen) resetModal()
    },
  )

  // El aviso de un campo se va cuando se corrige ese campo (o se marca CAN).
  watch(
    () => [form.value[campoConError.value], form.value.tieneCan],
    ([valor, tieneCan]) => {
      if (campoConError.value !== "odometroInicial") return
      if (tieneCan || (valor !== "" && valor != null)) {
        campoConError.value = ""
        errorDeGuardado.value = ""
      }
    },
  )

  watch(
    () => form.value.trackerModel,
    (trackerModel) => {
      if (!trackerModel) {
        form.value.imei = ""
      }
    },
  )

  watch(
    activeAssetTagOptions,
    (tags) => {
      if (!Array.isArray(form.value.assetTagIds)) {
        form.value.assetTagIds = []
        return
      }

      const validTagIds = new Set(tags.map((tag) => String(tag.id)))

      form.value.assetTagIds = form.value.assetTagIds.filter((tagId) => {
        return validTagIds.has(String(tagId))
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

  const buildPayload = () => {
    return buildFleetCreatePayload({
      form: form.value,
      selectedTrackerModel: selectedTrackerModel.value,
      selectedTrackerModelLabel: selectedTrackerModelLabel.value,
    })
  }

  /*
   * CREAR ESPERA LA RESPUESTA (17-12-2026): con un IMEI repetido el
   * formulario se cerraba igual y lo escrito se perdía. Ahora se queda
   * abierto, en el paso del campo con el error.
   */
  const PASO_DEL_CAMPO = { displayName: 0, patente: 0, capacidadEstanqueL: 0, imei: 2 }
  // «Crear activo» en todos los pasos (29-12-2026): si falta algo, lo dice y
  // abre el paso donde esta.
  const submitForm = () => {
    if (guardando.value) return
    const falta = primerFaltante(form.value, { pideModelo: true, pasoAlta: steps.findIndex((p) => p.key === "alta") })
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

    guardando.value = true
    errorDeGuardado.value = ""
    campoConError.value = ""
    emit("add-activo", {
      ...buildPayload(),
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

    activeAssetTagOptions,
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
