import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth-guard";
import { hoyStr } from "@/lib/analiticas/periodos";
import { obtenerResumenGerencia } from "@/lib/gerencia-servidor";
import { resolverFecha } from "@/lib/repartidor-fechas";

export const dynamic = "force-dynamic";

/** Resumen del centro de operaciones para una fecha de entrega (solo administradores). */
export async function GET(request: NextRequest) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  try {
    const fecha = resolverFecha(new URL(request.url).searchParams.get("fecha"), hoyStr());
    return NextResponse.json({ success: true, data: await obtenerResumenGerencia(fecha) });
  } catch (error) {
    console.error("Error al armar el resumen de gerencia:", error);
    return NextResponse.json({ success: false, error: "Error interno del servidor" }, { status: 500 });
  }
}
