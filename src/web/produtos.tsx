import { useState } from 'react';
import { linkDigitado } from '../shared/extrair';
import { diasRestantes, filtrarOpcoes, incompleta, lerPreco, menorPreco, ordenarOpcoes, ordenarProdutos, precoDigitadoValido, semAcento } from '../shared/regras';
import { LOJA_FISICA, type Opcao, type Produto, type Urgencia } from '../shared/tipos';
import { Estrela, Icone } from './arte';
import { dataCurta, NOME_URGENCIA, paraCampo, plural, reais } from './formato';
import { CampoFotos, enviarFotos, fotosSalvas, FotoGrande, Galeria, type FotoForm } from './fotos';
import { mudar, useLoja } from './loja';
import { Busca, Campo, Cancelar, capa, Confirmar, EscolhaUrgencia, Etiqueta, Foto, Janela, URGENCIAS, useAcao, valores } from './pecas';

export const abrirProduto = (id: string) => void (location.hash = `produto/${id}`);

const recado = (o: Opcao) => (o.observacao ? `${o.criadoPor}: “${o.observacao}”` : `Adicionado por ${o.criadoPor}`);

const tituloOpcao = (o: Opcao) => o.nome ?? (o.url === null ? o.loja : `Produto em ${o.loja}`);

const oQueFalta = (o: Opcao) => [o.nome === null && 'o nome', o.precoCentavos === null && 'o preço'].filter(Boolean).join(' e ');

function Preco({ opcao }: { opcao: Opcao }) {
  return opcao.precoCentavos === null ? <span className="apoio">Sem preço</span> : <span className="preco">{reais(opcao.precoCentavos)}</span>;
}

function Favorita({ opcao }: { opcao: Opcao }) {
  const { ocupado, agir } = useAcao();
  return (
    <button type="button" className="favorita" aria-pressed={opcao.favorita} aria-label={`Favorita: ${tituloOpcao(opcao)}`} disabled={ocupado}
      onClick={() => void agir(() => mudar('PUT', `/opcoes/${opcao.id}/favorita`, { favorita: !opcao.favorita }))}>
      <Estrela cheia={opcao.favorita} />
    </button>
  );
}

const Abrir = ({ opcao, className }: { opcao: Opcao; className: string }) =>
  opcao.url && <a className={className} href={opcao.url} target="_blank" rel="noopener noreferrer" aria-label={`Abrir ${opcao.loja} em nova aba`}>Abrir</a>;

/** "Bike Center (loja física)", sem repetir quando a loja ficou sem nome. */
const nomeDaLoja = (o: Opcao) => (o.url === null && o.loja !== LOJA_FISICA ? `${o.loja} (loja física)` : o.loja);

function Destaque({ produto }: { produto: Produto }) {
  const opcoes = ordenarOpcoes(produto.opcoes);
  const comFoto = opcoes.find(capa);
  return (
    <article className="destaque">
      {comFoto && (
        <button type="button" className="destaque-foto" onClick={() => abrirProduto(produto.id)} aria-label={`Ver ${produto.nome}`}>
          <Foto opcao={comFoto} />
        </button>
      )}
      <div className="destaque-dados">
        <header>
          <h2><button type="button" onClick={() => abrirProduto(produto.id)}>{produto.nome}</button></h2>
          <Etiqueta urgencia={produto.urgencia} data={produto.dataLimite} />
        </header>
        <ul>
          {opcoes.slice(0, 3).map((o) => (
            <li key={o.id}>
              <Favorita opcao={o} />
              <div><strong>{nomeDaLoja(o)}</strong><span className="apoio">{recado(o)}</span></div>
              <Preco opcao={o} />
              <Abrir opcao={o} className="link" />
            </li>
          ))}
        </ul>
        <button type="button" className="link" onClick={() => abrirProduto(produto.id)}>
          {opcoes.length > 3 ? `Ver as ${opcoes.length} opções` : 'Ver detalhes'}
        </button>
      </div>
    </article>
  );
}

