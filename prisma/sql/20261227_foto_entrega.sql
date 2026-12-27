-- Foto de la entrega (la toma el repartidor al entregar). Solo agrega una columna.
ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS foto_entrega_url TEXT;
