import { START_LOCATION, createRouter, createWebHistory } from "vue-router"
import { versionServidaEsOtra } from "../services/app/staleBuildReload.js"
import { useAccessControl } from "../composables/auth/useAccessControl.js"
import { useAuthSession, sesionLista } from "../composables/auth/useAuthSession.js"
import {
  rutaDeConfiguracion,
  seccionDeConfiguracion,
  seccionesPermitidas,
} from "../composables/configuracion/useConfiguracionSections.js"
import {
  readStorageValue,
  removeStorageValue,
  writeStorageValue,
} from "../services/storage/browserStorage.js"

// ==================
// VISTAS
// ==================
const routeViewLoaders = {
  activos: () => import("../views/ActivosView.vue"),
  audit: () => import("../views/AuditView.vue"),
  companies: () => import("../views/CompanyManagementView.vue"),
  alertas: () => import("../views/AlertasView.vue"),
  configuracion: () => import("../views/ConfiguracionView.vue"),
  conductores: () => import("../views/ConductoresView.vue"),
  mantencionesPrevia: () => import("../views/MantencionesPreviaView.vue"),
  login: () => import("../views/LoginView.vue"),
  maintenance: () => import("../views/MantencionesActualView.vue"),
  noAccess: () => import("../views/NoAccessView.vue"),
  // Desde el 17-11-2026 es la pantalla de Sebastian copiada tal cual, con
  // nuestros datos (ver services/unreported/unreportedLifecycleStore.js).
  offline: () => import("../views/UnreportedView.vue"),
  reports: () => import("../views/ReportsView.vue"),
  users: () => import("../views/UserManagementView.vue"),
}

/*
 * CONFIGURACION NO SE PRECALIENTA, a proposito: su chunk arrastra el
 * panel de Variables --1.851 lineas, con editor y resaltado-- y son
 * cuatro pantallas que se abren una vez y no estan en el camino de
 * nadie. El precalentamiento existe para que el primer clic hacia
 * Informes o Usuarios no descargue el modulo entero; esto no es ese
 * caso.
 */
/*
 * SOLO LAS PANTALLAS DE OPERACION MAS USADAS, Y SOLO CON LA RED LIBRE
 * (23-11-2026, pedido del usuario). Antes se bajaban siete pantallas a los
 * 1,8 s de cargar --las de administracion incluidas, que abre una persona
 * cada tanto--, compitiendo con lo que se estaba viendo en una conexion
 * lenta. Y nunca `vendor-excel` ni `vendor-pdf`: ninguna de estas pantallas
 * los importa al abrirse (ver `advancedChunks` en vite.config.js), se bajan
 * al exportar.
 */
const PRIVATE_ROUTE_VIEW_KEYS = ["activos", "alertas", "reports", "offline"]

// La red esta libre si no termino ninguna descarga en los ultimos 2 s y la
// persona no pidio ahorrar datos. Es aproximado a proposito: alcanza para no
// pisar la carga de la pantalla que se esta viendo.
const RED_OCUPADA_MS = 2000
const redLibre = () => {
  if (typeof window === "undefined") return false
  if (window.navigator?.connection?.saveData) return false
  if (/(^|-)2g$/.test(window.navigator?.connection?.effectiveType || "")) return false
  if (document.visibilityState === "hidden") return false
  const descargas = window.performance?.getEntriesByType?.("resource") || []
  const ultima = descargas.reduce((max, d) => Math.max(max, d.responseEnd || 0), 0)
  return window.performance.now() - ultima > RED_OCUPADA_MS
}
const preloadedRouteViewKeys = new Set()

