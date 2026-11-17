/**
 * El modelo del informe de temperatura de carga.
 *
 * LA UNIDAD DE ESTE INFORME ES LA SONDA, no el vehículo. Medido en la
 * flota: HXHR49 lleva una sonda a +4,2 °C de mediana y la otra a -13,5;
 * GRHY60, -21,1 y +10,8. Un modelo por vehículo tendría que elegir una
 * de las dos o promediarlas, y las dos cosas mienten.
 *
 * Las excursiones y los tiempos los calcula el servidor sobre la serie
 * guardada: acá no se recalculan, se arman para mostrar. El servidor es
 * el único que tiene la serie completa, y duplicar la regla sería tener
 * dos respuestas para "¿cuánto estuvo fuera de rango?".
 */

const numero = (valor) => {
  const n = Number(valor)
  return Number.isFinite(n) ? n : 0
}

const HORAS_DEL_DIA = 24

/** Un vehículo sin etiqueta cargada muestra "Sonda 1", no dallas_temp_1. */
export const etiquetaDeSonda = (sonda) =>
  sonda.etiqueta || `Sonda ${sonda.sonda}`

/**
 * Los días de una sonda, armados desde sus horas.
 *
 * El mínimo y el máximo del día son los de sus horas; el promedio es el
 * PONDERADO POR TIEMPO, igual que adentro de cada hora. Promediar los
 * promedios horarios le daría el mismo peso a una hora con dos lecturas
 * que a una completa, y estas ramplas reportan muy desparejo.
 */
export const diasDeSonda = (horas) => {
  const porFecha = new Map()
  horas.forEach((h) => {
    const dia = porFecha.get(h.fecha) || {
      fecha: h.fecha, min: null, max: null, suma: 0, segundos: 0,
      lecturas: 0, ultima: null, hhUltima: "", horas: 0,
    }
    dia.min = dia.min === null ? h.min : Math.min(dia.min, h.min)
    dia.max = dia.max === null ? h.max : Math.max(dia.max, h.max)
    dia.suma += numero(h.prom) * numero(h.segundos)
    dia.segundos += numero(h.segundos)
    dia.lecturas += numero(h.lecturas)
    dia.horas += 1
    // La ultima lectura del dia es la de su hora mas tardia. Viene como
    // "HH:MM:SS" de Chile, ya convertida en el SQL: una marca ISO habria
    // que volver a pasarla por la zona horaria en el navegador, que es
    // de donde salen las fechas corridas un dia.
    if (!dia.ultima || `${h.hh}`.padStart(2, "0") >= dia.hhUltima) {
      dia.ultima = h.ultima
      dia.hhUltima = `${h.hh}`.padStart(2, "0")
    }
    porFecha.set(h.fecha, dia)
  })

  return [...porFecha.values()]
    .map((d) => ({
      ...d,
      prom: d.segundos > 0 ? d.suma / d.segundos : (d.min + d.max) / 2,
      // Cuánto del día tuvo dato. Una rampla desenganchada deja el día
      // casi vacío y el informe tiene que decirlo, no promediar el resto
      // como si fuera el día entero.
      cobertura: d.segundos / (HORAS_DEL_DIA * 3600),
    }))
    .sort((uno, otro) => (uno.fecha < otro.fecha ? -1 : 1))
}

const porcentaje = (parte, total) => (total > 0 ? (100 * parte) / total : null)

/* El paso del registro que ofrece el formulario, en minutos. */
export const INTERVALOS_REGISTRO = [5, 15, 30, 60]
export const INTERVALO_POR_DEFECTO = 60

/**
 * Una celda está FUERA cuando el intervalo tocó el afuera del rango, no
 * cuando su promedio quedó afuera: un pico de cinco minutos dentro de la
 * hora es justo lo que el informe viene a mostrar, y promediarlo lo
 * borra. Sin rango no se marca nada: no hay contra qué.
 */
const fueraDeRango = (sonda, celda) =>
  Boolean(sonda.conRango && celda
    && (celda.min < sonda.minC || celda.max > sonda.maxC))

