import assert from "node:assert/strict"
import test from "node:test"

import {
  CLAVES_SOLO_MAPA,
  CONTEXTOS,
  accionesDelMenu,
} from "./fleetContextMenuActions.js"

const claves = (contexto) => accionesDelMenu({ contexto }).map((a) => a.key)

test("los dos contextos comparten EXACTAMENTE las mismas acciones comunes", () => {
  const panel = claves("panel")
  const mapa = claves("mapa")

  /*
   * La regresion que esto cuida: la lista vivia dentro de
   * FleetContextMenu.vue, y para agregar una opcion solo al mapa habia que
   * duplicarla. Una lista duplicada se desincroniza en el primer cambio y
   * nadie lo nota hasta que falta una opcion en una de las dos pantallas.
   */
  assert.deepEqual(
    panel,
    mapa.filter((k) => !CLAVES_SOLO_MAPA.includes(k)),
    "el panel y el mapa no tienen las mismas acciones comunes",
  )
})

test("el mapa tiene las comunes MAS las suyas, sin perder ninguna", () => {
  const panel = claves("panel")
  const mapa = claves("mapa")

  for (const k of panel) {
    assert.ok(mapa.includes(k), `al mapa le falta la accion comun "${k}"`)
  }
  assert.equal(mapa.length, panel.length + CLAVES_SOLO_MAPA.length)
})

test("las del mapa NO aparecen en el panel", () => {
  // Desde una fila de tabla no habria donde dibujar la ruta.
  for (const k of CLAVES_SOLO_MAPA) {
    assert.ok(!claves("panel").includes(k), `"${k}" no deberia estar en el panel`)
  }
})

test("un contexto desconocido no deja el menu vacio", () => {
  // Un contexto mal escrito tiene que degradar a las comunes, no a nada.
  assert.deepEqual(claves("inventado"), claves("panel"))
  assert.deepEqual(accionesDelMenu().map((a) => a.key), claves("panel"))
  assert.deepEqual(accionesDelMenu({}).map((a) => a.key), claves("panel"))
})

test("toda accion tiene clave y etiqueta, y las claves no se repiten", () => {
  for (const contexto of CONTEXTOS) {
    const acciones = accionesDelMenu({ contexto })

    for (const a of acciones) {
      assert.ok(a.key, `una accion de "${contexto}" no tiene key`)
      assert.ok(a.label, `la accion "${a.key}" no tiene label`)

      for (const hijo of a.children || []) {
        assert.ok(hijo.key, `un submenu de "${a.key}" no tiene key`)
        assert.ok(hijo.label, `un submenu de "${a.key}" no tiene label`)
      }
    }

    const todas = acciones.flatMap((a) => [a.key, ...(a.children || []).map((c) => c.key)])
    assert.equal(new Set(todas).size, todas.length, `claves repetidas en "${contexto}"`)
  }
})

test("«Cómo llegar» esta en el mapa Y en la tabla (30-12-2026, 9ed4cf8d)", () => {
  assert.ok(claves("panel").includes("route-to-geofence"))
  assert.ok(claves("mapa").includes("route-to-geofence"))
})

test("la accion del mapa exige permiso de geocercas", () => {
  const ruta = accionesDelMenu({ contexto: "mapa" }).find((a) => a.key === "route-to-geofence")

  assert.ok(ruta, "falta la accion route-to-geofence")
  assert.equal(ruta.requiresGeofenceView, true)
})
