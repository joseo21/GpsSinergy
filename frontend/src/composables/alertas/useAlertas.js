import { avisarPedido } from "../../utils/red/pedidoCortado.js"
import { computed, ref, shallowRef } from "vue"

import {
  atenderAlerta,
  atenderVarias,
  traerAccionesDeAtencion,
  traerAlertas,
  traerGruposDeAlertas,
  traerResumenDeAlertas,
} from "../../services/alertas/alertasService.js"
import { empresaActiva } from "../../services/reports/empresaActiva.js"
import { antiguedadEnPalabras, formatearHora } from "../../utils/formatoHora.js"

/**
 * LA BANDEJA DE ALERTAS.
 *
 * El estado es de MODULO y no del componente: la campana del encabezado
 * y la bandeja miran el mismo resumen, y dos copias darian dos numeros
 * distintos en la misma pantalla.
 *
 * `alertas` va en `shallowRef`: se REEMPLAZA entera en cada carga y
 * nadie la muta por adentro, asi que envolver cada fila y cada atencion
 * en Proxies es una pasada que nadie pidio. Es la regla de
 * "lo que guarda datos grandes va en shallowRef", y aca la lista puede
 * traer 200 alertas con sus atenciones.
 */
const alertas = shallowRef([])
const resumen = ref({
  sinAtender: 0, enCurso: 0, hoy: 0, criticas: 0, masViejaS: 0,
  porEquipo: [], vehiculos: 0,
  /*
   * CUANTAS REGLAS ACTIVAS HAY. Arranca en `null` --«todavía no se
   * preguntó»-- y no en 0: con 0 la bandeja vacía diría «no hay reglas
   * activas» en el primer pintado, antes de saberlo, que es justo el
   * texto equivocado que esto viene a arreglar.
   */
  reglasActivas: null,
})

/*
 * EL CATALOGO DE ACCIONES, una vez por sesión.
 *
 * Trae lo que cada acción LE DEJA a la alerta, que es lo que la pantalla
 * tiene que decir antes de apretar. Se pide una sola vez: es un catálogo
 * y no cambia mientras alguien mira.
 */
const acciones = shallowRef([])
let pedidoDeAcciones = null

/*
 * LOS VEHICULOS CON PENDIENTES, como Map para que el mapa no tenga que
 * buscar en un array por cada vehiculo en cada tanda de telemetria: a
 * 2.049 equipos eso son cuatro millones de comparaciones por tanda.
 *
 * Es un `shallowRef` que se REEMPLAZA entero, nunca se muta: es la regla
 * de «lo que guarda datos grandes va en shallowRef», y ademas reemplazarlo
 * es lo que hace que el `watch` del mapa dispare.
 */
const alertasPorEquipo = shallowRef(new Map())
const cargando = ref(false)
const error = ref("")

/*
 * LA BANDEJA AGRUPADA. Un vehículo, una regla, un día.
 *
 * `grupos` se ACUMULA al pedir la página siguiente --es carga
 * progresiva, no paginación con números-- así que se reemplaza entero
 * con una lista nueva y nunca se muta por adentro: la regla de
 * `shallowRef` sigue valiendo, y reemplazarlo es además lo que hace que
 * la lista repinte.
 *
 * `alertasDeGrupo` es el caché de lo DESPLEGADO: se pide una vez por
 * grupo abierto y no en cada repintado. Son hasta 68 alertas por grupo
 * (el mayor medido), y volver a pedirlas al cerrar y abrir sería una
 * consulta por clic.
 */
const grupos = shallowRef([])
const alertasDeGrupo = shallowRef(new Map())
const totales = ref({ grupos: 0, alertas: 0, hayMas: false, pagina: 0 })
const cargandoMas = ref(false)

const empresa = () => empresaActiva() || ""

export const cargarResumenDeAlertas = async () => {
  try {
    resumen.value = (await traerResumenDeAlertas(empresa())) || resumen.value
    alertasPorEquipo.value = new Map(
      (resumen.value.porEquipo || []).map((v) => [String(v.equipoId), v]),
    )
  } catch (e) {
    // La campana no puede romper el encabezado: sin resumen se muestra
    // sin contador, que es lo mismo que no tener alertas pendientes para
    // quien mira.
    avisarPedido("[alertas] resumen:", e)
  }

  return resumen.value
}