function Cartao({ produto }: { produto: Produto }) {
  const opcoes = ordenarOpcoes(produto.opcoes);
  const preco = menorPreco(opcoes);
  return (
    <button type="button" className={`cartao ${opcoes.length ? '' : 'cartao-vazio'}`} onClick={() => abrirProduto(produto.id)}>
      <span className="cartao-foto"><Foto opcao={opcoes.find(capa)} /></span>
      <span className="cartao-dados">
        <span className="cartao-linha">
          <strong>{produto.nome}</strong>
          {preco !== null && <span className="preco">{reais(preco)}</span>}
        </span>
        <span className="cartao-linha">
          <Etiqueta urgencia={produto.urgencia} data={produto.dataLimite} />
          <span className="apoio">{opcoes.length ? plural(opcoes.length, 'opção', 'opções') : 'Nenhuma opção'}</span>
        </span>
      </span>
    </button>
  );
}

function Comprados({ produtos }: { produtos: Produto[] }) {
  const { ocupado, agir, aviso } = useAcao();
  if (!produtos.length) return null;
  return (
    <details className="comprados">
      <summary>Comprados ({produtos.length})</summary>
      <ul>
        {produtos.map((p) => (
          <li key={p.id}>
            <div><s>{p.nome}</s><span className="apoio">Some da lista em {plural(diasRestantes(p.compradoEm!, Date.now()), 'dia', 'dias')}</span></div>
            <button type="button" className="link" disabled={ocupado} onClick={() => void agir(() => mudar('PUT', `/produtos/${p.id}/comprado`, { comprado: false }))}>Desfazer</button>
          </li>
        ))}
      </ul>
      {aviso}
    </details>
  );
}

export function ListaProdutos({ produtos, aoCriar }: { produtos: Produto[]; aoCriar: () => void }) {
  const [busca, setBusca] = useState('');
  const [filtro, setFiltro] = useState<Urgencia | null>(null);
  const pendentes = produtos.filter((p) => p.compradoEm === null);
  const visiveis = ordenarProdutos(pendentes).filter(
    (p) => (!filtro || p.urgencia === filtro) && semAcento(p.nome).includes(semAcento(busca)),
  );
  const destaque = visiveis.find((p) => p.opcoes.length > 0);
  return (
    <div className="produtos">
      <div className="barra">
        <Busca rotulo="Buscar produto" value={busca} onChange={(e) => setBusca(e.target.value)} />
        <button type="button" className="botao" onClick={aoCriar}><Icone nome="mais" />Novo<span className="so-pc"> produto</span></button>
        <div className="filtros" role="group" aria-label="Filtrar por urgência">
          {[null, ...URGENCIAS].map((u) => (
            <button type="button" key={u ?? 'todos'} aria-pressed={filtro === u} onClick={() => setFiltro(u)}>{u ? NOME_URGENCIA[u] : 'Todos'}</button>
          ))}
        </div>
      </div>
      {destaque && <Destaque produto={destaque} />}
      {visiveis.length > 0 ? (
        <div className="grade">
          {visiveis.map((p) => <div key={p.id} className={p === destaque ? 'so-celular' : ''}><Cartao produto={p} /></div>)}
        </div>
      ) : (
        <p className="vazio">
          {pendentes.length ? 'Nenhum produto com esse filtro.' : 'Lembrou de algo que falta em casa? Anote só o nome e procure as opções depois.'}
        </p>
      )}
      <Comprados produtos={produtos.filter((p) => p.compradoEm !== null)} />
    </div>
  );
}

function CamposProduto({ produto }: { produto?: Produto }) {
  return (
    <>
      <Campo rotulo="Nome" name="nome" defaultValue={produto?.nome} placeholder="Ex.: Ventilador" maxLength={120} required data-foco enterKeyHint="done" autoComplete="off" />
      <EscolhaUrgencia inicial={produto?.urgencia} />
      <Campo rotulo="Comprar até (opcional)" name="dataLimite" type="date" defaultValue={produto?.dataLimite ?? ''} />
    </>
  );
}

const corpoProduto = (v: Record<string, string>) => ({ nome: v.nome, urgencia: v.urgencia, dataLimite: v.dataLimite || null });

type Erros = { url?: string; preco?: string };

/** Confere o que foi digitado e leva o cursor ao primeiro campo com erro. */
function conferir(form: HTMLFormElement, v: Record<string, string>, { link, preco }: { link: boolean; preco: boolean }): Erros {
  const erros: Erros = {};
  if (link && !linkDigitado(v.url ?? '')) erros.url = 'Cole o link do produto, por exemplo www.loja.com.br/produto.';
  if (preco && !precoDigitadoValido(v.preco ?? '')) erros.preco = 'Digite só o preço total, por exemplo 189,90.';
  const primeiro = Object.keys(erros)[0];
  if (primeiro) (form.elements.namedItem(primeiro) as HTMLElement).focus();
  return erros;
}

