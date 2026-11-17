import { strict as assert } from "node:assert"
import { test } from "node:test"

import { erroresDeEmpresa } from "./borradorDeEmpresa.js"

const vacio = { name: "", rut: "", giro: "", direccion: "", telefono: "", email: "" }

test("solo el nombre es obligatorio, como en la API", () => {
  assert.deepEqual(Object.keys(erroresDeEmpresa(vacio)), ["name"])
  assert.deepEqual(erroresDeEmpresa({ ...vacio, name: "Forestal" }), {})
})

test("el nombre no se repite, sin mirar mayusculas", () => {
  assert.match(erroresDeEmpresa({ ...vacio, name: " sinergy interno " }, [{ name: "Sinergy Interno" }]).name, /Ya hay/)
})

test("RUT y correo se revisan solo si se escribieron", () => {
  assert.match(erroresDeEmpresa({ ...vacio, name: "X", rut: "76.000.000-1" }).rut, /dígito/)
  assert.match(erroresDeEmpresa({ ...vacio, name: "X", email: "no-es-correo" }).email, /no es válido/)
  assert.deepEqual(erroresDeEmpresa({ ...vacio, name: "X", rut: "76.000.000-0", email: "a@b.cl" }), {})
})
