/*
 * LAS CINCO FUENTES (30-12-2026, funcion b4b7252a, pedida por José). Una sola
 * fuente en toda la plataforma --la de `--fuente-plataforma`, que usan `html` y
 * todo lo que hereda-- y cada persona elige cual entre cinco. La eleccion se
 * guarda en el servidor (`user_preferences`, clave `fuente`), asi vale en el
 * telefono y en el computador.
 *
 * LOS ARCHIVOS VIENEN DE NUESTRO SERVIDOR, no de Google Fonts: son paquetes
 * de @fontsource que el build copia al bundle, y se cargan SOLO si se eligen
 * (un `import()` por fuente). Los PDF y Excel de los informes no cambian: su
 * motor tiene sus propias fuentes.
 */
export const CLAVE_FUENTE = "fuente"

export const FUENTES = [
  { id: "sistema", nombre: "Sistema (Segoe UI)", pila: '"Segoe UI", system-ui, -apple-system, Roboto, "Helvetica Neue", Arial, sans-serif' },
  { id: "inter", nombre: "Inter", pila: '"Inter Variable", "Segoe UI", system-ui, sans-serif' },
  { id: "roboto", nombre: "Roboto", pila: '"Roboto Variable", "Segoe UI", system-ui, sans-serif' },
  { id: "open-sans", nombre: "Open Sans", pila: '"Open Sans Variable", "Segoe UI", system-ui, sans-serif' },
  { id: "lato", nombre: "Lato", pila: 'Lato, "Segoe UI", system-ui, sans-serif' },
]

export const FUENTE_POR_DEFECTO = "sistema"

/** El id valido (lo desconocido o vacio es la del sistema). */
export const fuenteValida = (id) => (FUENTES.some((f) => f.id === id) ? id : FUENTE_POR_DEFECTO)

export const pilaDe = (id) => FUENTES.find((f) => f.id === fuenteValida(id)).pila
