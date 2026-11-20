import test from 'node:test'
import assert from 'node:assert/strict'
import { resolveAnalysisRange } from './maintenanceAnalysisRange.js'

const now = new Date('2026-11-16T15:00:00-03:00')
test('presets select calendar boundaries and complete previous periods', () => {
  const previous = resolveAnalysisRange('previous-month', '', '', now)
  assert.equal(previous.start.getMonth(), 9)
  assert.equal(previous.end.getMonth(), 9)
  assert.equal(previous.end.getDate(), 31)
  assert.equal(resolveAnalysisRange('3', '', '', now).start.getMonth(), 8)
  assert.equal(resolveAnalysisRange('year', '', '', now).start.getMonth(), 0)
  const previousYear = resolveAnalysisRange('previous-year', '', '', now)
  assert.equal(previousYear.start.getFullYear(), 2025)
  assert.equal(previousYear.end.getMonth(), 11)
})
test('custom dates reject missing, inverted and future ranges', () => {
  for (const [from, to] of [['', ''], ['2026-11-10', '2026-11-01'], ['2026-11-01', '2026-12-01']]) {
    assert.ok(resolveAnalysisRange('custom', from, to, now).error)
  }
  const range = resolveAnalysisRange('custom', '2026-10-02', '2026-10-05', now)
  assert.equal(range.error, '')
  assert.equal(range.start.getDate(), 2)
  assert.equal(range.end.getDate(), 5)
  assert.equal(range.end.getHours(), 23)
})
