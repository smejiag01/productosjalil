import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getServerSession } from "next-auth";
import { prisma } from "@/lib/prisma";
import { authOptions } from "@/lib/auth";
import { esOperacion } from "@/lib/permisos";
import { FORMAS_PAGO } from "@/lib/pagos";
import { calcularEntregaParcial, esquemaDevoluciones } from "@/lib/devolucion-parcial";
import { esTransicionValida, esRetrocesoValido, type EstadoPedido } from "@/lib/pedidos";
import { registrarCambio } from "@/lib/historial-servidor";
import { notificarDespachoWhatsApp } from "@/lib/notificaciones/notificarDespacho";

const ESTADOS_VALIDOS = [
  "pendiente",
  "en_proceso",
  "confirmado",
  "en_reparto",
  "entregado",
  "devuelto",
  "cancelado",
] as const;

const esquemaEstado = z
  .object({
    estado: z.enum(ESTADOS_VALIDOS, { error: "Estado inválido" }),
    motivo: z.string().max(1000).optional().nullable(),
    forma_pago: z.enum(FORMAS_PAGO).optional(),
    devoluciones: esquemaDevoluciones.optional(),
  })
  .refine((d) => d.estado !== "devuelto" || !!d.motivo?.trim(), {
    message: "El motivo de la devolución es obligatorio",
    path: ["motivo"],
  });