/*
 * EL SEGUIMIENTO DEL MAPA: cada 60 segundos mientras haya alguien
 * mirando, y el numero NO es arbitrario.
 *
 * El pase en vivo corre cada 60 s (`detector_vivo.INTERVALO_S`), asi que
 * una alerta nueva no puede aparecer antes: preguntar mas seguido no
 * puede mostrar nada que no estuviera ya.
 *
 * Con cuenta de interesados y no con un booleano: el mapa y la bandeja
 * pueden estar abiertos a la vez, y que una pantalla se cierre no puede
 * apagarle el seguimiento a la otra.
 */
const SEGUIMIENTO_MS = 60000
let interesados = 0
let reloj = null

export const seguirAlertasDeFlota = () => {
  interesados += 1

  if (reloj === null) {
    cargarResumenDeAlertas()
    reloj = setInterval(cargarResumenDeAlertas, SEGUIMIENTO_MS)
  }

  return () => {
    interesados = Math.max(0, interesados - 1)

    if (interesados === 0 && reloj !== null) {
      clearInterval(reloj)
      reloj = null
    }
  }
}

/**
 * `historicas` y `equipo` son los dos filtros nuevos de la bandeja.
 *
 * LAS HISTORICAS NO VIENEN POR DEFECTO, y es lo que hace que un pase
 * retroactivo sobre 94 dias no inunde la pantalla con 32.584 filas que
 * nadie va a atender. El servidor tambien las deja fuera por defecto:
 * dos lugares que dicen lo mismo, pero el que manda es el servidor.
 */
export const cargarAlertas = async (estado = "pendientes", opciones = {}) => {
  cargando.value = true
  error.value = ""

  try {
    alertas.value =
      (await traerAlertas({
        empresaId: empresa(),
        estado,
        historicas: opciones.historicas,
        equipo: opciones.equipo,
      })) || []
  } catch (e) {
    avisarPedido("[alertas] lista:", e)
    error.value = e?.message || "No se pudieron cargar las alertas"
    alertas.value = []
  } finally {
    cargando.value = false
  }

  return alertas.value
}

export const cargarAccionesDeAtencion = async () => {
  if (pedidoDeAcciones) return pedidoDeAcciones

  pedidoDeAcciones = (async () => {
    try {
      acciones.value = (await traerAccionesDeAtencion()) || []
    } catch (e) {
      // Sin el catálogo la pantalla sigue andando: los botones se
      // dibujan igual y lo que se pierde es la frase de la
      // consecuencia. Peor sería no poder atender nada.
      avisarPedido("[alertas] acciones:", e)
      acciones.value = []
    }
    return acciones.value
  })()

  return pedidoDeAcciones
}

/**
 * LOS GRUPOS DE LA BANDEJA, con su total.
 *
 * `pagina = 0` REEMPLAZA la lista; una página mayor la ACUMULA. Es la
 * diferencia entre cambiar de filtro y pedir más, y mezclarlas dejaría
 * la bandeja mostrando los grupos del filtro anterior debajo de los
 * nuevos.
 */
export const cargarGruposDeAlertas = async (
  estado = "pendientes", opciones = {}, pagina = 0,
) => {
  if (pagina === 0) {
    cargando.value = true
    alertasDeGrupo.value = new Map()
  } else {
    cargandoMas.value = true
  }
  error.value = ""

  try {
    const r = await traerGruposDeAlertas({
      empresaId: empresa(),
      estado,
      historicas: opciones.historicas,
      equipo: opciones.equipo,
      pagina,
    })

    const llegaron = r?.grupos || []
    grupos.value = pagina === 0 ? llegaron : [...grupos.value, ...llegaron]
    totales.value = {
      grupos: r?.grupos_total || 0,
      alertas: Number(r?.alertas_total || 0),
      hayMas: !!r?.hayMas,
      pagina,
    }
  } catch (e) {
    avisarPedido("[alertas] grupos:", e)
    error.value = e?.message || "No se pudieron cargar las alertas"
    if (pagina === 0) {
      grupos.value = []
      totales.value = { grupos: 0, alertas: 0, hayMas: false, pagina: 0 }
    }
  } finally {
    cargando.value = false
    cargandoMas.value = false
  }

  return grupos.value
}

