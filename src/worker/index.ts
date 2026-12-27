import { Hono } from 'hono';
import { entender, lerFotosCupom, nomearItens, transcrever } from './ia';
import { NOMES_CATALOGO, nomeConhecido } from '../shared/catalogo';
import { dataExiste, montarCupom, nomeDoCupom, type ParteLida } from '../shared/cupom';
import { extrairDados, nomeLoja, urlSegura, type DadosPagina } from '../shared/extrair';
import { limiteComprados, semAcento } from '../shared/regras';
import { DIA_MS, LOJA_FISICA, MAX_FOTOS, MAX_ITENS_COMPRA, MAX_PARTES_CUPOM, type Compra, type Estado, type ItemCompra, type Opcao, type OpMercado, type Produto, type Urgencia } from '../shared/tipos';

interface Env {
  DB: D1Database;
  AI: Ai;
  CODIGO_CASA: string;
}

const app = new Hono<{ Bindings: Env; Variables: { pessoa: string } }>().basePath('/api');

class Invalido extends Error {}

app.onError((erro, c) => {
  if (erro instanceof Invalido || erro instanceof SyntaxError) return c.json({ erro: erro.message }, 400);
  console.error(erro);
  return c.json({ erro: 'Algo deu errado no servidor.' }, 500);
});

async function mesmoCodigo(a: string, b: string): Promise<boolean> {
  const resumo = async (t: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)));
  const [x, y] = await Promise.all([resumo(a), resumo(b)]);
  return x.reduce((dif, byte, i) => dif | (byte ^ y[i]!), 0) === 0;
}

// Fica antes da checagem do código porque <img> não envia cabeçalho; o id sorteado é o segredo.
app.get('/fotos/:id', async (c) => {
  const foto = await c.env.DB.prepare('SELECT dados FROM fotos WHERE id = ?').bind(c.req.param('id')).first<{ dados: string }>();
  if (!foto) return c.json({ erro: 'Essa foto não existe mais.' }, 404);
  const binario = atob(foto.dados);
  const bytes = new Uint8Array(binario.length);
  for (let i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i);
  return c.body(bytes, 200, {
    'Content-Type': 'image/jpeg',
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'private, max-age=31536000, immutable',
  });
});

app.use('*', async (c, next) => {
  const codigo = c.req.header('Authorization')?.replace(/^Bearer /, '') ?? '';
  if (!c.env.CODIGO_CASA || !(await mesmoCodigo(codigo, c.env.CODIGO_CASA))) {
    return c.json({ erro: 'Código da casa incorreto.' }, 401);
  }
  let pessoa = '';
  try {
    pessoa = decodeURIComponent(c.req.header('X-Pessoa') ?? '').trim();
  } catch {
    // Cabeçalho malformado: segue sem nome.
  }
  c.set('pessoa', pessoa.slice(0, 40) || 'Alguém');
  await next();
});

function texto(v: unknown, campo: string, max = 300, obrigatorio = true): string {
  const t = typeof v === 'string' ? v.trim() : '';
  if (obrigatorio && !t) throw new Invalido(`Preencha ${campo}.`);
  if (t.length > max) throw new Invalido(`O campo ${campo} está muito longo.`);
  return t;
}

const URGENCIAS: Urgencia[] = ['urgente', 'normal', 'sem_pressa'];

function dadosProduto(b: Record<string, unknown>) {
  const urgencia = (b.urgencia ?? 'sem_pressa') as Urgencia;
  if (!URGENCIAS.includes(urgencia)) throw new Invalido('Urgência inválida.');
  const dataLimite = (b.dataLimite || null) as string | null;
  if (dataLimite !== null && !/^\d{4}-\d{2}-\d{2}$/.test(dataLimite)) throw new Invalido('Data inválida.');
  return { nome: texto(b.nome, 'o nome', 120), urgencia, dataLimite };
}

function dadosOpcao(b: Record<string, unknown>) {
  const preco = b.precoCentavos ?? null;
  if (preco !== null && (!Number.isSafeInteger(preco) || (preco as number) <= 0)) throw new Invalido('Preço inválido.');
  return {
    nome: texto(b.nome, 'o nome', 300, false) || null,
    imagem: urlSegura(b.imagem),
    preco: preco as number | null,
    observacao: texto(b.observacao, 'a observação', 200, false),
  };
}

