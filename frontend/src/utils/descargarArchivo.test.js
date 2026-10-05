import assert from "node:assert/strict"
import { readFileSync, readdirSync, statSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"

import { descargarArchivo, descargarDesdeUrl } from "./descargarArchivo.js"

const AQUI = dirname(fileURLToPath(import.meta.url))
const SRC = resolve(AQUI, "..")

/* El unico archivo que puede armar una descarga. */
const PERMITIDO = "utils/descargarArchivo.js"

const archivosDeFuente = (dir) => {
  const salida = []
  for (const nombre of readdirSync(dir)) {
    const ruta = join(dir, nombre)
    if (statSync(ruta).isDirectory()) {
      salida.push(...archivosDeFuente(ruta))
    } else if (/\.(js|vue)$/.test(nombre) && !/\.test\.js$/.test(nombre)) {
      salida.push(ruta)
    }
  }
  return salida
}

/*
 * LA GUARDIA.
 *
 * El 05-10-2026 habia SEIS copias de la descarga --auditoria, reportes,
 * itinerarios, offline, geocercas-- cada una distinta y ninguna con las
 * dos cosas bien: cuatro no agregaban el enlace al documento (y entonces
 * no descargan NADA en Firefox) y tres revocaban la URL del blob en el
 * mismo tick (lo que cancela la descarga incluso en Chrome).
 *
 * Ninguna fallaba con un error: simplemente no pasaba nada.
 */
test("ningun archivo arma una descarga por su cuenta", () => {
  const culpables = []

  for (const ruta of archivosDeFuente(SRC)) {
    // Relativa a `src/`, con barras normales en cualquier sistema.
    const relativa = ruta.slice(SRC.length + 1).split(/[\\/]/).join("/")
    if (relativa === PERMITIDO) continue

    const codigo = readFileSync(ruta, "utf8")

    // Un enlace con `download` es siempre una descarga a mano.
    if (/\.download\s*=/.test(codigo)) {
      culpables.push(`${relativa}: arma un enlace con .download`)
    }
    // `createObjectURL` seguido de un click tambien.
    if (/createObjectURL/.test(codigo) && /\.click\(\)/.test(codigo)) {
      culpables.push(`${relativa}: crea una URL de blob y la clickea`)
    }
  }

  assert.deepEqual(
    culpables,
    [],
    "estos arman su propia descarga en vez de usar `utils/descargarArchivo.js`:\n  " +
      culpables.join("\n  "),
  )
})

test("la descarga pone el enlace en el documento y no revoca al instante", () => {
  const codigo = readFileSync(join(SRC, "utils/descargarArchivo.js"), "utf8")

  assert.ok(
    codigo.includes("document.body.appendChild(enlace)"),
    "el enlace tiene que estar en el documento antes del click",
  )
  assert.ok(
    /setTimeout\(\(\) => URL\.revokeObjectURL/.test(codigo),
    "la URL del blob se revoca despues, no en el mismo tick",
  )
  assert.ok(
    !/click\(\)\s*\n\s*URL\.revokeObjectURL/.test(codigo),
    "revocar justo despues del click cancela la descarga",
  )
})

test("descarga de verdad: pasa por el documento y no revoca enseguida", () => {
  const puesto = []
  const sacado = []
  let revocada = null

  globalThis.URL = globalThis.URL || {}
  const anteriorCrear = globalThis.URL.createObjectURL
  const anteriorRevocar = globalThis.URL.revokeObjectURL
  globalThis.URL.createObjectURL = () => "blob:prueba"
  globalThis.URL.revokeObjectURL = (u) => (revocada = u)
  globalThis.document = {
    createElement: () => ({ click() {}, style: {} }),
    body: { appendChild: (n) => puesto.push(n), removeChild: (n) => sacado.push(n) },
  }

  descargarArchivo(new Blob(["x"]), "prueba.txt", "text/plain")

  assert.equal(puesto.length, 1, "el enlace paso por el documento")
  assert.equal(sacado.length, 1, "y se saco despues")
  assert.equal(revocada, null, "la URL NO se revoco en el mismo tick")

  descargarDesdeUrl("https://ejemplo/firmada", "x.pdf")
  assert.equal(puesto.length, 2, "la descarga por URL tambien pasa por el documento")

  globalThis.URL.createObjectURL = anteriorCrear
  globalThis.URL.revokeObjectURL = anteriorRevocar
})
