/*
 * LO QUE LA AUDITORIA DICE DE CADA REGISTRO (paquete 6, 11-11-2026).
 *
 * El servidor guarda `modulo` y `accion` como claves («alertas»,
 * «alerta_atender_masiva») y la pantalla las tiene que decir en
 * castellano. Hasta esta fecha habia DOS diccionarios y ninguno servia:
 *
 *   el del adaptador   conocia seis modulos de los doce que escriben, asi
 *                      que «alertas», «workspaces» o «mantenciones» salian
 *                      crudos
 *   el de la pantalla  estaba escrito para el registro LOCAL de antes
 *                      («user:create», «geofence:update»), que el servidor
 *                      nunca escribio: no calzaba con ninguna fila
 *
 * Y la categoria «Fallidos» contaba `status === "failed"` mientras el
 * adaptador marcaba los fallidos como `"error"`: el contador decia 0 con
 * intentos de ingreso fallidos en la lista.
 *
 * Ahora es UNA tabla, la lee el adaptador y la pantalla no traduce nada.
 * La prueba exige un titulo para cada par que `api/main.py` escribe.
 */

import { getAssetTypeOption } from "../activos/assetTypeOptions.js"
import { formatearDia } from "../formatoHora.js"

export const MODULOS = {
  auth: "Sesión",
  users: "Usuarios",
  companies: "Empresas",
  assets: "Activos",
  activos: "Activos",
  geofences: "Geocercas",
  alertas: "Alertas",
  reportes: "Informes",
  workspaces: "Vistas",
  maintenance: "Mantenciones",
  mantenciones: "Mantenciones",
  conductores: "Conductores",
  sin_reporte: "Sin reporte",
  // Los ids de modulo del catalogo de permisos, que aparecen en el detalle
  // de un cambio de permisos («modulos apagados»).
  reports: "Informes",
  drivers: "Conductores",
  configuracion: "Configuración",
  correo: "Correo",
  correo_alta: "Correo",
  audit: "Auditoría",
  auditoria: "Auditoría",
  variables: "Variables calculadas",
  plataforma: "Plataforma",
}

/*
 * `sensible`: lo que conviene mirar aunque haya salido bien -- quien
 * cambio permisos, quien borro, quien atendio mil alertas de un golpe.
 * `fallido`: no salio. `acceso`: cambia quien puede hacer que.
 */
