/**
 * Reportes de eventos: que PASO, no que se midio.
 *
 * "Senal GPS", "Combustible" y "Datos CAN" volcaban una fila por cada
 * posicion recibida -- 3097 filas para un vehiculo en una semana --
 * repitiendo el mismo valor cientos de veces. Un reporte que se llama
 * "Senal GPS" tiene que mostrar los problemas de senal, no el numero de
 * satelites de cada instante.
 *
 * UNA REGLA QUE ATRAVIESA TODO: un cero no es un dato.
 *
 * Muchos equipos no reportan ciertas variables y mandan 0 en su lugar.
 * El FMC130 de la flota manda 0 en temperatura de motor, presion de
 * aceite y codigos de falla, siempre. Tratar ese 0 como lectura daria
 * "presion de aceite en cero" en cada punto: cientos de fallas graves
 * inventadas. Por eso una variable solo se evalua si el equipo la
 * reporto distinta de cero alguna vez en el periodo.
 */

const numero = (valor) => {
  if (valor === null || valor === undefined || valor === "") return null

  const n = Number(valor)

  return Number.isFinite(n) ? n : null
}

const marca = (reporte) => {
  const fecha = new Date(reporte?.timestamp || reporte?.reportedAt || "")

  return Number.isNaN(fecha.getTime()) ? null : fecha
}

const ordenados = (reportes = []) => {
  return reportes
    .map((reporte) => ({ reporte, fecha: marca(reporte) }))
    .filter((item) => item.fecha)
    .sort((a, b) => a.fecha - b.fecha)
}

/**
 * Si el equipo nunca reporto la variable distinta de cero, no la reporta.
 * Se distingue de "la reporto y vale cero de verdad" mirando el periodo
 * entero, que es la unica forma de saberlo sin conocer cada modelo.
 */
/**
 * Si el equipo informa el campo, sin importar el valor.
 *
 * Para lo booleano `false` es un dato: el motor estuvo apagado. Medirlo
 * con "algun valor distinto de cero" daria por mudo al equipo que
 * reporta bien y paso el rango detenido.
 */
export const informaElCampo = (items = [], campo) => {
  return items.some((item) => {
    const valor = item.reporte?.[campo]

    return valor !== null && valor !== undefined && valor !== ""
  })
}

export const reportaLaVariable = (items = [], campo) => {
  return items.some((item) => {
    const valor = numero(item.reporte?.[campo])

    return valor !== null && valor !== 0
  })
}

const duracion = (minutos) => {
  const total = Math.max(0, Math.round(minutos))
  const horas = Math.floor(total / 60)
  const resto = total % 60

  if (!horas) return `${resto} min`
  if (!resto) return `${horas} h`

  return `${horas} h ${resto} min`
}

const evento = ({
  tipo,
  etiqueta,
  fecha,
  detalle,
  duracionLabel = "",
  valor = null,
  extra = {},
}) => ({
  tipo,
  eventType: tipo,
  etiqueta,
  eventLabel: etiqueta,
  evento: etiqueta,
  timestamp: fecha.toISOString(),
  fecha: fecha.toISOString(),
  detalle,
  detail: detalle,
  duracion: duracionLabel,
  duration: duracionLabel,
  valor,
  ...extra,
})

/**
 * Problemas de senal: huecos sin reportar y caidas de satelites.
 *
 * El umbral de hueco viene del comportamiento real de la flota: los
 * equipos reportan al menos cada 20 minutos, asi que media hora de
 * silencio es una anomalia y no el ritmo normal. Con un umbral mas bajo
 * el reporte se llenaria de ruido y nadie lo miraria.
 */
export const MINUTOS_SIN_REPORTAR = 30
export const SATELITES_MINIMOS = 6

export const eventosDeSenal = (reportes = []) => {
  const items = ordenados(reportes)
  const eventos = []

  const mideSatelites = reportaLaVariable(items, "gpsSatellites")
  let pocosSatelites = false

  items.forEach((item, indice) => {
    const anterior = items[indice - 1]

    if (anterior) {
      const minutos = (item.fecha - anterior.fecha) / 60000

      if (minutos >= MINUTOS_SIN_REPORTAR) {
        eventos.push(
          evento({
            tipo: "sin-reporte",
            etiqueta: "Sin reportar",
            fecha: anterior.fecha,
            duracionLabel: duracion(minutos),
            detalle: `El equipo dejo de reportar durante ${duracion(minutos)}.`,
            valor: Math.round(minutos),
          }),
        )
      }
    }

    if (!mideSatelites) return

    const satelites = numero(item.reporte?.gpsSatellites)

    if (satelites === null) return

    // Se emite en el CAMBIO de estado. Un equipo con mala senal durante
    // una hora es un evento, no doscientos.
    if (satelites < SATELITES_MINIMOS && !pocosSatelites) {
      pocosSatelites = true
      eventos.push(
        evento({
          tipo: "senal-baja",
          etiqueta: "Senal baja",
          fecha: item.fecha,
          detalle: `Bajo a ${satelites} satelites.`,
          valor: satelites,
        }),
      )
    }

    if (satelites >= SATELITES_MINIMOS && pocosSatelites) {
      pocosSatelites = false
      eventos.push(
        evento({
          tipo: "senal-recuperada",
          etiqueta: "Senal recuperada",
          fecha: item.fecha,
          detalle: `Volvio a ${satelites} satelites.`,
          valor: satelites,
        }),
      )
    }
  })

  return eventos
}

