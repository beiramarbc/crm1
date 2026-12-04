-- Beira Mar BC CRM — D1 schema + seed
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS brokers (
  email TEXT PRIMARY KEY,
  first_name TEXT NOT NULL DEFAULT '',
  last_name TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  password_hash TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'corretor' CHECK (role IN ('gerente', 'corretor')),
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  broker_email TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (broker_email) REFERENCES brokers(email) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS leads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  broker_email TEXT NOT NULL,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  source TEXT NOT NULL,
  tags_json TEXT NOT NULL DEFAULT '[]',
  location TEXT,
  interest TEXT,
  value_label TEXT,
  note TEXT,
  column_id TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS lead_history (
  id TEXT PRIMARY KEY,
  lead_id INTEGER NOT NULL,
  at TEXT NOT NULL,
  kind TEXT NOT NULL,
  summary TEXT NOT NULL,
  property_id TEXT,
  property_name TEXT,
  tab_id TEXT,
  seconds INTEGER,
  FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS properties (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  zone TEXT NOT NULL,
  image TEXT NOT NULL,
  tabs_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS agenda_events (
  id TEXT PRIMARY KEY,
  broker_email TEXT NOT NULL,
  lead_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  phone TEXT NOT NULL,
  campaign TEXT NOT NULL,
  starts_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS presentations (
  token TEXT PRIMARY KEY,
  property_id TEXT NOT NULL,
  property_name TEXT NOT NULL,
  lead_id INTEGER NOT NULL,
  lead_name TEXT NOT NULL,
  broker_email TEXT NOT NULL,
  broker_phone TEXT NOT NULL,
  created_at TEXT NOT NULL,
  opened_at TEXT
);

CREATE TABLE IF NOT EXISTS presentation_visits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  token TEXT NOT NULL,
  tab_id TEXT NOT NULL,
  seconds INTEGER NOT NULL,
  at TEXT NOT NULL,
  FOREIGN KEY (token) REFERENCES presentations(token) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_sessions_email ON sessions(broker_email);
CREATE INDEX IF NOT EXISTS idx_leads_broker ON leads(broker_email);
CREATE INDEX IF NOT EXISTS idx_leads_column ON leads(column_id);
CREATE INDEX IF NOT EXISTS idx_lead_history_lead ON lead_history(lead_id);
CREATE INDEX IF NOT EXISTS idx_properties_zone ON properties(zone);
CREATE INDEX IF NOT EXISTS idx_agenda_broker ON agenda_events(broker_email);
CREATE INDEX IF NOT EXISTS idx_agenda_starts ON agenda_events(starts_at);
CREATE INDEX IF NOT EXISTS idx_visits_token ON presentation_visits(token);

-- Seed sample properties (home não fica vazia)
INSERT INTO properties (id, name, zone, image, tabs_json, created_at) VALUES ('frente-mar-1', 'Brickell', 'frente-mar', '/properties/brickell.svg', '[{"id":"empreendimento","title":"Empreendimento","media":{"kind":"image","src":"/properties/brickell.svg"},"text":"Brickell é um empreendimento de alto padrão em Balneário Camboriú, com arquitetura contemporânea, áreas de lazer completas e vista privilegiada."},{"id":"apartamento","title":"Apartamento","media":{"kind":"image","src":"/properties/vila-lavanda.svg"},"text":"Plantas generosas, acabamento premium e living integrado. Ideal para moradia ou investimento com ótima liquidez."},{"id":"localizacao","title":"Localização","media":{"kind":"image","src":"/properties/ocean-tower.svg"},"text":"Localização estratégica perto da praia, comércio e serviços. Fácil acesso às principais vias da cidade."},{"id":"condicao","title":"Condição de pagamento","media":{"kind":"image","src":"/properties/brickell.svg"},"text":"Entrada facilitada, parcelas durante a obra e saldo na entrega. Consulte o corretor para simulação personalizada."}]', '2026-01-01T12:00:00.000Z');
INSERT INTO properties (id, name, zone, image, tabs_json, created_at) VALUES ('frente-mar-2', 'Vila Lavanda', 'frente-mar', '/properties/vila-lavanda.svg', '[{"id":"empreendimento","title":"Empreendimento","media":{"kind":"image","src":"/properties/vila-lavanda.svg"},"text":"Vila Lavanda é um empreendimento de alto padrão em Balneário Camboriú, com arquitetura contemporânea, áreas de lazer completas e vista privilegiada."},{"id":"apartamento","title":"Apartamento","media":{"kind":"image","src":"/properties/vila-lavanda.svg"},"text":"Plantas generosas, acabamento premium e living integrado. Ideal para moradia ou investimento com ótima liquidez."},{"id":"localizacao","title":"Localização","media":{"kind":"image","src":"/properties/ocean-tower.svg"},"text":"Localização estratégica perto da praia, comércio e serviços. Fácil acesso às principais vias da cidade."},{"id":"condicao","title":"Condição de pagamento","media":{"kind":"image","src":"/properties/brickell.svg"},"text":"Entrada facilitada, parcelas durante a obra e saldo na entrega. Consulte o corretor para simulação personalizada."}]', '2026-01-01T12:00:00.000Z');
INSERT INTO properties (id, name, zone, image, tabs_json, created_at) VALUES ('frente-mar-3', 'Ocean Tower', 'frente-mar', '/properties/ocean-tower.svg', '[{"id":"empreendimento","title":"Empreendimento","media":{"kind":"image","src":"/properties/ocean-tower.svg"},"text":"Ocean Tower é um empreendimento de alto padrão em Balneário Camboriú, com arquitetura contemporânea, áreas de lazer completas e vista privilegiada."},{"id":"apartamento","title":"Apartamento","media":{"kind":"image","src":"/properties/vila-lavanda.svg"},"text":"Plantas generosas, acabamento premium e living integrado. Ideal para moradia ou investimento com ótima liquidez."},{"id":"localizacao","title":"Localização","media":{"kind":"image","src":"/properties/ocean-tower.svg"},"text":"Localização estratégica perto da praia, comércio e serviços. Fácil acesso às principais vias da cidade."},{"id":"condicao","title":"Condição de pagamento","media":{"kind":"image","src":"/properties/brickell.svg"},"text":"Entrada facilitada, parcelas durante a obra e saldo na entrega. Consulte o corretor para simulação personalizada."}]', '2026-01-01T12:00:00.000Z');
INSERT INTO properties (id, name, zone, image, tabs_json, created_at) VALUES ('quadra-mar-1', 'Brickell', 'quadra-mar', '/properties/brickell.svg', '[{"id":"empreendimento","title":"Empreendimento","media":{"kind":"image","src":"/properties/brickell.svg"},"text":"Brickell é um empreendimento de alto padrão em Balneário Camboriú, com arquitetura contemporânea, áreas de lazer completas e vista privilegiada."},{"id":"apartamento","title":"Apartamento","media":{"kind":"image","src":"/properties/vila-lavanda.svg"},"text":"Plantas generosas, acabamento premium e living integrado. Ideal para moradia ou investimento com ótima liquidez."},{"id":"localizacao","title":"Localização","media":{"kind":"image","src":"/properties/ocean-tower.svg"},"text":"Localização estratégica perto da praia, comércio e serviços. Fácil acesso às principais vias da cidade."},{"id":"condicao","title":"Condição de pagamento","media":{"kind":"image","src":"/properties/brickell.svg"},"text":"Entrada facilitada, parcelas durante a obra e saldo na entrega. Consulte o corretor para simulação personalizada."}]', '2026-01-01T12:00:00.000Z');
INSERT INTO properties (id, name, zone, image, tabs_json, created_at) VALUES ('quadra-mar-2', 'Vila Lavanda', 'quadra-mar', '/properties/vila-lavanda.svg', '[{"id":"empreendimento","title":"Empreendimento","media":{"kind":"image","src":"/properties/vila-lavanda.svg"},"text":"Vila Lavanda é um empreendimento de alto padrão em Balneário Camboriú, com arquitetura contemporânea, áreas de lazer completas e vista privilegiada."},{"id":"apartamento","title":"Apartamento","media":{"kind":"image","src":"/properties/vila-lavanda.svg"},"text":"Plantas generosas, acabamento premium e living integrado. Ideal para moradia ou investimento com ótima liquidez."},{"id":"localizacao","title":"Localização","media":{"kind":"image","src":"/properties/ocean-tower.svg"},"text":"Localização estratégica perto da praia, comércio e serviços. Fácil acesso às principais vias da cidade."},{"id":"condicao","title":"Condição de pagamento","media":{"kind":"image","src":"/properties/brickell.svg"},"text":"Entrada facilitada, parcelas durante a obra e saldo na entrega. Consulte o corretor para simulação personalizada."}]', '2026-01-01T12:00:00.000Z');
INSERT INTO properties (id, name, zone, image, tabs_json, created_at) VALUES ('quadra-mar-3', 'Ocean Tower', 'quadra-mar', '/properties/ocean-tower.svg', '[{"id":"empreendimento","title":"Empreendimento","media":{"kind":"image","src":"/properties/ocean-tower.svg"},"text":"Ocean Tower é um empreendimento de alto padrão em Balneário Camboriú, com arquitetura contemporânea, áreas de lazer completas e vista privilegiada."},{"id":"apartamento","title":"Apartamento","media":{"kind":"image","src":"/properties/vila-lavanda.svg"},"text":"Plantas generosas, acabamento premium e living integrado. Ideal para moradia ou investimento com ótima liquidez."},{"id":"localizacao","title":"Localização","media":{"kind":"image","src":"/properties/ocean-tower.svg"},"text":"Localização estratégica perto da praia, comércio e serviços. Fácil acesso às principais vias da cidade."},{"id":"condicao","title":"Condição de pagamento","media":{"kind":"image","src":"/properties/brickell.svg"},"text":"Entrada facilitada, parcelas durante a obra e saldo na entrega. Consulte o corretor para simulação personalizada."}]', '2026-01-01T12:00:00.000Z');
INSERT INTO properties (id, name, zone, image, tabs_json, created_at) VALUES ('segunda-quadra-1', 'Brickell', 'segunda-quadra', '/properties/brickell.svg', '[{"id":"empreendimento","title":"Empreendimento","media":{"kind":"image","src":"/properties/brickell.svg"},"text":"Brickell é um empreendimento de alto padrão em Balneário Camboriú, com arquitetura contemporânea, áreas de lazer completas e vista privilegiada."},{"id":"apartamento","title":"Apartamento","media":{"kind":"image","src":"/properties/vila-lavanda.svg"},"text":"Plantas generosas, acabamento premium e living integrado. Ideal para moradia ou investimento com ótima liquidez."},{"id":"localizacao","title":"Localização","media":{"kind":"image","src":"/properties/ocean-tower.svg"},"text":"Localização estratégica perto da praia, comércio e serviços. Fácil acesso às principais vias da cidade."},{"id":"condicao","title":"Condição de pagamento","media":{"kind":"image","src":"/properties/brickell.svg"},"text":"Entrada facilitada, parcelas durante a obra e saldo na entrega. Consulte o corretor para simulação personalizada."}]', '2026-01-01T12:00:00.000Z');
INSERT INTO properties (id, name, zone, image, tabs_json, created_at) VALUES ('segunda-quadra-2', 'Vila Lavanda', 'segunda-quadra', '/properties/vila-lavanda.svg', '[{"id":"empreendimento","title":"Empreendimento","media":{"kind":"image","src":"/properties/vila-lavanda.svg"},"text":"Vila Lavanda é um empreendimento de alto padrão em Balneário Camboriú, com arquitetura contemporânea, áreas de lazer completas e vista privilegiada."},{"id":"apartamento","title":"Apartamento","media":{"kind":"image","src":"/properties/vila-lavanda.svg"},"text":"Plantas generosas, acabamento premium e living integrado. Ideal para moradia ou investimento com ótima liquidez."},{"id":"localizacao","title":"Localização","media":{"kind":"image","src":"/properties/ocean-tower.svg"},"text":"Localização estratégica perto da praia, comércio e serviços. Fácil acesso às principais vias da cidade."},{"id":"condicao","title":"Condição de pagamento","media":{"kind":"image","src":"/properties/brickell.svg"},"text":"Entrada facilitada, parcelas durante a obra e saldo na entrega. Consulte o corretor para simulação personalizada."}]', '2026-01-01T12:00:00.000Z');
INSERT INTO properties (id, name, zone, image, tabs_json, created_at) VALUES ('segunda-quadra-3', 'Ocean Tower', 'segunda-quadra', '/properties/ocean-tower.svg', '[{"id":"empreendimento","title":"Empreendimento","media":{"kind":"image","src":"/properties/ocean-tower.svg"},"text":"Ocean Tower é um empreendimento de alto padrão em Balneário Camboriú, com arquitetura contemporânea, áreas de lazer completas e vista privilegiada."},{"id":"apartamento","title":"Apartamento","media":{"kind":"image","src":"/properties/vila-lavanda.svg"},"text":"Plantas generosas, acabamento premium e living integrado. Ideal para moradia ou investimento com ótima liquidez."},{"id":"localizacao","title":"Localização","media":{"kind":"image","src":"/properties/ocean-tower.svg"},"text":"Localização estratégica perto da praia, comércio e serviços. Fácil acesso às principais vias da cidade."},{"id":"condicao","title":"Condição de pagamento","media":{"kind":"image","src":"/properties/brickell.svg"},"text":"Entrada facilitada, parcelas durante a obra e saldo na entrega. Consulte o corretor para simulação personalizada."}]', '2026-01-01T12:00:00.000Z');
