"use client";

import { FormEvent, KeyboardEvent, useEffect, useRef, useState } from "react";
import Link from "next/link";
import Alert from "@/components/ui/Alert";
import Button from "@/components/ui/Button";
import IconButton from "@/components/ui/IconButton";
import Spinner from "@/components/ui/Spinner";
import { textareaClass } from "@/components/ui/clases";
import { AlertCircle, ArrowLeft, Bot, Check, CheckCheck, Clock, Send, UserRound } from "@/components/ui/icons";
import { NOMBRE_MOTIVO } from "@/lib/chats";
import { cn } from "@/lib/cn";
import { formatearFechaHora } from "@/lib/fechas";
import { formatearCelularCO, formatearPrecio } from "@/lib/formato";
import { ESTADOS, type EstadoPedido } from "@/lib/pedidos";
import type { DetalleChat, MensajeChat } from "./tipos";

const QUIEN: Record<MensajeChat["origen"], string> = {
  cliente: "",
  bot: "Bot",
  equipo: "Equipo",
  automatico: "Aviso automático",
};

function EstadoEnvio({ estado }: { estado: string | null }) {
  const datos = {
    enviando: { Icono: Clock, texto: "Enviando", clase: "text-ink-600" },
    enviado: { Icono: Check, texto: "Enviado", clase: "text-ink-600" },
    entregado: { Icono: CheckCheck, texto: "Entregado", clase: "text-ink-600" },
    leido: { Icono: CheckCheck, texto: "Leído", clase: "text-info" },
    fallido: { Icono: AlertCircle, texto: "No llegó", clase: "font-semibold text-danger" },
  }[estado ?? ""];
  if (!datos) return null;
  return (
    <span className={cn("inline-flex items-center gap-1", datos.clase)}>
      <datos.Icono aria-hidden="true" className="h-3.5 w-3.5" />
      {datos.texto}
    </span>
  );
}

function Burbuja({ m }: { m: MensajeChat }) {
  const mio = m.direccion === "saliente";
  return (
    <li className={cn("flex", mio ? "justify-end" : "justify-start")}>
      <div
        className={cn(
          "max-w-[85%] rounded-card border px-3 py-2 shadow-sm sm:max-w-[70%]",
          !mio && "border-ink-200 bg-white",
          mio && m.origen === "equipo" && "border-brand-100 bg-brand-50",
          mio && m.origen !== "equipo" && "border-ink-200 bg-ink-100",
          m.estado === "fallido" && "border-danger/50"
        )}
      >
        {mio && <p className="mb-0.5 text-xs font-semibold text-ink-600">{m.autor ?? QUIEN[m.origen]}</p>}
        <p className="whitespace-pre-wrap break-words text-sm text-ink-900">{m.texto}</p>
        <p className="mt-1 flex flex-wrap items-center justify-end gap-x-2 text-[11px] text-ink-600">
          <span>{formatearFechaHora(m.created_at)}</span>
          {mio && <EstadoEnvio estado={m.estado} />}
        </p>
        {m.error && <p className="mt-1 text-xs text-danger">{m.error}</p>}
      </div>
    </li>
  );
}

interface Props {
  detalle: DetalleChat;
  onVolver: () => void;
  onAccion: (accion: "tomar" | "devolver") => Promise<void>;
  onEnviar: (texto: string) => Promise<string | null>;
}

