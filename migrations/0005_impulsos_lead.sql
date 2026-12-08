ALTER TABLE impulsos ADD COLUMN lead_id INTEGER;

CREATE INDEX IF NOT EXISTS idx_impulsos_lead ON impulsos(lead_id);
