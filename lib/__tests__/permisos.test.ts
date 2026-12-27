import { esOperacion, puedeVerPagina } from "@/lib/permisos";
import { redireccionPorRol, rutaInicioPorRol } from "@/lib/rutas-acceso";

describe("permisos del coordinador", () => {
  it.each([
    "/chats",
    "/pedidos",
    "/preparacion",
    "/pedidos/abc",
    "/rutas/abc",
    "/repartidores",
    "/clientes",
    "/clientes/abc",
    "/contactos-pendientes",
    "/pqrs/abc",
    "/inventarios",
    "/inventarios/producto-terminado/abc",
    "/pedidos/",
  ])("entra a %s", (ruta) => {
    expect(puedeVerPagina("coordinador", ruta)).toBe(true);
    expect(redireccionPorRol("coordinador", ruta)).toBeNull();
  });

  it.each([
    "/",
    "/analiticas",
    "/gerencia",
    "/productos",
    "/productos/nuevo",
    "/categorias",
    "/inventario",
    "/inventarios/movimientos",
    "/inventarios/reconteos/nuevo",
    "/visitas",
    "/empleados",
    "/usuarios",
    "/configuracion",
    "/pantalla-nueva",
    "/repartidor",
    "/vendedor",
  ])("no entra a %s y va a los chats", (ruta) => {
    expect(redireccionPorRol("coordinador", ruta)).toBe("/chats");
  });

  it("empieza en los chats", () => {
    expect(rutaInicioPorRol("coordinador")).toBe("/chats");
  });

  it("solo admin y coordinador son de operación", () => {
    expect(["admin", "coordinador"].every(esOperacion)).toBe(true);
    expect(["repartidor", "vendedor", "otro", undefined].some(esOperacion)).toBe(false);
  });

  it("repartidor y vendedor no ven pantallas del panel", () => {
    expect(puedeVerPagina("repartidor", "/pedidos")).toBe(false);
    expect(puedeVerPagina("vendedor", "/chats")).toBe(false);
  });
});
