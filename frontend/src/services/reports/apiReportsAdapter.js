import { ref } from "vue"

import { createApiAuthAdapter } from "../auth/apiAuthAdapter.js"

/**
 * Plantillas, reglas de evento, programaciones y reportes generados
 * contra la API.
 *
 * Antes el modulo entero vivia en localStorage: se perdia al limpiar los
 * datos del sitio, no lo veia otro usuario ni el mismo usuario desde
 * otro equipo, no habia auditoria de quien cambio que, y la lista era
 * una sola para todas las empresas del navegador.
 *
 * Las programaciones eran peor: vivian en un `ref` dentro del modal, que
 * se monta con v-if. Al cerrar el dialogo se perdian, y quedaba
 * registrado en auditoria que se habian creado.
 *
 * Las plantillas de FABRICA no viajan: las define el producto en
 * `reportCatalog.js` y el frontend las mezcla con estas. Del servidor
 * solo vienen las propias de la empresa y las de fabrica que alguien
 * edito u oculto, marcadas con `origin`.
 */

const { usuario, pedirAutenticado } = createApiAuthAdapter()

const plantillas = ref([])
const reglas = ref([])
const programaciones = ref([])
const corridas = ref([])
const cargando = ref(false)
const error = ref(null)

const normalizeKey = (value) => String(value ?? "")

const empresasDelUsuario = () => {
  return [
    ...new Set(
      (usuario.value?.accesses || [])
        .map((acceso) => normalizeKey(acceso?.companyId))
        .filter(Boolean),
    ),
  ]
}

const consulta = (companyId) => `?companyId=${encodeURIComponent(companyId)}`

const RECURSOS = [
  ["/api/report-templates", plantillas],
  ["/api/report-event-rules", reglas],
  ["/api/report-schedules", programaciones],
  ["/api/report-runs", corridas],
]

/**
 * Se pide por empresa, igual que etiquetas y geocercas: el endpoint
 * valida el tenant contra los accesos del usuario. Un recurso que falle
 * no vacia los demas, y si falla todo se conserva lo que ya estaba en
 * pantalla en vez de dejar el modulo en blanco.
 */
export const recargarReportes = async () => {
  const empresas = empresasDelUsuario()

  if (!empresas.length) {
    RECURSOS.forEach(([, lista]) => {
      lista.value = []
    })

    return
  }

  cargando.value = true
  error.value = null

  const peticiones = empresas.flatMap((companyId) => {
    return RECURSOS.map(([ruta]) => pedirAutenticado(`${ruta}${consulta(companyId)}`))
  })

  const respuestas = await Promise.allSettled(peticiones)
  const acumulado = RECURSOS.map(() => [])
  const fallos = []

  empresas.forEach((companyId, indiceEmpresa) => {
    RECURSOS.forEach(([ruta], indiceRecurso) => {
      const respuesta = respuestas[indiceEmpresa * RECURSOS.length + indiceRecurso]

      if (respuesta.status === "fulfilled") {
        acumulado[indiceRecurso].push(...(respuesta.value || []))
      } else {
        fallos.push(`${companyId} ${ruta}: ${respuesta.reason?.message || respuesta.reason}`)
      }
    })
  })

  if (fallos.length === peticiones.length) {
    error.value = fallos.join(" | ")
    console.error("[reportes] no se pudieron cargar:", error.value)
  } else {
    if (fallos.length) console.warn("[reportes] recursos sin cargar:", fallos.join(" | "))
    RECURSOS.forEach(([, lista], indice) => {
      lista.value = acumulado[indice]
    })
  }

  cargando.value = false
}

const reemplazar = (lista, id, item) => {
  const buscado = normalizeKey(id)
  const resto = lista.value.filter((existente) => normalizeKey(existente.id) !== buscado)

  lista.value = item ? [...resto, item] : resto

  return item || null
}

const fallar = (accion, e) => {
  error.value = e.message
  console.error(`[reportes] no se pudo ${accion}:`, e)

  return null
}

