import { avisarPedido } from "../../utils/red/pedidoCortado.js"
import { computed, ref, shallowRef } from "vue"

import { pedirAutenticado } from "../auth/apiAuthAdapter.js"
import { createApiAccessAdapter } from "../access/apiAccessAdapter.js"
import {
  antesYDespues,
  antesYDespuesDeDiferencias,
  lineasDeDetalle,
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
 * `name`/`email`/`equipo` y repetirlo al lado no agrega nada. Desde el
 * 17-11-2026 todo pasa por `lineasDeDetalle`: cada clave y cada valor con
 * codigo en castellano, sin JSON, y de una edicion solo lo que cambio.
 */
const textoDeDetalle = (detalle, yaDicho, ayudas) => {
  if (!detalle || typeof detalle !== "object") return ""

  // Los guardados de Configuración traen `cambios` (antes y después) y el
  // `tipo` de vehículo, que ya es la entidad de la fila.
  if (Array.isArray(detalle.cambios)) return detalle.cambios.map(textoDeCambio).join(" · ")

  return lineasDeDetalle(detalle, ayudas, yaDicho).join(" · ")
}

/*
 * Los nombres que la base guarda como id: el vehiculo (`asset-3`, el
 * equipo 111) y el rol. Salen de lo que el adaptador de acceso ya cargo;
 * mientras no llega, el texto dice «vehículo n.º 3» y se corrige solo.
 */
const acceso = createApiAccessAdapter()
const ayudas = computed(() => {
  const activos = new Map(
    (acceso.assets.value || []).map((a) => [
      String(a.id).replace(/^asset-/, ""),
      a.nombrePantalla || a.name || a.vehiculo || a.patente || "",
    ]),
  )
  const roles = new Map((acceso.roles?.value || []).map((r) => [String(r.id), r.name]))
  return {
    nombreDeActivo: (id) => activos.get(String(id)) || "",
    nombreDeRol: (id) => roles.get(String(id)) || "",
  }
})

const registroDesdeApi = (fila, indice, ayudasDeNombre = ayudas.value) => {
  const modulo = String(fila.module || "sistema")
  const accion = String(fila.action || "actividad")
  const texto = textoDeAccion(modulo, accion)
  const entidad = nombreDeEntidad(fila, ayudasDeNombre.nombreDeActivo)
  const detalle = textoDeDetalle(fila.detail, entidad, ayudasDeNombre)

  return {
    // La API no expone un id de fila; el par timestamp + indice es
    // estable dentro de una misma consulta, que es lo que necesita el
    // :key de la tabla.
    id: `audit-${fila.timestamp}-${indice}`,
    timestamp: fila.timestamp,
    actorId: fila.actorId || "anonymous",
    actorName: fila.actorId === "anonymous" ? "Sin sesión" : fila.actorName || "Sin sesión",
    // La empresa de la fila, que la API manda desde el 01-12-2026 (la vista
    // global «Todas las empresas» la muestra); vacia para un evento de
    // plataforma --un login no pertenece a ninguna empresa--, que el filtro
    // por empresa de la vista deja pasar siempre.
    companyId: fila.companyId || "",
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
      // Lo que escribe el ayudante común de la API desde el 17-12-2026.
      ...(Array.isArray(fila.detail?.diferencias)
        ? antesYDespuesDeDiferencias(fila.detail.diferencias, ayudasDeNombre)
        : {}),
      ...(fila.ip ? { ip: fila.ip } : {}),
    },
  }
}

// Las filas tal como llegan, y lo que se muestra calculado de ellas: asi,
// cuando termina de cargar la flota, «vehículo n.º 3» pasa a su nombre.
const filasCrudas = shallowRef([])
const registros = computed(() =>
  filasCrudas.value.map((fila, indice) => registroDesdeApi(fila, indice, ayudas.value)),
)
// true si la respuesta llego al tope: hay mas viejos que no vinieron.
const llegoAlTope = ref(false)
export const LIMITE_DE_AUDITORIA = 500
const cargando = ref(false)
const error = ref(null)

/** Ultima empresa consultada, para no repetir la peticion al azar. */
let ultimaConsulta = null

const claveDeConsulta = ({ companyId = "", limite = LIMITE_DE_AUDITORIA, desde = "", hasta = "",
  modulo = "", accion = "", usuario = "" } = {}) =>
  [companyId, limite, desde, hasta, modulo, accion, usuario].join("|")

export const recargarAuditoria = async (opciones = {}) => {
  const { companyId = "", limite = LIMITE_DE_AUDITORIA, desde = "", hasta = "", modulo = "",
    accion = "", usuario = "" } = opciones
  const consulta = claveDeConsulta(opciones)

  cargando.value = true
  error.value = null

  try {
    const parametros = new URLSearchParams({ limite: String(limite) })

    if (companyId) parametros.set("companyId", companyId)
    // Los filtros van al servidor (17-12-2026); el usuario, por su número.
    if (desde) parametros.set("desde", desde)
    if (hasta) parametros.set("hasta", hasta)
    if (modulo) parametros.set("modulo", modulo)
    if (accion) parametros.set("accion", accion)
    if (usuario) parametros.set("usuario", String(usuario).replace(/^user-0*/, ""))

    const filas = (await pedirAutenticado(`/api/audit?${parametros}`)) || []

    filasCrudas.value = filas
    llegoAlTope.value = filas.length >= limite
    ultimaConsulta = consulta
  } catch (e) {
    // Un 403 aca es lo esperado para quien no tiene audit-view.
    error.value = e.message
    filasCrudas.value = []
    avisarPedido("[auditoria] no disponible:", e, "warn")
  } finally {
    cargando.value = false
  }

  return registros.value
}

/** Evita repetir la consulta si ya se trajo lo mismo. */
export const asegurarAuditoria = async (opciones = {}) => {
  const consulta = claveDeConsulta(opciones)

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
