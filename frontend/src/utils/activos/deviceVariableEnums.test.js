import assert from "node:assert/strict"
import test from "node:test"

import { etiquetaDeCodigo } from "./deviceVariableEnums.js"
import { formatDeviceVariable } from "./deviceVariableColumns.js"

test("un codigo se muestra como palabra, no como numero", () => {
  /*
   * `data_mode: 5` son enteros chicos: la tabla los alinea a la derecha
   * como si fueran una medicion y el que lee intenta compararlos. No se
   * comparan: son etiquetas disfrazadas de numero.
   */
  assert.equal(etiquetaDeCodigo("data_mode", 5), "Red desconocida, en movimiento")
  assert.equal(etiquetaDeCodigo("gnss_status", 1), "Con señal")
  assert.equal(etiquetaDeCodigo("gnss_status", 2), "Sin señal")
  assert.equal(etiquetaDeCodigo("sleep_mode", 0), "Activo")
})

test("una variable que NO es codigo sigue siendo numero", () => {
  // Las RPM si se comparan: convertirlas en etiqueta seria perder el dato.
  assert.equal(etiquetaDeCodigo("can_engine_rpm", 1450), null)
  assert.equal(formatDeviceVariable(1450, "can_engine_rpm"), "1.450")
})

test("un codigo que no esta en el mapa se muestra, no se esconde", () => {
  /*
   * Inventar una etiqueta seria peor, y dejar la celda vacia haria que
   * nadie note que el equipo empezo a mandar un valor nuevo.
   */
  assert.equal(etiquetaDeCodigo("gnss_status", 7), "Desconocido (7)")
})

test("las booleanas del equipo se leen en castellano", () => {
  assert.equal(formatDeviceVariable(true, "digital_input_1"), "Sí")
  assert.equal(formatDeviceVariable(false, "digital_input_1"), "No")
})

test("el formateo de codigos llega tambien a la tabla y a las exportaciones", () => {
  // La columna las formatea con este mismo helper, asi que el CSV, el
  // Excel y el PDF muestran la palabra y no el numero.
  assert.equal(formatDeviceVariable(3, "data_mode"), "Roaming, en movimiento")
})
