import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { formatearPrecio } from "@/lib/formato";
import { ESTADOS, type EstadoPedido } from "@/lib/pedidos";
import TablaPedidos from "./TablaPedidos";
import SelectorFecha from "./SelectorFecha";
import SelectorRango from "./SelectorRango";
import DespacharRutas from "./DespacharRutas";
import PanelInformes from "./PanelInformes";

import { Download, FileIcon, Plus, TableIcon, Users } from "@/components/ui/icons";
export const dynamic = "force-dynamic";

function fechaBogota(): Date {
  return new Date(
    new Date().toLocaleString("en-US", { timeZone: "America/Bogota" })
  );
}

function formatDateStr(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function sumarDias(fecha: Date, dias: number): Date {
  const r = new Date(fecha);
  r.setDate(r.getDate() + dias);
  return r;
}

function formatearFechaColombia(fecha: Date | string): string {
  const d = typeof fecha === "string" ? new Date(fecha + "T12:00:00Z") : fecha;
  return d.toLocaleDateString("es-CO", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "America/Bogota",
  });
}

export default async function PedidosPage(
  props: {
    searchParams: Promise<{ fecha?: string; vista?: string; pagina?: string; desde?: string; hasta?: string }>;
  }
) {
  const searchParams = await props.searchParams;
  const hoy = fechaBogota();
  const manana = sumarDias(hoy, 1);
  const vistaActual =
    searchParams.vista === "fecha"
      ? "fecha"
      : searchParams.vista === "rango"
        ? "rango"
        : searchParams.vista === "informes"
          ? "informes"
          : searchParams.vista === "todos"
            ? "todos"
            : searchParams.fecha
              ? "fecha" // llegó por el selector de fecha o el botón "Hoy" (solo ?fecha=)
              : "todos"; // vista por defecto: todos los pedidos
  const fechaSeleccionada = searchParams.fecha || formatDateStr(hoy);
  const fechaValida = (s?: string) => /^\d{4}-\d{2}-\d{2}$/.test(s ?? "");
  const desdeSeleccionada = fechaValida(searchParams.desde) ? searchParams.desde! : formatDateStr(hoy);
  const hastaSeleccionada = fechaValida(searchParams.hasta) ? searchParams.hasta! : formatDateStr(manana);
  const pagina = Math.max(1, parseInt(searchParams.pagina || "1"));
  const porPagina = 20;

  type PedidoConDetalle = Prisma.pedidosGetPayload<{
    include: { cliente: true; ruta: true; items: true };
  }>;

  let pedidos: PedidoConDetalle[];
  let totalRegistros: number;

  if (vistaActual === "informes") {
    pedidos = [];
    totalRegistros = 0;
  } else if (vistaActual === "todos") {
    [pedidos, totalRegistros] = await Promise.all([
      prisma.pedidos.findMany({
        include: { cliente: true, ruta: true, items: true },
        orderBy: { created_at: "desc" },
        skip: (pagina - 1) * porPagina,
        take: porPagina,
      }),
      prisma.pedidos.count(),
    ]);
  } else if (vistaActual === "rango") {
    pedidos = await prisma.pedidos.findMany({
      where: {
        fecha_pedido: {
          gte: new Date(desdeSeleccionada + "T00:00:00.000Z"),
          lte: new Date(hastaSeleccionada + "T00:00:00.000Z"),
        },
      },
      include: { cliente: true, ruta: true, items: true },
      orderBy: { created_at: "desc" },
    });
    totalRegistros = pedidos.length;
  } else {
    pedidos = await prisma.pedidos.findMany({
      where: { fecha_pedido: new Date(fechaSeleccionada + "T00:00:00.000Z") },
      include: { cliente: true, ruta: true, items: true },
      orderBy: { created_at: "desc" },
    });
    totalRegistros = pedidos.length;
  }

  const contadores: Record<string, number> = { todos: pedidos.length };
  for (const estado of Object.keys(ESTADOS)) {
    contadores[estado] = pedidos.filter((p) => p.estado === estado).length;
  }

  const totalGeneral = pedidos.reduce((sum, p) => sum + Number(p.total), 0);
  const totalPaginas = vistaActual === "todos" ? Math.ceil(totalRegistros / porPagina) : 1;

  const pedidosSerializados = pedidos.map((p) => ({
    id: p.id,
    clienteNombre: p.cliente.nombre,
    fueraDeHora: p.fuera_de_hora,
    clienteCodigo: p.cliente.codigo_mekano,
    rutaId: p.ruta_id,
    rutaNombre: p.ruta?.nombre ?? "Sin ruta",
    numProductos: p.items.length,
    total: formatearPrecio(Number(p.total)),
    totalNum: Number(p.total),
    estado: p.estado as EstadoPedido,
    fechaPedido: formatDateStr(p.fecha_pedido),
    fechaEntrega: p.fecha_pedido.toLocaleDateString("es-CO", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }),
    creadoEn: p.created_at.toLocaleString("es-CO", { timeZone: "America/Bogota", dateStyle: "short", timeStyle: "short" }),
  }));

  const fechaLabel =
    vistaActual === "todos"
      ? `${totalRegistros} pedidos en total`
      : vistaActual === "rango"
        ? `${totalRegistros} pedidos entre ${formatearFechaColombia(desdeSeleccionada)} y ${formatearFechaColombia(hastaSeleccionada)}`
        : formatearFechaColombia(fechaSeleccionada);

  const esManana = fechaSeleccionada === formatDateStr(manana);
  const esHoy = fechaSeleccionada === formatDateStr(hoy);

  return (
    <div>
      {/* Encabezado */}
      <div className="flex items-start justify-between mb-4 gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-semibold text-ink-900 lg:text-3xl">Pedidos</h1>
          <Link href="/pedidos/nuevo" className="mt-2 inline-flex h-11 items-center gap-2 rounded-control bg-brand px-4 text-sm font-medium text-white hover:bg-brand-700"><Plus aria-hidden="true" className="h-4 w-4" />Nuevo pedido</Link>
        </div>
        {(vistaActual === "fecha" || vistaActual === "todos") && (
          <div className="flex items-center gap-2 flex-shrink-0">
            <a
              href={`/api/pedidos/exportar-pdf?fecha=${fechaSeleccionada}`}
              className="h-11 px-3 lg:px-4 bg-white border border-ink-200 text-ink-800 rounded-control text-sm font-medium hover:bg-ink-50 transition-colors flex items-center gap-2"
              title="PDF simple para quien despacha la ruta"
            >
              <FileIcon aria-hidden="true" className="w-4 h-4" />
              <span className="hidden sm:inline">PDF (Despacho)</span>
            </a>
            <a
              href={`/api/pedidos/exportar?fecha=${fechaSeleccionada}`}
              className="h-11 px-3 lg:px-4 bg-brand text-white rounded-control text-sm font-medium hover:bg-brand-700 transition-colors flex items-center gap-2"
              title="Excel detallado (una fila por producto) para Mekano"
            >
              <Download aria-hidden="true" className="w-4 h-4" />
              <span className="hidden sm:inline">Excel Pedidos</span>
            </a>
            <a
              href={`/api/pedidos/exportar-matriz?fecha=${fechaSeleccionada}`}
              className="h-11 px-3 lg:px-4 bg-white border border-ink-200 text-ink-800 rounded-control text-sm font-medium hover:bg-ink-50 transition-colors flex items-center gap-2"
              title="Excel con una hoja por ruta: qué preparar por cliente, el valor de la factura y casillas para contado, crédito y trans"
            >
              <TableIcon aria-hidden="true" className="w-4 h-4" />
              <span className="hidden sm:inline">Consolidado diario</span>
            </a>
            <a
              href={`/api/pedidos/exportar-por-cliente?fecha=${fechaSeleccionada}`}
              className="h-11 px-3 lg:px-4 bg-white border border-ink-200 text-ink-800 rounded-control text-sm font-medium hover:bg-ink-50 transition-colors flex items-center gap-2"
              title="Excel con una fila por cliente y el detalle de lo que pidió"
            >
              <Users aria-hidden="true" className="w-4 h-4" />
              <span className="hidden sm:inline">Por cliente</span>
            </a>
          </div>
        )}
      </div>

      {/* Toggle vista + date picker */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 mb-6">
        {/* Tabs Por fecha / Todos */}
        <div className="flex bg-ink-100 rounded-control p-0.5">
          <Link
            href="/pedidos?vista=fecha"
            className={`px-4 py-2 rounded-control text-sm font-medium transition-colors ${
              vistaActual === "fecha"
                ? "bg-white shadow-sm text-ink-900"
                : "text-ink-600 hover:text-ink-800"
            }`}
          >
            Por fecha
          </Link>
          <Link
            href="/pedidos?vista=todos"
            className={`px-4 py-2 rounded-control text-sm font-medium transition-colors ${
              vistaActual === "todos"
                ? "bg-white shadow-sm text-ink-900"
                : "text-ink-600 hover:text-ink-800"
            }`}
          >
            Todos
          </Link>
          <Link
            href={`/pedidos?vista=rango&desde=${desdeSeleccionada}&hasta=${hastaSeleccionada}`}
            className={`px-4 py-2 rounded-control text-sm font-medium transition-colors whitespace-nowrap ${
              vistaActual === "rango"
                ? "bg-white shadow-sm text-ink-900"
                : "text-ink-600 hover:text-ink-800"
            }`}
          >
            Rango
          </Link>
          <Link
            href="/pedidos?vista=informes"
            className={`px-4 py-2 rounded-control text-sm font-medium transition-colors whitespace-nowrap ${
              vistaActual === "informes"
                ? "bg-white shadow-sm text-ink-900"
                : "text-ink-600 hover:text-ink-800"
            }`}
          >
            Informes
          </Link>
        </div>

        {vistaActual === "fecha" && (
          <div className="flex items-center gap-2">
            <SelectorFecha fechaActual={fechaSeleccionada} />
            {!esManana && (
              <Link
                href="/pedidos?vista=fecha"
                className="h-10 px-3 bg-white border border-ink-200 rounded-control text-sm text-ink-700 hover:bg-ink-50 flex items-center"
              >
                Mañana
              </Link>
            )}
            {!esHoy && (
              <Link
                href={`/pedidos?fecha=${formatDateStr(hoy)}`}
                className="h-10 px-3 bg-white border border-ink-200 rounded-control text-sm text-ink-700 hover:bg-ink-50 flex items-center"
              >
                Hoy
              </Link>
            )}
          </div>
        )}

        {vistaActual === "rango" && (
          <SelectorRango desdeActual={desdeSeleccionada} hastaActual={hastaSeleccionada} />
        )}

        {vistaActual !== "informes" && (
          <div className="flex items-center gap-3 sm:ml-auto">
            <span className="text-sm text-ink-600 capitalize">{fechaLabel}</span>
            {totalGeneral > 0 && (
              <span className="text-sm font-semibold text-ink-900">
                Total: {formatearPrecio(totalGeneral)}
              </span>
            )}
          </div>
        )}
      </div>

      {vistaActual === "informes" ? (
        <PanelInformes />
      ) : (
        <>
          {vistaActual === "fecha" && (
            <DespacharRutas pedidos={pedidosSerializados} fecha={fechaSeleccionada} />
          )}

          <TablaPedidos
            pedidos={pedidosSerializados}
            contadores={contadores}
            vistaActual={vistaActual}
          />
        </>
      )}

      {/* Paginación para vista "todos" */}
      {vistaActual === "todos" && totalPaginas > 1 && (
        <div className="flex items-center justify-center gap-2 mt-6">
          {pagina > 1 && (
            <Link
              href={`/pedidos?vista=todos&pagina=${pagina - 1}`}
              className="h-10 px-4 bg-white border border-ink-200 rounded-control text-sm text-ink-700 hover:bg-ink-50 flex items-center"
            >
              Anterior
            </Link>
          )}
          <span className="text-sm text-ink-600">
            Página {pagina} de {totalPaginas}
          </span>
          {pagina < totalPaginas && (
            <Link
              href={`/pedidos?vista=todos&pagina=${pagina + 1}`}
              className="h-10 px-4 bg-white border border-ink-200 rounded-control text-sm text-ink-700 hover:bg-ink-50 flex items-center"
            >
              Siguiente
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
