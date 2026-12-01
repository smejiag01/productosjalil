import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { secretosIguales } from "@/lib/auth-guard";
import { leerWebhookMeta } from "@/lib/chats";
import { guardarEntrante, guardarEstado, guardarSalienteAutomatico } from "@/lib/chats-servidor";

const esquema = z.union([
  // El aviso de Meta tal como lo recibe n8n
  z.object({ webhook: z.record(z.string(), z.unknown()) }),
  // Algo que envió el bot o un aviso automático
  z.object({
    saliente: z.object({
      telefono: z.string().regex(/^\d{8,20}$/),
      wamid: z.string().max(200).nullable().optional(),
      mensaje: z.record(z.string(), z.unknown()),
      origen: z.enum(["bot", "automatico"]),
    }),
  }),
]);

/**
 * n8n registra aquí todo lo que entra y sale por WhatsApp para la bandeja.
 * Responde `bot_pausado` para que el bot no conteste si atiende una persona.
 */
export async function POST(request: NextRequest) {
  if (!secretosIguales(request.headers.get("x-internal-secret"), process.env.N8N_PEDIDO_WEBHOOK_SECRET)) {
    return NextResponse.json({ success: false, error: "No autorizado" }, { status: 401 });
  }

  const cuerpo = esquema.safeParse(await request.json().catch(() => null));
  if (!cuerpo.success) {
    return NextResponse.json({ success: false, error: "Datos inválidos" }, { status: 400 });
  }

  try {
    if ("saliente" in cuerpo.data) {
      const s = cuerpo.data.saliente;
      await guardarSalienteAutomatico({ ...s, wamid: s.wamid ?? null });
      return NextResponse.json({ success: true, data: { bot_pausado: false } });
    }

    const { mensajes, estados } = leerWebhookMeta(cuerpo.data.webhook);
    let botPausado = false;
    for (const [i, m] of mensajes.entries()) {
      const resultado = await guardarEntrante(m);
      if (i === 0) botPausado = resultado.botPausado;
    }
    for (const reporte of estados) await guardarEstado(reporte);

    return NextResponse.json({ success: true, data: { bot_pausado: botPausado } });
  } catch (error) {
    console.error("Error al registrar eventos de WhatsApp:", error);
    return NextResponse.json({ success: false, error: "Error interno del servidor" }, { status: 500 });
  }
}
