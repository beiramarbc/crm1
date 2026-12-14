-- Ordem dos imóveis na galeria por zona (arrastar e soltar).
ALTER TABLE properties ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0;

WITH ranked AS (
  SELECT
    id,
    (ROW_NUMBER() OVER (PARTITION BY zone ORDER BY created_at ASC, id ASC) - 1) AS rn
  FROM properties
)
UPDATE properties
SET sort_order = (
  SELECT rn FROM ranked WHERE ranked.id = properties.id
);
