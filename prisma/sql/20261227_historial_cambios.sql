-- Historial de cambios: quién hizo qué sobre precios, productos, clientes, pedidos, abonos, usuarios y rutas.
-- Solo agrega una tabla nueva.
CREATE TABLE IF NOT EXISTS historial_cambios (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id     UUID,
  usuario_nombre VARCHAR(160) NOT NULL DEFAULT '',
  entidad        VARCHAR(30)  NOT NULL,
  entidad_id     VARCHAR(60),
  titulo         VARCHAR(250) NOT NULL DEFAULT '',
  accion         VARCHAR(30)  NOT NULL,
  detalle        JSONB,
  created_at     TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_historial_fecha ON historial_cambios (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_historial_entidad ON historial_cambios (entidad, entidad_id);
