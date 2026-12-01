/**
 * Horas de motor y ralenti: trae, arma y genera EL archivo.
 *
 * Mismo camino unico que el kilometraje y los excesos: se genera una vez,
 * la pantalla muestra esos bytes y la descarga entrega los mismos.
 */

import { conEquipos, periodoConVehiculos } from "../../utils/reports/vehiculosDelInforme.js"
import { formatearEmision, partesEnChile } from "../../utils/formatoHora.js"
import {
  buildEngineHoursModel,
  buildEngineHoursObservations,
  etiquetaDeUmbral,
} from "../../utils/reports/engine/engineHoursModel.js"
import { etiquetaDePeriodo, nombreDeArchivo } from "./dailyKmReportService.js"
import { empresaActiva } from "./empresaActiva.js"

/* Los numeros del subtitulo con formato es-CL: "3.574,3" y no "3574.3".
 * El subtitulo lo lee un cliente, no un programador. */
const n1 = (valor) =>
  new Intl.NumberFormat("es-CL", {
    minimumFractionDigits: 1, maximumFractionDigits: 1,
  }).format(Number(valor) || 0)

export const VERSION_BASICO = "basico"
export const VERSION_PROFESIONAL = "profesional"

/*
 * Los umbrales que ofrece la pantalla, en SEGUNDOS.
 *
 * Es una comodidad, no una regla: la API acepta cualquier valor entre 0 y
 * 24 h, y el formulario deja escribir uno libre en minutos. Por eso la
 * lista no valida nada -- validar contra ella obligaria a tocar dos
 * lugares para agregar una opcion, y el valor libre quedaria afuera.
 */
export const UMBRALES = [
  { valor: 0, etiqueta: "Sin mínimo" },
  { valor: 30, etiqueta: "30 segundos" },
  { valor: 60, etiqueta: "1 minuto" },
  { valor: 180, etiqueta: "3 minutos" },
  { valor: 300, etiqueta: "5 minutos" },
  { valor: 600, etiqueta: "10 minutos" },
  { valor: 1200, etiqueta: "20 minutos" },
  { valor: 1800, etiqueta: "30 minutos" },
  { valor: 3600, etiqueta: "1 hora" },
]

export const UMBRAL_MAX_S = 24 * 3600

/**
 * El dia de Chile, no el del navegador ni el del contenedor.
 *
 * El corte de los dias es en Chile, asi que "hoy" tiene que resolverse
 * ahi: con la zona del navegador, alguien en Madrid veria el aviso del
 * dia en curso un dia antes de que corresponda.
 */
export const hoyEnChile = (ahora = new Date()) => {
  const p = partesEnChile(ahora)
  return p ? `${p.year}-${p.month}-${p.day}` : ""
}

/**
 * El ultimo dia que este informe puede contestar: AYER.
 *
 * `resumen_diario` y `ralenti_episodios` se escriben de noche, asi que el
 * dia en curso no tiene episodios y el umbral no se le podria aplicar.
 * La pantalla usa esto como tope del selector de fechas.
 */
export const ultimoDiaDisponible = (ahora = new Date()) => {
  const hoy = hoyEnChile(ahora)
  if (!hoy) return ""
  const [a, m, d] = hoy.split("-").map(Number)
  // Mediodia UTC y no medianoche: restar un dia desde las 00:00 puede
  // caer en el dia anterior por el cambio de hora.
  const ayer = new Date(Date.UTC(a, m - 1, d, 12))
  ayer.setUTCDate(ayer.getUTCDate() - 1)
  return ayer.toISOString().slice(0, 10)
}

const soloFecha = (v) => {
  if (!v) return ""
  if (v instanceof Date) {
    const p = (n) => String(n).padStart(2, "0")
    return `${v.getFullYear()}-${p(v.getMonth() + 1)}-${p(v.getDate())}`
  }
  return String(v).slice(0, 10)
}

export const traerHorasMotor = async ({ desde, hasta, umbral = 0, precio = null, empresa, equipos = [] } = {}) => {
  const d1 = soloFecha(desde)
  const d2 = soloFecha(hasta)
  if (!d1 || !d2) throw new Error("El informe necesita un período con inicio y fin")

  const query = new URLSearchParams({ desde: d1, hasta: d2, umbral: String(umbral) })
  // Vacio = sin costo, solo litros. No se manda un cero: cero no es
  // "sin precio", es un precio.
  if (precio) query.set("precio", String(precio))
  const id = empresa || empresaActiva()
  if (id) query.set("empresa", id)
  conEquipos(query, equipos)

  /*
   * Import DINAMICO: `apiAuthAdapter` arrastra Vue, y el generador de
   * informes programados importa este modulo en Node, donde Vue no esta
   * instalado. El generador trae los datos por `/internal/` y nunca llama
   * a esta funcion, pero igual tiene que poder cargar el modulo.
   */
  const { pedirAutenticado } = await import("../auth/apiAuthAdapter.js")

  return pedirAutenticado(`/api/informes/horas-motor?${query}`)
}

