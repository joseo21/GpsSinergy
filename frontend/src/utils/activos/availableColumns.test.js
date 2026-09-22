import assert from "node:assert/strict"
import test from "node:test"

import { columnasDisponibles } from "./availableColumns.js"

const CATALOGO = [
  { key: "estado", label: "Estado" },
  { key: "dateLabel", label: "Fecha" },
  { key: "canRpm", label: "RPM", requiresVariable: "can_engine_rpm" },
  { key: "combustible", label: "Comb.", requiresField: "fuelPercent|combustible" },
  {
    key: "canFuelUsed",
    label: "Comb. período",
    requiresPeriod: true,
    requiresVariable: "can_fuel_consumed",
  },
]

const etiquetas = (cols) => cols.map((c) => c.label)

test("no se ofrece lo que el equipo no manda", () => {
  /*
   * El selector ofrecia las del CAN a cualquier dispositivo: se encendian
   * y quedaban vacias, y quien las prendio no tiene como saber si el
   * equipo no lo manda o si la plataforma se rompio.
   */
  const sinCan = columnasDisponibles(CATALOGO, {
    rows: [{ speed: 40 }],
    reportedVariables: new Set(),
  })

  assert.deepEqual(etiquetas(sinCan), ["Estado", "Fecha"])
})

test("se ofrece lo que si manda, por variable o por campo", () => {
  const conCan = columnasDisponibles(CATALOGO, {
    rows: [{ fuelPercent: 76 }],
    reportedVariables: new Set(["can_engine_rpm", "can_fuel_consumed"]),
  })

  assert.deepEqual(etiquetas(conCan), ["Estado", "Fecha", "RPM", "Comb.", "Comb. período"])
})

test("un campo en cero no cuenta como reportado", () => {
  // El equipo manda `sats: 0` en cada paquete: la columna existiria
  // siempre y estaria siempre vacia.
  const cols = columnasDisponibles(CATALOGO, {
    rows: [{ fuelPercent: 0 }, { fuelPercent: 0 }],
    reportedVariables: new Set(),
  })

  assert.ok(!etiquetas(cols).includes("Comb."))
})

test("Fecha se cae cuando el rango es de un solo dia", () => {
  const cols = columnasDisponibles(CATALOGO, { rows: [{}], multiDay: false })

  assert.deepEqual(etiquetas(cols), ["Estado"])
})

test("lo acumulado no se ofrece donde no hay tramo", () => {
  /*
   * La tabla de Activos muestra el ahora de cada equipo. Ofrecer ahi
   * "Comb. período" seria ofrecer una columna que nunca puede tener
   * valor, que es justo lo que se estaba corrigiendo.
   */
  const cols = columnasDisponibles(CATALOGO, {
    rows: [{}],
    reportedVariables: new Set(["can_fuel_consumed"]),
    hasPeriod: false,
  })

  assert.ok(!etiquetas(cols).includes("Comb. período"))
})
