/**
 * El informe de consumo de combustible: de la respuesta de la API al
 * modelo que dibujan el PDF y el Excel.
 *
 * UNA FUENTE POR VEHICULO Y PERIODO
 *
 * Los litros se eligen con `buildFuelConsumptionFromTotals`, que es la
 * MISMA regla que usan la tabla de flota y el informe de itinerario. No
 * se elige por dia: mezclar fuentes dentro del mismo vehiculo sumaria
 * dos veces los mismos litros, y una fuente que gana un dia y pierde al
 * siguiente daria una serie con escalones que no existen.
 *
 * Elegida la fuente, los litros de cada dia salen de ESA columna. Por
 * eso la suma de los dias da exactamente el total del periodo.
 *
 * LOS QUE CONSUMEN SIN MOVERSE
 *
 * Medido el 07-10-2026: YT4817 gasto 239,4 L para recorrer 171 km y
 * BYGY90 gasto 93,4 L para recorrer 31 METROS. No son datos malos: son
 * vehiculos que queman combustible parados. Pero 0,71 km/L no es una
 * eficiencia mala, es otra cosa, y rankearlos los deja siempre ultimos
 * por un motivo que no es consumo.
 *
 * Van en su bloque, fuera del ranking y fuera del promedio de la flota.
 * Sus litros SI suman al total: el combustible se gasto.
 */

import {
  buildFuelConsumptionFromTotals,
  buildFuelEfficiency,
} from "./fuelConsumptionModel.js"
import { KM_MINIMOS_PARA_EVALUAR, rangoDeRendimiento } from "./fuelEfficiencyRanges.js"
import { formatearDia } from "../../formatoHora.js"

export { KM_MINIMOS_PARA_EVALUAR }

/* Cuantos vehiculos entran en el ranking del informe profesional. */
export const TOPE_RANKING = 15

/*
 * Cuanto tiene que diferir una eficiencia del promedio de su tipo para
 * que el informe la senale. No es un umbral de alarma: es el corte de lo
 * que vale la pena mirar cuando hay quince vehiculos y una pagina.
 */
export const DESVIO_A_SENALAR = 0.25

const numero = (valor) => {
  const n = Number(valor)
  return Number.isFinite(n) ? n : 0
}

const sumar = (filas, clave) => filas.reduce((total, f) => total + numero(f[clave]), 0)

/** Los totales de una fuente a lo largo del periodo, para elegirla. */
const totalesDe = (filas) => ({
  can_total_fuel_used: {
    liters: filas.some((f) => f.n_total > 0) ? sumar(filas, "litros_total") : null,
    readings: sumar(filas, "n_total"),
    resets: sumar(filas, "resets_total"),
    pozos: sumar(filas, "pozos_total"),
  },
  can_fuel_consumed: {
    liters: filas.some((f) => f.n_consumed > 0) ? sumar(filas, "litros_consumed") : null,
    readings: sumar(filas, "n_consumed"),
    resets: sumar(filas, "resets_consumed"),
    pozos: sumar(filas, "pozos_consumed"),
  },
})

const COLUMNA = {
  can_total_fuel_used: "litros_total",
  can_fuel_consumed: "litros_consumed",
}

/*
 * Los km del vehiculo para medir rendimiento: SOLO los de los dias en
 * que el equipo mando combustible.
 *
 * Dividir los kilometros de treinta dias por los litros de uno daba
 * 55 km/L en un camion. El rendimiento tiene que medirse sobre el mismo
 * tramo que los litros. El informe muestra los dos numeros, para que no
 * parezca que al vehiculo le faltan kilometros.
 */
const kmConCombustible = (filas, fuente) =>
  filas.reduce(
    (total, f) => total + (numero(f[COLUMNA[fuente]] ?? 0) > 0 || f[`n_${claveDe(fuente)}`] > 0
      ? numero(f.km)
      : 0),
    0,
  )