/**
 * Combustible: cargas y caidas bruscas.
 *
 * Un tanque baja de a poco mientras el vehiculo anda; lo que importa son
 * los saltos. Una subida es una carga. Una bajada rapida es lo que hay
 * que mirar: puede ser una fuga, un consumo anormal o un robo.
 */
export const SALTO_COMBUSTIBLE = 10
export const MINUTOS_CAIDA_BRUSCA = 15

export const eventosDeCombustible = (reportes = []) => {
  const items = ordenados(reportes)

  if (!reportaLaVariable(items, "fuelPercent")) return []

  const eventos = []

  items.forEach((item, indice) => {
    const anterior = items[indice - 1]

    if (!anterior) return

    const actual = numero(item.reporte?.fuelPercent)
    const previo = numero(anterior.reporte?.fuelPercent)

    if (actual === null || previo === null) return

    const delta = actual - previo
    const minutos = (item.fecha - anterior.fecha) / 60000

    if (delta >= SALTO_COMBUSTIBLE) {
      eventos.push(
        evento({
          tipo: "carga",
          etiqueta: "Carga de combustible",
          fecha: item.fecha,
          detalle: `Subio de ${previo}% a ${actual}%.`,
          valor: Math.round(delta),
          // El nivel que quedo, no el de la lectura previa: la columna
          // dice "combustible" y se lee junto al evento.
          extra: { combustible: `${actual}%` },
        }),
      )

      return
    }

    if (-delta >= SALTO_COMBUSTIBLE && minutos <= MINUTOS_CAIDA_BRUSCA) {
      eventos.push(
        evento({
          tipo: "caida",
          etiqueta: "Caida brusca",
          fecha: item.fecha,
          duracionLabel: duracion(minutos),
          detalle: `Bajo de ${previo}% a ${actual}% en ${duracion(minutos)}.`,
          valor: Math.round(-delta),
          extra: { combustible: `${actual}%` },
        }),
      )
    }
  })

  return eventos
}

/**
 * CAN: fallas y valores fuera de rango.
 *
 * Cada variable se evalua solo si el equipo la reporta. Un FMC130 que
 * manda 0 en temperatura de motor no esta diciendo que el motor esta a
 * cero grados: esta diciendo que no la mide.
 */
export const BATERIA_BAJA_V = 11.5
export const TEMPERATURA_ALTA_C = 105

export const eventosCan = (reportes = []) => {
  const items = ordenados(reportes)
  const eventos = []

  const mideFallas = reportaLaVariable(items, "canDtcCount")
  const mideBateria = reportaLaVariable(items, "canBatteryVoltage")
  const mideTemperatura = reportaLaVariable(items, "canEngineTemp")

  let bateriaBaja = false
  let temperaturaAlta = false
  let fallasPrevias = null

  items.forEach((item) => {
    if (mideFallas) {
      const fallas = numero(item.reporte?.canDtcCount)

      if (fallas !== null) {
        if (fallasPrevias !== null && fallas > fallasPrevias) {
          eventos.push(
            evento({
              tipo: "falla",
              etiqueta: "Codigo de falla",
              fecha: item.fecha,
              detalle: `El equipo reporta ${fallas} codigo(s) de falla activos.`,
              valor: fallas,
            }),
          )
        }

        fallasPrevias = fallas
      }
    }

    if (mideBateria) {
      const voltaje = numero(item.reporte?.canBatteryVoltage)
      const encendido = item.reporte?.ignition === true || item.reporte?.ignition === 1

      // Con el motor apagado el voltaje baja solo: no es una falla.
      if (voltaje !== null && encendido) {
        if (voltaje < BATERIA_BAJA_V && !bateriaBaja) {
          bateriaBaja = true
          eventos.push(
            evento({
              tipo: "bateria-baja",
              etiqueta: "Bateria baja",
              fecha: item.fecha,
              detalle: `${voltaje} V con el motor encendido.`,
              valor: voltaje,
            }),
          )
        }

        if (voltaje >= BATERIA_BAJA_V && bateriaBaja) bateriaBaja = false
      }
    }

    if (mideTemperatura) {
      const temperatura = numero(item.reporte?.canEngineTemp)

      if (temperatura !== null) {
        if (temperatura > TEMPERATURA_ALTA_C && !temperaturaAlta) {
          temperaturaAlta = true
          eventos.push(
            evento({
              tipo: "temperatura-alta",
              etiqueta: "Temperatura alta",
              fecha: item.fecha,
              detalle: `Motor a ${temperatura} grados.`,
              valor: temperatura,
            }),
          )
        }

        if (temperatura <= TEMPERATURA_ALTA_C && temperaturaAlta) temperaturaAlta = false
      }
    }
  })

  return eventos
}

