/** Cómo pagó el cliente al recibir el pedido (funciones puras, con tests). */

export const FORMAS_PAGO = ["contado", "credito", "transferencia"] as const;
export type FormaPago = (typeof FORMAS_PAGO)[number];

export const ETIQUETA_PAGO: Record<FormaPago, string> = {
  contado: "Contado",
  credito: "Crédito",
  transferencia: "Transferencia",
};

export function etiquetaPago(forma: string | null | undefined): string | null {
  return forma && forma in ETIQUETA_PAGO ? ETIQUETA_PAGO[forma as FormaPago] : null;
}

/** Marcas del consolidado diario, en el orden de sus columnas: Contado, Crédito, Trans. */
export function marcasDePago(forma: string | null | undefined): [string, string, string] {
  return [forma === "contado" ? "X" : "", forma === "credito" ? "X" : "", forma === "transferencia" ? "X" : ""];
}