const claveDe = (fuente) => (fuente === "can_fuel_consumed" ? "consumed" : "total")

/** La eficiencia solo cuando significa algo. */
export const rendimientoDe = (km, litros) => {
  if (!(litros > 0) || !(km >= KM_MINIMOS_PARA_EVALUAR)) return null
  return km / litros
}

const porFecha = (filas) => {
  const mapa = new Map()
  filas.forEach((f) => {
    if (!mapa.has(f.fecha)) mapa.set(f.fecha, [])
    mapa.get(f.fecha).push(f)
  })
  return mapa
}

/**
 * Un vehiculo: su fuente, sus dias y sus totales.
 */
const armarVehiculo = ({ ficha, filas, eventos, motivoSinNivel }) => {
  const totales = totalesDe(filas)
  const consumo = buildFuelConsumptionFromTotals(totales, {
    km: kmConCombustible(filas, "can_total_fuel_used"),
    assetType: ficha.assetType,
  })

  const fuente = consumo.source || ""
  const columna = COLUMNA[fuente] || ""
  const kmComb = fuente ? kmConCombustible(filas, fuente) : 0
  const litros = numero(consumo.liters)

  const dias = filas
    .map((f) => {
      const litrosDia = columna ? numero(f[columna]) : 0
      const kmDia = f.km === null || f.km === undefined ? null : numero(f.km)
      return {
        fecha: f.fecha,
        tsFin: f.ts_fin || null,
        km: kmDia,
        litros: litrosDia,
        rendimiento: rendimientoDe(kmDia ?? 0, litrosDia),
        nivelFin: f.nivel_fin === null || f.nivel_fin === undefined ? null : Number(f.nivel_fin),
        nivelTs: f.nivel_ts || null,
        paquetes: numero(f.paquetes),
        lecturas: numero(f[`n_${claveDe(fuente)}`]),
      }
    })
    .sort((uno, otro) => (uno.fecha < otro.fecha ? -1 : 1))

  const kmTotal = dias.reduce((t, d) => t + numero(d.km), 0)
  const ultimo = [...dias].reverse().find((d) => d.nivelFin !== null) || null

  /*
   * DESDE CUANDO HAY CAN EN ESTE VEHICULO.
   *
   * Los kilometros abarcan todo el periodo pedido; los litros existen
   * solo desde que el contador aparece. El informe ya calcula el
   * rendimiento sobre el tramo con combustible --por eso existe
   * `kmConCombustible`-- pero no lo DECIA, y entonces un vehiculo con
   * CAN desde la mitad del periodo se lee como uno que consumio la
   * mitad.
   *
   * Dos motivos lo producen y para el que lee son el mismo hecho: el
   * equipo empezo a mandar CAN mas tarde (la flota empezo el 24-09), o
   * el dato llegaba y el diccionario todavia no le ponia nombre, asi que
   * quedo guardado bajo el numero del AVL. Medido el 22-10-2026, lo
   * segundo le pasa a dos vehiculos entre el 07-09 y el 22-09:
   * `can_total_fuel_used` tiene 16.387 lecturas bajo «83» y
   * `can_fuel_consumed` 16.390 bajo «107».
   *
   * **No se corrige el dato guardado**: se avisa. Leerlo tambien del
   * numero obligaria a escribir la escala en SQL, que seria la segunda
   * traduccion del mismo dato -- la misma razon por la que
   * `recuperar_io_historico.py` carga `resolver_io` en vez de hacer la
   * cuenta a mano.
   *
   * SE COMPARAN TEXTOS `YYYY-MM-DD` y no fechas: una fecha de la base ya
   * es un dia de Chile, y pasarla por `new Date()` la corre un dia.
   */
  const canDesde = dias.find((d) => numero(d.lecturas) > 0)?.fecha || null

  return {
    ...ficha,
    consumo,
    fuente,
    litros,
    km: kmTotal,
    kmComb,
    rendimiento: rendimientoDe(kmComb, litros),
    litrosPor100: buildFuelEfficiency(litros, kmComb),
    nivelFin: ultimo?.nivelFin ?? null,
    nivelTs: ultimo?.nivelTs ?? null,
    canDesde,
    motivoSinNivel: motivoSinNivel || "",
    dias,
    eventos,
    /*
     * "Consume sin moverse" no es un juicio sobre el vehiculo: es que
     * con menos de `KM_MINIMOS_PARA_EVALUAR` km el rendimiento no se
     * puede calcular. Se decide con los km del tramo con combustible,
     * los mismos con que se mediria la eficiencia.
     */
    sinRecorrido: litros > 0 && kmComb < KM_MINIMOS_PARA_EVALUAR,
  }
}

