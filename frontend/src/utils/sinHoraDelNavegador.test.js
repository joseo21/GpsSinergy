/*
 * NINGUN CAMPO DE HORA DEL NAVEGADOR (10-12-2026): un `<input type="time">`
 * (o `datetime-local`) muestra AM/PM segun el idioma del equipo. Toda hora se
 * elige con `components/ui/CampoHora.vue`, en 24 h.
 */
import { strict as assert } from "node:assert"
import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import { test } from "node:test"

const RAIZ = new URL("..", import.meta.url).pathname
const archivos = (dir) => readdirSync(dir).flatMap((n) => {
  const ruta = join(dir, n)
  if (statSync(ruta).isDirectory()) return archivos(ruta)
  return /\.(vue|js)$/.test(n) && !/\.test\.js$/.test(n) ? [ruta] : []
})

test("ningun campo de hora depende del reloj del navegador", () => {
  const conHoraDelNavegador = archivos(RAIZ)
    .filter((f) => !f.endsWith("CampoHora.vue"))
    .filter((f) => {
      // Sin los comentarios: varios explican por que no se usa uno.
      const codigo = readFileSync(f, "utf8").replace(/<!--[\s\S]*?-->/g, "").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "")
      return /type\s*=\s*["'](time|datetime-local)["']|type:\s*["'](time|datetime-local)["']/.test(codigo)
    })
    .map((f) => f.replace(RAIZ, ""))
  assert.deepEqual(conHoraDelNavegador, [], "una hora se elige con ui/CampoHora.vue (24 h)")
})
