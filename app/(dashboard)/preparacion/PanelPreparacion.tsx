"use client";

import { useRouter } from "next/navigation";
import Alert from "@/components/ui/Alert";
import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import PageHeader from "@/components/ui/PageHeader";
import StatCard from "@/components/ui/StatCard";
import { Input } from "@/components/ui/campos";
import { Table, Td, Th, Tr } from "@/components/ui/Table";
import { ClipboardList, Download } from "@/components/ui/icons";
import { cn } from "@/lib/cn";
import type { HojaPreparacion } from "@/lib/preparacion";

const numero = (n: number) => n.toLocaleString("es-CO", { maximumFractionDigits: 2 });

export default function PanelPreparacion({ fecha, etiquetaFecha, hoja }: { fecha: string; etiquetaFecha: string; hoja: HojaPreparacion }) {
  const router = useRouter();

  return (
    <div>
      <PageHeader
        title="Preparación del día"
        subtitle={`${etiquetaFecha}. Qué hay que alistar de cada producto, por ruta, y si alcanza el inventario.`}
        actions={
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <Input type="date" aria-label="Fecha de las entregas" value={fecha} onChange={(e) => e.target.value && router.push(`/preparacion?fecha=${e.target.value}`)} className="w-auto" />
            <Button variant="secondary" href={`/api/preparacion/exportar?fecha=${fecha}`} leftIcon={<Download aria-hidden="true" className="h-4 w-4" />}>
              Excel
            </Button>
            <Button onClick={() => window.print()}>Imprimir</Button>
          </div>
        }
      />

      {hoja.productos.length === 0 ? (
        <EmptyState icon={<ClipboardList aria-hidden="true" className="h-6 w-6" />} title="No hay pedidos para esa fecha" description="Cuando entren pedidos con esa fecha de entrega, aquí verás lo que hay que alistar." />
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 print:hidden">
            <StatCard label="Pedidos" value={hoja.totalPedidos} />
            <StatCard label="Productos distintos" value={hoja.productos.length} />
            <StatCard label="Con inventario insuficiente" value={hoja.conFaltante} tone={hoja.conFaltante > 0 ? "warn" : "ok"} />
          </div>
          {hoja.conFaltante > 0 && (
            <Alert tone="warning" title="Revisa el inventario antes de alistar">
              {hoja.productos.filter((p) => p.faltante > 0).map((p) => `${p.producto}: faltan ${numero(p.faltante)}`).join(" · ")}
            </Alert>
          )}
          <Table>
            <thead>
              <tr>
                <Th>Producto</Th>
                {hoja.rutas.map((r) => (
                  <Th key={r.id} align="right">
                    {r.nombre}
                    <span className="block font-normal normal-case tracking-normal text-ink-500">{r.pedidos} {r.pedidos === 1 ? "pedido" : "pedidos"}</span>
                  </Th>
                ))}
                <Th align="right">Total</Th>
                <Th align="right">En inventario</Th>
                <Th align="right">Faltan</Th>
              </tr>
            </thead>
            <tbody>
              {hoja.productos.map((p) => (
                <Tr key={p.producto_id}>
                  <Td className="font-medium text-ink-900">
                    {p.producto}
                    <span className="ml-1.5 text-xs font-normal text-ink-600">{p.unidad}</span>
                  </Td>
                  {hoja.rutas.map((r) => (
                    <Td key={r.id} numeric className={p.porRuta[r.id] ? undefined : "text-ink-300"}>
                      {p.porRuta[r.id] ? numero(p.porRuta[r.id]) : "·"}
                    </Td>
                  ))}
                  <Td numeric className="font-semibold text-ink-900">{numero(p.total)}</Td>
                  <Td numeric>{p.stock === null ? "—" : numero(p.stock)}</Td>
                  <Td numeric className={cn(p.faltante > 0 ? "font-semibold text-danger" : "text-ink-400")}>{p.faltante > 0 ? numero(p.faltante) : "·"}</Td>
                </Tr>
              ))}
            </tbody>
          </Table>
          <p className="text-sm text-ink-600 print:hidden">No cuenta pedidos cancelados ni devueltos. Los pedidos ya entregados aparecen en el total, pero no se comparan con el inventario porque esas unidades ya salieron.</p>
        </div>
      )}
    </div>
  );
}
