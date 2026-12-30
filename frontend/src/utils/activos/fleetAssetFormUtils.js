import {
  DEFAULT_ASSET_TYPE,
  assetTypeOptions,
  getAssetTypeLabel,
  getAssetTypeMapIcon,
  getAssetTypeOption,
} from "./assetTypeOptions.js"
import { getOperationalProfile } from "./operationalProfileOptions.js"

export const fleetAssetFormSteps = [
  {
    key: "asset",
    label: "Activo",
    helper: "Nombre",
    eyebrow: "Módulo 01",
    title: "Datos del activo",
  },
  {
    key: "device",
    label: "Dispositivo",
    helper: "GPS / IMEI",
    eyebrow: "Módulo 02",
    title: "Dispositivo GPS",
  },
  {
    key: "admin",
    label: "Fechas",
    helper: "Ciclo",
    eyebrow: "Módulo 03",
    title: "Fechas administrativas",
  },
  {
    key: "metrics",
    label: "Métricas",
    helper: "Iniciales",
    eyebrow: "Módulo 04",
    title: "Métricas del activo",
  },
]

export const fleetCreateFormSteps = [
  {
    key: "asset",
    label: "Activo",
    helper: "Nombre",
    eyebrow: "Módulo 01",
    title: "Datos del activo",
  },
  {
    key: "tags",
    label: "Etiquetas",
    helper: "Clasificación",
    eyebrow: "Módulo 02",
    title: "Etiquetas del activo",
  },
  {
    key: "device",
    label: "Dispositivo",
    helper: "GPS / IMEI",
    eyebrow: "Módulo 03",
    title: "Dispositivo GPS",
  },
  // FECHAS Y METRICAS INICIALES SE SACARON (29-12-2026, decision de José):
  // la plataforma no tiene donde guardarlas. Queda un paso de solo lectura con
  // la fecha de alta y de donde salen el odometro y el horometro.
  {
    key: "alta",
    label: "Alta",
    helper: "Fecha y lecturas",
    eyebrow: "Módulo 04",
    title: "Fecha de alta y lecturas",
  },
]

export const fleetTrackerModelOptions = [
  {
    value: "teltonika-fmb920",
    manufacturer: "Teltonika",
    label: "FMB920",
    description: "Equipo compacto para vehículos livianos.",
  },
  {
    value: "teltonika-fmc130",
    manufacturer: "Teltonika",
    label: "FMC130",
    description: "GPS LTE con entradas/salidas vehiculares.",
  },
  {
    value: "concox-gt06n",
    manufacturer: "Concox",
    label: "GT06N",
    description: "Rastreador estándar para monitoreo vehicular.",
  },
  {
    value: "queclink-gv300",
    manufacturer: "Queclink",
    label: "GV300",
    description: "Equipo profesional para flota y telemetría básica.",
  },
  {
    value: "ruptela-eco5",
    manufacturer: "Ruptela",
    label: "Eco5",
    description: "Dispositivo GPS para gestión de flota.",
  },
]

export const fleetAssetTypeOptions = assetTypeOptions

export const normalizeFleetAssetTagIds = (tagIds = []) => {
  if (!Array.isArray(tagIds)) return []

  return [
    ...new Set(
      tagIds
        .map((tagId) => {
          if (tagId === null || tagId === undefined) return ""

          return String(tagId).trim()
        })
        .filter(Boolean),
    ),
  ]
}

export const createEmptyFleetEditForm = () => ({
  assetType: DEFAULT_ASSET_TYPE,
  assetTypeLabel: getAssetTypeLabel(DEFAULT_ASSET_TYPE),
  mapIcon: getAssetTypeMapIcon(DEFAULT_ASSET_TYPE),
  // Icono y color propios (30-12-2026, funcion a864202d): vacios = los del tipo.
  iconoPropio: "",
  colorIcono: "",
  sucursalId: "",
  assetTagIds: [],
  trackerModel: "",
  trackerModelLabel: "",
  trackerManufacturer: "",
  imei: "",
  protocol: "tcp",
  name: "",
  displayName: "",
  patente: "",
  description: "",
  entryDate: "",
  deactivationDate: "",
  suspensionDate: "",
  dailyHourmeter: "",
  totalHourmeter: "",
  odometer: "",
})

