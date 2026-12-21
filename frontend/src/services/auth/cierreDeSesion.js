/*
 * CERRAR SESIÓN DE VERDAD (17-12-2026, pendiente de Sebastián).
 *
 * Hasta esa fecha el botón llamaba a la API SIN ESPERARLA y navegaba a
 * `/login`; el guard veía la sesión todavía viva y devolvía a la plataforma,
 * que quedaba vacía como «Invitado». Las otras pestañas seguían abiertas, el
 * navegador conservaba la última empresa y la vista, y «atrás» volvía a
 * mostrar la plataforma. Ahora, en este orden:
 *
 *   1  la API invalida la sesión (y queda en Auditoría: «Cierre de sesión»)
 *   2  se borran los DATOS de la sesión del navegador; las preferencias de
 *      pantalla de cada persona (`claveDePersona`) se quedan
 *   3  las otras pestañas se enteran (BroadcastChannel, y el evento
 *      `storage` donde no hay canal) y pasan al ingreso
 *   4  se CARGA `/login` de nuevo: la memoria de la página se va entera
 *   5  una página que el navegador restaura de su caché («atrás») se recarga,
 *      y sin sesión el router la manda al ingreso
 */
const CANAL = "sinergy-sesion"
export const CLAVE_CIERRE = "sinergy-sesion-cerrada"

// Lo que es de la sesión o de la empresa, no una preferencia de pantalla.
const DATOS_DE_SESION = [
  /^sinergy-last-company-id$/,
  /^sinergy-active-workspace-v1$/,
  /^sinergy-workspaces-v1$/,
  /^sinergy-reverse-geocoding-cache-v1$/,
  /^sinergy-itinerary-selected-point$/,
  /^sinergy-driver-license-alerts/,
  /^sinergy-vehicle-asset-groups$/,
  /^activos\.planned-routes/,
]

/** Lo marca `logout` antes de llamar a la API: la sesión que se pierde por
 *  salir NO es una sesión vencida (App.vue no la trata como tal). */
export const salida = { enCurso: false }

export const esDatoDeSesion = (clave) => DATOS_DE_SESION.some((re) => re.test(String(clave || "")))

export const borrarDatosDeSesion = (almacen = globalThis.localStorage, sesion = globalThis.sessionStorage) => {
  try {
    for (const clave of Object.keys(almacen || {})) if (esDatoDeSesion(clave)) almacen.removeItem(clave)
  } catch { /* sin almacenamiento: nada que borrar */ }
  try { sesion?.clear() } catch { /* idem */ }
}

const enElIngreso = () => /^\/login\b/.test(globalThis.location?.pathname || "")

export const irAlIngreso = () => {
  if (!enElIngreso()) globalThis.location.replace("/login")
}

export const avisarCierreAOtrasPestanas = () => {
  try { new BroadcastChannel(CANAL).postMessage("cerrada") } catch { /* sin canal */ }
  try { globalThis.localStorage.setItem(CLAVE_CIERRE, String(Date.now())) } catch { /* sin almacenamiento */ }
}

/** Una vez, al arrancar la aplicación. */
export const escucharCierreDeSesion = () => {
  const alCerrar = () => {
    borrarDatosDeSesion()
    irAlIngreso()
  }
  try { new BroadcastChannel(CANAL).onmessage = (e) => e.data === "cerrada" && alCerrar() } catch { /* sin canal */ }
  globalThis.addEventListener?.("storage", (e) => { if (e.key === CLAVE_CIERRE) alCerrar() })
  // «Atrás» desde el ingreso: la página vuelve de la caché del navegador con
  // los datos a la vista. Se recarga y el router decide con la sesión real.
  globalThis.addEventListener?.("pageshow", (e) => { if (e.persisted) globalThis.location.reload() })
}
