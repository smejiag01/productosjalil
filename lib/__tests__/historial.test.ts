import { diferencias, resumenDiferencias, valorLegible } from "@/lib/historial";

describe("valorLegible", () => {
  it("normaliza vacíos, booleanos, fechas y números tipo Decimal", () => {
    expect(valorLegible(null)).toBeNull();
    expect(valorLegible("  ")).toBeNull();
    expect(valorLegible(true)).toBe("Sí");
    expect(valorLegible(new Date("2026-12-26T10:00:00Z"))).toBe("2026-12-26");
    expect(valorLegible({ toString: () => "22300.00" })).toBe("22300.00");
    expect(valorLegible(5)).toBe("5");
  });
});

describe("diferencias", () => {
  const campos = { nombre: "Nombre", precio_base: "Precio base", activo: "Activo" };
  it("solo reporta lo que cambió y está en la lista", () => {
    const d = diferencias({ nombre: "A", precio_base: { toString: () => "100" }, activo: true, otro: 1 }, { nombre: "A", precio_base: 150, activo: false, otro: 2 }, campos);
    expect(d).toEqual([
      { campo: "precio_base", etiqueta: "Precio base", antes: "100", despues: "150" },
      { campo: "activo", etiqueta: "Activo", antes: "Sí", despues: "No" },
    ]);
  });
  it("ignora campos que el cambio no trae y trata vacío igual a nulo", () => {
    expect(diferencias({ nombre: "A", activo: true }, { nombre: "A" }, campos)).toEqual([]);
    expect(diferencias({ nombre: null }, { nombre: "" }, campos)).toEqual([]);
  });
});

describe("resumenDiferencias", () => {
  it("resume y recorta", () => {
    const d = [1, 2, 3, 4].map((i) => ({ campo: `c${i}`, etiqueta: `C${i}`, antes: "a", despues: null }));
    expect(resumenDiferencias(d, 2)).toBe("C1: a → — · C2: a → — · y 2 más");
  });
});
