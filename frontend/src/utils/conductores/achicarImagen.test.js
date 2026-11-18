import { test } from "node:test"
import { strict as assert } from "node:assert"

import { achicarImagen, medidasAchicadas, nombreJpg } from "./achicarImagen.js"

test("el lado mayor queda en 1.600 y la proporción se conserva", () => {
  assert.deepEqual(medidasAchicadas(4000, 3000), { ancho: 1600, alto: 1200 })
  assert.deepEqual(medidasAchicadas(3000, 4000), { ancho: 1200, alto: 1600 })
})

test("una foto chica no se agranda", () => {
  assert.deepEqual(medidasAchicadas(800, 600), { ancho: 800, alto: 600 })
})

test("el nombre pasa a .jpg", () => {
  assert.equal(nombreJpg("licencia frente.PNG"), "licencia frente.jpg")
  assert.equal(nombreJpg("sin-extension"), "sin-extension.jpg")
  assert.equal(nombreJpg(""), "foto.jpg")
})

test("un PDF sale tal cual, sin tocarlo", async () => {
  const pdf = { name: "boleta.pdf", type: "application/pdf", size: 4_000_000 }
  assert.equal(await achicarImagen(pdf), pdf)
})

test("si el navegador no la puede decodificar, sale la original", async () => {
  const foto = { name: "x.jpg", type: "image/jpeg", size: 10 }
  assert.equal(await achicarImagen(foto), foto)
})
