import { computed, ref, watch } from "vue"

import {
  defaultReportTemplates,
  REPORT_AVAILABLE_COLUMNS,
  REPORT_AVAILABLE_FILTERS,
  REPORT_AVAILABLE_WIDGETS,
  REPORT_TEMPLATE_STATUS,
  REPORT_TEMPLATE_TYPES,
  REPORT_TYPE_OPTIONS,
  REQUIRED_REPORT_COLUMN_IDS,
  REQUIRED_REPORT_FILTER_IDS,
} from "../../data/reportCatalog.js"
import { normalizeReportBehaviorOptions } from "../../utils/reports/config/reportBehaviorOptions.js"
import { normalizeReportOutputOptions } from "../../utils/reports/config/reportOutputOptions.js"
import {
  REPORT_WIDGET_IDS,
  normalizeReportWidgets,
} from "../../utils/reports/config/reportWidgetUtils.js"

const cloneList = (list) => {
  return Array.isArray(list) ? [...list] : []
}

const REPORT_COLUMN_ALIASES = {
  lastPosition: "address",
}

const normalizeColumnIds = (columns) => {
  return cloneList(columns).map((columnId) => REPORT_COLUMN_ALIASES[columnId] || columnId)
}

const withRequiredValues = (values, requiredValues) => {
  return Array.from(new Set([...requiredValues, ...cloneList(values)]))
}

const withRequiredColumns = (values) => {
  return withRequiredValues(normalizeColumnIds(values), REQUIRED_REPORT_COLUMN_IDS)
}

const getDefaultTemplateForReportType = (reportTypeId) => {
  const normalizedReportTypeId = String(reportTypeId || "")

  return defaultReportTemplates.find((template) => {
    return String(template.reportTypeId || "") === normalizedReportTypeId
  })
}

export const createEmptyReportDraft = () => {
  return {
    id: null,
    name: "Nuevo reporte personalizado",
    category: "fleet",
    module: "assets",
    reportTypeId: null,
    type: REPORT_TEMPLATE_TYPES.CUSTOM,
    status: REPORT_TEMPLATE_STATUS.ACTIVE,
    isDefault: false,
    presetVersion: null,
    description: "",
    filters: withRequiredValues([], REQUIRED_REPORT_FILTER_IDS),
    columns: withRequiredColumns(["patente", "vehiculo", "estado"]),
    widgets: [REPORT_WIDGET_IDS.summaryCards, REPORT_WIDGET_IDS.table],
    behaviorOptions: normalizeReportBehaviorOptions(),
    outputOptions: normalizeReportOutputOptions(),
  }
}

export const createReportDraftFromTemplate = (template = null) => {
  if (!template) {
    return createEmptyReportDraft()
  }


  return {
    id: template.id || null,
    name: template.name || "Reporte sin nombre",
    category: template.category || "fleet",
    module: template.module || "assets",
    reportTypeId: template.reportTypeId || null,
    type: template.type || REPORT_TEMPLATE_TYPES.CUSTOM,
    status: template.status || REPORT_TEMPLATE_STATUS.ACTIVE,
    isDefault: Boolean(template.isDefault),
    presetVersion: template.presetVersion || null,
    description: template.description || "",
    filters: withRequiredValues(template.filters, REQUIRED_REPORT_FILTER_IDS),
    columns: withRequiredColumns(template.columns),
    widgets: normalizeReportWidgets(template.widgets),
    behaviorOptions: normalizeReportBehaviorOptions(template.behaviorOptions),
    outputOptions: normalizeReportOutputOptions(template.outputOptions),
  }
}

