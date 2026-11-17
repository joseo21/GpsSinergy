/**
 * LOS AJUSTES AVANZADOS: las calibraciones que no elige el cliente.
 *
 * Son los siete de `umbrales_informe`: el margen con que se cierra una
 * excursión de temperatura, los cuatro de cargas y caídas de nivel, y los
 * dos de falla técnica de ignición. Cada uno salió de una medición
 * nuestra sobre esta flota, no de una preferencia, y cada uno cambia lo
 * que dice un informe.
 *
 * Los pide y los guarda SOLO el administrador de plataforma, y eso lo
 * exige la API --`exigir_admin_plataforma`-- y no esta pantalla: hasta el
 * 15-10-2026 bastaba con `assets-manage:edit`, el mismo permiso que
 * cambiarle el nombre a un camión. Esconder una solapa no es seguridad.
 */

import { pedirAutenticado } from "../auth/apiAuthAdapter.js"
import { empresaActiva } from "../reports/empresaActiva.js"

const conEmpresa = (ruta) => {
  const id = empresaActiva()
  return id ? `${ruta}?empresa=${encodeURIComponent(id)}` : ruta
}

/** Devuelve `{umbrales, fabrica, propio}`: el valor y de dónde sale. */
export const traerAjustes = () => pedirAutenticado(conEmpresa("/api/umbrales-informe"))

/**
 * Los SIETE juntos. El PUT hace un UPSERT de la fila ENTERA, así que
 * mandar dos pisaría los otros cinco con el valor por defecto de la
 * columna sin que nadie se enterara.
 */
export const guardarAjustes = (a) =>
  pedirAutenticado(conEmpresa("/api/umbrales-informe"), {
    method: "PUT",
    body: JSON.stringify({
      fallaRalentiPct: Number(a.fallaRalentiPct),
      fallaMarchaMin: Number(a.fallaMarchaMin),
      cargaMinPts: Number(a.cargaMinPts),
      cargaVentanaMin: Number(a.cargaVentanaMin),
      caidaMinPts: Number(a.caidaMinPts),
      caidaPtsMin: Number(a.caidaPtsMin),
      margenVueltaC: Number(a.margenVueltaC),
    }),
  })
