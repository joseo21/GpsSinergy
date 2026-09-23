import assert from "node:assert/strict"
import test from "node:test"
import { ref } from "vue"

import { useFleetSorting } from "./useFleetSorting.js"
import { formatLastReportLabel } from "../../../utils/activos/lastReportLabel.js"

const COLUMNAS = [{ key: "datosUlt", label: "Ult. reporte" }]

/*
 * El defecto que esta prueba protege: la columna ordenaba por el TEXTO de la
 * celda. Con "11:03:11" eso eran segundos del dia, asi que un equipo mudo
 * desde anteayer a las 23:50 quedaba arriba de uno que reporto hoy a las
 * 08:12. Con las etiquetas nuevas seria peor: "Ayer 11:03" no es una fecha
 * que se pueda parsear.
 */
test("ordenar por ultimo reporte usa el instante y no la etiqueta", () => {
  const ahora = new Date("2026-09-23T17:30:00Z")
  const activos = [
    { id: "mudo", timestamp: "2026-09-21T02:50:00Z" }, // anteayer 23:50 en Chile
    { id: "reciente", timestamp: "2026-09-23T17:00:00Z" }, // hoy 14:00
    { id: "ayer", timestamp: "2026-09-23T02:50:00Z" }, // ayer 23:50
  ]

  const orden = useFleetSorting({
    activos: ref(activos),
    columns: ref(COLUMNAS),
    getCellValue: (activo) => formatLastReportLabel(activo.timestamp, { ahora }),
  })

  orden.sortColumnKey.value = "datosUlt"
  orden.sortDirection.value = "asc"

  assert.deepEqual(
    orden.sortedActivos.value.map((a) => a.id),
    ["mudo", "ayer", "reciente"],
    "del mas viejo al mas nuevo, cruzando dias",
  )

  orden.sortDirection.value = "desc"
  assert.equal(
    orden.sortedActivos.value[0].id,
    "reciente",
    "el mas nuevo primero, aunque su etiqueta sea la mas corta",
  )
})

test("un activo sin reporte queda al final y no rompe el orden", () => {
  const ahora = new Date("2026-09-23T17:30:00Z")
  const activos = [
    { id: "sin-dato" },
    { id: "con-dato", timestamp: "2026-09-23T17:00:00Z" },
  ]

  const orden = useFleetSorting({
    activos: ref(activos),
    columns: ref(COLUMNAS),
    getCellValue: (activo) => formatLastReportLabel(activo.timestamp, { ahora }),
  })

  orden.sortColumnKey.value = "datosUlt"

  assert.deepEqual(
    orden.sortedActivos.value.map((a) => a.id),
    ["con-dato", "sin-dato"],
  )
})
