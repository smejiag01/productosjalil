/** @jest-environment node */
import { NextRequest } from "next/server";

let pedido: Record<string, unknown> | null;
const actualizaciones: unknown[] = [];

jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("@vercel/blob", () => ({
  put: jest.fn(async () => ({ url: "https://blob/entregas/nueva.jpg" })),
  del: jest.fn(async () => undefined),
}));
jest.mock("sharp", () => () => ({ rotate: () => ({ resize: () => ({ jpeg: () => ({ toBuffer: async () => Buffer.from("jpg") }) }) }) }));
jest.mock("@/lib/prisma", () => ({
  prisma: {
    pedidos: {
      findUnique: jest.fn(async () => pedido),
      update: jest.fn(async (a: unknown) => { actualizaciones.push(a); return {}; }),
    },
  },
}));

import { getServerSession } from "next-auth";
import { del, put } from "@vercel/blob";
import { POST } from "../../app/api/pedidos/[id]/foto-entrega/route";

const sesion = getServerSession as jest.Mock;

async function subir(archivo?: File) {
  const form = new FormData();
  if (archivo) form.append("foto", archivo);
  const res = await POST(new NextRequest("http://x/api", { method: "POST", body: form }), { params: Promise.resolve({ id: "p1" }) });
  return { status: res.status, json: await res.json() };
}
const jpg = () => new File(["x"], "f.jpg", { type: "image/jpeg" });

beforeEach(() => {
  actualizaciones.length = 0;
  jest.clearAllMocks();
  pedido = { id: "p1", estado: "entregado", foto_entrega_url: null, ruta: { repartidor_id: "rep1" } };
  sesion.mockResolvedValue({ user: { id: "rep1", rol: "repartidor" } });
});

describe("POST foto-entrega", () => {
  it("el repartidor de la ruta guarda la foto", async () => {
    const r = await subir(jpg());
    expect(r.status).toBe(200);
    expect(actualizaciones).toEqual([{ where: { id: "p1" }, data: { foto_entrega_url: "https://blob/entregas/nueva.jpg" } }]);
    expect(put).toHaveBeenCalledTimes(1);
    expect(del).not.toHaveBeenCalled();
  });
  it("reemplaza la foto anterior y la borra del almacenamiento", async () => {
    pedido = { ...pedido!, foto_entrega_url: "https://blob/entregas/vieja.jpg" };
    await subir(jpg());
    expect(del).toHaveBeenCalledWith("https://blob/entregas/vieja.jpg");
  });
  it("otro repartidor no puede", async () => {
    sesion.mockResolvedValue({ user: { id: "otro", rol: "repartidor" } });
    expect((await subir(jpg())).status).toBe(403);
    expect(put).not.toHaveBeenCalled();
  });
  it("un vendedor o alguien sin sesión no puede", async () => {
    sesion.mockResolvedValue({ user: { id: "v", rol: "vendedor" } });
    expect((await subir(jpg())).status).toBe(403);
    sesion.mockResolvedValue(null);
    expect((await subir(jpg())).status).toBe(401);
  });
  it("el coordinador sí puede aunque no sea de la ruta", async () => {
    sesion.mockResolvedValue({ user: { id: "c", rol: "coordinador" } });
    expect((await subir(jpg())).status).toBe(200);
  });
  it("solo en pedidos entregados", async () => {
    pedido = { ...pedido!, estado: "confirmado" };
    expect((await subir(jpg())).status).toBe(409);
  });
  it("rechaza archivos que no son imagen, vacíos y demasiado pesados", async () => {
    expect((await subir(new File(["x"], "a.pdf", { type: "application/pdf" }))).status).toBe(400);
    expect((await subir()).status).toBe(400);
    const grande = new File([new Uint8Array(4 * 1024 * 1024 + 1)], "g.jpg", { type: "image/jpeg" });
    expect((await subir(grande)).status).toBe(400);
  });
  it("pedido inexistente", async () => {
    pedido = null;
    expect((await subir(jpg())).status).toBe(404);
  });
});
