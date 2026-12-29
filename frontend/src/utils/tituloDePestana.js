/*
 * EL TITULO DE LA PESTAÑA (29-12-2026, pedido de José): «GPS | SINERGYGROUP»,
 * y cada pantalla con su nombre delante («Alertas · GPS | SINERGYGROUP»). Los
 * nombres son los del menu; la configuracion de alertas se llama «Reglas de
 * alerta» para no confundirse con la Bandeja. Una ruta que no esta aca lleva
 * solo la marca.
 */
export const MARCA = "GPS | SINERGYGROUP"

const NOMBRE_DE_RUTA = {
  Login: "Iniciar sesión",
  NoAccess: "Sin acceso",
  Activos: "Flota",
  AppActivos: "Flota",
  Reports: "Informes",
  AppReports: "Informes",
  AppAlertas: "Alertas",
  Offline: "Sin reporte",
  AppOffline: "Sin reporte",
  Audit: "Auditoría",
  AppAudit: "Auditoría",
  Maintenance: "Mantenciones",
  AppMaintenance: "Mantenciones",
  AppConductores: "Conductores",
  UserManagement: "Usuarios",
  AppUserManagement: "Usuarios",
  CompanyManagement: "Empresas",
  AppCompanyManagement: "Empresas",
  AppConfiguracionLimites: "Límites",
  AppConfiguracionEtiquetas: "Etiquetas",
  AppConfiguracionAlertas: "Reglas de alerta",
  AppConfiguracionVariables: "Variables",
  AppConfiguracionAvanzado: "Ajustes avanzados",
}

export const tituloDePestana = (nombreDeRuta) => {
  const nombre = NOMBRE_DE_RUTA[String(nombreDeRuta || "")]
  return nombre ? `${nombre} · ${MARCA}` : MARCA
}
