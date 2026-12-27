import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { esquemaProducto } from "@/lib/validaciones-producto";
import { requireAdmin } from "@/lib/auth-guard";
import { registrarCambio } from "@/lib/historial-servidor";
import { diferencias, resumenDiferencias } from "@/lib/historial";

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

    const difs = diferencias(existente, resultado.data, { nombre: "Nombre", descripcion: "Descripción", unidad: "Unidad", precio_base: "Precio base", activo: "Activo" });
    if (difs.length) {
      await registrarCambio({ usuario: auth.session.user, entidad: "producto", entidadId: params.id, titulo: producto.nombre, accion: "editar", detalle: { campos: difs, resumen: resumenDiferencias(difs) } });
    }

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

    await registrarCambio({ usuario: auth.session.user, entidad: "producto", entidadId: params.id, titulo: producto.nombre, accion: "archivar" });

    return NextResponse.json({ success: true, data: producto });
  } catch (error) {
    console.error("Error al desactivar producto:", error);
    return NextResponse.json(
      { success: false, error: "Error interno del servidor" },
      { status: 500 }
    );
  }
}
