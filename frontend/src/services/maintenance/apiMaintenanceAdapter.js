import { ref } from "vue"

import { pedirAutenticado } from "../auth/apiAuthAdapter.js"

/**
 * Mantenciones contra la API.
 *
 * El modulo anterior no tenia adaptador porque no tenia donde guardar:
 * todo vivia en `ref([])` y se perdia al recargar.
 *
 * El ESTADO de cada plan viene calculado del servidor. Aca no se
 * recalcula: el resumen, la lista y un reporte tienen que decir lo
 * mismo, y dos implementaciones de la misma regla terminan divergiendo.
 *
 * Los refs son de modulo, como el resto de los adaptadores: dos
 * componentes de la misma pantalla tienen que ver la misma lista.
 */

const planTypes = ref([])
const usageRatesByCompanyId = ref({})
const plansByCompanyId = ref({})
const ordersByCompanyId = ref({})
const cargando = ref(false)
const error = ref(null)

let tiposCargados = null
let empresaDeLosTipos = null

const normalizeId = (value) => String(value ?? "").trim()

const setPorEmpresa = (contenedor, companyId, valor) => {
  contenedor.value = { ...contenedor.value, [normalizeId(companyId)]: valor }
}

/**
 * El catalogo viene ordenado por el servidor.
 *
 * El orden es de la empresa -- cada cliente tiene sus prioridades -- asi
 * que se pide con `companyId`. Reordenar aca por nombre tiraria a la
 * basura lo que alguien acomodo arrastrando.
 */
export const recargarTiposDePlan = async (companyId) => {
  const empresa = normalizeId(companyId)

  try {
    const consulta = empresa ? `?${new URLSearchParams({ companyId: empresa })}` : ""

    planTypes.value = (await pedirAutenticado(`/api/maintenance-plan-types${consulta}`)) || []
    empresaDeLosTipos = empresa
  } catch (e) {
    error.value = e.message
    console.error("[mantenciones] no se pudieron cargar los tipos de plan:", e)
  }

  return planTypes.value
}

export const asegurarTiposDePlan = (companyId) => {
  const empresa = normalizeId(companyId)

  // Cambiar de empresa cambia el orden, asi que se vuelve a pedir.
  if (!tiposCargados || empresa !== empresaDeLosTipos) {
    tiposCargados = recargarTiposDePlan(empresa)
  }

  return tiposCargados
}

/**
 * Planes y ordenes se piden juntos a proposito: el estado "en taller" de
 * un plan depende de que haya una orden abierta, asi que mostrar una
 * lista recien traida al lado de otra vieja daria una pantalla que se
 * contradice a si misma.
 */
export const recargarMantenciones = async (companyId) => {
  const empresa = normalizeId(companyId)

  if (!empresa) return

  cargando.value = true
  error.value = null

  const consulta = new URLSearchParams({ companyId: empresa })

  try {
    const [planes, ordenes] = await Promise.all([
      pedirAutenticado(`/api/maintenance-plans?${consulta}`),
      pedirAutenticado(`/api/maintenance-work-orders?${consulta}`),
    ])

    setPorEmpresa(plansByCompanyId, empresa, planes || [])
    setPorEmpresa(ordersByCompanyId, empresa, ordenes || [])
  } catch (e) {
    error.value = e.message
    console.error("[mantenciones] no se pudieron cargar:", e)
  } finally {
    cargando.value = false
  }
}

/**
 * El ritmo de uso de cada equipo, del historial de telemetria.
 *
 * Va aparte de planes y ordenes porque no cambia de un minuto a otro --
 * es un promedio de 30 dias -- y porque un equipo que no reporta
 * odometro simplemente no viene en la lista. Su ausencia es el dato.
 */
export const recargarRitmos = async (companyId) => {
  const empresa = normalizeId(companyId)

  if (!empresa) return []

  try {
    const consulta = new URLSearchParams({ companyId: empresa, dias: "30" })
    const ritmos = (await pedirAutenticado(`/api/maintenance-usage-rates?${consulta}`)) || []

    setPorEmpresa(usageRatesByCompanyId, empresa, ritmos)

    return ritmos
  } catch (e) {
    // Sin ritmos la pantalla sigue: los planes por fecha se proyectan
    // igual y los de odometro quedan como "sin ritmo conocido".
    console.error("[mantenciones] no se pudo cargar el ritmo de uso:", e)
    setPorEmpresa(usageRatesByCompanyId, empresa, [])

    return []
  }
}