/**
 * Encendido y apagado del motor.
 *
 * El reporte emitia una fila por cada posicion -- 6124 para un vehiculo
 * en una semana -- repitiendo el estado del contacto. Lo que interesa es
 * cuando se encendio, cuando se apago y cuanto estuvo asi.
 */
export const eventosDeEncendido = (reportes = []) => {
  const items = ordenados(reportes)
  const eventos = []

  const estado = (reporte) => {
    const valor = reporte?.ignition ?? reporte?.ignicion ?? reporte?.contacto

    if (valor === true || valor === 1 || valor === "1") return true
    if (valor === false || valor === 0 || valor === "0") return false

    return null
  }

  let anterior = null
  let desde = null

  items.forEach((item) => {
    const actual = estado(item.reporte)

    if (actual === null) return

    if (anterior === null) {
      anterior = actual
      desde = item.fecha

      return
    }

    if (actual === anterior) return

    const minutos = (item.fecha - desde) / 60000

    eventos.push(
      evento({
        tipo: actual ? "encendido" : "apagado",
        etiqueta: actual ? "Encendido" : "Apagado",
        fecha: item.fecha,
        duracionLabel: duracion(minutos),
        detalle: actual
          ? `Se encendio tras ${duracion(minutos)} apagado.`
          : `Se apago tras ${duracion(minutos)} encendido.`,
        valor: Math.round(minutos),
      }),
    )

    anterior = actual
    desde = item.fecha
  })

  return eventos
}

/**
 * Que variables necesita cada reporte de eventos, con el nombre que
 * entiende una persona.
 */
const VARIABLES_POR_REPORTE = {
  "gps-signal": [["gpsSatellites", "satelites"]],
  fuel: [["fuelPercent", "nivel de combustible"]],
  can: [
    ["canDtcCount", "codigos de falla"],
    ["canBatteryVoltage", "voltaje de bateria"],
    ["canEngineTemp", "temperatura de motor"],
  ],
  // La ignicion faltaba en esta tabla y es la que mas se nota: hasta que
  // se arreglo el diccionario de IO, NINGUN equipo la reportaba y el
  // reporte salia vacio con el texto generico de "no ocurrio nada".
  //
  // Va marcada como booleana porque se mide distinto: un equipo que
  // reporta ignicion y estuvo apagado todo el rango manda `false`, y
  // buscar "algun valor distinto de cero" lo daria por mudo.
  ignition: [["ignicion", "estado de ignicion", "booleano"]],
}

/**
 * Que variables NO reporta el equipo, de las que este reporte necesita.
 *
 * Un reporte vacio tiene dos causas muy distintas y la interfaz tiene que
 * poder separarlas: "no paso nada" -- que es una buena noticia -- y "el
 * equipo no mide esto", que explica por que nunca va a pasar nada. Sin la
 * distincion, alguien puede esperar meses a que aparezca una alerta de
 * temperatura que su equipo jamas va a mandar.
 */
/**
 * Lo mismo, pero equipo por equipo.
 *
 * Mirar todos los reportes juntos esconde el caso mas comun de una flota
 * mixta: si de cinco camiones uno reporta combustible, el reporte deja de
 * avisar y los otros cuatro aportan cero filas sin que nadie sepa por
 * que. La respuesta util no es "falta el dato", es "a estos tres les
 * falta".
 */
export const activosSinVariable = (reportTypeId, activos = [], obtenerReportes) => {
  const necesarias = VARIABLES_POR_REPORTE[String(reportTypeId || "")]

  if (!necesarias || typeof obtenerReportes !== "function") return []

  return necesarias
    .map(([campo, etiqueta, tipo]) => {
      const sinDato = activos.filter((activo) => {
        const items = ordenados(obtenerReportes(activo) || [])

        // Un equipo sin ningun punto en el rango es otro problema -- no
        // reporto nada -- y no se cuenta como que le falta la variable.
        if (!items.length) return false

        return tipo === "booleano"
          ? !informaElCampo(items, campo)
          : !reportaLaVariable(items, campo)
      })

      return { campo, etiqueta, activos: sinDato }
    })
    .filter((falta) => falta.activos.length)
}

export const variablesNoReportadas = (reportTypeId, reportes = []) => {
  const necesarias = VARIABLES_POR_REPORTE[String(reportTypeId || "")]

  if (!necesarias || !reportes.length) return []

  const items = ordenados(reportes)

  if (!items.length) return []

  return necesarias
    .filter(([campo]) => !reportaLaVariable(items, campo))
    .map(([, etiqueta]) => etiqueta)
}

/** Que constructor le toca a cada tipo de reporte. */
export const CONSTRUCTORES_DE_EVENTOS = {
  "gps-signal": eventosDeSenal,
  fuel: eventosDeCombustible,
  can: eventosCan,
  ignition: eventosDeEncendido,
}
