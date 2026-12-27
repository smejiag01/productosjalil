import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth-guard";
import { planificarImportacion } from "@/lib/importar-precios";
import { registrarCambio } from "@/lib/historial-servidor";

const MAX_BYTES = 2 * 1024 * 1024;
const MAX_FILAS = 3000;

/**
 * Importa precios por cliente desde Excel. Mismo archivo en dos pasos:
 * `modo=vista-previa` solo calcula qué cambiaría; `modo=aplicar` vuelve a leer
 * el archivo, recalcula contra la base de datos actual y guarda.
 */
export async function POST(request: NextRequest) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const falla = (error: string, status = 400) => NextResponse.json({ success: false, error }, { status });

  try {
    const form = await request.formData().catch(() => null);
    const archivo = form?.get("archivo");
    const modo = form?.get("modo");
    if (!(archivo instanceof File)) return falla("Selecciona un archivo de Excel.");
    if (modo !== "vista-previa" && modo !== "aplicar") return falla("Modo inválido.");
    if (archivo.size > MAX_BYTES) return falla("El archivo pesa más de 2 MB.");
    if (!/\.xlsx$/i.test(archivo.name)) return falla("El archivo debe ser de Excel (.xlsx).");

    let filas: unknown[][];
    try {
      const libro = XLSX.read(Buffer.from(await archivo.arrayBuffer()), { type: "buffer" });
      const hoja = libro.Sheets[libro.SheetNames[0]];
      filas = hoja ? (XLSX.utils.sheet_to_json(hoja, { header: 1, raw: true, defval: "" }) as unknown[][]) : [];
    } catch {
      return falla("No se pudo leer el archivo. ¿Es un Excel válido?");
    }
    if (filas.length < 2) return falla("El archivo no tiene filas de datos. La primera fila debe tener los encabezados.");
    if (filas.length > MAX_FILAS) return falla(`El archivo tiene más de ${MAX_FILAS} filas.`);

    const [clientes, productos, existentes] = await Promise.all([
      prisma.clientes.findMany({ select: { id: true, nombre: true, nit: true, telefono: true, codigo_mekano: true } }),
      prisma.productos.findMany({ select: { id: true, nombre: true } }),
      prisma.precios_cliente.findMany({ select: { cliente_id: true, producto_id: true, precio: true } }),
    ]);
    const actuales = new Map(existentes.map((e) => [`${e.cliente_id}|${e.producto_id}`, Number(e.precio)]));
    const plan = planificarImportacion(filas, clientes, productos, actuales);

    if (modo === "vista-previa") return NextResponse.json({ success: true, data: plan });

    if (plan.cambios.length === 0) return falla("No hay cambios para aplicar.");
    const nuevos = plan.cambios.filter((c) => c.anterior === null);
    const cambiados = plan.cambios.filter((c) => c.anterior !== null);
    await prisma.$transaction([
        prisma.precios_cliente.createMany({
          data: nuevos.map((c) => ({ cliente_id: c.cliente_id, producto_id: c.producto_id, precio: c.nuevo })),
          skipDuplicates: true,
        }),
        ...cambiados.map((c) =>
          prisma.precios_cliente.update({
            where: { cliente_id_producto_id: { cliente_id: c.cliente_id, producto_id: c.producto_id } },
            data: { precio: c.nuevo },
          })
        ),
    ]);
    await registrarCambio({
      usuario: auth.session.user,
      entidad: "importacion",
      titulo: `Precios por cliente desde ${archivo.name}`.slice(0, 250),
      accion: "importar",
      detalle: {
        resumen: `${nuevos.length} nuevos y ${cambiados.length} actualizados`,
        cambios: plan.cambios.slice(0, 500).map((c) => ({ cliente: c.cliente, producto: c.producto, antes: c.anterior, despues: c.nuevo })),
        omitidos: Math.max(0, plan.cambios.length - 500),
      },
    });
    return NextResponse.json({ success: true, data: { nuevos: nuevos.length, actualizados: cambiados.length } });
  } catch (error) {
    console.error("Error al importar precios:", error);
    return falla("Error interno del servidor", 500);
  }
}
