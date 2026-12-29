import assert from "node:assert/strict"
import test from "node:test"
import { nextTick, ref } from "vue"

import { resetWorkspacesForTest, useWorkspaces, WORKSPACES_STORAGE_KEY } from "./useWorkspaces.js"
import { resetWorkspacesServiceForTest } from "../../services/workspaces/apiWorkspacesAdapter.js"
import { resetPreferencesForTest } from "../../services/preferences/apiPreferencesAdapter.js"

/**
 * Los espacios viven en la base, asi que la prueba levanta un servidor de
 * mentira en vez de un localStorage de mentira. Es la unica forma de que
 * la prueba siga valiendo despues de la mudanza.
 */
const crearServidorFalso = ({ usuario = "2", espacios = [] } = {}) => {
  const estado = {
    espacios: espacios.map((espacio, indice) => ({
      id: String(indice + 1),
      userId: usuario,
      ownerName: "Dueño",
      companyId: "company-001",
      name: "Espacio",
      state: {},
      sharedWithUserIds: [],
      ownedByCurrentUser: true,
      sharedWithCurrentUser: false,
      updatedAt: new Date(2026, 0, indice + 1).toISOString(),
      ...espacio,
    })),
    preferencias: {},
    llamadas: [],
  }

  let secuencia = estado.espacios.length

  const responder = (cuerpo, status = 200) => ({
    ok: status < 400,
    status,
    json: async () => cuerpo,
    text: async () => JSON.stringify(cuerpo),
  })

  globalThis.fetch = async (ruta, opciones = {}) => {
    const metodo = opciones.method || "GET"
    const cuerpo = opciones.body ? JSON.parse(opciones.body) : null

    estado.llamadas.push(`${metodo} ${ruta}`)

    if (ruta === "/api/workspaces" && metodo === "GET") {
      return responder(estado.espacios)
    }

    if (ruta === "/api/workspaces" && metodo === "POST") {
      secuencia += 1

      const creado = {
        id: String(secuencia),
        userId: usuario,
        ownerName: "Dueño",
        companyId: cuerpo.companyId || "company-001",
        name: cuerpo.name,
        state: cuerpo.state || {},
        sharedWithUserIds: cuerpo.sharedWithUserIds || [],
        ownedByCurrentUser: true,
        sharedWithCurrentUser: false,
        updatedAt: new Date().toISOString(),
      }

      estado.espacios = [creado, ...estado.espacios]

      return responder(creado, 201)
    }

    if (ruta.startsWith("/api/workspaces/") && metodo === "PATCH") {
      const id = ruta.split("/").pop()
      const actual = estado.espacios.find((espacio) => espacio.id === id)

      if (!actual) return responder({ detail: "no existe" }, 404)
      if (!actual.ownedByCurrentUser) return responder({ detail: "no sos el dueño" }, 403)

      Object.assign(actual, cuerpo, { updatedAt: new Date().toISOString() })
      estado.espacios = [...estado.espacios]

      return responder(actual)
    }

    if (ruta.startsWith("/api/workspaces/") && metodo === "DELETE") {
      const id = ruta.split("/").pop()

      estado.espacios = estado.espacios.filter((espacio) => espacio.id !== id)

      return { ok: true, status: 204, json: async () => null }
    }

    if (ruta === "/api/me/preferences") return responder(estado.preferencias)

    if (ruta.startsWith("/api/me/preferences/")) {
      const clave = decodeURIComponent(ruta.split("/").pop())

      if (metodo === "PUT") {
        estado.preferencias[clave] = cuerpo.value

        return responder({ key: clave, value: cuerpo.value })
      }

      delete estado.preferencias[clave]

      return { ok: true, status: 204, json: async () => null }
    }

    return responder({ detail: `sin ruta: ${metodo} ${ruta}` }, 404)
  }

  return estado
}

const conEntorno = async (callback, opciones = {}) => {
  const ventanaPrevia = globalThis.window
  const fetchPrevio = globalThis.fetch
  const almacenamiento = new Map()

  globalThis.window = {
    localStorage: {
      getItem: (clave) => almacenamiento.get(String(clave)) ?? null,
      setItem: (clave, valor) => almacenamiento.set(String(clave), String(valor)),
      removeItem: (clave) => almacenamiento.delete(String(clave)),
    },
    addEventListener() {},
  }

  const servidor = crearServidorFalso(opciones)

  resetWorkspacesForTest()
  resetWorkspacesServiceForTest()
  resetPreferencesForTest()

  try {
    await callback({ servidor, almacenamiento })
  } finally {
    resetWorkspacesForTest()
    resetWorkspacesServiceForTest()
    resetPreferencesForTest()

    if (ventanaPrevia === undefined) delete globalThis.window
    else globalThis.window = ventanaPrevia

    globalThis.fetch = fetchPrevio
  }
}

