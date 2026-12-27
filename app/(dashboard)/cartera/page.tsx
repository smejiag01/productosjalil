import Link from "next/link";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { obtenerCarteraGeneral } from "@/lib/cartera-servidor";
import { TRAMOS } from "@/lib/cartera";
import { formatearPrecio } from "@/lib/formato";
import PageHeader from "@/components/ui/PageHeader";
import StatCard from "@/components/ui/StatCard";
import EmptyState from "@/components/ui/EmptyState";
import { Table, Td, Th, Tr } from "@/components/ui/Table";
import { Wallet } from "@/components/ui/icons";

export const dynamic = "force-dynamic";
export const metadata = { title: "Cartera" };

export default async function CarteraPage() {
  const session = await getServerSession(authOptions);
  if (session?.user?.rol !== "admin") redirect("/");

  const { filas, totales } = await obtenerCarteraGeneral();
  const vencido = totales.porTramo["61-90"] + totales.porTramo["90+"];

  return (
    <div>
      <PageHeader
        title="Cartera"
        subtitle="Lo que los clientes deben de pedidos entregados a crédito. Los abonos pagan primero la deuda más antigua."
        count={filas.length ? `${filas.length} ${filas.length === 1 ? "cliente" : "clientes"}` : undefined}
      />

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatCard label="Por cobrar" value={formatearPrecio(totales.saldo)} icon={<Wallet aria-hidden="true" className="h-5 w-5" />} tone="brand" className="col-span-2 lg:col-span-1" />
        {TRAMOS.map((t) => (
          <StatCard
            key={t.clave}
            label={t.etiqueta}
            value={formatearPrecio(totales.porTramo[t.clave])}
            tone={t.clave === "90+" && totales.porTramo[t.clave] > 0 ? "warn" : "neutral"}
          />
        ))}
      </div>
      {vencido > 0 && (
        <p className="mb-4 text-sm text-ink-700">
          <strong className="font-semibold">{formatearPrecio(vencido)}</strong> llevan más de 60 días sin pagarse.
        </p>
      )}

      {filas.length === 0 ? (
        <EmptyState
          icon={<Wallet aria-hidden="true" className="h-6 w-6" />}
          title="No hay cartera pendiente"
          description="Cuando el repartidor marque un pedido entregado como Crédito, la deuda aparecerá aquí."
        />
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>Cliente</Th>
              <Th>Ruta</Th>
              <Th align="right">Facturas</Th>
              <Th align="right">Más antigua</Th>
              <Th align="right">Saldo</Th>
            </tr>
          </thead>
          <tbody>
            {filas.map((f) => (
              <Tr key={f.cliente_id}>
                <Td>
                  <Link href={`/cartera/${f.cliente_id}`} className="font-medium text-ink-900 hover:text-brand hover:underline">
                    {f.nombre}
                  </Link>
                  <span className="block text-xs text-ink-600">{f.telefono}</span>
                </Td>
                <Td>{f.ruta ?? "—"}</Td>
                <Td numeric>{f.cartera.pendientes.length}</Td>
                <Td numeric className={f.cartera.diasMasAntigua > 60 ? "font-semibold text-danger" : undefined}>
                  {f.cartera.diasMasAntigua} días
                </Td>
                <Td numeric className="font-semibold text-ink-900">
                  {formatearPrecio(f.cartera.saldo)}
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
    </div>
  );
}
