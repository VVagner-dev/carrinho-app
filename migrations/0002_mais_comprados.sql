-- Quantas vezes o item saiu da lista por "Finalizar compra".
ALTER TABLE mercado_nomes ADD COLUMN vezes INTEGER NOT NULL DEFAULT 0;
