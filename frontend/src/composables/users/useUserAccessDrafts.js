import { rolPorId } from "../../utils/usuarios/rolesDeEmpresa.js"
import { computed, ref } from "vue"

import {
  USER_PERMISSIONS_FUNCTION_ID,
  USER_VIEW_FUNCTION_ID,
  USERS_MODULE_ID,
  clonePlainObject,
  createCleanScope,
  createEmptyPermissions,
  normalizeUserAccessKey,
} from "../../utils/users/userAccessStateUtils.js"
import { normalizeAssetTagId } from "../../utils/users/userAssetTagUtils.js"
import {
  buildObjectScopePayload,
  setObjectScopeType,
  toggleObjectScopeItem,
} from "../../utils/users/objectScopeUtils.js"
import { alcanceDesdeScopeType } from "../../services/access/accessScopeMapping.js"
import { borradorDe, borradorVacio, cambiosDeBorrador } from "../../utils/users/borradorDeUsuario.js"
import { matrizDelRol, modulosParaGuardar } from "../../utils/users/permisosDeRol.js"

export function useUserAccessDrafts({
  users,
  accesses,
  roles,
  modules,
  moduleFunctions,
  assets,
  assetTags,
  selectedUserId,
  selectedUser,
  applicationsById,
  currentUserId,
  isPlatformAdmin,
  createDatabaseUser,
  updateDatabaseUser,
  createDatabaseAccess,
  updateDatabaseAccess,
  deleteDatabaseAccess,
  saveDatabaseUserPermissions,
  recargarUsuarios,
}) {
  const showEditorModal = ref(false)
  const editorMode = ref("create")
  const draftUser = ref(borradorVacio())
  const guardandoUsuario = ref(false)
  const errorDeUsuario = ref("")

  const selectedUserIsPlatformAdmin = computed(() => {
    return Boolean(selectedUser.value?.isPlatformAdmin)
  })

  const isCurrentUserRecord = (user) => {
    return Boolean(currentUserId.value) && normalizeUserAccessKey(user?.id) === currentUserId.value
  }

  const isCurrentUserAccess = (access) => {
    return (
      Boolean(currentUserId.value) && normalizeUserAccessKey(access?.userId) === currentUserId.value
    )
  }

  const isPlatformAdminUserRecord = (user) => {
    return Boolean(user?.isPlatformAdmin)
  }

  const isPlatformAdminAccess = (access) => {
    const accessUserId = normalizeUserAccessKey(access?.userId)

    if (!accessUserId) return false

    return users.value.some((user) => {
      return normalizeUserAccessKey(user.id) === accessUserId && isPlatformAdminUserRecord(user)
    })
  }

  const rolDe = (roleId) => rolPorId(roles?.value || [], roleId)

  const getAccessById = (accessId) => {
    return (
      accesses.value.find((access) => {
        return normalizeUserAccessKey(access.id) === normalizeUserAccessKey(accessId)
      }) || null
    )
  }

  const canMutateAccess = (accessId) => {
    const access = getAccessById(accessId)

    return Boolean(access && !isPlatformAdminAccess(access))
  }

  /*
   * Tocar la matriz no guarda: marca el acceso como pendiente.
   *
   * Antes cada toggle mutaba el objeto en memoria y ahi terminaba: el
   * cambio se veia aplicado, se anotaba en la auditoria local y se perdia
   * en la siguiente carga. Guardar en cada click tampoco sirve -- armar
   * un permiso son varios clicks y cada estado intermedio seria un
   * permiso real por un instante -- asi que se junta y se manda.
   */
  const dirtyAccessIds = ref([])
  const savingAccessId = ref(null)
  const saveError = ref("")

  const markAccessDirty = (accessId) => {
    const id = normalizeUserAccessKey(accessId)

    if (!id || dirtyAccessIds.value.includes(id)) return

    dirtyAccessIds.value = [...dirtyAccessIds.value, id]
  }

  const isAccessDirty = (accessId) => {
    return dirtyAccessIds.value.includes(normalizeUserAccessKey(accessId))
  }

  const hasUnsavedAccessChanges = computed(() => {
    return dirtyAccessIds.value.length > 0
  })

  const saveAccessPermissions = async (accessId) => {
    const access = getAccessById(accessId)

    if (!access || isPlatformAdminAccess(access)) return
    if (typeof saveDatabaseUserPermissions !== "function") return

    const id = normalizeUserAccessKey(accessId)

    savingAccessId.value = id
    saveError.value = ""

    try {
      /*
       * EL ROL Y EL ALCANCE DE ACTIVOS VAN POR OTRA PUERTA (el PATCH del
       * usuario) y ANTES que la matriz: la matriz se guarda como
       * diferencia contra el rol, asi que con el rol viejo puesto daria
       * otra diferencia. Hasta el 11-11-2026 ninguno de los dos viajaba:
       * se veian cambiados y volvian solos al recargar.
       */
      const delServidor = (users.value.find((u) => u.id === access.userId)?.accesses || []).find(
        (a) => String(a.id) === String(access.id),
      )
      const alcance = (scope) =>
        JSON.stringify([
          alcanceDesdeScopeType(scope?.type),
          [...(scope?.assetIds || [])].map(String).sort(),
          [...(scope?.assetTagIds || [])].map(String).sort(),
        ])

      if (
        delServidor &&
        (String(delServidor.role) !== String(access.role) ||
          alcance(delServidor.scope) !== alcance(access.scope))
      ) {
        // Por el acceso DE ESA EMPRESA: el PATCH del usuario lo aplica al
        // primero, y con varias empresas cambiaria el de otra.
        await updateDatabaseAccess(access.userId, access.companyId, { roleId: access.role, scope: access.scope })
      }

      await saveDatabaseUserPermissions(access.userId, {
        companyId: access.companyId,
        modules: modulosParaGuardar(access.modules || [], rolDe(access.role), moduleFunctions.value),
        functions: access.functions || [],
        objectScopes: buildObjectScopePayload(access.objectScopes || {}),
      })

      dirtyAccessIds.value = dirtyAccessIds.value.filter((current) => current !== id)
    } catch (e) {
      saveError.value = e.message || "No se pudieron guardar los permisos"
    } finally {
      savingAccessId.value = null
    }
  }

  /** Vuelve a lo que dice el servidor. Es la salida de un cambio a medias. */
  const discardAccessChanges = async () => {
    dirtyAccessIds.value = []
    saveError.value = ""

    if (typeof recargarUsuarios === "function") {
      await recargarUsuarios()
    }
  }

  const getModuleFunction = (functionId) => {
    return moduleFunctions.value.find((item) => {
      return normalizeUserAccessKey(item.id) === normalizeUserAccessKey(functionId)
    })
  }

  const normalizeAccessScope = (access) => {
    return createCleanScope(access?.scope, {
      assets: assets.value,
      applicationId: access?.applicationId,
    })
  }

  const getAccessAssetTags = (access) => {
    const applicationId = normalizeUserAccessKey(access?.applicationId)

    if (!applicationId) return []

    const application = applicationsById.value.get(applicationId)
    const companyId = normalizeUserAccessKey(application?.companyId)

    return (assetTags?.value || []).filter((tag) => {
      if (tag.active === false) return false

      const tagApplicationId = normalizeUserAccessKey(tag.applicationId)
      const tagCompanyId = normalizeUserAccessKey(tag.companyId)

      return (
        (tagApplicationId && tagApplicationId === applicationId) ||
        (companyId && tagCompanyId === companyId)
      )
    })
  }

  const accessHasModuleEnabled = (access, moduleId) => {
    const moduleAccess = access?.modules?.find((item) => {
      return normalizeUserAccessKey(item.moduleId) === normalizeUserAccessKey(moduleId)
    })

    if (moduleAccess) return Boolean(moduleAccess.enabled)

    return (access?.functions || []).some((functionAccess) => {
      const moduleFunction = getModuleFunction(functionAccess.functionId)

      return moduleFunction?.moduleId === moduleId && functionAccess.enabled
    })
  }

  const accessHasFunctionPermission = (access, functionId, permissionId = "view") => {
    if (!access || access.status !== "active") return false
    if (!accessHasModuleEnabled(access, USERS_MODULE_ID)) return false

    const functionAccess = (access.functions || []).find((item) => {
      return normalizeUserAccessKey(item.functionId) === normalizeUserAccessKey(functionId)
    })

    if (!functionAccess?.enabled) return false
    if (!permissionId) return true

    return Boolean(functionAccess.permissions?.[permissionId])
  }

  const hasSafeSelfUserManagementAccess = (candidateAccesses = accesses.value) => {
    if (isPlatformAdmin.value) return true
    if (!currentUserId.value) return true

    const selfAccesses = candidateAccesses.filter((access) => {
      return isCurrentUserAccess(access)
    })

    const hasUsersView = selfAccesses.some((access) => {
      return accessHasFunctionPermission(access, USER_VIEW_FUNCTION_ID, "view")
    })

    const hasUsersPermissions = selfAccesses.some((access) => {
      return accessHasFunctionPermission(access, USER_PERMISSIONS_FUNCTION_ID, "edit")
    })

    return hasUsersView && hasUsersPermissions
  }

  const canApplySelfAccessChange = (accessId, applyChange) => {
    const targetAccess = accesses.value.find((access) => access.id === accessId)

    if (!targetAccess) return false
    if (!isCurrentUserAccess(targetAccess)) return true

    const candidateAccesses = accesses.value.map((access) => {
      if (access.id !== accessId) return access

      const clonedAccess = clonePlainObject(access)
      applyChange(clonedAccess)

      return clonedAccess
    })

    return hasSafeSelfUserManagementAccess(candidateAccesses)
  }

  const canRemoveSelfAccess = (accessId) => {
    const targetAccess = accesses.value.find((access) => access.id === accessId)

    if (!targetAccess) return false
    if (!isCurrentUserAccess(targetAccess)) return true

    const candidateAccesses = accesses.value.filter((access) => access.id !== accessId)

    return hasSafeSelfUserManagementAccess(candidateAccesses)
  }

  const applyToggleAccessStatus = (access) => {
    access.status = access.status === "active" ? "inactive" : "active"
  }

  const applyToggleModuleAccess = (access, moduleId) => {
    const moduleAccess = access?.modules?.find((item) => item.moduleId === moduleId)

    if (!moduleAccess) return

    moduleAccess.enabled = !moduleAccess.enabled

    if (!moduleAccess.enabled) {
      access.functions = (access.functions || []).map((functionAccess) => {
        const moduleFunction = moduleFunctions.value.find((item) => {
          return item.id === functionAccess.functionId
        })

        if (moduleFunction?.moduleId !== moduleId) return functionAccess

        return {
          ...functionAccess,
          enabled: false,
          permissions: createEmptyPermissions(),
        }
      })
      return
    }

    const enabledModuleFunctions = (access.functions || []).filter((functionAccess) => {
      const moduleFunction = moduleFunctions.value.find((item) => {
        return item.id === functionAccess.functionId
      })

      return moduleFunction?.moduleId === moduleId && functionAccess.enabled
    })

    if (enabledModuleFunctions.length) return

    const firstFunction = moduleFunctions.value.find((moduleFunction) => {
      return moduleFunction.moduleId === moduleId
    })

    if (!firstFunction) return

    const functionAccess = access.functions?.find((item) => item.functionId === firstFunction.id)
    if (!functionAccess) return

    functionAccess.enabled = true
    functionAccess.permissions.view = true
  }

  const applyToggleFunctionAccess = (access, functionId) => {
    const functionAccess = access?.functions?.find((item) => item.functionId === functionId)
    const moduleFunction = moduleFunctions.value.find((item) => item.id === functionId)

    if (!access || !functionAccess || !moduleFunction) return

    functionAccess.enabled = !functionAccess.enabled

    const parentModuleAccess = access.modules?.find((item) => {
      return item.moduleId === moduleFunction.moduleId
    })

    if (functionAccess.enabled) {
      if (parentModuleAccess) parentModuleAccess.enabled = true

      if (!Object.values(functionAccess.permissions || {}).some(Boolean)) {
        functionAccess.permissions.view = true
      }
      return
    }

    functionAccess.permissions = createEmptyPermissions()

    const hasEnabledFunctions = (access.functions || []).some((item) => {
      const itemFunction = moduleFunctions.value.find((moduleFunctionItem) => {
        return moduleFunctionItem.id === item.functionId
      })

      return itemFunction?.moduleId === moduleFunction.moduleId && item.enabled
    })

    if (parentModuleAccess && !hasEnabledFunctions) {
      parentModuleAccess.enabled = false
    }
  }

  const applyTogglePermission = (access, functionId, permissionId) => {
    const functionAccess = access?.functions?.find((item) => item.functionId === functionId)

    if (!functionAccess || !functionAccess.enabled) return

    functionAccess.permissions[permissionId] = !functionAccess.permissions[permissionId]

    if (permissionId === "edit" && functionAccess.permissions.edit) {
      functionAccess.permissions.view = true
    }

    if (permissionId === "admin" && functionAccess.permissions.admin) {
      functionAccess.permissions.view = true
      functionAccess.permissions.edit = true
    }

    if (permissionId === "view" && !functionAccess.permissions.view) {
      functionAccess.permissions.edit = false
      functionAccess.permissions.admin = false
    }
  }

  /*
   * EL EDITOR ESPERA LA RESPUESTA (11-11-2026). Antes cerraba al apretar
   * Guardar y lo que la API rechazaba --un correo repetido, una clave
   * corta-- quedaba en la consola. Devuelve `true` si guardo; si no, el
   * editor sigue abierto con `errorDeUsuario`.
   */
  const openCreateUserModal = ({ companyId = "", roleId = "" } = {}) => {
    editorMode.value = "create"
    errorDeUsuario.value = ""
    draftUser.value = borradorVacio({ companyId, roleId })
    showEditorModal.value = true
  }

  const openEditUserModal = () => {
    if (!selectedUser.value) return

    editorMode.value = "edit"
    errorDeUsuario.value = ""
    draftUser.value = borradorDe(selectedUser.value)
    showEditorModal.value = true
  }

  const closeEditorModal = () => {
    showEditorModal.value = false
  }

  const guardarCon = async (accion) => {
    guardandoUsuario.value = true
    errorDeUsuario.value = ""

    try {
      await accion()
      showEditorModal.value = false
      return true
    } catch (e) {
      errorDeUsuario.value = e.message || "No se pudo guardar."
      return false
    } finally {
      guardandoUsuario.value = false
    }
  }

  const saveUserFromModal = () => {
    const borrador = draftUser.value

    if (editorMode.value === "create") {
      return guardarCon(async () => {
        await createDatabaseUser(borrador)
        const creado = users.value.find((u) => {
          return String(u.email).toLowerCase() === borrador.email.trim().toLowerCase()
        })
        if (creado) selectedUserId.value = creado.id
      })
    }

    const original = users.value.find((u) => u.id === borrador.id)

    if (!original) return Promise.resolve(false)

    const cambios = cambiosDeBorrador(borrador, original)

    // Un administrador de plataforma no se suspende, y nadie se
    // suspende a si mismo: se quedaria afuera sin poder deshacerlo.
    if (cambios.status && (isPlatformAdminUserRecord(original) || isCurrentUserRecord(original))) {
      delete cambios.status
    }

    if (!Object.keys(cambios).length) {
      showEditorModal.value = false
      return Promise.resolve(true)
    }

    return guardarCon(() => updateDatabaseUser(original.id, cambios))
  }

  /** Suspender o activar: ahora LLEGA a la API (antes cambiaba la pantalla). */
  const errorDeEstado = ref("")

  const toggleSelectedUserStatus = async () => {
    const usuario = selectedUser.value

    if (!usuario) return
    if (isPlatformAdminUserRecord(usuario)) return
    if (isCurrentUserRecord(usuario)) return

    errorDeEstado.value = ""

    try {
      await updateDatabaseUser(usuario.id, {
        status: usuario.status === "active" ? "inactive" : "active",
      })
    } catch (e) {
      errorDeEstado.value = e.message || "No se pudo cambiar el estado."
    }
  }

  /*
   * AGREGAR Y QUITAR VAN A LA API (multiempresa, 23-12-2026) y devuelven la
   * promesa: la pantalla espera y muestra el motivo si se rechaza. Agregar
   * nace con el rol que manda la pantalla (Visualizador); el rol se
   * cambia despues en el detalle, que es donde estan los permisos.
   */
  const addApplicationAccess = async (applicationId, roleId) => {
    if (!selectedUser.value || !applicationId) return
    if (selectedUserIsPlatformAdmin.value) return

    const companyId = applicationsById.value.get(normalizeUserAccessKey(applicationId))?.companyId
    if (!companyId) return

    await createDatabaseAccess(selectedUser.value.id, companyId, roleId)
  }

  const removeApplicationAccess = async (accessId) => {
    if (!canMutateAccess(accessId)) return
    if (!canRemoveSelfAccess(accessId)) return

    const access = getAccessById(accessId)
    await deleteDatabaseAccess(access.userId, access.companyId)
  }

  const updateAccessRole = (accessId, roleId) => {
    const access = getAccessById(accessId)

    if (!access) return
    if (isPlatformAdminAccess(access)) return

    access.role = String(roleId)
    // La matriz pasa a ser la del rol elegido (23-12-2026): con la del rol
    // anterior, guardar la registraba como ajustes propios contra el nuevo.
    const rol = rolDe(roleId)
    if (rol) Object.assign(access, matrizDelRol(rol, moduleFunctions.value, modules.value))
    markAccessDirty(accessId)
  }

  const toggleAccessStatus = (accessId) => {
    const access = getAccessById(accessId)

    if (!access) return
    if (isPlatformAdminAccess(access)) return
    if (!canApplySelfAccessChange(accessId, applyToggleAccessStatus)) return

    applyToggleAccessStatus(access)
  }

  const toggleModuleAccess = (accessId, moduleId) => {
    const access = getAccessById(accessId)

    if (!access) return
    if (isPlatformAdminAccess(access)) return

    if (
      !canApplySelfAccessChange(accessId, (nextAccess) => {
        applyToggleModuleAccess(nextAccess, moduleId)
      })
    ) {
      return
    }

    applyToggleModuleAccess(access, moduleId)
    markAccessDirty(accessId)
  }

  const toggleFunctionAccess = (accessId, functionId) => {
    const access = getAccessById(accessId)

    if (!access) return
    if (isPlatformAdminAccess(access)) return

    if (
      !canApplySelfAccessChange(accessId, (nextAccess) => {
        applyToggleFunctionAccess(nextAccess, functionId)
      })
    ) {
      return
    }

    applyToggleFunctionAccess(access, functionId)
    markAccessDirty(accessId)
  }

  const togglePermission = (accessId, functionId, permissionId) => {
    const access = getAccessById(accessId)
    const functionAccess = access?.functions?.find((item) => item.functionId === functionId)

    if (!functionAccess || !functionAccess.enabled) return
    if (isPlatformAdminAccess(access)) return

    if (
      !canApplySelfAccessChange(accessId, (nextAccess) => {
        applyTogglePermission(nextAccess, functionId, permissionId)
      })
    ) {
      return
    }

    applyTogglePermission(access, functionId, permissionId)
    markAccessDirty(accessId)
  }

  const updateObjectScopeType = (accessId, objectId, scopeType) => {
    const access = getAccessById(accessId)

    if (!access || isPlatformAdminAccess(access)) return

    access.objectScopes = setObjectScopeType(access, objectId, scopeType)
    markAccessDirty(accessId)
  }

  const toggleObjectScopeItemFor = (accessId, objectId, itemId) => {
    const access = getAccessById(accessId)

    if (!access || isPlatformAdminAccess(access)) return

    access.objectScopes = toggleObjectScopeItem(access, objectId, itemId)
    markAccessDirty(accessId)
  }

  const updateOperationalScope = (accessId, scopeType) => {
    const access = getAccessById(accessId)
    const allowedScopeTypes = new Set(["all-assets", "selected-assets", "asset-tags"])
    const nextScopeType = allowedScopeTypes.has(scopeType) ? scopeType : "selected-assets"

    if (!access) return
    if (isPlatformAdminAccess(access)) return

    access.scope = normalizeAccessScope(access)
    access.scope.type = nextScopeType

    if (nextScopeType === "all-assets") {
      access.scope.sucursalIds = []
      access.scope.assetIds = []
      access.scope.assetTagIds = []
    }

    if (nextScopeType === "selected-assets") {
      access.scope.sucursalIds = []
      access.scope.assetTagIds = []
    }

    if (nextScopeType === "asset-tags") {
      access.scope.sucursalIds = []
      access.scope.assetIds = []

      const validTagIds = new Set(
        getAccessAssetTags(access)
          .map((tag) => normalizeAssetTagId(tag.id))
          .filter(Boolean),
      )

      access.scope.assetTagIds = (access.scope.assetTagIds || [])
        .map(normalizeAssetTagId)
        .filter((tagId) => validTagIds.has(tagId))
    }

    markAccessDirty(accessId)
  }

  const toggleScopeAsset = (accessId, assetId) => {
    const access = getAccessById(accessId)
    const normalizedAssetId = normalizeUserAccessKey(assetId).trim()
    const asset = assets.value.find((item) => {
      return normalizeUserAccessKey(item.id).trim() === normalizedAssetId
    })

    if (!access || !asset || !normalizedAssetId) return
    if (isPlatformAdminAccess(access)) return
    if (String(asset.applicationId) !== String(access.applicationId)) return

    access.scope = normalizeAccessScope(access)

    if (access.scope.assetIds.includes(normalizedAssetId)) {
      access.scope.assetIds = access.scope.assetIds.filter((id) => id !== normalizedAssetId)
    } else {
      access.scope.assetIds = [...access.scope.assetIds, normalizedAssetId]
    }

    access.scope.sucursalIds = []
    access.scope.assetTagIds = []
    access.scope.type = "selected-assets"
    markAccessDirty(accessId)
  }

  const toggleScopeAssetTag = (accessId, tagId) => {
    const access = getAccessById(accessId)
    const normalizedTagId = normalizeAssetTagId(tagId)

    if (!access || !normalizedTagId) return
    if (isPlatformAdminAccess(access)) return

    const tagExists = getAccessAssetTags(access).some((tag) => {
      return normalizeAssetTagId(tag.id) === normalizedTagId
    })

    if (!tagExists) return

    access.scope = normalizeAccessScope(access)

    const isSelected = access.scope.assetTagIds.some((id) => {
      return normalizeAssetTagId(id) === normalizedTagId
    })

    access.scope.assetTagIds = isSelected
      ? access.scope.assetTagIds.filter((id) => normalizeAssetTagId(id) !== normalizedTagId)
      : [...access.scope.assetTagIds, normalizedTagId]

    access.scope.sucursalIds = []
    access.scope.assetIds = []
    access.scope.type = "asset-tags"
    markAccessDirty(accessId)
  }

  return {
    showEditorModal,
    editorMode,
    draftUser,
    selectedUserIsPlatformAdmin,
    guardandoUsuario,
    errorDeUsuario,
    errorDeEstado,

    openCreateUserModal,
    openEditUserModal,
    closeEditorModal,
    saveUserFromModal,

    toggleSelectedUserStatus,
    addApplicationAccess,
    removeApplicationAccess,
    updateAccessRole,
    toggleAccessStatus,
    toggleModuleAccess,
    toggleFunctionAccess,
    togglePermission,
    updateOperationalScope,
    toggleScopeAsset,
    toggleScopeAssetTag,
    updateObjectScopeType,
    toggleObjectScopeItem: toggleObjectScopeItemFor,

    dirtyAccessIds,
    savingAccessId,
    saveError,
    hasUnsavedAccessChanges,
    isAccessDirty,
    saveAccessPermissions,
    discardAccessChanges,
  }
}
