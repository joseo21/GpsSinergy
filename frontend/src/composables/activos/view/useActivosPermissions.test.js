/*
 * QUIEN VE CADA SOLAPA DE FLOTA, Y QUE LA CONFIGURACION YA NO ESTA AHI.
 *
 * El 20-10-2026 las cuatro solapas de configuracion --Etiquetas,
 * Limites, Avanzado y Variables-- se fueron al menu principal. Esta
 * prueba fija las dos mitades:
 *
 *   1. que Flota quede SOLO con lo operativo. La mutacion natural es que
 *      alguien vuelva a empujar una de las cuatro en esta lista --que es
 *      como estaban escritas en CINCO lugares distintos-- y entonces la
 *      solapa reaparece sin pantalla que la dibuje: `FleetSectionContent`
 *      ya no tiene esas ramas, asi que la solapa se veria y al apretarla
 *      no habria nada.
 *   2. que quien decide la configuracion sea `useConfiguracionSections`,
 *      que tiene su propia prueba.
 *
 * Y «Señales» ya no existe: los sensores se configuran en la ficha del
 * vehiculo. Si alguien la vuelve a listar, esto falla y lo dice.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { ref } from "vue"

import { useActivosPermissions } from "./useActivosPermissions.js"

const TODAS = [
  "assets-view",
  "assets-manage",
  "reports-view",
  "geofences-view",
  "geofences-manage",
  "assets-itinerary",
  "maintenance-view",
]

const permisos = (concedidas) => {
  const dadas = new Set(concedidas)
  return (funcion) => dadas.has(funcion)
}

const armar = ({ concedidas = [], admin = false, empresa = "company-001" } = {}) =>
  useActivosPermissions({
    activeCompanyId: ref(empresa),
    canAccessFunction: permisos(concedidas),
    isPlatformAdmin: ref(admin),
  })

test("Flota queda solo con lo operativo: cuatro solapas y ninguna de configuracion", () => {
  const plataforma = armar({ concedidas: TODAS, admin: true })

  assert.deepEqual(
    plataforma.allowedSidebarSections.value,
    ["activos", "reportes", "itinerarios", "geocercas"],
    "hasta el administrador de plataforma --que ve todo-- tiene cuatro solapas: " +
      "las otras cuatro se mudaron a /app/<empresa>/configuracion/...",
  )

  for (const mudada of ["etiquetas", "limites", "avanzado", "variables"]) {
    assert.equal(
      plataforma.allowedSidebarSections.value.includes(mudada),
      false,
      `«${mudada}» se mudó al menú: si vuelve a esta lista, la solapa aparece ` +
        "y no tiene pantalla que la dibuje",
    )
  }
})

test("cada solapa que queda sale de su propio permiso", () => {
  assert.deepEqual(
    armar({ concedidas: ["assets-view"] }).allowedSidebarSections.value,
    ["activos"],
    "con solo ver la flota no se gana ninguna otra solapa",
  )

  assert.deepEqual(
    armar({ concedidas: ["reports-view"] }).allowedSidebarSections.value,
    ["reportes"],
    "los informes no arrastran la lista de activos",
  )

  assert.deepEqual(
    armar({ concedidas: ["geofences-view", "assets-itinerary"] }).allowedSidebarSections.value,
    ["itinerarios", "geocercas"],
    "el orden es el de la tira de solapas, no el de los permisos",
  )
})

test("ser administrador de plataforma no agrega ninguna solapa por su cuenta", () => {
  /*
   * `canAccessFunction` va simulada y contesta NO a todo, asi que lo que
   * mide este caso es lo que la condicion de admin agrega por si sola:
   * nada. Hasta el 20-10-2026 agregaba dos --«avanzado» y «variables»--
   * y por eso el administrador de plataforma tenia solapas que no salian
   * de ningun permiso. Ahora esas dos son pantallas del menu.
   */
  const solo = armar({ concedidas: [], admin: true })

  assert.deepEqual(
    solo.allowedSidebarSections.value,
    [],
    "sin ningun permiso concedido no hay solapa, ni siquiera para la plataforma",
  )
})

test("la solapa «Señales» ya no se ofrece a nadie", () => {
  for (const admin of [false, true]) {
    const { allowedSidebarSections } = armar({
      concedidas: ["assets-view", "assets-manage", "reports-view"],
      admin,
    })
    assert.equal(
      allowedSidebarSections.value.includes("senales"),
      false,
      "los sensores se configuran en la ficha del vehículo, no en una pantalla aparte",
    )
  }
})

test("sin empresa activa no hay ninguna solapa de empresa", () => {
  const { allowedSidebarSections } = useActivosPermissions({
    activeCompanyId: ref(""),
    canAccessFunction: permisos(["assets-view", "reports-view"]),
    isPlatformAdmin: ref(false),
  })
  assert.deepEqual(allowedSidebarSections.value, [])
})

test("«Agregar activo» pide CREAR, no editar: es lo que exige POST /api/assets", () => {
  const conAccion = (dadas) => (funcion, _empresa, accion) => dadas.includes(`${funcion}:${accion}`)
  const armarCon = (dadas) =>
    useActivosPermissions({
      activeCompanyId: ref("company-001"),
      canAccessFunction: conAccion(dadas),
      isPlatformAdmin: ref(false),
    })

  const edita = armarCon(["assets-manage:edit"])
  assert.equal(edita.canManageAssets.value, true, "edita")
  assert.equal(edita.canCreateAssets.value, false, "pero sin `create` no ve «Agregar activo»: seria un 403")

  const crea = armarCon(["assets-manage:edit", "assets-manage:create"])
  assert.equal(crea.canCreateAssets.value, true)
})
