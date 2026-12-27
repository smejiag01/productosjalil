import { z } from "zod";

/**
 * Entrega parcial: el cliente no recibió todo lo del pedido (funciones puras, con tests).
 * Lo que no recibió se descuenta del pedido; lo entregado es lo que se cobra y sale del inventario.
 */

export const esquemaDevoluciones = z
  .array(z.object({ item_id: z.string().uuid(), cantidad: z.number().positive("La cantidad debe ser mayor a 0").max(99999) }))
  .max(200);
export type DevolucionItem = z.infer<typeof esquemaDevoluciones>[number];

export interface ItemPedido {
  id: string;
  /** Lo pedido (o lo que ya estaba entregado si se rehace) */
  cantidad: number;
  precio_unitario: number;
}

export interface ItemEntregado {
  id: string;
  cantidad: number;
  devuelta: number;
  subtotal: number;
}

export interface ResultadoParcial {
  items: ItemEntregado[];
  totalOriginal: number;
  totalEntregado: number;
  hayDevolucion: boolean;
}

const redondear = (n: number) => Math.round(n * 100) / 100;

/** Calcula lo entregado, o devuelve un mensaje de error si las devoluciones no tienen sentido. */
export function calcularEntregaParcial(items: ItemPedido[], devoluciones: DevolucionItem[]): ResultadoParcial | { error: string } {
  const porId = new Map<string, number>();
  for (const d of devoluciones) {
    if (porId.has(d.item_id)) return { error: "Un producto está repetido en la devolución." };
    porId.set(d.item_id, d.cantidad);
  }
  const ids = new Set(items.map((i) => i.id));
  for (const id of porId.keys()) if (!ids.has(id)) return { error: "La devolución incluye un producto que no es de este pedido." };

  const resultado: ItemEntregado[] = items.map((i) => {
    const devuelta = porId.get(i.id) ?? 0;
    const cantidad = redondear(i.cantidad - devuelta);
    return { id: i.id, cantidad, devuelta, subtotal: redondear(cantidad * i.precio_unitario) };
  });
  if (resultado.some((r) => r.cantidad < 0)) return { error: "No se puede devolver más de lo que se pidió." };

  const hayDevolucion = resultado.some((r) => r.devuelta > 0);
  const totalEntregado = redondear(resultado.reduce((s, r) => s + r.subtotal, 0));
  if (hayDevolucion && totalEntregado === 0 && resultado.every((r) => r.cantidad === 0)) {
    return { error: "Si el cliente no recibió nada, marca el pedido como devuelto." };
  }
  return { items: resultado, totalOriginal: redondear(items.reduce((s, i) => s + i.cantidad * i.precio_unitario, 0)), totalEntregado, hayDevolucion };
}