const ACCIONES = {
  "auth/login": { titulo: "Inicio de sesión" },
  "auth/login_fallido": { titulo: "Intento de ingreso fallido", fallido: true },
  "auth/cambio_password": { titulo: "Cambio de contraseña", acceso: true },
  "auth/reuso_token_revocado": { titulo: "Sesión revocada reutilizada", fallido: true, sensible: true },
  // 17-12-2026: los intentos con un correo que no existe se anotan SIN lo
  // escrito, y el bloqueo por intentos fallidos funciona desde ese día.
  "auth/login_desconocido": { titulo: "Intento con un correo desconocido", fallido: true },
  "auth/login_bloqueado": { titulo: "Intento con la cuenta bloqueada", fallido: true, sensible: true },
  "auth/logout": { titulo: "Cierre de sesión" },

  "users/crear": { titulo: "Usuario creado", acceso: true },
  "users/editar": { titulo: "Usuario editado", acceso: true },
  "users/eliminar": { titulo: "Usuario eliminado", acceso: true, sensible: true },
  "users/permisos": { titulo: "Permisos actualizados", acceso: true, sensible: true },
  "users/desbloquear": { titulo: "Cuenta desbloqueada", acceso: true, sensible: true },
  // Multiempresa (22-12-2026): los accesos de una persona a cada empresa.
  "users/acceso_agregar": { titulo: "Acceso a una empresa agregado", acceso: true, sensible: true },
  "users/acceso_cambiar": { titulo: "Acceso a una empresa cambiado", acceso: true, sensible: true },
  "users/acceso_quitar": { titulo: "Acceso a una empresa quitado", acceso: true, sensible: true },

  "companies/crear": { titulo: "Empresa creada" },
  "companies/editar": { titulo: "Ficha de la empresa editada" },
  "companies/suspender": { titulo: "Empresa suspendida", sensible: true },
  "companies/reactivar": { titulo: "Empresa reactivada", sensible: true },
  "companies/eliminar": { titulo: "Empresa eliminada", sensible: true },
  "companies/contacto": { titulo: "Contacto de la empresa cambiado" },

  "assets/comando": { titulo: "Comando enviado al equipo", sensible: true },
  "activos/actualizar": { titulo: "Ruta esperada guardada" },
  "activos/crear": { titulo: "Ruta esperada creada" },
  "activos/borrar": { titulo: "Ruta esperada eliminada", sensible: true },
  "activos/activo_crear": { titulo: "Activo creado" },
  "activos/lectura_inicial_importar": { titulo: "Lectura inicial cargada por planilla" },
  "activos/activo_editar": { titulo: "Activo editado" },
  "activos/activo_eliminar": { titulo: "Activo dado de baja", sensible: true },
  "activos/sensores_guardar": { titulo: "Sensores del vehículo cambiados" },
  "activos/sensores_copiar": { titulo: "Sensores copiados a otros vehículos" },
  "activos/etiqueta_crear": { titulo: "Etiqueta creada", etiqueta: true },
  "activos/etiqueta_editar": { titulo: "Etiqueta editada", etiqueta: true },
  "activos/etiqueta_eliminar": { titulo: "Etiqueta eliminada", etiqueta: true, sensible: true },
  "activos/grupo_crear": { titulo: "Grupo de vehículos creado" },
  "activos/grupo_editar": { titulo: "Grupo de vehículos editado" },
  "activos/grupo_eliminar": { titulo: "Grupo de vehículos eliminado", sensible: true },

  // Los guardados de Configuración (12-11-2026): quién, cuándo, antes y después.
  "configuracion/limite_velocidad": { titulo: "Límite de velocidad cambiado" },
  "configuracion/consumo_detenido": { titulo: "Consumo con motor detenido cambiado" },
  "configuracion/ajustes_avanzados": { titulo: "Ajustes avanzados cambiados", sensible: true },
  // Ajustes avanzados -> «Considerar sin reporte después de» (11-12-2026).
  "configuracion/umbral_sin_reporte": { titulo: "Umbral de sin reporte cambiado" },
  "configuracion/iconos_personalizados": { titulo: "Íconos y colores personalizados encendidos o apagados" },

  "conductores/crear": { titulo: "Conductor dado de alta" },
  "conductores/editar": { titulo: "Datos del conductor editados" },
  "conductores/renovar_licencia": { titulo: "Licencia renovada" },
  "conductores/dar_de_baja": { titulo: "Conductor dado de baja", sensible: true },
  "conductores/reactivar": { titulo: "Conductor reactivado" },
  // 0066 (17-11-2026): fotos, comprobantes y correcciones de la licencia.
  "conductores/archivo_subir": { titulo: "Archivo de la licencia agregado" },
  "conductores/archivo_borrar": { titulo: "Archivo de la licencia eliminado", sensible: true },
  "conductores/corregir_licencia": { titulo: "Licencia corregida", sensible: true },
  "conductores/eliminar_definitivo": { titulo: "Conductor eliminado definitivamente", sensible: true },

  // Sin reporte (0065, 17-11-2026): lo que se registra de un equipo callado.
  "sin_reporte/consulta_registrar": { titulo: "Consulta registrada" },
  "sin_reporte/consulta_editar": { titulo: "Consulta editada" },
  "sin_reporte/consulta_borrar": { titulo: "Consulta eliminada", sensible: true },
  "sin_reporte/nota_registrar": { titulo: "Nota registrada" },
  "sin_reporte/nota_editar": { titulo: "Nota editada" },
  "sin_reporte/nota_borrar": { titulo: "Nota eliminada", sensible: true },
  "sin_reporte/falla_registrar": { titulo: "Falla registrada" },
  "sin_reporte/falla_editar": { titulo: "Falla editada" },
  "sin_reporte/falla_borrar": { titulo: "Falla eliminada", sensible: true },

  "geofences/crear": { titulo: "Geocerca creada" },
  "geofences/editar": { titulo: "Geocerca editada" },
  "geofences/eliminar": { titulo: "Geocerca eliminada", sensible: true },
  "geofences/importar": { titulo: "Geocercas importadas" },
  // La escribe db/herramientas/limpiar_geocercas_duplicadas.py, no la API.
  "geofences/limpiar_duplicados": { titulo: "Limpieza de geocercas duplicadas", sensible: true },
  "geofences/grupo_eliminar": { titulo: "Grupo de geocercas eliminado", sensible: true },
  "geofences/grupo_crear": { titulo: "Grupo de geocercas creado" },
  "geofences/grupo_renombrar": { titulo: "Grupo de geocercas renombrado" },

  "alertas/alerta_atender": { titulo: "Alerta atendida" },
  "alertas/alerta_atender_masiva": { titulo: "Alertas atendidas en conjunto", sensible: true },
  "alertas/regla_crear": { titulo: "Regla creada" },
  "alertas/regla_editar": { titulo: "Regla editada" },
  "alertas/regla_activar": { titulo: "Regla activada" },
  "alertas/regla_desactivar": { titulo: "Regla desactivada" },
  "alertas/regla_eliminar": { titulo: "Regla eliminada", sensible: true },
  "alertas/regla_retroactivo": { titulo: "Cálculo retroactivo pedido" },
  "alertas/regla_retroactivo_cancelar": { titulo: "Cálculo retroactivo cancelado" },

  "reportes/reporte_generar": { titulo: "Informe generado" },
  "reportes/reporte_programado": { titulo: "Informe programado generado" },
  "reportes/reporte_eliminar": { titulo: "Informe eliminado" },
  "reportes/plantilla_guardar": { titulo: "Plantilla guardada" },
  "reportes/plantilla_editar": { titulo: "Plantilla editada" },
  "reportes/plantilla_eliminar": { titulo: "Plantilla eliminada" },
  "reportes/programacion_guardar": { titulo: "Programación guardada" },
  "reportes/informe_segundo_plano": { titulo: "Informe encargado en segundo plano" },
  "reportes/programacion_editar": { titulo: "Programación editada" },
  "reportes/programacion_eliminar": { titulo: "Programación eliminada" },

  "workspaces/crear": { titulo: "Vista creada" },
  "workspaces/actualizar": { titulo: "Vista guardada" },
  "workspaces/borrar": { titulo: "Vista eliminada" },

  "maintenance/ordenar-tipos": { titulo: "Tipos de mantención reordenados" },
  "mantenciones/ot_crear": { titulo: "Orden de trabajo creada" },
  "mantenciones/ot_editar": { titulo: "Orden de trabajo editada" },
  "mantenciones/ot_eliminar": { titulo: "Orden de trabajo eliminada", sensible: true },
  "mantenciones/plan_crear": { titulo: "Plan de mantención creado" },
  "mantenciones/plan_editar": { titulo: "Plan de mantención editado" },
  "mantenciones/plan_eliminar": { titulo: "Plan de mantención eliminado", sensible: true },
  "mantenciones/plan_lote": { titulo: "Planes de mantención creados en lote" },
  "mantenciones/tipo_crear": { titulo: "Tipo de mantención creado" },
  "mantenciones/tipo_editar": { titulo: "Tipo de mantención editado" },
  "mantenciones/tipo_eliminar": { titulo: "Tipo de mantención eliminado" },
  "mantenciones/tipo_copiar": { titulo: "Tipo de fábrica copiado para la empresa" },
  "mantenciones/costo_agregar": { titulo: "Costo agregado" },
  "mantenciones/costo_eliminar": { titulo: "Costo eliminado" },
  "mantenciones/evidencia_subir": { titulo: "Evidencia subida" },
  "mantenciones/evidencia_borrar": { titulo: "Evidencia eliminada", sensible: true },
  "mantenciones/ot_cerrar": { titulo: "Orden de trabajo cerrada" },
  "mantenciones/plan_renovar": { titulo: "Plan de mantención renovado" },

  "variables/variable_crear": { titulo: "Variable calculada creada" },
  "variables/variable_editar": { titulo: "Variable calculada editada" },
  "variables/variable_activar": { titulo: "Variable calculada activada" },
  "variables/variable_desactivar": { titulo: "Variable calculada desactivada" },
  "variables/variable_eliminar": { titulo: "Variable calculada eliminada", sensible: true },

  "plataforma/rechazado_ignorar": { titulo: "Equipo rechazado ignorado" },
  "plataforma/rechazado_volver": { titulo: "Equipo rechazado vuelto a mostrar" },

  // 17-12-2026: las exportaciones con datos personales (decisión del
  // usuario). Se anota qué, cuántas filas y con qué filtros; nunca el archivo.
  "conductores/exportar": { titulo: "Conductores exportados", sensible: true },
  "auditoria/exportar": { titulo: "Auditoría exportada", sensible: true },

  "correo/correo_configurar": { titulo: "Aviso por correo configurado" },
  "correo/correo_baja": { titulo: "Baja de avisos por correo" },
  "correo/direccion_reactivar": { titulo: "Dirección de correo reactivada" },
  "correo_alta/correo_suscripcion": { titulo: "Suscripción a avisos por correo" },
}