export const preloadPrivateRouteViews = ({
  batchDelayMs = 280,
  exclude = [],
  startDelayMs = 1200,
} = {}) => {
  if (typeof window === "undefined") return () => {}

  const excludedKeys = new Set(exclude.filter(Boolean))
  const pendingKeys = PRIVATE_ROUTE_VIEW_KEYS.filter((key) => {
    return !excludedKeys.has(key) && !preloadedRouteViewKeys.has(key)
  })

  let cancelled = false
  let idleId = null
  let startTimeoutId = null
  let timeoutId = null

  const clearScheduledWork = () => {
    if (startTimeoutId !== null) {
      window.clearTimeout(startTimeoutId)
      startTimeoutId = null
    }

    if (idleId !== null && typeof window.cancelIdleCallback === "function") {
      window.cancelIdleCallback(idleId)
      idleId = null
    }

    if (timeoutId !== null) {
      window.clearTimeout(timeoutId)
      timeoutId = null
    }
  }

  const scheduleNextLoad = () => {
    if (cancelled || !pendingKeys.length) return

    if (typeof window.requestIdleCallback === "function") {
      idleId = window.requestIdleCallback(loadNextView, {
        timeout: 1800,
      })
      return
    }

    timeoutId = window.setTimeout(loadNextView, batchDelayMs)
  }

  const loadNextView = () => {
    if (cancelled) return

    idleId = null
    timeoutId = null

    // Con la red ocupada se espera, sin bajar nada.
    if (!redLibre()) {
      timeoutId = window.setTimeout(scheduleNextLoad, RED_OCUPADA_MS)
      return
    }

    const key = pendingKeys.shift()
    const loadView = routeViewLoaders[key]

    if (!loadView) {
      scheduleNextLoad()
      return
    }

    preloadedRouteViewKeys.add(key)

    loadView()
      .catch(() => {
        preloadedRouteViewKeys.delete(key)
      })
      .finally(() => {
        if (!cancelled && pendingKeys.length) {
          timeoutId = window.setTimeout(scheduleNextLoad, batchDelayMs)
        }
      })
  }

  startTimeoutId = window.setTimeout(() => {
    startTimeoutId = null
    scheduleNextLoad()
  }, startDelayMs)

  return () => {
    cancelled = true
    clearScheduledWork()
  }
}

const LAST_COMPANY_CACHE_KEY = "sinergy-last-company-id"

const readLastCompanyId = () => {
  return readStorageValue(LAST_COMPANY_CACHE_KEY)
}

const persistLastCompanyId = (companyId) => {
  if (companyId) {
    writeStorageValue(LAST_COMPANY_CACHE_KEY, companyId)
    return
  }

  removeStorageValue(LAST_COMPANY_CACHE_KEY)
}

const getLastAccessibleCompany = ({ accessibleCompanies, canAccess }) => {
  const companies = accessibleCompanies.value || []
  const cachedCompanyId = String(readLastCompanyId() || "")

  const cachedCompany = companies.find((company) => {
    return String(company.id) === cachedCompanyId && canAccess(company)
  })

  if (cachedCompany) return cachedCompany

  return (
    companies.find((company) => {
      return canAccess(company)
    }) || null
  )
}

const getLastAccessibleAssetsCompany = ({ accessibleCompanies, canAccessModule }) => {
  return getLastAccessibleCompany({
    accessibleCompanies,
    canAccess: (company) => canAccessModule("assets", company.id),
  })
}

/**
 * LA SECCION DE CONFIGURACION A LA QUE CAE UNA DIRECCION INCOMPLETA.
 *
 * `/configuracion`, `/configuracion/<seccion>` y
 * `/app/<empresa>/configuracion` se resuelven aca y no con un `redirect`
 * estatico, porque cual es la primera seccion ABIERTA depende de los
 * permisos: un administrador de empresa cae en Limites y uno que solo
 * puede ver cae en Etiquetas. Un destino fijo mandaria a «sin acceso» a
 * la mitad de la gente.
 *
 * Si la seccion pedida existe pero este usuario no la puede abrir, cae
 * en la primera que si: el enlace guardado sigue llevando a
 * Configuracion en vez de morir en «sin acceso».
 */
const resolverConfiguracion = ({ seccionPedida, empresaId, canAccessFunction, isPlatformAdmin }) => {
  const permitidas = seccionesPermitidas({
    empresaId,
    permisos: {
      canManageAssets: canAccessFunction("assets-manage", empresaId, "edit"),
      canViewAssetTags: canAccessFunction("assets-view", empresaId, "view"),
      isPlatformAdmin,
    },
  })

  if (!permitidas.length) return ""

  const pedida = seccionDeConfiguracion(seccionPedida)

  const elegida = permitidas.find((seccion) => {
    return pedida && seccion.clave === pedida.clave
  })

  return rutaDeConfiguracion(empresaId, (elegida || permitidas[0]).ruta)
}

