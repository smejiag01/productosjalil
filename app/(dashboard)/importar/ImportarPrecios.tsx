"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Alert from "@/components/ui/Alert";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import StatCard from "@/components/ui/StatCard";
import { Table, Td, Th, Tr } from "@/components/ui/Table";
import { Download } from "@/components/ui/icons";
import { formatearPrecio } from "@/lib/formato";
import type { PlanImportacion } from "@/lib/importar-precios";

const MAX_FILAS_VISTA = 200;

function ListaAviso({ titulo, items, tono }: { titulo: string; items: string[]; tono: "warning" | "error" }) {
  if (items.length === 0) return null;
  const mostrados = items.slice(0, 15);
  return (
    <Alert tone={tono} title={`${titulo} (${items.length})`}>
      {mostrados.join(" · ")}
      {items.length > mostrados.length && ` · y ${items.length - mostrados.length} más`}
    </Alert>
  );
}

export default function ImportarPrecios() {
  const router = useRouter();
  const entrada = useRef<HTMLInputElement>(null);
  const [archivo, setArchivo] = useState<File | null>(null);
  const [plan, setPlan] = useState<PlanImportacion | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resultado, setResultado] = useState<{ nuevos: number; actualizados: number } | null>(null);

  async function enviar(modo: "vista-previa" | "aplicar") {
    if (!archivo) return;
    setCargando(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("archivo", archivo);
      form.append("modo", modo);
      const res = await fetch("/api/importar/precios", { method: "POST", body: form });
      const json = await res.json();
      if (!json.success) return setError(json.error ?? "No se pudo procesar el archivo");
      if (modo === "vista-previa") setPlan(json.data);
      else {
        setResultado(json.data);
        setPlan(null);
        setArchivo(null);
        if (entrada.current) entrada.current.value = "";
        router.refresh();
      }
    } catch {
      setError("No se pudo procesar el archivo. Revisa la conexión.");
    } finally {
      setCargando(false);
    }
  }

  function elegir(f: File | null) {
    setArchivo(f);
    setPlan(null);
    setResultado(null);
    setError(null);
  }

  const nuevos = plan?.cambios.filter((c) => c.anterior === null).length ?? 0;

  return (
    <div className="max-w-4xl space-y-5">
      <Card>
        <h2 className="font-display text-lg font-semibold text-ink-900">1. Prepara el archivo</h2>
        <p className="mt-1 text-sm text-ink-700">
          La primera fila lleva los encabezados: la primera columna identifica al cliente (nombre, NIT, teléfono o código Mekano) y cada columna siguiente es un producto con el nombre exacto del catálogo. Las celdas son el precio; una celda vacía no cambia nada.
        </p>
        <Button className="mt-3" variant="secondary" href="/api/importar/precios/plantilla" leftIcon={<Download aria-hidden="true" className="h-4 w-4" />}>
          Descargar plantilla con los precios actuales
        </Button>
      </Card>

      <Card>
        <h2 className="font-display text-lg font-semibold text-ink-900">2. Sube el Excel y revisa</h2>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <input
            ref={entrada}
            type="file"
            accept=".xlsx"
            aria-label="Archivo de Excel con los precios"
            onChange={(e) => elegir(e.target.files?.[0] ?? null)}
            className="block min-h-[44px] max-w-full text-sm text-ink-800 file:mr-3 file:min-h-[44px] file:cursor-pointer file:rounded-control file:border file:border-ink-200 file:bg-white file:px-4 file:text-sm file:font-medium file:text-ink-800 hover:file:bg-ink-50"
          />
          <Button onClick={() => enviar("vista-previa")} disabled={!archivo} loading={cargando && !plan}>
            Revisar cambios
          </Button>
        </div>
        {error && <Alert tone="error" className="mt-3">{error}</Alert>}
        {resultado && (
          <Alert tone="success" className="mt-3" title="Precios guardados">
            {resultado.nuevos} precios nuevos y {resultado.actualizados} actualizados.
          </Alert>
        )}
      </Card>

      {plan && (
        <section className="space-y-4" aria-live="polite">
          <h2 className="font-display text-lg font-semibold text-ink-900">3. Esto es lo que cambiaría</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <StatCard label="Precios nuevos" value={nuevos} tone="ok" />
            <StatCard label="Precios que cambian" value={plan.cambios.length - nuevos} tone="brand" />
            <StatCard label="Ya estaban igual" value={plan.iguales} />
            <StatCard label="Filas leídas" value={plan.filasLeidas} />
          </div>

          <ListaAviso tono="error" titulo="Clientes que no se encontraron (se omiten)" items={plan.clientesNoEncontrados} />
          <ListaAviso tono="warning" titulo="Clientes con nombre repetido: usa NIT o teléfono (se omiten)" items={plan.clientesAmbiguos} />
          <ListaAviso tono="warning" titulo="Columnas que no coinciden con ningún producto (se omiten)" items={plan.productosNoEncontrados} />
          <ListaAviso tono="error" titulo="Celdas con un precio inválido (se omiten)" items={plan.celdasInvalidas.map((c) => `fila ${c.fila}, ${c.producto}: "${c.valor}"`)} />

          {plan.cambios.length === 0 ? (
            <Alert tone="info">No hay cambios para guardar.</Alert>
          ) : (
            <>
              <Table>
                <thead>
                  <tr>
                    <Th>Cliente</Th>
                    <Th>Producto</Th>
                    <Th align="right">Antes</Th>
                    <Th align="right">Después</Th>
                  </tr>
                </thead>
                <tbody>
                  {plan.cambios.slice(0, MAX_FILAS_VISTA).map((c) => (
                    <Tr key={`${c.cliente_id}-${c.producto_id}`}>
                      <Td>{c.cliente}</Td>
                      <Td>{c.producto}</Td>
                      <Td numeric className="text-ink-600">{c.anterior === null ? "Sin precio propio" : formatearPrecio(c.anterior)}</Td>
                      <Td numeric className="font-semibold text-ink-900">{formatearPrecio(c.nuevo)}</Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
              {plan.cambios.length > MAX_FILAS_VISTA && (
                <p className="text-sm text-ink-600">Se muestran los primeros {MAX_FILAS_VISTA} de {plan.cambios.length} cambios; al guardar se aplican todos.</p>
              )}
              <div className="flex flex-wrap items-center gap-3">
                <Button size="lg" loading={cargando} onClick={() => enviar("aplicar")}>
                  Guardar {plan.cambios.length} {plan.cambios.length === 1 ? "cambio" : "cambios"}
                </Button>
                <Button variant="secondary" size="lg" onClick={() => elegir(null)}>Cancelar</Button>
              </div>
            </>
          )}
        </section>
      )}
    </div>
  );
}
