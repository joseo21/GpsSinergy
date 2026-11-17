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
  configuracion: "Configuración",
  correo: "Correo",
  correo_alta: "Correo",
  audit: "Auditoría",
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

  "users/crear": { titulo: "Usuario creado", acceso: true },
  "users/editar": { titulo: "Usuario editado", acceso: true },
  "users/eliminar": { titulo: "Usuario eliminado", acceso: true, sensible: true },
  "users/permisos": { titulo: "Permisos actualizados", acceso: true, sensible: true },

  "companies/crear": { titulo: "Empresa creada" },
  "companies/contacto": { titulo: "Contacto de la empresa cambiado" },

  "assets/comando": { titulo: "Comando enviado al equipo", sensible: true },
  "activos/actualizar": { titulo: "Activo editado" },
  "activos/borrar": { titulo: "Activo eliminado", sensible: true },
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

  "conductores/crear": { titulo: "Conductor dado de alta" },
  "conductores/editar": { titulo: "Datos del conductor editados" },
  "conductores/renovar_licencia": { titulo: "Licencia renovada" },
  "conductores/dar_de_baja": { titulo: "Conductor dado de baja", sensible: true },
  "conductores/reactivar": { titulo: "Conductor reactivado" },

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
  "geofences/grupo_eliminar": { titulo: "Grupo de geocercas eliminado", sensible: true },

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
  "mantenciones/costo_agregar": { titulo: "Costo agregado" },
  "mantenciones/costo_eliminar": { titulo: "Costo eliminado" },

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
const CLAVES_DE_NOMBRE = ["name", "nombre", "email", "patente"]

/** El tipo de vehículo por su nombre, o la clave si no es un tipo conocido: no se inventa. */
export const nombreDeTipo = (tipo) => getAssetTypeOption(tipo)?.value === tipo ? getAssetTypeOption(tipo).label : String(tipo ?? "")

export const nombreDeEntidad = (registro = {}) => {
  const detalle = registro.detail && typeof registro.detail === "object" ? registro.detail : {}
  // Los guardados de Configuración: el tipo por su nombre, y los ajustes
  // de la empresa no tienen otra entidad que decir que el título.
  if (registro.entityType === "tipo_vehiculo") return nombreDeTipo(registro.entityId)
  if (registro.module === "configuracion" && registro.entityType === "empresa") return ""
  const clave = CLAVES_DE_NOMBRE.find((k) => detalle[k])

  if (clave) return String(detalle[clave])
  if (registro.entityId) return `${registro.entityType || "registro"} ${registro.entityId}`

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
