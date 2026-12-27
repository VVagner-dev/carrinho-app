import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { analisar, estimar, produtoDaLista } from '../shared/analise';
import { buscarItens, maisComprados, nomeConhecido } from '../shared/catalogo';
import { nivelCarrinho, ordenarMercado, semAcento } from '../shared/regras';
import type { Estado, ItemMercado } from '../shared/tipos';
import { itensFalados, separarRepetidos } from '../shared/voz';
import { CarrinhoArte, Icone } from './arte';
import { NossasCompras } from './compras';
import { reais } from './formato';
import { mudarMercado, mudarQuantidades, novoId, useLoja } from './loja';
import { MaosLivres } from './maos-livres';
import { enviar } from './pecas';
import { iaOuve, useVoz } from './voz';

const AVISO_MS = 8000;

interface Aviso {
  texto: string;
  rotulo?: string;
  agir?: () => void;
}

export const resumoMercado = (itens: Estado['mercado']) => {
  const feitos = itens.filter((i) => i.riscado).length;
  return {
    texto: itens.length ? `${feitos} de ${itens.length} no carrinho` : 'Nada na lista',
    nivel: nivelCarrinho(feitos, itens.length),
  };
};

export function Mercado({ estado, emPainel = false }: { estado: Estado; emPainel?: boolean }) {
  const [nome, setNome] = useState('');
  const [quantidade, setQuantidade] = useState('');
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const campoNome = useRef<HTMLInputElement>(null);
  const idTitulo = useId();
  const itens = ordenarMercado(estado.mercado);
  const riscados = itens.filter((i) => i.riscado);
  const { texto, nivel } = resumoMercado(itens);

  const naLista = new Set(itens.filter((i) => !i.riscado).map((i) => semAcento(i.nome)));
  const achados = buscarItens(nome, estado.sugestoes, naLista);
  const frequentes = nome.trim() ? [] : maisComprados(estado.sugestoes.slice(0, estado.comprados ?? 0), naLista);

  const digitado = semAcento(nome);
  const jaAnotados = digitado.length < 2 ? [] : itens.filter((i) => !i.riscado && semAcento(i.nome).startsWith(digitado));

  useEffect(() => {
    if (!aviso) return;
    const fim = setTimeout(() => setAviso(null), AVISO_MS);
    return () => clearTimeout(fim);
  }, [aviso]);

  function anotar(item: string) {
    mudarMercado({ tipo: 'adicionar', id: novoId(), nome: item, quantidade: quantidade.trim(), criadoEm: Date.now() });
    setNome('');
    setQuantidade('');
    setAviso(null);
  }

  function adicionar(oQue: string) {
    campoNome.current?.focus();
    if (!oQue.trim()) return;
    const item = nomeConhecido(oQue, estado.sugestoes);
    if (naLista.has(semAcento(item))) setAviso({ texto: `${item} já está na lista.`, rotulo: 'Anotar de novo', agir: () => anotar(item) });
    else anotar(item);
  }

  function anotarFala(fala: string) {
    const separados = separarRepetidos(itensFalados(fala, estado.sugestoes), naLista);
    const novos = separados.novos.map((n) => ({ id: novoId(), ...n }));
    const { repetidos, quantidades } = separados;
    const trocados = mudarQuantidades(itens, quantidades);
    const agora = Date.now();
    novos.forEach((n, i) => mudarMercado({ tipo: 'adicionar', ...n, criadoEm: agora + i }));
    const partes = [
      novos.length > 4 ? `Anotei ${novos.length} itens.` : novos.length && `Anotei ${novos.map((n) => n.nome).join(', ')}.`,
      quantidades.length > 0 && `Agora ${quantidades.map((q) => `${q.nome}, ${q.quantidade}`).join('; ')}.`,
      repetidos.length && `Já na lista: ${repetidos.join(', ')}.`,
    ].filter(Boolean);
    setAviso({
      texto: partes.join(' ') || 'Não entendi. Toque e fale de novo.',
      ...((novos.length > 0 || trocados.ids.length > 0) && {
        rotulo: 'Desfazer',
        agir: () => {
          for (const id of [...novos.map((n) => n.id), ...trocados.ids]) mudarMercado({ tipo: 'remover', id });
          if (trocados.antes.length) mudarMercado({ tipo: 'restaurar', itens: trocados.antes, compra: false });
          setAviso(null);
        },
      }),
    });
  }
  const { compras } = useLoja();
  const [verCompras, setVerCompras] = useState(false);
  const analisados = useMemo(() => analisar(compras), [compras]);
  const precos = new Map(itens.flatMap((i) => {
    const p = produtoDaLista(i.nome, analisados);
    return p ? [[i.id, { media: `média ${reais(p.media)}${p.medida === 'kg' ? ' o kg' : p.tamanho && `, ${p.tamanho}`}`, estimado: estimar(i.quantidade, p) }] as const] : [];
  }));
  const estimativa = [...precos.values()].reduce((s, p) => s + p.estimado, 0);

  const [maosLivres, setMaosLivres] = useState(false);
  const voz = useVoz(anotarFala, (erro) => setAviso({ texto: erro }));

  function tirar(tirados: ItemMercado[], compra: boolean) {
    mudarMercado(compra ? { tipo: 'finalizar', ids: tirados.map((i) => i.id) } : { tipo: 'remover', id: tirados[0]!.id });
    setAviso({
      texto: compra ? 'Compra finalizada.' : `${tirados[0]!.nome} saiu da lista.`,
      rotulo: 'Desfazer',
      agir: () => {
        mudarMercado({ tipo: 'restaurar', itens: tirados, compra });
        setAviso(null);
      },
    });
  }

  return (
    <section className={emPainel ? 'mercado painel' : 'mercado'} aria-labelledby={idTitulo}>
      <header className="painel-topo">
        <div>
          <h2 id={idTitulo}>Mercado</h2>
          <p>{texto}</p>
        </div>
        <CarrinhoArte nivel={nivel} />
      </header>
      <div className="mercado-corpo">
        <form className="mercado-novo" onSubmit={enviar(() => adicionar(nome))}>
          <span className="campo cresce">
            <input ref={campoNome} value={nome} onChange={(e) => setNome(e.target.value)} maxLength={80} placeholder="O que falta?" aria-label="Item" autoComplete="off" enterKeyHint="done" />
          </span>
          <span className="campo campo-qtd">
            <input value={quantidade} onChange={(e) => setQuantidade(e.target.value)} maxLength={40} placeholder="Qtd." aria-label="Quantidade" autoComplete="off" enterKeyHint="done" />
          </span>
          <button className="botao botao-icone" aria-label="Adicionar item"><Icone nome="mais" tamanho={22} /></button>
        </form>
        {(voz.disponivel || iaOuve()) && (
          <div className="vozes">
            {voz.disponivel && <button type="button" className={`botao botao-secundario falar ${voz.ouvindo ? 'falar-ouvindo' : ''}`} aria-pressed={voz.ouvindo} onClick={voz.alternar}>
              <Icone nome="microfone" />{voz.ouvindo ? voz.parcial || 'Ouvindo… diga os itens' : 'Falar itens'}
            </button>}
            {!voz.ouvindo && <button type="button" className="botao botao-secundario falar" onClick={() => {
              setAviso(null);
              setMaosLivres(true);
            }}>Mãos livres</button>}
          </div>
        )}
        {maosLivres && <MaosLivres estado={estado} aoFechar={() => setMaosLivres(false)} />}
        {jaAnotados.length > 0 && <p className="apoio ja-na-lista">Já na lista: {jaAnotados.map((i) => i.nome).join(', ')}</p>}
        {achados.length > 0 && (
          <ul className="achados" aria-label="Sugestões">
            {achados.map((a) => (
              <li key={a.nome}>
                <button type="button" onClick={() => adicionar(a.nome)}><Icone nome="mais" tamanho={18} /><strong>{a.nome}</strong><span className="apoio">{a.grupo}</span></button>
              </li>
            ))}
          </ul>
        )}
        {frequentes.length > 0 && (
          <div className="frequentes" role="group" aria-label="Mais comprados">
            <span className="apoio">Mais comprados</span>
            {frequentes.map((n) => <button type="button" key={n} onClick={() => anotar(n)}><Icone nome="mais" tamanho={16} />{n}</button>)}
          </div>
        )}
        {itens.length === 0 ? (
          <p className="vazio">Anote aqui o que acabou. A lista abre no mercado mesmo sem sinal.</p>
        ) : (
          <ul className="itens">
            {itens.map((i) => (
              <li key={i.id} className={i.riscado ? 'riscado' : ''}>
                <label>
                  <input type="checkbox" checked={i.riscado} onChange={(e) => mudarMercado({ tipo: 'riscar', id: i.id, riscado: e.target.checked })} />
                  <span className="marcador">{i.riscado && <Icone nome="feito" />}</span>
                  <span className="item-nome">{i.nome}{precos.has(i.id) && <span className="apoio item-media">{precos.get(i.id)!.media}</span>}</span>
                  <span className="item-qtd">{i.quantidade}</span>
                </label>
                <button type="button" className="item-remover" aria-label={`Remover ${i.nome}`} onClick={() => tirar([i], false)}>
                  <Icone nome="fechar" tamanho={16} />
                </button>
              </li>
            ))}
          </ul>
        )}
        {precos.size > 0 && <p className="estimativa">Deve dar uns <strong>{reais(Math.round(estimativa / 100) * 100)}</strong>{precos.size < itens.length && <span className="apoio"> contando {precos.size} de {itens.length} itens</span>}</p>}
        {riscados.length > 0 && (
          <button type="button" className={`botao finalizar ${emPainel ? 'botao-secundario' : ''}`} onClick={() => tirar(riscados, true)}>
            Finalizar compra
          </button>
        )}
        <button type="button" className="link compras-abrir" onClick={() => setVerCompras(true)}>Nossas compras e preços</button>
        {verCompras && <NossasCompras compras={compras} mercado={estado.mercado} aoFechar={() => setVerCompras(false)} />}
        <div role="status">
          {aviso && <p className="aviso">{aviso.texto}{aviso.agir && <button type="button" className="link" onClick={aviso.agir}>{aviso.rotulo}</button>}</p>}
        </div>
      </div>
    </section>
  );
}
