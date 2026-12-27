import '@fontsource-variable/bricolage-grotesque/index.css';
import '@fontsource-variable/instrument-sans/index.css';
import { useEffect, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import type { DadosPagina } from '../shared/extrair';
import { lerPreco, ordenarProdutos, semAcento } from '../shared/regras';
import type { Opcao, Produto } from '../shared/tipos';
import { Icone, Logo } from '../web/arte';
import { Entrada } from '../web/entrada';
import '../web/estilo.css';
import { dataCurta, paraCampo, plural, reais } from '../web/formato';
import { mudar, useLoja } from '../web/loja';
import { Busca, Campo, EscolhaUrgencia, Foto, useAcao, valores } from '../web/pecas';
import { capturar } from './capturar';
import './popup.css';
import { montarDados, urlLimpa } from './produto';

const SITE: string = import.meta.env.VITE_SERVIDOR;
type Lido = DadosPagina & { url: string };

async function lerAba(): Promise<Lido> {
  // Página no meio de uma navegação pode nunca responder: desiste rápido e tenta de novo.
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    const [aba] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!aba?.id) break;
    const leitura = chrome.scripting.executeScript({ target: { tabId: aba.id }, func: capturar, injectImmediately: true });
    const r = await Promise.race([leitura, new Promise<null>((fim) => setTimeout(fim, 2500, null))]);
    if (r?.[0]?.result) return montarDados(r[0].result);
  }
  throw new Error('A página não respondeu.');
}

const AbrirSite = ({ className = 'link' }: { className?: string }) => (
  <a className={className} href={SITE} target="_blank" rel="noopener noreferrer">Abrir o Carrinho</a>
);

const Aviso = ({ titulo, children }: { titulo: string; children?: ReactNode }) => (
  <div className="recado" role="status"><h2>{titulo}</h2>{children}</div>
);

function acharRepetida(produtos: Produto[], url: string): { produto: Produto; opcao: Opcao } | null {
  for (const produto of produtos) {
    const opcao = produto.opcoes.find((o) => o.url !== null && urlLimpa(o.url) === url);
    if (opcao) return { produto, opcao };
  }
  return null;
}

function Repetida({ produto, opcao, lido, aoSalvar }: { produto: Produto; opcao: Opcao; lido: Lido; aoSalvar: (t: string) => void }) {
  const { ocupado, agir, aviso } = useAcao();
  const novo = lido.precoCentavos;
  const mudou = novo !== null && novo !== opcao.precoCentavos;
  return (
    <Aviso titulo="Você já salvou este">
      <p>
        Está em <strong>{produto.nome}</strong>
        {opcao.precoCentavos !== null && opcao.precoVistoEm !== null && <>, por {reais(opcao.precoCentavos)} em {dataCurta(opcao.precoVistoEm)}</>}.
      </p>
      {mudou && <p>Agora a página mostra <span className="preco">{reais(novo)}</span></p>}
      {novo !== null && !mudou && <p>O preço continua o mesmo.</p>}
      {aviso}
      {mudou && (
        <button type="button" className="botao" disabled={ocupado}
          onClick={() => void agir(() => mudar('PUT', `/opcoes/${opcao.id}`, {
            nome: opcao.nome ?? lido.nome, imagem: opcao.imagem ?? lido.imagem, observacao: opcao.observacao, precoCentavos: novo,
          })).then((ok) => ok && aoSalvar('Preço atualizado'))}>
          Atualizar preço
        </button>
      )}
      <AbrirSite />
    </Aviso>
  );
}

