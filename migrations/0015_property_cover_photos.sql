-- Troca capas ilustradas (SVG) por fotos reais de prédios modernos.
UPDATE properties
SET image = REPLACE(image, '.svg', '.jpg')
WHERE image LIKE '/properties/%.svg';

UPDATE properties
SET tabs_json = REPLACE(tabs_json, '.svg', '.jpg')
WHERE tabs_json LIKE '%/properties/%.svg%';
