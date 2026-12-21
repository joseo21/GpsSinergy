/*
 * UN COSTO ES UN MONTO EN PESOS MAYOR O IGUAL A CERO (tanda 5, 21-12-2026).
 *
 * Su pantalla escribe los montos como texto («$ 45.000»), y la pantalla y la
 * API le sacaban todo lo que no fuera digito: «-5000» se guardaba como 5.000,
 * sin aviso. Ahora un costo negativo, vacio (donde el campo arranca en $ 0) o
 * que no es un numero se marca en el campo antes de enviar, y la API lo
 * rechaza con el mismo texto.
 */
export const MENSAJE_COSTO = "El costo debe ser mayor o igual a 0"

// «$ 45.000», «45000», «45.000,5»: punto de miles, coma decimal (formato chileno).
const FORMA = /^\$?\s*\d{1,3}(\.\d{3})*(,\d+)?$|^\$?\s*\d+(,\d+)?$/

export const errorDeCosto = (valor, { obligatorio = true } = {}) => {
  const texto = String(valor ?? "").trim()
  if (!texto) return obligatorio ? MENSAJE_COSTO : ""
  return FORMA.test(texto) ? "" : MENSAJE_COSTO
}

export const erroresDeCostos = (borrador = {}, campos = [], opciones = {}) => {
  const errores = {}
  for (const campo of campos) {
    const error = errorDeCosto(borrador?.[campo], opciones)
    if (error) errores[campo] = error
  }
  return errores
}

// Los campos de costo de cada formulario de Mantenciones.
export const CAMPOS_DE_COSTO = {
  cost: { campos: ["labor", "parts", "other"], obligatorio: true },
  "close-order": { campos: ["laborCost", "partsCost", "otherCost"], obligatorio: true },
  "create-order": { campos: ["estimatedLabor", "estimatedParts", "estimatedOther"], obligatorio: false },
}

export const erroresDelFormulario = (tipo, borrador) => {
  const regla = CAMPOS_DE_COSTO[tipo]
  return regla ? erroresDeCostos(borrador, regla.campos, { obligatorio: regla.obligatorio }) : {}
}
