import { test } from "node:test"
import assert from "node:assert/strict"

import { causaDeError, esPedidoCortado } from "./pedidoCortado.js"

test("un pedido cancelado no es un error; uno de la API si, con su causa", () => {
  assert.equal(esPedidoCortado({ name: "AbortError", message: "The operation was aborted." }), true)
  const api = Object.assign(new Error("Sin acceso a esa empresa"), { status: 403, ruta: "/api/offline?companyId=company-999" })
  assert.equal(esPedidoCortado(api), false)
  assert.equal(causaDeError(api), "HTTP 403 en /api/offline?companyId=company-999: Sin acceso a esa empresa")
  // Sin una pagina que se este yendo, un error de red SI se informa.
  assert.equal(esPedidoCortado(new TypeError("NetworkError when attempting to fetch resource.")), false)
  assert.equal(causaDeError(new TypeError("NetworkError when attempting to fetch resource.")), "TypeError: NetworkError when attempting to fetch resource.")
})

test("avisarPedido: nada si el pedido se corto; con la causa si fallo de verdad", async () => {
  const { avisarPedido } = await import("./pedidoCortado.js")
  const escrito = []
  const original = console.error
  console.error = (t) => escrito.push(t)
  try {
    avisarPedido("[etiquetas] no se pudieron cargar:", { name: "AbortError", message: "aborted" })
    avisarPedido("[etiquetas] no se pudieron cargar:", Object.assign(new Error("Sin acceso a esa empresa"), { status: 403, ruta: "/api/asset-tags?companyId=company-099" }))
  } finally {
    console.error = original
  }
  assert.deepEqual(escrito, ["[etiquetas] no se pudieron cargar: HTTP 403 en /api/asset-tags?companyId=company-099: Sin acceso a esa empresa"])
})
