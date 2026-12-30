import { computed, unref } from "vue"

import { createApiGeofencesAdapter } from "../../../services/activos/apiGeofencesAdapter.js"
import { getGeofenceColor, removeLegacyGeofenceColorFields } from "../../../utils/geofenceUtils.js"

/**
 * Geocercas de la vista de Activos.
 *
 * Las geocercas viven en el servidor, no en el navegador. Hasta ahora
 * este composable las guardaba en localStorage bajo la clave
 * `sinergy-activos-geofences` y nunca hablaba con la API, aunque el
 * backend ya tenia los endpoints: lo que alguien dibujaba quedaba solo
 * en su maquina, no lo veia nadie mas, y el calculo de eventos de
 * geocerca del servidor no tenia contra que comparar.
 *
 * Lo que sigue aca es la normalizacion y el armado de grupos, que es
 * logica de presentacion: la API entrega los grupos declarados y los
 * derivados (nombres que alguna geocerca menciona), y este composable
 * los junta con su conteo y su color para dibujar el panel.
 *
 * Las operaciones son asincronas porque cada una es una peticion. Las
 * vistas que las llaman esperan el resultado antes de auditar o de
 * refrescar el mapa.
 */

const VALID_GEOFENCE_TYPES = new Set(["circle", "polygon", "route"])

const normalizeGeofenceId = (id) => {
  return String(id ?? "")
}

