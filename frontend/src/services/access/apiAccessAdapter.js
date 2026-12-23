import { ref, shallowRef } from "vue"

import { cuandoCambienLasEmpresas, pedirAutenticado, usuarioActual } from "../auth/apiAuthAdapter.js"
import { empresaActiva } from "../reports/empresaActiva.js"
import { causaDeError, esPedidoCortado } from "../../utils/red/pedidoCortado.js"

/**
 * Adaptador de acceso contra la API.
 *
 * Reemplaza a createMockAccessAdapter manteniendo el contrato: cuatro
 * refs reactivos que useAccessControl consume.
 *
 *   companies       -> /api/companies
 *   applications    -> /api/catalog
 *   assets          -> /api/assets
 *   moduleFunctions -> /api/catalog
 *
 * Un detalle importante: /api/assets ya viene filtrado por los permisos
 * del usuario, resuelto en SQL con activos_autorizados(). El filtro de
 * visibleAssets en el frontend pasa a ser cosmetico sobre un conjunto ya
 * autorizado. La seguridad esta en el servidor; el frontend solo decide
 * que muestra.
 *
 * Los refs son compartidos a nivel de modulo, igual que en el mock: si
 * cada llamada creara los suyos, cada componente pediria la lista de
 * nuevo y verian datos distintos entre si.
 */

const companies = ref([])
const applications = ref([])
const assets = shallowRef([])
const moduleFunctions = ref([])
const modules = ref([])
const roles = ref([])

const cargando = ref(false)
const error = ref(null)

/**
 * Va por pedirAutenticado en vez de fetch directo: comparte el reintento
 * unico tras refrescar del adaptador de auth. El access token dura 15
 * minutos, asi que sin esto cualquier recarga pasado ese rato vaciaba el
 * catalogo con un 401 en lugar de renovar la sesion.
 */
const pedir = (ruta) => pedirAutenticado(ruta)

/**
 * Los tres endpoints se piden en paralelo y se resuelven por separado.
 *
 * Con Promise.all, un solo endpoint caido dejaba vacios los tres refs y
 * la app entera se quedaba sin empresas aunque /api/companies hubiera
 * respondido bien. Con allSettled cada respuesta buena se aplica y las
 * que fallan dejan el valor anterior en pie: un fallo transitorio no
 * borra lo que ya estaba en pantalla.
 */
/*
 * LOS ACTIVOS SON LOS DE LA EMPRESA DE LA DIRECCION (19-11-2026). Es la
 * lista de la que sale Flota (`visibleAssets`, filtrada por empresa). Se
 * pedia SIN empresa y la API, sin `companyId`, toma el primer acceso del
 * usuario: para la cuenta de plataforma, la primera empresa por nombre
 * --desde el 18-11-2026 «Empresa de prueba Sinergy», sin vehiculos--, y
 * Flota de Sinergy Interno salia vacia al entrar desde Empresas. Ahora se
 * pide con la empresa y `asegurarActivosDe` la vuelve a pedir cuando la
 * ruta cambia de empresa.
 */
let empresaDeActivos = null
let pedidoDeActivos = 0

// EL ULTIMO PEDIDO DE ACTIVOS, para que Flota lo reuse (24-11-2026): la
// sesion pide /api/assets de la empresa al cargar la pagina y Flota lo volvia
// a pedir segundos despues, la misma lista dos veces. En una red que pierde
// paquetes son ~15 KB que compiten con todo lo demas.
let ultimoPedidoDeActivos = null
export const REUSO_DE_ACTIVOS_MS = 15000

/**
 * La promesa del pedido de activos de `empresa` si salio hace menos de
 * `REUSO_DE_ACTIVOS_MS` (en curso o ya contestado), o `null`. Solo para una
 * PRIMERA carga: despues de crear o editar un activo se pide de nuevo.
 */
export const activosRecientesDe = (empresa, ahora = Date.now()) => {
  const u = ultimoPedidoDeActivos
  if (!u || u.empresa !== (empresa || null)) return null
  return ahora - u.en < REUSO_DE_ACTIVOS_MS ? u.promesa : null
}

const pedirActivos = (empresa) => {
  empresaDeActivos = empresa || null
  pedidoDeActivos += 1
  const promesa = pedir(
    empresa ? `/api/assets?companyId=${encodeURIComponent(empresa)}` : "/api/assets",
  )
  ultimoPedidoDeActivos = { empresa: empresa || null, promesa, en: Date.now() }
  // Un pedido que fallo no se reusa: el siguiente vuelve a intentar.
  promesa.catch(() => {
    if (ultimoPedidoDeActivos?.promesa === promesa) ultimoPedidoDeActivos = null
  })
  return promesa
}

