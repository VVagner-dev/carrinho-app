import { lerPreco } from './regras';

export interface DadosPagina {
  nome: string | null;
  imagem: string | null;
  precoCentavos: number | null;
}

const LOJAS: [RegExp, string][] = [
  [/(^|\.)mercadoli[vb]re\.com(\.br)?$|(^|\.)meli\.la$/, 'Mercado Livre'],
  [/(^|\.)amazon\.com(\.br)?$|(^|\.)(amzn\.to|a\.co)$/, 'Amazon'],
  [/(^|\.)(magazineluiza|magalu)\.com(\.br)?$|(^|\.)magalu\.me$/, 'Magalu'],
  [/(^|\.)shopee\.com\.br$|(^|\.)shp\.ee$/, 'Shopee'],
  [/(^|\.)casasbahia\.com\.br$/, 'Casas Bahia'],
];

export function urlSegura(texto: unknown, base?: string): string | null {
  if (typeof texto !== 'string') return null;
  try {
    const u = new URL(texto.trim(), base);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : null;
  } catch {
    return null;
  }
}

/** Aceita "www.loja.com/x" e texto compartilhado com o link no meio. */
export function linkDigitado(texto: string): string | null {
  const achado = /https?:\/\/\S+/i.exec(texto)?.[0].replace(/[.,;!]+$/, '');
  if (achado) return urlSegura(achado);
  const t = texto.trim();
  return /^[\w-]+(\.[\w-]+)+([/?#]\S*)?$/.test(t) ? urlSegura(`https://${t}`) : null;
}

export function nomeLoja(url: string): string {
  const host = new URL(url).hostname.replace(/^www\./, '');
  return LOJAS.find(([r]) => r.test(host))?.[1] ?? host;
}

const ENTIDADES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decodificar = (t: string) =>
  t.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (tudo, c: string) => {
    if (c[0] !== '#') return ENTIDADES[c.toLowerCase()] ?? tudo;
    const n = /^#x/i.test(c) ? parseInt(c.slice(2), 16) : parseInt(c.slice(1), 10);
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : tudo;
  });

function metas(html: string): Map<string, string> {
  const mapa = new Map<string, string>();
  for (const [tag] of html.matchAll(/<meta\b[^>]*>/gi)) {
    const atributos: Record<string, string> = {};
    for (const m of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
      atributos[m[1]!.toLowerCase()] = decodificar(m[2] ?? m[3] ?? '');
    }
    const chave = (atributos.property ?? atributos.name ?? atributos.itemprop)?.toLowerCase();
    if (chave && atributos.content && !mapa.has(chave)) mapa.set(chave, atributos.content);
  }
  return mapa;
}

type Json = Record<string, unknown>;

function* objetos(no: unknown): Generator<Json> {
  if (Array.isArray(no)) for (const filho of no) yield* objetos(filho);
  else if (no && typeof no === 'object') {
    yield no as Json;
    yield* objetos((no as Json)['@graph']);
  }
}

function produtoJsonLd(html: string): Json | null {
  for (const [, corpo] of html.matchAll(/<script\b[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      for (const o of objetos(JSON.parse(corpo!))) {
        if ([o['@type']].flat().some((t) => t === 'Product' || t === 'ProductGroup')) return o;
      }
    } catch {
      // Bloco inválido: tenta o próximo.
    }
  }
  return null;
}

function primeiraImagem(v: unknown): unknown {
  const item = Array.isArray(v) ? v[0] : v;
  return item && typeof item === 'object' ? ((item as Json).url ?? (item as Json).contentUrl) : item;
}

function precoOferta(ofertas: unknown): number | null {
  for (const o of objetos(ofertas)) {
    const especificacao = [...objetos(o.priceSpecification)][0];
    const preco = lerPreco(o.price) ?? lerPreco(o.lowPrice) ?? lerPreco(especificacao?.price);
    if (preco !== null) return preco;
  }
  return null;
}

/** Lê os dados que as lojas publicam na própria página (JSON-LD e Open Graph). */
export function extrairDados(html: string, url: string): DadosPagina {
  const meta = metas(html);
  const ld = produtoJsonLd(html);
  const precoMeta = lerPreco(
    meta.get('product:price:amount') ?? meta.get('og:price:amount') ?? meta.get('price') ?? null,
  );
  const preco = precoOferta(ld?.offers) ?? precoMeta;
  // Sem sinal de produto, o título pode ser o de uma página de bloqueio.
  const ehProduto = ld !== null || preco !== null || meta.get('og:type')?.includes('product');
  const nome = ld && typeof ld.name === 'string' ? decodificar(ld.name) : ehProduto ? meta.get('og:title') : null;
  const imagem = primeiraImagem(ld?.image) ?? (ehProduto ? meta.get('og:image') : null);
  return { nome: nome?.trim().slice(0, 300) || null, imagem: urlSegura(imagem, url), precoCentavos: preco };
}
