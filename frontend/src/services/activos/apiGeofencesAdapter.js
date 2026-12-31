import { avisarPedido, causaDeError, esPedidoCortado } from "../../utils/red/pedidoCortado.js"
import { ref, shallowRef } from "vue"
import { empresasACargar } from "../reports/empresasACargar.js"

import { createApiAuthAdapter } from "../auth/apiAuthAdapter.js"

/**
 * Geocercas contra /api/geofences y /api/geofence-groups.
 *
 * Antes vivian en localStorage, bajo la clave
 * `sinergy-activos-geofences`. Ningun archivo del modulo llamaba a la
 * API, aunque el backend ya tenia los endpoints y el esquema
 * (`geofences`, `geofence_groups`, `geofence_devices`, `geofence_events`
 * particionada por mes). Consecuencia: lo que alguien dibujaba quedaba
 * solo en su navegador. No lo veia otro usuario, no aparecia desde otro
 * equipo, y se perdia al limpiar los datos del sitio. El calculo de
 * eventos de geocerca del servidor tampoco tenia contra que comparar.
 *
 * El contrato de ida y vuelta ya es el que espera la vista: la API
 * devuelve `{id, type, name, color, groupName, companyId, assetIds}` mas
 * `center`/`radius` o `coordinates`, que es la misma forma que producia
 * el normalizador local.
 */

const { usuario, pedirAutenticado } = createApiAuthAdapter()

const geocercas = shallowRef([])
const grupos = shallowRef([])
const cargando = ref(false)
const error = ref(null)

const normalizeKey = (value) => String(value ?? "")

const consulta = (companyId) => `?companyId=${encodeURIComponent(companyId)}`

/**
 * Las geocercas y los grupos se piden por empresa, igual que las
 * etiquetas: el endpoint valida el tenant contra los accesos del usuario.
 *
 * Una empresa que falle no vacia las demas. Si fallan todas se conserva
 * lo que ya estaba en pantalla: un corte de red no debe hacer
 * desaparecer del mapa geocercas que existen.
 */
export const recargarGeocercas = async () => {
  // La empresa de la DIRECCION, no todas (23-11-2026): ver empresasACargar.js.
  const empresas = empresasACargar(usuario.value?.accesses)

  if (!empresas.length) {
    geocercas.value = []
    grupos.value = []

    return { geocercas: geocercas.value, grupos: grupos.value }
  }

  cargando.value = true
  error.value = null

  const respuestas = await Promise.allSettled(
    empresas.flatMap((companyId) => [
      pedirAutenticado(`/api/geofences${consulta(companyId)}`),
      pedirAutenticado(`/api/geofence-groups${consulta(companyId)}`),
    ]),
  )

  const proximasGeocercas = []
  const proximosGrupos = []
  const fallos = []
  // Los pedidos CORTADOS (se cambio de pantalla o se recargo) no son fallas.
  let cortados = 0

  empresas.forEach((companyId, indice) => {
    const listaGeocercas = respuestas[indice * 2]
    const listaGrupos = respuestas[indice * 2 + 1]

    if (listaGeocercas.status === "fulfilled") {
      proximasGeocercas.push(...(listaGeocercas.value || []))
    } else {
      if (esPedidoCortado(listaGeocercas.reason)) cortados += 1
      else fallos.push(`${companyId}: ${causaDeError(listaGeocercas.reason)}`)
    }

    if (listaGrupos.status === "fulfilled") {
      // El grupo no trae companyId; se le pone el de la consulta para
      // que el panel pueda filtrar por empresa como hace con todo lo demas.
      proximosGrupos.push(...(listaGrupos.value || []).map((grupo) => ({ ...grupo, companyId })))
    }
  })

  if (fallos.length + cortados === empresas.length) {
    // Todos fallaron: si fue por un corte no hay nada que avisar.
    if (fallos.length) {
      error.value = fallos.join(" | ")
      console.error(`[geocercas] no se pudieron cargar: ${error.value}`)
    }
  } else {
    if (fallos.length) console.warn(`[geocercas] empresas sin cargar: ${fallos.join(" | ")}`)
    geocercas.value = proximasGeocercas
    grupos.value = proximosGrupos
  }

  cargando.value = false

  return { geocercas: geocercas.value, grupos: grupos.value }
}

