import { avisarPedido } from "../../utils/red/pedidoCortado.js"
import { computed, ref, shallowRef, watch } from "vue"

/* Estatico y no dinamico: un import dinamico mete un microtask entre el
 * clic y la descarga, y el modulo son 60 lineas sin dependencias. */
import { descargarArchivo } from "../../utils/descargarArchivo.js"
import { nombreDeDescarga } from "../../utils/reports/nombreDeDescarga.js"
import { TIPO_EXCEL, TIPO_PDF } from "../../services/reports/artefactos.js"
import { formatearFechaHoraCorta } from "../../utils/formatoHora.js"

import {
  crearProveedorDeHistorial,
  precargarHistorial,
  coberturaDeRango,
  falloDeHistorial,
  totalDeHistorial,
  HISTORY_MAX_POINTS_PER_ASSET,
} from "../../services/activos/apiHistoryService.js"

import {
  ARCHIVO_OCUPADO,
  buildArchivedRangeNotice,
  buildTruncationNotice,
  describirFalloDeHistorial,
} from "../../utils/reports/archivedRangeNotice.js"
import { useDebouncedValue } from "../ui/useDebouncedValue.js"
import {
  avisoDeLargoDeViajes,
  presentacionSugerida,
} from "../../utils/reports/tripsStops/tripsStopsModel.js"
import { activosSinVariable } from "../../utils/reports/execution/assetReportEventUtils.js"
import {
  buildAssetReportRows,
  createReportColumns,
  dropUnconfiguredAssetColumns,
  getAssetLabel,
  getAssetSearchText,
  normalizeReportId,
  normalizeReportText,
  sortAssetReportRowsByVehicle,
  toDateInputValue,
} from "../../utils/reports/execution/assetReportExecutionUtils.js"
import {
  assetMatchesVehicleGroup,
  getAssetVehicleGroupIds,
  normalizeReportVehicleGroup,
} from "../../utils/reports/execution/assetReportVehicleGroupUtils.js"

const REPORT_ASSET_BATCH_SIZE = 20

/* La fecha de la bitacora sale del formateador unico. */

const formatearFechaHoraDeBitacora = (fecha) => {
  return formatearFechaHoraCorta(fecha)
}

const waitForReportBatch = () => {
  return new Promise((resolve) => {
    globalThis.setTimeout(resolve, 0)
  })
}

const MAX_EQUIPOS_NOMBRADOS = 4

const nombreDeActivo = (activo) => {
  return (
    activo?.patente || activo?.nombrePantalla || activo?.vehiculo || activo?.name || activo?.imei
  )
}

const enumerar = (textos) => {
  if (textos.length === 1) return textos[0]

  return `${textos.slice(0, -1).join(", ")} ni ${textos.at(-1)}`
}

/** "ABCD12, EFGH34 y 3 mas": nombrar todo una flota grande no se lee. */
const listarActivos = (activos) => {
  const nombres = activos.map(nombreDeActivo).filter(Boolean)
  const visibles = nombres.slice(0, MAX_EQUIPOS_NOMBRADOS)
  const resto = nombres.length - visibles.length

  return resto > 0 ? `${visibles.join(", ")} y ${resto} mas` : visibles.join(", ")
}

/**
 * Por que este reporte no tiene lo que se esperaba.
 *
 * Se mira equipo por equipo y no la flota junta: si de cinco camiones uno
 * reporta combustible, mirarlos juntos deja de avisar y los otros cuatro
 * aportan cero filas sin que nadie sepa por que. La respuesta util no es
 * "falta el dato", es "a estos tres les falta".
 *
 * Las variables se agrupan por el conjunto de equipos al que le faltan.
 * Un reporte de CAN necesita tres, y sin agrupar salia la misma frase
 * tres veces con la misma lista de patentes: nadie lee eso.
 */
const describirVariablesFaltantes = (reportTypeId, activos, obtenerReportes) => {
  const faltas = activosSinVariable(reportTypeId, activos, obtenerReportes)

  if (!faltas.length) return ""

  const total = activos.length
  const porConjunto = new Map()

  faltas.forEach((falta) => {
    const clave = falta.activos
      .map((activo) => String(activo?.id ?? nombreDeActivo(activo)))
      .sort()
      .join("|")

    if (!porConjunto.has(clave)) porConjunto.set(clave, { activos: falta.activos, etiquetas: [] })

    porConjunto.get(clave).etiquetas.push(falta.etiqueta)
  })

  const partes = [...porConjunto.values()].map(({ activos: sinDato, etiquetas }) => {
    const lista = enumerar(etiquetas)
    const cuantos = sinDato.length

    if (cuantos === total) {
      return total === 1
        ? `El equipo seleccionado no reporta ${lista}`
        : `Ninguno de los equipos seleccionados reporta ${lista}`
    }

    return `${cuantos} de ${total} equipos no reportan ${lista} (${listarActivos(sinDato)})`
  })

  return `${partes.join(". ")}. No es que no haya ocurrido: el dato no llega desde el equipo.`
}

