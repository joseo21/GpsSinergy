import { avisarPedido } from "../../utils/red/pedidoCortado.js"
import { computed, ref, unref, watch } from "vue"

import {
  ACTIVE_WORKSPACE_PREFERENCE,
  actualizarEspacio,
  asegurarEspacios,
  borrarEspacio,
  crearEspacio,
  useWorkspacesService,
} from "../../services/workspaces/apiWorkspacesAdapter.js"
import {
  asegurarPreferencias,
  guardarPreferencia,
  leerPreferencia,
} from "../../services/preferences/apiPreferencesAdapter.js"
import { readJsonStorage, writeJsonStorage } from "../../services/storage/browserStorage.js"
import { normalizeId } from "../../utils/idUtils.js"

/**
 * Espacios de trabajo.
 *
 * Viven en la base, por usuario. Antes estaban en localStorage: el
 * espacio no seguia al usuario a otra maquina y compartir no hacia nada,
 * porque el espacio "compartido" se quedaba en el navegador del dueno.
 *
 * Lo que se guarda es SOLO configuracion de pantalla. Un espacio no
 * cambia datos de activos, reportes ni usuarios: si al abrirlo pasara
 * algo irreversible, dejaria de ser una vista y seria una accion.
 */

export const WORKSPACES_STORAGE_KEY = "sinergy-workspaces-v1"
export const ACTIVE_WORKSPACE_STORAGE_KEY = "sinergy-active-workspace-v1"
const MIGRATED_STORAGE_KEY = "sinergy-workspaces-migrados-v1"

const DEFAULT_WORKSPACE_NAME = "Vista principal"

const { workspaces: registros } = useWorkspacesService()

/*
 * LA VISTA ACTIVA ES POR EMPRESA (29-12-2026, pendiente 8780bbf5). Hasta esa
 * fecha habia UNA por persona: elegir una vista en una empresa la cambiaba en
 * todas, la lista mostraba las vistas de las otras empresas y, sin vista
 * propia en esta, se abria la primera de cualquier empresa -- y guardar ahi
 * la MOVIA a la empresa actual. Ahora cada empresa tiene su lista (las vistas
 * de ESA empresa, propias y compartidas) y su vista activa, recordada en una
 * preferencia por empresa: una persona con mil empresas tiene mil elecciones.
 */
const activoPorEmpresa = ref({})
const listo = ref(false)

const claveDeActivo = (empresa) => `${ACTIVE_WORKSPACE_PREFERENCE}.${String(empresa || "").toLowerCase()}`

const normalizeName = (value) => String(value || "").trim()

const normalizeRoutePath = (value) => {
  const routePath = String(value || "").trim()

  return routePath.startsWith("/") ? routePath : "/activos"
}

const clonePlainObject = (value) => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {}

  try {
    return JSON.parse(JSON.stringify(value))
  } catch {
    return {}
  }
}

/**
 * La forma que espera el resto de la aplicacion.
 *
 * El servidor guarda todo lo visual dentro de `state`; aca se abre en
 * `routePath`, `routeName` y `viewSettings` para no obligar a tocar la
 * cabecera ni cada vista.
 */
const aEspacioDePantalla = (registro) => {
  const estado = registro?.state || {}

  return {
    ...registro,
    routePath: normalizeRoutePath(estado.routePath),
    routeName: normalizeName(estado.routeName) || "Vista actual",
    assetGroupId: normalizeId(estado.assetGroupId),
    viewSettings: clonePlainObject(estado.viewSettings),
  }
}

const aEstadoGuardable = (snapshot) => ({
  routePath: normalizeRoutePath(snapshot.routePath),
  routeName: normalizeName(snapshot.routeName) || "Vista actual",
  assetGroupId: normalizeId(snapshot.assetGroupId),
  viewSettings: clonePlainObject(snapshot.viewSettings),
})

export function resetWorkspacesForTest() {
  registros.value = []
  activoPorEmpresa.value = {}
  listo.value = false
}

