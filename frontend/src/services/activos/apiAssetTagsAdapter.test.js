import assert from "node:assert/strict"
import test from "node:test"

import { createApiAuthAdapter } from "../auth/apiAuthAdapter.js"
import { createApiAssetTagsAdapter, recargarEtiquetas } from "./apiAssetTagsAdapter.js"

const { usuario } = createApiAuthAdapter()
const { assetTags, error, createAssetTag, updateAssetTag, deleteAssetTag } =
  createApiAssetTagsAdapter()

/**
 * Las etiquetas se piden una vez por empresa, asi que el doble de fetch
 * responde segun la ruta y deja registro de lo que se pidio. `respuestas`
 * mapea un fragmento de ruta a la respuesta; un valor `Error` se lanza
 * como fallo de red.
 */
const conFetch = async (respuestas, prueba) => {
  const fetchOriginal = globalThis.fetch
  const llamadas = []

  globalThis.fetch = async (ruta, opciones = {}) => {
    llamadas.push({ ruta, metodo: opciones.method || "GET", cuerpo: opciones.body })

    const clave = Object.keys(respuestas).find((fragmento) => ruta.includes(fragmento))
    const respuesta = clave === undefined ? null : respuestas[clave]

    if (respuesta instanceof Error) throw respuesta

    if (respuesta === null) {
      return { ok: false, status: 404, json: async () => ({ detail: "no encontrado" }) }
    }

    return { ok: true, status: 200, json: async () => respuesta }
  }

  try {
    await prueba(llamadas)
  } finally {
    globalThis.fetch = fetchOriginal
    usuario.value = null
    assetTags.value = []
    error.value = null
  }
}

const conEmpresas = (...companyIds) => {
  usuario.value = { accesses: companyIds.map((companyId) => ({ companyId })) }
}

const etiqueta = (id, companyId, name) => ({
  id,
  companyId,
  applicationId: companyId.replace("company-", "app-"),
  name,
  color: null,
  active: true,
})

test("sin sesion no se pide nada y el catalogo queda vacio", async () => {
  await conFetch({}, async (llamadas) => {
    usuario.value = null

    assert.deepEqual(await recargarEtiquetas(), [])
    assert.equal(llamadas.length, 0)
  })
})

test("se pide una vez por empresa del usuario y el resultado va ordenado", async () => {
  await conFetch(
    {
      "companyId=company-001": [
        etiqueta("2", "company-001", "Zona sur"),
        etiqueta("1", "company-001", "Faena Norte"),
      ],
      "companyId=company-002": [etiqueta("3", "company-002", "contratistas")],
    },
    async (llamadas) => {
      conEmpresas("company-001", "company-002")

      const etiquetas = await recargarEtiquetas()

      assert.equal(llamadas.length, 2)
      // Ordenado por nombre e ignorando mayusculas: "contratistas" entra
      // entre "Faena Norte" y "Zona sur", no al final.
      assert.deepEqual(
        etiquetas.map((item) => item.name),
        ["contratistas", "Faena Norte", "Zona sur"],
      )
    },
  )
})

test("una empresa repetida en varios accesos se pide una sola vez", async () => {
  await conFetch({ "/api/asset-tags": [] }, async (llamadas) => {
    conEmpresas("company-001", "company-001")

    await recargarEtiquetas()

    assert.equal(llamadas.length, 1)
  })
})

/**
 * Con Promise.all, una empresa caida vaciaba el selector para todas. El
 * catalogo debe quedarse con lo que si respondio.
 */
test("una empresa que falla no borra las etiquetas de las demas", async () => {
  await conFetch(
    {
      "companyId=company-001": [etiqueta("1", "company-001", "Faena Norte")],
      "companyId=company-002": new Error("boom"),
    },
    async () => {
      conEmpresas("company-001", "company-002")

      const etiquetas = await recargarEtiquetas()

      assert.deepEqual(
        etiquetas.map((item) => item.id),
        ["1"],
      )
      assert.equal(error.value, null)
    },
  )
})

