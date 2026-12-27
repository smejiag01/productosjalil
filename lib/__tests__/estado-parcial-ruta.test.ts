/** @jest-environment node */
import { NextRequest } from "next/server";

const llamadas: { tabla: string; op: string; args: unknown }[] = [];
const pedidoBase = {
  id: "11111111-1111-4111-8111-111111111111",
  estado: "confirmado",
  total: 20000,
  total_original: null as number | null,
  ruta: { repartidor_id: "u1" },
  cliente: { nombre: "Cliente X", telefono: "573000000000" },
  items: [
    { id: "a1111111-1111-4111-8111-111111111111", producto_id: "p1", cantidad: 10, cantidad_devuelta: 0, precio_unitario: 1000 },
    { id: "b2222222-2222-4222-8222-222222222222", producto_id: "p2", cantidad: 4, cantidad_devuelta: 0, precio_unitario: 2500 },
  ],
};
let pedidoActual = pedidoBase;

jest.mock("next-auth", () => ({ getServerSession: jest.fn(async () => ({ user: { id: "u1", rol: "repartidor", name: "Rep" } })) }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("@/lib/historial-servidor", () => ({ registrarCambio: jest.fn(async () => undefined) }));
jest.mock("@/lib/notificaciones/notificarDespacho", () => ({ notificarDespachoWhatsApp: jest.fn(async () => undefined) }));
jest.mock("@/lib/prisma", () => {
  const registrar = (tabla: string, op: string) => (args: unknown) => {
    llamadas.push({ tabla, op, args });
    return { tabla, op, args };
  };
  return {
    prisma: {
      pedidos: { findUnique: jest.fn(async () => pedidoActual), update: registrar("pedidos", "update") },
      pedido_items: { update: registrar("pedido_items", "update") },
      inventario_items: {
        findMany: jest.fn(async () => [{ id: "i1", producto_id: "p1", stock_actual: 100 }, { id: "i2", producto_id: "p2", stock_actual: 50 }]),
        update: registrar("inventario_items", "update"),
      },
      inventario_movimientos: { create: registrar("inventario_movimientos", "create") },
      $transaction: jest.fn(async (ops: unknown[]) => ops),
    },
  };
});

import { getServerSession } from "next-auth";
import { PATCH } from "../../app/api/pedidos/[id]/estado/route";

async function llamar(body: object) {
  llamadas.length = 0;
  const req = new NextRequest("http://x/api/pedidos/1/estado", { method: "PATCH", body: JSON.stringify(body), headers: { "Content-Type": "application/json" } });
  const res = await PATCH(req, { params: Promise.resolve({ id: pedidoBase.id }) });
  return { status: res.status, json: await res.json() };
}
const A = pedidoBase.items[0].id;
const B = pedidoBase.items[1].id;

beforeEach(() => {
  pedidoActual = { ...pedidoBase };
});

describe("PATCH estado con entrega parcial", () => {
  it("descuenta lo devuelto del total, de las líneas y del inventario", async () => {
    const r = await llamar({ estado: "entregado", forma_pago: "credito", devoluciones: [{ item_id: A, cantidad: 3 }, { item_id: B, cantidad: 1 }] });
    expect(r.status).toBe(200);
    const pedido = llamadas.find((l) => l.tabla === "pedidos")!.args as { data: Record<string, unknown> };
    expect(pedido.data).toMatchObject({ estado: "entregado", forma_pago: "credito", total: 14500, total_original: 20000 });
    const items = llamadas.filter((l) => l.tabla === "pedido_items").map((l) => (l.args as { where: { id: string }; data: unknown }));
    expect(items).toContainEqual({ where: { id: A }, data: { cantidad: 7, subtotal: 7000, cantidad_devuelta: 3 } });
    expect(items).toContainEqual({ where: { id: B }, data: { cantidad: 3, subtotal: 7500, cantidad_devuelta: 1 } });
    // Salen del inventario solo las unidades entregadas (7 y 3)
    const salidas = llamadas.filter((l) => l.tabla === "inventario_movimientos").map((l) => (l.args as { data: { item_id: string; cantidad: number } }).data);
    expect(salidas).toEqual(expect.arrayContaining([expect.objectContaining({ item_id: "i1", cantidad: 7 }), expect.objectContaining({ item_id: "i2", cantidad: 3 })]));
  });

  it("sin devoluciones entrega todo y no toca las líneas", async () => {
    const r = await llamar({ estado: "entregado", forma_pago: "contado" });
    expect(r.status).toBe(200);
    expect(llamadas.some((l) => l.tabla === "pedido_items")).toBe(false);
    const pedido = llamadas.find((l) => l.tabla === "pedidos")!.args as { data: Record<string, unknown> };
    expect(pedido.data.total).toBeUndefined();
    const salidas = llamadas.filter((l) => l.tabla === "inventario_movimientos").map((l) => (l.args as { data: { cantidad: number } }).data.cantidad);
    expect(salidas.sort()).toEqual([10, 4].sort());
  });

  it("rechaza devolver todo y no cambia nada", async () => {
    const r = await llamar({ estado: "entregado", forma_pago: "credito", devoluciones: [{ item_id: A, cantidad: 10 }, { item_id: B, cantidad: 4 }] });
    expect(r.status).toBe(400);
    expect(r.json.error).toMatch(/marca el pedido como devuelto/);
    expect(llamadas.some((l) => l.tabla === "pedidos" && l.op === "update")).toBe(false);
  });

  it("reintento sin señal: si el pedido ya está en ese estado responde éxito sin tocar nada", async () => {
    pedidoActual = { ...pedidoBase, estado: "entregado" };
    const r = await llamar({ estado: "entregado", forma_pago: "contado" });
    expect(r.status).toBe(200);
    expect(r.json.data.ya_registrado).toBe(true);
    expect(llamadas).toEqual([]);
  });

  it("al deshacer una entrega parcial el pedido vuelve a como se pidió", async () => {
    pedidoActual = {
      ...pedidoBase,
      estado: "entregado",
      total: 14500,
      total_original: 20000,
      items: [
        { ...pedidoBase.items[0], cantidad: 7, cantidad_devuelta: 3 },
        { ...pedidoBase.items[1], cantidad: 3, cantidad_devuelta: 1 },
      ],
    };
    // Deshacer una entrega es solo del administrador
    (getServerSession as jest.Mock).mockResolvedValueOnce({ user: { id: "adm", rol: "admin", name: "Admin" } });
    const r = await llamar({ estado: "confirmado" });
    expect(r.status).toBe(200);
    const pedido = llamadas.find((l) => l.tabla === "pedidos")!.args as { data: Record<string, unknown> };
    expect(pedido.data).toMatchObject({ estado: "confirmado", total: 20000, total_original: null, forma_pago: null });
    const items = llamadas.filter((l) => l.tabla === "pedido_items").map((l) => l.args);
    expect(items).toContainEqual({ where: { id: A }, data: { cantidad: 10, subtotal: 10000, cantidad_devuelta: 0 } });
    expect(items).toContainEqual({ where: { id: B }, data: { cantidad: 4, subtotal: 10000, cantidad_devuelta: 0 } });
    // Las unidades entregadas (7 y 3) vuelven al inventario
    const entradas = llamadas.filter((l) => l.tabla === "inventario_movimientos").map((l) => (l.args as { data: { tipo: string; item_id: string; cantidad: number; cantidad_nueva: number } }).data);
    expect(entradas).toEqual(expect.arrayContaining([
      expect.objectContaining({ tipo: "entrada", item_id: "i1", cantidad: 7, cantidad_nueva: 107 }),
      expect.objectContaining({ tipo: "entrada", item_id: "i2", cantidad: 3, cantidad_nueva: 53 }),
    ]));
  });
});
