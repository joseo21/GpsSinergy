/*
 * CONDUCTORES (paquete 8, 12-11-2026): lo que la pantalla decide sola,
 * puro para poder probarlo.
 *
 * El ESTADO de la licencia (vigente, por vencer, vencida) lo calcula la
 * API contra la fecha de Chile; aca solo se pone en palabras. Y la
 * validacion es la del servidor dicha ANTES de mandar: la API es la que
 * rechaza, la pantalla avisa para que no haga falta.
 *
 * LA LICENCIA NO SE EDITA, SE RENUEVA: el borrador de los datos de la
 * persona no tiene ningun campo de la licencia, y el de la renovacion no
 * tiene ninguno de la persona. Son dos formularios porque son dos actos.
 */
import { formatearRut, rutValido } from "../companies/rut.js"

export const CLASES = [
  { clave: "A1", nota: "Taxis" },
  { clave: "A2", nota: "Taxis, ambulancias y transporte de hasta 17 pasajeros" },
  { clave: "A3", nota: "Buses y transporte de pasajeros" },
  { clave: "A4", nota: "Carga simple de más de 3.500 kg" },
  { clave: "A5", nota: "Carga articulada de más de 3.500 kg" },
  { clave: "B", nota: "Vehículos particulares" },
  { clave: "C", nota: "Motos" },
  { clave: "D", nota: "Maquinaria automotriz" },
  { clave: "E", nota: "Tracción animal" },
  { clave: "F", nota: "Vehículos de las Fuerzas Armadas y de Orden" },
]
const ORDEN = CLASES.map((c) => c.clave)

// La paleta es la de `.driver-state` del diseño de Sebastián (13-11-2026):
// `.valid`, `.soon` y `.expired`, fondo claro y un punto del color.
export const ESTADOS = {
  vigente: { rotulo: "Vigente", clase: "bg-[#e9f8f1] text-[#126047]" },
  "por-vencer": { rotulo: "Por vencer", clase: "bg-[#fff3df] text-[#9a4a00]" },
  vencida: { rotulo: "Vencida", clase: "bg-[#fff0f0] text-[#b91c1c]" },
  "sin-licencia": { rotulo: "Sin licencia", clase: "bg-slate-100 text-slate-700" },
  baja: { rotulo: "Dado de baja", clase: "bg-[#eef2f7] text-slate-500" },
}

/** El estado que se MUESTRA: un dado de baja no tiene licencia que vigilar. */
export const estadoVisible = (c) => (c?.activo === false ? "baja" : c?.estado || "sin-licencia")

/** «vence en 12 días», «venció hace 3 días», «vence hoy». */
export const plazoEnPalabras = (dias) => {
  if (dias === null || dias === undefined) return ""
  if (dias === 0) return "vence hoy"
  const n = Math.abs(dias)
  const unidad = n === 1 ? "día" : "días"
  return dias > 0 ? `vence en ${n} ${unidad}` : `venció hace ${n} ${unidad}`
}

export const ordenarClases = (clases = []) => ORDEN.filter((c) => clases.includes(c))

const texto = (v) => String(v ?? "").trim()
const correoValido = (v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)

// ── el alta y los datos de la persona ──────────────────────────────────

export const borradorVacio = () => ({
  rut: "",
  nombre: "",
  telefono: "",
  email: "",
  notas: "",
  clases: [],
  vence: "",
  otorgada: "",
  numero: "",
  municipalidad: "",
})

/** Para EDITAR: solo los datos de la persona. */
export const borradorDe = (c = {}) => ({
  nombre: c.nombre || "",
  telefono: c.telefono || "",
  email: c.email || "",
  notas: c.notas || "",
})

const erroresDeLicencia = (b) => {
  const e = {}
  if (!b.clases?.length) e.clases = "Elegí al menos una clase"
  if (!b.vence) e.vence = "Falta el vencimiento"
  if (b.otorgada && b.vence && b.otorgada > b.vence) e.otorgada = "No puede ser posterior al vencimiento"
  return e
}

