"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import Alert from "@/components/ui/Alert";
import Card from "@/components/ui/Card";
import PageHeader from "@/components/ui/PageHeader";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Gauge,
  Minus,
  PhoneCall,
  RefreshCw,
  Route,
  ShoppingBag,
  Store,
  Truck,
  TrendingDown,
  TrendingUp,
  Users,
  MessageCircle,
  MessageSquareWarning,
  Package,
  type LucideIcon,
} from "@/components/ui/icons";
import { buttonClass } from "@/components/ui/clases";
import { cn } from "@/lib/cn";
import { addDias } from "@/lib/analiticas/periodos";
import { horaColombia, type EstadoRuta, type TonoAlerta, type Variacion } from "@/lib/gerencia";
import type { ResumenGerencia } from "@/lib/gerencia-servidor";
import { formatearPrecio } from "@/lib/formato";
import { ESTADOS } from "@/lib/pedidos";
import { capitalizar, etiquetaDia, textoFechaLarga } from "@/lib/repartidor-fechas";

const CADA_MS = 60_000;

const hora = horaColombia;

const ICONO_ALERTA: Record<string, LucideIcon> = {
  atrasados: Clock,
  devoluciones: AlertTriangle,
  chats: MessageCircle,
  por_confirmar: ShoppingBag,
  por_despachar: Truck,
  sin_repartidor: Route,
  stock: Package,
  pqrs: MessageSquareWarning,
  por_contactar: PhoneCall,
  sin_ruta: Users,
};

const TONO_ALERTA: Record<TonoAlerta, { caja: string; numero: string }> = {
  danger: { caja: "border-danger/30 bg-danger-soft hover:bg-danger-soft/70", numero: "bg-danger text-white" },
  warn: { caja: "border-warn/60 bg-warn-soft hover:bg-warn-soft/70", numero: "bg-estado-pendiente text-ink-900" },
  info: { caja: "border-info/30 bg-info-soft hover:bg-info-soft/70", numero: "bg-info text-white" },
};

const ETIQUETA_RUTA: Record<EstadoRuta, { texto: string; clase: string }> = {
  en_reparto: { texto: "En reparto", clase: "bg-estado-en-reparto text-white" },
  sin_despachar: { texto: "Sin despachar", clase: "bg-estado-pendiente text-ink-900" },
  por_confirmar: { texto: "Por confirmar", clase: "bg-ink-200 text-ink-900" },
  completada: { texto: "Completada", clase: "bg-ok text-white" },
  sin_pedidos: { texto: "Sin pedidos", clase: "bg-ink-100 text-ink-700" },
};

function Delta({ v, comparado }: { v: Variacion; comparado: string }) {
  if (v.porcentaje === null)
    return <span className="text-xs text-ink-600">{v.sentido === "igual" ? "Sin movimiento" : `Sin dato ${comparado}`}</span>;
  const Icono = v.sentido === "sube" ? TrendingUp : v.sentido === "baja" ? TrendingDown : Minus;
  return (
    <span className="inline-flex items-center gap-1 text-xs text-ink-600">
      <span
        className={cn(
          "inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 font-semibold",
          v.sentido === "sube" && "bg-ok-soft text-ok",
          v.sentido === "baja" && "bg-danger-soft text-danger",
          v.sentido === "igual" && "bg-ink-100 text-ink-700"
        )}
      >
        <Icono aria-hidden="true" className="h-3.5 w-3.5" />
        {v.porcentaje > 0 ? "+" : ""}
        {v.porcentaje}%
      </span>
      {comparado}
    </span>
  );
}

function Barra({ porcentaje, tono = "ok" }: { porcentaje: number; tono?: "ok" | "brand" }) {
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={porcentaje}
      className="h-2.5 w-full overflow-hidden rounded-full bg-ink-200"
    >
      <div className={cn("h-full rounded-full transition-[width] duration-300", tono === "ok" ? "bg-ok" : "bg-brand")} style={{ width: `${porcentaje}%` }} />
    </div>
  );
}

