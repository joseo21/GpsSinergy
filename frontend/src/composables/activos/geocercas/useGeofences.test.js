import assert from "node:assert/strict"
import test from "node:test"

import { createApiAuthAdapter } from "../../../services/auth/apiAuthAdapter.js"
import { recargarGeocercas } from "../../../services/activos/apiGeofencesAdapter.js"
import { useGeofences } from "./useGeofences.js"

const { usuario } = createApiAuthAdapter()

const COMPANY = "company-001"

const circulo = (index, extra = {}) => ({
  id: `geofence-${index}`,
  name: `Geocerca ${index}`,
  type: "circle",
  companyId: COMPANY,
  color: "#FF6600",
  groupName: "",
  assetIds: [],
  center: {
    lat: -33.44 + index * 0.001,
    lng: -70.66 + index * 0.001,
  },
  radius: 100 + index,
  ...extra,
})

/**
 * Servidor de mentira con estado: guarda geocercas y grupos, y responde
 * como la API real. Asi las pruebas ejercitan el camino completo del
 * composable -- normalizar, mandar, releer -- en vez de un fetch mudo.
 */
const conServidor = async (inicial, prueba) => {
  const fetchOriginal = globalThis.fetch
  const estado = {
    geocercas: [...(inicial?.geocercas || [])],
    grupos: [...(inicial?.grupos || [])],
    peticiones: [],
  }

  let siguienteId = 100

  globalThis.fetch = async (ruta, opciones = {}) => {
    const metodo = opciones.method || "GET"
    const cuerpo = opciones.body ? JSON.parse(opciones.body) : null

    estado.peticiones.push({ ruta, metodo, cuerpo })

    const json = (valor, status = 200) => ({ ok: true, status, json: async () => valor })

    if (ruta.includes("/api/geofences/import")) {
      const creadas = (cuerpo.geofences || []).map((g) => ({
        ...g,
        id: `geofence-${(siguienteId += 1)}`,
        companyId: COMPANY,
      }))
      estado.geocercas.push(...creadas)

      return json({ creadas: creadas.length, errores: [], geofences: creadas })
    }

    if (ruta.includes("/api/geofence-groups")) {
      if (metodo === "GET") return json(estado.grupos)

      if (metodo === "POST") {
        const grupo = { id: `group-${(siguienteId += 1)}`, name: cuerpo.name, order: 0 }
        estado.grupos.push(grupo)

        return json(grupo, 201)
      }

      const id = decodeURIComponent(ruta.split("/api/geofence-groups/")[1].split("?")[0])

      // COMO LA API REAL (tanda 5): un id «derived-…» no existe y da 400. Era
      // el error de produccion del 21-12-2026.
      if (id.startsWith("derived-")) {
        return { ok: false, status: 400, json: async () => ({ detail: "Grupo invalido" }), text: async () => '{"detail":"Grupo invalido"}' }
      }

      if (metodo === "PATCH") {
        const grupo = estado.grupos.find((g) => g.id === id)
        const anterior = grupo?.name || id.replace("derived-", "")

        if (grupo) grupo.name = cuerpo.name
        estado.geocercas = estado.geocercas.map((g) =>
          g.groupName === anterior ? { ...g, groupName: cuerpo.name } : g,
        )

        return json({ ok: true, name: cuerpo.name })
      }

      // DELETE: se va el grupo, las geocercas quedan sin grupo.
      const grupo = estado.grupos.find((g) => g.id === id)
      const nombre = grupo?.name || id.replace("derived-", "")

      estado.grupos = estado.grupos.filter((g) => g.id !== id)
      estado.geocercas = estado.geocercas.map((g) =>
        g.groupName === nombre ? { ...g, groupName: "" } : g,
      )

      return { ok: true, status: 204, json: async () => null }
    }

    if (ruta.includes("/api/geofences")) {
      if (metodo === "GET") return json(estado.geocercas)

      if (metodo === "POST") {
        const creada = { ...cuerpo, id: `geofence-${(siguienteId += 1)}`, companyId: COMPANY }
        estado.geocercas.push(creada)

        return json(creada, 201)
      }

      const id = ruta.split("/api/geofences/")[1].split("?")[0]

      if (metodo === "PATCH") {
        const i = estado.geocercas.findIndex((g) => g.id === id)
        estado.geocercas[i] = { ...estado.geocercas[i], ...cuerpo }

        return json(estado.geocercas[i])
      }

      estado.geocercas = estado.geocercas.filter((g) => g.id !== id)

      return { ok: true, status: 204, json: async () => null }
    }

    return json([])
  }

  usuario.value = { accesses: [{ companyId: COMPANY }] }

  try {
    await recargarGeocercas()
    await prueba(estado)
  } finally {
    globalThis.fetch = fetchOriginal
    usuario.value = null
    await recargarGeocercas()
  }
}