export const createEmptyFleetCreateForm = () => ({
  assetType: DEFAULT_ASSET_TYPE,
  assetTypeLabel: getAssetTypeLabel(DEFAULT_ASSET_TYPE),
  mapIcon: getAssetTypeMapIcon(DEFAULT_ASSET_TYPE),
  // Icono y color propios (30-12-2026, funcion a864202d): vacios = los del tipo.
  iconoPropio: "",
  colorIcono: "",
  sucursalId: "",
  assetTagIds: [],
  trackerModel: "",
  imei: "",
  protocol: "tcp",
  name: "",
  displayName: "",
  patente: "",
  description: "",
  entryDate: new Date().toISOString().slice(0, 10),
  deactivationDate: "",
  suspensionDate: "",
  dailyHourmeter: "",
  totalHourmeter: "",
  odometer: "",
  // Tanda 10 (29-12-2026, 0076): sin CAN se declara lo que marcaba el tablero.
  tieneCan: false,
  odometroInicial: "",
  horometroInicial: "",

  /*
   * Las dos marcas de medicion. Deciden si el vehiculo entra en las horas
   * de motor y el ralenti, asi que se editan con el resto de su ficha y
   * no en una pantalla aparte.
   */
  noMideMotor: false,
  ralentiOperativo: false,
  /* Vacio y no cero: cero litros de estanque no es "no se sabe". */
  capacidadEstanqueL: "",
})

export const normalizeFleetAssetDate = (value) => {
  if (!value || value === "-") return ""

  const text = String(value)

  if (/^\d{4}-\d{2}-\d{2}/.test(text)) {
    return text.slice(0, 10)
  }

  return ""
}

export const extractFleetAssetNumber = (value) => {
  if (!value || value === "-") return ""

  const match = String(value)
    .replace(/\./g, "")
    .replace(",", ".")
    .match(/-?\d+(\.\d+)?/)

  return match ? match[0] : ""
}

export const toFleetNumberOrEmpty = (value) => {
  if (value === "" || value === null || value === undefined) return ""

  const numberValue = Number(value)

  return Number.isFinite(numberValue) ? numberValue : ""
}

export const findFleetTrackerModel = (activo, trackerModelOptions = fleetTrackerModelOptions) => {
  if (!activo) return ""

  if (activo.trackerModel) {
    const exists = trackerModelOptions.some((option) => option.value === activo.trackerModel)

    if (exists) return activo.trackerModel
  }

  const label = String(activo.trackerModelLabel || "").toLowerCase()

  const option = trackerModelOptions.find((item) => {
    return (
      item.label.toLowerCase() === label ||
      `${item.manufacturer} ${item.label}`.toLowerCase() === label
    )
  })

  return option?.value || ""
}