/*
 * dd-mm-aaaa a partir del texto de la base, SIN pasar por `new Date()`.
 * Vive en `formatoHora.js` --que es de donde sale toda fecha de la
 * plataforma-- y antes estaba copiada aca.
 */
const fechaCorta = (iso) => formatearDia(iso, "")

/** Litros por litro de capacidad: una carga o una caida, en litros. */
export const litrosDePuntos = (puntos, capacidad) =>
  capacidad > 0 ? Math.round((puntos / 100) * capacidad * 10) / 10 : null

export const buildFuelReportModel = ({
  dias = [],
  vehiculos = [],
  eventos = [],
  sinNivel = {},
  umbrales = null,
  desde = "",
  hasta = "",
  anteriorDias = null,
  precio = null,
} = {}) => {
  const porEquipo = new Map()
  dias.forEach((f) => {
    const id = f.device_id
    if (!porEquipo.has(id)) porEquipo.set(id, [])
    porEquipo.get(id).push(f)
  })

  const eventosPorEquipo = new Map()
  eventos.forEach((e) => {
    if (!eventosPorEquipo.has(e.deviceId)) eventosPorEquipo.set(e.deviceId, [])
    eventosPorEquipo.get(e.deviceId).push(e)
  })

  const assets = vehiculos
    .map((ficha) =>
      armarVehiculo({
        ficha,
        filas: porEquipo.get(ficha.deviceId) || [],
        eventos: (eventosPorEquipo.get(ficha.deviceId) || []).map((e) => ({
          ...e,
          litros: litrosDePuntos(e.puntos, ficha.capacidadEstanqueL),
        })),
        motivoSinNivel: sinNivel[String(ficha.deviceId)] || "",
      }),
    )
    .filter((v) => v.dias.length)
    .sort((uno, otro) => otro.litros - uno.litros)

  const conRecorrido = assets.filter((v) => !v.sinRecorrido)
  const sinRecorrido = assets.filter((v) => v.sinRecorrido)

  const litrosFlota = assets.reduce((t, v) => t + v.litros, 0)
  const litrosConRecorrido = conRecorrido.reduce((t, v) => t + v.litros, 0)
  const kmFlota = conRecorrido.reduce((t, v) => t + v.kmComb, 0)

  /*
   * El promedio de la flota es el TOTAL sobre el TOTAL, no el promedio
   * de los promedios. Promediar rendimientos le da el mismo peso a un
   * camion que hizo diez mil kilometros y a uno que hizo doscientos.
   */
  const totals = {
    assets: assets.length,
    litros: litrosFlota,
    km: kmFlota,
    kmTotal: assets.reduce((t, v) => t + v.km, 0),
    rendimiento: rendimientoDe(kmFlota, litrosConRecorrido),
    litrosPor100: buildFuelEfficiency(litrosConRecorrido, kmFlota),
    litrosSinRecorrido: sinRecorrido.reduce((t, v) => t + v.litros, 0),
    cargas: eventos.filter((e) => e.tipo === "carga").length,
    caidas: eventos.filter((e) => e.tipo === "caida").length,
    costo: precio?.precioLitro ? litrosFlota * Number(precio.precioLitro) : null,
  }

  const dia = [...porFecha(dias).entries()]
    .map(([fecha, filas]) => {
      // Por dia se suman los litros de la fuente ELEGIDA de cada
      // vehiculo, no la columna cruda: si no, un vehiculo con las dos
      // variables aportaria el doble.
      const litros = assets.reduce(
        (t, v) => t + numero(v.dias.find((d) => d.fecha === fecha)?.litros),
        0,
      )
      return {
        fecha,
        litros,
        km: sumar(filas, "km"),
        equipos: filas.length,
      }
    })
    .sort((uno, otro) => (uno.fecha < otro.fecha ? -1 : 1))

  const ranking = conRecorrido
    .filter((v) => v.rendimiento !== null)
    .sort((uno, otro) => otro.rendimiento - uno.rendimiento)

  /*
   * LA COMPARACION SE HACE SOBRE LOS VEHICULOS QUE ESTAN EN LOS DOS
   * PERIODOS, y el informe dice cuantos son.
   *
   * Sin eso el primer informe de esta flota decia "+1.141 % de
   * consumo": los equipos empezaron a mandar CAN el 24-09, asi que el
   * periodo anterior tenia casi nada. El numero era cierto y no servia
   * para nada -- peor, invitaba a explicar un aumento que no existio.
   */
  const anterior = armarAnterior(anteriorDias, vehiculos, assets)

  return {
    desde,
    hasta,
    assets,
    conRecorrido,
    sinRecorrido,
    dia,
    ranking,
    totals,
    anterior: anterior?.totals || null,
    precio,
    umbrales,
    comparacion: anterior
      ? { ...compararConAnterior(anterior.ahora, anterior.totals),
          equipos: anterior.equipos,
          deTodos: anterior.equipos === assets.length }
      : null,
    atencion: {
      /* Los que no reportan nivel de estanque, con el motivo medido. */
      sinNivel: assets.filter((v) => v.motivoSinNivel),
      /* Los que mandan las dos variables y no coinciden. */
      fuentesDiscrepantes: assets.filter(
        (v) => v.consumo.agreement && !v.consumo.agreement.verified,
      ),
      /* Los que tuvieron el bus caido: el informe dice cuantas veces. */
      conPozos: assets.filter((v) => numero(v.consumo.pozos) > 0),
      /*
       * Los que tienen CAN solo en parte del periodo. Sin esto, sus
       * litros se leen como el consumo de todo el periodo.
       */
      canParcial: assets.filter(
        (v) => v.canDesde && desde && v.canDesde > String(desde).slice(0, 10),
      ),
      sinRecorrido,
    },
    hallazgos: buildFuelFindings({ conRecorrido, sinRecorrido, ranking, totals }),
  }
}