/**
 * EL REGISTRO DE UN VEHÍCULO: una fila por intervalo de la grilla.
 *
 * La grilla la manda el servidor completa --con los intervalos que no
 * tienen dato, que son los que el informe tiene que poder mostrar como
 * "sin datos"-- y cada fila de datos la referencia por su índice.
 *
 * LOS INTERVALOS VACÍOS SEGUIDOS SE JUNTAN EN UNA FILA. GRHY60 dejó de
 * reportar nueve días: con una fila por hora serían 216 filas idénticas
 * que dicen lo mismo, y enterrarían las que sí tienen dato. Una fila que
 * dice "del 25-09 06:00 al 03-10 10:00, 196 intervalos sin datos" dice
 * exactamente lo mismo y se lee.
 */
export const registroDeVehiculo = ({ asset, marcas = [], filas = [], puerta = [] }) => {
  const valores = new Map()
  filas.forEach((f) => {
    if (f.deviceId !== asset.deviceId) return
    valores.set(`${f.sonda}-${f.i}`, { min: f.min, max: f.max, prom: f.prom })
  })

  const abiertas = new Set(puerta)
  const sondas = asset.sondas
  const puntos = sondas.map(() => [])
  const salida = []
  let vacioDesde = null

  const cerrarVacio = (hasta) => {
    if (vacioDesde === null) return
    salida.push({
      tipo: "vacio",
      marca: marcas[vacioDesde],
      ultima: marcas[hasta - 1],
      intervalos: hasta - vacioDesde,
    })
    vacioDesde = null
  }

  marcas.forEach((marca, i) => {
    const celdas = sondas.map((s) => valores.get(`${s.sonda}-${i}`) || null)
    if (celdas.every((c) => c === null)) {
      if (vacioDesde === null) vacioDesde = i
      return
    }
    cerrarVacio(i)
    celdas.forEach((c, j) => {
      if (c) puntos[j].push({ i, ...c })
    })
    salida.push({
      tipo: "dato",
      marca,
      i,
      celdas: celdas.map((c, j) => (c ? { ...c, fuera: fueraDeRango(sondas[j], c) } : null)),
      /*
       * La puerta se muestra SOLO donde la señal está viva. Siete de los
       * trece equipos tienen la entrada clavada en un valor: ahí la
       * columna dice "sin señal", que no es lo mismo que "no se abrió".
       */
      puerta: asset.puerta?.viva ? abiertas.has(i) : null,
    })
  })
  cerrarVacio(marcas.length)

  return {
    filas: salida,
    puntos,
    conDatos: salida.filter((f) => f.tipo === "dato").length,
    sinDatos: salida.filter((f) => f.tipo === "vacio")
      .reduce((t, f) => t + f.intervalos, 0),
  }
}

