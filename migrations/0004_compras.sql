-- Compras lidas do cupom fiscal. A foto não fica guardada.
CREATE TABLE compras (
  id TEXT PRIMARY KEY,
  mercado TEXT NOT NULL,
  cnpj TEXT NOT NULL DEFAULT '',
  -- Chave de acesso lida do QR code, quando o aparelho consegue: impede salvar o mesmo cupom duas vezes.
  chave TEXT UNIQUE,
  data TEXT NOT NULL,
  total_centavos INTEGER NOT NULL,
  criado_por TEXT NOT NULL,
  criado_em INTEGER NOT NULL,
  alterado_em INTEGER NOT NULL
);
CREATE INDEX compras_data ON compras (data);

CREATE TABLE compra_itens (
  compra_id TEXT NOT NULL REFERENCES compras (id) ON DELETE CASCADE,
  ordem INTEGER NOT NULL,
  descricao TEXT NOT NULL,
  nome TEXT NOT NULL,
  tamanho TEXT NOT NULL DEFAULT '',
  medida TEXT NOT NULL CHECK (medida IN ('un', 'kg')),
  quantidade REAL NOT NULL,
  total_centavos INTEGER NOT NULL,
  PRIMARY KEY (compra_id, ordem)
);
CREATE INDEX compra_itens_descricao ON compra_itens (descricao);
