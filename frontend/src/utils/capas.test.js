/*
 * LA ESCALA DE CAPAS ES UNA (04-12-2026): ver `src/style.css`.
 *
 * Ningun archivo usa un z-index fuera de las franjas: el contenido de la
 * pagina va de 1 a 599 y los dialogos de 2000 a 4499; lo demas (barra,
 * encabezado, menus, confirmaciones, avisos, globos) va por su NOMBRE. Un
 * numero entre 600 y 1999 es justo donde estaba el defecto: un dialogo que
 * quedaba debajo de la barra lateral.
 */
import { strict as assert } from "node:assert"
import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import { test } from "node:test"

const RAIZ = new URL("..", import.meta.url).pathname
const archivos = (dir) => readdirSync(dir).flatMap((n) => {
  const ruta = join(dir, n)
  if (statSync(ruta).isDirectory()) return n === "node_modules" ? [] : archivos(ruta)
  return /\.(vue|css|js)$/.test(n) && !/\.test\.js$/.test(n) ? [ruta] : []
})

const numeros = () => archivos(RAIZ).flatMap((f) => {
  const s = readFileSync(f, "utf8")
  return [...s.matchAll(/z-\[(\d+)\]|z-index:\s*(\d+)/g)].map((m) => ({ f: f.replace(RAIZ, ""), n: Number(m[1] ?? m[2]) }))
})

test("ningun z-index fuera de las franjas de la escala", () => {
  const fuera = numeros().filter(({ n }) => !((n >= 0 && n <= 599) || (n >= 2000 && n <= 4499)))
  assert.deepEqual(fuera.map(({ f, n }) => `${f}: ${n}`), [],
    "un z-index fuera de la escala: usar la franja o el nombre (--capa-*) de style.css")
})

test("la barra lateral no queda por encima de los dialogos", () => {
  const barra = readFileSync(join(RAIZ, "components/Layout/AppSidebar.vue"), "utf8")
  // El contenedor de la barra NO arma una capa propia: si lo hiciera, todo
  // lo de adentro subiria con el y volveria a tapar los dialogos.
  assert.match(barra, /<aside\s+class="relative h-full shrink-0"/)
  assert.match(barra, /z-\[var\(--capa-barra\)\]/)
  const estilo = readFileSync(join(RAIZ, "style.css"), "utf8")
  const capa = (n) => Number(estilo.match(new RegExp(`--capa-${n}:\\s*(\\d+)`))?.[1])
  assert.ok(capa("barra") < capa("dialogo"), "la barra va debajo de los dialogos")
  assert.ok(capa("encabezado") < capa("dialogo"), "el encabezado va debajo de los dialogos")
  assert.ok(capa("menu-lateral") < capa("dialogo"))
  assert.ok(capa("dialogo") < capa("confirmacion") && capa("confirmacion") < capa("aviso"))
})
