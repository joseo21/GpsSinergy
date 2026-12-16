import { computed, ref, watch } from "vue"

import {
  defaultReportTemplates,
  REPORT_TEMPLATE_STATUS,
  REPORT_TEMPLATE_TYPES,
  REQUIRED_REPORT_COLUMN_IDS,
  REQUIRED_REPORT_FILTER_IDS,
} from "../../data/reportCatalog.js"
import { createApiReportsAdapter } from "../../services/reports/apiReportsAdapter.js"
import { empresaActiva } from "../../services/reports/empresaActiva.js"
import { normalizeReportBehaviorOptions } from "../../utils/reports/config/reportBehaviorOptions.js"
import { normalizeReportOutputOptions } from "../../utils/reports/config/reportOutputOptions.js"
import { normalizeReportWidgets } from "../../utils/reports/config/reportWidgetUtils.js"

const { plantillas, guardarPlantilla, actualizarPlantilla, eliminarPlantilla } = createApiReportsAdapter()
const DEPRECATED_REPORT_TEMPLATE_IDS = new Set(["alerts-report"])

const isDeprecatedReportTemplate = (template = {}) => {
  return DEPRECATED_REPORT_TEMPLATE_IDS.has(String(template?.id || ""))
}

const withRequiredValues = (values, requiredValues) => {
  return Array.from(new Set([...requiredValues, ...(Array.isArray(values) ? values : [])]))
}

/* LOS DEL CATALOGO NO SE ELIMINAN (16-12-2026): los define el producto. La
 * API tambien lo rechaza (409). */
export const esDelCatalogo = (template = {}) =>
  Boolean(template?.isDefault || template?.type === REPORT_TEMPLATE_TYPES.DEFAULT || template?.origin === "fabrica")

export const canDeleteReportTemplate = (template = {}) => {
  return Boolean(template?.id) && !esDelCatalogo(template)
}

const cloneReportTemplate = (template) => {
  const widgets = normalizeReportWidgets(template.widgets)

  return {
    ...template,
    filters: withRequiredValues(template.filters, REQUIRED_REPORT_FILTER_IDS),
    columns: withRequiredValues(template.columns, REQUIRED_REPORT_COLUMN_IDS),
    widgets,
    behaviorOptions: normalizeReportBehaviorOptions(template.behaviorOptions),
    outputOptions: normalizeReportOutputOptions(template.outputOptions),
  }
}

const getStoredArrayOrSeedArray = (storedValue, seedValue) => {
  return Array.isArray(storedValue) && storedValue.length ? storedValue : seedValue || []
}

export const resolveReportTemplateWidgets = (template = {}, seedTemplate = {}) => {
  return getStoredArrayOrSeedArray(template.widgets, seedTemplate.widgets)
}

/**
 * Lo guardado gana sobre la semilla, campo por campo.
 *
 * Hasta el 02-10-2026 habia dos excepciones, para `daily-itinerary` y
 * `geofence-events`: cuando la plantilla guardada tenia una
 * `presetVersion` mas vieja que la del catalogo, se le reponia el preset
 * entero o se le fusionaban las columnas. Las dos plantillas se fueron
 * con el catalogo viejo, asi que las excepciones tambien.
 *
 * Si hiciera falta de nuevo para una plantilla nueva, el patron esta en
 * la historia de git. Dejarlo "por las dudas" significaba un `if` que
 * nunca se cumple y que nadie se anima a sacar.
 */
export const mergeStoredDefaultTemplate = (template, seedTemplate) => {
  return cloneReportTemplate({
    ...seedTemplate,
    ...template,
    id: seedTemplate.id,
    type: REPORT_TEMPLATE_TYPES.DEFAULT,
    isDefault: true,
    status: template.status || seedTemplate.status,
    presetVersion: template.presetVersion || seedTemplate.presetVersion,
    filters: getStoredArrayOrSeedArray(template.filters, seedTemplate.filters),
    columns: getStoredArrayOrSeedArray(template.columns, seedTemplate.columns),
    widgets: resolveReportTemplateWidgets(template, seedTemplate),
    behaviorOptions: {
      ...(seedTemplate.behaviorOptions || {}),
      ...(template.behaviorOptions || {}),
    },
    outputOptions: {
      ...(seedTemplate.outputOptions || {}),
      ...(template.outputOptions || {}),
    },
    createdAt: template.createdAt || seedTemplate.createdAt,
    updatedAt: template.updatedAt || seedTemplate.updatedAt,
  })
}