/**
 * LAS ALERTAS DE UN GRUPO, al desplegarlo.
 *
 * El mismo `/api/alertas` del itinerario, acotado por los TRES campos
 * con los que se agrupó. El día va en hora de Chile, igual que el
 * agrupamiento: con UTC, un grupo del martes a la noche traería alertas
 * del miércoles y la cuenta de la fila no coincidiría con lo desplegado.
 */
export const cargarAlertasDeGrupo = async (grupo, estado = "pendientes",
                                           historicas = "no") => {
  if (alertasDeGrupo.value.has(grupo.clave)) {
    return alertasDeGrupo.value.get(grupo.clave)
  }

  const lista = (await traerAlertas({
    empresaId: empresa(),
    estado,
    historicas,
    equipo: grupo.equipoId,
    regla: grupo.reglaId,
    dia: grupo.dia,
  })) || []

  // Se reemplaza el Map entero: mutarlo no repintaría nada con
  // `shallowRef`, y el bug sería invisible hasta mirar la pantalla.
  alertasDeGrupo.value = new Map(alertasDeGrupo.value).set(grupo.clave, lista)

  return lista
}

/**
 * CUANTO TARDO EN SABERSE, Y POR QUE.
 *
 * Son dos cosas distintas y las dos hacen falta. Cuándo ocurrió ya está
 * en la fila; esto es la demora, y sobre todo a quién se le atribuye: si
 * el equipo guardó los datos en su memoria y los reenvió, el sistema
 * funcionó y la demora es del camión; si el pase en vivo no estaba, hay
 * algo que revisar. Sin esa distinción, «detectado 5 h después» manda a
 * mirar el servidor cuando el que se guardó los datos fue el equipo.
 *
 * EL CASO LO DECIDE EL SERVIDOR (`motivoDelAtraso`), igual que
 * `huboQueDesactivar` en variables: acá sólo se ponen las palabras. Una
 * regla escrita en los dos lados se separa sola, y esta decide qué va a
 * ir a revisar una persona.
 */
export const atrasoEnPalabras = (alerta) => {
  if (!alerta?.motivoDelAtraso) return ""

  const s = Math.max(0, Number(alerta.deteccionS) || 0)
  const cuanto = s < 3600 ? `${Math.round(s / 60)} min` : `${Math.round(s / 3600)} h`

  if (alerta.motivoDelAtraso === "equipo") {
    const guardo = Math.max(0, Number(alerta.atrasoEquipoS) || 0)
    const cuanto2 = guardo < 3600
      ? `${Math.round(guardo / 60)} min`
      : `${(guardo / 3600).toFixed(1).replace(".", ",")} h`

    return `Detectado ${cuanto} después, al recuperar datos del equipo `
      + `(los guardó ${cuanto2})`
  }

  /*
   * HAY CONDICIONES SIN PASE EN VIVO, y entonces «no lo vio» sería una
   * acusación falsa: no es que no lo vio, es que no existe. Las cargas de
   * combustible se calculan de noche a propósito --una ventana corta
   * inventa 31 de cada 125 eventos, porque la segmentación de tramos
   * depende de la ventana-- así que la demora no es una falla y no manda
   * a revisar nada.
   */
  if (alerta.motivoDelAtraso === "de_noche") {
    return `Detectado ${cuanto} después: esta condición se calcula de noche`
  }

  /*
   * Y HAY UNA QUE ESPERA LA LECTURA QUE CONFIRMA. Una caída de nivel se
   * emite cuando el tramo CIERRA, o sea cuando llega la lectura en la que
   * el nivel deja de bajar; el pase que la mira corre cada diez minutos.
   * Medido sobre 30 días: la espera es de 1 minuto en la mitad de los
   * casos y de hasta 3,8 horas. Es del sensor, no de la plataforma, y un
   * intervalo más corto no la acorta.
   */
  if (alerta.motivoDelAtraso === "espera_confirmacion") {
    return `Detectado ${cuanto} después: el aviso sale cuando el nivel `
      + `deja de bajar`
  }

  return `Detectado ${cuanto} después: el pase en vivo no lo vio`
}

/** Un aviso que llegó tarde se mira distinto, así que se marca distinto. */
export const colorDelAtraso = (alerta) =>
  alerta?.motivoDelAtraso === "plataforma" ? "rojo" : "ambar"
