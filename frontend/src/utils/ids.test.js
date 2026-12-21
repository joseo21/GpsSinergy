import test from "node:test"
import assert from "node:assert/strict"

import {
  MARCA_DE_AVISO,
  idDeEquipo,
  idDeGeocerca,
  idDeGrupoDeGeocercas,
  idDesnudo,
  idsConPrefijoDeUnaPeticion,
  revisarIdDeSalida,
  tienePrefijo,
} from "./ids.js"

test("pela los cuatro prefijos de la API", () => {
  assert.equal(idDesnudo("asset-6"), "6")
  assert.equal(idDesnudo("geofence-3"), "3")
  assert.equal(idDesnudo("group-7"), "7")
  assert.equal(idDesnudo("vehicle-group-2"), "2")
  assert.equal(idDesnudo("company-001"), "1")
})

test("y NO pela lo que no es prefijo + dígitos", () => {
  // El catálogo de informes guarda ids como éste. Una regla que pelara
  // todo lo anterior al primer guion los destrozaría: el ancla y el
  // `\d+` son lo que hace segura la normalización.
  assert.equal(idDesnudo("daily-itinerary"), "daily-itinerary")
  assert.equal(idDesnudo("asset-tag-5"), "asset-tag-5")
  assert.equal(idDesnudo("geofence-x"), "geofence-x")
  assert.equal(idDesnudo("6"), "6")
  assert.equal(idDesnudo("  9  "), "9")
  assert.equal(idDesnudo(null), "")
})

test("el id de un equipo sale del objeto, y NUNCA de deviceId", () => {
  // `deviceId` es el IMEI en esta plataforma, y los dos campos se llaman
  // parecido y traen un número largo. Pedir las alertas con el IMEI no
  // da error: da CERO alertas. Es la mitad del motivo de que esto exista.
  assert.equal(idDeEquipo({ id: "asset-11", dbId: 11, deviceId: "863719067362203" }), "11")
  assert.equal(idDeEquipo({ id: "asset-11", deviceId: "863719067362203" }), "11")
  assert.equal(idDeEquipo("asset-6"), "6")
  assert.equal(idDeEquipo(6), "6")
  assert.equal(idDeEquipo({ nada: 1 }), "")
})

test("el id de una geocerca y el de un grupo", () => {
  assert.equal(idDeGeocerca({ id: "geofence-3", dbId: 3 }), "3")
  assert.equal(idDeGeocerca({ id: "geofence-3" }), "3")
  // `groupId` primero: el listado lo manda al lado de un `id` que sigue
  // siendo `group-7`, para no romper a quien lo usa como clave de lista.
  assert.equal(idDeGrupoDeGeocercas({ id: "group-7", groupId: 7 }), "7")
  assert.equal(idDeGrupoDeGeocercas({ id: "group-7" }), "7")
})

test("tienePrefijo distingue las dos formas", () => {
  assert.ok(tienePrefijo("asset-6"))
  assert.ok(!tienePrefijo("6"))
  assert.ok(!tienePrefijo("daily-itinerary"))
})

/* ── LA PUERTA DE SALIDA ─────────────────────────────────────────── */

test("normaliza un id prefijado en el QUERY", () => {
  const { ruta } = revisarIdDeSalida("/api/alertas?equipo=asset-6&limite=50")
  assert.equal(ruta, "/api/alertas?equipo=6&limite=50")
})

test("y en el CUERPO, por hondo que esté", () => {
  const { opciones } = revisarIdDeSalida("/api/accesses/1", {
    method: "PUT",
    body: JSON.stringify({
      objectScopes: { geofences: { type: "seleccionados", itemIds: ["geofence-3", "4"] } },
    }),
  })
  assert.deepEqual(JSON.parse(opciones.body), {
    objectScopes: { geofences: { type: "seleccionados", itemIds: ["3", "4"] } },
  })
})

test("LA EMPRESA NO SE TOCA: es la única que viaja prefijada por contrato", () => {
  // `company-001` es la forma que `tenant_de` espera. Pelarla rompería
  // cada petición de la plataforma.
  const { ruta } = revisarIdDeSalida("/api/geofences?companyId=company-001")
  assert.equal(ruta, "/api/geofences?companyId=company-001")

  const { opciones } = revisarIdDeSalida("/api/geofences", {
    body: JSON.stringify({ companyId: "company-001", name: "x" }),
  })
  assert.equal(JSON.parse(opciones.body).companyId, "company-001")
})

