/**
 * Horas de motor y ralenti.
 *
 * LA ARITMETICA DEL INFORME, y la razon de que sea asi:
 *
 *     motor = marcha + ralenti + hueco
 *
 * `minutos_motor` cuenta todo el tiempo con la ignicion puesta. El ralenti
 * es la parte quieta CON el equipo reportando, y el hueco es la parte en
 * que el equipo dejo de hablar con el motor puesto -- no se sabe si siguio
 * encendido, asi que no es ralenti, pero tampoco se tira.
 *
 * "Motor en marcha" sale por RESTA y no del `minutos_movimiento` del
 * resumen diario: ese se cuenta por velocidad y no exige ignicion, asi que
 * en 142 de 1.432 dias-equipo supera al motor. Tres columnas que no cierran
 * se leen como un error del informe. Por eso tampoco se llama "En
 * movimiento": es otra cosa que la columna del informe de kilometraje, y
 * dos nombres iguales con dos definiciones distintas es peor que un nombre
 * largo.
 *
 * Lo que va aparte y NO cuenta en el ralenti de la flota:
 *   - ignicion pegada: mas de 20 h de motor con menos de 1 km;
 *   - sin motor: el dia no registro un minuto de ignicion;
 *   - con hueco: el equipo dejo de reportar con el motor puesto.
 */

import { formatearFechaLarga } from "../../formatoHora.js"
import {
  IGNICION_PEGADA_KM,
  IGNICION_PEGADA_MIN,
} from "../daily/dailySummaryModel.js"

/* Un dia con mas de esto en ralenti entra en las observaciones. */
export const RALENTI_ALTO_PCT = 50

/*
 * POSIBLE FALLA DE INSTALACION: casi todo ralenti y casi nada de marcha.
 *
 * Solo para equipos SIN contador CAN. Los que lo tienen y marcan consumo
 * real en esos ratos no son una falla DE DATOS: medido el 06-10-2026,
 * YT4817 quema 15,33 L/h y BYGY90 3,49 L/h con el vehiculo detenido.
 *
 * OJO CON LO QUE ESO PRUEBA Y LO QUE NO. Prueba que el motor esta
 * encendido y gastando, asi que el sensor no esta mal cableado y mandar
 * al taller a revisarlo seria perder el viaje. NO prueba que el motor
 * este trabajando: puede ser un vehiculo detenido quemando combustible
 * al pedo, que es exactamente lo que este informe viene a encontrar.
 *
 * Por eso siguen contando como ralenti normal. Que un ralenti sea
 * operativo lo decide quien conoce la operacion, con la marca
 * `ralenti_operativo` de la ficha -- no lo deduce el informe.
 *
 * Los dos umbrales son configurables por empresa.
 */
export const FALLA_RALENTI_PCT = 90
export const FALLA_MARCHA_MIN = 30

/* Y un vehiculo con menos de esto de motor no se juzga por su porcentaje. */
export const MOTOR_MINIMO_MIN = 60

/*
 * EL NOMBRE, LIMPIO SOLO PARA MOSTRAR.
 *
 * La base guarda "KXSG70 -  CAN", "CCRC93   -VARILLA", "SLLT56 - 379 -
 * ´PUERTA". Se normaliza AL MOSTRAR y nunca se toca el dato de origen:
 * el nombre es de quien administra la flota, y reescribirlo desde un
 * informe seria editarle la ficha sin que lo pida.
 */
