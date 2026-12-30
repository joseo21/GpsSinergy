import assert from "node:assert/strict"
import { test } from "node:test"
import { ref } from "vue"

import { entraEnMantenciones, useMaintenanceCompanyScope } from "./useMaintenanceCompanyScope.js"

test("la regla de la lista: los que nunca reportaron no entran, salvo con plan u OT", () => {
  assert.equal(entraEnMantenciones({ id: "asset-1", estado: "offline" }), true)
  assert.equal(entraEnMantenciones({ id: "asset-2", estado: "nunca" }), false)
  assert.equal(entraEnMantenciones({ id: "asset-2", estado: "nunca" }, new Set(["asset-2"])), true)
})

test("el alcance de la empresa los conserva a todos: el selector los ofrece al final (30-12-2026)", () => {
  const assets = ref([
    { id: "asset-1", companyId: "company-001", estado: "moving" },
    { id: "asset-2", companyId: "company-001", estado: "nunca" },
    { id: "asset-4", companyId: "company-002", estado: "offline" },
  ])
  const { scopedAssets } = useMaintenanceCompanyScope({ assets, companies: ref([]), route: { params: { empresaId: "company-001" } } })
  assert.deepEqual(scopedAssets.value.map((a) => a.id), ["asset-1", "asset-2"])
})
