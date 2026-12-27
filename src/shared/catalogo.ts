import { semAcento } from './regras';

/**
 * Produtos de mercado agrupados por sentido: digitar "limpeza" ou "churrasco" traz os itens do grupo.
 * Um item pode estar em vários grupos. Entre parênteses ficam outros nomes do mesmo item.
 */
const GRUPOS: [rotulo: string, sentidos: string, itens: string][] = [
  ['Básicos', 'basico despensa almoco janta comida mantimento cesta', 'Arroz, Feijão, Açúcar, Sal, Óleo (oleo de soja, fritura), Azeite, Macarrão (massa, espaguete, talharim), Farinha de trigo, Farinha de mandioca (farofa), Fubá (polenta), Molho de tomate (extrato), Café, Leite, Ovos, Alho, Cebola, Vinagre, Lentilha, Grão-de-bico, Milho para pipoca, Aveia, Tapioca, Cuscuz (flocao)'],
  ['Café da manhã', 'cafe da manha lanche padaria', 'Pão francês (paozinho, cacetinho), Pão de forma, Café, Leite, Manteiga, Margarina, Requeijão, Queijo muçarela (mussarela), Presunto, Pão de queijo, Bolo, Biscoito (bolacha), Torrada, Geleia, Mel, Granola, Cereal (sucrilhos), Iogurte, Achocolatado (nescau, toddy), Suco, Tapioca, Peito de peru, Mortadela, Doce de leite, Creme de avelã (nutella)'],
  ['Frutas', 'fruta feira hortifruti saudavel fresco', 'Banana, Maçã, Laranja, Limão, Mamão, Manga, Abacaxi, Melancia, Melão, Uva, Morango, Pera, Abacate, Maracujá, Tangerina (mexerica, bergamota), Kiwi, Goiaba, Coco'],
  ['Verduras e legumes', 'verdura legume salada feira hortifruti sopa saudavel fresco', 'Alface, Tomate, Cebola, Alho, Batata, Batata-doce, Cenoura, Pepino, Rúcula, Couve, Repolho, Brócolis, Couve-flor, Abobrinha, Berinjela, Beterraba, Chuchu, Abóbora (jerimum, moranga), Mandioca (aipim, macaxeira), Pimentão, Espinafre, Quiabo, Vagem, Milho verde, Gengibre, Cheiro-verde (salsinha, cebolinha), Coentro'],
  ['Carnes e peixes', 'carne acougue proteina mistura bife peixe', 'Carne moída, Bife, Picanha, Alcatra, Contrafilé, Acém, Costela, Frango, Peito de frango, Coxa de frango (sobrecoxa), Asa de frango, Linguiça, Bacon, Carne de porco (lombo, pernil, bisteca), Salsicha, Tilápia, Salmão, Camarão, Sardinha, Atum, Hambúrguer'],
  ['Churrasco', 'churrasco festa grelha', 'Carvão, Picanha, Linguiça, Asa de frango, Costela, Pão de alho, Queijo coalho, Sal grosso, Farinha de mandioca, Cerveja, Refrigerante, Gelo, Espeto, Copo descartável, Prato descartável, Acendedor'],
  ['Frios e laticínios', 'frio laticinio geladeira derivado queijo sanduiche', 'Leite, Queijo muçarela (mussarela), Queijo prato, Queijo minas, Parmesão (queijo ralado), Presunto, Mortadela, Peito de peru, Salame, Requeijão, Manteiga, Margarina, Iogurte, Creme de leite, Leite condensado, Leite em pó, Leite fermentado (yakult), Cream cheese, Ricota'],
  ['Bebidas', 'bebida beber sede', 'Água, Água com gás, Suco, Refrigerante (coca, guarana), Cerveja, Vinho, Água de coco, Chá, Café, Energético, Vodca, Gelo'],
  ['Doces e lanches', 'doce sobremesa lanche guloseima besteira petisco', 'Chocolate, Biscoito (bolacha), Biscoito recheado, Sorvete, Salgadinho (batata chips), Bala, Paçoca, Amendoim, Castanha, Gelatina, Pudim, Goiabada, Doce de leite, Barra de cereal, Milho para pipoca, Bolo'],
  ['Para fazer bolo', 'bolo confeitaria assar receita', 'Farinha de trigo, Fermento, Açúcar, Ovos, Leite, Chocolate em pó (cacau), Leite condensado, Creme de leite, Manteiga, Coco ralado, Amido de milho (maisena), Essência de baunilha, Granulado, Açúcar de confeiteiro, Mistura para bolo'],
  ['Temperos e molhos', 'tempero molho condimento', 'Sal, Pimenta-do-reino, Orégano, Colorau, Cominho, Páprica, Louro, Canela, Caldo de galinha (knorr), Tempero pronto, Molho de tomate (extrato), Ketchup, Maionese, Mostarda, Molho de soja (shoyu), Molho de pimenta, Molho inglês, Vinagre, Azeite, Alho, Cheiro-verde'],
  ['Enlatados', 'enlatado lata conserva', 'Atum, Sardinha, Milho em conserva, Ervilha, Azeitona, Palmito, Seleta de legumes, Creme de leite, Leite condensado, Champignon (cogumelo)'],
  ['Congelados', 'congelado freezer rapido pratico', 'Pizza, Lasanha, Pão de queijo, Batata frita, Hambúrguer, Nuggets, Sorvete, Açaí, Polpa de fruta, Legumes congelados, Macarrão instantâneo (miojo)'],
  ['Limpeza', 'limpeza limpar faxina casa cozinha louca chao banheiro', 'Detergente, Esponja, Desinfetante, Água sanitária (candida, qboa), Multiuso (veja), Limpa-vidros, Álcool, Sabão em barra, Saco de lixo, Pano de chão, Pano de prato, Papel-toalha, Vassoura, Rodo, Balde, Luva de limpeza, Palha de aço (bombril), Desengordurante, Limpador de banheiro, Pedra sanitária, Inseticida, Lustra-móveis'],
  ['Roupas', 'roupa lavar lavanderia lavagem', 'Sabão em pó (omo), Sabão líquido, Amaciante, Alvejante, Tira-manchas (vanish), Sabão em barra, Prendedor de roupa'],
  ['Higiene', 'higiene banho banheiro pessoal beleza cuidado', 'Papel higiênico, Sabonete, Shampoo (xampu), Condicionador, Creme dental (pasta de dente), Escova de dente, Fio dental, Enxaguante bucal, Desodorante, Absorvente, Barbeador (gilete), Espuma de barbear, Cotonete (haste flexivel), Algodão, Hidratante, Protetor solar, Lenço de papel, Lenço umedecido, Creme de cabelo'],
  ['Farmácia', 'farmacia remedio saude machucado', 'Curativo (band-aid), Álcool, Algodão, Soro fisiológico, Repelente, Termômetro, Vitamina C'],
  ['Bebê', 'bebe crianca nenem', 'Fralda, Lenço umedecido, Pomada para assadura, Leite em pó, Papinha, Shampoo infantil'],
  ['Pets', 'pet cachorro gato animal bicho', 'Ração para cachorro, Ração para gato, Areia para gato, Petisco para cachorro, Sachê para gato, Tapete higiênico'],
  ['Casa', 'casa utilidade cozinha descartavel', 'Lâmpada, Pilha, Fósforo, Isqueiro, Vela, Papel-alumínio, Filme plástico, Papel-manteiga, Filtro de café (coador), Guardanapo, Copo descartável, Prato descartável, Palito de dente, Saco para freezer, Pote plástico'],
];

