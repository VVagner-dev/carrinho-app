import { chaveProduto, numero } from './cupom';
import { semAcento } from './regras';
import type { Compra } from './tipos';

export interface PrecoPago {
  data: string;
  mercado: string;
  /** Por unidade ou por quilo. */
  centavos: number;
}

export interface ProdutoAnalisado {
  chave: string;
  nome: string;
  tamanho: string;
  medida: 'un' | 'kg';
  /** Da compra mais antiga para a mais nova. */
  historico: PrecoPago[];
  media: number;
  ultimo: number;
  mercados: { mercado: string; media: number; vezes: number }[];
}

const media = (v: number[]) => Math.round(v.reduce((s, n) => s + n, 0) / v.length);

/** Cada compra conta uma vez na média, mesmo levando várias unidades. */
export function analisar(compras: Compra[]): ProdutoAnalisado[] {
  const produtos = new Map<string, Omit<ProdutoAnalisado, 'media' | 'ultimo' | 'mercados'>>();
  for (const c of [...compras].sort((a, b) => a.data.localeCompare(b.data))) {
    for (const [chave, itens] of Map.groupBy(c.itens.filter((i) => i.quantidade > 0), chaveProduto)) {
      const { nome, tamanho, medida } = itens[0]!;
      const p = produtos.get(chave) ?? { chave, nome, tamanho, medida, historico: [] };
      const total = itens.reduce((s, i) => s + i.totalCentavos, 0);
      p.historico.push({ data: c.data, mercado: c.mercado, centavos: Math.round(total / itens.reduce((s, i) => s + i.quantidade, 0)) });
      produtos.set(chave, p);
    }
  }
  return [...produtos.values()].map((p) => ({
    ...p,
    media: media(p.historico.map((h) => h.centavos)),
    ultimo: p.historico.at(-1)!.centavos,
    mercados: [...Map.groupBy(p.historico, (h) => h.mercado)]
      .map(([mercado, h]) => ({ mercado, media: media(h.map((x) => x.centavos)), vezes: h.length }))
      .sort((a, b) => a.media - b.media),
  })).sort((a, b) => b.historico.length - a.historico.length || a.nome.localeCompare(b.nome, 'pt-BR'));
}

/** Quanto o último preço está acima (ou abaixo) da média, em %. Com uma compra só não há o que comparar. */
export const variacao = (p: ProdutoAnalisado) => (p.historico.length > 1 && p.media ? Math.round((p.ultimo / p.media - 1) * 100) : 0);

export const gastoNoMes = (compras: Compra[], anoMes: string) => {
  const doMes = compras.filter((c) => c.data.startsWith(anoMes));
  return { total: doMes.reduce((s, c) => s + c.totalCentavos, 0), vezes: doMes.length };
};

export const mesAnterior = (anoMes: string) => {
  const [a, m] = anoMes.split('-').map(Number) as [number, number];
  return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, '0')}`;
};

/** O produto que combina com um item da lista; com vários tamanhos, o comprado por último. */
export function produtoDaLista(nome: string, produtos: ProdutoAnalisado[]): ProdutoAnalisado | undefined {
  const alvo = semAcento(nome);
  return produtos.filter((p) => semAcento(p.nome) === alvo)
    .sort((a, b) => b.historico.at(-1)!.data.localeCompare(a.historico.at(-1)!.data))[0];
}

/** Peso ou volume em gramas ou ml. */
function emBase(texto: string): number | null {
  const m = /^(½|\d+(?:[.,]\d+)?)\s*(kg|g|l|ml)$/.exec(semAcento(texto));
  return m ? (m[1] === '½' ? 0.5 : numero(m[1])) * (m[2] === 'kg' || m[2] === 'l' ? 1000 : 1) : null;
}

/** Quanto o item da lista deve custar, pela média. Sem quantidade, conta um. */
export function estimar(quantidade: string, p: ProdutoAnalisado): number {
  const pedido = emBase(quantidade);
  if (p.medida === 'kg') return Math.round(p.media * (pedido ? pedido / 1000 : 1));
  const pacote = emBase(p.tamanho);
  if (pedido) return p.media * (pacote ? Math.max(1, Math.ceil(pedido / pacote - 0.01)) : 1);
  return p.media * (/^\d+(?:\s|$)/.test(quantidade) && !/d[uú]zia/i.test(quantidade) ? Math.max(1, parseInt(quantidade, 10)) : 1);
}
