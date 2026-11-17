import { partesEnChile } from "../formatoHora.js"

/**
 * LAS REGLAS DE LA LISTA DE EQUIPOS SIN REPORTE (paquete 7, 11-11-2026).
 *
 * Puras, para poder probarlas sin pantalla: cuanto tiempo lleva callado,
 * en que orden van y que pagina se ve. La CLASE de cada equipo --corte de
 * alimentacion, requiere revision, sin conexion, nunca reporto-- la decide
 * el servidor (`_clasificar_offline`); aca no se vuelve a decidir.
 */

const DIA_S = 86400

/**
 * «Sin reportar desde hace». En DIAS DE 24 HORAS y con `>=`, como el
 * diseño: «3 días o más» incluye al que lleva justo 72 h.
 *
 * El que NUNCA reporto no tiene desde cuando --no hay ultimo paquete--
 * asi que no cumple ningun plazo; se lo encuentra por su ESTADO, que ya
 * se llama asi. Darle una antiguedad (la del alta, por ejemplo) seria
 * inventarle un silencio, y un plazo «sin fecha» al lado del estado
 * «Nunca reportó» serian dos controles que hacen lo mismo.
 */
export const PLAZOS = [
  { clave: "", rotulo: "Cualquier tiempo" },
  { clave: "1", rotulo: "1 día o más", dias: 1 },
  { clave: "3", rotulo: "3 días o más", dias: 3 },
  { clave: "7", rotulo: "7 días o más", dias: 7 },
  { clave: "15", rotulo: "15 días o más", dias: 15 },
]

const sinFecha = (e) => e?.segundosMudo === null || e?.segundosMudo === undefined

export const cumplePlazo = (equipo, clave) => {
  if (!clave) return true

  const plazo = PLAZOS.find((p) => p.clave === clave)
  if (!plazo || sinFecha(equipo)) return false

  return Number(equipo.segundosMudo) >= plazo.dias * DIA_S
}

/**
 * Los ordenes de la tabla. «prioridad» es el del servidor --primero lo
 * mas grave y, dentro de eso, el que mas tiempo lleva callado-- y es el
 * de entrada: un corte de alimentacion va arriba aunque lleve menos
 * tiempo, porque es la senal mas fuerte de que alguien lo desconecto.
 */
export const ORDENES = {
  prioridad: (e) => [-(e.gravedad ?? 0), -(e.segundosMudo ?? -1)],
  equipo: (e) => [String(e.nombre || "")],
  silencio: (e) => [e.segundosMudo],
  ultimo: (e) => [e.ultimoReporte ? Date.parse(e.ultimoReporte) : null],
}

const colador = new Intl.Collator("es", { numeric: true, sensitivity: "base" })

const comparar = (a, b) => {
  if (typeof a === "string" || typeof b === "string") return colador.compare(String(a), String(b))
  return a - b
}

/**
 * Ordena SIN mutar. Lo que no tiene dato --el que nunca reporto no tiene
 * silencio ni ultimo reporte-- va AL FINAL en los dos sentidos: dar
 * vuelta el orden no lo convierte en el mas callado de la flota.
 */
export const ordenar = (equipos = [], clave = "prioridad", sentido = "asc") => {
  const llave = ORDENES[clave] || ORDENES.prioridad
  const signo = sentido === "desc" ? -1 : 1

  return [...equipos].sort((x, y) => {
    const a = llave(x)
    const b = llave(y)
    for (let i = 0; i < a.length; i += 1) {
      const vaciaA = a[i] === null || a[i] === undefined
      const vaciaB = b[i] === null || b[i] === undefined
      if (vaciaA || vaciaB) {
        if (vaciaA && vaciaB) continue
        return vaciaA ? 1 : -1
      }
      const r = comparar(a[i], b[i])
      if (r) return r * signo
    }
    return colador.compare(String(x.nombre || ""), String(y.nombre || ""))
  })
}

// Las de su diseño: arranca en 5 (`useUnreportedPagination`, 17-11-2026).
export const POR_PAGINA = [5, 10, 20, 50]