/** Solo los campos que acepta la API; el resto es estado de la vista. */
const cuerpoDeGeocerca = (geocerca = {}, companyId) => {
  const cuerpo = {
    name: String(geocerca.name || "").trim() || "Geocerca sin nombre",
    type: geocerca.type,
    color: geocerca.color || null,
    /*
     * LOS GRUPOS VAN POR ID, que admiten varios. `groupName` ya no es
     * una columna que se escriba --desde la migracion 0056 es un espejo
     * que mantiene un trigger-- y la API lo sigue aceptando para la
     * importacion, que trae el nombre de la carpeta del KML. Se manda
     * SOLO si la vista lo trae, para no vaciar los grupos de una
     * geocerca cuya edicion no habla de grupos.
     */
    ...(Array.isArray(geocerca.groupIds)
      ? { groupIds: geocerca.groupIds.map(Number) }
      : geocerca.groupName
        ? { groupName: geocerca.groupName }
        : {}),
    assetIds: Array.isArray(geocerca.assetIds) ? geocerca.assetIds : [],
    companyId,
    // El relleno y la descripcion (0078, 31-12-2026, 547d2092).
    ...(geocerca.type !== "route" && geocerca.opacity != null ? { opacity: Number(geocerca.opacity) } : {}),
    ...(geocerca.description ? { description: String(geocerca.description) } : {}),
  }

  if (geocerca.type === "circle") {
    cuerpo.center = geocerca.center
    cuerpo.radius = geocerca.radius
  } else {
    cuerpo.coordinates = geocerca.coordinates || []
    if (geocerca.type === "route") {
      cuerpo.toleranceMeters = geocerca.toleranceMeters ?? 100
      // Los clics van aparte del trazado (ver `trazarPorCalles`).
      if (Array.isArray(geocerca.marcados) && geocerca.marcados.length >= 2) {
        cuerpo.marcados = geocerca.marcados
      }
    }
  }

  return cuerpo
}

const reemplazar = (id, geocerca) => {
  const buscado = normalizeKey(id)
  const resto = geocercas.value.filter((item) => normalizeKey(item.id) !== buscado)

  geocercas.value = geocerca ? [...resto, geocerca] : resto

  return geocerca || null
}

const fallar = (accion, e) => {
  error.value = e.message
  avisarPedido(`[geocercas] no se pudo ${accion}:`, e)

  return null
}

/*
 * UN GRUPO «DERIVADO» NO EXISTE EN EL SERVIDOR CON ESE ID (tanda 5, 21-12-2026). La
 * pantalla arma `derived-<nombre>` para un grupo que alguna geocerca nombra y
 * que su lista todavía no trae --típicamente recién importado un KML, cuyo
 * grupo crea la API con el nombre del archivo--. Renombrarlo, asignarle o
 * borrarlo mandaba ESE id y la API respondía 400 (visto en producción el
 * 21-12-2026: «derived-PMSR CERRILLOS 2026.kml»). Antes se vuelve a pedir la
 * lista y se usa el id de verdad.
 */
const idDeGrupoReal = async (groupId) => {
  const id = String(groupId || "")
  if (!id.startsWith("derived-")) return id
  const clave = (v) => String(v ?? "").trim().toLowerCase()
  const nombre = clave(id.slice("derived-".length))
  await recargarGeocercas()
  const real = grupos.value.find((g) => !String(g.id).startsWith("derived-") && clave(g.name) === nombre)
  if (!real) throw new Error("Ese grupo todavía no existe en el servidor. Recarga la página e inténtalo de nuevo.")
  return String(real.id)
}