test("createGeofence guarda en el servidor y aparece en la empresa activa", async () => {
  await conServidor(null, async (estado) => {
    const { geofences, createGeofence } = useGeofences({ companyId: COMPANY })

    for (let index = 1; index <= 4; index += 1) {
      assert.ok(await createGeofence(circulo(index)))
    }

    assert.equal(geofences.value.length, 4)
    assert.equal(estado.geocercas.length, 4)
    assert.equal(estado.peticiones.filter((p) => p.metodo === "POST").length, 4)
  })
})

/**
 * El id lo asigna el servidor. Antes lo inventaba el navegador, asi que
 * dos personas podian crear geocercas distintas con el mismo id.
 */
test("el id de una geocerca nueva lo pone el servidor", async () => {
  await conServidor(null, async () => {
    const { createGeofence } = useGeofences({ companyId: COMPANY })

    const creada = await createGeofence(circulo(1, { id: "inventado-por-el-cliente" }))

    assert.notEqual(creada.id, "inventado-por-el-cliente")
    assert.match(creada.id, /^geofence-\d+$/)
  })
})

test("una geocerca sin geometria valida no sale a la red", async () => {
  await conServidor(null, async (estado) => {
    const { createGeofence } = useGeofences({ companyId: COMPANY })

    const antes = estado.peticiones.length

    assert.equal(await createGeofence({ type: "circle", name: "Sin centro" }), null)
    assert.equal(await createGeofence({ type: "polygon", coordinates: [{ lat: 1, lng: 1 }] }), null)
    assert.equal(estado.peticiones.length, antes)
  })
})

test("createGeofence conserva el nombre del grupo", async () => {
  await conServidor(null, async () => {
    const { geofences, geofenceGroups, createGeofence } = useGeofences({ companyId: COMPANY })

    await createGeofence(circulo(1, { groupName: "Faena Norte" }))

    assert.equal(geofences.value[0].groupName, "Faena Norte")
    assert.deepEqual(
      geofenceGroups.value.map((g) => g.name),
      ["Faena Norte"],
    )
    assert.equal(geofenceGroups.value[0].count, 1)
  })
})

test("deleteGeofences borra solo las pedidas", async () => {
  await conServidor({ geocercas: [circulo(1), circulo(2), circulo(3)] }, async (estado) => {
    const { geofences, deleteGeofences } = useGeofences({ companyId: COMPANY })

    const borradas = await deleteGeofences(["geofence-1", "geofence-3"])

    assert.deepEqual(borradas, ["geofence-1", "geofence-3"])
    assert.deepEqual(
      geofences.value.map((g) => g.id),
      ["geofence-2"],
    )
    assert.equal(estado.geocercas.length, 1)
  })
})

test("no se pide el borrado de una geocerca que no esta a la vista", async () => {
  await conServidor({ geocercas: [circulo(1)] }, async (estado) => {
    const { deleteGeofences } = useGeofences({ companyId: COMPANY })

    const antes = estado.peticiones.length

    assert.deepEqual(await deleteGeofences(["geofence-999"]), [])
    assert.equal(estado.peticiones.length, antes)
  })
})

test("createGeofenceGroup crea grupos vacios", async () => {
  await conServidor(null, async (estado) => {
    const { geofenceGroups, createGeofenceGroup } = useGeofences({ companyId: COMPANY })

    const grupo = await createGeofenceGroup("Faena Sur")

    assert.equal(grupo.name, "Faena Sur")
    assert.equal(estado.grupos.length, 1)
    assert.deepEqual(
      geofenceGroups.value.map((g) => g.name),
      ["Faena Sur"],
    )
    assert.equal(geofenceGroups.value[0].count, 0)
  })
})

