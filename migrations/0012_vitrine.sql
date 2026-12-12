-- Metadados da vitrine (capa já está em image).
ALTER TABLE properties ADD COLUMN vitrine_json TEXT;

UPDATE properties
SET vitrine_json = '{"suites":"3","vagas":"2","areaM2":"120","entrada":"R$ 250 mil","mensais":"R$ 8.900","semestrais":"R$ 45 mil"}'
WHERE vitrine_json IS NULL OR trim(vitrine_json) = '';

-- Sessões de vitrine compartilhadas (mesmo padrão da apresentação rastreável).
CREATE TABLE IF NOT EXISTS vitrines (
  token TEXT PRIMARY KEY,
  broker_email TEXT NOT NULL,
  broker_phone TEXT NOT NULL,
  lead_id INTEGER NOT NULL,
  lead_name TEXT NOT NULL,
  zone TEXT,
  created_at TEXT NOT NULL,
  opened_at TEXT
);

CREATE TABLE IF NOT EXISTS vitrine_visits (
  id TEXT PRIMARY KEY,
  token TEXT NOT NULL,
  property_id TEXT,
  zone TEXT,
  seconds INTEGER NOT NULL,
  at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_vitrines_broker ON vitrines(broker_email, created_at);
CREATE INDEX IF NOT EXISTS idx_vitrines_lead ON vitrines(lead_id, created_at);
CREATE INDEX IF NOT EXISTS idx_vitrine_visits_token ON vitrine_visits(token, at);
