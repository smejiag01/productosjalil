import { z } from "zod";

/**
 * Cartera (cuentas por cobrar). Funciones puras, con tests.
 *
 * Una factura por cobrar es un pedido ENTREGADO a crédito. Los abonos son del
 * cliente (no de un pedido) y se aplican siempre a la deuda más antigua primero.
 */

export const MEDIOS_ABONO = ["efectivo", "transferencia"] as const;
export type MedioAbono = (typeof MEDIOS_ABONO)[number];
export const ETIQUETA_MEDIO: Record<MedioAbono, string> = { efectivo: "Efectivo", transferencia: "Transferencia" };

/** Tramos de antigüedad, en días desde la entrega. */
export const TRAMOS = [
  { clave: "0-30", etiqueta: "0 a 30 días", desde: 0 },
  { clave: "31-60", etiqueta: "31 a 60 días", desde: 31 },
  { clave: "61-90", etiqueta: "61 a 90 días", desde: 61 },
  { clave: "90+", etiqueta: "Más de 90 días", desde: 91 },
] as const;
export type ClaveTramo = (typeof TRAMOS)[number]["clave"];

export interface FacturaCredito {
  id: string;
  /** Fecha de entrega, YYYY-MM-DD */
  fecha: string;
  total: number;
}

export interface FacturaPendiente extends FacturaCredito {
  pendiente: number;
  dias: number;
  tramo: ClaveTramo;
}

export interface ResultadoCartera {
  totalFacturado: number;
  totalAbonado: number;
  /** Saldo real; si abonaron de más es negativo (saldo a favor). */
  saldo: number;
  pendientes: FacturaPendiente[];
  porTramo: Record<ClaveTramo, number>;
  /** Días de la factura pendiente más antigua (0 si no debe nada). */
  diasMasAntigua: number;
}

const redondear = (n: number) => Math.round(n * 100) / 100;

export function diasEntre(desde: string, hasta: string): number {
  const ms = Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`);
  return Math.max(0, Math.round(ms / 86_400_000));
}

export function tramoDe(dias: number): ClaveTramo {
  for (let i = TRAMOS.length - 1; i >= 0; i--) if (dias >= TRAMOS[i].desde) return TRAMOS[i].clave;
  return TRAMOS[0].clave;
}

export function calcularCartera(facturas: FacturaCredito[], abonos: number[], hoy: string): ResultadoCartera {
  const totalFacturado = redondear(facturas.reduce((s, f) => s + f.total, 0));
  const totalAbonado = redondear(abonos.reduce((s, a) => s + a, 0));

  let porAplicar = totalAbonado;
  const pendientes: FacturaPendiente[] = [];
  const antiguasPrimero = [...facturas].sort((a, b) => a.fecha.localeCompare(b.fecha) || a.id.localeCompare(b.id));
  for (const f of antiguasPrimero) {
    const aplicado = Math.min(porAplicar, f.total);
    porAplicar = redondear(porAplicar - aplicado);
    const pendiente = redondear(f.total - aplicado);
    if (pendiente > 0) {
      const dias = diasEntre(f.fecha, hoy);
      pendientes.push({ ...f, pendiente, dias, tramo: tramoDe(dias) });
    }
  }

  const porTramo: Record<ClaveTramo, number> = { "0-30": 0, "31-60": 0, "61-90": 0, "90+": 0 };
  for (const p of pendientes) porTramo[p.tramo] = redondear(porTramo[p.tramo] + p.pendiente);

  return {
    totalFacturado,
    totalAbonado,
    saldo: redondear(totalFacturado - totalAbonado),
    pendientes,
    porTramo,
    diasMasAntigua: pendientes.length ? Math.max(...pendientes.map((p) => p.dias)) : 0,
  };
}

export const esquemaAbono = z.object({
  cliente_id: z.string().uuid(),
  valor: z.number().positive("El valor debe ser mayor a 0").max(1_000_000_000, "Valor demasiado grande"),
  fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida"),
  medio: z.enum(MEDIOS_ABONO),
  nota: z.string().trim().max(300, "La nota es muy larga").nullish(),
});