export const pagina = (lista = [], numero = 1, tamano = POR_PAGINA[0]) => {
  const paginas = Math.max(1, Math.ceil(lista.length / tamano))
  const actual = Math.min(Math.max(1, numero), paginas)
  const desde = (actual - 1) * tamano

  return {
    filas: lista.slice(desde, desde + tamano),
    actual,
    paginas,
    desde: lista.length ? desde + 1 : 0,
    hasta: Math.min(lista.length, desde + tamano),
  }
}

/**
 * EL HISTORIAL, AGRUPADO POR EQUIPO. El servidor manda un silencio por
 * fila (`/api/offline/historial`, que sale de `sin_reportar.huecos()`);
 * aca se juntan los de cada equipo para la tabla.
 *
 * Primero el que VOLVIO A REPORTAR mas recientemente, como en el diseño:
 * lo que paso hoy se mira antes que lo de hace un mes. Los silencios de
 * cada equipo van del mas nuevo al mas viejo.
 */
export const agruparHistorial = (episodios = []) => {
  const porEquipo = new Map()

  for (const e of episodios) {
    let g = porEquipo.get(e.id)
    if (!g) {
      g = { id: e.id, dbId: e.dbId, nombre: e.nombre, patente: e.patente, imei: e.imei, episodios: [] }
      porEquipo.set(e.id, g)
    }
    g.episodios.push(e)
  }

  return [...porEquipo.values()]
    .map((g) => {
      const episodios = [...g.episodios].sort((a, b) => Date.parse(b.fin) - Date.parse(a.fin))
      return {
        ...g,
        episodios,
        cuantas: episodios.length,
        totalS: episodios.reduce((s, e) => s + (Number(e.duracionS) || 0), 0),
        masLargaS: Math.max(...episodios.map((e) => Number(e.duracionS) || 0)),
        ultimaVuelta: episodios[0]?.fin ?? null,
      }
    })
    .sort((a, b) => Date.parse(b.ultimaVuelta) - Date.parse(a.ultimaVuelta)
      || colador.compare(String(a.nombre || ""), String(b.nombre || "")))
}

/**
 * Los periodos del historial. 90 es el tope: mas atras esta archivado. «Elegir
 * fechas» pide los 90 y recorta en la pantalla, como su «Fecha de
 * desconexion» (17-11-2026).
 */
export const PERIODOS_HISTORIAL = [
  { clave: "7", dias: 7, rotulo: "Últimos 7 días" },
  { clave: "30", dias: 30, rotulo: "Últimos 30 días" },
  { clave: "90", dias: 90, rotulo: "Últimos 90 días" },
  { clave: "fechas", dias: 90, rotulo: "Elegir fechas" },
]

/** Su «Duracion de la desconexion»: MAS de N dias. */
export const DURACIONES_HISTORIAL = [
  { dias: 0, rotulo: "Cualquier duración" },
  { dias: 1, rotulo: "Más de 1 día" },
  { dias: 3, rotulo: "Más de 3 días" },
  { dias: 7, rotulo: "Más de 7 días" },
  { dias: 15, rotulo: "Más de 15 días" },
]

const diaEnChile = (iso) => {
  const p = partesEnChile(iso)
  return p ? `${p.year}-${p.month}-${p.day}` : ""
}

/**
 * EL HISTORIAL FILTRADO, agrupado. Una desconexion entra si EMPEZO entre
 * `desde` y `hasta` (dias de Chile, los dos incluidos) y duro MAS de
 * `minDias`. Cada equipo lleva ademas `enTotal`, cuantas tuvo en todo el
 * periodo pedido: es su «3 de 8 en total», que dice que el filtro dejo
 * cosas afuera. Un equipo sin ninguna que pase no aparece.
 */
export const filtrarHistorial = (episodios = [], { desde = "", hasta = "", minDias = 0 } = {}) => {
  const totales = new Map(agruparHistorial(episodios).map((g) => [g.id, g.cuantas]))
  const pasan = episodios.filter((e) => {
    const dia = diaEnChile(e.inicio)
    if (desde && dia < desde) return false
    if (hasta && dia > hasta) return false
    return !minDias || Number(e.duracionS) > minDias * 86400
  })
  return agruparHistorial(pasan).map((g) => ({ ...g, enTotal: totales.get(g.id) ?? g.cuantas }))
}
