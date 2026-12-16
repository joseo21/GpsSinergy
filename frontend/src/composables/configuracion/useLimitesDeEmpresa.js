/*
 * LOS LIMITES DE LA EMPRESA: lo que se lee, el borrador y el guardado
 * (19-11-2026).
 *
 * Vivia dentro de `FleetSpeedLimitsPanel.vue`. Lo saca de ahi la vista
 * previa de Limites con la pantalla de Sebastian, que dibuja lo MISMO de
 * otra forma: la regla del usuario es que las dos guarden exactamente lo
 * mismo, y eso solo es cierto por construccion si el guardado es uno.
 * `limites_previa.mjs` lo mide igual.
 */
import { computed, reactive, ref } from "vue"
import { useRoute } from "vue-router"

import { useAccionesPermitidas } from "../auth/useAccionesPermitidas.js"
import { guardarConsumo, traerCombustible } from "../../services/activos/combustibleService.js"
import { NOMBRE_DE_TIPO, guardarLimite, traerLimites } from "../../services/activos/limitesVelocidadService.js"
import {
  bandasDeGravedad,
  cambiosPendientes,
  validarConsumo,
  validarLimite,
} from "../../utils/configuracion/borradorDeLimites.js"

export function useLimitesDeEmpresa() {
  const PESTANAS = [
    { id: "velocidad", rotulo: "Límites de velocidad" },
    { id: "consumo", rotulo: "Consumo con el motor detenido" },
  ]

  const ruta = useRoute()
  const acciones = useAccionesPermitidas(computed(() => String(ruta.params.empresaId || "")))

  const pestana = ref("velocidad")
  const cargando = ref(true)
  const error = ref("")
  const tipos = ref([])
  const sinTipo = ref(0)
  const sinTipoVehiculos = ref([])
  const mostrandoSinTipo = ref(false)
  const consumos = ref([])
  const ultimoPrecio = ref(null)

  /* Lo escrito y no guardado, por pestaña: `{ tipo: valor }`. */
  const borradores = reactive({ velocidad: {}, consumo: {} })
  const elegidoPor = reactive({ velocidad: "", consumo: "" })
  const guardando = ref(false)
  const mensaje = ref("")
  const mensajeEsError = ref(false)

  const unidad = computed(() => (pestana.value === "velocidad" ? "km/h" : "L/h"))

  const guardados = computed(() => ({
    velocidad: Object.fromEntries(tipos.value.map((t) => [t.asset_type, t.limite_propio])),
    // Lo PROPIO de la empresa, o null si usa el de la plataforma (16-12-2026),
    // igual que velocidad: asi un borrador vacio es «volver al de fabrica».
    consumo: Object.fromEntries(consumos.value.map((c) => [c.assetType, c.propio ? c.litrosHora : null])),
  }))

  const cambiosDe = (id) => cambiosPendientes(borradores[id], guardados.value[id])
  const pendientesDe = (id) => cambiosDe(id).length
  const cambios = computed(() => [
    ...cambiosDe("velocidad").map((c) => ({ ...c, pestana: "velocidad" })),
    ...cambiosDe("consumo").map((c) => ({ ...c, pestana: "consumo" })),
  ])
  const validar = (id, valor) => (id === "velocidad" ? validarLimite(valor) : validarConsumo(valor))
  const hayErrores = computed(() =>
    ["velocidad", "consumo"].some((id) =>
      Object.values(borradores[id]).some((v) => validar(id, v))))

  const filas = computed(() => {
    const id = pestana.value
    const fuente = id === "velocidad"
      ? tipos.value.map((t) => ({
        tipo: t.asset_type, equipos: t.equipos, guardado: t.limite_propio,
        fabrica: t.limite_fabrica, propio: t.limite_propio !== null && t.limite_propio !== undefined,
        valorEfectivo: t.limite_propio ?? t.limite_fabrica,
      }))
      : consumos.value.map((c) => ({
        tipo: c.assetType, guardado: c.propio ? c.litrosHora : null, fabrica: c.fabrica ?? null,
        propio: Boolean(c.propio), valorEfectivo: c.litrosHora,
      }))
    return fuente.map((f) => {
      const escrito = borradores[id][f.tipo]
      const sinGuardar = escrito !== undefined && cambiosPendientes({ [f.tipo]: escrito }, { [f.tipo]: f.guardado }).length > 0
      return {
        ...f,
        nombre: NOMBRE_DE_TIPO[f.tipo] || f.tipo,
        sinGuardar,
        valor: sinGuardar ? (escrito === "" ? f.fabrica : escrito) : f.valorEfectivo,
      }
    })
  })

  const elegido = computed(() => elegidoPor[pestana.value] || filas.value[0]?.tipo || "")
  const actual = computed(() => filas.value.find((f) => f.tipo === elegido.value) || null)
  const elegir = (tipo) => { elegidoPor[pestana.value] = tipo }

  const valorEnCampo = computed(() => {
    if (!actual.value) return ""
    const escrito = borradores[pestana.value][actual.value.tipo]
    if (escrito !== undefined) return escrito
    return actual.value.guardado ?? ""
  })
  const errorDelCampo = computed(() =>
    actual.value ? validar(pestana.value, borradores[pestana.value][actual.value.tipo]) : "")
  const bandas = computed(() => bandasDeGravedad(
    valorEnCampo.value === "" ? actual.value?.fabrica : valorEnCampo.value))

  const escribir = (valor) => {
    if (!actual.value) return
    borradores[pestana.value][actual.value.tipo] = valor
    mensaje.value = ""
  }

  const mensajeDelPie = computed(() => {
    if (mensaje.value) return mensaje.value
    if (!cambios.value.length) return "Sin cambios."
    if (hayErrores.value) return "Hay un valor fuera de rango: corregilo para poder guardar."
    return `${cambios.value.length} sin guardar. Los informes siguen usando lo guardado hasta que guardes.`
  })

  const cargar = async () => {
    cargando.value = true
    try {
      const [l, c] = await Promise.all([traerLimites(), traerCombustible()])
      tipos.value = l.tipos || []
      sinTipo.value = l.sinTipo || 0
      sinTipoVehiculos.value = l.sinTipoVehiculos || []
      consumos.value = c.consumos || []
      ultimoPrecio.value = c.ultimoPrecio || null
      error.value = ""
    } catch (e) {
      error.value = `No se pudieron cargar los límites: ${e?.message || e}`
    } finally {
      cargando.value = false
    }
  }

  /*
   * GUARDAR TODO. Uno por uno --la API guarda de a un tipo-- y lo que se
   * guardo sale del borrador; lo que fallo QUEDA, con el motivo, para
   * corregir o reintentar. El exito se dice recien con la respuesta.
   */
  const guardarTodo = async () => {
    if (!cambios.value.length || hayErrores.value) return
    guardando.value = true
    mensaje.value = ""
    mensajeEsError.value = false
    const fallas = []
    let hechos = 0
    for (const c of cambios.value) {
      try {
        if (c.pestana === "velocidad") await guardarLimite(c.tipo, c.despues)
        else await guardarConsumo(c.tipo, c.despues)
        delete borradores[c.pestana][c.tipo]
        hechos += 1
      } catch (e) {
        fallas.push(`${NOMBRE_DE_TIPO[c.tipo] || c.tipo}: ${e?.message || e}`)
      }
    }
    await cargar()
    guardando.value = false
    if (fallas.length) {
      mensajeEsError.value = true
      mensaje.value = `No se pudo guardar ${fallas.join(" · ")}. Lo escrito sigue acá para reintentar.`
    } else {
      mensaje.value = `${hechos} ${hechos === 1 ? "cambio guardado" : "cambios guardados"}. Los informes ya lo usan; lo registrado antes conserva el valor que regía entonces.`
    }
  }

  const descartar = () => {
    borradores.velocidad = {}
    borradores.consumo = {}
    mensaje.value = ""
    mensajeEsError.value = false
  }

  return {
    PESTANAS,
    ruta,
    acciones,
    pestana,
    cargando,
    error,
    tipos,
    sinTipo,
    sinTipoVehiculos,
    mostrandoSinTipo,
    consumos,
    ultimoPrecio,
    borradores,
    elegidoPor,
    guardando,
    mensaje,
    mensajeEsError,
    unidad,
    guardados,
    cambiosDe,
    pendientesDe,
    cambios,
    validar,
    hayErrores,
    filas,
    elegido,
    actual,
    elegir,
    valorEnCampo,
    errorDelCampo,
    bandas,
    escribir,
    mensajeDelPie,
    cargar,
    guardarTodo,
    descartar,
    NOMBRE_DE_TIPO,
  }
}
