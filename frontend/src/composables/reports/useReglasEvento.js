import { avisarPedido } from "../../utils/red/pedidoCortado.js"
import { computed, ref } from "vue"

import {
  borrarRegla,
  cambiarActivaRegla,
  crearRegla,
  editarRegla,
  previaDeRegla,
  traerHistorialDeRegla,
  traerReglas,
  traerTiposDeRegla,
} from "../../services/alertas/reglasEventoService.js"
import { empresaActiva } from "../../services/reports/empresaActiva.js"

/**
 * LAS REGLAS DE EVENTO, contra la API.
 *
 * Reemplaza a `useReportEventRules`, que armaba trece reglas de fabrica
 * EN EL NAVEGADOR --`createSeedRules()`-- y las mezclaba con las
 * guardadas. Esas trece no existian en ninguna parte: `report_event_rules`
 * tenia 0 filas, asi que la lista que se ofrecia para acotar un usuario
 * nombraba reglas que no se podian abrir. Ahora la lista es la de la
 * base y nada mas: si no hay reglas, no hay nada que acotar.
 *
 * El id `report-event-rules` del catalogo de objetos acotables NO se
 * cambia: es un identificador que quedo escrito en la base y en los
 * alcances ya concedidos, igual que `reports-view` o la clave de seccion
 * `reportes`. Lo que cambio es de donde sale su contenido.
 *
 * NADA DE VALIDACION DE REGLA ACA. Que un tipo se pueda activar lo
 * decide el servidor (`reglas_evento.TIPOS`) y lo dice con su motivo:
 * el catalogo de tipos listos depende de datos que se mueven sin
 * desplegar --el de temperatura necesita rangos cargados-- asi que una
 * copia en el frontend se separaria el dia que alguien cargue un rango.
 */
const reglas = ref([])
const tipos = ref([])
const operadoresDeSenal = ref([])
/*
 * LOS PRESETS VIENEN DEL MOTOR (`reglas_evento.PRESETS_DE_SENAL`) y no
 * están escritos acá, por la misma razón que las plantillas de fórmula:
 * son parámetros que tienen que pasar por `parametros_validados`, y
 * `test_reglas_evento.py` los corre todos. Un preset escrito en el
 * frontend puede dejar de validar y nadie se entera hasta que alguien lo
 * aprieta.
 */
const presetsDeSenal = ref([])
/*
 * LAS GRAVEDADES CON SUS CORTES, también del motor: los km/h de «leve»,
 * «moderada» y «grave» son calibración de la plataforma
 * (`excesos_velocidad.MODERADO_DESDE` y `GRAVE_DESDE`), así que
 * escribirlos acá haría que el rótulo mienta el día que cambien.
 */
const gravedades = ref([])

/*
 * LO DE LA CONDICION COMBINADA: los modos, los atajos, los operadores
 * que sirven, el maximo de expresiones, el margen sugerido y las
 * plantillas. Todo viene del MOTOR --lo valida
 * `_parametros_de_combinada`-- asi que una copia en la pantalla
 * ofreceria lo que el servidor rechaza.
 */
const combinada = ref({})
const cargando = ref(false)
const error = ref("")

let pedidoDeTipos = null

const empresa = () => empresaActiva() || ""

export const cargarTiposDeRegla = async () => {
  if (pedidoDeTipos) return pedidoDeTipos

  pedidoDeTipos = (async () => {
    try {
      const datos = await traerTiposDeRegla()
      tipos.value = datos?.tipos || []
      operadoresDeSenal.value = datos?.operadoresDeSenal || []
      presetsDeSenal.value = datos?.presetsDeSenal || []
      gravedades.value = datos?.gravedades || []
      combinada.value = datos?.combinada || {}
    } catch (e) {
      avisarPedido("[reglas] tipos:", e)
      tipos.value = []
    }
    return tipos.value
  })()

  return pedidoDeTipos
}

export const cargarReglasDeEvento = async () => {
  cargando.value = true
  error.value = ""

  try {
    reglas.value = (await traerReglas(empresa())) || []
  } catch (e) {
    // Sin reglas la pantalla sigue andando: lo que se pierde es una
    // lista, no el modulo.
    avisarPedido("[reglas] lista:", e)
    error.value = e?.message || "No se pudieron cargar las reglas"
    reglas.value = []
  } finally {
    cargando.value = false
  }

  return reglas.value
}

export function useReglasEvento() {
  cargarReglasDeEvento()
  cargarTiposDeRegla()

  const guardar = async (regla) => {
    const cuerpo = { ...regla, companyId: empresa() }
    const resultado = regla.id
      ? await editarRegla(regla.id, cuerpo)
      : await crearRegla(cuerpo)

    await cargarReglasDeEvento()

    return resultado
  }

  /**
   * CUANTOS AVISOS DARIA, sobre los episodios reales de 30 dias.
   *
   * No guarda nada: se puede pedir con la regla a medio escribir, que es
   * para lo que existe. A la escala objetivo una regla de ralenti sin
   * duracion minima daria 29.900 avisos por dia, y eso no se puede
   * descubrir despues de activarla.
   */
  const previa = async (regla) => {
    return previaDeRegla({ ...regla, companyId: empresa() })
  }

  const cambiarActiva = async (id, activa) => {
    const resultado = await cambiarActivaRegla(id, activa)

    await cargarReglasDeEvento()

    return resultado
  }

  const eliminar = async (id) => {
    await borrarRegla(id)
    await cargarReglasDeEvento()
  }

  const historial = (id) => traerHistorialDeRegla(id)

  const tipoPorClave = computed(() => {
    return new Map(tipos.value.map((t) => [t.tipo, t]))
  })

  const tiposListos = computed(() => tipos.value.filter((t) => t.listo))

  return {
    reglasDeEvento: reglas,
    tiposDeRegla: tipos,
    tiposListos,
    tipoPorClave,
    operadoresDeSenal,
    presetsDeSenal,
    gravedades,
    combinada,
    empresaDeLasReglas: empresa,
    cargando,
    error,
    recargar: cargarReglasDeEvento,
    guardar,
    previa,
    cambiarActiva,
    eliminar,
    historial,
  }
}