/** Palabras que hacen fallida a una accion que no esta en la tabla. */
const MARCAS_DE_FALLA = ["fallido", "revocado", "denegado", "invalido", "bloqueado"]

const conMayuscula = (texto) => texto.charAt(0).toUpperCase() + texto.slice(1)

/** El nombre del modulo, o la clave con mayuscula si es uno nuevo. */
export const nombreDeModulo = (modulo) => {
  const clave = String(modulo || "")

  return MODULOS[clave] || (clave ? conMayuscula(clave.replace(/[_-]+/g, " ")) : "Sistema")
}

/**
 * Que dice un registro. Una accion que la tabla no conoce NO sale cruda:
 * se escribe con espacios y el modulo adelante («Alertas · regla
 * retroactivo»), que se lee y avisa que falta su fila.
 */
export const textoDeAccion = (modulo, accion) => {
  const conocida = ACCIONES[`${modulo}/${accion}`]
  const texto = String(accion || "").toLowerCase()
  const fallido = conocida?.fallido ?? MARCAS_DE_FALLA.some((marca) => texto.includes(marca))

  return {
    titulo:
      conocida?.titulo ||
      `${nombreDeModulo(modulo)} · ${String(accion || "actividad").replace(/[_-]+/g, " ")}`,
    fallido,
    sensible: Boolean(conocida?.sensible),
    acceso: Boolean(conocida?.acceso),
    etiqueta: Boolean(conocida?.etiqueta),
    conocida: Boolean(conocida),
  }
}

