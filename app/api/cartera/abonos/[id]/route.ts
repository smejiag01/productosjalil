import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth-guard";

/** Elimina un abono registrado por error. Solo administrador. */
export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ success: false, error: "Abono no encontrado" }, { status: 404 });
  try {
    const borrados = await prisma.abonos_cartera.deleteMany({ where: { id } });
    if (borrados.count === 0) return NextResponse.json({ success: false, error: "Abono no encontrado" }, { status: 404 });
    return NextResponse.json({ success: true, data: null });
  } catch (error) {
    console.error("Error al eliminar el abono:", error);
    return NextResponse.json({ success: false, error: "Error interno del servidor" }, { status: 500 });
  }
}