const getLastAccessibleMaintenanceCompany = ({ accessibleCompanies, canAccessFunction }) => {
  return getLastAccessibleCompany({
    accessibleCompanies,
    canAccess: (company) => canAccessFunction("maintenance-view", company.id, "view"),
  })
}

// ==================
// RUTAS
// ==================
const routes = [
  {
    path: "/login",
    name: "Login",
    component: routeViewLoaders.login,
    meta: {
      public: true,
    },
  },
  {
    path: "/sin-acceso",
    name: "NoAccess",
    component: routeViewLoaders.noAccess,
  },

  // ==================
  // RUTA PRINCIPAL
  // ==================
  {
    path: "/",
    redirect: "/activos",
  },

  // ==================
  // EQUIPOS SIN REPORTE
  // ==================
  {
    path: "/offline",
    name: "Offline",
    component: routeViewLoaders.offline,
    meta: {
      preloadKey: "offline",
      requiresPlatformAdmin: true,
    },
  },
  {
    path: "/app/:empresaId/offline",
    name: "AppOffline",
    component: routeViewLoaders.offline,
    meta: {
      preloadKey: "offline",
      // El mismo permiso que ver la flota: quien puede ver los activos
      // puede ver cuales dejaron de reportar. No es informacion nueva,
      // es la misma ordenada de otra manera.
      requiresModule: "assets",
    },
  },
  // LA VISTA PREVIA DEL DISEÑO DE SEBASTIAN (17-11-2026) se aprobo y
  // reemplazo a la pantalla de arriba. La direccion queda para quien la
  // guardo y lleva a Sin reporte.
  {
    path: "/app/:empresaId/sin-reportar-previa",
    redirect: (to) => ({ name: "AppOffline", params: { empresaId: to.params.empresaId } }),
  },

  // ==================
  // ACTIVOS GENERAL
  // ==================
  {
    path: "/activos",
    name: "Activos",
    component: routeViewLoaders.activos,
    meta: {
      preloadKey: "activos",
      requiresPlatformAdmin: true,
    },
  },

  // ==================
  // INFORMES GENERAL
  //
  // La direccion tambien se renombro (20-10-2026): la pantalla dice
  // «Informes» y la barra decia `/reportes`. `/reportes` queda
  // redirigiendo, en las dos formas, porque es una direccion que la
  // gente tiene guardada.
  //
  // Los NOMBRES de ruta siguen siendo `Reports` y `AppReports`: son
  // identificadores internos --los mira el menu y el encabezado-- y
  // tambien lo que quedo escrito en los espacios de trabajo guardados.
  // ==================
  {
    path: "/informes",
    name: "Reports",
    component: routeViewLoaders.reports,
    meta: {
      preloadKey: "reports",
      requiresPlatformAdmin: true,
    },
  },

  // ==================
  // AUDITORIA GENERAL
  // ==================
  {
    path: "/auditoria",
    name: "Audit",
    component: routeViewLoaders.audit,
    meta: {
      preloadKey: "audit",
      requiresPlatformAdmin: true,
    },
  },

  // ==================
  // MANTENCIONES GENERAL
  // ==================
  {
    path: "/mantenciones",
    name: "Maintenance",
    component: routeViewLoaders.maintenance,
    meta: {
      preloadKey: "maintenance",
      requiresPlatformAdmin: true,
    },
  },

  // ==================
  // GESTION DE USUARIOS
  // ==================
  {
    path: "/usuarios",
    name: "UserManagement",
    component: routeViewLoaders.users,
    meta: {
      preloadKey: "users",
      requiresUserManagementView: true,
    },
  },

  // ==================
  // GESTION DE EMPRESAS
  // ==================
  {
    path: "/empresas",
    name: "CompanyManagement",
    component: routeViewLoaders.companies,
    meta: {
      preloadKey: "companies",
      requiresPlatformAdmin: true,
    },
  },

  // ==================
  // ACTIVOS EMPRESA
  // ==================
  {
    path: "/app/:empresaId/activos",
    name: "AppActivos",
    component: routeViewLoaders.activos,
    meta: {
      preloadKey: "activos",
      requiresModule: "assets",
    },
  },

  // ==================
  // INFORMES EMPRESA
  // ==================
  {
    path: "/app/:empresaId/informes",
    name: "AppReports",
    component: routeViewLoaders.reports,
    meta: {
      preloadKey: "reports",
      requiresFunction: {
        id: "reports-view",
        permission: "view",
      },
    },
  },

  // ==================
  // AUDITORIA EMPRESA
  // ==================
  // AUDITORIA ES LA PANTALLA DE SEBASTIAN DESDE EL 18-11-2026: la vista
  // previa reemplazo a la anterior y su direccion redirige.
  {
    path: "/app/:empresaId/auditoria-previa",
    redirect: (to) => ({ name: "AppAudit", params: to.params }),
  },

  {
    path: "/app/:empresaId/auditoria",
    name: "AppAudit",
    component: routeViewLoaders.audit,
    meta: {
      preloadKey: "audit",
      requiresFunction: {
        id: "audit-view",
        permission: "view",
      },
    },
  },

  // ==================
  // MANTENCIONES EMPRESA
  // ==================
  {
    path: "/app/:empresaId/mantenciones",
    name: "AppMaintenance",
    component: routeViewLoaders.maintenance,
    meta: {
      preloadKey: "maintenance",
      requiresFunction: {
        id: "maintenance-view",
        permission: "view",
      },
    },
  },

  // MANTENCIONES DE SEBASTIAN, en vista previa (20-11-2026): solo
  // plataforma, mientras se construye su backend por etapas.
  {
    path: "/app/:empresaId/mantenciones-previa",
    name: "AppMantencionesPrevia",
    component: routeViewLoaders.mantencionesPrevia,
    meta: {
      requiresPlatformAdmin: true,
      requiresFunction: {
        id: "maintenance-view",
        permission: "view",
      },
    },
  },

  // ==================
  // CONDUCTORES (paquete 8, 12-11-2026)
  // ==================
  // Con su permiso propio, que se concede por rol. Cuelga de la empresa
  // porque los conductores son de la empresa.
  {
    path: "/app/:empresaId/conductores",
    name: "AppConductores",
    component: routeViewLoaders.conductores,
    meta: {
      requiresFunction: {
        id: "drivers-view",
        permission: "view",
      },
    },
  },

  // La vista previa del 17-11-2026 ya ES la pantalla: la direccion vieja
  // redirige, para los enlaces que hayan quedado.
  {
    path: "/app/:empresaId/conductores-previa",
    redirect: (to) => ({ name: "AppConductores", params: to.params }),
  },

  // ==================
  // GESTION DE USUARIOS EMPRESA
  // ==================
  // USUARIOS ES LA PANTALLA DE SEBASTIAN DESDE EL 18-11-2026: la vista
  // previa reemplazo a la anterior y sus dos direcciones redirigen.
  {
    path: "/usuarios-previa",
    redirect: { name: "UserManagement" },
  },
  {
    path: "/app/:empresaId/usuarios-previa",
    redirect: (to) => ({ name: "AppUserManagement", params: to.params }),
  },

  {
    path: "/app/:empresaId/usuarios",
    name: "AppUserManagement",
    component: routeViewLoaders.users,
    meta: {
      preloadKey: "users",
      requiresFunction: {
        id: "users-view",
        permission: "view",
      },
    },
  },

  // ==================
  // GESTION DE EMPRESAS EMPRESA
  // ==================
  // EMPRESAS ES LA PANTALLA DE SEBASTIAN DESDE EL 18-11-2026: la vista
  // previa reemplazo a la anterior y su direccion redirige.
  {
    path: "/app/:empresaId/empresas-previa",
    redirect: (to) => ({ name: "AppCompanyManagement", params: to.params }),
  },

  {
    path: "/app/:empresaId/empresas",
    name: "AppCompanyManagement",
    component: routeViewLoaders.companies,
    meta: {
      preloadKey: "companies",
      requiresPlatformAdmin: true,
    },
  },

  // ==================
  // CONFIGURACION
  //
  // Las cuatro pantallas que hasta el 20-10-2026 eran solapas del panel
  // de Flota. Cada una tiene su propia ruta escrita y su propio guard,
  // en vez de un comodin `:seccion` que acepte cualquier palabra: asi la
  // seccion no se valida en tiempo de ejecucion, no existe.
  //
  // CUELGAN DE `/app/:empresaId/` Y NO PUEDEN NO COLGAR: `empresaActiva()`
  // saca la empresa DEL PATH, asi que una ruta `/configuracion/limites`
  // dejaria a Limites y a Avanzado sin empresa y sin pedir nada.
  //
  // El guard niega la entrada, pero el candado de verdad esta en la API
  // (`exigir_admin_plataforma`, `exigir_permiso`): esconder una pantalla
  // no es seguridad.
  // ==================
  {
    path: "/app/:empresaId/configuracion/limites",
    name: "AppConfiguracionLimites",
    component: routeViewLoaders.configuracion,
    meta: {
      preloadKey: "configuracion",
      seccionConfiguracion: "limites",
      // Leer los limites pide `assets-view` y GUARDARLOS
      // `assets-manage:edit`. Se ofrece a quien la puede usar: con
      // `reports-view` --que era el permiso de la solapa-- un usuario de
      // informes sin flota entraba y recibia 403 al guardar.
      requiresFunction: {
        id: "assets-manage",
        permission: "edit",
      },
    },
  },
  {
    path: "/app/:empresaId/configuracion/etiquetas",
    name: "AppConfiguracionEtiquetas",
    component: routeViewLoaders.configuracion,
    meta: {
      preloadKey: "configuracion",
      seccionConfiguracion: "etiquetas",
      // Verlas es `assets-view`; administrarlas exige
      // `assets-manage:edit` y eso lo decide el panel y la API.
      requiresFunction: {
        id: "assets-view",
        permission: "view",
      },
    },
  },
  // La vista previa es la pantalla desde el 19-11-2026: la direccion vieja
  // lleva a la definitiva.
  {
    path: "/app/:empresaId/configuracion/variables-previa",
    redirect: (to) => `/app/${to.params.empresaId}/configuracion/variables`,
  },
  // La vista previa es la pantalla desde el 19-11-2026: la direccion vieja
  // lleva a la definitiva.
  {
    path: "/app/:empresaId/configuracion/etiquetas-previa",
    redirect: (to) => `/app/${to.params.empresaId}/configuracion/etiquetas`,
  },
  // La vista previa es la pantalla desde el 19-11-2026: la direccion vieja
  // lleva a la definitiva.
  {
    path: "/app/:empresaId/configuracion/limites-previa",
    redirect: (to) => `/app/${to.params.empresaId}/configuracion/limites`,
  },
  // La vista previa es la pantalla desde el 19-11-2026: la direccion vieja
  // lleva a la definitiva.
  {
    path: "/app/:empresaId/configuracion/avanzado-previa",
    redirect: (to) => `/app/${to.params.empresaId}/configuracion/avanzado`,
  },
  // VISTA PREVIA de las reglas con el asistente de Sebastian (19-11-2026):
  // La vista previa es la pantalla desde el 19-11-2026: la direccion vieja
  // lleva a la definitiva.
  {
    path: "/app/:empresaId/configuracion/alertas-previa",
    redirect: (to) => `/app/${to.params.empresaId}/configuracion/alertas`,
  },
  {
    path: "/app/:empresaId/configuracion/alertas",
    name: "AppConfiguracionAlertas",
    component: routeViewLoaders.configuracion,
    meta: {
      preloadKey: "configuracion",
      seccionConfiguracion: "alertas",
      // `assets-manage:edit`, el mismo que Limites y el mismo que exige
      // la API. Configurar por que cosas avisa la flota es de quien
      // administra la flota; MIRAR las alertas es `assets-view` y vive
      // en Operacion.
      requiresFunction: {
        id: "assets-manage",
        permission: "edit",
      },
    },
  },
  {
    path: "/app/:empresaId/configuracion/variables",
    name: "AppConfiguracionVariables",
    component: routeViewLoaders.configuracion,
    meta: {
      preloadKey: "configuracion",
      seccionConfiguracion: "variables",
      requiresPlatformAdmin: true,
    },
  },
  {
    path: "/app/:empresaId/configuracion/avanzado",
    name: "AppConfiguracionAvanzado",
    component: routeViewLoaders.configuracion,
    meta: {
      preloadKey: "configuracion",
      seccionConfiguracion: "avanzado",
      requiresPlatformAdmin: true,
    },
  },

  // ==================
  // OPERACION: LA BANDEJA DE ALERTAS
  //
  // Mirar lo que disparo es de quien mira la flota, no de quien la
  // configura: el que ve el camion en el mapa es el que puede decir si
  // la alerta era real. Misma division que los umbrales de informe.
  // ==================
  // LA VISTA PREVIA DE LA BANDEJA CON LOS ARCHIVOS DE SEBASTIAN
  // (18-11-2026): para compararla antes de reemplazar a la de abajo. Solo
  // el administrador de plataforma.
  // La vista previa de la bandeja es LA bandeja desde el 19-11-2026: la
  // direccion vieja lleva a la de siempre, con lo que traiga en el query.
  {
    path: "/app/:empresaId/alertas-previa",
    redirect: (to) => ({ path: `/app/${to.params.empresaId}/alertas`, query: to.query }),
  },

  {
    path: "/app/:empresaId/alertas",
    name: "AppAlertas",
    component: routeViewLoaders.alertas,
    meta: {
      preloadKey: "alertas",
      requiresFunction: {
        id: "assets-view",
        permission: "view",
      },
    },
  },

  // ==================
  // LEGACY / REDIRECCIONES
  // ==================
  {
    path: "/dashboard",
    redirect: "/activos",
  },
  {
    path: "/admin",
    redirect: "/activos",
  },
  {
    path: "/admin/:pathMatch(.*)*",
    redirect: "/activos",
  },
  {
    path: "/app/:empresaId/dashboard",
    redirect: (to) => `/app/${to.params.empresaId}/activos`,
  },
  {
    path: "/reportes",
    redirect: "/informes",
  },
  {
    path: "/app/:empresaId/reportes",
    redirect: (to) => `/app/${to.params.empresaId}/informes`,
  },
  {
    path: "/app/:empresaId/can",
    redirect: (to) => `/app/${to.params.empresaId}/activos`,
  },
  {
    path: "/app/:empresaId/ranking",
    redirect: (to) => `/app/${to.params.empresaId}/activos`,
  },

  /*
   * CONFIGURACION SIN SECCION Y SIN EMPRESA.
   *
   * `/app/<empresa>/configuracion` y `/configuracion[/<seccion>]` no son
   * direcciones que la plataforma genere: son las que alguien escribe o
   * recorta de una que le mandaron. Las resuelve el guard, que es el
   * unico que sabe que empresa y que permisos tiene este usuario -- un
   * `redirect` estatico tendria que elegir una seccion a ciegas y
   * mandaria a «sin acceso» a la mitad de la gente.
   *
   * La forma larga de cada seccion se arma igual que la de `/activos` y
   * `/mantenciones`, con la ultima empresa accesible.
   */
  {
    path: "/configuracion",
    name: "Configuracion",
    component: routeViewLoaders.noAccess,
  },
  {
    path: "/configuracion/:seccion",
    name: "ConfiguracionSeccion",
    component: routeViewLoaders.noAccess,
  },
  {
    path: "/app/:empresaId/configuracion",
    name: "AppConfiguracion",
    component: routeViewLoaders.noAccess,
  },

  // ==================
  // CATCH ALL
  // ==================
  {
    path: "/:pathMatch(.*)*",
    redirect: "/activos",
  },
]

