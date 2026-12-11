/*
 * QUIEN VE CADA PANTALLA DE CONFIGURACION, Y QUE EL MENU Y LA PANTALLA
 * NO SE PUEDAN SEPARAR.
 *
 * Las cuatro pantallas se mudaron de las solapas de Flota al menu
 * principal el 20-10-2026. La lista vive en UN archivo justamente
 * porque antes estaba escrita en cinco, y de las cinco una se olvido:
 * «Limites» quedo listada en dos y la solapa no aparecia, asi que la
 * pantalla era INALCANZABLE desde la interfaz.
 *
 * Lo que esta prueba fija, en orden de importancia:
 *
 *   1. que Avanzado y Variables sean de la cuenta de plataforma Y NADA
 *      MAS. La mutacion natural es colgarlas de un permiso --que es
 *      donde estuvo «Avanzado» hasta el 15-10-2026-- y una prueba que
 *      solo mirara el caso del administrador pasaria igual, porque el
 *      administrador de plataforma pasa siempre. Por eso el caso que
 *      importa es el usuario de empresa CON TODOS LOS PERMISOS
 *      CONCEDIDOS.
 *   2. que Limites salga de `assets-manage:edit` y no de `reports-view`,
 *      que es lo que pedia la solapa. Lo decide la API: guardar un
 *      limite exige `assets-manage:edit`, asi que con el permiso viejo
 *      un usuario de informes entraba y recibia 403 al guardar.
 *   3. que toda ruta cuelgue de `/app/<empresa>/`, porque
 *      `empresaActiva()` saca la empresa del path y sin eso Limites y
 *      Avanzado no piden nada.
 */
import assert from "node:assert/strict"
import test from "node:test"

import {
  SECCIONES_DE_CONFIGURACION,
  rutaDeConfiguracion,
  seccionDeConfiguracion,
  seccionesPermitidas,
} from "./useConfiguracionSections.js"

const TODO_CONCEDIDO = {
  canManageAssets: true,
  canViewAssetTags: true,
  isPlatformAdmin: false,
}

const claves = (lista) => lista.map((seccion) => seccion.clave)

test("Variables es de la plataforma; Avanzado lo abre tambien quien administra la flota", () => {
  const empresa = seccionesPermitidas({ empresaId: "company-001", permisos: TODO_CONCEDIDO })

  // Desde el 11-12-2026 Avanzado tiene «Considerar sin reporte después de»,
  // que es de la empresa: lo abre `assets-manage:edit` y ve solo esa tarjeta.
  assert.equal(claves(empresa).includes("avanzado"), true, "un administrador de la flota abre Avanzado")
  const soloVer = seccionesPermitidas({
    empresaId: "company-001",
    permisos: { ...TODO_CONCEDIDO, canManageAssets: false },
  })
  assert.equal(claves(soloVer).includes("avanzado"), false, "quien solo ve la flota no")

  for (const soloPlataforma of ["variables"]) {
    assert.equal(
      claves(empresa).includes(soloPlataforma),
      false,
      `un usuario de empresa con TODOS los permisos concedidos no puede ver «${soloPlataforma}»: ` +
        "no es un permiso que se pueda conceder desde el módulo de usuarios",
    )
  }

  const plataforma = seccionesPermitidas({
    empresaId: "company-001",
    permisos: { ...TODO_CONCEDIDO, isPlatformAdmin: true },
  })

  assert.deepEqual(
    claves(plataforma),
    ["limites", "etiquetas", "alertas", "variables", "avanzado"],
    "el administrador de plataforma ve las cinco, en el orden de la barra",
  )
})

