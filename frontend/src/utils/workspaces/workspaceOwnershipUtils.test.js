import assert from "node:assert/strict"
import test from "node:test"

import { isWorkspaceOwner, sameUserId } from "./workspaceOwnershipUtils.js"

test("el mismo usuario se reconoce venga como venga el id", () => {
  // Es el bug que dejo Guardar en gris: la sesion dice "user-002" y el
  // endpoint nuevo devolvia "2".
  assert.equal(sameUserId("user-002", "2"), true)
  assert.equal(sameUserId("2", "user-002"), true)
  assert.equal(sameUserId("user-002", "user-002"), true)
  assert.equal(sameUserId("002", "2"), true)
})

test("usuarios distintos siguen siendo distintos", () => {
  assert.equal(sameUserId("user-002", "user-003"), false)
  assert.equal(sameUserId("user-002", "3"), false)
})

test("sin id no hay dueno: nadie hereda un espacio huerfano", () => {
  assert.equal(sameUserId("", "user-002"), false)
  assert.equal(sameUserId(null, null), false)
  assert.equal(sameUserId(undefined, "2"), false)
})

test("si el servidor dice de quien es, se le cree", () => {
  const ajeno = { userId: "user-002", ownedByCurrentUser: false }
  const propio = { userId: "user-009", ownedByCurrentUser: true }

  assert.equal(isWorkspaceOwner(ajeno, "user-002"), false)
  assert.equal(isWorkspaceOwner(propio, "user-002"), true)
})

test("sin el dato del servidor se compara por id", () => {
  assert.equal(isWorkspaceOwner({ userId: "2" }, "user-002"), true)
  assert.equal(isWorkspaceOwner({ userId: "7" }, "user-002"), false)
  assert.equal(isWorkspaceOwner(null, "user-002"), false)
})