/** Las claves que conoce la tabla, para la prueba. */
export const accionesConocidas = () => Object.keys(ACCIONES)

/*
 * EL NOMBRE DE LA ENTIDAD sale del detalle, no del id: «Geocerca 7» no
 * se puede leer y el servidor ya guarda el nombre en `detail`.
 */
const CLAVES_DE_NOMBRE = ["equipo", "name", "nombre", "email", "patente"]

/*
 * LA ENTIDAD CUANDO EL DETALLE NO TRAE NOMBRE (17-11-2026): antes salia
 * «device 111» o «maintenance_work_order 5», el tipo en ingles tal como lo
 * guarda la base.
 */
const ENTIDADES = {
  device: "Equipo",
  geofence: "Geocerca",
  geofence_group: "Grupo de geocercas",
  user: "Usuario",
  role: "Rol",
  company: "Empresa",
  conductor: "Conductor",
  alerta: "Alerta",
  regla: "Regla",
  regla_evento: "Regla",
  workspace: "Vista",
  report_run: "Informe",
  report_template: "Plantilla",
  report_schedule: "Programación",
  asset_tag: "Etiqueta",
  vehicle_group: "Grupo de vehículos",
  maintenance_work_order: "Orden de trabajo",
  maintenance_plan: "Plan de mantención",
  maintenance_plan_type_order: "Tipos de mantención",
  correo_suscripcion: "Suscripción",
  correo_supresion: "Dirección de correo",
  "ruta esperada": "Ruta esperada",
  tipo_vehiculo: "Tipo de vehículo",
  session: "Sesión",
  empresa: "Empresa",
  maintenance_evidence: "Evidencia",
  variable_calculada: "Variable calculada",
  imei: "Equipo rechazado",
  exportacion: "Exportación",
}

/** El tipo de registro en castellano («device» -> «Equipo»), o nada: un
 * código en inglés no se muestra. */
export const nombreDeTipoDeEntidad = (tipo) => ENTIDADES[tipo] || ""

/** El tipo de vehículo por su nombre, o la clave si no es un tipo conocido: no se inventa. */
export const nombreDeTipo = (tipo) => getAssetTypeOption(tipo)?.value === tipo ? getAssetTypeOption(tipo).label : String(tipo ?? "")

