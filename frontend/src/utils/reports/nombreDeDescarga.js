/**
 * EL NOMBRE DEL ARCHIVO DE UN INFORME (15-12-2026, pedido del usuario).
 *
 *     <Informe>_<Empresa>_<desde>_<hasta>.pdf / .xlsx
 *     Kilometraje-diario_Sinergy-Interno_2026-12-08_2026-12-14.pdf
 *
 * Y el de uno PROGRAMADO lleva ademas cuando se genero (`_generado-AAAA-MM-DD-HH-MM`).
 *
 * Sin tildes ni espacios: «Ralentí» llega a otros programas como «RalentÃ­» y
 * un espacio se vuelve «%20» en un enlace. Las palabras se unen con guion y
 * las partes con guion bajo, asi que el nombre se puede leer y tambien partir.
 * La API arma el de los programados con la MISMA regla (`_nombre_de_informe`).
 */

export const parteDeNombre = (texto) =>
  String(texto ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")

const dia = (valor) => {
  const t = String(valor ?? "").trim()
  const m = t.match(/^(\d{4}-\d{2}-\d{2})/)
  return m ? m[1] : parteDeNombre(t)
}

export const nombreDeDescarga = ({ informe, empresa, desde, hasta, generado = "", extension }) => {
  const partes = [
    parteDeNombre(informe) || "Informe",
    parteDeNombre(empresa),
    dia(desde),
    dia(hasta),
    generado ? `generado-${parteDeNombre(generado)}` : "",
  ].filter(Boolean)
  return `${partes.join("_")}${extension ? `.${String(extension).replace(/^\./, "")}` : ""}`
}
