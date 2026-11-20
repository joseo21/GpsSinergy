import test from 'node:test'
import assert from 'node:assert/strict'
import { getMaintenanceTypeSelection } from './maintenanceTypeSelection.js'

test('configured types are grouped separately with their actual plans', () => {
  const plan = { id: 'p', name: 'Bateria anual', type: 'Bateria' }
  const result = getMaintenanceTypeSelection(['Aceite', 'Bateria'], [plan])
  assert.deepEqual(result.available, ['Aceite'])
  assert.deepEqual(result.configured, [plan])
})

test('search ignores accents and case and finds custom configured names', () => {
  const plan = { id: 'p', name: 'Revision anual', type: 'Revision' }
  assert.deepEqual(getMaintenanceTypeSelection(['Revisión', 'Aceite'], [plan], 'ANUAL').configured, [plan])
  assert.deepEqual(getMaintenanceTypeSelection(['Revisión', 'Aceite'], [], 'revision').available, ['Revisión'])
  assert.deepEqual(getMaintenanceTypeSelection(['Revisión', 'Aceite'], [plan], 'revision').available, [])
  assert.deepEqual(getMaintenanceTypeSelection(['Aceite'], [], 'inexistente'), { available: [], configured: [] })
})
