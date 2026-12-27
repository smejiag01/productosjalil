import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { addDias, hoyStr } from "@/lib/analiticas/periodos";
import { esOperacion } from "@/lib/permisos";
import { obtenerHojaPreparacion } from "@/lib/preparacion-servidor";
import { resolverFecha, textoFechaLarga, capitalizar } from "@/lib/repartidor-fechas";
import PanelPreparacion from "./PanelPreparacion";

export const dynamic = "force-dynamic";
export const metadata = { title: "Preparación del día" };

export default async function PreparacionPage(props: { searchParams: Promise<{ fecha?: string }> }) {
  const session = await getServerSession(authOptions);
  if (!esOperacion(session?.user?.rol)) redirect("/");

  const { fecha: param } = await props.searchParams;
  const hoy = hoyStr();
  // Se prepara lo del día siguiente, salvo que pidan otra fecha
  const fecha = resolverFecha(param, addDias(hoy, 1));
  const hoja = await obtenerHojaPreparacion(fecha);

  return <PanelPreparacion fecha={fecha} etiquetaFecha={capitalizar(textoFechaLarga(fecha, hoy))} hoja={hoja} />;
}
