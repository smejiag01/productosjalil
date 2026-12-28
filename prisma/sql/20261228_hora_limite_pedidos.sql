-- Hora límite diaria para recibir pedidos de la entrega siguiente (editable en Configuración)
-- y marca de los pedidos de la tienda que entraron después de esa hora. Solo agrega columnas.
ALTER TABLE configuracion ADD COLUMN IF NOT EXISTS hora_limite_pedidos VARCHAR(5) NOT NULL DEFAULT '17:00';
ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS fuera_de_hora BOOLEAN NOT NULL DEFAULT false;
