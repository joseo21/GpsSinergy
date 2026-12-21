import { errorDeRut, limpiarRut } from "./rut.js"

/*
 * LO QUE HAY QUE REVISAR ANTES DE CREAR UNA EMPRESA (paquete 6,
 * 11-11-2026), dicho por campo y antes de mandar: el nombre (obligatorio
 * y sin repetir), el RUT si se escribio (modulo 11) y el correo si se
 * escribio. Vacio = se puede crear.
 */
/*
 * EL RUT NO SE REPITE (tanda 5, 21-12-2026): «Ya existe la empresa X con ese
 * RUT», comparando sin puntos ni guion y con la K en mayuscula, igual que la
 * API. Y al EDITAR, un RUT que no se cambio no se vuelve a juzgar
 * (`original`): una empresa con un RUT viejo mal escrito --hoy hay una-- se
 * sigue pudiendo editar en sus otros campos.
 */
export const erroresDeEmpresa = (borrador, empresas = [], { original = null } = {}) => {
  const errores = {}
  const nombre = String(borrador.name || "").trim()

  if (!nombre) errores.name = "Falta el nombre."
  else if (empresas.some((e) => String(e.name).trim().toLowerCase() === nombre.toLowerCase())) {
    errores.name = "Ya hay una empresa con ese nombre."
  }

  const rutLimpio = limpiarRut(borrador.rut)
  const sinCambiar = original && rutLimpio === limpiarRut(original.rut)
  const rut = sinCambiar ? "" : errorDeRut(borrador.rut)
  if (rut) errores.rut = rut
  else if (rutLimpio && !sinCambiar) {
    const otra = empresas.find((e) => e && e.id !== original?.id && limpiarRut(e.rut) === rutLimpio)
    if (otra) errores.rut = `Ya existe la empresa ${String(otra.name || "").trim()} con ese RUT`
  }

  const correo = String(borrador.email || "").trim()
  if (correo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) errores.email = "El correo no es válido."

  return errores
}

