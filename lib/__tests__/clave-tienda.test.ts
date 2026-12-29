import { esClaveInicial, validarClaveNueva } from "@/lib/clave-tienda";

describe("esClaveInicial", () => {
  it("acepta el NIT tal cual, con puntos o con dígito de verificación", () => {
    expect(esClaveInicial("900123456", "900123456")).toBe(true);
    expect(esClaveInicial("900.123.456", "900123456")).toBe(true);
    expect(esClaveInicial("900123456-7", "900123456")).toBe(true);
  });
  it("rechaza otra cosa o un NIT vacío", () => {
    expect(esClaveInicial("otra", "900123456")).toBe(false);
    expect(esClaveInicial("", "")).toBe(false);
  });
});

describe("validarClaveNueva", () => {
  it("válida", () => expect(validarClaveNueva("carnes2026", "carnes2026", "900123456")).toBeNull());
  it("muy corta", () => expect(validarClaveNueva("abc", "abc", "900123456")).toMatch(/al menos 6/));
  it("no coincide", () => expect(validarClaveNueva("carnes2026", "carnes2027", "900123456")).toMatch(/no coinciden/));
  it("no puede ser el NIT", () => expect(validarClaveNueva("900123456", "900123456", "900123456")).toMatch(/distinta/));
  it("demasiado larga", () => expect(validarClaveNueva("a".repeat(73), "a".repeat(73), null)).toMatch(/72/));
});
