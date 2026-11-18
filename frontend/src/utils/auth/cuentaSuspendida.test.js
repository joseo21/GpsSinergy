import { strict as assert } from "node:assert"
import { test } from "node:test"

import { asuntoDeReactivacion, enlaceDeReactivacion, suspensionDe } from "./cuentaSuspendida.js"

const RECHAZO = {
  detail: {
    codigo: "empresa_suspendida",
    mensaje: "Cuenta suspendida, contacte a Sinergy",
    empresas: ["Empresa de prueba Sinergy"],
    contacto: "contacto@sinergygroup.cl",
  },
}

test("reconoce el rechazo por suspension y nada mas", () => {
  assert.deepEqual(suspensionDe(RECHAZO), {
    empresas: ["Empresa de prueba Sinergy"],
    contacto: "contacto@sinergygroup.cl",
  })
  assert.equal(suspensionDe({ detail: "Correo o contrasena incorrectos" }), null)
  assert.equal(suspensionDe({ detail: "Cuenta suspendida, contacte a Sinergy" }), null)
  assert.equal(suspensionDe({ detail: { codigo: "otro" } }), null)
  assert.equal(suspensionDe(null), null)
})

test("el asunto lleva el nombre de la empresa", () => {
  assert.equal(asuntoDeReactivacion(["Empresa de prueba Sinergy"]), "Reactivación de cuenta - Empresa de prueba Sinergy")
  assert.equal(asuntoDeReactivacion([]), "Reactivación de cuenta")
})

test("el enlace es un mailto con el asunto codificado", () => {
  const enlace = enlaceDeReactivacion(suspensionDe(RECHAZO))
  assert.equal(
    enlace,
    "mailto:contacto@sinergygroup.cl?subject=Reactivaci%C3%B3n%20de%20cuenta%20-%20Empresa%20de%20prueba%20Sinergy",
  )
  assert.equal(decodeURIComponent(new URL(enlace).searchParams.get("subject")), asuntoDeReactivacion(["Empresa de prueba Sinergy"]))
})

test("sin contacto configurado no hay enlace", () => {
  assert.equal(enlaceDeReactivacion({ contacto: "", empresas: ["X"] }), "")
  assert.equal(suspensionDe({ detail: { ...RECHAZO.detail, contacto: null } }).contacto, "")
})
