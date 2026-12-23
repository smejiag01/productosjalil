import { estadoRuta, horaColombia, ordenarAlertas, porcentaje, resumirCobro, rutaSaleEseDia, variacion } from "@/lib/gerencia";

describe("variacion", () => {
  it("calcula el cambio frente al periodo anterior", () => {
    expect(variacion(120, 100)).toEqual({ porcentaje: 20, sentido: "sube" });
    expect(variacion(80, 100)).toEqual({ porcentaje: -20, sentido: "baja" });
    expect(variacion(100, 100)).toEqual({ porcentaje: 0, sentido: "igual" });
  });
  it("no inventa un porcentaje si no hay con qué comparar", () => {
    expect(variacion(50, 0)).toEqual({ porcentaje: null, sentido: "sin_dato" });
    expect(variacion(0, 0)).toEqual({ porcentaje: null, sentido: "igual" });
  });
});

describe("estadoRuta", () => {
  const base = { total: 0, porConfirmar: 0, confirmados: 0, enReparto: 0, entregados: 0, devueltos: 0 };
  it("sin pedidos, por confirmar y sin despachar", () => {
    expect(estadoRuta(base)).toBe("sin_pedidos");
    expect(estadoRuta({ ...base, total: 3, porConfirmar: 3 })).toBe("por_confirmar");
    expect(estadoRuta({ ...base, total: 3, porConfirmar: 1, confirmados: 2 })).toBe("sin_despachar");
  });
  it("en reparto en cuanto sale o se resuelve algo", () => {
    expect(estadoRuta({ ...base, total: 3, enReparto: 3 })).toBe("en_reparto");
    expect(estadoRuta({ ...base, total: 3, confirmados: 2, entregados: 1 })).toBe("en_reparto");
  });
  it("completada cuando todo quedó entregado o devuelto", () => {
    expect(estadoRuta({ ...base, total: 3, entregados: 2, devueltos: 1 })).toBe("completada");
  });
});

describe("rutaSaleEseDia", () => {
  const semanal = { dias_semana: [2, 5], frecuencia: "semanal", fecha_base: null };
  it("respeta los días de la semana", () => {
    expect(rutaSaleEseDia(semanal, "2026-12-08")).toBe(true); // martes
    expect(rutaSaleEseDia(semanal, "2026-12-09")).toBe(false); // miércoles
  });
  it("las quincenales solo salen en su fase", () => {
    const q = { dias_semana: [2], frecuencia: "quincenal", fecha_base: new Date(Date.UTC(2026, 11, 1)) };
    expect(rutaSaleEseDia(q, "2026-12-01")).toBe(true);
    expect(rutaSaleEseDia(q, "2026-12-08")).toBe(false);
    expect(rutaSaleEseDia(q, "2026-12-15")).toBe(true);
  });
});

describe("resumirCobro", () => {
  it("separa por forma de pago y cuenta lo no registrado", () => {
    const c = resumirCobro([
      { total: 100, forma_pago: "contado" },
      { total: 50, forma_pago: "credito" },
      { total: 30, forma_pago: "transferencia" },
      { total: 20, forma_pago: null },
    ]);
    expect(c).toEqual({ contado: 100, credito: 50, transferencia: 30, sinRegistrar: 1, montoSinRegistrar: 20, entregados: 4 });
  });
});

describe("horaColombia", () => {
  it("escribe la hora de Colombia en 12 horas, igual en servidor y navegador", () => {
    expect(horaColombia("2026-12-23T16:57:00Z")).toBe("11:57 a. m.");
    expect(horaColombia("2026-12-23T05:05:00Z")).toBe("12:05 a. m.");
    expect(horaColombia("2026-12-23T17:00:00Z")).toBe("12:00 p. m.");
    expect(horaColombia("2026-12-23T23:30:00Z")).toBe("6:30 p. m.");
    expect(horaColombia(null)).toBe("—");
  });
});

describe("ordenarAlertas y porcentaje", () => {
  it("quita las que no tienen casos y pone primero lo urgente", () => {
    const a = (clave: string, tono: "danger" | "warn" | "info", cantidad: number) => ({ clave, titulo: clave, detalle: "", cantidad, tono, href: "/" });
    const r = ordenarAlertas([a("info", "info", 9), a("vacia", "danger", 0), a("warn", "warn", 2), a("rojo", "danger", 1)]);
    expect(r.map((x) => x.clave)).toEqual(["rojo", "warn", "info"]);
  });
  it("porcentaje", () => {
    expect(porcentaje(1, 3)).toBe(33);
    expect(porcentaje(0, 0)).toBe(0);
  });
});