function EscolhaOnde({ fisica, aoMudar }: { fisica: boolean; aoMudar: (fisica: boolean) => void }) {
  return (
    <fieldset className="escolha">
      <legend>Onde tem</legend>
      <label><input type="radio" name="onde" checked={!fisica} onChange={() => aoMudar(false)} /><span>Online</span></label>
      <label><input type="radio" name="onde" checked={fisica} onChange={() => aoMudar(true)} /><span>Loja física</span></label>
    </fieldset>
  );
}

/**
 * Os mesmos campos para link e loja física. Trocar o tipo só muda a ordem e esconde:
 * nada sai da tela de verdade, então o que foi digitado continua lá.
 */
function CamposOpcao({ fisica, opcao, fotos, aoMudarFotos, erros, soLink = false }: {
  fisica: boolean; opcao?: Opcao; fotos: FotoForm[]; aoMudarFotos: (f: FotoForm[]) => void; erros: Erros; soLink?: boolean;
}) {
  const resto = !fisica && soLink;
  const soFaltaNome = !!opcao && opcao.url !== null && opcao.nome === null && opcao.precoCentavos !== null;
  const campos = {
    link: !opcao && (
      <div key="link" hidden={fisica}>
        <Campo rotulo={soLink ? 'Link da loja (opcional)' : 'Link da loja'} name="url" inputMode="url" autoCapitalize="none" spellCheck={false} placeholder="Colar link" autoComplete="off"
          erro={erros.url} apoio={soLink ? undefined : 'Tentamos buscar o nome e o preço. Se não der, preencha abaixo.'} data-foco={soLink ? undefined : true} />
      </div>
    ),
    fotos: !resto && <CampoFotos key="fotos" fotos={fotos} aoMudar={aoMudarFotos} />,
    preco: (
      <div key="preco" hidden={resto}>
        <Campo rotulo="Preço (opcional)" name="preco" inputMode="decimal" defaultValue={paraCampo(opcao?.precoCentavos ?? null)} placeholder="189,90" autoComplete="off"
          erro={erros.preco} data-foco={opcao && !soFaltaNome ? true : undefined} />
      </div>
    ),
    loja: (!opcao || opcao.url === null) && (
      <div key="loja" hidden={!fisica}>
        <Campo rotulo="Nome da loja (opcional)" name="loja" defaultValue={opcao && opcao.loja !== LOJA_FISICA ? opcao.loja : ''} placeholder="Ex.: Bike Center, no centro" maxLength={80} autoComplete="off" />
      </div>
    ),
    modelo: (
      <div key="modelo" hidden={resto}>
        <Campo rotulo={fisica ? 'Modelo (opcional)' : 'Nome do anúncio (opcional)'} name="modelo" defaultValue={opcao?.nome ?? ''} placeholder="Ex.: Bike elétrica aro 20" maxLength={300} autoComplete="off"
          data-foco={soFaltaNome || undefined} />
      </div>
    ),
    observacao: (
      <div key="observacao" hidden={resto}>
        <Campo rotulo="Observação (opcional)" name="observacao" defaultValue={opcao?.observacao} placeholder="Ex.: cabe na sala, parcela em 10x" maxLength={200} autoComplete="off" />
      </div>
    ),
  };
  // Na loja, a pessoa está com a foto e o preço na mão.
  const ordem = fisica
    ? (['fotos', 'preco', 'loja', 'modelo', 'observacao', 'link'] as const)
    : (['link', 'preco', 'modelo', 'observacao', 'fotos', 'loja'] as const);
  return <>{ordem.map((c) => campos[c])}</>;
}

const corpoOpcao = async (v: Record<string, string>, fotos: FotoForm[]) => ({
  nome: v.modelo || null, precoCentavos: lerPreco(v.preco), observacao: v.observacao, fotos: await enviarFotos(fotos),
});
const fisicaVazia = (v: Record<string, string>, fotos: FotoForm[]) =>
  !fotos.length && ![v.loja, v.modelo, v.preco, v.observacao].some((t) => t?.trim());