test("si fallan todas las empresas se deja el error y no se pisa el catalogo", async () => {
  await conFetch({ "/api/asset-tags": [etiqueta("1", "company-001", "Faena Norte")] }, async () => {
    conEmpresas("company-001")
    await recargarEtiquetas()
  })

  // Segunda vuelta con la red caida: el catalogo previo sobrevive.
  const fetchOriginal = globalThis.fetch
  usuario.value = { accesses: [{ companyId: "company-001" }] }
  assetTags.value = [etiqueta("1", "company-001", "Faena Norte")]
  globalThis.fetch = async () => {
    throw new Error("sin red")
  }

  try {
    await recargarEtiquetas()

    assert.equal(assetTags.value.length, 1)
    assert.match(error.value, /sin red/)
  } finally {
    globalThis.fetch = fetchOriginal
    usuario.value = null
    assetTags.value = []
    error.value = null
  }
})

test("crear manda el nombre recortado y suma la etiqueta al catalogo", async () => {
  await conFetch(
    { "/api/asset-tags": etiqueta("7", "company-001", "Faena Norte") },
    async (llamadas) => {
      const creada = await createAssetTag({ name: "  Faena Norte  ", companyId: "company-001" })

      assert.equal(llamadas[0].metodo, "POST")
      assert.deepEqual(JSON.parse(llamadas[0].cuerpo), {
        name: "Faena Norte",
        color: null,
        companyId: "company-001",
      })
      assert.equal(creada.id, "7")
      assert.deepEqual(
        assetTags.value.map((item) => item.id),
        ["7"],
      )
    },
  )
})

test("crear sin nombre no llega a la API", async () => {
  await conFetch({}, async (llamadas) => {
    assert.equal(await createAssetTag({ name: "   ", companyId: "company-001" }), null)
    assert.equal(llamadas.length, 0)
  })
})

/**
 * Un nombre vacio borraria la etiqueta de la vista sin querer. Se ignora
 * antes de salir a la red, igual que hacia la version en memoria.
 */
test("renombrar con vacio no manda nada", async () => {
  await conFetch({}, async (llamadas) => {
    assert.equal(await updateAssetTag("7", { name: "  " }), null)
    assert.equal(llamadas.length, 0)
  })
})

test("actualizar manda solo los campos presentes y reemplaza en el catalogo", async () => {
  await conFetch(
    { "/api/asset-tags/7": { ...etiqueta("7", "company-001", "Faena Sur"), color: "#f97316" } },
    async (llamadas) => {
      assetTags.value = [etiqueta("7", "company-001", "Faena Norte")]

      const actualizada = await updateAssetTag("7", { name: "Faena Sur", color: "#f97316" })

      assert.equal(llamadas[0].metodo, "PATCH")
      assert.deepEqual(JSON.parse(llamadas[0].cuerpo), {
        name: "Faena Sur",
        color: "#f97316",
      })
      assert.equal(actualizada.name, "Faena Sur")
      assert.equal(assetTags.value.length, 1)
      assert.equal(assetTags.value[0].name, "Faena Sur")
    },
  )
})

test("un cambio sin campos reconocidos no sale a la red", async () => {
  await conFetch({}, async (llamadas) => {
    assert.equal(await updateAssetTag("7", { inventado: true }), null)
    assert.equal(llamadas.length, 0)
  })
})

test("borrar saca la etiqueta del catalogo", async () => {
  await conFetch({ "/api/asset-tags/7": {}, "/api/": {} }, async (llamadas) => {
    assetTags.value = [etiqueta("7", "company-001", "Faena Norte")]

    assert.equal(await deleteAssetTag("7"), true)
    assert.equal(llamadas[0].metodo, "DELETE")
    assert.deepEqual(assetTags.value, [])
  })
})

/**
 * Si el servidor rechaza el borrado, la etiqueta sigue existiendo alla:
 * sacarla de la vista igual dejaria la pantalla mintiendo.
 */
test("un borrado rechazado deja la etiqueta en su lugar", async () => {
  await conFetch({ "/api/asset-tags/7": new Error("403") }, async () => {
    assetTags.value = [etiqueta("7", "company-001", "Faena Norte")]

    assert.equal(await deleteAssetTag("7"), false)
    assert.equal(assetTags.value.length, 1)
  })
})
