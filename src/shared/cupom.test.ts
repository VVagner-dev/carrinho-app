import { expect, it } from 'vitest';
import { analisar, estimar, gastoNoMes, mesAnterior, produtoDaLista, variacao } from './analise';
import { corrigirData, juntarItens, lerChave, lerParte, montarCupom, nomeDoCupom, tamanhoDe } from './cupom';
import type { Compra } from './tipos';

const linhas = (...l: unknown[][]) => lerParte({ mercado: 'Extra', data: '2026-12-20', total: 0, itens: l })!;
const A = ['ARROZ 5KG', 1, 'UN', 29.9, 29.9], B = ['CAFE 500G', 2, 'UN', 18.9, 37.8], C = ['TOMATE KG', '0,868', 'KG', '8,49', '7,37'], D = ['SAL 1KG', 1, 'UN', 3, 3];

it('lê números com vírgula e recusa resposta fora do formato', () => {
  expect(linhas(C).itens[0]).toMatchObject({ quantidade: 0.868, medida: 'kg', totalCentavos: 737 });
  expect(lerParte('```json\n{"itens":[["SAL",1,"UN",3,3]]}```')!.itens).toHaveLength(1);
  expect(lerParte('não consegui')).toBeNull();
});

it('junta fotos que repetem um pedaço, mesmo com linha cortada na borda', () => {
  const nomes = (...p: unknown[][][]) => juntarItens(p.map((x) => linhas(...x).itens)).map((i) => i.descricao[0]).join('');
  expect(nomes([A, B, C], [B, C, D])).toBe('ACTS');
  expect(nomes([A, B], [C, D])).toBe('ACTS');
  expect(nomes([A, B, C, ['XX', 1, 'UN', 9, 9]], [['YY', 1, 'UN', 8, 8], B, C, D])).toBe('ACTS');
});

it('não repete linha que saiu com erro perto do corte', () => {
  const errado = (l: unknown[], total: number) => [l[0], l[1], l[2], l[3], total];
  const r = juntarItens([linhas(A, B, C, errado(D, 9)).itens, linhas(errado(B, 5), C, D, ['OVOS C/30', 1, 'UN', 20, 20]).itens]);
  expect(r.map((i) => i.totalCentavos)).toEqual([2990, 3780, 737, 300, 2000]);
});

it('tira o tamanho da descrição', () => {
  expect(['CAFE PILAO TRAD 500G', 'SAB PO OMO 1,6KG', 'OVOS BCO C/30', 'REFR COCA COLA 2L', 'TOMATE KG', 'ARROZ BCO T1 5KG'].map(tamanhoDe))
    .toEqual(['500 g', '1,6 kg', '30 un', '2 L', '', '5 kg']);
  expect(nomeDoCupom('FEIJ PTO KICALDO 1KG')).toBe('Feij pto kicaldo');
});

it('corrige o ano e avisa', () => {
  expect(corrigirData('2026-12-20', '2026-12-27')).toEqual({ data: '2026-12-20', certa: true });
  expect(corrigirData('2020-12-20', '2026-12-27')).toEqual({ data: '2026-12-20', certa: false });
  expect(corrigirData('2020-12-30', '2026-12-27')).toEqual({ data: '2025-12-30', certa: false });
  expect(corrigirData('2020-12-20', '2026-12-27', '2026-12')).toEqual({ data: '2026-12-20', certa: true });
  expect(corrigirData('20/12', '2026-12-27')).toEqual({ data: '2026-12-27', certa: false });
  expect(corrigirData('2026-13-45', '2026-12-27')).toEqual({ data: '2026-12-27', certa: false });
});

it('acha a chave no QR code', () => {
  const chave = '32261230689848000726650050000010281000010283';
  expect(lerChave(`http://app.sefaz.es.gov.br/ConsultaNFCe?p=${chave}|2|1`)).toBe(chave);
  expect(lerChave('https://exemplo.com')).toBeNull();
});

it('confere os valores e desconta', () => {
  const parte = { ...linhas(A, B, C), total: 7507, desconto: 500, qtdItens: 3 };
  const c = montarCupom([parte], '2026-12-27', null);
  expect(c).toMatchObject({ totalCentavos: 7007, avisos: [], data: '2026-12-20' });
  expect(c.itens.map((i) => i.conferir)).toEqual([false, false, false]);
  const errado = montarCupom([{ ...linhas(['LEITE 1L', 12, 'UN', 5.28, 63.48], ['BANANA KG', 1, 'UN', 8.63, 8.63]), total: 9999, qtdItens: 3 }], '2026-12-27', null);
  expect(errado.itens.map((i) => i.conferir)).toEqual([true, true]);
  expect(errado.avisos).toHaveLength(2);
});

const compra = (data: string, mercado: string, cafe: number, qtd = 1): Compra => ({
  id: data, mercado, cnpj: '', chave: null, data, totalCentavos: 10000, criadoPor: 'A',
  itens: [
    { descricao: '', nome: 'Café', tamanho: '500 g', medida: 'un', quantidade: qtd, totalCentavos: cafe * qtd },
    { descricao: '', nome: 'Tomate', tamanho: '', medida: 'kg', quantidade: 0.5, totalCentavos: 400 },
  ],
});

it('calcula média, último preço e mercado mais barato', () => {
  const compras = [compra('2026-12-05', 'B', 2000), compra('2026-10-05', 'A', 1500, 3), compra('2026-11-05', 'A', 1600)];
  const [cafe, tomate] = analisar(compras);
  expect(cafe).toMatchObject({ nome: 'Café', media: 1700, ultimo: 2000 });
  expect(cafe!.mercados).toEqual([{ mercado: 'A', media: 1550, vezes: 2 }, { mercado: 'B', media: 2000, vezes: 1 }]);
  expect(variacao(cafe!)).toBe(18);
  expect(tomate!.media).toBe(800);
  expect(gastoNoMes(compras, '2026-12')).toEqual({ total: 10000, vezes: 1 });
  expect([mesAnterior('2026-01'), mesAnterior('2026-12')]).toEqual(['2025-12', '2026-11']);
});

it('estima o item da lista pela quantidade', () => {
  const [cafe, tomate] = analisar([compra('2026-12-05', 'A', 1000)]);
  expect(produtoDaLista('cafe', [cafe!, tomate!])).toBe(cafe);
  expect(['', '3', '2 pacotes', '1 kg', '½ dúzia'].map((q) => estimar(q, cafe!))).toEqual([1000, 3000, 2000, 2000, 1000]);
  expect(['', '500 g', '2 kg', '½ kg'].map((q) => estimar(q, tomate!))).toEqual([800, 400, 1600, 400]);
});
