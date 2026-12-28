import { REPORT_TEMPLATE_STATUS } from "../../../data/reportCatalog.js"
import {
} from "../../../composables/reports/useReportTemplates.js"

/*
 * VEINTICUATRO Y NO DOCE. Con el informe de eventos de reglas (29-10-2026)
 * el catalogo de fabrica paso a trece, y con doce por pagina el
 * decimotercero quedaba SOLO en una segunda pagina que nadie abre -- lo
 * encontro `previa.mjs`, que cuenta los botones «Ejecutar» contra la
 * lista de informes. El catalogo entero tiene que entrar en la primera.
 */
export const REPORTS_VIEW_PAGE_SIZE = 24

export const REPORTS_VIEW_TYPE_FILTERS = [
  {
    id: "all",
    label: "Todos",
  },
  {
    id: "custom",
    label: "Creados",
  },
  {
    id: "default",
    label: "Base",
  },
]

const REPORTS_VIEW_EVENT_RULE_STYLES = {
  all: {
    iconClass: "bg-[#102372]",
    eventClass: "bg-[#eef3ff] text-[#102372]",
  },
  movement: {
    iconClass: "bg-emerald-600",
    eventClass: "bg-emerald-50 text-emerald-700",
  },
  stops: {
    iconClass: "bg-[#ff6600]",
    eventClass: "bg-[#fff3eb] text-[#ff6600]",
  },
  idle: {
    iconClass: "bg-amber-500",
    eventClass: "bg-amber-50 text-amber-700",
  },
  speeding: {
    iconClass: "bg-red-600",
    eventClass: "bg-red-50 text-red-700",
  },
  geofence: {
    iconClass: "bg-violet-600",
    eventClass: "bg-violet-50 text-violet-700",
  },
  alerts: {
    iconClass: "bg-rose-600",
    eventClass: "bg-rose-50 text-rose-700",
  },
  gpsSignal: {
    iconClass: "bg-sky-600",
    eventClass: "bg-sky-50 text-sky-700",
  },
  fuel: {
    iconClass: "bg-lime-600",
    eventClass: "bg-lime-50 text-lime-700",
  },
  can: {
    iconClass: "bg-cyan-600",
    eventClass: "bg-cyan-50 text-cyan-700",
  },
  engine: {
    iconClass: "bg-indigo-600",
    eventClass: "bg-indigo-50 text-indigo-700",
  },
  ignition: {
    iconClass: "bg-orange-600",
    eventClass: "bg-orange-50 text-orange-700",
  },
}

