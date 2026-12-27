/**
 * Reglas de la cola sin señal del repartidor (funciones puras, con tests).
 * Cuando no hay conexión, "Entregado" y "Devuelto" se guardan en el celular y
 * se envían solos al volver la señal, en el mismo orden en que se hicieron.
 */

export interface OperacionEntrega {
  /** Identifica la operación en el celular (no es el id del pedido) */
  op_id: string;
  pedido_id: string;
  estado: "entregado" | "devuelto";
  forma_pago?: string;
  devoluciones?: { item_id: string; cantidad: number }[];
  motivo?: string;
  creada_at: string;
  /** Hay una foto guardada en el celular esperando subirse */
  tiene_foto: boolean;
  /** El cambio de estado ya llegó al servidor; solo falta la foto */
  estado_enviado: boolean;
}

export type Veredicto = "ok" | "reintentar" | "descartar";

/**
 * Qué hacer según la respuesta del servidor. `status` es null si no hubo
 * respuesta (sin señal). Los errores del servidor (5xx) y la sesión vencida
 * (401) se reintentan; el resto de rechazos son definitivos.
 */
export function clasificarRespuesta(status: number | null, exito: boolean): Veredicto {
  if (status === null) return "reintentar";
  if (status >= 200 && status < 300 && exito) return "ok";
  if (status >= 500 || status === 401 || status === 408 || status === 429) return "reintentar";
  return "descartar";
}

/** Agrega una operación; si ya había una del mismo pedido, la nueva la reemplaza. */
export function agregarOperacion(cola: OperacionEntrega[], op: OperacionEntrega): OperacionEntrega[] {
  return [...cola.filter((o) => o.pedido_id !== op.pedido_id), op];
}

/** Quita de la cola las operaciones resueltas (enviadas o rechazadas), conservando las demás. */
export function quitarResueltas(cola: OperacionEntrega[], resueltas: Set<string>): OperacionEntrega[] {
  return cola.filter((o) => !resueltas.has(o.op_id));
}

interface EntregaMostrable {
  id: string;
  estado: string;
  total: number;
  formaPago: string | null;
  items: { id: string; cantidad: number; precio: number; devuelta: number }[];
}

/**
 * Muestra las entregas como si las operaciones pendientes ya estuvieran
 * hechas, para que el repartidor vea su avance aunque no haya señal.
 */
export function aplicarCola<T extends EntregaMostrable>(entregas: T[], cola: OperacionEntrega[]): (T & { pendienteEnvio: boolean })[] {
  const porPedido = new Map(cola.map((o) => [o.pedido_id, o]));
  return entregas.map((e) => {
    const op = porPedido.get(e.id);
    if (!op || op.estado_enviado) return { ...e, pendienteEnvio: !!op };
    if (op.estado === "devuelto") return { ...e, estado: "devuelto", pendienteEnvio: true };

    const devuelto = new Map((op.devoluciones ?? []).map((d) => [d.item_id, d.cantidad]));
    const items = e.items.map((i) => ({ ...i, devuelta: devuelto.get(i.id) ?? i.devuelta }));
    const total = devuelto.size
      ? Math.round(items.reduce((s, i) => s + (i.cantidad - i.devuelta) * i.precio, 0))
      : e.total;
    return { ...e, estado: "entregado", formaPago: op.forma_pago ?? e.formaPago, items, total, pendienteEnvio: true };
  });
}
