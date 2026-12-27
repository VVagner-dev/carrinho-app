-- Opção de loja física: fica em "opcoes" com url vazia.

-- Fotos tiradas ou coladas pela pessoa, já reduzidas, em JPEG base64.
-- "opcao_id" vazio é foto enviada cuja opção não chegou a ser salva; a limpeza diária apaga.
CREATE TABLE fotos (
  id TEXT PRIMARY KEY,
  opcao_id TEXT REFERENCES opcoes (id) ON DELETE CASCADE,
  ordem INTEGER NOT NULL DEFAULT 0,
  criado_em INTEGER NOT NULL,
  dados TEXT NOT NULL
);
CREATE INDEX fotos_opcao ON fotos (opcao_id, ordem, id);
