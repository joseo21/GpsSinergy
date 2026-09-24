import { computed, ref, shallowRef, watch } from "vue"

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

const FECHA_HORA_BITACORA = new Intl.DateTimeFormat("es-CL", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
})

const formatearFechaHoraDeBitacora = (fecha) => {
  return fecha ? FECHA_HORA_BITACORA.format(new Date(fecha)) : "-"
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
  const COLUMNAS_DE_KILOMETRAJE = [
    { key: "vehiculo", label: "Vehículo" },
    { key: "patente", label: "Patente" },
    { key: "totalKm", label: "Distancia" },
    { key: "activeDays", label: "Días con recorrido" },
    { key: "movingHours", label: "Horas en marcha" },
    { key: "idleHours", label: "Ralentí" },
    { key: "averageSpeed", label: "Vel. promedio" },
    { key: "maxSpeed", label: "Vel. máxima" },
    { key: "fuelLiters", label: "Consumo" },
    { key: "fuelPer100Km", label: "L/100km" },
    { key: "fuelSource", label: "Fuente del consumo" },
    { key: "fuelSelectionReason", label: "Por qué esa fuente" },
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

    if (vistaDedicada.value?.renderer === "daily-mileage") {
      const informe = vistaDedicada.value.informe
      const hayPatente = informe.model.allRows.some((fila) => fila.patente)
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
   * Las filas de la vista previa del kilometraje.
   *
   * Son las MISMAS que exporta el Excel, porque la pantalla y el archivo
   * leen este arreglo. Los kilometros van como texto formateado y no como
   * numero suelto porque la tabla y la hoja los muestran igual.
   */
  const filasDeKilometraje = (informe) => {
    const km = (valor) =>
      `${Number(valor).toLocaleString("es-CL", { maximumFractionDigits: 1 })} km`
    const horas = (minutos) => {
      const total = Math.max(0, Math.round(minutos))

      return total >= 60 ? `${Math.floor(total / 60)} h ${total % 60} min` : `${total} min`
    }

    const filas = informe.includeWithoutMovement
      ? [...informe.model.rows, ...informe.model.idleRows]
      : informe.model.rows

    return filas.map((fila) => ({
      id: `kilometraje-${fila.assetId}`,
      asset: { id: fila.assetId, vehiculo: fila.label, patente: fila.patente },
      values: {
        vehiculo: fila.label,
        patente: fila.patente || "—",
        totalKm: km(fila.totalKm),
        activeDays: `${fila.activeDays} de ${informe.model.days.length}`,
        movingHours: horas(fila.movingMinutes),
        idleHours: fila.reportsIgnition ? horas(fila.idleMinutes) : "no reporta",
        averageSpeed:
          fila.averageSpeed === null
            ? "sin dato"
            : `${Number(fila.averageSpeed).toLocaleString("es-CL", { maximumFractionDigits: 1 })} km/h`,
        maxSpeed: `${fila.maxSpeed} km/h`,
        /*
         * "no reporta" y "0,0 L" son cosas distintas: el primero es que
         * el equipo no manda la variable, el segundo que anduvo sin
         * gastar. Mostrarlos igual invita a sumar un cero inventado.
         */
        fuelLiters: !fila.fuelReported
          ? "no reporta"
          : Number.isFinite(fila.fuelLiters)
            ? `${Number(fila.fuelLiters).toLocaleString("es-CL", { maximumFractionDigits: 1 })} L`
            : "sin medir",
        fuelPer100Km: Number.isFinite(fila.fuelPer100Km)
          ? `${Number(fila.fuelPer100Km).toLocaleString("es-CL", { maximumFractionDigits: 1 })} L/100km`
          : "-",
        fuelSource: fila.fuelReported ? fila.fuelSourceLabel : "-",
        // El porque de la eleccion, en la misma fila que el numero.
        fuelSelectionReason: fila.fuelSelectionReason || "-",
        ...Object.fromEntries(
          informe.model.days.map((dia, indice) => {
            const valor = fila.kmPerDay[indice] || 0

            return [`dia-${dia.key}`, valor > 0 ? km(valor) : "-"]
          }),
        ),
      },
    }))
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
    } else if (templateSnapshot?.pdfRenderer === "daily-mileage") {
      const { buildDailyMileageReport } =
        await import("../../services/reports/routeReportService.js")
      const { buildPreviousPeriod } = await import("../../utils/reports/route/dailyMileageModel.js")

      /*
       * El periodo anterior es otra pasada de /api/history. Es la unica
       * forma de decir "recorrio un 12 % menos que la semana pasada", que
       * es lo que se mira antes que cualquier tabla. Si falla, el informe
       * sale sin la comparacion y lo dice: no se inventa una base.
       */
      const anterior = buildPreviousPeriod(dateFromSnapshot, dateToSnapshot)
      let getPreviousReportsForAsset = null

      if (anterior) {
        try {
          await precargarHistorial({
            assets: selectedAssetsSnapshot,
            desde: anterior.dateFrom,
            hasta: anterior.dateTo,
          })

          getPreviousReportsForAsset = crearProveedorDeHistorial({
            desde: anterior.dateFrom,
            hasta: anterior.dateTo,
          })
        } catch (error) {
          console.error("[informe] no se pudo traer el período anterior:", error)
        }
      }

      if (currentRunId !== reportExecutionRunId) return reportRows.value

      const informe = await buildDailyMileageReport({
        assets: selectedAssetsSnapshot,
        getReportsForAsset,
        getPreviousReportsForAsset,
        dateFrom: dateFromSnapshot,
        dateTo: dateToSnapshot,
        includeWithoutMovement: incluirSinMovimiento.value,
      })

      if (currentRunId !== reportExecutionRunId) return reportRows.value

      vistaDedicada.value = { renderer: "daily-mileage", informe }
      reportRows.value = filasDeKilometraje(informe)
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

  /**
   * Los graficos del Excel del kilometraje.
   *
   * Son las mismas dos series que dibuja el PDF -- la tendencia de la
   * flota y el ranking -- pero como grafico nativo de Excel y no como
   * imagen pegada: en la hoja se puede filtrar, reordenar y seguir
   * mirando el grafico. Lo que no cambia es de donde salen los numeros.
   */
  const graficosDelKilometraje = (informe) => {
    const ranking = informe.model.rows.slice(0, 10)

    return {
      enabled: true,
      items: [
        {
          id: "km-por-dia",
          type: "bar",
          key: "totalKm",
          label: "Kilómetros por día de la flota",
          unit: "km",
          decimals: 1,
          color: "#102372",
          labels: informe.model.fleetKmPerDay.map((dia) => `${dia.weekday} ${dia.label}`),
          values: informe.model.fleetKmPerDay.map((dia) => Number(dia.km.toFixed(1))),
        },
        {
          id: "ranking",
          type: "bar",
          key: "totalKm",
          label: "Vehículos que más recorrieron",
          unit: "km",
          decimals: 1,
          color: "#ff6600",
          labels: ranking.map((fila) => fila.label),
          values: ranking.map((fila) => Number(fila.totalKm.toFixed(1))),
        },
      ].filter((item) => item.values.length > 1),
    }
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
    if (vistaDedicada.value?.renderer === "daily-mileage") {
      const informe = vistaDedicada.value.informe
      const { exportAssetReportExcel } =
        await import("../../utils/reports/export/assetReportExportUtils.js")

      await exportAssetReportExcel({
      // El archivo tiene que explicarse solo.
      cobertura: coberturaDelRango.value,
        template: { ...template.value, name: informe.title },
        reportColumns: [...reportColumns.value],
        reportRows: reportRows.value,
        dateFrom: dateFrom.value,
        dateTo: dateTo.value,
        charts: graficosDelKilometraje(informe),
      })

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

    if (renderer === "daily-mileage") {
      await servicio.exportDailyMileagePdf({
        // Lo que ya se armo para la pantalla, graficos incluidos.
        report: vistaDedicada.value?.informe || null,
        assets: ejecucion.assets,
        getReportsForAsset: ejecucion.getReportsForAsset,
        dateFrom: ejecucion.dateFrom,
        dateTo: ejecucion.dateTo,
      })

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

  /*
   * Incluir o sacar los que no se movieron no vuelve a calcular nada:
   * el informe ya esta armado y esto solo elige que filas se muestran.
   * Volver a ejecutar seria pedir de nuevo el historial de veintiun
   * vehiculos para tachar dieciseis filas.
   */
  watch(incluirSinMovimiento, (incluir) => {
    if (vistaDedicada.value?.renderer !== "daily-mileage") return

    const informe = { ...vistaDedicada.value.informe, includeWithoutMovement: incluir }

    vistaDedicada.value = { renderer: "daily-mileage", informe }
    reportRows.value = filasDeKilometraje(informe)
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
    singleAssetReport: esDeUnSoloActivo,
    fleetMileageReport: computed(() => template.value?.pdfRenderer === "daily-mileage"),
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
