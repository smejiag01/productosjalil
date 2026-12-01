const WEBHOOK_ENVIAR_URL = "https://n8n.smejia.com/webhook/jalil-chat-enviar";
const TIMEOUT_MS = 15_000;

export type ResultadoEnvioChat = { ok: true; wamid: string } | { ok: false; error: string };

/**
 * Envía una respuesta del panel a través de n8n, que es quien tiene la llave
 * de Meta. "ok" significa que Meta aceptó el mensaje; la entrega se confirma
 * después con los reportes que llegan al webhook.
 */
export async function enviarMensajeChat(telefono: string, texto: string): Promise<ResultadoEnvioChat> {
  const secreto = process.env.N8N_PEDIDO_WEBHOOK_SECRET;
  if (!secreto) return { ok: false, error: "Falta configurar la conexión con WhatsApp en el servidor." };

  try {
    const res = await fetch(WEBHOOK_ENVIAR_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-internal-secret": secreto },
      body: JSON.stringify({ telefono, texto }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const data = (await res.json().catch(() => null)) as { ok?: boolean; wamid?: string; error?: string } | null;
    if (res.ok && data?.ok && data.wamid) return { ok: true, wamid: data.wamid };
    return { ok: false, error: data?.error?.slice(0, 300) || "WhatsApp no aceptó el mensaje." };
  } catch (error) {
    console.error("Error al enviar el mensaje del chat:", error);
    return { ok: false, error: "No se pudo confirmar el envío. Revisa antes de reintentar." };
  }
}
