import { etiquetaPago, marcasDePago } from "@/lib/pagos";

describe("pagos", () => {
  it("marca la X en la columna que corresponde", () => {
    expect(marcasDePago("contado")).toEqual(["X", "", ""]);
    expect(marcasDePago("credito")).toEqual(["", "X", ""]);
    expect(marcasDePago("transferencia")).toEqual(["", "", "X"]);
  });
  it("sin pago registrado deja las casillas vacías", () => {
    expect(marcasDePago(null)).toEqual(["", "", ""]);
    expect(marcasDePago("otra")).toEqual(["", "", ""]);
  });
  it("etiquetas legibles", () => {
    expect(etiquetaPago("credito")).toBe("Crédito");
    expect(etiquetaPago(null)).toBeNull();
    expect(etiquetaPago("x")).toBeNull();
  });
});
