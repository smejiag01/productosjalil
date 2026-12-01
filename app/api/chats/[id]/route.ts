import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireOperacion } from "@/lib/auth-guard";
import { ventanaAbierta } from "@/lib/chats";

export const dynamic = "force-dynamic";

const noEncontrado = () =>
  NextResponse.json({ success: false, error: "Conversación no encontrada" }, { status: 404 });

/** Mensajes de una conversación, con el cliente y sus últimos pedidos. */
export async function GET(_request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const auth = await requireOperacion();
  if (auth.error) return auth.error;
  const { id } = await props.params;
  if (!z.uuid().safeParse(id).success) return noEncontrado();

  try {
    const chat = await prisma.chats_wpp.findUnique({
      where: { id },
      include: {
        cliente: { select: { id: true, nombre: true, nit: true, ruta: { select: { nombre: true } } } },
        atendido: { select: { nombre: true } },
      },
    });
    if (!chat) return noEncontrado();

    const [mensajes, pedidos] = await Promise.all([
      prisma.mensajes_wpp.findMany({
        where: { chat_id: id },
        orderBy: { created_at: "desc" },
        take: 200,
        include: { usuario: { select: { nombre: true } } },
      }),
      chat.cliente_id
        ? prisma.pedidos.findMany({
            where: { cliente_id: chat.cliente_id },
            orderBy: { created_at: "desc" },
            take: 3,
            select: { id: true, estado: true, total: true, fecha_pedido: true },
          })
        : [],
    ]);

    return NextResponse.json({
      success: true,
      data: {
        chat: {
          id: chat.id,
          telefono: chat.telefono,
          nombre: chat.cliente?.nombre ?? chat.nombre_perfil ?? chat.telefono,
          nombre_perfil: chat.nombre_perfil,
          en_atencion: chat.en_atencion,
          motivo_atencion: chat.motivo_atencion,
          atendido_por: chat.atendido?.nombre ?? null,
          no_leidos: chat.no_leidos,
          ultimo_entrante_at: chat.ultimo_entrante_at,
          puede_responder: ventanaAbierta(chat.ultimo_entrante_at),
        },
        cliente: chat.cliente
          ? { id: chat.cliente.id, nombre: chat.cliente.nombre, nit: chat.cliente.nit, ruta: chat.cliente.ruta?.nombre ?? null }
          : null,
        pedidos: pedidos.map((p) => ({ ...p, total: Number(p.total) })),
        mensajes: mensajes.reverse().map((m) => ({
          id: m.id,
          direccion: m.direccion,
          origen: m.origen,
          texto: m.texto,
          estado: m.estado,
          error: m.error,
          autor: m.usuario?.nombre ?? null,
          created_at: m.created_at,
        })),
      },
    });
  } catch (error) {
    console.error("Error al abrir el chat:", error);
    return NextResponse.json({ success: false, error: "Error interno del servidor" }, { status: 500 });
  }
}

const esquemaAccion = z.object({ accion: z.enum(["leido", "tomar", "devolver"]) });

/** Marcar como leído, tomar la conversación (calla al bot) o devolverla al bot. */
export async function PATCH(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const auth = await requireOperacion();
  if (auth.error) return auth.error;
  const { id } = await props.params;
  if (!z.uuid().safeParse(id).success) return noEncontrado();

  const cuerpo = esquemaAccion.safeParse(await request.json().catch(() => null));
  if (!cuerpo.success) {
    return NextResponse.json({ success: false, error: "Datos inválidos" }, { status: 400 });
  }

  const cambios = {
    leido: { no_leidos: 0 },
    tomar: { en_atencion: true, atendido_por: auth.session.user.id, no_leidos: 0 },
    devolver: { en_atencion: false, atendido_por: null, motivo_atencion: null },
  }[cuerpo.data.accion];

  try {
    const { count } = await prisma.chats_wpp.updateMany({ where: { id }, data: cambios });
    if (count === 0) return noEncontrado();
    return NextResponse.json({ success: true, data: { id } });
  } catch (error) {
    console.error("Error al actualizar el chat:", error);
    return NextResponse.json({ success: false, error: "Error interno del servidor" }, { status: 500 });
  }
}
