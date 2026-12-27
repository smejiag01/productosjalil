import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { hoyStr } from "@/lib/analiticas/periodos";
import { obtenerResumenGerencia } from "@/lib/gerencia-servidor";
import { resolverFecha } from "@/lib/repartidor-fechas";
import { obtenerResumenComercial } from "@/lib/gerencia-comercial-servidor";
import PanelGerencia from "./PanelGerencia";
import SeccionComercial from "./SeccionComercial";

export const dynamic = "force-dynamic";

export const metadata = { title: "Gerencia" };

export default async function GerenciaPage(props: { searchParams: Promise<{ fecha?: string }> }) {
  const session = await getServerSession(authOptions);
  if (session?.user?.rol !== "admin") redirect("/");

  const { fecha } = await props.searchParams;
  const [inicial, comercial] = await Promise.all([obtenerResumenGerencia(resolverFecha(fecha, hoyStr())), obtenerResumenComercial(hoyStr())]);
  return (
    <>
      <PanelGerencia inicial={inicial} />
      <SeccionComercial r={comercial} />
    </>
  );
}