/**
 * Los consumos por tipo y el ultimo precio que uso la empresa.
 *
 * Lo pide el formulario ANTES de generar, para precargar el campo de
 * precio. Si el campo arrancara vacio, el costo se perderia por olvido y
 * no por decision.
 */
export const traerCombustible = async (empresa) => {
  const query = new URLSearchParams()
  const id = empresa || empresaActiva()
  if (id) query.set("empresa", id)

  const { pedirAutenticado } = await import("../auth/apiAuthAdapter.js")
  return pedirAutenticado(`/api/combustible?${query}`)
}

export const buildEngineHoursReport = async ({
  desde, hasta, umbral = 0, precio = null, empresa, equipos = [],
  grupo = "",
  clientLabel = "", version = VERSION_PROFESIONAL,
  respuesta = null, ahora = new Date(),
} = {}) => {
  const d = respuesta || (await traerHorasMotor({ desde, hasta, umbral, precio, empresa, equipos }))

  /*
   * El periodo anterior se resume con el MISMO modelo, no con una cuenta
   * aparte: si fueran dos calculos distintos, la comparacion restaria
   * numeros que no significan lo mismo --y las exclusiones por "no mide
   * motor", ignicion pegada y dias sin motor no se aplicarian igual en
   * los dos lados.
   */
  const anterior = d.anterior?.dias?.length
    ? buildEngineHoursModel({
        dias: d.anterior.dias,
        desde: d.anterior.desde,
        hasta: d.anterior.hasta,
        umbral: d.parametros?.umbral ?? umbral,
      }).totals
    : null

  const model = buildEngineHoursModel({
    dias: d.dias || [],
    desde: d.desde || desde,
    hasta: d.hasta || hasta,
    umbral: d.parametros?.umbral ?? umbral,
    anterior,
    combustible: d.combustible || {},
    precio: d.precio || null,
    // Los umbrales de la empresa; sin ellos, los de fabrica del modelo.
    fallaRalentiPct: d.umbrales?.fallaRalentiPct,
    fallaMarchaMin: d.umbrales?.fallaMarchaMin,
  })

  const t = model.totals

  /*
   * Si lo pedido llega a hoy, el informe LO DICE. No alcanza con topar el
   * selector: una programacion de "mes en curso" pide hasta hoy
   * (`rangoDelReporte`), y ese camino no pasa por ningun selector.
   */
  const pedidoHasta = soloFecha(d.hasta || hasta)
  const incluyeDiaEnCurso = Boolean(pedidoHasta) && pedidoHasta >= hoyEnChile(ahora)

  return {
    version,
    incluyeDiaEnCurso,
    ultimoDiaConDatos: ultimoDiaDisponible(ahora),
    title: "Horas de motor y ralentí",
    periodLabel: periodoConVehiculos(etiquetaDePeriodo(d.desde || desde, d.hasta || hasta), d.vehiculosDelInforme),
    clientLabel,
    issuedAtLabel: formatearEmision(ahora),
    // Como instante y no solo como texto: el libro de Excel lo escribe en
    // sus metadatos, y con `new Date()` ahi adentro el mismo informe
    // generado dos veces daria archivos distintos.
    issuedAt: ahora,
    /*
     * LOS FILTROS APLICADOS, en el encabezado. Un informe que se entrega
     * tiene que poder explicarse solo: sin esto, dos informes del mismo
     * periodo con umbrales distintos se ven iguales y dicen cosas
     * distintas.
     */
    subtitle:
      `${t.assets} ${t.assets === 1 ? "vehículo" : "vehículos"} · ` +
      `${n1(t.horasMotor)} h de motor · ${n1(t.pctRalenti ?? 0)}% en ralentí · ` +
      `ralentí ${etiquetaDeUmbral(model.umbral)}` +
      (grupo ? ` · grupo: ${grupo}` : ""),
    filename: nombreDeArchivo(
      "horas_motor_ralenti", d.desde || desde, d.hasta || hasta, version,
    ),
    model,
    observations: [
      ...(incluyeDiaEnCurso
        ? [
            "El día de hoy no está incluido: el cálculo del ralentí se hace " +
              `durante la noche, así que el informe llega hasta el ${ultimoDiaDisponible(ahora)}.`,
          ]
        : []),
      ...buildEngineHoursObservations(model),
    ],
  }
}
