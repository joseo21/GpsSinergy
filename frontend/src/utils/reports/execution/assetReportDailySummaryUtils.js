import { haversineDistanceMeters } from "../../activos/routeComparisonUtils.js"

/**
 * Resumen diario de un activo: una fila por vehiculo y por dia.
 *
 * El reporte de kilometraje emitia una fila por cada posicion recibida
 * -- 1680 filas para un vehiculo en una semana -- y la columna
 * `odometro` mostraba el odometro ABSOLUTO del equipo, no los kilometros
 * del periodo. Un reporte que se llama "Kilometraje por activo" tiene
 * que decir cuanto recorrio, no repetir la lectura del cuentakilometros.
 *
 * Se resume por dia y no por periodo completo porque un reporte mensual
 * de una sola fila no dice nada: asi se ve la evolucion y ademas se puede
 * sumar.
 */

// `Number(null)` es 0, que pasa por finito. Sin descartar null antes, un
// odometro ausente se mostraria como "0,0 km", que es un dato inventado.
const esNumero = (valor) => {
  return valor !== null && valor !== undefined && valor !== "" && Number.isFinite(Number(valor))
}

const encendido = (reporte) => {
  const valor = reporte?.ignition ?? reporte?.ignicion ?? reporte?.contacto

  return valor === true || valor === 1 || valor === "1"
}

const punto = (reporte) => {
  const lat = Number(reporte?.lat ?? reporte?.latitude)
  const lng = Number(reporte?.lng ?? reporte?.longitude)

  return esNumero(lat) && esNumero(lng) ? { lat, lng } : null
}

const marcaDeTiempo = (reporte) => {
  const valor = reporte?.timestamp || reporte?.reportedAt || reporte?.lastReport

  const fecha = new Date(valor || "")

  return Number.isNaN(fecha.getTime()) ? null : fecha
}

/** "YYYY-MM-DD" en hora local: el dia lo define quien lee el reporte. */
export const diaDe = (fecha) => {
  return [
    fecha.getFullYear(),
    String(fecha.getMonth() + 1).padStart(2, "0"),
    String(fecha.getDate()).padStart(2, "0"),
  ].join("-")
}

const numero = (valor, decimales = 1) => {
  return Number(valor).toLocaleString("es-CL", {
    minimumFractionDigits: decimales,
    maximumFractionDigits: decimales,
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

/**
 * Distancia recorrida y actividad de un activo, dia por dia.
 *
 * La distancia se mide sumando los saltos entre posiciones consecutivas y
 * no restando odometros: el odometro del equipo se resetea, llega con
 * huecos y a veces no viene. Sumar posiciones da un numero que siempre
 * existe y que se puede explicar mirando el mapa.
 *
 * Se descartan los saltos absurdos -- mas de 5 km entre dos reportes
 * seguidos con menos de 5 minutos de diferencia -- porque un rebote de
 * GPS sumaria decenas de kilometros que el vehiculo no hizo.
 */
export const resumirPorDia = ({ reportes = [], desde = "", hasta = "" } = {}) => {
  const validos = reportes
    .map((reporte) => ({ reporte, fecha: marcaDeTiempo(reporte), punto: punto(reporte) }))
    .filter((item) => item.fecha)
    .sort((a, b) => a.fecha - b.fecha)

  const dias = new Map()

  const dia = (clave) => {
    if (!dias.has(clave)) {
      dias.set(clave, {
        dia: clave,
        metros: 0,
        reportes: 0,
        velocidadMaxima: 0,
        minutosEnMovimiento: 0,
        primerReporte: null,
        ultimoReporte: null,
        minutosMotorEncendido: 0,
        // El reporte crudo del ultimo punto del dia. Lo necesita quien
        // arma la fila para que cada dia tenga su propia identidad.
        ultimoReporteCrudo: null,
      })
    }

    return dias.get(clave)
  }

  let anterior = null

  validos.forEach((item) => {
    const clave = diaDe(item.fecha)

    if (desde && clave < desde) return
    if (hasta && clave > hasta) return

    const resumen = dia(clave)

    resumen.reportes += 1
    resumen.ultimoReporte = item.fecha
    resumen.ultimoReporteCrudo = item.reporte
    if (!resumen.primerReporte) resumen.primerReporte = item.fecha

    const velocidad = Number(item.reporte?.speed ?? item.reporte?.velocidad_kmh ?? 0)

    if (esNumero(velocidad)) {
      resumen.velocidadMaxima = Math.max(resumen.velocidadMaxima, velocidad)
    }

    if (anterior?.punto && item.punto && diaDe(anterior.fecha) === clave) {
      const metros = haversineDistanceMeters(anterior.punto, item.punto)
      const minutos = (item.fecha - anterior.fecha) / 60000

      // Un rebote de GPS puede "mover" el vehiculo kilometros en
      // segundos. Sumarlo inventaria recorrido.
      const creible = metros < 5000 || minutos > 5

      if (creible) {
        resumen.metros += metros
        if (velocidad > 3) resumen.minutosEnMovimiento += minutos
      }

      // Horas motor: el tiempo con el contacto puesto, se mueva o no.
      // Un camion en ralenti gasta motor sin recorrer un metro.
      if (encendido(anterior.reporte)) resumen.minutosMotorEncendido += minutos
    }

    anterior = item
  })

  return Array.from(dias.values()).sort((a, b) => a.dia.localeCompare(b.dia))
}

/**
 * Convierte el resumen en los valores que muestran las columnas.
 *
 * `odometro` pasa a ser lo recorrido en el dia y no el odometro absoluto:
 * es lo que la columna promete en un reporte de kilometraje. El valor
 * absoluto sigue disponible como `odometroFinal` para quien lo necesite.
 */
export const valoresDelDia = (resumen, ultimoOdometro = null) => {
  const km = resumen.metros / 1000

  return {
    fecha: resumen.dia,
    dateLabel: resumen.dia,
    kilometros: km,
    odometro: `${numero(km)} km`,
    distanciaLabel: `${numero(km)} km`,
    velocidadMaxima: Math.round(resumen.velocidadMaxima),
    velocidad: `${Math.round(resumen.velocidadMaxima)} km/h`,
    tiempoEnMovimiento: duracion(resumen.minutosEnMovimiento),
    duracion: duracion(resumen.minutosEnMovimiento),
    horometro: duracion(resumen.minutosMotorEncendido),
    horasMotor: resumen.minutosMotorEncendido / 60,
    reportes: resumen.reportes,
    ultimoDato: resumen.ultimoReporte ? resumen.ultimoReporte.toISOString() : "-",
    odometroFinal: esNumero(ultimoOdometro) ? `${numero(Number(ultimoOdometro))} km` : "-",
  }
}
