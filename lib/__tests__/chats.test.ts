import {
  avanzaEstado,
  botDebeRetomar,
  leerWebhookMeta,
  motivoDeBoton,
  textoDeSaliente,
  ventanaAbierta,
} from "@/lib/chats";

const envolver = (value: object) => ({ entry: [{ changes: [{ value }] }] });
const ahora = new Date("2026-12-01T15:00:00Z");
const haceHoras = (h: number) => new Date(ahora.getTime() - h * 3_600_000);

describe("ventanaAbierta", () => {
  it("dura 24 horas desde el último mensaje del cliente", () => {
    expect(ventanaAbierta(haceHoras(23), ahora)).toBe(true);
    expect(ventanaAbierta(haceHoras(24), ahora)).toBe(false);
    expect(ventanaAbierta(null, ahora)).toBe(false);
  });
});

describe("atención por una persona", () => {
  it("los botones de asesor, PQR y cliente nuevo callan al bot", () => {
    expect(motivoDeBoton("menu_asesor")).toBe("asesor");
    expect(motivoDeBoton("menu_pqr")).toBe("pqr");
    expect(motivoDeBoton("nuevo_cliente")).toBe("nuevo");
    expect(motivoDeBoton("menu_pedido")).toBeNull();
    expect(motivoDeBoton(null)).toBeNull();
  });

  it("el bot retoma solo si ya respondieron y pasó un día", () => {
    const chat = { en_atencion: true, atendido_por: "u1", ultimo_mensaje_at: haceHoras(25) };
    expect(botDebeRetomar(chat, ahora)).toBe(true);
    expect(botDebeRetomar({ ...chat, ultimo_mensaje_at: haceHoras(2) }, ahora)).toBe(false);
    expect(botDebeRetomar({ ...chat, atendido_por: null }, ahora)).toBe(false);
  });
});

describe("avanzaEstado", () => {
  it("nunca retrocede", () => {
    expect(avanzaEstado("enviado", "entregado")).toBe(true);
    expect(avanzaEstado("leido", "entregado")).toBe(false);
    expect(avanzaEstado("enviado", "fallido")).toBe(true);
    expect(avanzaEstado("entregado", "fallido")).toBe(false);
    expect(avanzaEstado("fallido", "enviado")).toBe(false);
    expect(avanzaEstado(null, "enviado")).toBe(true);
  });
});

describe("leerWebhookMeta", () => {
  it("lee textos, botones y adjuntos con el nombre del perfil", () => {
    const { mensajes } = leerWebhookMeta(
      envolver({
        contacts: [{ wa_id: "573001112233", profile: { name: "Ana" } }],
        messages: [
          { from: "573001112233", id: "a", type: "text", timestamp: "1796130000", text: { body: "Hola" } },
          { from: "573001112233", id: "b", type: "interactive", interactive: { button_reply: { id: "menu_asesor", title: "Asesor" } } },
          { from: "573001112233", id: "c", type: "image", image: { caption: "mi factura" } },
          { from: "573001112233", id: "d", type: "audio", audio: {} },
          { from: "573001112233", id: "e", type: "reaction" },
        ],
      })
    );
    expect(mensajes.map((m) => m.texto)).toEqual(["Hola", "Asesor", "[Foto] mi factura", "[Audio]"]);
    expect(mensajes[0].nombrePerfil).toBe("Ana");
    expect(mensajes[0].fecha.toISOString()).toBe(new Date(1796130000000).toISOString());
    expect(mensajes[1].botonId).toBe("menu_asesor");
  });

  it("lee los reportes de entrega y explica la falta de facturación", () => {
    const { estados } = leerWebhookMeta(
      envolver({
        statuses: [
          { id: "x", status: "delivered" },
          { id: "y", status: "failed", errors: [{ code: 131042, title: "Business eligibility payment issue" }] },
          { id: "z", status: "otro" },
        ],
      })
    );
    expect(estados).toEqual([
      { wamid: "x", estado: "entregado", error: null },
      { wamid: "y", estado: "fallido", error: "Falta configurar la facturación de la cuenta de WhatsApp en Meta." },
    ]);
  });

  it("no falla con cuerpos raros", () => {
    for (const cuerpo of [null, "x", {}, { entry: "no" }, envolver({ messages: [null, {}] })]) {
      expect(leerWebhookMeta(cuerpo)).toEqual({ mensajes: [], estados: [] });
    }
  });
});

describe("textoDeSaliente", () => {
  it("muestra botones, enlaces y plantillas de forma legible", () => {
    expect(textoDeSaliente({ type: "text", text: { body: "Hola" } }).texto).toBe("Hola");
    expect(
      textoDeSaliente({
        type: "interactive",
        interactive: { body: { text: "¿Qué necesitas?" }, action: { buttons: [{ reply: { title: "Hacer pedido" } }] } },
      }).texto
    ).toBe("¿Qué necesitas?\n▸ Hacer pedido");
    expect(
      textoDeSaliente({ type: "template", template: { name: "recordatorio_pedido", components: [{ parameters: [{ text: "Ana" }] }] } }).texto
    ).toBe("[Recordatorio de pedido] Ana");
  });
});
