import { computed } from 'vue'

export const samePlanValues = (left, right) => {
  if (!left || !right) return left === right
  const keys = Object.keys(left)
  return keys.length === Object.keys(right).length && keys.every(key => Object.is(left[key], right[key]))
}

// Weak keys let discarded fleet snapshots and their derived plans be collected.
export function createMaintenancePlanCache(build) {
  const entries = new WeakMap()
  return vehicle => {
    if (!vehicle) return []
    let entry = entries.get(vehicle)
    if (!entry) {
      entry = computed(previous => {
        const plans = build(vehicle)
        return previous && previous.length === plans.length &&
          plans.every((plan, index) => samePlanValues(plan, previous[index])) ? previous : plans
      })
      entries.set(vehicle, entry)
    }
    return entry.value
  }
}
