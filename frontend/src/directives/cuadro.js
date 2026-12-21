import { preguntaDeDescarte, preguntarDescartar } from "./descarteDeCambios.js"

/*
 * v-cuadro: LA REGLA DE CIERRE DE TODOS LOS CUADROS, EN UN SOLO LUGAR (tanda 5,
 * 21-12-2026, pedido de Sebastian).
 *
 * La plataforma no tenia un componente comun de dialogos: cada cuadro armaba su
 * fondo y cerraba con un clic afuera (`@click.self`) o con Escape, y un clic de
 * mas borraba un formulario entero. La regla vive aca y cada cuadro la pide
 * poniendo `v-cuadro="cerrar"` en su fondo (el elemento que cubre la
 * pantalla) y `data-cerrar-cuadro` en su X y su Cancelar:
 *
 *   sin cambios   clic afuera o Escape CIERRAN (un cuadro que solo muestra
 *                 informacion se cierra como siempre)
 *   con cambios   clic afuera y Escape NO HACEN NADA; la X y Cancelar
 *                 preguntan «¿Descartar los cambios?»
 *
 * LOS CAMBIOS SE DETECTAN SOLOS: el valor de cada campo (input, select,
 * textarea) se anota la primera vez que se lo toca, y hay cambios si alguno
 * quedo distinto. Asi no hace falta enseñarle nada a cada formulario. No
 * cuentan los buscadores (`type="search"`, o un texto guia o rotulo que empieza
 * con «Buscar») ni lo marcado `data-sin-cambios`:
 * filtrar una lista no es escribir. Un cuadro que cambia cosas con botones (no
 * con campos) puede sumar las suyas con `{ cerrar, conCambios: () => bool }`.
 * Y `{ cerrar, fuera: false }` deja sin efecto el clic afuera (para los que
 * nunca se cerraban asi).
 */
const abiertos = []

const valorDe = (campo) => {
  if (campo.type === "checkbox" || campo.type === "radio") return campo.checked ? "1" : "0"
  if (campo.type === "file") return String(campo.files?.length || 0)
  return String(campo.value ?? "")
}

const cuenta = (campo) =>
  campo instanceof Element &&
  campo.matches("input, select, textarea") &&
  !campo.matches(
    '[type="search"], [type="hidden"], [type="button"], [type="submit"], ' +
      '[placeholder^="Buscar" i], [aria-label^="Buscar" i], [data-sin-cambios], [data-sin-cambios] *',
  )

const visible = (el) => el.isConnected && el.getClientRects().length > 0

const opciones = (binding) => {
  const v = binding.value
  return typeof v === "function" ? { cerrar: v } : { ...(v || {}) }
}

export const hayCambios = (el) => {
  const estado = el.__cuadro
  if (!estado) return false
  if (estado.opciones.conCambios?.()) return true
  for (const [campo, inicial] of estado.vistos) {
    if (!campo.isConnected) continue
    if (inicial === CAMBIADO || valorDe(campo) !== inicial) return true
  }
  return false
}
const CAMBIADO = Symbol("cambiado")

const esElDeArriba = (el) => {
  const visibles = abiertos.filter(visible)
  return visibles[visibles.length - 1] === el
}

const cerrar = (el) => el.__cuadro?.opciones.cerrar?.()

// En un <dialog> el clic en su relleno tambien llega con el dialogo como
// destino: afuera es solo lo que cae fuera de su rectangulo.
const esAfuera = (el, e) => {
  if (e.target !== el) return false
  if (el.tagName !== "DIALOG") return true
  const r = el.getBoundingClientRect()
  return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom
}

// Un <dialog> abierto que no es un cuadro (uno anidado, un visor) se ocupa
// de su propio Escape.
const hayOtroDialogoEncima = (el) =>
  [...document.querySelectorAll("dialog[open]")].some((d) => !d.hasAttribute("data-cuadro")) ||
  // Una confirmacion (ConfirmDialog) abierta encima del cuadro.
  [...document.querySelectorAll('[aria-modal="true"]')].some(
    (d) =>
      visible(d) && !el.contains(d) && !d.contains(el) && !d.closest("[data-cuadro]") &&
      // Solo lo que esta ENCIMA: lo que viene despues en el documento.
      Boolean(el.compareDocumentPosition(d) & Node.DOCUMENT_POSITION_FOLLOWING),
  )

