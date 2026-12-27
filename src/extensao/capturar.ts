export interface Captura {
  url: string;
  /** Só o que extrairDados usa: metas e JSON-LD. */
  html: string;
  nome: string | null;
  preco: string | null;
  imagem: string | null;
}

/**
 * Roda dentro da página da loja (chrome.scripting), então não pode usar nada de fora dela.
 * Lê o que está visível; quando a loja muda o layout, cai na busca pelo maior preço em destaque.
 */
export function capturar(): Captura {
  const LOJAS: [RegExp, { nome: string; preco: string; imagem: string }][] = [
    [/mercadolivre\.com/, {
      nome: 'h1.ui-pdp-title',
      preco: '.ui-pdp-price__second-line .andes-money-amount',
      imagem: '.ui-pdp-gallery__figure img',
    }],
    [/amazon\./, {
      nome: '#productTitle',
      preco: '#corePriceDisplay_desktop_feature_div .priceToPay, #corePrice_feature_div .a-price:not(.a-text-price), #corePriceDisplay_mobile_feature_div .priceToPay',
      imagem: '#landingImage, #imgBlkFront, #main-image',
    }],
    [/magazineluiza\.com|magalu\.com/, {
      nome: '[data-testid="heading-product-title"]',
      preco: '[data-testid="price-value"]',
      imagem: '[data-testid="image-selected-thumbnail"], [data-testid="media-gallery-image"]',
    }],
    [/casasbahia\.com/, { nome: 'h1', preco: '#product-price', imagem: '' }],
  ];
  const visivel = (e: Element) => {
    const r = e.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden';
  };
  const achar = (seletor?: string) => (seletor ? ([...document.querySelectorAll<HTMLElement>(seletor)].find(visivel) ?? null) : null);
  const limpo = (t?: string | null) => t?.replace(/\s+/g, ' ').trim() || null;
  const valor = (t?: string | null) => /R\$\s*(\d[\d.]*(?:\s*,\s*\d{2})?)/.exec(t ?? '')?.[1]?.replace(/\s/g, '') ?? null;

  /** "R$ 1.299" + "90" em elementos separados viram "1.299,90". */
  function precoDe(e: HTMLElement | null): string | null {
    if (!e) return null;
    const inteiro = e.querySelector('.andes-money-amount__fraction, .a-price-whole')?.textContent?.replace(/[^\d.]/g, '').replace(/\.$/, '');
    const centavos = e.querySelector('.andes-money-amount__cents, .a-price-fraction')?.textContent?.replace(/\D/g, '');
    return inteiro ? `${inteiro},${centavos || '00'}` : valor(e.textContent);
  }

  /** "12x de R$ 10": olha o texto que vem logo antes, mesmo em outro elemento. */
  function ehParcela(e: Element): boolean {
    let acima = e.parentElement;
    for (let i = 0; i < 3 && acima; i++, acima = acima.parentElement) {
      const intervalo = document.createRange();
      intervalo.setStart(acima, 0);
      intervalo.setEndBefore(e);
      const antes = intervalo.toString().trimEnd();
      if (antes) return /\d\s*x(\s*de)?$/i.test(antes);
    }
    return false;
  }

  function precoEmDestaque(): string | null {
    let melhor: { preco: string; tamanho: number } | null = null;
    for (const e of document.querySelectorAll<HTMLElement>('body *')) {
      const t = e.childElementCount > 8 ? '' : (e.textContent ?? '');
      // "de R$ 300" é o preço antigo.
      if (t.length > 40 || !/^\D{0,12}R\$\s*\d/.test(t.trim()) || /^de\b/i.test(t.trim())) continue;
      const r = e.getBoundingClientRect();
      if (r.top + scrollY > 1500 || !visivel(e) || e.closest('s, del, [class*="line-through"], header, footer')) continue;
      const estilo = getComputedStyle(e);
      if (estilo.textDecorationLine.includes('line-through')) continue;
      if (ehParcela(e)) continue;
      const tamanho = Math.max(...[e, ...e.querySelectorAll('*')].map((x) => parseFloat(getComputedStyle(x).fontSize)));
      const preco = valor(t);
      if (preco && tamanho >= 16 && (!melhor || tamanho > melhor.tamanho)) melhor = { preco, tamanho };
    }
    return melhor?.preco ?? null;
  }

  function maiorImagem(): string | null {
    let melhor: { src: string; area: number } | null = null;
    for (const i of document.images) {
      const r = i.getBoundingClientRect();
      const area = r.width * r.height;
      if (!/^https?:/.test(i.currentSrc || i.src) || r.top + scrollY > 1200 || r.width < 180 || r.height < 180 || r.width > r.height * 2.2) continue;
      if (!melhor || area > melhor.area) melhor = { src: i.currentSrc || i.src, area };
    }
    return melhor?.src ?? null;
  }

  const loja = LOJAS.find(([r]) => r.test(location.hostname))?.[1];
  const img = achar(loja?.imagem) as HTMLImageElement | null;
  return {
    url: location.href,
    html: [...document.querySelectorAll('meta, script[type="application/ld+json"]')].map((e) => e.outerHTML).join('\n'),
    nome: limpo(achar(loja?.nome)?.textContent) ?? limpo([...document.querySelectorAll('h1')].find(visivel)?.textContent),
    preco: precoDe(achar(loja?.preco)) ?? precoEmDestaque(),
    imagem: [img?.dataset.oldHires, img?.currentSrc, img?.src].find((x) => x && /^https?:/.test(x)) ?? maiorImagem(),
  };
}
