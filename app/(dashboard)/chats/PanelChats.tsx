"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Alert from "@/components/ui/Alert";
import EmptyState from "@/components/ui/EmptyState";
import Spinner from "@/components/ui/Spinner";
import { MessageCircle, Search } from "@/components/ui/icons";
import { inputClass } from "@/components/ui/clases";
import { cn } from "@/lib/cn";
import { formatearFecha, formatearFechaHora } from "@/lib/fechas";
import Conversacion from "./Conversacion";
import type { ChatResumen, DetalleChat } from "./tipos";

// No hay conexión en vivo: se consulta cada pocos segundos mientras la pestaña esté visible
const CADA_LISTA_MS = 6_000;
const CADA_CHAT_MS = 4_000;

const FILTROS = [
  // Los avisos automáticos crean conversaciones sin respuesta: se dejan en "Todos"
  { clave: "conversaciones", nombre: "Conversaciones", pasa: (c: ChatResumen) => c.ha_escrito },
  { clave: "esperando", nombre: "Por responder", pasa: (c: ChatResumen) => c.sin_responder },
  { clave: "sin_leer", nombre: "Sin leer", pasa: (c: ChatResumen) => c.no_leidos > 0 },
  { clave: "todos", nombre: "Todos", pasa: () => true },
] as const;

function cuando(fecha: string): string {
  const completa = formatearFechaHora(fecha);
  return formatearFecha(fecha) === formatearFecha(new Date()) ? completa.split(", ")[1] ?? completa : formatearFecha(fecha);
}

