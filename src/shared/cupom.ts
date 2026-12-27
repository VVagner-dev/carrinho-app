import { semAcento } from './regras';
import type { CupomLido, ItemCompra } from './tipos';

export interface ItemLido {
  descricao: string;
  quantidade: number;
  medida: 'un' | 'kg';
  unitario: number;
  totalCentavos: number;
}

/** O que a IA devolve de uma foto. */
export interface ParteLida {
  mercado: string;
  cnpj: string;
  data: string;
  qtdItens: number;
  /** Antes do desconto. */
  total: number;
  desconto: number;
  itens: ItemLido[];
}

/** Aceita 1.235, "1,235" e "1.234,56". */
export function numero(v: unknown): number {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  if (typeof v !== 'string') return 0;
  const t = v.replace(/[^\d.,]/g, '');
  return Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t) || 0;
}
const centavos = (v: unknown) => Math.round(numero(v) * 100);
const linha = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

/** Lê o JSON do modelo; null quando não veio o formato pedido. */
export function lerParte(resposta: unknown): ParteLida | null {
  let d = resposta;
  if (typeof d === 'string') {
    try {
      d = JSON.parse(d.slice(d.indexOf('{'), d.lastIndexOf('}') + 1));
    } catch {
      return null;
    }
  }
  const b = d as Record<string, unknown> | null;
  if (!b || !Array.isArray(b.itens)) return null;
  return {
    mercado: linha(b.mercado, 80), cnpj: String(b.cnpj ?? '').replace(/\D/g, '').slice(0, 14), data: linha(b.data, 10),
    qtdItens: numero(b.qtd_itens), total: centavos(b.total), desconto: centavos(b.desconto),
    itens: b.itens.flatMap((i): ItemLido[] => {
      if (!Array.isArray(i)) return [];
      const descricao = linha(i[0], 80).toUpperCase();
      const totalCentavos = centavos(i[4]);
      const quantidade = numero(i[1]);
      if (!descricao || totalCentavos <= 0) return [];
      const medida = /^kg?$/i.test(String(i[2]).trim()) || !Number.isInteger(quantidade) ? 'kg' : 'un';
      return [{ descricao, quantidade: quantidade > 0 ? quantidade : 1, medida, unitario: centavos(i[3]), totalCentavos }];
    }),
  };
}

const mesmaDescricao = (a: ItemLido, b: ItemLido) => a.descricao.slice(0, 6) === b.descricao.slice(0, 6);
const mesmoValor = (a: ItemLido, b: ItemLido) => a.totalCentavos === b.totalCentavos && a.quantidade === b.quantidade;
const contaFecha = (i: ItemLido) => Math.abs(i.quantidade * i.unitario - i.totalCentavos) <= 1.01;

/**
 * As fotos de um cupom comprido repetem um pedaço entre uma e outra: junta sem contar duas vezes.
 * Perto do corte a leitura erra mais, então aceita enganos no trecho repetido, ignora até duas linhas
 * soltas em cada borda e fica com a versão lida mais longe do corte.
 */
export function juntarItens(partes: ItemLido[][]): ItemLido[] {
  return partes.reduce((tudo, parte) => {
    let melhor = { nota: 0, itens: [...tudo, ...parte] };
    for (let fim = 0; fim <= 2; fim++) for (let comeco = 0; comeco <= 2; comeco++) {
      const a = tudo.slice(0, Math.max(0, tudo.length - fim));
      const b = parte.slice(comeco);
      for (let k = Math.min(a.length, b.length); k > 0; k--) {
        const antes = a.slice(-k);
        const iguais = antes.filter((x, n) => mesmaDescricao(x, b[n]!)).length;
        const valores = antes.filter((x, n) => mesmoValor(x, b[n]!)).length;
        if (iguais < Math.ceil((k * 2) / 3) || (k === 1 && !valores)) continue;
        const nota = iguais + valores - (fim + comeco) / 2;
        if (nota <= melhor.nota) continue;
        const repetidos = antes.map((x, n) => {
          const y = b[n]!;
          if (contaFecha(x) !== contaFecha(y)) return contaFecha(x) ? x : y;
          return n < k / 2 ? x : y;
        });
        melhor = { nota, itens: [...a.slice(0, -k), ...repetidos, ...b.slice(k)] };
      }
    }
    return melhor.itens;
  }, [] as ItemLido[]);
}

const UNIDADE: Record<string, string> = { KG: 'kg', G: 'g', GR: 'g', ML: 'ml', L: 'L', LT: 'L' };

/** "CAFE PILAO TRAD 500G" tem 500 g; "OVOS BCO C/30", 30 un. */
export function tamanhoDe(descricao: string): string {
  const medida = /(?:^|[^\d.,])(\d+(?:[.,]\d+)?)\s?(KG|GR|G|ML|LT|L)\b/.exec(descricao);
  if (medida) return `${medida[1]!.replace('.', ',')} ${UNIDADE[medida[2]!]}`;
  const varios = /\bC\/?\s?(\d+)\b/.exec(descricao) ?? /\b(\d+)\s?UN\b/.exec(descricao);
  return varios ? `${varios[1]} un` : '';
}

