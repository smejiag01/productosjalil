import { prisma } from "./prisma";
import { addDias, toDbDate } from "./analiticas/periodos";
import { obtenerCarteraGeneral } from "./cartera-servidor";
import {
  clientesInactivos,
  compararPeriodos,
  rankear,
  resumirPeriodo,
  serieDiaria,
  type ClienteInactivo,
  type Ranking,
  type ResumenPeriodo,
} from "./gerencia-comercial";

export const DIAS_PERIODO = 30;

export interface ResumenComercial {
  desde: string;
  hasta: string;
  actual: ResumenPeriodo;
  anterior: ResumenPeriodo;
  comparacion: ReturnType<typeof compararPeriodos>;
  serie: ReturnType<typeof serieDiaria>;
  topClientes: Ranking[];
  topProductos: Ranking[];
  inactivos: ClienteInactivo[];
  cartera: { saldo: number; vencido: number; clientes: number };
}

const NO_VENTA = ["cancelado", "devuelto"];
const aFecha = (d: Date) => d.toISOString().slice(0, 10);

/** Últimos 30 días hasta `hasta`, comparados con los 30 anteriores. */
export async function obtenerResumenComercial(hasta: string): Promise<ResumenComercial> {
  const desde = addDias(hasta, -(DIAS_PERIODO - 1));
  const desdeAnterior = addDias(desde, -DIAS_PERIODO);

  const [pedidos, items, historicos, cartera] = await Promise.all([
    prisma.pedidos.findMany({
      where: { fecha_pedido: { gte: toDbDate(desdeAnterior), lte: toDbDate(hasta) }, estado: { notIn: NO_VENTA } },
      select: { cliente_id: true, total: true, fecha_pedido: true },
    }),
    prisma.pedido_items.findMany({
      where: { pedido: { fecha_pedido: { gte: toDbDate(desde), lte: toDbDate(hasta) }, estado: { notIn: NO_VENTA } } },
      select: { producto_id: true, producto_nombre: true, subtotal: true },
    }),
    prisma.pedidos.groupBy({
      by: ["cliente_id"],
      where: { estado: { notIn: NO_VENTA }, fecha_pedido: { lte: toDbDate(hasta) }, cliente: { activo: true } },
      _max: { fecha_pedido: true },
    }),
    obtenerCarteraGeneral(),
  ]);

  const lista = pedidos.map((p) => ({ cliente_id: p.cliente_id, total: Number(p.total), fecha: aFecha(p.fecha_pedido) }));
  const enActual = lista.filter((p) => p.fecha >= desde);
  const enAnterior = lista.filter((p) => p.fecha < desde);
  const actual = resumirPeriodo(enActual);
  const anterior = resumirPeriodo(enAnterior);

  const ids = Array.from(new Set(enActual.map((p) => p.cliente_id)));
  const nombres = new Map(
    (await prisma.clientes.findMany({ where: { id: { in: ids } }, select: { id: true, nombre: true } })).map((c) => [c.id, c.nombre])
  );

  const ultimo = historicos.filter((h) => h._max.fecha_pedido);
  const nombresInactivos = new Map(
    (await prisma.clientes.findMany({ where: { id: { in: ultimo.map((h) => h.cliente_id) } }, select: { id: true, nombre: true } })).map((c) => [c.id, c.nombre])
  );

  return {
    desde,
    hasta,
    actual,
    anterior,
    comparacion: compararPeriodos(actual, anterior),
    serie: serieDiaria(enActual.map((p) => ({ fecha: p.fecha, total: p.total })), hasta, DIAS_PERIODO),
    topClientes: rankear(enActual.map((p) => ({ id: p.cliente_id, nombre: nombres.get(p.cliente_id) ?? "Cliente", monto: p.total }))),
    topProductos: rankear(items.map((i) => ({ id: i.producto_id, nombre: i.producto_nombre, monto: Number(i.subtotal) }))),
    inactivos: clientesInactivos(
      ultimo.map((h) => ({ id: h.cliente_id, nombre: nombresInactivos.get(h.cliente_id) ?? "Cliente", ultimoPedido: aFecha(h._max.fecha_pedido!) })),
      hasta
    ),
    cartera: {
      saldo: cartera.totales.saldo,
      vencido: cartera.totales.porTramo["61-90"] + cartera.totales.porTramo["90+"],
      clientes: cartera.filas.length,
    },
  };
}
