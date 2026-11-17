import { errorDeRut } from "./rut.js"

/*
 * LO QUE HAY QUE REVISAR ANTES DE CREAR UNA EMPRESA (paquete 6,
 * 11-11-2026), dicho por campo y antes de mandar: el nombre (obligatorio
 * y sin repetir), el RUT si se escribio (modulo 11) y el correo si se
 * escribio. Vacio = se puede crear.
 */
export const erroresDeEmpresa = (borrador, empresas = []) => {
  const errores = {}
  const nombre = String(borrador.name || "").trim()

  if (!nombre) errores.name = "Falta el nombre."
  else if (empresas.some((e) => String(e.name).trim().toLowerCase() === nombre.toLowerCase())) {
    errores.name = "Ya hay una empresa con ese nombre."
  }

  const rut = errorDeRut(borrador.rut)
  if (rut) errores.rut = rut

  const correo = String(borrador.email || "").trim()
  if (correo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) errores.email = "El correo no es válido."

  return errores
}