function Kpi({ etiqueta, valor, pie, children }: { etiqueta: string; valor: ReactNode; pie?: ReactNode; children?: ReactNode }) {
  return (
    <Card className="flex flex-col">
      <p className="text-sm font-medium text-ink-700">{etiqueta}</p>
      <p className="mt-1.5 font-display text-3xl font-semibold tabular-nums text-ink-900">{valor}</p>
      {children}
      {pie && <div className="mt-2">{pie}</div>}
    </Card>
  );
}

function Seccion({ titulo, detalle, children, className }: { titulo: string; detalle?: string; children: ReactNode; className?: string }) {
  return (
    <section className={className}>
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <h2 className="font-display text-lg font-semibold text-ink-900">{titulo}</h2>
        {detalle && <span className="text-sm text-ink-600">{detalle}</span>}
      </div>
      {children}
    </section>
  );
}

export default function PanelGerencia({ inicial }: { inicial: ResumenGerencia }) {
  const [datos, setDatos] = useState(inicial);
  const [fecha, setFecha] = useState(inicial.fecha);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");
  const [ahora, setAhora] = useState(() => Date.now());
  const fechaRef = useRef(fecha);
  fechaRef.current = fecha;

  const cargar = useCallback(async (f: string) => {
    setCargando(true);
    try {
      const res = await (await fetch(`/api/gerencia?fecha=${f}`, { cache: "no-store" })).json();
      if (!res.success) throw new Error(res.error);
      // Si mientras tanto cambiaron de día, esta respuesta llegó tarde
      if (fechaRef.current === f) {
        setDatos(res.data);
        setError("");
      }
    } catch {
      setError("No se pudo actualizar. Se muestran los últimos datos que llegaron.");
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    const refresco = setInterval(() => document.visibilityState === "visible" && void cargar(fechaRef.current), CADA_MS);
    const reloj = setInterval(() => setAhora(Date.now()), 10_000);
    const alVolver = () => {
      if (document.visibilityState === "visible") {
        setAhora(Date.now());
        void cargar(fechaRef.current);
      }
    };
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      clearInterval(refresco);
      clearInterval(reloj);
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [cargar]);

  function irA(f: string) {
    setFecha(f);
    fechaRef.current = f;
    window.history.replaceState(null, "", f === datos.hoy ? "/gerencia" : `/gerencia?fecha=${f}`);
    void cargar(f);
  }

  const seg = Math.max(0, Math.round((ahora - new Date(datos.generadoAt).getTime()) / 1000));
  const hace = seg < 60 ? `hace ${seg < 10 ? "unos segundos" : seg + " s"}` : `hace ${Math.round(seg / 60)} min`;
  const { kpis } = datos;
  const totalEmbudo = datos.embudo.filter((e) => e.estado !== "cancelado").reduce((s, e) => s + e.cantidad, 0);
  const comparacion = "vs. el mismo día de la semana pasada";
  const relativo = etiquetaDia(datos.fecha, datos.hoy);
  const diaTexto = ["Hoy", "Mañana", "Ayer"].includes(relativo)
    ? `${relativo}, ${textoFechaLarga(datos.fecha, datos.hoy)}`
    : capitalizar(textoFechaLarga(datos.fecha, datos.hoy));

  return (
    <div>
      <PageHeader
        title="Gerencia"
        subtitle={`Centro de operaciones · ${diaTexto}`}
        actions={
          <>
            <div className="flex items-center rounded-control border border-ink-300 bg-white">
              <button type="button" onClick={() => irA(addDias(fecha, -1))} aria-label="Día anterior" className="flex h-11 w-10 items-center justify-center text-ink-700 hover:bg-ink-50">
                <ChevronLeft aria-hidden="true" className="h-5 w-5" />
              </button>
              <input
                type="date"
                aria-label="Fecha de entrega"
                value={fecha}
                onChange={(e) => e.target.value && irA(e.target.value)}
                className="h-11 border-x border-ink-200 bg-white px-2 text-sm text-ink-900 outline-none focus:bg-ink-50"
              />
              <button type="button" onClick={() => irA(addDias(fecha, 1))} aria-label="Día siguiente" className="flex h-11 w-10 items-center justify-center text-ink-700 hover:bg-ink-50">
                <ChevronRight aria-hidden="true" className="h-5 w-5" />
              </button>
            </div>
            <button type="button" onClick={() => irA(datos.hoy)} disabled={fecha === datos.hoy} className={buttonClass({ variant: "secondary" })}>
              Hoy
            </button>
            <button type="button" onClick={() => void cargar(fecha)} disabled={cargando} className={buttonClass({ variant: "secondary" })} aria-label="Actualizar ahora">
              <RefreshCw aria-hidden="true" className={cn("h-4 w-4", cargando && "animate-spin")} />
              <span className="hidden sm:inline">Actualizar</span>
            </button>
          </>
        }
      />

      <p className="-mt-3 mb-5 flex items-center gap-2 text-xs text-ink-600" aria-live="polite">
        <span className="relative flex h-2 w-2" aria-hidden="true">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-ok opacity-60" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-ok" />
        </span>
        En vivo · actualizado {hace} · se refresca solo cada minuto · fecha de entrega de los pedidos
      </p>

      {error && (
        <Alert tone="error" className="mb-4">
          {error}
        </Alert>
      )}

      {/* Indicadores */}
      <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Kpi etiqueta="Ventas del día" valor={formatearPrecio(kpis.ventas)} pie={<Delta v={kpis.variacionVentas} comparado={comparacion} />} />
        <Kpi etiqueta="Pedidos" valor={kpis.pedidos} pie={<Delta v={kpis.variacionPedidos} comparado={comparacion} />} />
        <Kpi etiqueta="Ticket promedio" valor={formatearPrecio(kpis.ticket)} pie={<span className="text-xs text-ink-600">Valor medio por pedido</span>} />
        <Kpi
          etiqueta="Entregado"
          valor={`${kpis.pctEntregado}%`}
          pie={
            <span className="text-xs text-ink-600">
              {kpis.entregados} de {kpis.pedidos} pedidos{kpis.devueltos > 0 ? ` · ${kpis.devueltos} devuelto${kpis.devueltos === 1 ? "" : "s"}` : ""}
            </span>
          }
        >
          <div className="mt-2">
            <Barra porcentaje={kpis.pctEntregado} />
          </div>
        </Kpi>
        <Kpi etiqueta="Cobro de lo entregado" valor={formatearPrecio(kpis.cobro.contado + kpis.cobro.transferencia)} pie={<span className="text-xs text-ink-600">Contado y transferencia</span>}>
          <dl className="mt-2 space-y-0.5 text-xs">
            {(
              [
                ["Contado", kpis.cobro.contado],
                ["Transferencia", kpis.cobro.transferencia],
                ["A crédito", kpis.cobro.credito],
              ] as const
            ).map(([n, v]) => (
              <div key={n} className="flex justify-between gap-2">
                <dt className="text-ink-600">{n}</dt>
                <dd className="font-semibold tabular-nums text-ink-900">{formatearPrecio(v)}</dd>
              </div>
            ))}
            {kpis.cobro.sinRegistrar > 0 && (
              <div className="flex justify-between gap-2 text-warn-soft-text">
                <dt>Sin registrar ({kpis.cobro.sinRegistrar})</dt>
                <dd className="font-semibold tabular-nums">{formatearPrecio(kpis.cobro.montoSinRegistrar)}</dd>
              </div>
            )}
          </dl>
        </Kpi>
      </div>

      <div className="mb-6 grid gap-6 lg:grid-cols-3">
        {/* Estado de los pedidos */}
        <Seccion titulo="Estado de los pedidos" detalle={`${totalEmbudo} en total`}>
          <Card>
            {totalEmbudo === 0 && datos.embudo.every((e) => e.cantidad === 0) ? (
              <p className="py-6 text-center text-sm text-ink-600">No hay pedidos para esta fecha.</p>
            ) : (
              <ul className="space-y-3">
                {datos.embudo.map((e) => (
                  <li key={e.estado}>
                    <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
                      <span className="font-medium text-ink-900">{e.etiqueta}</span>
                      <span className="tabular-nums text-ink-700">
                        <strong className="text-ink-900">{e.cantidad}</strong>
                        {e.monto > 0 && <span className="ml-2 text-xs">{formatearPrecio(e.monto)}</span>}
                      </span>
                    </div>
                    <div className="h-2.5 overflow-hidden rounded-full bg-ink-100">
                      <div
                        className={cn("h-full rounded-full", ESTADOS[e.estado].solid.split(" ")[0])}
                        style={{ width: `${Math.max(e.cantidad > 0 ? 3 : 0, totalEmbudo ? Math.round((e.cantidad / Math.max(totalEmbudo, e.cantidad)) * 100) : 0)}%` }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </Seccion>

        {/* Rutas del día */}
        <Seccion titulo="Rutas del día" detalle={`${datos.rutas.length} ${datos.rutas.length === 1 ? "ruta" : "rutas"}`} className="lg:col-span-2">
          {datos.rutas.length === 0 ? (
            <Card>
              <p className="py-6 text-center text-sm text-ink-600">Ninguna ruta sale este día ni tiene pedidos.</p>
            </Card>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {datos.rutas.map((r) => {
                const et = ETIQUETA_RUTA[r.estado];
                return (
                  <Card key={r.id} padding="sm" className="p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate font-display text-base font-semibold text-ink-900">{r.nombre}</p>
                        <p className={cn("truncate text-xs", r.repartidor ? "text-ink-600" : "font-semibold text-danger")}>
                          {r.repartidor ? `Repartidor: ${r.repartidor}` : "Sin repartidor asignado"}
                        </p>
                      </div>
                      <span className={cn("flex-shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold", et.clase)}>{et.texto}</span>
                    </div>
                    <div className="mt-3 flex items-baseline justify-between text-sm">
                      <span className="text-ink-700">
                        <strong className="text-ink-900">{r.entregados + r.devueltos}</strong> de {r.total} resueltos
                      </span>
                      <span className="font-semibold tabular-nums text-ink-900">{formatearPrecio(r.monto)}</span>
                    </div>
                    <div className="mt-1.5">
                      <Barra porcentaje={r.avance} />
                    </div>
                    <p className="mt-2 text-xs text-ink-600">
                      {r.total === 0
                        ? "Sale este día pero nadie ha pedido."
                        : [
                            r.porConfirmar ? `${r.porConfirmar} por confirmar` : "",
                            r.confirmados ? `${r.confirmados} confirmado${r.confirmados === 1 ? "" : "s"}` : "",
                            r.enReparto ? `${r.enReparto} en reparto` : "",
                            r.devueltos ? `${r.devueltos} devuelto${r.devueltos === 1 ? "" : "s"}` : "",
                            r.ultimaEntregaAt ? `última entrega ${hora(r.ultimaEntregaAt)}` : "",
                          ]
                            .filter(Boolean)
                            .join(" · ") || "Todo entregado."}
                    </p>
                  </Card>
                );
              })}
            </div>
          )}
        </Seccion>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Alertas */}
        <Seccion titulo="Requiere acción" detalle={datos.alertas.length ? `${datos.alertas.length} ${datos.alertas.length === 1 ? "tema" : "temas"}` : undefined}>
          {datos.alertas.length === 0 ? (
            <Card className="flex items-center gap-3">
              <span aria-hidden="true" className="flex h-10 w-10 items-center justify-center rounded-full bg-ok-soft text-ok">
                <CheckCircle2 className="h-5 w-5" />
              </span>
              <div>
                <p className="font-semibold text-ink-900">Todo en orden</p>
                <p className="text-sm text-ink-600">No hay nada pendiente de atender.</p>
              </div>
            </Card>
          ) : (
            <ul className="space-y-2">
              {datos.alertas.map((a) => {
                const Icono = ICONO_ALERTA[a.clave] ?? AlertTriangle;
                const t = TONO_ALERTA[a.tono];
                return (
                  <li key={a.clave}>
                    <Link href={a.href} className={cn("group flex items-center gap-3 rounded-card border p-3 transition-colors", t.caja)}>
                      <span aria-hidden="true" className={cn("flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-control text-base font-bold tabular-nums", t.numero)}>
                        {a.cantidad}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5 text-sm font-semibold text-ink-900">
                          <Icono aria-hidden="true" className="h-4 w-4 flex-shrink-0" />
                          {a.titulo}
                        </span>
                        <span className="block truncate text-xs text-ink-700">{a.detalle}</span>
                      </span>
                      <ArrowRight aria-hidden="true" className="h-4 w-4 flex-shrink-0 text-ink-600 transition-transform group-hover:translate-x-0.5" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Seccion>

        {/* Equipo en campo */}
        <Seccion titulo="Equipo en campo" className="lg:col-span-2">
          <div className="grid gap-3 md:grid-cols-2">
            <Card>
              <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-ink-900">
                <Truck aria-hidden="true" className="h-4 w-4 text-brand" /> Repartidores
              </h3>
              {datos.campo.repartidores.length === 0 ? (
                <p className="py-3 text-sm text-ink-600">No hay entregas asignadas para esta fecha.</p>
              ) : (
                <ul className="space-y-4">
                  {datos.campo.repartidores.map((r) => (
                    <li key={r.id ?? "sin"}>
                      <div className="flex items-baseline justify-between gap-2">
                        <p className={cn("truncate text-sm font-semibold", r.id ? "text-ink-900" : "text-danger")}>{r.nombre}</p>
                        <span className="flex-shrink-0 text-sm tabular-nums text-ink-700">
                          <strong className="text-ink-900">{r.entregados + r.devueltos}</strong>/{r.total}
                        </span>
                      </div>
                      <div className="my-1">
                        <Barra porcentaje={r.avance} />
                      </div>
                      <p className="truncate text-xs text-ink-600">
                        {r.rutas.join(", ")} · {r.pendientes} pendiente{r.pendientes === 1 ? "" : "s"}
                        {r.devueltos ? ` · ${r.devueltos} devuelto${r.devueltos === 1 ? "" : "s"}` : ""}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card>
              <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-ink-900">
                <Store aria-hidden="true" className="h-4 w-4 text-brand" /> Vendedores
              </h3>
              {datos.campo.vendedores.length === 0 ? (
                <p className="py-3 text-sm text-ink-600">No hay vendedores activos.</p>
              ) : (
                <ul className="divide-y divide-ink-100">
                  {datos.campo.vendedores.map((v) => (
                    <li key={v.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-ink-900">{v.nombre}</p>
                        <p className="truncate text-xs text-ink-600">
                          {v.estado === "sin_iniciar"
                            ? "No ha iniciado el día"
                            : `${v.ciudad ?? ""} · desde ${hora(v.inicioAt)}${v.finAt ? ` hasta ${hora(v.finAt)}` : ""}`}
                        </p>
                      </div>
                      <div className="flex flex-shrink-0 items-center gap-2">
                        {v.estado !== "sin_iniciar" && (
                          <span className="text-sm tabular-nums text-ink-700">
                            <strong className="text-ink-900">{v.visitas}</strong> visita{v.visitas === 1 ? "" : "s"}
                          </span>
                        )}
                        <span
                          className={cn(
                            "rounded-full px-2 py-0.5 text-xs font-semibold",
                            v.estado === "en_jornada" && "bg-ok text-white",
                            v.estado === "finalizada" && "bg-ink-200 text-ink-900",
                            v.estado === "sin_iniciar" && "bg-ink-100 text-ink-700"
                          )}
                        >
                          {v.estado === "en_jornada" ? "En la calle" : v.estado === "finalizada" ? "Finalizó" : "Sin iniciar"}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </Seccion>
      </div>

      <p className="mt-8 flex items-center gap-1.5 text-xs text-ink-600">
        <Gauge aria-hidden="true" className="h-3.5 w-3.5" />
        Las ventas no incluyen pedidos cancelados. El cobro solo cuenta pedidos entregados cuyo repartidor registró cómo pagó el cliente.
      </p>
    </div>
  );
}
