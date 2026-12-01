/**
 * ADMINISTRAR ETIQUETAS DE ACTIVOS: crear, editar, borrar y aplicar su
 * lista de equipos.
 *
 * Vivia dentro de `ActivosView.vue` --adaptador, dos normalizadores, la
 * sincronizacion de asignaciones y tres manejadores con auditoria--
 * porque la pantalla era una solapa del panel de flota. Al mudarse a
 * Configuracion (20-10-2026) eso se saco de la vista en vez de
 * copiarse: una copia de la sincronizacion se separa sola, y lo que se
 * pierde cuando se separa es la AUDITORIA, que es justamente para lo
 * que existe.
 *
 * `ActivosView` sigue leyendo las etiquetas para el alta y la edicion de
 * un vehiculo, asi que conserva su propio adaptador. Lo que ya no tiene
 * es la administracion.
 */

import { avisarPedido } from "../../../utils/red/pedidoCortado.js"
import { computed } from "vue"

import { useAccessControl } from "../../auth/useAccessControl.js"
import { useAuditTrail } from "../../audit/useAuditTrail.js"
import { createApiAssetTagsAdapter } from "../../../services/activos/apiAssetTagsAdapter.js"
import { useActivosService } from "../../../services/activos/useActivosService.js"
import { normalizeId } from "../../../utils/idUtils.js"

const normalizeAssetTagIds = (assetTagIds = []) => {
  if (!Array.isArray(assetTagIds)) return []

  return [
    ...new Set(
      assetTagIds
        .map((assetTagId) => {
          return String(assetTagId ?? "").trim()
        })
        .filter(Boolean),
    ),
  ]
}

const normalizeAssetIds = (assetIds = []) => {
  if (!Array.isArray(assetIds)) return []

  return [
    ...new Set(
      assetIds
        .map((assetId) => {
          return normalizeId(assetId)
        })
        .filter(Boolean),
    ),
  ]
}