/**
 * Los totales del periodo anterior, restringidos a los vehiculos que
 * reportaron en los DOS periodos, mas los totales de ahora sobre esos
 * mismos vehiculos. Comparar cualquier otra cosa es comparar flotas
 * distintas y llamarlo variacion.
 */
const armarAnterior = (anteriorDias, vehiculos, assets) => {
  if (!anteriorDias || !anteriorDias.length) return null

  const antes = new Set(anteriorDias.map((f) => f.device_id))
  const comunes = assets.filter((v) => antes.has(v.deviceId)).map((v) => v.deviceId)
  if (!comunes.length) return null

  const soloComunes = new Set(comunes)
  const modeloAntes = buildFuelReportModel({
    dias: anteriorDias.filter((f) => soloComunes.has(f.device_id)),
    vehiculos: vehiculos.filter((v) => soloComunes.has(v.deviceId)),
  })

  /*
   * El "ahora" de la comparacion se recalcula sobre los mismos
   * vehiculos. Si se usaran los totales completos, la variacion mezclaria
   * el consumo de un vehiculo nuevo con el aumento de los viejos.
   */
  const ahora = assets
    .filter((v) => soloComunes.has(v.deviceId))
    .reduce(
      (t, v) => ({
        litros: t.litros + v.litros,
        km: t.km + (v.sinRecorrido ? 0 : v.kmComb),
        litrosConRecorrido: t.litrosConRecorrido + (v.sinRecorrido ? 0 : v.litros),
      }),
      { litros: 0, km: 0, litrosConRecorrido: 0 },
    )

  return {
    equipos: comunes.length,
    totals: modeloAntes.totals,
    ahora: {
      ...ahora,
      rendimiento: rendimientoDe(ahora.km, ahora.litrosConRecorrido),
    },
  }
}

