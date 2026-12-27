import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireOperacion } from "@/lib/auth-guard";
import { hoyStr } from "@/lib/analiticas/periodos";
import { esquemaPedidoPanel, notaDePanel, validarFechaPanel } from "@/lib/pedido-panel";
import { ErrorPedido, crearPedidoConPrecios, resolverSedeEntrega } from "@/lib/pedido-servidor";
import { registrarCambio } from "@/lib/historial-servidor";
import { notificarPedidoN8n } from "@/lib/notificaciones/notificarPedido";

/**
 * Crea un pedido a nombre de un cliente (el personal lo toma por teléfono o
 * WhatsApp). Los precios salen siempre de la base de datos, igual que en la tienda.
 */
export async function POST(request: NextRequest) {
  const auth = await requireOperacion();
  if (auth.error) return auth.error;

  const resultado = esquemaPedidoPanel.safeParse(await request.json().catch(() => null));
  if (!resultado.success) {
    return NextResponse.json(
      { success: false, error: resultado.error.issues[0]?.message ?? "Datos inválidos" },
      { status: 400 }
    );
  }
  const { cliente_id, sede_id, fecha_entrega, items, notas } = resultado.data;

  try {
    const errorFecha = validarFechaPanel(fecha_entrega, hoyStr());
    if (errorFecha) return NextResponse.json({ success: false, error: errorFecha }, { status: 400 });

    const cliente = await prisma.clientes.findFirst({ where: { id: cliente_id, activo: true } });
    if (!cliente) return NextResponse.json({ success: false, error: "Cliente no encontrado o inactivo" }, { status: 404 });
    if (!cliente.ruta_id) {
      return NextResponse.json(
        { success: false, error: "El cliente no tiene ruta asignada. Asígnale una ruta antes de crear el pedido." },
        { status: 409 }
      );
    }

    const sede = await resolverSedeEntrega(cliente.id, sede_id);
    const { pedido, total } = await crearPedidoConPrecios({
      clienteId: cliente.id,
      rutaId: cliente.ruta_id,
      sedeId: sede?.id ?? null,
      fechaEntrega: fecha_entrega,
      items,
      notas: notaDePanel(auth.session.user.name ?? "", notas),
    });

    await registrarCambio({ usuario: auth.session.user, entidad: "pedido", entidadId: pedido.id, titulo: `Pedido ${pedido.id.slice(0, 8).toUpperCase()} · ${cliente.nombre}`, accion: "crear", detalle: { campos: [{ etiqueta: "Total", antes: null, despues: String(total) }] } });

    // El pedido ya está guardado: el aviso de WhatsApp es best-effort
    await notificarPedidoN8n(pedido.id, cliente.telefono);

    return NextResponse.json({ success: true, data: { id: pedido.id, total } }, { status: 201 });
  } catch (error) {
    if (error instanceof ErrorPedido) return NextResponse.json({ success: false, error: error.message }, { status: error.status });
    console.error("Error al crear pedido desde el panel:", error);
    return NextResponse.json({ success: false, error: "Error interno del servidor" }, { status: 500 });
  }
}