export default function Conversacion({ detalle, onVolver, onAccion, onEnviar }: Props) {
  const { chat, cliente, pedidos, mensajes } = detalle;
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [cambiando, setCambiando] = useState(false);
  const [error, setError] = useState("");
  const fondo = useRef<HTMLDivElement>(null);
  const ultimoId = mensajes[mensajes.length - 1]?.id;

  // Baja al final solo cuando llega un mensaje nuevo, no en cada actualización
  useEffect(() => {
    if (fondo.current) fondo.current.scrollTop = fondo.current.scrollHeight;
  }, [ultimoId]);

  async function enviar(e?: FormEvent) {
    e?.preventDefault();
    const limpio = texto.trim();
    if (!limpio || enviando) return;
    setError("");
    setEnviando(true);
    const fallo = await onEnviar(limpio);
    setEnviando(false);
    // Si no salió, el texto se queda para poder reintentar
    if (fallo) setError(fallo);
    else setTexto("");
  }

  function alPresionar(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void enviar();
    }
  }

  async function cambiar(accion: "tomar" | "devolver") {
    setCambiando(true);
    await onAccion(accion);
    setCambiando(false);
  }

  const quienAtiende = !chat.en_atencion
    ? "El bot está respondiendo"
    : chat.atendido_por
      ? `Atiende ${chat.atendido_por} · bot en pausa`
      : `${NOMBRE_MOTIVO[chat.motivo_atencion ?? ""] ?? "Esperando respuesta"} · bot en pausa`;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="border-b border-ink-200 bg-white px-3 py-2.5 sm:px-4">
        <div className="flex flex-wrap items-center gap-2">
          <IconButton aria-label="Volver a las conversaciones" onClick={onVolver} className="lg:hidden">
            <ArrowLeft aria-hidden="true" className="h-5 w-5" />
          </IconButton>
          <div className="min-w-0 flex-1">
            <h2 className="truncate font-display text-lg font-semibold text-ink-900">{chat.nombre}</h2>
            <p className="truncate text-xs text-ink-600">
              {formatearCelularCO(chat.telefono)}
              {cliente?.ruta ? ` · Ruta ${cliente.ruta}` : ""}
              {!cliente ? " · No está registrado como cliente" : ""}
            </p>
          </div>
          <Button
            variant={chat.en_atencion ? "secondary" : "primary"}
            size="sm"
            loading={cambiando}
            onClick={() => cambiar(chat.en_atencion ? "devolver" : "tomar")}
            leftIcon={
              chat.en_atencion ? (
                <Bot aria-hidden="true" className="h-4 w-4" />
              ) : (
                <UserRound aria-hidden="true" className="h-4 w-4" />
              )
            }
          >
            {chat.en_atencion ? "Devolver al bot" : "Tomar chat"}
          </Button>
        </div>
        <p className={cn("mt-1 text-xs", chat.en_atencion ? "font-semibold text-brand-700" : "text-ink-600")}>
          {quienAtiende}
        </p>
        {cliente && (
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
            <Link href={`/clientes/${cliente.id}`} className="font-semibold text-brand underline-offset-2 hover:underline">
              Ver cliente
            </Link>
            {pedidos.map((p) => (
              <Link
                key={p.id}
                href={`/pedidos/${p.id}`}
                className="rounded-full border border-ink-200 bg-ink-50 px-2.5 py-1 text-ink-800 hover:bg-ink-100"
              >
                {new Date(p.fecha_pedido).toLocaleDateString("es-CO", { timeZone: "UTC", day: "numeric", month: "short" })}
                {" · "}
                {formatearPrecio(p.total)}
                {" · "}
                {ESTADOS[p.estado as EstadoPedido]?.label ?? p.estado}
              </Link>
            ))}
          </div>
        )}
      </div>

      <div ref={fondo} className="min-h-0 flex-1 overflow-y-auto bg-paper px-3 py-4 sm:px-4">
        {mensajes.length === 0 ? (
          <p className="py-10 text-center text-sm text-ink-600">Todavía no hay mensajes.</p>
        ) : (
          <ul className="space-y-2" aria-label="Mensajes" aria-live="polite">
            {mensajes.map((m) => (
              <Burbuja key={m.id} m={m} />
            ))}
          </ul>
        )}
      </div>

      <div className="border-t border-ink-200 bg-white p-3">
        {error && (
          <Alert tone="error" className="mb-2">
            {error}
          </Alert>
        )}
        {chat.puede_responder ? (
          <form onSubmit={enviar} className="flex items-end gap-2">
            <label htmlFor="respuesta-chat" className="sr-only">
              Escribe tu respuesta
            </label>
            <textarea
              id="respuesta-chat"
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              onKeyDown={alPresionar}
              rows={2}
              maxLength={4000}
              placeholder="Escribe tu respuesta…"
              className={textareaClass({ className: "!min-h-[52px] flex-1 resize-none" })}
            />
            <button
              type="submit"
              disabled={enviando || !texto.trim()}
              aria-label="Enviar"
              className="flex h-[52px] w-[52px] flex-shrink-0 items-center justify-center rounded-control bg-brand text-white hover:bg-brand-700 disabled:opacity-50"
            >
              {enviando ? <Spinner size="sm" /> : <Send aria-hidden="true" className="h-5 w-5" />}
            </button>
          </form>
        ) : (
          <p className="rounded-control bg-warn-soft px-3 py-2.5 text-sm text-warn-soft-text">
            {chat.ultimo_entrante_at
              ? "Pasaron más de 24 horas desde su último mensaje. WhatsApp no permite escribirle hasta que vuelva a escribir."
              : "Este número todavía no te ha escrito. WhatsApp solo permite responder durante las 24 horas siguientes a su mensaje."}
          </p>
        )}
      </div>
    </div>
  );
}
