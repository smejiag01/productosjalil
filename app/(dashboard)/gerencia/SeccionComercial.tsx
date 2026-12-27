import Link from "next/link";
import Card from "@/components/ui/Card";
import { Minus, TrendingDown, TrendingUp } from "@/components/ui/icons";
import { cn } from "@/lib/cn";
import { formatearPrecio } from "@/lib/formato";
import type { Variacion } from "@/lib/gerencia";
import type { Ranking } from "@/lib/gerencia-comercial";
import type { ResumenComercial } from "@/lib/gerencia-comercial-servidor";

function Cambio({ v }: { v: Variacion }) {
  if (v.sentido === "sin_dato") return <span className="text-xs text-ink-500">Sin periodo previo</span>;
  const Icono = v.sentido === "sube" ? TrendingUp : v.sentido === "baja" ? TrendingDown : Minus;
  return (
    <span className={cn("inline-flex items-center gap-1 text-xs font-medium", v.sentido === "sube" ? "text-ok" : v.sentido === "baja" ? "text-danger" : "text-ink-600")}>
      <Icono aria-hidden="true" className="h-3.5 w-3.5" />
      {v.porcentaje === null ? "—" : `${v.porcentaje > 0 ? "+" : ""}${v.porcentaje}%`} vs 30 días antes
    </span>
  );
}

function ListaRanking({ titulo, filas, vacio }: { titulo: string; filas: Ranking[]; vacio: string }) {
  return (
    <Card>
      <h3 className="mb-3 font-display text-base font-semibold text-ink-900">{titulo}</h3>
      {filas.length === 0 ? (
        <p className="text-sm text-ink-600">{vacio}</p>
      ) : (
        <ol className="space-y-2.5">
          {filas.map((f, i) => (
            <li key={f.id}>
              <div className="flex items-baseline justify-between gap-2 text-sm">
                <span className="min-w-0 truncate text-ink-900">
                  <span className="mr-1.5 text-ink-500">{i + 1}.</span>
                  {f.nombre}
                </span>
                <span className="shrink-0 font-medium tabular-nums text-ink-900">
                  {formatearPrecio(f.monto)} <span className="text-xs font-normal text-ink-600">{f.participacion}%</span>
                </span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-ink-200">
                <div className="h-full rounded-full bg-brand" style={{ width: `${f.participacion}%` }} />
              </div>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}

export default function SeccionComercial({ r }: { r: ResumenComercial }) {
  const maximo = Math.max(1, ...r.serie.map((d) => d.total));
  const etiqueta = (f: string) => `${f.slice(8)}/${f.slice(5, 7)}`;

  return (
    <section className="mt-10" aria-labelledby="titulo-comercial">
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <h2 id="titulo-comercial" className="font-display text-lg font-semibold text-ink-900">Comercial · últimos 30 días</h2>
        <span className="text-sm text-ink-600">{etiqueta(r.desde)} al {etiqueta(r.hasta)}</span>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card>
          <p className="text-sm text-ink-600">Ventas</p>
          <p className="font-display text-2xl font-semibold text-ink-900">{formatearPrecio(r.actual.ventas)}</p>
          <Cambio v={r.comparacion.ventas} />
        </Card>
        <Card>
          <p className="text-sm text-ink-600">Pedidos</p>
          <p className="font-display text-2xl font-semibold text-ink-900">{r.actual.pedidos}</p>
          <Cambio v={r.comparacion.pedidos} />
        </Card>
        <Card>
          <p className="text-sm text-ink-600">Clientes que compraron</p>
          <p className="font-display text-2xl font-semibold text-ink-900">{r.actual.clientes}</p>
          <Cambio v={r.comparacion.clientes} />
        </Card>
        <Card>
          <p className="text-sm text-ink-600">Ticket promedio</p>
          <p className="font-display text-2xl font-semibold text-ink-900">{formatearPrecio(r.actual.ticket)}</p>
          <span className="text-xs text-ink-500">Antes: {formatearPrecio(r.anterior.ticket)}</span>
        </Card>
      </div>

      <Card className="mt-3">
        <h3 className="mb-3 font-display text-base font-semibold text-ink-900">Ventas por día</h3>
        <div className="flex h-32 items-end gap-[3px]" role="img" aria-label={`Ventas por día, de ${etiqueta(r.desde)} a ${etiqueta(r.hasta)}`}>
          {r.serie.map((d) => (
            <div key={d.fecha} title={`${etiqueta(d.fecha)}: ${formatearPrecio(d.total)} (${d.pedidos} pedidos)`} className="flex h-full flex-1 items-end">
              <div className={cn("w-full rounded-t-sm", d.total > 0 ? "bg-brand" : "bg-ink-200")} style={{ height: d.total > 0 ? `${Math.max(4, (d.total / maximo) * 100)}%` : "2px" }} />
            </div>
          ))}
        </div>
        <div className="mt-1 flex justify-between text-xs text-ink-500">
          <span>{etiqueta(r.desde)}</span>
          <span>{etiqueta(r.hasta)}</span>
        </div>
      </Card>

      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        <ListaRanking titulo="Mejores clientes" filas={r.topClientes} vacio="Aún no hay ventas en el periodo." />
        <ListaRanking titulo="Productos que más venden" filas={r.topProductos} vacio="Aún no hay ventas en el periodo." />
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        <Card>
          <h3 className="mb-1 font-display text-base font-semibold text-ink-900">Dejaron de pedir</h3>
          <p className="mb-3 text-sm text-ink-600">Clientes activos sin pedidos hace más de 21 días.</p>
          {r.inactivos.length === 0 ? (
            <p className="text-sm text-ink-600">Todos los clientes han pedido en las últimas tres semanas.</p>
          ) : (
            <ul className="divide-y divide-ink-200">
              {r.inactivos.map((c) => (
                <li key={c.id} className="flex items-baseline justify-between gap-2 py-2 text-sm">
                  <Link href={`/clientes/${c.id}`} className="min-w-0 truncate text-ink-900 hover:underline">{c.nombre}</Link>
                  <span className="shrink-0 text-ink-600">hace {c.dias} días</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <h3 className="mb-1 font-display text-base font-semibold text-ink-900">Cartera</h3>
          <p className="font-display text-2xl font-semibold text-ink-900">{formatearPrecio(r.cartera.saldo)}</p>
          <p className="text-sm text-ink-600">
            {r.cartera.clientes === 0 ? "Nadie debe nada por ahora." : `${r.cartera.clientes} ${r.cartera.clientes === 1 ? "cliente debe" : "clientes deben"}; ${formatearPrecio(r.cartera.vencido)} lleva más de 60 días.`}
          </p>
          <Link href="/cartera" className="mt-3 inline-block text-sm font-medium text-brand hover:underline">Ver cartera</Link>
        </Card>
      </div>
    </section>
  );
}
