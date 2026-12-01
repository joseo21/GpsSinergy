import { avisarPedido, causaDeError, esPedidoCortado } from "../../utils/red/pedidoCortado.js"
import { ref, shallowRef } from "vue"
import { empresasACargar } from "../reports/empresasACargar.js"

import { createApiAuthAdapter } from "../auth/apiAuthAdapter.js"
import { recargarAcceso } from "../access/apiAccessAdapter.js"

/**
 * Etiquetas de flota contra /api/asset-tags.
 *
 * Por que existe: la tabla `asset_tags` ya mandaba de verdad. El alcance
 * "por etiquetas" de un acceso se resuelve en SQL contra
 * `device_asset_tags`, y /api/assets venia devolviendo `assetTagIds`
 * reales. Lo unico que faltaba era el catalogo, asi que el frontend
 * dibujaba las etiquetas de su semilla ("Faena Norte", "Contratistas")
 * con ids inventados: al limitar un usuario por etiquetas se guardaban
 * ids que no existen y el alcance no limitaba nada.
 *
 * El catalogo arranca vacio porque en la base no hay ninguna etiqueta
 * creada todavia. Es el estado real: antes se veian seis que no
 * existian.
 *
 * Se piden por empresa porque el endpoint valida el tenant pedido contra
 * los accesos del usuario. Un usuario con varias empresas necesita las
 * de todas a la vez: el panel de permisos muestra un acceso por empresa
 * en la misma pantalla.
 *
 * La lista de empresas sale de los accesos de la sesion y no del
 * adaptador de acceso: asi no importa cual de los dos cargue primero, y
 * para un superadmin la API ya sintetiza un acceso por cada empresa.
 */

const { usuario, pedirAutenticado } = createApiAuthAdapter()

const assetTags = shallowRef([])
const cargando = ref(false)
const error = ref(null)

const normalizeKey = (value) => String(value ?? "")

const normalizarEtiqueta = (etiqueta = {}) => ({
  ...etiqueta,
  id: normalizeKey(etiqueta.id),
  companyId: normalizeKey(etiqueta.companyId),
  applicationId: normalizeKey(etiqueta.applicationId),
  name: String(etiqueta.name || "").trim(),
  active: etiqueta.active !== false,
})

const ordenarPorNombre = (lista) => {
  return [...lista].sort((a, b) => {
    return a.name.localeCompare(b.name, "es", { sensitivity: "base" })
  })
}

/**
 * Reemplaza una etiqueta en la lista sin recargar el catalogo entero.
 * `null` la saca.
 */
const reemplazar = (id, etiqueta) => {
  const buscado = normalizeKey(id)
  const resto = assetTags.value.filter((item) => normalizeKey(item.id) !== buscado)

  assetTags.value = etiqueta ? ordenarPorNombre([...resto, normalizarEtiqueta(etiqueta)]) : resto

  return etiqueta ? assetTags.value.find((item) => normalizeKey(item.id) === buscado) : null
}

/**
 * Una empresa caida no vacia las demas: con Promise.all, un 403 en una
 * sola dejaba el selector de etiquetas vacio para todas.
 */
export const recargarEtiquetas = async () => {
  // La empresa de la DIRECCION, no todas (23-11-2026): ver empresasACargar.js.
  const empresas = empresasACargar(usuario.value?.accesses)

  if (!empresas.length) {
    assetTags.value = []

    return assetTags.value
  }

  cargando.value = true
  error.value = null

  const respuestas = await Promise.allSettled(
    empresas.map((companyId) => {
      return pedirAutenticado(`/api/asset-tags?companyId=${encodeURIComponent(companyId)}`)
    }),
  )

  const fallos = []
  // Los pedidos CORTADOS (se cambio de pantalla o se recargo) no son fallas.
  let cortados = 0
  const etiquetas = []

  respuestas.forEach((respuesta, indice) => {
    if (respuesta.status === "fulfilled") {
      etiquetas.push(...(respuesta.value || []).map(normalizarEtiqueta))
    } else {
      if (esPedidoCortado(respuesta.reason)) cortados += 1
      else fallos.push(`${empresas[indice]}: ${causaDeError(respuesta.reason)}`)
    }
  })

  if (fallos.length + cortados === empresas.length) {
    // Todos fallaron: si fue por un corte no hay nada que avisar.
    if (fallos.length) {
      error.value = fallos.join(" | ")
      console.error(`[etiquetas] no se pudieron cargar: ${error.value}`)
    }
  } else {
    if (fallos.length) console.warn(`[etiquetas] empresas sin catalogo: ${fallos.join(" | ")}`)
    assetTags.value = ordenarPorNombre(etiquetas)
  }

  cargando.value = false

  return assetTags.value
}

export const createApiAssetTagsAdapter = () => {
  const createAssetTag = async (tag = {}) => {
    const name = String(tag.name || "").trim()

    if (!name) return null

    try {
      const creada = await pedirAutenticado("/api/asset-tags", {
        method: "POST",
        body: JSON.stringify({
          name,
          color: tag.color || null,
          companyId: normalizeKey(tag.companyId) || null,
        }),
      })

      return reemplazar(creada.id, creada)
    } catch (e) {
      error.value = e.message
      avisarPedido("[etiquetas] no se pudo crear:", e)

      return null
    }
  }

  const updateAssetTag = async (assetTagId, changes = {}) => {
    const cuerpo = {}

    if ("name" in changes) {
      const name = String(changes.name || "").trim()

      // Un nombre vacio borraria la etiqueta de la vista sin querer: el
      // mock lo ignoraba y aca tambien se ignora, no se manda.
      if (!name) return null

      cuerpo.name = name
    }

    if ("color" in changes) cuerpo.color = changes.color || null
    if ("active" in changes) cuerpo.active = changes.active !== false

    if (!Object.keys(cuerpo).length) return null

    try {
      const actualizada = await pedirAutenticado(`/api/asset-tags/${assetTagId}`, {
        method: "PATCH",
        body: JSON.stringify(cuerpo),
      })

      return reemplazar(actualizada.id, actualizada)
    } catch (e) {
      error.value = e.message
      avisarPedido("[etiquetas] no se pudo actualizar:", e)

      return null
    }
  }

  /**
   * El borrado arrastra las asignaciones a equipos y los alcances de
   * acceso que la usaban, asi que despues hay que recargar activos y
   * accesos: lo que el usuario ve depende de eso.
   */
  const deleteAssetTag = async (assetTagId) => {
    try {
      await pedirAutenticado(`/api/asset-tags/${assetTagId}`, { method: "DELETE" })
      reemplazar(assetTagId, null)
      await recargarAcceso()

      return true
    } catch (e) {
      error.value = e.message
      avisarPedido("[etiquetas] no se pudo eliminar:", e)

      return false
    }
  }

  return {
    assetTags,
    cargando,
    error,
    recargarEtiquetas,
    createAssetTag,
    updateAssetTag,
    deleteAssetTag,
  }
}
