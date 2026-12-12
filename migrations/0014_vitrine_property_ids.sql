-- Seleção de imóveis incluídos em cada vitrine compartilhada
ALTER TABLE vitrines ADD COLUMN property_ids_json TEXT;
