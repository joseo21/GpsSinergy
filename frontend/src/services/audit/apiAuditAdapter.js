import { ref } from "vue"

import { pedirAutenticado } from "../auth/apiAuthAdapter.js"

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

const SIN_DATOS = "-"

/** Acciones que no son un exito y conviene que salten a la vista. */
const ACCIONES_FALLIDAS = ["fallido", "revocado", "denegado", "invalido", "bloqueado"]

const ETIQUETA_MODULO = {
  auth: "Autenticacion",
  users: "Usuarios",
  companies: "Empresas",
  assets: "Activos",
  geofences: "Geocercas",
  audit: "Auditoria",
}

const ETIQUETA_ACCION = {
  login: "Inicio de sesion",
  login_fallido: "Intento de inicio de sesion fallido",
  logout: "Cierre de sesion",
  cambio_password: "Cambio de contrasena",
  reuso_token_revocado: "Reuso de token revocado",
  crear: "Creacion",
  editar: "Edicion",
  eliminar: "Eliminacion",
  comando: "Comando enviado al equipo",
  importar: "Importacion",
}

const esFallida = (accion) => {
  const texto = String(accion || "").toLowerCase()

  return ACCIONES_FALLIDAS.some((marca) => texto.includes(marca))
}

const textoDeDetalle = (detalle) => {
  if (!detalle || typeof detalle !== "object") return ""

  const partes = Object.entries(detalle)
    .filter(([, valor]) => valor !== null && valor !== undefined && valor !== "")
    .map(([clave, valor]) => `${clave}: ${valor}`)

  return partes.join(", ")
}

const registroDesdeApi = (fila, indice) => {
  const modulo = String(fila.module || "sistema")
  const accion = String(fila.action || "actividad")
  const fallida = esFallida(accion)
  const detalle = textoDeDetalle(fila.detail)

  const etiquetaModulo = ETIQUETA_MODULO[modulo] || modulo
  const etiquetaAccion = ETIQUETA_ACCION[accion] || accion

  return {
    // La API no expone un id de fila; el par timestamp + indice es
    // estable dentro de una misma consulta, que es lo que necesita el
    // :key de la tabla.
    id: `audit-${fila.timestamp}-${indice}`,
    timestamp: fila.timestamp,
    actorId: fila.actorId || "anonymous",
    actorName: fila.actorName || "Anonimo",

    // El servidor ya acoto los registros a lo que el usuario puede ver,
    // asi que no se marca empresa: si se marcara, el filtro por empresa
    // de la vista volveria a esconder los eventos globales (un login no
    // pertenece a ninguna empresa).
    companyId: "",
    companyName: "",

    module: modulo,
    action: accion,
    entityType: fila.entityType || "registro",
    entityName: fila.entityId || fila.entityType || SIN_DATOS,
    status: fallida ? "error" : "success",
    severity: fallida ? "warning" : "info",
    description: detalle
      ? `${etiquetaAccion} — ${detalle}`
      : `${etiquetaAccion} en ${etiquetaModulo}`,
    metadata: {
      ...(fila.detail && typeof fila.detail === "object" ? fila.detail : {}),
      ...(fila.ip ? { ip: fila.ip } : {}),
    },
  }
}

const registros = ref([])
const cargando = ref(false)
const error = ref(null)

/** Ultima empresa consultada, para no repetir la peticion al azar. */
let ultimaConsulta = null

export const recargarAuditoria = async ({ companyId = "", limite = 500 } = {}) => {
  const consulta = `${companyId}|${limite}`

  cargando.value = true
  error.value = null

  try {
    const parametros = new URLSearchParams({ limite: String(limite) })

    if (companyId) parametros.set("companyId", companyId)

    const filas = (await pedirAutenticado(`/api/audit?${parametros}`)) || []

    registros.value = filas.map(registroDesdeApi)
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
  const consulta = `${opciones.companyId || ""}|${opciones.limite || 500}`

  if (consulta === ultimaConsulta) return registros.value

  return recargarAuditoria(opciones)
}

export const createApiAuditAdapter = () => {
  return {
    registros,
    cargando,
    error,
    recargar: recargarAuditoria,
    asegurar: asegurarAuditoria,
  }
}
