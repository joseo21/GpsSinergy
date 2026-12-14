import test from 'node:test'
import assert from 'node:assert/strict'
import { effectScope, ref, reactive } from 'vue'
import { useMaintenanceModule } from './useMaintenanceModule.js'
import { createMaintenanceStateStorage } from '../../services/maintenance/maintenanceStateStorage.js'
import { createMaintenanceTestFixture } from './maintenanceTestFixture.js'
import { createPendingRenewalExample } from '../../fixtures/maintenancePendingRenewalExample.js'

const assets = () => ref([
  { id: 'a', companyId: 'c', patente: 'AAAA11', odometro: '1000' },
  { id: 'b', companyId: 'other', patente: 'BBBB22', odometro: '1000' },
])
const create = (options = {}) => useMaintenanceModule({
  assets: assets(), companies: ref([]), route: { params: { empresaId: 'c' }, query: {} },
  canAccessFunction: () => true, ...options,
})
const draftPlan = module => {
  module.openMaintenanceModal('maintenance')
  Object.assign(module.modalDraft.value, {
    vehicleId: 'a', name: 'Plan A', type: 'Plan A', readingSourceLabel: 'Odometro',
    lastReading: '0', intervalValue: '500', alertValue: '100',
  })
}

test('closing an OT can confirm the next plan cycle in the same save', () => {
  const scope = effectScope()
  try {
    const module = scope.run(() => create())
    const { plan, order } = createMaintenanceTestFixture(module)
    module.openWorkOrderActionModal(order.id, 'close-order')
    assert.equal(module.modalDraft.value.updatePlanCycle, true)
    Object.assign(module.modalDraft.value, { workPerformed: 'Cambio realizado', closedBy: 'Tecnico', closingReading: '1200', lecturaDeCierre: { cargando: false, valor: 1200, fuente: 'equipo', medida: 'odometro' }, updatePlanCycle: true, nextDueValue: '7000' })
    assert.match(module.closingPlanPreview.value.nextLabel, /2[.,]?200/)
    module.modalDraft.value.closingReading = '1500'
    assert.match(module.closingPlanPreview.value.nextLabel, /2[.,]?500/)
    module.submitMaintenanceModal()
    assert.equal(module.workOrders.value.find(item => item.id === order.id).status, 'finished')
    const updated = module.getVehicleMaintenancePlans(module.maintenanceItems.value[0]).find(item => item.id === plan.id)
    assert.match(updated.nextLabel, /7[.,]?000/)
    assert.equal(String(updated.intervalValue), '1000')
    assert.notEqual(updated.orderState, 'pending-renewal')
    assert.equal(module.maintenanceFeedbackAction.value.type, 'order')
  } finally { scope.stop() }
})

test('closing a date plan accepts next year instead of repeating its twenty-day interval', () => {
  const scope = effectScope()
  try {
    const module = scope.run(() => create())
    draftPlan(module)
    Object.assign(module.modalDraft.value, { readingSourceLabel: 'Fecha/Hora', lastReading: '2020-01-01', intervalValue: '20' })
    module.submitMaintenanceModal()
    const vehicle = module.maintenanceItems.value.find(item => item.id === 'a')
    const plan = module.getVehicleMaintenancePlans(vehicle).find(item => item.name === 'Plan A')
    module.openCreateWorkOrder('a', plan.id, plan.name)
    Object.assign(module.modalDraft.value, { owner: 'Tecnico de prueba', workshop: 'Taller de prueba' })
    module.submitMaintenanceModal()
    const order = module.workOrders.value.find(item => item.maintenancePlanId === plan.id)
    module.openWorkOrderActionModal(order.id, 'close-order')
    Object.assign(module.modalDraft.value, { workPerformed: 'Realizado', closedBy: 'Tecnico', closingReading: '1200', lecturaDeCierre: { cargando: false, valor: 1200, fuente: 'equipo', medida: 'odometro' } })
    module.submitMaintenanceModal()
    assert.equal(module.activeMaintenanceModal.value, 'close-order')
    const target = `${new Date().getUTCFullYear() + 1}-12-15`
    module.modalDraft.value.nextDueValue = target
    module.submitMaintenanceModal()
    assert.equal(module.workOrders.value.find(item => item.id === order.id).status, 'finished')
    const updated = module.getVehicleMaintenancePlans(module.maintenanceItems.value.find(item => item.id === 'a')).find(item => item.id === plan.id)
    assert.equal(updated.nextDueDate, target)
    assert.equal(String(updated.intervalValue), '20')
    assert.match(updated.nextLabel, /15/)
  } finally { scope.stop() }
})

