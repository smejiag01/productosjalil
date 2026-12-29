import { NextRequest, NextResponse } from "next/server";
import { compare, hash } from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireClienteSession } from "@/lib/tienda-auth";
import { validarClaveNueva } from "@/lib/clave-tienda";

const esquema = z.object({
  actual: z.string().max(100).optional(),
  nueva: z.string().max(100),
  confirmacion: z.string().max(100),
});

/**
 * Cambia la contraseña del cliente de la tienda. En el primer ingreso (aún
 * usa su NIT como clave) no pide la actual, porque acaba de escribirla para
 * entrar; después sí la exige.
 */
export async function POST(request: NextRequest) {
  const auth = await requireClienteSession();
  if (auth.error) return auth.error;

  const body = esquema.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    return NextResponse.json({ success: false, error: "Datos inválidos" }, { status: 400 });
  }
  const { actual, nueva, confirmacion } = body.data;

  const cliente = await prisma.clientes.findFirst({
    where: { id: auth.clienteId, activo: true },
    select: { id: true, nit: true, credencial: { select: { password_hash: true } } },
  });
  if (!cliente) return NextResponse.json({ success: false, error: "No autenticado" }, { status: 401 });

  if (cliente.credencial) {
    if (!actual || !(await compare(actual, cliente.credencial.password_hash))) {
      return NextResponse.json({ success: false, error: "La contraseña actual no es correcta." }, { status: 400 });
    }
  }

  const error = validarClaveNueva(nueva, confirmacion, cliente.nit);
  if (error) return NextResponse.json({ success: false, error }, { status: 400 });

  const password_hash = await hash(nueva, 10);
  await prisma.cliente_credenciales.upsert({
    where: { cliente_id: cliente.id },
    create: { cliente_id: cliente.id, password_hash },
    update: { password_hash, updated_at: new Date() },
  });
  return NextResponse.json({ success: true, data: { ok: true } });
}
