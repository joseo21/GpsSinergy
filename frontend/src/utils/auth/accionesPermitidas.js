/**
 * QUE ACCIONES PUEDE HACER EL USUARIO EN ESTA EMPRESA, con el MISMO
 * permiso que exige la API para cada una (11-11-2026).
 *
 * La regla de la plataforma: una accion que la API va a rechazar no se
 * muestra. Hasta esa fecha un Visualizador --solo «view»-- veia «Nuevo»,
 * «Editar», «Eliminar» y «Programar» en los informes, «Importar» en las
 * geocercas y «Las reglas» en la bandeja, y al apretarlos recibia un 403.
 * Lo encontro la verificacion en produccion con el usuario verificador.
 *
 * La tabla esta escrita contra los `exigir_permiso` de `api/main.py`:
 *
 *     POST   /api/report-templates          reports-templates:create
 *     PATCH  /api/report-templates/{id}     reports-templates:edit
 *     DELETE /api/report-templates/{id}     reports-templates:delete
 *     POST   /api/report-schedules          reports-execute:execute
 *     DELETE /api/report-schedules/{id}     reports-execute:execute
 *     POST   /api/geofences, /import        geofences-manage:create
 *     PATCH  /api/geofences/{id}            geofences-manage:edit
 *     DELETE /api/geofences/{id}            geofences-manage:delete
 *     /api/reglas-evento (configurar)       assets-manage:edit
 *     POST   /api/command                   assets-command:execute
 *     PUT    /api/limites-velocidad/{tipo}  assets-manage:edit
 *     POST   /api/conductores               drivers-manage:create
 *     PATCH  /api/conductores/{id}          drivers-manage:edit (datos)
 *            /renovaciones                  drivers-manage:edit
 *     PATCH  ... {activo}                   drivers-manage:delete (baja)
 *     PUT    /api/combustible/{tipo}        assets-manage:edit
 *     POST   /api/asset-tags                assets-manage:create
 *     PATCH  /api/asset-tags/{id}           assets-manage:edit
 *     DELETE /api/asset-tags/{id}           assets-manage:delete
 *     POST   /api/offline/consultas, notas  unreported-manage:create
 *            (editar y borrar: la API manda `canEdit`/`canDelete` por
 *            registro -- el autor con edit, cualquiera con delete)
 *     PATCH  /api/companies/{id}/contacto   companies-manage:edit
 *
 * Si un endpoint cambia de permiso, esta tabla cambia con el: la pantalla
 * no puede tener su propia idea de quien puede que.
 */
export const ACCIONES = {
  plantillaCrear: ["reports-templates", "create"],
  plantillaEditar: ["reports-templates", "edit"],
  plantillaBorrar: ["reports-templates", "delete"],
  programar: ["reports-execute", "execute"],
  geocercaCrear: ["geofences-manage", "create"],
  geocercaEditar: ["geofences-manage", "edit"],
  geocercaBorrar: ["geofences-manage", "delete"],
  configurarReglas: ["assets-manage", "edit"],
  enviarComandos: ["assets-command", "execute"],
  limitesEditar: ["assets-manage", "edit"],
  // «Considerar sin reporte después de» (Ajustes avanzados, 11-12-2026):
  // PUT /api/sin-reporte/umbral.
  umbralSinReporteEditar: ["assets-manage", "edit"],
  etiquetaCrear: ["assets-manage", "create"],
  etiquetaEditar: ["assets-manage", "edit"],
  etiquetaBorrar: ["assets-manage", "delete"],
  // Administracion (paquete 6): `exigir_permiso` de POST, PATCH y
  // PUT .../permissions de /api/users, y la exportacion de la auditoria.
  usuarioCrear: ["users-create", "create"],
  usuarioEditar: ["users-edit", "edit"],
  usuarioPermisos: ["users-permissions", "edit"],
  auditoriaExportar: ["audit-view", "export"],
  // Conductores (paquete 8): dar de baja y reactivar piden `delete`; el
  // Excel y el PDF salen de lo que ya se ve, con su permiso de exportar.
  conductorCrear: ["drivers-manage", "create"],
  conductorEditar: ["drivers-manage", "edit"],
  conductorBaja: ["drivers-manage", "delete"],
  conductoresExportar: ["drivers-view", "export"],
  // Sin reporte (0065): registrar consultas, notas y fallas; y el contacto
  // de la empresa, desde Administración → Empresas.
  sinReporteRegistrar: ["unreported-manage", "create"],
  empresaContactoEditar: ["companies-manage", "edit"],
  // «Ver recorrido» de la bandeja abre el itinerario de Flota, que se
  // ofrece con la misma funcion que la solapa Itinerarios.
  verRecorrido: ["assets-itinerary", "view"],
  // DELETE /api/assets/{id}: el menu contextual de Flota.
  activoBorrar: ["assets-manage", "delete"],
  // MANTENCIONES (01-12-2026): la API pide `maintenance-manage` con create
  // (tipos, planes, OT y costos), edit (editar, iniciar, cerrar, renovar,
  // evidencias) y delete (borrar planes y OT). Su pantalla escribe con flujos
  // que usan las tres, asi que ofrece escribir solo con las tres.
  mantencionCrear: ["maintenance-manage", "create"],
  mantencionEditar: ["maintenance-manage", "edit"],
  mantencionBorrar: ["maintenance-manage", "delete"],
}

/*
 * SOLO LA CUENTA DE PLATAFORMA (17-12-2026). No es un permiso que se pueda
 * conceder a un rol: la API mira `isPlatformAdmin`. Eliminar una empresa
 * (POST /api/companies/{id}/eliminacion).
 */
export const SOLO_PLATAFORMA = ["empresaEliminar"]

/**
 * `canAccessFunction(funcion, empresa, accion)` es la de `useAccessControl`,
 * que ya deja pasar todo a la cuenta de plataforma.
 */
export const accionesPermitidas = (canAccessFunction, companyId = null, { esPlataforma = false } = {}) => ({
  ...Object.fromEntries(
    Object.entries(ACCIONES).map(([clave, [funcion, accion]]) => [
      clave,
      Boolean(canAccessFunction?.(funcion, companyId || null, accion)),
    ]),
  ),
  ...Object.fromEntries(SOLO_PLATAFORMA.map((clave) => [clave, Boolean(esPlataforma)])),
})
