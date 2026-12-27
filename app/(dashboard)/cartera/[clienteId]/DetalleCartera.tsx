"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Alert from "@/components/ui/Alert";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import Field from "@/components/ui/Field";
import StatCard from "@/components/ui/StatCard";
import { Input, Select, Textarea } from "@/components/ui/campos";
import { Table, Td, Th, Tr } from "@/components/ui/Table";
import { useConfirmar } from "@/components/ui/useConfirmar";
import { Trash2 } from "@/components/ui/icons";
import { ETIQUETA_MEDIO, MEDIOS_ABONO, TRAMOS, type MedioAbono, type ResultadoCartera } from "@/lib/cartera";
import { formatearPrecio } from "@/lib/formato";

interface Datos {
  hoy: string;
  cliente: { id: string; nombre: string };
  cartera: ResultadoCartera;
  abonos: { id: string; valor: number; fecha: string; medio: string; nota: string | null; registradoPor: string | null }[];
}

function fechaCorta(f: string): string {
  return new Date(`${f}T12:00:00Z`).toLocaleDateString("es-CO", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

export default function DetalleCartera({ datos }: { datos: Datos }) {
  const router = useRouter();
  const { confirmar, dialogo } = useConfirmar();
  const { cartera } = datos;
  const [valor, setValor] = useState("");
  const [fecha, setFecha] = useState(datos.hoy);
  const [medio, setMedio] = useState<MedioAbono>("efectivo");
  const [nota, setNota] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  const valorNum = Number(valor.replace(/[.\s]/g, "").replace(",", "."));
  const valorValido = Number.isFinite(valorNum) && valorNum > 0;

  async function registrar() {
    if (!valorValido) return setError("Escribe el valor del abono.");
    setGuardando(true);
    setError(null);
    try {
      const res = await fetch("/api/cartera/abonos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cliente_id: datos.cliente.id, valor: valorNum, fecha, medio, nota: nota.trim() || null }),
      });
      const json = await res.json();
      if (!json.success) return setError(json.error ?? "No se pudo registrar el abono");
      setValor("");
      setNota("");
      router.refresh();
    } catch {
      setError("No se pudo registrar el abono. Revisa la conexión.");
    } finally {
      setGuardando(false);
    }
  }

  async function eliminar(id: string, monto: number) {
    if (!(await confirmar({ title: "¿Eliminar este abono?", description: `Se quitarán ${formatearPrecio(monto)} de los pagos del cliente y su deuda volverá a subir.`, confirmLabel: "Eliminar", tone: "danger" }))) return;
    const res = await fetch(`/api/cartera/abonos/${id}`, { method: "DELETE" });
    const json = await res.json().catch(() => null);
    if (!json?.success) return setError(json?.error ?? "No se pudo eliminar el abono");
    router.refresh();
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Debe" value={formatearPrecio(Math.max(0, cartera.saldo))} tone={cartera.saldo > 0 ? "brand" : "ok"} hint={cartera.saldo < 0 ? `Saldo a favor ${formatearPrecio(-cartera.saldo)}` : cartera.saldo === 0 ? "Al día" : undefined} />
        <StatCard label="Facturado a crédito" value={formatearPrecio(cartera.totalFacturado)} />
        <StatCard label="Abonado" value={formatearPrecio(cartera.totalAbonado)} />
        <StatCard label="Más antigua" value={`${cartera.diasMasAntigua} días`} tone={cartera.diasMasAntigua > 60 ? "warn" : "neutral"} />
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
        <div className="space-y-5">
          <section>
            <h2 className="mb-2 font-display text-lg font-semibold text-ink-900">Facturas pendientes</h2>
            {cartera.pendientes.length === 0 ? (
              <Card><p className="text-sm text-ink-600">No debe nada.</p></Card>
            ) : (
              <Table>
                <thead>
                  <tr>
                    <Th>Entregado</Th>
                    <Th align="right">Días</Th>
                    <Th align="right">Total</Th>
                    <Th align="right">Pendiente</Th>
                  </tr>
                </thead>
                <tbody>
                  {cartera.pendientes.map((f) => (
                    <Tr key={f.id}>
                      <Td>
                        <Link href={`/pedidos/${f.id}`} className="font-medium text-ink-900 hover:text-brand hover:underline">{fechaCorta(f.fecha)}</Link>
                        <span className="block text-xs text-ink-600">{TRAMOS.find((t) => t.clave === f.tramo)?.etiqueta}</span>
                      </Td>
                      <Td numeric className={f.dias > 60 ? "font-semibold text-danger" : undefined}>{f.dias}</Td>
                      <Td numeric>{formatearPrecio(f.total)}</Td>
                      <Td numeric className="font-semibold text-ink-900">{formatearPrecio(f.pendiente)}</Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
            )}
          </section>

          <section>
            <h2 className="mb-2 font-display text-lg font-semibold text-ink-900">Abonos registrados</h2>
            {datos.abonos.length === 0 ? (
              <Card><p className="text-sm text-ink-600">Todavía no hay abonos.</p></Card>
            ) : (
              <Table>
                <thead>
                  <tr>
                    <Th>Fecha</Th>
                    <Th>Medio</Th>
                    <Th align="right">Valor</Th>
                    <Th><span className="sr-only">Acciones</span></Th>
                  </tr>
                </thead>
                <tbody>
                  {datos.abonos.map((a) => (
                    <Tr key={a.id}>
                      <Td>
                        {fechaCorta(a.fecha)}
                        {(a.nota || a.registradoPor) && <span className="block text-xs text-ink-600">{[a.nota, a.registradoPor && `por ${a.registradoPor}`].filter(Boolean).join(" · ")}</span>}
                      </Td>
                      <Td>{ETIQUETA_MEDIO[a.medio as MedioAbono] ?? a.medio}</Td>
                      <Td numeric className="font-semibold text-ink-900">{formatearPrecio(a.valor)}</Td>
                      <Td className="text-right">
                        <button type="button" onClick={() => eliminar(a.id, a.valor)} aria-label={`Eliminar el abono de ${formatearPrecio(a.valor)}`} className="inline-flex h-11 w-11 items-center justify-center rounded-control text-ink-600 hover:bg-danger-soft hover:text-danger">
                          <Trash2 aria-hidden="true" className="h-4 w-4" />
                        </button>
                      </Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
            )}
          </section>
        </div>

        <Card className="lg:self-start">
          <h2 className="font-display text-lg font-semibold text-ink-900">Registrar abono</h2>
          <div className="mt-3 space-y-3">
            <Field label="Valor" required>
              {(p) => <Input {...p} inputMode="numeric" placeholder="Ej.: 500000" value={valor} onChange={(e) => setValor(e.target.value)} />}
            </Field>
            {valorValido && <p className="-mt-1 text-sm text-ink-600">{formatearPrecio(valorNum)}</p>}
            <Field label="Fecha" required>
              {(p) => <Input {...p} type="date" max={datos.hoy} value={fecha} onChange={(e) => setFecha(e.target.value)} />}
            </Field>
            <Field label="Medio de pago">
              {(p) => (
                <Select {...p} value={medio} onChange={(e) => setMedio(e.target.value as MedioAbono)}>
                  {MEDIOS_ABONO.map((m) => <option key={m} value={m}>{ETIQUETA_MEDIO[m]}</option>)}
                </Select>
              )}
            </Field>
            <Field label="Nota (opcional)">
              {(p) => <Textarea {...p} rows={2} maxLength={300} placeholder="Ej.: pagó al repartidor" value={nota} onChange={(e) => setNota(e.target.value)} />}
            </Field>
            {valorValido && valorNum > Math.max(0, cartera.saldo) && <Alert tone="warning">El abono es mayor que lo que debe. Quedará como saldo a favor.</Alert>}
            {error && <Alert tone="error">{error}</Alert>}
            <Button fullWidth loading={guardando} disabled={!valorValido || !fecha} onClick={registrar}>Registrar abono</Button>
          </div>
        </Card>
      </div>
      {dialogo}
    </div>
  );
}
