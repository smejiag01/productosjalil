import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { esquemaPrecioCliente } from "@/lib/validaciones";
import { requireAdmin } from "@/lib/auth-guard";
import { registrarCambio } from "@/lib/historial-servidor";

export async function POST(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  try {
    const body = await request.json();
    const resultado = esquemaPrecioCliente.safeParse(body);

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

    const { producto_id, precio } = resultado.data;

    const cliente = await prisma.clientes.findUnique({
      where: { id: params.id },
    });
    if (!cliente) {
      return NextResponse.json(
        { success: false, error: "Cliente no encontrado" },
        { status: 404 }
      );
    }

    const previo = await prisma.precios_cliente.findUnique({
      where: { cliente_id_producto_id: { cliente_id: params.id, producto_id } },
    });
    const precioCliente = await prisma.precios_cliente.upsert({
      where: {
        cliente_id_producto_id: {
          cliente_id: params.id,
          producto_id,
        },
      },
      update: { precio },
      create: {
        cliente_id: params.id,
        producto_id,
        precio,
      },
      include: { producto: true },
    });

    await registrarCambio({
      usuario: auth.session.user,
      entidad: "precio",
      entidadId: params.id,
      titulo: `${cliente.nombre} · ${precioCliente.producto.nombre}`,
      accion: previo ? "editar" : "crear",
      detalle: { campos: [{ etiqueta: "Precio", antes: previo ? String(Number(previo.precio)) : null, despues: String(Number(precioCliente.precio)) }] },
    });

    return NextResponse.json({ success: true, data: precioCliente });
  } catch (error) {
    console.error("Error al guardar precio:", error);
    return NextResponse.json(
      { success: false, error: "Error interno del servidor" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  try {
    const { searchParams } = new URL(request.url);
    const producto_id = searchParams.get("producto_id");

    if (!producto_id) {
      return NextResponse.json(
        { success: false, error: "Se requiere producto_id" },
        { status: 400 }
      );
    }

    const borrado = await prisma.precios_cliente.delete({
      where: {
        cliente_id_producto_id: {
          cliente_id: params.id,
          producto_id,
        },
      },
      include: { cliente: true, producto: true },
    });
    await registrarCambio({
      usuario: auth.session.user,
      entidad: "precio",
      entidadId: params.id,
      titulo: `${borrado.cliente.nombre} · ${borrado.producto.nombre}`,
      accion: "eliminar",
      detalle: { campos: [{ etiqueta: "Precio", antes: String(Number(borrado.precio)), despues: null }] },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error al eliminar precio:", error);
    return NextResponse.json(
      { success: false, error: "Precio no encontrado o ya eliminado" },
      { status: 404 }
    );
  }
}
