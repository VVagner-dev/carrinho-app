import { extrairDados, urlSegura, type DadosPagina } from '../shared/extrair';
import { lerPreco } from '../shared/regras';
import type { Captura } from './capturar';

const RASTREIO = /^(utm_|gclid|gbraid|wbraid|fbclid|msclkid|srsltid|ref$|ref_|tag$|partner_id|promoter_id|matt_|mc_|gad_|aff|smtt|sp_atk|xptdk)/i;
/** Nestas lojas o caminho já identifica o produto. */
const SEM_PARAMETROS = /(^|\.)(mercadolivre\.com\.br|shopee\.com\.br|magazineluiza\.com\.br|casasbahia\.com\.br)$/;

/** Mesmo produto, mesmo link: tira rastreio de propaganda para reconhecer o que já foi salvo. */
export function urlLimpa(url: string): string {
  const u = new URL(url);
  u.hash = '';
  const asin = /(^|\.)amazon\./.test(u.hostname) && /\/(?:dp|gp\/product|gp\/aw\/d)\/([A-Z0-9]{10})/.exec(u.pathname)?.[1];
  if (asin) return `https://${u.hostname}/dp/${asin}`;
  if (SEM_PARAMETROS.test(u.hostname)) u.search = '';
  else for (const chave of [...u.searchParams.keys()]) if (RASTREIO.test(chave)) u.searchParams.delete(chave);
  return u.href;
}

/** O que a pessoa vê na página vale mais; os dados publicados pela loja completam. */
export function montarDados(c: Captura): DadosPagina & { url: string } {
  const publicado = extrairDados(c.html, c.url);
  return {
    url: urlLimpa(c.url),
    nome: (c.nome ?? publicado.nome)?.slice(0, 300) ?? null,
    imagem: urlSegura(publicado.imagem ?? c.imagem, c.url) ?? urlSegura(c.imagem, c.url),
    precoCentavos: lerPreco(c.preco) ?? publicado.precoCentavos,
  };
}
