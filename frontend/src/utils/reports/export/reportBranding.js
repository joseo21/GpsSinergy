export const REPORT_BRAND = {
  name: "Sinergy Group",
  tagline: "",
  navy: "#102372",
  orange: "#ff6600",
  border: "#d8dee8",
  muted: "#64748b",
}

const REPORT_BRAND_IMAGE_URL = new URL(
  "../../../assets/branding/sinergy-group-report.png",
  import.meta.url,
)

let cachedBrandImageDataUrlPromise = null

const loadBrowserBrandImage = async () => {
  const response = await fetch(REPORT_BRAND_IMAGE_URL)

  if (!response.ok) {
    throw new Error(`No se pudo cargar el logo de Sinergy: ${response.status}`)
  }

  const imageBlob = await response.blob()

  return new Promise((resolve, reject) => {
    const reader = new FileReader()

    reader.onload = () => {
      const result = String(reader.result || "")

      if (!result.startsWith("data:image/png;base64,")) {
        reject(new Error("El logo de Sinergy no es un PNG valido"))
        return
      }

      resolve(result)
    }

    reader.onerror = () => {
      reject(reader.error || new Error("No se pudo leer el logo de Sinergy"))
    }

    reader.readAsDataURL(imageBlob)
  })
}

const loadNodeBrandImage = async () => {
  const nodeFsModule = "node:fs/promises"
  const { readFile } = await import(/* @vite-ignore */ nodeFsModule)
  const imageBuffer = await readFile(REPORT_BRAND_IMAGE_URL)

  return `data:image/png;base64,${imageBuffer.toString("base64")}`
}

const loadReportBrandImage = async () => {
  if (typeof window === "undefined") {
    return loadNodeBrandImage()
  }

  return loadBrowserBrandImage()
}

export const getReportBrandImageDataUrl = () => {
  if (!cachedBrandImageDataUrlPromise) {
    cachedBrandImageDataUrlPromise = loadReportBrandImage().catch((error) => {
      cachedBrandImageDataUrlPromise = null
      throw error
    })
  }

  return cachedBrandImageDataUrlPromise
}

/*
 * La PROPORCION del logo, leida del archivo.
 *
 * No es un numero escrito a mano. Dibujar el logo en una caja con otra
 * relacion lo aplasta o lo estira, y eso pasaba en los dos lados a la vez:
 * el PDF lo dibujaba en 42 x 15 mm (relacion 2,800) y el Excel en
 * 220 x 62 px (3,548), contra 3,111 del archivo. Aplastado un 10 % en uno
 * y estirado un 14 % en el otro.
 *
 * Saliendo del archivo, cambiar el logo por otro de distinta proporcion
 * no vuelve a romper nada: las cajas se recalculan solas.
 */
const leerTamanoPng = (dataUrl) => {
  // La cabecera IHDR de un PNG trae ancho y alto en los bytes 16..24.
  const base64 = String(dataUrl).split(",")[1] || ""
  const cabecera = base64.slice(0, 64)
  const bin =
    typeof atob === "function"
      ? atob(cabecera)
      : Buffer.from(cabecera, "base64").toString("binary")

  const leer32 = (i) =>
    ((bin.charCodeAt(i) << 24) |
      (bin.charCodeAt(i + 1) << 16) |
      (bin.charCodeAt(i + 2) << 8) |
      bin.charCodeAt(i + 3)) >>>
    0

  return { ancho: leer32(16), alto: leer32(20) }
}

let proporcionCache = null

/** Ancho dividido alto del logo, leido del PNG. */
export const getReportBrandImageRatio = async () => {
  if (proporcionCache) return proporcionCache

  try {
    const { ancho, alto } = leerTamanoPng(await getReportBrandImageDataUrl())
    proporcionCache = ancho > 0 && alto > 0 ? ancho / alto : null
  } catch {
    proporcionCache = null
  }

  // Si la lectura falla, la proporcion del archivo actual: mejor una
  // constante conocida que una division por cero o un logo deformado.
  return (proporcionCache ||= 2800 / 900)
}

/** El alto que le corresponde a un ancho dado, sin deformar. */
export const altoDelLogo = async (ancho) => ancho / (await getReportBrandImageRatio())
