import { watch } from "vue"

import { DEFAULT_PROJECTION_RANGE } from "../../utils/maintenance/maintenanceChartData.js"
import { sanitizePanelOrder } from "../../utils/maintenance/dashboardLayoutUtils.js"

/**
 * Mantenciones dentro de un espacio de trabajo.
 *
 * Hasta ahora el unico modulo que contaba que estaba mostrando era
 * Activos, y por eso el boton Guardar quedaba gris en todas las demas
 * pantallas: sin nadie que publique, no hay con que comparar y el
 * espacio "no tiene cambios" siempre.
 *
 * Se publica SOLO configuracion de pantalla. Nada de lo que hay aca
 * cambia un plan ni una orden: abrir un espacio guardado no puede tener
 * consecuencias sobre los datos.
 */

export const MAINTENANCE_WORKSPACE_MODULE = "mantenciones"

const TABS = ["fleet", "analysis", "orders"]
const ORDER_VIEWS = ["open", "scheduled", "history", "all"]

const unaDe = (valor, permitidos, porDefecto) => {
  return permitidos.includes(valor) ? valor : porDefecto
}

const texto = (valor) => String(valor ?? "")

export function useMaintenanceWorkspaceState({
  route,
  companyId,
  activeTab,
  search,
  statusFilter,
  typeFilter,
  assetFilter,
  orderView,
  orderStatusFilter,
  projectionRange,
  panelOrder,
  panelOrderDefault = [],
  selectedAssetId,
  publishWorkspaceViewState,
  pendingWorkspaceViewRestore,
}) {
  const construirEstado = () => ({
    module: MAINTENANCE_WORKSPACE_MODULE,
    activeTab: activeTab.value,
    search: search.value,
    statusFilter: statusFilter.value,
    typeFilter: typeFilter.value,
    assetFilter: assetFilter.value,
    orderView: orderView.value,
    orderStatusFilter: orderStatusFilter.value,
    projectionRange: projectionRange.value,
    panelOrder: [...(panelOrder.value || [])],
    selectedAssetId: selectedAssetId.value || null,
  })

  const publicar = () => {
    publishWorkspaceViewState({
      module: MAINTENANCE_WORKSPACE_MODULE,
      companyId: companyId.value,
      routePath: route.fullPath || route.path,
      routeName: "Mantenciones",
      settings: construirEstado(),
    })
  }

  /**
   * Se aplica lo que venga, saneado. Un espacio guardado hace meses
   * puede traer una solapa que ya no existe o un tipo de mantencion que
   * alguien borro: eso no puede dejar la pantalla en un estado que no se
   * puede elegir desde la interfaz.
   */
  const aplicar = (settings = {}) => {
    if (!settings || (settings.module && settings.module !== MAINTENANCE_WORKSPACE_MODULE)) return

    activeTab.value = unaDe(settings.activeTab, TABS, "fleet")
    search.value = texto(settings.search)
    statusFilter.value = texto(settings.statusFilter) || "all"
    typeFilter.value = texto(settings.typeFilter)
    assetFilter.value = texto(settings.assetFilter)
    orderView.value = unaDe(settings.orderView, ORDER_VIEWS, "open")
    orderStatusFilter.value = texto(settings.orderStatusFilter) || "all"
    projectionRange.value = texto(settings.projectionRange) || DEFAULT_PROJECTION_RANGE

    if (settings.panelOrder) {
      panelOrder.value = sanitizePanelOrder(settings.panelOrder, panelOrderDefault)
    }

    if (settings.selectedAssetId !== undefined) {
      selectedAssetId.value = settings.selectedAssetId || null
    }
  }

  watch(
    [
      companyId,
      activeTab,
      search,
      statusFilter,
      typeFilter,
      assetFilter,
      orderView,
      orderStatusFilter,
      projectionRange,
      panelOrder,
      selectedAssetId,
    ],
    publicar,
    { deep: true, immediate: true },
  )

  watch(
    pendingWorkspaceViewRestore,
    (pedido) => {
      if (!pedido?.settings) return
      // El pedido viaja con la ruta desde donde se guardo: si es de otra
      // pantalla, no es para nosotros.
      if (pedido.routePath && pedido.routePath !== route.fullPath) return

      aplicar(pedido.settings)
    },
    { immediate: true },
  )

  return { aplicar, construirEstado }
}