/** Los errores, por campo. `alta` valida ademas el RUT y la licencia. */
export const erroresDeBorrador = (b, { alta = false } = {}) => {
  const e = {}
  if (!texto(b.nombre)) e.nombre = "Falta el nombre"
  if (!correoValido(texto(b.email))) e.email = "El correo no tiene forma de correo"
  if (alta) {
    if (!texto(b.rut)) e.rut = "Falta el RUT"
    else if (!rutValido(b.rut)) e.rut = "El RUT no es válido: revisá el dígito verificador"
    Object.assign(e, erroresDeLicencia(b))
  }
  return e
}

export const cuerpoDeAlta = (b, companyId) => ({
  companyId,
  rut: formatearRut(b.rut),
  nombre: texto(b.nombre),
  telefono: texto(b.telefono) || null,
  email: texto(b.email) || null,
  notas: texto(b.notas) || null,
  licencia: {
    clases: ordenarClases(b.clases),
    vence: b.vence,
    otorgada: b.otorgada || null,
    numero: texto(b.numero) || null,
    municipalidad: texto(b.municipalidad) || null,
  },
})

/** Solo lo que cambio, para el PATCH. Vacio = nada que guardar. */
export const cambiosDeDatos = (b, original = {}) => {
  const cambios = {}
  for (const campo of ["nombre", "telefono", "email", "notas"]) {
    if (texto(b[campo]) !== texto(original[campo])) cambios[campo] = texto(b[campo]) || null
  }
  return cambios
}

// ── la renovacion ──────────────────────────────────────────────────────

/** Arranca con las clases de la licencia actual: casi siempre se renuevan las mismas. */
export const borradorDeRenovacion = (c = {}) => ({
  clases: [...(c.licencia?.clases || [])],
  vence: "",
  otorgada: "",
  numero: c.licencia?.numero || "",
  municipalidad: c.licencia?.municipalidad || "",
})

export const erroresDeRenovacion = (b, venceActual = null) => {
  const e = erroresDeLicencia(b)
  if (!e.vence && venceActual && b.vence <= venceActual) {
    e.vence = "Tiene que vencer después de la licencia actual"
  }
  return e
}

export const cuerpoDeRenovacion = (b) => ({
  clases: ordenarClases(b.clases),
  vence: b.vence,
  otorgada: b.otorgada || null,
  numero: texto(b.numero) || null,
  municipalidad: texto(b.municipalidad) || null,
})

// ── la lista ───────────────────────────────────────────────────────────

/**
 * EL FILTRO UNICO «VENCIMIENTO» del diseño de Sebastián (commit 8257b44,
 * 13-11-2026): los estados y los plazos en una sola lista. «Proximos 7 y
 * 30 dias» son de calendario DESDE MAÑANA: no incluyen las vencidas ni
 * las que vencen hoy, igual que los suyos. «Dados de baja» es nuestro: un
 * conductor dado de baja no tiene licencia que vigilar.
 *
 * Los dias salen de `diasParaVencer`, que calcula el SERVIDOR contra la
 * fecha de Chile, y «por vencer» del plazo de la plataforma.
 */
export const FILTROS_DE_VENCIMIENTO = [
  { clave: "", rotulo: "Todas las licencias" },
  { clave: "atencion", rotulo: "Requieren atención" },
  { clave: "por-vencer", rotulo: "Por vencer" },
  { clave: "vencida", rotulo: "Vencidas" },
  { clave: "hoy", rotulo: "Vencen hoy" },
  { clave: "prox7", rotulo: "Vencen en los próximos 7 días" },
  { clave: "prox30", rotulo: "Vencen en los próximos 30 días" },
  { clave: "vigente", rotulo: "Vigentes" },
  { clave: "sin-licencia", rotulo: "Sin licencia" },
  { clave: "baja", rotulo: "Dados de baja" },
]