export const createApiGeofencesAdapter = () => {
  const crearGeocerca = async (geocerca, companyId) => {
    try {
      return reemplazar(
        null,
        await pedirAutenticado("/api/geofences", {
          method: "POST",
          body: JSON.stringify(cuerpoDeGeocerca(geocerca, companyId)),
        }),
      )
    } catch (e) {
      return fallar("crear la geocerca", e)
    }
  }

  // El error SUBE (tanda 5, 21-12-2026): el panel de edición se queda abierto con lo
  // escrito y la forma dibujada, y muestra el motivo junto al campo.
  const actualizarGeocerca = async (id, cambios) => {
    try {
      const actualizada = await pedirAutenticado(`/api/geofences/${id}`, {
        method: "PATCH",
        body: JSON.stringify(cambios),
      })

      return reemplazar(actualizada.id, actualizada)
    } catch (e) {
      fallar("actualizar la geocerca", e)
      throw e
    }
  }

  /**
   * La baja es logica en el servidor: los eventos historicos siguen
   * apuntando a la geocerca. Aca solo se saca de la lista.
   */
  const eliminarGeocerca = async (id) => {
    try {
      await pedirAutenticado(`/api/geofences/${id}`, { method: "DELETE" })
      reemplazar(id, null)

      return true
    } catch (e) {
      fallar("eliminar la geocerca", e)

      return false
    }
  }

  /**
   * La importacion va en una sola peticion. El servidor informa las
   * invalidas sin abortar el resto: un archivo de doscientas geocercas
   * no debe fallar entero por una mal formada.
   */
  /*
   * LAS QUE YA EXISTEN (14-12-2026): antes de guardar se pregunta al servidor
   * cuales del archivo ya estan en la empresa --mismo nombre y misma forma--
   * o se repiten en el mismo archivo. La regla vive en UN lugar
   * (`api/geocercas_iguales.py`). No escribe nada.
   */
  const revisarImportacion = async (lista, companyId) => {
    try {
      return await pedirAutenticado("/api/geofences/import/revisar", {
        method: "POST",
        body: JSON.stringify({
          companyId,
          geofences: lista.map((geocerca) => cuerpoDeGeocerca(geocerca, companyId)),
        }),
      })
    } catch (e) {
      fallar("revisar las geocercas a importar", e)

      return null
    }
  }

  // `duplicados`: que hacer con las que ya existen -- "omitir" (por defecto),
  // "reemplazar" (la que esta, con su id) o "crear" de todos modos.
  const importarGeocercas = async (lista, companyId, duplicados = "omitir") => {
    try {
      const resultado = await pedirAutenticado("/api/geofences/import", {
        method: "POST",
        body: JSON.stringify({
          companyId,
          duplicados,
          geofences: lista.map((geocerca) => cuerpoDeGeocerca(geocerca, companyId)),
        }),
      })

      const tocadas = resultado?.geofences || []
      const ids = new Set(tocadas.map((g) => normalizeKey(g.id)))
      const creadas = tocadas

      // Una reemplazada ya estaba en la lista: se cambia, no se agrega.
      geocercas.value = [...geocercas.value.filter((g) => !ids.has(normalizeKey(g.id))), ...tocadas]
      Object.defineProperty(creadas, "resumen", {
        value: { creadas: resultado?.creadas ?? 0, omitidas: resultado?.omitidas ?? 0, reemplazadas: resultado?.reemplazadas ?? 0 },
        enumerable: false,
      })

      if (resultado?.errores?.length) {
        console.warn("[geocercas] importacion con errores:", resultado.errores)
      }

      // La importación crea GRUPOS (el nombre del archivo): sin volver a
      // pedir la lista, la pantalla los «derivaba» con un id que no existe.
      await recargarGeocercas().catch(() => {})

      return creadas
    } catch (e) {
      fallar("importar las geocercas", e)

      return []
    }
  }

  const crearGrupo = async (name, companyId) => {
    try {
      const grupo = await pedirAutenticado("/api/geofence-groups", {
        method: "POST",
        body: JSON.stringify({ name, companyId }),
      })

      grupos.value = [...grupos.value, { ...grupo, companyId }]

      return grupo
    } catch (e) {
      return fallar("crear el grupo", e)
    }
  }

  /**
   * Renombrar arrastra a las geocercas del grupo en el servidor, asi que
   * despues hay que recargar: si no, el panel seguiria mostrando el
   * nombre viejo en cada geocerca.
   */
  const renombrarGrupo = async (groupId, name, companyId) => {
    try {
      const real = await idDeGrupoReal(groupId)
      await pedirAutenticado(`/api/geofence-groups/${encodeURIComponent(real)}`, {
        method: "PATCH",
        body: JSON.stringify({ name, companyId }),
      })
      await recargarGeocercas()

      return { id: groupId, name }
    } catch (e) {
      return fallar("renombrar el grupo", e)
    }
  }

  /**
   * AGREGAR O QUITAR VARIAS GEOCERCAS DE UN GRUPO, de una vez.
   *
   * Es la operacion que hace usable un grupo de doscientas: de a una son
   * doscientos viajes y nadie lo hace, que es exactamente por lo que
   * `geofence_groups` tenia CERO filas.
   *
   * Despues RECARGA, y hace falta: el servidor arrastra el espejo
   * `group_name` con un trigger y las cuentas de cada grupo cambian, asi
   * que sin recargar el panel seguiria agrupando por lo de antes.
   */
  const asignarAGrupo = async (groupId, geofenceIds, accion, companyId) => {
    try {
      const real = await idDeGrupoReal(groupId)
      const r = await pedirAutenticado(
        `/api/geofence-groups/${encodeURIComponent(real)}/geocercas`,
        {
          method: "POST",
          body: JSON.stringify({ geofenceIds, accion, companyId }),
        },
      )
      await recargarGeocercas()

      return r
    } catch (e) {
      return fallar(
        accion === "quitar" ? "quitar las geocercas del grupo" : "agregar las geocercas al grupo",
        e,
      )
    }
  }

  /** Borra el grupo, no las geocercas: quedan sin grupo. */
  const eliminarGrupo = async (groupId, companyId) => {
    try {
      const real = await idDeGrupoReal(groupId)
      await pedirAutenticado(
        `/api/geofence-groups/${encodeURIComponent(real)}${consulta(companyId)}`,
        { method: "DELETE" },
      )
      await recargarGeocercas()

      return true
    } catch (e) {
      fallar("eliminar el grupo", e)

      return false
    }
  }

  return {
    asignarAGrupo,
    geocercas,
    grupos,
    cargando,
    error,
    recargarGeocercas,
    crearGeocerca,
    actualizarGeocerca,
    eliminarGeocerca,
    importarGeocercas,
    revisarImportacion,
    crearGrupo,
    renombrarGrupo,
    eliminarGrupo,
  }
}
