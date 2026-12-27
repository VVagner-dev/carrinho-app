import { APELIDOS, NOMES_CATALOGO, nomeConhecido } from './catalogo';
import { semAcento } from './regras';

export interface ItemFalado {
  nome: string;
  quantidade: string;
  /** Começa por um nome do catálogo ou já usado pela casa. */
  conhecido: boolean;
  /** Palavras ditas além do nome conhecido. */
  extras: number;
}

/** Nomes curtos que o catálogo só tem por extenso ("Pão francês"). */
const GENERICOS = ['Pão', 'Queijo', 'Carne', 'Peixe', 'Fruta', 'Verdura', 'Legume', 'Sabão', 'Molho', 'Tempero', 'Farinha', 'Ração', 'Remédio'];

const NUMEROS: Record<string, number> = {
  meio: 0.5, meia: 0.5, um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10,
  onze: 11, doze: 12, treze: 13, quatorze: 14, catorze: 14, quinze: 15, dezesseis: 16, dezessete: 17, dezoito: 18, dezenove: 19,
  vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70, oitenta: 80, noventa: 90, cem: 100, duzentos: 200, duzentas: 200, trezentos: 300, trezentas: 300,
  quatrocentos: 400, quatrocentas: 400, quinhentos: 500, quinhentas: 500,
};
/** Singular e plural de cada medida; as abreviadas não mudam. */
const MEDIDAS: [formas: string, um: string, varios: string][] = [
  ['kg quilo quilos kilo kilos', 'kg', 'kg'], ['g grama gramas', 'g', 'g'], ['l litro litros', 'L', 'L'], ['ml mililitro mililitros', 'ml', 'ml'],
  ['pacote pacotes', 'pacote', 'pacotes'], ['caixa caixas', 'caixa', 'caixas'], ['caixinha caixinhas', 'caixinha', 'caixinhas'],
  ['lata latas', 'lata', 'latas'], ['garrafa garrafas', 'garrafa', 'garrafas'], ['duzia duzias', 'dúzia', 'dúzias'],
  ['saco sacos', 'saco', 'sacos'], ['fardo fardos', 'fardo', 'fardos'], ['maco macos', 'maço', 'maços'], ['bandeja bandejas', 'bandeja', 'bandejas'],
  ['pote potes', 'pote', 'potes'], ['vidro vidros', 'vidro', 'vidros'], ['cartela cartelas', 'cartela', 'cartelas'],
  ['unidade unidades', 'unidade', 'unidades'], ['rolo rolos', 'rolo', 'rolos'], ['barra barras', 'barra', 'barras'],
  ['cabeca cabecas', 'cabeça', 'cabeças'], ['cacho cachos', 'cacho', 'cachos'], ['galao galoes', 'galão', 'galões'], ['tubo tubos', 'tubo', 'tubos'],
  ['frasco frascos', 'frasco', 'frascos'], ['peca pecas', 'peça', 'peças'], ['pe pes', 'pé', 'pés'], ['fatia fatias', 'fatia', 'fatias'],
  ['pacotinho pacotinhos', 'pacotinho', 'pacotinhos'], ['saquinho saquinhos', 'saquinho', 'saquinhos'], ['engradado engradados', 'engradado', 'engradados'],
];
const MEDIDA = new Map(MEDIDAS.flatMap(([formas, um, varios]) => formas.split(' ').map((f) => [f, { um, varios }] as const)));

const SEPARADORES = new Set([',', 'e', 'mais', 'tambem']);
const ARTIGOS = new Set(['o', 'a', 'os', 'as', 'uns', 'umas']);
const LIGACOES = new Set(['de', 'da', 'do', 'das', 'dos', 'para', 'pra', 'com', 'sem', 'em']);
const COMECO = /^(?:(?:por favor|alexa|eu|quero|preciso|precisamos|comprar|compra|compre|coloca|coloque|colocar|adiciona|adicione|adicionar|anota|anote|anotar|bota|poe|pega|pegar|pegue|traz|trazer|falta|faltam|faltou|acabou|acabaram|de)(?: |$))+/;
const FIM = /(?: (?:por favor|(?:na|a) (?:minha |nossa )?lista(?: (?:de compras|do mercado|de mercado))?|no (?:carrinho|mercado)))+$/;

const singular = (p: string) => (p.length <= 3 ? p : p.replace(/(?:oes|aes)$/, 'ao').replace(/ns$/, 'm').replace(/s$/, ''));
const raiz = (t: string) => semAcento(t).split(/[^a-z0-9]+/).filter(Boolean).map(singular).join(' ');

