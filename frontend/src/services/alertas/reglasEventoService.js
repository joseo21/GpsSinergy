import { pedirAutenticado } from "../auth/apiAuthAdapter.js"

/**
 * Las reglas de evento, contra `/api/reglas-evento`.
 *
 * Mismo molde que `variablesCalculadasService.js`: el servicio habla
 * HTTP y nada mas, sin Vue y sin estado, asi que se puede probar sin
 * montar nada.
 *
 * NINGUNA VALIDACION DE REGLA ACA, y es a proposito. Que un tipo se
 * pueda activar lo decide el servidor y lo dice con su motivo: el
 * catalogo depende de datos que se mueven sin desplegar --el de
 * temperatura necesita rangos cargados-- asi que una copia en el
 * frontend se separaria el dia que alguien cargue un rango.
 */
const BASE = "/api/reglas-evento"

const conEmpresa = (ruta, empresaId) => {
  const e = String(empresaId || "").trim()
  return e ? `${ruta}${ruta.includes("?") ? "&" : "?"}companyId=${encodeURIComponent(e)}` : ruta
}

export const traerTiposDeRegla = () => pedirAutenticado(`${BASE}/tipos`)

export const traerReglas = (empresaId) => pedirAutenticado(conEmpresa(BASE, empresaId))

export const crearRegla = (datos) =>
  pedirAutenticado(BASE, { method: "POST", body: JSON.stringify(datos) })

export const editarRegla = (id, datos) =>
  pedirAutenticado(`${BASE}/${id}`, { method: "PATCH", body: JSON.stringify(datos) })

export const cambiarActivaRegla = (id, activa) =>
  pedirAutenticado(`${BASE}/${id}/activa`, {
    method: "POST",
    body: JSON.stringify({ activa }),
  })

export const borrarRegla = (id) => pedirAutenticado(`${BASE}/${id}`, { method: "DELETE" })

export const traerHistorialDeRegla = (id) => pedirAutenticado(`${BASE}/${id}/historial`)

/**
 * Lo que ESE equipo manda de verdad, para elegir la señal de una regla.
 *
 * ES EL MISMO PANEL que el editor de variables calculadas y por eso el
 * mismo endpoint de fondo, con tres diferencias que pone el servidor: el
 * permiso es el de las reglas y no el de plataforma, cada señal trae su
 * MARGEN SUGERIDO --calculado con la unidad del diccionario del modelo
 * de ese equipo, que es la única que sabe en qué viene el número-- y
 * vienen además las variables calculadas activas, que para una regla son
 * una señal más.
 */
export const traerSenalesDeEquipo = (equipo, empresaId) =>
  pedirAutenticado(conEmpresa(`${BASE}/senales?equipo=${encodeURIComponent(equipo)}`, empresaId))

/**
 * TODAS las señales que la flota manda, SIN pedir un vehículo.
 *
 * Es lo que distingue este endpoint del panel por equipo: ahí se ven los
 * VALORES de uno, y acá lo que se puede vigilar. Una regla no es de un
 * vehículo --es de la flota o de una lista-- así que primero se elige
 * QUÉ se vigila y el vehículo queda para ver ejemplos.
 *
 * Trae por señal su nombre legible, su unidad, su grupo, el margen
 * sugerido y CUÁNTOS EQUIPOS LA MANDAN, que es el número que decide si
 * sirve para una regla de flota.
 */
export const traerCatalogoDeSenales = (empresaId) =>
  pedirAutenticado(conEmpresa(`${BASE}/catalogo-senales`, empresaId))

/**
 * Las AREAS de la empresa, para el selector de una regla de geocerca.
 *
 * ES UN ENDPOINT APARTE Y NO `/api/geofences`, por lo mismo que el panel
 * de señales: el permiso es el de las reglas (`assets-manage:edit`) y no
 * `geofences-view`. Quien administra la flota configura alertas sin
 * tener necesariamente concedido el modulo de geocercas.
 *
 * Trae SOLO las areas --circulo y poligono, que tienen adentro y
 * afuera-- y la CUENTA de rutas: una empresa que dibujo cinco corredores
 * y ninguna area abre el selector, ve una lista vacia y concluye que la
 * pantalla esta rota. El tope y los momentos vienen del motor.
 */
export const traerGeocercasDeRegla = (empresaId) =>
  pedirAutenticado(conEmpresa(`${BASE}/geocercas`, empresaId))

/**
 * Cuantos avisos daria la regla sobre los episodios REALES de 30 dias.
 *
 * No guarda nada, asi que se puede pedir con la regla a medio escribir
 * -- que es para lo que existe. A la escala objetivo una regla de
 * ralenti sin duracion minima daria 29.900 avisos por dia, y eso no se
 * puede descubrir despues de activarla.
 */
export const previaDeRegla = (datos) =>
  pedirAutenticado(`${BASE}/previa`, { method: "POST", body: JSON.stringify(datos) })

/*
 * ── EL PASE RETROACTIVO ────────────────────────────────────────────
 *
 * Lo corre `api-tareas`, no el navegador: tarda entre 6 segundos y 10
 * minutos según el límite y la escala. La pantalla pide, pregunta cómo
 * va, y puede cancelar.
 */

/** El trabajo más reciente y hasta dónde se puede ir para atrás. */
export const estadoRetroactivo = (id) => pedirAutenticado(`${BASE}/${id}/retroactivo`)

/**
 * Encola el pase. La VENTANA LA RECORTA EL SERVIDOR: el piso depende de
 * hasta dónde llega la fuente que ese límite necesita --los episodios
 * sobreviven al archivado de la telemetría-- y el techo, de cuándo la
 * regla empezó a avisar.
 */
export const pedirRetroactivo = (id, desde) =>
  pedirAutenticado(`${BASE}/${id}/retroactivo`, {
    method: "POST",
    body: JSON.stringify({ desde }),
  })

/** Cancela el pase en curso. Lo ya calculado QUEDA. */
export const cancelarRetroactivo = (id) =>
  pedirAutenticado(`${BASE}/${id}/retroactivo`, { method: "DELETE" })
