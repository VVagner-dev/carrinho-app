import { DIAS_COMPRADO, DIA_MS, type ItemMercado, type Opcao, type OpMercado, type Produto } from './tipos';

const PESO = { urgente: 0, normal: 1, sem_pressa: 2 } as const;

/** Urgentes primeiro; dentro de cada nível, a data mais próxima. */
export function ordenarProdutos(produtos: Produto[]): Produto[] {
  return [...produtos].sort(
    (a, b) =>
      PESO[a.urgencia] - PESO[b.urgencia] ||
      (a.dataLimite ?? '9999').localeCompare(b.dataLimite ?? '9999') ||
      a.criadoEm - b.criadoEm,
  );
}

/** Favorita no topo, depois a mais barata; sem preço fica no fim. */
export function ordenarOpcoes(opcoes: Opcao[]): Opcao[] {
  return [...opcoes].sort(
    (a, b) =>
      Number(b.favorita) - Number(a.favorita) ||
      (a.precoCentavos ?? Infinity) - (b.precoCentavos ?? Infinity) ||
      a.criadoEm - b.criadoEm,
  );
}

export function menorPreco(opcoes: Opcao[]): number | null {
  const precos = opcoes.flatMap((o) => (o.precoCentavos === null ? [] : [o.precoCentavos]));
  return precos.length ? Math.min(...precos) : null;
}

/** Só link pode ficar incompleto; na loja física a pessoa anota o que quiser. */
export const incompleta = (o: Pick<Opcao, 'url' | 'nome' | 'precoCentavos'>) =>
  o.url !== null && (o.nome === null || o.precoCentavos === null);

export const semAcento = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

export function filtrarOpcoes(opcoes: Opcao[], busca: string, min: number | null, max: number | null): Opcao[] {
  const alvo = semAcento(busca);
  return opcoes.filter((o) => {
    if (alvo && !semAcento(`${o.nome ?? ''} ${o.loja}`).includes(alvo)) return false;
    if (min === null && max === null) return true;
    return o.precoCentavos !== null && o.precoCentavos >= (min ?? 0) && o.precoCentavos <= (max ?? Infinity);
  });
}

export const limiteComprados = (agora: number) => agora - DIAS_COMPRADO * DIA_MS;

export const diasRestantes = (compradoEm: number, agora: number) =>
  Math.max(1, Math.ceil((compradoEm - limiteComprados(agora)) / DIA_MS));

/** Aceita "1.399,90", "1399.90", "R$ 189" e "1.399". */
export function lerPreco(valor: unknown): number | null {
  if (typeof valor === 'number') return Number.isFinite(valor) && valor > 0 ? Math.round(valor * 100) : null;
  if (typeof valor !== 'string') return null;
  let t = valor.replace(/[^\d.,]/g, '');
  const decimal = /[.,](\d{1,2})$/.exec(t);
  t = decimal
    ? `${t.slice(0, decimal.index).replace(/[.,]/g, '')}.${decimal[1]}`
    : t.replace(/[.,]/g, '');
  const n = Number(t);
  return t && Number.isFinite(n) && n > 0 ? Math.round(n * 100) : null;
}

/** No formulário, "10x 189,90" é engano, não R$ 10.189,90: só aceita um número. */
export const precoDigitadoValido = (texto: string) =>
  !texto.trim() || (/^\s*(R\$)?\s*\d[\d.,]*\s*(reais)?\s*$/i.test(texto) && lerPreco(texto) !== null);

export function aplicarOps(itens: ItemMercado[], ops: OpMercado[]): ItemMercado[] {
  return ops.reduce((lista, op) => {
    switch (op.tipo) {
      case 'adicionar':
        return lista.some((i) => i.id === op.id)
          ? lista
          : [...lista, { id: op.id, nome: op.nome, quantidade: op.quantidade, riscado: false, criadoEm: op.criadoEm }];
      case 'riscar':
        return lista.map((i) => (i.id === op.id ? { ...i, riscado: op.riscado } : i));
      case 'remover':
        return lista.filter((i) => i.id !== op.id);
      case 'finalizar':
        return lista.filter((i) => !(i.riscado && op.ids.includes(i.id)));
      case 'restaurar':
        return [...lista, ...op.itens.filter((novo) => !lista.some((i) => i.id === novo.id))];
    }
  }, itens);
}

/** Riscados descem para o fim, mantendo a ordem em que foram anotados. */
export const ordenarMercado = (itens: ItemMercado[]) =>
  [...itens].sort((a, b) => Number(a.riscado) - Number(b.riscado) || a.criadoEm - b.criadoEm);

export function nivelCarrinho(feitos: number, total: number): 0 | 1 | 2 | 3 {
  if (!feitos || !total) return 0;
  return Math.min(3, Math.ceil((feitos / total) * 3)) as 1 | 2 | 3;
}