const CATALOGO = new Map([...GENERICOS, ...NOMES_CATALOGO].map((n) => [raiz(n), n]));
const FRASES_APELIDO = new Set(APELIDOS.map(raiz));
const MAIOR_NOME = 5;

/** Separa "leite, dois quilos de arroz e café" em itens, mesmo sem vírgulas, que o reconhecimento de voz quase nunca escreve. */
export function itensFalados(fala: string, usados: string[]): ItemFalado[] {
  let frase = fala.replace(/[.;!?]+(?=\s|$)/g, ' , ').replace(/,(?!\d)/g, ' , ').replace(/(\d)\s*(kg|ml|g|l)\b/gi, '$1 $2').replace(/\s+/g, ' ').trim();
  // semAcento mantém o número de letras, então os cortes valem para a frase original.
  frase = frase.slice(COMECO.exec(semAcento(frase))?.[0].length ?? 0);
  const corte = FIM.exec(semAcento(frase.replace(/[ ,]+$/, '')));
  if (corte) frase = frase.slice(0, corte.index);

  const ditas = frase.split(' ').filter(Boolean);
  const chaves = ditas.map(semAcento);
  const daCasa = new Map(usados.map((u) => [raiz(u), u]));

  /** O maior nome conhecido que começa nesta palavra. */
  function conhecido(em: number): { tamanho: number; nome: string } | null {
    for (let n = Math.min(MAIOR_NOME, ditas.length - em); n > 0; n--) {
      const pedaco = ditas.slice(em, em + n);
      if (pedaco.includes(',')) continue;
      const chave = raiz(pedaco.join(' '));
      const nome = CATALOGO.get(chave) ?? daCasa.get(chave) ?? (FRASES_APELIDO.has(chave) ? pedaco.join(' ') : null);
      if (nome) return { tamanho: n, nome };
    }
    return null;
  }

  function lerQuantidade(em: number) {
    let i = em;
    let valor = NUMEROS[chaves[i] ?? ''] ?? (/^\d+(?:[.,]\d+)?$/.test(chaves[i] ?? '') ? Number(chaves[i]!.replace(',', '.')) : null);
    if (valor !== null) i++;
    // "vinte e quatro"
    const resto = NUMEROS[chaves[i + 1] ?? ''];
    if (valor !== null && valor >= 20 && valor < 100 && valor % 10 === 0 && chaves[i] === 'e' && resto && resto >= 1 && resto < 10 && i + 2 < ditas.length) {
      valor += resto;
      i += 2;
    }
    const meio = () => {
      if (valor !== null && valor >= 1 && chaves[i] === 'e' && /^mei[oa]$/.test(chaves[i + 1] ?? '')) {
        valor += 0.5;
        i += 2;
      }
    };
    meio();
    // "três barras de cereal": a medida faz parte do nome.
    const medida = valor !== null && conhecido(i) ? undefined : MEDIDA.get(chaves[i] ?? '');
    // Medida sem número só vale em "pacote de arroz"; "barra de cereal" e parecidos são nomes.
    if (medida && valor === null && (chaves[i + 1] !== 'de' || conhecido(i))) return null;
    if (medida) i++;
    if (medida) meio();
    if (valor === null && !medida) return null;
    const comDe = chaves[i] === 'de';
    const n = valor ?? 1;
    const numero = n === 0.5 ? '½' : String(n).replace('.', ',');
    const texto = medida ? `${numero} ${n >= 2 ? medida.varios : medida.um}` : numero;
    return { fim: comDe ? i + 1 : i, texto, numero, varias: n >= 2, medida, semNumero: valor === null, comDe };
  }

  const itens: ItemFalado[] = [];
  /** Item do trecho atual que ainda pode receber a quantidade dita depois: "arroz dois quilos". */
  let anterior: ItemFalado | null = null;
  /** Houve vírgula ou "mais" depois do item: "arroz, dois quilos". */
  let separado = false;
  /** Medida dita sem número antes do item: "cabeça de alho, duas". */
  let medidaSolta: { um: string; varios: string } | undefined;
  let i = 0;
  while (i < ditas.length) {
    if (SEPARADORES.has(chaves[i]!)) {
      if (chaves[i] === ',' || chaves[i] === 'mais') separado = true;
      else anterior = null;
      i++;
      continue;
    }
    if (ARTIGOS.has(chaves[i]!)) {
      i++;
      continue;
    }
    const qtd = lerQuantidade(i);
    if (qtd) {
      i = qtd.fim;
      const acabou = i >= ditas.length || SEPARADORES.has(chaves[i]!);
      if (anterior && !anterior.quantidade && !qtd.comDe && (acabou || (qtd.medida && !separado))) {
        anterior.quantidade = qtd.texto;
        anterior = null;
        continue;
      }
      if (anterior && medidaSolta && !qtd.medida && acabou) {
        anterior.quantidade = `${qtd.numero} ${qtd.varias ? medidaSolta.varios : medidaSolta.um}`;
        anterior = null;
        continue;
      }
      if (acabou) continue;
    }
    const inicio = conhecido(i);
    const partes = inicio ? [inicio.nome] : [ditas[i]!];
    i += inicio?.tamanho ?? 1;
    // Junta o que descreve o item ("leite integral") até começar outro.
    while (i < ditas.length && !SEPARADORES.has(chaves[i]!)) {
      if (!LIGACOES.has(chaves[i - 1]!) && !LIGACOES.has(chaves[i]!) && (conhecido(i) || lerQuantidade(i))) break;
      partes.push(ditas[i]!);
      i++;
    }
    while (partes.length > 1 && LIGACOES.has(semAcento(partes.at(-1)!))) partes.pop();
    if (LIGACOES.has(semAcento(partes[0]!))) continue;
    anterior = { nome: nomeConhecido(partes.join(' '), usados).slice(0, 80), quantidade: qtd?.texto ?? '', conhecido: !!inicio, extras: inicio ? partes.length - 1 : partes.length };
    separado = false;
    medidaSolta = qtd?.semNumero ? qtd.medida : undefined;
    itens.push(anterior);
  }
  return itens;
}

