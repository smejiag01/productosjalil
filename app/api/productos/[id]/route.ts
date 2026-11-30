import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { esquemaProducto } from "@/lib/validaciones-producto";
import { requireAdmin } from "@/lib/auth-guard";

export async function PATCH(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  try {
    const body = await request.json();
    const resultado = esquemaProducto.partial().safeParse(body);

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

    const existente = await prisma.productos.findUnique({
      where: { id: params.id },
    });
    if (!existente) {
      return NextResponse.json(
        { success: false, error: "Producto no encontrado" },
        { status: 404 }
      );
    }

    const producto = await prisma.productos.update({
      where: { id: params.id },
      data: resultado.data,
    });

    // El inventario muestra el mismo nombre y unidad del catálogo.
    await prisma.inventario_items.updateMany({
      where: { producto_id: params.id },
      data: { nombre: producto.nombre, unidad: producto.unidad },
    });

    return NextResponse.json({ success: true, data: producto });
  } catch (error) {
    console.error("Error al actualizar producto:", error);
    return NextResponse.json(
      { success: false, error: "Error interno del servidor" },
      { status: 500 }
    );
  }
}

export async function DELETE(_request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  try {
    const existente = await prisma.productos.findUnique({
      where: { id: params.id },
    });
    if (!existente) {
      return NextResponse.json(
        { success: false, error: "Producto no encontrado" },
        { status: 404 }
      );
    }

    const producto = await prisma.productos.update({
      where: { id: params.id },
      data: { activo: false },
    });

    return NextResponse.json({ success: true, data: producto });
  } catch (error) {
    console.error("Error al desactivar producto:", error);
    return NextResponse.json(
      { success: false, error: "Error interno del servidor" },
      { status: 500 }
    );
  }
}
