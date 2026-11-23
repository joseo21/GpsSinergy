/*
 * SU GUARDADO, CONTRA LA API (etapa 3, 20-11-2026).
 *
 * En el repo de Sebastián este archivo agrupaba los cambios cada 350 ms y los
 * escribia en el navegador. Aca guardar es mandar a la API lo que cambio, y
 * se hace SOLO cuando su orquestador lo pide (`commitNow`, desde
 * `confirmMutation`), esperando la respuesta:
 *
 *   1. se comparan el estado confirmado y el nuevo
 *      (`operacionesDeMantenciones`)
 *   2. se ejecutan las operaciones, en orden
 *   3. se vuelve a leer la API y se aplica lo que el servidor dijo
 *      (`applyState`): los ids reales, las versiones, las lecturas
 *
 * Si algo falla, la promesa se rechaza con el MOTIVO de la API y su
 * orquestador restaura el estado y conserva el borrador, como ya hacia. Si
 * alguna operacion alcanzo a guardarse antes de la falla, despues de su
 * restauracion se aplica lo que de verdad quedo en el servidor.
 *
 * Misma interfaz: `schedule`, `flush` y `commitNow`. `schedule` y `flush` no
 * guardan nada: no hay guardado de fondo.
 */
import { pedirAutenticado } from "../auth/apiAuthAdapter.js"
import { cargarEstadoDeMantenciones, datosCargados } from "./estadoDeMantencionesApi.js"
import { operacionesDeMantenciones } from "./operacionesDeMantenciones.js"

const PENDIENTE =
  "Este cambio no se puede guardar: un costo ya registrado no se modifica ni se borra desde aquí."

const conMotivo = (error) => {
  const e = error instanceof Error ? error : new Error(String(error))
  e.mensajeParaUsuario = e.message
  return e
}

const ejecutar = async (op, idDeTipo) => {
  const cuerpo = (x) => JSON.stringify(x)
  const conTipo = (x) => (x.typeId?.porNombre !== undefined ? { ...x, typeId: idDeTipo(x.typeId.porNombre) } : x)
  if (op.tipo === "tipo-crear") return pedirAutenticado("/api/maintenance-plan-types", { method: "POST", body: cuerpo(op.cuerpo) })
  if (op.tipo === "tipo-editar") {
    if (!op.id) throw new Error(`No se encontró el tipo ${op.nombre}. Recarga la página.`)
    return pedirAutenticado(`/api/maintenance-plan-types/${encodeURIComponent(op.id)}`, { method: "PATCH", body: cuerpo({ ...op.cambios, version: op.version }) })
  }
  if (op.tipo === "tipo-borrar") {
    if (!op.id) throw new Error(`No se encontró el tipo ${op.nombre}. Recarga la página.`)
    return pedirAutenticado(`/api/maintenance-plan-types/${encodeURIComponent(op.id)}`, { method: "DELETE" })
  }
  if (op.tipo === "plan-crear") return pedirAutenticado("/api/maintenance-plans", { method: "POST", body: cuerpo(conTipo(op.cuerpo)) })
  if (op.tipo === "plan-editar") return pedirAutenticado(`/api/maintenance-plans/${encodeURIComponent(op.id)}`, { method: "PATCH", body: cuerpo(conTipo(op.cambios)) })
  if (op.tipo === "plan-borrar") {
    const q = op.conOrdenes ? "?conOrdenes=true" : ""
    return pedirAutenticado(`/api/maintenance-plans/${encodeURIComponent(op.id)}${q}`, { method: "DELETE" })
  }
  // LAS ORDENES (etapa 4). Viajan con el id de la BASE (`dbId`), no con el
  // «OT-12» que muestra su pantalla.
  if (op.tipo === "orden-crear") return pedirAutenticado("/api/maintenance-work-orders", { method: "POST", body: cuerpo(op.cuerpo) })
  if (op.tipo === "orden-editar" || op.tipo === "orden-borrar") {
    if (!op.id) throw new Error(`No se encontró la orden ${op.nombre}. Recarga la página.`)
    const ruta = `/api/maintenance-work-orders/${encodeURIComponent(op.id)}`
    if (op.tipo === "orden-editar") return pedirAutenticado(ruta, { method: "PATCH", body: cuerpo(op.cambios) })
    return pedirAutenticado(`${ruta}?version=${encodeURIComponent(op.version ?? "")}`, { method: "DELETE" })
  }
  // EL CIERRE, LA RENOVACION Y LOS COSTOS (etapa 5).
  if (op.tipo === "orden-cerrar") {
    if (!op.id) throw new Error(`No se encontró la orden ${op.nombre}. Recarga la página.`)
    return pedirAutenticado(`/api/maintenance-work-orders/${encodeURIComponent(op.id)}/cierre`, { method: "POST", body: cuerpo(op.cuerpo) })
  }
  if (op.tipo === "plan-renovar") {
    return pedirAutenticado(`/api/maintenance-plans/${encodeURIComponent(op.id)}/renovacion`, { method: "POST", body: cuerpo(op.cuerpo) })
  }
  if (op.tipo === "costo-crear") {
    if (!op.id) throw new Error(`No se encontró la orden ${op.nombre}. Recarga la página.`)
    let ultimo
    for (const item of op.items) {
      ultimo = await pedirAutenticado(`/api/maintenance-work-orders/${encodeURIComponent(op.id)}/items`, { method: "POST", body: cuerpo(item) })
    }
    return ultimo
  }
  throw new Error(PENDIENTE)
}

