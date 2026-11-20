import { computed, ref, unref, watch } from "vue"

import {
  asegurarTiposDePlan,
  createApiMaintenanceAdapter,
  recargarMantenciones,
  recargarRitmos,
} from "../../services/maintenance/apiMaintenanceAdapter.js"
import { indexUsageRates } from "../../utils/maintenance/maintenanceChartData.js"
import {
  buildContextSummary,
  buildFleetCards,
  buildTypeOptions,
  filterFleetRows,
  focusRowsOnType,
} from "../../utils/maintenance/maintenanceFleetUtils.js"
import {
  OPEN_ORDER_STATUSES,
  buildFleetRows,
  buildMaintenanceSummary,
  buildTypeRank,
  sortPlansByUrgency,
} from "../../utils/maintenance/formatoMantencionesActual.js"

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

/*
 * Dos pestanas.
 *
 * El Tablero era una pantalla aparte que contaba lo mismo que la Flota
 * con otras palabras, y obligaba a cambiar de solapa para hacer algo con
 * lo que acababa de leer. Ahora la Flota ES el tablero: la banda de
 * accion y las tarjetas arriba, la lista que filtran abajo.
 */
export const MAINTENANCE_TABS = [
  { id: "fleet", label: "Flota", icon: "fleet" },
  { id: "analysis", label: "Análisis", icon: "dashboard" },
  { id: "orders", label: "Órdenes", icon: "orders" },
]

export const ORDER_VIEWS = [
  { id: "open", label: "Abiertas" },
  { id: "scheduled", label: "Programadas" },
  { id: "history", label: "Cerradas" },
  { id: "all", label: "Todas" },
]

export function useMaintenanceModule({ companyId, focusAssetId = null, assets = null }) {
  const {
    planTypes,
    cargando,
    error,
    getPlans,
    getOrders,
    getUsageRates,
    createPlan,
    updatePlan,
    deletePlan,
    createOrder,
    updateOrder,
    deleteOrder,
    getOrderItems,
    addOrderItem,
    deleteOrderItem,
    createPlanType,
    updatePlanType,
    deletePlanType,
    applyPlanType,
    savePlanTypeOrder,
  } = createApiMaintenanceAdapter()

  const activeTab = ref("fleet")
  const search = ref("")
  const statusFilter = ref("all")
  const typeFilter = ref("")
  const orderStatusFilter = ref("all")
  const orderView = ref("open")
  const assetFilter = ref("")

  const resolvedCompanyId = computed(() => String(unref(companyId) || ""))

  watch(
    resolvedCompanyId,
    (empresa) => {
      if (!empresa) return

      asegurarTiposDePlan(empresa)
      recargarMantenciones(empresa)
      recargarRitmos(empresa)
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

  /* Indexado por equipo: los graficos preguntan por assetId. */
  const usageRates = computed(() => indexUsageRates(getUsageRates(resolvedCompanyId.value)))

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

  /*
   * La pestana de Ordenes cambia de vista en vez de cambiar de pestana:
   * abiertas, programadas, cerradas o todas. Son la misma lista mirada
   * distinto, no tres modulos.
   */
  const orderViewRows = computed(() => {
    if (orderView.value === "scheduled") return scheduledOrders.value
    if (orderView.value === "history") return historyOrders.value
    if (orderView.value === "all") return visibleOrders.value

    return visibleOrders.value.filter((orden) => OPEN_ORDER_STATUSES.includes(orden.status))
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

  /*
   * El orden del catalogo, como rango comparable. Lo eligio la empresa
   * arrastrando, asi que vale para toda la pantalla y para el informe.
   */
  const typeRank = computed(() => buildTypeRank(planTypes.value))

  /*
   * El resumen es el registro de la flota: una fila por equipo, tenga
   * planes o no. Listar solo planes dejaba la pantalla en blanco hasta
   * que alguien cargara el primero, y un equipo SIN plan es justamente
   * lo que hay que ver.
   */
  const fleetRows = computed(() => {
    return buildFleetRows(unref(assets) || [], plans.value, typeRank.value)
  })

  /** Los tipos que alguien aplico de verdad, que es por lo que se filtra. */
  const typeOptions = computed(() => buildTypeOptions(plans.value, typeRank.value))

  const typeLabel = computed(() => {
    return typeOptions.value.find((tipo) => tipo.key === typeFilter.value)?.label || ""
  })

  /*
   * Con un tipo elegido, cada fila pasa a mostrar el estado DE ESE tipo
   * en vez de su peor estado, y los que no lo tienen quedan como "sin
   * mantencion". Que tres camiones no tengan cambio de aceite es la
   * respuesta mas util a "como viene el cambio de aceite".
   */
  const focusedFleetRows = computed(() => {
    return focusRowsOnType(fleetRows.value, typeFilter.value, typeRank.value)
  })

  /*
   * Lo que abarcan las tarjetas: tipo y busqueda si, estado no. Las
   * tarjetas SON el filtro de estado, asi que recontarlas con ese filtro
   * puesto dejaria todas en cero menos una.
   */
  const scopedFleetRows = computed(() => {
    return filterFleetRows(focusedFleetRows.value, { search: search.value }).filter((fila) => {
      return !assetFilter.value || String(fila.assetId) === String(assetFilter.value)
    })
  })

  const visibleFleetRows = computed(() => {
    return filterFleetRows(scopedFleetRows.value, { status: statusFilter.value })
  })

  const fleetCards = computed(() => {
    return buildFleetCards(scopedFleetRows.value, { fleetSize: fleetRows.value.length })
  })

  const contextSummary = computed(() => {
    return buildContextSummary({
      rows: scopedFleetRows.value,
      fleetSize: fleetRows.value.length,
      typeLabel: typeLabel.value,
      statusId: statusFilter.value,
      search: search.value,
    })
  })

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
    typeFilter,
    typeOptions,
    typeLabel,
    typeRank,
    orderStatusFilter,
    orderView,
    orderViews: ORDER_VIEWS,
    assetFilter,

    planTypes,
    cargando,
    error,

    plans,
    orders,
    usageRates,
    fleetRows,
    scopedFleetRows,
    visibleFleetRows,
    fleetCards,
    contextSummary,
    visiblePlans,
    visibleOrders,
    orderViewRows,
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

    createPlanType: conEmpresa(createPlanType),
    updatePlanType,
    deletePlanType,
    applyPlanType: conEmpresa(applyPlanType),
    savePlanTypeOrder: conEmpresa(savePlanTypeOrder),
  }
}