export const createApiReportsAdapter = () => {
  const guardarPlantilla = async (plantilla, companyId) => {
    try {
      const guardada = await pedirAutenticado("/api/report-templates", {
        method: "POST",
        body: JSON.stringify({ ...plantilla, companyId }),
      })

      return reemplazar(plantillas, guardada.id, guardada)
    } catch (e) {
      return fallar("guardar la plantilla", e)
    }
  }

  const actualizarPlantilla = async (id, cambios) => {
    try {
      const actualizada = await pedirAutenticado(`/api/report-templates/${id}`, {
        method: "PATCH",
        body: JSON.stringify(cambios),
      })

      return reemplazar(plantillas, actualizada.id, actualizada)
    } catch (e) {
      return fallar("actualizar la plantilla", e)
    }
  }

  /**
   * Una plantilla de fabrica no se borra: el servidor la marca oculta,
   * porque la define el producto y volveria a aparecer en la proxima
   * carga. Por eso se recarga en vez de sacarla de la lista a ciegas.
   */
  const eliminarPlantilla = async (id) => {
    try {
      await pedirAutenticado(`/api/report-templates/${id}`, { method: "DELETE" })
      await recargarReportes()

      return true
    } catch (e) {
      fallar("eliminar la plantilla", e)

      return false
    }
  }

  const guardarRegla = async (regla, companyId) => {
    try {
      const { id, name, description, active, ...config } = regla
      const guardada = await pedirAutenticado("/api/report-event-rules", {
        method: "POST",
        body: JSON.stringify({ id, name, description, active, config, companyId }),
      })

      return reemplazar(reglas, guardada.id, guardada)
    } catch (e) {
      return fallar("guardar la regla", e)
    }
  }

  const eliminarRegla = async (id) => {
    try {
      await pedirAutenticado(`/api/report-event-rules/${id}`, { method: "DELETE" })
      reemplazar(reglas, id, null)

      return true
    } catch (e) {
      fallar("eliminar la regla", e)

      return false
    }
  }

  const guardarProgramacion = async (programacion, companyId) => {
    try {
      /*
       * `parametros` sale del calendario a proposito: el resto de las
       * claves se guardan como calendario, y los parametros del informe
       * --el limite y la duracion minima de excesos-- van en su propia
       * columna. Sin esto terminaban adentro del jsonb del calendario y
       * el generador no los encontraba.
       */
      const { id, templateId, name, assetIds, active, nextRunAt, parametros, ...calendar } =
        programacion
      const guardada = await pedirAutenticado("/api/report-schedules", {
        method: "POST",
        body: JSON.stringify({
          id,
          templateId,
          name,
          assetIds: assetIds || [],
          active: active !== false,
          nextRunAt: nextRunAt || null,
          calendar,
          parametros: parametros || {},
          companyId,
        }),
      })

      return reemplazar(programaciones, guardada.id, guardada)
    } catch (e) {
      return fallar("guardar la programacion", e)
    }
  }

  const eliminarProgramacion = async (id) => {
    try {
      await pedirAutenticado(`/api/report-schedules/${id}`, { method: "DELETE" })
      reemplazar(programaciones, id, null)

      return true
    } catch (e) {
      fallar("eliminar la programacion", e)

      return false
    }
  }

  /**
   * Deja un reporte ya calculado disponible para descargar.
   *
   * El calculo lo hace el navegador: el motor de reportes vive en
   * utils/reports/execution, son miles de lineas con sus pruebas, y
   * portarlo a Python seria mantener la misma logica dos veces. El
   * servidor guarda y sirve; no genera.
   */
  const guardarCorrida = async (corrida, companyId) => {
    try {
      const guardada = await pedirAutenticado("/api/report-runs", {
        method: "POST",
        body: JSON.stringify({ ...corrida, companyId }),
      })

      await recargarReportes()

      return guardada
    } catch (e) {
      return fallar("guardar el reporte generado", e)
    }
  }

  const traerCorrida = async (id) => {
    try {
      return await pedirAutenticado(`/api/report-runs/${id}`)
    } catch (e) {
      return fallar("abrir el reporte generado", e)
    }
  }

  const eliminarCorrida = async (id) => {
    try {
      await pedirAutenticado(`/api/report-runs/${id}`, { method: "DELETE" })
      reemplazar(corridas, id, null)

      return true
    } catch (e) {
      fallar("eliminar el reporte generado", e)

      return false
    }
  }

  return {
    plantillas,
    reglas,
    programaciones,
    corridas,
    cargando,
    error,
    recargarReportes,
    guardarPlantilla,
    actualizarPlantilla,
    eliminarPlantilla,
    guardarRegla,
    eliminarRegla,
    guardarProgramacion,
    eliminarProgramacion,
    guardarCorrida,
    traerCorrida,
    eliminarCorrida,
  }
}