// ==================
// ROUTER
// ==================
const router = createRouter({
  history: createWebHistory(),
  routes,
})

router.beforeEach(async (to, from) => {
  // Si se desplego otra version mientras la pestaña estaba abierta, esta
  // navegacion se hace como carga completa: si no, el menu abre la
  // pantalla de la version vieja (ver `staleBuildReload.js`).
  if (from !== START_LOCATION && (await versionServidaEsOtra())) {
    window.location.assign(to.fullPath)
    return false
  }

  // Sin esto, recargar la pagina manda al login a alguien con
  // cookie valida: el guard corre antes de saber si hay sesion.
  await sesionLista
  const { isAuthenticated, isPlatformAdmin, defaultAuthenticatedRoute } = useAuthSession()
  const {
    accessibleCompanies,
    canAccessCompany,
    canAccessModule,
    canAccessFunction,
    canViewUsers,
  } = useAccessControl()

  if (to.meta.public) {
    return isAuthenticated.value ? defaultAuthenticatedRoute.value : true
  }

  if (!isAuthenticated.value) {
    return {
      name: "Login",
      query: {
        redirect: to.fullPath,
      },
    }
  }

  if (to.path === "/activos") {
    const targetCompany = getLastAccessibleAssetsCompany({
      accessibleCompanies,
      canAccessModule,
    })

    if (targetCompany) {
      return `/app/${targetCompany.id}/activos`
    }

    return isPlatformAdmin.value
      ? {
          name: "CompanyManagement",
        }
      : {
          name: "NoAccess",
        }
  }

  if (to.path === "/mantenciones") {
    const targetCompany = getLastAccessibleMaintenanceCompany({
      accessibleCompanies,
      canAccessFunction,
    })

    if (targetCompany) {
      return `/app/${targetCompany.id}/mantenciones`
    }
  }

  /*
   * CONFIGURACION SIN SECCION O SIN EMPRESA. Las tres rutas que caen aca
   * no dibujan nada: existen para que una direccion recortada o escrita
   * a mano llegue a la pantalla en vez de al catch-all, que manda a
   * Activos y hace parecer que la configuracion no existe.
   */
  if (
    to.name === "Configuracion" ||
    to.name === "ConfiguracionSeccion" ||
    to.name === "AppConfiguracion"
  ) {
    const empresaDeLaRuta = to.params.empresaId ? String(to.params.empresaId) : ""

    const empresa =
      empresaDeLaRuta && canAccessCompany(empresaDeLaRuta)
        ? { id: empresaDeLaRuta }
        : getLastAccessibleAssetsCompany({
            accessibleCompanies,
            canAccessModule,
          })

    const destino = empresa
      ? resolverConfiguracion({
          seccionPedida: to.params.seccion,
          empresaId: empresa.id,
          canAccessFunction,
          isPlatformAdmin: isPlatformAdmin.value,
        })
      : ""

    return (
      destino || {
        name: "NoAccess",
      }
    )
  }

  if (to.meta.requiresPlatformAdmin && !isPlatformAdmin.value) {
    return defaultAuthenticatedRoute.value === to.fullPath
      ? {
          name: "NoAccess",
        }
      : defaultAuthenticatedRoute.value
  }

  const companyId = to.params.empresaId

  if (companyId && !canAccessCompany(companyId)) {
    return defaultAuthenticatedRoute.value === to.fullPath
      ? {
          name: "NoAccess",
        }
      : defaultAuthenticatedRoute.value
  }

  if (to.meta.requiresModule && !canAccessModule(to.meta.requiresModule, companyId)) {
    return {
      name: "NoAccess",
    }
  }

  if (to.meta.requiresUserManagementView && !canViewUsers.value) {
    return defaultAuthenticatedRoute.value === to.fullPath
      ? {
          name: "NoAccess",
        }
      : defaultAuthenticatedRoute.value
  }

  if (to.meta.requiresFunction) {
    const functionAccess = to.meta.requiresFunction

    const canEnter = canAccessFunction(
      functionAccess.id,
      companyId || null,
      functionAccess.permission || "view",
    )

    if (!canEnter) {
      return {
        name: "NoAccess",
      }
    }
  }

  if (companyId) {
    persistLastCompanyId(companyId)
  }

  return true
})

export default router
