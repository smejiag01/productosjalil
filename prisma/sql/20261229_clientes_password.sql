-- Contraseña de la tienda del cliente, en tabla aparte para que nunca viaje con los datos
-- del cliente. Sin fila = todavía usa la clave inicial (su NIT o documento) y debe cambiarla
-- al primer ingreso.
ALTER TABLE clientes DROP COLUMN IF EXISTS password_hash;
CREATE TABLE IF NOT EXISTS cliente_credenciales (
  cliente_id    UUID PRIMARY KEY REFERENCES clientes(id) ON DELETE CASCADE,
  password_hash TEXT NOT NULL,
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