test("Límites sale de assets-manage:edit y no de reports-view", () => {
  const soloInformes = seccionesPermitidas({
    empresaId: "company-001",
    permisos: { canManageAssets: false, canViewAssetTags: true, isPlatformAdmin: false },
  })

  assert.equal(
    claves(soloInformes).includes("limites"),
    false,
    "quien no puede administrar la flota no puede guardar un límite: la API " +
      "le contesta 403, así que ofrecerle la pantalla es ofrecerle un error",
  )

  const administraFlota = seccionesPermitidas({
    empresaId: "company-001",
    permisos: { canManageAssets: true, canViewAssetTags: false, isPlatformAdmin: false },
  })

  /*
   * «Alertas» viene con «Límites» porque las dos salen del MISMO
   * permiso, `assets-manage:edit`: configurar por qué cosas avisa la
   * flota es de quien administra la flota. Mirar las alertas es otra
   * cosa y vive en Operación con `assets-view`.
   */
  assert.deepEqual(
    claves(administraFlota),
    ["limites", "alertas", "avanzado"],
    "y quien sí la administra ve Límites, Alertas y Avanzado (el umbral de sin reporte), sin arrastrar Etiquetas",
  )
})

test("Etiquetas se ve con assets-view", () => {
  const soloVer = seccionesPermitidas({
    empresaId: "company-001",
    permisos: { canManageAssets: false, canViewAssetTags: true, isPlatformAdmin: false },
  })

  assert.deepEqual(claves(soloVer), ["etiquetas"], "verlas es `assets-view`; editarlas, no")
})

test("sin empresa no hay ninguna pantalla, ni para la plataforma", () => {
  const sinEmpresa = seccionesPermitidas({
    empresaId: "",
    permisos: { ...TODO_CONCEDIDO, isPlatformAdmin: true },
  })

  assert.deepEqual(
    sinEmpresa,
    [],
    "`empresaActiva()` saca la empresa del path: sin `/app/<empresa>/`, " +
      "Límites y Avanzado no piden nada y la pantalla sale vacía",
  )

  assert.equal(rutaDeConfiguracion("", "limites"), "", "y la ruta tampoco se arma")
})

test("toda ruta cuelga de /app/<empresa>/configuracion/", () => {
  const todas = seccionesPermitidas({
    empresaId: "company-007",
    permisos: { ...TODO_CONCEDIDO, isPlatformAdmin: true },
  })

  assert.equal(todas.length, SECCIONES_DE_CONFIGURACION.length)

  for (const seccion of todas) {
    assert.equal(
      seccion.to,
      `/app/company-007/configuracion/${seccion.ruta}`,
      "la empresa va en el path y no en un parámetro de consulta",
    )
  }
})

test("cada sección se encuentra por su clave, y una inventada no", () => {
  for (const seccion of SECCIONES_DE_CONFIGURACION) {
    assert.equal(seccionDeConfiguracion(seccion.clave)?.clave, seccion.clave)
    assert.ok(seccion.rotulo && seccion.titulo && seccion.descripcion, "y lleva sus textos")
  }

  assert.equal(seccionDeConfiguracion("senales"), null)
  assert.equal(seccionDeConfiguracion(""), null)
})

/*
 * LA REDIRECCION DEL ESPACIO DE TRABAJO GUARDADO depende de que la clave
 * de la seccion siga siendo la de la solapa. Las solapas no tenian URL
 * --la unica era `/app/<empresa>/activos`-- pero el espacio guardado SI
 * guarda `activeSidebarSection`, y en la base hay espacios que dicen
 * «variables», «limites», «avanzado» y «etiquetas». Si alguien renombra
 * una clave, esos espacios dejan de encontrar su pantalla y caen en
 * Activos sin decir nada: esta prueba es lo que lo impide.
 */
test("las cuatro claves de las solapas viejas siguen existiendo", () => {
  for (const clave of ["etiquetas", "limites", "avanzado", "variables"]) {
    assert.ok(
      seccionDeConfiguracion(clave),
      `«${clave}» quedó escrita en espacios de trabajo guardados: la clave no se ` +
        "puede cambiar sin romper su redirección",
    )
  }
})