test('order editors can set the next due value at closure without editing the rest of the plan', () => {
  const scope = effectScope()
  const allowed = ref(true)
  try {
    const module = scope.run(() => create({ canAccessFunction: name => name !== 'maintenance-plans' || allowed.value }))
    const { order } = createMaintenanceTestFixture(module)
    module.openWorkOrderActionModal(order.id, 'close-order')
    Object.assign(module.modalDraft.value, { workPerformed: 'Cambio realizado', closedBy: 'Tecnico', closingReading: '1200', lecturaDeCierre: { cargando: false, valor: 1200, fuente: 'equipo', medida: 'odometro' }, updatePlanCycle: true, nextDueValue: '7000' })
    allowed.value = false
    module.submitMaintenanceModal()
    assert.equal(module.workOrders.value.find(item => item.id === order.id).status, 'finished')
    const plan = module.getVehicleMaintenancePlans(module.maintenanceItems.value.find(item => item.id === 'a'))[0]
    assert.equal(plan.nextDueReading, 7000)
    assert.equal(String(plan.intervalValue), '1000')
    module.openEditMaintenancePlan(plan)
    assert.equal(module.activeMaintenanceModal.value, '')
  } finally { scope.stop() }
})

test('revoking order edit permission still prevents closure and next due changes', () => {
  const scope = effectScope()
  const allowed = ref(true)
  try {
    const module = scope.run(() => create({ canAccessFunction: name => name !== 'maintenance-orders' || allowed.value }))
    const { order, plan } = createMaintenanceTestFixture(module)
    module.openWorkOrderActionModal(order.id, 'close-order')
    Object.assign(module.modalDraft.value, { workPerformed: 'Realizado', closedBy: 'Tecnico', closingReading: '1200', lecturaDeCierre: { cargando: false, valor: 1200, fuente: 'equipo', medida: 'odometro' }, nextDueValue: '7000' })
    allowed.value = false
    module.submitMaintenanceModal()
    assert.notEqual(module.workOrders.value.find(item => item.id === order.id).status, 'finished')
    const unchanged = module.getVehicleMaintenancePlans(module.maintenanceItems.value.find(item => item.id === 'a')).find(item => item.id === plan.id)
    assert.notEqual(unchanged.nextDueReading, 7000)
  } finally { scope.stop() }
})

test('defining the next due later is an explicit exception even without plan edit permission', () => {
  const scope = effectScope()
  const plansAllowed = ref(true)
  try {
    const module = scope.run(() => create({ canAccessFunction: name => name !== 'maintenance-plans' || plansAllowed.value }))
    const { order } = createMaintenanceTestFixture(module)
    plansAllowed.value = false
    module.openWorkOrderActionModal(order.id, 'close-order')
    assert.equal(module.modalDraft.value.updatePlanCycle, true)
    Object.assign(module.modalDraft.value, { workPerformed: 'Realizado', closedBy: 'Tecnico', closingReading: '1200', lecturaDeCierre: { cargando: false, valor: 1200, fuente: 'equipo', medida: 'odometro' }, updatePlanCycle: false })
    module.submitMaintenanceModal()
    assert.equal(module.workOrders.value.find(item => item.id === order.id).status, 'finished')
    assert.equal(module.maintenanceFeedbackAction.value.type, 'renew')
  } finally { scope.stop() }
})

