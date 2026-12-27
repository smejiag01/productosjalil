import { clientesInactivos, compararPeriodos, rankear, resumirPeriodo, serieDiaria } from "@/lib/gerencia-comercial";

describe("serieDiaria", () => {
  it("rellena con ceros los días sin ventas y suma los del mismo día", () => {
    const s = serieDiaria([{ fecha: "2026-12-26", total: 100 }, { fecha: "2026-12-26", total: 50 }, { fecha: "2026-12-24", total: 10 }], "2026-12-26", 4);
    expect(s).toEqual([
      { fecha: "2026-12-23", total: 0, pedidos: 0 },
      { fecha: "2026-12-24", total: 10, pedidos: 1 },
      { fecha: "2026-12-25", total: 0, pedidos: 0 },
      { fecha: "2026-12-26", total: 150, pedidos: 2 },
    ]);
  });
});

describe("resumirPeriodo y compararPeriodos", () => {
  it("calcula ventas, ticket y clientes distintos", () => {
    const r = resumirPeriodo([{ cliente_id: "a", total: 100 }, { cliente_id: "a", total: 200 }, { cliente_id: "b", total: 300 }]);
    expect(r).toEqual({ ventas: 600, pedidos: 3, ticket: 200, clientes: 2 });
  });
  it("un periodo vacío da ceros sin dividir por cero", () => {
    expect(resumirPeriodo([])).toEqual({ ventas: 0, pedidos: 0, ticket: 0, clientes: 0 });
  });
  it("compara contra el periodo anterior", () => {
    const c = compararPeriodos({ ventas: 150, pedidos: 3, ticket: 50, clientes: 2 }, { ventas: 100, pedidos: 4, ticket: 25, clientes: 0 });
    expect(c.ventas).toEqual({ porcentaje: 50, sentido: "sube" });
    expect(c.pedidos).toEqual({ porcentaje: -25, sentido: "baja" });
    expect(c.clientes.sentido).toBe("sin_dato");
  });
});

describe("rankear", () => {
  it("agrupa por id, ordena por monto y calcula la participación", () => {
    const r = rankear([{ id: "a", nombre: "A", monto: 100 }, { id: "b", nombre: "B", monto: 300 }, { id: "a", nombre: "A", monto: 100 }, { id: "c", nombre: "C", monto: 100 }], 2);
    expect(r).toEqual([{ id: "b", nombre: "B", monto: 300, participacion: 50 }, { id: "a", nombre: "A", monto: 200, participacion: 33 }]);
  });
  it("lista vacía", () => {
    expect(rankear([])).toEqual([]);
  });
});

describe("clientesInactivos", () => {
  it("solo los que pasan del umbral, del más atrasado al menos", () => {
    const r = clientesInactivos(
      [
        { id: "1", nombre: "Reciente", ultimoPedido: "2026-12-20" },
        { id: "2", nombre: "Atrasado", ultimoPedido: "2026-10-01" },
        { id: "3", nombre: "Medio", ultimoPedido: "2026-11-20" },
        { id: "4", nombre: "Justo", ultimoPedido: "2026-12-05" },
      ],
      "2026-12-26"
    );
    expect(r.map((c) => [c.nombre, c.dias])).toEqual([["Atrasado", 86], ["Medio", 36]]);
  });
});
