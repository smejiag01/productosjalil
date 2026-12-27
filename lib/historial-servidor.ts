import type { Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import type { Accion, Entidad } from "./historial";

interface UsuarioSesion {
  id?: string | null;
  name?: string | null;
}

interface Cambio {
  usuario: UsuarioSesion | null | undefined;
  entidad: Entidad;
  entidadId?: string | null;
  titulo: string;
  accion: Accion;
  detalle?: Prisma.InputJsonValue;
}

/**
 * Deja constancia de un cambio. Es best-effort: si falla, nunca debe romper la
 * operación que ya se hizo (solo queda en el log del servidor).
 */
export async function registrarCambio(c: Cambio): Promise<void> {
  try {
    await prisma.historial_cambios.create({
      data: {
        usuario_id: c.usuario?.id ?? null,
        usuario_nombre: (c.usuario?.name ?? "").slice(0, 160),
        entidad: c.entidad,
        entidad_id: c.entidadId ?? null,
        titulo: c.titulo.slice(0, 250),
        accion: c.accion,
        detalle: c.detalle,
      },
    });
  } catch (error) {
    console.error("No se pudo registrar el cambio en el historial:", error);
  }
}
