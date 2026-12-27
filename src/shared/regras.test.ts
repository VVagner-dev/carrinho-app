import { describe, expect, it } from 'vitest';
import { extrairDados, linkDigitado, nomeLoja, urlSegura } from './extrair';
import { aplicarOps, diasRestantes, filtrarOpcoes, incompleta, lerPreco, nivelCarrinho, ordenarOpcoes, ordenarProdutos, precoDigitadoValido } from './regras';
import { DIA_MS, type ItemMercado, type Opcao, type Produto } from './tipos';

const opcao = (p: Partial<Opcao>): Opcao => ({
  id: 'o', url: 'https://x.com', loja: 'Loja', nome: 'Ventilador', imagem: null, precoCentavos: 100, precoVistoEm: 0,
  observacao: '', favorita: false, criadoPor: 'A', criadoEm: 0, ...p,
});
const produto = (p: Partial<Produto>): Produto => ({
  id: 'p', nome: 'P', urgencia: 'normal', dataLimite: null, criadoPor: 'A', criadoEm: 0, compradoEm: null, opcoes: [], ...p,
});
const item = (id: string, riscado = false): ItemMercado => ({ id, nome: id, quantidade: '', riscado, criadoEm: 0 });

describe('lerPreco', () => {
  it.each([
    ['1.399,90', 139990], ['1399.90', 139990], ['R$ 189', 18900], ['1.399', 139900], ['1,399.00', 139900],
    ['189,5', 18950], [219.9, 21990], ['', null], ['grátis', null], [0, null], [null, null],
  ])('%s vira %s', (entrada, saida) => expect(lerPreco(entrada)).toBe(saida));
});

describe('ordem e filtro', () => {
  it('põe urgentes primeiro e depois a data mais próxima', () => {
    const lista = [
      produto({ id: 'c', urgencia: 'sem_pressa', dataLimite: '2027-01-01' }), produto({ id: 'b' }),
      produto({ id: 'a', dataLimite: '2027-01-20' }), produto({ id: 'u', urgencia: 'urgente' }),
    ];
    expect(ordenarProdutos(lista).map((p) => p.id)).toEqual(['u', 'a', 'b', 'c']);
  });
  it('mantém a favorita no topo e as sem preço no fim', () => {
    const lista = [
      opcao({ id: 'sem', precoCentavos: null }), opcao({ id: 'barata', precoCentavos: 10 }),
      opcao({ id: 'cara', precoCentavos: 90 }), opcao({ id: 'fav', precoCentavos: 99, favorita: true }),
    ];
    expect(ordenarOpcoes(lista).map((o) => o.id)).toEqual(['fav', 'barata', 'cara', 'sem']);
  });
  it('filtra por nome sem acento e por faixa de preço', () => {
    const lista = [opcao({ id: 'a', nome: 'Armário', precoCentavos: 500 }), opcao({ id: 'b', precoCentavos: null })];
    expect(filtrarOpcoes(lista, 'armario', null, null).map((o) => o.id)).toEqual(['a']);
    expect(filtrarOpcoes(lista, '', 100, 500).map((o) => o.id)).toEqual(['a']);
    expect(filtrarOpcoes(lista, '', null, 400)).toEqual([]);
  });
});

it('só cobra dados que faltam quando a opção tem link', () => {
  expect(incompleta(opcao({ precoCentavos: null }))).toBe(true);
  expect(incompleta(opcao({ url: null, nome: null, precoCentavos: null }))).toBe(false);
});

describe('mercado', () => {
  it('aplica a fila sem duplicar um item reenviado', () => {
    const add = { opId: '1', tipo: 'adicionar', id: 'x', nome: 'Arroz', quantidade: '', criadoEm: 1 } as const;
    expect(aplicarOps([], [add, add])).toHaveLength(1);
  });
  it('finaliza só o que estava riscado', () => {
    const r = aplicarOps([item('a', true), item('b'), item('c', true)], [{ opId: '1', tipo: 'finalizar', ids: ['a', 'b'] }]);
    expect(r.map((i) => i.id)).toEqual(['b', 'c']);
  });
  it('desfaz a compra sem duplicar o que continua na lista', () => {
    const lista = [item('a', true), item('b')];
    const r = aplicarOps(lista, [{ opId: '1', tipo: 'finalizar', ids: ['a'] }, { opId: '2', tipo: 'restaurar', itens: lista, compra: true }]);
    expect(r).toEqual([item('b'), item('a', true)]);
  });
  it('enche o carrinho aos poucos', () => {
    expect([nivelCarrinho(0, 6), nivelCarrinho(1, 6), nivelCarrinho(3, 6), nivelCarrinho(6, 6)]).toEqual([0, 1, 2, 3]);
  });
});

it('conta os dias até sumir', () => {
  expect(diasRestantes(1000, 1000)).toBe(3);
  expect(diasRestantes(0, 1.5 * DIA_MS)).toBe(2);
});

describe('leitura de página', () => {
  const url = 'https://www.magazineluiza.com.br/p/1';
  it('lê JSON-LD dentro de @graph', () => {
    const ld = { '@graph': [{ '@type': 'Product', name: 'TV 50&quot;', image: ['/tv.jpg'], offers: { price: '1399.00' } }] };
    expect(extrairDados(`<script type="application/ld+json">${JSON.stringify(ld)}</script>`, url)).toEqual({
      nome: 'TV 50"', imagem: 'https://www.magazineluiza.com.br/tv.jpg', precoCentavos: 139900,
    });
  });
  it('usa Open Graph quando não há JSON-LD', () => {
    const html = `<meta content="Mesa &amp; cadeiras" property="og:title"><meta property="product:price:amount" content="749,90">`;
    expect(extrairDados(html, url)).toMatchObject({ nome: 'Mesa & cadeiras', precoCentavos: 74990 });
  });
  it('não confunde página de bloqueio com produto', () => {
    expect(extrairDados('<title>Robot Check</title><meta property="og:title" content="Acesso negado">', url).nome).toBeNull();
  });
  it('recusa endereço perigoso e reconhece a loja', () => {
    expect(urlSegura('javascript:alert(1)')).toBeNull();
    expect(nomeLoja('https://produto.mercadolivre.com.br/MLB-1')).toBe('Mercado Livre');
    expect(nomeLoja('https://naoamazon.com.br/x')).toBe('naoamazon.com.br');
  });
});

describe('o que a pessoa digita', () => {
  it.each([['189,90', true], ['R$ 1.399', true], ['', true], ['200 reais', true], ['10x 189,90', false], ['grátis', false], ['189 ou 200', false]])(
    'preço "%s" válido: %s', (t, ok) => expect(precoDigitadoValido(t)).toBe(ok));
  it.each([
    ['https://loja.com/p?id=1', 'https://loja.com/p?id=1'], [' www.loja.com.br/bike ', 'https://www.loja.com.br/bike'],
    ['Olha isso: https://loja.com/x.', 'https://loja.com/x'], ['bike elétrica', null], ['', null], ['javascript:alert(1)', null],
  ])('link "%s" vira %s', (t, url) => expect(linkDigitado(t)).toBe(url));
});