const montar = (extra = {}) => {
  return useWorkspaces({
    userId: ref("2"),
    currentRoutePath: ref("/app/company-001/activos"),
    currentRouteName: ref("Activos"),
    currentCompanyId: ref("company-001"),
    currentAssetGroupId: ref(null),
    currentViewSettings: ref({ statusFilter: "moving" }),
    ...extra,
  })
}

/*
 * El arranque encadena varias promesas: cargar espacios y preferencias,
 * migrar lo del navegador y crear el espacio por defecto. Vaciar la cola
 * de microtareas con `setImmediate` es mas honesto que contar `nextTick`,
 * que se queda corto en cuanto se agrega un await.
 */
const esperar = async (veces = 20) => {
  for (let intento = 0; intento < veces; intento += 1) {
    await new Promise((listo) => setImmediate(listo))
    await nextTick()
  }
}

test("entrar sin espacios NO escribe nada", async () => {
  /*
   * Hasta el 11-11-2026 el primer ingreso creaba la «Vista principal»: un
   * POST de un usuario de solo lectura por el solo hecho de entrar, que
   * la verificacion en produccion vio reintentarse en cada carga.
   */
  await conEntorno(async ({ servidor }) => {
    const { workspaces, activeWorkspace } = montar()

    await esperar()

    assert.equal(workspaces.value.length, 0)
    assert.equal(activeWorkspace.value, null)
    assert.deepEqual(
      servidor.llamadas.filter((llamada) => !llamada.startsWith("GET ")),
      [],
      "entrar solo lee",
    )
  })
})

test("sin espacios, guardar la vista crea la «Vista principal» con lo que se ve", async () => {
  await conEntorno(async ({ servidor }) => {
    const { saveCurrentWorkspaceView, workspaces, activeWorkspace } = montar()

    await esperar()
    await saveCurrentWorkspaceView()
    await esperar()

    assert.equal(workspaces.value.length, 1)
    assert.equal(workspaces.value[0].name, "Vista principal")
    assert.equal(activeWorkspace.value.routePath, "/app/company-001/activos")
    assert.equal(servidor.espacios[0].state.viewSettings.statusFilter, "moving")
    assert.equal(servidor.llamadas.filter((llamada) => llamada === "POST /api/workspaces").length, 1)
  })
})

test("guardar la vista manda el estado completo al servidor", async () => {
  await conEntorno(async ({ servidor }) => {
    const { saveCurrentWorkspaceView, activeWorkspaceId } = montar()

    await esperar()
    await saveCurrentWorkspaceView()
    await esperar()
    await saveCurrentWorkspaceView(activeWorkspaceId.value)

    const guardado = servidor.espacios[0]

    assert.equal(guardado.state.viewSettings.statusFilter, "moving")
    assert.equal(guardado.state.routeName, "Activos")
    assert.ok(servidor.llamadas.some((llamada) => llamada.startsWith("PATCH /api/workspaces/")))
  })
})

test("el espacio activo se recuerda como preferencia del usuario", async () => {
  await conEntorno(async ({ servidor }) => {
    const { createWorkspace, activeWorkspaceId } = montar()

    await esperar()
    const creado = await createWorkspace({ name: "Solo vencidas" })

    await esperar()

    assert.equal(activeWorkspaceId.value, creado.id)
    // Una preferencia POR EMPRESA (29-12-2026)
    assert.equal(servidor.preferencias["espacios.activo.company-001"], creado.id)
  })
})

test("cada empresa tiene sus vistas y su vista activa (29-12-2026)", async () => {
  await conEntorno(async () => {
    const empresa = ref("company-001")
    const { createWorkspace, selectWorkspace, workspaces, activeWorkspaceId, saveCurrentWorkspaceView } = montar({ currentCompanyId: empresa })
    await esperar()
    const a1 = await createWorkspace({ name: "Norte" })
    const a2 = await createWorkspace({ name: "Sur" })
    await esperar()
    selectWorkspace(a1.id)
    empresa.value = "company-101"
    await esperar()
    // En la otra empresa no se ven ni se abren las de la primera
    assert.deepEqual(workspaces.value.map((w) => w.name), [])
    assert.equal(activeWorkspaceId.value, null)
    // Guardar ahi crea la suya, no mueve la de la otra empresa
    const b = await saveCurrentWorkspaceView()
    await esperar()
    assert.equal(b.companyId, "company-101")
    assert.deepEqual(workspaces.value.map((w) => w.companyId), ["company-101"])
    // Volver a la primera: sigue su eleccion («Norte»), no la de la otra
    empresa.value = "company-001"
    await esperar()
    assert.equal(activeWorkspaceId.value, a1.id)
    assert.deepEqual(workspaces.value.map((w) => w.name).sort(), ["Norte", "Sur"])
    assert.ok(a2)
  })
})