// Endpoint único y centralizado para cambios de estado de pedido (admin y
// repartidor). Al pasar a en_reparto notifica por WhatsApp vía n8n (ver
// lib/notificaciones/notificarDespacho.ts); el despacho masivo por ruta
// (app/api/pedidos/despachar) notifica por su cuenta ya que no pasa por aquí.
export async function PATCH(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ success: false, error: "No autenticado" }, { status: 401 });
    }
    // Solo admin, coordinador o repartidor; cualquier otro rol no debe poder cambiar estados.
    if (!esOperacion(session.user.rol) && session.user.rol !== "repartidor") {
      return NextResponse.json({ success: false, error: "No autorizado" }, { status: 403 });
    }

    const body = await request.json();
    const resultado = esquemaEstado.safeParse(body);

    if (!resultado.success) {
      return NextResponse.json(
        { success: false, error: resultado.error.issues[0]?.message ?? "Datos inválidos" },
        { status: 400 }
      );
    }

    const { estado: nuevoEstado, motivo, forma_pago, devoluciones } = resultado.data;

    const pedido = await prisma.pedidos.findUnique({
      where: { id: params.id },
      include: { ruta: true, cliente: true, items: true },
    });

    if (!pedido) {
      return NextResponse.json({ success: false, error: "Pedido no encontrado" }, { status: 404 });
    }

    if (session.user.rol === "repartidor") {
      if (!pedido.ruta || pedido.ruta.repartidor_id !== session.user.id) {
        return NextResponse.json(
          { success: false, error: "No tienes acceso a este pedido" },
          { status: 403 }
        );
      }
      if (nuevoEstado !== "entregado" && nuevoEstado !== "devuelto") {
        return NextResponse.json(
          { success: false, error: "Un repartidor solo puede marcar un pedido como entregado o devuelto" },
          { status: 403 }
        );
      }
    }

    // Reintento sin señal: si la respuesta se perdió y la entrega ya quedó registrada, no es un error.
    if (session.user.rol === "repartidor" && pedido.estado === nuevoEstado) {
      return NextResponse.json({ success: true, data: { id: pedido.id, estado: pedido.estado, ya_registrado: true } });
    }

    const esAvance = esTransicionValida(pedido.estado as EstadoPedido, nuevoEstado);
    const esRetroceso = esRetrocesoValido(pedido.estado as EstadoPedido, nuevoEstado);

    if (!esAvance && !esRetroceso) {
      return NextResponse.json(
        { success: false, error: `No se puede cambiar de "${pedido.estado}" a "${nuevoEstado}"` },
        { status: 422 }
      );
    }

    const ahora = new Date();
    const data: Record<string, unknown> = { estado: nuevoEstado };

    // Al deshacer "entregado" -> "confirmado" nuevoEstado también es
    // "confirmado", pero eso es un retroceso, no una confirmación nueva: no
    // debe pisar la fecha original de confirmación (esAvance lo distingue).
    if (nuevoEstado === "confirmado" && esAvance) {
      data.confirmado_at = ahora;
    }
    // Al deshacer una entrega se borra también cómo se había pagado
    if (esRetroceso && pedido.estado === "entregado") data.forma_pago = null;
    if (nuevoEstado === "entregado") {
      if (forma_pago) data.forma_pago = forma_pago;
      data.entregado_at = ahora;
      data.entregado_por = session.user.id;
    }
    if (nuevoEstado === "devuelto") {
      data.devuelto_at = ahora;
      data.devuelto_por = session.user.id;
      data.devolucion_motivo = motivo;
    }

    // Entrega parcial: lo que el cliente no recibió se descuenta del pedido.
    // Lo entregado queda en cada línea (cantidad y subtotal) y lo devuelto en
    // cantidad_devuelta, así los exportables y la cartera ya usan lo real.
    const cantidadEntregada = new Map<string, number>();
    const operacionesItems = [];
    if (nuevoEstado === "entregado" && esAvance && devoluciones && devoluciones.length > 0) {
      const parcial = calcularEntregaParcial(
        pedido.items.map((i) => ({ id: i.id, cantidad: Number(i.cantidad), precio_unitario: Number(i.precio_unitario) })),
        devoluciones
      );
      if ("error" in parcial) {
        return NextResponse.json({ success: false, error: parcial.error }, { status: 400 });
      }
      if (parcial.hayDevolucion) {
        data.total = parcial.totalEntregado;
        data.total_original = parcial.totalOriginal;
        for (const it of parcial.items) {
          cantidadEntregada.set(it.id, it.cantidad);
          if (it.devuelta > 0) {
            operacionesItems.push(
              prisma.pedido_items.update({
                where: { id: it.id },
                data: { cantidad: it.cantidad, subtotal: it.subtotal, cantidad_devuelta: it.devuelta },
              })
            );
          }
        }
      }
    }
    // Al deshacer una entrega parcial el pedido vuelve a como se pidió
    if (esRetroceso && pedido.estado === "entregado" && pedido.total_original !== null) {
      data.total = pedido.total_original;
      data.total_original = null;
      for (const i of pedido.items) {
        if (Number(i.cantidad_devuelta) > 0) {
          const cantidad = Math.round((Number(i.cantidad) + Number(i.cantidad_devuelta)) * 100) / 100;
          operacionesItems.push(
            prisma.pedido_items.update({
              where: { id: i.id },
              data: { cantidad, subtotal: Math.round(cantidad * Number(i.precio_unitario) * 100) / 100, cantidad_devuelta: 0 },
            })
          );
        }
      }
    }

    const [pedidoActualizado] = await prisma.$transaction([
      prisma.pedidos.update({ where: { id: params.id }, data }),
      ...operacionesItems,
    ]);

    await registrarCambio({
      usuario: session.user,
      entidad: "pedido",
      entidadId: params.id,
      titulo: `Pedido ${params.id.slice(0, 8).toUpperCase()} · ${pedido.cliente.nombre}`,
      accion: "estado",
      detalle: { campos: [{ etiqueta: "Estado", antes: pedido.estado, despues: nuevoEstado }], ...(forma_pago ? { forma_pago } : {}), ...(cantidadEntregada.size ? { devolucion_parcial: `${devoluciones?.length ?? 0} producto(s) · total ${Number(data.total)}` } : {}), ...(motivo ? { motivo } : {}) },
    });

    // Al entregarse de verdad (no al deshacer hacia "entregado", eso no
    // existe) se descuenta el stock de producto terminado y queda un
    // movimiento con referencia al pedido — así se puede ver después en qué
    // pedido salió cada producto y cuánto.
    if (nuevoEstado === "entregado" && esAvance) {
      const cantidadPorProducto = new Map<string, number>();
      for (const item of pedido.items) {
        const actual = cantidadPorProducto.get(item.producto_id) ?? 0;
        cantidadPorProducto.set(item.producto_id, actual + (cantidadEntregada.get(item.id) ?? Number(item.cantidad)));
      }

      const productoIds = Array.from(cantidadPorProducto.keys());
      if (productoIds.length > 0) {
        const itemsInventario = await prisma.inventario_items.findMany({
          where: { producto_id: { in: productoIds }, tipo: "producto_terminado" },
        });

        if (itemsInventario.length > 0) {
          await prisma.$transaction(
            itemsInventario.flatMap((inv) => {
              const cantidad = cantidadPorProducto.get(inv.producto_id!)!;
              const cantidadAnterior = Number(inv.stock_actual);
              const cantidadNueva = cantidadAnterior - cantidad;
              return [
                prisma.inventario_movimientos.create({
                  data: {
                    item_id: inv.id,
                    tipo: "salida",
                    motivo: "venta",
                    cantidad,
                    cantidad_anterior: cantidadAnterior,
                    cantidad_nueva: cantidadNueva,
                    usuario_id: session.user.id,
                    referencia_tipo: "pedido",
                    referencia_id: pedido.id,
                  },
                }),
                prisma.inventario_items.update({
                  where: { id: inv.id },
                  data: { stock_actual: cantidadNueva },
                }),
              ];
            })
          );
        }
      }
    }

    // Al deshacer una entrega las unidades vuelven al inventario (lo mismo que
    // salió al entregar: si fue parcial, solo lo entregado) y queda el movimiento.
    if (esRetroceso && pedido.estado === "entregado") {
      const cantidadPorProducto = new Map<string, number>();
      for (const item of pedido.items) {
        cantidadPorProducto.set(item.producto_id, (cantidadPorProducto.get(item.producto_id) ?? 0) + Number(item.cantidad));
      }
      const itemsInventario = await prisma.inventario_items.findMany({
        where: { producto_id: { in: Array.from(cantidadPorProducto.keys()) }, tipo: "producto_terminado" },
      });
      if (itemsInventario.length > 0) {
        await prisma.$transaction(
          itemsInventario.flatMap((inv) => {
            const cantidad = cantidadPorProducto.get(inv.producto_id!)!;
            const cantidadAnterior = Number(inv.stock_actual);
            const cantidadNueva = cantidadAnterior + cantidad;
            return [
              prisma.inventario_movimientos.create({
                data: {
                  item_id: inv.id,
                  tipo: "entrada",
                  motivo: "ajuste_manual",
                  cantidad,
                  cantidad_anterior: cantidadAnterior,
                  cantidad_nueva: cantidadNueva,
                  notas: `Entrega deshecha del pedido ${pedido.id.slice(0, 8).toUpperCase()}`,
                  usuario_id: session.user.id,
                  referencia_tipo: "pedido",
                  referencia_id: pedido.id,
                },
              }),
              prisma.inventario_items.update({ where: { id: inv.id }, data: { stock_actual: cantidadNueva } }),
            ];
          })
        );
      }
    }

    // El repartidor puede marcar entregado/devuelto directo desde "confirmado"
    // (sin pasar por el despacho de ruta) cuando ya salió con el pedido antes
    // de que el admin despachara la ruta en el sistema. En ese caso el cliente
    // nunca recibió el aviso de "va en camino", así que lo disparamos aquí
    // para no perder esa notificación aunque el estado final sea devuelto.
    const saltoEnReparto =
      pedido.estado === "confirmado" &&
      (nuevoEstado === "entregado" || nuevoEstado === "devuelto");

    if (nuevoEstado === "en_reparto" || saltoEnReparto) {
      await notificarDespachoWhatsApp([
        { telefono: pedido.cliente.telefono, clienteNombre: pedido.cliente.nombre },
      ]);
    }

    return NextResponse.json({ success: true, data: pedidoActualizado });
  } catch (error) {
    console.error("Error al actualizar estado del pedido:", error);
    return NextResponse.json({ success: false, error: "Error interno del servidor" }, { status: 500 });
  }
}