export const nombreDeEntidad = (registro = {}, nombreDeActivo = () => "") => {
  const detalle = registro.detail && typeof registro.detail === "object" ? registro.detail : {}
  // Los guardados de Configuración: el tipo por su nombre, y los ajustes
  // de la empresa no tienen otra entidad que decir que el título.
  if (registro.entityType === "tipo_vehiculo") return nombreDeTipo(registro.entityId)
  if (registro.module === "configuracion" && registro.entityType === "empresa") return ""
  const clave = CLAVES_DE_NOMBRE.find((k) => detalle[k])

  if (clave) return String(detalle[clave])
  if (registro.entityType === "device" && /^\d+$/.test(String(registro.entityId))) {
    const nombre = nombreDeActivo(registro.entityId)
    if (nombre) return nombre
  }
  if (registro.entityId === "varias") return `Varias (${ENTIDADES[registro.entityType]?.toLowerCase() || "registros"})`
  if (registro.entityId) {
    const tipo = ENTIDADES[registro.entityType] || "Registro"
    return /^\d+$/.test(String(registro.entityId)) ? `${tipo} n.º ${registro.entityId}` : tipo
  }

  return ""
}

/*
 * LAS CLAVES DEL DETALLE, en castellano. Lo que no esta aca se muestra
 * con su clave, porque el detalle es lo que el servidor dijo y esconder
 * un campo seria peor que mostrarlo con un nombre tecnico.
 */
const CAMPOS = {
  name: "Nombre",
  nombre: "Nombre",
  email: "Correo",
  cuantas: "Cantidad",
  accion: "Acción",
  otorgados: "Permisos otorgados",
  quitados: "Permisos quitados",
  modulosApagados: "Módulos apagados",
  alcances: "Alcances",
  ip: "Dirección IP",
  // 17-11-2026: todo lo que escribe `api/main.py`, en castellano.
  equipo: "Equipo",
  type: "Tipo",
  tipo: "Tipo de vehículo",
  radius: "Radio",
  groupName: "Grupo",
  assetIds: "Vehículos",
  campos: "Cambió",
  filtro: "Filtro",
  // 18-11-2026: la busqueda y el periodo de la bandeja, en «atender todas».
  buscar: "Búsqueda",
  periodo: "Período",
  elegidas: "Elegidas",
  estado: "Estado",
  regla: "Regla",
  dia: "Día",
  desde: "Desde",
  hasta: "Hasta",
  rut: "RUT",
  vence: "Vence",
  venciaAntes: "Vencía",
  renovadaEl: "Fecha de renovación",
  region: "Región",
  ciudad: "Ciudad",
  suspendidaDesde: "Suspendida desde",
  diasAviso: "Días de aviso",
  clases: "Clases",
  telefono: "Teléfono",
  notas: "Notas",
  command: "Comando",
  creadas: "Creadas",
  errores: "Con error",
  geocercas_sin_grupo: "Geocercas que quedaron sin grupo",
  equipos: "Vehículos",
  accesos_afectados: "Accesos afectados",
  activos: "Vehículos",
  permisos: "Permisos",
  filas: "Filas",
  error: "Error",
  activa: "Activa",
  modo: "Envío",
  hora: "Hora",
  destinatarios: "Destinatarios",
  via: "Por",
  typeIds: "Orden",
  activo: "Vehículo",
  numero: "Número",
  titulo: "Título",
  criterio: "Se mide por",
  roleId: "Rol",
  status: "Estado",
  alcance: "Alcance",
  situacion: "Situación",
  decision: "Revisión en terreno",
  dias_taller: "Días en taller",
  observacion: "Observación",
  persona: "Habló con",
  cargo: "Cargo",
  proxima_llamada: "Próxima llamada",
  resultado_visita: "Resultado de la visita",
  fecha_visita: "Fecha de la visita",
  autor: "La había registrado",
  texto: "Texto",
  contacto: "Contacto",
  archivo: "Archivo",
  reemplaza: "Reemplaza uno anterior",
  motivo: "Motivo",
  description: "Descripción",
  licencias: "Licencias borradas",
  archivos: "Fotos y comprobantes borrados",
  registrosAnonimizados: "Registros de Auditoría sin sus datos",
  // 17-12-2026: los campos de lo que se empezó a auditar ese día.
  imei: "IMEI",
  patente: "Patente",
  modelo: "Modelo del equipo",
  asset_type: "Tipo de vehículo",
  map_icon: "Ícono",
  conductor: "Conductor",
  sucursal: "Sucursal",
  marca: "Marca",
  modelo_vehiculo: "Modelo del vehículo",
  anio: "Año",
  vin: "VIN",
  color: "Color",
  sim: "SIM",
  no_mide_motor: "No mide el motor",
  ralenti_operativo: "Ralentí operativo",
  capacidad_estanque_l: "Capacidad del estanque (L)",
  etiquetas: "Etiquetas",
  destinos: "Copiado a",
  nombres: "Nombres copiados",
  rangos: "Rangos copiados",
  tipoDeArchivo: "Tipo de archivo",
  bytes: "Tamaño (bytes)",
  orden: "Orden",
  configuracion: "Configuración de la vista",
  predeterminada: "Vista predeterminada",
  compartidaCon: "Compartida con (personas)",
  empresa: "Empresa",
  clave: "Nombre interno",
  etiqueta: "Nombre para el cliente",
  unidad: "Unidad",
  formula: "Script",
  tabla: "Tabla de calibración",
  modelos: "Modelos",
  mostrarEnDetalle: "Mostrar en el detalle",
  desactivada: "Quedó desactivada",
  adjuntarPdf: "Adjuntar PDF",
  excluidos: "Quedaron fuera",
  formato: "Formato",
  filtros: "Filtros",
  bloqueadaHasta: "Bloqueada hasta",
  intentosFallidos: "Intentos fallidos",
}

