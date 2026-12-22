import { avisarPedido } from "../../utils/red/pedidoCortado.js"
import { ref, shallowRef } from "vue"

import { activosRecientesDe, recargarAcceso } from "../access/apiAccessAdapter.js"
import { pedirAutenticado } from "../auth/apiAuthAdapter.js"
import { empresaActiva } from "../reports/empresaActiva.js"
import { aplanarVariablesDeEquipo } from "../../data/apiTelemetryStream.js"

/**
 * Adaptador de activos contra la API.
 *
 * Reemplaza a createMockActivosAdapter: misma firma y mismo contrato
 * (`activos` es un ref reactivo), pero los datos vienen de Aurora en vez
 * de la semilla y localStorage.
 *
 * Consecuencia practica: un activo dado de alta desde la interfaz queda
 * en la base, lo ven todos los usuarios desde cualquier navegador, y su
 * IMEI entra automaticamente a la whitelist del ingestor, asi que el
 * equipo puede conectar de inmediato.
 *
 * El ref es compartido a nivel de modulo a proposito: todos los
 * componentes que llamen a este adaptador ven la misma lista, igual que
 * pasaba con useMockDatabase.
 */

const activos = shallowRef([])
const cargando = ref(false)
const error = ref(null)
let cargaInicial = null

/**
 * Toda la flota pasa por aca, y por el mismo camino que el resto.
 *
 * Esto era un `fetch` crudo que hacia exactamente lo mismo que
 * `pedirAutenticado` -- credenciales, cabecera, detalle del error, 204
 * sin cuerpo -- salvo lo unico que importaba: refrescar el token cuando
 * vence. El acceso dura quince minutos, asi que una pestana abierta mas
 * que eso dejaba de poder recargar la lista de activos y daba "HTTP 401"
 * al crear o editar uno. Era la misma falla que tenia la telemetria.
 */
const pedir = (ruta, opciones = {}) => pedirAutenticado(ruta, opciones)

/**
 * Deja las variables del equipo aplanadas como `io:<nombre>` en cada
 * activo. El stream en vivo ya las trae asi, pero hasta el primer aviso
 * por WebSocket la tabla solo tiene lo que vino en /api/assets: sin esto,
 * el selector de columnas arrancaba sin ninguna variable y se iban
 * llenando de a poco a medida que reportaban los equipos.
 */
const conVariables = (lista = []) => {
  return lista.map((activo) => ({
    ...activo,
    ...aplanarVariablesDeEquipo(activo?.ioExtra || {}),
  }))
}

/*
 * LA FLOTA ES LA DE LA EMPRESA DE LA DIRECCION (19-11-2026).
 *
 * Se pedia `/api/assets` SIN empresa, una sola vez por sesion. La API,
 * sin `companyId`, toma el PRIMER acceso del usuario, y para la cuenta de
 * plataforma los accesos van por nombre: desde el 18-11-2026 el primero es
 * «Empresa de prueba Sinergy», sin vehiculos, y Flota de Sinergy Interno
 * salia vacia al entrar desde Empresas. Antes el primero era Sinergy
 * Interno y el defecto no se veia. Es la misma familia que la regla de los
 * ids: un pedido que no dice lo que pide.
 *
 * Ahora se pide con la empresa de la ruta y se vuelve a pedir cuando la
 * ruta cambia de empresa. El numero de pedido descarta una respuesta que
 * llega tarde de la empresa anterior.
 */
let empresaCargada = null
let pedidoVigente = 0

const rutaDeActivos = (empresa) =>
  empresa ? `/api/assets?companyId=${encodeURIComponent(empresa)}` : "/api/assets"

const recargar = async (empresa = empresaActiva(), { reusar = false } = {}) => {
  const este = ++pedidoVigente
  empresaCargada = empresa
  cargando.value = true
  error.value = null
  try {
    // La primera carga reusa el pedido que la sesion acaba de hacer de la
    // misma empresa (apiAccessAdapter.activosRecientesDe): es la misma lista.
    const reciente = reusar ? activosRecientesDe(empresa) : null
    const lista = conVariables(await (reciente || pedir(rutaDeActivos(empresa))))
    if (este === pedidoVigente) activos.value = lista
  } catch (e) {
    if (este === pedidoVigente) error.value = e.message
    avisarPedido("[activos] no se pudieron cargar:", e)
  } finally {
    if (este === pedidoVigente) cargando.value = false
  }
  return activos.value
}

