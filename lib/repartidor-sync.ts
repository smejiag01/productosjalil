import { clasificarRespuesta, quitarResueltas, type OperacionEntrega, type Veredicto } from "./repartidor-cola";

/**
 * Parte del navegador de la cola sin señal del repartidor: guarda la cola y
 * las fotos pendientes en el celular y las envía al servidor. Todo acceso a
 * localStorage va en try/catch (modo privado, almacenamiento lleno).
 */

const claveCola = (usuarioId: string) => `pj_repartidor_cola_v1:${usuarioId}`;
const claveFoto = (opId: string) => `pj_repartidor_foto_v1:${opId}`;

export function leerCola(usuarioId: string): OperacionEntrega[] {
  try {
    const datos = JSON.parse(localStorage.getItem(claveCola(usuarioId)) ?? "[]");
    return Array.isArray(datos) ? datos : [];
  } catch {
    return [];
  }
}

/** false si el celular no pudo guardar la cola (almacenamiento lleno o bloqueado). */
export function guardarCola(usuarioId: string, cola: OperacionEntrega[]): boolean {
  try {
    localStorage.setItem(claveCola(usuarioId), JSON.stringify(cola));
    return true;
  } catch {
    return false;
  }
}

/** Guarda la foto (ya reducida) como texto; false si no cabe. */
export async function guardarFoto(opId: string, foto: File): Promise<boolean> {
  try {
    const url = await new Promise<string>((ok, mal) => {
      const lector = new FileReader();
      lector.onload = () => ok(String(lector.result));
      lector.onerror = () => mal(lector.error);
      lector.readAsDataURL(foto);
    });
    localStorage.setItem(claveFoto(opId), url);
    return true;
  } catch {
    return false;
  }
}

export function borrarFoto(opId: string): void {
  try {
    localStorage.removeItem(claveFoto(opId));
  } catch {
    /* nada que borrar */
  }
}

export interface ResultadoEnvio {
  veredicto: Veredicto;
  error?: string;
}

/** Envía el cambio de estado. Un fallo de red devuelve "reintentar". */
export async function enviarEstado(op: OperacionEntrega): Promise<ResultadoEnvio> {
  try {
    const res = await fetch(`/api/pedidos/${op.pedido_id}/estado`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        estado: op.estado,
        ...(op.forma_pago ? { forma_pago: op.forma_pago } : {}),
        ...(op.devoluciones?.length ? { devoluciones: op.devoluciones } : {}),
        ...(op.motivo ? { motivo: op.motivo } : {}),
      }),
    });
    const json = await res.json().catch(() => ({}));
    return { veredicto: clasificarRespuesta(res.status, !!json.success), error: json.error };
  } catch {
    return { veredicto: "reintentar" };
  }
}

/** Sube la foto guardada en el celular. Si ya no está, se da por resuelta. */
export async function enviarFotoGuardada(op: OperacionEntrega): Promise<ResultadoEnvio> {
  let url: string | null = null;
  try {
    url = localStorage.getItem(claveFoto(op.op_id));
  } catch {
    /* sin acceso */
  }
  if (!url) return { veredicto: "ok" };
  try {
    const blob = await (await fetch(url)).blob();
    const form = new FormData();
    form.append("foto", new File([blob], "entrega.jpg", { type: blob.type || "image/jpeg" }));
    const res = await fetch(`/api/pedidos/${op.pedido_id}/foto-entrega`, { method: "POST", body: form });
    const json = await res.json().catch(() => ({}));
    return { veredicto: clasificarRespuesta(res.status, !!json.success), error: json.error };
  } catch {
    return { veredicto: "reintentar" };
  }
}

export interface InformeSincronizacion {
  cola: OperacionEntrega[];
  /** Operaciones que el servidor rechazó y se descartaron, para avisar al repartidor */
  rechazadas: { pedido_id: string; error: string }[];
  /** Cuántas operaciones se enviaron del todo en esta pasada */
  enviadas: number;
}

/**
 * Envía la cola en orden. Se detiene en el primer fallo de red para no
 * saltarse el orden; los rechazos definitivos se descartan y se reportan.
 */
export async function sincronizarCola(usuarioId: string): Promise<InformeSincronizacion> {
  const resueltas = new Set<string>();
  const rechazadas: InformeSincronizacion["rechazadas"] = [];
  const actualizadas = new Map<string, OperacionEntrega>();
  let enviadas = 0;

  for (const op of leerCola(usuarioId)) {
    let actual = op;
    if (!actual.estado_enviado) {
      const r = await enviarEstado(actual);
      if (r.veredicto === "reintentar") break;
      if (r.veredicto === "descartar") {
        rechazadas.push({ pedido_id: op.pedido_id, error: r.error ?? "El servidor no aceptó el cambio" });
        borrarFoto(op.op_id);
        resueltas.add(op.op_id);
        continue;
      }
      actual = { ...actual, estado_enviado: true };
      actualizadas.set(op.op_id, actual);
    }
    if (actual.tiene_foto) {
      const f = await enviarFotoGuardada(actual);
      if (f.veredicto === "reintentar") break;
      if (f.veredicto === "descartar") rechazadas.push({ pedido_id: op.pedido_id, error: `La entrega se registró, pero la foto no: ${f.error ?? "error desconocido"}` });
      borrarFoto(op.op_id);
    }
    resueltas.add(op.op_id);
    enviadas += 1;
  }

  // Se vuelve a leer la cola: pudo crecer mientras se enviaba.
  const cola = quitarResueltas(leerCola(usuarioId), resueltas).map((o) => actualizadas.get(o.op_id) ?? o);
  guardarCola(usuarioId, cola);
  return { cola, rechazadas, enviadas };
}
