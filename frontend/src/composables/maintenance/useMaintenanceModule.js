import { diaDeChile } from "../../utils/diaDeChile.js"
import { MENSAJE_COSTO, erroresDelFormulario } from "../../utils/maintenance/costoValido.js"
import { MOTIVO_NUNCA, nuncaReporto, pideLectura } from "../../utils/maintenance/nuncaReporto.js"
import { computed, onScopeDispose, ref, watch } from "vue"
import { accionesPermitidas } from "../../utils/auth/accionesPermitidas.js"
import { formatearNumero } from "../../utils/numeros/numeroChileno.js"
import { readMaintenanceHours } from '../../utils/maintenance/maintenanceTelemetryReading.js'
import { maintenanceTargetDate } from '../../utils/maintenance/maintenanceDateTarget.js'
import { validateMaintenanceOrderStep } from '../../utils/maintenance/maintenanceOrderWizard.js'
import { getReportsForAsset } from '../activos/fleet/useTelemetryHistory.js'
import { maintenanceDay, findMaintenanceHistoricalReading } from '../../utils/maintenance/maintenanceHistoricalReading.js'
import { deleteMaintenanceEvidence, putMaintenanceEvidence } from "../../services/maintenance/maintenanceEvidenceStorage.js"
import { removeUnreferencedMaintenanceEvidence } from "../../services/maintenance/maintenanceEvidenceSession.js"
import { createMaintenanceStatePersistence } from "../../services/maintenance/maintenanceStatePersistence.js"
import { createMaintenanceStateStorage } from "../../services/maintenance/maintenanceStateStorage.js"
import { copiarTipoParaLaEmpresa, lecturaDeCierreDeOT } from "../../services/maintenance/estadoDeMantencionesApi.js"
import { applyMaintenanceOrderCosts, groupMaintenanceOrderCosts } from "../../utils/maintenance/maintenanceOrderCosts.js"
import { buildMaintenancePlanIndex, findMaintenancePlansForVehicle } from "../../utils/maintenance/maintenancePlanIndex.js"
import { createMaintenancePlanCache, samePlanValues } from "../../utils/maintenance/maintenancePlanCache.js"
import { scopeMaintenanceOrders } from "../../utils/maintenance/maintenanceOrderScope.js"
import { sortFleetPlansByPriority } from "../../utils/maintenance/maintenancePlanPriority.js"
import { createPendingRenewalExample } from '../../fixtures/maintenancePendingRenewalExample.js'
import { migrateMaintenanceReadingSource } from "../../utils/maintenance/maintenanceReadingSourceMigration.js"
import { toOrderPlanningDate, validateOrderPlanning } from "../../utils/maintenance/maintenanceOrderPlanning.js"
import { baseMaintenanceOrderId, migrateLegacyMaintenanceOrders, getLegacyMaintenanceOrderReview } from "../../utils/maintenance/maintenanceOrderIdentity.js"

import {
  createMaintenanceDemoAssets,
  ENABLE_MAINTENANCE_DEMO_DATA,
  MAINTENANCE_DEMO_TYPES,
  MAINTENANCE_DEMO_TYPE_READING_SOURCES,
} from "../../fixtures/maintenanceDemoData.js"

import {
  DEFAULT_MAINTENANCE_TYPE_READING_SOURCES,
  DEFAULT_MAINTENANCE_TYPES,
  MAINTENANCE_MODAL_COPY_BY_TYPE,
  MAINTENANCE_READING_SOURCES,
  MAINTENANCE_STATUS_FILTERS,
  MAINTENANCE_TABS,
  MAINTENANCE_TEMPLATES,
  MAINTENANCE_TYPE_CRITERION_OPTIONS,
  WORK_ORDER_PRIORITY_OPTIONS,
  WORK_ORDER_STATUS_FILTERS,
} from "../../utils/maintenance/maintenanceModuleConfig.js"
import {
  addDays,
  formatCurrency,
  formatDateLabel,
  formatMaintenanceIntervalLabel,
  formatNumber,
  getAssetName,
  getAssetPlate,
  getDateInputDaysAgo,
  getInitials,
  getReadingUnit,
  normalizeText,
  parseNumber,
} from "../../utils/maintenance/maintenanceFormatUtils.js"
import {
  getMaintenancePlanPillClass,
  getMaintenancePlanStatusClass,
  getMaintenancePlanStatusMessage,
  getMaintenanceSummaryMetricCardClass,
  getOrderStatusClass,
  getOrderStatusIcon,
  getOrderStatusIconClass,
  getOrderStatusLabel,
  getPriorityClass,
  getStatusClass,
  getStatusIconClass,
  getStatusLabel,
  getStatusTextClass,
  getSummaryMetricIcon,
  getTaskStatusClass,
  getWorkOrderSummaryMetricClass,
} from "../../utils/maintenance/maintenanceUiUtils.js"
import { useMaintenanceCompanyScope } from "./useMaintenanceCompanyScope.js"
import { useMaintenanceDerivedData } from "./useMaintenanceDerivedData.js"
import {
  useMaintenanceOrderFilters,
  useMaintenanceOverviewFilters,
} from "./useMaintenanceFilters.js"
import { useMaintenanceRouteTarget } from "./useMaintenanceRouteTarget.js"
import { getAssetTypeLabel } from "../../utils/activos/assetTypeOptions.js"


/** Cuanto suman los costos que la OT YA tiene registrados (0 si ninguno). */
const costosYaRegistrados = (orden = {}) =>
  ["laborCost", "partsCost", "otherCost"].reduce((t, k) => t + (parseNumber(orden?.[k]) || 0), 0)