const createGeofenceGroupId = () => {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `geofence-group-${crypto.randomUUID()}`
  }

  return `geofence-group-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

const normalizeGeofenceGroupName = (geofence = {}) => {
  if (typeof geofence === "string") return geofence.trim()

  return String(
    geofence.groupName || geofence.group || geofence.grupo || geofence.groupLabel || "",
  ).trim()
}

const normalizeGroupNameKey = (value) => {
  return normalizeGeofenceGroupName(value).toLocaleLowerCase("es")
}

const normalizeGeofenceGroup = (group, companyId = "general") => {
  const name = normalizeGeofenceGroupName(group?.name || group?.label || group)

  if (!name) return null

  const resolvedCompanyId = String(group?.companyId || companyId || "general")

  return {
    id: String(group?.id || createGeofenceGroupId()),
    companyId: resolvedCompanyId,
    name,
    createdAt: group?.createdAt || new Date().toISOString(),
    /*
     * LAS CUENTAS LAS MANDA EL SERVIDOR desde la 0056, y se conservan:
     * salen de la tabla de union, así que son las de verdad cuando una
     * geocerca está en VARIOS grupos. Derivarlas de `groupName` --el
     * espejo del primero-- contaría de menos exactamente en el caso que
     * los grupos vinieron a resolver.
     */
    groupId: Number.isFinite(Number(group?.groupId)) ? Number(group.groupId) : null,
    serverCount: Number.isFinite(Number(group?.count)) ? Number(group.count) : null,
    areas: Number.isFinite(Number(group?.areas)) ? Number(group.areas) : null,
    rutas: Number.isFinite(Number(group?.rutas)) ? Number(group.rutas) : null,
  }
}

const isFiniteNumber = (value) => {
  return Number.isFinite(Number(value))
}

const normalizeNumber = (value, fallback = 0) => {
  const numberValue = Number(value)

  return Number.isFinite(numberValue) ? numberValue : fallback
}

const normalizePoint = (point) => {
  if (!point) return null

  const lat = normalizeNumber(point.lat, null)
  const lng = normalizeNumber(point.lng, null)

  if (!isFiniteNumber(lat) || !isFiniteNumber(lng)) return null

  return {
    lat,
    lng,
  }
}

const normalizeCoordinates = (coordinates) => {
  if (!Array.isArray(coordinates)) return []

  return coordinates.map((point) => normalizePoint(point)).filter(Boolean)
}

const normalizeGeofence = (geofence) => {
  if (!geofence || typeof geofence !== "object") return null

  const id = geofence.id
  const type = geofence.type

  if (!id) return null
  if (!VALID_GEOFENCE_TYPES.has(type)) return null

  const color = getGeofenceColor(geofence)
  const cleanGeofence = removeLegacyGeofenceColorFields(geofence)

  const baseGeofence = {
    ...cleanGeofence,
    id,
    type,
    name: String(geofence.name || "Geocerca sin nombre").trim() || "Geocerca sin nombre",
    groupName: normalizeGeofenceGroupName(geofence),
    color,
  }

  if (type === "circle") {
    const center = normalizePoint(geofence.center)
    const radius = normalizeNumber(geofence.radius, 0)

    if (!center) return null
    if (radius <= 0) return null

    return {
      ...baseGeofence,
      center,
      radius,
    }
  }

  if (type === "polygon") {
    const coordinates = normalizeCoordinates(geofence.coordinates)

    if (coordinates.length < 3) return null

    return {
      ...baseGeofence,
      coordinates,
    }
  }

  if (type === "route") {
    const coordinates = normalizeCoordinates(geofence.coordinates)

    if (coordinates.length < 2) return null

    const marcados = normalizeCoordinates(geofence.marcados)

    return {
      ...baseGeofence,
      coordinates,
      ...(marcados.length >= 2 ? { marcados } : {}),
      toleranceMeters: normalizeNumber(geofence.toleranceMeters, 100),
    }
  }

  return null
}

const buildPointKey = (point) => {
  return `${Number(point?.lat || 0).toFixed(7)},${Number(point?.lng || 0).toFixed(7)}`
}

const buildCoordinatesKey = (coordinates = []) => {
  if (!Array.isArray(coordinates)) return ""

  return coordinates.map((point) => buildPointKey(point)).join("|")
}

const buildGeofenceDuplicateKey = (geofence) => {
  const baseKey = [
    String(geofence.companyId || ""),
    String(geofence.type || ""),
    String(geofence.name || "")
      .trim()
      .toLowerCase(),
  ]

  if (geofence.type === "circle") {
    return [
      ...baseKey,
      buildPointKey(geofence.center),
      Math.round(Number(geofence.radius) || 0),
    ].join("::")
  }

  return [...baseKey, buildCoordinatesKey(geofence.coordinates)].join("::")
}

const preferCompanyScopedGeofence = (currentGeofence, nextGeofence) => {
  const currentHasCompany = Boolean(currentGeofence?.companyId)
  const nextHasCompany = Boolean(nextGeofence?.companyId)

  if (nextHasCompany || !currentHasCompany) return nextGeofence

  return currentGeofence
}

const normalizeGeofences = (geofences) => {
  if (!Array.isArray(geofences)) return []

  const geofencesById = new Map()
  const geofencesByContent = new Map()

  geofences
    .map((geofence) => normalizeGeofence(geofence))
    .filter(Boolean)
    .forEach((geofence) => {
      const geofenceId = normalizeGeofenceId(geofence.id)
      const duplicateKey = buildGeofenceDuplicateKey(geofence)
      const previousGeofence = geofencesById.get(geofenceId)
      const previousDuplicateGeofence = geofencesByContent.get(duplicateKey)

      if (
        previousDuplicateGeofence &&
        normalizeGeofenceId(previousDuplicateGeofence.id) !== geofenceId
      ) {
        const nextGeofence = preferCompanyScopedGeofence(previousDuplicateGeofence, geofence)

        geofencesById.delete(normalizeGeofenceId(previousDuplicateGeofence.id))
        geofencesById.set(normalizeGeofenceId(nextGeofence.id), nextGeofence)
        geofencesByContent.set(duplicateKey, nextGeofence)
        return
      }

      if (!previousGeofence) {
        geofencesById.set(geofenceId, geofence)
        geofencesByContent.set(duplicateKey, geofence)
        return
      }

      const nextGeofence = preferCompanyScopedGeofence(previousGeofence, geofence)

      geofencesById.set(geofenceId, nextGeofence)
      geofencesByContent.set(duplicateKey, nextGeofence)
    })

  return Array.from(geofencesById.values())
}

const normalizeGeofenceGroups = (groups = []) => {
  if (!Array.isArray(groups)) return []

  const groupsByKey = new Map()

  groups
    .map((group) => normalizeGeofenceGroup(group))
    .filter(Boolean)
    .forEach((group) => {
      const groupKey = `${group.companyId}::${normalizeGroupNameKey(group.name)}`

      if (!groupsByKey.has(groupKey)) {
        groupsByKey.set(groupKey, group)
      }
    })

  return Array.from(groupsByKey.values())
}

const {
  geocercas,
  grupos,
  cargando,
  error,
  crearGeocerca,
  actualizarGeocerca,
  eliminarGeocerca,
  importarGeocercas,
  revisarImportacion,
  crearGrupo,
  renombrarGrupo,
  eliminarGrupo,
  asignarAGrupo,
} = createApiGeofencesAdapter()

export function useGeofences({ companyId = "general" } = {}) {
  const resolvedCompanyId = computed(() => String(unref(companyId) || "general"))

  const geofences = computed(() => {
    const normalizadas = normalizeGeofences(geocercas.value)

    if (resolvedCompanyId.value === "general") return normalizadas

    return normalizadas.filter((geofence) => {
      return String(geofence.companyId || "") === resolvedCompanyId.value
    })
  })

  /**
   * Junta los grupos declarados en el servidor con los que solo existen
   * porque alguna geocerca los nombra, y le pone a cada uno su conteo y
   * su color. La API ya marca estos ultimos con `derived: true`, pero se
   * recalculan igual: una geocerca creada en esta sesion todavia no
   * aparece en la respuesta del catalogo.
   */
  const geofenceGroups = computed(() => {
    const currentCompanyId = resolvedCompanyId.value
    const groupsByName = new Map()

    normalizeGeofenceGroups(grupos.value)
      .filter((group) => {
        return currentCompanyId === "general" || String(group.companyId || "") === currentCompanyId
      })
      .forEach((group) => {
        groupsByName.set(normalizeGroupNameKey(group.name), {
          ...group,
          // LA DEL SERVIDOR SI LA HAY, y el cero sólo como arranque de
          // la cuenta derivada: un grupo que el servidor dice que tiene
          // doce no puede mostrar las que esta pantalla alcanzó a ver.
          count: group.serverCount ?? 0,
          color: "#102372",
        })
      })

    geofences.value.forEach((geofence) => {
      const groupName = normalizeGeofenceGroupName(geofence)

      if (!groupName) return

      const groupKey = normalizeGroupNameKey(groupName)
      const existingGroup =
        groupsByName.get(groupKey) ||
        normalizeGeofenceGroup({
          id: `derived-${groupName}`,
          companyId: currentCompanyId,
          name: groupName,
        })

      if (!existingGroup) return

      groupsByName.set(groupKey, {
        ...existingGroup,
        // El color sí sale de las geocercas; la cuenta, sólo cuando el
        // servidor no la mandó (un grupo «derivado» de una respuesta
        // vieja todavía en el caché).
        count:
          existingGroup.serverCount ?? Number(existingGroup.count || 0) + 1,
        color: existingGroup.color === "#102372" ? getGeofenceColor(geofence) : existingGroup.color,
      })
    })

    return Array.from(groupsByName.values()).sort((firstGroup, secondGroup) => {
      return firstGroup.name.localeCompare(secondGroup.name, "es", {
        sensitivity: "base",
      })
    })
  })

  const buscarGrupo = (groupIdOrName) => {
    return (
      geofenceGroups.value.find((group) => {
        return (
          normalizeGeofenceId(group.id) === normalizeGeofenceId(groupIdOrName) ||
          normalizeGroupNameKey(group.name) === normalizeGroupNameKey(groupIdOrName)
        )
      }) || null
    )
  }

  const createGeofence = async (geofence) => {
    // Se valida antes de salir a la red: una geocerca sin geometria
    // suficiente la rechaza igual el servidor, pero asi el usuario no
    // espera un viaje de ida y vuelta para saberlo.
    if (!normalizeGeofence({ ...geofence, id: geofence?.id || "temporal" })) return null

    const creada = await crearGeocerca(geofence, resolvedCompanyId.value)

    return creada ? normalizeGeofence(creada) : null
  }

  const updateGeofence = async (updatedGeofence) => {
    if (!updatedGeofence?.id) return null

    const existe = geofences.value.some((geofence) => {
      return normalizeGeofenceId(geofence.id) === normalizeGeofenceId(updatedGeofence.id)
    })

    if (!existe) return null

    const { id, companyId: _companyId, dbId: _dbId, ...cambios } = updatedGeofence
    const actualizada = await actualizarGeocerca(id, cambios)

    return actualizada ? normalizeGeofence(actualizada) : null
  }

  const deleteGeofences = async (geofenceIds = []) => {
    if (!Array.isArray(geofenceIds) || !geofenceIds.length) return []

    const visibles = new Set(
      geofences.value.map((geofence) => normalizeGeofenceId(geofence.id)).filter(Boolean),
    )

    const borrados = []

    // En serie y no en paralelo: son pocas por operacion y cada DELETE
    // toca la misma lista compartida.
    for (const geofenceId of geofenceIds) {
      const id = normalizeGeofenceId(geofenceId)

      if (!id || !visibles.has(id)) continue

      if (await eliminarGeocerca(id)) borrados.push(id)
    }

    return borrados
  }

  const deleteGeofence = async (geofenceId) => {
    return (await deleteGeofences([geofenceId])).length > 0
  }

  const validasParaImportar = (importedGeofences = []) =>
    (Array.isArray(importedGeofences) ? importedGeofences : [])
      .map((geofence) => normalizeGeofence({ ...geofence, id: geofence?.id || "temporal" }))
      .filter(Boolean)

  /** Cuales ya existen, antes de guardar (`duplicadas`, del servidor). */
  const checkGeofenceImport = async (importedGeofences = []) => {
    const validas = validasParaImportar(importedGeofences)
    if (!validas.length) return { duplicadas: [], validas: 0 }
    return (await revisarImportacion(validas, resolvedCompanyId.value)) || null
  }

  const importGeofences = async (importedGeofences = [], { duplicados = "omitir" } = {}) => {
    const validas = validasParaImportar(importedGeofences)

    if (!validas.length) return []

    const respuesta = await importarGeocercas(validas, resolvedCompanyId.value, duplicados)
    const lista = normalizeGeofences(respuesta)
    Object.defineProperty(lista, "resumen", { value: respuesta?.resumen || null, enumerable: false })
    return lista
  }

  const createGeofenceGroup = async (groupName) => {
    const name = normalizeGeofenceGroupName(groupName)

    if (!name) return null

    const existente = buscarGrupo(name)

    if (existente) return existente

    const creado = await crearGrupo(name, resolvedCompanyId.value)

    return creado ? buscarGrupo(name) || creado : null
  }

  const renameGeofenceGroup = async ({ groupIdOrName, name: nextGroupName } = {}) => {
    const nextName = normalizeGeofenceGroupName(nextGroupName)

    if (!nextName) return null

    const targetGroup = buscarGrupo(groupIdOrName)

    if (!targetGroup) return null

    const nextKey = normalizeGroupNameKey(nextName)

    // Sin cambios solo si el texto es IDENTICO: «prueba» -> «PRUEBA» es un
    // cambio y se guarda (30-12-2026, 1df70d77). Sin distinguir mayusculas se
    // compara contra los OTROS grupos, para no tener dos que se lean igual.
    if (String(targetGroup.name || "").trim() === nextName) return targetGroup

    // Dos grupos con el mismo nombre no se distinguirian en el panel.
    const duplicado = geofenceGroups.value.some((group) => {
      return (
        normalizeGeofenceId(group.id) !== normalizeGeofenceId(targetGroup.id) &&
        normalizeGroupNameKey(group.name) === nextKey
      )
    })

    if (duplicado) return null

    const renombrado = await renombrarGrupo(targetGroup.id, nextName, resolvedCompanyId.value)

    return renombrado ? buscarGrupo(nextName) : null
  }

  /**
   * AGREGAR O QUITAR VARIAS GEOCERCAS DE UN GRUPO, de una vez.
   *
   * El grupo se busca por id O por nombre, igual que renombrar y borrar:
   * el panel tiene el id y la lista de exportacion tiene el nombre.
   */
  const assignGeofencesToGroup = async (groupIdOrName, geofenceIds, accion = "agregar") => {
    const targetGroup = buscarGrupo(groupIdOrName)

    if (!targetGroup || !Array.isArray(geofenceIds) || !geofenceIds.length) return null

    return asignarAGrupo(targetGroup.id, geofenceIds, accion, resolvedCompanyId.value)
  }

  const deleteGeofenceGroup = async (groupIdOrName) => {
    const targetGroup = buscarGrupo(groupIdOrName)

    if (!targetGroup) return false

    return eliminarGrupo(targetGroup.id, resolvedCompanyId.value)
  }

  /**
   * Borra todas las geocercas visibles de la empresa activa. No hay
   * endpoint masivo: van una por una, y se devuelve lo que si se borro.
   */
  const clearGeofences = async () => {
    return deleteGeofences(geofences.value.map((geofence) => geofence.id))
  }

  return {
    geofences,
    geofenceGroups,
    cargando,
    error,
    createGeofence,
    createGeofenceGroup,
    updateGeofence,
    deleteGeofence,
    deleteGeofences,
    deleteGeofenceGroup,
    renameGeofenceGroup,
    assignGeofencesToGroup,
    clearGeofences,
    importGeofences,
    checkGeofenceImport,
  }
}
