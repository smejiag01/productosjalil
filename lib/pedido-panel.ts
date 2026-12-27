import { z } from "zod";
import { addDias, toDbDate } from "./analiticas/periodos";
import { esquemaItemCarrito } from "./validaciones-tienda";

/** Cuántos días hacia adelante se puede programar un pedido desde el panel. */
export const MAX_DIAS_ADELANTE = 60;

export const esquemaPedidoPanel = z.object({
  cliente_id: z.string().uuid(),
  sede_id: z.string().uuid().nullable().optional(),
  fecha_entrega: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha de entrega inválida"),
  items: z.array(esquemaItemCarrito).min(1, "Agrega al menos un producto").max(100),
  notas: z.string().trim().max(500, "La nota es muy larga").nullish(),
});

/**
 * Fecha de entrega aceptada en el panel: una fecha real, de hoy en adelante y
 * hasta 60 días. El personal puede escoger una fecha fuera de los días de la
 * ruta (la pantalla avisa), por eso no se limita a esos días como en la tienda.
 */
export function validarFechaPanel(fecha: string, hoy: string): string | null {
  const d = toDbDate(fecha);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== fecha) return "Fecha de entrega inválida";
  if (fecha < hoy) return "La fecha de entrega no puede ser anterior a hoy.";
  if (fecha > addDias(hoy, MAX_DIAS_ADELANTE)) return `La fecha de entrega no puede pasar de ${MAX_DIAS_ADELANTE} días.`;
  return null;
}

/** Deja constancia en el pedido de quién lo tomó, porque no hay otro registro. */
export function notaDePanel(nombre: string, notas: string | null | undefined): string {
  const quien = `[Panel · ${nombre.trim() || "personal"}]`;
  return notas?.trim() ? `${quien} ${notas.trim()}` : `${quien} Pedido tomado por el personal.`;
}
