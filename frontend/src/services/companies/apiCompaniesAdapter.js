import { computed, ref } from "vue"

import { pedirAutenticado } from "../auth/apiAuthAdapter.js"
import { createApiAccessAdapter } from "../access/apiAccessAdapter.js"
import { createApiUsersAdapter } from "../users/apiUsersAdapter.js"
import { reportTypeCatalog } from "../../data/reportTypeCatalog.js"

/**
 * Adaptador de empresas contra la API.
 *
 * Reemplaza a createMockCompaniesAdapter manteniendo los siete nombres
 * que consumen useCompanyManagement y AppHeader.
 *
 *   companies       -> /api/companies (via el adaptador de acceso)
 *   companyRecords  -> lo mismo, enriquecido con conteos de flota y de
 *                      usuarios, que es lo que dibuja el catalogo
 *
 * Por que companyRecords importa aca: AppHeader resuelve el nombre de la
 * empresa activa contra companyRecords ANTES que contra accessibleCompanies.
 * Mientras esto salia del mock, /app/company-001/activos mostraba el
 * nombre de la empresa 001 de la semilla y no el de la empresa real.
 *
 * LIMITES CONOCIDOS, a la espera de endpoints:
 *   - No hay PATCH /api/companies: updateCompany avisa en vez de fingir.
 *     El CONTACTO si (17-11-2026): `updateCompanyContact`.
 *   - La API no guarda sucursales, reportes habilitados ni datos de
 *     contacto por empresa. Esos campos llegan vacios y el panel de
 *     configuracion los muestra asi.
 *   - reportTypes sigue siendo el catalogo estatico: no es dato de
 *     servidor y useReportsService tampoco lo pide a la API.
 */

const { companies, assets } = createApiAccessAdapter()
const { users } = createApiUsersAdapter()

const error = ref(null)

const reportTypes = ref(reportTypeCatalog)

const normalizeKey = (value) => String(value ?? "")

const ESTADISTICAS_VACIAS = Object.freeze({
  assetsCount: 0,
  activeAssetsCount: 0,
  movingAssetsCount: 0,
  alertsCount: 0,
})

const indicesDeActivos = computed(() => {
  const porEmpresa = new Map()
  const estadisticas = new Map()

  assets.value.forEach((activo) => {
    const companyId = normalizeKey(activo?.companyId)

    if (!companyId) return

    if (!porEmpresa.has(companyId)) porEmpresa.set(companyId, [])
    porEmpresa.get(companyId).push(activo)

    if (!estadisticas.has(companyId)) estadisticas.set(companyId, { ...ESTADISTICAS_VACIAS })

    const stats = estadisticas.get(companyId)

    stats.assetsCount += 1
    if (activo.estado !== "offline") stats.activeAssetsCount += 1
    if (activo.estado === "moving") stats.movingAssetsCount += 1
    if (activo.choque && activo.choque !== "-") stats.alertsCount += 1
  })

  return { porEmpresa, estadisticas }
})

/**
 * Se cuenta por companyId del acceso y no por applicationId: la API
 * manda los dos en cada acceso y el primero no depende de que el
 * catalogo de aplicaciones haya cargado.
 */
const usuariosPorEmpresa = computed(() => {
  const agrupados = new Map()

  users.value.forEach((usuario) => {
    ;(usuario.accesses || []).forEach((acceso) => {
      const companyId = normalizeKey(acceso?.companyId)

      if (!companyId) return

      if (!agrupados.has(companyId)) agrupados.set(companyId, new Set())
      agrupados.get(companyId).add(normalizeKey(usuario.id))
    })
  })

  return agrupados
})

const CUENTAS_DEL_SERVIDOR = ["assetsCount", "activeAssetsCount", "movingAssetsCount", "usersCount", "lastTelemetryAt"]
const cuentasDelServidor = (company) =>
  Object.fromEntries(CUENTAS_DEL_SERVIDOR.filter((k) => company[k] !== undefined).map((k) => [k, company[k]]))