export const buildTemperatureReportModel = ({
  vehiculos = [], sondas = [], horas = [], excursiones = [], puertas = {},
  umbrales = null, rangoPedido = null, desde = "", hasta = "",
  intervalos = null,
} = {}) => {
  const fichas = new Map(vehiculos.map((v) => [v.deviceId, v]))

  const horasDe = new Map()
  horas.forEach((h) => {
    const clave = `${h.deviceId}-${h.sonda}`
    if (!horasDe.has(clave)) horasDe.set(clave, [])
    horasDe.get(clave).push(h)
  })

  const excDe = new Map()
  excursiones.forEach((e) => {
    const clave = `${e.deviceId}-${e.sonda}`
    if (!excDe.has(clave)) excDe.set(clave, [])
    excDe.get(clave).push(e)
  })

  const filas = sondas.map((s) => {
    const clave = `${s.deviceId}-${s.sonda}`
    const suyas = horasDe.get(clave) || []
    const dias = diasDeSonda(suyas)
    const dentro = numero(s.segundosDentro)
    const fuera = numero(s.segundosFuera)
    const hueco = numero(s.segundosHueco)
    /*
     * El tiempo MEDIDO se informa siempre; "dentro" y "fuera" solo
     * tienen sentido con un rango. Una sonda sin rango se midió igual:
     * lo que no se puede decir es si estuvo bien.
     */
    const medido = numero(s.segundosMedido ?? dentro + fuera)
    const exc = (excDe.get(clave) || []).slice().sort(
      (uno, otro) => (uno.desde < otro.desde ? -1 : 1),
    )
    const ficha = fichas.get(s.deviceId) || {}

    return {
      ...s,
      vehiculo: ficha.vehiculo || `Equipo ${s.deviceId}`,
      assetType: ficha.assetType || "",
      etiqueta: etiquetaDeSonda(s),
      /*
       * "Sin señal de puerta" no es lo mismo que "la puerta no se
       * abrió". Siete de los trece equipos tienen la entrada clavada en
       * un valor durante quince días: de esos no se sabe, y la columna
       * tiene que decir eso y no "no".
       */
      puertaViva: Boolean(puertas[String(s.deviceId)]?.viva),
      conRango: s.minC !== null && s.minC !== undefined,
      dias,
      horas: suyas,
      excursiones: exc,
      /*
       * EL PORCENTAJE SE MIDE SOBRE EL TIEMPO CON DATO.
       *
       * Si se midiera sobre el período, una rampla desenganchada --y
       * GRHY60 estuvo 263 de 360 horas sin reportar-- aparecería con un
       * 27 % dentro de rango cuando en realidad estuvo dentro todo el
       * tiempo que se la pudo medir.
       */
      pctDentro: medido > 0 && s.minC !== null && s.minC !== undefined
        ? porcentaje(dentro, medido)
        : null,
      horasConDato: medido / 3600,
      horasSinDato: hueco / 3600,
      min: dias.length ? Math.min(...dias.map((d) => d.min)) : null,
      max: dias.length ? Math.max(...dias.map((d) => d.max)) : null,
      peor: exc.reduce(
        (p, e) => (p === null || Math.abs(e.pico) > Math.abs(p) ? e.pico : p), null,
      ),
    }
  })

  /* Un vehículo con sus sondas, que es como se agrupa el informe. */
  const grilla = intervalos || { minutos: INTERVALO_POR_DEFECTO, marcas: [], filas: [], puerta: {} }
  const assets = vehiculos.map((v) => ({
    ...v,
    puerta: puertas[String(v.deviceId)] || null,
    sondas: filas.filter((f) => f.deviceId === v.deviceId),
  })).filter((v) => v.sondas.length)
    .map((v) => ({
      ...v,
      registro: registroDeVehiculo({
        asset: v,
        marcas: grilla.marcas || [],
        filas: grilla.filas || [],
        puerta: (grilla.puerta || {})[String(v.deviceId)] || [],
      }),
    }))

  const conRango = filas.filter((f) => f.conRango)
  const sinRango = filas.filter((f) => !f.conRango)
  const dentroTotal = conRango.reduce((t, f) => t + numero(f.segundosDentro), 0)
  const fueraTotal = conRango.reduce((t, f) => t + numero(f.segundosFuera), 0)
  /* El total solo mira las sondas CON rango: mezclar las otras daria un
   * porcentaje sobre un tiempo que nadie pudo clasificar. */
  const todas = filas.flatMap((f) => f.excursiones)

  const totals = {
    vehiculos: assets.length,
    sondas: filas.length,
    sinRango: sinRango.length,
    conRango: conRango.length,
    excursiones: todas.length,
    conPuerta: todas.filter((e) => e.puertaAbierta).length,
    pctDentro: porcentaje(dentroTotal, dentroTotal + fueraTotal),
    horasConDato: filas.reduce((t, f) => t + f.horasConDato, 0),
    horasSinDato: filas.reduce((t, f) => t + f.horasSinDato, 0),
    // La peor: la que más se alejó de SU rango, que no es la más alta.
    // Una cámara de congelado a -8 °C está peor que una de fresco a +9.
    peor: todas.reduce((peor, e) => {
      const fila = filas.find((f) => f.deviceId === e.deviceId && f.sonda === e.sonda)
      const lejos = e.sentido === "alta" ? e.pico - fila.maxC : fila.minC - e.pico
      return !peor || lejos > peor.lejos ? { ...e, lejos, fila } : peor
    }, null),
  }

  return {
    assets, sondas: filas, totals, umbrales, rangoPedido, desde, hasta,
    intervalo: {
      minutos: grilla.minutos || INTERVALO_POR_DEFECTO,
      marcas: (grilla.marcas || []).length,
      desde: (grilla.marcas || [])[0] || "",
      /* El FIN de la grilla, no el comienzo del último intervalo: con
       * paso de 60 minutos el último empieza a las 23:00 y el período
       * llega hasta las 24:00. Lo manda el servidor ya acotado a ahora
       * cuando el informe incluye el día en curso. */
      hasta: grilla.fin || (grilla.marcas || [])[(grilla.marcas || []).length - 1] || "",
    },
    hallazgos: buildTemperatureFindings({ filas, todas, totals }),
  }
}

