-- Remove a coluna "Em conexão"; leads nessa etapa voltam para Novos leads.
UPDATE leads
SET column_id = 'novos-leads'
WHERE column_id = 'em-conexao';