test("`empresa` TAMBIÉN VIAJA PREFIJADA: es el nombre de Límites, Consumo, Avanzado y los informes", () => {
  // Hasta el 13-11-2026 faltaba en la lista y la puerta la pelaba a «1».
  for (const ruta of [
    "/api/limites-velocidad?empresa=company-001",
    "/api/limites-velocidad/truck?empresa=company-001",
    "/api/combustible?empresa=company-001",
    "/api/umbrales-informe?empresa=company-001",
    "/api/informes/excesos?desde=2026-11-01&hasta=2026-11-02&empresa=company-001",
  ]) {
    assert.deepEqual(idsConPrefijoDeUnaPeticion(ruta), [], `no se marca: ${ruta}`)
    assert.equal(revisarIdDeSalida(ruta).ruta, ruta, `no se toca: ${ruta}`)
  }
  // Y no abre la puerta a lo demás: un equipo en la misma consulta se sigue marcando.
  const hallazgos = idsConPrefijoDeUnaPeticion("/api/informes/excesos?empresa=company-001&equipo=asset-6")
  assert.deepEqual(hallazgos.map((h) => h.campo), ["equipo"])
})

test("LA RUTA NO SE TOCA: su prefijo es el diseño de la API", () => {
  // `/api/assets/asset-6/variables` es una ruta de la propia API y el
  // servidor la pela. Normalizarla sería cambiar el contrato.
  const { ruta } = revisarIdDeSalida("/api/assets/asset-6/variables")
  assert.equal(ruta, "/api/assets/asset-6/variables")
})

test("lo que no es nuestra API no se mira", () => {
  const { ruta } = revisarIdDeSalida("https://nominatim/reverse?q=asset-6")
  assert.equal(ruta, "https://nominatim/reverse?q=asset-6")
})

test("un cuerpo que no es JSON no revienta", () => {
  const fd = { body: "------x\r\nContenido" }
  const { opciones } = revisarIdDeSalida("/api/informes/subir", fd)
  assert.equal(opciones.body, fd.body)
})

test("LOS CAMPOS OPACOS NO SE TOCAN, y lo encontró una prueba", () => {
  // `planned_routes.geofence_id` es una columna `text` que se devuelve
  // verbatim y que el frontend compara contra el `id` de la lista de
  // geocercas, que es `geofence-7`. La primera versión de este control
  // lo pelaba: cambiaba el dato guardado y rompía el calce -- un defecto
  // introducido por el control que venía a evitar defectos.
  const { opciones } = revisarIdDeSalida("/api/planned-routes/r1", {
    method: "PUT",
    body: JSON.stringify({ geofenceId: "geofence-7", assetId: "asset-3", name: "x" }),
  })
  const cuerpo = JSON.parse(opciones.body)
  assert.equal(cuerpo.geofenceId, "geofence-7")
  assert.equal(cuerpo.assetId, "asset-3")
})

test("y son opacos SOLO en su ruta", () => {
  // Va por (ruta, campo) y no por nombre: `assetId` acá es opaco y en
  // otro endpoint podría ser un número de verdad.
  const { opciones } = revisarIdDeSalida("/api/otra-cosa", {
    body: JSON.stringify({ assetId: "asset-3" }),
  })
  assert.equal(JSON.parse(opciones.body).assetId, "3")
})

test("el detector es una lista, y es la única definición de la regla", () => {
  const hallazgos = idsConPrefijoDeUnaPeticion(
    "/api/alertas?equipo=asset-6&companyId=company-001",
    JSON.stringify({ itemIds: ["geofence-3"], companyId: "company-001" }),
  )
  assert.deepEqual(
    hallazgos.map((h) => `${h.donde}:${h.campo}=${h.valor}`),
    ["query:equipo=asset-6", "cuerpo:itemIds[0]=geofence-3"],
  )
})

test("el aviso lleva la MARCA con que el vigilante lo encuentra", () => {
  // Es el contrato entre la puerta de salida y los arneses, y sale de un
  // problema de diseño: si la puerta NORMALIZA, el cable va limpio y un
  // vigilante que mirara las peticiones no vería nunca nada. La señal es
  // este aviso, no la petición.
  const dichos = []
  const antes = console.error
  console.error = (m) => dichos.push(String(m))
  try {
    revisarIdDeSalida("/api/alertas?equipo=asset-99999")
  } finally {
    console.error = antes
  }
  assert.equal(dichos.length, 1)
  assert.ok(dichos[0].startsWith(MARCA_DE_AVISO), dichos[0])
  assert.match(dichos[0], /equipo = «asset-99999»/)
})

test("la última empresa viaja prefijada a SU preferencia, y solo a esa", () => {
  // `user_preferences` la guarda tal cual y se compara contra el `companyId`
  // de los accesos («company-001»): desnuda no calzaría con ninguna empresa.
  const { opciones } = revisarIdDeSalida("/api/me/preferences/ultima-empresa", {
    method: "PUT",
    body: JSON.stringify({ value: "company-001" }),
  })
  assert.equal(JSON.parse(opciones.body).value, "company-001")
  const otra = revisarIdDeSalida("/api/me/preferences/otra-cosa", {
    method: "PUT",
    body: JSON.stringify({ value: "asset-3" }),
  })
  assert.equal(JSON.parse(otra.opciones.body).value, "3")
})
