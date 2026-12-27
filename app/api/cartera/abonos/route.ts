import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth-guard";
import { hoyStr } from "@/lib/analiticas/periodos";
import { toDbDate } from "@/lib/analiticas/periodos";
import { esquemaAbono } from "@/lib/cartera";
import { registrarCambio } from "@/lib/historial-servidor";

/** Registra un abono de un cliente a su cartera. Solo administrador. */
export async function POST(request: NextRequest) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const r = esquemaAbono.safeParse(await request.json().catch(() => null));
  if (!r.success) {
    return NextResponse.json({ success: false, error: r.error.issues[0]?.message ?? "Datos inválidos" }, { status: 400 });
  }
  const { cliente_id, valor, fecha, medio, nota } = r.data;
  if (fecha > hoyStr()) {
    return NextResponse.json({ success: false, error: "La fecha del abono no puede ser futura." }, { status: 400 });
  }

  try {
    const cliente = await prisma.clientes.findUnique({ where: { id: cliente_id }, select: { id: true, nombre: true } });
    if (!cliente) return NextResponse.json({ success: false, error: "Cliente no encontrado" }, { status: 404 });

    const abono = await prisma.abonos_cartera.create({
      data: { cliente_id, valor, fecha: toDbDate(fecha), medio, nota: nota?.trim() || null, creado_por: auth.session.user.id ?? null },
    });
    await registrarCambio({ usuario: auth.session.user, entidad: "abono", entidadId: cliente.id, titulo: cliente.nombre, accion: "crear", detalle: { campos: [{ etiqueta: "Abono", antes: null, despues: String(valor) }], medio, fecha } });
    return NextResponse.json({ success: true, data: { id: abono.id } }, { status: 201 });
  } catch (error) {
    console.error("Error al registrar el abono:", error);
    return NextResponse.json({ success: false, error: "Error interno del servidor" }, { status: 500 });
  }
}