/** Quantidade vezes preço tem de dar o total da linha; peso redondo costuma ser leitura errada. */
const estranho = (i: ItemLido) =>
  !contaFecha(i) || (i.medida === 'un' && /\bKG$/.test(i.descricao) && !/\d\s?KG$/.test(i.descricao));

/** "2026-02-31" é aceito pelo navegador e vira março: confere a volta. */
export function dataExiste(t: string): boolean {
  const dia = /^\d{4}-\d{2}-\d{2}$/.test(t) ? Date.parse(`${t}T12:00:00Z`) : NaN;
  return !Number.isNaN(dia) && new Date(dia).toISOString().startsWith(t);
}

/** O ano sai errado com frequência; o cupom é quase sempre recente. */
export function corrigirData(lida: string, hoje: string, anoMes?: string): { data: string; certa: boolean } {
  if (!dataExiste(lida)) return { data: hoje, certa: false };
  const [, mes, dia] = lida.split('-');
  if (anoMes) {
    return { data: `${anoMes}-${dia}`, certa: true };
  }
  const umAnoAtras = `${Number(hoje.slice(0, 4)) - 1}${hoje.slice(4)}`;
  if (lida <= hoje && lida > umAnoAtras) return { data: lida, certa: true };
  const neste = `${hoje.slice(0, 4)}-${mes}-${dia}`;
  return { data: neste <= hoje ? neste : `${Number(hoje.slice(0, 4)) - 1}-${mes}-${dia}`, certa: false };
}

/** A chave de 44 números do QR code: estado, ano e mês, CNPJ do mercado… */
export function lerChave(qr: string): string | null {
  const chave = /(?:^|\D)(\d{44})(?:\D|$)/.exec(qr)?.[1];
  return chave && Number(chave.slice(4, 6)) >= 1 && Number(chave.slice(4, 6)) <= 12 ? chave : null;
}

export function montarCupom(partes: ParteLida[], hoje: string, chave: string | null): CupomLido {
  const primeiro = <K extends keyof ParteLida>(campo: K) => partes.find((p) => p[campo])?.[campo];
  const itens = juntarItens(partes.map((p) => p.itens));
  const soma = itens.reduce((s, i) => s + i.totalCentavos, 0);
  // O rodapé está na última foto.
  const rodape = partes.findLast((p) => p.total > 0);
  const { data, certa } = corrigirData(partes.findLast((p) => dataExiste(p.data))?.data ?? '', hoje, chave ? `20${chave.slice(2, 4)}-${chave.slice(4, 6)}` : undefined);
  const avisos: string[] = [];
  const reais = (c: number) => `R$ ${(c / 100).toFixed(2).replace('.', ',')}`;
  const desconto = rodape && rodape.desconto < rodape.total ? rodape.desconto : 0;
  // Às vezes o modelo devolve o valor já com desconto.
  // Diferença de centavos é um algarismo mal lido no total: vale a soma.
  const confere = rodape && [rodape.total, rodape.total + desconto].some((t) => Math.abs(t - soma) <= 9);
  if (!rodape) avisos.push('Não achei o total do cupom. Usei a soma dos itens.');
  else if (!confere) avisos.push(`Os itens somam ${reais(soma)}, mas o cupom diz ${reais(rodape.total)}. Pode faltar item ou haver valor errado.`);
  // Quando a soma bate, a contagem não acrescenta nada, e a IA às vezes a inventa.
  const qtd = rodape?.qtdItens;
  if (!confere && qtd && qtd !== itens.length) avisos.push(`O cupom diz ${qtd} itens e li ${itens.length}.`);
  if (!certa) avisos.push('Confira a data da compra.');
  return {
    mercado: primeiro('mercado') ?? '', cnpj: chave?.slice(6, 20) ?? primeiro('cnpj') ?? '', data,
    totalCentavos: confere ? soma - desconto : rodape ? rodape.total - desconto : soma,
    itens: itens.map((i) => ({
      descricao: i.descricao, nome: '', tamanho: i.medida === 'kg' ? '' : tamanhoDe(i.descricao), medida: i.medida,
      quantidade: i.quantidade, totalCentavos: i.totalCentavos, conferir: estranho(i),
    })),
    avisos,
  };
}

/** "FEIJ PTO KICALDO 1KG" vira "Feij pto kicaldo", para quando a IA não sugere um nome. */
export function nomeDoCupom(descricao: string): string {
  const t = descricao.replace(/\s\d+(?:[.,]\d+)?\s?(?:KG|GR|G|ML|LT|L|UN)\b|\sC\/?\s?\d+\b|\sKG$/g, '').trim().toLowerCase();
  return t.charAt(0).toUpperCase() + t.slice(1) || descricao;
}

export const chaveProduto = (i: Pick<ItemCompra, 'nome' | 'tamanho' | 'medida'>) => `${semAcento(i.nome)}|${semAcento(i.tamanho)}|${i.medida}`;