test("un grupo que ya existe no se crea dos veces", async () => {
  await conServidor(null, async (estado) => {
    const { createGeofenceGroup } = useGeofences({ companyId: COMPANY })

    await createGeofenceGroup("Faena Sur")
    const posts = estado.peticiones.filter((p) => p.metodo === "POST").length

    await createGeofenceGroup("faena sur")

    assert.equal(estado.peticiones.filter((p) => p.metodo === "POST").length, posts)
    assert.equal(estado.grupos.length, 1)
  })
})

/**
 * Borrar un grupo no puede llevarse las geocercas: dibujarlas es el
 * trabajo caro y no habria como recuperarlo.
 */
test("deleteGeofenceGroup conserva las geocercas y las deja sin grupo", async () => {
  await conServidor(
    {
      geocercas: [circulo(1, { groupName: "Faena Norte" }), circulo(2)],
      grupos: [{ id: "group-7", name: "Faena Norte", order: 0 }],
    },
    async (estado) => {
      const { geofences, geofenceGroups, deleteGeofenceGroup } = useGeofences({
        companyId: COMPANY,
      })

      assert.equal(await deleteGeofenceGroup("Faena Norte"), true)

      assert.equal(estado.geocercas.length, 2)
      assert.equal(geofences.value.length, 2)
      assert.deepEqual(
        geofences.value.map((g) => g.groupName),
        ["", ""],
      )
      assert.deepEqual(geofenceGroups.value, [])
    },
  )
})

test("renameGeofenceGroup arrastra a las geocercas del grupo", async () => {
  await conServidor(
    {
      geocercas: [circulo(1, { groupName: "Faena Norte" }), circulo(2, { groupName: "Otro" })],
      grupos: [{ id: "group-7", name: "Faena Norte", order: 0 }, { id: "group-8", name: "Otro", order: 1 }],
    },
    async () => {
      const { geofences, renameGeofenceGroup } = useGeofences({ companyId: COMPANY })

      const renombrado = await renameGeofenceGroup({
        groupIdOrName: "Faena Norte",
        name: "Faena Sur",
      })

      assert.equal(renombrado.name, "Faena Sur")
      assert.deepEqual(geofences.value.map((g) => g.groupName).sort(), ["Faena Sur", "Otro"])
    },
  )
})

test("un grupo que la pantalla solo conocia por nombre se resuelve al id real antes de renombrarlo", async () => {
  await conServidor(
    { geocercas: [circulo(1, { groupName: "PMSR.kml" })] },
    async (estado) => {
      const { renameGeofenceGroup } = useGeofences({ companyId: COMPANY })
      // La importacion creo el grupo en el servidor despues de la ultima lectura.
      estado.grupos.push({ id: "group-9", name: "PMSR.kml", order: 0 })

      const renombrado = await renameGeofenceGroup({ groupIdOrName: "PMSR.kml", name: "PMSR" })

      assert.equal(renombrado?.name, "PMSR")
      const patch = estado.peticiones.find((p) => p.metodo === "PATCH")
      assert.match(patch.ruta, /\/api\/geofence-groups\/group-9$/)
    },
  )
})

test("no se permite renombrar un grupo al nombre de otro", async () => {
  await conServidor(
    { geocercas: [circulo(1, { groupName: "Faena Norte" }), circulo(2, { groupName: "Otro" })] },
    async (estado) => {
      const { renameGeofenceGroup } = useGeofences({ companyId: COMPANY })

      const antes = estado.peticiones.length

      assert.equal(await renameGeofenceGroup({ groupIdOrName: "Faena Norte", name: "Otro" }), null)
      assert.equal(estado.peticiones.length, antes)
    },
  )
})

test("importGeofences manda todo en una sola peticion", async () => {
  await conServidor(null, async (estado) => {
    const { geofences, importGeofences } = useGeofences({ companyId: COMPANY })

    const importadas = await importGeofences([circulo(1), circulo(2), circulo(3)])

    assert.equal(importadas.length, 3)
    assert.equal(geofences.value.length, 3)
    assert.equal(
      estado.peticiones.filter((p) => p.ruta.includes("/api/geofences/import")).length,
      1,
    )
  })
})

test("las geocercas de otra empresa no se muestran", async () => {
  await conServidor(
    { geocercas: [circulo(1), { ...circulo(2), companyId: "company-002" }] },
    async () => {
      const { geofences } = useGeofences({ companyId: COMPANY })

      assert.deepEqual(
        geofences.value.map((g) => g.id),
        ["geofence-1"],
      )
    },
  )
})
