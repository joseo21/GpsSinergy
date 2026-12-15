import { computed, unref, watch } from "vue"

import {
  createApiVehicleGroupsAdapter,
  refrescarGruposVehiculares,
} from "../../../services/activos/apiVehicleGroupsAdapter.js"
import { getVehicleAssetGroupSourceId } from "../../../utils/activos/assetVehicleGroupUtils.js"
import { normalizeId } from "../../../utils/idUtils.js"

/**
 * Grupos vehiculares de una empresa.
 *
 * Vivian en `localStorage`: se perdian al cambiar de maquina y dos
 * personas de la misma empresa veian grupos distintos para la misma
 * flota. Como ademas son un filtro de los reportes, el mismo reporte
 * daba resultados distintos segun quien lo corriera. Ahora estan en el
 * servidor, con permisos y auditoria como el resto.
 *
 * La firma no cambio: las tres operaciones ahora devuelven promesas
 * porque cada una es una peticion. Quien las llamaba sin esperar el
 * resultado sigue funcionando -- la lista se refresca sola al volver la
 * respuesta.
 */

const normalizeText = (value) => String(value ?? "").trim()

const normalizeAssetIds = (assetIds = []) => {
  if (!Array.isArray(assetIds)) return []

  return [...new Set(assetIds.map((assetId) => normalizeId(assetId)).filter(Boolean))]
}

const getAssetIdSet = (assets = []) => {
  return new Set(
    (Array.isArray(assets) ? assets : []).map((asset) => normalizeId(asset?.id)).filter(Boolean),
  )
}

export function useAssetVehicleGroupManagement({ contextId, availableActivos }) {
  const { getCompanyGroups, createGroup, updateGroup, deleteGroup } =
    createApiVehicleGroupsAdapter()

  const resolvedFleetContextId = computed(() => normalizeId(unref(contextId)))

  const authorizedAssetIds = computed(() => {
    return getAssetIdSet(unref(availableActivos) || [])
  })

  watch(
    resolvedFleetContextId,
    (empresa) => {
      // Cada pantalla que se monta vuelve a pedir la lista (15-12-2026).
      if (empresa) refrescarGruposVehiculares(empresa)
    },
    { immediate: true },
  )

  /*
   * Los activos del grupo se filtran contra los que el usuario puede
   * ver. El grupo es de la empresa, pero dos personas con alcances
   * distintos no tienen por que ver los mismos equipos dentro de el.
   */
  const managedVehicleGroups = computed(() => {
    return getCompanyGroups(resolvedFleetContextId.value)
      .map((group) => ({
        ...group,
        assetIds: normalizeAssetIds(group.assetIds).filter((assetId) => {
          return authorizedAssetIds.value.has(assetId)
        }),
        managed: true,
      }))
      .sort((firstGroup, secondGroup) => {
        return String(firstGroup.name || "").localeCompare(String(secondGroup.name || ""), "es")
      })
  })

  const createVehicleAssetGroup = ({ name, description = "", assetIds = [] } = {}) => {
    const empresa = resolvedFleetContextId.value
    const nombre = normalizeText(name)

    if (!empresa || !nombre) return Promise.resolve(null)

    const disponibles = authorizedAssetIds.value

    return createGroup({
      companyId: empresa,
      name: nombre,
      description: normalizeText(description),
      assetIds: normalizeAssetIds(assetIds).filter((assetId) => disponibles.has(assetId)),
    })
  }

  const updateVehicleAssetGroup = (groupId, changes = {}) => {
    const empresa = resolvedFleetContextId.value
    const sourceGroupId = getVehicleAssetGroupSourceId(groupId)

    if (!empresa || !sourceGroupId) return Promise.resolve(null)

    const disponibles = authorizedAssetIds.value
    const cambios = {
      ...(changes.name !== undefined ? { name: normalizeText(changes.name) } : {}),
      ...(changes.description !== undefined
        ? { description: normalizeText(changes.description) }
        : {}),
      ...(Array.isArray(changes.assetIds)
        ? {
            assetIds: normalizeAssetIds(changes.assetIds).filter((assetId) => {
              return disponibles.has(assetId)
            }),
          }
        : {}),
    }

    return updateGroup(sourceGroupId, cambios, empresa)
  }

  const deleteVehicleAssetGroup = (groupId) => {
    const empresa = resolvedFleetContextId.value
    const sourceGroupId = getVehicleAssetGroupSourceId(groupId)

    if (!empresa || !sourceGroupId) return Promise.resolve(false)

    return deleteGroup(sourceGroupId, empresa).then(() => true)
  }

  return {
    managedVehicleGroups,

    createVehicleAssetGroup,
    updateVehicleAssetGroup,
    deleteVehicleAssetGroup,
  }
}
