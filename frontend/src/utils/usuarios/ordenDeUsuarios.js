/*
 * EL ORDEN Y LAS PAGINAS DE LA LISTA DE USUARIOS (vista previa, 18-11-2026).
 *
 * Los de su `useUserAccessManagement` (diseño de Sebastián) tal cual --por
 * nombre, rol, empresa, cantidad de accesos o estado; diez por pagina--, con
 * lo que nuestra API cambia: un administrador de plataforma NO tiene filas
 * de acceso, asi que su rol y su empresa se nombran en vez de salir vacios y
 * caer al final del orden.
 */

export const TAMANO_DE_PAGINA = 10

const accesosDe = (usuario, accesosPorUsuario) => accesosPorUsuario.get(String(usuario.id)) || []

export const rolDeUsuario = (usuario, { accesosPorUsuario, rolesPorId }) => {
  if (usuario.isPlatformAdmin) return "Administrador de plataforma"
  const primero = accesosDe(usuario, accesosPorUsuario)[0]
  if (!primero?.role) return ""
  return rolesPorId.get(String(primero.role))?.name || primero.roleName || String(primero.role)
}

export const empresaDeUsuario = (usuario, { accesosPorUsuario, empresasPorId }) => {
  if (usuario.isPlatformAdmin) return "Todas las empresas"
  const nombres = new Set(
    accesosDe(usuario, accesosPorUsuario)
      .map((a) => empresasPorId.get(String(a.companyId))?.name || a.companyName)
      .filter(Boolean),
  )
  if (nombres.size === 0) return ""
  if (nombres.size === 1) return [...nombres][0]
  return `${nombres.size} empresas`
}

const valorDeOrden = (usuario, clave, contexto) => {
  if (clave === "status") return usuario.status || ""
  if (clave === "role") return rolDeUsuario(usuario, contexto)
  if (clave === "company") return empresaDeUsuario(usuario, contexto)
  if (clave === "accesses") {
    // «Todos» los de un administrador de plataforma van antes que cualquier cuenta.
    return usuario.isPlatformAdmin ? Number.MAX_SAFE_INTEGER : accesosDe(usuario, contexto.accesosPorUsuario).length
  }
  return usuario.name || usuario.email || usuario.username || ""
}

/** Una copia ordenada; no toca la lista que recibe. */
export const ordenarUsuarios = (usuarios, { clave = "name", direccion = "asc", ...contexto }) =>
  [...usuarios].sort((a, b) => {
    const va = valorDeOrden(a, clave, contexto)
    const vb = valorDeOrden(b, clave, contexto)
    const r =
      typeof va === "number" && typeof vb === "number"
        ? va - vb
        : String(va).localeCompare(String(vb), "es", { sensitivity: "base" })
    return direccion === "desc" ? -r : r
  })

export const paginasDe = (total, tamano) => Math.max(1, Math.ceil(total / tamano))

export const paginaDe = (lista, pagina, tamano) => lista.slice((pagina - 1) * tamano, pagina * tamano)

/** Indices para armar el contexto una sola vez por cambio de datos. */
export const contextoDeOrden = ({ accesses = [], roles = [], companies = [] }) => {
  const accesosPorUsuario = new Map()
  for (const a of accesses) {
    const id = String(a.userId)
    if (!accesosPorUsuario.has(id)) accesosPorUsuario.set(id, [])
    accesosPorUsuario.get(id).push(a)
  }
  return {
    accesosPorUsuario,
    rolesPorId: new Map(roles.map((r) => [String(r.id), r])),
    empresasPorId: new Map(companies.map((c) => [String(c.id), c])),
  }
}