export function useReportBuilder() {
  const reportDraft = ref(createEmptyReportDraft())

  const availableReportTypes = computed(() => REPORT_TYPE_OPTIONS)
  const availableFilters = computed(() => REPORT_AVAILABLE_FILTERS)
  const availableColumns = computed(() => REPORT_AVAILABLE_COLUMNS)
  const availableWidgets = computed(() => REPORT_AVAILABLE_WIDGETS)

  const selectedFiltersCount = computed(() => {
    return reportDraft.value.filters.length
  })

  const selectedColumnsCount = computed(() => {
    return reportDraft.value.columns.length
  })

  const setReportDraft = (template = null) => {
    reportDraft.value = createReportDraftFromTemplate(template)
  }

  const updateDraftField = (field, value) => {
    reportDraft.value = {
      ...reportDraft.value,
      [field]: value,
    }
  }

  const updateDraftOutputOption = (optionId, value) => {
    reportDraft.value = {
      ...reportDraft.value,
      outputOptions: normalizeReportOutputOptions({
        ...reportDraft.value.outputOptions,
        [optionId]: value,
      }),
    }
  }

  const updateDraftBehaviorOption = (optionId, value) => {
    reportDraft.value = {
      ...reportDraft.value,
      behaviorOptions: normalizeReportBehaviorOptions({
        ...reportDraft.value.behaviorOptions,
        [optionId]: value,
      }),
    }
  }

  const updateDraftReportType = (reportTypeId) => {
    const defaultTemplate = getDefaultTemplateForReportType(reportTypeId)
    const nextWidgets = defaultTemplate
      ? normalizeReportWidgets(defaultTemplate.widgets, { fallback: reportDraft.value.widgets })
      : reportDraft.value.widgets

    reportDraft.value = {
      ...reportDraft.value,
      reportTypeId: reportTypeId || null,
      category: defaultTemplate?.category || reportDraft.value.category,
      presetVersion: defaultTemplate?.presetVersion || null,
      columns: defaultTemplate
        ? withRequiredColumns(defaultTemplate.columns)
        : reportDraft.value.columns,
      widgets: nextWidgets,
      behaviorOptions: normalizeReportBehaviorOptions({
        ...(defaultTemplate?.behaviorOptions || {}),
        ...reportDraft.value.behaviorOptions,
      }),
      outputOptions: normalizeReportOutputOptions({
        ...(defaultTemplate?.outputOptions || {}),
        ...reportDraft.value.outputOptions,
      }),
    }
  }

  const toggleDraftListValue = (field, value) => {
    const currentValues = cloneList(reportDraft.value[field])
    const valueIndex = currentValues.indexOf(value)
    const requiredValues =
      field === "filters"
        ? REQUIRED_REPORT_FILTER_IDS
        : field === "columns"
          ? REQUIRED_REPORT_COLUMN_IDS
          : []

    if (requiredValues.includes(value) && valueIndex >= 0) return

    if (valueIndex >= 0) {
      currentValues.splice(valueIndex, 1)
    } else {
      currentValues.push(value)
    }

    const nextValues = field === "columns" ? normalizeColumnIds(currentValues) : currentValues

    reportDraft.value = {
      ...reportDraft.value,
      [field]: withRequiredValues(nextValues, requiredValues),
    }
  }

  const getReportPayload = () => {
    return {
      name: reportDraft.value.name,
      category: reportDraft.value.category,
      module: reportDraft.value.module,
      reportTypeId: reportDraft.value.reportTypeId,
      type: reportDraft.value.type,
      status: reportDraft.value.status,
      isDefault: reportDraft.value.isDefault,
      presetVersion: reportDraft.value.presetVersion || null,
      description: reportDraft.value.description,
      filters: withRequiredValues(reportDraft.value.filters, REQUIRED_REPORT_FILTER_IDS),
      columns: withRequiredColumns(reportDraft.value.columns),
      widgets: normalizeReportWidgets(reportDraft.value.widgets, { fallback: [] }),
      behaviorOptions: normalizeReportBehaviorOptions(reportDraft.value.behaviorOptions),
      outputOptions: normalizeReportOutputOptions(reportDraft.value.outputOptions),
    }
  }

  const canSaveDraft = computed(() => {
    return Boolean(
      String(reportDraft.value.name || "").trim() &&
      reportDraft.value.columns.length &&
      reportDraft.value.widgets.length,
    )
  })

  /*
   * LAS REGLAS QUE OFRECE EL PASO «EVENTOS» (17-12-2026): ninguna. El motor
   * de reglas del navegador se sacó el 21-10-2026 y los informes ya no las
   * usan --una regla vive en Configuración → Alertas y reglas, y lo que
   * disparó se ve en el informe «Eventos de reglas»--, pero el asistente
   * seguía leyendo esta lista y el composable ya no la devolvía: con
   * «Informe de viajes» revisaba `undefined.value` y el asistente quedaba
   * roto (pendiente crítico de Sebastián, 15-12-2026). Vacía y explicada.
   */
  const availableEventRules = computed(() => [])

  return {
    reportDraft,
    availableReportTypes,
    availableEventRules,
    availableFilters,
    availableColumns,
    availableWidgets,
    canSaveDraft,
    selectedFiltersCount,
    selectedColumnsCount,

    setReportDraft,
    updateDraftField,
    updateDraftReportType,
    updateDraftBehaviorOption,
    updateDraftOutputOption,
    toggleDraftListValue,
    getReportPayload,
  }
}
