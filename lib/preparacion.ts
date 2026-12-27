/**
 * Hoja de preparación del día (funciones puras, con tests): cuánto hay que
 * alistar de cada producto, repartido por ruta, y si alcanza con lo que hay en
 * inventario. Los pedidos cancelados y devueltos no cuentan; los ya entregados
 * sí se muestran, pero no se comparan con el inventario porque ya salieron de él.
 */

export const ESTADOS_SIN_PREPARAR = ["cancelado", "devuelto"];

export interface LineaPreparacion {
  producto_id: string;
  producto: string;
  unidad: string;
  ruta_id: string | null;
  ruta: string;
  cantidad: number;
  estado: string;
  pedido_id: string;
}

export interface ProductoPreparar {
  producto_id: string;
  producto: string;
  unidad: string;
  total: number;
  /** Lo que todavía no se ha entregado (lo que falta alistar o llevar) */
  porEntregar: number;
  porRuta: Record<string, number>;
  /** Existencias de producto terminado; null si el producto no tiene inventario */
  stock: number | null;
  /** Cuánto falta para cubrir lo que está por entregar */
  faltante: number;
}

export interface RutaPreparar {
  id: string;
  nombre: string;
  pedidos: number;
}

export interface HojaPreparacion {
  productos: ProductoPreparar[];
  rutas: RutaPreparar[];
  totalPedidos: number;
  conFaltante: number;
}

const redondear = (n: number) => Math.round(n * 100) / 100;
export const SIN_RUTA = "sin-ruta";

export function armarHojaPreparacion(lineas: LineaPreparacion[], stock: Map<string, number>): HojaPreparacion {
  const validas = lineas.filter((l) => !ESTADOS_SIN_PREPARAR.includes(l.estado));

  const productos = new Map<string, ProductoPreparar>();
  const rutas = new Map<string, { nombre: string; pedidos: Set<string> }>();
  const pedidos = new Set<string>();

  for (const l of validas) {
    const rutaId = l.ruta_id ?? SIN_RUTA;
    pedidos.add(l.pedido_id);
    const r = rutas.get(rutaId) ?? { nombre: l.ruta_id ? l.ruta : "Sin ruta", pedidos: new Set<string>() };
    r.pedidos.add(l.pedido_id);
    rutas.set(rutaId, r);

    const p =
      productos.get(l.producto_id) ??
      ({ producto_id: l.producto_id, producto: l.producto, unidad: l.unidad, total: 0, porEntregar: 0, porRuta: {}, stock: stock.get(l.producto_id) ?? null, faltante: 0 } as ProductoPreparar);
    p.total = redondear(p.total + l.cantidad);
    if (l.estado !== "entregado") p.porEntregar = redondear(p.porEntregar + l.cantidad);
    p.porRuta[rutaId] = redondear((p.porRuta[rutaId] ?? 0) + l.cantidad);
    productos.set(l.producto_id, p);
  }

  const lista = Array.from(productos.values()).map((p) => ({
    ...p,
    faltante: p.stock === null ? 0 : Math.max(0, redondear(p.porEntregar - p.stock)),
  }));
  lista.sort((a, b) => b.faltante - a.faltante || a.producto.localeCompare(b.producto, "es"));

  return {
    productos: lista,
    rutas: Array.from(rutas.entries())
      .map(([id, r]) => ({ id, nombre: r.nombre, pedidos: r.pedidos.size }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, "es")),
    totalPedidos: pedidos.size,
    conFaltante: lista.filter((p) => p.faltante > 0).length,
  };
}