export const useMaintenanceModule = ({ assets, companies, route, canAccessFunction = () => false, allowDemo = false }) => {
  const storageKey = "maintenance-module-state-v1"
  const stateStorage = createMaintenanceStateStorage({
    storage: typeof localStorage === "undefined" ? null : localStorage,
    key: storageKey,
  })
  const readStoredState = stateStorage.read
  const storedState = readStoredState()
  const currentTime = ref(new Date())
  const clockTimer = typeof window === "undefined" ? null : window.setInterval(() => {
    currentTime.value = new Date()
  }, 60000)
  const activeTab = ref("overview")
  const searchTerm = ref("")
  const orderSearchTerm = ref("")
  const selectedStatus = ref("all")
  const selectedType = ref("all")
  const selectedWorkshop = ref("all")
  const selectedOrderStatus = ref("all")
  const selectedOrderPriority = ref("all")
  const selectedOrderWorkshop = ref("all")
  const selectedVehicleId = ref("")
  const workOrderCreationContext = ref(null)
  const fleetPlanFocus = ref(null)
  const selectedOrderId = ref("")
  const maintenanceFeedbackMessage = ref("")
  const maintenanceFeedbackAction = ref(null)
  watch(maintenanceFeedbackMessage, () => { maintenanceFeedbackAction.value = null }, { flush: "sync" })
  const closedPlanRenewal = ref(null)
  const activeMaintenanceModal = ref("")
  const modalDraft = ref({})
  const modalActionMessage = ref("")
  const maintenanceTypeReturnModal = ref("")
  const preferredMaintenanceType = ref("")
  const manualMaintenancePlans = ref((storedState.manualMaintenancePlans || []).map(plan => migrateMaintenanceReadingSource(plan, { plan: true })))
  const extraWorkOrders = ref((storedState.extraWorkOrders || []).map(order => migrateMaintenanceReadingSource(order)))
  const workOrderOverrides = ref(Object.fromEntries(Object.entries(storedState.workOrderOverrides || {}).map(([id, order]) => [id, migrateMaintenanceReadingSource(order)])))
  const extraCostRows = ref(storedState.extraCostRows || [])
  const maintenancePlanOrderStates = ref(storedState.maintenancePlanOrderStates || {})
  const seededExamples = ref(storedState.seededExamples || {})
  const saving = ref(false)

  const readMaintenanceState = () => ({
    seededExamples: seededExamples.value,
    extraCostRows: extraCostRows.value,
    extraWorkOrders: extraWorkOrders.value,
    maintenancePlanOrderStates: maintenancePlanOrderStates.value,
    manualMaintenancePlans: manualMaintenancePlans.value,
    workOrderOverrides: workOrderOverrides.value,
    maintenanceTypes: maintenanceTypes.value,
    maintenanceTypeReadingSources: maintenanceTypeReadingSources.value,
    maintenanceTypeOrigins: maintenanceTypeOrigins.value,
  })
  // CONTRA LA API (20-11-2026): guardar es mandar lo que cambio y aplicar lo
  // que el servidor confirmo -- los ids reales, las versiones, las lecturas.
  const applyServerState = (state = {}) => {
    manualMaintenancePlans.value = (state.manualMaintenancePlans || []).map(plan => migrateMaintenanceReadingSource(plan, { plan: true }))
    extraWorkOrders.value = (state.extraWorkOrders || []).map(order => migrateMaintenanceReadingSource(order))
    workOrderOverrides.value = state.workOrderOverrides || {}
    extraCostRows.value = state.extraCostRows || []
    maintenancePlanOrderStates.value = state.maintenancePlanOrderStates || {}
    if (state.maintenanceTypes) maintenanceTypes.value = state.maintenanceTypes
    if (state.maintenanceTypeReadingSources) maintenanceTypeReadingSources.value = state.maintenanceTypeReadingSources
    if (state.maintenanceTypeOrigins) maintenanceTypeOrigins.value = state.maintenanceTypeOrigins
  }
  const statePersistence = createMaintenanceStatePersistence({
    applyState: applyServerState,
    readState: readMaintenanceState,
    writeSections: stateStorage.writeSections,
    putEvidence: putMaintenanceEvidence,
    onError: (error) => {
      maintenanceFeedbackMessage.value =
        error?.message?.includes("otra ventana")
          ? "No se guardaron los cambios: hay un conflicto con otra ventana. Conserva tus cambios pendientes y recarga para revisar la ultima version."
          : "No fue posible guardar los cambios o documentos. La copia anterior se conserva; revisa el almacenamiento del navegador."
    },
  })
  const cleanupMaintenanceEvidence = async (ids) => {
    // Flush committed OT metadata before deciding which session files are unused.
    statePersistence.schedule()
    await statePersistence.flush()
    try {
      await removeUnreferencedMaintenanceEvidence(ids, {
        readStates: () => [readMaintenanceState(), readStoredState()],
        deleteFile: deleteMaintenanceEvidence,
      })
    } catch (error) {
      maintenanceFeedbackMessage.value = "No fue posible limpiar uno de los adjuntos descartados."
      throw error
    }
  }
  watch(
    [
      manualMaintenancePlans,
      extraWorkOrders,
      workOrderOverrides,
      extraCostRows,
      maintenancePlanOrderStates,
    ],
    () => { if (!saving.value) statePersistence.schedule() },
    { immediate: true },
  )
  const flushStoredState = () => {
    if (saving.value) return
    statePersistence.schedule()
    void statePersistence.flush()
  }
  const flushWhenHidden = () => {
    if (document.visibilityState === "hidden") flushStoredState()
  }
  if (typeof window !== "undefined") {
    window.addEventListener("pagehide", flushStoredState)
    document.addEventListener("visibilitychange", flushWhenHidden)
  }
  onScopeDispose(() => {
    if (clockTimer !== null) window.clearInterval(clockTimer)
    flushStoredState()
    if (typeof window !== "undefined") {
      window.removeEventListener("pagehide", flushStoredState)
      document.removeEventListener("visibilitychange", flushWhenHidden)
    }
  })

  const tabs = MAINTENANCE_TABS
  const maintenanceTypes = ref(storedState.maintenanceTypes || [
    ...DEFAULT_MAINTENANCE_TYPES,
    ...(ENABLE_MAINTENANCE_DEMO_DATA ? MAINTENANCE_DEMO_TYPES : []),
  ])
  const maintenanceReadingSources = MAINTENANCE_READING_SOURCES
  const maintenanceTypeReadingSources = ref({
    ...DEFAULT_MAINTENANCE_TYPE_READING_SOURCES,
    ...(ENABLE_MAINTENANCE_DEMO_DATA ? MAINTENANCE_DEMO_TYPE_READING_SOURCES : {}),
    ...(storedState.maintenanceTypeReadingSources || {}),
  })
  const maintenanceTypeOrigins = ref(storedState.maintenanceTypeOrigins || Object.fromEntries(maintenanceTypes.value.map((type) => [type, "factory"])))
  const maintenanceTypeCriterionOptions = MAINTENANCE_TYPE_CRITERION_OPTIONS
  const maintenanceTemplates = MAINTENANCE_TEMPLATES
  const statusFilters = MAINTENANCE_STATUS_FILTERS
  const orderStatusFilters = WORK_ORDER_STATUS_FILTERS
  const orderPriorityOptions = WORK_ORDER_PRIORITY_OPTIONS

  const { activeCompanyLabel, getCompanyName, routeCompanyId, scopedAssets } =
    useMaintenanceCompanyScope({
      assets,
      companies,
      route,
      // Los vehiculos con un plan o una OT guardados no se esconden aunque
      // nunca hayan reportado.
      conRegistros: computed(() => new Set([
        ...manualMaintenancePlans.value.map((plan) => String(plan.vehicleId ?? "")),
        ...extraWorkOrders.value.map((orden) => String(orden.vehicleId ?? "")),
      ].filter(Boolean))),
    })

  // QUIEN PUEDE ESCRIBIR, de la tabla UNICA de acciones (01-12-2026): el
  // mismo permiso que exige la API (`maintenance-manage`), con sus tres
  // acciones porque los flujos de su pantalla las usan juntas; y solo lo que
  // ya esta conectado a la API (`permisosDeMantenciones`).
  const permitidas = computed(() => accionesPermitidas(canAccessFunction, routeCompanyId.value))
  const escribe = (funcion) => canAccessFunction(funcion, routeCompanyId.value, 'edit')
    && permitidas.value.mantencionCrear && permitidas.value.mantencionEditar && permitidas.value.mantencionBorrar
  const canEditPlans = computed(() => escribe('maintenance-plans'))
  const canEditOrders = computed(() => escribe('maintenance-orders'))
  const denyEdit = () => {
    modalActionMessage.value = 'No tienes permiso para realizar esta accion.'
    return false
  }
  const permitModal = type => {
    if (saving.value) return false
    if (['order-detail', 'vehicle-history', 'maintenance-detail'].includes(type)) return true
    const plans = ['maintenance', 'maintenance-type', 'edit-maintenance', 'renew-maintenance', 'delete-maintenance'].includes(type)
    return (plans ? canEditPlans.value : canEditOrders.value) || denyEdit()
  }

  const getMaintenanceStatus = (index) => {
    return ["current", "due", "overdue", "current", "unconfigured", "due"][index % 6]
  }

  const getMaintenanceType = (index) => {
    return maintenanceTypes.value[index % maintenanceTypes.value.length]
  }

  const getDefaultMaintenanceType = () => {
    return maintenanceTypes.value[0] || "Mantencion"
  }

  const getWorkshop = (index) => {
    return ["Mecanica Vivar", "Frenos del Sur", "ElectroCam", "Neumaticos Chile"][index % 4]
  }

  const getNextJob = (type, index) => {
    return type || maintenanceTypes.value[index % maintenanceTypes.value.length]
  }

  const getNextDueLabel = (status, index) => {
    if (status === "overdue") return `Vencida hace ${8 + index} dias`
    if (status === "unconfigured") return "Sin mantenciones configuradas"
    if (status === "workshop") return "En taller desde 15/08/2026"
    if (status === "due") return `${2 + index} dias restantes`

    return `17/08/2026 (${1200 + index * 250} km)`
  }

  const getMaintenanceTemplateById = (templateId) => {
    if (!templateId) return null

    return maintenanceTemplates.find((template) => template.id === templateId) || null
  }

  const getMaintenanceTemplatesByType = (type) => {
    if (!type) return maintenanceTemplates

    return maintenanceTemplates.filter((template) => {
      return normalizeText(template.name) === normalizeText(type)
    })
  }

  const getVehicleCurrentReading = (vehicle, source) => {
    if (source === "Horometro") return vehicle?.hourMeterHours ?? null
    if (source === "Odometro") return vehicle?.odometer ?? null

    return 0
  }

  const getMaintenanceReadingAtDate = (vehicleId, day, source) => {
    const asset = scopedAssets.value.find((item) => String(item.id) === String(vehicleId))
    if (!asset || !day || day > maintenanceDay()) return null
    if (day === maintenanceDay()) {
      const vehicle = maintenanceItems.value.find((item) => String(item.id) === String(vehicleId))
      const value = getVehicleCurrentReading(vehicle, source)
      return value == null ? null : { value, at: null }
    }
    return findMaintenanceHistoricalReading(getReportsForAsset(asset), day, source)
  }

  const buildReadingState = ({ actual, alert, interval, last, source }) => {
    const next = last + interval
    if (actual == null || !Number.isFinite(Number(actual))) return {
      actualLabel: "Sin lectura disponible", lastLabel: `${formatNumber(last)} ${getReadingUnit(source)}`,
      nextLabel: `${formatNumber(next)} ${getReadingUnit(source)}`, remainingLabel: "Sin lectura disponible",
      status: "no-reading", summaryLabel: "Sin lectura disponible",
      remainingValue: null, remainingUnit: getReadingUnit(source), cycleProgressPercent: null,
    }
    const remaining = next - actual
    const unit = getReadingUnit(source)
    const status = remaining <= 0 ? "overdue" : remaining <= alert ? "due" : "current"
    const summaryLabel =
      remaining <= 0
        ? `Vencida hace ${formatNumber(Math.abs(remaining))} ${unit}`
        : `${formatNumber(remaining)} ${unit} restantes`

    return {
      actualLabel: `${formatNumber(actual)} ${unit}`,
      lastLabel: `${formatNumber(last)} ${unit}`,
      nextLabel: `${formatNumber(next)} ${unit}`,
      remainingLabel: summaryLabel,
      remainingValue: remaining,
      remainingUnit: unit,
      cycleProgressPercent: Math.max(0, ((actual - last) / interval) * 100),
      status,
      summaryLabel,
    }
  }

  const currentDateLabel = computed(() => formatDateLabel(currentTime.value))
  const calculateDateState = ({ alert, interval, lastDate }) => {
    const referenceDate = /^\d{4}-\d{2}-\d{2}$/.test(String(lastDate)) ? `${lastDate}T12:00:00` : lastDate
    const dueDate = addDays(referenceDate, interval)

    if (!dueDate) {
      return {
        actualLabel: currentDateLabel.value,
        lastLabel: "Sin fecha",
        nextLabel: "Sin fecha",
        remainingLabel: "Sin fecha",
        status: "unconfigured",
        summaryLabel: "Sin fecha configurada",
        remainingValue: null, remainingUnit: 'dias', cycleProgressPercent: null,
      }
    }

    const today = currentTime.value
    const remaining = Math.ceil((dueDate - today) / 86400000)
    const status = remaining <= 0 ? "overdue" : remaining <= alert ? "due" : "current"
    const summaryLabel =
      remaining <= 0 ? `Vencida hace ${Math.abs(remaining)} dias` : `${remaining} dias restantes`

    return {
      actualLabel: currentDateLabel.value,
      remainingValue: remaining,
      remainingUnit: 'dias',
      cycleProgressPercent: Math.max(0, ((interval - remaining) / interval) * 100),
      lastLabel: formatDateLabel(referenceDate),
      nextLabel: formatDateLabel(dueDate),
      remainingLabel: summaryLabel,
      status,
      summaryLabel,
    }
  }

  const dateStateCache = new Map()
  const buildDateState = ({ alert, interval, lastDate }) => {
    const key = JSON.stringify([alert, interval, lastDate])
    let state = dateStateCache.get(key)
    if (!state) {
      state = computed(previous => {
        const next = calculateDateState({ alert, interval, lastDate })
        return samePlanValues(previous, next) ? previous : next
      })
      if (dateStateCache.size >= 512) dateStateCache.delete(dateStateCache.keys().next().value)
      dateStateCache.set(key, state)
    }
    return state.value
  }

  const buildRenewedBasePlanState = (plan, vehicle, closingReading) => {
    const source = plan?.readingSourceLabel || "Odometro"
    const interval = parseNumber(plan?.intervalValue || plan?.intervalLabel)
    const completedAt = new Date().toISOString()
    const calculatedState =
      source === "Fecha/Hora"
        ? buildDateState({
            alert: 0,
            interval: interval || 365,
            lastDate: completedAt.slice(0, 10),
          })
        : buildReadingState({
              actual: parseNumber(closingReading) || getVehicleCurrentReading(vehicle, source),
              alert: 0,
              interval: interval || (source === "Horometro" ? 450 : 10000),
              last: parseNumber(closingReading) || getVehicleCurrentReading(vehicle, source),
              source,
            })

    return {
      ...calculatedState,
      completedAt,
      status: "completed",
      summaryLabel: "Mantencion realizada; intervalo renovado",
    }
  }

  const calculateMaintenancePlanState = (draft, vehicle) => {
    const source = draft.readingSourceLabel
    const interval = parseNumber(draft.intervalValue)
    const alert = parseNumber(draft.alertValue)
    if (!interval || interval <= 0 || String(draft.lastReading ?? '').trim() === '') {
      return {
        actualLabel: source === 'Fecha/Hora' ? currentDateLabel.value
          : getVehicleCurrentReading(vehicle, source) == null ? 'Sin lectura disponible'
            : `${formatNumber(getVehicleCurrentReading(vehicle, source))} ${getReadingUnit(source)}`,
        lastLabel: 'Sin referencia', nextLabel: 'Sin configurar',
        remainingLabel: 'Falta configurar el plan', status: 'unconfigured',
        summaryLabel: 'Falta configurar el plan',
      }
    }

    if (source === "Fecha/Hora") {
      return buildDateState({
        alert,
        interval: draft.nextDueDate ? Math.round((Date.parse(draft.nextDueDate) - Date.parse(draft.lastReading)) / 86400000) : interval,
        lastDate: draft.lastReading,
      })
    }

    // NUESTRA LECTURA (20-11-2026): la del PLAN, en su fuente, cuando la API
    // la manda (`planReading`); la del vehiculo si no. Y se dice de donde sale.
    const estado = buildReadingState({
      actual: draft.planReading !== undefined ? draft.planReading : getVehicleCurrentReading(vehicle, source),
      alert,
      interval: draft.nextDueReading != null ? parseNumber(draft.nextDueReading) - parseNumber(draft.lastReading) : interval,
      last: parseNumber(draft.lastReading),
      source,
    })
    // La fuente va donde se lee la cuenta: lo actual y lo que falta.
    if (draft.readingOriginLabel && estado.actualLabel !== "Sin lectura disponible") {
      estado.actualLabel = `${estado.actualLabel} · ${draft.readingOriginLabel}`
      estado.remainingLabel = `${estado.remainingLabel} · ${draft.readingOriginLabel}`
    }
    return estado
  }

  const planMatchesVehicle = (plan, vehicle) => {
    if (!plan || !vehicle) return false
    if (plan.companyId && String(plan.companyId) !== String(vehicle.companyId || routeCompanyId.value)) return false

    if (plan.vehicleId && vehicle.id && String(plan.vehicleId) === String(vehicle.id)) {
      return true
    }
    // Un plan CON vehiculo solo es de ese vehiculo (20-11-2026). La union por
    // `plate` queda para los planes viejos sin vehiculo: desde que `plate` es
    // el nombre de Flota, dos vehiculos con el mismo nombre se mezclarian.
    if (plan.vehicleId && vehicle.id) return false

    const planCompanyId = String(plan.companyId || "")
    const vehicleCompanyId = String(vehicle.companyId || routeCompanyId.value || "")
    const planPlate = normalizeText(plan.plate)
    const vehiclePlate = normalizeText(vehicle.plate)

    return (
      Boolean(planCompanyId && vehicleCompanyId && planPlate && vehiclePlate) &&
      planCompanyId === vehicleCompanyId &&
      planPlate === vehiclePlate
    )
  }

  const manualPlanIndex = computed(() => buildMaintenancePlanIndex(manualMaintenancePlans.value))
  const getManualMaintenancePlans = (vehicle) =>
    findMaintenancePlansForVehicle(manualPlanIndex.value, vehicle, routeCompanyId.value).filter(plan => planMatchesVehicle(plan, vehicle))

  const getManualMaintenanceCount = (vehicle) => {
    return getManualMaintenancePlans(vehicle).length
  }

  const getMaintenanceReadingSource = (index, hasHourMeter) => {
    if (!hasHourMeter) return "Odometro"

    return MAINTENANCE_READING_SOURCES[index % MAINTENANCE_READING_SOURCES.length]
  }

  const getMaintenanceIntervalLabel = (source, index) => {
    if (source === "Horometro") return `${450 + index * 50} hrs`
    if (source === "Fecha/Hora") return `${30 + index * 15} dias`

    return `${2000 + index * 500} km`
  }

  const buildMaintenanceItem = (asset, index) => {
    const assetName = getAssetName(asset)
    const plate = getAssetPlate(asset)
    const companyId = asset.companyId || routeCompanyId.value
    const id = String(asset.id || plate || `asset-${index}`)
    const vehicleScope = {
      companyId,
      id,
      plate,
    }
    const manualPlanCount = getManualMaintenanceCount(vehicleScope)
    const baseStatus = 'unconfigured'
    // CON NUESTROS DATOS (20-11-2026): lo que su prototipo armaba por la
    // POSICION del vehiculo en la lista --tipo, criterio, intervalo, taller,
    // responsable, VIN y año-- no existe en la API y no se inventa: queda
    // vacio. Lo del vehiculo que si existe (patente, nombre, lecturas) viene
    // del activo.
    const baseType = ""
    // EL NUMERO PRIMERO (24-11-2026): `odometro` es el texto «151.234,5 km»
    // y para un equipo sin odometro es «-», que `parseNumber` leia como 0 km.
    // `odometer` es el numero (o null); un punto ahi es DECIMAL, asi que
    // tampoco puede pasar por `parseNumber`, que quita los puntos.
    const odometer = typeof asset.odometer === "number" && Number.isFinite(asset.odometer)
      ? asset.odometer
      : asset.odometer == null && /\d/.test(String(asset.odometro ?? "")) ? parseNumber(asset.odometro) : null
    const hasHourMeter = index % 5 !== 4
    const hourMeterHours = readMaintenanceHours(asset)
    const manualPlan = sortFleetPlansByPriority(getVehicleMaintenancePlans({
      ...vehicleScope, odometer, hourMeterHours,
    }))[0] || null
    void hasHourMeter
    const baseReadingSourceLabel = ""
    const baseIntervalLabel = ""
    const baseNextDueLabel = ""
    const baseNextJob = ""
    const storedStatus = manualPlan?.status === "workshop" ? "due" : manualPlan?.status
    const status = storedStatus || baseStatus
    const type = manualPlan?.type || baseType
    const readingSourceLabel = manualPlan?.readingSourceLabel || baseReadingSourceLabel
    const intervalLabel = manualPlan?.intervalLabel || baseIntervalLabel
    const isDemo = Boolean(asset.maintenanceDemo)
    const baseMaintenanceCount = 0

    return {
      id,
      // El TIPO de vehiculo: de el salen su rotulo y su imagen (la misma del
      // mapa y de Sin reporte; la elige el componente, que carga imagenes).
      imageMarker: {
        assetType: asset.assetType || asset.tipo || asset.tipoActivo || "",
        mapIcon: asset.mapIcon || asset.markerIcon || asset.iconType || "",
      },
      vehicleTypeLabel: asset.assetType || asset.tipo ? getAssetTypeLabel(asset.assetType || asset.tipo) : "",
      activeMaintenanceCount: baseMaintenanceCount + manualPlanCount,
      assetName,
      baseIntervalLabel,
      baseMaintenanceCount,
      baseMaintenanceName: baseNextJob,
      baseMaintenanceType: baseType,
      baseNextDueLabel,
      baseReadingSourceLabel,
      baseStatus,
      companyId,
      companyName: getCompanyName(companyId),
      isDemo,
      hourMeterHours,
      hourMeterLabel: hourMeterHours === null ? "-" : `${formatNumber(hourMeterHours)} hrs`,
      initials: getInitials(plate || assetName),
      intervalLabel,
      nextDueLabel: manualPlan?.summaryLabel || 'Sin planes configurados',
      nextJob: manualPlan?.name || 'Sin planes configurados',
      odometer,
      odometerLabel: odometer == null ? "Sin lectura disponible" : `${formatNumber(odometer)} km`,
      // Tanda 6: el que nunca reporto no tiene lectura para un plan por km u horas.
      neverReported: String(asset.estado || "").toLowerCase() === "nunca",
      plate,
      readingSourceLabel,
      responsible: "",
      status,
      type,
      vin: "",
      workshop: "",
      year: "",
    }
  }

  const getFallbackMaintenanceItems = () => {
    return [
      buildMaintenanceItem(
        {
          id: "fallback-1",
          companyId: routeCompanyId.value,
          patente: "RLSX67",
          vehiculo: "Camion Volvo FMX 440",
          odometro: "126.092 km",
        },
        0,
      ),
      buildMaintenanceItem(
        {
          id: "fallback-2",
          companyId: routeCompanyId.value,
          patente: "SKXB53",
          vehiculo: "Camion Scania P 410",
          odometro: "88.672 km",
        },
        1,
      ),
    ]
  }

  const maintenanceItems = computed(() => {
    const sourceAssets = ENABLE_MAINTENANCE_DEMO_DATA && allowDemo
      ? [
          ...scopedAssets.value,
          ...createMaintenanceDemoAssets(
            routeCompanyId.value || scopedAssets.value[0]?.companyId,
            Math.max(0, 10 - scopedAssets.value.length),
          ),
        ]
      : scopedAssets.value
    const items = sourceAssets.map(buildMaintenanceItem)

    if (routeCompanyId.value) return items

    return items
  })

  const {
    applyMetricFilter,
    clearFilters,
    filteredMaintenanceItems,
    hasHourMeterData,
    maintenanceSummaryMetrics,
    overviewMaintenanceItems,
    workshopOptions,
  } = useMaintenanceOverviewFilters({
    maintenancePlanOrderStates,
    manualMaintenancePlans,
    maintenanceItems,
    searchTerm,
    selectedStatus,
    selectedType,
    selectedWorkshop,
  })

  const selectedVehicle = computed(() => {
    return (
      maintenanceItems.value.find((item) => String(item.id) === String(selectedVehicleId.value)) ||
      filteredMaintenanceItems.value[0] ||
      maintenanceItems.value[0] ||
      getFallbackMaintenanceItems()[0]
    )
  })


  const getVehicleMaintenancePlans = createMaintenancePlanCache((vehicle) => {
    const manualPlans = getManualMaintenancePlans(vehicle)
    const currentManualPlans = manualPlans.map((plan) => ({
      ...plan,
      ...calculateMaintenancePlanState(plan, vehicle),
    }))
    return currentManualPlans.map((plan) => {
      const storedOrderState = maintenancePlanOrderStates.value[plan.id]
      const orderState =
        typeof storedOrderState === "string" ? storedOrderState : storedOrderState?.status
      const planStatus = plan.status === "workshop" ? "due" : plan.status
      if (!orderState) return { ...plan, status: planStatus }

      return {
        ...plan,
        ...(typeof storedOrderState === "object" ? storedOrderState : {}),
        orderState,
        ...(orderState === "pending-renewal"
          ? {
              lastLabel: storedOrderState.lastReading || plan.lastLabel,
              nextLabel: "Pendiente de renovacion",
              remainingLabel: "Confirma el siguiente ciclo",
            }
          : {}),
        status:
          orderState === "completed"
            ? "current"
            : orderState === "pending-renewal"
              ? "renewal-pending"
              : planStatus,
        summaryLabel:
          orderState === "active"
            ? "Con OT activa"
            : orderState === "pending-renewal"
              ? "OT cerrada; confirma la renovacion del plan"
              : "Mantencion realizada; intervalo renovado",
      }
    })
  })

  const selectedVehicleMaintenancePlans = computed(() => {
    return getVehicleMaintenancePlans(selectedVehicle.value)
  })

  const modalVehicleMaintenancePlans = computed(() => {
    const vehicleId = modalDraft.value.vehicleId || selectedVehicle.value?.id
    const vehicle =
      maintenanceItems.value.find((item) => item.id === vehicleId) || selectedVehicle.value

    if (!vehicle) return []

    return getVehicleMaintenancePlans(vehicle)
  })

  const getMaintenancePlanDetails = (plan) => {
    return [
      { label: "Intervalo", value: plan.intervalLabel || "-" },
      { label: "Ultimo", value: plan.lastLabel || "-" },
      { label: "Umbral", value: plan.nextLabel || "-" },
      { label: "Actual", value: plan.actualLabel || "-" },
      { label: "Faltante", value: plan.remainingLabel || "-" },
      { label: "Alerta", value: plan.alertLabel || "-" },
    ]
  }

  const getOrderStatusFromMaintenance = (status, index) => {
    if (status === "workshop") return "in-progress"
    if (status === "overdue") return "waiting"
    if (status === "current") return index % 2 === 0 ? "finished" : "scheduled"
    if (status === "unconfigured") return "cancelled"

    return "scheduled"
  }

  const getDemoWorkOrderStatus = (item, index) => {
    if (!item.isDemo) return getOrderStatusFromMaintenance(item.status, index)

    const demoNumber = Number(String(item.id).match(/\d+$/)?.[0]) || 0
    if (demoNumber % 9 === 0) return "finished"
    if (demoNumber % 6 === 0) return "in-progress"
    return "scheduled"
  }

  const buildWorkOrderFromMaintenanceItem = (item, index) => ({
    companyId: item.companyId,
    description:
      "Cambio de aceite de motor, revision de filtros y control general antes de cerrar la mantencion.",
    id: baseMaintenanceOrderId(item),
    estimatedCost: formatCurrency(140000 + index * 58500),
    demoLaborCost: item.isDemo ? 85000 + (index % 6) * 28000 : 0,
    demoPartsCost: item.isDemo ? 120000 + (index % 5) * 42000 : 0,
    demoOtherCost: item.isDemo ? 18000 + (index % 4) * 9000 : 0,
    intervalLabel: item.intervalLabel,
    job: item.nextJob,
    maintenancePlanId: `base-${item.id}`,
    odometerLabel: item.odometerLabel,
    owner: item.responsible,
    plate: item.plate,
    priority: item.status === "overdue" ? "Alta" : item.status === "due" ? "Media" : "Baja",
    readingSourceLabel: item.readingSourceLabel,
    scheduledDate: ["02/08/2026", "04/08/2026", "07/08/2026", "09/08/2026", "12/08/2026"][
      index % 5
    ],
    scheduledTime: ["08:30", "09:00", "11:30", "10:00", "13:00"][index % 5],
    status: getDemoWorkOrderStatus(item, index),
    closedAt:
      item.isDemo && getDemoWorkOrderStatus(item, index) === "finished"
        ? new Date(
            2026,
            4 + ((Number(String(item.id).match(/\d+$/)?.[0]) / 9) % 6),
            8 + (index % 18),
            10,
            30,
          ).toISOString()
        : undefined,
    tasks: ["Drenar aceite de motor", "Reemplazar filtro de aceite", "Revisar nivel de frenos"],
    type: item.type,
    vehicleId: item.id,
    workshop: item.workshop,
  })

  const applyWorkOrderOverride = (order) => {
    return {
      ...order,
      ...(workOrderOverrides.value[order.id] || {}),
      id: order.id,
      vehicleId: order.vehicleId,
      companyId: order.companyId,
    }
  }

  const migratedOrders = migrateLegacyMaintenanceOrders(storedState, maintenanceItems.value)
  workOrderOverrides.value = migratedOrders.workOrderOverrides
  extraCostRows.value = migratedOrders.extraCostRows
  maintenancePlanOrderStates.value = migratedOrders.maintenancePlanOrderStates
  const legacyOrderReviewRows = computed(() => getLegacyMaintenanceOrderReview(readMaintenanceState(), routeCompanyId.value))

  const derivedWorkOrders = computed(() =>
    maintenanceItems.value
      .filter((item) => {
        const orderId = baseMaintenanceOrderId(item)
        const hasStoredOrder = workOrderOverrides.value[orderId] || extraCostRows.value.some((row) => row.orderId === orderId)
        return Boolean(hasStoredOrder)
      })
      .map(buildWorkOrderFromMaintenanceItem),
  )
  const ordersWithOverrides = computed(() =>
    scopeMaintenanceOrders([...extraWorkOrders.value, ...derivedWorkOrders.value], maintenanceItems.value, routeCompanyId.value)
      .map(applyWorkOrderOverride)
      .filter(order => !order.deletedAt && order.status !== 'cancelled'),
  )
  const archivedOrderIds = computed(() => new Set([...extraWorkOrders.value, ...derivedWorkOrders.value]
    .map(applyWorkOrderOverride).filter(order => order.deletedAt || order.status === 'cancelled').map(order => order.id)))
  const activeCostRows = computed(() => {
    const allowed = new Map(ordersWithOverrides.value.map(order => [order.id, order]))
    return extraCostRows.value.filter(row => {
      const order = allowed.get(row.orderId)
      return order && !row.deletedAt && !archivedOrderIds.value.has(row.orderId) &&
        (!row.companyId || String(row.companyId) === String(order.companyId || maintenanceItems.value.find(vehicle => String(vehicle.id) === String(order.vehicleId))?.companyId)) &&
        (!row.vehicleId || String(row.vehicleId) === String(order.vehicleId))
    })
  })
  const costsByOrder = computed(() => groupMaintenanceOrderCosts(activeCostRows.value))
  const workOrders = computed(() =>
    ordersWithOverrides.value.map((order) => applyMaintenanceOrderCosts(order, costsByOrder.value)),
  )

  const findOpenOrderForMaintenancePlan = (vehicleId, maintenancePlanId) => {
    return workOrders.value.find((order) => {
      return (
        String(order.vehicleId) === String(vehicleId) &&
        order.maintenancePlanId === maintenancePlanId &&
        !["finished", "cancelled"].includes(order.status)
      )
    })
  }

  const {
    applyOrderMetricFilter,
    clearOrderFilters,
    filteredWorkOrders,
    visibleWorkOrders,
    workOrderWorkshopOptions,
  } = useMaintenanceOrderFilters({
    orderSearchTerm,
    selectedOrderPriority,
    selectedOrderStatus,
    selectedOrderWorkshop,
    workOrders,
  })

  const selectedOrder = computed(() => {
    return (
      workOrders.value.find((order) => order.id === selectedOrderId.value) ||
      filteredWorkOrders.value[0] ||
      workOrders.value[0]
    )
  })

  const selectedOrderVehicle = computed(() => {
    return (
      maintenanceItems.value.find((item) => item.id === selectedOrder.value?.vehicleId) ||
      selectedVehicle.value
    )
  })

  const selectedOrderDetails = computed(() => [
    { label: "Origen", value: selectedOrder.value?.maintenancePlanId ? "Mantencion" : "Manual" },
    {
      label: "Fecha limite de ejecucion",
      value: selectedOrder.value?.scheduledDate || "-",
    },
    { label: "Hora", value: selectedOrder.value?.scheduledTime || "-" },
    { label: "Taller", value: selectedOrder.value?.workshop || "-" },
    { label: "Responsable", value: selectedOrder.value?.owner || "-" },
    { label: "Prioridad", value: selectedOrder.value?.priority || "-" },
    { label: "Costo", value: selectedOrder.value?.estimatedCost || "-" },
    { label: "Lectura", value: selectedOrder.value?.readingSourceLabel || "-" },
    { label: "Intervalo", value: selectedOrder.value?.intervalLabel || "-" },
    { label: "Tipo", value: selectedOrder.value?.type || "-" },
  ])

  const selectedOrderTaskRows = computed(() => {
    const order = selectedOrder.value

    if (!order) return []

    return order.tasks.map((task, index) => {
      const isFinished = order.status === "finished"
      const isInProgress = order.status === "in-progress"

      if (isFinished || (isInProgress && index === 0)) {
        return {
          done: true,
          label: task,
          status: "Completada",
        }
      }

      if (isInProgress && index === 1) {
        return {
          done: false,
          label: task,
          status: "En proceso",
        }
      }

      return {
        done: false,
        label: task,
        status: "Pendiente",
      }
    })
  })

  const {
    orderSummaryMetrics,
  } = useMaintenanceDerivedData({
    workOrders,
  })

  const modalCopyByType = MAINTENANCE_MODAL_COPY_BY_TYPE

  const currentModalCopy = computed(() => {
    return (
      modalCopyByType[activeMaintenanceModal.value] || {
        action: "Aplicar",
        description: "Completa la informacion solicitada para continuar.",
        kicker: "Mantenciones",
        title: "Accion",
      }
    )
  })

  const modalKicker = computed(() => currentModalCopy.value.kicker)
  const modalTitle = computed(() => currentModalCopy.value.title)
  const modalDescription = computed(() => currentModalCopy.value.description)
  const modalPrimaryAction = computed(() => currentModalCopy.value.action)

  const getVehicleById = (vehicleId) => {
    return (
      maintenanceItems.value.find((vehicle) => String(vehicle.id) === String(vehicleId)) ||
      selectedVehicle.value ||
      maintenanceItems.value[0]
    )
  }

  const canDeleteWorkOrder = (order) => Boolean(order && order.status === 'scheduled' &&
    !order.startedAt && !order.workPerformed && !order.closingReading && !order.evidence?.length &&
    !extraCostRows.value.some(row => row.orderId === order.id) &&
    !['actualCost', 'laborCost', 'partsCost', 'otherCost'].some(key => parseNumber(order[key]) > 0))

  const getSelectedOrderDraft = () => {
    const order = selectedOrder.value
    const vehicle = getVehicleById(order?.vehicleId || selectedVehicle.value?.id)

    return {
      ...order,
      canDeleteOrder: canDeleteWorkOrder(order),
      description: order?.description || "",
      // LO QUE LA OT NO TIENE QUEDA VACIO (etapa 4): rellenarlo con un
      // responsable, un taller, una fecha y una hora de ejemplo los mostraba
      // en el detalle como si fueran de la OT, y viajaban al guardar.
      estimatedCost: order?.estimatedCost || "",
      intervalLabel: order?.intervalLabel || vehicle?.intervalLabel || "Sin configurar",
      job: order?.job || "",
      maintenancePlanId: order?.maintenancePlanId || "",
      orderId: order?.id || "",
      plate: order?.plate || vehicle?.plate || "",
      owner: order?.owner || vehicle?.responsible || "",
      priority: order?.priority || "Media",
      readingSourceLabel:
        order?.readingSourceLabel || vehicle?.readingSourceLabel || "Odometro",
      scheduledDate: order?.scheduledDate || "",
      scheduledTime: order?.scheduledTime || "",
      status: order?.status || "scheduled",
      type: order?.type || getDefaultMaintenanceType(),
      vehicleId: order?.vehicleId || vehicle?.id || "",
      workshop: order?.workshop || vehicle?.workshop || "",
    }
  }

  const isMaintenanceTemplateUsed = (vehicleId, templateName) => {
    if (!vehicleId || !templateName) return false

    const vehicle = maintenanceItems.value.find((item) => String(item.id) === String(vehicleId))
    if (!vehicle) return false
    const ignoredPlanId = activeMaintenanceModal.value === "edit-maintenance"
      ? modalDraft.value?.planId || ""
      : ""

    return getVehicleMaintenancePlans(vehicle).some((plan) => {
      if (ignoredPlanId && plan.id === ignoredPlanId) return false

      return (
        planMatchesVehicle(plan, vehicle) &&
        (normalizeText(plan.name) === normalizeText(templateName) ||
          normalizeText(plan.type) === normalizeText(templateName))
      )
    })
  }

  const normalizeMaintenanceReadingSource = (readingSourceLabel) => {
    return maintenanceTypeCriterionOptions.some((criterion) => {
      return criterion.value === readingSourceLabel
    })
      ? readingSourceLabel
      : "Odometro"
  }

  const getMaintenanceTypeReadingSource = (type) => {
    return maintenanceTypeReadingSources.value[type] || "Odometro"
  }

  const getMaintenanceTypeCriterionLabel = (readingSourceLabel) => {
    return (
      maintenanceTypeCriterionOptions.find((criterion) => {
        return criterion.value === readingSourceLabel
      })?.label || "Por odómetro"
    )
  }

  const addMaintenanceType = (typeName, readingSourceLabel = "Odometro") => {
    const trimmedType = String(typeName || "").trim()

    if (!trimmedType) {
      return {
        created: false,
        type: "",
      }
    }

    const existingType = maintenanceTypes.value.find((type) => {
      return normalizeText(type) === normalizeText(trimmedType)
    })

    if (existingType) {
      return {
        created: false,
        type: existingType,
      }
    }

    maintenanceTypes.value = [...maintenanceTypes.value, trimmedType]
    maintenanceTypeOrigins.value = { ...maintenanceTypeOrigins.value, [trimmedType]: "custom" }
    maintenanceTypeReadingSources.value = {
      ...maintenanceTypeReadingSources.value,
      [trimmedType]: normalizeMaintenanceReadingSource(readingSourceLabel),
    }

    return {
      created: true,
      type: trimmedType,
    }
  }

  const executeUpdateMaintenanceType = ({ currentName, name, readingSourceLabel }) => {
    if (!canEditPlans.value) return denyEdit()
    const trimmedName = String(name || "").trim()
    if (!currentName || !trimmedName) return

    const duplicate = maintenanceTypes.value.some(
      (type) => type !== currentName && normalizeText(type) === normalizeText(trimmedName),
    )
    if (duplicate) {
      modalActionMessage.value = `El tipo ${trimmedName} ya existe.`
      return
    }

    maintenanceTypes.value = maintenanceTypes.value.map((type) =>
      type === currentName ? trimmedName : type,
    )
    const nextSources = { ...maintenanceTypeReadingSources.value }
    delete nextSources[currentName]
    nextSources[trimmedName] = normalizeMaintenanceReadingSource(readingSourceLabel)
    maintenanceTypeReadingSources.value = nextSources
    const nextOrigins = { ...maintenanceTypeOrigins.value }
    delete nextOrigins[currentName]
    nextOrigins[trimmedName] = maintenanceTypeOrigins.value[currentName] || "custom"
    maintenanceTypeOrigins.value = nextOrigins
    manualMaintenancePlans.value = manualMaintenancePlans.value.map((plan) => !maintenanceItems.value.some(vehicle => planMatchesVehicle(plan, vehicle)) ? plan : ({
      ...plan,
      name: plan.name === currentName ? trimmedName : plan.name,
      type: plan.type === currentName ? trimmedName : plan.type,
    }))
    modalActionMessage.value = `Tipo ${trimmedName} actualizado.`
  }

  const executeDeleteMaintenanceType = (typeName) => {
    if (!canEditPlans.value) return denyEdit()
    maintenanceTypes.value = maintenanceTypes.value.filter((type) => type !== typeName)
    const nextSources = { ...maintenanceTypeReadingSources.value }
    delete nextSources[typeName]
    maintenanceTypeReadingSources.value = nextSources
    const nextOrigins = { ...maintenanceTypeOrigins.value }
    delete nextOrigins[typeName]
    maintenanceTypeOrigins.value = nextOrigins
    modalActionMessage.value = `Tipo ${typeName} eliminado.`
  }

  const getFirstAvailableTemplate = (vehicleId, type = "") => {
    const templates = getMaintenanceTemplatesByType(type)

    return (
      templates.find((template) => !isMaintenanceTemplateUsed(vehicleId, template.name)) ||
      templates[0] ||
      null
    )
  }

  const buildMaintenanceDraftFromTemplate = (template, vehicle, typeOverride = "") => {
    const maintenanceName =
      typeOverride || template?.name || maintenanceTypes.value[0] || "Mantencion"
    const sourceLabel = getMaintenanceTypeReadingSource(maintenanceName)
    const isDateBased = sourceLabel === "Fecha/Hora"
    const lastReading = isDateBased
      ? maintenanceDay()
      : getVehicleCurrentReading(vehicle, sourceLabel) ?? ""

    return {
      alertValue: String(template?.warning || ""),
      email: "",
      intervalValue: "",
      lastReading: String(lastReading),
      startDate: maintenanceDay(),
      referenceReadingAt: null,
      name: maintenanceName,
      readingSourceLabel: sourceLabel,
      status: "due",
      templateId: template?.id || "",
      type: maintenanceName,
      vehicleId: vehicle?.id || "",
      whatsapp: "",
    }
  }

  const syncMaintenanceTypeDraft = () => {
    const vehicle = maintenanceItems.value.find((item) => String(item.id) === String(modalDraft.value.vehicleId))
    const selectedType = modalDraft.value.type || maintenanceTypes.value[0]
    const template = getFirstAvailableTemplate(modalDraft.value.vehicleId, selectedType)

    modalDraft.value = {
      ...modalDraft.value,
      ...buildMaintenanceDraftFromTemplate(template, vehicle, selectedType),
      name: selectedType,
      readingSourceLabel: getMaintenanceTypeReadingSource(selectedType),
      templateId: template?.id || "",
      type: selectedType,
      vehicleId: modalDraft.value.vehicleId || vehicle?.id || "",
    }
  }

  const getMaintenanceTemplateForPlan = (plan) => {
    return (
      maintenanceTemplates.find((template) => template.id === plan?.templateId) ||
      maintenanceTemplates.find((template) => {
        return (
          normalizeText(template.name) === normalizeText(plan?.name) &&
          template.sourceLabel === plan?.readingSourceLabel
        )
      }) ||
      maintenanceTemplates.find((template) => template.sourceLabel === plan?.readingSourceLabel) ||
      maintenanceTemplates[0]
    )
  }

  const getDraftReadingValueFromPlan = (plan, vehicle, template) => {
    if (plan?.lastReading !== undefined && plan.lastReading !== null) {
      return String(plan.lastReading)
    }

    if (plan?.readingSourceLabel === "Fecha/Hora") {
      const interval = Number(plan?.intervalValue || template?.interval || 30)

      return getDateInputDaysAgo(Math.max(interval, 1))
    }

    const parsedLastLabel = parseNumber(plan?.lastLabel)

    if (parsedLastLabel > 0) return String(parsedLastLabel)

    const currentReading = getVehicleCurrentReading(vehicle, plan?.readingSourceLabel)
    const interval = parseNumber(plan?.intervalValue || plan?.intervalLabel || template?.interval)

    return String(Math.max(currentReading - interval, 0))
  }

  const getMaintenanceDraftFromPlan = (plan) => {
    const vehicle = getVehicleById(plan?.vehicleId || selectedVehicle.value?.id)
    const template = getMaintenanceTemplateForPlan(plan)

    return {
      alertValue: String(
        (plan?.alertValue ?? parseNumber(plan?.alertLabel)) || template?.warning || "",
      ),
      email: plan?.email || "",
      intervalValue: String(
        plan?.source === 'base' ? '' : (plan?.intervalValue ?? parseNumber(plan?.intervalLabel)) || template?.interval || "",
      ),
      lastReading: plan?.source === 'base'
        ? plan.readingSourceLabel === 'Fecha/Hora' ? maintenanceDay() : String(getVehicleCurrentReading(vehicle, plan.readingSourceLabel) ?? '')
        : getDraftReadingValueFromPlan(plan, vehicle, template),
      startDate: plan?.startDate || '',
      referenceReadingAt: plan?.referenceReadingAt || null,
      name: plan?.name || template?.name || "Mantencion preventiva",
      planId: plan?.source === "manual" ? plan.id : "",
      sourcePlanId: plan?.id || "",
      readingSourceLabel: plan?.readingSourceLabel || template?.sourceLabel || "Odometro",
      status: plan?.status || "due",
      templateId: plan?.templateId || template?.id || "",
      type: plan?.type || template?.name || maintenanceTypes.value[0],
      vehicleId: vehicle?.id || plan?.vehicleId || "",
      whatsapp: plan?.whatsapp || "",
    }
  }

  const syncMaintenanceVehicleDraft = () => {
    const vehicle = maintenanceItems.value.find((item) => String(item.id) === String(modalDraft.value.vehicleId))
    const previousType = modalDraft.value.type || maintenanceTypes.value[0]
    const selectedType = isMaintenanceTemplateUsed(vehicle?.id, previousType)
      ? maintenanceTypes.value.find((type) => !isMaintenanceTemplateUsed(vehicle?.id, type)) || ""
      : previousType
    const template =
      getFirstAvailableTemplate(vehicle?.id, selectedType)

    modalDraft.value = {
      ...buildMaintenanceDraftFromTemplate(template, vehicle, selectedType),
      manualReading: Boolean(modalDraft.value.manualReading),
      name: selectedType,
      type: selectedType,
      notes: modalDraft.value.notes || "",
      readingSourceLabel: getMaintenanceTypeReadingSource(selectedType),
      vehicleId: vehicle?.id || "",
    }
  }

  const syncOrderMaintenancePlanDraft = () => {
    const plan = modalVehicleMaintenancePlans.value.find((currentPlan) => {
      return currentPlan.id === modalDraft.value.maintenancePlanId
    })

    if (!plan) {
      syncOrderVehicleDraft()
      return
    }

    modalDraft.value = {
      ...modalDraft.value,
      description: `OT creada para ejecutar ${plan.name}. ${plan.summaryLabel}.`,
      intervalLabel: plan.intervalLabel,
      job: plan.name,
      readingSourceLabel: plan.readingSourceLabel,
      type: plan.type,
    }
  }

  const syncOrderVehicleDraft = () => {
    const vehicle = getVehicleById(modalDraft.value.vehicleId)
    const plan = getVehicleMaintenancePlans(vehicle)[0] || null

    modalDraft.value = {
      ...modalDraft.value,
      description: plan
        ? `OT creada para ejecutar ${plan.name}. ${plan.summaryLabel}.`
        : "Orden de trabajo creada manualmente.",
      intervalLabel: plan?.intervalLabel || vehicle?.intervalLabel || "Sin configurar",
      job: plan?.name || vehicle?.nextJob || "Trabajo de mantencion",
      maintenancePlanId: plan?.id || "",
      owner: vehicle?.responsible || "",
      readingSourceLabel: plan?.readingSourceLabel || vehicle?.readingSourceLabel || "Odometro",
      type: plan?.type || vehicle?.type || getDefaultMaintenanceType(),
      vehicleId: vehicle?.id || "",
      workshop: vehicle?.workshop || "",
    }
  }

  const createDefaultModalDraft = (type, planVehicle = null) => {
    const vehicle = selectedVehicle.value || maintenanceItems.value[0]
    const orderDraft = getSelectedOrderDraft()

    if (type === "maintenance") {
      const typeOverride = preferredMaintenanceType.value
      return {
        ...buildMaintenanceDraftFromTemplate(
          getFirstAvailableTemplate(planVehicle?.id, typeOverride),
          planVehicle,
          typeOverride,
        ),
        manualReading: false,
        notes: "",
        vehicleId: planVehicle?.id || "",
      }
    }

    if (type === "maintenance-type") {
      return {
        name: "",
        readingSourceLabel: "Odometro",
      }
    }

    if (type === "create-order") {
      const plan = getVehicleMaintenancePlans(vehicle)[0] || null

      return {
        description: plan
          ? `OT creada para ejecutar ${plan.name}. ${plan.summaryLabel}.`
          : "Orden de trabajo creada manualmente.",
        // Sin montos ni responsable ni taller inventados: el formulario los
        // pide, y lo que no se escriba queda vacio (etapa 4).
        estimatedCost: "",
        estimatedLabor: "",
        estimatedOther: "",
        estimatedParts: "",
        internalReference: getNextWorkOrderId(),
        intervalLabel: plan?.intervalLabel || vehicle?.intervalLabel || "Sin configurar",
        job: plan?.name || vehicle?.nextJob || "Trabajo de mantencion",
        maintenancePlanId: plan?.id || "",
        orderId: getNextWorkOrderId(),
        owner: vehicle?.responsible || "",
        priority: "Media",
        plannedStartDate: new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Santiago" }).format(new Date()),
        readingSourceLabel:
          plan?.readingSourceLabel || vehicle?.readingSourceLabel || "Odometro",
        scheduledDate: "",
        scheduledTime: "",
        type: plan?.type || vehicle?.type || getDefaultMaintenanceType(),
        observations: "",
        status: "scheduled",
        vehicleId: vehicle?.id || "",
        workshop: vehicle?.workshop || "",
      }
    }

    if (type === "cancel-order") {
      return {
        cancelReason: "",
        plate: orderDraft.plate,
        job: orderDraft.job,
        notify: "Aviso interno",
        orderId: orderDraft.orderId,
      }
    }

    if (type === "close-order") {
      // LA LECTURA DE CIERRE SE PROPONE CON LA ACTUAL DEL VEHICULO (23-11-2026),
      // en la fuente del plan (horometro u odometro), y viajan la de apertura y
      // el intervalo del plan para que el formulario avise y proponga el
      // proximo vencimiento.
      const vehiculoDeLaOT = getVehicleById(orderDraft.vehicleId)
      const planDeLaOT = getVehicleMaintenancePlans(vehiculoDeLaOT).find((item) => item.id === orderDraft.maintenancePlanId)
      const fuenteDeCierre = planDeLaOT?.readingSourceLabel === "Horometro" ? "Horometro" : "Odometro"
      const lecturaActualDeCierre = fuenteDeCierre === "Horometro" ? vehiculoDeLaOT?.hourMeterHours : vehiculoDeLaOT?.odometer
      const manualDeLaOT = manualMaintenancePlans.value.find((item) => item.id === orderDraft.maintenancePlanId)
      return {
        lecturaActual: lecturaActualDeCierre ?? null,
        lecturaApertura: orderDraft.openingReadingValue ?? null,
        fuenteDeCierre,
        intervaloDelPlan: manualDeLaOT ? Number(manualDeLaOT.intervalValue) || null : null,
        assetName: orderDraft.type || "",
        // SIN DATOS DE EJEMPLO (etapa 5): su prototipo ponia «Usuario
        // actual», una factura «FAC-13…», una observacion y una lista de
        // repuestos, y se guardaban como si alguien los hubiera escrito.
        closedBy: orderDraft.owner || "",
        // En formato chileno, que es lo que `parseNumber` sabe leer.
        closingReading: lecturaActualDeCierre == null ? "" : formatearNumero(lecturaActualDeCierre, { decimales: 1 }),
        evidence: [...(orderDraft.evidence || [])],
        invoice: "",
        updatePlanCycle: Boolean(canEditOrders.value && selectedOrder.value?.maintenancePlanId),
        nextDueValue: '',
        observations: "",
        orderId: orderDraft.orderId,
        job: orderDraft.job,
        plate: orderDraft.plate,
        parts: "",
        // LOS COSTOS YA REGISTRADOS NO SE VUELVEN A PROPONER (24-11-2026): su
        // cierre graba lo de estos campos como un costo NUEVO, y proponia los
        // que la OT ya tenia de «Agregar costos», asi que se duplicaban (la
        // OT-2 de produccion quedo con $42.000 por $21.000). Con costos
        // registrados los campos arrancan en cero y el formulario dice cuanto
        // hay; sin ninguno, se proponen los estimados, como en su diseño.
        costosRegistrados: costosYaRegistrados(orderDraft),
        laborCost: costosYaRegistrados(orderDraft) ? formatCurrency(0) : orderDraft.estimatedLabor || formatCurrency(0),
        partsCost: costosYaRegistrados(orderDraft) ? formatCurrency(0) : orderDraft.estimatedParts || formatCurrency(0),
        otherCost: costosYaRegistrados(orderDraft) ? formatCurrency(0) : orderDraft.estimatedOther || formatCurrency(0),
        totalCost: String(parseNumber(orderDraft.estimatedCost)),
        workPerformed: orderDraft.job,
      }
    }

    if (type === "cost") {
      return {
        // Hoy, y sin factura de ejemplo (23-11-2026): su prototipo ponia el
        // 24-08-2026 y una «F-126…» que se guardaban como si fueran reales.
        date: new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Santiago" }).format(new Date()),
        invoice: "",
        labor: "$ 0",
        other: "$ 0",
        parts: "$ 0",
        orderId: orderDraft.orderId,
        observations: "",
        plate: orderDraft.plate,
        job: orderDraft.job,
        total: "$ 0",
        type: "Mantencion preventiva",
        status: orderDraft.status,
        vehicleId: orderDraft.vehicleId || vehicle?.id || "",
        workshop: orderDraft.workshop || vehicle?.workshop || "",
      }
    }

    if (type === "reprogram-order") {
      return { ...orderDraft,
        scheduledDate: toOrderPlanningDate(orderDraft.scheduledDate),
        plannedStartDate: toOrderPlanningDate(orderDraft.plannedStartDate),
      }
    }
    return orderDraft
  }

  const setMaintenanceFeedback = (message, action = null) => {
    maintenanceFeedbackMessage.value = message
    maintenanceFeedbackAction.value = action
    modalActionMessage.value = message
  }

  const openMaintenanceModal = (type, returnTo = "") => {
    if (!permitModal(type)) return
    if (type === 'create-order') workOrderCreationContext.value = null
    if (type === 'maintenance-detail') {
      openVehicleMaintenancePlans(selectedVehicleId.value)
      return
    }
    modalActionMessage.value = ""
    maintenanceTypeReturnModal.value = returnTo
    modalDraft.value = createDefaultModalDraft(type, returnTo === "maintenance-detail" ? selectedVehicle.value : null)
    if (type === "maintenance" && returnTo === "maintenance-detail") {
      modalDraft.value.vehicleId = selectedVehicle.value?.id || ""
    }
    activeMaintenanceModal.value = type
    if (type === "close-order") cargarLecturaDeCierre(selectedOrder.value)
  }

  /*
   * LA LECTURA DE CIERRE LA PONE EL SISTEMA (14-12-2026): se pide a la API la
   * que va a guardar --en la fuente del plan, al momento del cierre-- y se
   * muestra en solo lectura. Sin dato, «Sin lectura disponible»: se cierra
   * igual y queda anotado, sin inventar un valor.
   */
  const cargarLecturaDeCierre = async (order) => {
    const draft = modalDraft.value
    draft.lecturaDeCierre = { cargando: true }
    try {
      const r = await lecturaDeCierreDeOT(order?.dbId || order?.id)
      if (modalDraft.value !== draft) return
      draft.lecturaDeCierre = { ...r, cargando: false }
      draft.closingReading = r?.valor == null ? "" : formatearNumero(r.valor, { decimales: 1 })
      draft.fuenteDeCierre = r?.medida === "horometro" ? "Horometro" : "Odometro"
    } catch (e) {
      if (modalDraft.value !== draft) return
      draft.lecturaDeCierre = { cargando: false, error: `No se pudo obtener la lectura del vehiculo: ${e?.message || e}` }
    }
  }

  const returnToMaintenanceDetail = (message = "") => {
    modalDraft.value = {}
    maintenanceTypeReturnModal.value = ""
    activeMaintenanceModal.value = ""
    activeTab.value = "overview"
    fleetPlanFocus.value = { vehicleId: selectedVehicleId.value }
    modalActionMessage.value = message
  }

  const isBaseMaintenancePlan = (plan) => {
    return plan?.source === "base" || String(plan?.id || "").startsWith("base-")
  }

  const openEditMaintenancePlan = (plan) => {
    if (!canEditPlans.value) return denyEdit()
    if (!maintenanceItems.value.some(vehicle => planMatchesVehicle(plan, vehicle))) return
    modalActionMessage.value = ""
    modalDraft.value = {
      ...getMaintenanceDraftFromPlan(plan),
      editMode: true,
      originalType: plan?.type || plan?.name || "",
      returnToDetail: false,
    }
    activeMaintenanceModal.value = "maintenance"
  }

  const openRenewMaintenance = (vehicleId, planId) => {
    if (!canEditPlans.value) return denyEdit()
    const vehicle = getVehicleById(vehicleId)
    const plan = getVehicleMaintenancePlans(vehicle).find(
      (currentPlan) => String(currentPlan.id) === String(planId),
    )
    const pendingState = maintenancePlanOrderStates.value[planId]
    if (!plan || typeof pendingState !== "object" || pendingState.status !== "pending-renewal") {
      setMaintenanceFeedback("Esta mantencion no tiene una renovacion pendiente.")
      return
    }

    selectedVehicleId.value = vehicle.id
    modalDraft.value = {
      lastReading: pendingState.lastReading || pendingState.proposedState?.lastLabel || "-",
      intervalLabel: plan.intervalLabel,
      name: plan.name,
      nextLabel:
        pendingState.proposedPlan?.nextLabel || pendingState.proposedState?.nextLabel || "-",
      orderId: pendingState.orderId,
      planId,
      vehicleId: vehicle.id,
    }
    activeMaintenanceModal.value = "renew-maintenance"
    closedPlanRenewal.value = null
  }

  const editBeforeRenewal = () => {
    const planId = modalDraft.value.planId
    const vehicle = getVehicleById(modalDraft.value.vehicleId)
    const plan = getVehicleMaintenancePlans(vehicle).find(
      (currentPlan) => String(currentPlan.id) === String(planId),
    )
    const pendingState = maintenancePlanOrderStates.value[planId]
    if (!plan || typeof pendingState !== "object") return

    modalDraft.value = {
      ...getMaintenanceDraftFromPlan(plan),
      editMode: true,
      lastReading:
        pendingState.proposedPlan?.lastReading ||
        pendingState.lastReading ||
        getDraftReadingValueFromPlan(plan, vehicle, getMaintenanceTemplateForPlan(plan)),
      sourcePlanId: plan.id,
      originalType: plan?.type || plan?.name || "",
      returnToDetail: false,
    }
    activeMaintenanceModal.value = "maintenance"
  }

  const findPlanForDeletion = (planId, vehicleId) => {
    const vehicle = maintenanceItems.value.find(vehicle => String(vehicle.id) === String(vehicleId))
    if (!vehicle) return null
    return manualMaintenancePlans.value.find(plan => String(plan.id) === String(planId) && String(plan.vehicleId) === String(vehicleId) &&
      (!plan.companyId || !vehicle.companyId || String(plan.companyId) === String(vehicle.companyId)))
  }
  const getLinkedOrdersForDeletion = (plan) => workOrders.value.filter(order =>
    String(order.maintenancePlanId) === String(plan.id) &&
    String(order.vehicleId) === String(plan.vehicleId) &&
    (!order.companyId || !plan.companyId || String(order.companyId) === String(plan.companyId)))
  /*
   * «ELIMINAR MANTENCION Y OT» CON LA REGLA DE «ELIMINAR OT» (14-12-2026):
   * cada OT vinculada dice que le pasa. Solo se ELIMINA la programada sin uso
   * (`canDeleteWorkOrder`); una abierta con trabajo o costos BLOQUEA (se anula
   * primero); una finalizada o anulada se CONSERVA en el historial. La API
   * aplica lo mismo.
   */
  const destinoAlEliminarPlan = (order) =>
    canDeleteWorkOrder(order) ? "eliminar" : ["finished", "cancelled"].includes(order.status) ? "conservar" : "bloquea"
  const deletionOrderSummary = (orders) => orders.map(order => ({ id: order.id, status: order.status, destino: destinoAlEliminarPlan(order) }))

  const openDeleteMaintenancePlan = (plan) => {
    if (!canEditPlans.value) return denyEdit()
    if (isBaseMaintenancePlan(plan)) {
      modalActionMessage.value =
        "La mantencion base viene del vehiculo. Editala para crear una configuracion propia antes de eliminarla."
      return
    }

    const savedPlan = findPlanForDeletion(plan?.id, plan?.vehicleId || selectedVehicle.value?.id)
    if (!savedPlan) return
    const linkedOrders = getLinkedOrdersForDeletion(savedPlan)
    modalActionMessage.value = ""
    modalDraft.value = {
      name: savedPlan.name || 'Mantencion',
      planId: savedPlan.id,
      plate: savedPlan.plate,
      vehicleId: savedPlan.vehicleId,
      linkedOrders: deletionOrderSummary(linkedOrders),
    }
    activeMaintenanceModal.value = "delete-maintenance"
  }

  const closeMaintenanceModal = () => {
    if (saving.value) return
    if (maintenanceTypeReturnModal.value === "order-detail" && activeMaintenanceModal.value !== "order-detail") {
      openMaintenanceModal("order-detail")
      return
    }
    if (
      activeMaintenanceModal.value === "maintenance-type" &&
      maintenanceTypeReturnModal.value === "maintenance-detail"
    ) {
      returnToMaintenanceDetail()
      return
    }
    if (
      activeMaintenanceModal.value === "maintenance-type" &&
      maintenanceTypeReturnModal.value === "maintenance"
    ) {
      openMaintenanceModal("maintenance")
      return
    }

    activeMaintenanceModal.value = ""
    modalDraft.value = {}
    maintenanceTypeReturnModal.value = ""
    modalActionMessage.value = ""
  }

  const getNextWorkOrderId = () => {
    return `OT-${String(900 + extraWorkOrders.value.length + 1).padStart(3, "0")}`
  }

  const normalizeCurrencyLabel = (value) => {
    const label = String(value || "").trim()
    const numericValue = parseNumber(label)

    if (!label || numericValue <= 0) return formatCurrency(0)
    if (label.includes("$")) return label

    return formatCurrency(numericValue)
  }

  const getCostTypeClass = (type) => {
    const normalizedType = normalizeText(type)

    if (normalizedType.includes("preventiva")) return "bg-emerald-50 text-emerald-700"
    if (normalizedType.includes("repuesto")) return "bg-orange-50 text-[#ff6600]"
    if (normalizedType.includes("reparacion")) return "bg-blue-50 text-blue-700"

    return "bg-slate-100 text-slate-600"
  }

  const updateWorkOrder = (orderId, patch) => {
    const hasExtraOrder = extraWorkOrders.value.some((order) => order.id === orderId)

    if (hasExtraOrder) {
      extraWorkOrders.value = extraWorkOrders.value.map((order) => {
        return order.id === orderId
          ? {
              ...order,
              ...patch,
            }
          : order
      })
      return
    }

    workOrderOverrides.value = {
      ...workOrderOverrides.value,
      [orderId]: {
        ...(workOrderOverrides.value[orderId] || {}),
        ...patch,
        vehicleId: workOrders.value.find((order) => order.id === orderId)?.vehicleId,
      },
    }
  }

  const addCostRow = ({
    date,
    invoice,
    labor,
    observations,
    orderId,
    other,
    parts,
    total,
    type,
    vehicleId,
    workshop,
  }) => {
    extraCostRows.value = [
      {
        id: `cost-extra-${extraCostRows.value.length + 1}`,
        className: getCostTypeClass(type),
        date: date || "Sin fecha",
        invoice: invoice || "Sin factura",
        labor: normalizeCurrencyLabel(labor),
        observations: observations || "",
        orderId: orderId || "",
        other: normalizeCurrencyLabel(other),
        parts: normalizeCurrencyLabel(parts),
        total: normalizeCurrencyLabel(total),
        type: type || "Costo registrado",
        vehicleId: vehicleId || "",
        workshop: workshop || "Sin taller",
      },
      ...extraCostRows.value,
    ]
  }

  const getOrderStatusFromPlanStatus = (status) => {
    if (status === "overdue") return "waiting"
    if (status === "workshop") return "in-progress"

    return "scheduled"
  }

  const addWorkOrderFromMaintenancePlan = (plan) => {
    const vehicle = getVehicleById(plan.vehicleId)
    const existingOrder = findOpenOrderForMaintenancePlan(plan.vehicleId, plan.id)
    if (existingOrder) return { existing: true, order: existingOrder }
    const savedPlan = getVehicleMaintenancePlans(vehicle).find(current => current.id === plan.id)
    if (!savedPlan || !['due', 'overdue'].includes(savedPlan.status)) return { blocked: true }

    const newOrder = {
      companyId: plan.companyId || vehicle?.companyId || routeCompanyId.value,
      description: `${plan.name}. Origen: mantencion ${plan.readingSourceLabel}. ${plan.summaryLabel}.`,
      estimatedCost: formatCurrency(plan.status === "overdue" ? 320000 : 245000),
      id: getNextWorkOrderId(),
      intervalLabel: plan.intervalLabel,
      job: plan.name,
      maintenancePlanId: plan.id,
      odometerLabel: vehicle?.odometerLabel || plan.actualLabel || "-",
      owner: vehicle?.responsible || "Tecnico asignado",
      plate: plan.plate || vehicle?.plate || "",
      priority: plan.status === "overdue" ? "Alta" : plan.status === "due" ? "Media" : "Baja",
      readingSourceLabel: plan.readingSourceLabel,
      scheduledDate: "15/08/2026",
      scheduledTime: "09:00",
      status: getOrderStatusFromPlanStatus(plan.status),
      tasks: ["Revisar lectura actual", plan.name, "Registrar costo y evidencia"],
      type: plan.type,
      vehicleId: plan.vehicleId,
      workshop: vehicle?.workshop || "Taller asignado",
    }

    extraWorkOrders.value = [newOrder, ...extraWorkOrders.value]
    maintenancePlanOrderStates.value = {
      ...maintenancePlanOrderStates.value,
      [plan.id]:
        typeof maintenancePlanOrderStates.value[plan.id] === "object"
          ? { ...maintenancePlanOrderStates.value[plan.id], status: "active" }
          : "active",
    }
    selectedOrderId.value = newOrder.id
    selectedVehicleId.value = newOrder.vehicleId
    selectedOrderStatus.value = "all"

    return { existing: false, order: newOrder }
  }

  const executeCreateWorkOrderFromMaintenancePlan = (plan) => {
    if (!canEditOrders.value) return denyEdit()
    const result = addWorkOrderFromMaintenancePlan(plan)
    if (result.blocked) {
      setMaintenanceFeedback('Solo se pueden crear OT para mantenciones proximas o vencidas.')
      return
    }
    const newOrder = result.order

    activeTab.value = "orders"
    clearOrderFilters()
    setMaintenanceFeedback(
      result.existing
        ? `La mantencion ${plan.name} ya tiene la orden abierta ${newOrder.id}.`
        : `Orden ${newOrder.id} creada desde ${plan.name}.`,
    )
    closeMaintenanceModal()
  }

  const getNextMaintenancePlanId = () => {
    return `maint-extra-${Date.now()}-${manualMaintenancePlans.value.length + 1}`
  }

  const buildMaintenancePlanFromDraft = (draft, existingPlan = null) => {
    const vehicle = getVehicleById(draft.vehicleId)
    const calculatedState = calculateMaintenancePlanState(draft, vehicle)
    const intervalLabel = formatMaintenanceIntervalLabel(
      draft.readingSourceLabel,
      draft.intervalValue,
    )
    const alertLabel = `${formatNumber(parseNumber(draft.alertValue))} ${getReadingUnit(draft.readingSourceLabel)} antes`

    return {
      id: existingPlan?.id || draft.planId || getNextMaintenancePlanId(),
      actualLabel: calculatedState.actualLabel,
      alertLabel,
      alertValue: draft.alertValue,
      companyId: vehicle?.companyId || routeCompanyId.value,
      email: draft.email,
      intervalLabel,
      intervalValue: draft.intervalValue,
      lastLabel: calculatedState.lastLabel,
      lastReading: draft.lastReading,
      startDate: draft.startDate || '',
      referenceReadingAt: draft.referenceReadingAt || null,
      name: draft.name,
      nextLabel: calculatedState.nextLabel,
      nextDueDate: draft.nextDueDate || null,
      nextDueReading: draft.nextDueReading ?? null,
      plate: vehicle?.plate || "",
      readingSourceLabel: draft.readingSourceLabel,
      remainingLabel: calculatedState.remainingLabel,
      source: "manual",
      status: calculatedState.status,
      summaryLabel: calculatedState.summaryLabel,
      templateId: draft.templateId,
      type: draft.type,
      vehicleId: draft.vehicleId,
      whatsapp: draft.whatsapp,
      manualReading: Boolean(draft.manualReading),
      notes: draft.notes || "",
    }
  }

  const closingPlanPreview = computed(() => {
    if (activeMaintenanceModal.value !== 'close-order') return null
    const order = workOrders.value.find(item => item.id === modalDraft.value.orderId)
    if (!order?.maintenancePlanId) return null
    const vehicle = getVehicleById(order.vehicleId)
    const plan = getVehicleMaintenancePlans(vehicle).find(item => item.id === order.maintenancePlanId)
    if (!plan) return null
    const manual = manualMaintenancePlans.value.find(item => item.id === plan.id)
    const reading = modalDraft.value.closingReading
    const source = plan.readingSourceLabel || 'Odometro'
    const meta = { source, name: plan.name, min: source === 'Fecha/Hora' ? diaDeChile(new Date()) : parseNumber(reading) }
    if (manual) {
      const lastReading = manual.readingSourceLabel === 'Fecha/Hora'
        ? diaDeChile(new Date()) : reading
      return { ...meta, nextLabel: calculateMaintenancePlanState({ ...manual, lastReading, nextDueDate: null, nextDueReading: null }, vehicle).nextLabel }
    }
    return { ...meta, nextLabel: buildRenewedBasePlanState(plan, vehicle, reading).nextLabel }
  })

  const executeMaintenanceModal = () => {
    // Un costo negativo o vacio no sale (tanda 5): el formulario sigue
    // abierto con lo escrito y el campo marcado.
    if (Object.keys(erroresDelFormulario(activeMaintenanceModal.value, modalDraft.value)).length) {
      modalActionMessage.value = `No se guardó: ${MENSAJE_COSTO}. Revisa los montos marcados.`
      return
    }
    // Tanda 6: un plan por km u horas para un activo que nunca reporto no tiene
    // con que contar (la API lo rechaza igual).
    if (activeMaintenanceModal.value === "maintenance") {
      const vehiculo = maintenanceItems.value.find((v) => String(v.id) === String(modalDraft.value.vehicleId))
      if (nuncaReporto(vehiculo) && pideLectura(modalDraft.value.readingSourceLabel)) {
        modalActionMessage.value = `No se guardó: ${MOTIVO_NUNCA}. Elige un criterio por fecha.`
        return
      }
    }
    if (!permitModal(activeMaintenanceModal.value)) return
    const draft = modalDraft.value
    if (draft.vehicleId && !maintenanceItems.value.some(vehicle => String(vehicle.id) === String(draft.vehicleId))) return
    if (draft.planId || draft.sourcePlanId) {
      const vehicle = maintenanceItems.value.find(item => String(item.id) === String(draft.vehicleId))
      if (!getVehicleMaintenancePlans(vehicle).some(plan => plan.id === (draft.planId || draft.sourcePlanId))) return
    }
    if (activeMaintenanceModal.value !== 'create-order' && draft.orderId && !workOrders.value.some(order => order.id === draft.orderId)) return
    if (activeMaintenanceModal.value === 'delete-maintenance' && draft.linkedOrders?.length && !canEditOrders.value) return denyEdit()

    if (activeMaintenanceModal.value === "maintenance-type") {
      const typeName = String(draft.name || "").trim()

      if (!typeName) {
        modalActionMessage.value = "Ingresa un nombre para el tipo de mantencion."
        return
      }

      const result = addMaintenanceType(typeName, draft.readingSourceLabel)

      if (!result.created) {
        modalActionMessage.value = `El tipo ${result.type} ya existe. Puedes seleccionarlo al crear una mantencion.`
        return
      }

      const feedbackMessage = `Tipo ${result.type} creado con criterio ${getMaintenanceTypeCriterionLabel(
        getMaintenanceTypeReadingSource(result.type),
      ).toLowerCase()}.`
      preferredMaintenanceType.value = result.type
      maintenanceFeedbackMessage.value = feedbackMessage

      if (maintenanceTypeReturnModal.value === "maintenance-detail") {
        returnToMaintenanceDetail(feedbackMessage)
        return
      }
      if (maintenanceTypeReturnModal.value === "maintenance") {
        openMaintenanceModal("maintenance")
        return
      }

      modalActionMessage.value = feedbackMessage
      return
    }

    if (activeMaintenanceModal.value === "maintenance") {
      const vehicle = maintenanceItems.value.find((item) => String(item.id) === String(draft.vehicleId))
      const isEditingPlan = Boolean(draft.editMode || draft.planId || draft.sourcePlanId)

      if (!vehicle) {
        modalActionMessage.value = "Selecciona un activo para guardar el plan."
        return
      }
      if (!String(draft.name || '').trim() || !String(draft.type || '').trim() ||
        !maintenanceReadingSources.includes(draft.readingSourceLabel) ||
        String(draft.alertValue ?? '').trim() === '' || !Number.isFinite(Number(draft.alertValue)) || Number(draft.alertValue) < 0) {
        modalActionMessage.value = 'Completa el tipo, criterio y aviso previo para guardar el plan.'
        return
      }

      const existingPlan = manualMaintenancePlans.value.find((plan) => plan.id === draft.planId)
      if (draft.readingSourceLabel === 'Fecha/Hora' && !maintenanceTargetDate(draft.lastReading, draft.intervalValue)) {
        modalActionMessage.value = 'Ingresa una fecha de proxima mantencion posterior al inicio del plan.'
        return
      }
      if (draft.readingSourceLabel !== 'Fecha/Hora' && String(draft.intervalValue ?? '').trim() === '') {
        modalActionMessage.value = draft.readingSourceLabel === 'Horometro' ? 'Ingresa las horas de la proxima mantencion.' : 'Ingresa el kilometraje de la proxima mantencion.'
        return
      }
      if (draft.startDate && draft.startDate > maintenanceDay()) {
        modalActionMessage.value = "La fecha de inicio no puede ser futura."
        return
      }

      if (["Odometro", "Horometro"].includes(draft.readingSourceLabel) &&
        (!(Number(draft.intervalValue) > 0) || !Number.isFinite(Number(draft.intervalValue)) ||
          String(draft.lastReading ?? "").trim() === "" || Number(draft.lastReading) < 0 || !Number.isFinite(Number(draft.lastReading)) ||
          String(draft.alertValue ?? "").trim() === "" || Number(draft.alertValue) < 0 || !Number.isFinite(Number(draft.alertValue)))) {
        modalActionMessage.value = "Ingresa la lectura del ultimo servicio, un intervalo mayor que cero y un aviso no negativo."
        return
      }

      if (!isEditingPlan && isMaintenanceTemplateUsed(draft.vehicleId, draft.type || draft.name)) {
        modalActionMessage.value = `El vehiculo ${vehicle.plate} ya tiene configurada la mantencion ${draft.type || draft.name}.`
        return
      }

      const maintenancePlan = buildMaintenancePlanFromDraft(draft, existingPlan)

      if (existingPlan) {
        manualMaintenancePlans.value = manualMaintenancePlans.value.map((plan) => {
          return plan.id === existingPlan.id ? maintenancePlan : plan
        })
      } else {
        manualMaintenancePlans.value = [maintenancePlan, ...manualMaintenancePlans.value]
      }

      selectedVehicleId.value = draft.vehicleId
      selectedStatus.value = "all"

      activeTab.value = "overview"
      maintenanceFeedbackMessage.value = isEditingPlan
        ? `Mantencion actualizada para ${vehicle?.plate || "vehiculo seleccionado"}.`
        : `Mantencion configurada para ${vehicle?.plate || "vehiculo seleccionado"}. Crea una OT desde el detalle cuando requiera ejecucion.`

      if (isEditingPlan) {
        if (draft.sourcePlanId) {
          const nextStates = { ...maintenancePlanOrderStates.value }
          delete nextStates[draft.sourcePlanId]
          maintenancePlanOrderStates.value = nextStates
        }
        if (draft.returnToDetail) {
          returnToMaintenanceDetail(maintenanceFeedbackMessage.value)
        } else {
          setMaintenanceFeedback(maintenanceFeedbackMessage.value)
          closeMaintenanceModal()
        }
      } else if (maintenanceTypeReturnModal.value === "maintenance-detail") {
        returnToMaintenanceDetail(maintenanceFeedbackMessage.value)
      } else {
        setMaintenanceFeedback(maintenanceFeedbackMessage.value)
        closeMaintenanceModal()
      }

      return
    }

    if (activeMaintenanceModal.value === "delete-maintenance") {
      const plan = findPlanForDeletion(draft.planId, draft.vehicleId)
      if (!plan) return
      const linkedOrders = getLinkedOrdersForDeletion(plan)
      const summary = deletionOrderSummary(linkedOrders)
      if (JSON.stringify(summary) !== JSON.stringify(draft.linkedOrders || [])) {
        modalDraft.value.linkedOrders = summary
        modalActionMessage.value = 'Las OT vinculadas cambiaron. Revisa la lista y confirma nuevamente.'
        return
      }
      const bloquean = summary.filter(o => o.destino === "bloquea")
      if (bloquean.length) {
        modalActionMessage.value = `Esta mantencion tiene ${bloquean.length} OT con trabajo o costos (${bloquean.map(o => o.id).join(", ")}): anulalas primero. Las finalizadas y anuladas se conservan en el historial.`
        return
      }
      const deletedAt = new Date().toISOString()
      const eliminadas = linkedOrders.filter(order => destinoAlEliminarPlan(order) === "eliminar")
      const conservadas = linkedOrders.length - eliminadas.length
      const linkedIds = new Set(eliminadas.map(order => order.id))
      for (const order of eliminadas) updateWorkOrder(order.id, {
        deletedAt,
        deletedWithPlanId: plan.id,
        audit: [...(order.audit || []), {
          action: 'OT eliminada junto con su mantencion', at: deletedAt,
          detail: `Eliminacion confirmada del plan ${plan.name}.`,
        }],
      })
      extraCostRows.value = extraCostRows.value.map(row => linkedIds.has(row.orderId) &&
        (!row.companyId || !plan.companyId || String(row.companyId) === String(plan.companyId)) &&
        (!row.vehicleId || String(row.vehicleId) === String(plan.vehicleId))
        ? { ...row, deletedAt, deletedWithPlanId: plan.id } : row)
      const nextStates = { ...maintenancePlanOrderStates.value }
      delete nextStates[plan.id]
      maintenancePlanOrderStates.value = nextStates
      if (closedPlanRenewal.value?.planId === plan.id) closedPlanRenewal.value = null
      const deletedPlanName = draft.name || "Mantencion"

      manualMaintenancePlans.value = manualMaintenancePlans.value.filter(currentPlan => currentPlan !== plan)
      selectedVehicleId.value = draft.vehicleId || selectedVehicle.value?.id || ""
      maintenanceFeedbackMessage.value = `${deletedPlanName} eliminada${eliminadas.length ? ` junto con ${eliminadas.length} OT programada${eliminadas.length === 1 ? '' : 's'}` : ' del vehiculo'}.${conservadas ? ` Se conserva${conservadas === 1 ? '' : 'n'} ${conservadas} OT en el historial.` : ''}`
      returnToMaintenanceDetail(maintenanceFeedbackMessage.value)
      return
    }

    if (activeMaintenanceModal.value === "renew-maintenance") {
      const pendingState = maintenancePlanOrderStates.value[draft.planId]
      if (typeof pendingState !== "object" || pendingState.status !== "pending-renewal") return

      if (pendingState.proposedPlan) {
        manualMaintenancePlans.value = manualMaintenancePlans.value.map((plan) =>
          plan.id === draft.planId ? pendingState.proposedPlan : plan,
        )
        const nextStates = { ...maintenancePlanOrderStates.value }
        delete nextStates[draft.planId]
        maintenancePlanOrderStates.value = nextStates
      } else {
        maintenancePlanOrderStates.value = {
          ...maintenancePlanOrderStates.value,
          [draft.planId]: pendingState.proposedState,
        }
      }
      setMaintenanceFeedback(`${draft.name} renovada. Proximo vencimiento: ${draft.nextLabel}.`, {
        type: "plan", vehicleId: draft.vehicleId, label: "Ver planes del vehiculo",
      })
      closeMaintenanceModal()
      return
    }

    if (activeMaintenanceModal.value === "create-order") {
      const wizardError = validateMaintenanceOrderStep(draft, 4)
      if (wizardError) { modalActionMessage.value = wizardError; return }
      const context = workOrderCreationContext.value
      if (context && (String(context.vehicleId) !== String(draft.vehicleId) || String(context.planId) !== String(draft.maintenancePlanId))) {
        modalActionMessage.value = 'El vehiculo y el plan deben coincidir con la fila seleccionada.'
        return
      }
      const vehicle = getVehicleById(draft.vehicleId)
      const maintenancePlan = getVehicleMaintenancePlans(vehicle).find(
        (plan) => plan.id === draft.maintenancePlanId,
      )

      if (!vehicle || !maintenancePlan) {
        modalActionMessage.value = "Selecciona un vehiculo con una mantencion configurada."
        return
      }
      if (!['due', 'overdue'].includes(maintenancePlan.status)) {
        modalActionMessage.value = 'Solo se pueden crear OT para mantenciones proximas o vencidas.'
        return
      }

      if (
        !String(draft.job || "").trim() ||
        !draft.plannedStartDate ||
        !String(draft.owner || "").trim() ||
        !String(draft.workshop || "").trim()
      ) {
        modalActionMessage.value =
          "Completa el titulo, la fecha planificada, el responsable y el taller."
        return
      }

      const existingOrder = findOpenOrderForMaintenancePlan(vehicle.id, maintenancePlan.id)
      if (existingOrder) {
        modalActionMessage.value = `Esta mantencion ya tiene la orden abierta ${existingOrder.id}.`
        return
      }

      const estimatedTotal =
        parseNumber(draft.estimatedLabor) +
        parseNumber(draft.estimatedParts) +
        parseNumber(draft.estimatedOther)
      const newOrder = {
        ...draft,
        audit: [
          { action: "OT creada", at: new Date().toISOString(), user: "Usuario actual" },
          {
            action: "Programada",
            at: new Date().toISOString(),
            detail: `Fecha planificada: ${draft.plannedStartDate}.`,
            user: "Usuario actual",
          },
        ],
        companyId: vehicle?.companyId || routeCompanyId.value,
        createdAt: new Date().toISOString(),
        estimatedCost: formatCurrency(estimatedTotal),
        estimatedLabor: formatCurrency(parseNumber(draft.estimatedLabor)),
        estimatedOther: formatCurrency(parseNumber(draft.estimatedOther)),
        estimatedParts: formatCurrency(parseNumber(draft.estimatedParts)),
        id: draft.orderId || getNextWorkOrderId(),
        odometerLabel: vehicle?.odometerLabel || "-",
        internalReference: draft.internalReference || "",
        observations: draft.observations || "",
        plate: vehicle?.plate || "",
        plannedStartDate: draft.plannedStartDate,
        status: draft.status || "scheduled",
        tasks: ["Revisar trabajo", draft.job, "Registrar evidencia"],
      }
      extraWorkOrders.value = [newOrder, ...extraWorkOrders.value]
      maintenancePlanOrderStates.value = {
        ...maintenancePlanOrderStates.value,
        [maintenancePlan.id]:
          typeof maintenancePlanOrderStates.value[maintenancePlan.id] === "object"
            ? { ...maintenancePlanOrderStates.value[maintenancePlan.id], status: "active" }
            : "active",
      }
      selectedOrderId.value = newOrder.id
      selectedVehicleId.value = vehicle.id
      clearOrderFilters()
      activeTab.value = "orders"
      setMaintenanceFeedback(`Orden ${newOrder.id} creada.`, {
        type: "order", orderId: newOrder.id, label: "Ver OT creada",
      })
      closeMaintenanceModal()
      return
    }

    if (activeMaintenanceModal.value === "edit-order") {
      const vehicle = getVehicleById(draft.vehicleId)

      updateWorkOrder(draft.orderId, {
        companyId: vehicle?.companyId || routeCompanyId.value,
        description: draft.description,
        estimatedCost: normalizeCurrencyLabel(draft.estimatedCost),
        intervalLabel: draft.intervalLabel || vehicle?.intervalLabel || "Sin configurar",
        job: draft.job,
        maintenancePlanId: draft.maintenancePlanId || "",
        owner: draft.owner,
        plate: vehicle?.plate || "",
        priority: draft.priority,
        readingSourceLabel:
          draft.readingSourceLabel || vehicle?.readingSourceLabel || "Odometro",
        scheduledDate: draft.scheduledDate,
        scheduledTime: draft.scheduledTime,
        type: draft.type,
        vehicleId: draft.vehicleId,
        workshop: draft.workshop,
      })

      selectedOrderId.value = draft.orderId
      selectedVehicleId.value = draft.vehicleId
      setMaintenanceFeedback(`Orden ${draft.orderId} actualizada.`)
      closeMaintenanceModal()
      return
    }

    if (activeMaintenanceModal.value === "reprogram-order") {
      const order = selectedOrder.value
      if (!order || ["finished", "cancelled"].includes(order.status)) {
        modalActionMessage.value = "Solo se puede editar la planificacion de una OT abierta."
        return
      }
      const error = validateOrderPlanning(draft)
      if (error) {
        modalActionMessage.value = error
        return
      }
      updateWorkOrder(draft.orderId, {
        audit: [
          ...(order?.audit || []),
          {
            action: "Planificacion actualizada",
            at: new Date().toISOString(),
            detail: `Inicio: ${draft.plannedStartDate || 'Sin fecha'}. Fecha limite: ${draft.scheduledDate}. Responsable: ${draft.owner}. Taller: ${draft.workshop}. Prioridad: ${draft.priority}.`,
            user: draft.owner,
          },
        ],
        owner: draft.owner,
        priority: draft.priority,
        plannedStartDate: draft.plannedStartDate,
        scheduledDate: draft.scheduledDate,
        scheduledTime: draft.scheduledTime,
        workshop: draft.workshop,
      })

      selectedOrderStatus.value = "all"
      setMaintenanceFeedback(`Planificacion de ${draft.orderId} actualizada.`)
      closeMaintenanceModal()
      return
    }

    if (activeMaintenanceModal.value === "assign-order") {
      const order = selectedOrder.value
      const vehicle = getVehicleById(order?.vehicleId)
      const waitingReason = String(draft.waitingReason || "").trim()

      if (draft.status === "waiting" && !waitingReason) {
        modalActionMessage.value = "Ingresa el motivo por el que la orden queda en espera."
        return
      }

      updateWorkOrder(draft.orderId, {
        audit: [
          ...(order?.audit || []),
          {
            action: draft.status === "waiting" ? "OT puesta en espera" : draft.transitionLabel === "Reanudar trabajo" ? "Trabajo reanudado" : "Trabajo iniciado",
            at: new Date().toISOString(),
            detail:
              draft.status === "waiting" ? waitingReason : `Trabajo iniciado por ${draft.owner}.`,
            user: draft.owner,
          },
        ],
        openingReading:
          draft.status === "in-progress"
            ? vehicle?.odometerLabel || vehicle?.hourMeterLabel || "Sin lectura"
            : order?.openingReading,
        owner: draft.owner,
        priority: draft.priority,
        startedAt:
          draft.status === "in-progress"
            ? order?.startedAt || new Date().toISOString()
            : order?.startedAt,
        status: draft.status,
        waitingReason: draft.status === "waiting" ? waitingReason : "",
        workshop: draft.workshop,
      })

      selectedOrderStatus.value = "all"
      setMaintenanceFeedback(draft.transitionLabel
        ? `Orden ${draft.orderId} ${draft.status === "waiting" ? "puesta en espera" : draft.transitionLabel === "Reanudar trabajo" ? "reanudada" : "iniciada"}.`
        : `Orden ${draft.orderId} asignada.`)
      closeMaintenanceModal()
      return
    }

    if (activeMaintenanceModal.value === "cancel-order") {
      const order = workOrders.value.find(order => order.id === draft.orderId)
      if (!order || ['finished', 'cancelled'].includes(order.status)) return
      const deleting = draft.deleteMode === true
      if (deleting && !canDeleteWorkOrder(order)) {
        modalActionMessage.value = 'Solo se puede eliminar una OT sin iniciar y sin trabajo ni costos registrados.'
        return
      }
      if (!String(draft.cancelReason || '').trim()) {
        modalActionMessage.value = 'Ingresa el motivo de cancelacion.'
        return
      }
      updateWorkOrder(draft.orderId, {
        audit: [
          ...(order?.audit || []),
          {
            action: deleting ? 'OT eliminada' : 'OT anulada',
            at: new Date().toISOString(),
            detail: draft.cancelReason,
            user: "Usuario actual",
          },
        ],
        cancellationReason: draft.cancelReason,
        cancelledAt: new Date().toISOString(),
        cancelledBy: "Usuario actual",
        status: "cancelled",
        deletedAt: new Date().toISOString(),
      })

      if (order?.maintenancePlanId) {
        const nextStates = { ...maintenancePlanOrderStates.value }
        const previousState = nextStates[order.maintenancePlanId]
        if (typeof previousState === "object" && previousState.completedAt) {
          nextStates[order.maintenancePlanId] = { ...previousState, status: "completed" }
        } else {
          delete nextStates[order.maintenancePlanId]
        }
        maintenancePlanOrderStates.value = nextStates
      }

      selectedOrderStatus.value = "all"
      setMaintenanceFeedback(`Orden ${draft.orderId} ${deleting ? 'eliminada' : 'anulada'}.`)
      maintenanceTypeReturnModal.value = ''
      closeMaintenanceModal()
      return
    }

    if (activeMaintenanceModal.value === "close-order") {
      if (draft.updatePlanCycle && !closingPlanPreview.value) {
        modalActionMessage.value = 'El plan vinculado ya no esta disponible. Revisa la OT antes de cerrar.'
        return
      }
      const order = selectedOrder.value
      const workPerformed = String(draft.workPerformed || "").trim()
      const closedBy = String(draft.closedBy || "").trim()
      const closingReading = String(draft.closingReading || "").trim()
      const preview = closingPlanPreview.value
      const nextDueValue = String(draft.nextDueValue || '').trim()
      if (draft.updatePlanCycle) {
        const valid = preview.source === 'Fecha/Hora'
          ? /^\d{4}-\d{2}-\d{2}$/.test(nextDueValue) && Number.isFinite(Date.parse(nextDueValue)) && nextDueValue > preview.min
          : nextDueValue !== '' && Number.isFinite(Number(nextDueValue)) && Number(nextDueValue) > preview.min
        if (!valid) {
          modalActionMessage.value = 'Indica un proximo vencimiento posterior a la fecha o lectura del cierre.'
          return
        }
      }

      // La lectura la pone el sistema; «sin lectura» es un cierre valido.
      const lecturaLista = draft.lecturaDeCierre && !draft.lecturaDeCierre.cargando && !draft.lecturaDeCierre.error
      if (!workPerformed || !closedBy || !lecturaLista) {
        modalActionMessage.value = !lecturaLista
          ? "Espera la lectura del vehiculo antes de cerrar."
          : "Completa el trabajo realizado y el responsable del cierre."
        return
      }

      updateWorkOrder(draft.orderId, {
        audit: [
          ...(order?.audit || []),
          {
            action: "OT cerrada",
            at: new Date().toISOString(),
            detail: workPerformed,
            user: closedBy,
          },
        ],
        closedAt: new Date().toISOString(),
        closedBy,
        closingReading,
        description: `${workPerformed}. ${draft.observations}`,
        evidence: [...(draft.evidence || [])],
        status: "finished",
        tasks: ["Trabajo realizado", "Costo registrado", "Factura asociada"],
        workPerformed,
      })

      if (order?.maintenancePlanId) {
        const manualPlan = manualMaintenancePlans.value.find(
          (plan) => plan.id === order.maintenancePlanId,
        )
        if (manualPlan) {
          const vehicle = getVehicleById(order.vehicleId)
          const lastReading =
            manualPlan.readingSourceLabel === "Fecha/Hora"
              ? diaDeChile(new Date())
              : closingReading ||
                String(getVehicleCurrentReading(vehicle, manualPlan.readingSourceLabel))
          const renewedPlan = buildMaintenancePlanFromDraft(
            { ...manualPlan, lastReading,
              nextDueDate: draft.updatePlanCycle && manualPlan.readingSourceLabel === 'Fecha/Hora' ? nextDueValue : null,
              nextDueReading: draft.updatePlanCycle && manualPlan.readingSourceLabel !== 'Fecha/Hora' ? Number(nextDueValue) : null },
            manualPlan,
          )
          maintenancePlanOrderStates.value = {
            ...maintenancePlanOrderStates.value,
            [order.maintenancePlanId]: {
              completedAt: new Date().toISOString(),
              lastReading: renewedPlan.lastLabel,
              orderId: order.id,
              proposedPlan: renewedPlan,
              status: "pending-renewal",
            },
          }
        } else {
          const vehicle = getVehicleById(order.vehicleId)
          const basePlan = getVehicleMaintenancePlans(vehicle).find(
            (plan) => plan.id === order.maintenancePlanId,
          )
          const customInterval = !draft.updatePlanCycle ? null : basePlan.readingSourceLabel === 'Fecha/Hora'
            ? Math.round((Date.parse(nextDueValue) - Date.parse(preview.min)) / 86400000)
            : Number(nextDueValue) - parseNumber(closingReading)
          const renewedState = buildRenewedBasePlanState(customInterval == null ? basePlan : { ...basePlan, intervalValue: customInterval }, vehicle, closingReading)
          maintenancePlanOrderStates.value = {
            ...maintenancePlanOrderStates.value,
            [order.maintenancePlanId]: {
              completedAt: renewedState.completedAt,
              lastReading: renewedState.lastLabel,
              orderId: order.id,
              proposedState: renewedState,
              status: "pending-renewal",
            },
          }
        }
      }

      if (draft.updatePlanCycle && order?.maintenancePlanId) {
        const pending = maintenancePlanOrderStates.value[order.maintenancePlanId]
        if (pending?.proposedPlan) {
          manualMaintenancePlans.value = manualMaintenancePlans.value.map(plan =>
            plan.id === order.maintenancePlanId ? pending.proposedPlan : plan)
          const states = { ...maintenancePlanOrderStates.value }
          delete states[order.maintenancePlanId]
          maintenancePlanOrderStates.value = states
        } else if (pending?.proposedState) {
          maintenancePlanOrderStates.value = { ...maintenancePlanOrderStates.value, [order.maintenancePlanId]: pending.proposedState }
        }
      }

      addCostRow({
        date: new Date().toISOString(),
        invoice: draft.invoice,
        labor: draft.laborCost,
        orderId: order?.id,
        other: draft.otherCost,
        parts: draft.partsCost,
        total: draft.totalCost,
        type: "Mantencion preventiva",
        vehicleId: order?.vehicleId,
        workshop: order?.workshop || selectedVehicle.value?.workshop,
      })

      selectedOrderStatus.value = "all"
      activeTab.value = "orders"
      const pendingRenewal = maintenancePlanOrderStates.value[order?.maintenancePlanId]
      closedPlanRenewal.value =
        pendingRenewal?.status === "pending-renewal"
          ? { vehicleId: order.vehicleId, planId: order.maintenancePlanId }
          : null
      setMaintenanceFeedback(
        closedPlanRenewal.value
          ? `${draft.orderId} cerrada. Ejecucion registrada; el siguiente ciclo esta pendiente de renovacion.`
          : draft.updatePlanCycle
            ? `${draft.orderId} cerrada. Proximo vencimiento: ${nextDueValue}.`
            : `${draft.orderId} cerrada correctamente.`,
        closedPlanRenewal.value
          ? { type: "renew", ...closedPlanRenewal.value, label: "Revisar renovacion" }
          : { type: "order", orderId: draft.orderId, label: "Ver OT cerrada" },
      )
      closeMaintenanceModal()
      return
    }

    if (activeMaintenanceModal.value === "cost") {
      const total = parseNumber(draft.labor) + parseNumber(draft.parts) + parseNumber(draft.other)
      addCostRow({ ...draft, total: formatCurrency(total) })
      activeTab.value = "orders"
      setMaintenanceFeedback(`Costo registrado en la orden ${draft.orderId}.`)
      closeMaintenanceModal()
      return
    }

  }

  const confirmMutation = (action, permission) => {
    if (saving.value) return
    const company = routeCompanyId.value
    const vehicleId = modalDraft.value.vehicleId || modalDraft.value.vehicle?.id
    const stateRefs = [manualMaintenancePlans, extraWorkOrders, workOrderOverrides, extraCostRows, maintenancePlanOrderStates, maintenanceTypes, maintenanceTypeReadingSources, maintenanceTypeOrigins]
    const uiRefs = [activeMaintenanceModal, modalDraft, maintenanceTypeReturnModal, activeTab, selectedVehicleId, selectedOrderId, selectedStatus, selectedOrderStatus, maintenanceFeedbackMessage, maintenanceFeedbackAction, fleetPlanFocus, closedPlanRenewal]
    const before = stateRefs.map(item => item.value)
    const beforeUI = uiRefs.map(item => item.value)
    const restore = (refs, values) => refs.forEach((item, index) => { item.value = values[index] })
    action()
    if (!stateRefs.some((item, index) => item.value !== before[index])) return
    const afterUI = uiRefs.map(item => item.value)
    restore(uiRefs, beforeUI)
    saving.value = true
    const fail = error => {
      restore(stateRefs, before)
      restore(uiRefs, beforeUI)
      saving.value = false
      // El motivo que dio la API, cuando lo hay (20-11-2026): «otra persona
      // cambio este plan», «el plan tiene la OT 12 abierta».
      modalActionMessage.value = error?.mensajeParaUsuario
        ? `No se guardaron los cambios: ${error.mensajeParaUsuario} Tu borrador se conserva.`
        : error?.message?.includes('otra ventana')
        ? 'No se guardaron los cambios: conflicto con otra ventana. Tu borrador se conserva.'
        : 'No se pudieron guardar los cambios. Tu borrador se conserva; vuelve a intentarlo.'
      maintenanceFeedbackMessage.value = modalActionMessage.value
    }
    const success = () => {
      restore(uiRefs, afterUI)
      saving.value = false
    }
    try {
      const pending = statePersistence.commitNow(() => company === routeCompanyId.value && permission() &&
        (!vehicleId || maintenanceItems.value.some(vehicle => String(vehicle.id) === String(vehicleId))))
      if (pending?.then) return pending.then(success, fail)
      success()
    } catch (error) { fail(error) }
  }
  const submitMaintenanceModal = () => {
    if (!permitModal(activeMaintenanceModal.value)) return
    const planAction = ['maintenance', 'maintenance-type', 'delete-maintenance', 'renew-maintenance'].includes(activeMaintenanceModal.value)
    const requiresOrders = activeMaintenanceModal.value === 'delete-maintenance' && modalDraft.value.linkedOrders?.length
    return confirmMutation(executeMaintenanceModal, () => (planAction ? canEditPlans.value : canEditOrders.value) && (!requiresOrders || canEditOrders.value))
  }
  // «CREAR COPIA PARA MI EMPRESA» (20-11-2026): la crea la API y la pantalla
  // toma la lista nueva, donde la copia reemplaza al tipo de fabrica.
  const copyMaintenanceType = async (typeName) => {
    if (!canEditPlans.value) return denyEdit()
    if (saving.value) return
    saving.value = true
    try {
      applyServerState(await copiarTipoParaLaEmpresa(typeName))
      modalActionMessage.value = `Se creó una copia de ${typeName} para tu empresa: ya la puedes editar.`
    } catch (error) {
      modalActionMessage.value = `No se creó la copia: ${error?.message || "intenta de nuevo."}`
    } finally {
      saving.value = false
    }
  }
  const updateMaintenanceType = payload => confirmMutation(() => executeUpdateMaintenanceType(payload), () => canEditPlans.value)
  const deleteMaintenanceType = name => confirmMutation(() => executeDeleteMaintenanceType(name), () => canEditPlans.value)
  const createWorkOrderFromMaintenancePlan = plan => confirmMutation(() => executeCreateWorkOrderFromMaintenancePlan(plan), () => canEditOrders.value)

  const getSummaryMetricCardClass = (metric) => {
    return getMaintenanceSummaryMetricCardClass(metric, selectedStatus.value)
  }

  const getOrderSummaryMetricClass = (metric) => {
    return getWorkOrderSummaryMetricClass(metric, selectedOrderStatus.value)
  }

  const selectWorkOrder = (orderId) => {
    selectedOrderId.value = orderId

    const order = workOrders.value.find((currentOrder) => currentOrder.id === orderId)

    if (order?.vehicleId) {
      selectedVehicleId.value = order.vehicleId
    }
  }

  const openWorkOrderActionModal = (orderId, modalType, requestedStatus = "", returnTo = "") => {
    if (!workOrders.value.some(order => order.id === orderId)) return
    if (!permitModal(modalType)) return
    selectWorkOrder(orderId)
    if (modalType === 'delete-order') {
      if (!canDeleteWorkOrder(selectedOrder.value)) return
      openMaintenanceModal('cancel-order', returnTo)
      modalDraft.value.deleteMode = true
      return
    }
    if (modalType === 'reset-order') {
      const order = selectedOrder.value
      if (!order || !['in-progress', 'waiting'].includes(order.status)) return
      return confirmMutation(() => {
      updateWorkOrder(order.id, {
        status: 'scheduled',
        startedAt: '',
        openingReading: '',
        waitingReason: '',
        audit: [...(order.audit || []), {
          action: 'Inicio deshecho',
          at: new Date().toISOString(),
          user: order.owner,
          detail: 'La orden vuelve a programada sin eliminar sus datos ni costos.',
        }],
      })
      if (activeMaintenanceModal.value === 'order-detail') openMaintenanceModal('order-detail')
      setMaintenanceFeedback(`Inicio de ${order.id} deshecho. Puedes iniciarla nuevamente.`)
      }, () => canEditOrders.value)
    }
    const directStart = modalType === 'assign-order' && requestedStatus === 'in-progress'
    if (directStart && !['scheduled', 'waiting'].includes(selectedOrder.value?.status)) return
    openMaintenanceModal(modalType, returnTo)
    if (modalType === "assign-order" && requestedStatus) {
      modalDraft.value.status = requestedStatus
      modalDraft.value.transitionLabel = requestedStatus === "waiting"
        ? "Poner en espera"
        : selectedOrder.value?.status === "waiting" ? "Reanudar trabajo" : "Iniciar trabajo"
    }
    if (directStart) submitMaintenanceModal()
  }

  const openWorkOrderCostModal = (orderId, returnTo = "") => {
    selectWorkOrder(orderId)
    openMaintenanceModal("cost", returnTo)
  }

  const openCreateWorkOrder = (vehicleId, maintenancePlanId = "", maintenancePlanName = "") => {
    if (!canEditOrders.value) return denyEdit()
    const existingOrder = maintenancePlanId
      ? findOpenOrderForMaintenancePlan(vehicleId, maintenancePlanId)
      : null
    if (existingOrder) {
      openWorkOrderActionModal(existingOrder.id, "order-detail")
      return
    }
    const requestedVehicle = vehicleId
      ? maintenanceItems.value.find((vehicle) => String(vehicle.id) === String(vehicleId))
      : null
    const currentVehicle =
      selectedVehicle.value && getVehicleMaintenancePlans(selectedVehicle.value).length > 0
        ? selectedVehicle.value
        : null
    const fallbackVehicle = maintenanceItems.value.find(
      (vehicle) => getVehicleMaintenancePlans(vehicle).length > 0,
    )
    selectedVehicleId.value =
      requestedVehicle?.id || currentVehicle?.id || fallbackVehicle?.id || ""
    openMaintenanceModal("create-order")

    // The row that launches the action is always the active asset in the form.
    modalDraft.value.vehicleId = selectedVehicleId.value

    if (maintenancePlanId || maintenancePlanName) {
      const vehiclePlans = getVehicleMaintenancePlans(requestedVehicle || selectedVehicle.value)
      const planById = vehiclePlans.find((plan) => String(plan.id) === String(maintenancePlanId))
      const selectedPlan =
        planById &&
        (!maintenancePlanName ||
          normalizeText(planById.name || planById.type) === normalizeText(maintenancePlanName))
          ? planById
          : vehiclePlans.find(
              (plan) =>
                normalizeText(plan.name || plan.type) === normalizeText(maintenancePlanName),
            )
      if (selectedPlan) {
        if (!['due', 'overdue'].includes(selectedPlan.status)) {
          closeMaintenanceModal()
          setMaintenanceFeedback('Solo se pueden crear OT para mantenciones proximas o vencidas.')
          return
        }
        workOrderCreationContext.value = { vehicleId: selectedVehicleId.value, planId: selectedPlan.id }
        modalDraft.value = {
          ...modalDraft.value,
          description: `OT creada para ejecutar ${selectedPlan.name}. ${selectedPlan.summaryLabel}.`,
          intervalLabel: selectedPlan.intervalLabel,
          job: selectedPlan.name,
          maintenancePlanId: selectedPlan.id,
          readingSourceLabel: selectedPlan.readingSourceLabel,
          type: selectedPlan.type,
        }
      }
    }
  }

  const openWorkOrderVehicleMaintenancePlans = (orderId) => {
    selectWorkOrder(orderId)

    const order = workOrders.value.find((currentOrder) => currentOrder.id === orderId)

    if (!order?.vehicleId) return

    openVehicleMaintenancePlans(order.vehicleId)
  }

  const openVehicleMaintenancePlans = (vehicleId, planId = "") => {
    const vehicle = maintenanceItems.value.find((item) => String(item.id) === String(vehicleId))

    if (!vehicle) {
      setMaintenanceFeedback("No fue posible encontrar el vehiculo seleccionado.")
      return
    }

    if (planId && !getVehicleMaintenancePlans(vehicle).some((plan) => String(plan.id) === String(planId))) {
      setMaintenanceFeedback("No fue posible encontrar el plan seleccionado para este vehiculo.")
      return
    }

    selectedVehicleId.value = vehicle.id
    modalActionMessage.value = ""
    maintenanceTypeReturnModal.value = ""
    modalDraft.value = {}
    activeMaintenanceModal.value = ""
    activeTab.value = 'overview'
    fleetPlanFocus.value = { vehicleId: vehicle.id }
    if (planId) {
      const plan = getVehicleMaintenancePlans(vehicle).find((item) => String(item.id) === String(planId))
      openEditMaintenancePlan(plan)
    }
  }

  // User-requested fixture: development only, once per company, never reset on renewal.
  const exampleKey = `pending-renewal-v1-${routeCompanyId.value}`
  if (import.meta.env?.DEV && allowDemo && canEditPlans.value && canEditOrders.value && !seededExamples.value[exampleKey]) {
    const vehicle = maintenanceItems.value.find(item => !getVehicleMaintenancePlans(item).length)
    if (vehicle) {
      const example = createPendingRenewalExample({ vehicle, today: maintenanceDay(), buildPlan: buildMaintenancePlanFromDraft })
      manualMaintenancePlans.value = [...manualMaintenancePlans.value, example.plan]
      extraWorkOrders.value = [...extraWorkOrders.value, example.order]
      maintenancePlanOrderStates.value = { ...maintenancePlanOrderStates.value, [example.plan.id]: example.pending }
      seededExamples.value = { ...seededExamples.value, [exampleKey]: true }
      statePersistence.schedule()
    }
  }

  useMaintenanceRouteTarget({
    activeTab,
    maintenanceItems,
    openMaintenanceModal,
    route,
    selectedVehicleId,
  })

  const openVehicleCosts = (vehicleId) => {
    selectedVehicleId.value = vehicleId
    activeTab.value = "costs"
  }

  return {
    copyMaintenanceType,
    saving,
    closingPlanPreview,
    canEditPlans,
    canEditOrders,
    activeTab,
    activeCompanyLabel,
    activeMaintenanceModal,
    applyMetricFilter,
    applyOrderMetricFilter,
    clearFilters,
    clearOrderFilters,
    closeMaintenanceModal,
    cleanupMaintenanceEvidence,
    createWorkOrderFromMaintenancePlan,
    deleteMaintenanceType,
    displayCostRows: activeCostRows,
    editBeforeRenewal,
    filteredMaintenanceItems,
    filteredWorkOrders,
    getMaintenancePlanDetails,
    getVehicleMaintenancePlans,
    getMaintenancePlanPillClass,
    getMaintenancePlanStatusClass,
    getMaintenancePlanStatusMessage,
    getOrderStatusClass,
    getOrderStatusIcon,
    getOrderStatusIconClass,
    getOrderStatusLabel,
    getOrderSummaryMetricClass,
    getPriorityClass,
    getStatusClass,
    getStatusIconClass,
    getStatusLabel,
    getStatusTextClass,
    getSummaryMetricCardClass,
    getSummaryMetricIcon,
    getTaskStatusClass,
    hasHourMeterData,
    isBaseMaintenancePlan,
    isMaintenanceTemplateUsed,
    getMaintenanceReadingAtDate,
    maintenanceFeedbackMessage,
    legacyOrderReviewRows,
    maintenanceFeedbackAction,
    closedPlanRenewal,
    maintenanceItems,
    maintenanceReadingSources,
    maintenanceSummaryMetrics,
    maintenanceTypeCriterionOptions,
    maintenanceTypes,
    maintenanceTypeOrigins,
    maintenanceTypeReadingSources,
    modalActionMessage,
    modalDescription,
    modalDraft,
    modalKicker,
    modalPrimaryAction,
    modalTitle,
    modalVehicleMaintenancePlans,
    openDeleteMaintenancePlan,
    openCreateWorkOrder,
    workOrderCreationContext,
    openEditMaintenancePlan,
    openMaintenanceModal,
    openRenewMaintenance,
    openWorkOrderCostModal,
    openVehicleCosts,
    openVehicleMaintenancePlans,
    fleetPlanFocus,
    openWorkOrderActionModal,
    openWorkOrderVehicleMaintenancePlans,
    orderPriorityOptions,
    orderSearchTerm,
    orderStatusFilters,
    orderSummaryMetrics,
    overviewMaintenanceItems,
    searchTerm,
    selectWorkOrder,
    selectedOrder,
    selectedOrderDetails,
    selectedOrderPriority,
    selectedOrderStatus,
    selectedOrderTaskRows,
    selectedOrderVehicle,
    selectedOrderWorkshop,
    selectedStatus,
    selectedType,
    selectedVehicle,
    selectedVehicleMaintenancePlans,
    selectedWorkshop,
    statusFilters,
    submitMaintenanceModal,
    updateMaintenanceType,
    syncMaintenanceTypeDraft,
    syncMaintenanceVehicleDraft,
    syncOrderMaintenancePlanDraft,
    syncOrderVehicleDraft,
    tabs,
    visibleWorkOrders,
    workOrders,
    workOrderWorkshopOptions,
    workshopOptions,
  }
}
