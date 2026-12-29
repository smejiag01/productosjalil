import { esFueraDeHora, horaLegible } from "@/lib/hora-limite";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireClienteSession } from "@/lib/tienda-auth";
import { esquemaCrearPedido } from "@/lib/validaciones-tienda";
import { COOKIE_CARRITO, opcionesCookieCarrito } from "@/lib/tienda-session";
import { proximasFechasEntrega } from "@/lib/fechas-entrega";
import { ErrorPedido, crearPedidoConPrecios, resolverSedeEntrega } from "@/lib/pedido-servidor";
import { notificarPedidoN8n } from "@/lib/notificaciones/notificarPedido";

const MAX_PEDIDOS_POR_HORA = 10;

export async function POST(request: NextRequest) {
  const auth = await requireClienteSession();
  if (auth.error) return auth.error;
  const clienteId = auth.clienteId;

  try {
    const body = await request.json();
    const resultado = esquemaCrearPedido.safeParse(body);
    if (!resultado.success) {
      const errores = resultado.error.issues.map((i) => ({
        campo: i.path.join("."),
        mensaje: i.message,
      }));
      return NextResponse.json(
        { success: false, error: "Datos inválidos", errores },
        { status: 400 }
      );
    }

    const { fecha_entrega, sede_id, items } = resultado.data;

    const cliente = await prisma.clientes.findFirst({
      where: { id: clienteId, activo: true },
      include: { ruta: true },
    });
    const credencial = cliente
      ? await prisma.cliente_credenciales.findUnique({ where: { cliente_id: cliente.id }, select: { cliente_id: true } })
      : null;
    if (cliente && !credencial) {
      return NextResponse.json(
        { success: false, error: "Antes de pedir debes crear tu contraseña. Recarga la página." },
        { status: 403 }
      );
    }
    if (!cliente) {
      return NextResponse.json(
        { success: false, error: "No autenticado" },
        { status: 401 }
      );
    }

    // Tope anti-abuso: un cliente real no crea más de unos pocos pedidos por hora.
    const pedidosRecientes = await prisma.pedidos.count({
      where: {
        cliente_id: clienteId,
        created_at: { gte: new Date(Date.now() - 60 * 60 * 1000) },
      },
    });
    if (pedidosRecientes >= MAX_PEDIDOS_POR_HORA) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Has creado varios pedidos en poco tiempo. Comunícate con nosotros si necesitas hacer otro.",
        },
        { status: 429 }
      );
    }

    // (b) Cliente CON ruta. Nunca calculamos fechas sin ruta.
    if (!cliente.ruta_id || !cliente.ruta) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Tu cuenta no tiene una ruta de entrega asignada, comunícate con nosotros.",
        },
        { status: 409 }
      );
    }

    // (c) fecha_entrega válida: debe estar entre las fechas disponibles reales.
    const fechasDisponibles = proximasFechasEntrega({
      dias_semana: cliente.ruta.dias_semana,
      frecuencia: cliente.ruta.frecuencia,
      fecha_base: cliente.ruta.fecha_base,
    });
    if (!fechasDisponibles.includes(fecha_entrega)) {
      return NextResponse.json(
        {
          success: false,
          error: "La fecha de entrega seleccionada ya no está disponible. Elige otra.",
        },
        { status: 400 }
      );
    }

    // (d) sede_id y (e) productos activos y precios reales: lógica compartida con el panel
    const sedeElegida = await resolverSedeEntrega(clienteId, sede_id);
    const config = await prisma.configuracion.findFirst({ select: { hora_limite_pedidos: true } });
    const fueraDeHora = esFueraDeHora(fecha_entrega, config?.hora_limite_pedidos);
    const { pedido, lineas: lineasCalc, total } = await crearPedidoConPrecios({
      clienteId,
      rutaId: cliente.ruta_id,
      sedeId: sedeElegida?.id ?? null,
      fechaEntrega: fecha_entrega,
      items,
      fueraDeHora,
    });

    // El pedido ya está guardado. Avisamos a n8n (WhatsApp de confirmación)
    // en modo best-effort: si falla, el pedido igual queda creado y el cliente
    // igual recibe su respuesta de éxito.
    await notificarPedidoN8n(pedido.id, cliente.telefono);

    const respuesta = NextResponse.json({
      success: true,
      data: {
        pedido_id: pedido.id,
        numero: pedido.id.slice(0, 8).toUpperCase(),
        fecha_entrega,
        total,
        fuera_de_hora: fueraDeHora,
        hora_limite: horaLegible(config?.hora_limite_pedidos),
        items: lineasCalc,
        entrega: sedeElegida
          ? {
              tipo: "sede" as const,
              nombre: sedeElegida.nombre_sede,
              direccion: sedeElegida.direccion,
            }
          : {
              tipo: "direccion" as const,
              nombre: null,
              direccion: cliente.direccion,
            },
      },
    });
    // El pedido quedó creado: se limpia el carrito.
    respuesta.cookies.set(COOKIE_CARRITO, "", opcionesCookieCarrito(0));
    return respuesta;
  } catch (error) {
    if (error instanceof ErrorPedido) {
      return NextResponse.json({ success: false, error: error.message }, { status: error.status });
    }
    console.error("Error al crear pedido de tienda:", error);
    return NextResponse.json(
      { success: false, error: "Error interno del servidor" },
      { status: 500 }
    );
  }
}