export const cuadro = {
  mounted(el, binding) {
    const estado = { opciones: opciones(binding), vistos: new Map() }
    el.__cuadro = estado
    el.setAttribute("data-cuadro", "")

    // CUADROS ANIDADOS (la ventana de señales dentro del editor de reglas):
    // cada uno atiende SUS campos y SUS botones, no los del cuadro de adentro.
    const esMio = (nodo) => nodo instanceof Element && nodo.closest("[data-cuadro]") === el

    estado.alEnfocar = (e) => {
      if (esMio(e.target) && cuenta(e.target) && !estado.vistos.has(e.target)) estado.vistos.set(e.target, valorDe(e.target))
    }
    // Un campo que cambio sin haber recibido el foco (un clic en la etiqueta
    // de una casilla): la casilla se sabe de donde venia; lo demas cuenta como
    // cambiado.
    estado.alCambiar = (e) => {
      if (!esMio(e.target) || !cuenta(e.target) || estado.vistos.has(e.target)) return
      const campo = e.target
      if (campo.type === "checkbox") estado.vistos.set(campo, campo.checked ? "0" : "1")
      else estado.vistos.set(campo, CAMBIADO)
    }
    estado.alHacerClic = async (e) => {
      if (estado.dejarPasar) {
        estado.dejarPasar = false
        return
      }
      // Clic en el FONDO: afuera del contenido.
      if (e.target === el) {
        if (!esAfuera(el, e)) return
        e.stopImmediatePropagation()
        e.preventDefault()
        if (estado.opciones.fuera === false || hayCambios(el)) return
        cerrar(el)
        return
      }
      const boton = e.target instanceof Element ? e.target.closest("[data-cerrar-cuadro]") : null
      if (!boton || !esMio(boton) || !hayCambios(el)) return
      e.stopImmediatePropagation()
      e.preventDefault()
      // Confirmado, el boton hace LO SUYO (cerrar, «Volver a licencia»…).
      if (await preguntarDescartar()) {
        estado.vistos.clear()
        estado.dejarPasar = true
        boton.click()
      }
    }
    estado.alTeclear = (e) => {
      if (e.key !== "Escape" || preguntaDeDescarte.value || !esElDeArriba(el)) return
      // Un calendario o un menu abierto encima se cierra primero, solo.
      if (document.querySelector(":popover-open") || hayOtroDialogoEncima(el)) return
      e.stopImmediatePropagation()
      e.preventDefault()
      if (hayCambios(el)) return
      cerrar(el)
    }
    // <dialog> nativo: Escape llega como «cancel».
    estado.alCancelar = (e) => {
      e.preventDefault()
      if (!hayCambios(el) && !preguntaDeDescarte.value) cerrar(el)
    }

    el.addEventListener("focusin", estado.alEnfocar, true)
    el.addEventListener("input", estado.alCambiar, true)
    el.addEventListener("change", estado.alCambiar, true)
    el.addEventListener("click", estado.alHacerClic, true)
    el.addEventListener("cancel", estado.alCancelar)
    window.addEventListener("keydown", estado.alTeclear, true)
    abiertos.push(el)
  },
  updated(el, binding) {
    if (el.__cuadro) el.__cuadro.opciones = opciones(binding)
  },
  beforeUnmount(el) {
    const estado = el.__cuadro
    if (!estado) return
    el.removeEventListener("focusin", estado.alEnfocar, true)
    el.removeEventListener("input", estado.alCambiar, true)
    el.removeEventListener("change", estado.alCambiar, true)
    el.removeEventListener("click", estado.alHacerClic, true)
    el.removeEventListener("cancel", estado.alCancelar)
    window.removeEventListener("keydown", estado.alTeclear, true)
    const i = abiertos.indexOf(el)
    if (i >= 0) abiertos.splice(i, 1)
    delete el.__cuadro
  },
}

/*
 * Un cuadro que GUARDA Y SIGUE ABIERTO (por ejemplo un editor que guarda por
 * partes) llama a esto despues de guardar: lo escrito pasa a ser el punto de
 * partida.
 */
export const cuadroGuardado = (el) => {
  const estado = el?.closest?.("[data-cuadro]")?.__cuadro
  if (!estado) return
  for (const campo of estado.vistos.keys()) estado.vistos.set(campo, valorDe(campo))
}
