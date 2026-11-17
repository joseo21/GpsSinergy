/**
 * El identificador del PDF, derivado del informe.
 *
 * jsPDF le pone a cada documento un `/ID` nuevo --y una fecha de
 * creacion-- asi que el MISMO informe generado dos veces salia con bytes
 * distintos. Eso rompe la unica forma de comparar el archivo que manda el
 * generador programado contra el que baja la pantalla, que es como se
 * encontro que al programado le faltaba el logo.
 *
 * El id sale del nombre del archivo y la fecha de emision: dos informes
 * distintos no comparten id, y el mismo informe da siempre el mismo.
 */

/* FNV-1a de 32 bits: no es criptografico y no tiene que serlo. Solo
 * necesita repartir distinto dos nombres parecidos. */
const fnv = (texto) => {
  let h = 0x811c9dc5
  for (let i = 0; i < texto.length; i += 1) {
    h ^= texto.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h.toString(16).toUpperCase().padStart(8, "0")
}

/** Aplica la fecha y el id al documento, si la version de jsPDF los soporta. */
export const fijarHuella = (doc, report) => {
  const emision = report?.issuedAt instanceof Date ? report.issuedAt : new Date(report?.issuedAt || 0)

  if (typeof doc.setCreationDate === "function") doc.setCreationDate(emision)

  if (typeof doc.setFileId === "function") {
    const semilla = `${report?.filename || "informe"}|${report?.version || ""}|${emision.toISOString()}`
    // 32 hex: lo que espera `/ID`.
    const id = (fnv(semilla) + fnv(`1${semilla}`) + fnv(`2${semilla}`) + fnv(`3${semilla}`))
    doc.setFileId(id.slice(0, 32))
  }

  return doc
}
