import { prisma } from "./prisma";
import { hoyStr } from "./analiticas/periodos";
import { calcularCartera, type FacturaCredito, type ResultadoCartera } from "./cartera";

const aFecha = (d: Date) => d.toISOString().slice(0, 10);

export interface FilaCartera {
  cliente_id: string;
  nombre: string;
  telefono: string;
  ruta: string | null;
  cartera: ResultadoCartera;
}

/** Cartera de todos los clientes que alguna vez compraron a crédito (los que ya pagaron todo se omiten salvo `incluirAlDia`). */
export async function obtenerCarteraGeneral(incluirAlDia = false) {
  const hoy = hoyStr();
  const [pedidos, abonos] = await Promise.all([
    prisma.pedidos.findMany({
      where: { estado: "entregado", forma_pago: "credito" },
      select: { id: true, cliente_id: true, total: true, fecha_pedido: true },
    }),
    prisma.abonos_cartera.findMany({ select: { cliente_id: true, valor: true } }),
  ]);

  const facturas = new Map<string, FacturaCredito[]>();
  for (const p of pedidos) {
    const lista = facturas.get(p.cliente_id) ?? [];
    lista.push({ id: p.id, fecha: aFecha(p.fecha_pedido), total: Number(p.total) });
    facturas.set(p.cliente_id, lista);
  }
  const abonado = new Map<string, number[]>();
  for (const a of abonos) {
    const lista = abonado.get(a.cliente_id) ?? [];
    lista.push(Number(a.valor));
    abonado.set(a.cliente_id, lista);
  }

  const ids = Array.from(new Set([...facturas.keys(), ...abonado.keys()]));
  const clientes = await prisma.clientes.findMany({
    where: { id: { in: ids } },
    select: { id: true, nombre: true, telefono: true, ruta: { select: { nombre: true } } },
  });

  const filas: FilaCartera[] = clientes
    .map((c) => ({
      cliente_id: c.id,
      nombre: c.nombre,
      telefono: c.telefono,
      ruta: c.ruta?.nombre ?? null,
      cartera: calcularCartera(facturas.get(c.id) ?? [], abonado.get(c.id) ?? [], hoy),
    }))
    .filter((f) => incluirAlDia || f.cartera.saldo > 0)
    .sort((a, b) => b.cartera.saldo - a.cartera.saldo);

  const totales = filas.reduce(
    (t, f) => {
      t.saldo += Math.max(0, f.cartera.saldo);
      for (const k of Object.keys(f.cartera.porTramo) as (keyof ResultadoCartera["porTramo"])[]) t.porTramo[k] += f.cartera.porTramo[k];
      return t;
    },
    { saldo: 0, porTramo: { "0-30": 0, "31-60": 0, "61-90": 0, "90+": 0 } as ResultadoCartera["porTramo"] }
  );

  return { hoy, filas, totales };
}

/** Detalle de un cliente: su cartera, los abonos (más recientes primero) y las facturas a crédito. */
export async function obtenerCarteraCliente(clienteId: string) {
  const hoy = hoyStr();
  const cliente = await prisma.clientes.findUnique({
    where: { id: clienteId },
    select: { id: true, nombre: true, telefono: true, ruta: { select: { nombre: true } } },
  });
  if (!cliente) return null;

  const [pedidos, abonos] = await Promise.all([
    prisma.pedidos.findMany({
      where: { cliente_id: clienteId, estado: "entregado", forma_pago: "credito" },
      select: { id: true, total: true, fecha_pedido: true },
    }),
    prisma.abonos_cartera.findMany({
      where: { cliente_id: clienteId },
      orderBy: [{ fecha: "desc" }, { created_at: "desc" }],
      include: { usuario: { select: { nombre: true } } },
    }),
  ]);

  const cartera = calcularCartera(
    pedidos.map((p) => ({ id: p.id, fecha: aFecha(p.fecha_pedido), total: Number(p.total) })),
    abonos.map((a) => Number(a.valor)),
    hoy
  );

  return {
    hoy,
    cliente: { id: cliente.id, nombre: cliente.nombre, telefono: cliente.telefono, ruta: cliente.ruta?.nombre ?? null },
    cartera,
    abonos: abonos.map((a) => ({
      id: a.id,
      valor: Number(a.valor),
      fecha: aFecha(a.fecha),
      medio: a.medio,
      nota: a.nota,
      registradoPor: a.usuario?.nombre ?? null,
    })),
  };
}
