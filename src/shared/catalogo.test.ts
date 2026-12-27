import { describe, expect, it } from 'vitest';
import { buscarItens, maisComprados, nomeConhecido } from './catalogo';

const busca = (t: string, usados: string[] = [], lista: string[] = [], limite = 40) =>
  buscarItens(t, usados, new Set(lista), limite).map((a) => a.nome);

describe('busca no mercado', () => {
  it('acha pelo começo do nome, sem acento', () => {
    expect(busca('fei')[0]).toBe('Feijão');
    expect(busca('acucar')[0]).toBe('Açúcar');
  });
  it('acha pelo sentido', () => {
    expect(busca('limpeza')).toEqual(expect.arrayContaining(['Detergente', 'Desinfetante']));
    expect(busca('café da manhã')).toEqual(expect.arrayContaining(['Pão francês', 'Leite', 'Manteiga']));
    expect(busca('lavar roupa')).toContain('Amaciante');
    expect(busca('churrasco')).toContain('Carvão');
    expect(busca('frutas')).toContain('Banana');
    expect(busca('cachorro')[0]).toMatch(/cachorro/);
  });
  it('acha por apelido', () => {
    expect(busca('miojo')).toEqual(['Macarrão instantâneo']);
    expect(busca('pasta de dente')[0]).toBe('Creme dental');
    expect(busca('aipim')).toEqual(['Mandioca']);
  });
  it('perdoa um erro de digitação', () => {
    expect(busca('detergemte')).toContain('Detergente');
    expect(busca('detrgente')).toContain('Detergente');
    expect(busca('sabonette')).toContain('Sabonete');
    expect(busca('dteergente')).toContain('Detergente');
  });
  it('não corrige quando já há resultado', () => {
    expect(busca('carne')).not.toContain('Canela');
    expect(busca('carne')).toContain('Bife');
  });
  it('nome vem antes de sentido', () => {
    expect(busca('café')[0]).toBe('Café');
    expect(busca('bolo')[0]).toBe('Bolo');
  });
  it('não repete o que já está na lista nem inventa resultado', () => {
    expect(busca('leite', [], ['leite'])).not.toContain('Leite');
    expect(busca('xyzw')).toEqual([]);
    expect(busca(' de ')).toEqual([]);
  });
  it('inclui nomes próprios da casa e prioriza os usados', () => {
    expect(busca('kombucha', ['kombucha'])).toEqual(['Kombucha']);
    expect(busca('m', ['Manga'])[0]).toBe('Manga');
  });
  it('mais comprados seguem a ordem e pulam o que já está na lista', () => {
    expect(maisComprados(['limão', 'Café', 'Pão'], new Set(['cafe']))).toEqual(['Limão', 'Pão']);
  });
  it('mais comprados não repetem o item escrito de outro jeito', () => {
    expect(maisComprados(['Açúcar', 'acucar', 'Pão', 'pao'], new Set())).toEqual(['Açúcar', 'Pão']);
  });
  it('anota com a grafia conhecida e aceita corrigir o acento', () => {
    expect(nomeConhecido(' acucar ', [])).toBe('Açúcar');
    expect(nomeConhecido('pao', ['Pão'])).toBe('Pão');
    expect(nomeConhecido('Pão', ['Pao'])).toBe('Pão');
    expect(nomeConhecido('kombucha', [])).toBe('Kombucha');
  });
});
