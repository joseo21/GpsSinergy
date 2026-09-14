/**
 * Quien puede escribir sobre un espacio de trabajo.
 *
 * La regla es una sola -- el dueno es el que lo creo -- pero estaba
 * escrita dos veces, en la cabecera y en el selector, comparando ids a
 * mano. Cuando los espacios se mudaron a la base, el servidor empezo a
 * devolver `2` donde la sesion dice `user-002` y las dos copias fallaron
 * al mismo tiempo: el dueno dejo de reconocerse a si mismo y el boton
 * Guardar quedo en gris para siempre.
 *
 * Por eso compara tolerando las dos formas: mientras haya un id numerico
 * y uno con prefijo dando vueltas, la comparacion tiene que saberlo.
 */

const soloNumero = (valor) => {
  const texto = String(valor ?? "")
    .trim()
    .toLowerCase()

  if (!texto) return ""

  const ultimo = texto.split("-").pop()

  // `user-002` y `2` son el mismo usuario; `002` y `2`, tambien.
  return /^\d+$/.test(ultimo) ? String(Number(ultimo)) : texto
}

export const sameUserId = (unId, otroId) => {
  const primero = soloNumero(unId)

  return Boolean(primero) && primero === soloNumero(otroId)
}

/**
 * El servidor ya dice si el espacio es propio. Se le cree cuando lo dice,
 * y si no viene -- un espacio recien armado en memoria, una prueba -- se
 * cae a comparar los ids.
 */
export const isWorkspaceOwner = (workspace, userId) => {
  if (typeof workspace?.ownedByCurrentUser === "boolean") {
    return workspace.ownedByCurrentUser
  }

  return sameUserId(workspace?.userId, userId)
}