type OpcaoCriada = { id: string; incompleta: boolean };

/** Adiciona uma opção ou, com `opcao`, edita. `salvoAgora`: acabou de entrar e a loja não deixou ler tudo. */
function JanelaOpcao({ produto, opcao, salvoAgora, aoIncompleta, aoFechar }: {
  produto: Produto; opcao?: Opcao; salvoAgora?: boolean; aoIncompleta?: (id: string) => void; aoFechar: () => void;
}) {
  const { ocupado, setErro, agir, aviso } = useAcao();
  const [fisica, setFisica] = useState(opcao?.url === null);
  const [iniciais] = useState(() => fotosSalvas(opcao?.fotos));
  const [fotos, setFotos] = useState(iniciais);
  const [erros, setErros] = useState<Erros>({});

  async function salvar(v: Record<string, string>) {
    const corpo = await corpoOpcao(v, fotos);
    if (opcao) {
      await mudar('PUT', `/opcoes/${opcao.id}`, { ...corpo, imagem: opcao.imagem, ...(fisica && { loja: v.loja }) });
      return aoFechar();
    }
    const criada = await mudar<OpcaoCriada>('POST', `/produtos/${produto.id}/opcoes`,
      fisica ? { ...corpo, fisica: true, loja: v.loja } : { ...corpo, url: linkDigitado(v.url!) });
    if (criada.incompleta && aoIncompleta) aoIncompleta(criada.id);
    else aoFechar();
  }

  return (
    <Janela titulo={salvoAgora ? 'Complete a opção' : opcao ? 'Editar opção' : 'Adicionar opção'} extra={<span className="apoio">{produto.nome}</span>}
      alterado={fotos !== iniciais} aoFechar={aoFechar}>
      <form className="janela-form" noValidate onSubmit={(e) => {
        e.preventDefault();
        const v = valores(e.currentTarget);
        const achados = conferir(e.currentTarget, v, { link: !opcao && !fisica, preco: true });
        setErros(achados);
        if (Object.keys(achados).length) return;
        if (fisica && !opcao && fisicaVazia(v, fotos)) return setErro('Preencha pelo menos um campo ou coloque uma foto.');
        void agir(() => salvar(v));
      }}>
        <div className="formulario">
          {salvoAgora && opcao && <p className="aviso-incompleta">Já está salvo, mas a loja não deixou ler {oQueFalta(opcao)}. Complete aqui ou deixe para depois.</p>}
          {!opcao && <EscolhaOnde fisica={fisica} aoMudar={setFisica} />}
          <CamposOpcao fisica={fisica} opcao={opcao} fotos={fotos} aoMudarFotos={setFotos} erros={erros} />
        </div>
        <footer className="form-rodape">
          {aviso}
          <Cancelar>{salvoAgora ? 'Depois' : 'Cancelar'}</Cancelar>
          <button className="botao" disabled={ocupado}>{ocupado ? 'Salvando…' : opcao ? 'Salvar' : 'Adicionar opção'}</button>
        </footer>
      </form>
    </Janela>
  );
}

