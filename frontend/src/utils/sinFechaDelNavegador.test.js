/*
 * NINGUN CAMPO DE FECHA DEL NAVEGADOR (17-12-2026, pedido del usuario): el
 * `<input type="date">` (y datetime-local, month, week) se muestra segun el
 * idioma del navegador --mm/dd/yyyy en ingles--. Todo campo de fecha es
 * `components/ui/CampoFecha.vue`, que muestra y acepta dd-mm-aaaa. Igual que
 * `sinHoraDelNavegador.test.js` con las horas.
 */
import { strict as assert } from "node:assert"
import { readFileSync, readdirSync, statSync } from "node:fs"
import { join } from "node:path"
import { test } from "node:test"

const RAIZ = new URL("..", import.meta.url).pathname
const archivos = (dir) => readdirSync(dir).flatMap((n) => {
  const p = join(dir, n)
  return statSync(p).isDirectory() ? archivos(p) : /\.(vue|js)$/.test(n) && !/\.test\.js$/.test(n) ? [p] : []
})

test("ninguna pantalla usa el campo de fecha del navegador", () => {
  const malos = archivos(RAIZ).flatMap((p) =>
    readFileSync(p, "utf8").split("\n").map((l, i) => [l, i])
      .filter(([l]) => /type\s*=\s*["'](date|datetime-local|month|week)["']/.test(l))
      .map(([, i]) => `${p.replace(RAIZ, "src/")}:${i + 1}`))
  assert.deepEqual(malos, [], `usan el campo de fecha del navegador (va CampoFecha):\n  ${malos.join("\n  ")}`)
})
