import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { requireOperacion } from "@/lib/auth-guard";
import { addDias, hoyStr } from "@/lib/analiticas/periodos";
import { resolverFecha } from "@/lib/repartidor-fechas";
import { obtenerHojaPreparacion } from "@/lib/preparacion-servidor";

/** Excel de la hoja de preparación: un producto por fila, una columna por ruta. */
export async function GET(request: NextRequest) {
  const auth = await requireOperacion();
  if (auth.error) return auth.error;

  const fecha = resolverFecha(request.nextUrl.searchParams.get("fecha"), addDias(hoyStr(), 1));
  const hoja = await obtenerHojaPreparacion(fecha);

  const filas: (string | number)[][] = [["Producto", "Unidad", ...hoja.rutas.map((r) => r.nombre), "Total", "En inventario", "Faltan"]];
  for (const p of hoja.productos) {
    filas.push([p.producto, p.unidad, ...hoja.rutas.map((r) => p.porRuta[r.id] ?? ""), p.total, p.stock ?? "", p.faltante || ""]);
  }
  const ws = XLSX.utils.aoa_to_sheet(filas);
  ws["!cols"] = [{ wch: 34 }, { wch: 10 }, ...hoja.rutas.map(() => ({ wch: 14 })), { wch: 10 }, { wch: 14 }, { wch: 10 }];
  const libro = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(libro, ws, "Preparación");
  const buffer = XLSX.write(libro, { type: "buffer", bookType: "xlsx" }) as Buffer;

  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="preparacion-${fecha}.xlsx"`,
    },
  });
}
