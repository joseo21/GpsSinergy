/**
 * NINGÚN TEXTO DEL PDF PUEDE USAR CARACTERES QUE LA FUENTE NO TIENE.
 *
 * jsPDF con las fuentes estandar codifica en WinAnsi (cp1252). Lo que
 * queda fuera sale como basura en el papel, no como un error: el informe
 * se genera, se descarga y recien se ve mirandolo.
 *
 * Paso dos veces en los informes de ralenti:
 *   - el menos tipografico "−" (U+2212) salio como comilla, en la linea
 *     "motor en marcha = motor − ralenti";
 *   - la flecha "▼" (U+25BC) salio como "%1/4" en la variacion del
 *     resumen.
 *
 * Las dos veces lo encontre convirtiendo el PDF a imagen. Esta prueba lo
 * encuentra sin generar nada.
 *
 * Mira SOLO el texto que se dibuja: los comentarios pueden tener los
 * separadores de caja que usan los encabezados de seccion.
 */

import assert from "node:assert/strict"
import { readFileSync, readdirSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"

const AQUI = dirname(fileURLToPath(import.meta.url))
const RAIZ = resolve(AQUI, "../..")

/*
 * No solo los dibujantes: TAMBIEN LOS MODELOS.
 *
 * Los hallazgos y las observaciones se escriben en el modelo y se
 * dibujan en el PDF. Barrer solo los `*Pdf.js` dejaba pasar una flecha
 * "→" en `engineHoursModel.js`, que salio como "!" en medio de una
 * frase del informe (07-10-2026).
 */
const archivosPdf = (carpeta, sufijo) =>
  readdirSync(join(RAIZ, carpeta))
    .filter((n) => n.endsWith(sufijo))
    .map((n) => join(carpeta, n))

const DIBUJANTES = [
  ...archivosPdf("services/reports", "Pdf.js"),
  ...archivosPdf("services/itinerarios", "Pdf.js"),
  ...archivosPdf("utils/reports/engine", "Model.js"),
  ...archivosPdf("utils/reports/daily", "Model.js"),
  ...archivosPdf("utils/reports/speeding", "Model.js"),
  ...archivosPdf("utils/reports/fuel", "Model.js"),
]

/* Fuera los comentarios: ahi los separadores de caja son legitimos. */
const sinComentarios = (texto) =>
  texto.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/\/\/.*$/gm, " ")

const entraEnWinAnsi = (c) => {
  const cp = c.codePointAt(0)
  if (cp <= 0xff && !(cp >= 0x7f && cp <= 0x9f)) return true
  // El tramo 0x80-0x9F de cp1252: comillas, guiones largos, bullet, puntos
  // suspensivos y demas. Son los que SI se pueden usar.
  return "€‚ƒ„…†‡ˆ‰Š‹Œ Ž ‘’“”•–—˜™š›œ žŸ".includes(c)
}

test("los dibujantes de PDF no usan caracteres fuera de la fuente", () => {
  const malos = []

  for (const relativo of DIBUJANTES) {
    const codigo = sinComentarios(readFileSync(join(RAIZ, relativo), "utf8"))

    for (const c of new Set(codigo)) {
      if (!entraEnWinAnsi(c)) {
        const linea = codigo.slice(0, codigo.indexOf(c)).split("\n").length
        malos.push(`${relativo}:${linea} ${JSON.stringify(c)} (U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, "0")})`)
      }
    }
  }

  assert.deepEqual(
    malos,
    [],
    "estos caracteres salen como basura en el PDF:\n  " + malos.join("\n  "),
  )
})

test("y la prueba distingue los que SÍ entran", () => {
  // Si rechazara estos, nadie podria escribir un guion largo ni un "—"
  // de columna vacia, y la prueba se volveria un estorbo que se saltea.
  for (const c of ["—", "–", "…", "•", "á", "ñ", "Ñ", "°", "·", "€"]) {
    assert.ok(entraEnWinAnsi(c), `${c} tendría que estar permitido`)
  }
  for (const c of ["▼", "▲", "−", "✓", "→"]) {
    assert.ok(!entraEnWinAnsi(c), `${c} tendría que estar prohibido`)
  }
})
