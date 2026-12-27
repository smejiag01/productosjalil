import { addDias } from "./analiticas/periodos";
import { variacion, type Variacion } from "./gerencia";

/**
 * Vista comercial de Gerencia (funciones puras, con tests): tendencia de
 * ventas, ranking de clientes y productos, y clientes que dejaron de pedir.
 * Las ventas excluyen pedidos cancelados y devueltos.
 */

export interface VentaDia {
  fecha: string;
  total: number;
}

const redondear = (n: number) => Math.round(n * 100) / 100;

/** Serie de `dias` días que termina en `hasta`, con 0 en los días sin ventas. */
export function serieDiaria(ventas: VentaDia[], hasta: string, dias: number): { fecha: string; total: number; pedidos: number }[] {
  const porDia = new Map<string, { total: number; pedidos: number }>();
  for (const v of ventas) {
    const d = porDia.get(v.fecha) ?? { total: 0, pedidos: 0 };
    d.total = redondear(d.total + v.total);
    d.pedidos += 1;
    porDia.set(v.fecha, d);
  }
  const serie = [];
  for (let i = dias - 1; i >= 0; i--) {
    const fecha = addDias(hasta, -i);
    const d = porDia.get(fecha);
    serie.push({ fecha, total: d?.total ?? 0, pedidos: d?.pedidos ?? 0 });
  }
  return serie;
}

export interface ResumenPeriodo {
  ventas: number;
  pedidos: number;
  ticket: number;
  clientes: number;
}

/** Totales de un periodo; `clientes` cuenta clientes distintos que compraron. */
export function resumirPeriodo(pedidos: { cliente_id: string; total: number }[]): ResumenPeriodo {
  const ventas = redondear(pedidos.reduce((s, p) => s + p.total, 0));
  return {
    ventas,
    pedidos: pedidos.length,
    ticket: pedidos.length ? Math.round(ventas / pedidos.length) : 0,
    clientes: new Set(pedidos.map((p) => p.cliente_id)).size,
  };
}

export function compararPeriodos(actual: ResumenPeriodo, anterior: ResumenPeriodo): { ventas: Variacion; pedidos: Variacion; clientes: Variacion } {
  return {
    ventas: variacion(actual.ventas, anterior.ventas),
    pedidos: variacion(actual.pedidos, anterior.pedidos),
    clientes: variacion(actual.clientes, anterior.clientes),
  };
}

export interface Ranking {
  id: string;
  nombre: string;
  monto: number;
  /** Porcentaje del total del periodo */
  participacion: number;
}

/** Los `n` mayores por monto, con su participación en el total. */
export function rankear(items: { id: string; nombre: string; monto: number }[], n = 5): Ranking[] {
  const porId = new Map<string, { nombre: string; monto: number }>();
  for (const i of items) {
    const a = porId.get(i.id) ?? { nombre: i.nombre, monto: 0 };
    a.monto = redondear(a.monto + i.monto);
    porId.set(i.id, a);
  }
  const total = Array.from(porId.values()).reduce((s, a) => s + a.monto, 0);
  return Array.from(porId.entries())
    .map(([id, a]) => ({ id, nombre: a.nombre, monto: a.monto, participacion: total > 0 ? Math.round((a.monto / total) * 100) : 0 }))
    .sort((a, b) => b.monto - a.monto || a.nombre.localeCompare(b.nombre, "es"))
    .slice(0, n);
}

export interface ClienteInactivo {
  id: string;
  nombre: string;
  ultimoPedido: string;
  dias: number;
}

function diasEntre(desde: string, hasta: string): number {
  return Math.max(0, Math.round((Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`)) / 86_400_000));
}

/** Clientes que compraban pero llevan más de `umbral` días sin pedir; los más atrasados primero. */
export function clientesInactivos(clientes: { id: string; nombre: string; ultimoPedido: string }[], hoy: string, umbral = 21, max = 8): ClienteInactivo[] {
  return clientes
    .map((c) => ({ ...c, dias: diasEntre(c.ultimoPedido, hoy) }))
    .filter((c) => c.dias > umbral)
    .sort((a, b) => b.dias - a.dias || a.nombre.localeCompare(b.nombre, "es"))
    .slice(0, max);
}