function Formulario({ lido, produtos, aoSalvar }: { lido: Lido; produtos: Produto[]; aoSalvar: (t: string) => void }) {
  const [novo, setNovo] = useState(true);
  const [busca, setBusca] = useState('');
  const [escolhido, setEscolhido] = useState<string | null>(null);
  // Se a opção falhar depois de criar o produto, a nova tentativa não duplica.
  const [criado, setCriado] = useState<string | null>(null);
  const { ocupado, setErro, agir, aviso } = useAcao();
  const visiveis = produtos.filter((p) => semAcento(p.nome).includes(semAcento(busca)));

  function salvar(form: HTMLFormElement) {
    const v = valores(form);
    const precoCentavos = lerPreco(v.preco);
    if (v.preco?.trim() && precoCentavos === null) return setErro('Escreva o preço como 189,90.');
    if (!novo && !escolhido) return setErro('Escolha em qual produto guardar.');
    void agir(async () => {
      let id = novo ? criado : escolhido;
      if (novo) {
        const produto = { nome: v.produto, urgencia: v.urgencia, dataLimite: null };
        if (id) await mudar('PUT', `/produtos/${id}`, produto);
        else setCriado((id = (await mudar<{ id: string }>('POST', '/produtos', produto)).id));
      }
      await mudar('POST', `/produtos/${id}/opcoes`, {
        url: lido.url, nome: v.nome || null, imagem: lido.imagem, precoCentavos, observacao: v.observacao,
      });
    }).then((ok) => ok && aoSalvar('Salvo no Carrinho'));
  }

  return (
    <form className="formulario" onSubmit={(e) => {
      e.preventDefault();
      salvar(e.currentTarget);
    }}>
      <div className="lido">
        <span className="opcao-foto"><Foto opcao={lido} /></span>
        <Campo rotulo="Preço" name="preco" inputMode="decimal" defaultValue={paraCampo(lido.precoCentavos)} placeholder="189,90" autoComplete="off" />
      </div>
      <Campo rotulo="Nome na loja" name="nome" defaultValue={lido.nome ?? ''} maxLength={300} autoComplete="off" />
      {(!lido.nome || lido.precoCentavos === null) && (
        <p className="aviso-incompleta">Não consegui ler {lido.nome ? 'o preço' : lido.precoCentavos === null ? 'o nome e o preço' : 'o nome'} nesta página. Complete se quiser.</p>
      )}
      <div className="escolha" role="radiogroup" aria-label="Onde guardar">
        <label><input type="radio" name="destino" checked={novo} onChange={() => setNovo(true)} /><span>Novo produto</span></label>
        <label><input type="radio" name="destino" checked={!novo} disabled={!produtos.length} onChange={() => setNovo(false)} /><span>Já tenho</span></label>
      </div>
      {novo ? (
        <>
          <Campo rotulo="O que é" name="produto" required maxLength={120} placeholder="Ex.: Ventilador" autoComplete="off" autoFocus />
          <EscolhaUrgencia />
        </>
      ) : (
        <div className="destinos">
          {produtos.length > 5 && <Busca rotulo="Buscar produto" value={busca} onChange={(e) => setBusca(e.target.value)} />}
          <ul>
            {visiveis.map((p) => (
              <li key={p.id}>
                <label>
                  <input type="radio" name="escolhido" checked={escolhido === p.id} onChange={() => setEscolhido(p.id)} />
                  <span className="marcador">{escolhido === p.id && <Icone nome="feito" />}</span>
                  <strong>{p.nome}</strong>
                  <span className="apoio">{p.opcoes.length ? plural(p.opcoes.length, 'opção', 'opções') : 'Nenhuma opção'}</span>
                </label>
              </li>
            ))}
          </ul>
        </div>
      )}
      <Campo rotulo="Observação (opcional)" name="observacao" placeholder="Ex.: cabe na sala" maxLength={200} autoComplete="off" />
      <div className="salvar">
        {aviso}
        <button className="botao" disabled={ocupado}>{ocupado ? 'Salvando…' : 'Salvar'}</button>
      </div>
    </form>
  );
}

function Conteudo({ produtos }: { produtos: Produto[] }) {
  const [lido, setLido] = useState<Lido | 'falhou' | null>(null);
  const [salvo, setSalvo] = useState('');
  const ler = () => {
    setLido(null);
    void lerAba().then(setLido, () => setLido('falhou'));
  };
  useEffect(ler, []);

  if (salvo) return <Aviso titulo={salvo}><AbrirSite className="botao" /></Aviso>;
  if (!lido) return <Aviso titulo="Lendo a página…" />;
  if (lido === 'falhou' || lido.url.startsWith(`${SITE}/`)) {
    return <Aviso titulo="Abra a página de um produto"><p>Entre no produto em qualquer loja e clique no ícone do Carrinho.</p>{lido === 'falhou' && <button type="button" className="botao" onClick={ler}>Tentar de novo</button>}<AbrirSite /></Aviso>;
  }
  const pendentes = ordenarProdutos(produtos.filter((p) => p.compradoEm === null));
  const repetida = acharRepetida(pendentes, lido.url);
  return repetida
    ? <Repetida {...repetida} lido={lido} aoSalvar={setSalvo} />
    : <Formulario lido={lido} produtos={pendentes} aoSalvar={setSalvo} />;
}

function Popup() {
  const { acesso, estado, semSinal } = useLoja();
  if (!acesso) return <Entrada />;
  return (
    <>
      <header className="entrada-topo"><div className="marca"><Logo tamanho={40} /><h1>Carrinho</h1></div></header>
      {estado ? <Conteudo produtos={estado.produtos} /> : <Aviso titulo={semSinal ? 'Sem conexão' : 'Carregando…'} />}
    </>
  );
}

createRoot(document.getElementById('raiz')!).render(<Popup />);
