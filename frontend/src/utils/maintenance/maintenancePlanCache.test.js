import test from 'node:test'
import assert from 'node:assert/strict'
import { computed, reactive, ref } from 'vue'
import { createMaintenancePlanCache, samePlanValues } from './maintenancePlanCache.js'

test('repeated fleet reads calculate once per vehicle and isolate reading updates', () => {
  let builds = 0
  const vehicles = Array.from({ length: 100 }, (_, id) => reactive({ id, reading: 1000 }))
  const getPlans = createMaintenancePlanCache(vehicle => {
    builds++
    return [{ id: vehicle.id, reading: vehicle.reading }]
  })
  for (let pass = 0; pass < 10; pass++) vehicles.forEach(getPlans)
  assert.equal(builds, 100)
  const unchanged = getPlans(vehicles[1])
  vehicles[0].reading = 2000
  assert.equal(getPlans(vehicles[0])[0].reading, 2000)
  assert.equal(getPlans(vehicles[1]), unchanged)
  assert.equal(builds, 101)
})

test('unchanged derived date state does not rebuild downstream plans', () => {
  const minute = ref(0)
  const dateState = computed(previous => {
    const next = { days: Math.floor(minute.value / 1440) }
    return samePlanValues(previous, next) ? previous : next
  })
  let builds = 0
  const getPlans = createMaintenancePlanCache(() => {
    builds++
    return [{ id: 'date', ...dateState.value }]
  })
  const vehicle = {}
  const first = getPlans(vehicle)
  minute.value = 1
  assert.equal(getPlans(vehicle), first)
  assert.equal(builds, 1)
  minute.value = 1440
  assert.equal(getPlans(vehicle)[0].days, 1)
  assert.equal(builds, 2)
})

test('plan edits, additions, removals and order states invalidate the cache', () => {
  const plans = reactive([{ id: 'p', status: 'due' }])
  const getPlans = createMaintenancePlanCache(() => plans.map(plan => ({ ...plan })))
  const vehicle = {}
  getPlans(vehicle)
  plans[0].status = 'renewal-pending'
  assert.equal(getPlans(vehicle)[0].status, 'renewal-pending')
  plans.push({ id: 'q', status: 'current' })
  assert.equal(getPlans(vehicle).length, 2)
  plans.splice(0, 1)
  assert.equal(getPlans(vehicle)[0].id, 'q')
})
