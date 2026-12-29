import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireOperacion } from "@/lib/auth-guard";
import { registrarCambio } from "@/lib/historial-servidor";

/** Devuelve la contraseña del cliente a la inicial (su NIT) y le exige cambiarla al próximo ingreso. */
export async function POST(_request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const auth = await requireOperacion();
  if (auth.error) return auth.error;
  const { id } = await props.params;

  const cliente = await prisma.clientes.findUnique({ where: { id }, select: { id: true, nombre: true, nit: true } });
  if (!cliente) return NextResponse.json({ success: false, error: "Cliente no encontrado" }, { status: 404 });
  if (!cliente.nit) {
    return NextResponse.json({ success: false, error: "El cliente no tiene NIT o documento registrado." }, { status: 400 });
  }

  await prisma.cliente_credenciales.deleteMany({ where: { cliente_id: id } });
  await registrarCambio({ usuario: auth.session.user, entidad: "cliente", entidadId: id, titulo: cliente.nombre, accion: "editar", detalle: { cambio: "contraseña de la tienda restablecida" } });
  return NextResponse.json({ success: true, data: { ok: true } });
}