/** Sem "fotos" no pedido (extensão, por exemplo), as fotos ficam como estão. */
function idsFotos(b: Record<string, unknown>): string[] | null {
  if (b.fotos === undefined) return null;
  if (!Array.isArray(b.fotos) || !b.fotos.every((f) => typeof f === 'string')) throw new Invalido('Fotos inválidas.');
  if (b.fotos.length > MAX_FOTOS) throw new Invalido(`Cabem até ${MAX_FOTOS} fotos.`);
  return b.fotos;
}

function guardarFotos(db: D1Database, opcaoId: string, ids: string[] | null): D1PreparedStatement[] {
  if (!ids) return [];
  return [
    db.prepare('DELETE FROM fotos WHERE opcao_id = ? AND id NOT IN (SELECT value FROM json_each(?))').bind(opcaoId, JSON.stringify(ids)),
    ...ids.map((id, ordem) =>
      db.prepare('UPDATE fotos SET opcao_id = ?1, ordem = ?2 WHERE id = ?3 AND (opcao_id IS NULL OR opcao_id = ?1)').bind(opcaoId, ordem, id)),
  ];
}

type Linha = Record<string, string | number | null>;

async function estado(db: D1Database): Promise<Estado> {
  const [produtos, opcoes, mercado, nomes, fotos, compras] = await db.batch<Linha>([
    db.prepare('SELECT * FROM produtos WHERE comprado_em IS NULL OR comprado_em > ?').bind(limiteComprados(Date.now())),
    db.prepare('SELECT * FROM opcoes'),
    db.prepare('SELECT * FROM mercado ORDER BY criado_em'),
    db.prepare('SELECT nome, vezes FROM mercado_nomes WHERE vezes > 0 ORDER BY vezes DESC, usado_em DESC LIMIT 300'),
    db.prepare('SELECT id, opcao_id FROM fotos WHERE opcao_id IS NOT NULL ORDER BY opcao_id, ordem'),
    db.prepare("SELECT COUNT(*) || '-' || COALESCE(MAX(alterado_em), 0) AS versao FROM compras"),
  ]);
  const porProduto = Map.groupBy(opcoes!.results, (o) => o.produto_id as string);
  const porOpcao = Map.groupBy(fotos!.results, (f) => f.opcao_id as string);
  return {
    produtos: produtos!.results.map((p) => ({
      id: p.id, nome: p.nome, urgencia: p.urgencia, dataLimite: p.data_limite, criadoPor: p.criado_por,
      criadoEm: p.criado_em, compradoEm: p.comprado_em,
      opcoes: (porProduto.get(p.id as string) ?? []).map((o) => ({
        id: o.id, url: o.url || null, fotos: (porOpcao.get(o.id as string) ?? []).map((f) => f.id), loja: o.loja, nome: o.nome, imagem: o.imagem, precoCentavos: o.preco_centavos,
        precoVistoEm: o.preco_visto_em, observacao: o.observacao, favorita: o.favorita === 1, criadoPor: o.criado_por,
        criadoEm: o.criado_em,
      }) as Opcao),
    }) as Produto),
    mercado: mercado!.results.map((i) => ({
      id: i.id as string, nome: i.nome as string, quantidade: i.quantidade as string, riscado: i.riscado === 1,
      criadoEm: i.criado_em as number,
    })),
    sugestoes: nomes!.results.map((n) => n.nome as string),
    comprados: nomes!.results.filter((n) => Number(n.vezes) > 0).length,
    versaoCompras: compras!.results[0]!.versao as string,
  };
}

app.get('/estado', async (c) => c.json(await estado(c.env.DB)));

app.post('/produtos', async (c) => {
  const p = dadosProduto(await c.req.json());
  const id = crypto.randomUUID();
  await c.env.DB.prepare(
    'INSERT INTO produtos (id, nome, urgencia, data_limite, criado_por, criado_em) VALUES (?, ?, ?, ?, ?, ?)',
  ).bind(id, p.nome, p.urgencia, p.dataLimite, c.var.pessoa, Date.now()).run();
  return c.json({ id }, 201);
});

