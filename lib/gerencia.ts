/**
 * Reglas de cálculo del centro de operaciones de Gerencia (funciones puras,
 * con tests). Las consultas a la base de datos están en gerencia-servidor.ts.
 */

export type Sentido = "sube" | "baja" | "igual" | "sin_dato";

export interface Variacion {
  /** Porcentaje redondeado (positivo o negativo); null si no hay con qué comparar. */
  porcentaje: number | null;
  sentido: Sentido;
}

/** Cambio frente al periodo de comparación. Sin dato previo no se inventa un porcentaje. */
export function variacion(actual: number, anterior: number): Variacion {
  if (anterior <= 0) return { porcentaje: null, sentido: actual > 0 ? "sin_dato" : "igual" };
  const pct = Math.round(((actual - anterior) / anterior) * 100);
  return { porcentaje: pct, sentido: pct > 0 ? "sube" : pct < 0 ? "baja" : "igual" };
}

export type EstadoRuta = "sin_pedidos" | "por_confirmar" | "sin_despachar" | "en_reparto" | "completada";

export interface ConteoRuta {
  /** Pedidos de la ruta ese día, sin contar los cancelados. */
  total: number;
  /** pendiente + en_proceso */
  porConfirmar: number;
  confirmados: number;
  enReparto: number;
  entregados: number;
  devueltos: number;
}

/** En qué punto va una ruta del día. */
export function estadoRuta(c: ConteoRuta): EstadoRuta {
  if (c.total === 0) return "sin_pedidos";
  const resueltos = c.entregados + c.devueltos;
  if (resueltos === c.total) return "completada";
  if (c.enReparto > 0 || resueltos > 0) return "en_reparto";
  if (c.confirmados > 0) return "sin_despachar";
  return "por_confirmar";
}

/** Orden de las tarjetas: primero lo que está en la calle o espera acción. */
export const PRIORIDAD_RUTA: Record<EstadoRuta, number> = {
  en_reparto: 0,
  sin_despachar: 1,
  por_confirmar: 2,
  completada: 3,
  sin_pedidos: 4,
};

/**
 * Hora de Colombia como "11:57 a. m.". Se arma a mano (en vez de toLocaleTimeString)
 * para que el servidor y el navegador escriban exactamente lo mismo.
 */
export function horaColombia(iso: string | null | undefined): string {
  if (!iso) return "—";
  const partes = new Intl.DateTimeFormat("en-US", { timeZone: "America/Bogota", hour: "numeric", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(iso));
  const h = Number(partes.find((p) => p.type === "hour")?.value ?? 0) % 24;
  const m = partes.find((p) => p.type === "minute")?.value ?? "00";
  return `${h % 12 || 12}:${m} ${h < 12 ? "a. m." : "p. m."}`;
}

export function porcentaje(parte: number, total: number): number {
  return total > 0 ? Math.round((parte / total) * 100) : 0;
}

const DIA_MS = 86_400_000;
const msDe = (f: string) => {
  const [y, m, d] = f.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
};

/** ¿Sale la ruta en esa fecha? (día de la semana y, si es quincenal, la fase de la quincena). */
export function rutaSaleEseDia(
  ruta: { dias_semana: number[]; frecuencia: string; fecha_base: Date | null },
  fecha: string
): boolean {
  const dia = new Date(msDe(fecha)).getUTCDay();
  if (!(ruta.dias_semana ?? []).includes(dia)) return false;
  if (ruta.frecuencia === "quincenal" && ruta.fecha_base) {
    const dif = Math.round((msDe(fecha) - ruta.fecha_base.getTime()) / DIA_MS);
    return ((dif % 14) + 14) % 14 === 0;
  }
  return true;
}

export interface Cobro {
  contado: number;
  credito: number;
  transferencia: number;
  /** Entregados sin forma de pago registrada. */
  sinRegistrar: number;
  montoSinRegistrar: number;
  /** Cuántos entregados hay en total. */
  entregados: number;
}

/** Suma lo entregado según cómo pagó el cliente. */
export function resumirCobro(entregados: { total: number; forma_pago: string | null }[]): Cobro {
  const c: Cobro = { contado: 0, credito: 0, transferencia: 0, sinRegistrar: 0, montoSinRegistrar: 0, entregados: entregados.length };
  for (const p of entregados) {
    if (p.forma_pago === "contado" || p.forma_pago === "credito" || p.forma_pago === "transferencia") c[p.forma_pago] += p.total;
    else {
      c.sinRegistrar++;
      c.montoSinRegistrar += p.total;
    }
  }
  return c;
}

export type TonoAlerta = "danger" | "warn" | "info";

export interface Alerta {
  clave: string;
  titulo: string;
  detalle: string;
  cantidad: number;
  tono: TonoAlerta;
  href: string;
}

const PESO_TONO: Record<TonoAlerta, number> = { danger: 0, warn: 1, info: 2 };

/** Solo lo que tiene casos, lo más urgente primero. */
export function ordenarAlertas(alertas: Alerta[]): Alerta[] {
  return alertas
    .filter((a) => a.cantidad > 0)
    .sort((a, b) => PESO_TONO[a.tono] - PESO_TONO[b.tono] || b.cantidad - a.cantidad);
}
