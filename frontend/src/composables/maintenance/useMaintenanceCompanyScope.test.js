import assert from "node:assert/strict"
import { test } from "node:test"
import { computed, ref } from "vue"

import { entraEnMantenciones, useMaintenanceCompanyScope } from "./useMaintenanceCompanyScope.js"

test("los que nunca reportaron no entran en Mantenciones, salvo con plan u OT (29-12-2026)", () => {
  assert.equal(entraEnMantenciones({ id: "asset-1", estado: "offline" }), true)
  assert.equal(entraEnMantenciones({ id: "asset-2", estado: "nunca" }), false)
  assert.equal(entraEnMantenciones({ id: "asset-2", estado: "nunca" }, new Set(["asset-2"])), true)

  const assets = ref([
    { id: "asset-1", companyId: "company-001", estado: "moving" },
    { id: "asset-2", companyId: "company-001", estado: "nunca" },
    { id: "asset-3", companyId: "company-001", estado: "nunca" },
    { id: "asset-4", companyId: "company-002", estado: "offline" },
  ])
  const { scopedAssets } = useMaintenanceCompanyScope({
    assets,
    companies: ref([]),
    route: { params: { empresaId: "company-001" } },
    conRegistros: computed(() => new Set(["asset-3"])),
  })
  assert.deepEqual(scopedAssets.value.map((a) => a.id), ["asset-1", "asset-3"])
})