const mergeStoredReportTemplates = (storedTemplates = []) => {
  // Las ocultas ya vienen filtradas por el servidor: `hidden` reemplazo a
  // la lista de ids borrados que se guardaba en el navegador.
  const deletedTemplateIds = new Set()
  const seedTemplatesById = new Map(
    defaultReportTemplates.map((template) => [String(template.id), template]),
  )
  const storedTemplateIds = new Set()

  const activeStoredTemplates = storedTemplates.filter((template) => {
    const templateId = String(template?.id || "")

    return !isDeprecatedReportTemplate(template) && !deletedTemplateIds.has(templateId)
  })

  const mergedTemplates = activeStoredTemplates.map((template) => {
    const templateId = String(template.id)
    const seedTemplate = seedTemplatesById.get(templateId)

    storedTemplateIds.add(templateId)

    if (!seedTemplate) {
      return cloneReportTemplate(template)
    }

    if (!seedTemplate.isDefault) {
      return cloneReportTemplate({
        ...seedTemplate,
        ...template,
        filters: getStoredArrayOrSeedArray(template.filters, seedTemplate.filters),
        columns: getStoredArrayOrSeedArray(template.columns, seedTemplate.columns),
        widgets: getStoredArrayOrSeedArray(template.widgets, seedTemplate.widgets),
        behaviorOptions: {
          ...(seedTemplate.behaviorOptions || {}),
          ...(template.behaviorOptions || {}),
        },
        outputOptions: {
          ...(seedTemplate.outputOptions || {}),
          ...(template.outputOptions || {}),
        },
      })
    }

    return mergeStoredDefaultTemplate(template, seedTemplate)
  })

  const missingSeedTemplates = defaultReportTemplates.filter((template) => {
    const templateId = String(template.id)

    return !storedTemplateIds.has(templateId) && !deletedTemplateIds.has(templateId)
  })

  return [...mergedTemplates, ...missingSeedTemplates.map(cloneReportTemplate)]
}

const createReportId = (name = "reporte") => {
  const normalizedName = String(name)
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")

  const suffix =
    typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID().slice(0, 8)
      : String(Date.now()).slice(-8)

  return `${normalizedName || "reporte"}-${suffix}`
}

/**
 * Traduce una plantilla del servidor a la forma que usa la vista.
 *
 * `origen` distingue las dos cosas que guarda el servidor: una plantilla
 * propia de la empresa, o la version editada de una de fabrica -- que
 * conserva el id del catalogo, para poder reconocerla.
 */
const desdeElServidor = (plantilla) => ({
  id: plantilla.id,
  name: plantilla.name,
  description: plantilla.description || "",
  reportTypeId: plantilla.reportTypeId,
  category: plantilla.category,
  module: plantilla.module,
  type:
    plantilla.origin === "fabrica" ? REPORT_TEMPLATE_TYPES.DEFAULT : REPORT_TEMPLATE_TYPES.CUSTOM,
  isDefault: plantilla.origin === "fabrica",
  status: plantilla.status || REPORT_TEMPLATE_STATUS.ACTIVE,
  filters: plantilla.filters || [],
  columns: plantilla.columns || [],
  widgets: plantilla.widgets || [],
  outputOptions: plantilla.outputOptions || {},
  behaviorOptions: plantilla.behaviorOptions || {},
  createdAt: plantilla.createdAt,
  updatedAt: plantilla.updatedAt,
})

/**
 * Lo que se ve es la mezcla de dos fuentes: las plantillas de fabrica,
 * que define el producto, y lo que la empresa guardo en el servidor.
 *
 * Una de fabrica editada pisa a la del catalogo porque comparte el id.
 * Una marcada `hidden` es una de fabrica que la empresa decidio no ver:
 * borrarla de verdad no serviria, volveria a aparecer en la proxima
 * carga porque la define el codigo.
 */
const mezclarConElCatalogo = (delServidor = []) => {
  const ocultas = new Set(delServidor.filter((item) => item.hidden).map((item) => String(item.id)))
  const guardadas = delServidor.filter((item) => !item.hidden).map(desdeElServidor)
  const guardadasPorId = new Map(guardadas.map((item) => [String(item.id), item]))

  const deFabrica = defaultReportTemplates
    .filter((item) => !ocultas.has(String(item.id)) && !guardadasPorId.has(String(item.id)))
    .map(cloneReportTemplate)

  return [...deFabrica, ...guardadas]
}

const reportTemplates = ref(defaultReportTemplates.map(cloneReportTemplate))

// El servidor manda: cada vez que llega la lista se rearma la vista.
watch(
  plantillas,
  (lista) => {
    reportTemplates.value = mezclarConElCatalogo(lista)
  },
  { immediate: true },
)
const getTemplateCollectionSignature = (templates = []) => {
  return JSON.stringify(
    templates.map((template) => ({
      id: template.id,
      reportTypeId: template.reportTypeId,
      name: template.name,
      category: template.category,
      module: template.module,
      type: template.type,
      status: template.status,
      isDefault: template.isDefault,
      filters: template.filters,
      columns: template.columns,
      widgets: template.widgets,
      behaviorOptions: template.behaviorOptions,
      outputOptions: template.outputOptions,
      presetVersion: template.presetVersion,
    })),
  )
}

