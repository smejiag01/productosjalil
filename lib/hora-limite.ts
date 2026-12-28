/**
 * Hora límite diaria para recibir pedidos (funciones puras, con tests).
 * Un pedido para la entrega del día siguiente que llega pasada la hora límite
 * (hora de Colombia) se acepta igual, pero queda marcado "fuera de hora": se
 * le avisa al cliente que se hará lo posible por despacharlo en la ruta.
 */

export const HORA_LIMITE_DEFECTO = "17:00";

/** Acepta "H:MM" o "HH:MM" (24 h) y lo devuelve como "HH:MM"; null si no es válida. */
export function normalizarHora(texto: string | null | undefined): string | null {
  const m = /^\s*(\d{1,2}):(\d{2})\s*$/.exec(texto ?? "");
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return `${String(h).padStart(2, "0")}:${m[2]}`;
}

/** Fecha (YYYY-MM-DD) y hora (HH:MM) actuales en Colombia (UTC-5, sin horario de verano). */
export function ahoraEnColombia(ahora: Date = new Date()): { fecha: string; hora: string } {
  const c = new Date(ahora.getTime() - 5 * 3600_000).toISOString();
  return { fecha: c.slice(0, 10), hora: c.slice(11, 16) };
}

function diaSiguiente(fecha: string): string {
  const [y, m, d] = fecha.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
}

/**
 * true si el pedido entra después de la hora límite para una entrega que ya
 * debería estar programada: mañana (o antes). Entregas más lejanas no tienen
 * problema aunque se pida tarde.
 */
export function esFueraDeHora(fechaEntrega: string, limite: string | null | undefined, ahora: Date = new Date()): boolean {
  const lim = normalizarHora(limite) ?? HORA_LIMITE_DEFECTO;
  const { fecha: hoy, hora } = ahoraEnColombia(ahora);
  if (fechaEntrega > diaSiguiente(hoy)) return false;
  return hora >= lim;
}

/** "5:00 p. m." para mostrar al cliente. */
export function horaLegible(hhmm: string | null | undefined): string {
  const h = normalizarHora(hhmm) ?? HORA_LIMITE_DEFECTO;
  const [hh, mm] = h.split(":").map(Number);
  const sufijo = hh >= 12 ? "p. m." : "a. m.";
  return `${hh % 12 === 0 ? 12 : hh % 12}:${String(mm).padStart(2, "0")} ${sufijo}`;
}
