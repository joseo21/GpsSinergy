import { ref } from "vue"

import { pedirAutenticado } from "../auth/apiAuthAdapter.js"
import {
  antesYDespues,
  nombreDeCampo,
  nombreDeEntidad,
  nombreDeModulo,
  textoDeAccion,
  textoDeCambio,
} from "../../utils/auditoria/textosDeAuditoria.js"

/**
 * Auditoria contra GET /api/audit.
 *
 * Reemplaza al registro que vivia en localStorage con datos semilla. Ese
 * registro tenia dos problemas: mostraba eventos inventados de usuarios y
 * empresas que no existen, y algo que el propio usuario puede editar
 * desde la consola del navegador no es auditoria. El servidor ya venia
 * escribiendo audit_log en cada login, alta de usuario, alta de empresa,
 * cambio de geocerca y comando al equipo.
 *
 * El endpoint ya filtra por empresa contra los accesos del usuario
 * (`tenant_de` + `exigir_permiso`), asi que aca no se vuelve a filtrar:
 * lo que llega es lo que esa persona puede ver.
 */


/*
 * LO QUE DICE CADA REGISTRO sale de `utils/auditoria/textosDeAuditoria.js`
 * desde el 11-11-2026: antes este archivo tenia un diccionario de seis
 * modulos y la pantalla otro, escrito para el registro LOCAL de antes, y
 * ninguno calzaba con lo que el servidor escribe. Y el estado fallido se
 * marcaba `"error"` mientras la pantalla contaba `"failed"`: «Fallidos»
 * decia 0 con intentos de ingreso fallidos en la lista.
 */

/*
 * El detalle SIN lo que ya dice la fila: el nombre de la entidad sale de
 * `name`/`email` y repetirlo al lado («Bodega · Nombre: Bodega») no
 * agrega nada. Un valor con forma de clave («falsa_alarma») va con
 * espacios.
 */
const textoDeDetalle = (detalle, yaDicho = "") => {
  if (!detalle || typeof detalle !== "object") return ""

  const legible = (valor) => {
    if (Array.isArray(valor)) return valor.join(", ")
    if (valor && typeof valor === "object") return JSON.stringify(valor)
    const texto = String(valor)
    return /^[a-z]+(_[a-z]+)+$/.test(texto) ? texto.replace(/_/g, " ") : texto
  }

  // Los guardados de Configuración traen `cambios` (antes y después) y el
  // `tipo` de vehículo, que ya es la entidad de la fila.
  if (Array.isArray(detalle.cambios)) return detalle.cambios.map(textoDeCambio).join(" · ")

  return Object.entries(detalle)
    .filter(([, valor]) => valor !== null && valor !== undefined && valor !== "")
    .filter(([, valor]) => String(valor) !== yaDicho)
    .map(([clave, valor]) => `${nombreDeCampo(clave)}: ${legible(valor)}`)
    .join(" · ")
}

const registroDesdeApi = (fila, indice) => {
  const modulo = String(fila.module || "sistema")
  const accion = String(fila.action || "actividad")
  const texto = textoDeAccion(modulo, accion)
  const entidad = nombreDeEntidad(fila)
  const detalle = textoDeDetalle(fila.detail, entidad)

  return {
    // La API no expone un id de fila; el par timestamp + indice es
    // estable dentro de una misma consulta, que es lo que necesita el
    // :key de la tabla.
    id: `audit-${fila.timestamp}-${indice}`,
    timestamp: fila.timestamp,
    actorId: fila.actorId || "anonymous",
    actorName: fila.actorId === "anonymous" ? "Sin sesión" : fila.actorName || "Sin sesión",
    // El servidor ya acoto los registros a lo que el usuario puede ver,
    // asi que no se marca empresa: si se marcara, el filtro por empresa
    // de la vista volveria a esconder los eventos globales (un login no
    // pertenece a ninguna empresa).
    companyId: "",
    companyName: "",

    module: modulo,
    moduleLabel: nombreDeModulo(modulo),
    action: accion,
    title: texto.titulo,
    sensible: texto.sensible,
    acceso: texto.acceso,
    etiqueta: texto.etiqueta,
    entityType: fila.entityType || "",
    entityName: entidad,
    status: texto.fallido ? "failed" : "success",
    severity: texto.sensible || texto.fallido ? "warning" : "info",
    description: detalle,
    metadata: {
      ...(fila.detail && typeof fila.detail === "object" ? fila.detail : {}),
      // Los guardados de Configuración llenan «Antes» y «Después» de la ficha.
      ...(Array.isArray(fila.detail?.cambios) ? antesYDespues(fila.detail.cambios) : {}),
      ...(fila.ip ? { ip: fila.ip } : {}),
    },
  }
}

const registros = ref([])
// true si la respuesta llego al tope: hay mas viejos que no vinieron.
const llegoAlTope = ref(false)
export const LIMITE_DE_AUDITORIA = 500
const cargando = ref(false)
const error = ref(null)

/** Ultima empresa consultada, para no repetir la peticion al azar. */
let ultimaConsulta = null

export const recargarAuditoria = async ({ companyId = "", limite = LIMITE_DE_AUDITORIA } = {}) => {
  const consulta = `${companyId}|${limite}`

  cargando.value = true
  error.value = null

  try {
    const parametros = new URLSearchParams({ limite: String(limite) })

    if (companyId) parametros.set("companyId", companyId)

    const filas = (await pedirAutenticado(`/api/audit?${parametros}`)) || []

    registros.value = filas.map(registroDesdeApi)
    llegoAlTope.value = filas.length >= limite
    ultimaConsulta = consulta
  } catch (e) {
    // Un 403 aca es lo esperado para quien no tiene audit-view.
    error.value = e.message
    registros.value = []
    console.warn("[auditoria] no disponible:", e.message)
  } finally {
    cargando.value = false
  }

  return registros.value
}

/** Evita repetir la consulta si ya se trajo lo mismo. */
export const asegurarAuditoria = async (opciones = {}) => {
  const consulta = `${opciones.companyId || ""}|${opciones.limite || LIMITE_DE_AUDITORIA}`

  if (consulta === ultimaConsulta) return registros.value

  return recargarAuditoria(opciones)
}

export const createApiAuditAdapter = () => {
  return {
    registros,
    llegoAlTope,
    cargando,
    error,
    recargar: recargarAuditoria,
    asegurar: asegurarAuditoria,
  }
}
