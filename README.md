# Carrinho

![Carrinho em três celulares: produtos da casa, lista do mercado e preço médio do café](docs/imagens/capa.png)

Lista de compras compartilhada para uma casa: funciona sem sinal dentro do mercado, aceita itens por voz e transforma a foto do cupom fiscal em histórico de preços.

É um projeto pessoal em uso real. Este repositório é uma cópia para portfólio, sem os dados nem o endereço da versão em uso. As imagens são do app de verdade, com dados de exemplo.

**TypeScript · React · Hono · Cloudflare Workers · D1 · Workers AI · Vitest**

## O que ele faz

### Produtos para a casa

![Tela do computador com os produtos à esquerda e a lista do mercado à direita](docs/imagens/computador.png)

Compara opções de lojas online e físicas para o mesmo produto, com foto, preço, urgência e data limite. Uma extensão do navegador salva o produto da página aberta em um clique.

### Lista do Mercado

Os itens podem ser digitados, falados ("dois cafés e um quilo de tomate") ou ditos no modo mãos livres, com o celular na mesa enquanto a pessoa olha a despensa. Cada item mostra o preço médio, e a lista estima o total.

### Cupom fiscal e preços

![Três passos: fotografar o cupom, conferir os itens e acompanhar os preços](docs/imagens/cupom.png)

A IA lê a foto do cupom e sugere nomes simples: "LTE INT ITAMBE 1L" vira "Leite 1 L". Depois da conferência, o app mostra o gasto do mês, a média de cada produto e o mercado mais barato.

## Problemas interessantes

**Lista que funciona sem internet.** As mudanças entram numa fila no aparelho e aparecem na hora. Quando o sinal volta, a fila é enviada, e cada operação tem um identificador para não ser aplicada duas vezes se a resposta se perder. Veja [`loja.ts`](src/web/loja.ts) e [`regras.ts`](src/shared/regras.ts).

**Cupom comprido demais para a IA.** Lido numa imagem só, um cupom de 60 itens saía quase todo errado. O app corta a foto em partes que se sobrepõem, lê cada uma e emenda os itens repetidos, tolerando pequenas diferenças de leitura. Veja [`cupom.ts`](src/shared/cupom.ts).

**IA que erra.** A soma dos itens é comparada com o total impresso, as diferenças viram avisos, e nada é salvo sem uma pessoa conferir. Nos meus testes com cupons simulados de 60 itens:

| Foto | Itens certos |
|---|---|
| Nítida | 60 de 60 |
| Escura | 54 de 60 |
| Torta e borrada | 49 de 60 |

**IA que demora.** No modo mãos livres, se o modelo principal não responde logo, outro pedido parte em paralelo sem esperar o primeiro desistir. Se a IA não estiver disponível, o app usa o reconhecimento de voz do navegador. Veja [`ia.ts`](src/worker/ia.ts).

**Preço comparável.** Itens pesados são comparados por quilo, e embalagens só com outras do mesmo tamanho. Veja [`analise.ts`](src/shared/analise.ts).

## Organização

```text
src/web         telas do site (React)
src/worker      servidor (Hono) e chamadas de IA
src/shared      regras usadas pelos dois lados, com testes
src/extensao    extensão do navegador (Manifest V3)
migrations      mudanças do banco
```

## Rodar no computador

Precisa de Node.js e de uma conta gratuita na Cloudflare, porque a IA roda lá mesmo durante os testes.

```sh
npm install
npx wrangler login
cp .dev.vars.example .dev.vars
npm run dev
```

Abra http://localhost:5173 e entre com qualquer nome e o código que está em `.dev.vars`. O banco é criado no próprio computador.

`npm run teste` roda os testes e `npm run tipos` confere os tipos. Os dois funcionam sem conta na Cloudflare.

## Direitos

O código está aqui para leitura e avaliação. Todos os direitos reservados.

As fotos de produtos nas imagens são de domínio público ou CC0: [cadeira](https://commons.wikimedia.org/wiki/File:Leather_executive_chair.jpg), [mochila](https://commons.wikimedia.org/wiki/File:Wenger_backpack.jpg), [abajur](https://www.flickr.com/photos/190770594@N02/51305584122) e [panela](https://wordpress.org/photos/photo/1106adfe7f/).
