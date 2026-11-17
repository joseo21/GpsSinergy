import { strict as assert } from "node:assert"
import { test } from "node:test"

import {
  borradorDe,
  borradorTocado,
  borradorVacio,
  cambiosDeBorrador,
  erroresDeBorrador,
} from "./borradorDeUsuario.js"

const MARTA = { id: "user-002", name: "Marta Rojas", email: "marta@sp.cl", telefono: null, status: "active" }

test("crear pide nombre, correo, clave de 10, empresa y rol: lo que exige la API", () => {
  const errores = erroresDeBorrador(borradorVacio(), { modo: "create" })
  assert.deepEqual(Object.keys(errores).sort(), ["companyId", "email", "name", "password", "roleId"])

  const casi = { ...borradorVacio({ companyId: "company-002", roleId: "4" }), name: "Ana", email: "ana@sp.cl", password: "123456789" }
  assert.match(erroresDeBorrador(casi).password, /10 caracteres/)
  assert.deepEqual(erroresDeBorrador({ ...casi, password: "1234567890" }), {})
})

test("el correo repetido se avisa antes del 409, salvo el propio", () => {
  const otra = { ...borradorVacio({ companyId: "c", roleId: "1" }), name: "X", email: "MARTA@sp.cl", password: "x".repeat(10) }
  assert.match(erroresDeBorrador(otra, { usuarios: [MARTA] }).email, /Ya hay/)
  assert.deepEqual(erroresDeBorrador(borradorDe(MARTA), { modo: "edit", usuarios: [MARTA] }), {})
})

test("editar no pide clave, pero si se escribe tiene que tener 10", () => {
  const b = borradorDe(MARTA)
  assert.equal(erroresDeBorrador(b, { modo: "edit" }).password, undefined)
  assert.match(erroresDeBorrador({ ...b, password: "corta" }, { modo: "edit" }).password, /10/)
})

test("el PATCH lleva SOLO lo que cambio", () => {
  const b = borradorDe(MARTA)
  assert.deepEqual(cambiosDeBorrador(b, MARTA), {})
  assert.deepEqual(cambiosDeBorrador({ ...b, telefono: "+56 9 1", status: "inactive" }, MARTA), {
    telefono: "+56 9 1",
    status: "inactive",
  })
  assert.deepEqual(cambiosDeBorrador({ ...b, email: "Marta@SP.cl" }, MARTA), {}, "mayusculas no son un cambio")
  assert.deepEqual(cambiosDeBorrador({ ...b, password: "1234567890" }, MARTA), { password: "1234567890" })
})

test("tocado compara contra como se abrio", () => {
  const b = borradorDe(MARTA)
  assert.equal(borradorTocado({ ...b }, b), false)
  assert.equal(borradorTocado({ ...b, name: "Marta R." }, b), true)
})
