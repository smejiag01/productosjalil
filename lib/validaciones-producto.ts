import { z } from "zod";

export const UNIDADES = ["kg", "gr", "unidad", "caja", "libra", "arroba"] as const;

export const esquemaProducto = z.object({
  nombre: z
    .string()
    .min(2, "El nombre debe tener al menos 2 caracteres")
    .max(140),
  descripcion: z.string().optional().nullable(),
  unidad: z.enum(UNIDADES, {
    error: "Selecciona una unidad válida",
  }),
  precio_base: z
    .number()
    .positive("El precio debe ser mayor a 0"),
  activo: z.boolean().optional(),
  orden: z.number().int().min(0).optional(),
  categoria_id: z.string().uuid().optional().nullable(),
});

/** Al crear se puede indicar el inventario inicial; después se maneja en Inventarios. */
export const esquemaProductoNuevo = esquemaProducto.extend({
  stock_inicial: z.number().min(0, "La cantidad no puede ser negativa").max(9_999_999).optional(),
  stock_minimo: z.number().min(0, "El mínimo no puede ser negativo").max(9_999_999).optional(),
});

export const esquemaOrden = z.array(
  z.object({
    id: z.string().uuid(),
    orden: z.number().int().min(0),
  })
);