const companyRecords = computed(() => {
  const { porEmpresa, estadisticas } = indicesDeActivos.value

  return companies.value.map((company) => {
    const companyId = normalizeKey(company.id)

    return {
      // La API no guarda sucursales ni reportes por empresa: se dejan
      // vacios para que el catalogo no reviente al ordenarlos.
      sucursales: [],
      reports: [],
      ...company,
      assets: porEmpresa.get(companyId) || [],
      ...(estadisticas.get(companyId) || ESTADISTICAS_VACIAS),
      usersCount: usuariosPorEmpresa.value.get(companyId)?.size || 0,
      // LO QUE CUENTA EL SERVIDOR MANDA (18-11-2026): `/api/companies` trae
      // los activos de cada empresa con lo mismo que sirve Flota, y los
      // usuarios activos con acceso. Lo de arriba es el respaldo de lo que
      // el navegador tenga cargado, que en Empresas no es nada: decia 0.
      ...cuentasDelServidor(company),
    }
  })
})

const getCompany = (companyId) => {
  const buscado = normalizeKey(companyId)

  return companyRecords.value.find((company) => normalizeKey(company.id) === buscado) || null
}

export const createApiCompaniesAdapter = () => {
  const { recargar: recargarAcceso } = createApiAccessAdapter()

  /*
   * Espera y TIRA si falla (11-11-2026): el editor se queda abierto con el
   * motivo. Devuelve la empresa creada, despues de recargar el catalogo.
   */
  const createCompany = async (empresa = {}) => {
    let creada

    try {
      creada = await pedirAutenticado("/api/companies", {
        method: "POST",
        body: JSON.stringify({
          name: empresa.name,
          rut: empresa.rut || null,
          giro: empresa.giro || null,
          direccion: empresa.direccion || null,
          telefono: empresa.telefono || null,
          email: empresa.email || null,
          region: empresa.region || null,
          city: empresa.city || null,
        }),
      })
    } catch (e) {
      error.value = e.message
      throw e
    }

    await recargarAcceso()

    return creada
  }

  const sinEndpoint = (operacion) => {
    const mensaje = `[empresas] ${operacion} no esta implementado en la API todavia`
    error.value = mensaje
    console.error(mensaje)
    return Promise.reject(new Error(mensaje))
  }

  /*
   * El contacto de Sin reporte (0065): el unico dato de la empresa que hoy
   * se edita. Espera, tira si falla y recarga el catalogo.
   */
  const updateCompanyContact = async (companyId, { contactName, contactPhone }) => {
    await pedirAutenticado(`/api/companies/${encodeURIComponent(companyId)}/contacto`, {
      method: "PATCH",
      body: JSON.stringify({ contactName, contactPhone }),
    })
    await recargarAcceso()
  }

  /*
   * La ficha (0068): nombre, RUT, correo, region y ciudad. Solo la cuenta de
   * plataforma. Espera, tira si falla y recarga el catalogo.
   */
  const updateCompany = async (companyId, cambios) => {
    const respuesta = await pedirAutenticado(`/api/companies/${encodeURIComponent(companyId)}`, {
      method: "PATCH",
      body: JSON.stringify(cambios),
    })
    await recargarAcceso()
    return respuesta
  }

  /* Suspender o reactivar (0068): solo la cuenta de plataforma. */
  const setCompanySuspended = async (companyId, suspendida) => {
    await pedirAutenticado(`/api/companies/${encodeURIComponent(companyId)}/suspension`, {
      method: "POST",
      body: JSON.stringify({ suspendida: Boolean(suspendida) }),
    })
    await recargarAcceso()
  }
  /* ELIMINAR UNA EMPRESA VACIA (17-12-2026): si se puede y por que no, y el
   * borrado con su nombre escrito. Solo la cuenta de plataforma. */
  const getCompanyDeletion = (companyId) =>
    pedirAutenticado(`/api/companies/${encodeURIComponent(companyId)}/eliminacion`)
  const deleteCompany = async (companyId, nombre) => {
    const r = await pedirAutenticado(`/api/companies/${encodeURIComponent(companyId)}/eliminacion`, {
      method: "POST",
      body: JSON.stringify({ nombre }),
    })
    await recargarAcceso()
    return r
  }
  const updateAsset = () => sinEndpoint("editar un activo desde el modulo de empresas")

  return {
    companies,
    companyRecords,
    reportTypes,
    error,
    getCompany,
    createCompany,
    updateCompany,
    updateCompanyContact,
    setCompanySuspended,
    getCompanyDeletion,
    deleteCompany,
    updateAsset,
  }
}
