"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Alert from "@/components/ui/Alert";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import Field from "@/components/ui/Field";
import ProductImage from "@/components/ui/ProductImage";
import QtyStepper from "@/components/ui/QtyStepper";
import SearchInput from "@/components/ui/SearchInput";
import Spinner from "@/components/ui/Spinner";
import { Input, Select, Textarea } from "@/components/ui/campos";
import { Check, X } from "@/components/ui/icons";
import { formatearPrecio } from "@/lib/formato";

interface ClienteBusqueda {
  id: string;
  nombre: string;
  telefono: string;
  ruta: { nombre: string } | null;
}

interface ProductoPedido {
  id: string;
  nombre: string;
  unidad: string;
  imagen_url: string | null;
  categoria: string | null;
  precio: number;
  personalizado: boolean;
}

interface Contexto {
  hoy: string;
  cliente: { id: string; nombre: string; razon_social: string | null; telefono: string; direccion: string | null; ruta: string | null };
  fechasRuta: string[];
  sedes: { id: string; nombre_sede: string; direccion: string | null; es_principal: boolean }[];
  productos: ProductoPedido[];
}

function etiquetaFecha(fecha: string): string {
  return new Date(`${fecha}T12:00:00Z`).toLocaleDateString("es-CO", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
}

export default function FormularioPedido() {
  const router = useRouter();
  const [busqueda, setBusqueda] = useState("");
  const [resultados, setResultados] = useState<ClienteBusqueda[]>([]);
  const [buscando, setBuscando] = useState(false);
  const [contexto, setContexto] = useState<Contexto | null>(null);
  const [cargandoCliente, setCargandoCliente] = useState(false);
  const [cantidades, setCantidades] = useState<Record<string, number>>({});
  const [filtroProducto, setFiltroProducto] = useState("");
  const [fecha, setFecha] = useState("");
  const [sedeId, setSedeId] = useState("");
  const [notas, setNotas] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  // Buscar clientes mientras se escribe (con una pequeña espera)
  useEffect(() => {
    const texto = busqueda.trim();
    if (contexto || texto.length < 2) {
      setResultados([]);
      return;
    }
    const controlador = new AbortController();
    const temporizador = setTimeout(async () => {
      setBuscando(true);
      try {
        const res = await fetch(`/api/clientes?activo=true&q=${encodeURIComponent(texto)}`, { signal: controlador.signal });
        const json = await res.json();
        if (json.success) setResultados((json.data as ClienteBusqueda[]).slice(0, 8));
      } catch {
        /* búsqueda cancelada */
      } finally {
        setBuscando(false);
      }
    }, 250);
    return () => {
      clearTimeout(temporizador);
      controlador.abort();
    };
  }, [busqueda, contexto]);

  async function elegirCliente(id: string) {
    setCargandoCliente(true);
    setError(null);
    try {
      const res = await fetch(`/api/pedidos/contexto?cliente_id=${id}`);
      const json = await res.json();
      if (!json.success) {
        setError(json.error ?? "No se pudo cargar el cliente");
        return;
      }
      const datos = json.data as Contexto;
      setContexto(datos);
      setCantidades({});
      setFecha(datos.fechasRuta[0] ?? "");
      setSedeId(datos.sedes.length === 1 ? datos.sedes[0].id : "");
      setResultados([]);
      setBusqueda("");
    } catch {
      setError("No se pudo cargar el cliente. Revisa la conexión.");
    } finally {
      setCargandoCliente(false);
    }
  }

  function cambiarCliente() {
    setContexto(null);
    setCantidades({});
    setError(null);
  }

  function cambiar(id: string, delta: number) {
    setCantidades((prev) => {
      const nueva = Math.max(0, (prev[id] ?? 0) + delta);
      const copia = { ...prev };
      if (nueva === 0) delete copia[id];
      else copia[id] = nueva;
      return copia;
    });
  }

  const productosVisibles = useMemo(() => {
    if (!contexto) return [];
    const texto = filtroProducto.trim().toLowerCase();
    return texto ? contexto.productos.filter((p) => p.nombre.toLowerCase().includes(texto)) : contexto.productos;
  }, [contexto, filtroProducto]);

  const lineas = useMemo(
    () =>
      contexto
        ? contexto.productos.filter((p) => cantidades[p.id]).map((p) => ({ ...p, cantidad: cantidades[p.id], subtotal: p.precio * cantidades[p.id] }))
        : [],
    [contexto, cantidades]
  );
  const total = lineas.reduce((suma, l) => suma + l.subtotal, 0);

  const fueraDeRuta = !!contexto && !!fecha && !contexto.fechasRuta.includes(fecha);
  const sinRuta = !!contexto && !contexto.cliente.ruta;
  const faltaSede = !!contexto && contexto.sedes.length > 1 && !sedeId;
  const puedeGuardar = !!contexto && !sinRuta && lineas.length > 0 && !!fecha && !faltaSede && !guardando;

  async function guardar() {
    if (!contexto) return;
    setGuardando(true);
    setError(null);
    try {
      const res = await fetch("/api/pedidos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cliente_id: contexto.cliente.id,
          sede_id: sedeId || null,
          fecha_entrega: fecha,
          items: lineas.map((l) => ({ producto_id: l.id, cantidad: l.cantidad })),
          notas: notas.trim() || null,
        }),
      });
      const json = await res.json();
      if (!json.success) {
        setError(json.error ?? "No se pudo crear el pedido");
        setGuardando(false);
        return;
      }
      router.push(`/pedidos/${json.data.id}`);
      router.refresh();
    } catch {
      setError("No se pudo crear el pedido. Revisa la conexión e inténtalo de nuevo.");
      setGuardando(false);
    }
  }

  // Paso 1: elegir cliente
  if (!contexto) {
    return (
      <Card className="max-w-2xl">
        <h2 className="font-display text-lg font-semibold text-ink-900">1. ¿De qué cliente es el pedido?</h2>
        <SearchInput
          className="mt-3"
          label="Buscar cliente por nombre, teléfono o código"
          placeholder="Escribe el nombre, teléfono o código del cliente"
          value={busqueda}
          onChange={setBusqueda}
          autoFocus
        />
        {error && <Alert tone="error" className="mt-3">{error}</Alert>}
        <div className="mt-3" aria-live="polite">
          {(buscando || cargandoCliente) && (
            <p className="flex items-center gap-2 py-3 text-sm text-ink-600">
              <Spinner size="sm" /> {cargandoCliente ? "Cargando cliente…" : "Buscando…"}
            </p>
          )}
          {!buscando && !cargandoCliente && busqueda.trim().length >= 2 && resultados.length === 0 && (
            <p className="py-3 text-sm text-ink-600">No encontramos clientes activos con ese dato.</p>
          )}
          <ul className="divide-y divide-ink-100">
            {resultados.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => elegirCliente(c.id)}
                  className="flex min-h-[52px] w-full items-center justify-between gap-3 rounded-control px-2 py-2 text-left hover:bg-ink-50"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-ink-900">{c.nombre}</span>
                    <span className="block text-sm text-ink-600">{c.telefono}</span>
                  </span>
                  <span className="flex-shrink-0 text-sm text-ink-600">{c.ruta?.nombre ?? "Sin ruta"}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </Card>
    );
  }

  // Paso 2: productos, entrega y confirmación
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
      <div className="space-y-4">
        <Card>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm text-ink-600">Pedido para</p>
              <p className="truncate font-display text-lg font-semibold text-ink-900">{contexto.cliente.nombre}</p>
              <p className="text-sm text-ink-600">
                {contexto.cliente.telefono} · {contexto.cliente.ruta ?? "Sin ruta"}
              </p>
            </div>
            <Button variant="secondary" size="sm" onClick={cambiarCliente} leftIcon={<X aria-hidden="true" className="h-4 w-4" />}>
              Cambiar cliente
            </Button>
          </div>
          {sinRuta && (
            <Alert tone="error" className="mt-3">
              Este cliente no tiene ruta asignada. Asígnasela en Clientes antes de crear el pedido.
            </Alert>
          )}
        </Card>

        <Card>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-lg font-semibold text-ink-900">2. Productos</h2>
            <SearchInput className="w-full sm:w-64" label="Buscar producto" placeholder="Buscar producto" value={filtroProducto} onChange={setFiltroProducto} />
          </div>
          <ul className="mt-3 divide-y divide-ink-100">
            {productosVisibles.map((p) => (
              <li key={p.id} className="flex items-center gap-3 py-2.5">
                <ProductImage src={p.imagen_url} alt="" className="relative h-14 w-14 flex-shrink-0 overflow-hidden rounded-control" sizes="56px" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-ink-900">{p.nombre}</p>
                  <p className="text-sm text-ink-600">
                    {formatearPrecio(p.precio)} · {p.unidad}
                    {p.personalizado && <span className="ml-1.5 rounded-full bg-info-soft px-2 py-0.5 text-xs font-semibold text-ink-800">Precio del cliente</span>}
                  </p>
                </div>
                {cantidades[p.id] ? (
                  <QtyStepper value={cantidades[p.id]} label={p.nombre} onIncrement={() => cambiar(p.id, 1)} onDecrement={() => cambiar(p.id, -1)} />
                ) : (
                  <Button size="sm" variant="secondary" onClick={() => cambiar(p.id, 1)}>
                    Agregar
                  </Button>
                )}
              </li>
            ))}
            {productosVisibles.length === 0 && <li className="py-4 text-sm text-ink-600">No hay productos con ese nombre.</li>}
          </ul>
        </Card>
      </div>

      <div className="space-y-4 lg:sticky lg:top-4 lg:self-start">
        <Card>
          <h2 className="font-display text-lg font-semibold text-ink-900">3. Entrega</h2>
          <div className="mt-3 space-y-3">
            <Field label="Fecha de entrega" required>
              {(p) => (
                <>
                  <Select {...p} value={contexto.fechasRuta.includes(fecha) ? fecha : "otra"} onChange={(e) => e.target.value !== "otra" && setFecha(e.target.value)}>
                    {contexto.fechasRuta.map((f) => (
                      <option key={f} value={f}>
                        {etiquetaFecha(f)}
                      </option>
                    ))}
                    <option value="otra">Otra fecha…</option>
                  </Select>
                  {!contexto.fechasRuta.includes(fecha) && (
                    <Input type="date" className="mt-2" aria-label="Otra fecha de entrega" min={contexto.hoy} value={fecha} onChange={(e) => setFecha(e.target.value)} />
                  )}
                </>
              )}
            </Field>
            {fueraDeRuta && (
              <Alert tone="warning">Esta fecha no es de la ruta {contexto.cliente.ruta}. Se creará igual; avísale a quien despacha.</Alert>
            )}
            {contexto.sedes.length > 1 && (
              <Field label="Sede de entrega" required error={faltaSede ? "Elige la sede" : undefined}>
                {(p) => (
                  <Select {...p} value={sedeId} onChange={(e) => setSedeId(e.target.value)}>
                    <option value="">Elige una sede</option>
                    {contexto.sedes.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.nombre_sede}
                        {s.direccion ? ` — ${s.direccion}` : ""}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
            )}
            <Field label="Nota (opcional)">
              {(p) => <Textarea {...p} rows={2} maxLength={500} placeholder="Ej.: entregar por la portería" value={notas} onChange={(e) => setNotas(e.target.value)} />}
            </Field>
          </div>
        </Card>

        <Card>
          <h2 className="font-display text-lg font-semibold text-ink-900">Resumen</h2>
          {lineas.length === 0 ? (
            <p className="mt-2 text-sm text-ink-600">Agrega productos para ver el total.</p>
          ) : (
            <ul className="mt-2 divide-y divide-ink-100 text-sm">
              {lineas.map((l) => (
                <li key={l.id} className="flex items-start justify-between gap-3 py-2">
                  <span className="min-w-0 text-ink-800">
                    {l.cantidad} × {l.nombre}
                  </span>
                  <span className="flex-shrink-0 font-medium tabular-nums text-ink-900">{formatearPrecio(l.subtotal)}</span>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-3 flex items-center justify-between border-t border-ink-200 pt-3">
            <span className="font-semibold text-ink-900">Total</span>
            <span className="font-display text-xl font-semibold tabular-nums text-ink-900">{formatearPrecio(total)}</span>
          </div>
          {error && <Alert tone="error" className="mt-3">{error}</Alert>}
          <Button className="mt-3" fullWidth size="lg" disabled={!puedeGuardar} loading={guardando} onClick={guardar} leftIcon={<Check aria-hidden="true" className="h-5 w-5" />}>
            Crear pedido
          </Button>
          <p className="mt-2 text-center text-xs text-ink-600">El cliente recibirá la confirmación por WhatsApp cuando ese servicio esté encendido.</p>
        </Card>
      </div>
    </div>
  );
}