export function NovoProduto({ aoFechar }: { aoFechar: () => void }) {
  const { ocupado, erro, agir, aviso } = useAcao();
  const { estado } = useLoja();
  // Se a opção falhar depois de criar, a nova tentativa não duplica o produto.
  const [criado, setCriado] = useState<string | null>(null);
  const [incompletaId, setIncompletaId] = useState<string | null>(null);
  const [fisica, setFisica] = useState(false);
  const [fotos, setFotos] = useState<FotoForm[]>([]);
  const [erros, setErros] = useState<Erros>({});

  const produto = estado?.produtos.find((p) => p.id === criado);
  const opcao = produto?.opcoes.find((o) => o.id === incompletaId);
  if (produto && opcao) return <JanelaOpcao produto={produto} opcao={opcao} salvoAgora aoFechar={aoFechar} />;

  async function salvar(v: Record<string, string>) {
    let id = criado;
    if (id) await mudar('PUT', `/produtos/${id}`, corpoProduto(v));
    else setCriado((id = (await mudar<{ id: string }>('POST', '/produtos', corpoProduto(v))).id));
    if (fisica) {
      if (!fisicaVazia(v, fotos)) await mudar('POST', `/produtos/${id}/opcoes`, { ...(await corpoOpcao(v, fotos)), fisica: true, loja: v.loja });
    } else if (v.url?.trim()) {
      const criada = await mudar<OpcaoCriada>('POST', `/produtos/${id}/opcoes`, { url: linkDigitado(v.url) });
      if (criada.incompleta) return setIncompletaId(criada.id);
    }
    aoFechar();
  }

  return (
    <Janela titulo="Novo produto" alterado={fotos.length > 0} aoFechar={aoFechar}
      descarte={criado ? 'O produto já está na lista, mas a opção de compra não foi salva.' : undefined}>
      <form className="janela-form" onSubmit={(e) => {
        e.preventDefault();
        const v = valores(e.currentTarget);
        const achados = conferir(e.currentTarget, v, { link: !fisica && !!v.url?.trim(), preco: fisica });
        setErros(achados);
        if (!Object.keys(achados).length) void agir(() => salvar(v));
      }}>
        <div className="formulario">
          <CamposProduto />
          <div className="secao">
            <h3>Primeira opção de compra (opcional)</h3>
            <p className="apoio">Dá para adicionar outras depois e comparar os preços.</p>
          </div>
          <EscolhaOnde fisica={fisica} aoMudar={setFisica} />
          <CamposOpcao fisica={fisica} fotos={fotos} aoMudarFotos={setFotos} erros={erros} soLink />
        </div>
        <footer className="form-rodape">
          {criado && erro && <p className="apoio">O produto foi salvo. Falta só {fisica ? 'a loja' : 'o link'}.</p>}
          {aviso}
          <Cancelar />
          <button className="botao" disabled={ocupado}>{ocupado ? 'Salvando…' : 'Salvar produto'}</button>
        </footer>
      </form>
    </Janela>
  );
}

function LinhaOpcao({ opcao, aoEditar }: { opcao: Opcao; aoEditar: () => void }) {
  const [excluindo, setExcluindo] = useState(false);
  const [ampliada, setAmpliada] = useState<string | null>(null);
  const [propria, ...outras] = opcao.fotos ?? [];
  return (
    <li className="opcao">
      {propria ? (
        <button type="button" className="opcao-foto" aria-label="Ampliar foto 1" onClick={() => setAmpliada(propria)}><Foto opcao={opcao} /></button>
      ) : <span className="opcao-foto"><Foto opcao={opcao} /></span>}
      {excluindo && (
        <Confirmar titulo="Excluir esta opção?" acao="Excluir opção" aoFechar={() => setExcluindo(false)}
          texto={`"${opcao.nome ?? opcao.loja}" sai da comparação. O produto continua na lista. Não dá para desfazer.`}
          aoConfirmar={() => mudar('DELETE', `/opcoes/${opcao.id}`)} />
      )}
      {ampliada && <FotoGrande id={ampliada} aoFechar={() => setAmpliada(null)} />}
      <div className="opcao-dados">
        <div className="opcao-titulo"><strong>{tituloOpcao(opcao)}</strong><Favorita opcao={opcao} /></div>
        <span className="apoio">{nomeDaLoja(opcao)}{opcao.precoVistoEm !== null && `, visto em ${dataCurta(opcao.precoVistoEm)}`}</span>
        <span className="apoio">{recado(opcao)}</span>
        {outras.length > 0 && <Galeria ids={outras} aoAmpliar={setAmpliada} />}
        {incompleta(opcao) && <span className="aviso-incompleta">Incompleta: a loja não deixou ler {oQueFalta(opcao)}.</span>}
        <div className="opcao-acoes">
          <Preco opcao={opcao} />
          <span>
            <button type="button" className="link" aria-label={`${incompleta(opcao) ? 'Completar' : 'Editar'} ${tituloOpcao(opcao)}`} onClick={aoEditar}>{incompleta(opcao) ? 'Completar' : 'Editar'}</button>
            <button type="button" className="link link-perigo" aria-label={`Excluir ${tituloOpcao(opcao)}`} onClick={() => setExcluindo(true)}>Excluir</button>
            <Abrir opcao={opcao} className="botao botao-secundario" />
          </span>
        </div>
      </div>
    </li>
  );
}