test('pending-renewal demo has a closed OT and can be renewed without duplicating the OT', { skip: "su estado en localStorage se reemplazo por la API (20-11-2026, etapa 1); vuelve en la etapa 3, sembrando por la API" }, () => {
  const previous = globalThis.localStorage
  const example = createPendingRenewalExample({
    vehicle: { id: 'a', companyId: 'c', plate: 'AAAA11', odometerLabel: '1000 km' },
    today: '2026-11-17',
    buildPlan: (draft, previous) => ({ ...draft, id: previous.id, companyId: 'c', plate: 'AAAA11', source: 'manual' }),
  })
  const data = new Map([['maintenance-module-state-v1', JSON.stringify({
    manualMaintenancePlans: [example.plan], extraWorkOrders: [example.order],
    maintenancePlanOrderStates: { [example.plan.id]: example.pending },
  })]])
  globalThis.localStorage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) }
  const scope = effectScope()
  try {
    const module = scope.run(() => create())
    const vehicle = module.maintenanceItems.value.find(item => item.id === 'a')
    assert.equal(module.getVehicleMaintenancePlans(vehicle)[0].orderState, 'pending-renewal')
    assert.equal(module.workOrders.value[0].status, 'finished')
    module.openRenewMaintenance('a', example.plan.id)
    module.submitMaintenanceModal()
    assert.notEqual(module.getVehicleMaintenancePlans(module.maintenanceItems.value.find(item => item.id === 'a'))[0].orderState, 'pending-renewal')
    assert.equal(module.workOrders.value.length, 1)
    assert.equal(module.workOrders.value[0].status, 'finished')
  } finally { scope.stop(); if (previous === undefined) delete globalThis.localStorage; else globalThis.localStorage = previous }
})

test('OT, costs and selection stay within company and authorized assets', { skip: "su estado en localStorage se reemplazo por la API (20-11-2026, etapa 1); vuelve en la etapa 3, sembrando por la API" }, () => {
  const previous = globalThis.localStorage
  const data = new Map([['maintenance-module-state-v1', JSON.stringify({
    extraWorkOrders: [
      { id: 'A', vehicleId: 'a', companyId: 'c', status: 'scheduled' },
      { id: 'B', vehicleId: 'b', companyId: 'other', status: 'scheduled' },
      { id: 'C', vehicleId: 'hidden', companyId: 'c', status: 'scheduled' },
    ],
    extraCostRows: [{ id: 'ca', orderId: 'A', vehicleId: 'a', total: 100 }, { id: 'cb', orderId: 'B', total: 200 }],
  })]])
  globalThis.localStorage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) }
  const scope = effectScope()
  try {
    const module = scope.run(() => create())
    assert.deepEqual(module.workOrders.value.map(order => order.id), ['A'])
    assert.deepEqual(module.displayCostRows.value.map(cost => cost.id), ['ca'])
    module.openWorkOrderActionModal('B', 'assign-order', 'in-progress')
    assert.equal(module.activeMaintenanceModal.value, '')
    module.openMaintenanceModal('cost')
    Object.assign(module.modalDraft.value, { orderId: 'B', labor: 999 })
    module.submitMaintenanceModal()
    assert.deepEqual(module.displayCostRows.value.map(cost => cost.id), ['ca'])
    const stored = createMaintenanceStateStorage({ storage: globalThis.localStorage, key: 'maintenance-module-state-v1' }).read()
    assert.equal(stored.extraWorkOrders.find(order => order.id === 'B').status, 'scheduled')
  } finally { scope.stop(); if (previous === undefined) delete globalThis.localStorage; else globalThis.localStorage = previous }
})

