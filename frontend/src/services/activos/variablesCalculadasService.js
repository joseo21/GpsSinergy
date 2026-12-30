/**
 * LAS VARIABLES CALCULADAS POR FÓRMULA (etapa 1).
 *
 * Un nombre nuevo cuyo valor sale de una fórmula sobre lo que el equipo
 * ya mandó. El dato crudo no se toca: si la fórmula estaba mal se
 * corrige la definición y se recalcula.
 *
 * Las crea y las edita SOLO el administrador de plataforma, y eso lo
 * exige la API (`exigir_admin_plataforma`), no esta pantalla: esconder
 * una solapa no es seguridad.
 */

import { idDesnudo } from "../../utils/ids.js"
import { pedirAutenticado } from "../auth/apiAuthAdapter.js"

const BASE = "/api/variables-calculadas"

/**
 * Las definiciones, los equipos, los modelos y los nombres reservados.
 * CON LA EMPRESA (30-12-2026, pendiente e979de0a): sin ella la API contestaba
 * la flota de otra empresa. La lista de vehiculos es la de `companyId`.
 */
export const traerVariables = (companyId) =>
  pedirAutenticado(companyId ? `${BASE}?companyId=${encodeURIComponent(companyId)}` : BASE)

/**
 * La fórmula corrida sobre las ÚLTIMAS LECTURAS REALES de un equipo,
 * antes de guardar nada.
 *
 * Devuelve `error` con 200 y no un 4xx: el formulario la llama mientras
 * se escribe, y una fórmula a medio escribir no es una falla del pedido.
 */
export const probarVariable = ({ formula, deviceId, clave, tabla = null, limite = 30 }) =>
  pedirAutenticado(`${BASE}/previa`, {
    method: "POST",
    body: JSON.stringify({ formula, deviceId, clave, tabla, limite }),
  })

/**
 * El script corrido con valores ESCRITOS A MANO: la prueba rápida del
 * editor, sin tocar la base. No reemplaza la previa sobre lecturas
 * reales —un valor inventado no tiene los huecos, los ceros ni los
 * textos con espacios que trae el equipo— y por eso conviven las dos.
 */
export const probarAMano = ({ formula, clave, tabla = null, valores = {} }) =>
  pedirAutenticado(`${BASE}/prueba`, {
    method: "POST",
    body: JSON.stringify({ formula, clave, tabla, valores }),
  })

export const crearVariable = (d) =>
  pedirAutenticado(BASE, { method: "POST", body: JSON.stringify(d) })

export const editarVariable = (id, d) =>
  pedirAutenticado(`${BASE}/${id}`, { method: "PUT", body: JSON.stringify(d) })

/** Activar y desactivar son los dos eventos del historial. */
export const activarVariable = (id, activa) =>
  pedirAutenticado(`${BASE}/${id}/activar`, {
    method: "POST",
    body: JSON.stringify({ activa }),
  })

export const borrarVariable = (id) =>
  pedirAutenticado(`${BASE}/${id}`, { method: "DELETE" })

export const traerVersiones = (id) => pedirAutenticado(`${BASE}/${id}/versiones`)

/**
 * QUÉ PUEDE LEER UN SCRIPT EN ESTE EQUIPO: cada señal que mandó de
 * verdad en los últimos 30 días, con su último valor, su unidad y
 * cuándo llegó.
 *
 * No es la lista del selector de alcance. Esa contesta sí/no por nombre
 * y SACA las señales que los informes no creen; acá hacen falta las dos
 * cosas que esa no puede dar: el último valor —un nombre sin valor no
 * dice si el sensor está midiendo— y las señales inválidas CON su
 * motivo, porque el dato llega y quien escribe el script tiene que
 * entender por qué no lo puede usar.
 */
export const traerSenalesDeEquipo = (deviceId) =>
  pedirAutenticado(`${BASE}/senales?equipo=${encodeURIComponent(deviceId)}`)

/**
 * LAS VARIABLES CALCULADAS ACTIVAS DE UN VEHÍCULO, YA EVALUADAS sobre su
 * última lectura.
 *
 * Cuelga de `/api/assets/...` y no de `/api/variables-calculadas` a
 * propósito: las demás de este archivo son de ADMINISTRACIÓN —las usa
 * sólo el administrador de plataforma para definir— y ésta es de
 * LECTURA, la mira cualquiera que pueda ver el vehículo. La ruta dice de
 * quién es el dato: del activo.
 *
 * Devuelve `valor: null` cuando la variable no pudo calcular, que es
 * «sin dato» y nunca cero.
 */
/*
 * EL PREFIJO VA EN LA RUTA A PROPOSITO, y es el unico lugar del frontend
 * donde se arma uno: `/api/assets/{asset_id}/...` es una ruta de la
 * propia API y su parametro es la forma prefijada --el servidor la pela
 * con `_id_de_activo`, asi que tambien aceptaria el numero desnudo--.
 *
 * NO ES EL CASO QUE COSTO CUATRO VECES: ese es un id prefijado en un
 * QUERY o en un CUERPO, donde el servidor a veces compara por valor y un
 * «asset-6» no da error, da CERO. Ver `utils/ids.js`.
 */
export const traerVariablesDeEquipo = (deviceId) =>
  pedirAutenticado(
    `/api/assets/asset-${encodeURIComponent(idDesnudo(deviceId))}/variables`)
