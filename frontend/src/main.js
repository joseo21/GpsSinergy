import { escucharCierreDeSesion } from "./services/auth/cierreDeSesion.js"
import { createApp } from "vue"
import App from "./App.vue"
import { cuadro } from "./directives/cuadro.js"
import router from "./router"
import {
  instalarRecargaPorVersion,
  limpiarMarcaDeRecarga,
} from "./services/app/staleBuildReload.js"

import "./style.css"
import "./assets/styles/diseno-sebastian.css"

// Antes de montar: si esta pestana quedo abierta durante un despliegue,
// los trozos que va a pedir ya no existen.
instalarRecargaPorVersion()
// Cerrar sesión en una pestaña cierra todas, y «atrás» no muestra datos.
escucharCierreDeSesion()

// La regla de cierre de los cuadros (tanda 5): ver directives/cuadro.js.
createApp(App).use(router).directive("cuadro", cuadro).mount("#app")

// Monto con la version actual, asi que la proxima falla de carga es una
// falla de verdad y no un despliegue a medias.
limpiarMarcaDeRecarga()
