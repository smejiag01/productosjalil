import { calcularEntregaParcial } from "@/lib/devolucion-parcial";

const items = [
  { id: "a", cantidad: 10, precio_unitario: 1000 },
  { id: "b", cantidad: 4, precio_unitario: 2500 },
];

describe("calcularEntregaParcial", () => {
  it("sin devoluciones entrega todo", () => {
    const r = calcularEntregaParcial(items, []);
    expect(r).toEqual({ items: [{ id: "a", cantidad: 10, devuelta: 0, subtotal: 10000 }, { id: "b", cantidad: 4, devuelta: 0, subtotal: 10000 }], totalOriginal: 20000, totalEntregado: 20000, hayDevolucion: false });
  });
  it("descuenta lo que el cliente no recibió", () => {
    const r = calcularEntregaParcial(items, [{ item_id: "a", cantidad: 3 }, { item_id: "b", cantidad: 1 }]);
    expect(r).toMatchObject({ totalOriginal: 20000, totalEntregado: 14500, hayDevolucion: true });
    expect((r as { items: { id: string; cantidad: number; devuelta: number }[] }).items.map((i) => [i.id, i.cantidad, i.devuelta])).toEqual([["a", 7, 3], ["b", 3, 1]]);
  });
  it("acepta devolver un producto completo mientras reciba otro", () => {
    expect(calcularEntregaParcial(items, [{ item_id: "a", cantidad: 10 }])).toMatchObject({ totalEntregado: 10000, hayDevolucion: true });
  });
  it("rechaza devolver todo, más de lo pedido, repetidos y productos ajenos", () => {
    expect(calcularEntregaParcial(items, [{ item_id: "a", cantidad: 10 }, { item_id: "b", cantidad: 4 }])).toEqual({ error: "Si el cliente no recibió nada, marca el pedido como devuelto." });
    expect(calcularEntregaParcial(items, [{ item_id: "a", cantidad: 11 }])).toEqual({ error: "No se puede devolver más de lo que se pidió." });
    expect(calcularEntregaParcial(items, [{ item_id: "a", cantidad: 1 }, { item_id: "a", cantidad: 1 }])).toEqual({ error: "Un producto está repetido en la devolución." });
    expect(calcularEntregaParcial(items, [{ item_id: "zzz", cantidad: 1 }])).toEqual({ error: "La devolución incluye un producto que no es de este pedido." });
  });
  it("maneja cantidades con decimales sin errores de redondeo", () => {
    const r = calcularEntregaParcial([{ id: "k", cantidad: 2.5, precio_unitario: 33400 }], [{ item_id: "k", cantidad: 0.5 }]);
    expect(r).toMatchObject({ totalEntregado: 66800 });
  });
});
