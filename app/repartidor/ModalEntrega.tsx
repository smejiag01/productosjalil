"use client";

import { useMemo, useRef, useState } from "react";
import Button from "@/components/ui/Button";
import Modal from "@/components/ui/Modal";
import QtyStepper from "@/components/ui/QtyStepper";
import { Camera } from "@/components/ui/icons";
import { cn } from "@/lib/cn";
import { formatearPrecio } from "@/lib/formato";
import { ETIQUETA_PAGO, FORMAS_PAGO, type FormaPago } from "@/lib/pagos";

export interface ItemEntrega {
  id: string;
  nombre: string;
  cantidad: number;
  precio: number;
}

interface Props {
  cliente: string;
  total: number;
  items: ItemEntrega[];
  cargando: boolean;
  onConfirmar: (forma: FormaPago, devoluciones: { item_id: string; cantidad: number }[], foto: File | null) => void;
  onCerrar: () => void;
}

/** Al entregar, el repartidor indica cómo pagó el cliente y, si hubo, lo que no recibió (queda descontado del pedido). */
export default function ModalEntrega({ cliente, total, items, cargando, onConfirmar, onCerrar }: Props) {
  const [forma, setForma] = useState<FormaPago | null>(null);
  const [parcial, setParcial] = useState(false);
  const [devuelto, setDevuelto] = useState<Record<string, number>>({});
  const [foto, setFoto] = useState<File | null>(null);
  const entradaFoto = useRef<HTMLInputElement>(null);

  const devoluciones = useMemo(
    () => Object.entries(devuelto).filter(([, c]) => c > 0).map(([item_id, cantidad]) => ({ item_id, cantidad })),
    [devuelto]
  );
  const descuento = items.reduce((s, i) => s + (devuelto[i.id] ?? 0) * i.precio, 0);
  const totalEntregado = total - descuento;
  const todoDevuelto = parcial && devoluciones.length > 0 && items.every((i) => (devuelto[i.id] ?? 0) >= i.cantidad);

  function cambiar(id: string, delta: number, max: number) {
    setDevuelto((prev) => ({ ...prev, [id]: Math.min(max, Math.max(0, (prev[id] ?? 0) + delta)) }));
  }

  return (
    <Modal
      open
      onClose={onCerrar}
      title="¿Entregaste este pedido?"
      description={`${cliente} · ${formatearPrecio(totalEntregado)}`}
      size="md"
      dismissible={!cargando}
      footer={
        <>
          <Button variant="secondary" size="xl" onClick={onCerrar} disabled={cargando}>
            Todavía no
          </Button>
          <Button
            variant="success"
            size="xl"
            onClick={() => forma && onConfirmar(forma, parcial ? devoluciones : [], foto)}
            disabled={!forma || todoDevuelto}
            loading={cargando}
          >
            Sí, entregado
          </Button>
        </>
      }
    >
      <fieldset>
        <legend className="mb-2 text-base font-semibold text-ink-900">¿Cómo pagó?</legend>
        <div className="grid gap-2">
          {FORMAS_PAGO.map((f) => (
            <label
              key={f}
              className={cn(
                "flex min-h-14 cursor-pointer items-center gap-3 rounded-control border-2 px-4 text-lg font-semibold",
                forma === f ? "border-ok bg-ok-soft text-ink-900" : "border-ink-300 bg-white text-ink-800"
              )}
            >
              <input type="radio" name="forma-pago" value={f} checked={forma === f} onChange={() => setForma(f)} className="h-5 w-5 accent-ok" />
              {ETIQUETA_PAGO[f]}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="mt-4 border-t border-ink-200 pt-4">
        <input ref={entradaFoto} type="file" accept="image/*" capture="environment" className="sr-only" aria-label="Foto de la entrega" onChange={(e) => setFoto(e.target.files?.[0] ?? null)} />
        <Button variant="secondary" size="lg" fullWidth leftIcon={<Camera aria-hidden="true" className="h-5 w-5" />} onClick={() => entradaFoto.current?.click()}>
          {foto ? "Cambiar foto de la entrega" : "Tomar foto de la entrega (opcional)"}
        </Button>
        {foto && <p className="mt-1 text-sm font-medium text-ok">Foto lista: {foto.name}</p>}
      </div>

      <div className="mt-4 border-t border-ink-200 pt-4">
        <label className="flex min-h-12 cursor-pointer items-center gap-3 text-base font-semibold text-ink-900">
          <input
            type="checkbox"
            checked={parcial}
            onChange={(e) => {
              setParcial(e.target.checked);
              if (!e.target.checked) setDevuelto({});
            }}
            className="h-5 w-5 accent-brand"
          />
          El cliente no recibió algo del pedido
        </label>
        {parcial && (
          <div className="mt-2 space-y-2">
            <p className="text-sm text-ink-700">Marca cuánto NO recibió de cada producto. Se descuenta del valor del pedido.</p>
            <ul className="divide-y divide-ink-100 rounded-control border border-ink-200">
              {items.map((i) => (
                <li key={i.id} className="flex items-center justify-between gap-3 p-3">
                  <span className="min-w-0 text-base text-ink-900">
                    <span className="block font-medium">{i.nombre}</span>
                    <span className="text-sm text-ink-600">Pidió {i.cantidad} · {formatearPrecio(i.precio)} c/u</span>
                  </span>
                  <QtyStepper
                    value={devuelto[i.id] ?? 0}
                    label={`${i.nombre} que no recibió`}
                    onIncrement={() => cambiar(i.id, 1, i.cantidad)}
                    onDecrement={() => cambiar(i.id, -1, i.cantidad)}
                  />
                </li>
              ))}
            </ul>
            {descuento > 0 && (
              <p className="text-base font-semibold text-ink-900">
                Descuento {formatearPrecio(descuento)} → el cliente paga {formatearPrecio(totalEntregado)}
              </p>
            )}
            {todoDevuelto && <p className="text-sm font-medium text-danger">Si no recibió nada, cierra esto y usa “Devolver pedido”.</p>}
          </div>
        )}
      </div>
    </Modal>
  );
}
