/*
 * EL RECORRIDO DEL MENU CON UNA EMPRESA ELEGIDA (01-12-2026). Lo usan la prueba
 * local (empresa_sidebar_local.mjs, API simulada) y la de produccion
 * (produccion/empresa_sidebar.mjs, verificador de solo lectura).
 *
 * Por cada entrada del menu: se aprieta, y se anota la direccion
 * (/app/<empresa>/...) y la empresa que dice la cabecera («Ubicacion
 * actual»). Despues F5 en cada una, y atras/adelante. Devuelve las lineas
 * para mostrar y las fallas (la empresa no es la elegida).
 */
import { mkdirSync } from "node:fs"

// Las entradas, con el grupo del menu en que viven. «Mapa» es Flota.
export const ENTRADAS = [
  ["Operación", "flota", "Mapa / Flota"], ["Operación", "sin-reporte", "Sin reporte"],
  ["Operación", "conductores", "Conductores"], ["Operación", "mantenciones", "Mantenciones"],
  ["Operación", "informes", "Informes"], ["Operación", "alertas", "Bandeja"],
  ["Administración", "auditoria", "Auditoría"], ["Administración", "usuarios", "Usuarios"],
  ["Administración", "empresas", "Empresas"], ["Configuración", "limites|etiquetas", "Configuración"],
]

// «Todas las empresas» (solo plataforma): van SIN empresa, y volver a una
// entrada normal tiene que seguir en la empresa elegida.
export const GLOBALES = [
  ["global-sin-reporte", "/offline"], ["global-informes", "/informes"],
  ["global-auditoria", "/auditoria"], ["global-usuarios", "/usuarios"],
]

const empresaDeLaUrl = (url) => (new URL(url).pathname.match(/^\/app\/([^/]+)/) || [])[1] || "(sin empresa)"

