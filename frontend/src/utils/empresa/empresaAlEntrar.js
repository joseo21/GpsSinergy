/*
 * QUÉ EMPRESA ABRE AL ENTRAR (17-12-2026, pendiente «conservar la última
 * empresa»). La última que usó la persona --guardada en SUS preferencias del
 * servidor, así vale desde otro computador o el celular-- si todavía tiene
 * acceso; si no, la primera con Flota; si ninguna tiene Flota, la primera.
 *
 * Si la última está SUSPENDIDA, se abre otra y se dice por qué: sin el aviso,
 * la persona ve otra flota creyendo que es la suya.
 */
const tieneFlota = (acceso) => (acceso?.modules || []).some((m) => m.moduleId === "assets" && m.enabled)

export const empresaAlEntrar = ({ ultima = "", accesos = [], suspendidas = [] } = {}) => {
  const lista = (accesos || []).filter((a) => a?.companyId)
  if (!lista.length) return { companyId: "", aviso: "" }
  const id = String(ultima || "")
  const elegida =
    lista.find((a) => String(a.companyId) === id) || lista.find(tieneFlota) || lista[0]
  const suspendida = (suspendidas || []).find((s) => String(s?.companyId) === id)
  const aviso = suspendida && String(elegida.companyId) !== id
    ? `La empresa «${suspendida.nombre}» está suspendida. Te llevamos a «${elegida.companyName || elegida.companyId}».`
    : ""
  return { companyId: String(elegida.companyId), aviso }
}

/** La pantalla de entrada de esa empresa: su Flota si la tiene. */
export const rutaDeEntrada = (companyId) => {
  if (!companyId) return "/sin-acceso"
  return `/app/${companyId}/activos`
}
