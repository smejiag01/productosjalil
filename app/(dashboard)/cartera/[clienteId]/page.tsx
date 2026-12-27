import { getServerSession } from "next-auth";
import { notFound, redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { obtenerCarteraCliente } from "@/lib/cartera-servidor";
import PageHeader from "@/components/ui/PageHeader";
import DetalleCartera from "./DetalleCartera";

export const dynamic = "force-dynamic";
export const metadata = { title: "Cartera del cliente" };

export default async function CarteraClientePage(props: { params: Promise<{ clienteId: string }> }) {
  const session = await getServerSession(authOptions);
  if (session?.user?.rol !== "admin") redirect("/");

  const { clienteId } = await props.params;
  if (!/^[0-9a-f-]{36}$/i.test(clienteId)) notFound();
  const datos = await obtenerCarteraCliente(clienteId);
  if (!datos) notFound();

  return (
    <div>
      <PageHeader title={datos.cliente.nombre} subtitle={`${datos.cliente.telefono} · ${datos.cliente.ruta ?? "Sin ruta"}`} back={{ href: "/cartera", label: "Volver a cartera" }} />
      <DetalleCartera datos={datos} />
    </div>
  );
}
