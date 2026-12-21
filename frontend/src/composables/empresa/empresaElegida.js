/*
 * LA EMPRESA ELEGIDA: UNA SOLA FUENTE (01-12-2026).
 *
 * La que MANDA es la de la direccion (`/app/<empresa>/...`). Cuando la
 * pantalla no tiene empresa en la direccion --Empresas, o una direccion
 * vieja sin empresa-- vale la ULTIMA que se eligio, que el router anota cada
 * vez que se entra a una pantalla de empresa.
 *
 * Hasta esa fecha el menu, en una pantalla sin empresa, caia en la PRIMERA
 * empresa de la lista: el administrador de plataforma elegia «Transportes
 * San Pedro», pasaba por Sin reporte (que para el iba a `/offline`, sin
 * empresa) y Conductores, Mantenciones, Alertas y Configuracion lo llevaban
 * a Sinergy Interno. Y como el router anotaba esa como la ultima, Flota
 * tambien se cambiaba despues.
 */
import { usuarioActual } from "../../services/auth/apiAuthAdapter.js"
import { guardarPreferencia, leerPreferencia } from "../../services/preferences/apiPreferencesAdapter.js"
import { avisarPedido } from "../../utils/red/pedidoCortado.js"
import { ref } from "vue"

import { readStorageValue, removeStorageValue, writeStorageValue } from "../../services/storage/browserStorage.js"

export const CLAVE_ULTIMA_EMPRESA = "sinergy-last-company-id"
export const PREFERENCIA_ULTIMA_EMPRESA = "ultima-empresa"

const ultima = ref(String(readStorageValue(CLAVE_ULTIMA_EMPRESA) || ""))

/** La ultima empresa elegida (reactiva). */
export const ultimaEmpresaElegida = ultima

/** La anota el router al entrar a una pantalla de empresa. */
export const recordarEmpresa = (empresaId) => {
  const id = String(empresaId || "")
  ultima.value = id
  if (id) writeStorageValue(CLAVE_ULTIMA_EMPRESA, id)
  else removeStorageValue(CLAVE_ULTIMA_EMPRESA)
}

/*
 * LA PERSONA ELIGE OTRA EMPRESA (17-12-2026, decisión del usuario): en el
 * buscador o con «Abrir empresa». Recién ahí se guarda en el SERVIDOR, y al
 * volver a entrar --desde este u otro computador, o el celular-- se abre esa.
 *
 * NO se guarda al entrar a una pantalla (eso es `recordarEmpresa`, que llama
 * el router): «entrar y mirar no escribe nada» (regla del 11-11-2026), y abrir
 * un enlace de otra empresa es mirar. El verificador lo exige.
 */
export const elegirEmpresa = (empresaId) => {
  const id = String(empresaId || "")
  if (!id || !usuarioActual() || leerPreferencia(PREFERENCIA_ULTIMA_EMPRESA, "") === id) return
  guardarPreferencia(PREFERENCIA_ULTIMA_EMPRESA, id).catch((e) =>
    avisarPedido("[empresa] no se pudo recordar la última empresa:", e, "warn"))
}

/** La de la direccion, o si no tiene, la ultima elegida. */
export const empresaElegidaDe = (route) => String(route?.params?.empresaId || "") || ultima.value

/*
 * CAMBIAR DE EMPRESA SIN CAMBIAR DE MODULO: la misma direccion con la otra
 * empresa. Devuelve "" si la direccion actual no es de empresa.
 */
export const mismaPantallaEnOtraEmpresa = (rutaActual, empresaId) => {
  const m = String(rutaActual || "").match(/^\/app\/[^/]+(\/.*)?$/)
  if (!m || !empresaId) return ""
  return `/app/${empresaId}${m[1] || "/activos"}`
}
