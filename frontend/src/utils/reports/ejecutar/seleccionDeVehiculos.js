/*
 * «EJECUTAR INFORME» EN DOS PASOS (diseño elegido por el usuario, 04-12-2026):
 * los textos y las cuentas que no dependen de la pantalla, en UN lugar, para
 * que el cuadro de computador, el de celular y Programar digan lo mismo.
 *
 *   NINGUNO ELEGIDO ES TODOS: «Ningún vehículo elegido: se incluirán todos»
 *   y el boton dice «Generar · todos los vehículos (102)».
 */
import { nombreDeVehiculo } from "../../activos/nombreDeVehiculo.js"

const MOSTRAR = 5
const conMiles = (n) => Number(n || 0).toLocaleString("es-CL")
const vehiculos = (n) => `${conMiles(n)} vehículo${n === 1 ? "" : "s"}`

/** El nombre corto: lo anterior al primer « - » («HWFY29 - 182 - SIMPLE» → «HWFY29»). */
export const nombreCorto = (activo) => {
  const nombre = typeof activo === "string" ? activo : nombreDeVehiculo(activo)
  return String(nombre || "").split(" - ")[0].trim()
}

/** «BYGY90, HWFY29, KXSG70», o los 5 primeros «y N más». */
export const listaCorta = (nombres, separador = ", ") => {
  const lista = (nombres || []).filter(Boolean)
  const primeros = lista.slice(0, MOSTRAR).join(separador)
  return lista.length > MOSTRAR ? `${primeros} y ${conMiles(lista.length - MOSTRAR)} más` : primeros
}

/** El pie: «3 de 102 seleccionados · BYGY90, HWFY29, KXSG70». */
export const textoDeSeleccion = (nombres, total) => {
  const n = (nombres || []).length
  if (!n) return "Ningún vehículo elegido: se incluirán todos"
  return `${conMiles(n)} de ${conMiles(total)} seleccionado${n === 1 ? "" : "s"} · ${listaCorta(nombres)}`
}

/** «Generar · 3 vehículos» o «Generar · todos los vehículos (102)». */
export const textoDeGenerar = (n, total) =>
  n ? `Generar · ${vehiculos(n)}` : `Generar · todos los vehículos (${conMiles(total)})`

/** «Listo · 3 vehículos» o «Listo · todos los vehículos». */
export const textoDeListo = (n) => (n ? `Listo · ${vehiculos(n)}` : "Listo · todos los vehículos")

/** La tarjeta del celular: «3 vehículos elegidos» y sus nombres, o «Todos los vehículos (102)». */
export const tarjetaDeVehiculos = (nombres, total) => {
  const n = (nombres || []).length
  return n
    ? { titulo: `${vehiculos(n)} elegido${n === 1 ? "" : "s"}`, detalle: listaCorta(nombres, " · ") }
    : { titulo: `Todos los vehículos (${conMiles(total)})`, detalle: "" }
}

// ── El periodo ────────────────────────────────────────────────────────
const dosDigitos = (n) => String(n).padStart(2, "0")
const aClave = (d) => `${d.getFullYear()}-${dosDigitos(d.getMonth() + 1)}-${dosDigitos(d.getDate())}`
const menos = (d, dias) => { const x = new Date(d); x.setDate(x.getDate() - dias); return x }

/**
 * Los atajos: «Ayer», «7 días» (la semana que termina hoy, el periodo con
 * que abre el cuadro) y «Este mes» (del 1 a hoy).
 */
export const atajosDePeriodo = (hoy = new Date()) => ({
  ayer: { desde: aClave(menos(hoy, 1)), hasta: aClave(menos(hoy, 1)) },
  siete: { desde: aClave(menos(hoy, 7)), hasta: aClave(hoy) },
  mes: { desde: aClave(new Date(hoy.getFullYear(), hoy.getMonth(), 1)), hasta: aClave(hoy) },
})

export const ATAJOS = [
  { id: "ayer", rotulo: "Ayer" },
  { id: "siete", rotulo: "7 días" },
  { id: "mes", rotulo: "Este mes" },
]

/** Cual atajo corresponde a un periodo, u «otro». */
export const atajoDelPeriodo = (desde, hasta, hoy = new Date()) => {
  const a = atajosDePeriodo(hoy)
  return Object.keys(a).find((k) => a[k].desde === desde && a[k].hasta === hasta) || "otro"
}

/** «del 27-11 al 04-12-2026» (el año una vez si es el mismo). */
export const periodoEnPalabras = (desde, hasta) => {
  const [a1, m1, d1] = String(desde || "").split("-")
  const [a2, m2, d2] = String(hasta || "").split("-")
  if (!a1 || !a2) return ""
  return a1 === a2 ? `del ${d1}-${m1} al ${d2}-${m2}-${a2}` : `del ${d1}-${m1}-${a1} al ${d2}-${m2}-${a2}`
}

/** «El informe incluirá solo los 3 vehículos elegidos, del 27-11 al 04-12-2026.» */
export const fraseDeResumen = ({ n, total, desde, hasta }) => {
  const periodo = periodoEnPalabras(desde, hasta)
  const quienes = !n
    ? `todos los vehículos (${conMiles(total)})`
    : n === 1 ? "solo el vehículo elegido" : `solo los ${conMiles(n)} vehículos elegidos`
  return `El informe incluirá ${quienes}${periodo ? `, ${periodo}` : ""}.`
}
