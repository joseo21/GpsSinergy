/*
 * SU ALMACENAMIENTO, REEMPLAZADO POR LA API (20-11-2026).
 *
 * En el repo de Sebastián este archivo leía y escribía el estado del módulo
 * en localStorage, por secciones con manifiesto. Acá la fuente es la API:
 * `read()` devuelve lo que `cargarEstadoDeMantenciones` trajo antes de montar
 * la pantalla, con la MISMA forma que su estado guardado, y nada se guarda en
 * el navegador.
 *
 * ETAPA 1 (solo lectura): `writeSections` no escribe. Ninguna escritura se
 * ofrece en la pantalla (`permisosDeMantenciones`), así que no hay nada que
 * mandar. Desde la etapa 3 cada acción de su orquestador manda su operación a
 * la API y aplica lo que el servidor confirmó; este archivo sigue sin
 * escribir: el estado ya no se guarda entero.
 */
import { estadoCargado } from "./estadoDeMantencionesApi.js"

// eslint-disable-next-line no-unused-vars
export const createMaintenanceStateStorage = ({ storage, key } = {}) => {
  const read = () => JSON.parse(JSON.stringify(estadoCargado() || {}))
  const writeSections = () => {}
  return { read, writeSections }
}
