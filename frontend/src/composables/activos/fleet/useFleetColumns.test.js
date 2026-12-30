import assert from "node:assert/strict"
import test from "node:test"
import { ref } from "vue"

import { useFleetColumns } from "./useFleetColumns.js"

const columns = [
  { key: "estado", label: "Estado", width: "92px", locked: true },
  { key: "vehiculo", label: "Activo", width: "160px", locked: true },
  { key: "velocidad", label: "Vel.", width: "82px", align: "right" },
  { key: "combustible", label: "Comb.", width: "86px", align: "right" },
  { key: "lastPosition", label: "Direccion", width: "240px" },
]

test("useFleetColumns exports and restores table column preferences", () => {
  const {
    visibleColumnKeys,
    visibleColumns,
    setColumnWidth,
    moveColumn,
    getColumnPreferences,
    applyColumnPreferences,
  } = useFleetColumns({
    columns: ref(columns),
  })

  visibleColumnKeys.value = ["estado", "vehiculo", "velocidad"]
  moveColumn("velocidad", "estado")
  setColumnWidth("velocidad", 145)

  const preferences = getColumnPreferences()

  assert.deepEqual(preferences.visibleColumnKeys, ["estado", "vehiculo", "velocidad"])
  assert.equal(preferences.columnOrderKeys[0], "velocidad")
  assert.equal(preferences.columnWidthsByKey.velocidad, 145)

  applyColumnPreferences({
    visibleColumnKeys: ["estado", "vehiculo", "lastPosition"],
    columnOrderKeys: ["lastPosition", "vehiculo", "estado"],
    columnWidthsByKey: {
      lastPosition: 320,
      unknown: 999,
    },
  })

  assert.deepEqual(
    visibleColumns.value.map((column) => column.key),
    ["lastPosition", "vehiculo", "estado"],
  )
  assert.equal(visibleColumns.value[0].width, "320px")
  assert.equal(getColumnPreferences().columnWidthsByKey.unknown, undefined)
})

test("arrastrar el borde de la columna que crece gana sobre el reparto", () => {
  /*
   * La que crece va en `auto` para quedarse con el sobrante. Si eso
   * sobreviviera a un arrastre, mover el borde no cambiaria nada y el
   * control pareceria roto.
   */
  const { visibleColumns, setColumnWidth } = useFleetColumns({
    columns: ref([
      { key: "estado", label: "Estado", width: "92px", locked: true },
      { key: "lastPosition", label: "Direccion", width: "240px", grow: true },
    ]),
  })

  const antes = visibleColumns.value.find((columna) => columna.key === "lastPosition")

  assert.equal(antes.grow, true)

  setColumnWidth("lastPosition", 300)

  const despues = visibleColumns.value.find((columna) => columna.key === "lastPosition")

  assert.equal(despues.grow, false)
  assert.equal(despues.width, "300px")
})

test("al cambiar las columnas disponibles se conserva lo elegido y lo nuevo entra por defecto (30-12-2026)", async () => {
  const { ref, nextTick } = await import("vue")
  const cols = ref([
    { key: "a", label: "A", defaultVisible: true },
    { key: "b", label: "B", defaultVisible: false },
    { key: "c", label: "C", defaultVisible: true },
  ])
  const t = useFleetColumns({ columns: cols })
  t.visibleColumnKeys.value = ["a", "b"] // la persona elige A y B (saca C)
  cols.value = [...cols.value, { key: "d", label: "D", defaultVisible: true }, { key: "e", label: "E", defaultVisible: false }]
  await nextTick()
  assert.deepEqual([...t.visibleColumnKeys.value].sort(), ["a", "b", "d"])
  t.selectAllColumns()
  assert.deepEqual([...t.visibleColumnKeys.value].sort(), ["a", "b", "c", "d", "e"])
})
