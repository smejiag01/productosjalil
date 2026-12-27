-- Cartera: abonos que hace un cliente a su deuda de pedidos entregados a crédito.
-- Solo agrega una tabla nueva.
CREATE TABLE IF NOT EXISTS abonos_cartera (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cliente_id  UUID NOT NULL REFERENCES clientes(id),
  valor       NUMERIC(12,2) NOT NULL CHECK (valor > 0),
  fecha       DATE NOT NULL DEFAULT CURRENT_DATE,
  medio       VARCHAR(15) NOT NULL,
  nota        TEXT,
  creado_por  UUID REFERENCES usuarios(id),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_abonos_cartera_cliente ON abonos_cartera (cliente_id, fecha);
