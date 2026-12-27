import { createContext, useContext, useEffect, useId, useRef, useState, type FormEvent, type InputHTMLAttributes, type ReactNode } from 'react';
import type { Opcao, Urgencia } from '../shared/tipos';
import { Icone } from './arte';
import { enderecoFoto } from './loja';
import { ate, NOME_URGENCIA } from './formato';

export function Etiqueta({ urgencia, data }: { urgencia: Urgencia; data: string | null }) {
  return (
    <span className="urgencia">
      <span className={`etiqueta etiqueta-${urgencia}`}>{NOME_URGENCIA[urgencia]}</span>
      {data && <span className="apoio">{ate(data)}</span>}
    </span>
  );
}

/** A foto da pessoa vale mais que a imagem da loja. */
export const capa = (o?: Pick<Opcao, 'imagem' | 'fotos'>) => (o?.fotos?.[0] ? enderecoFoto(o.fotos[0]) : (o?.imagem ?? null));

export function Foto({ opcao }: { opcao?: Pick<Opcao, 'imagem' | 'fotos'> }) {
  const [quebrada, setQuebrada] = useState<string | null>(null);
  const src = capa(opcao);
  return src && src !== quebrada ? (
    <img src={src} className={opcao?.fotos?.length ? 'foto-propria' : undefined} alt="" loading="lazy" onError={() => setQuebrada(src)} />
  ) : (
    <span className="sem-foto"><Icone nome="caixa" tamanho={32} /></span>
  );
}

export const URGENCIAS = Object.keys(NOME_URGENCIA) as Urgencia[];

export function EscolhaUrgencia({ inicial = 'sem_pressa' }: { inicial?: Urgencia }) {
  return (
    <fieldset className="escolha">
      <legend>Urgência</legend>
      {[...URGENCIAS].reverse().map((u) => (
        <label key={u}><input type="radio" name="urgencia" value={u} defaultChecked={inicial === u} /><span>{NOME_URGENCIA[u]}</span></label>
      ))}
    </fieldset>
  );
}

export const valores = (form: HTMLFormElement) => Object.fromEntries(new FormData(form)) as Record<string, string>;

export function Busca({ rotulo, ...resto }: { rotulo: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="campo campo-busca">
      <Icone nome="busca" />
      <input type="search" aria-label={rotulo} placeholder={rotulo} {...resto} />
    </label>
  );
}

export function Campo({ rotulo, erro, apoio, ...resto }: { rotulo: string; erro?: string; apoio?: string } & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <label className="campo-rotulado">
      <span>{rotulo}</span>
      <span className={`campo ${erro ? 'campo-erro' : ''}`}>
        <input aria-label={rotulo} aria-invalid={erro ? true : undefined} aria-describedby={erro || apoio ? id : undefined} {...resto} />
      </span>
      {(erro || apoio) && <span id={id} className={erro ? 'erro' : 'apoio'} role={erro ? 'alert' : undefined}>{erro ?? apoio}</span>}
    </label>
  );
}

const FecharJanela = createContext<() => void>(() => {});

/** Fecha a janela em volta, perguntando antes se houver algo preenchido. */
export function Cancelar({ children = 'Cancelar' }: { children?: ReactNode }) {
  return <button type="button" className="link" onClick={useContext(FecharJanela)}>{children}</button>;
}

export function Janela({ titulo, extra, alterado = false, descarte = 'O que você digitou aqui não será salvo.', aoFechar, children }: {
  titulo: string;
  extra?: ReactNode;
  /** Mudança que não passa por um campo, como foto colada. */
  alterado?: boolean;
  descarte?: string;
  aoFechar: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const digitou = useRef(false);
  const [perguntando, setPerguntando] = useState(false);
  const continuouEm = useRef(0);
  const tentarFechar = () => (digitou.current || alterado ? setPerguntando(true) : aoFechar());
  useEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
    // Formulário começa no campo marcado; nas outras janelas, no título.
    (d.querySelector<HTMLElement>('[data-foco]') ?? d.querySelector('h2'))?.focus();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={titulo}
      onCancel={(e) => {
        // Desistir de escolher um arquivo também dispara "cancel", vindo do campo de fotos.
        // Sem interação recente, o navegador não deixa impedir: aí quem cuida é o onClose.
        if (e.target !== ref.current || !e.nativeEvent.cancelable) return;
        e.preventDefault();
        tentarFechar();
      }}
      onClose={(e) => {
        // O navegador fechou por conta própria: reabre e pergunta, para nada se perder.
        if (e.target !== ref.current || ref.current.open) return;
        ref.current.showModal();
        // Um Esc na pergunta pode fechar as duas janelas juntas; ele vale só como "Continuar".
        if (Date.now() - continuouEm.current > 300) tentarFechar();
      }}
      onMouseDown={(e) => e.target === ref.current && tentarFechar()}
      onInput={(e) => {
        const campo = e.target as HTMLInputElement;
        if (campo.name && campo.name !== 'onde') digitou.current = true;
      }}
    >
      <div className="janela">
        <header className="janela-topo">
          <div>
            <h2 tabIndex={-1}>{titulo}</h2>
            {extra}
          </div>
          <button type="button" className="fechar" aria-label="Fechar" onClick={tentarFechar}><Icone nome="fechar" /></button>
        </header>
        <FecharJanela value={tentarFechar}>{children}</FecharJanela>
      </div>
      {perguntando && (
        <Confirmar titulo="Descartar o que você preencheu?" texto={descarte} acao="Descartar" cancelar="Continuar"
          aoConfirmar={async () => aoFechar()} aoFechar={() => {
            continuouEm.current = Date.now();
            setPerguntando(false);
          }} />
      )}
    </dialog>
  );
}

/** Pergunta antes de apagar; fica aberta mostrando o erro se não der certo. */
export function Confirmar({ titulo, texto, acao, cancelar = 'Cancelar', aoConfirmar, aoFechar }: {
  titulo: string; texto: string; acao: string; cancelar?: string; aoConfirmar: () => Promise<unknown>; aoFechar: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const { ocupado, agir, aviso } = useAcao();
  useEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog ref={ref} className="confirmar" role="alertdialog" aria-label={titulo}
      onMouseDown={(e) => {
        e.stopPropagation();
        if (e.target === ref.current && !ocupado) aoFechar();
      }}
      onCancel={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!ocupado) aoFechar();
      }}>
      <div>
        <h2>{titulo}</h2>
        <p>{texto}</p>
        {aviso}
        <div className="confirmar-acoes">
          <button type="button" className="botao botao-secundario" autoFocus disabled={ocupado} onClick={aoFechar}>{cancelar}</button>
          <button type="button" className="botao botao-perigo" disabled={ocupado} onClick={() => void agir(aoConfirmar).then((ok) => ok && aoFechar())}>{ocupado ? 'Excluindo…' : acao}</button>
        </div>
      </div>
    </dialog>
  );
}

/** Executa uma ação que fala com o servidor, travando repetição e mostrando o erro. */
export function useAcao() {
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');
  async function agir(fn: () => Promise<unknown>): Promise<boolean> {
    setOcupado(true);
    setErro('');
    try {
      await fn();
      return true;
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Algo deu errado. Tente de novo.');
      return false;
    } finally {
      setOcupado(false);
    }
  }
  return { ocupado, erro, setErro, agir, aviso: <p className="erro" role="alert">{erro}</p> };
}

export const enviar = (fn: () => void) => (e: FormEvent) => {
  e.preventDefault();
  fn();
};