export function useAssetReportExecution({
  template, assets, companies, geofences, groups,
  /*
   * «NINGUNO ELEGIDO ES TODOS» (diseño de dos pasos, 04-12-2026): el cuadro
   * nuevo arranca sin ningun vehiculo marcado y eso significa todos los del
   * informe (los del grupo, si se eligio uno). Sin esta opcion, el cuadro de
   * siempre: arranca con todos marcados y sin ninguno no genera.
   */
  ningunoEsTodos = false,
}) {

  const today = new Date()
  const weekAgo = new Date(today)

  weekAgo.setDate(today.getDate() - 7)

  let reportExecutionRunId = 0

  const dateFrom = ref(toDateInputValue(weekAgo))
  const dateTo = ref(toDateInputValue(today))
  const assetSearch = ref("")
  const debouncedAssetSearch = useDebouncedValue(assetSearch, 120)

  const selectedVehicleGroupId = ref("all")
  // LA ETIQUETA (28-12-2026, funcion autorizada «e»): «all» o el id de una
  // etiqueta de activos; filtra DESPUES del grupo, asi «N de M» y «ninguno
  // elegido = todos» cuentan sobre lo mismo.
  const selectedTagId = ref("all")
  const selectedAssetIds = ref([])
  const executedAt = ref(null)

  /**
   * Por que quedo vacio un reporte de eventos.
   *
   * Un reporte vacio tiene dos causas muy distintas: no ocurrio nada --
   * que es una buena noticia -- o el equipo no mide esa variable, que
   * explica por que nunca va a ocurrir nada. Sin la distincion, alguien
   * puede esperar meses una alerta que su equipo jamas va a mandar.
   */
  const reportEmptyReason = ref("")

  // Que parte del periodo pedido sigue en linea. Viaja al modal y a la
  // exportacion: un archivo se abre sin nadie al lado que explique por
  // que esta vacio.
  const coberturaDelRango = ref(null)

  // Si la lista se corto en el tope, cuantas filas habia de verdad.
  const avisoDeCorte = ref(null)

  /*
   * Con que se ejecuto la ultima vista previa. Los informes con armado
   * propio de PDF necesitan los PUNTOS, no las filas: volver a pedir el
   * historial seria pedir dos veces lo mismo y arriesgar que el archivo
   * no coincida con lo que se vio en pantalla.
   */
  const ultimaEjecucion = ref(null)

  /*
   * El aviso de una descarga que no salio.
   *
   * Ningun camino del boton puede terminar sin archivo Y sin mensaje. El
   * 05-10-2026, en Firefox, EXPORTAR PDF no hacia NADA --ni consola, ni
   * peticion, ni descarga-- porque `exportarInformeDedicado` moria en el
   * guardia de `ultimaEjecucion`, que los informes que lee el servidor
   * NUNCA asignan: `executeReport` sale por `return` mucho antes. Un
   * `return false` silencioso es indistinguible de un boton roto.
   */
  const errorDeDescarga = ref("")

  /*
   * Lo que el informe dedicado va a mostrar. La vista previa tiene que
   * ensenar LO MISMO que el PDF: si la pantalla arma un mapa de toda la
   * flota y una tabla de viajes, y el archivo arma el recorrido de un
   * camion, son dos informes distintos con el mismo nombre.
   *
   * `shallowRef` Y NO `ref`, por la misma razon que `reportRows` de mas
   * abajo, y con mucho mas en juego: esto guarda el INFORME ENTERO --el
   * modelo con todas sus filas-- y `ref` lo envuelve en Proxies
   * propiedad por propiedad. El registro de temperatura trae 184.576
   * filas con dos celdas cada una: son casi 400.000 objetos que Vue no
   * necesita observar, porque esto se REEMPLAZA entero y nunca se muta
   * por adentro. Medido en Firefox el 09-10-2026: con `ref`, 4,7 ms por
   * lectura; el mismo trabajo en Node tardaba 0,08 ms por fila.
   */
  const vistaDedicada = shallowRef(null)

  /*
   * El reporte es un snapshot.
   * Vue solo observa el reemplazo del arreglo y no cada propiedad
   * de miles de filas.
   */
  const reportRows = shallowRef([])

  const companyNameById = computed(() => {
    return new Map(
      (companies.value || []).map((company) => [normalizeReportId(company.id), company.name]),
    )
  })

  /*
   * Los activos recibidos por este composable deben venir
   * previamente filtrados por permisos.
   *
   * Este composable solo aplica filtros de reporte.
   */
  const availableAssets = computed(() => {
    return assets.value || []
  })

  /*
   * Catálogo de grupos vehiculares.
   *
   * También incorpora grupos definidos directamente en los activos
   * mediante vehicleGroupId(s) / groupId(s).
   *
   * Nunca se infieren grupos desde sucursal, branch o etiquetas.
   */
  const availableGroups = computed(() => {
    const groupsById = new Map()

    ;(groups.value || []).forEach((group) => {
      const normalizedGroup = normalizeReportVehicleGroup(group)

      if (!normalizedGroup) return

      groupsById.set(normalizedGroup.id, normalizedGroup)
    })

    availableAssets.value.forEach((asset) => {
      getAssetVehicleGroupIds(asset).forEach((vehicleGroupId) => {
        if (groupsById.has(vehicleGroupId)) return

        groupsById.set(vehicleGroupId, {
          id: vehicleGroupId,
          name: `Grupo ${vehicleGroupId}`,
          active: true,
          inferredFromAssets: true,
        })
      })
    })

    return Array.from(groupsById.values())
  })

  const groupNameById = computed(() => {
    return new Map(
      availableGroups.value.map((group) => [normalizeReportId(group.id), group.name || "Grupo"]),
    )
  })

  const getAssetVehicleGroupLabel = (asset = {}) => {
    const vehicleGroupIds = getAssetVehicleGroupIds(asset)

    if (!vehicleGroupIds.length) {
      return "Sin grupo"
    }

    return vehicleGroupIds
      .map((vehicleGroupId) => {
        return groupNameById.value.get(vehicleGroupId) || `Grupo ${vehicleGroupId}`
      })
      .join(" · ")
  }

  const groupAssetCountById = computed(() => {
    const countsById = new Map([
      ["all", availableAssets.value.length],
      ["unassigned", 0],
    ])

    availableAssets.value.forEach((asset) => {
      const vehicleGroupIds = getAssetVehicleGroupIds(asset)

      if (!vehicleGroupIds.length) {
        countsById.set("unassigned", (countsById.get("unassigned") || 0) + 1)

        return
      }

      vehicleGroupIds.forEach((vehicleGroupId) => {
        countsById.set(vehicleGroupId, (countsById.get(vehicleGroupId) || 0) + 1)
      })
    })

    return countsById
  })

  const groupOptions = computed(() => {
    return [
      {
        id: "all",
        name: "Todos los grupos",
        assetCount: groupAssetCountById.value.get("all") || 0,
      },
      ...availableGroups.value
        .filter((group) => group.active !== false)
        .map((group) => ({
          ...group,
          assetCount: groupAssetCountById.value.get(normalizeReportId(group.id)) || 0,
        })),
      {
        id: "unassigned",
        name: "Sin grupo",
        assetCount: groupAssetCountById.value.get("unassigned") || 0,
      },
    ]
  })

  const availableAssetIdsSignature = computed(() => {
    return availableAssets.value.map((asset) => normalizeReportId(asset.id)).join("|")
  })

  const selectedAssetIdSet = computed(() => {
    return new Set(selectedAssetIds.value.map(normalizeReportId))
  })

  const groupFilteredAssets = computed(() => {
    if (selectedVehicleGroupId.value === "all") {
      return availableAssets.value
    }

    if (selectedVehicleGroupId.value === "unassigned") {
      return availableAssets.value.filter((asset) => {
        return !getAssetVehicleGroupIds(asset).length
      })
    }

    return availableAssets.value.filter((asset) => {
      return assetMatchesVehicleGroup(asset, selectedVehicleGroupId.value)
    })
  })

  /*
   * Y el filtro del registro: solo los que miden. Va DESPUES del grupo
   * y antes de la busqueda, asi la cuenta "N de M" que ve el usuario y
   * lo que elige "Seleccionar visibles" son lo mismo.
   */
  const tagFilteredAssets = computed(() => {
    const tag = String(selectedTagId.value || "all")
    if (tag === "all") return groupFilteredAssets.value
    return groupFilteredAssets.value.filter((asset) => (asset.assetTagIds || []).map(String).includes(tag))
  })

  const assetsDelInforme = computed(() => {
    if (!ES_REGISTRO_TEMPERATURA.has(template.value?.pdfRenderer)) {
      return tagFilteredAssets.value
    }
    const conSonda = equiposConSonda.value
    if (!conSonda) return tagFilteredAssets.value

    return tagFilteredAssets.value.filter((asset) => conSonda.has(
      normalizeReportId(asset.dbId ?? String(asset.id).replace(/^asset-/, "")),
    ))
  })

  const groupAssetCount = computed(() => {
    return assetsDelInforme.value.length
  })

  const selectedGroupLabel = computed(() => {
    const selectedGroup = groupOptions.value.find((group) => {
      return normalizeReportId(group.id) === normalizeReportId(selectedVehicleGroupId.value)
    })

    return selectedGroup?.name || "Grupo"
  })

  const filteredAssets = computed(() => {
    const term = normalizeReportText(debouncedAssetSearch.value)

    if (!term) {
      return assetsDelInforme.value
    }

    return assetsDelInforme.value.filter((asset) => {
      const companyName = companyNameById.value.get(normalizeReportId(asset.companyId))

      return getAssetSearchText(asset, companyName).includes(term)
    })
  })

  const selectedAssets = computed(() => {
    if (!selectedAssetIds.value.length) {
      return []
    }

    return assetsDelInforme.value.filter((asset) => {
      return selectedAssetIdSet.value.has(normalizeReportId(asset.id))
    })
  })

  const selectedAssetCount = computed(() => {
    return selectedAssets.value.length
  })

  // Los vehiculos que entran al pedido: los elegidos, o --con
  // `ningunoEsTodos` y ninguno elegido-- todos los del informe.
  const vehiculosDelPedido = computed(() =>
    selectedAssets.value.length || !ningunoEsTodos ? selectedAssets.value : assetsDelInforme.value)

  /*
   * Las columnas dependen tambien de los activos elegidos: patente y
   * conductor se caen si ninguno de ellos las tiene en su ficha. Ver
   * `dropUnconfiguredAssetColumns`.
   */
  /*
   * Las columnas de la tabla de kilometraje: las mismas que imprime el
   * PDF y las mismas que baja el Excel. Los dias se agregan al vuelo
   * porque dependen del periodo consultado.
   */
  /* Las dos versiones del kilometraje diario: misma pantalla, distinta salida. */
  const ES_KILOMETRAJE_DIARIO = new Set(["daily-km-basic", "daily-km-pro"])
  /* Los excesos tambien leen del servidor, con los parametros del cliente. */
  const ES_EXCESOS = new Set(["speeding-basic", "speeding-pro"])
  /* Y las horas de motor, con su umbral de ralenti. */
  const ES_HORAS_MOTOR = new Set(["engine-hours-basic", "engine-hours-pro"])
  /* Y el consumo, que ademas acepta el precio del litro. */
  const ES_CONSUMO = new Set(["fuel-basic", "fuel-pro"])
  /* Y la temperatura, con su rango y su piso de excursion. */
  const ES_TEMPERATURA = new Set(["temperature-basic", "temperature-pro"])
  /*
   * El registro de lecturas es OTRO informe, no una tercera version:
   * no agrega nada, se pide por vehiculo y no tiene ni piso de
   * excursion ni intervalo. Lo unico que comparte es el rango, para
   * marcar lo que se salio.
   */
  const ES_REGISTRO_TEMPERATURA = new Set(["temperature-log"])
  /*
   * Y los eventos de reglas, que piden QUE REGLAS: el informe es de las
   * reglas elegidas, activas o no, sobre los vehiculos elegidos.
   */
  const ES_EVENTOS_REGLAS = new Set(["rule-events-basic", "rule-events-pro"])
  /*
   * Y las visitas a geocercas, que piden QUE GEOCERCAS: una por una o por
   * grupo, y sin elegir ninguna, todas las que la persona ve.
   */
  const ES_VISITAS_GEOCERCAS = new Set(["geofence-visits-basic", "geofence-visits-pro"])
  /*
   * Y los viajes y detenciones: los mismos que el itinerario, de los
   * vehiculos elegidos.
   */
  const ES_VIAJES = new Set(["trips-stops-basic", "trips-stops-pro"])
  const LEE_DEL_SERVIDOR = new Set([
    ...ES_KILOMETRAJE_DIARIO, ...ES_EXCESOS, ...ES_HORAS_MOTOR, ...ES_CONSUMO,
    ...ES_TEMPERATURA, ...ES_REGISTRO_TEMPERATURA, ...ES_EVENTOS_REGLAS,
    ...ES_VISITAS_GEOCERCAS, ...ES_VIAJES,
  ])

  /*
   * Los parametros que el cliente elige al pedir el informe de excesos.
   * Vacio = usar los limites configurados por tipo de vehiculo.
   */
  const limiteVelocidad = ref("")
  const duracionMinima = ref(30)

  /*
   * Desde que duracion un rato quieto cuenta como ralenti, en SEGUNDOS.
   * 0 es sin minimo. La pantalla ofrece una lista y ademas deja escribir
   * un valor libre en minutos, asi que aca no se valida contra la lista:
   * el rango lo controla la API (0 a 24 h).
   */
  const umbralRalenti = ref(0)

  /*
   * El precio del litro, OPCIONAL. Vacio = el informe muestra litros y no
   * costo. No lo fija la plataforma: cambia todas las semanas y cada
   * empresa paga distinto.
   *
   * Se precarga con el ultimo que uso la empresa, para que el costo no se
   * pierda por olvido.
   */
  const precioLitro = ref("")
  const ultimoPrecio = ref(null)

  /*
   * El rango de temperatura que se pide al ejecutar, OPCIONAL y para las
   * sondas que no tienen el suyo en la ficha. Vacio = las sondas sin
   * rango propio se informan igual, con su minima, maxima, promedio y
   * grafico, pero sin excursiones: no hay contra que medirlas.
   */
  const temperaturaMinima = ref("")
  const temperaturaMaxima = ref("")
  /* Desde que duracion un tramo fuera de rango se informa, en MINUTOS. */
  const pisoExcursion = ref(15)
  /*
   * EL PASO DEL REGISTRO del informe basico, en minutos.
   *
   * Es la grilla de la tabla y del grafico: una fila por intervalo, con
   * la minima y la maxima de cada sonda. Sesenta por defecto porque es
   * lo que se pide para un periodo de varios dias; los de 5 son para
   * mirar un viaje.
   */
  const intervaloRegistro = ref(60)
  /*
   * LA PRESENTACION DEL PDF de viajes y detenciones: «resumen» (una fila
   * por vehiculo y dia, la de defecto) o «detalle» (cada tramo). El Excel
   * lleva el detalle siempre.
   */
  const presentacionViajes = ref("resumen")
  /* Hasta que la persona la elige, la presentacion SIGUE al periodo: mas
   * de 7 dias sugiere «Por vehiculo». Una vez elegida, no se la pisa. */
  const presentacionElegida = ref(false)
  const elegirPresentacionViajes = (valor) => {
    presentacionElegida.value = true
    presentacionViajes.value = valor
  }
  /* Cuantas sondas van a usar el rango escrito, para avisarlo antes. */
  const sondasSinRango = ref(null)

  /*
   * LOS VEHICULOS QUE MIDEN TEMPERATURA, para el registro de lecturas.
   *
   * `null` es "todavia no se sabe" y no "ninguno": mientras no llegue la
   * lista no se filtra nada, porque esconder activos por una peticion
   * que todavia no volvio es peor que mostrarlos de mas.
   *
   * Existe porque el 09-10-2026 alguien apreto "Seleccionar visibles"
   * con los 103 activos de la flota y pidio una semana: 184.576 filas
   * que colgaron Firefox. Solo 12 de esos 103 tienen sonda. Ofrecer los
   * 103 era ofrecer un informe que no existe.
   */
  const equiposConSonda = ref(null)

  /*
   * CUANTO PESA EL PEDIDO, consultado ANTES de ejecutar.
   *
   * `null` mientras no se sabe. Se vuelve a pedir cada vez que cambian
   * las fechas o los vehiculos elegidos, con un respiro para no
   * consultar con cada tecla.
   */
  const estimacionDelRegistro = ref(null)
  let pedidoDeEstimacion = 0

  /*
   * LAS REGLAS DEL INFORME DE EVENTOS, y lo que pesa el pedido.
   *
   * Las opciones las da el servidor --todas las reglas de la empresa,
   * activas o no, y los vehiculos que la persona ve-- y la estimacion se
   * pide antes de generar, igual que en el registro de temperatura: dice
   * cuantas alertas son y cuantos dias hay que calcular, y por arriba del
   * tope deshabilita Generar diciendo por que.
   */
  const opcionesDeEventos = shallowRef(null)
  const reglasElegidas = ref([])
  const estimacionDeEventos = ref(null)
  let pedidoDeEventos = 0

  /* Los vehiculos elegidos, o NINGUNO si estan todos: «todos los que veo». */
  const equiposDelPedido = () => {
    const ids = vehiculosDelPedido.value
      .map((a) => a.dbId ?? String(a.id).replace(/^asset-/, ""))
      .filter(Boolean)
    return ids.length === (assets.value || []).length ? [] : ids
  }

  const cargarOpcionesDeEventos = async () => {
    if (opcionesDeEventos.value) return
    try {
      const { traerOpcionesDeEventos } = await import(
        "../../services/reports/ruleEventsService.js"
      )
      opcionesDeEventos.value = await traerOpcionesDeEventos()
    } catch (error) {
      avisarPedido("[informes] no se pudieron traer las reglas", error, "warn")
      opcionesDeEventos.value = { reglas: [], vehiculos: [] }
    }
  }

  const alternarRegla = (id) => {
    const actuales = new Set(reglasElegidas.value)
    if (actuales.has(String(id))) actuales.delete(String(id))
    else actuales.add(String(id))
    reglasElegidas.value = [...actuales]
  }

  const estimarEventos = async () => {
    if (!ES_EVENTOS_REGLAS.has(template.value?.pdfRenderer) || !reglasElegidas.value.length
        || !dateFrom.value || !dateTo.value) {
      estimacionDeEventos.value = null
      return
    }
    const mio = (pedidoDeEventos += 1)
    try {
      const { estimarEventosDeReglas } = await import(
        "../../services/reports/ruleEventsService.js"
      )
      const r = await estimarEventosDeReglas({
        desde: dateFrom.value, hasta: dateTo.value,
        reglas: reglasElegidas.value, equipos: equiposDelPedido(),
      })
      if (mio === pedidoDeEventos) estimacionDeEventos.value = r
    } catch {
      if (mio === pedidoDeEventos) estimacionDeEventos.value = null
    }
  }

  /*
   * LAS GEOCERCAS DEL INFORME DE VISITAS, y lo que pesa el pedido. Mismo
   * molde que las reglas: las opciones las da el servidor y la estimacion
   * dice cuantos cruces son y cuanto hay que calcular de los dias que el
   * nocturno no cubrio.
   */
  const opcionesDeVisitas = shallowRef(null)
  const geocercasElegidas = ref([])
  const gruposElegidos = ref([])
  const estimacionDeVisitas = ref(null)
  let pedidoDeVisitas = 0

  const cargarOpcionesDeVisitas = async () => {
    if (opcionesDeVisitas.value) return
    try {
      const { traerOpcionesDeVisitas } = await import(
        "../../services/reports/geofenceVisitsService.js"
      )
      opcionesDeVisitas.value = await traerOpcionesDeVisitas()
    } catch (error) {
      avisarPedido("[informes] no se pudieron traer las geocercas", error, "warn")
      opcionesDeVisitas.value = { geocercas: [], grupos: [], vehiculos: [] }
    }
  }

  const alternarEn = (lista, id) => {
    const actuales = new Set(lista.value)
    if (actuales.has(String(id))) actuales.delete(String(id))
    else actuales.add(String(id))
    lista.value = [...actuales]
  }
  const alternarGeocerca = (id) => alternarEn(geocercasElegidas, id)
  const alternarGrupo = (id) => alternarEn(gruposElegidos, id)

  const estimarVisitas = async () => {
    if (!ES_VISITAS_GEOCERCAS.has(template.value?.pdfRenderer) || !dateFrom.value || !dateTo.value) {
      estimacionDeVisitas.value = null
      return
    }
    const mio = (pedidoDeVisitas += 1)
    try {
      const { estimarVisitasDeGeocercas } = await import(
        "../../services/reports/geofenceVisitsService.js"
      )
      const r = await estimarVisitasDeGeocercas({
        desde: dateFrom.value, hasta: dateTo.value, geocercas: geocercasElegidas.value,
        grupos: gruposElegidos.value, equipos: equiposDelPedido(),
      })
      if (mio === pedidoDeVisitas) estimacionDeVisitas.value = r
    } catch {
      if (mio === pedidoDeVisitas) estimacionDeVisitas.value = null
    }
  }

  /* Lo que pesa el pedido de viajes: cuanto hay que calcular de lo que
   * el nocturno no cubrio. Lo cubierto se lee en milisegundos. */
  const estimacionDeViajes = ref(null)
  let pedidoDeViajes = 0
  const estimarViajes = async () => {
    if (!ES_VIAJES.has(template.value?.pdfRenderer) || !dateFrom.value || !dateTo.value) {
      estimacionDeViajes.value = null
      return
    }
    const mio = (pedidoDeViajes += 1)
    try {
      const { estimarViajes: estimar } = await import("../../services/reports/tripsStopsService.js")
      const r = await estimar({ desde: dateFrom.value, hasta: dateTo.value, equipos: equiposDelPedido() })
      if (mio === pedidoDeViajes) estimacionDeViajes.value = r
    } catch {
      if (mio === pedidoDeViajes) estimacionDeViajes.value = null
    }
  }

  const estimarRegistro = async () => {
    if (!ES_REGISTRO_TEMPERATURA.has(template.value?.pdfRenderer)) {
      estimacionDelRegistro.value = null
      return
    }
    const mio = (pedidoDeEstimacion += 1)
    try {
      const { estimarRegistroTemperatura } = await import(
        "../../services/reports/temperatureLogService.js"
      )
      const r = await estimarRegistroTemperatura({
        desde: dateFrom.value,
        hasta: dateTo.value,
        equipos: vehiculosDelPedido.value
          .map((a) => a.dbId ?? String(a.id).replace(/^asset-/, ""))
          .filter(Boolean),
      })
      // La ultima que salio es la que vale: con el usuario moviendo
      // fechas, una respuesta vieja que llega tarde pisaria a la nueva.
      if (mio === pedidoDeEstimacion) estimacionDelRegistro.value = r
    } catch {
      if (mio === pedidoDeEstimacion) estimacionDelRegistro.value = null
    }
  }

  const cargarEquiposConSonda = async () => {
    if (equiposConSonda.value) return
    try {
      const { traerEquiposConTemperatura } = await import(
        "../../services/reports/temperatureLogService.js"
      )
      const lista = await traerEquiposConTemperatura()
      equiposConSonda.value = new Set(lista.map((e) => normalizeReportId(e.deviceId)))
    } catch {
      // Sin la lista no se filtra: ver arriba.
      equiposConSonda.value = null
    }
  }

  const cargarSondasSinRango = async () => {
    try {
      const { contarSondasSinRango } = await import(
        "../../services/activos/sensoresService.js"
      )
      sondasSinRango.value = await contarSondasSinRango()
    } catch (error) {
      sondasSinRango.value = null
      avisarPedido("[informes] no se pudo contar las sondas sin rango", error, "warn")
    }
  }

  const cargarCombustible = async () => {
    try {
      const { traerCombustible } = await import("../../services/reports/engineHoursService.js")
      const d = await traerCombustible()
      ultimoPrecio.value = d?.ultimoPrecio || null
      if (ultimoPrecio.value && !precioLitro.value) {
        precioLitro.value = String(ultimoPrecio.value.precioLitro)
      }
    } catch (error) {
      // Que no haya precio guardado no puede impedir generar el informe:
      // sin el, sale con litros y sin costo.
      avisarPedido("[informe] no se pudo leer el precio del combustible:", error, "warn")
    }
  }

  /* Sin columna de patente: el nombre del dispositivo alcanza, y una
   * columna que para media flota dice "—" ocupa lugar sin informar. */
  const COLUMNAS_DE_KILOMETRAJE = [
    { key: "vehiculo", label: "Vehículo" },
    { key: "totalKm", label: "Distancia" },
    { key: "activeDays", label: "Días con recorrido" },
    { key: "silentDays", label: "Días sin reporte" },
    { key: "movingHours", label: "Horas en marcha" },
    { key: "idleHours", label: "Ralentí" },
    { key: "averageSpeed", label: "Vel. promedio" },
    { key: "maxSpeed", label: "Vel. máxima" },
  ]

  /* Las columnas de la bitacora: las mismas que imprime el PDF. */
  const COLUMNAS_DE_RECORRIDO = [
    { key: "fecha", label: "Fecha y hora" },
    { key: "velocidad", label: "Velocidad" },
    { key: "lat", label: "Latitud" },
    { key: "lng", label: "Longitud" },
  ]

  const reportColumns = computed(() => {
    if (vistaDedicada.value?.renderer === "route-detail") return COLUMNAS_DE_RECORRIDO

    if (ES_EXCESOS.has(vistaDedicada.value?.renderer)) {
      return [
        { key: "gravedad", label: "Gravedad" },
        { key: "fecha", label: "Fecha" },
        { key: "vehiculo", label: "Vehículo" },
        { key: "duracion", label: "Duración del exceso" },
        { key: "limite", label: "Límite" },
        { key: "velMax", label: "Máxima alcanzada" },
        { key: "exceso", label: "Exceso" },
      ]
    }

    if (ES_HORAS_MOTOR.has(vistaDedicada.value?.renderer)) {
      return [
        { key: "vehiculo", label: "Vehículo" },
        { key: "motor", label: "Motor encendido" },
        { key: "marcha", label: "Motor en marcha" },
        { key: "ralenti", label: "Ralentí" },
        { key: "pctRalenti", label: "% ralentí" },
        { key: "episodios", label: "Episodios" },
      ]
    }

    if (ES_REGISTRO_TEMPERATURA.has(vistaDedicada.value?.renderer)) {
      return [
        { key: "vehiculo", label: "Vehículo" },
        { key: "sonda", label: "Sonda" },
        { key: "rango", label: "Rango" },
        { key: "lecturas", label: "Lecturas" },
        { key: "filas", label: "Filas del registro" },
      ]
    }

    if (ES_TEMPERATURA.has(vistaDedicada.value?.renderer)) {
      return [
        { key: "vehiculo", label: "Vehículo" },
        { key: "sonda", label: "Sonda" },
        { key: "rango", label: "Rango" },
        { key: "min", label: "Mínima" },
        { key: "max", label: "Máxima" },
        { key: "dentro", label: "Dentro de rango" },
        { key: "excursiones", label: "Excursiones" },
        { key: "sinDatos", label: "Sin datos" },
      ]
    }

    if (ES_CONSUMO.has(vistaDedicada.value?.renderer)) {
      return [
        { key: "vehiculo", label: "Vehículo" },
        { key: "litros", label: "Consumo" },
        { key: "km", label: "Recorrido medido" },
        { key: "rendimiento", label: "km/L" },
        { key: "litrosPor100", label: "L/100 km" },
        { key: "nivel", label: "Estanque" },
      ]
    }

    if (ES_KILOMETRAJE_DIARIO.has(vistaDedicada.value?.renderer)) {
      const informe = vistaDedicada.value.informe
      const dias = informe.model.days.map((dia) => ({ key: `dia-${dia.key}`, label: dia.label }))

      return [...COLUMNAS_DE_KILOMETRAJE, ...dias]
    }

    return dropUnconfiguredAssetColumns(createReportColumns(template.value), selectedAssets.value)
  })

  const reportSummary = computed(() => {
    return reportRows.value.reduce(
      (summary, row) => {
        const status =
          row?.asset?.estado ||
          row?.asset?.status ||
          row?.report?.estado ||
          row?.report?.status ||
          ""

        summary.total += 1

        if (status === "moving") {
          summary.moving += 1
        } else if (status === "stopped") {
          summary.stopped += 1
        } else if (status === "offline") {
          summary.offline += 1
        }

        return summary
      },
      {
        total: 0,
        moving: 0,
        stopped: 0,
        offline: 0,
      },
    )
  })

  const hasReport = computed(() => {
    return reportRows.value.length > 0
  })

  /*
   * HAY ARCHIVO PARA BAJAR (15-12-2026). Un informe del servidor sin filas
   * --ningun exceso esa semana para los vehiculos elegidos-- igual arma su
   * PDF y su Excel, que lo dicen. Los botones exigian FILAS y quedaban
   * deshabilitados para siempre, sin decir por que (Excesos, Horas de motor,
   * Consumo, Temperatura y Visitas en produccion).
   */
  const hayArchivo = computed(() => {
    if (hasReport.value) return true
    const a = vistaDedicada.value?.artefactos
    return Boolean(a?.pdfBytes?.byteLength || a?.excelBytes?.byteLength)
  })

  const hasExecutedReport = computed(() => {
    return Boolean(executedAt.value)
  })

  const dateRangeError = computed(() => {
    if (!dateFrom.value || !dateTo.value) {
      return "Debes seleccionar fecha desde y fecha hasta."
    }

    if (dateFrom.value > dateTo.value) {
      return "La fecha desde no puede ser mayor que la fecha hasta."
    }

    return ""
  })

  /*
   * EL PEDIDO NO ENTRA EN EL NAVEGADOR.
   *
   * El tope lo manda el servidor con la estimacion, asi que vive en un
   * solo lugar. Mientras no haya estimacion no se frena nada: bloquear
   * por una peticion que todavia no volvio seria peor que dejar pasar.
   */
  const registroNoEntra = computed(() => {
    const e = estimacionDelRegistro.value
    return Boolean(e && e.tope && e.lecturas > e.tope)
  })

  /* El pedido de eventos no entra: lo dice la estimacion, con sus topes. */
  const eventosNoEntran = computed(() => {
    const e = estimacionDeEventos.value
    return Boolean(e && (e.diasADetectar > e.topeDias || e.alertas > e.topeEventos))
  })

  /* El pedido de visitas no entra: calcular lo que falta tardaria de mas. */
  const visitasNoEntran = computed(() => {
    const e = estimacionDeVisitas.value
    return Boolean(e && (e.segundosACalcular > e.topeSegundos || e.cruces > e.topeCruces))
  })

  const viajesNoEntran = computed(() => {
    const e = estimacionDeViajes.value
    return Boolean(e && e.segundosACalcular > e.topeSegundos)
  })

  const canExecuteReport = computed(() => {
    const esEventos = ES_EVENTOS_REGLAS.has(template.value?.pdfRenderer)
    const esVisitas = ES_VISITAS_GEOCERCAS.has(template.value?.pdfRenderer)
    if (ES_VIAJES.has(template.value?.pdfRenderer) && viajesNoEntran.value) return false
    return Boolean(
      vehiculosDelPedido.value.length && !dateRangeError.value && !registroNoEntra.value
        && (!esEventos || (reglasElegidas.value.length && !eventosNoEntran.value))
        && (!esVisitas || !visitasNoEntran.value),
    )
  })

  /**
   * Hay informes que son de UN vehiculo.
   *
   * El de recorrido arma dos paginas sobre un camion: metricas, su mapa,
   * su bitacora. Dejar elegir diecisiete y sacar el del primero es una
   * trampa, por mas que se avise: el selector tiene que decir la verdad
   * sobre lo que se puede pedir.
   */
  const esDeUnSoloActivo = computed(() => template.value?.pdfRenderer === "route-detail")

  /**
   * El unico lugar por donde se escribe la seleccion.
   *
   * Habia cuatro, y dos de ellos -- el watcher que repone la seleccion
   * cuando llegan los activos y el que sigue al grupo vehicular --
   * volvian a marcar la flota entera por detras: el informe se declaraba
   * de un vehiculo y el selector igual dejaba elegir veintiuno.
   */
  const aplicarSeleccion = (ids = []) => {
    const normalizados = ids.map(normalizeReportId)

    selectedAssetIds.value = esDeUnSoloActivo.value ? normalizados.slice(0, 1) : normalizados
  }

  const clearReportPreview = () => {
    vistaDedicada.value = null
    reportExecutionRunId += 1
    executedAt.value = null
    reportEmptyReason.value = ""
    coberturaDelRango.value = null
    avisoDeCorte.value = null
    errorDeDescarga.value = ""
    reportRows.value = []
  }

  const resetExecution = () => {
    assetSearch.value = ""
    selectedVehicleGroupId.value = "all"

    // Un informe de un solo vehiculo arranca con uno, no con la flota
    // entera marcada y un aviso de que casi todo se va a ignorar.
    aplicarSeleccion(ningunoEsTodos ? [] : groupFilteredAssets.value.map((asset) => asset.id))

    clearReportPreview()
  }

  const toggleAsset = (assetId) => {
    const normalizedAssetId = normalizeReportId(assetId)

    if (esDeUnSoloActivo.value) {
      // Se comporta como un radio: elegir otro reemplaza, y volver a
      // tocar el elegido no deja el informe sin vehiculo.
      aplicarSeleccion([normalizedAssetId])

      return
    }

    const nextIds = new Set(selectedAssetIds.value.map(normalizeReportId))

    if (nextIds.has(normalizedAssetId)) {
      nextIds.delete(normalizedAssetId)
    } else {
      nextIds.add(normalizedAssetId)
    }

    aplicarSeleccion(Array.from(nextIds))
  }

  const selectFilteredAssets = () => {
    if (esDeUnSoloActivo.value) return

    const nextIds = new Set(selectedAssetIds.value.map(normalizeReportId))

    filteredAssets.value.forEach((asset) => {
      nextIds.add(normalizeReportId(asset.id))
    })

    selectedAssetIds.value = Array.from(nextIds)
  }

  const clearSelectedAssets = () => {
    selectedAssetIds.value = []
  }

  /* Excluir del informe los que no se movieron. */
  const incluirSinMovimiento = ref(true)

  /**
   * Una fila por vehiculo para la tabla de la pantalla.
   *
   * Son las MISMAS que exporta el Excel, porque la pantalla y el archivo
   * leen este arreglo. Los kilometros van como texto formateado y no como
   * numero suelto porque la tabla y la hoja los muestran igual.
   */
  const filasDeExcesos = (informe) => {
    const ETIQUETA = { grave: "Grave", moderado: "Moderado", leve: "Leve" }

    return informe.model.detail.map((e, i) => ({
      id: `exceso-${e.deviceId}-${i}`,
      asset: { id: e.deviceId, vehiculo: e.vehiculo },
      values: {
        gravedad: ETIQUETA[e.gravedad] || e.gravedad,
        fecha: e.fecha,
        vehiculo: e.vehiculo,
        duracion: `${Math.round(e.duracionS)} s`,
        limite: `${e.limite} km/h`,
        velMax: `${Math.round(e.velMax)} km/h`,
        exceso: `+${Math.round(e.excesoMax)} km/h`,
      },
    }))
  }

  const filasDeHorasMotor = (informe) => {
    const horas = (minutos) => {
      const total = Math.max(0, Math.round(minutos))
      return total >= 60 ? `${Math.floor(total / 60)} h ${total % 60} min` : `${total} min`
    }
    const pct = (v) =>
      v === null || v === undefined
        ? "—"
        : `${Number(v).toLocaleString("es-CL", { maximumFractionDigits: 1 })}%`

    return informe.model.rows.map((fila) => ({
      id: `horas-motor-${fila.deviceId}`,
      asset: { id: fila.deviceId, vehiculo: fila.label },
      values: {
        vehiculo: fila.label,
        motor: horas(fila.minutosMotor),
        marcha: horas(fila.minutosMarcha),
        ralenti: horas(fila.minutosRalenti),
        pctRalenti: pct(fila.pctRalenti),
        episodios: String(fila.episodiosRalenti),
      },
    }))
  }

  const filasDeConsumo = (informe) => {
    const n = (valor, decimales) =>
      valor === null || valor === undefined
        ? "—"
        : Number(valor).toLocaleString("es-CL", {
            minimumFractionDigits: decimales, maximumFractionDigits: decimales,
          })

    return informe.model.assets.map((v) => ({
      id: `consumo-${v.deviceId}`,
      asset: { id: v.deviceId, vehiculo: v.vehiculo },
      values: {
        vehiculo: v.vehiculo,
        litros: `${n(v.litros, 1)} L`,
        km: `${n(v.kmComb, 0)} km`,
        // Un vehiculo que casi no se movio no tiene rendimiento: decir
        // "0,72 km/L" invita a compararlo con los que si recorren.
        rendimiento: v.sinRecorrido ? "sin recorrido" : n(v.rendimiento, 2),
        litrosPor100: v.sinRecorrido ? "—" : n(v.litrosPor100, 1),
        nivel: v.nivelFin === null ? "sin dato" : `${n(v.nivelFin, 0)}%`,
      },
    }))
  }

  const filasDeTemperatura = (informe) => {
    const n = (valor, decimales) =>
      valor === null || valor === undefined
        ? "—"
        : Number(valor).toLocaleString("es-CL", {
            minimumFractionDigits: decimales, maximumFractionDigits: decimales,
          })

    return informe.model.sondas.map((s) => ({
      id: `temperatura-${s.deviceId}-${s.sonda}`,
      asset: { id: s.deviceId, vehiculo: s.vehiculo },
      values: {
        vehiculo: s.vehiculo,
        sonda: s.etiqueta,
        rango: s.conRango ? `${n(s.minC, 1)} a ${n(s.maxC, 1)} °C` : "sin rango definido",
        min: `${n(s.min, 1)} °C`,
        max: `${n(s.max, 1)} °C`,
        // Sin rango no hay porcentaje: no es 0 %, es que no se puede
        // decir, que es distinto y el cliente lo tiene que ver distinto.
        dentro: s.conRango ? `${n(s.pctDentro, 1)}%` : "—",
        excursiones: s.conRango ? String(s.excursiones.length) : "—",
        sinDatos: s.horasSinDato >= 1 ? `${n(s.horasSinDato, 0)} h` : "—",
      },
    }))
  }

  const filasDeRegistroTemperatura = (informe) =>
    informe.model.assets.flatMap((v) => v.sondas.map((s) => ({
      id: `registro-${v.deviceId}-${s.sonda}`,
      asset: { id: v.deviceId, vehiculo: v.vehiculo },
      values: {
        vehiculo: v.vehiculo,
        sonda: s.etiqueta,
        rango: s.minC === null || s.minC === undefined
          ? "sin rango definido"
          : `${s.minC} a ${s.maxC} °C`,
        lecturas: Number(s.lecturas || 0).toLocaleString("es-CL"),
        filas: Number(v.registro.filas.length).toLocaleString("es-CL"),
      },
    })))

  const filasDeEventosDeReglas = (informe) =>
    informe.model.filas.map((f, i) => ({
      id: `evento-${f.id}-${i}`,
      asset: { id: f.equipoId, vehiculo: f.vehiculo },
      values: {
        fecha: f.fecha,
        vehiculo: f.vehiculo,
        regla: f.regla,
        detalle: f.detalleTexto,
        atencion: f.atencionTexto,
      },
    }))

  const filasDeVisitasDeGeocercas = (informe) =>
    informe.model.visitas.map((v, i) => ({
      id: `visita-${v.id}-${i}`,
      asset: { id: v.equipoId, vehiculo: v.vehiculo },
      values: {
        fecha: v.fecha,
        vehiculo: v.vehiculo,
        geocerca: v.geocerca,
        estado: v.estadoTexto,
      },
    }))

  // Los tramos si vinieron; si no entraron en el tope, una fila por vehiculo.
  const filasDeViajes = (informe) => (!informe.model.filas.length
    ? informe.model.porVehiculo.map((v) => ({
      id: `vehiculo-${v.equipoId}`,
      asset: { id: v.equipoId, vehiculo: v.vehiculo },
      values: {
        fecha: "",
        vehiculo: v.vehiculo,
        tramo: `${v.viajes} viajes · ${v.detenciones} detenciones`,
        lugar: "",
      },
    }))
    : informe.model.filas.map((f, i) => ({
      id: `tramo-${f.equipoId}-${f.inicio}-${i}`,
      asset: { id: f.equipoId, vehiculo: f.vehiculo },
      values: {
        fecha: String(f.inicioLocal || "").slice(0, 10),
        vehiculo: f.vehiculo,
        tramo: f.texto,
        lugar: f.lugar || f.origen,
      },
    })))

  const filasDeKilometraje = (informe) => {
    const km = (valor) =>
      `${Number(valor).toLocaleString("es-CL", { maximumFractionDigits: 1 })} km`
    const horas = (minutos) => {
      const total = Math.max(0, Math.round(minutos))

      return total >= 60 ? `${Math.floor(total / 60)} h ${total % 60} min` : `${total} min`
    }

    return informe.model.rows.map((fila) => ({
      id: `kilometraje-${fila.deviceId}`,
      asset: { id: fila.deviceId, vehiculo: fila.label },
      values: {
        vehiculo: fila.label,
        totalKm: km(fila.totalKm),
        activeDays: `${fila.activeDays} de ${informe.model.days.length}`,
        /*
         * "No reporto" y "reporto sin moverse" se arreglan en lugares
         * distintos: uno es el equipo, el otro la operacion. Por eso la
         * tabla los separa en vez de mostrar un cero para los dos.
         */
        silentDays: fila.silentDays ? String(fila.silentDays) : "—",
        movingHours: horas(fila.movingMinutes),
        idleHours: horas(fila.idleMinutes),
        averageSpeed:
          fila.averageSpeed === null
            ? "sin dato"
            : `${Number(fila.averageSpeed).toLocaleString("es-CL", { maximumFractionDigits: 1 })} km/h`,
        maxSpeed: fila.maxSpeed ? `${fila.maxSpeed} km/h` : "sin dato",
        ...Object.fromEntries(
          informe.model.days.map((dia, indice) => {
            const valor = fila.kmPerDay[indice] || 0

            return [`dia-${dia.key}`, valor > 0 ? km(valor) : "-"]
          }),
        ),
      },
    }))
  }

  /*
   * El avance del informe, para que la pantalla no muestre un circulito
   * girando sin decir en que anda. Las etapas son pocas y nombradas: con
   * un porcentaje inventado sobre un trabajo que no se puede medir, la
   * barra miente.
   */
  const avanceDelInforme = ref(null)

  /**
   * Los informes que lee el servidor. NO bajan historial.
   *
   * Devuelve siempre, pase lo que pase: un error de red tiene que dejar un
   * mensaje y no el informe girando. El 02-10-2026 una generacion con la
   * flota entera quedo mas de cinco minutos en "Generando reporte" porque
   * las peticiones de historial fallaban y nadie atrapaba el fallo.
   */
  const ejecutarInformeDeServidor = async ({
    templateSnapshot, currentRunId, desde, hasta, empresa,
  }) => {
    const vigente = () => currentRunId === reportExecutionRunId

    try {
      avanceDelInforme.value = { etapa: "Consultando el servidor", parte: 1, de: 3 }

      const renderer = templateSnapshot.pdfRenderer
      const version = renderer.endsWith("-basic") ? "basico" : "profesional"

      /*
       * UNA ENTRADA POR FAMILIA DE INFORME, no una cadena de `if`.
       *
       * Con dos informes el `if/else` con un booleano `esExcesos` andaba;
       * con el tercero habria que tocarlo en los DOS lugares --el que
       * arma el informe y el que arma los artefactos-- y nada obliga a
       * tocarlos juntos. Un informe nuevo es una entrada mas y nada mas.
       */
      const FAMILIAS = [
        {
          esta: ES_EXCESOS,
          informe: async () => {
            const { buildSpeedingReport } = await import(
              "../../services/reports/speedingService.js"
            )
            return buildSpeedingReport({
              desde, hasta, version, clientLabel: empresa,
              // Vacio = los limites configurados por tipo de vehiculo.
              limite: Number(limiteVelocidad.value) || null,
              duracion: Number(duracionMinima.value),
              // Los ELEGIDOS (01-12-2026): hasta esa fecha no viajaban y
              // el informe traia la flota entera.
              equipos: equiposDelPedido(),
            })
          },
          artefactos: async (informe, opciones) =>
            (await import("../../services/reports/speedingArtifacts.js"))
              .buildSpeedingArtifacts(informe, opciones),
          filas: filasDeExcesos,
          hayDatos: (informe) => informe.model.totals.total > 0,
        },
        {
          esta: ES_HORAS_MOTOR,
          informe: async () => {
            const { buildEngineHoursReport } = await import(
              "../../services/reports/engineHoursService.js"
            )
            return buildEngineHoursReport({
              desde, hasta, version, clientLabel: empresa,
              umbral: Number(umbralRalenti.value) || 0,
              // Vacio = sin costo. No se manda un cero: cero no es
              // "sin precio", es un precio.
              precio: Number(precioLitro.value) || null,
              // El filtro aplicado, para el encabezado del profesional.
              grupo: selectedGroupLabel.value,
              equipos: equiposDelPedido(),
            })
          },
          artefactos: async (informe, opciones) =>
            (await import("../../services/reports/engineHoursArtifacts.js"))
              .buildEngineHoursArtifacts(informe, opciones),
          filas: filasDeHorasMotor,
          hayDatos: (informe) => informe.model.totals.assets > 0,
        },
        {
          esta: ES_CONSUMO,
          informe: async () => {
            const { buildFuelReport } = await import(
              "../../services/reports/fuelService.js"
            )
            return buildFuelReport({
              desde, hasta, version, clientLabel: empresa,
              // Vacio = sin costo. No se manda un cero: cero no es
              // "sin precio", es un precio.
              precio: Number(precioLitro.value) || null,
              grupo: selectedGroupLabel.value,
              equipos: equiposDelPedido(),
            })
          },
          artefactos: async (informe, opciones) =>
            (await import("../../services/reports/fuelArtifacts.js"))
              .buildFuelArtifacts(informe, opciones),
          filas: filasDeConsumo,
          hayDatos: (informe) => informe.model.totals.assets > 0,
        },
        {
          esta: ES_TEMPERATURA,
          informe: async () => {
            const { buildTemperatureReport } = await import(
              "../../services/reports/temperatureService.js"
            )
            return buildTemperatureReport({
              desde, hasta, version, clientLabel: empresa,
              // Vacio = sin rango. Cero NO es "sin rango": cero grados es
              // un limite, y para una camara de congelado uno muy malo.
              minimo: temperaturaMinima.value === "" ? null : Number(temperaturaMinima.value),
              maximo: temperaturaMaxima.value === "" ? null : Number(temperaturaMaxima.value),
              piso: Number(pisoExcursion.value) || 0,
              intervalo: Number(intervaloRegistro.value) || 60,
              grupo: selectedGroupLabel.value,
              equipos: equiposDelPedido(),
            })
          },
          artefactos: async (informe, opciones) =>
            (await import("../../services/reports/temperatureArtifacts.js"))
              .buildTemperatureArtifacts(informe, opciones),
          filas: filasDeTemperatura,
          hayDatos: (informe) => informe.model.totals.sondas > 0,
        },
        {
          esta: ES_REGISTRO_TEMPERATURA,
          informe: async () => {
            const { buildTemperatureLogReport } = await import(
              "../../services/reports/temperatureLogService.js"
            )
            return buildTemperatureLogReport({
              desde, hasta, clientLabel: empresa,
              // Los vehiculos ELEGIDOS en la pantalla. Es el unico
              // informe que se pide por vehiculo: sin eleccion, el
              // servidor toma todos los que el usuario puede ver y el
              // tope de 250.000 lecturas hace el resto.
              equipos: vehiculosDelPedido.value
                .map((a) => a.dbId ?? String(a.id).replace(/^asset-/, ""))
                .filter(Boolean),
              minimo: temperaturaMinima.value === "" ? null : Number(temperaturaMinima.value),
              maximo: temperaturaMaxima.value === "" ? null : Number(temperaturaMaxima.value),
            })
          },
          artefactos: async (informe, opciones) =>
            (await import("../../services/reports/temperatureLogArtifacts.js"))
              .buildTemperatureLogArtifacts(informe, opciones),
          filas: filasDeRegistroTemperatura,
          hayDatos: (informe) => informe.model.totals.filas > 0,
        },
        {
          esta: ES_EVENTOS_REGLAS,
          informe: async () => {
            const { buildRuleEventsReport } = await import(
              "../../services/reports/ruleEventsService.js"
            )
            return buildRuleEventsReport({
              desde, hasta, version, clientLabel: empresa,
              reglas: reglasElegidas.value,
              // Vacio = todos los que la persona ve; el servidor acota igual.
              equipos: equiposDelPedido(),
            })
          },
          artefactos: async (informe, opciones) =>
            (await import("../../services/reports/ruleEventsArtifacts.js"))
              .buildRuleEventsArtifacts(informe, opciones),
          filas: filasDeEventosDeReglas,
          hayDatos: (informe) => informe.model.totals.eventos > 0,
        },
        {
          esta: ES_VISITAS_GEOCERCAS,
          informe: async () => {
            const { buildGeofenceVisitsReport } = await import(
              "../../services/reports/geofenceVisitsService.js"
            )
            return buildGeofenceVisitsReport({
              desde, hasta, version, clientLabel: empresa,
              // Sin elegir ninguna: todas las que la persona ve.
              geocercas: geocercasElegidas.value, grupos: gruposElegidos.value,
              equipos: equiposDelPedido(),
            })
          },
          artefactos: async (informe, opciones) =>
            (await import("../../services/reports/geofenceVisitsArtifacts.js"))
              .buildGeofenceVisitsArtifacts(informe, opciones),
          filas: filasDeVisitasDeGeocercas,
          hayDatos: (informe) => informe.model.visitas.length > 0,
        },
        {
          esta: ES_VIAJES,
          informe: async () => {
            const { buildTripsStopsReport } = await import(
              "../../services/reports/tripsStopsService.js"
            )
            return buildTripsStopsReport({
              desde, hasta, version, clientLabel: empresa,
              presentacion: presentacionViajes.value,
              // Vacio = todos los que la persona ve; el servidor acota igual.
              equipos: equiposDelPedido(),
            })
          },
          artefactos: async (informe, opciones) =>
            (await import("../../services/reports/tripsStopsArtifacts.js"))
              .buildTripsStopsArtifacts(informe, opciones),
          filas: filasDeViajes,
          hayDatos: (informe) => informe.model.porVehiculo.length > 0,
        },
        {
          esta: ES_KILOMETRAJE_DIARIO,
          informe: async () => {
            const { buildDailyKmReport } = await import(
              "../../services/reports/dailyKmReportService.js"
            )
            return buildDailyKmReport({
              desde, hasta, version, clientLabel: empresa, equipos: equiposDelPedido(),
            })
          },
          artefactos: async (informe, opciones) =>
            (await import("../../services/reports/dailyKmArtifacts.js"))
              .buildDailyKmArtifacts(informe, opciones),
          filas: filasDeKilometraje,
          hayDatos: (informe) => informe.model.totals.assets > 0,
        },
      ]

      const familia = FAMILIAS.find((f) => f.esta.has(renderer))
      if (!familia) throw new Error(`Informe de servidor sin familia: ${renderer}`)

      const informe = await familia.informe()
      // Sin datos, el PDF y la vista previa lo DICEN (15-12-2026).
      if (!familia.hayDatos(informe)) informe.sinDatos = textoSinDatos(renderer)

      if (!vigente()) return reportRows.value

      avanceDelInforme.value = { etapa: "Armando el documento", parte: 2, de: 3 }

      // Solo el PDF: el Excel se arma al pedirlo (16-12-2026). Ver `asegurarExcel`.
      const artefactos = await familia.artefactos(informe, { excel: false })

      if (!vigente()) return reportRows.value

      avanceDelInforme.value = { etapa: "Listo", parte: 3, de: 3 }

      vistaDedicada.value = {
        renderer: templateSnapshot.pdfRenderer, informe, artefactos,
        // «<Informe>_<Empresa>_<desde>_<hasta>», con lo que se GENERO y no
        // con lo que diga el formulario despues (15-12-2026).
        nombre: nombreDeDescarga({ informe: templateSnapshot.name, empresa, desde, hasta }),
        armarExcel: () => familia.artefactos(informe, { soloExcel: true }),
      }
      reportRows.value = familia.filas(informe)
      executedAt.value = new Date().toISOString()
      reportEmptyReason.value = familia.hayDatos(informe)
        ? ""
        : informe.sinDatos || "No hay datos para el período consultado."
      coberturaDelRango.value = null
      avisoDeCorte.value = null
    } catch (error) {
      if (!vigente()) return reportRows.value

      avisarPedido("[informe] lectura del servidor:", error)
      vistaDedicada.value = null
      reportRows.value = []
      executedAt.value = new Date().toISOString()
      // El motivo, no un "ocurrio un error": si el servidor dijo algo,
      // eso es lo que hay que leer.
      reportEmptyReason.value =
        `No se pudo generar el informe: ${error?.message || error}. ` +
        "Volvé a intentarlo; si sigue fallando, avisá a soporte."
    } finally {
      // SIEMPRE. Es lo que faltaba: sin esto el informe queda girando.
      avanceDelInforme.value = null
    }

    return reportRows.value
  }

  const executeReport = async () => {
    if (!canExecuteReport.value) {
      clearReportPreview()
      return []
    }

    const currentRunId = reportExecutionRunId + 1
    reportExecutionRunId = currentRunId

    /*
     * Se capturan los valores actuales para que la ejecución
     * no dependa de cambios reactivos durante la construcción.
     */
    const selectedAssetsSnapshot = [...vehiculosDelPedido.value]
    const reportColumnsSnapshot = [...reportColumns.value]
    const companyNameByIdSnapshot = new Map(companyNameById.value)
    const templateSnapshot = { ...template.value }

    const dateFromSnapshot = dateFrom.value
    const dateToSnapshot = dateTo.value
    const generatedRows = []

    /*
     * LOS INFORMES QUE LEE EL SERVIDOR SALEN POR ACA Y NO BAJAN NADA MAS.
     *
     * Tiene que estar ANTES de `precargarHistorial`. Hasta el 02-10-2026
     * estaba despues: la rama del kilometraje no USABA el historial, pero
     * el historial se bajaba igual --una peticion por equipo, todas a la
     * vez-- y con la flota entera el navegador quedaba girando mientras el
     * servidor cortaba respuestas a medio enviar.
     *
     * No alcanza con no usar el dato: hay que no pedirlo.
     */
    if (LEE_DEL_SERVIDOR.has(templateSnapshot?.pdfRenderer)) {
      return ejecutarInformeDeServidor({
        templateSnapshot,
        currentRunId,
        desde: dateFromSnapshot,
        hasta: dateToSnapshot,
        empresa:
          companyNameByIdSnapshot.get(
            normalizeReportId(selectedAssetsSnapshot[0]?.companyId),
          ) || "",
      })
    }

    // El historial se trae de /api/history antes de calcular nada: el
    // armado de filas es sincrono y no puede esperar una promesa. Hasta
    // ahora leia el buffer del WebSocket, que solo tiene lo llegado desde
    // que se abrio la pestana, y por eso un rango pasado salia vacio.
    await precargarHistorial({
      assets: selectedAssetsSnapshot,
      desde: dateFromSnapshot,
      hasta: dateToSnapshot,
    })

    const getReportsForAsset = crearProveedorDeHistorial({
      desde: dateFromSnapshot,
      hasta: dateToSnapshot,
    })

    for (
      let assetIndex = 0;
      assetIndex < selectedAssetsSnapshot.length;
      assetIndex += REPORT_ASSET_BATCH_SIZE
    ) {
      const assetBatch = selectedAssetsSnapshot.slice(
        assetIndex,
        assetIndex + REPORT_ASSET_BATCH_SIZE,
      )

      generatedRows.push(
        ...buildAssetReportRows({
          selectedAssets: assetBatch,
          reportColumns: reportColumnsSnapshot,
          companyNameById: companyNameByIdSnapshot,
          dateFrom: dateFromSnapshot,
          dateTo: dateToSnapshot,
          getReportsForAsset,
          template: templateSnapshot,
        }),
      )

      if (assetIndex + REPORT_ASSET_BATCH_SIZE < selectedAssetsSnapshot.length) {
        await waitForReportBatch()
      }
    }

    if (currentRunId !== reportExecutionRunId) {
      return []
    }

    reportRows.value = sortAssetReportRowsByVehicle(generatedRows)

    ultimaEjecucion.value = {
      assets: selectedAssetsSnapshot,
      getReportsForAsset,
      dateFrom: dateFromSnapshot,
      dateTo: dateToSnapshot,
    }

    /*
     * Para el informe de recorrido, la vista previa se rehace con el
     * mismo modelo que usa el PDF -- metricas, mapa del trazado y
     * bitacora recortada -- en vez de las filas de viajes del motor
     * generico.
     */
    if (templateSnapshot?.pdfRenderer === "route-detail") {
      const [activo] = selectedAssetsSnapshot

      if (activo) {
        const { buildRouteDetailReport } =
          await import("../../services/reports/routeReportService.js")
        const informe = await buildRouteDetailReport({
          asset: activo,
          points: getReportsForAsset(activo) || [],
          dateFrom: dateFromSnapshot,
          dateTo: dateToSnapshot,
        })

        if (currentRunId !== reportExecutionRunId) return reportRows.value

        vistaDedicada.value = { renderer: "route-detail", informe }
        reportRows.value = informe.log.map((fila, indice) => ({
          id: `recorrido-${indice}`,
          asset: activo,
          values: {
            fecha: formatearFechaHoraDeBitacora(fila.fecha),
            velocidad: `${Math.round(fila.speed)} km/h`,
            lat: fila.lat.toFixed(5),
            lng: fila.lng.toFixed(5),
          },
        }))
      }
    } else {
      vistaDedicada.value = null
    }

    executedAt.value = new Date().toISOString()

    /*
     * El aviso NO depende de que el reporte este vacio. Con una flota
     * mixta salen filas de los equipos que si miden y los que no quedan
     * invisibles, que es peor que un reporte vacio: parece completo.
     */
    const faltantes = describirVariablesFaltantes(
      templateSnapshot.reportTypeId,
      selectedAssetsSnapshot,
      getReportsForAsset,
    )

    /*
     * El periodo archivado MANDA sobre el aviso de variables. Si el rango
     * ya no esta en linea, no hay filas de nadie, y decir "estos equipos
     * no miden esa variable" seria explicar el vacio con el motivo
     * equivocado. Son las dos unicas razones por las que un informe sale
     * vacio y tienen que poder distinguirse.
     */
    try {
      coberturaDelRango.value = await coberturaDeRango({
        desde: dateFromSnapshot,
        hasta: dateToSnapshot,
      })
    } catch {
      coberturaDelRango.value = null
    }

    const avisoArchivo = buildArchivedRangeNotice(coberturaDelRango.value)

    /*
     * Tres motivos posibles y hay que decir el correcto. Un archivo
     * OCUPADO no es "no hay datos": es "ahora no, proba de nuevo", y
     * devolver vacio sin decirlo hace creer que el vehiculo no reporto.
     * Va primero porque es el unico de los tres que se arregla
     * reintentando.
     */
    const fallo = selectedAssetsSnapshot
      .map((a) => falloDeHistorial(a?.imei || a?.deviceId))
      .map(describirFalloDeHistorial)
      .find((d) => d?.clase === ARCHIVO_OCUPADO)

    avisoDeCorte.value = null

    if (!fallo) {
      // Si se llego al tope, cuantas filas habia en realidad. Solo se
      // pregunta cuando se corto: en el caso normal no se paga una
      // consulta de mas para confirmar lo obvio.
      const primero = selectedAssetsSnapshot[0]
      const devueltas = reportRows.value.length
      const totales = await totalDeHistorial({
        activo: primero, desde: dateFromSnapshot, hasta: dateToSnapshot,
        devueltas, limite: HISTORY_MAX_POINTS_PER_ASSET,
      })
      avisoDeCorte.value = buildTruncationNotice({
        mostradas: devueltas, totales, limite: HISTORY_MAX_POINTS_PER_ASSET,
      })
    }

    reportEmptyReason.value = fallo
      ? fallo.mensaje
      : avisoArchivo
        ? avisoArchivo.mensaje
        : avisoDeCorte.value
          ? avisoDeCorte.value.mensaje
          : faltantes

    return reportRows.value
  }

  /*
   * LA UNICA PUERTA de los informes que ya traen su archivo armado.
   *
   * PDF y Excel deciden con el MISMO dato: el renderer de lo que esta EN
   * PANTALLA. Antes el Excel miraba `vistaDedicada.renderer` y el PDF el
   * argumento que le pasaba `exportPdf` --dos reglas para la misma
   * pregunta, y una de las dos mal.
   *
   * Tres estados y no un booleano: "no-aplica" --este informe no es de
   * los que traen archivo-- no significa lo mismo que "sin-archivo", y
   * quien llama tiene que poder seguir al motor generico en el primer
   * caso y parar con un aviso en el segundo.
   */
  const ARTEFACTO_DE = {
    pdf: { campo: "pdfBytes", tipo: TIPO_PDF, extension: "pdf", etiqueta: "PDF" },
    excel: { campo: "excelBytes", tipo: TIPO_EXCEL, extension: "xlsx", etiqueta: "Excel" },
  }

  /* Lo que dice un informe que no encontro nada, por familia. */
  const textoSinDatos = (renderer) => {
    const que = ES_KILOMETRAJE_DIARIO.has(renderer) ? "Sin recorrido"
      : ES_EXCESOS.has(renderer) ? "Sin excesos"
      : ES_HORAS_MOTOR.has(renderer) ? "Sin horas de motor"
      : ES_CONSUMO.has(renderer) ? "Sin consumo medido"
      : ES_TEMPERATURA.has(renderer) || ES_REGISTRO_TEMPERATURA.has(renderer) ? "Sin lecturas de temperatura"
      : ES_EVENTOS_REGLAS.has(renderer) ? "Sin eventos de las reglas elegidas"
      : ES_VISITAS_GEOCERCAS.has(renderer) ? "Sin visitas a geocercas"
      : ES_VIAJES.has(renderer) ? "Sin viajes"
      : "Sin datos"
    return `${que} en el período para los vehículos elegidos`
  }

  /*
   * EL EXCEL SE ARMA AL PEDIRLO (16-12-2026): al apretar «Exportar Excel» o al
   * pasar la vista previa a Excel. Armar los dos al generar costaba 3 a 5 s
   * en cada informe, para un archivo que casi nunca se baja. Es el MISMO libro
   * (la misma funcion sobre el mismo informe), una sola vez.
   */
  let excelEnCamino = null
  const asegurarExcel = async () => {
    const vista = vistaDedicada.value
    if (!vista?.armarExcel || vista.artefactos?.excelBytes?.byteLength) return
    if (!excelEnCamino) {
      excelEnCamino = vista.armarExcel().finally(() => { excelEnCamino = null })
    }
    const { excelBytes, hojas } = await excelEnCamino
    if (vistaDedicada.value !== vista) return
    vistaDedicada.value = { ...vista, artefactos: { ...vista.artefactos, excelBytes, hojas } }
  }

  const descargarArtefactoDeServidor = (formato) => {
    const vista = vistaDedicada.value

    if (!LEE_DEL_SERVIDOR.has(vista?.renderer)) return "no-aplica"

    const { campo, tipo, extension, etiqueta } = ARTEFACTO_DE[formato]
    const bytes = vista.artefactos?.[campo]

    if (!bytes?.byteLength) {
      errorDeDescarga.value =
        `El informe está en pantalla pero su archivo ${etiqueta} no quedó ` +
        "armado. Volvé a generarlo; si vuelve a pasar, avisá a soporte."
      return "sin-archivo"
    }

    // Los MISMOS bytes que la pantalla esta mostrando, sin esperar nada.
    descargarArchivo(
      new Blob([bytes], { type: tipo }),
      `${vista.nombre || vista.artefactos.filename}.${extension}`,
    )

    return "descargado"
  }

  /* El nombre de lo que esta en pantalla, para los informes que no traen su
   * archivo armado (el motor generico y el de recorrido). */
  const nombreDeLoGenerado = () => {
    const primero = (assets.value || []).find((a) => selectedAssetIdSet.value.has(normalizeReportId(a.id)))
      || (assets.value || [])[0]
    return nombreDeDescarga({
      informe: template.value?.name,
      empresa: companyNameById.value.get(normalizeReportId(primero?.companyId)) || "",
      desde: dateFrom.value,
      hasta: dateTo.value,
    })
  }

  const exportExcel = async (charts = {}, reportRowsOverride = null) => {
    if (!hayArchivo.value || dateRangeError.value) {
      return false
    }

    errorDeDescarga.value = ""

    /*
     * El informe exporta lo que la pantalla esta mostrando y no un
     * recalculo del motor generico. Misma puerta que el PDF.
     */
    await asegurarExcel()
    const estado = descargarArtefactoDeServidor("excel")
    if (estado !== "no-aplica") return estado === "descargado"

    const { exportAssetReportExcel } =
      await import("../../utils/reports/export/assetReportExportUtils.js")

    const reportRowsSnapshot = Array.isArray(reportRowsOverride)
      ? reportRowsOverride
      : reportRows.value

    await exportAssetReportExcel({
      // El archivo tiene que explicarse solo.
      cobertura: coberturaDelRango.value,
      template: template.value,
      reportColumns: [...reportColumns.value],
      reportRows: reportRowsSnapshot,
      dateFrom: dateFrom.value,
      dateTo: dateTo.value,
      charts,
      nombre: nombreDeLoGenerado(),
    })

    return true
  }

  /**
   * Los informes con armado propio de pagina.
   *
   * No pasan por el motor generico porque no son una tabla con membrete:
   * tienen mapa, grafico y sus propias secciones. Lo que si comparten es
   * la cabecera, el pie y la paleta -- son el mismo informe de la misma
   * empresa.
   */
  const exportarInformeDedicado = async () => {
    /*
     * Solo el informe de RECORRIDO llega aca: los que traen su archivo
     * del servidor ya salieron por `descargarArtefactoDeServidor`, que
     * corre antes y no depende de `ultimaEjecucion`.
     */
    const ejecucion = ultimaEjecucion.value

    if (!ejecucion) {
      // Nunca un `return false` muudo: eso es exactamente lo que hacia
      // que el boton pareciera roto.
      errorDeDescarga.value =
        "No hay una generación en memoria para exportar. Volvé a generar el informe."
      return false
    }

    /*
     * El import pesado --557 KB: jsPDF, el motor de rutas, el
     * geocodificado inverso-- queda para el unico informe que lo usa.
     * Los demas ni lo piden: su descarga ya ocurrio antes de llegar aca.
     */
    const servicio = await import("../../services/reports/routeReportService.js")

    // El informe de recorrido es de UN vehiculo: con varios elegidos se
    // hace el del primero, y quien llama avisa cuantos quedaron afuera.
    const [activo] = ejecucion.assets

    if (!activo) return false

    await servicio.exportRouteDetailPdf({
      // Lo que ya se armo para la pantalla: el PDF imprime eso mismo.
      report: vistaDedicada.value?.informe || null,
      asset: activo,
      points: ejecucion.getReportsForAsset(activo) || [],
      dateFrom: ejecucion.dateFrom,
      dateTo: ejecucion.dateTo,
      nombre: nombreDeLoGenerado(),
    })

    return true
  }

  const exportPdf = async (charts = {}, reportRowsOverride = null) => {
    if (!hayArchivo.value || dateRangeError.value) {
      return false
    }

    errorDeDescarga.value = ""

    /*
     * La MISMA puerta que el Excel, y antes que nada: estos informes no
     * asignan `ultimaEjecucion`, asi que preguntarle a
     * `exportarInformeDedicado` primero era morir en su guardia.
     */
    const estado = descargarArtefactoDeServidor("pdf")
    if (estado !== "no-aplica") return estado === "descargado"

    if (template.value?.pdfRenderer) {
      return exportarInformeDedicado()
    }

    const { exportAssetReportPdf } =
      await import("../../utils/reports/export/assetReportExportUtils.js")

    const reportRowsSnapshot = Array.isArray(reportRowsOverride)
      ? reportRowsOverride
      : reportRows.value

    await Promise.resolve(
      exportAssetReportPdf({
        template: template.value,
        reportColumns: [...reportColumns.value],
        reportRows: reportRowsSnapshot,
        dateFrom: dateFrom.value,
        dateTo: dateTo.value,
        charts,
        nombre: nombreDeLoGenerado(),
      }),
    )

    return true
  }

  watch(
    template,
    () => {
      resetExecution()
    },
    {
      immediate: true,
    },
  )

  /*
   * Cambiar filtros invalida la vista previa existente,
   * pero no genera automáticamente un nuevo reporte.
   */
  watch([dateFrom, dateTo, selectedVehicleGroupId, selectedAssetIds], () => {
    clearReportPreview()
  })

  /*
   * La lista de los que miden se pide en cuanto la plantilla elegida es
   * el registro, y no al abrir el modal: cuando el modal se abre, la
   * plantilla puede no estar asignada todavia en ese mismo tick, y
   * entonces la lista no se pedia nunca y se ofrecian los 103.
   */
  watch(
    () => template.value?.pdfRenderer,
    (renderer) => {
      if (ES_REGISTRO_TEMPERATURA.has(renderer)) cargarEquiposConSonda()
      if (ES_EVENTOS_REGLAS.has(renderer)) cargarOpcionesDeEventos()
      if (ES_VISITAS_GEOCERCAS.has(renderer)) cargarOpcionesDeVisitas()
      estimacionDelRegistro.value = null
      estimacionDeEventos.value = null
      estimacionDeVisitas.value = null
      estimacionDeViajes.value = null
      estimarRegistro()
    },
    { immediate: true },
  )

  /* La estimacion de eventos, con cada cambio y con un respiro. */
  let relojDeEventos = null
  watch(
    [dateFrom, dateTo, () => vehiculosDelPedido.value.length, () => reglasElegidas.value.join(","),
     () => template.value?.pdfRenderer],
    () => {
      if (!ES_EVENTOS_REGLAS.has(template.value?.pdfRenderer)) return
      clearReportPreview()
      clearTimeout(relojDeEventos)
      relojDeEventos = setTimeout(estimarEventos, 350)
    },
  )

  /* La estimacion de visitas, igual. */
  let relojDeVisitas = null
  watch(
    [dateFrom, dateTo, () => vehiculosDelPedido.value.length, () => geocercasElegidas.value.join(","),
     () => gruposElegidos.value.join(","), () => template.value?.pdfRenderer],
    () => {
      if (!ES_VISITAS_GEOCERCAS.has(template.value?.pdfRenderer)) return
      clearReportPreview()
      clearTimeout(relojDeVisitas)
      relojDeVisitas = setTimeout(estimarVisitas, 350)
    },
  )

  /* Otra presentacion es otro PDF: la previa vieja ya no es la que se pide. */
  watch(presentacionViajes, () => {
    if (ES_VIAJES.has(template.value?.pdfRenderer)) clearReportPreview()
  })
  watch([dateFrom, dateTo], () => {
    if (!presentacionElegida.value) {
      presentacionViajes.value = presentacionSugerida(dateFrom.value, dateTo.value)
    }
  }, { immediate: true })

  /* La estimacion de viajes, igual. */
  let relojDeViajes = null
  watch(
    [dateFrom, dateTo, () => vehiculosDelPedido.value.length, () => template.value?.pdfRenderer],
    () => {
      if (!ES_VIAJES.has(template.value?.pdfRenderer)) return
      clearReportPreview()
      clearTimeout(relojDeViajes)
      relojDeViajes = setTimeout(estimarViajes, 350)
    },
  )

  /* Y con cada cambio de fechas o de vehiculos, con un respiro. */
  let relojDeEstimacion = null
  watch(
    [dateFrom, dateTo, () => vehiculosDelPedido.value.length,
     () => template.value?.pdfRenderer],
    () => {
      if (!ES_REGISTRO_TEMPERATURA.has(template.value?.pdfRenderer)) return
      clearTimeout(relojDeEstimacion)
      relojDeEstimacion = setTimeout(estimarRegistro, 350)
    },
  )

  watch(availableAssetIdsSignature, () => {
    const availableAssetIds = new Set(
      availableAssets.value.map((asset) => {
        return normalizeReportId(asset.id)
      }),
    )

    const nextSelectedAssetIds = selectedAssetIds.value.filter((assetId) => {
      return availableAssetIds.has(normalizeReportId(assetId))
    })

    if (nextSelectedAssetIds.length !== selectedAssetIds.value.length) {
      aplicarSeleccion(nextSelectedAssetIds)
    }

    if (!ningunoEsTodos && !selectedAssetIds.value.length && availableAssets.value.length) {
      // Los del INFORME y no los del grupo: el registro ofrece solo los
      // que miden temperatura, y la preseleccion no puede traer los 103
      // por la puerta de atras.
      aplicarSeleccion(assetsDelInforme.value.map((asset) => asset.id))
    }
  })

  watch(selectedVehicleGroupId, () => {
    // Con «ninguno es todos» el grupo FILTRA y la eleccion se conserva
    // (`selectedAssets` ya deja solo los del grupo).
    if (ningunoEsTodos) return
    aplicarSeleccion(groupFilteredAssets.value.map((asset) => asset.id))
  })


  watch(
    groupOptions,
    (options) => {
      const selectedGroupExists = options.some((group) => {
        return normalizeReportId(group.id) === normalizeReportId(selectedVehicleGroupId.value)
      })

      if (!selectedGroupExists) {
        selectedVehicleGroupId.value = "all"
      }
    },
    {
      immediate: true,
    },
  )

  return {
    dateFrom,
    dateTo,
    assetSearch,

    /*
     * Alias que usa EjecutarInforme.vue.
     */
    selectedGroupId: selectedVehicleGroupId,
    selectedVehicleGroupId,
    selectedTagId,

    selectedAssetIds,
    selectedAssetIdSet,
    vehiculosDelPedido,
    assetsDelInforme,
    aplicarSeleccion,
    groupOptions,
    groupNameById,
    groupAssetCount,
    selectedAssetCount,
    selectedGroupLabel,
    filteredAssets,
    reportColumns,
    reportRows,
    reportEmptyReason,
    coberturaDelRango,
    avisoDeCorte,
    reportSummary,
    dedicatedPdfRenderer: computed(() => template.value?.pdfRenderer || ""),
    dedicatedPreview: computed(() => vistaDedicada.value?.informe || null),
    /*
     * EL AVISO DEL TOPE, despues de generar: por arriba de 2.000 filas
     * el PDF sale con el resumen y el grafico pero sin la tabla, y hay
     * que decirlo en la pantalla y no solo adentro del PDF -- quien
     * mira la previa tiene que entender ahi mismo por que baja el
     * Excel.
     */
    avisoDelRegistro: computed(() => {
      const m = vistaDedicada.value?.informe?.model
      if (!ES_REGISTRO_TEMPERATURA.has(vistaDedicada.value?.renderer)) return ""
      if (!m || m.totals.entraEnElPdf) return ""

      return (
        `El registro tiene ${m.totals.filas.toLocaleString("es-CL")} lecturas, más ` +
        "de las 2.000 que entran en el PDF: el PDF trae el resumen y el gráfico " +
        "del período completo, y el registro va entero en el Excel."
      )
    }),
    dedicatedRenderer: computed(() => vistaDedicada.value?.renderer || ""),
    dedicatedArtifacts: computed(() => vistaDedicada.value?.artefactos || null),
    avanceDelInforme,
    limiteVelocidad,
    duracionMinima,
    umbralRalenti,
    precioLitro,
    ultimoPrecio,
    cargarCombustible,
    pideParametrosDeVelocidad: computed(() =>
      ES_EXCESOS.has(template.value?.pdfRenderer),
    ),
    pideUmbralDeRalenti: computed(() =>
      ES_HORAS_MOTOR.has(template.value?.pdfRenderer),
    ),
    /*
     * El precio del litro lo piden los DOS informes que pueden poner un
     * costo: ralenti y consumo. Estaba atado a `pideUmbralDeRalenti`
     * porque hasta ahora el unico que lo usaba era horas de motor, y
     * dejarlo asi habria escondido el campo justo en el informe de
     * combustible.
     */
    /*
     * El RANGO lo piden los tres informes de temperatura: el registro
     * tambien marca lo que se salio. El piso y el intervalo, solo los
     * dos que resumen.
     */
    pideRangoDeTemperatura: computed(() =>
      ES_TEMPERATURA.has(template.value?.pdfRenderer)
      || ES_REGISTRO_TEMPERATURA.has(template.value?.pdfRenderer),
    ),
    pidePisoDeExcursion: computed(() =>
      ES_TEMPERATURA.has(template.value?.pdfRenderer),
    ),
    esRegistroDeTemperatura: computed(() =>
      ES_REGISTRO_TEMPERATURA.has(template.value?.pdfRenderer),
    ),
    esEventosDeReglas: computed(() => ES_EVENTOS_REGLAS.has(template.value?.pdfRenderer)),
    opcionesDeEventos,
    reglasElegidas,
    alternarRegla,
    eventosNoEntran,
    /*
     * LO QUE VA A SALIR, antes de apretar Generar: cuantas alertas, cuantos
     * dias calcula el motor y por que, y si no entra, que hacer.
     */
    avisoDeEventos: computed(() => {
      if (!ES_EVENTOS_REGLAS.has(template.value?.pdfRenderer)) return ""
      if (!reglasElegidas.value.length) return "Elegí al menos una regla."
      const e = estimacionDeEventos.value
      if (!e) return ""
      const n = (v) => Number(v || 0).toLocaleString("es-CL")
      if (e.diasADetectar > e.topeDias) {
        return (
          `Hay ${n(e.diasADetectar)} días de reglas inactivas que habría que calcular sobre ` +
          `la telemetría, y en un pedido entran ${n(e.topeDias)}. Acortá el período, o ` +
          "aplicá la regla a datos anteriores: queda guardado y el informe lo lee al instante."
        )
      }
      if (e.alertas > e.topeEventos) {
        return `Son ${n(e.alertas)} alertas y en un informe entran ${n(e.topeEventos)}. ` +
          "Elegí menos reglas, menos vehículos o un período más corto."
      }
      const partes = [`${n(e.alertas)} ${e.alertas === 1 ? "alerta" : "alertas"} de la bandeja`]
      if (e.diasACalcular) {
        partes.push(`${n(e.diasACalcular)} ${e.diasACalcular === 1 ? "día" : "días"} ` +
                    "en que la regla no avisaba: los calcula el motor y la fila lo dice")
      }
      return `${partes.join(" · ")}.`
    }),
    esViajes: computed(() => ES_VIAJES.has(template.value?.pdfRenderer)),
    viajesNoEntran,
    avisoDeViajes: computed(() => {
      if (!ES_VIAJES.has(template.value?.pdfRenderer)) return ""
      const e = estimacionDeViajes.value
      if (!e) return ""
      const n = (v) => Number(v || 0).toLocaleString("es-CL")
      if (e.segundosACalcular > e.topeSegundos) {
        return (
          `Hay ${n(e.diasACalcular)} días-vehículo que el cálculo nocturno no cubrió, y ` +
          `calcularlos tardaría unos ${n(Math.round(e.segundosACalcular))} s, más de los ` +
          `${n(e.topeSegundos)} que entran. Acortá el período o elegí menos vehículos.`
        )
      }
      const partes = []
      if (e.diasACalcular) {
        partes.push(`${n(e.diasACalcular)} días-vehículo se calculan al pedir el informe (unos ` +
                    `${n(Math.max(1, Math.round(e.segundosACalcular)))} s): el cálculo nocturno todavía no pasó.`)
      }
      partes.push(avisoDeLargoDeViajes(e, presentacionViajes.value))
      return partes.filter(Boolean).join(" ")
    }),
    presentacionViajes,
    elegirPresentacionViajes,
    presentacionSugeridaDeViajes: computed(() => presentacionSugerida(dateFrom.value, dateTo.value)),
    esVisitasDeGeocercas: computed(() => ES_VISITAS_GEOCERCAS.has(template.value?.pdfRenderer)),
    opcionesDeVisitas,
    geocercasElegidas,
    gruposElegidos,
    alternarGeocerca,
    alternarGrupo,
    visitasNoEntran,
    /*
     * LO QUE VA A SALIR: cuantas geocercas y cruces, y cuantos dias calcula
     * el informe porque el nocturno no los cubrio. Si no entra, que hacer.
     */
    avisoDeVisitas: computed(() => {
      if (!ES_VISITAS_GEOCERCAS.has(template.value?.pdfRenderer)) return ""
      const e = estimacionDeVisitas.value
      if (!e) return ""
      const n = (v) => Number(v || 0).toLocaleString("es-CL")
      if (e.segundosACalcular > e.topeSegundos) {
        return (
          "Hay días que el cálculo nocturno no cubrió, y calcularlos al pedir el informe " +
          `tardaría unos ${n(Math.round(e.segundosACalcular))} s, más de los ` +
          `${n(e.topeSegundos)} que entran. Acortá el período, elegí menos vehículos o menos rutas.`
        )
      }
      if (e.cruces > e.topeCruces) {
        return `Son ${n(e.cruces)} cruces y en un informe entran ${n(e.topeCruces)}. ` +
          "Elegí menos geocercas, menos vehículos o un período más corto."
      }
      const partes = [`${n(e.geocercas)} ${e.geocercas === 1 ? "geocerca" : "geocercas"}`,
                      `${n(e.cruces)} ${e.cruces === 1 ? "cruce" : "cruces"} del cálculo nocturno`]
      if (e.diasACalcular) {
        partes.push(`${n(e.diasACalcular)} ${e.diasACalcular === 1 ? "día-geocerca" : "días-geocerca"} ` +
                    `que el nocturno no cubrió: los calcula el informe (unos ${n(Math.max(1, Math.round(e.segundosACalcular)))} s)`)
      }
      if (e.diasSinDatos) {
        partes.push(`${n(e.diasSinDatos)} sin datos de geocercas desactivadas`)
      }
      return `${partes.join(" · ")}.`
    }),
    temperaturaMinima,
    temperaturaMaxima,
    pisoExcursion,
    /*
     * El paso lo piden LAS DOS versiones: es la grilla del registro del
     * basico y la del grafico de las dos. Si lo pidiera una sola, el
     * mismo periodo daria graficos de distinta resolucion segun la
     * version, que es lo que la prueba del catalogo no deja pasar.
     */
    pideIntervaloDeRegistro: computed(() =>
      ES_TEMPERATURA.has(template.value?.pdfRenderer),
    ),
    intervaloRegistro,
    /*
     * CUANTO VA A PESAR EL REGISTRO, antes de generarlo.
     *
     * Las filas son un intervalo por vehiculo con sonda, asi que el paso
     * elegido cambia el tamano del informe en un orden de magnitud: la
     * flota de trece vehiculos con paso de 60 da 312 filas por dia y con
     * paso de 5, 3.744. El servidor rechaza arriba de 20.000, y el
     * formulario tiene que decirlo antes y no despues del error.
     */
    avisoDelIntervalo: computed(() => {
      const vehiculos = sondasSinRango.value?.vehiculos
      if (!vehiculos || !dateFrom.value || !dateTo.value) return ""
      const dias = Math.max(
        1,
        Math.round(
          (new Date(`${dateTo.value}T12:00`) - new Date(`${dateFrom.value}T12:00`))
            / 86400000,
        ) + 1,
      )
      const filas = Math.round((dias * 1440) / (Number(intervaloRegistro.value) || 60))
        * vehiculos
      const paginas = Math.max(1, Math.round(filas / 48))
      const n = (v) => v.toLocaleString("es-CL")
      if (filas > 20000) {
        return (
          `${n(filas)} intervalos por vehículo para ${vehiculos} vehículos: más de ` +
          "los 20.000 que entran en un informe. Elegí un intervalo más ancho o un " +
          "período más corto."
        )
      }
      return `${n(filas)} filas de registro, unas ${n(paginas)} páginas de tabla.`
    }),
    sondasSinRango,
    cargarSondasSinRango,
    cargarEquiposConSonda,
    /*
     * EL AVISO DEL VOLUMEN, antes de apretar Generar. Dice cuantas
     * lecturas son siempre, y cuando no entran dice que hacer: es la
     * unica forma de que nadie vuelva a colgar la pestaña con un
     * pedido de 204.246 lecturas.
     */
    avisoDelVolumen: computed(() => {
      const e = estimacionDelRegistro.value
      if (!e || !ES_REGISTRO_TEMPERATURA.has(template.value?.pdfRenderer)) return ""
      const n = (v) => Number(v || 0).toLocaleString("es-CL")
      if (!e.lecturas) return "El período elegido no tiene lecturas de temperatura."
      if (e.lecturas > e.tope) {
        return (
          `Este pedido son ${n(e.lecturas)} lecturas y en el navegador entran ` +
          `${n(e.tope)}: la pestaña se congelaría. Elegí menos vehículos o un ` +
          "período más corto."
        )
      }
      return `${n(e.lecturas)} lecturas en ${e.vehiculos} ` +
        `${e.vehiculos === 1 ? "vehículo" : "vehículos"}.`
    }),
    registroNoEntra,
    /*
     * EL AVISO DE A CUANTAS SONDAS LES VA A CAER ESTE RANGO.
     *
     * Un rango unico sobre un vehiculo con dos regimenes --HXHR49 lleva
     * una sonda en -13,5 y la otra en +4,2 de mediana-- le inventa
     * excursiones a una de las dos. El formulario lo dice ANTES de
     * generar, con los nombres, y no despues en una nota del PDF.
     */
    avisoDelRango: computed(() => {
      const r = sondasSinRango.value
      if (!r || temperaturaMinima.value === "" || temperaturaMaxima.value === "") return ""
      if (!r.sinRango) return "Todas las sondas tienen rango propio: este no se va a usar."
      const riesgo = (r.vehiculosDeRiesgo || []).join(", ")
      return (
        `Se va a aplicar a ${r.sinRango} ` +
        `${r.sinRango === 1 ? "sonda" : "sondas"} sin rango propio` +
        (riesgo
          ? `. Ojo con ${riesgo}: llevan sondas a temperaturas distintas y un ` +
            "rango único les marca excursiones falsas."
          : ".")
      )
    }),
    pidePrecioDelLitro: computed(() =>
      ES_HORAS_MOTOR.has(template.value?.pdfRenderer) ||
      ES_CONSUMO.has(template.value?.pdfRenderer),
    ),
    singleAssetReport: esDeUnSoloActivo,
    fleetMileageReport: computed(() => ES_KILOMETRAJE_DIARIO.has(template.value?.pdfRenderer)),
    incluirSinMovimiento,
    hasReport,
    hayArchivo,
    asegurarExcel,
    hasExecutedReport,
    dateRangeError,
    errorDeDescarga,
    canExecuteReport,

    getAssetLabel,
    toggleAsset,
    selectFilteredAssets,
    clearSelectedAssets,
    executeReport,
    exportExcel,
    exportPdf,
    resetExecution,

    /*
     * Alias temporal para mantener compatibilidad.
     */
    getAssetGroupLabel: getAssetVehicleGroupLabel,
    getAssetVehicleGroupLabel,
  }
}
