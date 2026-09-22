import assert from "node:assert/strict"
import test from "node:test"

import { columnWidthStyle, minimumTableWidth } from "./tableColumnWidths.js"

test("la columna que crece toma el sobrante; las demas su ancho", () => {
  assert.deepEqual(columnWidthStyle({ key: "estado", width: "92px" }), { width: "92px" })
  assert.deepEqual(columnWidthStyle({ key: "direccion", width: "240px", grow: true }), {
    width: "auto",
  })
})

test("una columna sin ancho declarado no rompe la cuenta", () => {
  assert.deepEqual(columnWidthStyle({ key: "suelta" }), { width: "110px" })
  assert.equal(minimumTableWidth([{ key: "suelta" }]), "110px")
})

test("el minimo suma los anchos fijos y el piso de la que crece", () => {
  /*
   * La que crece aporta su piso, no su ancho declarado: ese es solo el
   * punto de partida cuando hay lugar. Contarlo entero haria que la tabla
   * pidiera mas de lo que necesita y el desplazamiento apareciera antes
   * de tiempo.
   */
  const columnas = [
    { key: "estado", width: "92px" },
    { key: "vehiculo", width: "160px" },
    { key: "direccion", width: "240px", grow: true, minWidth: "180px" },
    { key: "ultimo", width: "110px" },
  ]

  assert.equal(minimumTableWidth(columnas), "542px")
})

test("sin piso declarado, la que crece aporta su ancho", () => {
  assert.equal(minimumTableWidth([{ key: "d", width: "240px", grow: true }]), "240px")
})

test("sin columnas visibles no se inventa un ancho", () => {
  assert.equal(minimumTableWidth([]), "0px")
})
