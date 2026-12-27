-- Devolución parcial al entregar: lo que el cliente no recibió de cada producto
-- y el total que tenía el pedido antes de descontarlo. Solo agrega columnas.
ALTER TABLE pedido_items ADD COLUMN IF NOT EXISTS cantidad_devuelta NUMERIC(12,2) NOT NULL DEFAULT 0;
ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS total_original NUMERIC(12,2);