interface Produto {
  nome: string;
  grupo: string;
  chave: string;
  palavras: string[];
  sinonimos: string[];
  sentidos: string[];
}
export interface Achado {
  nome: string;
  grupo: string;
}

const LIGACOES = new Set(['de', 'da', 'do', 'das', 'dos', 'para', 'pra', 'com', 'em', 'e', 'o', 'a']);
/** Palavras sem acento, sem ligações e sem o "s" do plural. */
const palavras = (t: string) =>
  semAcento(t).split(/[^a-z0-9]+/).filter((p) => p && !LIGACOES.has(p)).map((p) => (p.length > 3 ? p.replace(/s$/, '') : p));

const CATALOGO = new Map<string, Produto>();
export const APELIDOS: string[] = [];
for (const [grupo, sentidos, itens] of GRUPOS) {
  for (const item of itens.split(/, (?![^(]*\))/)) {
    const [, nome = item, outros = ''] = item.match(/^(.+?)(?: \((.+)\))?$/) ?? [];
    const chave = semAcento(nome);
    const p = CATALOGO.get(chave) ?? { nome, grupo, chave, palavras: palavras(nome), sinonimos: [], sentidos: [] };
    p.sinonimos.push(...palavras(outros));
    if (outros) APELIDOS.push(...outros.split(', '));
    p.sentidos.push(...palavras(sentidos), ...palavras(grupo));
    CATALOGO.set(chave, p);
  }
}