/* Claves que son de la máquina y no le dicen nada a quien lee. */
const OCULTOS = new Set([
  "consulta", "registro", "anonimizado", "center", "color", "programacion", "updated_at", "password", "functions",
])

/*
 * LOS VALORES QUE SON CÓDIGOS, por campo. Lo que no está acá se muestra
 * tal cual: es lo que la persona escribió (un nombre, una observación).
 */
const SITUACIONES = {
  working: "está funcionando",
  not_in_use: "sin uso",
  workshop: "en taller",
  not_contacted: "no se logró contactar",
}
const DECISIONES = {
  pending: "pendiente de confirmar",
  field_review: "requiere revisión en terreno",
  no_visit: "no requiere por ahora",
}
const VALORES = {
  type: { polygon: "polígono", circle: "círculo", route: "ruta" },
  situacion: SITUACIONES,
  situation: SITUACIONES,
  decision: DECISIONES,
  resultado_visita: { repaired: "falla corregida", pending: "requiere otra intervención", no_fault: "no se encontró falla" },
  accion: { vista: "la estoy viendo", contacto: "llamé al conductor", real: "era real", falsa: "falsa alarma", nota: "nota" },
  estado: { pendientes: "pendientes", sin_atender: "sin atender", en_curso: "en curso", cerrada: "atendida", historicas: "históricas" },
  status: { active: "activo", inactive: "inactivo", suspended: "suspendido" },
  alcance: { todos: "todos los vehículos", etiquetas: "por etiquetas" },
  criterio: { fecha: "fecha", kilometraje: "kilometraje", horometro: "horas de motor" },
  modo: { inmediato: "aviso inmediato", resumen: "resumen diario" },
  via: { enlace: "el enlace del correo", pantalla: "la plataforma", un_clic: "baja de un clic" },
  archivo: { frente: "foto del frente", reverso: "foto del reverso", comprobante: "comprobante" },
}

/* Los campos de una lista «campos» (qué cambió), con nombre de persona. */
const CAMPOS_CAMBIADOS = {
  nombre: "nombre",
  name: "nombre",
  parametros: "condición",
  tenant_id: "empresa",
  estado: "contenido",
  telefono: "teléfono",
  email: "correo",
  notas: "notas",
  descripcion: "descripción",
  description: "descripción",
  activa: "activa",
  nivel: "nivel",
  alcance: "alcance",
  horario: "horario",
  duracion_minima_s: "duración mínima",
  silencio_s: "silencio",
  diasAviso: "días de aviso",
}

const esFecha = (valor) => typeof valor === "string" && /^\d{4}-\d{2}-\d{2}$/.test(valor)
const esFechaHora = (valor) => typeof valor === "string" && /^\d{4}-\d{2}-\d{2}T/.test(valor)
const deClave = (texto) => (/^[a-z]+(_[a-z]+)+$/.test(texto) ? texto.replace(/_/g, " ") : texto)

