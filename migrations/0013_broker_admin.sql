-- Admin: permissão de cadastrar imóvel + convite de acesso
ALTER TABLE brokers ADD COLUMN can_create_property INTEGER NOT NULL DEFAULT 1;
ALTER TABLE brokers ADD COLUMN invite_token TEXT;
ALTER TABLE brokers ADD COLUMN invite_expires_at TEXT;

CREATE INDEX IF NOT EXISTS idx_brokers_invite ON brokers(invite_token);
