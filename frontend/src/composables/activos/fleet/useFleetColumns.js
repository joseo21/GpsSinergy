import { computed, ref, unref, watch } from "vue"

const defaultNormalizeText = (value) => {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
}

const buildColumnsSignature = (columns = []) => {
  if (!Array.isArray(columns)) return ""

  return columns
    .map((column) => {
      return [
        column.key,
        column.label,
        column.width,
        column.align,
        column.locked,
        column.defaultVisible,
      ]
        .map((value) => String(value ?? ""))
        .join(":")
    })
    .join("|")
}

const clampColumnWidth = (value, fallback = 110) => {
  const numberValue = Number(value)

  if (!Number.isFinite(numberValue)) return fallback

  // Hasta 800 (14-12-2026): con 420, una columna que la tabla estiraba a
  // 511 px se ACHICABA al arrastrarla hacia la derecha.
  return Math.min(Math.max(numberValue, 72), 800)
}

const parseColumnWidth = (value, fallback = 110) => {
  if (typeof value === "number") return clampColumnWidth(value, fallback)

  const match = String(value || "").match(/-?\d+(\.\d+)?/)
  const parsedValue = match ? Number(match[0]) : fallback

  return clampColumnWidth(parsedValue, fallback)
}

const normalizeColumnKeys = (keys = [], allowedKeys = []) => {
  if (!Array.isArray(keys)) return []

  const allowedKeySet = new Set(allowedKeys)

  return Array.from(
    new Set(
      keys.map((key) => String(key || "").trim()).filter((key) => key && allowedKeySet.has(key)),
    ),
  )
}

const normalizeColumnWidths = (widthsByKey = {}, columns = []) => {
  if (!widthsByKey || typeof widthsByKey !== "object" || Array.isArray(widthsByKey)) {
    return {}
  }

  return columns.reduce((normalizedWidths, column) => {
    if (widthsByKey[column.key] === undefined) return normalizedWidths

    return {
      ...normalizedWidths,
      [column.key]: clampColumnWidth(widthsByKey[column.key], parseColumnWidth(column.width)),
    }
  }, {})
}

