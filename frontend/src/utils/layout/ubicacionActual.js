/*
 * LO QUE DICE LA CABECERA: DONDE ESTAS (rediseño, 10-11-2026).
 *
 * Arriba la empresa --o «Vista actual» si la pantalla no es de una--, y
 * debajo, destacado, el MODULO. Antes decia «Empresa actual» y el nombre
 * de la empresa, y el modulo no aparecia en ninguna parte de la pantalla.
 *
 * Los nombres son los nuestros: «Flota», «Informes», «Sin reporte». Los
 * de configuracion salen de la lista unica de secciones, la misma que
 * leen el menu y la pantalla.
 */
import { SECCIONES_DE_CONFIGURACION } from "../../composables/configuracion/useConfiguracionSections.js"

/** Donde el rotulo corto de la seccion no alcanza para titular la pantalla. */
const TITULO_DE_SECCION = {
  alertas: "Alertas y reglas",
  variables: "Variables calculadas",
  avanzado: "Ajustes avanzados",
}

const POR_RUTA = {
  Activos: "Flota",
  AppActivos: "Flota",
  Offline: "Sin reporte",
  AppOffline: "Sin reporte",
  Reports: "Informes",
  AppReports: "Informes",
  AppAlertas: "Alertas",
  AppReglasPrevia: "Reglas de alerta",
  AppAvanzadoPrevia: "Ajustes avanzados",
  AppLimitesPrevia: "Límites",
  AppEtiquetasPrevia: "Etiquetas",
  AppVariablesPrevia: "Variables calculadas",
  Maintenance: "Mantenciones",
  AppMaintenance: "Mantenciones",
  Audit: "Auditoría",
  AppAudit: "Auditoría",
  CompanyManagement: "Empresas",
  AppCompanyManagement: "Empresas",
  UserManagement: "Usuarios",
  AppUserManagement: "Usuarios",
  AppConductores: "Conductores",
}

/** El nombre del modulo de una ruta, por el `name` de la ruta. */
export const tituloDelModulo = (nombreDeRuta) => {
  const nombre = String(nombreDeRuta || "")

  if (POR_RUTA[nombre]) return POR_RUTA[nombre]

  const seccion = SECCIONES_DE_CONFIGURACION.find(
    (x) => nombre.toLowerCase() === `appconfiguracion${x.clave}`,
  )

  if (seccion) return TITULO_DE_SECCION[seccion.clave] || seccion.rotulo

  return ""
}

/** La linea de arriba: la empresa de la ruta, o «Vista actual». */
export const rotuloDeContexto = (nombreDeEmpresa) => {
  return String(nombreDeEmpresa || "").trim() || "Vista actual"
}
