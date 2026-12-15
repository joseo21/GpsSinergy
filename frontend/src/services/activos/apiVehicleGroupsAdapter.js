import { avisarPedido } from "../../utils/red/pedidoCortado.js"
import { ref } from "vue"

import { pedirAutenticado } from "../auth/apiAuthAdapter.js"
import { readJsonStorage, writeJsonStorage } from "../storage/browserStorage.js"

/**
 * Grupos vehiculares contra /api/vehicle-groups.
 *
 * Antes vivian en `localStorage` bajo `sinergy-vehicle-asset-groups`, en
 * el navegador de cada uno. Son un FILTRO DE LOS REPORTES, asi que "el
 * reporte del grupo Norte" significaba una cosa distinta segun quien lo
 * corriera, y eso no se nota mirando el reporte.
 *
 * Los refs son de modulo: el encabezado y la vista de Activos usan el
 * mismo composable y tienen que ver la misma lista.
 */

const VEHICLE_GROUPS_STORAGE_KEY = "sinergy-vehicle-asset-groups"
const IMPORT_FLAG_KEY = "sinergy-vehicle-asset-groups.importados"

const groupsByCompanyId = ref({})
const cargando = ref(false)
const error = ref(null)

const cargasPorEmpresa = new Map()

const normalizeId = (value) => String(value ?? "").trim()

const normalizeGroup = (group = {}, companyId = "") => {
  return {
    id: normalizeId(group.id),
    name: String(group.name ?? "").trim(),
    description: String(group.description ?? "").trim(),
    assetIds: Array.isArray(group.assetIds) ? group.assetIds.map(normalizeId) : [],
    active: group.active !== false,
    companyId: group.companyId || companyId,
    managed: true,
  }
}

const setCompanyGroups = (companyId, grupos) => {
  groupsByCompanyId.value = {
    ...groupsByCompanyId.value,
    [normalizeId(companyId)]: grupos,
  }
}

export const recargarGruposVehiculares = async (companyId) => {
  const empresa = normalizeId(companyId)

  if (!empresa) return []

  cargando.value = true
  error.value = null

  try {
    const consulta = new URLSearchParams({ companyId: empresa })
    const filas = (await pedirAutenticado(`/api/vehicle-groups?${consulta}`)) || []

    setCompanyGroups(
      empresa,
      filas.map((grupo) => normalizeGroup(grupo, empresa)),
    )
  } catch (e) {
    error.value = e.message
    avisarPedido("[grupos] no se pudieron cargar:", e)
  } finally {
    cargando.value = false
  }

  return groupsByCompanyId.value[empresa] || []
}

/**
 * Sube una sola vez los grupos que quedaron en este navegador.
 *
 * Lo guardado no esta en ninguna base, asi que sin esto se perderia sin
 * que nadie se entere. Se hace una vez por navegador y por empresa, y el
 * indice unico de nombre del servidor se encarga del resto: si dos
 * personas suben su copia, la segunda no duplica -- el 409 se ignora a
 * proposito, no es un error que el usuario deba ver.
 */
const importarGruposLocales = async (companyId) => {
  const empresa = normalizeId(companyId)
  const yaImportadas = readJsonStorage(IMPORT_FLAG_KEY, {})

  if (!empresa || yaImportadas[empresa]) return

  const locales = readJsonStorage(VEHICLE_GROUPS_STORAGE_KEY, {})
  const delContexto = Array.isArray(locales?.[empresa]) ? locales[empresa] : []

  writeJsonStorage(IMPORT_FLAG_KEY, { ...yaImportadas, [empresa]: true })

  if (!delContexto.length) return

  for (const grupo of delContexto) {
    const nombre = String(grupo?.name ?? "").trim()

    if (!nombre) continue

    try {
      await pedirAutenticado("/api/vehicle-groups", {
        method: "POST",
        body: JSON.stringify({
          name: nombre,
          description: grupo.description || null,
          companyId: empresa,
          assetIds: Array.isArray(grupo.assetIds) ? grupo.assetIds : [],
        }),
      })
    } catch (e) {
      // Un nombre repetido significa que otro ya lo subio: es el
      // resultado esperado, no una falla que valga interrumpir.
      if (!String(e.message || "").includes("Ya existe")) {
        avisarPedido(`[grupos] no se pudo importar "${nombre}":`, e)
      }
    }
  }

  console.info(`[grupos] se importaron ${delContexto.length} grupos locales de ${empresa}`)
}

export const asegurarGruposVehiculares = (companyId) => {
  const empresa = normalizeId(companyId)

  if (!empresa) return Promise.resolve([])

  if (!cargasPorEmpresa.has(empresa)) {
    cargasPorEmpresa.set(
      empresa,
      importarGruposLocales(empresa).then(() => recargarGruposVehiculares(empresa)),
    )
  }

  return cargasPorEmpresa.get(empresa)
}

/**
 * Al ABRIR una pantalla que filtra por grupo (15-12-2026): la primera vez,
 * como `asegurar` (importa lo local y trae); las siguientes, vuelve a pedir
 * la lista. Antes se pedia UNA vez por sesion, asi que un grupo que creo otra
 * persona no aparecia hasta recargar la pagina.
 */
export const refrescarGruposVehiculares = (companyId) => {
  const empresa = normalizeId(companyId)
  if (!empresa) return Promise.resolve([])
  return cargasPorEmpresa.has(empresa)
    ? recargarGruposVehiculares(empresa)
    : asegurarGruposVehiculares(empresa)
}

export const createApiVehicleGroupsAdapter = () => {
  const getCompanyGroups = (companyId) => {
    return groupsByCompanyId.value[normalizeId(companyId)] || []
  }

  const createGroup = async ({ companyId, name, description, assetIds } = {}) => {
    const creado = await pedirAutenticado("/api/vehicle-groups", {
      method: "POST",
      body: JSON.stringify({
        name,
        description: description || null,
        companyId: normalizeId(companyId),
        assetIds: assetIds || [],
      }),
    })

    await recargarGruposVehiculares(companyId)

    return creado ? normalizeGroup(creado, companyId) : null
  }

  const updateGroup = async (groupId, cambios = {}, companyId) => {
    const actualizado = await pedirAutenticado(`/api/vehicle-groups/${groupId}`, {
      method: "PATCH",
      body: JSON.stringify(cambios),
    })

    await recargarGruposVehiculares(companyId)

    return actualizado ? normalizeGroup(actualizado, companyId) : null
  }

  const deleteGroup = async (groupId, companyId) => {
    await pedirAutenticado(`/api/vehicle-groups/${groupId}`, { method: "DELETE" })
    await recargarGruposVehiculares(companyId)
  }

  return {
    groupsByCompanyId,
    cargando,
    error,
    getCompanyGroups,
    recargar: recargarGruposVehiculares,
    createGroup,
    updateGroup,
    deleteGroup,
  }
}
