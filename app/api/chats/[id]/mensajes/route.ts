import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireOperacion } from "@/lib/auth-guard";
import { ventanaAbierta } from "@/lib/chats";
import { enviarMensajeChat } from "@/lib/notificaciones/enviarChat";

const esquema = z.object({
  texto: z.string().trim().min(1, "Escribe un mensaje").max(4000, "El mensaje es demasiado largo"),
});

/** Respuesta escrita desde el panel. Al responder, el bot queda en pausa. */
export async function POST(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const auth = await requireOperacion();
  if (auth.error) return auth.error;
  const { id } = await props.params;

  const cuerpo = esquema.safeParse(await request.json().catch(() => null));
  if (!z.uuid().safeParse(id).success || !cuerpo.success) {
    return NextResponse.json(
      { success: false, error: cuerpo.success ? "Conversación no encontrada" : cuerpo.error.issues[0]?.message },
      { status: cuerpo.success ? 404 : 400 }
    );
  }

  try {
    const chat = await prisma.chats_wpp.findUnique({ where: { id } });
    if (!chat) {
      return NextResponse.json({ success: false, error: "Conversación no encontrada" }, { status: 404 });
    }
    if (!ventanaAbierta(chat.ultimo_entrante_at)) {
      return NextResponse.json(
        { success: false, error: "Pasaron más de 24 horas desde el último mensaje del cliente. WhatsApp no permite responder." },
        { status: 422 }
      );
    }

    const { texto } = cuerpo.data;
    // Se guarda antes de enviar: nada de lo que se envíe se queda sin registro.
    const mensaje = await prisma.mensajes_wpp.create({
      data: {
        chat_id: id,
        direccion: "saliente",
        origen: "equipo",
        texto,
        estado: "enviando",
        usuario_id: auth.session.user.id,
      },
    });
    await prisma.chats_wpp.update({
      where: { id },
      data: {
        en_atencion: true,
        atendido_por: auth.session.user.id,
        no_leidos: 0,
        ultimo_mensaje_at: new Date(),
        ultimo_texto: texto.replace(/\s+/g, " ").slice(0, 200),
      },
    });

    const envio = await enviarMensajeChat(chat.telefono, texto);
    await prisma.mensajes_wpp.update({
      where: { id: mensaje.id },
      data: envio.ok ? { wamid: envio.wamid, estado: "enviado" } : { estado: "fallido", error: envio.error },
    });

    if (!envio.ok) {
      return NextResponse.json({ success: false, error: envio.error }, { status: 502 });
    }
    return NextResponse.json({ success: true, data: { id: mensaje.id } }, { status: 201 });
  } catch (error) {
    console.error("Error al responder el chat:", error);
    return NextResponse.json({ success: false, error: "Error interno del servidor" }, { status: 500 });
  }
}
