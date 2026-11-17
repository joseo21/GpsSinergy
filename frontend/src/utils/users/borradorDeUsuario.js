/*
 * EL BORRADOR DEL EDITOR DE USUARIOS (paquete 6, 11-11-2026).
 *
 * El editor tenia la forma de un mock y no la de la API, y lo que no
 * calzaba se PERDIA SIN AVISO:
 *
 *   «Usuario» aparte del correo   la API usa el correo como usuario: el
 *                                 campo no viajaba
 *   «Empresa inicial»             no viajaba al crear: la persona quedaba
 *                                 en la empresa de QUIEN la creaba, y las
 *                                 opciones salian vacias (las aplicaciones
 *                                 del catalogo no tienen `name`)
 *   «Rol inicial»                 tampoco: quedaba Visualizador siempre
 *   «Pendiente»                   la API tiene activo o inactivo
 *   contraseña de 9 letras        la API pide 10 y contestaba 400 despues
 *                                 de cerrado el editor
 *
 * Ahora el borrador tiene exactamente los campos de `UsuarioIn` y del
 * PATCH, y la validacion es la del servidor dicha antes de mandar.
 */

export const LARGO_MINIMO_DE_CLAVE = 10

export const borradorVacio = ({ companyId = "", roleId = "" } = {}) => ({
  id: null,
  name: "",
  email: "",
  telefono: "",
  password: "",
  status: "active",
  companyId,
  roleId,
})

export const borradorDe = (usuario = {}) => ({
  id: usuario.id,
  name: usuario.name || "",
  email: usuario.email || "",
  telefono: usuario.telefono || "",
  password: "",
  status: usuario.status === "inactive" ? "inactive" : "active",
  companyId: "",
  roleId: "",
})

const limpio = (valor) => String(valor ?? "").trim()

/**
 * Los errores por campo, en palabras. Vacio = se puede guardar.
 * `usuarios` es la lista que se ve, para avisar el correo repetido
 * ANTES del 409 -- que igual llega si la persona existe en una empresa
 * que quien edita no ve.
 */
export const erroresDeBorrador = (borrador, { modo = "create", usuarios = [] } = {}) => {
  const errores = {}
  const correo = limpio(borrador.email).toLowerCase()

  if (!limpio(borrador.name)) errores.name = "Falta el nombre."

  if (!correo) errores.email = "Falta el correo: es con lo que la persona ingresa."
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) errores.email = "El correo no es válido."
  else if (
    usuarios.some((u) => String(u.id) !== String(borrador.id) && limpio(u.email).toLowerCase() === correo)
  ) {
    errores.email = "Ya hay un usuario con ese correo."
  }

  const clave = String(borrador.password ?? "")
  if (modo === "create" && !clave) errores.password = "Falta la contraseña inicial."
  else if (clave && clave.length < LARGO_MINIMO_DE_CLAVE) {
    errores.password = `La contraseña necesita al menos ${LARGO_MINIMO_DE_CLAVE} caracteres.`
  }

  if (modo === "create") {
    if (!borrador.companyId) errores.companyId = "Elegí la empresa."
    if (!borrador.roleId) errores.roleId = "Elegí el rol."
  }

  return errores
}

/**
 * Lo que el PATCH tiene que llevar: SOLO lo que cambio. Mandar el nombre
 * sin cambios dejaria una fila de auditoria diciendo que se edito.
 */
export const cambiosDeBorrador = (borrador, original = {}) => {
  const cambios = {}

  if (limpio(borrador.name) !== limpio(original.name)) cambios.name = limpio(borrador.name)
  if (limpio(borrador.email).toLowerCase() !== limpio(original.email).toLowerCase()) {
    cambios.email = limpio(borrador.email)
  }
  if (limpio(borrador.telefono) !== limpio(original.telefono)) {
    cambios.telefono = limpio(borrador.telefono) || null
  }
  if (borrador.status !== (original.status === "inactive" ? "inactive" : "active")) {
    cambios.status = borrador.status
  }
  if (borrador.password) cambios.password = borrador.password

  return cambios
}

/** true si el editor tiene algo escrito que se perderia al cerrarlo. */
export const borradorTocado = (borrador, inicial) =>
  JSON.stringify(borrador) !== JSON.stringify(inicial)
