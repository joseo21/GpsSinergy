/**
 * El color de cada estado, en UN lugar: lo usan la tabla, las tarjetas
 * del telefono, el detalle y los filtros. La clase la decide el servidor.
 *
 * Desde el 13-11-2026 con la paleta de los badges del diseño de
 * Sebastián: fondo claro y texto oscuro, `rounded px-2 py-1` (su
 * «Pendiente de confirmar» es `bg-amber-50 text-amber-800`). El corte de
 * alimentacion sigue siendo el rojo: es lo mas grave de la lista.
 */
export const claseDeEstado = (clase) => {
  if (clase === "corte-alimentacion") return "bg-red-50 text-red-700"
  if (clase === "requiere-revision") return "bg-amber-50 text-amber-800"
  if (clase === "nunca-reporto") return "bg-slate-100 text-slate-700"
  return "bg-blue-50 text-blue-700"
}