/** Vuelve a pedir los activos si la empresa no es la que ya esta cargada. */
export const asegurarActivosDe = async (empresa) => {
  if (!empresa || empresa === empresaDeActivos) return assets.value
  const este = pedidoDeActivos + 1
  try {
    const lista = await pedirActivos(empresa)
    if (este === pedidoDeActivos) assets.value = lista || []
  } catch (e) {
    if (!esPedidoCortado(e)) console.error(`[acceso] no se pudieron cargar los activos: ${causaDeError(e)}`)
  }
  return assets.value
}

export const recargarAcceso = async () => {
  cargando.value = true
  error.value = null

  // SOLO DE UNA EMPRESA CON ACCESO (01-12-2026): con una direccion de una
  // empresa sin permiso (`/app/company-999/...`) se pedia /api/assets de esa
  // empresa ANTES de que el router redirigiera, y la API contestaba 403 en
  // la consola. Ahora, si la empresa de la direccion no es de los accesos del
  // usuario --o, para la cuenta de plataforma, no esta entre las empresas--,
  // se piden los activos sin empresa, como fuera de una pagina de empresa.
  const usuario = usuarioActual()
  const propias = new Set((usuario?.accesses || []).map((a) => String(a?.companyId ?? "")))
  const deLaDireccion = empresaActiva()
  const promesaDeEmpresas = pedir("/api/companies")
  // El numero del pedido de activos: si otra empresa se pide mientras esta
  // carga, la respuesta que llega tarde no pisa a la vigente.
  let esteDeActivos = 0
  const promesaDeActivos = (async () => {
    let empresa = deLaDireccion
    if (empresa && !propias.has(empresa)) {
      const empresas = usuario?.isPlatformAdmin ? await promesaDeEmpresas.catch(() => []) : []
      if (!(empresas || []).some((c) => String(c?.id) === empresa)) empresa = ""
    }
    const promesa = pedirActivos(empresa)
    esteDeActivos = pedidoDeActivos
    return promesa
  })()

  const [catalogo, listaEmpresas, listaActivos] = await Promise.allSettled([
    pedir("/api/catalog"),
    promesaDeEmpresas,
    promesaDeActivos,
  ])

  const fallos = []

  if (catalogo.status === "fulfilled") {
    const datos = catalogo.value || {}
    modules.value = datos.modules || []
    moduleFunctions.value = datos.moduleFunctions || []
    applications.value = datos.applications || []
    roles.value = datos.roles || []
  } else {
    if (!esPedidoCortado(catalogo.reason)) fallos.push(`/api/catalog: ${causaDeError(catalogo.reason)}`)
  }

  if (listaEmpresas.status === "fulfilled") {
    companies.value = listaEmpresas.value || []
  } else {
    if (!esPedidoCortado(listaEmpresas.reason)) fallos.push(`/api/companies: ${causaDeError(listaEmpresas.reason)}`)
  }

  if (listaActivos.status === "fulfilled") {
    if (esteDeActivos === pedidoDeActivos) assets.value = listaActivos.value || []
  } else {
    if (!esPedidoCortado(listaActivos.reason)) fallos.push(`/api/assets: ${causaDeError(listaActivos.reason)}`)
  }

  if (fallos.length) {
    error.value = fallos.join(" | ")
    console.error(`[acceso] no se pudo cargar: ${error.value}`)
  }

  cargando.value = false

  return { companies, applications, assets, moduleFunctions }
}

// Una empresa eliminada (o una nueva) con la pestaña abierta: la lista de
// empresas se vuelve a pedir en vez de seguir pidiendo la que ya no esta
// (23-12-2026; la vista global de Sin reporte quedaba en cero).
cuandoCambienLasEmpresas(() => recargarAcceso())

export const createApiAccessAdapter = () => {
  // La carga NUNCA se dispara sola al instanciar el adaptador: el router
  // (via useAccessControl) lo hace en cuanto arranca la app, antes de
  // que exista sesion. La carga real la ordena useAuthSession: una vez
  // via sesionLista (recarga de pagina) y una vez tras login() exitoso.
  return {
    companies,
    applications,
    assets,
    moduleFunctions,
    modules,
    roles,
    cargando,
    error,
    recargar: recargarAcceso,
  }
}
