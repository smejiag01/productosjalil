import { buscarClientes, parsearPrecio, planificarImportacion } from "@/lib/importar-precios";

const clientes = [
  { id: "c1", nombre: "Café La Ruana", nit: "900123456", telefono: "573001112233", codigo_mekano: "M-1" },
  { id: "c2", nombre: "Pizza George", nit: null, telefono: "573009998877", codigo_mekano: null },
  { id: "c3", nombre: "Pizza George", nit: null, telefono: "573004445566", codigo_mekano: null },
];
const productos = [
  { id: "p1", nombre: "Tocineta Premium x 1000 gr" },
  { id: "p2", nombre: "Chorizo x 500 gr" },
];

describe("parsearPrecio", () => {
  it("entiende el formato colombiano y números", () => {
    expect(parsearPrecio("$33.390")).toBe(33390);
    expect(parsearPrecio("1.250.000")).toBe(1250000);
    expect(parsearPrecio("33.390,50")).toBe(33390.5);
    expect(parsearPrecio("12000")).toBe(12000);
    expect(parsearPrecio(33390)).toBe(33390);
  });
  it("rechaza vacío, cero, negativos y texto", () => {
    expect([parsearPrecio(""), parsearPrecio(0), parsearPrecio(-5), parsearPrecio("abc"), parsearPrecio("12.5.3")]).toEqual([null, null, null, null, null]);
  });
});

describe("buscarClientes", () => {
  it("encuentra por NIT (con o sin dígito de verificación), teléfono, código y nombre sin tildes", () => {
    expect(buscarClientes("900.123.456-7", clientes).map((c) => c.id)).toEqual(["c1"]);
    expect(buscarClientes("900123456", clientes).map((c) => c.id)).toEqual(["c1"]);
    expect(buscarClientes("300 999 8877", clientes).map((c) => c.id)).toEqual(["c2"]);
    expect(buscarClientes("M-1", clientes).map((c) => c.id)).toEqual(["c1"]);
    expect(buscarClientes("cafe la ruana", clientes).map((c) => c.id)).toEqual(["c1"]);
  });
  it("devuelve varios si el nombre se repite y ninguno si no existe", () => {
    expect(buscarClientes("Pizza George", clientes)).toHaveLength(2);
    expect(buscarClientes("Nadie", clientes)).toEqual([]);
  });
});

describe("planificarImportacion", () => {
  const actuales = new Map([["c1|p1", 33000], ["c1|p2", 12000]]);

  it("separa nuevos, cambios e iguales, y reporta lo que no pudo leer", () => {
    const filas = [
      ["Cliente", "Tocineta premium x 1000 gr", "Chorizo x 500 gr", "Producto Fantasma"],
      ["900123456", "$33.400", 12000, 5],
      ["Pizza George", 1, 1, 1],
      ["Nadie", 1, 1, 1],
      ["300 999 8877", "abc", "", 7],
      ["", 5, 5, 5],
    ];
    const p = planificarImportacion(filas, clientes, productos, actuales);
    expect(p.cambios).toEqual([{ cliente_id: "c1", cliente: "Café La Ruana", producto_id: "p1", producto: "Tocineta Premium x 1000 gr", anterior: 33000, nuevo: 33400 }]);
    expect(p.iguales).toBe(1);
    expect(p.clientesAmbiguos).toEqual(["Pizza George"]);
    expect(p.clientesNoEncontrados).toEqual(["Nadie"]);
    expect(p.productosNoEncontrados).toEqual(["Producto Fantasma"]);
    expect(p.celdasInvalidas).toEqual([{ fila: 5, producto: "Tocineta Premium x 1000 gr", valor: "abc" }]);
    expect(p.filasLeidas).toBe(4);
  });

  it("un precio que no existía queda como nuevo (anterior null)", () => {
    const p = planificarImportacion([["Cliente", "Chorizo x 500 gr"], ["300 999 8877", 9000]], clientes, productos, new Map());
    expect(p.cambios).toEqual([{ cliente_id: "c2", cliente: "Pizza George", producto_id: "p2", producto: "Chorizo x 500 gr", anterior: null, nuevo: 9000 }]);
  });

  it("sin filas de datos no hace nada", () => {
    expect(planificarImportacion([["Cliente"]], clientes, productos, new Map()).cambios).toEqual([]);
  });
});
