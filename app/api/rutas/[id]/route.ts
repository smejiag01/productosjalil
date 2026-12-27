import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin, requireOperacion } from "@/lib/auth-guard";
import { registrarCambio } from "@/lib/historial-servidor";
import { diferencias, resumenDiferencias } from "@/lib/historial";

const esquemaRutaParcial = z.object({
  nombre: z.string().min(2).max(100).optional(),
  descripcion: z.string().optional().nullable(),
  dias_semana: z.array(z.number().int().min(0).max(6)).min(1, "Selecciona al menos un día").optional(),
  empleado_id: z.string().uuid().optional().nullable(),
  activa: z.boolean().optional(),
});

export async function GET(_request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const auth = await requireOperacion();
  if (auth.error) return auth.error;

  try {
    const ruta = await prisma.rutas.findUnique({
      where: { id: params.id },
      include: {
        empleado: { select: { id: true, nombre: true } },
        clientes: {
          select: { id: true, nombre: true, telefono: true, activo: true },
          orderBy: { nombre: "asc" },
        },
      },
    });

    if (!ruta) {
      return NextResponse.json({ success: false, error: "Ruta no encontrada" }, { status: 404 });
    }

    return NextResponse.json({ success: true, data: ruta });
  } catch (error) {
    console.error("Error al obtener ruta:", error);
    return NextResponse.json({ success: false, error: "Error interno del servidor" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const auth = await requireOperacion();
  if (auth.error) return auth.error;

  try {
    const body = await request.json();
    const resultado = esquemaRutaParcial.safeParse(body);

    if (!resultado.success) {
      const errores = resultado.error.issues.map((i) => ({ campo: i.path.join("."), mensaje: i.message }));
      return NextResponse.json({ success: false, error: "Datos inválidos", errores }, { status: 400 });
    }

    const existente = await prisma.rutas.findUnique({ where: { id: params.id } });
    if (!existente) {
      return NextResponse.json({ success: false, error: "Ruta no encontrada" }, { status: 404 });
    }

    // Desactivar o reactivar una ruta es solo del administrador.
    if (auth.session.user.rol !== "admin" && resultado.data.activa !== undefined && resultado.data.activa !== existente.activa) {
      return NextResponse.json(
        { success: false, error: "Solo el administrador puede activar o desactivar rutas" },
        { status: 403 }
      );
    }

    const ruta = await prisma.rutas.update({
      where: { id: params.id },
      data: resultado.data,
    });

    const difs = diferencias(existente, resultado.data, { nombre: "Nombre", activa: "Activa", frecuencia: "Frecuencia", repartidor_id: "Repartidor", dias_semana: "Días" });
    if (difs.length) {
      await registrarCambio({ usuario: auth.session.user, entidad: "ruta", entidadId: params.id, titulo: ruta.nombre, accion: "editar", detalle: { campos: difs, resumen: resumenDiferencias(difs) } });
    }

    return NextResponse.json({ success: true, data: ruta });
  } catch (error) {
    console.error("Error al actualizar ruta:", error);
    return NextResponse.json({ success: false, error: "Error interno del servidor" }, { status: 500 });
  }
}

export async function DELETE(_request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  try {
    const existente = await prisma.rutas.findUnique({ where: { id: params.id } });
    if (!existente) {
      return NextResponse.json({ success: false, error: "Ruta no encontrada" }, { status: 404 });
    }

    const ruta = await prisma.rutas.update({
      where: { id: params.id },
      data: { activa: false },
    });

    await registrarCambio({ usuario: auth.session.user, entidad: "ruta", entidadId: params.id, titulo: ruta.nombre, accion: "archivar" });

    return NextResponse.json({ success: true, data: ruta });
  } catch (error) {
    console.error("Error al desactivar ruta:", error);
    return NextResponse.json({ success: false, error: "Error interno del servidor" }, { status: 500 });
  }
}
