import { computed } from "vue"

import { useAuthSession } from "./useAuthSession.js"
import { useAccessService } from "../../services/access/useAccessService.js"
import { assetMatchesTagIds, normalizeAssetTagId } from "../../utils/users/userAssetTagUtils.js"

const normalizeKey = (value) => String(value ?? "")

const USER_FUNCTIONS = {
  view: "users-view",
  create: "users-create",
  edit: "users-edit",
  permissions: "users-permissions",
}

const isCompanyAvailable = (company) => {
  return company?.status === "active" || company?.status === "internal"
}

export function useAccessControl() {
  const { currentAccesses, isPlatformAdmin } = useAuthSession()
  const { companies, applications, assets, moduleFunctions } = useAccessService()

  const applicationsById = computed(() => {
    return new Map(
      applications.value.map((application) => [normalizeKey(application.id), application]),
    )
  })

  const companiesById = computed(() => {
    return new Map(companies.value.map((company) => [normalizeKey(company.id), company]))
  })

  const moduleFunctionsById = computed(() => {
    return new Map(moduleFunctions.value.map((item) => [normalizeKey(item.id), item]))
  })

  const activeAccesses = computed(() => {
    return currentAccesses.value.filter((access) => {
      const application = applicationsById.value.get(normalizeKey(access.applicationId))
      const company = companiesById.value.get(normalizeKey(application?.companyId))

      return application && company && isCompanyAvailable(company)
    })
  })

  const getAccessCompanyId = (access) => {
    return applicationsById.value.get(normalizeKey(access?.applicationId))?.companyId || null
  }

  const accessesByCompanyId = computed(() => {
    const groupedAccesses = new Map()

    activeAccesses.value.forEach((access) => {
      const companyId = normalizeKey(getAccessCompanyId(access))

      if (!companyId) return
      if (!groupedAccesses.has(companyId)) groupedAccesses.set(companyId, [])

      groupedAccesses.get(companyId).push(access)
    })

    return groupedAccesses
  })

  const scopeIndexesByAccessId = computed(() => {
    return new Map(
      activeAccesses.value.map((access) => [
        normalizeKey(access.id),
        {
          assetIds: new Set((access.scope?.assetIds || []).map(normalizeKey)),
          assetTagIds: new Set((access.scope?.assetTagIds || []).map(normalizeAssetTagId)),
        },
      ]),
    )
  })

  /**
   * El alcance por objeto del propio usuario: cuales geocercas, cuales
   * plantillas puede ver EL.
   *
   * Geocercas ya llegan filtradas del servidor, asi que esto no cambia
   * nada ahi. Sirve para lo que el servidor no puede acotar porque no lo
   * tiene: las plantillas y reglas de fabrica viven en el catalogo del
   * frontend. Con varias empresas se toma la mas amplia, que es lo que
   * hace el resto de este composable.
   */
  const getOwnObjectScope = (objectId, companyId = null) => {
    if (isPlatformAdmin.value) return { type: "todos", itemIds: [] }

    const accesos = companyId ? getAccessesForCompany(companyId) : activeAccesses.value
    const alcances = accesos.map((access) => (access.objectScopes || {})[objectId]).filter(Boolean)

    if (!alcances.length) return { type: "todos", itemIds: [] }
    if (alcances.some((alcance) => alcance.type === "todos")) {
      return { type: "todos", itemIds: [] }
    }

    const elegidos = alcances.flatMap((alcance) => alcance.itemIds || [])

    if (!elegidos.length) return { type: "ninguno", itemIds: [] }

    return { type: "seleccionados", itemIds: [...new Set(elegidos.map(String))] }
  }

  const getAccessesForCompany = (companyId) => {
    if (!companyId) return activeAccesses.value

    return accessesByCompanyId.value.get(normalizeKey(companyId)) || []
  }

  const accessHasModule = (access, moduleId) => {
    const explicitModuleAccess = access?.modules?.find((item) => {
      return normalizeKey(item.moduleId) === normalizeKey(moduleId)
    })

    if (explicitModuleAccess) return Boolean(explicitModuleAccess.enabled)

    return (access?.functions || []).some((functionAccess) => {
      const moduleFunction = moduleFunctionsById.value.get(normalizeKey(functionAccess.functionId))

      return moduleFunction?.moduleId === moduleId && functionAccess.enabled
    })
  }

  const accessHasFunction = (access, functionId, permission = "view") => {
    const functionAccess = access?.functions?.find((item) => {
      return normalizeKey(item.functionId) === normalizeKey(functionId)
    })
    const moduleId = moduleFunctionsById.value.get(normalizeKey(functionId))?.moduleId
    const moduleAccess = access?.modules?.find((item) => {
      return normalizeKey(item.moduleId) === normalizeKey(moduleId)
    })

    if (!functionAccess?.enabled) return false
    if (moduleAccess && !moduleAccess.enabled) return false
    if (!permission) return true

    return Boolean(functionAccess.permissions?.[permission])
  }

  const canAccessModule = (moduleId, companyId = null) => {
    if (isPlatformAdmin.value) return true

    return getAccessesForCompany(companyId).some((access) => {
      return accessHasModule(access, moduleId)
    })
  }

  const canAccessFunction = (functionId, companyId = null, permission = "view") => {
    if (isPlatformAdmin.value) return true

    return getAccessesForCompany(companyId).some((access) => {
      return accessHasFunction(access, functionId, permission)
    })
  }

  const accessHasAnyEnabledModule = (access) => {
    if (access?.modules?.some((moduleAccess) => moduleAccess.enabled)) return true

    return (access?.functions || []).some((functionAccess) => functionAccess.enabled)
  }

  const canViewUsers = computed(() => {
    return canAccessFunction(USER_FUNCTIONS.view, null, "view")
  })

  const canCreateUsers = computed(() => {
    return canAccessFunction(USER_FUNCTIONS.create, null, "create")
  })

  const canEditUsers = computed(() => {
    return canAccessFunction(USER_FUNCTIONS.edit, null, "edit")
  })

  const canManageUserPermissions = computed(() => {
    return canAccessFunction(USER_FUNCTIONS.permissions, null, "edit")
  })

  const accessibleCompanyIds = computed(() => {
    if (isPlatformAdmin.value) {
      return new Set(companies.value.map((company) => normalizeKey(company.id)))
    }

    return new Set(
      activeAccesses.value
        .filter(accessHasAnyEnabledModule)
        .map((access) => normalizeKey(getAccessCompanyId(access)))
        .filter(Boolean),
    )
  })

  const accessibleCompanies = computed(() => {
    return companies.value.filter((company) => {
      return accessibleCompanyIds.value.has(normalizeKey(company.id))
    })
  })

  const canAccessCompany = (companyId) => {
    return accessibleCompanyIds.value.has(normalizeKey(companyId))
  }

  const accessAllowsAsset = (access, asset) => {
    if (normalizeKey(access?.applicationId) !== normalizeKey(asset?.applicationId)) {
      return false
    }

    const scope = access?.scope || {}
    const scopeIndexes = scopeIndexesByAccessId.value.get(normalizeKey(access.id))

    if (scope.type === "all-assets") return true

    if (scope.type === "selected-assets") {
      return scopeIndexes?.assetIds.has(normalizeKey(asset.id))
    }

    if (scope.type === "asset-tags") {
      return assetMatchesTagIds(asset, Array.from(scopeIndexes?.assetTagIds || []))
    }

    return false
  }

  const visibleAssets = computed(() => {
    if (isPlatformAdmin.value) return assets.value

    return assets.value.filter((asset) => {
      return getAccessesForCompany(asset.companyId).some((access) => {
        return accessHasModule(access, "assets") && accessAllowsAsset(access, asset)
      })
    })
  })

  return {
    isPlatformAdmin,
    accessibleCompanies,
    visibleAssets,

    canViewUsers,
    canCreateUsers,
    canEditUsers,
    canManageUserPermissions,

    canAccessCompany,
    canAccessModule,
    canAccessFunction,
    getOwnObjectScope,
  }
}