export const cumpleVencimiento = (c, clave = "") => {
  const visible = estadoVisible(c)
  if (clave === "baja") return visible === "baja"
  if (visible === "baja") return false
  const dias = c?.diasParaVencer
  const conDias = c?.licencia && dias !== null && dias !== undefined
  if (!clave) return true
  if (clave === "atencion") return visible === "vencida" || visible === "por-vencer"
  if (clave === "hoy") return conDias && dias === 0
  if (clave === "prox7" || clave === "prox30") return conDias && dias >= 1 && dias <= (clave === "prox7" ? 7 : 30)
  return visible === clave
}

/** La cuenta de CADA opcion del filtro, sobre lo que se le pasa (lo buscado). */
export const contarPorVencimiento = (lista = []) =>
  Object.fromEntries(FILTROS_DE_VENCIMIENTO.map(({ clave }) => [clave, lista.filter((c) => cumpleVencimiento(c, clave)).length]))

/**
 * LA ULTIMA RENOVACION, de la licencia vigente: solo si nacio de una
 * renovacion --la del alta no es una renovacion--. La fecha es la que se
 * otorgo, y si no se cargo, el dia en que se registro.
 */
export const ultimaRenovacion = (c) => {
  const l = c?.licencia
  if (!l || l.motivo !== "renovacion") return null
  return l.otorgada || (l.creadaEn ? String(l.creadaEn).slice(0, 10) : null)
}

/**
 * EL HISTORIAL COMO SUS RENOVACIONES: una fila por cada licencia que nacio
 * de una renovacion, la mas reciente primero, con la licencia que
 * reemplazo. Sale de la licencia vigente y de las anteriores, ordenadas
 * por cuando se registraron; no se inventa ninguna.
 */
export const renovacionesDe = (c) => {
  const todas = [c?.licencia, ...(c?.historial || [])]
    .filter(Boolean)
    .sort((a, b) => String(a.creadaEn || "").localeCompare(String(b.creadaEn || "")))
  return todas
    .map((l, i) => (l.motivo === "renovacion" ? { licencia: l, anterior: todas[i - 1] || null } : null))
    .filter(Boolean)
    .reverse()
}

/** La clave de estado del diseño (`.driver-state.expired` y compania). */
export const claveDeDiseno = (estado) =>
  ({ vencida: "expired", "por-vencer": "soon", vigente: "valid" })[estado] || "unknown"

/**
 * Los filtros. `estado` es una clave de FILTROS_DE_VENCIMIENTO; «baja» muestra solo los dados
 * de baja, y sin ese filtro los dados de baja no se muestran: la lista de
 * todos los dias es la de quien maneja.
 */
export const filtrarConductores = (lista = [], { busqueda = "", estado = "", clase = "" } = {}) => {
  const q = texto(busqueda).toLowerCase()
  const qRut = q.replace(/[^0-9k]/g, "")
  return lista.filter((c) => {
    if (!cumpleVencimiento(c, estado)) return false
    if (clase && !(c.licencia?.clases || []).includes(clase)) return false
    if (!q) return true
    if (texto(c.nombre).toLowerCase().includes(q)) return true
    if (qRut && texto(c.rut).toLowerCase().replace(/[^0-9k]/g, "").includes(qRut)) return true
    return [c.telefono, c.email].some((v) => texto(v).toLowerCase().includes(q))
  })
}

/** Primero lo que pide atencion: vencida, por vencer (la mas proxima primero), y despues por nombre. */
const PESO = { vencida: 0, "por-vencer": 1, "sin-licencia": 2, vigente: 3, baja: 4 }
export const ordenarPorAtencion = (lista = []) =>
  [...lista].sort(
    (a, b) =>
      PESO[estadoVisible(a)] - PESO[estadoVisible(b)] ||
      (a.diasParaVencer ?? Infinity) - (b.diasParaVencer ?? Infinity) ||
      texto(a.nombre).localeCompare(texto(b.nombre), "es"),
  )

export const contarPorEstado = (lista = []) => {
  const cuenta = { vigente: 0, "por-vencer": 0, vencida: 0, "sin-licencia": 0, baja: 0 }
  lista.forEach((c) => {
    cuenta[estadoVisible(c)] += 1
  })
  return cuenta
}
