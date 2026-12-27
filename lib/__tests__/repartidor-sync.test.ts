/** @jest-environment node */
import { guardarCola, leerCola, sincronizarCola } from "@/lib/repartidor-sync";
import type { OperacionEntrega } from "@/lib/repartidor-cola";

const memoria = new Map<string, string>();
(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => memoria.get(k) ?? null,
  setItem: (k: string, v: string) => void memoria.set(k, v),
  removeItem: (k: string) => void memoria.delete(k),
} as Storage;

const op = (o: Partial<OperacionEntrega>): OperacionEntrega => ({ op_id: "o1", pedido_id: "p1", estado: "entregado", forma_pago: "contado", creada_at: "x", tiene_foto: false, estado_enviado: false, ...o });
const respuesta = (status: number, json: object) => ({ status, json: async () => json });

let fetchMock: jest.Mock;
beforeEach(() => {
  memoria.clear();
  fetchMock = jest.fn();
  (globalThis as unknown as { fetch: unknown }).fetch = fetchMock;
});

describe("sincronizarCola", () => {
  it("envía en orden y deja la cola vacía", async () => {
    guardarCola("u", [op({ op_id: "a", pedido_id: "p1" }), op({ op_id: "b", pedido_id: "p2", estado: "devuelto", forma_pago: undefined, motivo: "cerrado" })]);
    fetchMock.mockResolvedValue(respuesta(200, { success: true }));
    const r = await sincronizarCola("u");
    expect(r).toMatchObject({ enviadas: 2, rechazadas: [], cola: [] });
    expect(fetchMock.mock.calls.map((c) => c[0])).toEqual(["/api/pedidos/p1/estado", "/api/pedidos/p2/estado"]);
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ estado: "devuelto", motivo: "cerrado" });
    expect(leerCola("u")).toEqual([]);
  });

  it("sin señal se detiene y conserva todo en su orden", async () => {
    guardarCola("u", [op({ op_id: "a", pedido_id: "p1" }), op({ op_id: "b", pedido_id: "p2" })]);
    fetchMock.mockRejectedValue(new Error("offline"));
    const r = await sincronizarCola("u");
    expect(r.enviadas).toBe(0);
    expect(r.cola.map((o) => o.op_id)).toEqual(["a", "b"]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("un rechazo definitivo se descarta y se avisa, y sigue con las demás", async () => {
    guardarCola("u", [op({ op_id: "a", pedido_id: "p1" }), op({ op_id: "b", pedido_id: "p2" })]);
    fetchMock.mockResolvedValueOnce(respuesta(422, { success: false, error: 'No se puede cambiar de "cancelado" a "entregado"' })).mockResolvedValueOnce(respuesta(200, { success: true }));
    const r = await sincronizarCola("u");
    expect(r.rechazadas).toEqual([{ pedido_id: "p1", error: 'No se puede cambiar de "cancelado" a "entregado"' }]);
    expect(r.enviadas).toBe(1);
    expect(r.cola).toEqual([]);
  });

  it("si el estado llegó pero la foto no, conserva solo la foto pendiente y no repite el estado", async () => {
    memoria.set("pj_repartidor_foto_v1:a", "data:image/jpeg;base64,AAAA");
    guardarCola("u", [op({ op_id: "a", tiene_foto: true })]);
    fetchMock
      .mockResolvedValueOnce(respuesta(200, { success: true })) // estado
      .mockResolvedValueOnce({ blob: async () => new Blob(["x"], { type: "image/jpeg" }) }) // fetch(dataURL)
      .mockRejectedValueOnce(new Error("offline")); // subir foto
    const r1 = await sincronizarCola("u");
    expect(r1.cola).toHaveLength(1);
    expect(r1.cola[0].estado_enviado).toBe(true);
    expect(memoria.has("pj_repartidor_foto_v1:a")).toBe(true);

    fetchMock.mockClear();
    fetchMock.mockResolvedValueOnce({ blob: async () => new Blob(["x"], { type: "image/jpeg" }) }).mockResolvedValueOnce(respuesta(200, { success: true }));
    const r2 = await sincronizarCola("u");
    expect(r2.cola).toEqual([]);
    expect(fetchMock.mock.calls.some((c) => String(c[0]).endsWith("/estado"))).toBe(false);
    expect(memoria.has("pj_repartidor_foto_v1:a")).toBe(false);
  });

  it("conserva lo que se agregó a la cola mientras se enviaba", async () => {
    guardarCola("u", [op({ op_id: "a", pedido_id: "p1" })]);
    fetchMock.mockImplementation(async () => {
      guardarCola("u", [...leerCola("u"), op({ op_id: "nueva", pedido_id: "p9" })]);
      return respuesta(200, { success: true });
    });
    const r = await sincronizarCola("u");
    expect(r.cola.map((o) => o.op_id)).toEqual(["nueva"]);
  });
});
