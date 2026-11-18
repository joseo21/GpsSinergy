import { strict as assert } from "node:assert"
import { test } from "node:test"

import { contextoDeOrden, empresaDeUsuario, ordenarUsuarios, paginaDe, paginasDe, rolDeUsuario } from "./ordenDeUsuarios.js"

const usuarios = [
  { id: "user-001", name: "Prueba Plataforma", status: "active", isPlatformAdmin: true },
  { id: "user-002", name: "Marta Rojas", status: "active" },
  { id: "user-003", name: "álvaro Soto", status: "inactive" },
  { id: "user-004", name: "Berta Doble", status: "active" },
]
const contexto = contextoDeOrden({
  accesses: [
    { userId: "user-002", companyId: "company-002", role: "1" },
    { userId: "user-003", companyId: "company-001", role: "4" },
    { userId: "user-004", companyId: "company-001", role: "4" },
    { userId: "user-004", companyId: "company-002", role: "1" },
  ],
  roles: [{ id: "1", name: "Administrador" }, { id: "4", name: "Visualizador" }],
  companies: [{ id: "company-001", name: "Sinergy Interno" }, { id: "company-002", name: "Transportes San Pedro" }],
})
const nombres = (lista) => lista.map((u) => u.name)

test("por nombre, sin distinguir tildes ni mayusculas, y al reves", () => {
  assert.deepEqual(nombres(ordenarUsuarios(usuarios, { ...contexto })), ["álvaro Soto", "Berta Doble", "Marta Rojas", "Prueba Plataforma"])
  assert.deepEqual(nombres(ordenarUsuarios(usuarios, { ...contexto, direccion: "desc" }))[0], "Prueba Plataforma")
})

test("el administrador de plataforma se nombra: no queda sin rol ni empresa", () => {
  assert.equal(rolDeUsuario(usuarios[0], contexto), "Administrador de plataforma")
  assert.equal(empresaDeUsuario(usuarios[0], contexto), "Todas las empresas")
  assert.equal(empresaDeUsuario(usuarios[3], contexto), "2 empresas")
  assert.equal(rolDeUsuario(usuarios[2], contexto), "Visualizador")
})

test("por cantidad de accesos: el de plataforma (todos) primero al pedir «mas accesos»", () => {
  assert.deepEqual(nombres(ordenarUsuarios(usuarios, { ...contexto, clave: "accesses", direccion: "desc" })),
    ["Prueba Plataforma", "Berta Doble", "Marta Rojas", "álvaro Soto"])
})

test("no toca la lista que recibe", () => {
  const copia = [...usuarios]
  ordenarUsuarios(usuarios, { ...contexto, clave: "status" })
  assert.deepEqual(usuarios, copia)
})

test("las paginas", () => {
  assert.equal(paginasDe(0, 10), 1)
  assert.equal(paginasDe(21, 10), 3)
  assert.deepEqual(paginaDe([1, 2, 3, 4, 5], 2, 2), [3, 4])
})
