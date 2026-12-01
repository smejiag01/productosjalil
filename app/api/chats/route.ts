import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireOperacion } from "@/lib/auth-guard";

export const dynamic = "force-dynamic";

/** Conversaciones, de la más reciente a la más antigua. */
export async function GET() {
  const auth = await requireOperacion();
  if (auth.error) return auth.error;

  try {
    const chats = await prisma.chats_wpp.findMany({
      orderBy: { ultimo_mensaje_at: "desc" },
      take: 300,
      include: { cliente: { select: { id: true, nombre: true } } },
    });

    return NextResponse.json({
      success: true,
      data: chats.map((c) => ({
        id: c.id,
        telefono: c.telefono,
        nombre: c.cliente?.nombre ?? c.nombre_perfil ?? c.telefono,
        es_cliente: !!c.cliente,
        en_atencion: c.en_atencion,
        motivo_atencion: c.motivo_atencion,
        sin_responder: c.en_atencion && !c.atendido_por,
        no_leidos: c.no_leidos,
        ha_escrito: !!c.ultimo_entrante_at,
        ultimo_texto: c.ultimo_texto,
        ultimo_mensaje_at: c.ultimo_mensaje_at,
      })),
    });
  } catch (error) {
    console.error("Error al listar chats:", error);
    return NextResponse.json({ success: false, error: "Error interno del servidor" }, { status: 500 });
  }
}
