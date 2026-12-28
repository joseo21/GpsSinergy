import { test } from "node:test"
import { strict as assert } from "node:assert"

import { moverResaltado, queAbrir } from "./queAbrir.js"

const activo = (patente, id) => ({ type: "asset", path: `/app/company-001/activos?activoId=${id}`, title: patente })
const informe = { type: "report", path: "/app/company-001/informes?ejecutar=daily-km-basic" }

test("un resultado resaltado manda, aunque haya varios", () => {
  const r = [activo("BYGY90", "asset-150"), activo("HWFY29", "asset-142")]
  assert.equal(queAbrir({ resultados: r, resaltado: 1, consulta: "CAN" }), "/app/company-001/activos?activoId=asset-142")
})
test("uno solo: ese", () => {
  assert.equal(queAbrir({ resultados: [activo("HWFY29", "asset-142")], consulta: "HWFY29" }), "/app/company-001/activos?activoId=asset-142")
  assert.equal(queAbrir({ resultados: [informe], consulta: "Kilometraje" }), informe.path)
})
test("varios sin resaltar: la Flota filtrada por el texto, NO el primero", () => {
  const r = [activo("BYGY90", "asset-150"), activo("HWFY29", "asset-142")]
  assert.equal(queAbrir({ resultados: r, consulta: "CAN", empresaActual: "company-001" }), "/app/company-001/activos?buscar=CAN")
})
test("varios de otro tipo: su pantalla filtrada", () => {
  const r = [{ type: "user", path: "/x" }, { type: "user", path: "/y" }]
  assert.equal(queAbrir({ resultados: r, consulta: "ana", empresaActual: "company-001" }), "/app/company-001/usuarios?buscar=ana")
  const e = [{ type: "company", path: "/a" }, { type: "company", path: "/b" }]
  assert.equal(queAbrir({ resultados: e, consulta: "sin" }), "/empresas?buscar=sin")
  assert.equal(queAbrir({ resultados: [informe, { ...informe, path: "/z" }], consulta: "km", empresaActual: "company-001" }), "/app/company-001/informes?buscar=km")
})
test("la solapa elegida manda sobre el tipo del primero", () => {
  const r = [activo("A", "1"), { type: "report", path: "/r1" }, { type: "report", path: "/r2" }]
  assert.equal(queAbrir({ resultados: r, tipoFiltro: "report", consulta: "a", empresaActual: "company-001" }), "/app/company-001/informes?buscar=a")
})
test("sin resultados: nada", () => {
  assert.equal(queAbrir({ resultados: [], consulta: "zz" }), "")
})
test("las flechas recorren y dan la vuelta", () => {
  assert.equal(moverResaltado(-1, 3, 1), 0)
  assert.equal(moverResaltado(-1, 3, -1), 2)
  assert.equal(moverResaltado(2, 3, 1), 0)
  assert.equal(moverResaltado(0, 3, -1), 2)
  assert.equal(moverResaltado(0, 0, 1), -1)
})

test("varias licencias: Conductores filtrado por lo escrito (28-12-2026)", () => {
  const resultados = [{ type: "driver", path: "/app/company-001/conductores?buscar=1", companyId: "company-001" }, { type: "driver", path: "/x", companyId: "company-001" }]
  assert.equal(queAbrir({ resultados, tipoFiltro: "driver", consulta: "ana", empresaActual: "company-001" }), "/app/company-001/conductores?buscar=ana")
})