export function useAssetTagsAdmin({ activeCompanyId, canManageAssetTags }) {
  const { visibleAssets } = useAccessControl()
  const { recordAudit } = useAuditTrail()
  const { assetTags, createAssetTag, updateAssetTag, deleteAssetTag } = createApiAssetTagsAdapter()
  const { updateActivo: updateActivoRecord } = useActivosService()

  const etiquetasDeLaEmpresa = computed(() => {
    if (!activeCompanyId.value) return []

    return assetTags.value.filter((tag) => {
      return String(tag.companyId) === activeCompanyId.value && tag.active !== false
    })
  })

  /** Los activos reales de la empresa, ya acotados por permisos en el servidor. */
  const activosDeLaEmpresa = computed(() => {
    if (!activeCompanyId.value) return []

    return visibleAssets.value.filter((activo) => {
      return String(activo.companyId) === activeCompanyId.value
    })
  })

  /**
   * Aplica la lista de equipos de una etiqueta. Cada cambio es un PATCH a
   * /api/assets, asi que se espera: mientras esto vivia en el mock la
   * asignacion era sincrona y `updatedAssetIds` contaba promesas, que
   * siempre son verdaderas, de modo que la auditoria informaba equipos que
   * podian no haberse guardado.
   *
   * Van de a uno y en serie a proposito: son pocos por etiqueta y cada
   * PATCH recarga el catalogo de acceso.
   */
  const syncAssetTagAssignments = async (assetTagId, selectedAssetIds = []) => {
    const normalizedAssetTagId = String(assetTagId ?? "").trim()

    if (!normalizedAssetTagId) {
      return {
        updatedAssetIds: [],
        assignedAssetIds: [],
      }
    }

    const selectedAssetIdSet = new Set(normalizeAssetIds(selectedAssetIds))
    const updatedAssetIds = []
    const fallidos = []

    for (const activo of activosDeLaEmpresa.value) {
      const activoId = normalizeId(activo?.id)

      if (!activoId) continue

      const currentAssetTagIds = normalizeAssetTagIds(activo.assetTagIds)
      const hasAssetTag = currentAssetTagIds.includes(normalizedAssetTagId)
      const shouldHaveAssetTag = selectedAssetIdSet.has(activoId)

      if (hasAssetTag === shouldHaveAssetTag) continue

      const nextAssetTagIds = shouldHaveAssetTag
        ? normalizeAssetTagIds([...currentAssetTagIds, normalizedAssetTagId])
        : currentAssetTagIds.filter((currentAssetTagId) => {
            return currentAssetTagId !== normalizedAssetTagId
          })

      try {
        const updatedActivo = await updateActivoRecord(activo.id, {
          assetTagIds: nextAssetTagIds,
        })

        if (updatedActivo) updatedAssetIds.push(activoId)
      } catch (error) {
        avisarPedido(`[etiquetas] ${activoId}: no se pudo asignar:`, error)
        fallidos.push(activo)
      }
    }

    return {
      updatedAssetIds,
      assignedAssetIds: Array.from(selectedAssetIdSet),
      fallidos,
    }
  }

  /*
   * EL RESULTADO VUELVE A QUIEN GUARDO (11-11-2026): por `onResultado`,
   * porque un emit no devuelve nada. Antes el editor se cerraba al emitir
   * y una falla --de la etiqueta o de un activo al asignarla-- quedaba en
   * la consola: lo escrito se perdia y nadie se enteraba. Ahora el editor
   * espera la respuesta y, si algo fallo, sigue abierto diciendo que.
   */
  const informar = (payload, resultado) => {
    payload?.onResultado?.(resultado)
    return resultado
  }
  const fraseDeFallidos = (fallidos = []) =>
    fallidos.length
      ? `La etiqueta se guardó, pero ${fallidos.length === 1 ? "1 activo no se pudo asignar" : `${fallidos.length} activos no se pudieron asignar`}: ${fallidos.slice(0, 5).map((a) => a.vehiculo || a.name || a.id).join(", ")}${fallidos.length > 5 ? "…" : ""}. Volvé a guardar para reintentar.`
      : ""

  const handleAssetTagCreate = async (payload = {}) => {
    if (!canManageAssetTags.value || !activeCompanyId.value) {
      return informar(payload, { ok: false, mensaje: "No tenés permiso para crear etiquetas." })
    }

    const name = String(payload.name || "").trim()

    if (!name) return informar(payload, { ok: false, mensaje: "Escribí un nombre." })

    const { assetIds = [], onResultado: _onResultado, ...assetTagPayload } = payload

    let createdTag
    try {
      createdTag = await createAssetTag({
        ...assetTagPayload,
        companyId: activeCompanyId.value,
        name,
      })
    } catch (error) {
      return informar(payload, { ok: false, mensaje: `No se pudo crear la etiqueta: ${error?.message || error}` })
    }

    if (!createdTag) return informar(payload, { ok: false, mensaje: "No se pudo crear la etiqueta." })

    const assignmentResult = await syncAssetTagAssignments(createdTag.id, assetIds)

    recordAudit({
      module: "activos",
      action: "asset-tag:create",
      entityType: "asset-tag",
      entityName: createdTag.name,
      description: "Se creo una etiqueta de activos.",
      metadata: {
        assetTagId: createdTag.id,
        assignedAssetIds: assignmentResult.assignedAssetIds,
        updatedAssetIds: assignmentResult.updatedAssetIds,
      },
    })

    return informar(payload, {
      ok: !assignmentResult.fallidos.length,
      creada: true,
      mensaje: fraseDeFallidos(assignmentResult.fallidos),
    })
  }

  const handleAssetTagUpdate = async (payload = {}) => {
    if (!canManageAssetTags.value) {
      return informar(payload, { ok: false, mensaje: "No tenés permiso para editar etiquetas." })
    }

    const assetTagId = payload.id

    if (assetTagId === null || assetTagId === undefined) return informar(payload, { ok: false, mensaje: "" })

    let updatedTag
    try {
      updatedTag = await updateAssetTag(assetTagId, payload.changes || {})
    } catch (error) {
      return informar(payload, { ok: false, mensaje: `No se pudo guardar la etiqueta: ${error?.message || error}` })
    }

    if (!updatedTag) return informar(payload, { ok: false, mensaje: "No se pudo guardar la etiqueta." })

    const hasAssetAssignments = Array.isArray(payload.assetIds)

    const assignmentResult = hasAssetAssignments
      ? await syncAssetTagAssignments(assetTagId, payload.assetIds)
      : {
          updatedAssetIds: [],
          assignedAssetIds: [],
          fallidos: [],
        }

    recordAudit({
      module: "activos",
      action: "asset-tag:update",
      entityType: "asset-tag",
      entityName: updatedTag.name,
      description: "Se actualizo una etiqueta de activos.",
      metadata: {
        assetTagId: updatedTag.id,
        changedFields: Object.keys(payload.changes || {}),
        assetAssignmentsChanged: assignmentResult.updatedAssetIds.length > 0,
        assignedAssetIds: hasAssetAssignments ? assignmentResult.assignedAssetIds : undefined,
        updatedAssetIds: assignmentResult.updatedAssetIds,
      },
    })

    return informar(payload, {
      ok: !assignmentResult.fallidos.length,
      mensaje: fraseDeFallidos(assignmentResult.fallidos),
    })
  }

  const handleAssetTagDelete = async (assetTagId) => {
    if (!canManageAssetTags.value) return

    const tag = assetTags.value.find((item) => {
      return String(item.id) === String(assetTagId)
    })

    if (!tag) return

    if (!(await deleteAssetTag(assetTagId))) return

    recordAudit({
      module: "activos",
      action: "asset-tag:delete",
      entityType: "asset-tag",
      entityName: tag.name,
      severity: "warning",
      description: "Se elimino una etiqueta de activos.",
      metadata: {
        assetTagId: tag.id,
      },
    })
  }

  return {
    activosDeLaEmpresa,
    etiquetasDeLaEmpresa,

    handleAssetTagCreate,
    handleAssetTagDelete,
    handleAssetTagUpdate,
  }
}
