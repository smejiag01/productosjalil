import { ahoraEnColombia, esFueraDeHora, horaLegible, normalizarHora } from "@/lib/hora-limite";

// 2026-12-28 18:00 en Colombia = 23:00 UTC
const lunes6pm = new Date("2026-12-28T23:00:00Z");
const lunes10am = new Date("2026-12-28T15:00:00Z");

describe("normalizarHora", () => {
  it("acepta formatos válidos y rechaza los demás", () => {
    expect(normalizarHora("5:00")).toBe("05:00");
    expect(normalizarHora(" 17:30 ")).toBe("17:30");
    expect(normalizarHora("24:00")).toBeNull();
    expect(normalizarHora("12:60")).toBeNull();
    expect(normalizarHora("tarde")).toBeNull();
    expect(normalizarHora(null)).toBeNull();
  });
});

describe("ahoraEnColombia", () => {
  it("convierte de UTC a hora de Colombia, también al cruzar de día", () => {
    expect(ahoraEnColombia(lunes6pm)).toEqual({ fecha: "2026-12-28", hora: "18:00" });
    expect(ahoraEnColombia(new Date("2026-12-29T03:00:00Z"))).toEqual({ fecha: "2026-12-28", hora: "22:00" });
  });
});

describe("esFueraDeHora", () => {
  it("después de la hora y para mañana: fuera de hora", () => {
    expect(esFueraDeHora("2026-12-29", "17:00", lunes6pm)).toBe(true);
  });
  it("antes de la hora: a tiempo", () => {
    expect(esFueraDeHora("2026-12-29", "17:00", lunes10am)).toBe(false);
  });
  it("justo a la hora ya cuenta como fuera", () => {
    expect(esFueraDeHora("2026-12-29", "18:00", lunes6pm)).toBe(true);
  });
  it("entregas más lejanas no se ven afectadas", () => {
    expect(esFueraDeHora("2026-12-31", "17:00", lunes6pm)).toBe(false);
  });
  it("sin hora configurada usa 5:00 p. m.", () => {
    expect(esFueraDeHora("2026-12-29", null, lunes6pm)).toBe(true);
    expect(esFueraDeHora("2026-12-29", "basura", lunes10am)).toBe(false);
  });
});

describe("horaLegible", () => {
  it("formato de 12 horas", () => {
    expect(horaLegible("17:00")).toBe("5:00 p. m.");
    expect(horaLegible("08:30")).toBe("8:30 a. m.");
    expect(horaLegible("12:00")).toBe("12:00 p. m.");
    expect(horaLegible("00:15")).toBe("12:15 a. m.");
  });
});
