import { revisarIdDeSalida } from "../../utils/ids.js"
import { ref } from "vue"

import { normalizarUsuario } from "../access/accessScopeMapping.js"
import { suspensionDe } from "../../utils/auth/cuentaSuspendida.js"
import { empresasPerdidas, esSinAccesoAEmpresa } from "../../utils/auth/accesosPerdidos.js"

/**
 * Autenticacion contra la API.
 *
 * Reemplaza a createMockAuthAdapter. Diferencias de fondo:
 *
 *   - La sesion vive en cookies httpOnly que pone el servidor. El
 *     JavaScript no puede leerlas: un XSS no puede robar el token.
 *   - El access token dura 15 minutos. Cuando una peticion devuelve 401,
 *     se intenta refrescar una sola vez y se reintenta. Si el refresco
 *     falla, se cierra la sesion.
 *   - Los permisos vienen del servidor y son informativos para la UI. La
 *     decision real la toma la API en cada endpoint: ocultar un boton no
 *     es seguridad, es cortesia.
 */

const API_BASE = (import.meta.env?.VITE_API_BASE || "").replace(/\/$/, "")

const usuario = ref(null)
const cargando = ref(false)
const sesionExpirada = ref(false)
/**
 * `{empresas, contacto}` cuando la API rechazo por EMPRESA SUSPENDIDA
 * (`utils/auth/cuentaSuspendida.js`), o null. La anotan el ingreso, el
 * refresco y la restauracion: una sesion abierta se corta en el refresco,
 * asi que `App.vue` la mira y lleva a la pantalla de ingreso, que muestra
 * el aviso en vez de solo sacar a la persona.
 */
const cuentaSuspendida = ref(null)
// Las empresas a las que se le quito el acceso con la sesion abierta
// (multiempresa, 23-12-2026). App.vue avisa y la saca de ahi.
export const accesosPerdidos = ref([])
// Quien tiene una lista que depende de las empresas (la de la cuenta de
// plataforma sale de /api/companies, una vez por sesion) se anota aca para
// volver a pedirla cuando aparece un 403 «Sin acceso a esa empresa».
const alRevisarAccesos = new Set()
export const cuandoCambienLasEmpresas = (fn) => alRevisarAccesos.add(fn)
let ultimaRevisionDeAccesos = 0

let refrescando = null

const bruto = async (ruta, opciones = {}) => {
  return fetch(`${API_BASE}${ruta}`, {
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    ...opciones,
  })
}

const detalleDeError = async (r) => {
  try {
    const cuerpo = await r.json()
    const suspension = suspensionDe(cuerpo)
    if (suspension) {
      cuentaSuspendida.value = suspension
      return cuerpo.detail.mensaje || "Cuenta suspendida"
    }
    if (typeof cuerpo?.detail === "string") return cuerpo.detail
    if (Array.isArray(cuerpo?.detail)) return cuerpo.detail[0]?.msg || `HTTP ${r.status}`
  } catch {
    /* respuesta sin JSON */
  }
  return `HTTP ${r.status}`
}

/** Un solo refresco en vuelo aunque varias peticiones fallen a la vez. */
const refrescar = async () => {
  if (!refrescando) {
    refrescando = (async () => {
      const r = await bruto("/api/auth/refresh", { method: "POST" })
      // El cuerpo se lee: si la empresa se suspendio, ahi viene el aviso.
      if (!r.ok) throw new Error(await detalleDeError(r))
      usuario.value = normalizarUsuario(await r.json())
      return usuario.value
    })().finally(() => {
      refrescando = null
    })
  }
  return refrescando
}

/**
 * Peticion autenticada con reintento unico tras refrescar.
 *
 * ES LA PUERTA UNICA A `/api/`: la usan los 41 modulos que hablan con el
 * servidor --los `fetch` directos que quedan son a OSRM, a Nominatim y a
 * los assets de marca-- y por eso el control de los IDS CON PREFIJO vive
 * aca y no en cada llamador. Ver `utils/ids.js`: cuatro veces el mismo
 * error, y las cuatro fueron un llamador NUEVO, asi que el control no
 * puede depender de que alguien se acuerde de normalizar.
 */
