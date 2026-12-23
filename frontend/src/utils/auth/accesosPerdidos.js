/*
 * «YA NO TIENES ACCESO A X» (multiempresa, 23-12-2026).
 *
 * Si alguien le quita a una persona el acceso a una empresa mientras la tiene
 * abierta, la API corta en el acto: el proximo pedido a esa empresa da 403
 * «Sin acceso a esa empresa» (`tenant_de`). La pantalla quedaba mostrando lo
 * ultimo que cargo y fallando en silencio. Ahora ese 403 hace que la puerta
 * de sesion vuelva a pedir la sesion, compare las empresas de antes con las
 * de ahora, y la aplicacion avise y lleve a otra empresa.
 */

// El texto exacto de `tenant_de` en api/main.py.
export const MOTIVO_SIN_ACCESO = "Sin acceso a esa empresa"

export const esSinAccesoAEmpresa = (status, detalle) =>
  status === 403 && String(detalle || "").startsWith(MOTIVO_SIN_ACCESO)

/** Las empresas que estaban en `antes` y ya no estan en `despues`. */
export const empresasPerdidas = (antes = [], despues = []) => {
  const ahora = new Set((despues || []).map((a) => String(a?.companyId || "")))
  const vistas = new Set()

  return (antes || [])
    .filter((a) => {
      const id = String(a?.companyId || "")
      if (!id || ahora.has(id) || vistas.has(id)) return false
      vistas.add(id)
      return true
    })
    .map((a) => ({ id: String(a.companyId), nombre: a.companyName || String(a.companyId) }))
}

/** El aviso. `teLlevamos` cuando la perdida es la que estaba abierta. */
export const textoDeAccesoPerdido = (perdidas = [], teLlevamos = false) => {
  if (!perdidas.length) return ""
  const nombres = perdidas.map((e) => `«${e.nombre}»`).join(", ")
  const base = `Ya no tienes acceso a ${nombres}.`
  return teLlevamos ? `${base} Te llevamos a tu empresa por defecto.` : base
}
