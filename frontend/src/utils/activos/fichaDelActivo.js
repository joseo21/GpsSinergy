/*
 * LAS REGLAS DEL FORMULARIO DEL ACTIVO (29-12-2026, tanda 10, decisiones de
 * José): un solo «Nombre», la patente (única por empresa cuando está escrita,
 * migración 0075), el aviso de nombre repetido (no bloquea) y a qué paso saltar
 * cuando falta algo al apretar «Guardar».
 */
import { formatearDia } from "../formatoHora.js"

const sinTildes = (t) => String(t ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "")
const clave = (t) => sinTildes(t).replace(/\s+/g, " ").trim().toLowerCase()

/** Como la guarda la API: sin espacios de mas y en mayusculas; vacia = "". */
export const normalizarPatente = (valor) => String(valor ?? "").replace(/\s+/g, " ").trim().toUpperCase()

const nombreDe = (a) => [a?.vehiculo, a?.nombrePantalla, a?.name].map((v) => String(v ?? "").trim()).find((v) => v && v !== "-") || ""

/**
 * Los avisos del formulario contra la flota de la MISMA empresa:
 *   nombreRepetido   el nombre de otro activo que se llama igual (solo aviso)
 *   patenteRepetida  el nombre del activo que ya tiene esa patente (la API la rechaza)
 */
export const avisosDeFicha = ({ nombre, patente, id = null, empresa = "", activos = [] }) => {
  const otros = (activos || []).filter((a) => String(a.id) !== String(id ?? "") && (!empresa || !a.companyId || a.companyId === empresa))
  const n = clave(nombre)
  const p = normalizarPatente(patente)
  const conNombre = n ? otros.find((a) => clave(nombreDe(a)) === n) : null
  const conPatente = p ? otros.find((a) => normalizarPatente(a.patente || a.patent) === p) : null
  return {
    nombreRepetido: conNombre ? nombreDe(conNombre) : "",
    patenteRepetida: conPatente ? nombreDe(conPatente) || "otro activo" : "",
  }
}

/** Lo primero que falta para guardar, con el paso donde esta: o null. */
export const primerFaltante = (form = {}, { pideModelo = false, pasoAlta = null } = {}) => {
  if (!String(form.displayName ?? "").trim()) return { campo: "displayName", paso: 0, mensaje: "Falta el nombre del activo." }
  if (pideModelo && !String(form.trackerModel ?? "").trim()) return { campo: "trackerModel", paso: 2, mensaje: "Falta elegir el modelo del GPS." }
  if (!String(form.imei ?? "").trim()) return { campo: "imei", paso: 2, mensaje: "Falta el IMEI del dispositivo." }
  // Sin CAN, el odometro al instalar es obligatorio (tanda 10, 29-12-2026).
  if (pasoAlta !== null && form.tieneCan === false && (form.odometroInicial === "" || form.odometroInicial == null))
    return { campo: "odometroInicial", paso: pasoAlta, mensaje: "Falta el odómetro al instalar: sin CAN es obligatorio." }
  return null
}

/** La fecha de alta para mostrar (solo lectura): dd-mm-aaaa, o «—». */
export const fechaDeAlta = (valor) => {
  const t = String(valor ?? "").slice(0, 10)
  return /^\d{4}-\d{2}-\d{2}$/.test(t) ? formatearDia(t) : "—"
}

/*
 * EL AVISO DE CAN (tanda 10, 29-12-2026): el equipo dice otra cosa que la
 * ficha. Se avisa con un boton para marcarlo; nunca se cambia solo. Si la
 * persona ya lo cambio en el formulario, el aviso se va.
 */
export const textoDeAvisoCan = (aviso, tieneCan) => {
  if (aviso === "manda_can" && tieneCan === false)
    return { texto: "El equipo manda odómetro CAN: ¿marcar que tiene CAN?", boton: "Marcar que tiene CAN", marcar: true }
  if (aviso === "no_manda_can" && tieneCan === true)
    return { texto: "El equipo no manda odómetro CAN: ¿marcar que no tiene CAN?", boton: "Marcar sin CAN", marcar: false }
  return null
}
