import { computed, ref, shallowRef, watch } from "vue"

import {
  crearConductor,
  editarConductor,
  renovarLicencia,
  traerConductores,
} from "../../services/conductores/apiConductoresService.js"
import { contarPorVencimiento, filtrarConductores, ordenarPorAtencion } from "../../utils/conductores/conductores.js"

/**
 * La lista de conductores de UNA empresa.
 *
 * Cada escritura reemplaza la fila por la que devuelve la API, en vez de
 * volver a pedir la lista entera: la respuesta ya trae el estado de la
 * licencia recalculado. La lista se REEMPLAZA entera (`shallowRef`).
 */
export function useConductores(companyId) {
  const conductores = shallowRef([])
  const porVencerDias = ref(30)
  const cargando = ref(false)
  const error = ref(null)
  const busqueda = ref("")
  const estado = ref("")
  const clase = ref("")

  const cargar = async () => {
    cargando.value = true
    error.value = null
    try {
      const r = await traerConductores(companyId.value)
      conductores.value = r.conductores || []
      porVencerDias.value = r.porVencerDias ?? 30
    } catch (e) {
      error.value = e?.message || "No se pudo traer la lista"
    } finally {
      cargando.value = false
    }
  }

  watch(companyId, cargar, { immediate: true })

  const reemplazar = (fila) => {
    const resto = conductores.value.filter((c) => c.id !== fila.id)
    conductores.value = [...resto, fila]
    return fila
  }

  // Las cuentas de cada opcion son sobre lo BUSCADO y la clase, como las
  // suyas («contadores calculados segun busqueda y clase»).
  const buscados = computed(() => filtrarConductores(conductores.value, { busqueda: busqueda.value, clase: clase.value }).concat(
    filtrarConductores(conductores.value, { busqueda: busqueda.value, clase: clase.value, estado: "baja" }),
  ))
  const conteo = computed(() => contarPorVencimiento(buscados.value))
  const visibles = computed(() =>
    ordenarPorAtencion(
      filtrarConductores(conductores.value, { busqueda: busqueda.value, estado: estado.value, clase: clase.value }),
    ),
  )
  const hayFiltro = computed(() => Boolean(busqueda.value.trim() || estado.value || clase.value))
  const limpiarFiltros = () => {
    busqueda.value = ""
    estado.value = ""
    clase.value = ""
  }

  return {
    conductores,
    visibles,
    conteo,
    porVencerDias,
    cargando,
    error,
    busqueda,
    estado,
    clase,
    hayFiltro,
    limpiarFiltros,
    cargar,
    crear: async (cuerpo) => reemplazar(await crearConductor(cuerpo)),
    editar: async (id, cambios) => reemplazar(await editarConductor(id, cambios)),
    renovar: async (id, licencia) => reemplazar(await renovarLicencia(id, licencia)),
  }
}
