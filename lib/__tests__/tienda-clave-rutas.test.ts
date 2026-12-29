/** @jest-environment node */
import { NextRequest } from "next/server";
import { hash } from "bcryptjs";

let clientes: { id: string; credencial: { password_hash: string } | null }[] = [];
let credenciales: Record<string, string> = {};
const fallos: string[] = [];

jest.mock("@/lib/tienda-rate-limit", () => ({
  loginBloqueado: jest.fn(async () => false),
  registrarFalloLogin: jest.fn(async (_ip: string, nit: string) => void fallos.push(nit)),
  limpiarFallosNit: jest.fn(async () => undefined),
  obtenerIp: jest.fn(() => "1.1.1.1"),
}));
jest.mock("@/lib/tienda-session", () => ({
  COOKIE_SESION_TIENDA: "tienda_session",
  crearTokenSesion: jest.fn(async (id: string) => `token-${id}`),
  opcionesCookieSesion: jest.fn(() => ({})),
}));
jest.mock("@/lib/tienda-auth", () => ({ requireClienteSession: jest.fn(async () => ({ clienteId: "c1", error: null })) }));
jest.mock("@/lib/prisma", () => ({
  prisma: {
    clientes: {
      findMany: jest.fn(async () => clientes),
      findFirst: jest.fn(async () => ({ id: "c1", nit: "900123456", credencial: credenciales.c1 ? { password_hash: credenciales.c1 } : null })),
    },
    cliente_credenciales: {
      upsert: jest.fn(async (a: { create: { cliente_id: string; password_hash: string } }) => void (credenciales[a.create.cliente_id] = a.create.password_hash)),
    },
  },
}));

import { POST as login } from "../../app/api/tienda/auth/login/route";
import { POST as cambiar } from "../../app/api/tienda/auth/cambiar-clave/route";

const post = (handler: typeof login, body: object) =>
  handler(new NextRequest("http://x/api", { method: "POST", body: JSON.stringify(body), headers: { "Content-Type": "application/json" } }));

beforeEach(() => {
  clientes = [{ id: "c1", credencial: null }];
  credenciales = {};
  fallos.length = 0;
});

describe("login de la tienda con contraseña", () => {
  it("primer ingreso: la clave es el NIT y avisa que debe cambiarla", async () => {
    const r = await post(login, { nit: "900.123.456", password: "900123456" });
    const json = await r.json();
    expect(r.status).toBe(200);
    expect(json.data.debe_cambiar_clave).toBe(true);
  });
  it("primer ingreso con otra clave falla y cuenta el intento", async () => {
    const r = await post(login, { nit: "900123456", password: "otra" });
    expect(r.status).toBe(401);
    expect(fallos).toEqual(["900123456"]);
  });
  it("con contraseña propia, el NIT ya no sirve y la propia sí", async () => {
    clientes = [{ id: "c1", credencial: { password_hash: await hash("carnes2026", 4) } }];
    expect((await post(login, { nit: "900123456", password: "900123456" })).status).toBe(401);
    const ok = await post(login, { nit: "900123456", password: "carnes2026" });
    expect(ok.status).toBe(200);
    expect((await ok.json()).data.debe_cambiar_clave).toBe(false);
  });
  it("sin contraseña o NIT inexistente: rechazado", async () => {
    expect((await post(login, { nit: "900123456" })).status).toBe(400);
    clientes = [];
    expect((await post(login, { nit: "111", password: "111" })).status).toBe(401);
  });
});

describe("cambiar contraseña", () => {
  it("primer cambio sin pedir la actual, y luego el login con la nueva funciona", async () => {
    const r = await post(cambiar, { nueva: "carnes2026", confirmacion: "carnes2026" });
    expect(r.status).toBe(200);
    expect(credenciales.c1).toBeTruthy();
    expect(credenciales.c1).not.toContain("carnes2026");
  });
  it("rechaza el NIT como nueva contraseña, las que no coinciden y las cortas", async () => {
    expect((await post(cambiar, { nueva: "900123456", confirmacion: "900123456" })).status).toBe(400);
    expect((await post(cambiar, { nueva: "carnes2026", confirmacion: "otra1234" })).status).toBe(400);
    expect((await post(cambiar, { nueva: "abc", confirmacion: "abc" })).status).toBe(400);
    expect(credenciales.c1).toBeUndefined();
  });
  it("si ya tiene contraseña, exige la actual", async () => {
    credenciales.c1 = await hash("vieja123", 4);
    expect((await post(cambiar, { nueva: "nueva1234", confirmacion: "nueva1234" })).status).toBe(400);
    expect((await post(cambiar, { actual: "mala", nueva: "nueva1234", confirmacion: "nueva1234" })).status).toBe(400);
    expect((await post(cambiar, { actual: "vieja123", nueva: "nueva1234", confirmacion: "nueva1234" })).status).toBe(200);
  });
});