const ENCHIMENTO = /^(?:(?:,|mais|menos|melhor|sao|e|ou|uns|umas|so|ai|entao|quero|precisa|preciso|pode|ser|pega|pegar|pegue|traz|trazer|compra|comprar|coloca|colocar|bota|anota)(?: |$))+/;

/** A quantidade quando a fala é só ela: "dois quilos", "pega 3 caixas". */
export function soQuantidade(fala: string): string {
  const frase = fala.replace(/[.,;!?]+(?=\s|$)/g, ' , ').replace(/\s+/g, ' ').trim();
  const resto = frase.slice(ENCHIMENTO.exec(semAcento(frase))?.[0].length ?? 0);
  // Um item de mentira na frente recebe a quantidade; qualquer outra palavra vira nome ou outro item.
  const [item, outro] = itensFalados(`xis ${resto}`, []);
  return item?.nome.toLowerCase() === 'xis' && !outro ? item.quantidade : '';
}

/** Foi dito um número que não ficou em nenhum item: vale perguntar à IA. */
export const perdeuQuantidade = (fala: string, itens: { nome: string; quantidade: string }[]) =>
  semAcento(fala).split(/[^a-z0-9]+/).filter((p) => !/^(?:um|uma)$/.test(p) && (p in NUMEROS || /^\d/.test(p))).length > 0
  && !itens.some((i) => i.quantidade || /\d/.test(i.nome));

/** Separa o que é novo do que já está na lista, inclusive repetido na mesma fala. */
export function separarRepetidos(itens: { nome: string; quantidade: string }[], naLista: Set<string>) {
  const jaTem = new Set(naLista);
  const novos: { nome: string; quantidade: string }[] = [];
  const repetidos: string[] = [];
  /** Já na lista, mas ditos agora com quantidade: "falta dois quilos de arroz". */
  const quantidades: { nome: string; quantidade: string }[] = [];
  for (const { nome, quantidade } of itens) {
    const chave = semAcento(nome);
    if (naLista.has(chave) && quantidade) quantidades.push({ nome, quantidade });
    else if (jaTem.has(chave)) repetidos.push(nome);
    else novos.push({ nome, quantidade });
    jaTem.add(chave);
  }
  return { novos, repetidos, quantidades };
}

export type ComandoFalado = { tipo: 'fim' } | { tipo: 'apagar'; nome: string };

/** "pronto" encerra; "apaga" desfaz a última fala; "tira o leite" tira só ele. */
export function comandoFalado(fala: string): ComandoFalado | null {
  const t = semAcento(fala).replace(/[.,!?]/g, '').trim();
  if (/^(?:pronto|terminei|terminou|acabei|chega|fim|e so|so isso|e so isso|pode parar|parar|para de ouvir)$/.test(t)) return { tipo: 'fim' };
  if (/^(?:desfaz|desfazer|cancela|errado)$/.test(t)) return { tipo: 'apagar', nome: '' };
  const m = /^(?:apaga|apague|tira|tire|remove|remova)(?: (?:o |a |os |as )?(.+))?$/.exec(t);
  return m ? { tipo: 'apagar', nome: !m[1] || /^(?:isso|esse|essa|ultimo|ultima)$/.test(m[1]) ? '' : m[1] } : null;
}