export const normalizeReportsViewSearch = (value) => {
  return String(value || "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
}

export const getReportsViewStats = (reportTemplates = []) => {
  return {
    defaults: reportTemplates.filter((template) => template.isDefault).length,
    custom: reportTemplates.filter((template) => !template.isDefault).length,
  }
}

const getCategoryLabel = (categoryLabelById, categoryId) => {
  return categoryLabelById.get(categoryId) || "Sin categoria"
}

const getEventRuleLabels = (eventRuleLabelById, eventRuleIds = []) => {
  return eventRuleIds
    .map((eventRuleId) => eventRuleLabelById.get(String(eventRuleId)) || "")
    .filter(Boolean)
}

const getEventRuleSummary = (eventRuleLabels = []) => {
  if (!eventRuleLabels.length) return "Sin reglas"
  if (eventRuleLabels.length <= 2) return eventRuleLabels.join(" + ")

  return `${eventRuleLabels[0]} + ${eventRuleLabels.length - 1} mas`
}

const getInactiveRuleSummary = (eventRuleLabels = []) => {
  if (!eventRuleLabels.length) return "Sin reglas activas"
  if (eventRuleLabels.length === 1) return `${eventRuleLabels[0]} inactiva`

  return `${eventRuleLabels.length} reglas inactivas`
}

const getEventRuleStyle = (eventRuleId) => {
  return REPORTS_VIEW_EVENT_RULE_STYLES[eventRuleId] || REPORTS_VIEW_EVENT_RULE_STYLES.all
}

const getEventInitial = (eventRuleLabel) => {
  return String(eventRuleLabel || "R")
    .trim()
    .slice(0, 1)
    .toUpperCase()
}

const buildReportsViewRow = ({ template, categoryLabelById }) => {
  const categoryLabel = getCategoryLabel(categoryLabelById, template.category)
  const eventStyle = getEventRuleStyle(template.reportTypeId)
  const isActive = template.status === REPORT_TEMPLATE_STATUS.ACTIVE
  const description = template.description || "Sin descripcion"
  const canEdit = Boolean(template.id)

  return {
    id: template.id,
    template,
    name: template.name || "Informe sin nombre",
    description,
    eventInitial: getEventInitial(template.name),
    categoryLabel,
    categoryId: template.category,
    canEdit,
    iconClass: eventStyle.iconClass,
    eventClass: eventStyle.eventClass,
    typeLabel: template.isDefault ? "Base" : "Creado",
    typeClass: template.isDefault ? "bg-[#eef3ff] text-[#102372]" : "bg-[#fff3eb] text-[#ff6600]",
    statusLabel: isActive ? "Activo" : "Inactivo",
    statusClass: isActive ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500",
    searchText: normalizeReportsViewSearch(
      [
        template.name,
        description,
        template.reportTypeId,
        categoryLabel,
        template.isDefault ? "base" : "creado",
        template.status,
      ].join(" "),
    ),
  }
}

export const buildReportsViewRows = ({
  reportTemplates = [],
  activeEventRuleIds,
  categoryLabelById,
  eventRuleLabelById,
}) => {
  return reportTemplates
    .map((template) => {
      return buildReportsViewRow({
        template,
        activeEventRuleIds,
        categoryLabelById,
        eventRuleLabelById,
      })
    })
    .filter(Boolean)
    .sort((firstReport, secondReport) => {
      const firstIsDefault = firstReport.template.isDefault ? 1 : 0
      const secondIsDefault = secondReport.template.isDefault ? 1 : 0

      if (firstIsDefault !== secondIsDefault) return firstIsDefault - secondIsDefault

      return firstReport.name.localeCompare(secondReport.name, "es")
    })
}

/*
 * BASICO O PROFESIONAL (28-12-2026, reports-2). Un informe profesional es el
 * que dibuja el renderizador «-pro» (indicadores, graficos y hallazgos); el
 * resto es basico. Un informe creado a partir de uno profesional lo hereda.
 */
export const REPORTS_VIEW_LEVEL_FILTERS = [
  { id: "all", label: "Todos" },
  { id: "basic", label: "Básicos" },
  { id: "pro", label: "Profesionales" },
]
export const esInformeProfesional = (template = {}) =>
  [template.pdfRenderer, template.id, template.reportTypeId].some((v) => /-pro$/.test(String(v || "")))

export const filterReportsViewRows = ({
  reportRows = [],
  reportSearch = "",
  selectedReportType = "all",
  selectedCategory = "all",
  selectedLevel = "all",
  selectedSort = "alphabetical-asc",
  /*
   * EL ORDEN «PERFIL» (19-11-2026, al unificar la biblioteca de Informes con
   * la de Flota): los informes recomendados para el perfil operacional de
   * los activos van primero. `prioridad(template)` lo decide (menor = antes);
   * sin ella, «perfil» ordena por nombre.
   */
  prioridad = null,
}) => {
  const term = normalizeReportsViewSearch(reportSearch)

  const filteredRows = reportRows.filter((report) => {
    if (selectedReportType === "custom" && report.template.isDefault) return false
    if (selectedReportType === "default" && !report.template.isDefault) return false
    if (selectedCategory !== "all" && report.categoryId !== selectedCategory) return false
    if (selectedLevel === "pro" && !esInformeProfesional(report.template)) return false
    if (selectedLevel === "basic" && esInformeProfesional(report.template)) return false
    if (!term) return true

    return report.searchText.includes(term)
  })

  return filteredRows.sort((firstReport, secondReport) => {
    if (selectedSort === "perfil" && prioridad) {
      const a = prioridad(firstReport.template)
      const b = prioridad(secondReport.template)
      if (a !== b) return a - b
    }

    if (selectedSort === "alphabetical-desc") {
      return secondReport.name.localeCompare(firstReport.name, "es")
    }

    if (selectedSort === "default-first") {
      const firstIsDefault = firstReport.template.isDefault ? 0 : 1
      const secondIsDefault = secondReport.template.isDefault ? 0 : 1

      if (firstIsDefault !== secondIsDefault) return firstIsDefault - secondIsDefault
    }

    if (selectedSort === "custom-first") {
      const firstIsCustom = firstReport.template.isDefault ? 1 : 0
      const secondIsCustom = secondReport.template.isDefault ? 1 : 0

      if (firstIsCustom !== secondIsCustom) return firstIsCustom - secondIsCustom
    }

    return firstReport.name.localeCompare(secondReport.name, "es")
  })
}