export function JanelaProduto({ produto, aoFechar }: { produto: Produto; aoFechar: () => void }) {
  const [busca, setBusca] = useState('');
  const [min, setMin] = useState('');
  const [max, setMax] = useState('');
  const [editando, setEditando] = useState(false);
  const [aberta, setAberta] = useState<'nova' | { id: string; salvoAgora?: boolean } | null>(null);
  const [excluindo, setExcluindo] = useState(false);
  const { ocupado, agir, aviso } = useAcao();
  const opcoes = ordenarOpcoes(filtrarOpcoes(produto.opcoes, busca, lerPreco(min), lerPreco(max)));

  const fecharOpcao = () => setAberta(null);
  if (aberta === 'nova') return <JanelaOpcao key="nova" produto={produto} aoIncompleta={(id) => setAberta({ id, salvoAgora: true })} aoFechar={fecharOpcao} />;
  const editada = aberta && produto.opcoes.find((o) => o.id === aberta.id);
  if (editada) return <JanelaOpcao key={editada.id} produto={produto} opcao={editada} salvoAgora={aberta.salvoAgora} aoFechar={fecharOpcao} />;
  if (editando) {
    return (
      <Janela key="editar" titulo="Editar produto" aoFechar={() => setEditando(false)}>
        <form className="janela-form" onSubmit={(e) => {
          e.preventDefault();
          const v = valores(e.currentTarget);
          void agir(() => mudar('PUT', `/produtos/${produto.id}`, corpoProduto(v))).then((ok) => ok && setEditando(false));
        }}>
          <div className="formulario"><CamposProduto produto={produto} /></div>
          <footer className="form-rodape">
            {aviso}
            <Cancelar />
            <button className="botao" disabled={ocupado}>{ocupado ? 'Salvando…' : 'Salvar'}</button>
          </footer>
        </form>
      </Janela>
    );
  }

  return (
    <Janela key="produto" titulo={produto.nome} aoFechar={aoFechar} extra={
      <div className="janela-situacao"><Etiqueta urgencia={produto.urgencia} data={produto.dataLimite} /><button type="button" className="link" onClick={() => setEditando(true)}>Editar produto</button><button type="button" className="link link-perigo" onClick={() => setExcluindo(true)}>Excluir produto</button></div>
    }>
      {excluindo && (
        <Confirmar titulo={`Excluir ${produto.nome}?`} acao="Excluir produto" aoFechar={() => setExcluindo(false)}
          texto={produto.opcoes.length ? `${plural(produto.opcoes.length, 'opção salva também será apagada', 'opções salvas também serão apagadas')}. Não dá para desfazer.` : 'Não dá para desfazer.'}
          aoConfirmar={() => mudar('DELETE', `/produtos/${produto.id}`).then(aoFechar)} />
      )}
      <div className="janela-corpo">
        {produto.opcoes.length >= 4 && (
          <div className="filtros-opcoes">
            <Busca rotulo="Buscar nas opções" value={busca} onChange={(e) => setBusca(e.target.value)} />
            <span className="campo"><input inputMode="decimal" aria-label="Preço mínimo" placeholder="Preço mínimo" value={min} onChange={(e) => setMin(e.target.value)} /></span>
            <span className="campo"><input inputMode="decimal" aria-label="Preço máximo" placeholder="Preço máximo" value={max} onChange={(e) => setMax(e.target.value)} /></span>
          </div>
        )}
        {opcoes.length > 0 ? <ul className="opcoes">{opcoes.map((o) => <LinhaOpcao key={o.id} opcao={o} aoEditar={() => setAberta({ id: o.id })} />)}</ul> : (
          <p className="vazio">{produto.opcoes.length ? 'Nenhuma opção com esse filtro.' : 'Ainda sem opções. Adicione um link ou uma loja física para começar a comparar.'}</p>
        )}
      </div>
      <footer className="janela-rodape">
        {aviso}
        <button type="button" className="botao botao-secundario" onClick={() => setAberta('nova')}><Icone nome="mais" />Adicionar opção</button>
        <button type="button" className="botao" disabled={ocupado} onClick={() => void agir(() => mudar('PUT', `/produtos/${produto.id}/comprado`, { comprado: true })).then((ok) => ok && aoFechar())}>Marcar como comprado</button>
      </footer>
    </Janela>
  );
}
