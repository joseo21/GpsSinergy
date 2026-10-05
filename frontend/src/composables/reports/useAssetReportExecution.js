import { computed, ref, shallowRef, watch } from "vue"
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
import { ensureReportEventsForAssets, getReportEventsForAsset } from "./useGeneratedReportEvents.js"
import { useReportEventRules } from "./useReportEventRules.js"
import { normalizeReportTemplateEventRuleIds } from "./useReportTemplates.js"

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

export function useAssetReportExecution({ template, assets, companies, geofences, groups }) {
  const { eventRulesById } = useReportEventRules()

  const today = new Date()
  const weekAgo = new Date(today)

  weekAgo.setDate(today.getDate() - 7)

  let reportExecutionRunId = 0

  const dateFrom = ref(toDateInputValue(weekAgo))
  const dateTo = ref(toDateInputValue(today))
  const assetSearch = ref("")
  const debouncedAssetSearch = useDebouncedValue(assetSearch, 120)

  const selectedVehicleGroupId = ref("all")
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
   * Lo que el informe dedicado va a mostrar. La vista previa tiene que
   * ensenar LO MISMO que el PDF: si la pantalla arma un mapa de toda la
   * flota y una tabla de viajes, y el archivo arma el recorrido de un
   * camion, son dos informes distintos con el mismo nombre.
   */
  const vistaDedicada = ref(null)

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

  const activeEventRuleIds = computed(() => {
    return new Set(
      Array.from(eventRulesById.value.values())
        .filter((rule) => rule?.active !== false)
        .filter((rule) => String(rule?.id) !== "all")
        .map((rule) => String(rule.id)),
    )
  })

  const templateEventRuleIds = computed(() => {
    return normalizeReportTemplateEventRuleIds(template.value, activeEventRuleIds.value)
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

  const groupAssetCount = computed(() => {
    return groupFilteredAssets.value.length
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
      return groupFilteredAssets.value
    }

    return groupFilteredAssets.value.filter((asset) => {
      const companyName = companyNameById.value.get(normalizeReportId(asset.companyId))

      return getAssetSearchText(asset, companyName).includes(term)
    })
  })

  const selectedAssets = computed(() => {
    if (!selectedAssetIds.value.length) {
      return []
    }

    return groupFilteredAssets.value.filter((asset) => {
      return selectedAssetIdSet.value.has(normalizeReportId(asset.id))
    })
  })

  const selectedAssetCount = computed(() => {
    return selectedAssets.value.length
  })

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
  const LEE_DEL_SERVIDOR = new Set([...ES_KILOMETRAJE_DIARIO, ...ES_EXCESOS])

  /*
   * Los parametros que el cliente elige al pedir el informe de excesos.
   * Vacio = usar los limites configurados por tipo de vehiculo.
   */
  const limiteVelocidad = ref("")
  const duracionMinima = ref(30)

  const COLUMNAS_DE_KILOMETRAJE = [
    { key: "vehiculo", label: "Vehículo" },
    { key: "patente", label: "Patente" },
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
        { key: "patente", label: "Patente" },
        { key: "duracion", label: "Duración del exceso" },
        { key: "limite", label: "Límite" },
        { key: "velMax", label: "Máxima alcanzada" },
        { key: "exceso", label: "Exceso" },
      ]
    }

    if (ES_KILOMETRAJE_DIARIO.has(vistaDedicada.value?.renderer)) {
      const informe = vistaDedicada.value.informe
      const hayPatente = informe.model.rows.some((fila) => fila.patente)
      const dias = informe.model.days.map((dia) => ({ key: `dia-${dia.key}`, label: dia.label }))

      return [
        ...COLUMNAS_DE_KILOMETRAJE.filter((columna) => {
          return columna.key !== "patente" || hayPatente
        }),
        ...dias,
      ]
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

  const canExecuteReport = computed(() => {
    return Boolean(
      selectedAssets.value.length && templateEventRuleIds.value.length && !dateRangeError.value,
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
    reportRows.value = []
  }

  const resetExecution = () => {
    assetSearch.value = ""
    selectedVehicleGroupId.value = "all"

    // Un informe de un solo vehiculo arranca con uno, no con la flota
    // entera marcada y un aviso de que casi todo se va a ignorar.
    aplicarSeleccion(groupFilteredAssets.value.map((asset) => asset.id))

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
      asset: { id: e.deviceId, vehiculo: e.vehiculo, patente: e.patente },
      values: {
        gravedad: ETIQUETA[e.gravedad] || e.gravedad,
        fecha: e.fecha,
        vehiculo: e.vehiculo,
        patente: e.patente || "—",
        duracion: `${Math.round(e.duracionS)} s`,
        limite: `${e.limite} km/h`,
        velMax: `${Math.round(e.velMax)} km/h`,
        exceso: `+${Math.round(e.excesoMax)} km/h`,
      },
    }))
  }

  const filasDeKilometraje = (informe) => {
    const km = (valor) =>
      `${Number(valor).toLocaleString("es-CL", { maximumFractionDigits: 1 })} km`
    const horas = (minutos) => {
      const total = Math.max(0, Math.round(minutos))

      return total >= 60 ? `${Math.floor(total / 60)} h ${total % 60} min` : `${total} min`
    }

    return informe.model.rows.map((fila) => ({
      id: `kilometraje-${fila.deviceId}`,
      asset: { id: fila.deviceId, vehiculo: fila.label, patente: fila.patente },
      values: {
        vehiculo: fila.label,
        patente: fila.patente || "—",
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

      const esExcesos = ES_EXCESOS.has(templateSnapshot.pdfRenderer)
      const version = templateSnapshot.pdfRenderer.endsWith("-basic")
        ? "basico"
        : "profesional"

      let informe
      if (esExcesos) {
        const { buildSpeedingReport } = await import(
          "../../services/reports/speedingService.js"
        )
        informe = await buildSpeedingReport({
          desde, hasta, version, clientLabel: empresa,
          // Vacio = los limites configurados por tipo de vehiculo.
          limite: Number(limiteVelocidad.value) || null,
          duracion: Number(duracionMinima.value),
        })
      } else {
        const { buildDailyKmReport } = await import(
          "../../services/reports/dailyKmReportService.js"
        )
        informe = await buildDailyKmReport({ desde, hasta, version, clientLabel: empresa })
      }

      if (!vigente()) return reportRows.value

      avanceDelInforme.value = { etapa: "Armando el documento", parte: 2, de: 3 }

      const artefactos = esExcesos
        ? await (await import("../../services/reports/speedingArtifacts.js"))
            .buildSpeedingArtifacts(informe)
        : await (await import("../../services/reports/dailyKmArtifacts.js"))
            .buildDailyKmArtifacts(informe)

      if (!vigente()) return reportRows.value

      avanceDelInforme.value = { etapa: "Listo", parte: 3, de: 3 }

      vistaDedicada.value = { renderer: templateSnapshot.pdfRenderer, informe, artefactos }
      reportRows.value = esExcesos ? filasDeExcesos(informe) : filasDeKilometraje(informe)
      executedAt.value = new Date().toISOString()
      reportEmptyReason.value =
        (esExcesos ? informe.model.totals.total : informe.model.totals.assets)
          ? ""
          : "No hay datos para el período consultado."
      coberturaDelRango.value = null
      avisoDeCorte.value = null
    } catch (error) {
      if (!vigente()) return reportRows.value

      console.error("[informe] lectura del servidor:", error)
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
    const selectedAssetsSnapshot = [...selectedAssets.value]
    const reportColumnsSnapshot = [...reportColumns.value]
    const companyNameByIdSnapshot = new Map(companyNameById.value)
    const eventRulesByIdSnapshot = new Map(eventRulesById.value)
    const geofencesSnapshot = [...(geofences?.value || [])]
    const templateEventRuleIdsSnapshot = templateEventRuleIds.value

    const templateSnapshot = {
      ...template.value,
      eventRuleIds: templateEventRuleIdsSnapshot,
      eventRuleId: templateEventRuleIdsSnapshot[0] || null,
    }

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

      ensureReportEventsForAssets({
        assets: assetBatch,
        getReportsForAsset,
        eventRulesById: eventRulesByIdSnapshot,
        eventRuleIds: templateEventRuleIdsSnapshot,
      })

      generatedRows.push(
        ...buildAssetReportRows({
          selectedAssets: assetBatch,
          reportColumns: reportColumnsSnapshot,
          companyNameById: companyNameByIdSnapshot,
          dateFrom: dateFromSnapshot,
          dateTo: dateToSnapshot,
          getReportsForAsset,
          getReportEventsForAsset,
          template: templateSnapshot,
          eventRulesById: eventRulesByIdSnapshot,
          geofences: geofencesSnapshot,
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

  const exportExcel = async (charts = {}, reportRowsOverride = null) => {
    if (!hasReport.value || dateRangeError.value) {
      return false
    }

    /*
     * El informe de kilometraje exporta lo que la pantalla esta
     * mostrando -- sus filas y sus dos series -- y no un recalculo del
     * motor generico. Es la misma regla que el PDF.
     */
    if (LEE_DEL_SERVIDOR.has(vistaDedicada.value?.renderer)) {
      const { descargarBytes, TIPO_EXCEL } = await import(
        "../../services/reports/artefactos.js"
      )
      const a = vistaDedicada.value.artefactos

      // Los MISMOS bytes que la pantalla esta mostrando.
      descargarBytes(a.excelBytes, TIPO_EXCEL, `${a.filename}.xlsx`)

      return true
    }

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
  const exportarInformeDedicado = async (renderer) => {
    const ejecucion = ultimaEjecucion.value

    if (!ejecucion) return false

    const servicio = await import("../../services/reports/routeReportService.js")

    if (LEE_DEL_SERVIDOR.has(renderer)) {
      const { descargarBytes, TIPO_PDF } = await import(
        "../../services/reports/artefactos.js"
      )

      // Los MISMOS bytes que la pantalla esta mostrando. Generar de nuevo
      // daria otros numeros si el dia en curso avanzo entre una cosa y la
      // otra, y ademas volveria a abrir el camino que este arreglo cerro.
      const art = vistaDedicada.value.artefactos
      descargarBytes(art.pdfBytes, TIPO_PDF, `${art.filename}.pdf`)

      return true
    }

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
    })

    return true
  }

  const exportPdf = async (charts = {}, reportRowsOverride = null) => {
    if (!hasReport.value || dateRangeError.value) {
      return false
    }

    if (template.value?.pdfRenderer) {
      return exportarInformeDedicado(template.value.pdfRenderer)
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

    if (!selectedAssetIds.value.length && availableAssets.value.length) {
      aplicarSeleccion(groupFilteredAssets.value.map((asset) => asset.id))
    }
  })

  watch(selectedVehicleGroupId, () => {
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
     * Alias temporal para no romper ReportExecutionModal.vue.
     */
    selectedGroupId: selectedVehicleGroupId,
    selectedVehicleGroupId,

    selectedAssetIds,
    selectedAssetIdSet,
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
    dedicatedRenderer: computed(() => vistaDedicada.value?.renderer || ""),
    dedicatedArtifacts: computed(() => vistaDedicada.value?.artefactos || null),
    avanceDelInforme,
    limiteVelocidad,
    duracionMinima,
    pideParametrosDeVelocidad: computed(() =>
      ES_EXCESOS.has(template.value?.pdfRenderer),
    ),
    singleAssetReport: esDeUnSoloActivo,
    fleetMileageReport: computed(() => ES_KILOMETRAJE_DIARIO.has(template.value?.pdfRenderer)),
    incluirSinMovimiento,
    hasReport,
    hasExecutedReport,
    dateRangeError,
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
