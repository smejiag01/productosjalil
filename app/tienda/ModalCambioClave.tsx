"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import Alert from "@/components/ui/Alert";
import Button from "@/components/ui/Button";
import Field from "@/components/ui/Field";
import Modal from "@/components/ui/Modal";
import { Input } from "@/components/ui/campos";

/** Aparece en el primer ingreso (cuando la contraseña todavía es el NIT) y no se puede cerrar hasta cambiarla. */
export default function ModalCambioClave() {
  const router = useRouter();
  const [nueva, setNueva] = useState("");
  const [confirmacion, setConfirmacion] = useState("");
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(false);
  const [listo, setListo] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setError("");
    setCargando(true);
    try {
      const res = await fetch("/api/tienda/auth/cambiar-clave", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nueva, confirmacion }),
      });
      const json = await res.json();
      if (!json.success) {
        setError(json.error ?? "No pudimos cambiar la contraseña.");
        return;
      }
      setListo(true);
      router.refresh();
    } catch {
      setError("Error de conexión. Intenta de nuevo.");
    } finally {
      setCargando(false);
    }
  }

  return (
    <Modal
      open={!listo}
      onClose={() => undefined}
      dismissible={false}
      title="Crea tu contraseña"
      description="Es tu primer ingreso. Para cuidar tu cuenta, elige una contraseña propia; la usarás junto con tu NIT o documento."
      footer={
        <Button type="submit" form="form-cambio-clave" size="lg" fullWidth loading={cargando}>
          Guardar contraseña
        </Button>
      }
    >
      <form id="form-cambio-clave" onSubmit={enviar} className="space-y-4" noValidate>
        {error && <Alert tone="error">{error}</Alert>}
        <Field label="Contraseña nueva" required hint="Mínimo 6 caracteres. No puede ser tu NIT.">
          {(p) => <Input {...p} type="password" autoComplete="new-password" value={nueva} onChange={(e) => setNueva(e.target.value)} className="h-12" />}
        </Field>
        <Field label="Repite la contraseña" required>
          {(p) => <Input {...p} type="password" autoComplete="new-password" value={confirmacion} onChange={(e) => setConfirmacion(e.target.value)} className="h-12" />}
        </Field>
      </form>
    </Modal>
  );
}
