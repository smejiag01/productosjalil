import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth-guard";
import { esquemaEdicionVisita } from "@/lib/visitas";

const esquemaCliente = z.object({ cliente_id: z.uuid().nullable() });

/**
 * Elimina una visita. El cliente o el registro de "Por contactar" que se haya
 * creado a partir de ella se conserva.
 */
export async function DELETE(_request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const { id } = await props.params;
  if (!z.uuid().safeParse(id).success) {
    return NextResponse.json({ success: false, error: "Visita no encontrada" }, { status: 404 });
  }

  try {
    const { count } = await prisma.visitas.deleteMany({ where: { id } });
    if (count === 0) {
      return NextResponse.json({ success: false, error: "Visita no encontrada" }, { status: 404 });
    }
    return NextResponse.json({ success: true, data: { id } });
  } catch (error) {
    console.error("Error al eliminar visita:", error);
    return NextResponse.json({ success: false, error: "Error interno del servidor" }, { status: 500 });
  }
}

/**
 * Con `cliente_id`: enlaza (o desenlaza) la visita con el cliente creado a
 * partir de ella. Sin él: corrige los datos del negocio (la hora y la
 * ubicación de la visita nunca se modifican).
 */
export async function PATCH(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const { id } = await props.params;
  if (!z.uuid().safeParse(id).success) {
    return NextResponse.json({ success: false, error: "Visita no encontrada" }, { status: 404 });
  }

  const crudo: unknown = await request.json().catch(() => null);
  const enlaza = !!crudo && typeof crudo === "object" && "cliente_id" in crudo;

  try {
    const visita = await prisma.visitas.findUnique({ where: { id }, select: { id: true } });
    if (!visita) {
      return NextResponse.json({ success: false, error: "Visita no encontrada" }, { status: 404 });
    }
    if (!enlaza) {
      const edicion = esquemaEdicionVisita.safeParse(crudo);
      if (!edicion.success) {
        return NextResponse.json(
          { success: false, error: edicion.error.issues[0]?.message ?? "Datos inválidos" },
          { status: 400 }
        );
      }
      await prisma.visitas.update({ where: { id }, data: edicion.data });
      return NextResponse.json({ success: true, data: { id } });
    }

    const body = esquemaCliente.safeParse(crudo);
    if (!body.success) {
      return NextResponse.json({ success: false, error: "Datos inválidos" }, { status: 400 });
    }
    if (body.data.cliente_id) {
      const cliente = await prisma.clientes.findUnique({
        where: { id: body.data.cliente_id },
        select: { id: true },
      });
      if (!cliente) {
        return NextResponse.json({ success: false, error: "Cliente no encontrado" }, { status: 400 });
      }
    }
    const actualizada = await prisma.visitas.update({
      where: { id },
      data: { cliente_id: body.data.cliente_id },
      select: { id: true, cliente_id: true },
    });
    return NextResponse.json({ success: true, data: actualizada });
  } catch (error) {
    console.error("Error al actualizar visita:", error);
    return NextResponse.json({ success: false, error: "Error interno del servidor" }, { status: 500 });
  }
}
