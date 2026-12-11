/**
 * LAS CUATRO PANTALLAS DE CONFIGURACION, EN UNA SOLA LISTA.
 *
 * Hasta el 20-10-2026 esto eran cuatro solapas del panel de Flota, y la
 * lista estaba escrita CINCO veces: en `useFleetPanelSections`, en
 * `useActivosPermissions`, en `useActivosFilters`, en el default de
 * `FleetListPanel` y en `ALLOWED_SIDEBAR_SECTIONS` del espacio de
 * trabajo. Cinco copias de la misma lista es cinco oportunidades de que
 * una pantalla se ofrezca donde no se puede abrir -- y ya habia pasado:
 * «Limites» estaba en dos de las cinco y la solapa no aparecia, asi que
 * la pantalla era INALCANZABLE desde la interfaz.
 *
 * Ahora la lista vive aca y la leen los dos unicos lugares que la
 * necesitan: el menu principal (que decide que entrada dibuja) y la
 * vista de configuracion (que decide que panel monta y arma su barra de
 * secciones). Si se separan, se separan en un archivo.
 *
 * `permiso` es una FUNCION de los permisos ya calculados y no un texto,
 * porque las cuatro no se deciden igual: dos son del administrador de
 * plataforma --y eso no es un permiso que se pueda conceder-- y dos
 * salen de `assets-manage`.
 *
 * Y esconder una entrada NO ES SEGURIDAD: el candado de cada una esta en
 * la API (`exigir_admin_plataforma` o `exigir_permiso`). Esto decide lo
 * que se OFRECE.
 */

/**
 * `clave` es la que viajaba en el espacio de trabajo guardado cuando
 * esto era una solapa, asi que no se puede cambiar: es la que mira la
 * redireccion de `useActivosWorkspacePersistence`.
 */
export const SECCIONES_DE_CONFIGURACION = [
  {
    clave: "limites",
    ruta: "limites",
    rotulo: "Límites",
    titulo: "Límites de la flota",
    /*
     * `assets-manage:edit` y no `reports-view`, que era lo que pedia la
     * solapa. Lo decide la API: leer los limites pide `assets-view` y
     * GUARDARLOS pide `assets-manage:edit`, asi que con `reports-view`
     * un usuario de informes sin flota veia la pantalla y recibia 403 al
     * guardar, y uno de flota sin informes no la veia aunque podia
     * usarla. Se ofrece a quien la puede usar.
     */
    puede: ({ canManageAssets }) => Boolean(canManageAssets),
    descripcion:
      "La velocidad máxima por tipo de vehículo y el consumo con el motor detenido. " +
      "Es lo que los informes usan cuando no se escribe otro valor al ejecutarlos.",
  },
  {
    clave: "etiquetas",
    ruta: "etiquetas",
    rotulo: "Etiquetas",
    titulo: "Etiquetas de activos",
    puede: ({ canViewAssetTags }) => Boolean(canViewAssetTags),
    descripcion:
      "Cómo se agrupan los vehículos para filtrarlos y para acotar lo que ve cada usuario.",
  },
  {
    clave: "alertas",
    ruta: "alertas",
    rotulo: "Alertas",
    titulo: "Alertas y reglas de evento",
    /*
     * `assets-manage:edit`, el mismo que Limites, y NO `reports-rules`.
     * Una regla configura la operacion de la flota: decide por que cosas
     * se avisa. MIRAR lo que disparo es otra cosa y vive en Operacion
     * con `assets-view` -- la misma division que los umbrales de
     * informe.
     */
    puede: ({ canManageAssets }) => Boolean(canManageAssets),
    descripcion:
      "Por qué cosas avisa la plataforma. Una regla no vuelve a medir: lee los episodios " +
      "que un detector ya produjo, así que la alerta y el informe no pueden discrepar.",
  },
  {
    clave: "variables",
    ruta: "variables",
    rotulo: "Variables",
    titulo: "Variables calculadas",
    soloPlataforma: true,
    puede: ({ isPlatformAdmin }) => Boolean(isPlatformAdmin),
    descripcion:
      "Un nombre nuevo cuyo valor sale de una fórmula sobre lo que el equipo ya mandó.",
  },
  {
    clave: "avanzado",
    ruta: "avanzado",
    rotulo: "Avanzado",
    titulo: "Ajustes avanzados",
    /*
     * DESDE EL 11-12-2026 TAMBIEN LA ABRE QUIEN ADMINISTRA LA FLOTA
     * (`assets-manage:edit`): tiene «Considerar sin reporte después de»,
     * que es de la empresa. Ve SOLO esa tarjeta; las calibraciones siguen
     * siendo de la cuenta de plataforma, en la pantalla y en la API.
     */
    puede: ({ isPlatformAdmin, canManageAssets }) => Boolean(isPlatformAdmin || canManageAssets),
    descripcion: "Las calibraciones que salieron de medir esta flota, no de una preferencia.",
  },
]

/** La ruta de una seccion para una empresa. Sin empresa no hay pantalla. */
export const rutaDeConfiguracion = (empresaId, ruta) => {
  const empresa = String(empresaId || "").trim()

  if (!empresa) return ""

  return `/app/${empresa}/configuracion/${ruta}`
}

/**
 * Las que este usuario puede abrir, con su ruta ya armada.
 *
 * Recibe los permisos ya calculados --no los calcula-- para que el menu
 * y la vista no puedan estar mirando dos cosas distintas.
 */
export const seccionesPermitidas = ({ empresaId, permisos = {} }) => {
  const empresa = String(empresaId || "").trim()

  if (!empresa) return []

  return SECCIONES_DE_CONFIGURACION.filter((seccion) => {
    return seccion.puede(permisos)
  }).map((seccion) => ({
    ...seccion,
    to: rutaDeConfiguracion(empresa, seccion.ruta),
  }))
}

/** La definicion de una seccion por su clave, o `null`. */
export const seccionDeConfiguracion = (clave) => {
  return (
    SECCIONES_DE_CONFIGURACION.find((seccion) => {
      return seccion.clave === String(clave || "")
    }) || null
  )
}
