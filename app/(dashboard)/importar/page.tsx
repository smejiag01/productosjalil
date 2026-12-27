import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import PageHeader from "@/components/ui/PageHeader";
import ImportarPrecios from "./ImportarPrecios";

export const dynamic = "force-dynamic";
export const metadata = { title: "Importar precios" };

export default async function ImportarPage() {
  const session = await getServerSession(authOptions);
  if (session?.user?.rol !== "admin") redirect("/");

  return (
    <div>
      <PageHeader
        title="Importar precios"
        subtitle="Sube un Excel con los precios por cliente. Antes de guardar ves exactamente qué cambia."
      />
      <ImportarPrecios />
    </div>
  );
}
