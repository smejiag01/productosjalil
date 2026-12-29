"use client";

import { FormEvent, useState } from "react";
import Alert from "@/components/ui/Alert";
import Button from "@/components/ui/Button";
import Field from "@/components/ui/Field";
import Modal from "@/components/ui/Modal";
import { Input } from "@/components/ui/campos";

/** Cambio de contraseña desde la cuenta: pide la actual, la nueva y su confirmación. */
export default function ModalMiClave({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [actual, setActual] = useState("");
  const [nueva, setNueva] = useState("");
  const [confirmacion, setConfirmacion] = useState("");
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(false);
  const [listo, setListo] = useState(false);

  function cerrar() {
    if (cargando) return;
    setActual("");
    setNueva("");
    setConfirmacion("");
    setError("");
    setListo(false);
    onClose();
  }

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setError("");
    setCargando(true);
    try {
      const res = await fetch("/api/tienda/auth/cambiar-clave", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ actual, nueva, confirmacion }),
      });
      const json = await res.json();
      if (!json.success) {
        setError(json.error ?? "No pudimos cambiar la contraseña.");
        return;
      }
      setListo(true);
    } catch {
      setError("Error de conexión. Intenta de nuevo.");
    } finally {
      setCargando(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={cerrar}
      title="Cambiar contraseña"
      description="Escribe tu contraseña actual y la nueva."
      footer={
        listo ? (
          <Button type="button" size="lg" fullWidth onClick={cerrar}>
            Listo
          </Button>
        ) : (
          <Button type="submit" form="form-mi-clave" size="lg" fullWidth loading={cargando}>
            Guardar contraseña
          </Button>
        )
      }
    >
      {listo ? (
        <Alert tone="success">Tu contraseña se cambió. Úsala la próxima vez que ingreses.</Alert>
      ) : (
        <form id="form-mi-clave" onSubmit={enviar} className="space-y-4" noValidate>
          {error && <Alert tone="error">{error}</Alert>}
          <Field label="Contraseña actual" required>
            {(p) => <Input {...p} type="password" autoComplete="current-password" value={actual} onChange={(e) => setActual(e.target.value)} className="h-12" />}
          </Field>
          <Field label="Contraseña nueva" required hint="Mínimo 6 caracteres. No puede ser tu NIT.">
            {(p) => <Input {...p} type="password" autoComplete="new-password" value={nueva} onChange={(e) => setNueva(e.target.value)} className="h-12" />}
          </Field>
          <Field label="Repite la contraseña nueva" required>
            {(p) => <Input {...p} type="password" autoComplete="new-password" value={confirmacion} onChange={(e) => setConfirmacion(e.target.value)} className="h-12" />}
          </Field>
        </form>
      )}
    </Modal>
  );
}