export const NOMES_CATALOGO = Array.from(CATALOGO.values(), (p) => p.nome);

const maiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const produtoDe = (nome: string): Produto =>
  CATALOGO.get(semAcento(nome)) ?? { nome: maiuscula(nome), grupo: '', chave: semAcento(nome), palavras: palavras(nome), sinonimos: [], sentidos: [] };

/** Uma letra trocada, sobrando, faltando ou invertida no começo da palavra. */
function quaseIgual(digitado: string, palavra: string): boolean {
  if (digitado.length < 4 || digitado[0] !== palavra[0]) return false;
  let i = 0;
  while (i < digitado.length && digitado[i] === palavra[i]) i++;
  const [d, p] = [digitado.slice(i), palavra.slice(i)];
  return p.startsWith(d.slice(1)) && p.length > 0 && d.length > 1
    || p.slice(1).startsWith(d.slice(1))
    || p.slice(1).startsWith(d)
    || (d.length > 1 && p.length > 1 && d[0] === p[1] && d[1] === p[0] && p.slice(2).startsWith(d.slice(2)));
}

function nota(p: Produto, termo: string, corrigir: boolean): number {
  if (p.palavras.some((x) => x.startsWith(termo))) return 4;
  if (p.sinonimos.some((x) => x.startsWith(termo))) return 3;
  if (termo.length >= 3 && p.sentidos.some((x) => x.startsWith(termo))) return 1;
  return corrigir && [...p.palavras, ...p.sinonimos].some((x) => quaseIgual(termo, x)) ? 0.5 : 0;
}

/** Busca por nome, apelido, erro de digitação e sentido. Os nomes já usados pela casa vêm antes em caso de empate. */
export function buscarItens(texto: string, usados: string[], naLista: Set<string>, limite = 6): Achado[] {
  const inteiro = semAcento(texto);
  const termos = palavras(texto);
  if (!termos.length) return [];
  const todos = new Map([...usados.map(produtoDe), ...CATALOGO.values()].map((p) => [p.chave, p]));
  const procurar = (corrigir: boolean) =>
    [...todos.values()].filter((p) => !naLista.has(p.chave)).flatMap((p) => {
      const pontos = Math.min(...termos.map((t) => nota(p, t, corrigir)));
      return pontos ? [{ p, pontos: pontos + (p.chave.startsWith(inteiro) ? 1 : 0) }] : [];
    });
  // A correção de digitação só entra quando nada combina: "carne" não deve trazer "canela".
  let achados = procurar(false);
  if (!achados.length) achados = procurar(true);
  return achados.sort((a, b) => b.pontos - a.pontos).slice(0, limite).map(({ p }) => ({ nome: p.nome, grupo: p.grupo }));
}

export const maisComprados = (nomes: string[], naLista: Set<string>, limite = 6): string[] =>
  nomes.map(produtoDe)
    .filter((p, i, todos) => !naLista.has(p.chave) && todos.findIndex((q) => q.chave === p.chave) === i)
    .slice(0, limite).map((p) => p.nome);

/** "acucar" vira "Açúcar". Fora do catálogo, vale a grafia que a casa já usa, a não ser que se digite com acento. */
export function nomeConhecido(texto: string, usados: string[]): string {
  const nome = texto.trim();
  const chave = semAcento(nome);
  const daCasa = nome.toLowerCase() === chave ? usados.find((u) => semAcento(u) === chave) : undefined;
  return CATALOGO.get(chave)?.nome ?? maiuscula(daCasa ?? nome);
}