export const createFleetEditFormFromActivo = (
  activo = {},
  trackerModelOptions = fleetTrackerModelOptions,
) => {
  const assetTypeOption = getAssetTypeOption(
    activo.assetType || activo.tipoActivo || activo.mapIcon || activo.markerIcon || activo.iconType,
  )

  return {
    assetType: assetTypeOption.value,
    assetTypeLabel: activo.assetTypeLabel || activo.tipoActivoLabel || assetTypeOption.label,
    mapIcon: activo.mapIcon || activo.markerIcon || activo.iconType || assetTypeOption.mapIcon,
    iconoPropio: activo.mapIcon && activo.mapIcon !== assetTypeOption.mapIcon ? activo.mapIcon : "",
    colorIcono: activo.colorIcono || "",

    sucursalId: activo.sucursalId || "",

    assetTagIds: normalizeFleetAssetTagIds(activo.assetTagIds),

    trackerModel: findFleetTrackerModel(activo, trackerModelOptions),

    trackerModelLabel:
      activo.trackerModelLabel && activo.trackerModelLabel !== "-"
        ? String(activo.trackerModelLabel)
        : "",

    trackerManufacturer:
      activo.trackerManufacturer && activo.trackerManufacturer !== "-"
        ? String(activo.trackerManufacturer)
        : "",

    imei: activo.imei && activo.imei !== "-" ? String(activo.imei) : "",

    patente: String(activo.patente || activo.patent || "").trim(),

    protocol:
      activo.protocol && activo.protocol !== "-" ? String(activo.protocol).toLowerCase() : "tcp",

    name:
      activo.name && activo.name !== "-"
        ? String(activo.name)
        : String(activo.vehiculo || activo.nombrePantalla || ""),

    displayName:
      activo.nombrePantalla && activo.nombrePantalla !== "-"
        ? String(activo.nombrePantalla)
        : String(activo.vehiculo || activo.displayName || activo.name || ""),

    description:
      activo.descripcion && activo.descripcion !== "-"
        ? String(activo.descripcion)
        : String(activo.description || ""),

    entryDate: normalizeFleetAssetDate(activo.fechaIngreso || activo.entryDate),

    deactivationDate: normalizeFleetAssetDate(activo.fechaBaja || activo.deactivationDate),

    suspensionDate: normalizeFleetAssetDate(activo.fechaSuspension || activo.suspensionDate),

    dailyHourmeter: extractFleetAssetNumber(activo.horometroDiario ?? activo.dailyHourmeter),

    totalHourmeter: extractFleetAssetNumber(activo.horometroTotal ?? activo.totalHourmeter),

    odometer: extractFleetAssetNumber(activo.odometro ?? activo.odometer),

    noMideMotor: Boolean(activo.noMideMotor),
    ralentiOperativo: Boolean(activo.ralentiOperativo),
    capacidadEstanqueL: activo.capacidadEstanqueL ?? "",
    // Tanda 10 (0076). La lectura al instalar viaja para MOSTRARLA: no se edita.
    tieneCan: typeof activo.tieneCan === "boolean" ? activo.tieneCan : null,
    odometroInicialKm: activo.odometroInicialKm ?? null,
    horometroInicialH: activo.horometroInicialH ?? null,
    lecturasInicialesDesde: activo.lecturasInicialesDesde ?? null,
    avisoCan: activo.avisoCan ?? null,
  }
}

export const buildFleetEditPayload = ({
  form,
  activo,
  selectedTrackerModel,
  selectedTrackerModelLabel,
}) => {
  const displayName = form.displayName.trim()
  const name = form.name.trim() || displayName
  const description = form.description.trim()

  const assetTypeOption = getAssetTypeOption(form.assetType || form.mapIcon)

  const operationalProfile = getOperationalProfile(assetTypeOption.value)

  return {
    assetType: assetTypeOption.value,
    assetTypeLabel: assetTypeOption.label,

    tipoActivo: assetTypeOption.value,
    tipoActivoLabel: assetTypeOption.label,

    mapIcon: form.iconoPropio || assetTypeOption.mapIcon,
    markerIcon: form.iconoPropio || assetTypeOption.mapIcon,
    iconType: form.iconoPropio || assetTypeOption.mapIcon,
    colorIcono: form.colorIcono || null,

    operationalProfileId: operationalProfile.id,
    operationalProfileLabel: operationalProfile.label,

    defaultReportTypeIds: [...operationalProfile.reportTypeIds],

    defaultColumnKeys: [...operationalProfile.columnKeys],

    sucursalId: form.sucursalId || null,

    assetTagIds: normalizeFleetAssetTagIds(form.assetTagIds ?? activo?.assetTagIds),

    vehiculo: displayName || "Activo sin nombre",

    name: name || "Activo sin nombre",

    nombrePantalla: displayName || name || "Activo sin nombre",

    displayName: displayName || name || "Activo sin nombre",

    trackerModel: form.trackerModel || activo?.trackerModel || "-",

    trackerModelLabel:
      selectedTrackerModelLabel || form.trackerModelLabel || activo?.trackerModelLabel || "-",

    trackerManufacturer:
      selectedTrackerModel?.manufacturer ||
      form.trackerManufacturer ||
      activo?.trackerManufacturer ||
      "-",

    imei: form.imei.trim() || "-",

    protocol: form.protocol || "tcp",

    descripcion: description || "-",

    description,

    fechaIngreso: form.entryDate || "-",

    entryDate: form.entryDate,

    fechaBaja: form.deactivationDate || "-",

    deactivationDate: form.deactivationDate,

    fechaSuspension: form.suspensionDate || "-",

    suspensionDate: form.suspensionDate,

    horometroDiario: toFleetNumberOrEmpty(form.dailyHourmeter),

    dailyHourmeter: toFleetNumberOrEmpty(form.dailyHourmeter),

    horometroTotal: toFleetNumberOrEmpty(form.totalHourmeter),

    totalHourmeter: toFleetNumberOrEmpty(form.totalHourmeter),

    odometro: toFleetNumberOrEmpty(form.odometer),

    odometer: toFleetNumberOrEmpty(form.odometer),

    // Booleanos y no cadenas: la API las escribe en columnas `boolean`.
    noMideMotor: Boolean(form.noMideMotor),
    ralentiOperativo: Boolean(form.ralentiOperativo),
    /*
     * NULO cuando esta vacio, no cero. `Number("")` es 0 y un estanque
     * de cero litros pasaria el CHECK como si fuera un dato cargado, y
     * el informe convertiria los puntos a litros usando cero.
     */
    capacidadEstanqueL:
      form.capacidadEstanqueL === "" || form.capacidadEstanqueL === null
        ? null
        : Number(form.capacidadEstanqueL),

    connectionStatus: "updated",
  }
}

