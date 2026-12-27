import { calcularCartera, diasEntre, esquemaAbono, tramoDe } from "@/lib/cartera";

const id = "6c4ac07a-92d4-4be7-a70b-d34934263393";

describe("tramoDe / diasEntre", () => {
  it("clasifica por antigüedad", () => {
    expect([0, 30, 31, 60, 61, 90, 91, 400].map(tramoDe)).toEqual(["0-30", "0-30", "31-60", "31-60", "61-90", "61-90", "90+", "90+"]);
  });
  it("cuenta días entre fechas y nunca da negativo", () => {
    expect(diasEntre("2026-12-01", "2026-12-26")).toBe(25);
    expect(diasEntre("2026-12-26", "2026-12-01")).toBe(0);
  });
});

describe("calcularCartera", () => {
  const hoy = "2026-12-26";
  const facturas = [
    { id: "b", fecha: "2026-11-20", total: 200 },
    { id: "a", fecha: "2026-09-01", total: 100 },
    { id: "c", fecha: "2026-12-20", total: 50 },
  ];

  it("sin abonos, todo está pendiente", () => {
    const r = calcularCartera(facturas, [], hoy);
    expect(r.saldo).toBe(350);
    expect(r.pendientes.map((p) => p.id)).toEqual(["a", "b", "c"]);
    expect(r.porTramo).toEqual({ "0-30": 50, "31-60": 200, "61-90": 0, "90+": 100 });
    expect(r.diasMasAntigua).toBe(116);
  });

  it("los abonos pagan primero la factura más antigua", () => {
    const r = calcularCartera(facturas, [60, 70], hoy);
    expect(r.saldo).toBe(220);
    expect(r.pendientes.map((p) => [p.id, p.pendiente])).toEqual([["b", 170], ["c", 50]]);
    expect(r.diasMasAntigua).toBe(36);
  });

  it("un abono parcial deja pendiente el resto de esa factura", () => {
    const r = calcularCartera(facturas, [150], hoy);
    expect(r.pendientes.map((p) => [p.id, p.pendiente])).toEqual([["b", 150], ["c", 50]]);
  });

  it("si abonó de más queda saldo a favor y nada pendiente", () => {
    const r = calcularCartera(facturas, [400], hoy);
    expect(r.saldo).toBe(-50);
    expect(r.pendientes).toEqual([]);
    expect(r.diasMasAntigua).toBe(0);
  });

  it("sin facturas ni abonos todo es cero", () => {
    const r = calcularCartera([], [], hoy);
    expect(r.saldo).toBe(0);
    expect(r.pendientes).toEqual([]);
  });
});

describe("esquemaAbono", () => {
  const base = { cliente_id: id, valor: 50000, fecha: "2026-12-26", medio: "efectivo" as const };
  it("acepta un abono válido", () => {
    expect(esquemaAbono.safeParse(base).success).toBe(true);
  });
  it("rechaza valor cero o negativo, medio desconocido y fecha mal escrita", () => {
    expect(esquemaAbono.safeParse({ ...base, valor: 0 }).success).toBe(false);
    expect(esquemaAbono.safeParse({ ...base, valor: -5 }).success).toBe(false);
    expect(esquemaAbono.safeParse({ ...base, medio: "cheque" }).success).toBe(false);
    expect(esquemaAbono.safeParse({ ...base, fecha: "26/12/2026" }).success).toBe(false);
  });
});
