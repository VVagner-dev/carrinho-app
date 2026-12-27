import { lerParte, type ParteLida } from '../shared/cupom';

/** Modelos do Workers AI. A cota grátis do dia dá erro quando acaba, nunca cobrança; o app volta para a voz do navegador. */
const TRANSCRICAO = '@cf/openai/whisper-large-v3-turbo';
const INTERPRETE = '@cf/google/gemma-4-26b-a4b-it';
const RESERVA = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
/** De vez em quando um pedido trava: cada reforço parte sem esperar o anterior desistir. */
const TENTATIVAS = [{ modelo: INTERPRETE, aos: 0 }, { modelo: RESERVA, aos: 1800 }, { modelo: INTERPRETE, aos: 3600 }];
const LIMITE_MS = 9000;

const INSTRUCOES = `Você ajuda um casal a montar a lista do mercado. Eles deixam o celular ouvindo enquanto olham os armários. Você recebe a transcrição de UMA fala e responde só com os itens que ela manda comprar.

Regras:
- Anote o que falta, acabou, está acabando, está no fim ou que alguém pede para comprar.
- Um produto de mercado dito sozinho conta como pedido.
- Não anote o que ainda tem em casa nem o que a pessoa diz que não precisa.
- Conversa sem pedido de compra: lista vazia. Na dúvida, lista vazia.
- Nunca invente item que não foi dito.
- "nome": o produto, curto, no singular, sem quantidade. "quantidade": só se foi dita, por exemplo "2 pacotes"; senão, "".

Responda só com JSON: {"itens":[{"nome":"","quantidade":""}]}

Exemplos:
"o óleo tá no finzinho" -> {"itens":[{"nome":"Óleo","quantidade":""}]}
"açúcar a gente comprou semana passada" -> {"itens":[]}
"pega umas três latas de atum pra mim" -> {"itens":[{"nome":"Atum","quantidade":"3 latas"}]}`;

export interface ItemEntendido {
  nome: string;
  quantidade: string;
}

/** O tipo do pacote só aceita modelos que ele conhece; estes nomes são conferidos nos testes com a IA de verdade. */
const rodar = (ia: Ai, modelo: string, entrada: unknown) =>
  (ia.run as unknown as (m: string, e: unknown) => Promise<Record<string, unknown>>).call(ia, modelo, entrada);

function emBase64(bytes: Uint8Array): string {
  let binario = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binario += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binario);
}

export async function transcrever(ia: Ai, wav: Uint8Array): Promise<string> {
  // Sem o filtro de voz, o modelo inventa frases quando só há ruído.
  const r = await rodar(ia, TRANSCRICAO, { audio: emBase64(wav), language: 'pt', vad_filter: true });
  return typeof r.text === 'string' ? r.text.trim() : '';
}

/** Lê a resposta do modelo; null quando não veio o formato pedido. */
export function lerItens(resposta: unknown): ItemEntendido[] | null {
  let dados = resposta;
  if (typeof resposta === 'string') {
    try {
      dados = JSON.parse(resposta.slice(resposta.indexOf('{'), resposta.lastIndexOf('}') + 1));
    } catch {
      return null;
    }
  }
  const itens = (dados as { itens?: unknown } | null)?.itens;
  if (!Array.isArray(itens)) return null;
  return itens.slice(0, 20).flatMap((i: { nome?: unknown; quantidade?: unknown } | null) => {
    const nome = typeof i?.nome === 'string' ? i.nome.trim().slice(0, 80) : '';
    return nome ? [{ nome, quantidade: String(i?.quantidade ?? '').trim().slice(0, 40) }] : [];
  });
}

async function perguntar(ia: Ai, modelo: string, fala: string): Promise<ItemEntendido[]> {
  const r = await rodar(ia, modelo, {
    messages: [{ role: 'system', content: INSTRUCOES }, { role: 'user', content: fala }],
    max_tokens: 400, temperature: 0, chat_template_kwargs: { enable_thinking: false },
  });
  const itens = lerItens(textoDe(r));
  if (!itens) throw new Error(`${modelo} respondeu fora do formato`);
  return itens;
}

