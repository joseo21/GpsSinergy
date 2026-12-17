import { computed, unref } from "vue"

import { useAccessControl } from "./useAccessControl.js"
import { accionesPermitidas } from "../../utils/auth/accionesPermitidas.js"

/**
 * Las acciones permitidas en la empresa de la pantalla, reactivas. Ver
 * `utils/auth/accionesPermitidas.js`: una accion que la API rechazaria
 * no se muestra.
 */
export const useAccionesPermitidas = (companyId) => {
  const { canAccessFunction, isPlatformAdmin } = useAccessControl()

  return computed(() =>
    accionesPermitidas(canAccessFunction, unref(companyId), { esPlataforma: Boolean(unref(isPlatformAdmin)) }))
}
