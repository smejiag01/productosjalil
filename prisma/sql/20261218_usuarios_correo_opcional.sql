-- El correo de un usuario pasa a ser opcional (se ingresa con el número de documento).
-- Quita la obligatoriedad; el índice único se conserva (Postgres permite varios vacíos).
ALTER TABLE usuarios ALTER COLUMN correo DROP NOT NULL;