function useRefresco(tarea: () => void, cada: number) {
  useEffect(() => {
    tarea();
    const reloj = setInterval(() => document.visibilityState === "visible" && tarea(), cada);
    const alVolver = () => document.visibilityState === "visible" && tarea();
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      clearInterval(reloj);
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [tarea, cada]);
}

export default function PanelChats() {
  const router = useRouter();
  const [chats, setChats] = useState<ChatResumen[] | null>(null);
  const [detalle, setDetalle] = useState<DetalleChat | null>(null);
  const [abierto, setAbierto] = useState<string | null>(null);
  const [filtro, setFiltro] = useState<(typeof FILTROS)[number]["clave"]>("conversaciones");
  const [busqueda, setBusqueda] = useState("");
  const [error, setError] = useState("");
  const abiertoRef = useRef<string | null>(null);
  abiertoRef.current = abierto;

  const cargarLista = useCallback(async () => {
    try {
      const data = await (await fetch("/api/chats", { cache: "no-store" })).json();
      if (!data.success) throw new Error(data.error);
      setChats(data.data);
      setError("");
    } catch {
      setError("No se pudieron actualizar las conversaciones. Revisa tu conexión.");
    }
  }, []);

  const pedirAccion = useCallback(async (id: string, accion: "leido" | "tomar" | "devolver") => {
    const res = await fetch(`/api/chats/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ accion }),
    });
    return res.json();
  }, []);

  const cargarChat = useCallback(async () => {
    if (!abierto) return;
    try {
      const data = await (await fetch(`/api/chats/${abierto}`, { cache: "no-store" })).json();
      // Si ya se abrió otro chat, esta respuesta llegó tarde
      if (!data.success || abiertoRef.current !== abierto) return;
      setDetalle(data.data);
      if (data.data.chat.no_leidos > 0 && document.visibilityState === "visible") {
        await pedirAccion(abierto, "leido");
        void cargarLista();
        router.refresh(); // actualiza el contador del menú
      }
    } catch {
      // La lista ya avisa si no hay conexión
    }
  }, [abierto, cargarLista, pedirAccion, router]);

  useRefresco(cargarLista, CADA_LISTA_MS);
  useRefresco(cargarChat, CADA_CHAT_MS);

  async function accion(tipo: "tomar" | "devolver") {
    if (!abierto) return;
    try {
      const data = await pedirAccion(abierto, tipo);
      if (!data.success) setError(data.error || "No se pudo cambiar la conversación");
    } catch {
      setError("Error de conexión. Intenta de nuevo.");
    }
    await Promise.all([cargarChat(), cargarLista()]);
  }

  async function enviar(texto: string): Promise<string | null> {
    if (!abierto) return "Abre una conversación";
    try {
      const res = await fetch(`/api/chats/${abierto}/mensajes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ texto }),
      });
      const data = await res.json();
      void cargarLista();
      await cargarChat();
      return data.success ? null : data.error || "No se pudo enviar";
    } catch {
      return "Error de conexión. Revisa si el mensaje salió antes de reintentar.";
    }
  }

  const filtroActual = FILTROS.find((f) => f.clave === filtro)!;
  const termino = busqueda.trim().toLowerCase();
  const visibles = (chats ?? []).filter((c) =>
    termino ? c.nombre.toLowerCase().includes(termino) || c.telefono.includes(termino) : filtroActual.pasa(c)
  );
  const detalleVisible = detalle && detalle.chat.id === abierto ? detalle : null;

  return (
    <div className="flex h-[calc(100dvh-104px)] min-h-[420px] flex-col lg:h-[calc(100dvh-72px)]">
      <div className={cn("mb-3", abierto && "hidden lg:block")}>
        <h1 className="font-display text-2xl font-semibold text-ink-900 lg:text-3xl">Chats</h1>
        <p className="mt-1 text-sm text-ink-600">Mensajes de WhatsApp del número de Jalil</p>
      </div>

      {error && (
        <Alert tone="error" className="mb-3">
          {error}
        </Alert>
      )}

      <div className="flex min-h-0 flex-1 overflow-hidden rounded-card border border-ink-200 bg-white shadow-card">
        <section
          aria-label="Conversaciones"
          className={cn("w-full flex-col border-ink-200 lg:flex lg:w-[340px] lg:flex-shrink-0 lg:border-r", abierto ? "hidden" : "flex")}
        >
          <div className="space-y-2 border-b border-ink-200 p-3">
            <div className="relative">
              <Search aria-hidden="true" className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-500" />
              <input
                type="search"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar nombre o teléfono"
                aria-label="Buscar conversación"
                className={inputClass({ className: "pl-9" })}
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {FILTROS.map((f) => {
                const cuantos = (chats ?? []).filter(f.pasa).length;
                return (
                  <button
                    key={f.clave}
                    type="button"
                    onClick={() => setFiltro(f.clave)}
                    aria-pressed={filtro === f.clave}
                    className={cn(
                      "h-8 rounded-full px-3 text-xs font-semibold",
                      filtro === f.clave ? "bg-brand text-white" : "border border-ink-200 text-ink-700 hover:bg-ink-50"
                    )}
                  >
                    {f.nombre} {cuantos > 0 && <span aria-hidden="true">({cuantos})</span>}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {chats === null ? (
              <div className="flex justify-center py-10">
                <Spinner />
              </div>
            ) : visibles.length === 0 ? (
              <p className="px-4 py-10 text-center text-sm text-ink-600">
                {termino
                  ? "No hay conversaciones con esa búsqueda."
                  : filtro === "conversaciones"
                    ? "Cuando un cliente escriba al WhatsApp, aparecerá aquí."
                    : "No hay conversaciones en este filtro."}
              </p>
            ) : (
              <ul className="divide-y divide-ink-100">
                {visibles.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => setAbierto(c.id)}
                      aria-current={abierto === c.id ? "true" : undefined}
                      className={cn("w-full px-4 py-3 text-left hover:bg-ink-50", abierto === c.id && "bg-brand-50")}
                    >
                      <span className="flex items-baseline justify-between gap-2">
                        <span className={cn("truncate text-sm text-ink-900", c.no_leidos > 0 ? "font-bold" : "font-semibold")}>
                          {c.nombre}
                        </span>
                        <span className="flex-shrink-0 text-xs text-ink-600">{cuando(c.ultimo_mensaje_at)}</span>
                      </span>
                      <span className="mt-0.5 flex items-center justify-between gap-2">
                        <span className="truncate text-sm text-ink-600">{c.ultimo_texto ?? "Sin mensajes"}</span>
                        {c.no_leidos > 0 && (
                          <span
                            aria-label={`${c.no_leidos} sin leer`}
                            className="flex h-5 min-w-[20px] flex-shrink-0 items-center justify-center rounded-full bg-danger px-1.5 text-xs font-bold text-white"
                          >
                            {c.no_leidos}
                          </span>
                        )}
                      </span>
                      {c.sin_responder && (
                        <span className="mt-1 inline-block rounded-full bg-warn-soft px-2 py-0.5 text-xs font-semibold text-warn-soft-text">
                          Por responder
                        </span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <section aria-label="Conversación abierta" className={cn("min-w-0 flex-1 flex-col lg:flex", abierto ? "flex" : "hidden")}>
          {detalleVisible ? (
            <Conversacion
              key={detalleVisible.chat.id}
              detalle={detalleVisible}
              onVolver={() => setAbierto(null)}
              onAccion={accion}
              onEnviar={enviar}
            />
          ) : abierto ? (
            <div className="flex flex-1 items-center justify-center">
              <Spinner />
            </div>
          ) : (
            <EmptyState
              className="flex-1"
              icon={<MessageCircle className="h-7 w-7" />}
              title="Elige una conversación"
              description="Aquí verás los mensajes y podrás responder."
            />
          )}
        </section>
      </div>
    </div>
  );
}