/**
 * Un valor del detalle, legible. `nombreDeActivo` y `nombreDeRol` resuelven
 * ids que la base guarda (`asset-3`, un rol por número).
 */
// Los periodos de la bandeja (`PERIODOS_DE_BANDEJA` de la API).
const PERIODOS = { hoy: "hoy", ayer: "ayer", "7dias": "últimos 7 días" }

export const valorLegible = (clave, valor, ayudas = {}) => {
  const { nombreDeActivo = () => "", nombreDeRol = () => "" } = ayudas
  if (valor === null || valor === undefined || valor === "") return "vacío"
  if (typeof valor === "boolean") return valor ? "sí" : "no"
  const traducido = VALORES[clave]?.[valor]
  if (traducido) return traducido
  if (clave === "tipo") return nombreDeTipo(valor)
  if (clave === "radius") return `${Number(valor).toLocaleString("es-CL")} m`
  if (clave === "activo" || (typeof valor === "string" && /^asset-\d+$/.test(valor))) {
    const id = String(valor).replace(/^asset-/, "")
    return nombreDeActivo(id) || `vehículo n.º ${id}`
  }
  if (clave === "roleId") return nombreDeRol(valor) || `n.º ${valor}`
  if (clave === "periodo") return PERIODOS[valor] || deClave(String(valor))
  if (clave === "buscar") return `«${valor}»`
  if (clave === "modulosApagados" && Array.isArray(valor)) return valor.map(nombreDeModulo).join(", ")
  if (clave === "campos" && Array.isArray(valor))
    return valor.filter((c) => !OCULTOS.has(c)).map((c) => CAMPOS_CAMBIADOS[c] || deClave(String(c))).join(", ")
  if (clave === "assetIds" && Array.isArray(valor)) return String(valor.length)
  if (Array.isArray(valor)) return valor.map((v) => deClave(String(v)).replace(/-/g, " ")).join(", ")
  if (typeof valor === "object") {
    return Object.entries(valor)
      .filter(([, v]) => v !== null && v !== undefined && v !== "")
      .map(([k, v]) => `${nombreDeCampo(k).toLowerCase()} ${valorLegible(k, v, ayudas)}`)
      .join(", ")
  }
  if (esFecha(valor)) return formatearDia(valor)
  if (esFechaHora(valor)) return formatearDia(valor.slice(0, 10))
  return deClave(String(valor))
}

/**
 * Lo que cambió en una edición, en una frase por campo: «Situación: está
 * funcionando → en taller». Acepta `diferencias` (lo que escribe el
 * servidor desde el 17-11-2026) y el par viejo `antes`/`despues`, del que
 * se muestran SOLO los campos distintos.
 */
export const textoDeDiferencias = (detalle = {}, ayudas = {}) => {
  let lista = Array.isArray(detalle.diferencias) ? detalle.diferencias : null
  if (!lista && detalle.antes && detalle.despues && typeof detalle.antes === "object") {
    const claves = new Set([...Object.keys(detalle.antes), ...Object.keys(detalle.despues)])
    lista = [...claves]
      .filter((c) => JSON.stringify(detalle.antes[c] ?? "") !== JSON.stringify(detalle.despues[c] ?? ""))
      .map((c) => ({ campo: c, antes: detalle.antes[c], despues: detalle.despues[c] }))
  }
  if (!lista) return null
  if (!lista.length) return ["Sin cambios"]
  const NOMBRES = { situation: "situacion", observation: "observacion", contactedPerson: "persona",
    contactedRole: "cargo", workshopDays: "dias_taller", nextCallDate: "proxima_llamada",
    visitResult: "resultado_visita", visitDate: "fecha_visita" }
  return lista.map(({ campo, antes, despues }) => {
    const clave = NOMBRES[campo] || campo
    return `${nombreDeCampo(clave)}: ${valorLegible(clave, antes, ayudas)} → ${valorLegible(clave, despues, ayudas)}`
  })
}

/**
 * El detalle de un registro en frases cortas, sin códigos ni JSON. Lo que
 * ya dice la fila (el nombre de la entidad) no se repite.
 */
