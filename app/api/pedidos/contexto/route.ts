import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireOperacion } from "@/lib/auth-guard";
import { hoyStr } from "@/lib/analiticas/periodos";
import { proximasFechasEntrega } from "@/lib/fechas-entrega";
import { precioEfectivo, resolverPreciosCliente } from "@/lib/precios";

export const dynamic = "force-dynamic";

/** Lo que necesita la pantalla "Nuevo pedido" al elegir un cliente: entrega, sedes y su lista de precios. */
export async function GET(request: NextRequest) {
  const auth = await requireOperacion();
  if (auth.error) return auth.error;

  const id = new URL(request.url).searchParams.get("cliente_id");
  if (!z.uuid().safeParse(id).success) {
    return NextResponse.json({ success: false, error: "Cliente inválido" }, { status: 400 });
  }

  try {
    const cliente = await prisma.clientes.findFirst({
      where: { id: id!, activo: true },
      select: { id: true, nombre: true, razon_social: true, telefono: true, direccion: true, ruta: { select: { id: true, nombre: true, dias_semana: true, frecuencia: true, fecha_base: true } } },
    });
    if (!cliente) return NextResponse.json({ success: false, error: "Cliente no encontrado o inactivo" }, { status: 404 });

    const [sedes, productos] = await Promise.all([
      prisma.sedes.findMany({
        where: { cliente_id: cliente.id, activa: true },
        orderBy: [{ es_principal: "desc" }, { nombre_sede: "asc" }],
        select: { id: true, nombre_sede: true, direccion: true, es_principal: true },
      }),
      prisma.productos.findMany({
        where: { activo: true },
        orderBy: [{ orden: "asc" }, { nombre: "asc" }],
        select: { id: true, nombre: true, unidad: true, imagen_url: true, precio_base: true, categoria: { select: { nombre: true } } },
      }),
    ]);
    const propios = await resolverPreciosCliente(cliente.id, productos.map((p) => p.id));

    return NextResponse.json({
      success: true,
      data: {
        hoy: hoyStr(),
        cliente: { id: cliente.id, nombre: cliente.nombre, razon_social: cliente.razon_social, telefono: cliente.telefono, direccion: cliente.direccion, ruta: cliente.ruta?.nombre ?? null },
        fechasRuta: cliente.ruta ? proximasFechasEntrega({ dias_semana: cliente.ruta.dias_semana, frecuencia: cliente.ruta.frecuencia, fecha_base: cliente.ruta.fecha_base }, 8) : [],
        sedes,
        productos: productos.map((p) => ({
          id: p.id,
          nombre: p.nombre,
          unidad: p.unidad,
          imagen_url: p.imagen_url,
          categoria: p.categoria?.nombre ?? null,
          precio: precioEfectivo(Number(p.precio_base), propios.get(p.id)),
          personalizado: propios.has(p.id),
        })),
      },
    });
  } catch (error) {
    console.error("Error al cargar el contexto del pedido:", error);
    return NextResponse.json({ success: false, error: "Error interno del servidor" }, { status: 500 });
  }
}
