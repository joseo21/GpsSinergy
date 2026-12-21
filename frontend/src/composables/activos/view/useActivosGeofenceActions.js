import { unref } from "vue"

import { normalizeId } from "../../../utils/idUtils.js"
import { errorDeEdicionDeGeocerca } from "../../../utils/activos/edicionDeGeocerca.js"

const getGeofenceAuditName = (geofence = {}) => {
  return geofence?.name || geofence?.nombre || geofence?.id || "Geocerca"
}

const normalizeGeofenceIdList = (geofenceIds = []) => {
  if (!Array.isArray(geofenceIds)) return []

  const normalizedIds = []
  const seenIds = new Set()

  geofenceIds.forEach((geofenceId) => {
    const normalizedId = normalizeId(
      geofenceId && typeof geofenceId === "object" ? geofenceId.id : geofenceId,
    )

    if (!normalizedId || seenIds.has(normalizedId)) return

    seenIds.add(normalizedId)
    normalizedIds.push(normalizedId)
  })

  return normalizedIds
}

export function useActivosGeofenceActions({
  activeSidebarSection,
  canEditGeofences,
  createGeofence,
  createGeofenceGroup,
  deleteGeofence,
  deleteGeofences,
  deleteGeofenceGroup,
  geofences,
  geofenceGroups,
  importGeofences,
  checkGeofenceImport,
  mapPanelRef,
  recordAudit,
  refreshMapLayout,
  renameGeofenceGroup,
  assignGeofencesToGroup,
  selectedGeofenceId,
  selectSidebarGeofence,
  updateGeofence,
}) {
  const handleSidebarGeofenceSelected = async (geofence) => {
    const isSameSelectedGeofence =
      normalizeId(selectedGeofenceId.value) === normalizeId(geofence?.id)

    await selectSidebarGeofence(geofence)

    if (!geofence) return

    if (isSameSelectedGeofence) {
      mapPanelRef.value?.focusGeofenceSelection?.(geofence)
    }
  }

  const handleSidebarGeofenceEdit = (geofence) => {
    if (!geofence?.id || !unref(canEditGeofences)) return

    selectedGeofenceId.value = geofence.id
    activeSidebarSection.value = "geocercas"

    mapPanelRef.value?.editGeofenceSelection?.(geofence)
  }

  const handleGeofenceCreated = async (geofence) => {
    if (!unref(canEditGeofences)) return

    const createdGeofence = await createGeofence(geofence)

    if (!createdGeofence) return

    selectedGeofenceId.value = createdGeofence.id

    recordAudit({
      module: "geocercas",
      action: "geofence:create",
      entityType: "geocerca",
      entityName: getGeofenceAuditName(createdGeofence),
      description: "Se creo una geocerca.",
      metadata: {
        geofenceId: createdGeofence.id,
        type: createdGeofence.type,
      },
    })

    await refreshMapLayout(true)
  }

  const handleGeofenceUpdated = async (updatedGeofence, { onResultado = () => {} } = {}) => {
    if (!unref(canEditGeofences)) {
      onResultado({ ok: false, mensaje: "No tienes permiso para editar geocercas.", campo: "" })
      return
    }

    let geofence
    try {
      geofence = await updateGeofence(updatedGeofence)
    } catch (e) {
      onResultado({ ok: false, ...errorDeEdicionDeGeocerca(e) })
      return
    }

    if (!geofence) {
      onResultado({ ok: false, ...errorDeEdicionDeGeocerca(null) })
      return
    }

    onResultado({ ok: true })

    recordAudit({
      module: "geocercas",
      action: "geofence:update",
      entityType: "geocerca",
      entityName: getGeofenceAuditName(geofence),
      description: "Se actualizo una geocerca.",
      metadata: {
        geofenceId: geofence.id,
        type: geofence.type,
      },
    })
  }

  const handleGeofenceDeleted = async (geofenceId) => {
    if (!unref(canEditGeofences)) return

    const geofence = geofences.value.find((item) => {
      return normalizeId(item.id) === normalizeId(geofenceId)
    })

    const borrada = await deleteGeofence(geofenceId)

    // El mapa ya quito la capa al emitir el evento, sin esperar al
    // servidor. Si el borrado fallo hay que redibujar, o la geocerca
    // desaparece de la vista y reaparece sola en la proxima recarga.
    if (!borrada) {
      await refreshMapLayout(true)
      return
    }

    recordAudit({
      module: "geocercas",
      action: "geofence:delete",
      entityType: "geocerca",
      entityName: getGeofenceAuditName(geofence),
      severity: "warning",
      description: "Se elimino una geocerca.",
      metadata: {
        geofenceId,
      },
    })

    if (normalizeId(selectedGeofenceId.value) === normalizeId(geofenceId)) {
      selectedGeofenceId.value = null
    }

    await refreshMapLayout(true)
  }

  const handleGeofencesDeleted = async (geofenceIds = []) => {
    if (!unref(canEditGeofences)) return

    const targetIds = normalizeGeofenceIdList(geofenceIds)

    if (!targetIds.length) return

    const targetIdSet = new Set(targetIds)
    const targetGeofences = geofences.value.filter((geofence) => {
      return targetIdSet.has(normalizeId(geofence.id))
    })

    if (!targetGeofences.length) return

    // deleteGeofences devuelve solo lo que el servidor confirmo: si
    // alguna falla, no se audita como borrada.
    const deletedIds = await deleteGeofences(targetIds)

    const deletedIdSet = new Set(deletedIds.map((geofenceId) => normalizeId(geofenceId)))
    const deletedGeofences = targetGeofences.filter((geofence) => {
      return deletedIdSet.has(normalizeId(geofence.id))
    })

    if (!deletedGeofences.length) return

    recordAudit({
      module: "geocercas",
      action: "geofence:delete-bulk",
      entityType: "geocerca",
      entityName: "Eliminacion multiple de geocercas",
      severity: "warning",
      description: `Se eliminaron ${deletedGeofences.length} geocercas.`,
      metadata: {
        count: deletedGeofences.length,
        geofenceIds: deletedGeofences.map((geofence) => geofence.id),
        geofenceNames: deletedGeofences.map((geofence) => getGeofenceAuditName(geofence)),
      },
    })

    if (deletedIdSet.has(normalizeId(selectedGeofenceId.value))) {
      selectedGeofenceId.value = null
    }

    await refreshMapLayout(true)
  }

  const handleGeofenceGroupCreated = async (groupName) => {
    if (!unref(canEditGeofences) || typeof createGeofenceGroup !== "function") return null

    const group = await createGeofenceGroup(groupName)

    if (!group) return null

    activeSidebarSection.value = "geocercas"

    recordAudit({
      module: "geocercas",
      action: "geofence-group:create",
      entityType: "grupo de geocercas",
      entityName: group.name,
      description: "Se creo un grupo de geocercas.",
      metadata: {
        groupId: group.id,
        groupName: group.name,
      },
    })

    return group
  }

  const handleGeofenceGroupDeleted = async (groupIdOrName) => {
    if (!unref(canEditGeofences) || typeof deleteGeofenceGroup !== "function") return

    const group = geofenceGroups?.value?.find((item) => {
      return normalizeId(item.id) === normalizeId(groupIdOrName) || item.name === groupIdOrName
    })

    const deleted = await deleteGeofenceGroup(groupIdOrName)

    if (!deleted) return

    recordAudit({
      module: "geocercas",
      action: "geofence-group:delete",
      entityType: "grupo de geocercas",
      entityName: group?.name || "Grupo de geocercas",
      severity: "warning",
      description: "Se elimino un grupo de geocercas. Las geocercas quedaron sin grupo.",
      metadata: {
        groupId: group?.id || groupIdOrName,
        groupName: group?.name || groupIdOrName,
      },
    })

    await refreshMapLayout(true)
  }

  const handleGeofenceGroupRenamed = async ({ groupIdOrName, name } = {}) => {
    if (!unref(canEditGeofences) || typeof renameGeofenceGroup !== "function") return

    const previousGroup = geofenceGroups?.value?.find((item) => {
      return normalizeId(item.id) === normalizeId(groupIdOrName) || item.name === groupIdOrName
    })

    const renamedGroup = await renameGeofenceGroup({
      groupIdOrName,
      name,
    })

    if (!renamedGroup) return

    recordAudit({
      module: "geocercas",
      action: "geofence-group:rename",
      entityType: "grupo de geocercas",
      entityName: renamedGroup.name,
      description: "Se renombro un grupo de geocercas.",
      metadata: {
        groupId: renamedGroup.id,
        previousGroupName: previousGroup?.name || groupIdOrName,
        groupName: renamedGroup.name,
      },
    })

    await refreshMapLayout(true)
  }

  /*
   * AGREGAR O QUITAR VARIAS GEOCERCAS DE UN GRUPO.
   *
   * LA AUDITORÍA LA ESCRIBE EL SERVIDOR --es él quien sabe qué reglas de
   * alerta cambiaron de alcance-- así que acá sólo se registra el acto
   * local, igual que el resto de este composable. Y el resultado vuelve
   * por el `onResultado` del evento, porque es lo que el panel tiene que
   * poder decir: qué reglas se ampliaron solas.
   */
  const handleGeofencesAssignedToGroup = async ({
    groupId,
    geofenceIds,
    accion,
    onResultado,
  } = {}) => {
    if (!unref(canEditGeofences) || typeof assignGeofencesToGroup !== "function") {
      if (typeof onResultado === "function") onResultado(null)

      return
    }

    const ids = normalizeGeofenceIdList(geofenceIds)
    const r = ids.length ? await assignGeofencesToGroup(groupId, ids, accion) : null

    if (typeof onResultado === "function") onResultado(r)
    if (!r) return

    recordAudit({
      module: "geocercas",
      action: accion === "quitar" ? "geofence-group:remove" : "geofence-group:add",
      entityType: "grupo de geocercas",
      entityName: r.grupo || String(groupId),
      description:
        accion === "quitar"
          ? `Se quitaron ${ids.length} geocercas de un grupo.`
          : `Se agregaron ${ids.length} geocercas a un grupo.`,
      metadata: {
        groupId,
        geofences: ids.length,
        reglas: (r.reglas || []).map((x) => x.nombre),
      },
    })

    await refreshMapLayout(true)
  }

  const handleGeofenceExported = ({ count = 0, format = "" } = {}) => {
    recordAudit({
      module: "geocercas",
      action: "geofence:export",
      entityType: "geocerca",
      entityName: "Exportacion de geocercas",
      description: `Se exportaron ${count} geocercas en formato ${String(format).toUpperCase()}.`,
      metadata: {
        count,
        format,
      },
    })
  }

  const handleGeofencesImported = async ({
    fileName = "",
    format = "",
    geofences: payload = [],
    revisar = false,
    duplicados = "omitir",
    onRevision,
    onResult,
  }) => {
    // PRIMER PASO (14-12-2026): cuales ya existen. El panel decide con eso si
    // pregunta «Omitir / Reemplazar / Crear de todos modos».
    if (revisar) {
      const revision = unref(canEditGeofences) && typeof checkGeofenceImport === "function"
        ? await checkGeofenceImport(payload)
        : null
      onRevision?.(revision)
      return
    }

    if (!unref(canEditGeofences) || typeof importGeofences !== "function") {
      onResult?.({
        importedCount: 0,
        parsedCount: payload.length,
      })
      return
    }

    const importedGeofences = await importGeofences(payload, { duplicados })
    const resumen = importedGeofences.resumen || null

    if (!importedGeofences.length) {
      onResult?.({
        importedCount: 0,
        parsedCount: payload.length,
        resumen,
      })
      return
    }

    const firstImportedGeofence = importedGeofences[0]

    selectedGeofenceId.value = firstImportedGeofence.id
    activeSidebarSection.value = "geocercas"

    recordAudit({
      module: "geocercas",
      action: "geofence:import",
      entityType: "geocerca",
      entityName: "Importacion de geocercas",
      description: `Se importaron ${importedGeofences.length} geocercas desde ${fileName || "archivo"}.`,
      metadata: {
        count: importedGeofences.length,
        fileName,
        format,
      },
    })

    try {
      await refreshMapLayout(true)
      mapPanelRef.value?.focusGeofenceSelection?.(firstImportedGeofence)
    } finally {
      onResult?.({
        importedCount: importedGeofences.length,
        parsedCount: payload.length,
        resumen,
      })
    }
  }

  return {
    handleGeofenceCreated,
    handleGeofenceDeleted,
    handleGeofencesDeleted,
    handleGeofenceExported,
    handleGeofenceGroupCreated,
    handleGeofenceGroupDeleted,
    handleGeofenceGroupRenamed,
    handleGeofencesAssignedToGroup,
    handleGeofencesImported,
    handleGeofenceUpdated,
    handleSidebarGeofenceEdit,
    handleSidebarGeofenceSelected,
  }
}
