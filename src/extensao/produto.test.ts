import { describe, expect, it } from 'vitest';
import { montarDados, urlLimpa } from './produto';

describe('extensão', () => {
  it('reconhece o mesmo produto apesar do rastreio', () => {
    expect(urlLimpa('https://www.amazon.com.br/Ventilador-Mesa/dp/B0ABCDE123/ref=sr_1_1?keywords=x&th=1')).toBe('https://www.amazon.com.br/dp/B0ABCDE123');
    expect(urlLimpa('https://www.mercadolivre.com.br/x/p/MLB1?matt_tool=1#pos=2')).toBe('https://www.mercadolivre.com.br/x/p/MLB1');
    expect(urlLimpa('https://loja.com/p?id=7&utm_source=a&gclid=b')).toBe('https://loja.com/p?id=7');
  });
  it('o preço visível vence o publicado, que completa o que faltar', () => {
    const html = '<script type="application/ld+json">{"@type":"Product","name":"LD","image":"/a.jpg","offers":{"price":"100.00"}}</script>';
    const base = { url: 'https://loja.com/p', html, nome: null, preco: null, imagem: null };
    expect(montarDados(base)).toEqual({ url: 'https://loja.com/p', nome: 'LD', imagem: 'https://loja.com/a.jpg', precoCentavos: 10000 });
    expect(montarDados({ ...base, preco: '1.089,90', nome: 'Visto' })).toMatchObject({ nome: 'Visto', precoCentavos: 108990 });
  });
  it('não aceita imagem que não seja da web', () => {
    expect(montarDados({ url: 'https://l.com/', html: '', nome: 'a', preco: null, imagem: 'data:image/png;base64,xx' }).imagem).toBeNull();
  });
});
