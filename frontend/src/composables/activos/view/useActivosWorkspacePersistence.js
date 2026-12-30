import { claveDePersona } from "../../../services/storage/claveDePersona.js"
import { ref, watch } from "vue"

import { readJsonStorage, writeJsonStorage } from "../../../services/storage/browserStorage.js"
import { normalizeMapViewState } from "../../../utils/activos/mapViewStateUtils.js"
import { normalizeId } from "../../../utils/idUtils.js"

import { GEOFENCE_LOCATION_ADDRESS_STORAGE_KEY } from "../../../services/storage/geocercaComoDireccion.js"
const ACTIVOS_WORKSPACE_MODULE = "activos"
const ALLOWED_SIDEBAR_SECTIONS = ["activos", "reportes", "itinerarios", "geocercas"]

/**
 * LAS CUATRO SOLAPAS QUE SE MUDARON, Y A DONDE.
 *
 * Es la unica «direccion vieja» que de verdad existia: las solapas no
 * tenian URL --la unica era `/app/<empresa>/activos`-- pero el espacio
 * de trabajo guardado SI guarda `activeSidebarSection`, y en la base hay
 * espacios que dicen «variables», «limites», «avanzado» o «etiquetas».
 *
 * Sin esto, esa seccion ya no existe y `applyActiveSection` cae en
 * Activos EN SILENCIO: el que guardo su espacio en Variables abre Flota
 * y no entiende que paso. Con esto, el espacio lo lleva a la pantalla
 * nueva, que es lo que pidio cuando lo guardo.
 *
 * Las claves son las de la solapa y no se pueden cambiar: son lo que
 * quedo escrito en la base. Y no se borra la fila guardada: la proxima
 * vez que se publique el estado quedara en «activos», sin pisarle nada a
 * nadie mientras tanto.
 */
const SECCIONES_MUDADAS = {
  etiquetas: "etiquetas",
  limites: "limites",
  avanzado: "avanzado",
  variables: "variables",
}
// `alerts` se mantiene por los espacios de trabajo guardados: era un
// resto que filtraba detenidos, y ahora es alias de `alertas`. Las claves
// NO se pueden cambiar -- son lo que quedo escrito en la base.
const ALLOWED_STATUS_FILTERS = [
  "all", "online", "offline", "nunca", "moving", "stopped", "idle", "alertas", "alerts",
]

const normalizeWorkspaceSidebarSection = (section) => {
  return ALLOWED_SIDEBAR_SECTIONS.includes(section) ? section : "activos"
}

const normalizeWorkspaceStatusFilter = (filter) => {
  return ALLOWED_STATUS_FILTERS.includes(filter) ? filter : "all"
}

const normalizeWorkspaceSectionSearch = (search = {}) => {
  if (!search || typeof search !== "object" || Array.isArray(search)) {
    return {}
  }

  return ALLOWED_SIDEBAR_SECTIONS.reduce((normalizedSearch, section) => {
    if (search[section] === undefined) return normalizedSearch

    return {
      ...normalizedSearch,
      [section]: String(search[section] || ""),
    }
  }, {})
}

const normalizeWorkspaceColumnKeys = (keys = []) => {
  if (!Array.isArray(keys)) return []

  return Array.from(new Set(keys.map((key) => String(key || "").trim()).filter(Boolean)))
}

const normalizeWorkspaceColumnWidths = (widthsByKey = {}) => {
  if (!widthsByKey || typeof widthsByKey !== "object" || Array.isArray(widthsByKey)) {
    return {}
  }

  return Object.entries(widthsByKey).reduce((normalizedWidths, [key, width]) => {
    const columnKey = String(key || "").trim()
    const columnWidth = Number(width)

    if (!columnKey || !Number.isFinite(columnWidth)) return normalizedWidths

    return {
      ...normalizedWidths,
      [columnKey]: columnWidth,
    }
  }, {})
}

