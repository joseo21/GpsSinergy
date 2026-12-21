import { ref } from "vue"

/*
 * «¿DESCARTAR LOS CAMBIOS?» ES UNA SOLA (tanda 5, 21-12-2026): la dibuja
 * App.vue con el ConfirmDialog de siempre, y la piden los cuadros con
 * `v-cuadro` al cerrarse con la X o Cancelar teniendo algo escrito.
 */
export const preguntaDeDescarte = ref(null)

export const preguntarDescartar = () => {
  if (preguntaDeDescarte.value) preguntaDeDescarte.value.resolver(false)

  return new Promise((resolve) => {
    preguntaDeDescarte.value = {
      resolver: (si) => {
        preguntaDeDescarte.value = null
        resolve(si)
      },
    }
  })
}

export const responderDescarte = (si) => preguntaDeDescarte.value?.resolver(Boolean(si))
