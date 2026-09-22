import assert from "node:assert/strict"
import test from "node:test"
import { readFileSync, readdirSync, statSync } from "node:fs"
import { dirname, join, relative } from "node:path"
import { fileURLToPath } from "node:url"

import { MIN_FLEET_PANEL_WIDTH } from "./fleetPanelSizes.js"

/* El panel y sus pestanas son componentes, no composables. */
const SRC = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..")
const COMPONENTES = join(SRC, "components", "activos")
const PANEL = join(COMPONENTES, "fleet", "FleetListPanel.vue")

/* Los cortes que trae Tailwind para container queries, en px. */
const CORTES = {
  "3xs": 256,
  "2xs": 288,
  xs: 320,
  sm: 384,
  md: 448,
  lg: 512,
  xl: 576,
  "2xl": 672,
  "3xl": 768,
  "4xl": 896,
}

const archivos = (carpeta) => {
  return readdirSync(carpeta).flatMap((nombre) => {
    const completo = join(carpeta, nombre)

    if (statSync(completo).isDirectory()) return archivos(completo)

    return nombre.endsWith(".vue") ? [completo] : []
  })
}

const variantes = () => {
  return archivos(COMPONENTES).flatMap((archivo) => {
    const texto = readFileSync(archivo, "utf8")

    return [...texto.matchAll(/@(max-)?([0-9a-z]+|\[\d+px\])\/panel:/g)].map((m) => ({
      archivo: relative(COMPONENTES, archivo),
      max: Boolean(m[1]),
      corte: m[2],
      texto: m[0],
    }))
  })
}

const enPixeles = (corte) => {
  const arbitrario = corte.match(/^\[(\d+)px\]$/)

  return arbitrario ? Number(arbitrario[1]) : CORTES[corte]
}

test("todo corte del panel existe: un nombre inventado no genera CSS", () => {
  /*
   * Una variante mal escrita no rompe el build ni da aviso: Tailwind
   * simplemente no emite nada y la clase no hace NADA. El bloque se ve
   * bien en el ancho en que uno lo probo y sigue roto en los demas.
   */
  const inventados = variantes().filter((v) => enPixeles(v.corte) === undefined)

  assert.deepEqual(
    inventados.map((v) => `${v.archivo}: ${v.texto}`),
    [],
  )
})

test("ningun corte queda por debajo del ancho minimo del panel", () => {
  /*
   * `@max-xs/panel:` son los anchos menores a 320 px. Con el panel
   * limitado a 320, esa regla no se activa nunca: parece que el bloque
   * tiene un modo angosto y en realidad no lo tiene. Paso tal cual con
   * las tarjetas de metricas.
   */
  const muertos = variantes().filter((v) => {
    const px = enPixeles(v.corte)

    return v.max ? px <= MIN_FLEET_PANEL_WIDTH : px < MIN_FLEET_PANEL_WIDTH
  })

  assert.deepEqual(
    muertos.map((v) => `${v.archivo}: ${v.texto} (${enPixeles(v.corte)}px)`),
    [],
  )
})

test("el panel declara el contenedor que todas esas clases nombran", () => {
  // Sin `@container/panel` en la raiz, cada `@.../panel:` se resuelve
  // contra el contenedor mas cercano -- o contra ninguno -- y no pasa
  // nada. Es la pieza de la que cuelga todo lo demas.
  const panel = readFileSync(PANEL, "utf8")

  assert.ok(panel.includes("@container/panel"), "FleetListPanel perdio @container/panel")
})
