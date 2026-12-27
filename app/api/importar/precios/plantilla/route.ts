import { NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth-guard";

/** Plantilla lista para llenar: una fila por cliente activo y una columna por producto activo, con los precios que hoy tiene cada uno. */
export async function GET() {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const [clientes, productos, precios] = await Promise.all([
    prisma.clientes.findMany({ where: { activo: true }, orderBy: { nombre: "asc" }, select: { id: true, nombre: true, telefono: true } }),
    prisma.productos.findMany({ where: { activo: true }, orderBy: [{ orden: "asc" }, { nombre: "asc" }], select: { id: true, nombre: true } }),
    prisma.precios_cliente.findMany({ select: { cliente_id: true, producto_id: true, precio: true } }),
  ]);
  const mapa = new Map(precios.map((p) => [`${p.cliente_id}|${p.producto_id}`, Number(p.precio)]));

  // El nombre identifica al cliente; si dos se llaman igual, se usa su teléfono
  const repetidos = new Set<string>();
  const vistos = new Set<string>();
  for (const c of clientes) {
    const k = c.nombre.trim().toLowerCase();
    if (vistos.has(k)) repetidos.add(k);
    vistos.add(k);
  }
  const filas: (string | number)[][] = [["Cliente", ...productos.map((p) => p.nombre)]];
  for (const c of clientes) {
    filas.push([repetidos.has(c.nombre.trim().toLowerCase()) ? c.telefono : c.nombre, ...productos.map((p) => mapa.get(`${c.id}|${p.id}`) ?? "")]);
  }
  const hoja = XLSX.utils.aoa_to_sheet(filas);
  hoja["!cols"] = [{ wch: 22 }, ...productos.map(() => ({ wch: 20 }))];
  const libro = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(libro, hoja, "Precios");
  const buffer = XLSX.write(libro, { type: "buffer", bookType: "xlsx" }) as Buffer;

  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="plantilla-precios-clientes.xlsx"',
    },
  });
}
