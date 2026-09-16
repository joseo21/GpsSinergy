import assert from "node:assert/strict"
import test from "node:test"
import { readFileSync, readdirSync, statSync } from "node:fs"
import { dirname, join, relative } from "node:path"
import { fileURLToPath } from "node:url"

const SRC = join(dirname(fileURLToPath(import.meta.url)), "..", "..")

/**
 * El unico lugar autorizado a hablar con la API sin `pedirAutenticado`:
 * es justamente quien lo implementa.
 */
const PERMITIDOS = new Set(["services/auth/apiAuthAdapter.js"])

const archivos = (carpeta) => {
  return readdirSync(carpeta).flatMap((nombre) => {
    const completo = join(carpeta, nombre)

    if (statSync(completo).isDirectory()) return archivos(completo)

    return /\.(js|vue)$/.test(nombre) && !nombre.includes(".test.") ? [completo] : []
  })
}

/* `fetch(...)` cuya URL menciona una ruta nuestra. Las de afuera -- OSRM,
 * las teselas del mapa, el geocodificador -- no llevan sesion y no
 * aparecen aca porque no dicen "/api/". */
const LLAMADA_PROPIA = /fetch\(\s*[^)]{0,200}?\/api\//g

test("nadie llama a la API sin pasar por el refresco de token", () => {
  /*
   * El token de acceso dura quince minutos. Un `fetch` crudo funciona
   * perfecto mientras se lo prueba y empieza a dar 401 para siempre
   * cuando alguien deja la pestana abierta un rato -- que es como se usa
   * una pantalla de flota. Paso dos veces: en la telemetria del mapa y en
   * la lista de activos, y las dos veces se descubrio mirando la consola
   * de un usuario, no probando.
   */
  const culpables = archivos(SRC)
    .filter((archivo) => !PERMITIDOS.has(relative(SRC, archivo).replace(/\\/g, "/")))
    .flatMap((archivo) => {
      const encontrados = readFileSync(archivo, "utf8").match(LLAMADA_PROPIA) || []

      return encontrados.map((trozo) => `${relative(SRC, archivo)}: ${trozo.trim()}`)
    })

  assert.deepEqual(
    culpables,
    [],
    `Usá pedirAutenticado() en vez de fetch():\n  ${culpables.join("\n  ")}`,
  )
})