const n1 = (v) => (Math.round(Number(v) * 10) / 10).toLocaleString("es-CL", {
  minimumFractionDigits: 1, maximumFractionDigits: 1,
})

const horasTexto = (horas) => {
  const total = Math.round(horas)
  return total >= 48 ? `${Math.round(total / 24)} días` : `${total} h`
}

/**
 * Los hallazgos: cada uno sale de un número de más arriba y se puede
 * verificar mirando una tabla del mismo informe.
 */
export const buildTemperatureFindings = ({ filas, todas, totals }) => {
  const h = []

  if (totals.peor) {
    const p = totals.peor
    h.push({
      titulo: "La excursión más lejos del rango",
      detalle:
        `${p.fila.vehiculo}, ${p.fila.etiqueta}: llegó a ${n1(p.pico)} °C con el ` +
        `rango en ${n1(p.fila.minC)} a ${n1(p.fila.maxC)} °C, durante ` +
        `${Math.round(p.minutos)} minutos` +
        (p.puertaAbierta ? ", con la puerta abierta en medio." : "."),
    })
  }

  const largas = todas.filter((e) => e.minutos >= 240)
  if (largas.length) {
    h.push({
      titulo: "Excursiones de más de cuatro horas",
      detalle:
        `${largas.length} ${largas.length === 1 ? "excursión" : "excursiones"} ` +
        "pasaron las cuatro horas fuera de rango. Un tramo largo no es un pico " +
        "de carga y descarga: o el equipo de frío no da, o el rango no es el " +
        "que corresponde a esa carga.",
    })
  }

  if (totals.conPuerta) {
    h.push({
      titulo: "Excursiones con la puerta abierta",
      detalle:
        `${totals.conPuerta} de ${totals.excursiones} tienen una apertura de ` +
        "puerta adentro. Esas se explican solas; las otras no, y son las que " +
        "vale la pena mirar.",
    })
  }

  const rotas = filas.filter((f) => f.horasSinDato > f.horasConDato)
  if (rotas.length) {
    h.push({
      titulo: "Sondas que estuvieron más tiempo sin reportar que midiendo",
      detalle:
        `${rotas.map((f) => `${f.vehiculo} ${f.etiqueta} ` +
          `(${horasTexto(f.horasSinDato)} sin datos)`).join(", ")}. ` +
        "Mientras el equipo no reporta no hay medición: ese tiempo no cuenta " +
        "ni como dentro ni como fuera de rango.",
    })
  }

  if (totals.sinRango) {
    h.push({
      titulo: "Sondas sin rango definido",
      detalle:
        `${totals.sinRango} de ${totals.sondas} no tienen rango, ni en la ficha ` +
        "del vehículo ni en el pedido del informe. De esas se informa la " +
        "temperatura medida, pero no se puede decir si estuvo fuera de rango.",
    })
  }

  return h
}

/** Los avisos del pie: lo que el informe no pudo medir y por qué. */
export const buildTemperatureObservations = (model) => {
  const o = []
  const t = model.totals

  const sinPuerta = model.assets.filter((v) => !v.puerta?.viva)
  if (sinPuerta.length) {
    o.push(
      `${sinPuerta.length} ${sinPuerta.length === 1 ? "vehículo" : "vehículos"} ` +
      "sin señal de puerta: la entrada no cambió de estado en todo el período, " +
      "así que no se puede decir si la puerta se abrió durante una excursión.",
    )
  }

  if (t.sinRango) {
    o.push(
      "El rango de cada sonda se carga en la ficha del vehículo. Sin rango, la " +
      "sonda se informa igual --mínima, máxima, promedio y gráfico-- pero sin " +
      "excursiones.",
    )
  }

  if (model.rangoPedido?.sondas) {
    o.push(
      `El rango ${n1(model.rangoPedido.minC)} a ${n1(model.rangoPedido.maxC)} °C ` +
      `pedido al ejecutar se aplicó a ${model.rangoPedido.sondas} ` +
      `${model.rangoPedido.sondas === 1 ? "sonda" : "sondas"} sin rango propio.`,
    )
  }

  return o
}
