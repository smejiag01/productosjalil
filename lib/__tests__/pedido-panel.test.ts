import { esquemaPedidoPanel, notaDePanel, validarFechaPanel } from "@/lib/pedido-panel";

const id = "6c4ac07a-92d4-4be7-a70b-d34934263393";

describe("validarFechaPanel", () => {
  const hoy = "2026-12-26";
  it("acepta hoy y los próximos días", () => {
    expect(validarFechaPanel("2026-12-26", hoy)).toBeNull();
    expect(validarFechaPanel("2027-01-15", hoy)).toBeNull();
  });
  it("rechaza el pasado, fechas inexistentes y más de 60 días", () => {
    expect(validarFechaPanel("2026-12-25", hoy)).toMatch(/anterior a hoy/);
    expect(validarFechaPanel("2026-02-31", hoy)).toMatch(/inválida/);
    expect(validarFechaPanel("2027-03-01", hoy)).toMatch(/60 días/);
  });
});

describe("notaDePanel", () => {
  it("deja constancia de quién tomó el pedido", () => {
    expect(notaDePanel("Ana", "Entregar por la portería")).toBe("[Panel · Ana] Entregar por la portería");
    expect(notaDePanel("Ana", "  ")).toBe("[Panel · Ana] Pedido tomado por el personal.");
    expect(notaDePanel("", null)).toBe("[Panel · personal] Pedido tomado por el personal.");
  });
});

describe("esquemaPedidoPanel", () => {
  const base = { cliente_id: id, fecha_entrega: "2026-12-30", items: [{ producto_id: id, cantidad: 3 }] };
  it("acepta un pedido válido, con o sin nota y sede", () => {
    expect(esquemaPedidoPanel.safeParse(base).success).toBe(true);
    expect(esquemaPedidoPanel.safeParse({ ...base, sede_id: null, notas: " hola " }).data?.notas).toBe("hola");
  });
  it("exige al menos un producto y cantidades positivas", () => {
    expect(esquemaPedidoPanel.safeParse({ ...base, items: [] }).success).toBe(false);
    expect(esquemaPedidoPanel.safeParse({ ...base, items: [{ producto_id: id, cantidad: 0 }] }).success).toBe(false);
    expect(esquemaPedidoPanel.safeParse({ ...base, cliente_id: "x" }).success).toBe(false);
  });
});
