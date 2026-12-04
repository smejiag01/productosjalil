"use client";

import { useState } from "react";
import Button from "@/components/ui/Button";
import Modal from "@/components/ui/Modal";
import { cn } from "@/lib/cn";
import { formatearPrecio } from "@/lib/formato";
import { ETIQUETA_PAGO, FORMAS_PAGO, type FormaPago } from "@/lib/pagos";

interface Props {
  cliente: string;
  total: number;
  cargando: boolean;
  onConfirmar: (forma: FormaPago) => void;
  onCerrar: () => void;
}

/** Al entregar, el repartidor indica cómo pagó el cliente (queda en el consolidado diario). */
export default function ModalEntrega({ cliente, total, cargando, onConfirmar, onCerrar }: Props) {
  const [forma, setForma] = useState<FormaPago | null>(null);

  return (
    <Modal
      open
      onClose={onCerrar}
      title="¿Entregaste este pedido?"
      description={`${cliente} · ${formatearPrecio(total)}`}
      size="md"
      dismissible={!cargando}
      footer={
        <>
          <Button variant="secondary" size="xl" onClick={onCerrar} disabled={cargando}>
            Todavía no
          </Button>
          <Button variant="success" size="xl" onClick={() => forma && onConfirmar(forma)} disabled={!forma} loading={cargando}>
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
              <input
                type="radio"
                name="forma-pago"
                value={f}
                checked={forma === f}
                onChange={() => setForma(f)}
                className="h-5 w-5 accent-ok"
              />
              {ETIQUETA_PAGO[f]}
            </label>
          ))}
        </div>
      </fieldset>
    </Modal>
  );
}