/** La variacion contra el periodo anterior, o null si no hay con que. */
export const compararConAnterior = (totals, anterior) => {
  if (!anterior || !(anterior.litros > 0)) return null

  const variacion = (ahora, antes) =>
    antes > 0 ? Math.round(((ahora - antes) / antes) * 1000) / 10 : null

  return {
    litros: variacion(totals.litros, anterior.litros),
    km: variacion(totals.km, anterior.km),
    rendimiento:
      totals.rendimiento !== null && anterior.rendimiento
        ? variacion(totals.rendimiento, anterior.rendimiento)
        : null,
  }
}

/**
 * Los hallazgos, en orden de lo que primero mira alguien que paga el
 * combustible. Cada uno sale de un numero del informe: no hay ninguno
 * que no se pueda verificar mirando una tabla de mas arriba.
 */
export const buildFuelFindings = ({ conRecorrido, sinRecorrido, ranking, totals }) => {
  const h = []
  const n1 = (v) => (Math.round(Number(v) * 10) / 10).toLocaleString("es-CL", {
    minimumFractionDigits: 1, maximumFractionDigits: 1,
  })
  const n2 = (v) => (Math.round(Number(v) * 100) / 100).toLocaleString("es-CL", {
    minimumFractionDigits: 2, maximumFractionDigits: 2,
  })

  if (ranking.length >= 2) {
    const mejor = ranking[0]
    const peor = ranking[ranking.length - 1]
    const veces = peor.rendimiento > 0 ? mejor.rendimiento / peor.rendimiento : null
    const rango = rangoDeRendimiento(peor.assetType)
    /*
     * Si el ultimo esta fuera del rango de su tipo, se dice en la misma
     * frase. "Cuatro veces peor" invita a buscar un conductor que
     * gasta; sobre un vehiculo que trabaja parado, lo que hay que mirar
     * es otra cosa, y el informe no deberia empujar al lector al lado
     * equivocado.
     */
    const sospechoso =
      rango.kmPorLitro && peor.rendimiento < rango.kmPorLitro[0]
        ? " Ese último está por debajo de lo esperable para su tipo, " +
          "así que la diferencia puede no ser de manejo."
        : ""
    h.push({
      titulo: "La diferencia entre el mejor y el peor rendimiento",
      detalle:
        `${mejor.vehiculo} rinde ${n2(mejor.rendimiento)} km/L y ` +
        `${peor.vehiculo} rinde ${n2(peor.rendimiento)} km/L` +
        (veces && veces >= 1.5 ? `: ${n1(veces)} veces` : "") +
        ". Los dos sobre el mismo período y con la misma regla de cálculo." +
        sospechoso,
    })
  }

  if (sinRecorrido.length) {
    h.push({
      titulo: "Combustible gastado sin recorrido",
      detalle:
        `${sinRecorrido.map((v) => `${v.vehiculo} (${n1(v.litros)} L en ` +
          `${n1(v.kmComb)} km)`).join(", ")}. ` +
        "Quemaron combustible casi sin moverse, así que no tienen un " +
        "rendimiento que comparar: no entran en el ranking ni en el " +
        "promedio de la flota, pero sus litros sí están en el total.",
    })
  }

  const fueraDeRango = conRecorrido.filter((v) => {
    if (v.rendimiento === null) return false
    const rango = rangoDeRendimiento(v.assetType)
    if (!rango.kmPorLitro) return false
    const [minimo, maximo] = rango.kmPorLitro
    return v.rendimiento < minimo || v.rendimiento > maximo
  })
  if (fueraDeRango.length) {
    h.push({
      titulo: "Rendimientos fuera de lo esperable para su tipo de vehículo",
      detalle:
        `${fueraDeRango.map((v) => `${v.vehiculo} ${n2(v.rendimiento)} km/L`).join(", ")}. ` +
        "Puede ser la operación, el tipo cargado en la ficha o el " +
        "adaptador. El dato se informa como llegó del equipo, sin corregir.",
    })
  }

  /*
   * NO HAY HALLAZGO DE "LOS DOS CONTADORES NO COINCIDEN".
   *
   * Que variable CAN se eligio y que dio la otra es un asunto nuestro:
   * el cliente lee litros, no nombres de contadores. El dato sigue
   * calculado y sigue viajando en el modelo --`consumo.source`,
   * `consumo.agreement`, `consumo.alternative` y
   * `atencion.fuentesDiscrepantes`-- para la revision interna; lo que no
   * hace es entrar al PDF, al Excel ni a la vista previa.
   */

  if (totals.caidas) {
    h.push({
      titulo: "Caídas de nivel con el vehículo detenido",
      detalle:
        `${totals.caidas} ${totals.caidas === 1 ? "caída" : "caídas"} que no se ` +
        "explican por consumo, porque el vehículo estaba parado. No son " +
        "una acusación: son los casos que vale la pena mirar, con la hora " +
        "y cuánto bajó el nivel.",
    })
  }

  return h
}

