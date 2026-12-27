import Link from "next/link";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import type { Prisma } from "@prisma/client";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { ACCIONES, ENTIDADES, type Accion, type Entidad } from "@/lib/historial";
import PageHeader from "@/components/ui/PageHeader";
import EmptyState from "@/components/ui/EmptyState";
import Badge from "@/components/ui/Badge";
import Button from "@/components/ui/Button";
import { Input, Select } from "@/components/ui/campos";
import { History } from "@/components/ui/icons";

export const dynamic = "force-dynamic";
export const metadata = { title: "Historial de cambios" };

const POR_PAGINA = 50;

type Campo = { etiqueta: string; antes: string | null; despues: string | null };
type Detalle = { campos?: Campo[]; resumen?: string; cambios?: { cliente: string; producto: string; antes: number | null; despues: number }[]; omitidos?: number; motivo?: string; medio?: string; forma_pago?: string } | null;

function fechaHora(d: Date): string {
  return d.toLocaleString("es-CO", { timeZone: "America/Bogota", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

export default async function HistorialPage(props: { searchParams: Promise<{ entidad?: string; q?: string; pagina?: string }> }) {
  const session = await getServerSession(authOptions);
  if (session?.user?.rol !== "admin") redirect("/");

  const sp = await props.searchParams;
  const entidad = sp.entidad && sp.entidad in ENTIDADES ? sp.entidad : "";
  const q = (sp.q ?? "").trim().slice(0, 80);
  const pagina = Math.max(1, Number.parseInt(sp.pagina ?? "1", 10) || 1);

  const where: Prisma.historial_cambiosWhereInput = {
    ...(entidad ? { entidad } : {}),
    ...(q ? { OR: [{ titulo: { contains: q, mode: "insensitive" } }, { usuario_nombre: { contains: q, mode: "insensitive" } }] } : {}),
  };
  const [registros, total] = await Promise.all([
    prisma.historial_cambios.findMany({ where, orderBy: { created_at: "desc" }, skip: (pagina - 1) * POR_PAGINA, take: POR_PAGINA }),
    prisma.historial_cambios.count({ where }),
  ]);
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const enlace = (p: number) => `/historial?${new URLSearchParams({ ...(entidad ? { entidad } : {}), ...(q ? { q } : {}), pagina: String(p) })}`;

  return (
    <div>
      <PageHeader
        title="Historial de cambios"
        subtitle="Quién cambió qué: precios, productos, clientes, pedidos, abonos, usuarios y rutas. Los clientes, productos y rutas que se archivan se pueden reactivar desde su pantalla."
        count={`${total} ${total === 1 ? "registro" : "registros"}`}
      />

      <form className="mb-5 flex flex-wrap items-end gap-3" action="/historial">
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-ink-800">Qué</span>
          <Select name="entidad" defaultValue={entidad} className="min-w-[200px]">
            <option value="">Todo</option>
            {Object.entries(ENTIDADES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-ink-800">Buscar por nombre o persona</span>
          <Input name="q" defaultValue={q} placeholder="Ej.: Abelardos, Ana" className="min-w-[240px]" />
        </label>
        <Button type="submit">Filtrar</Button>
        {(entidad || q) && <Button href="/historial" variant="secondary">Quitar filtros</Button>}
      </form>

      {registros.length === 0 ? (
        <EmptyState icon={<History aria-hidden="true" className="h-6 w-6" />} title="Todavía no hay cambios registrados" description="Desde ahora, cada cambio importante queda aquí con quién lo hizo y cuándo." />
      ) : (
        <ul className="divide-y divide-ink-100 rounded-card border border-ink-200 bg-white shadow-card">
          {registros.map((r) => {
            const d = r.detalle as Detalle;
            return (
              <li key={r.id} className="p-4">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <Badge>{ENTIDADES[r.entidad as Entidad] ?? r.entidad}</Badge>
                  <span className="font-semibold text-ink-900">{ACCIONES[r.accion as Accion] ?? r.accion}</span>
                  <span className="text-ink-800">{r.titulo}</span>
                </div>
                <p className="mt-0.5 text-xs text-ink-600">{r.usuario_nombre || "Sistema"} · {fechaHora(r.created_at)}</p>
                {d?.campos && d.campos.length > 0 && (
                  <ul className="mt-2 space-y-0.5 text-sm text-ink-800">
                    {d.campos.map((c, i) => (
                      <li key={i}>
                        <span className="text-ink-600">{c.etiqueta}:</span> {c.antes ?? "—"} <span aria-hidden="true">→</span><span className="sr-only">cambió a</span> <strong className="font-semibold">{c.despues ?? "—"}</strong>
                      </li>
                    ))}
                  </ul>
                )}
                {(d?.motivo || d?.forma_pago) && <p className="mt-1 text-sm text-ink-700">{[d.forma_pago && `Pago: ${d.forma_pago}`, d.motivo && `Motivo: ${d.motivo}`].filter(Boolean).join(" · ")}</p>}
                {d?.resumen && !d.campos && <p className="mt-1 text-sm text-ink-700">{d.resumen}</p>}
                {d?.cambios && (
                  <details className="mt-2 text-sm">
                    <summary className="cursor-pointer font-medium text-brand">{d.resumen} · ver precios</summary>
                    <ul className="mt-1 space-y-0.5 text-ink-800">
                      {d.cambios.map((c, i) => <li key={i}>{c.cliente} · {c.producto}: {c.antes ?? "—"} → <strong>{c.despues}</strong></li>)}
                      {!!d.omitidos && <li className="text-ink-600">y {d.omitidos} más</li>}
                    </ul>
                  </details>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {paginas > 1 && (
        <nav className="mt-4 flex items-center justify-between text-sm" aria-label="Paginación">
          {pagina > 1 ? <Link href={enlace(pagina - 1)} className="font-medium text-brand hover:underline">← Más recientes</Link> : <span />}
          <span className="text-ink-600">Página {pagina} de {paginas}</span>
          {pagina < paginas ? <Link href={enlace(pagina + 1)} className="font-medium text-brand hover:underline">Más antiguos →</Link> : <span />}
        </nav>
      )}
    </div>
  );
}