export const normalizeFleetTableColumnPreferences = (preferences = {}) => {
  if (!preferences || typeof preferences !== "object" || Array.isArray(preferences)) {
    return {}
  }

  return {
    visibleColumnKeys: normalizeWorkspaceColumnKeys(preferences.visibleColumnKeys),
    columnOrderKeys: normalizeWorkspaceColumnKeys(
      preferences.columnOrderKeys || preferences.order || preferences.columnOrder,
    ),
    columnWidthsByKey: normalizeWorkspaceColumnWidths(preferences.columnWidthsByKey),
  }
}

export function useActivosWorkspacePersistence({
  activeCompanyId,
  activeSidebarSection,
  applyFleetSortState,
  applyMapViewState,
  fleetSortState,
  mapViewState,
  ensureSelectedActivo,
  onSeccionMudada,
  leftPanelWidth,
  pendingWorkspaceViewRestore,
  persistPanelWidth,
  publishWorkspaceViewState,
  refreshMapLayout,
  route,
  sectionSearch,
  selectCityAssetGroup,
  selectVehicleAssetGroup,
  selectedGeofenceId,
  selectedId,
  selectedCityAssetGroupId,
  selectedVehicleAssetGroupId,
  statusFilter,
}) {
  const useGeofenceLocationAddress = ref(
    readJsonStorage(claveDePersona(GEOFENCE_LOCATION_ADDRESS_STORAGE_KEY), true),
  )
  const fleetTableColumnPreferences = ref({})

  const setUseGeofenceLocationAddress = (enabled) => {
    useGeofenceLocationAddress.value = Boolean(enabled)
  }

  const setFleetTableColumnPreferences = (preferences = {}) => {
    fleetTableColumnPreferences.value = normalizeFleetTableColumnPreferences(preferences)
  }

  const buildActivosWorkspaceSettings = () => {
    return {
      module: ACTIVOS_WORKSPACE_MODULE,
      statusFilter: statusFilter.value,
      activeSidebarSection: activeSidebarSection.value,
      sectionSearch: normalizeWorkspaceSectionSearch(sectionSearch.value),
      selectedActivoId: normalizeId(selectedId.value),
      selectedGeofenceId: normalizeId(selectedGeofenceId.value),
      selectedCityAssetGroupId: normalizeId(selectedCityAssetGroupId.value),
      selectedVehicleAssetGroupId: normalizeId(selectedVehicleAssetGroupId.value),
      leftPanelWidth: leftPanelWidth.value,
      fleetLayout: {
        leftPanelWidth: leftPanelWidth.value,
      },
      fleetTableColumns: normalizeFleetTableColumnPreferences(fleetTableColumnPreferences.value),
      useGeofenceLocationAddress: Boolean(useGeofenceLocationAddress.value),
      // Donde esta parado el mapa, con que capa y que se ve encima. Es lo
      // que mas cuesta reconstruir a mano al volver a una vista guardada.
      map: normalizeMapViewState(mapViewState?.value),
      // Por que columna esta ordenada la lista y en que sentido.
      fleetSort: {
        columnKey: String(fleetSortState?.value?.columnKey || ""),
        direction: fleetSortState?.value?.direction === "desc" ? "desc" : "asc",
      },
    }
  }

  const publishActivosWorkspaceState = () => {
    publishWorkspaceViewState({
      module: ACTIVOS_WORKSPACE_MODULE,
      companyId: activeCompanyId.value,
      routePath: route.fullPath || route.path,
      routeName: "Activos",
      settings: buildActivosWorkspaceSettings(),
    })
  }

  const applyActivosWorkspaceSettings = async (settings = {}) => {
    if (!settings || (settings.module && settings.module !== ACTIVOS_WORKSPACE_MODULE)) return

    if (settings.sectionSearch && typeof settings.sectionSearch === "object") {
      sectionSearch.value = {
        ...sectionSearch.value,
        ...normalizeWorkspaceSectionSearch(settings.sectionSearch),
      }
    }

    /*
     * Un espacio guardado en una solapa que se mudo a Configuracion no
     * cae en Activos: se redirige a la pantalla donde esta ahora.
     */
    const seccionMudada = SECCIONES_MUDADAS[String(settings.activeSidebarSection || "")]

    if (seccionMudada && typeof onSeccionMudada === "function") {
      onSeccionMudada(seccionMudada)
    }

    activeSidebarSection.value = normalizeWorkspaceSidebarSection(settings.activeSidebarSection)
    statusFilter.value = normalizeWorkspaceStatusFilter(settings.statusFilter)

    const restoredCityGroupId =
      settings.selectedCityAssetGroupId ??
      // Compatibilidad con workspaces guardados antes de renombrar el filtro.
      settings.selectedPersonalAssetGroupId

    if (restoredCityGroupId !== undefined) {
      selectCityAssetGroup(restoredCityGroupId || null)
    }

    if (settings.selectedVehicleAssetGroupId !== undefined) {
      selectVehicleAssetGroup(settings.selectedVehicleAssetGroupId || null)
    }

    const restoredLeftPanelWidth = settings.fleetLayout?.leftPanelWidth ?? settings.leftPanelWidth

    if (restoredLeftPanelWidth !== undefined) {
      persistPanelWidth(restoredLeftPanelWidth)
    }

    if (settings.fleetTableColumns || settings.tableColumns) {
      setFleetTableColumnPreferences(settings.fleetTableColumns || settings.tableColumns)
    }

    if (typeof settings.useGeofenceLocationAddress === "boolean") {
      setUseGeofenceLocationAddress(settings.useGeofenceLocationAddress)
    }

    if (settings.map && typeof applyMapViewState === "function") {
      applyMapViewState(settings.map)
    }

    if (settings.fleetSort && typeof applyFleetSortState === "function") {
      applyFleetSortState(settings.fleetSort)
    }

    if (settings.selectedGeofenceId !== undefined) {
      selectedGeofenceId.value = normalizeId(settings.selectedGeofenceId) || null
    }

    /*
     * LO QUE PIDE LA DIRECCION MANDA SOBRE LO GUARDADO (11-12-2026): la barra
     * de busqueda global abre `?activoId=` (ese vehiculo) o `?buscar=` (la
     * flota filtrada). Restaurar el espacio despues la pisaba, y
     * `ensureSelectedActivo` con la flota todavia sin cargar borraba la
     * seleccion: se llegaba a Flota sin el vehiculo pedido.
     */
    const activoDeLaRuta = normalizeId(route?.query?.activoId || route?.query?.assetId || route?.query?.asset)
    const buscarDeLaRuta = String(route?.query?.buscar || "").trim()
    if (buscarDeLaRuta) {
      sectionSearch.value = { ...sectionSearch.value, activos: buscarDeLaRuta }
      activeSidebarSection.value = "activos"
      statusFilter.value = "all"
    }

    const nextSelectedActivoId = activoDeLaRuta || normalizeId(settings.selectedActivoId || settings.selectedId)

    if (nextSelectedActivoId) {
      selectedId.value = nextSelectedActivoId
    }

    if (!activoDeLaRuta) ensureSelectedActivo()
    await refreshMapLayout(true)
  }

  watch(useGeofenceLocationAddress, (enabled) => {
    writeJsonStorage(claveDePersona(GEOFENCE_LOCATION_ADDRESS_STORAGE_KEY), Boolean(enabled))
  })

  watch(
    [
      activeCompanyId,
      statusFilter,
      activeSidebarSection,
      sectionSearch,
      selectedId,
      selectedGeofenceId,
      selectedCityAssetGroupId,
      selectedVehicleAssetGroupId,
      leftPanelWidth,
      fleetTableColumnPreferences,
      useGeofenceLocationAddress,
      mapViewState,
      fleetSortState,
    ],
    publishActivosWorkspaceState,
    {
      deep: true,
      immediate: true,
    },
  )

  watch(
    pendingWorkspaceViewRestore,
    (request) => {
      if (!request?.settings) return
      if (request.routePath && request.routePath !== route.fullPath) return

      void applyActivosWorkspaceSettings(request.settings)
    },
    {
      immediate: true,
    },
  )

  return {
    fleetTableColumnPreferences,
    setFleetTableColumnPreferences,
    setUseGeofenceLocationAddress,
    useGeofenceLocationAddress,
  }
}
