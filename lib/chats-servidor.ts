import { prisma } from "./prisma";
import {
  avanzaEstado,
  botDebeRetomar,
  motivoDeBoton,
  textoDeSaliente,
  type MensajeEntrante,
  type ReporteEstado,
} from "./chats";

const resumen = (t: string) => t.replace(/\s+/g, " ").slice(0, 200);

function esDuplicado(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: string }).code === "P2002";
}

/** Cliente al que pertenece un teléfono (contacto de la empresa o teléfono principal). */
async function buscarCliente(telefono: string): Promise<string | null> {
  const contacto = await prisma.cliente_contactos.findFirst({
    where: { telefono, clientes: { activo: true } },
    select: { cliente_id: true },
  });
  if (contacto) return contacto.cliente_id;
  const cliente = await prisma.clientes.findFirst({ where: { telefono, activo: true }, select: { id: true } });
  return cliente?.id ?? null;
}

async function asegurarChat(telefono: string, nombrePerfil: string | null) {
  const chat = await prisma.chats_wpp.upsert({
    where: { telefono },
    create: { telefono, nombre_perfil: nombrePerfil?.slice(0, 160) ?? null },
    update: nombrePerfil ? { nombre_perfil: nombrePerfil.slice(0, 160) } : {},
  });
  if (chat.cliente_id) return chat;
  const cliente_id = await buscarCliente(telefono);
  return cliente_id ? prisma.chats_wpp.update({ where: { id: chat.id }, data: { cliente_id } }) : chat;
}

/**
 * Guarda un mensaje del cliente y devuelve si el bot debe quedarse callado.
 * El mensaje con el que se pide una persona todavía lo contesta el bot (para
 * avisar que lo van a atender); desde el siguiente ya no.
 */
export async function guardarEntrante(m: MensajeEntrante): Promise<{ botPausado: boolean }> {
  let chat = await asegurarChat(m.telefono, m.nombrePerfil);
  if (botDebeRetomar(chat)) {
    chat = await prisma.chats_wpp.update({
      where: { id: chat.id },
      data: { en_atencion: false, atendido_por: null, motivo_atencion: null },
    });
  }
  const botPausado = chat.en_atencion;

  try {
    await prisma.mensajes_wpp.create({
      data: {
        chat_id: chat.id,
        wamid: m.wamid,
        direccion: "entrante",
        origen: "cliente",
        tipo: m.tipo.slice(0, 30),
        texto: m.texto,
        created_at: m.fecha,
      },
    });
  } catch (error) {
    if (esDuplicado(error)) return { botPausado };
    throw error;
  }

  const motivo = motivoDeBoton(m.botonId);
  await prisma.chats_wpp.update({
    where: { id: chat.id },
    data: {
      no_leidos: { increment: 1 },
      ultimo_entrante_at: m.fecha,
      ultimo_mensaje_at: m.fecha,
      ultimo_texto: resumen(m.texto),
      ...(motivo && { en_atencion: true, motivo_atencion: motivo }),
    },
  });
  return { botPausado };
}

export async function guardarEstado(reporte: ReporteEstado): Promise<void> {
  const mensaje = await prisma.mensajes_wpp.findUnique({
    where: { wamid: reporte.wamid },
    select: { id: true, estado: true },
  });
  if (!mensaje || !avanzaEstado(mensaje.estado, reporte.estado)) return;
  await prisma.mensajes_wpp.update({
    where: { id: mensaje.id },
    data: { estado: reporte.estado, error: reporte.error },
  });
}

/** Registra lo que enviaron el bot o los avisos automáticos de n8n. */
export async function guardarSalienteAutomatico(datos: {
  telefono: string;
  wamid: string | null;
  mensaje: unknown;
  origen: "bot" | "automatico";
}): Promise<void> {
  const chat = await asegurarChat(datos.telefono, null);
  const { tipo, texto } = textoDeSaliente(datos.mensaje);
  try {
    await prisma.mensajes_wpp.create({
      data: {
        chat_id: chat.id,
        wamid: datos.wamid,
        direccion: "saliente",
        origen: datos.origen,
        tipo: tipo.slice(0, 30),
        texto,
        estado: "enviado",
      },
    });
  } catch (error) {
    if (esDuplicado(error)) return;
    throw error;
  }
  await prisma.chats_wpp.update({
    where: { id: chat.id },
    data: { ultimo_mensaje_at: new Date(), ultimo_texto: resumen(texto) },
  });
}