const syncReportTemplatesWithSeed = () => {
  const mergedTemplates = mergeStoredReportTemplates(reportTemplates.value)

  if (
    getTemplateCollectionSignature(mergedTemplates) ===
    getTemplateCollectionSignature(reportTemplates.value)
  ) {
    return
  }

  reportTemplates.value = mergedTemplates
}

const normalizeTemplatePayload = (payload = {}) => {
  const now = new Date().toISOString()
  return {
    id: payload.id || createReportId(payload.name),
    name: payload.name || "Nuevo informe",
    category: payload.category || "fleet",
    module: payload.module || "assets",
    reportTypeId: payload.reportTypeId || null,
    type: payload.type || REPORT_TEMPLATE_TYPES.CUSTOM,
    status: payload.status || REPORT_TEMPLATE_STATUS.ACTIVE,
    isDefault: Boolean(payload.isDefault),
    description: payload.description || "",
    filters: withRequiredValues(payload.filters, REQUIRED_REPORT_FILTER_IDS),
    columns: withRequiredValues(payload.columns, REQUIRED_REPORT_COLUMN_IDS),
    widgets: normalizeReportWidgets(payload.widgets, { fallback: ["table"] }),
    behaviorOptions: normalizeReportBehaviorOptions(payload.behaviorOptions),
    outputOptions: normalizeReportOutputOptions(payload.outputOptions),
    presetVersion: payload.presetVersion || null,
    createdAt: payload.createdAt || now,
    updatedAt: now,
  }
}

export function useReportTemplates() {
  syncReportTemplatesWithSeed()

  const templates = computed(() => reportTemplates.value)

  /** Solo los campos que guarda el servidor. */
  const aFormatoDeServidor = (template) => ({
    id: template.id,
    name: template.name,
    description: template.description,
    reportTypeId: template.reportTypeId,
    category: template.category,
    module: template.module,
    origin: template.isDefault ? "fabrica" : "propia",
    status: template.status,
    hidden: false,
    filters: template.filters,
    columns: template.columns,
    widgets: template.widgets,
    outputOptions: template.outputOptions,
    behaviorOptions: template.behaviorOptions,
  })

  // Copia local optimista: el servidor confirma con la recarga.
  const setReportTemplates = (templatesList) => {
    reportTemplates.value = templatesList
      .filter((template) => !isDeprecatedReportTemplate(template))
      .map(cloneReportTemplate)
  }

  const createReportTemplate = async (payload = {}) => {
    const nextTemplate = normalizeTemplatePayload({
      ...payload,
      type: payload.type || REPORT_TEMPLATE_TYPES.CUSTOM,
      isDefault: false,
    })

    setReportTemplates([nextTemplate, ...reportTemplates.value])
    await guardarPlantilla(aFormatoDeServidor(nextTemplate), empresaActiva())

    return nextTemplate
  }

  const updateReportTemplate = async (templateId, changes = {}) => {
    let updatedTemplate = null

    const nextTemplates = reportTemplates.value.map((template) => {
      if (String(template.id) !== String(templateId)) {
        return template
      }

      const nextTemplate = normalizeTemplatePayload({
        ...template,
        ...changes,
        id: template.id,
        type: template.isDefault ? REPORT_TEMPLATE_TYPES.DEFAULT : changes.type || template.type,
        isDefault: template.isDefault,
        createdAt: template.createdAt,
      })

      updatedTemplate = nextTemplate

      return nextTemplate
    })

    setReportTemplates(nextTemplates)

    /*
     * EDITAR ES ACTUALIZAR ESA MISMA (16-12-2026). La propia va por PATCH: el
     * alta (POST) le inventaba un id nuevo --sale del nombre con un sufijo al
     * azar-- y cada edicion dejaba OTRA plantilla al lado de la original. La
     * del catalogo sigue por el alta, que le conserva el id.
     */
    if (updatedTemplate) {
      const datos = aFormatoDeServidor(updatedTemplate)
      if (esDelCatalogo(updatedTemplate)) {
        await guardarPlantilla(datos, empresaActiva())
      } else {
        const { id, origin, hidden, ...cambios } = datos
        void origin
        void hidden
        if (!(await actualizarPlantilla(id, cambios))) return null
      }
    }

    return updatedTemplate
  }

  const deleteReportTemplate = async (templateId) => {
    const targetTemplate = reportTemplates.value.find((template) => {
      return String(template.id) === String(templateId)
    })

    if (!canDeleteReportTemplate(targetTemplate)) return false

    // Sin sacarla antes de la respuesta: si la API la rechaza, sigue ahi. Con
    // exito, la recarga de `eliminarPlantilla` la saca.
    // Su programacion se detiene y sus corridas quedan en «Generados»: lo
    // hace la API, en una transaccion.
    return Boolean(await eliminarPlantilla(templateId))
  }

  return {
    reportTemplates: templates,
    createReportTemplate,
    updateReportTemplate,
    deleteReportTemplate,
  }
}
