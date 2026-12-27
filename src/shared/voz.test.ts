import { expect, it } from 'vitest';
import { comandoFalado, itensFalados, itensNotados, perdeuQuantidade, separarRepetidos, soDizQueTem, soQuantidade } from './voz';

const ouvir = (t: string, usados: string[] = []) => itensFalados(t, usados).map((i) => (i.quantidade ? `${i.nome} (${i.quantidade})` : i.nome));

it.each<[string, string[]]>([
  ['leite', ['Leite']],
  ['leite arroz feijão', ['Leite', 'Arroz', 'Feijão']],
  ['Leite, dois quilos de arroz e café.', ['Leite', 'Arroz (2 kg)', 'Café']],
  ['2 kg de arroz 500g de carne moída', ['Arroz (2 kg)', 'Carne moída (500 g)']],
  ['arroz dois quilos feijão um quilo', ['Arroz (2 kg)', 'Feijão (1 kg)']],
  ['um quilo e meio de batata', ['Batata (1,5 kg)']],
  ['1,5 kg de frango', ['Frango (1,5 kg)']],
  ['meia dúzia de ovos e três limões', ['Ovos (½ dúzia)', 'Limão (3)']],
  ['um pão francês duas caixas de leite', ['Pão francês (1)', 'Leite (2 caixas)']],
  ['pacote de arroz', ['Arroz (1 pacote)']],
  ['barra de cereal saco de lixo caixa de fósforo', ['Barra de cereal', 'Saco de lixo', 'Fósforo (1 caixa)']],
  ['pão de queijo pasta de dente papel higiênico', ['Pão de queijo', 'Pasta de dente', 'Papel higiênico']],
  ['leite integral arroz branco', ['Leite integral', 'Arroz branco']],
  ['pasta de amendoim suco de laranja leite de coco', ['Pasta de amendoim', 'Suco de laranja', 'Leite de coco']],
  ['coca-cola papel toalha bananas', ['Coca-cola', 'Papel-toalha', 'Banana']],
  ['coloca leite e café na lista de compras por favor', ['Leite', 'Café']],
  ['preciso de detergente', ['Detergente']],
  ['ração para gato', ['Ração para gato']],
  ['e, por favor', []],
  ['', []],
])('%s', (fala, itens) => expect(ouvir(fala)).toEqual(itens));

it('reconhece os nomes que a casa já usa', () => {
  expect(ouvir('kombucha de uva pão leite', ['Kombucha', 'Pão'])).toEqual(['Kombucha de uva', 'Pão', 'Leite']);
});

const notar = (t: string, usados: string[] = []) => itensNotados(t, usados).map((i) => (i.quantidade ? `${i.nome} (${i.quantidade})` : i.nome));

it.each<[string, string[]]>([
  ['leite', ['Leite']],
  ['falta café', ['Café']],
  ['o arroz acabou', ['Arroz']],
  ['acabou o sal', ['Sal']],
  ['o café tá acabando', ['Café']],
  ['leite tem', []],
  ['ainda tem leite', []],
  ['a gente tem bastante arroz', []],
  ['leite tem arroz tem falta feijão', ['Feijão']],
  ['leite tem café acabou', ['Café']],
  ['leite e café tem', []],
  ['não tem arroz', ['Arroz']],
  ['ovos não tem mais', ['Ovos']],
  ['não precisa de leite', []],
  ['tem que comprar detergente', ['Detergente']],
  ['falta dois quilos de arroz e pão', ['Arroz (2 kg)', 'Pão']],
  ['pão queijo presunto', ['Pão', 'Queijo', 'Presunto']],
  ['falta leite na geladeira', ['Leite']],
  ['falta kombucha', ['Kombucha']],
  ['kombucha', []],
  ['deixa eu olhar aqui no armário', []],
  ['você viu onde está a chave do carro', []],
  ['', []],
])('mãos livres: %s', (fala, itens) => expect(notar(fala)).toEqual(itens));

