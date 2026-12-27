import { agregarOperacion, aplicarCola, clasificarRespuesta, quitarResueltas, type OperacionEntrega } from "@/lib/repartidor-cola";

const op = (o: Partial<OperacionEntrega>): OperacionEntrega => ({ op_id: "o1", pedido_id: "p1", estado: "entregado", forma_pago: "contado", creada_at: "2026-12-28T10:00:00Z", tiene_foto: false, estado_enviado: false, ...o });

describe("clasificarRespuesta", () => {
  it("sin respuesta, errores del servidor y sesión vencida se reintentan", () => {
    expect(clasificarRespuesta(null, false)).toBe("reintentar");
    expect(clasificarRespuesta(500, false)).toBe("reintentar");
    expect(clasificarRespuesta(503, false)).toBe("reintentar");
    expect(clasificarRespuesta(401, false)).toBe("reintentar");
    expect(clasificarRespuesta(429, false)).toBe("reintentar");
  });
  it("éxito es ok y los demás rechazos son definitivos", () => {
    expect(clasificarRespuesta(200, true)).toBe("ok");
    expect(clasificarRespuesta(422, false)).toBe("descartar");
    expect(clasificarRespuesta(403, false)).toBe("descartar");
    expect(clasificarRespuesta(404, false)).toBe("descartar");
    expect(clasificarRespuesta(400, false)).toBe("descartar");
  });
});

describe("cola", () => {
  it("la operación nueva de un pedido reemplaza a la anterior y las demás conservan el orden", () => {
    let c = agregarOperacion([], op({ op_id: "a", pedido_id: "p1" }));
    c = agregarOperacion(c, op({ op_id: "b", pedido_id: "p2" }));
    c = agregarOperacion(c, op({ op_id: "c", pedido_id: "p1", estado: "devuelto" }));
    expect(c.map((o) => o.op_id)).toEqual(["b", "c"]);
  });
  it("quitarResueltas deja solo las pendientes", () => {
    const c = [op({ op_id: "a" }), op({ op_id: "b", pedido_id: "p2" })];
    expect(quitarResueltas(c, new Set(["a"])).map((o) => o.op_id)).toEqual(["b"]);
  });
});

describe("aplicarCola", () => {
  const e = (id: string) => ({ id, estado: "confirmado", total: 1000, formaPago: null, items: [{ id: "i1", cantidad: 10, precio: 100, devuelta: 0 }] });

  it("muestra entregado con la forma de pago y marca pendiente de envío", () => {
    const [r] = aplicarCola([e("p1")], [op({})]);
    expect(r).toMatchObject({ estado: "entregado", formaPago: "contado", total: 1000, pendienteEnvio: true });
  });
  it("entrega parcial recalcula el total con lo que sí se entregó", () => {
    const [r] = aplicarCola([e("p1")], [op({ devoluciones: [{ item_id: "i1", cantidad: 4 }] })]);
    expect(r.total).toBe(600);
    expect(r.items[0].devuelta).toBe(4);
  });
  it("devuelto", () => {
    expect(aplicarCola([e("p1")], [op({ estado: "devuelto" })])[0].estado).toBe("devuelto");
  });
  it("sin operación, queda igual y no pendiente", () => {
    expect(aplicarCola([e("p9")], [op({})])[0]).toMatchObject({ estado: "confirmado", pendienteEnvio: false });
  });
  it("si el estado ya llegó al servidor solo queda pendiente la foto", () => {
    const [r] = aplicarCola([{ ...e("p1"), estado: "entregado" }], [op({ estado_enviado: true, tiene_foto: true })]);
    expect(r).toMatchObject({ estado: "entregado", pendienteEnvio: true });
  });
});
