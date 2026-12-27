import { useSyncExternalStore } from 'react';
import { aplicarOps, semAcento } from '../shared/regras';
import type { Compra, CupomLido, Estado, ItemMercado, OpMercado } from '../shared/tipos';

const INTERVALO_MS = 4000;
/** Vazio no site; na extensão, o endereço publicado. */
const SERVIDOR: string = import.meta.env.VITE_SERVIDOR ?? '';

export const enderecoFoto = (id: string) => `${SERVIDOR}/api/fotos/${id}`;

interface Acesso {
  codigo: string;
  pessoa: string;
}

interface Foto {
  acesso: Acesso | null;
  estado: Estado | null;
  compras: Compra[];
  semSinal: boolean;
}

function ler<T>(chave: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(chave) ?? 'null') as T | null;
  } catch {
    return null;
  }
}

export class ErroApi extends Error {
  constructor(
    mensagem: string,
    readonly status: number,
  ) {
    super(mensagem);
  }
}

let acesso = ler<Acesso>('acesso');
let base = ler<Estado>('estado');
let fila = ler<OpMercado[]>('fila') ?? [];
let compras = ler<{ versao: string; lista: Compra[] }>('compras') ?? { versao: '', lista: [] };
let semSinal = false;
let foto: Foto;
const ouvintes = new Set<() => void>();

function publicar() {
  foto = { acesso, semSinal, compras: compras.lista, estado: base && { ...base, mercado: aplicarOps(base.mercado, fila) } };
  for (const o of ouvintes) o();
}
publicar();

function guardarFila(nova: OpMercado[]) {
  fila = nova;
  localStorage.setItem('fila', JSON.stringify(fila));
}

const PRAZO_MS: Record<string, number> = { '/fotos': 60_000, '/cupom/ler': 150_000 };

async function pedir<T>(metodo: string, caminho: string, corpo?: unknown, com = acesso): Promise<T> {
  let r: Response;
  try {
    r = await fetch(`${SERVIDOR}/api${caminho}`, {
      method: metodo,
      signal: AbortSignal.timeout(PRAZO_MS[caminho] ?? 15_000),
      headers: {
        Authorization: `Bearer ${com?.codigo ?? ''}`,
        'X-Pessoa': encodeURIComponent(com?.pessoa ?? ''),
        ...(corpo === undefined ? {} : { 'Content-Type': corpo instanceof Blob ? corpo.type : 'application/json' }),
      },
      body: corpo === undefined || corpo instanceof Blob ? corpo : JSON.stringify(corpo),
    });
  } catch {
    throw new ErroApi('Sem conexão. Tente de novo quando o sinal voltar.', 0);
  }
  const dados = (await r.json().catch(() => ({}))) as T & { erro?: string };
  if (!r.ok) throw new ErroApi(dados.erro ?? 'Algo deu errado. Tente de novo.', r.status);
  return dados;
}

let emAndamento: Promise<void> | null = null;
let repetir = false;

/** As compras são muitas para vir a cada 4 segundos: só busca quando a versão muda. */
async function atualizarCompras(versao = '') {
  if (!versao || versao === compras.versao) return;
  compras = { versao, lista: await pedir<Compra[]>('GET', '/compras') };
  try {
    localStorage.setItem('compras', JSON.stringify(compras));
  } catch {
    // Sem espaço no aparelho: a análise continua funcionando com internet.
  }
}

async function rodada() {
  try {
    while (fila.length) {
      const envio = fila.slice(0, 100);
      try {
        await pedir('POST', '/mercado/ops', { ops: envio });
      } catch (e) {
        // Mudança recusada pelo servidor nunca vai passar: descarta para não travar as próximas.
        if (!(e instanceof ErroApi) || e.status !== 400) throw e;
      }
      // Guarda o efeito na base antes de tirar da fila: a tela não pisca e nada volta atrás se o sinal cair agora.
      if (base) {
        base = { ...base, mercado: aplicarOps(base.mercado, envio) };
        localStorage.setItem('estado', JSON.stringify(base));
      }
      guardarFila(fila.slice(envio.length));
    }
    base = await pedir<Estado>('GET', '/estado');
    localStorage.setItem('estado', JSON.stringify(base));
    await atualizarCompras(base.versaoCompras);
    semSinal = false;
  } catch (e) {
    if (e instanceof ErroApi && e.status === 401) acesso = null;
    else semSinal = true;
  }
  publicar();
}

/** Uma rodada por vez; pedidos feitos no meio geram mais uma no fim. */
export function sincronizar(): Promise<void> {
  if (!acesso) return Promise.resolve();
  if (emAndamento) {
    repetir = true;
    return emAndamento;
  }
  emAndamento = (async () => {
    do {
      repetir = false;
      await rodada();
    } while (repetir && !semSinal && acesso);
    emAndamento = null;
  })();
  return emAndamento;
}

setInterval(() => document.visibilityState === 'visible' && void sincronizar(), INTERVALO_MS);
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && void sincronizar());
addEventListener('online', () => void sincronizar());
void sincronizar();

export function useLoja(): Foto {
  return useSyncExternalStore(
    (o) => (ouvintes.add(o), () => ouvintes.delete(o)),
    () => foto,
  );
}

export async function entrar(novo: Acesso) {
  base = await pedir<Estado>('GET', '/estado', undefined, novo);
  acesso = novo;
  semSinal = false;
  localStorage.setItem('acesso', JSON.stringify(acesso));
  localStorage.setItem('estado', JSON.stringify(base));
  publicar();
}

/** Mudança em produtos: precisa de internet e atualiza a tela ao terminar. */
export async function mudar<T = unknown>(metodo: 'POST' | 'PUT' | 'DELETE', caminho: string, corpo?: unknown): Promise<T> {
  const r = await pedir<T>(metodo, caminho, corpo);
  // Foto enviada só aparece quando a opção é salva.
  if (caminho !== '/fotos') await sincronizar();
  return r;
}

export const ouvirAudio = (wav: ArrayBuffer) => pedir<{ texto: string }>('POST', '/voz/ouvir', new Blob([wav], { type: 'audio/wav' }));
export const entenderFala = (fala: string) => pedir<{ itens: { nome: string; quantidade: string }[] }>('POST', '/voz/entender', { fala });

export const lerCupom = (partes: string[], hoje: string, chave: string | null) => pedir<CupomLido>('POST', '/cupom/ler', { partes, hoje, chave });

type SemId<T> = T extends unknown ? Omit<T, 'opId'> : never;

/** Mudança no mercado: vale na hora e vai para a fila, mesmo sem sinal. */
export function mudarMercado(op: SemId<OpMercado>) {
  guardarFila([...fila, { ...op, opId: novoId() } as OpMercado]);
  publicar();
  void sincronizar();
}

/** Muda a quantidade de itens que já estão na lista. Devolve os novos ids e os itens de antes, para desfazer. */
export function mudarQuantidades(lista: ItemMercado[], quantidades: { nome: string; quantidade: string }[]) {
  const ids: string[] = [];
  const antes: ItemMercado[] = [];
  for (const q of quantidades) {
    const item = lista.find((i) => !i.riscado && semAcento(i.nome) === semAcento(q.nome));
    if (!item || antes.includes(item)) continue;
    const id = novoId();
    mudarMercado({ tipo: 'remover', id: item.id });
    mudarMercado({ tipo: 'adicionar', id, nome: item.nome, quantidade: q.quantidade, criadoEm: item.criadoEm });
    ids.push(id);
    antes.push(item);
  }
  return { ids, antes };
}

export const novoId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
