import test from "node:test"
import assert from "node:assert/strict"

import { empresasPerdidas, esSinAccesoAEmpresa, textoDeAccesoPerdido } from "./accesosPerdidos.js"

const a = (id, nombre) => ({ companyId: id, companyName: nombre })

test("solo el 403 de tenant_de cuenta como empresa perdida", () => {
  assert.equal(esSinAccesoAEmpresa(403, "Sin acceso a esa empresa"), true)
  assert.equal(esSinAccesoAEmpresa(403, "No tienes permiso para assets-view"), false)
  assert.equal(esSinAccesoAEmpresa(401, "Sin acceso a esa empresa"), false)
})

test("las perdidas son las de antes que ya no estan, una vez cada una", () => {
  const antes = [a("company-001", "Sinergy"), a("company-003", "Robin"), a("company-003", "Robin")]
  assert.deepEqual(empresasPerdidas(antes, [a("company-001", "Sinergy")]), [
    { id: "company-003", nombre: "Robin" },
  ])
  assert.deepEqual(empresasPerdidas(antes, antes), [])
  // una empresa NUEVA no es una perdida
  assert.deepEqual(empresasPerdidas([a("company-001")], [a("company-001"), a("company-004")]), [])
})

test("sin nombre, se nombra por su id", () => {
  assert.deepEqual(empresasPerdidas([{ companyId: "company-009" }], []), [
    { id: "company-009", nombre: "company-009" },
  ])
})

test("el aviso nombra la empresa y dice si te llevamos a otra", () => {
  const p = [{ id: "company-003", nombre: "Robin" }]
  assert.equal(textoDeAccesoPerdido(p, false), "Ya no tienes acceso a «Robin».")
  assert.equal(
    textoDeAccesoPerdido(p, true),
    "Ya no tienes acceso a «Robin». Te llevamos a tu empresa por defecto.",
  )
  assert.equal(textoDeAccesoPerdido([], true), "")
})