export function useFleetColumns({ columns, normalizeText = defaultNormalizeText } = {}) {
  const columnSearch = ref("")
  const visibleColumnKeys = ref([])
  const columnOrderKeys = ref([])
  const columnWidthsByKey = ref({})

  const safeColumns = computed(() => {
    const value = unref(columns)

    return Array.isArray(value) ? value : []
  })

  const columnsSignature = computed(() => {
    return buildColumnsSignature(safeColumns.value)
  })

  const defaultColumnKeys = computed(() => {
    return safeColumns.value
      .filter((column) => column.defaultVisible !== false)
      .map((column) => column.key)
  })

  const orderedColumns = computed(() => {
    const columnsByKey = new Map(safeColumns.value.map((column) => [column.key, column]))
    const orderedKeys = columnOrderKeys.value.filter((key) => columnsByKey.has(key))
    const missingKeys = safeColumns.value
      .map((column) => column.key)
      .filter((key) => !orderedKeys.includes(key))

    return [...orderedKeys, ...missingKeys].map((key) => columnsByKey.get(key))
  })

  const configurableColumns = computed(() => orderedColumns.value)

  const filteredConfigurableColumns = computed(() => {
    const term = normalizeText(columnSearch.value)

    if (!term) return configurableColumns.value

    return configurableColumns.value.filter((column) => {
      return normalizeText(`${column.label} ${column.key}`).includes(term)
    })
  })

  /*
   * LA TABLA LLENA EL ANCHO (29-12-2026, pedido de José): los anchos que la
   * persona fijo arrastrando se respetan, y el sobrante se lo quedan las
   * columnas SIN ancho fijado: primero Activo y Direccion (`grow`); si las dos
   * tienen ancho fijado, las demas sin fijar. Si todas estan fijadas, la tabla
   * mide la suma (lo eligio la persona).
   */
  const visibleColumns = computed(() => {
    const selected = new Set(visibleColumnKeys.value)
    const visibles = orderedColumns.value.filter((column) => column.locked || selected.has(column.key))
    const sinFijar = (column) => !columnWidthsByKey.value[column.key]
    const crecenPrimero = visibles.filter((column) => column.grow && sinFijar(column))
    const crecen = new Set((crecenPrimero.length ? crecenPrimero : visibles.filter(sinFijar)).map((column) => column.key))

    return visibles.map((column) => {
      const anchoElegido = columnWidthsByKey.value[column.key]

      return {
        ...column,
        width: `${anchoElegido || parseColumnWidth(column.width)}px`,
        grow: crecen.has(column.key),
      }
    })
  })

  const firstVisibleColumnKey = computed(() => {
    return visibleColumns.value[0]?.key || ""
  })

  const resetColumns = () => {
    visibleColumnKeys.value = [...defaultColumnKeys.value]
    columnOrderKeys.value = safeColumns.value.map((column) => column.key)
    columnWidthsByKey.value = {}
    columnSearch.value = ""
  }

  /**
   * Reacomoda sin tocar que columnas estan elegidas: devuelve el orden
   * del catalogo y los anchos originales, pero conserva la seleccion.
   *
   * Es lo que hacia falta y no existia. "Restaurar" tambien reordena,
   * pero de paso borra la seleccion, asi que para enderezar una tabla
   * que quedo torcida de tanto arrastrar y estirar habia que rearmar las
   * columnas una por una.
   */
  const tidyColumns = () => {
    columnOrderKeys.value = safeColumns.value.map((column) => column.key)
    columnWidthsByKey.value = {}
  }

  const getColumnPreferences = () => {
    return {
      visibleColumnKeys: [...visibleColumnKeys.value],
      columnOrderKeys: [...columnOrderKeys.value],
      columnWidthsByKey: {
        ...columnWidthsByKey.value,
      },
    }
  }

  const applyColumnPreferences = (preferences = {}) => {
    if (!preferences || typeof preferences !== "object") return

    const safeKeys = safeColumns.value.map((column) => column.key)
    const lockedKeys = safeColumns.value
      .filter((column) => column.locked)
      .map((column) => column.key)
    const hasVisibleColumnKeys = Array.isArray(preferences.visibleColumnKeys)
    const hasColumnWidths = Boolean(
      preferences.columnWidthsByKey &&
      typeof preferences.columnWidthsByKey === "object" &&
      !Array.isArray(preferences.columnWidthsByKey),
    )
    const nextVisibleKeys = normalizeColumnKeys(preferences.visibleColumnKeys, safeKeys)
    const nextOrderKeys = normalizeColumnKeys(
      preferences.columnOrderKeys || preferences.order || preferences.columnOrder,
      safeKeys,
    )

    if (hasVisibleColumnKeys) {
      visibleColumnKeys.value = Array.from(new Set([...lockedKeys, ...nextVisibleKeys]))
    }

    if (nextOrderKeys.length) {
      columnOrderKeys.value = [
        ...nextOrderKeys,
        ...safeKeys.filter((key) => !nextOrderKeys.includes(key)),
      ]
    }

    if (hasColumnWidths) {
      columnWidthsByKey.value = normalizeColumnWidths(
        preferences.columnWidthsByKey,
        safeColumns.value,
      )
    }
  }

  const setColumnWidth = (columnKey, width) => {
    const column = safeColumns.value.find((item) => item.key === columnKey)

    if (!column) return

    columnWidthsByKey.value = {
      ...columnWidthsByKey.value,
      [columnKey]: clampColumnWidth(width, parseColumnWidth(column.width)),
    }
  }

  // CONGELAR LOS ANCHOS (29-12-2026, fleet-0): al empezar a arrastrar un
  // borde, cada columna queda con el ancho que se VE; asi cambia solo la
  // arrastrada y la tabla deja de repartir el sobrante entre las demas.
  const setColumnWidths = (anchos = {}) => {
    const siguientes = { ...columnWidthsByKey.value }
    for (const [key, width] of Object.entries(anchos || {})) {
      const column = safeColumns.value.find((item) => item.key === key)
      if (column) siguientes[key] = clampColumnWidth(width, parseColumnWidth(column.width))
    }
    columnWidthsByKey.value = siguientes
  }

  const moveColumn = (sourceColumnKey, targetColumnKey) => {
    if (!sourceColumnKey || !targetColumnKey || sourceColumnKey === targetColumnKey) return

    const safeKeys = safeColumns.value.map((column) => column.key)
    const nextOrder = columnOrderKeys.value.filter((key) => safeKeys.includes(key))

    safeKeys.forEach((key) => {
      if (!nextOrder.includes(key)) {
        nextOrder.push(key)
      }
    })

    const sourceIndex = nextOrder.indexOf(sourceColumnKey)
    const targetIndex = nextOrder.indexOf(targetColumnKey)

    if (sourceIndex < 0 || targetIndex < 0) return

    const [sourceKey] = nextOrder.splice(sourceIndex, 1)
    const adjustedTargetIndex = nextOrder.indexOf(targetColumnKey)
    const insertionIndex = sourceIndex < targetIndex ? adjustedTargetIndex + 1 : adjustedTargetIndex

    nextOrder.splice(insertionIndex, 0, sourceKey)
    columnOrderKeys.value = nextOrder
  }

  /*
   * CAMBIAN LAS COLUMNAS DISPONIBLES (30-12-2026, pendiente 454738e8): en
   * Itinerarios dependen de las señales de cada vehiculo, y hasta esa fecha se
   * volvia a las predeterminadas en cada cambio de vehiculo. Ahora se conserva
   * lo elegido (lo que sigue existiendo), y una columna NUEVA entra con su
   * visibilidad por defecto. La primera vez, las predeterminadas.
   */
  let clavesAnteriores = null
  watch(
    columnsSignature,
    () => {
      const claves = safeColumns.value.map((column) => column.key)
      if (!clavesAnteriores) {
        resetColumns()
      } else {
        const nuevas = new Set(claves.filter((key) => !clavesAnteriores.includes(key)))
        const fijas = safeColumns.value.filter((column) => column.locked).map((column) => column.key)
        visibleColumnKeys.value = Array.from(new Set([
          ...fijas,
          ...visibleColumnKeys.value.filter((key) => claves.includes(key)),
          ...defaultColumnKeys.value.filter((key) => nuevas.has(key)),
        ]))
        columnOrderKeys.value = [
          ...columnOrderKeys.value.filter((key) => claves.includes(key)),
          ...claves.filter((key) => !columnOrderKeys.value.includes(key)),
        ]
      }
      clavesAnteriores = claves
    },
    {
      immediate: true,
    },
  )

  /** «Seleccionar todas» (30-12-2026): todas las columnas de la tabla a la vista. */
  const selectAllColumns = () => {
    visibleColumnKeys.value = safeColumns.value.map((column) => column.key)
  }

  return {
    columnSearch,
    visibleColumnKeys,
    defaultColumnKeys,
    columnOrderKeys,
    columnWidthsByKey,
    configurableColumns,
    filteredConfigurableColumns,
    visibleColumns,
    firstVisibleColumnKey,
    resetColumns,
    tidyColumns,
    selectAllColumns,
    getColumnPreferences,
    applyColumnPreferences,
    setColumnWidth,
    setColumnWidths,
    moveColumn,
  }
}
