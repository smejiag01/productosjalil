import { limpiarCola, unirVisitas, type Operacion } from "@/lib/vendedor-cola";

const visita: Operacion = { tipo: "visita", id: "a" };
const editar: Operacion = { tipo: "editar_visita", id: "a" };
const eliminar: Operacion = { tipo: "eliminar_visita", id: "a" };
const otra: Operacion = { tipo: "visita", id: "b" };

describe("limpiarCola", () => {
  it("quita lo aceptado y conserva lo que falló por el servidor", () => {
    const cola = [visita, otra];
    expect(limpiarCola(cola, cola, [{ id: "a", ok: true }, { id: "b", ok: false }])).toEqual([otra]);
  });

  it("no deja que una visita borrada reviva: guarda el borrado si el registro no llegó", () => {
    const cola = [visita, eliminar];
    const res = limpiarCola(cola, cola, [{ id: "a", ok: false }, { id: "a", ok: true }]);
    expect(res).toEqual([visita, eliminar]);
  });

  it("al borrar bien, quita también las correcciones pendientes de esa visita", () => {
    const cola = [editar, eliminar];
    expect(limpiarCola(cola, cola, [{ id: "a", ok: false }, { id: "a", ok: true }])).toEqual([]);
  });

  it("descarta la corrección de una visita que ya no existe en el servidor", () => {
    expect(limpiarCola([editar], [editar], [{ id: "a", ok: false, noExiste: true }])).toEqual([]);
    const cola = [visita, editar];
    expect(
      limpiarCola(cola, cola, [{ id: "a", ok: false }, { id: "a", ok: false, noExiste: true }])
    ).toEqual(cola);
  });

  it("si la visita se descarta, sobran sus correcciones y borrados, aun los nuevos", () => {
    expect(limpiarCola([visita, editar, eliminar], [visita], [{ id: "a", ok: false, descartar: true }])).toEqual([]);
  });

  it("conserva lo agregado mientras se enviaba", () => {
    expect(limpiarCola([visita, eliminar], [visita], [{ id: "a", ok: true }])).toEqual([eliminar]);
  });
});

describe("unirVisitas", () => {
  const v = (id: string, nombre: string, sincronizada = true, hora = "10") => ({
    id,
    nombre,
    sincronizada,
    registrada_at: `2026-11-26T${hora}:00:00Z`,
  });
  const remota = (id: string, nombre: string, hora = "10") => ({ id, nombre, registrada_at: `2026-11-26T${hora}:00:00Z` });

  it("toma las correcciones del panel si no hay cambios locales sin enviar", () => {
    expect(unirVisitas([v("a", "viejo")], [remota("a", "corregido")], [])[0].nombre).toBe("corregido");
    expect(unirVisitas([v("a", "mío")], [remota("a", "otro")], [editar])[0].nombre).toBe("mío");
  });

  it("quita lo que el admin eliminó, pero no lo que aún no se ha enviado", () => {
    expect(unirVisitas([v("a", "x")], [], [])).toEqual([]);
    expect(unirVisitas([v("a", "x", false)], [], [visita])).toHaveLength(1);
  });

  it("no hace reaparecer lo pendiente de borrar y suma lo registrado en otro lado en orden", () => {
    const res = unirVisitas(
      [v("b", "b", true, "09")],
      [remota("a", "a", "08"), remota("b", "b", "09"), remota("c", "c", "11")],
      [eliminar]
    );
    expect(res.map((x) => x.id)).toEqual(["c", "b"]);
  });
});
