import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth-guard";
import { registrarCambio } from "@/lib/historial-servidor";

/** Elimina un abono registrado por error. Solo administrador. */
export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ success: false, error: "Abono no encontrado" }, { status: 404 });
  try {
    const abono = await prisma.abonos_cartera.findUnique({ where: { id }, include: { cliente: { select: { nombre: true } } } });
    if (!abono) return NextResponse.json({ success: false, error: "Abono no encontrado" }, { status: 404 });
    await prisma.abonos_cartera.deleteMany({ where: { id } });
    await registrarCambio({ usuario: auth.session.user, entidad: "abono", entidadId: abono.cliente_id, titulo: abono.cliente.nombre, accion: "eliminar", detalle: { campos: [{ etiqueta: "Abono", antes: String(Number(abono.valor)), despues: null }], respaldo: { valor: Number(abono.valor), fecha: abono.fecha.toISOString().slice(0, 10), medio: abono.medio, nota: abono.nota } } });
    return NextResponse.json({ success: true, data: null });
  } catch (error) {
    console.error("Error al eliminar el abono:", error);
    return NextResponse.json({ success: false, error: "Error interno del servidor" }, { status: 500 });
  }
}
