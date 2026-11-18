/*
 * LOS CONDUCTORES DE LA PANTALLA DE SEBASTIÁN, CONTRA LA API (17-11-2026).
 *
 * Su `MaintenanceDriversTab.vue` se copio tal cual; este archivo reemplaza
 * al suyo, que guardaba en localStorage e IndexedDB. La interfaz es la
 * misma (`records`, `load`, `save`, `addManagement`…), asi su vista no se
 * toca, y los datos salen de `/api/conductores` (migraciones 0064 y 0066):
 *
 *   su fila                     la nuestra
 *   name, rut, phone            nombre, rut, telefono
 *   classes, expiresAt          la licencia VIGENTE
 *   history                     cada renovacion: la licencia anterior y la
 *                               que la reemplazo, con sus fotos y su
 *                               comprobante
 *   corrections                 las correcciones de la licencia (0066)
 *   photos                      frente y reverso (0066)
 *
 * LO QUE LA API TODAVIA NO GUARDA y la vista esconde (decision del usuario,
 * 17-11-2026): las notificaciones y el seguimiento de la renovacion. Los
 * dias de aviso por conductor y la fecha y las notas de una renovacion se
 * guardan desde la 0067 (18-11-2026).
 *
 * Las validaciones de su `save` se repiten tal cual antes de llamar a la
 * API, con sus mensajes; la API vuelve a validar y manda.
 *
 * LO QUE SU DISEÑO NO TENIA (pedido del usuario, 18-11-2026): dar de baja y
 * reactivar (`active` en cada fila: los dados de baja ya no se descartan al
 * cargar, la vista los filtra), eliminar definitivamente y quitar una foto.
 */
import { shallowRef } from "vue"

import {
  driverToday,
  normalizeDriverLicense,
  validateDriverLicenseCorrection,
  validateDriverRenewal,
} from "../../utils/maintenance/driverLicenseUtils.js"
import { normalizeDriverLicenseNotifications } from "../../utils/maintenance/driverLicenseNotifications.js"
import {
  borrarArchivoDeLicencia,
  corregirLicencia,
  crearConductor,
  editarConductor,
  eliminarConductorDefinitivamente,
  renovarLicencia,
  subirArchivoDeLicencia,
  traerConductores,
} from "../conductores/apiConductoresService.js"
import {
  archivoPendiente,
  deleteMaintenanceEvidence,
  idDeArchivoGuardado,
} from "./maintenanceEvidenceStorage.js"

export const DIAS_DE_AVISO = 30

// La fecha de renovacion llega como dia («2026-11-13»). Su pantalla la pasa
// por `driverToday(new Date(x))`, y un dia pelado se lee como medianoche UTC,
// que en Chile es el dia ANTERIOR: se manda al mediodia de Chile (-03 o -04,
// el mediodia cae el mismo dia con cualquiera de los dos).
const mediodiaDeChile = (dia) => (dia ? `${dia}T12:00:00-04:00` : "")
const NO_DISPONIBLE = "Esta función todavía no está disponible en la plataforma."

const archivoDe = (licencia, tipo) => {
  const a = (licencia?.archivos || []).find((x) => x.tipo === tipo)
  return a ? { storageId: `api-${a.id}`, name: a.nombre, type: a.mime, size: a.bytes } : null
}
const fotosDe = (licencia) => ({ front: archivoDe(licencia, "frente"), back: archivoDe(licencia, "reverso") })

/** Un conductor de la API con la forma de una fila de su store. */
export const filaDeConductor = (c, companyId) => {
  const vigente = c.licencia || null
  // De la mas vieja a la vigente: cada par consecutivo es una renovacion.
  const cronologia = [...(c.historial || [])].reverse().concat(vigente ? [vigente] : [])
  const history = []
  for (let i = 0; i < cronologia.length - 1; i++) {
    const anterior = cronologia[i]
    const nueva = cronologia[i + 1]
    history.push({
      id: `renovacion-${nueva.id}`,
      licenseId: String(anterior.id),
      classes: anterior.clases,
      expiresAt: anterior.vence,
      photos: fotosDe(anterior),
      renewedAt: mediodiaDeChile(nueva.renovadaEl) || nueva.creadaEn,
      renewedBy: nueva.creadaPor || "",
      registeredAt: nueva.creadaEn,
      newExpiresAt: nueva.vence,
      newClasses: nueva.clases,
      renewedLicense: {
        licenseId: String(nueva.id),
        classes: nueva.clases,
        expiresAt: nueva.vence,
        photos: fotosDe(nueva),
      },
      notes: nueva.notas || "",
      receipt: archivoDe(nueva, "comprobante"),
    })
  }
  const corrections = cronologia.flatMap((licencia) =>
    (licencia.correcciones || []).map((k) => ({
      id: `correccion-${k.id}`,
      licenseId: String(licencia.id),
      reason: k.motivo,
      createdAt: k.creadaEn,
      author: k.creadaPor || "",
      previous: { expiresAt: k.antes?.vence, classes: k.antes?.clases || [] },
      corrected: { expiresAt: k.despues?.vence, classes: k.despues?.clases || [] },
    })),
  )
  return {
    id: String(c.id),
    dbId: c.id,
    companyId,
    active: c.activo !== false,
    name: c.nombre,
    rut: c.rut,
    phone: c.telefono || "",
    classes: vigente?.clases || [],
    expiresAt: vigente?.vence || "",
    warningDays: c.diasAviso ?? DIAS_DE_AVISO,
    notifications: normalizeDriverLicenseNotifications({}),
    licenseId: vigente ? String(vigente.id) : "",
    managements: [],
    photos: fotosDe(vigente),
    createdAt: c.creadoEn,
    updatedAt: c.actualizadoEn,
    updatedBy: "",
    history,
    corrections,
  }
}