test("no se puede borrar el ultimo espacio propio", async () => {
  await conEntorno(async ({ servidor }) => {
    const { workspaces, deleteWorkspace, activeWorkspaceId, saveCurrentWorkspaceView } = montar()

    await esperar()
    await saveCurrentWorkspaceView()
    await esperar()
    await deleteWorkspace(activeWorkspaceId.value)
    await esperar()

    assert.equal(workspaces.value.length, 1)
    assert.equal(servidor.espacios.length, 1)
  })
})

test("un espacio compartido se ve pero no se puede modificar", async () => {
  await conEntorno(
    async ({ servidor }) => {
      const { workspaces, renameWorkspace, saveCurrentWorkspaceView } = montar()

      await esperar()

      const compartido = workspaces.value.find((espacio) => espacio.sharedWithCurrentUser)

      assert.ok(compartido)
      assert.equal(await renameWorkspace(compartido.id, "Otro nombre"), null)
      assert.equal(await saveCurrentWorkspaceView(compartido.id), null)
      // Ni siquiera se intento: el dueno es uno solo y se sabe sin preguntar.
      assert.equal(
        servidor.llamadas.some((llamada) =>
          llamada.includes(`PATCH /api/workspaces/${compartido.id}`),
        ),
        false,
      )
    },
    {
      espacios: [
        { id: "1", name: "Mia", ownedByCurrentUser: true },
        {
          id: "9",
          name: "De otro",
          userId: "7",
          ownedByCurrentUser: false,
          sharedWithCurrentUser: true,
        },
      ],
    },
  )
})

test("lo que quedo en el navegador se sube una sola vez", async () => {
  await conEntorno(async ({ servidor, almacenamiento }) => {
    almacenamiento.set(
      WORKSPACES_STORAGE_KEY,
      JSON.stringify([
        {
          id: "viejo-1",
          userId: "2",
          name: "Flota Santiago",
          companyId: "company-001",
          routePath: "/app/company-001/activos",
          routeName: "Activos",
          viewSettings: { statusFilter: "offline" },
        },
      ]),
    )

    const { workspaces } = montar()

    await esperar()

    const migrado = workspaces.value.find((espacio) => espacio.name === "Flota Santiago")

    assert.ok(migrado, "el espacio del navegador tiene que subir")
    assert.equal(migrado.viewSettings.statusFilter, "offline")
    // Y no se crea ademas el "Vista principal" por defecto.
    assert.equal(workspaces.value.length, 1)

    // Segunda vuelta: la misma maquina recarga la pagina. El navegador
    // sigue teniendo su copia vieja, pero el servidor ya tiene el espacio
    // y no se vuelve a subir.
    const creados = servidor.llamadas.filter((llamada) => llamada === "POST /api/workspaces").length

    resetWorkspacesForTest()
    resetWorkspacesServiceForTest()
    resetPreferencesForTest()
    montar()
    await esperar()

    assert.equal(
      servidor.llamadas.filter((llamada) => llamada === "POST /api/workspaces").length,
      creados,
    )
  })
})

test("mirar un espacio no lo abre", async () => {
  /*
   * El aviso de cambios sin guardar necesita el nombre del espacio al que
   * se va ANTES de decidir. Si mirarlo lo abriera, el aviso llegaria
   * tarde: la vista ya estaria pisada.
   */
  await conEntorno(async () => {
    const { resolveWorkspace, createWorkspace, activeWorkspaceId, workspaces } = montar()

    await esperar()

    // Entrar ya no crea uno (11-11-2026): el «otro» se crea a mano.
    await createWorkspace({ name: "Patio" })
    await esperar()
    await createWorkspace({ name: "Taller" })
    await esperar()

    const otro = workspaces.value.find((espacio) => espacio.name !== "Taller")
    const activoAntes = activeWorkspaceId.value

    const mirado = resolveWorkspace(otro.id)

    assert.equal(mirado.name, otro.name)
    assert.equal(activeWorkspaceId.value, activoAntes)
  })
})

test("un espacio que no existe no se resuelve", async () => {
  await conEntorno(async () => {
    const { resolveWorkspace } = montar()

    await esperar()

    assert.equal(resolveWorkspace("no-existe"), null)
  })
})
