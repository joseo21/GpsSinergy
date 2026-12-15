import { computed, onMounted, unref } from "vue"

import {
  createApiVehicleGroupsAdapter,
  refrescarGruposVehiculares,
} from "../../services/activos/apiVehicleGroupsAdapter.js"
import { conGruposDeVehiculos, gruposParaElInforme } from "../../utils/reports/gruposDelInforme.js"

/**
 * LOS GRUPOS DE VEHICULOS DE «EJECUTAR INFORME» Y «PROGRAMAR» (15-12-2026).
 *
 * La biblioteca le pasaba `groups = []` a los dos cuadros, asi que el filtro
 * solo ofrecia «Todos» y «Sin grupo» --mas los grupos que se pudieran adivinar
 * de los activos, con el nombre «Grupo 7»--, y uno recien creado no aparecia
 * nunca. Ahora:
 *
 *   - los grupos salen de la MISMA lista de modulo que usan Flota y el
 *     encabezado (`apiVehicleGroupsAdapter`), que crear, renombrar y borrar
 *     ya actualizan;
 *   - y se vuelven a pedir CADA VEZ que se abre el cuadro: un grupo que creo
 *     otra persona aparece sin recargar la pagina.
 *
 * La pertenencia sale del grupo (`assetIds`) y no de los activos: la lista de
 * activos se trae una vez y no se entera de un grupo nuevo.
 */
export function useGruposDelInforme({ companyId, assets }) {
  const { groupsByCompanyId } = createApiVehicleGroupsAdapter()

  const empresas = computed(() => {
    const propia = String(unref(companyId) || "").trim()
    if (propia) return [propia]
    // «Todas las empresas»: las de los activos que se ofrecen.
    return [...new Set((unref(assets) || []).map((a) => String(a?.companyId || "").trim()).filter(Boolean))]
  })

  const refrescar = () => Promise.all(empresas.value.map((e) => refrescarGruposVehiculares(e)))
  onMounted(refrescar)

  const grupos = computed(() =>
    gruposParaElInforme(empresas.value.flatMap((e) => groupsByCompanyId.value[e] || [])))

  const assetsConGrupos = computed(() => conGruposDeVehiculos(unref(assets) || [], grupos.value))

  return { grupos, assetsConGrupos, refrescar }
}