export const lineasDeDetalle = (detalle, ayudas = {}, yaDicho = "") => {
  if (!detalle || typeof detalle !== "object") return []
  const diferencias = textoDeDiferencias(detalle, ayudas)
  const resto = Object.entries(detalle)
    .filter(([clave]) => !OCULTOS.has(clave) && !["diferencias", "antes", "despues", "cambios"].includes(clave))
    .filter(([, valor]) => valor !== null && valor !== undefined && valor !== "")
    .filter(([, valor]) => !(Array.isArray(valor) && !valor.length))
    .filter(([, valor]) => String(valor) !== yaDicho)
    .map(([clave, valor]) => `${nombreDeCampo(clave)}: ${valorLegible(clave, valor, ayudas)}`)
  return [...resto, ...(diferencias || [])]
}

export const nombreDeCampo = (clave) => CAMPOS[clave] || clave

/*
 * LOS CAMBIOS DE CONFIGURACION, en una frase: «Límite de velocidad: 90 km/h
 * (de fábrica) → 80 km/h». El origen se dice solo cuando es de fábrica:
 * «propio» es lo esperable y repetirlo en cada lado no agrega nada.
 */
const CAMPOS_DE_CONFIGURACION = {
  limite: "Límite de velocidad",
  consumo_detenido: "Consumo con motor detenido",
  fallaRalentiPct: "Falla de ignición: % en ralentí",
  fallaMarchaMin: "Falla de ignición: minutos en marcha",
  cargaMinPts: "Carga: puntos que sube el nivel",
  cargaVentanaMin: "Carga: minutos en que sube",
  caidaMinPts: "Caída: puntos que baja el nivel",
  caidaPtsMin: "Caída: techo de puntos por minuto",
  margenVueltaC: "Temperatura: margen de vuelta",
  umbral_sin_reporte: "Considerar sin reporte después de",
}

const conUnidad = (valor, unidad, origen) => {
  const numero = Number(valor).toLocaleString("es-CL", { maximumFractionDigits: 2 })
  const pegada = unidad === "%" ? `${numero} %` : unidad ? `${numero} ${unidad}` : numero
  return origen === "fabrica" ? `${pegada} (de fábrica)` : pegada
}

export const textoDeCambio = (c = {}) => {
  if (c.campo === "todos") return "Los siete ajustes pasan de los de fábrica a propios de la empresa, sin cambiar ningún valor"
  const nombre = CAMPOS_DE_CONFIGURACION[c.campo] || c.campo
  if (c.antes === null || c.antes === undefined) return `${nombre}: ${conUnidad(c.despues, c.unidad, c.origenDespues)}`
  return `${nombre}: ${conUnidad(c.antes, c.unidad, c.origenAntes)} → ${conUnidad(c.despues, c.unidad, c.origenDespues)}`
}

/**
 * Para la ficha del registro, que tiene «Antes» y «Después»: un campo por
 * fila, con su unidad y el origen cuando es de fábrica.
 */
export const antesYDespues = (cambios = []) => {
  const antes = {}
  const despues = {}
  for (const c of cambios) {
    if (c.campo === "todos") {
      antes["Los siete ajustes"] = "de fábrica"
      despues["Los siete ajustes"] = "propios de la empresa"
      continue
    }
    const nombre = CAMPOS_DE_CONFIGURACION[c.campo] || c.campo
    if (c.antes !== null && c.antes !== undefined) antes[nombre] = conUnidad(c.antes, c.unidad, c.origenAntes)
    despues[nombre] = conUnidad(c.despues, c.unidad, c.origenDespues)
  }
  return { before: antes, after: despues }
}

/**
 * La ficha «Antes / Después» desde `diferencias` (17-12-2026): lo que
 * escribe el ayudante común de la API (`auditoria.detalle`), un campo por
 * fila y solo los que cambiaron. Un valor que no existía antes (un sensor
 * nuevo) aparece solo en «Después».
 */
export const antesYDespuesDeDiferencias = (diferencias = [], ayudas = {}) => {
  const antes = {}
  const despues = {}
  for (const d of Array.isArray(diferencias) ? diferencias : []) {
    if (!d || !d.campo) continue
    const nombre = nombreDeCampo(d.campo)
    if (d.antes !== null && d.antes !== undefined && d.antes !== "") antes[nombre] = valorLegible(d.campo, d.antes, ayudas)
    despues[nombre] = valorLegible(d.campo, d.despues, ayudas)
  }
  return { before: antes, after: despues }
}
