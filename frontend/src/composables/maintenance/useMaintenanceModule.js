import { computed, ref, unref, watch } from "vue"

import {
  asegurarTiposDePlan,
  createApiMaintenanceAdapter,
  recargarMantenciones,
} from "../../services/maintenance/apiMaintenanceAdapter.js"
import {
  OPEN_ORDER_STATUSES,
  buildMaintenanceSummary,
  sortPlansByUrgency,
} from "../../utils/maintenance/maintenanceFormatUtils.js"

/**
 * Estado del modulo de Mantenciones.
 *
 * Es notablemente mas chico que el anterior (1.470 lineas) porque ya no
 * tiene que calcular nada: el estado de cada plan, la lectura actual y
 * lo que falta vienen resueltos del servidor. Aca solo quedan los
 * filtros de pantalla y que pestana esta abierta.
 */

const normalizeText = (value) =>
  String(value ?? "")
    .trim()
    .toLowerCase()

export const MAINTENANCE_TABS = [
  { id: "overview", label: "Resumen" },
  { id: "orders", label: "Órdenes de trabajo" },
  { id: "calendar", label: "Calendario" },
  { id: "history", label: "Historial" },
  { id: "costs", label: "Costos" },
]

export function useMaintenanceModule({ companyId, focusAssetId = null }) {
  const {
    planTypes,
    cargando,
    error,
    getPlans,
    getOrders,
    createPlan,
    updatePlan,
    deletePlan,
    createOrder,
    updateOrder,
    deleteOrder,
    getOrderItems,
    addOrderItem,
    deleteOrderItem,
  } = createApiMaintenanceAdapter()

  const activeTab = ref("overview")
  const search = ref("")
  const statusFilter = ref("all")
  const orderStatusFilter = ref("all")
  const assetFilter = ref("")

  const resolvedCompanyId = computed(() => String(unref(companyId) || ""))

  watch(
    resolvedCompanyId,
    (empresa) => {
      if (!empresa) return

      asegurarTiposDePlan()
      recargarMantenciones(empresa)
    },
    { immediate: true },
  )

  /*
   * Entrar desde la lista de activos con un equipo ya elegido: la vista
   * abre filtrada por ese equipo en vez de mostrar la flota entera y
   * obligar a buscarlo.
   */
  watch(
    () => unref(focusAssetId),
    (assetId) => {
      if (assetId) assetFilter.value = String(assetId)
    },
    { immediate: true },
  )

  const plans = computed(() => getPlans(resolvedCompanyId.value))
  const orders = computed(() => getOrders(resolvedCompanyId.value))

  const coincideBusqueda = (texto) => {
    const termino = normalizeText(search.value)

    return !termino || normalizeText(texto).includes(termino)
  }

  const coincideEquipo = (item) => {
    return !assetFilter.value || String(item.assetId) === String(assetFilter.value)
  }

  const visiblePlans = computed(() => {
    return sortPlansByUrgency(
      plans.value.filter((plan) => {
        if (!coincideEquipo(plan)) return false
        if (statusFilter.value !== "all" && plan.status !== statusFilter.value) return false

        return coincideBusqueda(`${plan.name} ${plan.assetName} ${plan.assetPatente}`)
      }),
    )
  })

  const visibleOrders = computed(() => {
    return orders.value.filter((orden) => {
      if (!coincideEquipo(orden)) return false
      if (orderStatusFilter.value !== "all" && orden.status !== orderStatusFilter.value) {
        return false
      }

      return coincideBusqueda(
        `${orden.title} ${orden.assetName} ${orden.assetPatente} OT-${orden.number}`,
      )
    })
  })

  /** Historial: lo cerrado, lo mas reciente primero. */
  const historyOrders = computed(() => {
    return visibleOrders.value
      .filter((orden) => !OPEN_ORDER_STATUSES.includes(orden.status))
      .sort((primera, segunda) => {
        return String(segunda.closedAt || "").localeCompare(String(primera.closedAt || ""))
      })
  })

  /** Calendario: lo que tiene fecha y todavia no se cerro. */
  const scheduledOrders = computed(() => {
    return visibleOrders.value
      .filter((orden) => orden.scheduledFor && OPEN_ORDER_STATUSES.includes(orden.status))
      .sort((primera, segunda) => {
        return String(primera.scheduledFor).localeCompare(String(segunda.scheduledFor))
      })
  })

  const summary = computed(() => buildMaintenanceSummary(plans.value, orders.value))

  const assetsWithMaintenance = computed(() => {
    const porId = new Map()

    ;[...plans.value, ...orders.value].forEach((item) => {
      if (!porId.has(item.assetId)) {
        porId.set(item.assetId, {
          id: item.assetId,
          name: item.assetName,
          patente: item.assetPatente,
        })
      }
    })

    return [...porId.values()].sort((primero, segundo) => {
      return String(primero.name).localeCompare(String(segundo.name), "es")
    })
  })

  const conEmpresa =
    (accion) =>
    (...args) =>
      accion(...args, resolvedCompanyId.value)

  return {
    activeTab,
    tabs: MAINTENANCE_TABS,
    search,
    statusFilter,
    orderStatusFilter,
    assetFilter,

    planTypes,
    cargando,
    error,

    plans,
    orders,
    visiblePlans,
    visibleOrders,
    historyOrders,
    scheduledOrders,
    summary,
    assetsWithMaintenance,

    createPlan: conEmpresa(createPlan),
    updatePlan: conEmpresa(updatePlan),
    deletePlan: conEmpresa(deletePlan),
    createOrder: conEmpresa(createOrder),
    updateOrder: conEmpresa(updateOrder),
    deleteOrder: conEmpresa(deleteOrder),
    addOrderItem: conEmpresa(addOrderItem),
    deleteOrderItem: conEmpresa(deleteOrderItem),
    getOrderItems,
  }
}
