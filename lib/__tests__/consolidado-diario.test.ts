import * as XLSX from "xlsx";
import { libroConsolidadoDiario } from "@/lib/exportaciones/excel";
import type { PedidoExportable } from "@/lib/exportaciones/consultas";

const pedido = (id: string, cliente: string, total: number, items: [string, number][]) =>
  ({
    id,
    ruta_id: "r1",
    ruta: { nombre: "Cartago" },
    cliente: { nombre: cliente },
    total,
    items: items.map(([producto_nombre, cantidad]) => ({ producto_nombre, cantidad })),
  }) as unknown as PedidoExportable;

describe("libroConsolidadoDiario", () => {
  const libro = XLSX.read(
    libroConsolidadoDiario(
      [pedido("a", "ABELARDOS", 131900, [["Tocineta", 5], ["Chorizo", 3]]), pedido("b", "BETO", 50000, [["Tocineta", 2]])],
      "2026-12-05"
    ),
    { type: "buffer" }
  );
  const filas = XLSX.utils.sheet_to_json<(string | number)[]>(libro.Sheets["Cartago"], { header: 1, defval: "" });

  it("agrega al final valor de factura, contado, crédito y trans", () => {
    expect(filas[2]).toEqual(["#", "Cliente", "Chorizo", "Tocineta", "Valor factura", "Contado", "Crédito", "Trans"]);
  });

  it("el valor de factura es el total del pedido y las otras tres casillas quedan vacías", () => {
    expect(filas[3]).toEqual([1, "ABELARDOS", 3, 5, 131900, "", "", ""]);
    expect(filas[4]).toEqual([2, "BETO", "", 2, 50000, "", "", ""]);
  });
});
