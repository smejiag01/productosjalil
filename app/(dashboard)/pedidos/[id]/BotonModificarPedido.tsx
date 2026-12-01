"use client";

import { useEsAdmin } from "@/components/useEsAdmin";
import { useEdicionPedido } from "./EdicionPedidoContext";

import { SquarePen } from "@/components/ui/icons";
export default function BotonModificarPedido() {
  const { editando, setEditando } = useEdicionPedido();
  const esAdmin = useEsAdmin();

  if (editando || !esAdmin) return null;

  return (
    <button
      onClick={() => setEditando(true)}
      className="h-11 px-4 bg-white border border-ink-300 text-ink-800 rounded-control text-sm font-medium hover:bg-ink-50 transition-colors flex items-center justify-center gap-2"
    >
      <SquarePen aria-hidden="true" className="w-4 h-4" />
      Modificar pedido
    </button>
  );
}