app.put('/produtos/:id', async (c) => {
  const p = dadosProduto(await c.req.json());
  await c.env.DB.prepare('UPDATE produtos SET nome = ?, urgencia = ?, data_limite = ? WHERE id = ?')
    .bind(p.nome, p.urgencia, p.dataLimite, c.req.param('id')).run();
  return c.json({ ok: true });
});

app.put('/produtos/:id/comprado', async (c) => {
  const { comprado } = await c.req.json<{ comprado: boolean }>();
  await c.env.DB.prepare('UPDATE produtos SET comprado_em = ? WHERE id = ?')
    .bind(comprado ? Date.now() : null, c.req.param('id')).run();
  return c.json({ ok: true });
});

app.delete('/produtos/:id', async (c) => {
  await c.env.DB.prepare('DELETE FROM produtos WHERE id = ?').bind(c.req.param('id')).run();
  return c.json({ ok: true });
});

const VAZIA: DadosPagina = { nome: null, imagem: null, precoCentavos: null };

/** Muitas lojas bloqueiam esta leitura; nesse caso a opção é salva incompleta. */
async function lerPagina(url: string): Promise<DadosPagina> {
  const host = new URL(url).hostname;
  if (!host.includes('.') || /^[\d.]+$/.test(host) || host.endsWith('.local') || host.endsWith('.internal')) return VAZIA;
  try {
    const r = await fetch(url, {
      signal: AbortSignal.timeout(6000),
      headers: { Accept: 'text/html', 'Accept-Language': 'pt-BR,pt;q=0.9' },
    });
    if (!r.ok || !r.headers.get('Content-Type')?.includes('html')) return VAZIA;
    return extrairDados((await r.text()).slice(0, 3_000_000), r.url || url);
  } catch {
    return VAZIA;
  }
}

app.post('/fotos', async (c) => {
  const { dados } = await c.req.json<{ dados: unknown }>();
  // "/9j/" é o começo de todo JPEG em base64. Uma linha do D1 guarda até 2 MB.
  if (typeof dados !== 'string' || !/^\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(dados)) throw new Invalido('Foto inválida.');
  if (dados.length > 1_800_000) throw new Invalido('Essa foto é grande demais.');
  const id = crypto.randomUUID();
  await c.env.DB.prepare('INSERT INTO fotos (id, criado_em, dados) VALUES (?, ?, ?)').bind(id, Date.now(), dados).run();
  return c.json({ id }, 201);
});

