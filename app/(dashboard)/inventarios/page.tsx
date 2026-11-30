import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { INVENTARIO_MATERIA_PRIMA_HABILITADO } from "@/lib/inventario-flags";
import { buttonClass } from "@/components/ui/clases";
import TablaInventario from "./TablaInventario";

export const dynamic = "force-dynamic";

// Insumos/materias primas quedaron fuera de alcance (ver INVENTARIO_MATERIA_PRIMA_HABILITADO);
// estos accesos solo vuelven a salir si se reactiva.
const OTRAS_SECCIONES = [
  { label: "Insumos", href: "/inventarios/insumos" },
  { label: "Materias primas", href: "/inventarios/materias-primas" },
  { label: "Reconteos", href: "/inventarios/reconteos" },
  { label: "Historial de movimientos", href: "/inventarios/movimientos" },
];

export default async function InventariosPage() {
  const items = await prisma.inventario_items.findMany({
    where: { tipo: "producto_terminado" },
    include: { producto: { select: { id: true, nombre: true, imagen_url: true } } },
  });

  const serializados = items
    .map((i) => ({
      id: i.id,
      // El nombre que manda es el del catálogo.
      nombre: i.producto?.nombre ?? i.nombre,
      imagen_url: i.producto?.imagen_url ?? null,
      tipo: i.tipo, unidad: i.unidad,
      stock_actual: Number(i.stock_actual), stock_minimo: Number(i.stock_minimo),
      costo_unitario: Number(i.costo_unitario),
      fecha_vencimiento: i.fecha_vencimiento?.toISOString().split("T")[0] ?? null,
      producto: i.producto ? { id: i.producto.id, nombre: i.producto.nombre } : null,
      activo: i.activo,
    }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));

  return (
    <>
      {INVENTARIO_MATERIA_PRIMA_HABILITADO && (
        <nav aria-label="Otras secciones de inventario" className="mb-4 flex flex-wrap gap-2">
          {OTRAS_SECCIONES.map((s) => (
            <Link key={s.href} href={s.href} className={buttonClass({ variant: "secondary", size: "sm" })}>
              {s.label}
            </Link>
          ))}
        </nav>
      )}
      <TablaInventario items={serializados} tipo="producto_terminado" titulo="Inventarios" />
    </>
  );
}