export const nombreLimpio = (texto) =>
  String(texto || "")
    .replace(/[´`^¨]/g, "")        // tildes sueltas pegadas a una letra
    .replace(/\s*-\s*/g, " - ")    // guiones con un espacio de cada lado
    .replace(/\s+/g, " ")           // espacios dobles
    .trim()

/* Un nombre que no identifica nada: el IMEI pelado o un generico. */
const GENERICOS = /^(simple|sin nombre|equipo|gps)$/i

export const esSinIdentificar = (d) => {
  const nombre = nombreLimpio(d.vehiculo)
  if (!nombre) return true
  if (/^\d{10,}$/.test(nombre)) return true          // solo el IMEI
  return GENERICOS.test(nombre)
}

const ETIQUETA = (d) =>
  nombreLimpio(d.vehiculo) || nombreLimpio(d.patente) || `Equipo ${d.device_id}`

const horas = (minutos) => Math.round((minutos / 60) * 10) / 10

/*
 * Para el TEXTO de las observaciones, no para los campos del modelo.
 * Interpolar el numero crudo escribe "62.5%" con punto decimal, que en
 * es-CL se lee como separador de miles.
 */
/*
 * La fecha en palabras. "2026-09-29" es como la guarda la base, no como
 * se lee un informe de cliente.
 *
 * Por `formatearFechaLarga` y no con un `Intl` propio: la zona de los
 * informes vive en un solo lugar y hay una prueba que lo exige.
 *
 * Se arma a MEDIODIA UTC: con medianoche, el paso a hora de Chile cae en
 * el dia anterior y el informe nombraria el dia equivocado.
 */
export const fechaEnPalabras = (clave) => {
  const [a, m, d] = String(clave).split("-").map(Number)
  if (!a || !m || !d) return String(clave)

  return formatearFechaLarga(new Date(Date.UTC(a, m - 1, d, 12)))
}

const num = (valor, decimales = 1) =>
  new Intl.NumberFormat("es-CL", {
    minimumFractionDigits: decimales,
    maximumFractionDigits: decimales,
  }).format(Number(valor) || 0)

/*
 * El tope de 100% es una RED DE SEGURIDAD, no el arreglo: la causa se
 * corrigio en la fuente (`segundos_motor`). Lo que queda es el redondeo
 * de cada episodio a segundo entero, que sobre un dia de 99 minutos suma
 * +1 s -- un 0,017%. Sin el tope, un informe mostraria "100,1%", que es
 * imposible y hace dudar de todo el resto.
 */
const porcentaje = (parte, total) =>
  total > 0 ? Math.min(100, Math.round((parte / total) * 1000) / 10) : null

/** Los dias que trae la API, normalizados y con la resta ya hecha. */
const normalizarDia = (d) => {
  /*
   * EL MOTOR EN SEGUNDOS cuando viene, y los minutos como respaldo.
   *
   * `minutos_motor` esta REDONDEADO a entero y el ralenti sale de los
   * episodios, que estan en segundos. Dividir uno por el otro daba mas
   * de 100%: BYGY90 el 05-10-2026 tuvo 13,27 min de motor --guardados
   * como 13-- contra 796 s de ralenti, o sea 102,1%. En un dia de 13
   * minutos el redondeo vale un 2%.
   *
   * El respaldo es para los dias anteriores a la columna, que ya no se
   * pueden recalcular porque su telemetria salio de los 90 dias.
   */
  const motor =
    d.segundos_motor != null ? Number(d.segundos_motor) / 60 : Number(d.minutos_motor) || 0
  const ralenti = Number(d.minutos_ralenti) || 0
  const hueco = Number(d.minutos_hueco) || 0

  /*
   * El `max(0, ...)` no es defensivo por las dudas: con un umbral alto el
   * ralenti que se MUESTRA es menor que el real, asi que la resta da de
   * mas, nunca de menos. Protege del caso contrario --datos de un dia a
   * medio recalcular-- en que una marcha negativa seria absurda de leer.
   */
  const marcha = Math.max(0, motor - ralenti - hueco)

  return {
    deviceId: d.device_id,
    label: ETIQUETA(d),
    fecha: d.fecha,
    minutosMotor: motor,
    minutosRalenti: ralenti,
    minutosHueco: hueco,
    minutosMarcha: marcha,
    episodiosRalenti: Number(d.episodios_ralenti) || 0,
    /*
     * Los episodios del dia SIN el umbral, y el ralenti que dice el
     * resumen. Con los dos se distingue "ningun rato llego al minimo" de
     * "de este dia no hay episodios" -- ver `sinDetalle`.
     */
    assetType: d.asset_type || "otro",
    tieneCan: Boolean(d.tiene_can),
    sinIdentificar: esSinIdentificar(d),
    conductor: d.conductor || null,
    ralentiOperativo: Boolean(d.ralenti_operativo),
    episodiosTotales: Number(d.episodios_totales) || 0,
    minutosRalentiResumen: Number(d.minutos_ralenti_resumen) || 0,
    episodiosHueco: Number(d.episodios_hueco) || 0,
    ralentiMasLargoMin: (Number(d.ralenti_mas_largo_s) || 0) / 60,
    km: Number(d.km_gps) || 0,
    paquetes: Number(d.paquetes) || 0,
    pctRalenti: porcentaje(ralenti, motor),
  }
}

const esIgnicionPegada = (d) =>
  d.minutosMotor > IGNICION_PEGADA_MIN && d.km < IGNICION_PEGADA_KM

const esSinMotor = (d) => d.minutosMotor <= 0

/*
 * Un dia del que NO hay episodios pero cuyo resumen dice que hubo
 * ralenti. Son los anteriores a `ralenti_episodios` (06-10-2026): su
 * telemetria ya salio de los 90 dias de Aurora y no se pueden
 * reconstruir. Informar 0% para ellos seria decir que no hubo ralenti
 * cuando lo que pasa es que no se sabe en que ratos se repartio.
 *
 * `episodiosTotales` y no `episodiosRalenti`: con un umbral alto, cero
 * episodios filtrados es un resultado legitimo y NO es este caso.
 */
const esSinDetalle = (d) => d.episodiosTotales === 0 && d.minutosRalentiResumen > 0

/**
 * El costo del ralenti: una ESTIMACION, y el informe lo dice.
 *
 * Se calcula POR VEHICULO con el parametro de SU tipo y despues se suma,
 * no con un promedio de la flota: medido el 06-10-2026, dos camiones de
 * esta misma flota dieron 3,49 y 15,33 L/h. Un unico numero daria un
 * error del 300%.
 *
 * Devuelve tambien que parametros se usaron: un costo que no dice con que
 * consumo y que precio se calculo no se puede discutir ni corregir.
 */
export const estimarCosto = (filas, combustible = {}, precio = null) => {
  if (!filas.length || !Object.keys(combustible).length) return null

  let litros = 0
  const usados = new Map()

  for (const f of filas) {
    const p = combustible[f.assetType] || combustible.otro
    if (!p) continue

    const horas = f.minutosRalenti / 60
    litros += horas * p.litrosHora

    if (!usados.has(f.assetType)) {
      usados.set(f.assetType, { ...p, assetType: f.assetType, vehiculos: 0, horas: 0 })
    }
    const u = usados.get(f.assetType)
    u.vehiculos += 1
    u.horas += horas
  }

  if (!litros) return null

  /*
   * LOS LITROS SIEMPRE; EL COSTO SOLO CON PRECIO.
   *
   * El precio del litro cambia todas las semanas y cada empresa paga
   * distinto, asi que no lo fija la plataforma: lo escribe quien pide el
   * informe. Sin precio se informan los litros y listo. Poner uno
   * nuestro seria peor que no decir nada, porque nadie sabria que es
   * inventado.
   */
  const costo = precio?.precioLitro ? Math.round(litros * precio.precioLitro) : null

  return {
    litros: Math.round(litros),
    costo,
    moneda: precio?.moneda || null,
    precioLitro: precio?.precioLitro ?? null,
    // De cuando es el precio: null si lo escribio quien pidio el informe
    // ahora, o la fecha en que la empresa lo guardo (el caso del
    // programado, que no tiene a nadie para escribirlo).
    precioDe: precio?.deLaPeticion === false ? precio.registradoEn || null : null,
    parametros: [...usados.values()].sort((a, b) => b.horas - a.horas),
    propios: [...usados.values()].some((u) => u.propio),
  }
}

/**
 * La comparacion contra el periodo anterior.
 *
 * SOBRE EL PORCENTAJE, no sobre las horas. Medido el 06-10-2026: el
 * ralenti en horas subio 43% mientras el porcentaje BAJABA 1,8 puntos,
 * porque la flota trabajo 50% mas. Un titular que dijera "el ralenti
 * subio 43%" seria engañoso.
 *
 * `null` cuando el periodo anterior no tiene con que comparar: el informe
 * dice "sin datos del periodo anterior" en vez de mostrar una variacion
 * inventada.
 */
export const MOTOR_MINIMO_COMPARACION_MIN = 10 * 60

export const compararConAnterior = (actual, anterior) => {
  if (!anterior || anterior.minutosMotor < MOTOR_MINIMO_COMPARACION_MIN) return null
  if (actual.pctRalenti === null || anterior.pctRalenti === null) return null

  const puntos = Math.round((actual.pctRalenti - anterior.pctRalenti) * 10) / 10

  return {
    pctAnterior: anterior.pctRalenti,
    puntos,
    // `mejora` y no `baja`: menos ralenti es mejor, y el color del informe
    // sale de aca y no de si el numero subio.
    mejora: puntos < 0,
    horasRalentiAnterior: horas(anterior.minutosRalenti),
    horasMotorAnterior: horas(anterior.minutosMotor),
    variacionHoras:
      anterior.minutosRalenti > 0
        ? Math.round(((actual.minutosRalenti - anterior.minutosRalenti) / anterior.minutosRalenti) * 1000) / 10
        : null,
  }
}

/**
 * El modelo del informe.
 *
 * `umbral` en segundos es informativo: los minutos ya vienen filtrados por
 * la API, que es la unica que tiene los episodios. Aca se usa para decirlo
 * en el encabezado -- un informe que no dice con que umbral se armo no se
 * puede comparar con otro.
 */
export const buildEngineHoursModel = ({
  dias = [],
  desde = "",
  hasta = "",
  umbral = 0,
  anterior = null,
  combustible = {},
  precio = null,
  fallaRalentiPct = FALLA_RALENTI_PCT,
  fallaMarchaMin = FALLA_MARCHA_MIN,
} = {}) => {
  /* `undefined` cae al de fabrica; un 0 configurado es un 0 de verdad. */
  const pctFalla = fallaRalentiPct ?? FALLA_RALENTI_PCT
  const marchaFalla = fallaMarchaMin ?? FALLA_MARCHA_MIN
  const normalizados = dias.map(normalizarDia)

  /* Las tres listas que van aparte, antes de cualquier total. */
  const ignicionPegada = normalizados.filter(esIgnicionPegada)
  const pegados = new Set(ignicionPegada.map((d) => `${d.deviceId}|${d.fecha}`))

  const sinMotor = normalizados.filter(
    (d) => esSinMotor(d) && !pegados.has(`${d.deviceId}|${d.fecha}`),
  )
  const yaFuera = new Set([
    ...pegados,
    ...sinMotor.map((d) => `${d.deviceId}|${d.fecha}`),
  ])

  const sinDetalle = normalizados.filter(
    (d) => esSinDetalle(d) && !yaFuera.has(`${d.deviceId}|${d.fecha}`),
  )

  const conDetalle = new Set([
    ...yaFuera,
    ...sinDetalle.map((d) => `${d.deviceId}|${d.fecha}`),
  ])

  /*
   * SIN IDENTIFICAR: el nombre es el IMEI pelado o un generico. No se
   * puede informar "SIMPLE pasó el 34% en ralentí" a un cliente que tiene
   * tres equipos llamados asi. Salen en su propia seccion para que se les
   * ponga nombre, fuera de los totales.
   */
  const sinIdentificar = normalizados.filter(
    (d) => d.sinIdentificar && !conDetalle.has(`${d.deviceId}|${d.fecha}`),
  )

  const fuera = new Set([
    ...conDetalle,
    ...sinIdentificar.map((d) => `${d.deviceId}|${d.fecha}`),
  ])

  const cuentan = normalizados.filter((d) => !fuera.has(`${d.deviceId}|${d.fecha}`))

  const conHueco = cuentan.filter((d) => d.minutosHueco > 0)

  /* Un dia por fecha, para la serie y el calendario. */
  const fechas = [...new Set(normalizados.map((d) => d.fecha))].sort()

  /* Agrupado por vehiculo. */
  const porVehiculo = new Map()
  for (const d of cuentan) {
    if (!porVehiculo.has(d.deviceId)) {
      porVehiculo.set(d.deviceId, {
        deviceId: d.deviceId,
        label: d.label,
        /*
         * El tipo viaja a la fila del vehiculo porque `estimarCosto`
         * elige el consumo por tipo. Sin esto caia en el parametro
         * `otro` para toda la flota y el costo salia con un consumo que
         * no era el de ningun vehiculo.
         */
        assetType: d.assetType,
        conductor: d.conductor,
        ralentiOperativo: d.ralentiOperativo,
        dias: [],
        minutosMotor: 0,
        minutosRalenti: 0,
        minutosMarcha: 0,
        minutosHueco: 0,
        episodiosRalenti: 0,
        km: 0,
        ralentiMasLargoMin: 0,
      })
    }
    const v = porVehiculo.get(d.deviceId)
    v.dias.push(d)
    v.minutosMotor += d.minutosMotor
    v.minutosRalenti += d.minutosRalenti
    v.minutosMarcha += d.minutosMarcha
    v.minutosHueco += d.minutosHueco
    v.episodiosRalenti += d.episodiosRalenti
    v.km += d.km
    v.ralentiMasLargoMin = Math.max(v.ralentiMasLargoMin, d.ralentiMasLargoMin)
  }

  const filas = [...porVehiculo.values()].map((v) => ({
    ...v,
    tieneCan: v.dias.some((d) => d.tieneCan),
    horasMotor: horas(v.minutosMotor),
    horasRalenti: horas(v.minutosRalenti),
    horasMarcha: horas(v.minutosMarcha),
    pctRalenti: porcentaje(v.minutosRalenti, v.minutosMotor),
    diasConMotor: v.dias.filter((d) => d.minutosMotor > 0).length,
    dias: v.dias.sort((a, b) => a.fecha.localeCompare(b.fecha)),
  }))

  /*
   * EQUIPOS A REVISAR TECNICAMENTE. Se evalua por VEHICULO y no por dia:
   * un dia aislado asi puede ser real, el patron sostenido no.
   */
  const aRevisar = filas.filter(
    (f) =>
      !f.tieneCan &&
      f.pctRalenti !== null &&
      f.pctRalenti >= pctFalla &&
      f.minutosMarcha < marchaFalla,
  )

  /* El que mas horas de motor acumula primero: es lo que se mira antes. */
  filas.sort((a, b) => b.minutosMotor - a.minutosMotor || a.label.localeCompare(b.label, "es"))

  const sum = (campo) => cuentan.reduce((s, d) => s + d[campo], 0)
  const minutosMotor = sum("minutosMotor")
  const minutosRalenti = sum("minutosRalenti")

  /*
   * DOS rankings y no uno. El que mas horas de ralenti acumula casi nunca
   * es el peor en proporcion: un camion de ruta con 200 h de motor y 40 de
   * ralenti (20%) encabeza el primero, y una grua con 10 h de motor y 6 de
   * ralenti (60%) encabeza el segundo. Un solo ranking esconde a uno de
   * los dos.
   */
  const porHoras = [...filas]
    .filter((f) => f.minutosRalenti > 0)
    .sort((a, b) => b.minutosRalenti - a.minutosRalenti)

  const porPorcentaje = [...filas]
    .filter((f) => f.minutosMotor >= MOTOR_MINIMO_MIN && f.pctRalenti !== null)
    .sort((a, b) => b.pctRalenti - a.pctRalenti)

  /* El ralenti de la flota, dia por dia. */
  const serie = fechas.map((fecha) => {
    const delDia = cuentan.filter((d) => d.fecha === fecha)
    const motor = delDia.reduce((s, d) => s + d.minutosMotor, 0)
    const ralenti = delDia.reduce((s, d) => s + d.minutosRalenti, 0)
    return {
      fecha,
      horasMotor: horas(motor),
      horasRalenti: horas(ralenti),
      pctRalenti: porcentaje(ralenti, motor),
      vehiculos: delDia.length,
    }
  })

  const peor = porPorcentaje[0] || null

  return {
    desde,
    hasta,
    umbral,
    days: fechas,
    rows: filas,
    serie,
    ranking: { porHoras, porPorcentaje },
    attention: {
      stuckIgnition: ignicionPegada,
      noEngine: sinMotor,
      withGap: conHueco,
      withoutDetail: sinDetalle,
      unidentified: sinIdentificar,
      technical: aRevisar,
    },
    /*
     * EL RESUMEN QUE SE LEE PRIMERO.
     *
     * Responde cuanto trabajo la flota, cuanto se perdio, quienes son el
     * problema y con cuantos datos se dijo. No repite los filtros como si
     * fueran resultados.
     */
    umbralesFalla: { ralentiPct: pctFalla, marchaMin: marchaFalla },
    resumen: {
      comparacion: compararConAnterior(
        { pctRalenti: porcentaje(minutosRalenti, minutosMotor), minutosRalenti },
        anterior,
      ),
      costo: estimarCosto(filas, combustible, precio),
      /* 5 y no 20: es un resumen. El ranking completo esta mas abajo. */
      peoresPorcentaje: porPorcentaje.slice(0, 5),
      peoresHoras: porHoras.slice(0, 5),
      diaPeor: serie.reduce(
        (a, b) => (a === null || b.horasRalenti > a.horasRalenti ? b : a),
        null,
      ),
      calidad: {
        conDatos: porVehiculo.size,
        total: new Set(normalizados.map((d) => d.deviceId)).size,
        ignicionPegada: ignicionPegada.length,
        sinMotor: sinMotor.length,
        conHueco: conHueco.length,
        sinDetalle: sinDetalle.length,
      },
    },
    totals: {
      assets: porVehiculo.size,
      days: fechas.length,
      minutosMotor,
      minutosRalenti,
      minutosMarcha: sum("minutosMarcha"),
      minutosHueco: sum("minutosHueco"),
      horasMotor: horas(minutosMotor),
      horasRalenti: horas(minutosRalenti),
      horasMarcha: horas(sum("minutosMarcha")),
      horasHueco: horas(sum("minutosHueco")),
      pctRalenti: porcentaje(minutosRalenti, minutosMotor),
      /* Horas de motor por vehiculo-dia ACTIVO: dividir por los dias del
       * periodo mezclaria los que no trabajaron y aplanaria el numero. */
      horasMotorPorVehiculoDia: cuentan.length
        ? Math.round((minutosMotor / 60 / cuentan.length) * 10) / 10
        : 0,
      episodiosRalenti: cuentan.reduce((s, d) => s + d.episodiosRalenti, 0),
      peorVehiculo: peor ? { label: peor.label, pctRalenti: peor.pctRalenti } : null,
    },
  }
}

/** La etiqueta del umbral, para el encabezado y el pie. */
export const etiquetaDeUmbral = (segundos) => {
  const s = Number(segundos) || 0
  if (s <= 0) return "sin mínimo"
  if (s < 60) return `desde ${s} s`
  const min = s / 60
  return `desde ${Number.isInteger(min) ? min : min.toFixed(1)} min`
}

/** Las observaciones automaticas. Dicen el hallazgo, no el numero. */
export const buildEngineHoursObservations = (model) => {
  const obs = []
  const t = model.totals

  /*
   * LA COMPARACION PRIMERO, y sobre el PORCENTAJE. Es el hallazgo que
   * cambia una decision: saber si vamos mejor o peor que la semana
   * pasada. Y dice las horas al lado porque sin eso el porcentaje solo
   * engaña -- el caso real: el ralenti subio 43% en horas mientras el
   * porcentaje bajaba, porque la flota trabajo 50% mas.
   */
  const c = model.resumen?.comparacion
  if (c) {
    /*
     * LA FRASE TIENE QUE EXPLICAR LA APARENTE CONTRADICCION.
     *
     * El caso real: el ralenti subio 45% en HORAS mientras el PORCENTAJE
     * bajaba, porque la flota trabajo 54% mas. Decir las dos cosas sin
     * el "porque" deja al lector pensando que el informe se contradice.
     */
    const horasSubio = c.variacionHoras !== null && c.variacionHoras > 0
    const motorSubioMas = horasSubio && c.mejora

    if (motorSubioMas) {
      obs.push(
        `El ralentí subió de ${num(c.horasRalentiAnterior)} h a ${num(t.horasRalenti)} h ` +
          `(+${num(c.variacionHoras)}%), pero como las horas de motor subieron más ` +
          // "a" y no "→": la fuente del PDF codifica en cp1252 y la flecha
        // salia como "!". El mismo caso que el menos tipografico y los
        // triangulos de la variacion.
        `(de ${num(c.horasMotorAnterior)} a ${num(t.horasMotor)} h), la proporción bajó de ` +
          `${num(c.pctAnterior)}% a ${num(t.pctRalenti)}%.`,
      )
    } else {
      obs.push(
        `El ralentí ${c.mejora ? "bajó" : "subió"} de ${num(c.pctAnterior)}% a ` +
          `${num(t.pctRalenti)}% del tiempo de motor` +
          (c.variacionHoras !== null
            ? `, y en horas de ${num(c.horasRalentiAnterior)} a ${num(t.horasRalenti)} ` +
              `(${c.variacionHoras > 0 ? "+" : ""}${num(c.variacionHoras)}%).`
            : "."),
      )
    }
  } else {
    obs.push("Sin datos del período anterior para comparar.")
  }

  const peores = model.resumen?.peoresHoras || []
  if (peores.length >= 3 && t.minutosRalenti > 0) {
    const suyo = peores.reduce((s, f) => s + f.minutosRalenti, 0)
    obs.push(
      `${peores.length} vehículos concentran ${num(horas(suyo))} h de ralentí: ` +
        `el ${num((100 * suyo) / t.minutosRalenti)}% del total.`,
    )
  }

  if (model.resumen?.diaPeor) {
    const d = model.resumen.diaPeor
    obs.push(`El día con más ralentí fue el ${fechaEnPalabras(d.fecha)}, con ${num(d.horasRalenti)} h.`)
  }

  if (t.pctRalenti !== null && t.pctRalenti >= RALENTI_ALTO_PCT) {
    obs.push(
      `La flota pasó el ${num(t.pctRalenti)}% del tiempo de motor en ralentí. ` +
        "Más de la mitad del combustible de ese período se quemó sin mover el vehículo.",
    )
  }

  if (t.peorVehiculo) {
    obs.push(
      `${t.peorVehiculo.label} es el de mayor proporción de ralentí: ` +
        `${num(t.peorVehiculo.pctRalenti)}% de su tiempo con el motor encendido.`,
    )
  }

  /*
   * EN EL ORDEN DEL RANKING, no en el de la tabla. Si el hallazgo nombra
   * cuatro vehiculos en un orden y el ranking de al lado los muestra en
   * otro, el lector no sabe cual mirar primero.
   */
  const altos = (model.ranking?.porPorcentaje || []).filter(
    (f) => f.minutosMotor >= MOTOR_MINIMO_MIN && f.pctRalenti >= RALENTI_ALTO_PCT,
  )
  if (altos.length > 1) {
    obs.push(
      `${altos.length} vehículos superan el ${RALENTI_ALTO_PCT}% de ralentí, ` +
        "de mayor a menor proporción: " +
        altos.slice(0, 6).map((f) => f.label).join(", ") +
        (altos.length > 6 ? " y otros." : "."),
    )
  }

  if (model.attention.withGap.length) {
    const minutos = model.attention.withGap.reduce((s, d) => s + d.minutosHueco, 0)
    obs.push(
      `En ${model.attention.withGap.length} ${model.attention.withGap.length === 1 ? "caso" : "casos"} ` +
        "—un vehículo en un día— hubo tiempo con el motor " +
        `encendido y el equipo sin reportar (${num(horas(minutos))} h en total). ` +
        "No se contó como ralentí: no hay forma de saber si el motor siguió puesto. " +
        "Va en su propia sección.",
    )
  }

  if (model.attention.stuckIgnition.length) {
    obs.push(
      `${model.attention.stuckIgnition.length} ${model.attention.stuckIgnition.length === 1 ? "vez" : "veces"} un vehículo tuvo la ignición ` +
        "encendida más de 20 h sin recorrido. Quedan fuera del ralentí de la flota: " +
        "es una falla del equipo o de la operación, no un hábito de manejo.",
    )
  }

  if (model.attention.withoutDetail.length) {
    const minutos = model.attention.withoutDetail.reduce(
      (s, d) => s + d.minutosRalentiResumen, 0,
    )
    obs.push(
      `${model.attention.withoutDetail.length} ${model.attention.withoutDetail.length === 1 ? "día" : "días"} de vehículos quedaron fuera porque ` +
        "no hay detalle de sus ratos de ralentí: son anteriores al registro por " +
        `episodios y su telemetría ya no está. El resumen de esos días sumaba ` +
        `${num(horas(minutos))} h, pero no se puede saber cómo se repartieron ni ` +
        "aplicarles un mínimo.",
    )
  }

  if (model.umbral > 0) {
    obs.push(
      `Sólo se cuentan los ratos de ralentí de ${etiquetaDeUmbral(model.umbral).replace("desde ", "")} ` +
        "o más. Con otro mínimo los totales cambian.",
    )
  }

  return obs
}
