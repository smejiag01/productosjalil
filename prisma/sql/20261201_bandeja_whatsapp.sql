-- Bandeja de chats de WhatsApp en el panel. Solo agrega tablas (idempotente).
-- chats_wpp es independiente de conversaciones_wpp (estado temporal del bot).

CREATE TABLE IF NOT EXISTS chats_wpp (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  telefono           VARCHAR(40) NOT NULL UNIQUE,
  nombre_perfil      VARCHAR(160),
  cliente_id         UUID REFERENCES clientes(id) ON DELETE SET NULL,
  -- true = lo atiende una persona y el bot no responde
  en_atencion        BOOLEAN NOT NULL DEFAULT false,
  motivo_atencion    VARCHAR(20),
  atendido_por       UUID REFERENCES usuarios(id) ON DELETE SET NULL,
  no_leidos          INTEGER NOT NULL DEFAULT 0,
  -- define la ventana de 24 horas en la que se puede responder libremente
  ultimo_entrante_at TIMESTAMPTZ(6),
  ultimo_mensaje_at  TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  ultimo_texto       VARCHAR(200),
  created_at         TIMESTAMPTZ(6) NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_chats_wpp_ultimo ON chats_wpp (ultimo_mensaje_at DESC);

CREATE TABLE IF NOT EXISTS mensajes_wpp (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  chat_id    UUID NOT NULL REFERENCES chats_wpp(id) ON DELETE CASCADE,
  wamid      VARCHAR(200) UNIQUE,
  direccion  VARCHAR(10) NOT NULL,   -- entrante | saliente
  origen     VARCHAR(12) NOT NULL,   -- cliente | bot | equipo | automatico
  tipo       VARCHAR(30) NOT NULL DEFAULT 'text',
  texto      TEXT NOT NULL DEFAULT '',
  estado     VARCHAR(12),            -- salientes: enviando | enviado | entregado | leido | fallido
  error      TEXT,
  usuario_id UUID REFERENCES usuarios(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_mensajes_wpp_chat ON mensajes_wpp (chat_id, created_at);
