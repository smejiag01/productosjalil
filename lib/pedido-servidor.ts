import { prisma } from "./prisma";
import { toDbDate } from "./analiticas/periodos";
import { calcularLineas, type LineaCalculada, type LineaPrecio } from "./pedido-calculo";
import { precioEfectivo, resolverPreciosCliente } from "./precios";

/** Error con mensaje para el usuario y el código HTTP que le corresponde. */
export class ErrorPedido extends Error {
  constructor(
    mensaje: string,
    public status = 400
  ) {
    super(mensaje);
  }
}

/**
 * Sede de entrega de un pedido: la elegida (debe ser del cliente y estar
 * activa); si no eligió, la única sede activa; si hay varias, es obligatorio
 * elegir; sin sedes se entrega a la dirección del cliente (null).
 */
export async function resolverSedeEntrega(clienteId: string, sedeId: string | null | undefined) {
  const sedes = await prisma.sedes.findMany({ where: { cliente_id: clienteId, activa: true } });
  if (sedeId) {
    const sede = sedes.find((s) => s.id === sedeId);
    if (!sede) throw new ErrorPedido("La sede de entrega seleccionada no es válida.");
    return sede;
  }
  if (sedes.length > 1) throw new ErrorPedido("Debes elegir una sede de entrega.");
  return sedes[0] ?? null;
}

export interface DatosPedido {
  clienteId: string;
  rutaId: string | null;
  sedeId: string | null;
  fechaEntrega: string;
  items: { producto_id: string; cantidad: number }[];
  notas?: string | null;
  /** El pedido entró después de la hora límite (solo la tienda lo marca) */
  fueraDeHora?: boolean;
}

/**
 * Crea el pedido con los precios REALES del cliente (propio o base), nunca los
 * que mande el navegador. Valida que cada producto exista y siga activo. Lo
 * usan la tienda y el panel, para que ambos calculen exactamente igual.
 */
export async function crearPedidoConPrecios(datos: DatosPedido) {
  // Un mismo producto repetido se suma en una sola línea
  const cantidades = new Map<string, number>();
  for (const it of datos.items) cantidades.set(it.producto_id, (cantidades.get(it.producto_id) ?? 0) + it.cantidad);
  const productoIds = Array.from(cantidades.keys());

  const productos = await prisma.productos.findMany({ where: { id: { in: productoIds } } });
  const porId = new Map(productos.map((p) => [p.id, p]));
  for (const id of productoIds) {
    const p = porId.get(id);
    if (!p || !p.activo) throw new ErrorPedido(`El producto "${p?.nombre ?? "seleccionado"}" ya no está disponible.`);
  }

  const propios = await resolverPreciosCliente(datos.clienteId, productoIds);
  const lineas: LineaPrecio[] = productoIds.map((id) => {
    const p = porId.get(id)!;
    return {
      producto_id: p.id,
      producto_nombre: p.nombre,
      cantidad: cantidades.get(id)!,
      precio_unitario: precioEfectivo(Number(p.precio_base), propios.get(p.id)),
    };
  });
  const { lineas: calculadas, total } = calcularLineas(lineas);

  const pedido = await prisma.$transaction(async (tx) => {
    const nuevo = await tx.pedidos.create({
      data: {
        cliente_id: datos.clienteId,
        ruta_id: datos.rutaId,
        sede_id: datos.sedeId,
        estado: "pendiente",
        total,
        fecha_pedido: toDbDate(datos.fechaEntrega),
        ...(datos.notas ? { notas: datos.notas } : {}),
        ...(datos.fueraDeHora ? { fuera_de_hora: true } : {}),
      },
    });
    await tx.pedido_items.createMany({ data: calculadas.map((l) => ({ ...l, pedido_id: nuevo.id })) });
    return nuevo;
  });

  return { pedido, lineas: calculadas as LineaCalculada[], total };
}
