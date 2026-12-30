import { computed, ref, unref } from "vue"

import { getAssetTypeOption } from "../../../utils/activos/assetTypeOptions.js"
import { normalizeFleetAssetTagIds } from "../../../utils/activos/fleetAssetFormUtils.js"
import { horaDeAhora } from "../../../utils/formatoHora.js"

const emptyValue = (value) => {
  if (value === "" || value === null || value === undefined) return "-"

  return value
}

const formatKm = (value) => {
  if (value === "" || value === null || value === undefined) return "-"

  const numberValue = Number(value)

  if (!Number.isFinite(numberValue)) return String(value)

  return `${numberValue.toLocaleString("es-CL")} km`
}

export function useActivosCrud({
  activosDeLaEmpresa,
  customActivos = ref([]),
  deletedActivoIds = ref([]),
  editedActivos = ref({}),
  getNormalizedActivos,
  getMapActivos,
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
  createActivo,
  updateActivo,
  removeActivo,
}) {
  const showActivoModal = ref(false)
  const showEditActivoModal = ref(false)
  const editingActivo = ref(null)

  const cloneFleetSnapshot = (snapshot = []) => {
    return snapshot.map((activo) => {
      return {
        ...activo,
      }
    })
  }

  const getBaseActivos = () => {
    return unref(activosDeLaEmpresa) || []
  }

  const rawActivos = computed(() => {
    const deletedIds = new Set(deletedActivoIds.value.map((id) => String(id)))

    return [...customActivos.value, ...getBaseActivos()]
      .filter((activo) => {
        return !deletedIds.has(String(activo.id))
      })
      .map((activo) => {
        const editedActivo = editedActivos.value[String(activo.id)]

        return editedActivo
          ? {
              ...activo,
              ...editedActivo,
            }
          : activo
      })
  })

  const baseNormalizedActivos = computed(() => {
    return rawActivos.value.map((activo) => {
      const estado = activo.estado || "offline"

      return {
        ...activo,

        assetTagIds: normalizeFleetAssetTagIds(activo.assetTagIds),

        vehiculo:
          activo.vehiculo || activo.nombrePantalla || activo.displayName || activo.name || "-",

        name: activo.name || activo.vehiculo || "-",

        nombrePantalla: activo.nombrePantalla || activo.displayName || activo.vehiculo || "-",

        /*
         * Nada de esto se inventa. Antes, cuando el equipo no reportaba
         * un valor, la tabla mostraba uno fabricado a partir del indice
         * de la fila: un nombre de conductor sacado de una lista fija,
         * "62 km/h" para cualquiera en movimiento, `68 - index * 2` por
         * ciento de combustible y `125430 + index * 1820` km de
         * odometro. Se veian exactamente igual que una lectura real y no
         * habia forma de distinguirlos.
         *
         * Un equipo que no reporta un dato ahora muestra "-".
         */
        conductor: emptyValue(activo.conductor),

        velocidad: emptyValue(activo.velocidad),

        combustible: emptyValue(activo.combustible ?? activo.fuel),

        odometro: emptyValue(activo.odometro ?? activo.odometer),

        direccion: emptyValue(activo.direccion || activo.ubicacion),

        ignicion:
          activo.ignicion ??
          activo.ignition ??
          activo.contacto ??
          (estado === "moving" || estado === "idle"),

        ignition:
          activo.ignition ??
          activo.ignicion ??
          activo.contacto ??
          (estado === "moving" || estado === "idle"),

        contacto:
          activo.contacto ??
          activo.ignition ??
          activo.ignicion ??
          (estado === "moving" || estado === "idle"),

        digitalInput1:
          activo.digitalInput1 ??
          activo.input1 ??
          (estado === "moving" || estado === "idle" ? 1 : 0),

        digitalInput2: activo.digitalInput2 ?? activo.input2 ?? 0,

        input1:
          activo.input1 ??
          activo.digitalInput1 ??
          (estado === "moving" || estado === "idle" ? 1 : 0),

        input2: activo.input2 ?? activo.digitalInput2 ?? 0,

        ibutton: emptyValue(activo.ibutton),

        // El IMEI identifica al equipo para mandarle un comando o pedirle
        // el historial. Inventar uno a partir del indice de la fila era
        // arriesgar que alguien actuara sobre el equipo equivocado.
        imei: activo.imei || activo.deviceId || activo.identificador || "",

        protocol: activo.protocol || "-",

        trackerModel: activo.trackerModel || "-",

        trackerModelLabel: activo.trackerModelLabel || "-",

        trackerManufacturer: activo.trackerManufacturer || "-",

        descripcion: activo.descripcion || activo.description || "-",

        fechaIngreso: activo.fechaIngreso || activo.entryDate || "-",

        fechaBaja: activo.fechaBaja || activo.deactivationDate || "-",

        fechaSuspension: activo.fechaSuspension || activo.suspensionDate || "-",

        horometroDiario: emptyValue(activo.horometroDiario ?? activo.dailyHourmeter),

        horometroTotal: emptyValue(activo.horometroTotal ?? activo.totalHourmeter),
      }
    })
  })

  const createActivoId = () => {
    return `asset-${Date.now()}`
  }

  const getCurrentTimeLabel = () => {
    return horaDeAhora()
  }

  const buildActivoDataFromForm = (form = {}, fallbackActivo = {}) => {
    const displayName =
      form.displayName ||
      form.vehiculo ||
      form.nombrePantalla ||
      form.name ||
      fallbackActivo.vehiculo ||
      fallbackActivo.nombrePantalla ||
      fallbackActivo.name ||
      "Activo sin nombre"

    const name = form.name || fallbackActivo.name || displayName

    const odometerFromForm = form.odometer ?? form.odometro

    const assetTypeOption = getAssetTypeOption(
      form.assetType ||
        form.tipoActivo ||
        form.mapIcon ||
        form.markerIcon ||
        form.iconType ||
        fallbackActivo.assetType ||
        fallbackActivo.tipoActivo ||
        fallbackActivo.mapIcon,
    )

    // El icono propio va primero (30-12-2026, funcion a864202d).
    const mapIcon =
      form.iconoPropio ||
      form.mapIcon ||
      form.markerIcon ||
      form.iconType ||
      fallbackActivo.mapIcon ||
      fallbackActivo.markerIcon ||
      fallbackActivo.iconType ||
      assetTypeOption.mapIcon

    return {
      assetType: assetTypeOption.value,
      assetTypeLabel: assetTypeOption.label,

      tipoActivo: assetTypeOption.value,
      tipoActivoLabel: assetTypeOption.label,

      mapIcon,
      markerIcon: mapIcon,
      iconType: mapIcon,
      colorIcono: form.colorIcono || fallbackActivo.colorIcono || null,

      sucursalId: form.sucursalId || fallbackActivo.sucursalId || null,

      assetTagIds: normalizeFleetAssetTagIds(form.assetTagIds ?? fallbackActivo.assetTagIds),

      estado: form.estado || fallbackActivo.estado || "offline",

      vehiculo: displayName,

      name,

      nombrePantalla:
        form.displayName || form.nombrePantalla || fallbackActivo.nombrePantalla || displayName,

      trackerModel: form.trackerModel || fallbackActivo.trackerModel || "-",

      trackerModelLabel:
        form.trackerModelLabel || fallbackActivo.trackerModelLabel || form.trackerModel || "-",

      trackerManufacturer: form.trackerManufacturer || fallbackActivo.trackerManufacturer || "-",

      imei: form.imei || fallbackActivo.imei || "-",

      // La patente y las lecturas al instalar (tanda 10, 29-12-2026). Sin esto
      // el alta no las mandaba a la API: la patente escrita se perdia.
      patente: form.patente ?? fallbackActivo.patente ?? "",
      tieneCan: typeof form.tieneCan === "boolean" ? form.tieneCan : fallbackActivo.tieneCan,
      odometroInicialKm: form.odometroInicialKm ?? null,
      horometroInicialH: form.horometroInicialH ?? null,

      protocol: form.protocol || fallbackActivo.protocol || "tcp",

      descripcion: form.description || form.descripcion || fallbackActivo.descripcion || "-",

      fechaIngreso: form.entryDate || form.fechaIngreso || fallbackActivo.fechaIngreso || "-",

      fechaBaja: form.deactivationDate || form.fechaBaja || fallbackActivo.fechaBaja || "-",

      fechaSuspension:
        form.suspensionDate || form.fechaSuspension || fallbackActivo.fechaSuspension || "-",

      horometroDiario: emptyValue(
        form.dailyHourmeter ?? form.horometroDiario ?? fallbackActivo.horometroDiario,
      ),

      horometroTotal: emptyValue(
        form.totalHourmeter ?? form.horometroTotal ?? fallbackActivo.horometroTotal,
      ),

      odometro:
        form.odometer !== undefined && form.odometer !== null && form.odometer !== ""
          ? formatKm(form.odometer)
          : emptyValue(odometerFromForm ?? fallbackActivo.odometro),

      direccion:
        form.direccion ||
        form.ubicacion ||
        fallbackActivo.direccion ||
        "Última ubicación registrada",
    }
  }

  const openAddActivoModal = () => {
    activeSidebarSection.value = "activos"

    showEditActivoModal.value = false
    editingActivo.value = null
    showActivoModal.value = true
  }

  const handleAddActivo = async (form) => {
    const baseData = buildActivoDataFromForm(form, {
      // Recien dado de alta: todavia no mando nada (11-12-2026).
      estado: "nunca",
      direccion: "Ubicación pendiente de reporte GPS",
    })

    const newActivo = {
      id: createActivoId(),
      source: "custom",

      ...baseData,

      datosUlt:
        baseData.fechaIngreso && baseData.fechaIngreso !== "-"
          ? baseData.fechaIngreso
          : getCurrentTimeLabel(),

      choque: "-",

      conductor: "-",
      velocidad: "-",
      combustible: "-",
      ibutton: "-",

      lat: -33.4489 + customActivos.value.length * 0.002,

      lng: -70.6693 + customActivos.value.length * 0.002,
    }

    if (createActivo) {
      // Espera la API: si rechaza, el formulario sigue abierto con el error.
      try {
        await createActivo(newActivo)
      } catch (error) {
        form?.onResultado?.(error?.message || "No se pudo crear el activo")
        return
      }
      form?.onResultado?.(null)
    } else {
      customActivos.value = [newActivo, ...customActivos.value]
    }

    sectionSearch.value = {
      ...sectionSearch.value,
      activos: "",
    }

    statusFilter.value = "all"
    activeSidebarSection.value = "activos"
    selectedId.value = newActivo.id

    showActivoModal.value = false
    editingActivo.value = null

    await refreshMapLayout(true)
  }

  const openEditActivoModal = (activo) => {
    if (!activo) return

    selectedId.value = activo.id

    showActivoModal.value = false

    editingActivo.value = activo
    showEditActivoModal.value = true
  }

  const handleUpdateActivo = async (payload) => {
    const id = payload?.id ?? editingActivo.value?.id

    if (id === null || id === undefined) {
      return
    }

    /*
     * EL FORMULARIO DE EDICIÓN (17-12-2026) manda `cuerpo` --lo que cambió,
     * con los nombres de la API-- y espera el resultado en `onResultado`:
     * null si se guardó, el mensaje si la API lo rechazó. Antes se
     * rearmaba el activo de la pantalla y se mandaba eso: el nombre, el
     * estanque y las marcas de medición no llegaban.
     */
    if (payload?.cuerpo && updateActivo) {
      try {
        await updateActivo(id, payload.cuerpo)
        payload.onResultado?.(null)
        selectedId.value = id
        showEditActivoModal.value = false
        editingActivo.value = null
        await refreshMapLayout(true)
      } catch (error) {
        payload.onResultado?.(error?.message || "No se pudo guardar el activo")
      }
      return
    }

    const normalizedActivos = getNormalizedActivos?.() || []

    const baseActivo =
      normalizedActivos.find((activo) => {
        return String(activo.id) === String(id)
      }) ||
      editingActivo.value ||
      {}

    const form = payload?.data || payload?.form || payload || {}

    const data = buildActivoDataFromForm(form, baseActivo)

    delete data.estado
    delete data.direccion

    if (updateActivo) {
      // El error ya quedó anotado en la consola con su causa.
      await Promise.resolve(updateActivo(id, data)).catch(() => {})
    } else {
      editedActivos.value = {
        ...editedActivos.value,

        [String(id)]: data,
      }
    }

    selectedId.value = id

    showEditActivoModal.value = false
    editingActivo.value = null

    await refreshMapLayout(true)
  }

  const openTerminalModal = (activo) => {
    if (!activo) return

    selectedId.value = activo.id

    openFleetTerminalModal(activo)
  }

  const deleteActivo = async (activo) => {
    if (!activo?.id) return

    const activoName = activo.vehiculo || activo.name || activo.id

    const confirmed = await openConfirmDialog({
      title: "Eliminar activo",

      message: `¿Seguro que deseas eliminar "${activoName}"?`,

      detail: "El activo se quitará de la lista y del mapa en esta sesión.",

      confirmLabel: "Eliminar",
      cancelLabel: "Cancelar",
      variant: "danger",
    })

    if (!confirmed) return

    if (removeActivo) {
      removeActivo(activo.id)
    } else {
      customActivos.value = customActivos.value.filter((item) => {
        return String(item.id) !== String(activo.id)
      })

      if (
        !deletedActivoIds.value.some((id) => {
          return String(id) === String(activo.id)
        })
      ) {
        deletedActivoIds.value = [...deletedActivoIds.value, activo.id]
      }

      const nextEditedActivos = {
        ...editedActivos.value,
      }

      delete nextEditedActivos[String(activo.id)]

      editedActivos.value = nextEditedActivos
    }

    removeTerminalHistory(activo)

    if (String(selectedId.value) === String(activo.id)) {
      const mapActivos = getMapActivos?.() || []

      const nextActivo = mapActivos.find((item) => {
        return String(item.id) !== String(activo.id)
      })

      selectedId.value = nextActivo?.id || null
    }

    if (String(editingActivo.value?.id) === String(activo.id)) {
      showEditActivoModal.value = false
      editingActivo.value = null
    }

    if (String(terminalActivo.value?.id) === String(activo.id)) {
      closeTerminalModal()
    }

    await refreshMapLayout(true)
  }

  const handleDeviceAction = async ({ action, activo }) => {
    if (!activo) return

    selectedId.value = activo.id

    if (action === "edit-device") {
      openEditActivoModal(activo)
      return
    }

    if (action === "open-terminal") {
      openTerminalModal(activo)
      return
    }

    if (action === "delete-device") {
      await deleteActivo(activo)
    }
  }

  return {
    rawActivos,
    baseNormalizedActivos,

    showActivoModal,
    showEditActivoModal,
    editingActivo,

    cloneFleetSnapshot,

    openAddActivoModal,
    handleAddActivo,

    openEditActivoModal,
    handleUpdateActivo,

    openTerminalModal,

    deleteActivo,
    handleDeviceAction,
  }
}