/*
 * SIN BUNDLE DE VITE NO HAY API: las pruebas de node de su orquestador
 * recorren sus flujos completos --crear, cerrar, renovar-- sin servidor, y
 * prueban su logica de pantalla. Ahi se confirma en memoria, como su
 * guardado original. En el navegador `import.meta.env` existe SIEMPRE, asi
 * que este modo no puede activarse en la plataforma por accidente.
 */
const SIN_API = typeof import.meta.env === "undefined"

export const createMaintenanceStatePersistence = ({ readState, applyState, onError } = {}) => {
  let running

  const schedule = () => {}
  const flush = () => running || Promise.resolve()

  const commitNow = (validate = () => true) => {
    if (SIN_API) {
      if (!validate()) throw new Error("El permiso o la empresa cambiaron antes de guardar.")
      return undefined
    }
    if (running) return running.then(() => commitNow(validate))
    const { empresa, estado, crudo } = datosCargados()
    const { ops, pendiente } = operacionesDeMantenciones(estado, readState(), { empresa, crudo })
    if (pendiente.length) return Promise.reject(conMotivo(new Error(PENDIENTE)))
    if (!ops.length) return undefined
    running = (async () => {
      let alguna = false
      try {
        if (!validate()) throw new Error("El permiso o la empresa cambiaron antes de guardar.")
        // El tipo se busca por nombre en lo que la API devolvio: un tipo
        // recien creado entra al mapa antes de que un plan lo nombre.
        const tipos = new Map((crudo.tipos || []).map((t) => [t.name, t.id]))
        const idDeTipo = (nombre) => tipos.get(nombre) ?? null
        for (const op of ops) {
          const respuesta = await ejecutar(op, idDeTipo)
          alguna = true
          if (op.tipo.startsWith("tipo-") && respuesta?.id) tipos.set(respuesta.name, respuesta.id)
        }
        applyState?.(await cargarEstadoDeMantenciones(empresa))
      } catch (error) {
        if (alguna) {
          // Lo que alcanzo a guardarse ya esta en el servidor: se aplica
          // DESPUES de que su orquestador restaure el estado anterior.
          cargarEstadoDeMantenciones(empresa)
            .then((nuevo) => setTimeout(() => applyState?.(nuevo), 0))
            .catch((e) => onError?.(e))
        }
        throw conMotivo(error)
      } finally {
        running = undefined
      }
    })()
    return running
  }

  return { schedule, flush, commitNow }
}