export const createApiMaintenanceAdapter = () => {
  const getUsageRates = (companyId) => usageRatesByCompanyId.value[normalizeId(companyId)] || []
  const getPlans = (companyId) => plansByCompanyId.value[normalizeId(companyId)] || []
  const getOrders = (companyId) => ordersByCompanyId.value[normalizeId(companyId)] || []

  const conRecarga = async (peticion, companyId) => {
    const resultado = await peticion

    await recargarMantenciones(companyId)

    return resultado
  }

  const createPlan = (plan, companyId) => {
    return conRecarga(
      pedirAutenticado("/api/maintenance-plans", {
        method: "POST",
        body: JSON.stringify({ ...plan, companyId }),
      }),
      companyId,
    )
  }

  const updatePlan = (planId, cambios, companyId) => {
    return conRecarga(
      pedirAutenticado(`/api/maintenance-plans/${planId}`, {
        method: "PATCH",
        body: JSON.stringify(cambios),
      }),
      companyId,
    )
  }

  const deletePlan = (planId, companyId) => {
    return conRecarga(
      pedirAutenticado(`/api/maintenance-plans/${planId}`, { method: "DELETE" }),
      companyId,
    )
  }

  const createOrder = (orden, companyId) => {
    return conRecarga(
      pedirAutenticado("/api/maintenance-work-orders", {
        method: "POST",
        body: JSON.stringify({ ...orden, companyId }),
      }),
      companyId,
    )
  }

  /*
   * Cambiar el estado pasa por el mismo PATCH. Finalizar una orden mueve
   * la base de su plan, y eso lo hace el servidor: si el cliente tuviera
   * que acordarse de mandar las dos cosas, alguna pantalla se olvidaria.
   */
  const updateOrder = (orderId, cambios, companyId) => {
    return conRecarga(
      pedirAutenticado(`/api/maintenance-work-orders/${orderId}`, {
        method: "PATCH",
        body: JSON.stringify(cambios),
      }),
      companyId,
    )
  }

  const deleteOrder = (orderId, companyId) => {
    return conRecarga(
      pedirAutenticado(`/api/maintenance-work-orders/${orderId}`, { method: "DELETE" }),
      companyId,
    )
  }

  /*
   * El catalogo de tipos. Editarlo NO reescribe los planes ya creados:
   * cada plan guarda su propio intervalo desde que nace. El tipo es de
   * donde salio, no una plantilla viva.
   */
  const createPlanType = async (tipo, companyId) => {
    const creado = await pedirAutenticado("/api/maintenance-plan-types", {
      method: "POST",
      body: JSON.stringify({ ...tipo, companyId }),
    })

    await recargarTiposDePlan()

    return creado
  }

  /**
   * Guardar el orden del catalogo.
   *
   * Se manda la lista completa y no solo lo que se movio: el servidor
   * tendria que resolver el corrimiento del resto, y dos pestanas
   * arrastrando a la vez dejarian huecos.
   */
  const savePlanTypeOrder = async (typeIds, companyId) => {
    const ordenados = await pedirAutenticado("/api/maintenance-plan-types/order", {
      method: "PUT",
      body: JSON.stringify({ typeIds, companyId }),
    })

    planTypes.value = ordenados || planTypes.value

    return planTypes.value
  }

  const updatePlanType = async (typeId, cambios) => {
    const actualizado = await pedirAutenticado(`/api/maintenance-plan-types/${typeId}`, {
      method: "PATCH",
      body: JSON.stringify(cambios),
    })

    await recargarTiposDePlan()

    return actualizado
  }

  const deletePlanType = async (typeId) => {
    await pedirAutenticado(`/api/maintenance-plan-types/${typeId}`, { method: "DELETE" })
    await recargarTiposDePlan()
  }

  /**
   * Aplicar un tipo a varios equipos de una vez. El servidor saltea los
   * que ya lo tienen, asi que repetirlo no duplica nada.
   */
  const applyPlanType = (typeId, assetIds, companyId) => {
    return conRecarga(
      pedirAutenticado("/api/maintenance-plans/bulk", {
        method: "POST",
        body: JSON.stringify({ typeId, assetIds, companyId }),
      }),
      companyId,
    )
  }

  /** Los costos se piden por orden, no de entrada: son el detalle. */
  const getOrderItems = (orderId) => {
    return pedirAutenticado(`/api/maintenance-work-orders/${orderId}/items`)
  }

  const addOrderItem = (orderId, item, companyId) => {
    return conRecarga(
      pedirAutenticado(`/api/maintenance-work-orders/${orderId}/items`, {
        method: "POST",
        body: JSON.stringify(item),
      }),
      companyId,
    )
  }

  const deleteOrderItem = (itemId, companyId) => {
    return conRecarga(
      pedirAutenticado(`/api/maintenance-order-items/${itemId}`, { method: "DELETE" }),
      companyId,
    )
  }

  return {
    planTypes,
    cargando,
    error,
    getPlans,
    getOrders,
    getUsageRates,
    recargar: recargarMantenciones,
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
  }
}
