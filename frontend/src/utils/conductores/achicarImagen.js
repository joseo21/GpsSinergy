/*
 * LAS FOTOS SE ACHICAN EN EL NAVEGADOR ANTES DE SUBIR (18-11-2026).
 *
 * Pedido del usuario: la foto de una licencia o de un comprobante sale de un
 * telefono con 3 a 8 MB, y para leer la licencia alcanza con 1.600 px de lado
 * y unos 300 KB. Se achica al ELEGIR el archivo, asi el tope de 5 MB de la
 * pantalla mide lo que de verdad se va a subir y una foto de 8 MB entra.
 *
 *   JPG, PNG o WebP   lado mayor <= LADO_MAX, JPEG, la calidad mas alta de
 *                     CALIDADES que quede <= OBJETIVO_BYTES. Si ni la mas
 *                     baja llega, se queda esa: leer la licencia manda sobre
 *                     el peso
 *   PDF y lo demas    tal cual
 *
 * Nunca empeora: si la foto ya era chica, o la achicada pesa mas que la
 * original, o el navegador no la puede decodificar, sale la original.
 */
export const LADO_MAX = 1600
export const OBJETIVO_BYTES = 300 * 1024
export const CALIDADES = [0.85, 0.78, 0.7, 0.62]
const ACHICABLES = ["image/jpeg", "image/png", "image/webp"]

/** Las medidas con el lado mayor acotado, sin agrandar nunca. */
export const medidasAchicadas = (ancho, alto, lado = LADO_MAX) => {
  const escala = Math.min(1, lado / Math.max(ancho, alto))
  return { ancho: Math.max(1, Math.round(ancho * escala)), alto: Math.max(1, Math.round(alto * escala)) }
}

/** «licencia frente.png» -> «licencia frente.jpg». */
export const nombreJpg = (nombre) => `${String(nombre || "foto").replace(/\.[^./\\]+$/, "") || "foto"}.jpg`

const decodificar = async (archivo) => {
  if (typeof createImageBitmap === "function") return createImageBitmap(archivo)
  const url = URL.createObjectURL(archivo)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    return img
  } finally {
    URL.revokeObjectURL(url)
  }
}

const aBlob = (canvas, calidad) =>
  new Promise((ok) => canvas.toBlob((b) => ok(b), "image/jpeg", calidad))

export const achicarImagen = async (archivo, { lado = LADO_MAX, objetivo = OBJETIVO_BYTES } = {}) => {
  if (!archivo || !ACHICABLES.includes(archivo.type)) return archivo
  try {
    const imagen = await decodificar(archivo)
    const ancho = imagen.width
    const alto = imagen.height
    if (!ancho || !alto) return archivo
    if (Math.max(ancho, alto) <= lado && archivo.size <= objetivo) return archivo
    const m = medidasAchicadas(ancho, alto, lado)
    const canvas = document.createElement("canvas")
    canvas.width = m.ancho
    canvas.height = m.alto
    const ctx = canvas.getContext("2d")
    // Un PNG transparente en JPEG queda negro: fondo blanco, como el papel.
    ctx.fillStyle = "#fff"
    ctx.fillRect(0, 0, m.ancho, m.alto)
    ctx.imageSmoothingQuality = "high"
    ctx.drawImage(imagen, 0, 0, m.ancho, m.alto)
    imagen.close?.()
    let blob = null
    for (const calidad of CALIDADES) {
      blob = await aBlob(canvas, calidad)
      if (!blob || blob.size <= objetivo) break
    }
    if (!blob || blob.size >= archivo.size) return archivo
    return new File([blob], nombreJpg(archivo.name), { type: "image/jpeg", lastModified: archivo.lastModified })
  } catch {
    return archivo
  }
}
