import { strict as assert } from "node:assert"
import { test } from "node:test"
import { nextTick, ref } from "vue"

import { useResumenDiarioFlota } from "./useResumenDiarioFlota.js"

const espera = (ms) => new Promise((r) => setTimeout(r, ms))
const A = { id: "asset-190", dbId: 190 }
const B = { id: "asset-169", dbId: 169 }

const armar = (demoras = {}) => {
  const pedidos = []
  const traer = async ({ assets, desde, hasta }) => {
    const id = assets[0].dbId
    pedidos.push(`${id}|${desde}|${hasta}`)
    await espera(demoras[`${id}|${desde}`] ?? 5)
    return { dias: [{ device_id: id, fecha: hasta, km_gps: id }] }
  }
  const assets = ref([A]); const desde = ref("2026-12-01"); const hasta = ref("2026-12-07"); const activo = ref(false)
  const r = useResumenDiarioFlota({ assets, desde, hasta, activo, respiroMs: 10, traer })
  return { r, pedidos, assets, desde, hasta, activo }
}

test("solo pide con la vista abierta, y volver con lo mismo no pide", async () => {
  const x = armar()
  await espera(30)
  assert.deepEqual(x.pedidos, [])
  x.activo.value = true; await nextTick(); await espera(30)
  assert.deepEqual(x.pedidos, ["190|2026-12-01|2026-12-07"])
  x.activo.value = false; await nextTick(); x.activo.value = true; await nextTick(); await espera(30)
  assert.equal(x.pedidos.length, 1)
  assert.equal(x.r.dias.value[0].device_id, 190)
})

test("la respuesta tardia de otra consulta se descarta, y cargando se ve desde el cambio", async () => {
  const x = armar({ "190|2026-12-01": 80 })
  x.activo.value = true; await nextTick(); await espera(15)
  assert.equal(x.r.cargando.value, true)
  x.assets.value = [B]; await nextTick()
  assert.equal(x.r.cargando.value, true)
  await espera(150)
  assert.deepEqual(x.r.dias.value.map((d) => d.device_id), [169])
  assert.equal(x.r.mostrado.value.assets[0].dbId, 169)
  assert.equal(x.r.cargando.value, false)
})

test("un periodo de mas de 180 dias no se pide y dice por que", async () => {
  const x = armar()
  x.desde.value = "2026-06-17"; x.hasta.value = "2026-12-14"; x.activo.value = true
  await nextTick(); await espera(30)
  assert.deepEqual(x.pedidos, [])
  assert.equal(x.r.error.value, "El periodo máximo es 180 días")
  x.desde.value = "2026-06-18"; await nextTick(); await espera(40)
  assert.deepEqual(x.pedidos, ["190|2026-06-18|2026-12-14"])
  assert.equal(x.r.error.value, "")
})
