/**
 * Historial de cambios (funciones puras, con tests).
 * Cada cambio guarda quién lo hizo, sobre qué y, si aplica, qué valores cambiaron.
 */

export const ENTIDADES = {
  precio: "Precio de cliente",
  producto: "Producto",
  cliente: "Cliente",
  pedido: "Pedido",
  abono: "Abono de cartera",
  usuario: "Usuario",
  ruta: "Ruta",
  importacion: "Importación",
} as const;
export type Entidad = keyof typeof ENTIDADES;

export const ACCIONES = {
  crear: "Creó",
  editar: "Editó",
  eliminar: "Eliminó",
  archivar: "Archivó",
  estado: "Cambió el estado",
  importar: "Importó",
} as const;
export type Accion = keyof typeof ACCIONES;

export type Diferencia = {
  campo: string;
  etiqueta: string;
  antes: string | null;
  despues: string | null;
};

/** Deja un valor en una forma comparable y legible: Decimal/Date/vacío → texto o null. */
export function valorLegible(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "object") {
    const t = (v as { toString(): string }).toString();
    return t === "[object Object]" ? JSON.stringify(v) : t;
  }
  if (typeof v === "boolean") return v ? "Sí" : "No";
  const s = String(v).trim();
  return s === "" ? null : s;
}

/** Campos que cambiaron entre dos versiones de un registro, solo de los indicados en `campos` (clave → etiqueta). */
export function diferencias(
  antes: Record<string, unknown>,
  despues: Record<string, unknown>,
  campos: Record<string, string>
): Diferencia[] {
  const res: Diferencia[] = [];
  for (const [campo, etiqueta] of Object.entries(campos)) {
    if (!(campo in despues)) continue; // el cambio no tocó este campo
    const a = valorLegible(antes[campo]);
    const d = valorLegible(despues[campo]);
    if (a !== d) res.push({ campo, etiqueta, antes: a, despues: d });
  }
  return res;
}

/** Texto corto para la lista: "Precio: $22.300 → $22.400". */
export function resumenDiferencias(difs: Diferencia[], max = 3): string {
  const partes = difs.slice(0, max).map((d) => `${d.etiqueta}: ${d.antes ?? "—"} → ${d.despues ?? "—"}`);
  if (difs.length > max) partes.push(`y ${difs.length - max} más`);
  return partes.join(" · ");
}