it('entende os comandos sem confundir com itens', () => {
  expect(comandoFalado('Pronto.')).toEqual({ tipo: 'fim' });
  expect(comandoFalado('apaga')).toEqual({ tipo: 'apagar', nome: '' });
  expect(comandoFalado('apaga isso')).toEqual({ tipo: 'apagar', nome: '' });
  expect(comandoFalado('tira o leite')).toEqual({ tipo: 'apagar', nome: 'leite' });
  expect(comandoFalado('tempero pronto')).toBeNull();
  expect(comandoFalado('acabou o arroz')).toBeNull();
  expect(comandoFalado('tira-manchas')).toBeNull();
});

it('separa novos, repetidos e mudança de quantidade', () => {
  const itens = [{ nome: 'Café', quantidade: '' }, { nome: 'Arroz', quantidade: '2 kg' }, { nome: 'Leite', quantidade: '' }, { nome: 'Café', quantidade: '' }];
  expect(separarRepetidos(itens, new Set(['arroz', 'leite']))).toEqual({
    novos: [{ nome: 'Café', quantidade: '' }], repetidos: ['Leite', 'Café'], quantidades: [{ nome: 'Arroz', quantidade: '2 kg' }],
  });
});

it('só pula a IA quando a frase curta diz que tem', () => {
  expect(['leite tem', 'Ainda tem leite.', 'não precisa de leite'].map(soDizQueTem)).toEqual([true, true, true]);
  expect(['o leite tem só um pouquinho, compra mais', 'kombucha'].map(soDizQueTem)).toEqual([false, false]);
});

it.each([
  ['Arroz, 2 quilos.', 'Arroz (2 kg)'],
  ['Falta leite. Duas caixas.', 'Leite (2 caixas)'],
  ['Pão, dez.', 'Pão (10)'],
  ['Falta arroz, uns 5 quilos', 'Arroz (5 kg)'],
  ['Arroz, mais dois pacotes', 'Arroz (2 pacotes)'],
  ['O café acabou, pega 2 pacotes.', 'Café (2 pacotes)'],
  ['Cabeça de alho, 2', 'Alho (2 cabeças)'],
  ['Vinte e quatro ovos', 'Ovos (24)'],
  ['Três barras de cereal', 'Barra de cereal (3)'],
  ['Arroz, dois quilos, feijão, três pacotes', 'Arroz (2 kg) + Feijão (3 pacotes)'],
  ['Arroz, dois leites', 'Arroz + Leite (2)'],
  ['Cinco quilos de arroz, dois de feijão', 'Arroz (5 kg) + Feijão (2)'],
  ['Leite tem, dois quilos de arroz', 'Arroz (2 kg)'],
])('guarda a quantidade: %s', (fala, esperado) => {
  expect(itensNotados(fala, []).map((i) => (i.quantidade ? `${i.nome} (${i.quantidade})` : i.nome)).join(' + ')).toBe(esperado);
});

it('reconhece a fala que é só a quantidade', () => {
  expect(['Dois quilos.', 'pega 3 caixas', 'são dois', 'mais uma dúzia', '2.'].map(soQuantidade)).toEqual(['2 kg', '3 caixas', '2', '1 dúzia', '2']);
  expect(['dois leites', 'leite', 'você viu a chave', 'dois quilos de arroz', ''].map(soQuantidade)).toEqual(['', '', '', '', '']);
});

it('percebe quando um número ficou de fora', () => {
  expect(perdeuQuantidade('arroz uns 5 aí', [{ nome: 'Arroz', quantidade: '' }])).toBe(true);
  expect(perdeuQuantidade('falta um arroz', [{ nome: 'Arroz', quantidade: '' }])).toBe(false);
  expect(perdeuQuantidade('arroz 5 quilos', [{ nome: 'Arroz', quantidade: '5 kg' }])).toBe(false);
});
