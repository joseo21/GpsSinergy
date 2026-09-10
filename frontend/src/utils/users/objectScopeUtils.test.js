import assert from "node:assert/strict"
import test from "node:test"

import {
  OBJECT_SCOPE_TYPES,
  buildObjectScopePayload,
  describeObjectScope,
  filterByObjectScope,
  getObjectScope,
  normalizeObjectScope,
  setObjectScopeType,
  toggleObjectScopeItem,
} from "./objectScopeUtils.js"

const geocercas = [
  { id: "4", name: "Geocerca 1" },
  { id: "7", name: "Ruta 2" },
  { id: "8", name: "Ruta 3" },
]

test("an unknown scope reads as todos, never as a restriction", () => {
  // Lo importante: un valor raro no puede sacarle el acceso a nadie.
  assert.deepEqual(normalizeObjectScope({ type: "lo-que-sea" }), { type: "todos", itemIds: [] })
  assert.deepEqual(normalizeObjectScope(undefined), { type: "todos", itemIds: [] })
  assert.deepEqual(normalizeObjectScope({}), { type: "todos", itemIds: [] })
})

test("item ids are normalized: no duplicates, no blanks, always text", () => {
  const scope = normalizeObjectScope({ type: "seleccionados", itemIds: [4, "4", " 7 ", "", null] })

  assert.deepEqual(scope.itemIds, ["4", "7"])
})

test("only what is restricted travels to the server", () => {
  const payload = buildObjectScopePayload({
    geofences: { type: "seleccionados", itemIds: ["4"] },
    "report-templates": { type: "ninguno" },
    "report-event-rules": { type: "todos", itemIds: ["x"] },
  })

  assert.deepEqual(Object.keys(payload).sort(), ["geofences", "report-templates"])
  assert.deepEqual(payload.geofences, { type: "seleccionados", itemIds: ["4"] })
})

test("switching to todos or ninguno clears the list instead of keeping a ghost choice", () => {
  const access = { objectScopes: { geofences: { type: "seleccionados", itemIds: ["4", "8"] } } }

  assert.deepEqual(setObjectScopeType(access, "geofences", "todos").geofences, {
    type: "todos",
    itemIds: [],
  })
  assert.deepEqual(setObjectScopeType(access, "geofences", "ninguno").geofences, {
    type: "ninguno",
    itemIds: [],
  })
})

test("picking an item switches to seleccionados on its own", () => {
  const access = { objectScopes: { geofences: { type: "todos", itemIds: [] } } }
  const conUno = toggleObjectScopeItem(access, "geofences", "7")

  assert.deepEqual(conUno.geofences, { type: OBJECT_SCOPE_TYPES.selected, itemIds: ["7"] })

  const sinNinguno = toggleObjectScopeItem({ objectScopes: conUno }, "geofences", "7")

  assert.deepEqual(sinNinguno.geofences.itemIds, [])
})

test("filterByObjectScope covers the three modes", () => {
  assert.equal(filterByObjectScope(geocercas, { type: "todos" }).length, 3)
  assert.equal(filterByObjectScope(geocercas, { type: "ninguno" }).length, 0)

  const algunas = filterByObjectScope(geocercas, { type: "seleccionados", itemIds: ["4", "8"] })

  assert.deepEqual(
    algunas.map((item) => item.name),
    ["Geocerca 1", "Ruta 3"],
  )
})

test("filterByObjectScope accepts a custom id, for templates keyed by text", () => {
  const plantillas = [{ templateId: "daily-itinerary" }, { templateId: "geofence-events" }]
  const filtradas = filterByObjectScope(
    plantillas,
    { type: "seleccionados", itemIds: ["daily-itinerary"] },
    (item) => item.templateId,
  )

  assert.deepEqual(filtradas, [{ templateId: "daily-itinerary" }])
})

test("getObjectScope defaults to todos for an object never restricted", () => {
  const access = { objectScopes: { geofences: { type: "ninguno" } } }

  assert.equal(getObjectScope(access, "geofences").type, "ninguno")
  assert.equal(getObjectScope(access, "report-templates").type, "todos")
  assert.equal(getObjectScope({}, "geofences").type, "todos")
})

test("describeObjectScope says something a person can read", () => {
  assert.equal(describeObjectScope({ type: "todos" }, 5), "Todos (5)")
  assert.equal(describeObjectScope({ type: "ninguno" }), "Ninguno")
  assert.equal(describeObjectScope({ type: "seleccionados", itemIds: ["4"] }), "1 elegido")
  assert.equal(describeObjectScope({ type: "seleccionados", itemIds: ["4", "8"] }), "2 elegidos")
})
