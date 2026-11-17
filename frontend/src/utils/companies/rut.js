/*
 * EL RUT DE UNA EMPRESA (paquete 6, 11-11-2026).
 *
 * El alta aceptaba cualquier texto, y el catalogo lo mostraba tal cual:
 * «76000000-0», «76.000.000-0» y «760000000» son el mismo RUT escrito de
 * tres formas, y uno con el digito verificador equivocado se guardaba
 * igual. Ahora se valida con el modulo 11 y se guarda en UNA forma, la
 * del SII: puntos de miles, guion y la K mayuscula.
 *
 * El RUT es OPCIONAL en la API (`EmpresaIn.rut`) y sigue siendolo: hay
 * empresas internas sin RUT. Lo que no se acepta es uno mal escrito.
 */

/** Solo digitos y K, en mayuscula: «76.000.000-0» -> «760000000». */
export const limpiarRut = (texto) => String(texto ?? "").toUpperCase().replace(/[^0-9K]/g, "")

/** El digito verificador del cuerpo, por modulo 11. */
export const digitoVerificador = (cuerpo) => {
  let suma = 0
  let factor = 2

  for (let i = String(cuerpo).length - 1; i >= 0; i -= 1) {
    suma += Number(String(cuerpo)[i]) * factor
    factor = factor === 7 ? 2 : factor + 1
  }

  const resto = 11 - (suma % 11)

  if (resto === 11) return "0"
  if (resto === 10) return "K"

  return String(resto)
}

/**
 * true si el texto es un RUT valido. La K solo puede ir al final, y el
 * cuerpo va de 1 a 8 digitos sin ceros a la izquierda que lo inflen.
 */
export const rutValido = (texto) => {
  const limpio = limpiarRut(texto)

  if (!/^\d{1,8}[0-9K]$/.test(limpio)) return false

  const cuerpo = String(Number(limpio.slice(0, -1)))

  return digitoVerificador(cuerpo) === limpio.slice(-1)
}

/**
 * «760000000» -> «76.000.000-0». Lo que no es un RUT valido se devuelve
 * sin tocar: formatear un texto equivocado le daria apariencia de bueno.
 */
export const formatearRut = (texto) => {
  if (!rutValido(texto)) return String(texto ?? "").trim()

  const limpio = limpiarRut(texto)
  const cuerpo = String(Number(limpio.slice(0, -1))).replace(/\B(?=(\d{3})+(?!\d))/g, ".")

  return `${cuerpo}-${limpio.slice(-1)}`
}

/**
 * El mensaje para el formulario, o "" si esta bien. Vacio esta bien: el
 * RUT es opcional.
 */
export const errorDeRut = (texto) => {
  if (!limpiarRut(texto)) return ""

  return rutValido(texto) ? "" : "El RUT no es válido: revisá el dígito verificador."
}