export function useWorkspaces({
  userId,
  currentRoutePath,
  currentRouteName,
  currentCompanyId,
  currentAssetGroupId,
  currentViewSettings,
} = {}) {
  const resolvedUserId = computed(() => normalizeId(unref(userId)))

  const buildCurrentViewSnapshot = (overrides = {}) => ({
    routePath: overrides.routePath ?? unref(currentRoutePath),
    routeName: overrides.routeName ?? unref(currentRouteName),
    companyId: normalizeId(overrides.companyId ?? unref(currentCompanyId)),
    assetGroupId: normalizeId(overrides.assetGroupId ?? unref(currentAssetGroupId)),
    viewSettings: overrides.viewSettings ?? unref(currentViewSettings),
  })

  const empresaActual = computed(() => normalizeId(unref(currentCompanyId)) || "")

  // Solo las de la empresa abierta (sin empresa, todas: no hay con que filtrar).
  const userWorkspaces = computed(() =>
    registros.value
      .filter((r) => !empresaActual.value || normalizeId(r.companyId) === empresaActual.value)
      .map(aEspacioDePantalla),
  )

  const activeWorkspaceId = computed({
    get: () => activoPorEmpresa.value[empresaActual.value] ?? null,
    set: (id) => {
      activoPorEmpresa.value = { ...activoPorEmpresa.value, [empresaActual.value]: id }
    },
  })

  const activeWorkspace = computed(() => {
    const activo = normalizeId(activeWorkspaceId.value)

    return (
      userWorkspaces.value.find((espacio) => normalizeId(espacio.id) === activo) ||
      userWorkspaces.value[0] ||
      null
    )
  })

  const setActiveWorkspaceId = (workspaceId = null) => {
    activeWorkspaceId.value = normalizeId(workspaceId) || null

    // Cual quedo abierto es preferencia de pantalla, no parte del
    // espacio: por eso viaja por el mismo camino que el resto.
    if (!empresaActual.value) return
    guardarPreferencia(claveDeActivo(empresaActual.value), activeWorkspaceId.value).catch((e) => {
      avisarPedido("[espacios] no se pudo recordar el espacio activo:", e)
    })
  }

  const resolveWorkspace = (workspaceId) => {
    const buscado = normalizeId(workspaceId)

    return userWorkspaces.value.find((espacio) => normalizeId(espacio.id) === buscado) || null
  }

  const resolveOwnedWorkspace = (workspaceId) => {
    const espacio = resolveWorkspace(workspaceId)

    return espacio?.ownedByCurrentUser ? espacio : null
  }

  const selectWorkspace = (workspaceId) => {
    const espacio = resolveWorkspace(workspaceId)

    if (!espacio) return null

    setActiveWorkspaceId(espacio.id)

    return espacio
  }

  const createWorkspace = async ({ name, sharedWithUserIds = [], ...overrides } = {}) => {
    const nombre = normalizeName(name)

    if (!nombre) return null

    const snapshot = buildCurrentViewSnapshot(overrides)

    try {
      const creado = await crearEspacio({
        name: nombre,
        companyId: snapshot.companyId,
        sharedWithUserIds,
        state: aEstadoGuardable(snapshot),
      })

      setActiveWorkspaceId(creado.id)

      return aEspacioDePantalla(creado)
    } catch (e) {
      avisarPedido("[espacios] no se pudo crear:", e)

      return null
    }
  }

  const parchear = async (workspaceId, cambios) => {
    const espacio = resolveOwnedWorkspace(workspaceId)

    if (!espacio) return null

    try {
      return aEspacioDePantalla(await actualizarEspacio(espacio.id, cambios))
    } catch (e) {
      avisarPedido("[espacios] no se pudo guardar:", e)

      return null
    }
  }

  const renameWorkspace = (workspaceId, name) => {
    const nombre = normalizeName(name)

    return nombre ? parchear(workspaceId, { name: nombre }) : null
  }

  const shareWorkspace = (workspaceId, sharedWithUserIds = []) => {
    return parchear(workspaceId, { sharedWithUserIds })
  }

  const saveCurrentWorkspaceView = async (workspaceId = activeWorkspaceId.value) => {
    // SIN ESPACIOS, GUARDAR ES CREAR la «Vista principal» (11-11-2026):
    // entrar ya no la crea -- ver `asegurarEspacioPorDefecto`, que se fue.
    if (!userWorkspaces.value.some((espacio) => espacio.ownedByCurrentUser) && !resolveWorkspace(workspaceId)) {
      return createWorkspace({ name: DEFAULT_WORKSPACE_NAME })
    }

    const snapshot = buildCurrentViewSnapshot()
    const guardado = await parchear(workspaceId, {
      companyId: snapshot.companyId,
      state: aEstadoGuardable(snapshot),
    })

    if (guardado) setActiveWorkspaceId(guardado.id)

    return guardado
  }

  const deleteWorkspace = async (workspaceId) => {
    const espacio = resolveOwnedWorkspace(workspaceId)
    const propios = userWorkspaces.value.filter((item) => item.ownedByCurrentUser)

    // Quedarse sin ninguno dejaria la cabecera sin nada que mostrar y sin
    // forma de volver a crear uno.
    if (!espacio || propios.length <= 1) return null

    try {
      await borrarEspacio(espacio.id)
    } catch (e) {
      avisarPedido("[espacios] no se pudo borrar:", e)

      return null
    }

    const siguiente = userWorkspaces.value[0] || null

    if (normalizeId(activeWorkspaceId.value) === normalizeId(espacio.id)) {
      setActiveWorkspaceId(siguiente?.id || null)
    }

    return siguiente
  }

  /**
   * Lo que quedo en el navegador de antes.
   *
   * Se sube una sola vez y recien cuando el servidor no tiene ninguno:
   * de lo contrario, cada maquina vieja volveria a plantar sus copias.
   * La clave local no se borra -- si algo sale mal, el respaldo sigue
   * ahi -- pero queda marcada como migrada.
   */
  const migrarDesDelNavegador = async () => {
    if (readJsonStorage(MIGRATED_STORAGE_KEY, false)) return
    if (registros.value.length) {
      writeJsonStorage(MIGRATED_STORAGE_KEY, true)

      return
    }

    const viejos = readJsonStorage(WORKSPACES_STORAGE_KEY, [])
    const mios = (Array.isArray(viejos) ? viejos : []).filter((espacio) => {
      return normalizeId(espacio?.userId) === resolvedUserId.value
    })

    if (!mios.length) return

    for (const viejo of mios) {
      try {
        await crearEspacio({
          name: normalizeName(viejo.name) || DEFAULT_WORKSPACE_NAME,
          companyId: normalizeId(viejo.companyId) || null,
          state: aEstadoGuardable(viejo),
        })
      } catch (e) {
        avisarPedido("[espacios] no se pudo migrar uno del navegador:", e)
      }
    }

    writeJsonStorage(MIGRATED_STORAGE_KEY, true)
  }

  watch(
    resolvedUserId,
    async (user) => {
      if (!user || listo.value) return

      listo.value = true

      await Promise.all([asegurarEspacios(), asegurarPreferencias()])
      await migrarDesDelNavegador()
      /*
       * ENTRAR NO ESCRIBE NADA (11-11-2026). Hasta esa fecha el primer
       * ingreso creaba una «Vista principal» con un POST: una escritura
       * auditada de un usuario de SOLO LECTURA por el solo hecho de
       * entrar, que se reintentaba en cada carga si fallaba y que dos
       * pestañas abiertas a la vez podian duplicar. Sin espacios, la
       * cabecera ya muestra «Vista principal» (`WorkspaceSelector`), y se
       * escribe recien cuando la persona guarda una vista.
       */

      elegirRecordado()
    },
    { immediate: true },
  )

  /*
   * Al entrar a una empresa: la que se eligio EN ESA empresa; si no hay, la
   * de la preferencia vieja (una por persona) cuando es de esta empresa; y si
   * no, la primera de esta empresa. Nunca una de otra empresa.
   */
  function elegirRecordado() {
    if (!listo.value || activeWorkspaceId.value) return
    const deEstaEmpresa = (id) => userWorkspaces.value.some((espacio) => normalizeId(espacio.id) === normalizeId(id))
    const propio = normalizeId(leerPreferencia(claveDeActivo(empresaActual.value), ""))
    const viejo = normalizeId(leerPreferencia(ACTIVE_WORKSPACE_PREFERENCE, ""))
    const elegido = [propio, viejo].find((id) => id && deEstaEmpresa(id)) || userWorkspaces.value[0]?.id || null
    if (elegido) activeWorkspaceId.value = elegido
  }

  watch(empresaActual, () => elegirRecordado())

  watch(userWorkspaces, (espacios) => {
    if (!espacios.length) return

    const sigue = espacios.some((espacio) => {
      return normalizeId(espacio.id) === normalizeId(activeWorkspaceId.value)
    })

    if (!sigue) activeWorkspaceId.value = espacios[0].id
  })

  return {
    workspaces: userWorkspaces,
    activeWorkspaceId: computed(() => activeWorkspace.value?.id || null),
    activeWorkspace,

    // Mirar un espacio sin abrirlo: quien avisa de cambios sin guardar
    // necesita su nombre antes de decidir si cambia.
    resolveWorkspace,
    selectWorkspace,
    createWorkspace,
    renameWorkspace,
    shareWorkspace,
    saveCurrentWorkspaceView,
    deleteWorkspace,
  }
}
