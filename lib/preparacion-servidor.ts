import { prisma } from "./prisma";
import { toDbDate } from "./analiticas/periodos";
import { armarHojaPreparacion, type HojaPreparacion } from "./preparacion";

/** Hoja de preparación de las entregas de una fecha (YYYY-MM-DD). */
export async function obtenerHojaPreparacion(fecha: string): Promise<HojaPreparacion> {
  const pedidos = await prisma.pedidos.findMany({
    where: { fecha_pedido: toDbDate(fecha), estado: { notIn: ["cancelado", "devuelto"] } },
    select: {
      id: true,
      estado: true,
      ruta: { select: { id: true, nombre: true } },
      items: { select: { producto_id: true, producto_nombre: true, cantidad: true, producto: { select: { unidad: true } } } },
    },
  });

  const lineas = pedidos.flatMap((p) =>
    p.items.map((i) => ({
      producto_id: i.producto_id,
      producto: i.producto_nombre,
      unidad: i.producto.unidad,
      ruta_id: p.ruta?.id ?? null,
      ruta: p.ruta?.nombre ?? "",
      cantidad: Number(i.cantidad),
      estado: p.estado,
      pedido_id: p.id,
    }))
  );

  const ids = Array.from(new Set(lineas.map((l) => l.producto_id)));
  const inventario = ids.length
    ? await prisma.inventario_items.findMany({ where: { producto_id: { in: ids }, tipo: "producto_terminado" }, select: { producto_id: true, stock_actual: true } })
    : [];
  const stock = new Map(inventario.map((i) => [i.producto_id!, Number(i.stock_actual)]));

  return armarHojaPreparacion(lineas, stock);
}
