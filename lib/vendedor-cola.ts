/**
 * Reglas de la cola de envío del vendedor (funciones puras, con tests).
 * La cola va en orden: registrar → corregir → eliminar de una misma visita.
 */

export type Operacion = Record<string, unknown>;

export interface ResultadoEnvio {
  id: string | null;
  ok: boolean;
  /** Error permanente: no se reintenta. */
  descartar?: boolean;
  /** El servidor no tiene esa visita (se eliminó o aún no llega). */
  noExiste?: boolean;
  error?: string;
}

/**
 * Qué queda en la cola después de un envío. `enviadas` son las operaciones que
 * se mandaron (en el mismo orden que `resultados`); `cola` es la actual, que
 * puede traer operaciones agregadas mientras se enviaba.
 */
export function limpiarCola(cola: Operacion[], enviadas: Operacion[], resultados: ResultadoEnvio[]): Operacion[] {
  const resultadoDe = (i: number) => resultados[i] as ResultadoEnvio | undefined;
  const resuelta = (i: number) => !!(resultadoDe(i)?.ok || resultadoDe(i)?.descartar);

  // Visitas cuyo registro sigue sin llegar al servidor: se reintentarán.
  const registroPendiente = new Set<string>();
  enviadas.forEach((op, i) => {
    if (op.tipo === "visita" && !resuelta(i)) registroPendiente.add(String(op.id));
  });

  const quitar = new Set<Operacion>();
  const idsCerrados = new Set<string>(); // visitas eliminadas o descartadas: sobra todo lo suyo
  enviadas.forEach((op, i) => {
    const r = resultadoDe(i);
    if (!r) return;
    const id = String(op.id);
    if (op.tipo === "eliminar_visita") {
      // Si el registro aún no llegó, el borrado se conserva para que la visita no "reviva".
      if (resuelta(i) && !registroPendiente.has(id)) {
        quitar.add(op);
        idsCerrados.add(id);
      }
      return;
    }
    if (op.tipo === "editar_visita" && r.noExiste && !registroPendiente.has(id)) {
      quitar.add(op); // la visita se eliminó desde el panel: no hay nada que corregir
      return;
    }
    if (resuelta(i)) quitar.add(op);
    if (op.tipo === "visita" && r.descartar) idsCerrados.add(id);
  });

  return cola.filter((op) => {
    if (quitar.has(op)) return false;
    const esDeVisita = op.tipo === "editar_visita" || op.tipo === "eliminar_visita";
    return !(esDeVisita && idsCerrados.has(String(op.id)));
  });
}

interface VisitaConId {
  id: string;
  registrada_at: string;
  sincronizada: boolean;
}

/**
 * Une las visitas del celular con las del servidor al abrir la app:
 * - lo que tiene cambios sin enviar, manda el celular;
 * - lo demás, manda el servidor (así se ven correcciones y borrados del panel);
 * - lo que está pendiente de borrar no reaparece.
 */
export function unirVisitas<T extends VisitaConId>(
  locales: T[],
  remotas: Omit<T, "sincronizada">[],
  cola: Operacion[]
): T[] {
  const idsDe = (...tipos: string[]) =>
    new Set(cola.filter((op) => tipos.includes(String(op.tipo))).map((op) => String(op.id)));
  const sinEnviar = idsDe("visita", "editar_visita");
  const porBorrar = idsDe("eliminar_visita");

  const enServidor = new Map(remotas.map((v) => [v.id, { ...v, sincronizada: true } as T]));
  const idsLocales = new Set(locales.map((v) => v.id));

  const propias = locales.flatMap((v) => {
    const remota = enServidor.get(v.id);
    if (sinEnviar.has(v.id)) return [remota ? { ...v, sincronizada: true } : v];
    if (remota) return [remota];
    // Ya estaba en el servidor y desapareció: la eliminaron desde el panel.
    return v.sincronizada ? [] : [v];
  });
  const deOtroLado = [...enServidor.values()].filter((v) => !idsLocales.has(v.id));

  return [...propias, ...deOtroLado]
    .filter((v) => !porBorrar.has(v.id))
    .sort((a, b) => b.registrada_at.localeCompare(a.registrada_at));
}
