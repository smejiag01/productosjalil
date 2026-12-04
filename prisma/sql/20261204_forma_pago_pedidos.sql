-- Cómo pagó el cliente al recibir el pedido (lo registra el repartidor). Solo agrega una columna.
ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS forma_pago VARCHAR(15);