export const recorrerElMenu = async ({ p, BASE, empresa, nombre, salida, elegir = "url", sinPermiso = "" }) => {
  mkdirSync(salida, { recursive: true })
  const lineas = []
  const fallas = []
  const cabecera = async () => (await p.locator("[data-prueba='ubicacion-actual'] p").first().textContent().catch(() => "") || "").trim()
  const esperar = async () => {
    await p.waitForLoadState("networkidle").catch(() => {})
    await p.waitForTimeout(1200)
  }
  const ir = async (ruta) => {
    for (let i = 1; i <= 3; i += 1) {
      await p.waitForLoadState("networkidle").catch(() => {})
      try { await p.goto(`${BASE}${ruta}`, { waitUntil: "networkidle", timeout: 60000 }); return }
      catch (e) { if (i === 3) throw e; await p.waitForTimeout(1500) }
    }
  }
  const anotar = async (que, debeTenerEmpresa = true) => {
    await esperar()
    const url = p.url()
    const enUrl = empresaDeLaUrl(url)
    const enCabecera = await cabecera()
    const doble = /company-company-/.test(url)
    const bien = !doble && (enUrl === empresa || (!debeTenerEmpresa && enUrl === "(sin empresa)")) && (enCabecera === nombre || !debeTenerEmpresa)
    lineas.push(`  ${bien ? "ok   " : "FALLA"} ${que.padEnd(30)} ${new URL(url).pathname.padEnd(40)} cabecera «${enCabecera}»`)
    if (!bien) fallas.push(`${que}: ${new URL(url).pathname}, cabecera «${enCabecera}»`)
    return { url, enUrl, enCabecera }
  }

  // Elegir la empresa: por «Abrir empresa» en Empresas, o por la direccion.
  if (elegir === "empresas") {
    await ir("/empresas")
    await p.locator("main tr", { hasText: nombre }).first().waitFor({ timeout: 20000 })
    await p.locator("main tr", { hasText: nombre }).getByRole("button", { name: "Configurar empresa" }).click()
    await p.getByRole("button", { name: "Abrir empresa" }).first().click()
    await p.waitForURL((u) => u.pathname.endsWith("/activos"), { timeout: 20000 })
  } else {
    await ir(`/app/${empresa}/activos`)
  }
  await anotar("elegida")

  // `clave` puede ser «a|b»: la primera que este en el menu (Configuracion
  // abre en Limites o en Etiquetas segun los permisos).
  const selectores = (clave, prefijo) => clave.split("|").map((c) => `[data-prueba='${prefijo}-${c}']:visible`).join(", ")
  const abrirEntrada = async (grupo, clave) => {
    const riel = p.locator(selectores(clave, "riel")).first()
    if (!(await riel.count())) {
      const cat = p.locator(`.menu-categorias button[aria-label='${grupo}']:visible`).first()
      if (await cat.count()) await cat.click()
      else {
        await p.locator("button[aria-label='Abrir menú']:visible").first().click().catch(() => {})
        await p.waitForTimeout(400)
      }
    }
    let destino = p.locator(`${selectores(clave, "riel")}, ${selectores(clave, "menu")}`).first()
    if (!(await destino.count())) {
      // En el menu completo (telefono) los grupos van plegados.
      const id = { "Operación": "operacion", "Configuración": "configuracion", "Administración": "administracion", "Todas las empresas": "global" }[grupo]
      const grupoPlegado = p.locator(`button[aria-controls='menu-${id}']:visible`).first()
      if (await grupoPlegado.count()) {
        if ((await grupoPlegado.getAttribute("aria-expanded")) !== "true") await grupoPlegado.click()
        await p.waitForTimeout(300)
        destino = p.locator(`${selectores(clave, "riel")}, ${selectores(clave, "menu")}`).first()
      }
    }
    if (!(await destino.count())) {
      // Si se abrio el menu completo para buscarla, se cierra: si no, tapa la barra.
      const cerrar = p.locator("button[aria-label='Cerrar menú']:visible").first()
      if (await cerrar.count()) await cerrar.click().catch(() => {})
      await p.waitForTimeout(300)
      return false
    }
    await destino.click()
    return true
  }

  const visitadas = []
  for (const [grupo, clave, rotulo] of ENTRADAS) {
    if (!(await abrirEntrada(grupo, clave))) {
      lineas.push(`  --    ${rotulo.padEnd(30)} (no esta en el menu para este usuario)`)
      continue
    }
    const r = await anotar(`menu · ${rotulo}`, clave !== "empresas")
    await p.screenshot({ path: `${salida}/${clave}.png` })
    visitadas.push([rotulo, clave, r.url])
  }

  // Las vistas de TODAS las empresas: ida sin empresa, y vuelta a la elegida.
  for (const [clave, ruta] of GLOBALES) {
    if (!(await abrirEntrada("Todas las empresas", clave))) continue
    await esperar()
    const enGlobal = new URL(p.url()).pathname
    const bienIda = enGlobal === ruta
    lineas.push(`  ${bienIda ? "ok   " : "FALLA"} global · ${ruta.padEnd(21)} ${enGlobal.padEnd(40)} (sin empresa)`)
    if (!bienIda) fallas.push(`global ${ruta}: fue a ${enGlobal}`)
    await abrirEntrada("Operación", "flota")
    await anotar(`  vuelta desde ${ruta}`)
    await abrirEntrada("Operación", "alertas")
    await anotar(`  vuelta desde ${ruta} (Bandeja)`)
  }

  // F5 en cada modulo: la direccion manda.
  for (const [rotulo, clave, url] of visitadas) {
    if (clave === "empresas") continue
    await ir(new URL(url).pathname + new URL(url).search)
    await anotar(`F5 · ${rotulo}`)
  }

  // Atras y adelante por lo recorrido.
  for (const [rotulo, clave] of visitadas.slice(0, 4)) {
    const sigue = await abrirEntrada(ENTRADAS.find((e) => e[1] === clave)[0], clave)
    if (sigue) await esperar()
  }
  for (let i = 0; i < 3; i += 1) {
    await p.goBack().catch(() => {})
    await anotar(`atras ${i + 1}`)
  }
  for (let i = 0; i < 2; i += 1) {
    await p.goForward().catch(() => {})
    await anotar(`adelante ${i + 1}`)
  }
  // Captura del menu completo con «Todas las empresas» abierta (para mirar).
  if (await p.locator("button[aria-label='Abrir menú']:visible").count()) {
    await p.locator("button[aria-label='Abrir menú']:visible").first().click().catch(() => {})
    await p.waitForTimeout(400)
    const g = p.locator("button[aria-controls='menu-global']:visible").first()
    if (await g.count()) { await g.click(); await p.waitForTimeout(300) }
    await p.screenshot({ path: `${salida}/menu-completo.png` })
    const cerrar = p.locator("button[aria-label='Cerrar menú']:visible").first()
    if (await cerrar.count()) await cerrar.click().catch(() => {})
    await p.waitForTimeout(300)
  }

  // UNA EMPRESA SIN PERMISO por la direccion: a la de por defecto, con aviso,
  // y sin pantalla en blanco. Solo donde se puede probar sin tocar nada.
  if (sinPermiso) {
    // Ningun pedido a la API de la empresa sin permiso: primero se redirige.
    const aLaProhibida = []
    const mirar = (q) => { if (/\/api\//.test(q.url()) && q.url().includes(sinPermiso)) aLaProhibida.push(new URL(q.url()).pathname + new URL(q.url()).search) }
    p.on("request", mirar)
    await ir(`/app/${sinPermiso}/alertas`)
    await esperar()
    await p.screenshot({ path: `${salida}/sin-permiso.png` })
    const aviso = await p.locator("[data-prueba='aviso-sin-acceso-empresa']").textContent().catch(() => "")
    const url = new URL(p.url())
    const dibuja = (await p.locator("main").first().innerText().catch(() => "")).trim().length > 20
    const bien = /No tienes acceso/.test(aviso || "") && !url.pathname.includes(sinPermiso) && !url.search.includes("sinAccesoA") && dibuja
    lineas.push(`  ${bien ? "ok   " : "FALLA"} sin permiso (${sinPermiso})`.padEnd(38) + ` ${url.pathname.padEnd(40)} aviso «${(aviso || "").trim().slice(0, 60)}»`)
    if (!bien) fallas.push(`sin permiso: ${url.pathname}${url.search}, aviso «${aviso}», dibuja ${dibuja}`)
    p.off("request", mirar)
    lineas.push(`  ${aLaProhibida.length ? "FALLA" : "ok   "} sin pedidos a la API de ${sinPermiso}${aLaProhibida.length ? ": " + aLaProhibida.join(", ") : ""}`)
    if (aLaProhibida.length) fallas.push(`pidio datos de ${sinPermiso}: ${aLaProhibida.join(", ")}`)
  }
  return { lineas, fallas }
}