/*
 * «de_noche» y «espera_confirmacion» quedan en ámbar como el atraso del
 * equipo, y no en rojo: el rojo es «hay algo que revisar», y acá el
 * sistema hizo exactamente lo que tenía que hacer.
 */

/**
 * LA DURACION QUE EL NOCTURNO CORRIGIO.
 *
 * El pase en vivo puede cerrar un tramo con la duración incompleta --la
 * telemetría atrasada llega después y lo extiende-- y entonces el informe
 * lo desmiente. El nocturno la corrige, y la alerta guarda lo que decía:
 * esto lo pone en palabras para que quien la miró ayer entienda por qué
 * hoy dice otro número.
 */
export const correccionEnPalabras = (correccion) => {
  if (!correccion) return ""

  const min = (s) => {
    const v = Math.max(0, Number(s) || 0)

    return v < 60 ? `${v} s` : `${Math.round(v / 60)} min`
  }

  /*
   * LAS OTRAS DOS CORRECCIONES (0060). El nocturno lee el día entero y
   * con un punto que llegó tarde el MISMO exceso puede empezar a otra
   * hora: la alerta se reubica, o se funde con la que ya tenía ese
   * evento. Las dos cambian la HORA de la alerta, y quien la atendió ayer
   * tiene que poder entender por qué hoy dice otra.
   */
  const hora = (iso) => (iso ? formatearHora(iso) : "")

  if (correccion.motivo === "inicio") {
    return `Empieza a las ${hora(correccion.inicio)} y no a las `
      + `${hora(correccion.inicioAnterior)}: al rehacer el día llegó un dato que el `
      + "pase en vivo no tenía"
  }

  if (correccion.motivo === "fusion") {
    return `Había otra alerta del mismo evento, desde las ${hora(correccion.inicioAnterior)}: `
      + "se juntaron en esta, con sus atenciones"
  }

  return `Duración corregida de ${min(correccion.duracionAnteriorS)} `
    + `a ${min(correccion.duracionS)} al rehacer el día`
}

export const colorDeAntiguedad = (segundos) => {
  const s = Number(segundos) || 0

  if (s > 86400) return "rojo"
  if (s > 3600) return "ambar"

  return "neutro"
}

export function useAlertas() {
  const atender = async (id, { accion, nota } = {}) => {
    const resultado = await atenderAlerta(id, { accion, nota })

    // SOLO EL RESUMEN. Antes recargaba además `cargarAlertas()` con sus
    // valores por defecto, o sea la lista de «pendientes» sin el filtro
    // que la pantalla tenga puesto: con la bandeja en «Atendidas» eso
    // reemplazaba la lista por otra. Quién recarga es la pantalla, que
    // es la que sabe su filtro.
    await cargarResumenDeAlertas()

    return resultado
  }

  /**
   * VARIAS DE UNA VEZ. Las marcadas, o todas las del filtro.
   *
   * No recarga sola, por lo mismo que `atender`: la pantalla sabe qué
   * filtro tiene puesto y qué grupos están desplegados.
   */
  const atenderMuchas = async (opciones) => {
    const resultado = await atenderVarias({ empresaId: empresa(), ...opciones })

    await cargarResumenDeAlertas()

    return resultado
  }

  const porNivel = computed(() => {
    const cuenta = { critica: 0, advertencia: 0, informativa: 0 }

    for (const a of alertas.value) {
      if (cuenta[a.nivel] !== undefined) cuenta[a.nivel] += 1
    }

    return cuenta
  })

  return {
    alertas,
    resumen,
    acciones,
    cargando,
    cargandoMas,
    error,
    porNivel,
    grupos,
    totales,
    alertasDeGrupo,
    recargar: cargarAlertas,
    recargarGrupos: cargarGruposDeAlertas,
    alertasDelGrupo: cargarAlertasDeGrupo,
    recargarResumen: cargarResumenDeAlertas,
    cargarAcciones: cargarAccionesDeAtencion,
    alertasPorEquipo,
    atender,
    atenderMuchas,
  }
}

/*
 * Se reexporta porque tres pantallas de alertas ya la importan de
 * aca. La funcion vive en `utils/formatoHora.js` desde el 26-10-2026,
 * cuando el terminal necesito la misma frase: dos conversiones del
 * mismo texto se separan solas.
 */
export { antiguedadEnPalabras }
