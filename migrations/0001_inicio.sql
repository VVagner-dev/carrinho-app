CREATE TABLE produtos (
  id TEXT PRIMARY KEY,
  nome TEXT NOT NULL,
  urgencia TEXT NOT NULL DEFAULT 'sem_pressa' CHECK (urgencia IN ('urgente', 'normal', 'sem_pressa')),
  data_limite TEXT,
  criado_por TEXT NOT NULL,
  criado_em INTEGER NOT NULL,
  comprado_em INTEGER
);

CREATE TABLE opcoes (
  id TEXT PRIMARY KEY,
  produto_id TEXT NOT NULL REFERENCES produtos (id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  loja TEXT NOT NULL,
  nome TEXT,
  imagem TEXT,
  preco_centavos INTEGER,
  preco_visto_em INTEGER,
  observacao TEXT NOT NULL DEFAULT '',
  favorita INTEGER NOT NULL DEFAULT 0,
  criado_por TEXT NOT NULL,
  criado_em INTEGER NOT NULL
);
CREATE INDEX opcoes_produto ON opcoes (produto_id);

CREATE TABLE mercado (
  id TEXT PRIMARY KEY,
  nome TEXT NOT NULL,
  quantidade TEXT NOT NULL DEFAULT '',
  riscado INTEGER NOT NULL DEFAULT 0,
  criado_em INTEGER NOT NULL
);

-- Só o nome fica guardado, para sugerir ao digitar.
CREATE TABLE mercado_nomes (
  nome TEXT PRIMARY KEY COLLATE NOCASE,
  usado_em INTEGER NOT NULL
);

-- Evita repetir uma mudança reenviada depois de uma queda de sinal.
CREATE TABLE mercado_ops (
  id TEXT PRIMARY KEY,
  feita_em INTEGER NOT NULL
);
