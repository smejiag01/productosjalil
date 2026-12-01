/**
 * Reglas de la bandeja de WhatsApp (funciones puras, con tests).
 */

const HORA = 3_600_000;
/** WhatsApp solo permite responder libremente 24 horas desde el último mensaje del cliente. */
export const VENTANA_MS = 24 * HORA;

export function ventanaAbierta(ultimoEntrante: Date | string | null | undefined, ahora = new Date()): boolean {
  if (!ultimoEntrante) return false;
  return ahora.getTime() - new Date(ultimoEntrante).getTime() < VENTANA_MS;
}

/** Botones del bot que piden hablar con una persona: desde ahí el bot se calla. */
const BOTONES_ATENCION: Record<string, "asesor" | "pqr" | "nuevo"> = {
  menu_asesor: "asesor",
  no_pedir_bot: "asesor",
  menu_pqr: "pqr",
  pqr_inicio: "pqr",
  nuevo_cliente: "nuevo",
  ident_soy_nuevo: "nuevo",
};

export function motivoDeBoton(botonId: string | null | undefined): "asesor" | "pqr" | "nuevo" | null {
  return (botonId && BOTONES_ATENCION[botonId]) || null;
}

export const NOMBRE_MOTIVO: Record<string, string> = {
  asesor: "Pidió un asesor",
  pqr: "Quiere radicar una PQR",
  nuevo: "Cliente nuevo",
};

/**
 * Un chat atendido vuelve solo al bot cuando el equipo ya respondió y pasaron
 * 24 horas sin movimiento. Si nadie ha respondido, sigue esperando a una persona.
 */
export function botDebeRetomar(
  chat: { en_atencion: boolean; atendido_por: string | null; ultimo_mensaje_at: Date },
  ahora = new Date()
): boolean {
  return chat.en_atencion && !!chat.atendido_por && ahora.getTime() - chat.ultimo_mensaje_at.getTime() >= VENTANA_MS;
}

export type EstadoEnvio = "enviando" | "enviado" | "entregado" | "leido" | "fallido";

const ORDEN: Record<EstadoEnvio, number> = { enviando: 0, enviado: 1, entregado: 2, leido: 3, fallido: 4 };

/** Los reportes de Meta pueden llegar desordenados: un estado nunca retrocede. */
export function avanzaEstado(actual: string | null, nuevo: EstadoEnvio): boolean {
  if (!actual) return true;
  if (actual === "fallido") return false;
  if (nuevo === "fallido") return actual === "enviando" || actual === "enviado";
  return ORDEN[nuevo] > (ORDEN[actual as EstadoEnvio] ?? -1);
}

const ESTADO_META: Record<string, EstadoEnvio> = {
  sent: "enviado",
  delivered: "entregado",
  read: "leido",
  failed: "fallido",
};

/** Explicación en español de los errores de envío más probables. */
export function explicarErrorMeta(codigo: number | undefined, titulo: string | undefined): string {
  if (codigo === 131042) return "Falta configurar la facturación de la cuenta de WhatsApp en Meta.";
  if (codigo === 131047) return "Pasaron más de 24 horas desde el último mensaje del cliente.";
  if (codigo === 131026) return "WhatsApp no pudo entregar el mensaje a este número.";
  return `${titulo || "WhatsApp rechazó el mensaje"}${codigo ? ` (código ${codigo})` : ""}`;
}

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {});
const lista = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const texto = (v: unknown): string => (typeof v === "string" ? v : "");

const ADJUNTOS: Record<string, string> = {
  image: "Foto",
  audio: "Audio",
  video: "Video",
  document: "Documento",
  sticker: "Sticker",
  location: "Ubicación",
  contacts: "Contacto",
};

export interface MensajeEntrante {
  telefono: string;
  wamid: string;
  tipo: string;
  texto: string;
  botonId: string | null;
  nombrePerfil: string | null;
  fecha: Date;
}

export interface ReporteEstado {
  wamid: string;
  estado: EstadoEnvio;
  error: string | null;
}

