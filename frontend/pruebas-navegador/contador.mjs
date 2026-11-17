/**
 * LA REGLA DEL POZO, CORRIENDO EN EL BUNDLE SERVIDO.
 *
 * Las pruebas de node corren el ARCHIVO FUENTE. Esta carga el chunk que
 * sale del build, servido por nginx, y lo ejecuta en Firefox de verdad
 * sobre las series de produccion. Existe porque el camino de la fuente
 * al navegador tiene pasos que ninguna prueba de node mira --minificado,
 * division en chunks, transpilado-- y el 05-10-2026 un defecto de ese
 * tramo salio a produccion sin que nada lo viera.
 *
 * El numero que importa es 1.981,5 L: lo que consumio SCLK84 en treinta
 * dias. Antes del arreglo la pantalla de flota decia 220.432 L.
 *
 * El chunk se busca por nombre y no se cablea su hash: el hash cambia en
 * cada build y una ruta fija haria que la prueba pase sin cargar nada.
 */

import { strict as assert } from "node:assert"

import { firefox } from "playwright"

const BASE = process.env.BASE_URL || "http://localhost:4178"

/*
 * Las series son las de produccion, medidas el 07-10-2026.
 *
 * Se pasan como PUNTOS de recorrido y no como lista de numeros porque
 * eso es lo que la plataforma le da al modelo: el chunk publicado no
 * expone `acumularContador` --nada en la app lo importa, asi que el
 * build se lo lleva-- y probar por una puerta que no existe en
 * produccion no prueba nada.
 */
const CASOS = [
  {
    nombre: "SCLK84: el contador cae a 0 durante 4,8 h y vuelve al mismo valor",
    lecturas: [216763.0, 218451.0, 0, 0, 0, 218451.0, 218744.5],
    litros: 1981.5,
    pozos: 1,
    resets: 0,
  },
  {
    nombre: "PHLG30: el pozo queda abierto al cierre del periodo",
    lecturas: [84758.3, 85769.0, 0, 0, 0],
    litros: 1010.7,
    pozos: 0,
    resets: 1,
  },
  {
    nombre: "una lectura baja aislada, sin pasar por cero",
    lecturas: [203372150, 203464875, 129121030, 205123675, 205160000],
    litros: 1787850,
    pozos: 1,
    resets: 0,
  },
  {
    nombre: "un reinicio de verdad: lo posterior se cuenta",
    lecturas: [85769.0, 0, 12.5, 40.0],
    litros: 40,
    pozos: 0,
    resets: 1,
  },
]

async function main() {
  const navegador = await firefox.launch()
  const pagina = await (await navegador.newContext()).newPage()
  const errores = []
  pagina.on("pageerror", (e) => errores.push(String(e)))

  try {
    await pagina.goto(BASE, { waitUntil: "domcontentloaded" })

    const chunk = await pagina.evaluate(async () => {
      /*
       * El indice lista los chunks con su hash. Se busca el del modelo
       * por prefijo, que es lo que el build garantiza.
       */
      const html = await (await fetch("/")).text()
      const entrada = html.match(/\/assets\/index-[\w-]+\.js/)
      if (!entrada) return null
      const visitados = new Set()
      const pendientes = [entrada[0]]  // ya viene con la barra inicial
      while (pendientes.length) {
        const ruta = pendientes.shift()
        if (visitados.has(ruta)) continue
        visitados.add(ruta)
        const texto = await (await fetch(ruta)).text()
        const encontrado = [...texto.matchAll(/["'(]([./]*assets\/[\w-]+\.js)["')]/g)]
          .map((m) => `/${m[1].replace(/^[./]+/, "")}`)
        const modelo = [...visitados, ...encontrado]
          .find((r) => r.includes("fuelConsumptionModel-"))
        if (modelo) return modelo
        pendientes.push(...encontrado)
      }
      return null
    })

    assert.ok(chunk, "no se encontro el chunk de fuelConsumptionModel en el bundle servido")
    console.log(`chunk servido: ${chunk}`)

    const resultados = await pagina.evaluate(async ([ruta, casos]) => {
      const modulo = await import(ruta)

      /*
       * El chunk exporta con los nombres minificados --`a,i,n,r,t`-- asi
       * que la funcion se busca por lo que DEVUELVE y no por como se
       * llama. Buscarla por nombre haria que la prueba se rompa en el
       * proximo build por una razon que no tiene nada que ver con lo que
       * mide.
       */
      const prueba = [
        { timestamp: "2026-09-22T13:00:00.000Z", "io:can_total_fuel_used": 10 },
        { timestamp: "2026-09-22T13:01:00.000Z", "io:can_total_fuel_used": 25 },
      ]
      const candidatas = Object.entries(modulo).filter(([, fn]) => {
        if (typeof fn !== "function") return false
        try {
          const r = fn(prueba, {})
          return r && r.liters === 15 && typeof r.selection === "string"
        } catch {
          return false
        }
      })

      if (candidatas.length !== 1) {
        return {
          error: `se esperaba una funcion de consumo en el chunk y hay ${candidatas.length}` +
            ` (exports: ${Object.keys(modulo)})`,
        }
      }

      const [[nombre, consumoDe]] = candidatas

      return {
        nombre,
        salida: casos.map((caso) => {
          const puntos = caso.lecturas.map((valor, i) => ({
            timestamp: new Date(Date.UTC(2026, 8, 22, 13, i)).toISOString(),
            "io:can_total_fuel_used": valor,
          }))
          const r = consumoDe(puntos, {})
          return { total: r.liters, pozos: r.pozos, resets: r.resets }
        }),
      }
    }, [chunk, CASOS])

    assert.ok(!resultados.error, resultados.error)
    console.log(`la funcion del contador quedo exportada como "${resultados.nombre}"`)

    let fallas = 0
    CASOS.forEach((caso, i) => {
      const r = resultados.salida[i]
      const bien =
        Math.abs(r.total - caso.litros) < 0.001 &&
        r.pozos === caso.pozos &&
        r.resets === caso.resets
      if (!bien) fallas += 1
      console.log(
        `${bien ? "  ok  " : "  NO  "}${caso.nombre}`,
        `\n        total ${r.total} (esperado ${caso.litros})`,
        `· pozos ${r.pozos}/${caso.pozos} · reinicios ${r.resets}/${caso.resets}`,
      )
    })

    assert.equal(errores.length, 0, `errores en la pagina: ${errores.join(" | ")}`)
    assert.equal(fallas, 0, `${fallas} casos dan distinto en el bundle servido`)
    console.log("\nOK: el bundle servido suma los contadores igual que la fuente")
  } finally {
    await navegador.close()
  }
}

main().catch((e) => {
  console.error(e.message || e)
  process.exit(1)
})