const mismasClases = (a, b) => [...a].sort().join(",") === [...b].sort().join(",")

export const createDriverLicenseStore = ({
  companyId,
  canView = () => true,
  canEdit = () => false,
  canDelete = () => false,
} = {}) => {
  const records = shallowRef([])

  const requireAccess = (edit = false, borrar = false) => {
    if (!canView() || (edit && !canEdit()) || (borrar && !canDelete()))
      throw new Error("No tienes permiso para gestionar conductores de esta empresa.")
  }

  // Todos, con `active`: la vista separa los dados de baja en su filtro.
  const load = async () => {
    requireAccess()
    const datos = await traerConductores(companyId)
    records.value = (datos.conductores || []).map((c) => filaDeConductor(c, companyId))
    return records.value
  }

  const filaDe = (id) => {
    const fila = records.value.find((row) => row.id === id)
    if (!fila) throw new Error("El conductor ya no esta disponible.")
    return fila
  }

  // Dar de baja y reactivar piden el permiso de borrar, como en la API.
  const setActive = async (id, activo) => {
    requireAccess(false, true)
    await editarConductor(filaDe(id).dbId, { activo: !!activo })
    await load()
    return filaDe(id)
  }

  const eliminate = async (id, nombre) => {
    requireAccess(false, true)
    const resultado = await eliminarConductorDefinitivamente(filaDe(id).dbId, nombre)
    await load()
    return resultado
  }

  // Quitar una foto de la licencia VIGENTE, subida por error.
  const removePhoto = async (id, side) => {
    requireAccess(true)
    const archivo = idDeArchivoGuardado(filaDe(id).photos?.[side]?.storageId)
    if (!archivo) throw new Error("Esa foto ya no esta guardada.")
    await borrarArchivoDeLicencia(archivo)
    await load()
    return filaDe(id)
  }

  const subirPendientes = async (conductorId, licenciaId, archivos) => {
    const fallas = []
    for (const [tipo, ficha] of archivos) {
      const archivo = ficha && archivoPendiente(ficha.storageId)
      if (!archivo) continue
      try {
        await subirArchivoDeLicencia(conductorId, licenciaId, tipo, archivo)
      } catch (e) {
        fallas.push(e.message)
      } finally {
        await deleteMaintenanceEvidence(ficha.storageId)
      }
    }
    return fallas
  }

  const save = async (data, { id = null, renewal = false, photos = {}, renewalDetails = {}, correction = null } = {}) => {
    requireAccess(true)
    const previous = id ? records.value.find((row) => row.id === id) : null
    if (id && !previous) throw new Error("El conductor ya no esta disponible.")
    const normalized = normalizeDriverLicense({ ...data, notifications: {} })
    // Las mismas reglas que su store, antes de pedir nada.
    if (previous && !renewal && normalized.expiresAt !== previous.expiresAt && !correction)
      throw new Error("Para cambiar el vencimiento debes usar Renovar licencia.")
    if (previous && !renewal && !correction && !mismasClases(normalized.classes, previous.classes))
      throw new Error("Para corregir las clases de licencia debes indicar un motivo de correccion.")
    const motivo = String(correction?.reason || "").trim()
    if (correction && (!previous || renewal || !motivo || motivo.length > 500))
      throw new Error("Indica el motivo de la correccion (hasta 500 caracteres).")
    if (correction) validateDriverLicenseCorrection(normalized.expiresAt, previous)
    if (renewal) validateDriverRenewal(normalized.expiresAt, previous, driverToday())
    if (previous && normalized.rut !== previous.rut)
      throw new Error("El RUT de un conductor no se puede cambiar: es su identificacion en la empresa.")

    let conductor
    if (!previous) {
      conductor = await crearConductor({
        companyId,
        rut: normalized.rut,
        nombre: normalized.name,
        telefono: normalized.phone || null,
        licencia: { clases: normalized.classes, vence: normalized.expiresAt },
        diasAviso: normalized.warningDays,
      })
    } else {
      const cambios = {}
      if (normalized.name !== previous.name || normalized.phone !== previous.phone)
        Object.assign(cambios, { nombre: normalized.name, telefono: normalized.phone })
      if (normalized.warningDays !== previous.warningDays) cambios.diasAviso = normalized.warningDays
      if (Object.keys(cambios).length) conductor = await editarConductor(previous.dbId, cambios)
      if (renewal)
        conductor = await renovarLicencia(previous.dbId, {
          clases: normalized.classes,
          vence: normalized.expiresAt,
          renovadaEl: renewalDetails.renewedOn || null,
          notas: renewalDetails.notes || null,
        })
      else if (correction)
        conductor = await corregirLicencia(previous.dbId, {
          motivo,
          vence: normalized.expiresAt,
          clases: normalized.classes,
        })
    }

    const conductorId = conductor?.id ?? previous.dbId
    const licenciaId = conductor?.licencia?.id ?? Number(previous.licenseId)
    const fallas = await subirPendientes(conductorId, licenciaId, [
      ["frente", photos.front],
      ["reverso", photos.back],
      ["comprobante", renewal ? renewalDetails.receipt : null],
    ])
    await load()
    if (fallas.length)
      throw new Error(`El conductor se guardo, pero un archivo no: ${fallas.join(" · ")}`)
    return records.value.find((row) => row.id === String(conductorId))
  }

  const addManagement = async () => {
    throw new Error(NO_DISPONIBLE)
  }

  return {
    records,
    load,
    save,
    addManagement,
    setActive,
    eliminate,
    removePhoto,
    seedDemoHistory: () => {},
    addDemoHistoryPhotos: () => {},
  }
}
