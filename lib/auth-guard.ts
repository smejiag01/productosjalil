import { timingSafeEqual } from "node:crypto";
import { getServerSession, type Session } from "next-auth";
import { NextResponse } from "next/server";
import { authOptions } from "./auth";
import { esOperacion } from "./permisos";

type ResultadoGuardia =
  | { session: Session; error: null }
  | { session: null; error: NextResponse };

/**
 * Exige una sesión autenticada (cualquier rol). Úsalo para endpoints que
 * un usuario logueado puede usar sobre sus propios datos (ej. su cuenta),
 * validando el filtrado de propiedad dentro del propio handler.
 */
export async function requireSession(): Promise<ResultadoGuardia> {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    return {
      session: null,
      error: NextResponse.json({ success: false, error: "No autenticado" }, { status: 401 }),
    };
  }
  return { session, error: null };
}

/**
 * Exige una sesión autenticada con rol='admin'. Úsalo en todos los
 * endpoints administrativos (clientes, productos, rutas, analiticas, etc.)
 * para que un repartidor no pueda invocarlos directamente aunque tenga
 * una sesión válida.
 */
export async function requireAdmin(): Promise<ResultadoGuardia> {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    return {
      session: null,
      error: NextResponse.json({ success: false, error: "No autenticado" }, { status: 401 }),
    };
  }
  if (session.user.rol !== "admin") {
    return {
      session: null,
      error: NextResponse.json({ success: false, error: "No autorizado" }, { status: 403 }),
    };
  }
  return { session, error: null };
}

/**
 * Exige rol admin o coordinador: atención a clientes, pedidos y rutas. Lo que
 * sea exclusivo del administrador dentro de estos endpoints se valida en el
 * propio handler.
 */
export async function requireOperacion(): Promise<ResultadoGuardia> {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    return {
      session: null,
      error: NextResponse.json({ success: false, error: "No autenticado" }, { status: 401 }),
    };
  }
  if (!esOperacion(session.user.rol)) {
    return {
      session: null,
      error: NextResponse.json({ success: false, error: "No autorizado" }, { status: 403 }),
    };
  }
  return { session, error: null };
}

/**
 * Compara un secreto recibido contra el esperado en tiempo constante, para no
 * filtrar por tiempo de respuesta cuántos caracteres iniciales coinciden.
 */
export function secretosIguales(
  recibido: string | null | undefined,
  esperado: string | undefined
): boolean {
  if (!recibido || !esperado) return false;
  const a = Buffer.from(recibido);
  const b = Buffer.from(esperado);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/** Header + variable de entorno usados por n8n para llamar endpoints sin sesión de dashboard. */
export function esApiKeyValida(request: Request, envVar: string): boolean {
  return secretosIguales(request.headers.get("x-api-key"), process.env[envVar]);
}

/** Exige una sesión con rol='vendedor' (app de visitas). */
export async function requireVendedor(): Promise<ResultadoGuardia> {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    return {
      session: null,
      error: NextResponse.json({ success: false, error: "No autenticado" }, { status: 401 }),
    };
  }
  if (session.user.rol !== "vendedor") {
    return {
      session: null,
      error: NextResponse.json({ success: false, error: "No autorizado" }, { status: 403 }),
    };
  }
  return { session, error: null };
}