app.post('/produtos/:id/opcoes', async (c) => {
  const b = await c.req.json<Record<string, unknown>>();
  const fisica = b.fisica === true;
  const url = fisica ? '' : urlSegura(b.url);
  if (url === null || url.length > 2000) throw new Invalido('Cole um link que comece com http.');
  const produtoId = c.req.param('id');
  const [produto, repetida] = await c.env.DB.batch<Linha>([
    c.env.DB.prepare('SELECT id FROM produtos WHERE id = ?').bind(produtoId),
    c.env.DB.prepare('SELECT id FROM opcoes WHERE produto_id = ? AND url = ? AND url <> \'\'').bind(produtoId, url),
  ]);
  if (!produto!.results.length) return c.json({ erro: 'Esse produto não existe mais.' }, 404);
  if (repetida!.results.length) return c.json({ erro: 'Esse link já está neste produto.' }, 409);
  const enviada = dadosOpcao(b);
  const fotos = idsFotos(b);
  const loja = fisica ? texto(b.loja, 'a loja', 80, false) || LOJA_FISICA : nomeLoja(url);
  const lida = fisica || (enviada.nome && enviada.preco) ? VAZIA : await lerPagina(url);
  const preco = enviada.preco ?? lida.precoCentavos;
  const nome = enviada.nome ?? lida.nome;
  const id = crypto.randomUUID();
  const agora = Date.now();
  const inserir = c.env.DB.prepare(
    `INSERT INTO opcoes (id, produto_id, url, loja, nome, imagem, preco_centavos, preco_visto_em, observacao, criado_por, criado_em)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).bind(id, produtoId, url, loja, nome, enviada.imagem ?? lida.imagem, preco, preco && agora,
    enviada.observacao, c.var.pessoa, agora);
  await c.env.DB.batch([inserir, ...guardarFotos(c.env.DB, id, fotos)]);
  return c.json({ id, incompleta: !fisica && (!nome || !preco) }, 201);
});

app.put('/opcoes/:id', async (c) => {
  const b = await c.req.json<Record<string, unknown>>();
  const o = dadosOpcao(b);
  const fotos = idsFotos(b);
  const id = c.req.param('id');
  const loja = b.loja === undefined ? null : texto(b.loja, 'a loja', 80, false) || LOJA_FISICA;
  // A data do preço só muda quando o preço muda; o nome da loja só é editável na loja física.
  const salvar = c.env.DB.prepare(
    `UPDATE opcoes SET nome = ?1, imagem = ?2, observacao = ?3,
       preco_visto_em = CASE WHEN ?4 IS NULL THEN NULL WHEN preco_centavos IS ?4 THEN preco_visto_em ELSE ?5 END,
       loja = CASE WHEN url = '' AND ?7 IS NOT NULL THEN ?7 ELSE loja END,
       preco_centavos = ?4 WHERE id = ?6`,
  ).bind(o.nome, o.imagem, o.observacao, o.preco, Date.now(), id, loja);
  await c.env.DB.batch([salvar, ...guardarFotos(c.env.DB, id, fotos)]);
  return c.json({ ok: true });
});

app.put('/opcoes/:id/favorita', async (c) => {
  const { favorita } = await c.req.json<{ favorita: boolean }>();
  await c.env.DB.prepare(
    `UPDATE opcoes SET favorita = (id = ?1 AND ?2)
     WHERE produto_id = (SELECT produto_id FROM opcoes WHERE id = ?1)`,
  ).bind(c.req.param('id'), favorita ? 1 : 0).run();
  return c.json({ ok: true });
});

app.delete('/opcoes/:id', async (c) => {
  await c.env.DB.prepare('DELETE FROM opcoes WHERE id = ?').bind(c.req.param('id')).run();
  return c.json({ ok: true });
});

function comandos(db: D1Database, op: OpMercado): D1PreparedStatement[] {
  switch (op.tipo) {
    case 'adicionar': {
      const nome = texto(op.nome, 'o item', 80);
      const criado = Number.isSafeInteger(op.criadoEm) ? op.criadoEm : Date.now();
      return [
        db.prepare('INSERT OR IGNORE INTO mercado (id, nome, quantidade, criado_em) VALUES (?, ?, ?, ?)')
          .bind(texto(op.id, 'o item', 60), nome, texto(op.quantidade, 'a quantidade', 40, false), criado),
      ];
    }
    case 'riscar':
      return [db.prepare('UPDATE mercado SET riscado = ? WHERE id = ?').bind(op.riscado ? 1 : 0, op.id)];
    case 'remover':
      return [db.prepare('DELETE FROM mercado WHERE id = ?').bind(op.id)];
    case 'finalizar':
      return [
        // Só o que foi comprado vira sugestão; nome digitado errado e removido não fica guardado.
        db.prepare(`INSERT INTO mercado_nomes (nome, usado_em, vezes)
          SELECT nome, ?1, 1 FROM mercado WHERE riscado = 1 AND id IN (SELECT value FROM json_each(?2)) GROUP BY nome COLLATE NOCASE
          ON CONFLICT (nome) DO UPDATE SET vezes = vezes + 1, usado_em = ?1`).bind(Date.now(), JSON.stringify(op.ids)),
        db.prepare('DELETE FROM mercado WHERE riscado = 1 AND id IN (SELECT value FROM json_each(?))').bind(JSON.stringify(op.ids)),
      ];
    case 'restaurar': {
      if (!Array.isArray(op.itens) || op.itens.length > 500) throw new Invalido('Lista de itens inválida.');
      const itens = JSON.stringify(op.itens.map((i) => ({
        id: texto(i?.id, 'o item', 60), nome: texto(i?.nome, 'o item', 80), quantidade: texto(i?.quantidade, 'a quantidade', 40, false),
        riscado: i.riscado ? 1 : 0, criadoEm: Number.isSafeInteger(i.criadoEm) ? i.criadoEm : Date.now(),
      })));
      const volta = db.prepare(`INSERT OR IGNORE INTO mercado (id, nome, quantidade, riscado, criado_em)
        SELECT value ->> 'id', value ->> 'nome', value ->> 'quantidade', value ->> 'riscado', value ->> 'criadoEm' FROM json_each(?)`).bind(itens);
      const desconta = db.prepare(`UPDATE mercado_nomes SET vezes = MAX(0, vezes - 1)
        WHERE nome IN (SELECT value ->> 'nome' FROM json_each(?))`).bind(itens);
      return op.compra ? [volta, desconta] : [volta];
    }
    default:
      throw new Invalido('Mudança desconhecida.');
  }
}

app.post('/mercado/ops', async (c) => {
  const db = c.env.DB;
  const { ops } = await c.req.json<{ ops: OpMercado[] }>();
  if (!Array.isArray(ops) || ops.length > 100) throw new Invalido('Lista de mudanças inválida.');
  const { results } = await db.prepare('SELECT id FROM mercado_ops WHERE id IN (SELECT value FROM json_each(?))')
    .bind(JSON.stringify(ops.map((o) => o.opId))).all<{ id: string }>();
  const feitas = new Set(results.map((r) => r.id));
  const novas = ops.filter((o) => !feitas.has(o.opId));
  if (novas.length) {
    await db.batch(novas.flatMap((op) => [
      db.prepare('INSERT INTO mercado_ops (id, feita_em) VALUES (?, ?)').bind(texto(op.opId, 'a mudança', 60), Date.now()),
      ...comandos(db, op),
    ]));
  }
  return c.json({ ok: true });
});

const MAX_AUDIO = 1_000_000;
const SEM_IA = { erro: 'A IA não está disponível agora.' };

/** O áudio só passa por aqui: nada é guardado. */
app.post('/voz/ouvir', async (c) => {
  const wav = new Uint8Array(await c.req.arrayBuffer());
  if (wav.length < 1000 || wav.length > MAX_AUDIO || String.fromCharCode(...wav.subarray(0, 4)) !== 'RIFF') throw new Invalido('Áudio inválido.');
  try {
    return c.json({ texto: await transcrever(c.env.AI, wav) });
  } catch (e) {
    console.error(e);
    return c.json(SEM_IA, 503);
  }
});

app.post('/voz/entender', async (c) => {
  const { fala } = await c.req.json<{ fala: unknown }>();
  const dita = texto(fala, 'a fala', 500);
  try {
    return c.json({ itens: await entender(c.env.AI, dita) });
  } catch (e) {
    console.error(e);
    return c.json(SEM_IA, 503);
  }
});

const JPEG = /^\/9j\/[A-Za-z0-9+/]+={0,2}$/;
const data = (v: unknown) => typeof v === 'string' && dataExiste(v);
const chaveValida = (v: unknown) => (typeof v === 'string' && /^\d{44}$/.test(v) ? v : null);

/** A foto só passa por aqui: nada é guardado até a pessoa conferir e salvar. */
app.post('/cupom/ler', async (c) => {
  const b = await c.req.json<{ partes: unknown; hoje: unknown; chave: unknown }>();
  const partes = b.partes;
  if (!Array.isArray(partes) || !partes.length || !partes.every((p): p is string => typeof p === 'string' && p.length < 1_800_000 && JPEG.test(p))) throw new Invalido('Foto inválida.');
  if (partes.length > MAX_PARTES_CUPOM) throw new Invalido('São fotos demais para um cupom só.');
  if (!data(b.hoje)) throw new Invalido('Data inválida.');
  let lidas: ParteLida[];
  try {
    lidas = await lerFotosCupom(c.env.AI, partes);
  } catch (e) {
    console.error(e);
    return c.json({ erro: 'Não consegui ler o cupom agora. Tente de novo em alguns minutos.' }, 503);
  }
  const cupom = montarCupom(lidas, b.hoje as string, chaveValida(b.chave));
  if (!cupom.itens.length) return c.json({ erro: 'Não achei itens nessa foto. Tire de novo, mais de perto e com luz.' }, 422);

  // O que a casa já corrigiu uma vez vale mais que a sugestão da IA.
  const descricoes = [...new Set(cupom.itens.map((i) => i.descricao))];
  const [conhecidos, mercado, usados] = await c.env.DB.batch<Linha>([
    c.env.DB.prepare(`SELECT i.descricao, i.nome, i.tamanho, MAX(c.alterado_em) FROM compra_itens i JOIN compras c ON c.id = i.compra_id
      WHERE i.descricao IN (SELECT value FROM json_each(?)) GROUP BY i.descricao`).bind(JSON.stringify(descricoes)),
    c.env.DB.prepare("SELECT mercado FROM compras WHERE cnpj = ? AND cnpj <> '' ORDER BY criado_em DESC LIMIT 1").bind(cupom.cnpj),
    c.env.DB.prepare('SELECT nome FROM mercado_nomes WHERE vezes > 0 ORDER BY vezes DESC LIMIT 100'),
  ]);
  const daCasa = new Map(conhecidos!.results.map((l) => [l.descricao as string, l]));
  const nomes = usados!.results.map((l) => l.nome as string);
  const sugeridos = await nomearItens(c.env.AI, descricoes.filter((d) => !daCasa.has(d)), [...new Set([...nomes, ...NOMES_CATALOGO])]);
  for (const i of cupom.itens) {
    const salvo = daCasa.get(i.descricao);
    i.nome = (salvo?.nome as string | undefined) ?? nomeConhecido(sugeridos.get(i.descricao) ?? nomeDoCupom(i.descricao), nomes);
    if (salvo && i.medida === 'un') i.tamanho = salvo.tamanho as string;
  }
  if (mercado!.results[0]) cupom.mercado = mercado!.results[0].mercado as string;
  return c.json(cupom);
});

function itemCompra(i: Partial<ItemCompra> | null): ItemCompra {
  const positivo = (v: unknown, max: number) => typeof v === 'number' && v > 0 && v <= max;
  if (!positivo(i?.quantidade, 10_000) || !positivo(i?.totalCentavos, 10_000_000) || !Number.isInteger(i!.totalCentavos)) {
    throw new Invalido(`Confira a quantidade e o valor de ${texto(i?.nome, 'o nome do item', 80)}.`);
  }
  return {
    descricao: texto(i!.descricao, 'a descrição', 80, false), nome: texto(i!.nome, 'o nome do item', 80), tamanho: texto(i!.tamanho, 'o tamanho', 20, false),
    medida: i!.medida === 'kg' ? 'kg' : 'un', quantidade: i!.quantidade!, totalCentavos: i!.totalCentavos!,
  };
}

app.get('/compras', async (c) => {
  // Dois anos bastam para as médias e não deixam o celular carregar a história inteira.
  const desde = new Date(Date.now() - 730 * DIA_MS).toISOString().slice(0, 10);
  const [compras, itens] = await c.env.DB.batch<Linha>([
    c.env.DB.prepare('SELECT * FROM compras WHERE data >= ? ORDER BY data DESC, criado_em DESC').bind(desde),
    c.env.DB.prepare('SELECT i.* FROM compra_itens i JOIN compras c ON c.id = i.compra_id WHERE c.data >= ? ORDER BY i.compra_id, i.ordem').bind(desde),
  ]);
  const porCompra = Map.groupBy(itens!.results, (i) => i.compra_id as string);
  return c.json(compras!.results.map((l) => ({
    id: l.id, mercado: l.mercado, cnpj: l.cnpj, chave: l.chave, data: l.data, totalCentavos: l.total_centavos, criadoPor: l.criado_por,
    itens: (porCompra.get(l.id as string) ?? []).map((i) => ({
      descricao: i.descricao, nome: i.nome, tamanho: i.tamanho, medida: i.medida, quantidade: i.quantidade, totalCentavos: i.total_centavos,
    })),
  }) as Compra));
});

app.post('/compras', async (c) => {
  const db = c.env.DB;
  const b = await c.req.json<Record<string, unknown>>();
  if (!data(b.data)) throw new Invalido('Data inválida.');
  if (!Number.isSafeInteger(b.totalCentavos) || (b.totalCentavos as number) <= 0) throw new Invalido('Confira o total da compra.');
  if (!Array.isArray(b.itens) || !b.itens.length || b.itens.length > MAX_ITENS_COMPRA) throw new Invalido('A compra precisa ter itens.');
  const itens = b.itens.map(itemCompra);
  const mercado = texto(b.mercado, 'o nome do mercado', 80);
  const cnpj = /^\d{14}$/.test(String(b.cnpj)) ? (b.cnpj as string) : '';
  const chave = chaveValida(b.chave);
  // Sem a chave, mesma data com o mesmo total só pode ser o mesmo cupom.
  const repetida = await db.prepare('SELECT 1 FROM compras WHERE chave = ?1 OR (data = ?2 AND total_centavos = ?3 AND (chave IS NULL OR ?1 IS NULL))')
    .bind(chave, b.data, b.totalCentavos).first();
  if (repetida) return c.json({ erro: 'Esse cupom já foi salvo.' }, 409);
  const id = crypto.randomUUID();
  const agora = Date.now();
  await db.batch([
    db.prepare('INSERT INTO compras (id, mercado, cnpj, chave, data, total_centavos, criado_por, criado_em, alterado_em) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?8)')
      .bind(id, mercado, cnpj, chave, b.data, b.totalCentavos, c.var.pessoa, agora),
    db.prepare(`INSERT INTO compra_itens (compra_id, ordem, descricao, nome, tamanho, medida, quantidade, total_centavos)
      SELECT ?, key, value ->> 'descricao', value ->> 'nome', value ->> 'tamanho', value ->> 'medida', value ->> 'quantidade', value ->> 'totalCentavos' FROM json_each(?)`)
      .bind(id, JSON.stringify(itens)),
  ]);
  return c.json({ id }, 201);
});

app.delete('/compras/:id', async (c) => {
  await c.env.DB.prepare('DELETE FROM compras WHERE id = ?').bind(c.req.param('id')).run();
  return c.json({ ok: true });
});

/** Corrige o nome de um produto em todas as compras; com o nome de outro, os dois viram um só. */
app.put('/compras/produto', async (c) => {
  const b = await c.req.json<Record<string, unknown>>();
  const de = texto(b.de, 'o nome', 80);
  const para = texto(b.para, 'o nome', 80);
  const tamanho = texto(b.tamanho, 'o tamanho', 20, false);
  const medida = b.medida === 'kg' ? 'kg' : 'un';
  const db = c.env.DB;
  const { results } = await db.prepare('SELECT DISTINCT nome FROM compra_itens WHERE tamanho = ? AND medida = ?').bind(tamanho, medida).all<{ nome: string }>();
  // O SQLite não ignora acentos: escolhe aqui as grafias que contam como o mesmo nome.
  const grafias = JSON.stringify(results.map((r) => r.nome).filter((n) => semAcento(n) === semAcento(de)));
  const alvo = 'nome IN (SELECT value FROM json_each(?1)) AND tamanho = ?2 AND medida = ?3';
  await db.batch([
    db.prepare(`UPDATE compras SET alterado_em = ?4 WHERE id IN (SELECT compra_id FROM compra_itens WHERE ${alvo})`).bind(grafias, tamanho, medida, Date.now()),
    db.prepare(`UPDATE compra_itens SET nome = ?4 WHERE ${alvo}`).bind(grafias, tamanho, medida, para),
  ]);
  return c.json({ ok: true });
});

app.all('*', (c) => c.json({ erro: 'Endereço não encontrado.' }, 404));

export default {
  fetch: app.fetch,
  async scheduled(_evento, env) {
    const agora = Date.now();
    await env.DB.batch([
      env.DB.prepare('DELETE FROM produtos WHERE comprado_em <= ?').bind(limiteComprados(agora)),
      env.DB.prepare('DELETE FROM mercado_ops WHERE feita_em < ?').bind(agora - 30 * DIA_MS),
      env.DB.prepare('DELETE FROM fotos WHERE opcao_id IS NULL AND criado_em < ?').bind(agora - DIA_MS),
    ]);
  },
} satisfies ExportedHandler<Env>;