/**
 * Las observaciones del pie: lo que el informe no pudo medir y por que.
 */
export const buildFuelObservations = (model) => {
  const o = []
  const a = model.atencion

  if (a.sinNivel.length) {
    o.push(
      `${a.sinNivel.length} ${a.sinNivel.length === 1 ? "vehículo" : "vehículos"} ` +
        "sin nivel de estanque utilizable, así que no tienen cargas ni caídas " +
        `informadas: ${a.sinNivel.map((v) => `${v.vehiculo} (${v.motivoSinNivel})`).join("; ")}.`,
    )
  }

  if (a.conPozos.length) {
    const veces = a.conPozos.reduce((t, v) => t + numero(v.consumo.pozos), 0)
    o.push(
      `El bus CAN dejó de contestar ${veces} ${veces === 1 ? "vez" : "veces"} en ` +
        `${a.conPozos.length} ${a.conPozos.length === 1 ? "vehículo" : "vehículos"}. ` +
        "Esos tramos no se cuentan como consumo: el contador vuelve al mismo " +
        "valor que tenía, así que nunca bajó.",
    )
  }

  if (a.canParcial?.length) {
    o.push(
      `${a.canParcial.length === 1 ? "Un vehículo tiene" : `${a.canParcial.length} vehículos tienen`} ` +
        "datos del bus CAN solo en parte del período, así que sus litros son " +
        "los de ese tramo y no los de todo el período (los kilómetros sí son " +
        `de todo): ${a.canParcial
          .map((v) => `${v.vehiculo} desde el ${fechaCorta(v.canDesde)}`)
          .join("; ")}.`,
    )
  }

  const sinCapacidad = model.assets.filter(
    (v) => v.eventos.length && !(v.capacidadEstanqueL > 0),
  )
  if (sinCapacidad.length) {
    o.push(
      "Las cargas y las caídas se informan en puntos de porcentaje, que es " +
        "lo que manda el equipo. Cargando la capacidad del estanque en la " +
        "ficha del vehículo se expresan también en litros.",
    )
  }

  return o
}