export const buildFleetCreatePayload = ({
  form,
  selectedTrackerModel,
  selectedTrackerModelLabel,
}) => {
  const assetTypeOption = getAssetTypeOption(form.assetType || form.mapIcon)

  const operationalProfile = getOperationalProfile(assetTypeOption.value)

  return {
    assetType: assetTypeOption.value,
    assetTypeLabel: assetTypeOption.label,

    tipoActivo: assetTypeOption.value,
    tipoActivoLabel: assetTypeOption.label,

    mapIcon: form.iconoPropio || assetTypeOption.mapIcon,
    markerIcon: form.iconoPropio || assetTypeOption.mapIcon,
    iconType: form.iconoPropio || assetTypeOption.mapIcon,
    colorIcono: form.colorIcono || null,

    operationalProfileId: operationalProfile.id,
    operationalProfileLabel: operationalProfile.label,

    defaultReportTypeIds: [...operationalProfile.reportTypeIds],

    defaultColumnKeys: [...operationalProfile.columnKeys],

    sucursalId: form.sucursalId || null,

    assetTagIds: normalizeFleetAssetTagIds(form.assetTagIds),

    trackerModel: form.trackerModel,

    trackerModelLabel: selectedTrackerModelLabel,

    trackerManufacturer: selectedTrackerModel?.manufacturer || "",

    imei: form.imei.trim(),

    protocol: form.protocol || "tcp",

    // Un solo nombre (29-12-2026): el que se escribe en «Nombre».
    name: form.displayName.trim(),

    displayName: form.displayName.trim(),

    patente: String(form.patente || "").replace(/\s+/g, " ").trim().toUpperCase(),

    description: form.description.trim(),

    entryDate: form.entryDate,

    deactivationDate: form.deactivationDate,

    suspensionDate: form.suspensionDate,

    dailyHourmeter: toFleetNumberOrEmpty(form.dailyHourmeter),

    totalHourmeter: toFleetNumberOrEmpty(form.totalHourmeter),

    odometer: toFleetNumberOrEmpty(form.odometer),

    // Con CAN no se declara nada; sin CAN, el odometro (obligatorio) y el
    // horometro (opcional) al instalar. Los numeros ya vienen de CampoNumero.
    tieneCan: Boolean(form.tieneCan),
    odometroInicialKm: form.tieneCan || form.odometroInicial === "" ? null : Number(form.odometroInicial),
    horometroInicialH: form.tieneCan || form.horometroInicial === "" ? null : Number(form.horometroInicial),

    connectionStatus: "pending",
  }
}