/** `antes`: também vale depois do item ("o arroz acabou", "leite tem"). */
const GATILHOS = (
  [
    ['falta', { falta: true, antes: false }, 'falta|faltam|faltou|faltando|precisa|precisamos|preciso|precisando|comprar|compra|compre|anota|anote|coloca|coloque|adiciona|adicione|bota|estamos sem|estou sem|ta sem|to sem'],
    ['acabou', { falta: true, antes: true }, 'acabou|acabaram|acabando|nao tem mais|nao tem|nao temos|tem pouco|tem pouca'],
    ['tem', { falta: false, antes: true }, 'tem|temos|tenho|sobrou|sobrando|nao precisa|nao falta|nao acabou'],
  ] as const
).flatMap(([, regra, frases]) => frases.split('|').map((f) => ({ ...regra, palavras: f.split(' ') })))
  .sort((a, b) => b.palavras.length - a.palavras.length);

/** Palavras de conversa que não fazem parte de nome de produto. */
const CONVERSA = new Set(
  'ainda ja bastante muito muita so aqui ali la ta esta estao tao acho que olha olhar ver deixa eu voce gente nos nao bom boa entao ne ah eh hum ok agora ai tambem esse essa isso este esta aquele aquela meu minha nosso nossa vai vou bem mesmo tudo pega pegar pegue traz trazer'.split(' '),
);
/** "leite tem": frase curta que já se resolve sem perguntar à IA. */
export const soDizQueTem = (fala: string) => /^(?:\S+ ){0,3}(?:tem|temos|nao precisa|nao falta)(?: \S+){0,2}$/.test(semAcento(fala).replace(/[.,!?]/g, ''));

const LUGAR = /\b(?:na|no|da|do) (?:geladeira|armario|despensa|prateleira|freezer|banheiro|cozinha|lavanderia|gaveta)\b/g;

/**
 * Para ouvir sem parar: anota "falta café", "o arroz acabou" e itens conhecidos ditos sozinhos;
 * pula "leite tem" e conversa.
 */
export function itensNotados(fala: string, usados: string[]): ItemFalado[] {
  const palavras = fala.replace(/[.;!?]+(?=\s|$)|,(?!\d)/g, ' , ').split(/\s+/).filter(Boolean);
  const chaves = palavras.map(semAcento);
  const itens: ItemFalado[] = [];
  let trecho: string[] = [];
  /** Regra dita antes deste trecho; sem ela, o trecho pode ser completado por um "tem" ou "acabou" depois. */
  let regra: { falta: boolean } | null = null;

  const ler = () => {
    let texto = trecho.join(' ');
    // semAcento mantém o tamanho, então dá para cortar o lugar na frase original.
    for (const m of [...semAcento(texto).matchAll(LUGAR)].reverse()) texto = texto.slice(0, m.index) + texto.slice(m.index + m[0].length);
    return itensFalados(texto, usados).filter((i) => (regra ? i.extras <= 3 : i.conhecido && i.extras <= 2));
  };
  const fechar = (depois?: { falta: boolean }) => {
    const lidos = ler();
    // "o café acabou, pega dois pacotes"
    const ultimo = itens.at(-1);
    if (ultimo && !ultimo.quantidade && !lidos.length && depois?.falta !== false && regra?.falta !== false) ultimo.quantidade = soQuantidade(trecho.join(' '));
    if (depois && !depois.falta) {
      // "leite e café tem" vale para os dois; "leite arroz tem", só para o arroz.
      if (!trecho.some((p) => p.toLowerCase() === 'e')) itens.push(...lidos.slice(0, -1));
    } else if (regra?.falta !== false) itens.push(...lidos);
    trecho = [];
  };

  for (let i = 0; i < palavras.length;) {
    const g = GATILHOS.find((x) => x.palavras.every((p, n) => chaves[i + n] === p));
    if (g) {
      if (g.antes && !regra && ler().length) {
        fechar(g);
        regra = null;
      } else {
        fechar();
        regra = g;
      }
      i += g.palavras.length;
      continue;
    }
    if (!CONVERSA.has(chaves[i]!)) trecho.push(palavras[i]!);
    i++;
  }
  fechar();
  return itens;
}
