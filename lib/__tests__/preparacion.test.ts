import { armarHojaPreparacion, type LineaPreparacion } from "@/lib/preparacion";

const l = (o: Partial<LineaPreparacion>): LineaPreparacion => ({ producto_id: "p1", producto: "Chorizo", unidad: "ud", ruta_id: "r1", ruta: "Pereira", cantidad: 1, estado: "confirmado", pedido_id: "x", ...o });

describe("armarHojaPreparacion", () => {
  it("suma por producto y por ruta, y cuenta pedidos distintos", () => {
    const h = armarHojaPreparacion(
      [
        l({ cantidad: 5, pedido_id: "a" }),
        l({ cantidad: 3, pedido_id: "b", ruta_id: "r2", ruta: "Armenia" }),
        l({ producto_id: "p2", producto: "Tocineta", cantidad: 2, pedido_id: "a" }),
      ],
      new Map()
    );
    expect(h.totalPedidos).toBe(2);
    expect(h.rutas).toEqual([{ id: "r2", nombre: "Armenia", pedidos: 1 }, { id: "r1", nombre: "Pereira", pedidos: 1 }]);
    const chorizo = h.productos.find((p) => p.producto_id === "p1")!;
    expect(chorizo).toMatchObject({ total: 8, porEntregar: 8, porRuta: { r1: 5, r2: 3 }, stock: null, faltante: 0 });
  });

  it("ignora cancelados y devueltos", () => {
    const h = armarHojaPreparacion([l({ cantidad: 5, estado: "cancelado" }), l({ cantidad: 2, estado: "devuelto", pedido_id: "z" }), l({ cantidad: 1 })], new Map());
    expect(h.productos[0].total).toBe(1);
    expect(h.totalPedidos).toBe(1);
  });

  it("calcula el faltante contra el inventario solo con lo que está por entregar", () => {
    const h = armarHojaPreparacion(
      [l({ cantidad: 10, estado: "confirmado" }), l({ cantidad: 6, estado: "entregado", pedido_id: "y" })],
      new Map([["p1", 4]])
    );
    expect(h.productos[0]).toMatchObject({ total: 16, porEntregar: 10, stock: 4, faltante: 6 });
    expect(h.conFaltante).toBe(1);
  });

  it("sin faltante cuando alcanza, y los que faltan salen primero", () => {
    const h = armarHojaPreparacion(
      [l({ cantidad: 2 }), l({ producto_id: "p2", producto: "Aaa", cantidad: 9, pedido_id: "q" })],
      new Map([["p1", 50], ["p2", 1]])
    );
    expect(h.productos.map((p) => [p.producto, p.faltante])).toEqual([["Aaa", 8], ["Chorizo", 0]]);
  });

  it("un pedido sin ruta va a la columna Sin ruta", () => {
    const h = armarHojaPreparacion([l({ ruta_id: null, ruta: "" })], new Map());
    expect(h.rutas).toEqual([{ id: "sin-ruta", nombre: "Sin ruta", pedidos: 1 }]);
  });
});