/** Recarga solo si la empresa pedida no es la que ya esta cargada. */
export const asegurarFlotaDe = (empresa = empresaActiva()) =>
  empresa && empresa !== empresaCargada
    ? recargar(empresa, { reusar: true })
    : Promise.resolve(activos.value)

/** Reemplaza el activo en la lista sin recargarla entera. */
const reemplazar = (crudo) => {
  const activo = { ...crudo, ...aplanarVariablesDeEquipo(crudo?.ioExtra || {}) }
  const i = activos.value.findIndex((a) => a.id === activo.id)
  if (i === -1) activos.value = [...activos.value, activo]
  else activos.value = activos.value.map((a) => (a.id === activo.id ? activo : a))
  return activo
}

/*
 * RETIRAR E INSTALAR EL GPS (tanda 7): el vehiculo es el mismo, con todo su
 * historial; el IMEI es lo que tiene instalado. Esperan la respuesta y TIRAN
 * si la API rechaza (el cuadro muestra el motivo). Devuelven el activo.
 */
export const retirarGpsDeActivo = async (id) => {
  const actualizado = await pedir(`/api/assets/${id}/gps/retiro`, { method: "POST" })
  reemplazar(actualizado)
  await recargarAcceso()
  return actualizado
}

export const instalarGpsEnActivo = async (id, { imei, modelo } = {}) => {
  const actualizado = await pedir(`/api/assets/${id}/gps/instalacion`, {
    method: "POST",
    body: JSON.stringify({ imei: String(imei || "").trim(), modelo: modelo || null }),
  })
  reemplazar(actualizado)
  await recargarAcceso()
  return actualizado
}

export const createApiActivosAdapter = () => {
  // Una sola carga inicial aunque varios componentes pidan el adaptador; y
  // si la ruta ya es de otra empresa, la lista se vuelve a pedir.
  if (!cargaInicial) cargaInicial = recargar(empresaActiva(), { reusar: true })
  else asegurarFlotaDe()

  const createActivo = async ({ activo, companyId }) => {
    const creado = await pedir("/api/assets", {
      method: "POST",
      body: JSON.stringify({
        imei: String(activo.imei || activo.deviceId || "").trim(),
        vehiculo: activo.vehiculo || activo.nombre || activo.name,
        patente: activo.patente || activo.patent,
        modelo: activo.trackerModel || activo.modelo,
        assetType: activo.assetType || activo.tipoActivo,
        mapIcon: activo.mapIcon || activo.markerIcon,
        conductor: activo.conductor,
        ciudad: activo.ciudad,
        sucursalId: activo.sucursalId,
        marca: activo.marca,
        modeloVehiculo: activo.modeloVehiculo,
        anio: activo.anio ? Number(activo.anio) : null,
        vin: activo.vin,
        color: activo.color,
        sim: activo.sim,
        notas: activo.descripcion || activo.notas,
        tenantId: Number(String(companyId || "company-001").replace(/\D/g, "")) || 1,
      }),
    })
    reemplazar(creado)
    await recargarAcceso()
    return creado
  }

  const updateActivo = async (id, cambios = {}) => {
    const actualizado = await pedir(`/api/assets/${id}`, {
      method: "PATCH",
      body: JSON.stringify(cambios),
    })
    reemplazar(actualizado)
    await recargarAcceso()
    return actualizado
  }

  const deleteActivo = async (id) => {
    await pedir(`/api/assets/${id}`, { method: "DELETE" })
    activos.value = activos.value.filter((a) => a.id !== id)
    await recargarAcceso()
    return true
  }

  return {
    activos,
    cargando,
    error,
    recargar,
    createActivo,
    updateActivo,
    deleteActivo,
  }
}