test('default access is read-only and revoked plan/order permissions block mutations', () => {
  const scope = effectScope()
  try {
    const readOnly = scope.run(() => useMaintenanceModule({ assets: assets(), companies: ref([]), route: { params: { empresaId: 'c' }, query: {} } }))
    readOnly.openMaintenanceModal('maintenance')
    assert.equal(readOnly.activeMaintenanceModal.value, '')
    readOnly.activeMaintenanceModal.value = 'maintenance'
    Object.assign(readOnly.modalDraft.value, { vehicleId: 'a', name: 'Bypass' })
    readOnly.submitMaintenanceModal()
    assert.equal(readOnly.getVehicleMaintenancePlans(readOnly.maintenanceItems.value[0]).length, 0)

    const permitted = ref(true)
    const module = scope.run(() => create({ canAccessFunction: () => permitted.value }))
    draftPlan(module)
    permitted.value = false
    module.submitMaintenanceModal()
    assert.equal(module.getVehicleMaintenancePlans(module.maintenanceItems.value[0]).length, 0)
    permitted.value = true
    const { plan, order } = createMaintenanceTestFixture(module)
    permitted.value = false
    module.openDeleteMaintenancePlan(plan)
    module.openWorkOrderActionModal(order.id, 'assign-order', 'in-progress')
    module.openCreateWorkOrder('a', plan.id, plan.name)
    assert.equal(module.workOrders.value[0].status, 'scheduled')
  } finally { scope.stop() }
})

test('failed storage rolls back the plan, preserves its editor and retries on explicit confirmation', { skip: "su estado en localStorage se reemplazo por la API (20-11-2026, etapa 1); vuelve en la etapa 3, sembrando por la API" }, () => {
  const previous = globalThis.localStorage
  const data = new Map()
  let fail = true
  globalThis.localStorage = { getItem: key => data.get(key) ?? null,
    setItem: (key, value) => { if (fail) throw Error('Quota'); data.set(key, value) },
    removeItem: key => data.delete(key) }
  const scope = effectScope()
  try {
    const module = scope.run(() => create())
    draftPlan(module)
    module.submitMaintenanceModal()
    assert.equal(module.activeMaintenanceModal.value, 'maintenance')
    assert.equal(module.modalDraft.value.name, 'Plan A')
    assert.equal(module.getVehicleMaintenancePlans(module.maintenanceItems.value[0]).length, 0)
    assert.match(module.modalActionMessage.value, /borrador se conserva/)
    assert.equal(data.size, 0)
    fail = false
    module.submitMaintenanceModal()
    assert.equal(module.activeMaintenanceModal.value, '')
    assert.equal(module.getVehicleMaintenancePlans(module.maintenanceItems.value[0]).length, 1)
    const stored = createMaintenanceStateStorage({ storage: globalThis.localStorage, key: 'maintenance-module-state-v1' }).read()
    assert.equal(stored.manualMaintenancePlans.length, 1)
  } finally { scope.stop(); if (previous === undefined) delete globalThis.localStorage; else globalThis.localStorage = previous }
})

test('vehicle state uses its worst plan regardless of insertion order', () => {
  const scope = effectScope()
  try {
    const module = scope.run(() => create())
    draftPlan(module)
    module.submitMaintenanceModal()
    draftPlan(module)
    Object.assign(module.modalDraft.value, { name: 'Vigente', type: 'Vigente', lastReading: '1000', intervalValue: '10000' })
    module.submitMaintenanceModal()
    assert.equal(module.maintenanceItems.value[0].status, 'overdue')
    assert.equal(module.maintenanceSummaryMetrics.value.find(metric => metric.key === 'overdue').value, 1)
    assert.equal(module.maintenanceSummaryMetrics.value.find(metric => metric.key === 'current').value, 0)
  } finally { scope.stop() }
})

test('a draft opened in another company cannot modify its orders after navigation', () => {
  const scope = effectScope()
  try {
    const route = reactive({ params: { empresaId: 'c' }, query: {} })
    const module = scope.run(() => create({ route }))
    const { order } = createMaintenanceTestFixture(module)
    module.openWorkOrderActionModal(order.id, 'assign-order')
    route.params.empresaId = 'other'
    module.submitMaintenanceModal()
    assert.equal(module.workOrders.value.length, 0)
    route.params.empresaId = 'c'
    assert.equal(module.workOrders.value[0].status, 'scheduled')
  } finally { scope.stop() }
})