/** Fica com a primeira resposta boa; os reforços que ainda não partiram são cancelados. */
export async function entender(ia: Ai, fala: string): Promise<ItemEntendido[]> {
  const esperas: ReturnType<typeof setTimeout>[] = [];
  const daqui = (ms: number) => new Promise<void>((ok) => void esperas.push(setTimeout(ok, ms)));
  try {
    return await Promise.race([
      Promise.any(TENTATIVAS.map(async ({ modelo, aos }) => {
        if (aos) await daqui(aos);
        return perguntar(ia, modelo, fala);
      })),
      daqui(LIMITE_MS).then(() => Promise.reject(new Error('A IA demorou demais'))),
    ]);
  } finally {
    esperas.forEach(clearTimeout);
  }
}

const LER_CUPOM = `Leia esta foto de um cupom fiscal de mercado. Ela pode mostrar só uma parte do cupom. Responda só com JSON, sem comentários:
{"mercado":"","cnpj":"","data":"AAAA-MM-DD","qtd_itens":0,"total":0,"desconto":0,"itens":[["DESCRICAO",quantidade,"UN ou KG",valor_unitario,valor_total]]}
- Copie todos os itens na ordem, sem pular nem repetir. A descrição vai como está impressa, sem o código.
- Em muitos cupons a descrição fica numa linha e "quantidade x preço = total" na linha de baixo: o valor é sempre do item logo acima.
- A foto pode começar no meio de um item. Se a primeira linha tiver só quantidade e valores, sem descrição, pule essa linha; não use esses valores no item seguinte. Se o último item não mostrar o valor, não o inclua.
- "total" é o valor total antes do desconto. O que não aparecer na foto fica vazio ou 0.
- Números com ponto decimal. Nunca copie CPF nem nome de cliente.`;

const NOMEAR = `Você recebe descrições abreviadas de cupons de mercado brasileiros. Para cada uma, diga o nome simples do produto, como numa lista de compras: sem marca, sem tamanho, no singular, com acentos. Mantenha o tipo só quando muda o produto (Feijão preto, Peito de frango).
Use um destes nomes quando for o mesmo produto: `;

/** Resposta de texto, nos dois formatos que os modelos usam. */
const textoDe = (r: Record<string, unknown>) =>
  r.response ?? (r.choices as { message?: { content?: unknown } }[] | undefined)?.[0]?.message?.content;

async function lerFoto(ia: Ai, jpeg: string): Promise<ParteLida> {
  let ultimo: unknown;
  for (let vez = 0; vez < 2; vez++) {
    try {
      const parte = lerParte(textoDe(await rodar(ia, INTERPRETE, {
        messages: [{ role: 'user', content: [{ type: 'text', text: LER_CUPOM }, { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${jpeg}` } }] }],
        max_tokens: 6000, temperature: 0, chat_template_kwargs: { enable_thinking: false },
      })));
      if (parte) return parte;
      ultimo = new Error('Cupom lido fora do formato');
    } catch (e) {
      ultimo = e;
    }
  }
  throw ultimo;
}

export const lerFotosCupom = (ia: Ai, partes: string[]) => Promise.all(partes.map((p) => lerFoto(ia, p)));

/** Sugere um nome para cada descrição; sem resposta da IA, devolve vazio e o app usa a própria descrição. */
export async function nomearItens(ia: Ai, descricoes: string[], preferidos: string[]): Promise<Map<string, string>> {
  if (!descricoes.length) return new Map();
  try {
    const t = String(textoDe(await rodar(ia, INTERPRETE, {
      messages: [
        { role: 'system', content: `${NOMEAR}${preferidos.join(', ')}.\nResponda uma linha por descrição, no formato "número: nome", sem mais nada.` },
        { role: 'user', content: descricoes.map((d, i) => `${i + 1}: ${d}`).join('\n') },
      ],
      max_tokens: 3000, temperature: 0, chat_template_kwargs: { enable_thinking: false },
    })) ?? '');
    return new Map([...t.matchAll(/^\s*(\d+)\s*[:.)-]\s*(.+?)\s*$/gm)].flatMap(([, n, nome]) => {
      const descricao = descricoes[Number(n) - 1];
      return descricao && nome ? [[descricao, nome.slice(0, 80)] as const] : [];
    }));
  } catch (e) {
    console.error(e);
    return new Map();
  }
}
