/**
 * EL AVISO DE CUENTA SUSPENDIDA (18-11-2026, pedido del usuario).
 *
 * La API rechaza con 401 a quien solo tiene empresas suspendidas (0068), y
 * desde esta fecha el `detail` no es un texto sino
 * `{codigo, mensaje, empresas, contacto}`. Con eso la pantalla de ingreso
 * muestra un aviso destacado en vez de la linea chica de error, tanto al
 * intentar entrar como a quien tenia la sesion abierta.
 *
 * EL CORREO NO SE ESCRIBE ACA: viaja en la respuesta y vive en UN lugar,
 * `CONTACTO_SINERGY` de `docker-compose.yml`. Sin contacto configurado el
 * aviso no ofrece ninguno: no se inventa una direccion.
 */

export const CODIGO_SUSPENDIDA = "empresa_suspendida"

export const TITULO_SUSPENDIDA = "Cuenta suspendida"
export const TEXTO_SUSPENDIDA =
  "El acceso de tu empresa a la plataforma está suspendido temporalmente. Tus datos están resguardados."

/** `{empresas, contacto}` si el cuerpo de un error es una suspension, o null. */
export const suspensionDe = (cuerpo) => {
  const detalle = cuerpo?.detail
  if (!detalle || typeof detalle !== "object" || detalle.codigo !== CODIGO_SUSPENDIDA) return null
  const empresas = Array.isArray(detalle.empresas) ? detalle.empresas.filter(Boolean) : []
  const contacto = typeof detalle.contacto === "string" ? detalle.contacto.trim() : ""
  return { empresas, contacto }
}

/** «Reactivación de cuenta - <empresa>»; con varias, todas. */
export const asuntoDeReactivacion = (empresas = []) =>
  empresas.length ? `Reactivación de cuenta - ${empresas.join(", ")}` : "Reactivación de cuenta"

/** El `mailto:` con el asunto, o "" si no hay contacto configurado. */
export const enlaceDeReactivacion = ({ contacto, empresas } = {}) =>
  contacto
    ? `mailto:${contacto}?subject=${encodeURIComponent(asuntoDeReactivacion(empresas))}`
    : ""