function textoEntrante(m: Obj): string {
  const tipo = texto(m.type);
  if (tipo === "text") return texto(obj(m.text).body);
  if (tipo === "interactive") {
    const i = obj(m.interactive);
    return texto(obj(i.button_reply).title) || texto(obj(i.list_reply).title);
  }
  if (tipo === "button") return texto(obj(m.button).text);
  if (ADJUNTOS[tipo]) {
    const detalle = texto(obj(m[tipo]).caption) || texto(obj(m[tipo]).filename);
    return detalle ? `[${ADJUNTOS[tipo]}] ${detalle}` : `[${ADJUNTOS[tipo]}]`;
  }
  return "[Mensaje no compatible]";
}

/** Lee el aviso que Meta envía al webhook: mensajes recibidos y reportes de entrega. */
export function leerWebhookMeta(cuerpo: unknown): { mensajes: MensajeEntrante[]; estados: ReporteEstado[] } {
  const mensajes: MensajeEntrante[] = [];
  const estados: ReporteEstado[] = [];

  for (const entrada of lista(obj(cuerpo).entry)) {
    for (const cambio of lista(obj(entrada).changes)) {
      const valor = obj(obj(cambio).value);
      const perfiles = new Map(
        lista(valor.contacts).map((c) => [texto(obj(c).wa_id), texto(obj(obj(c).profile).name)])
      );

      for (const crudo of lista(valor.messages)) {
        const m = obj(crudo);
        const telefono = texto(m.from);
        const wamid = texto(m.id);
        // Las reacciones no son mensajes nuevos
        if (!telefono || !wamid || m.type === "reaction") continue;
        const interactivo = obj(m.interactive);
        const segundos = Number(m.timestamp);
        mensajes.push({
          telefono,
          wamid,
          tipo: texto(m.type) || "unknown",
          texto: textoEntrante(m),
          botonId:
            texto(obj(interactivo.button_reply).id) ||
            texto(obj(interactivo.list_reply).id) ||
            texto(obj(m.button).payload) ||
            null,
          nombrePerfil: perfiles.get(telefono) || null,
          fecha: Number.isFinite(segundos) && segundos > 0 ? new Date(segundos * 1000) : new Date(),
        });
      }

      for (const crudo of lista(valor.statuses)) {
        const s = obj(crudo);
        const estado = ESTADO_META[texto(s.status)];
        const wamid = texto(s.id);
        if (!estado || !wamid) continue;
        const fallo = obj(lista(s.errors)[0]);
        estados.push({
          wamid,
          estado,
          error:
            estado === "fallido"
              ? explicarErrorMeta(Number(fallo.code) || undefined, texto(fallo.title) || undefined)
              : null,
        });
      }
    }
  }

  return { mensajes, estados };
}

const NOMBRE_PLANTILLA: Record<string, string> = {
  confirmacion_pedido: "Confirmación de pedido",
  recordatorio_pedido: "Recordatorio de pedido",
  seguimiento_pedido: "Segundo recordatorio",
  pedido_en_camino: "Aviso de pedido en camino",
};

/** Texto legible de un mensaje saliente, tal como se envió a la API de WhatsApp. */
export function textoDeSaliente(mensaje: unknown): { tipo: string; texto: string } {
  const m = obj(mensaje);
  const tipo = texto(m.type) || "text";
  if (tipo === "text") return { tipo, texto: texto(obj(m.text).body) };
  if (tipo === "interactive") {
    const i = obj(m.interactive);
    const accion = obj(i.action);
    const opciones = lista(accion.buttons).map((b) => texto(obj(obj(b).reply).title));
    const enlace = texto(obj(accion.parameters).display_text);
    if (enlace) opciones.push(enlace);
    const cuerpo = texto(obj(i.body).text);
    return { tipo, texto: [cuerpo, ...opciones.filter(Boolean).map((o) => `▸ ${o}`)].join("\n") };
  }
  if (tipo === "template") {
    const plantilla = obj(m.template);
    const nombre = texto(plantilla.name);
    const datos = lista(plantilla.components).flatMap((c) =>
      lista(obj(c).parameters).map((p) => texto(obj(p).text)).filter(Boolean)
    );
    const titulo = NOMBRE_PLANTILLA[nombre] ?? `Plantilla ${nombre}`;
    return { tipo, texto: datos.length ? `[${titulo}] ${datos.join(" · ")}` : `[${titulo}]` };
  }
  return { tipo, texto: `[${ADJUNTOS[tipo] ?? "Mensaje"}]` };
}