const respuestaAutenticada = async (ruta, opciones = {}) => {
  ;({ ruta, opciones } = revisarIdDeSalida(ruta, opciones))

  let r
  try {
    r = await bruto(ruta, opciones)
  } catch (e) {
    // La ruta viaja en el error: sin ella el aviso no dice QUE pedido fallo.
    e.ruta = ruta
    throw e
  }

  if (r.status === 401 && !ruta.startsWith("/api/auth/")) {
    try {
      await refrescar()
      r = await bruto(ruta, opciones)
    } catch {
      usuario.value = null
      sesionExpirada.value = true
      throw new Error("Sesion expirada")
    }
  }

  if (!r.ok) {
    const detalle = await detalleDeError(r)
    if (esSinAccesoAEmpresa(r.status, detalle)) revisarAccesos()
    // El codigo viaja con el error. Sin esto, quien llama solo tiene el
    // texto y no puede distinguir "no hay datos" de "el archivo esta
    // ocupado, proba de nuevo", que son cosas muy distintas para el que
    // esta mirando la pantalla.
    const error = new Error(detalle)
    error.status = r.status
    error.ruta = ruta
    throw error
  }

  return r
}

/*
 * UN 403 «SIN ACCESO A ESA EMPRESA» PUEDE SER QUE SE LO ACABAN DE QUITAR: se
 * vuelve a pedir la sesion (a lo sumo cada 5 s: Flota hace varios pedidos a
 * la vez) y se anotan las empresas que ya no estan. Si no se perdio ninguna,
 * era un pedido a una empresa que nunca tuvo, y no se dice nada.
 */
const revisarAccesos = async () => {
  if (Date.now() - ultimaRevisionDeAccesos < 5000) return
  ultimaRevisionDeAccesos = Date.now()
  const antes = usuario.value?.accesses || []
  try {
    await refrescar()
  } catch {
    return
  }
  const perdidas = empresasPerdidas(antes, usuario.value?.accesses || [])
  if (perdidas.length) accesosPerdidos.value = perdidas
  for (const fn of alRevisarAccesos) Promise.resolve().then(fn).catch(() => {})
}

export const pedirAutenticado = async (ruta, opciones = {}) => {
  const r = await respuestaAutenticada(ruta, opciones)

  return r.status === 204 ? null : r.json()
}

/**
 * Un ARCHIVO de la API (la foto de una licencia, 17-11-2026): la misma
 * puerta --sesion, refresco, el control de ids-- pero devuelve el Blob en
 * vez de leer JSON.
 */
/** El usuario de la sesion (o null), para quien necesite sus accesos sin componente. */
export const usuarioActual = () => usuario.value

export const pedirArchivoAutenticado = async (ruta) => (await respuestaAutenticada(ruta)).blob()

export const createApiAuthAdapter = () => {
  const login = async (email, password) => {
    cargando.value = true
    sesionExpirada.value = false
    cuentaSuspendida.value = null
    try {
      const r = await bruto("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: String(email || "").trim(), password }),
      })
      if (!r.ok) throw new Error(await detalleDeError(r))
      usuario.value = normalizarUsuario(await r.json())
      return usuario.value
    } finally {
      cargando.value = false
    }
  }

  const logout = async () => {
    try {
      await bruto("/api/auth/logout", { method: "POST" })
    } finally {
      usuario.value = null
    }
  }

  /** Restaura la sesion al cargar la app. Null si no hay sesion valida. */
  const restaurar = async () => {
    cargando.value = true
    try {
      // El access token dura 15 min: al recargar la pagina despues de
      // ese tiempo, /me da 401 con solo el refresh en la cookie. Sin
      // este intento, la sesion se pierde aunque el refresh siga vivo.
      try {
        const r = await bruto("/api/auth/me")
        if (r.ok) {
          usuario.value = normalizarUsuario(await r.json())
          return usuario.value
        }
      } catch {
        /* red caida: se intenta refresh igual */
      }
      try {
        return await refrescar()
      } catch {
        usuario.value = null
        return null
      }
    } finally {
      cargando.value = false
    }
  }

  const cambiarPassword = async (actual, nueva) =>
    pedirAutenticado("/api/auth/change-password", {
      method: "POST",
      body: JSON.stringify({ actual, nueva }),
    })

  /**
   * Solo para habilitar o esconder controles en la UI.
   *
   * La API manda los permisos efectivos como {funcionId: {accion: true}},
   * no como lista de ids: preguntar por la accion concreta es lo unico
   * que distingue "puede ver" de "puede editar".
   */
  const tienePermiso = (funcion, companyId = null, accion = "view") => {
    const accesos = usuario.value?.accesses || []
    return accesos.some(
      (a) =>
        (!companyId || a.companyId === companyId) && Boolean(a.permissions?.[funcion]?.[accion]),
    )
  }

  return {
    usuario,
    cargando,
    sesionExpirada,
    cuentaSuspendida,
    login,
    logout,
    restaurar,
    cambiarPassword,
    tienePermiso,
    pedirAutenticado,
  }
}
