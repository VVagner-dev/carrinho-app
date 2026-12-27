import { useState } from 'react';
import { analisar, gastoNoMes, mesAnterior, variacao, type ProdutoAnalisado } from '../shared/analise';
import { semAcento } from '../shared/regras';
import type { Compra, ItemMercado } from '../shared/tipos';
import { Icone } from './arte';
import { LerCupom } from './cupom';
import { diaDe, hojeIso, nomeDoMes, plural, reais } from './formato';
import { mudar } from './loja';
import { Busca, Campo, Confirmar, enviar, Janela, useAcao, valores } from './pecas';

const porMedida = (p: Pick<ProdutoAnalisado, 'medida'>, centavos: number) => `${reais(centavos)}${p.medida === 'kg' ? ' o kg' : ''}`;
const comTamanho = (p: Pick<ProdutoAnalisado, 'nome' | 'tamanho'>) => (p.tamanho ? `${p.nome} ${p.tamanho}` : p.nome);

function situacao(p: ProdutoAnalisado) {
  if (p.historico.length === 1) return '1 compra';
  const v = variacao(p);
  return Math.abs(v) < 3 ? 'último na média' : `último ${Math.abs(v)}% ${v > 0 ? 'acima' : 'abaixo'}`;
}

type Tela = { tipo: 'inicio' } | { tipo: 'produto'; chave: string } | { tipo: 'cupom' };

export function NossasCompras({ compras, mercado, aoFechar }: { compras: Compra[]; mercado: ItemMercado[]; aoFechar: () => void }) {
  const [tela, setTela] = useState<Tela>({ tipo: 'inicio' });
  const produtos = analisar(compras);
  const inicio = () => setTela({ tipo: 'inicio' });
  const produto = tela.tipo === 'produto' ? produtos.find((p) => p.chave === tela.chave) : undefined;

  if (tela.tipo === 'cupom') return <LerCupom compras={compras} mercado={mercado} aoFechar={inicio} />;
  if (produto) return <Produto key={produto.chave} produto={produto} aoRenomear={(chave) => setTela({ tipo: 'produto', chave })} aoFechar={inicio} />;
  return <Inicio compras={compras} produtos={produtos} aoAbrir={(chave) => setTela({ tipo: 'produto', chave })} aoLer={() => setTela({ tipo: 'cupom' })} aoFechar={aoFechar} />;
}

function Inicio({ compras, produtos, aoAbrir, aoLer, aoFechar }: {
  compras: Compra[]; produtos: ProdutoAnalisado[]; aoAbrir: (chave: string) => void; aoLer: () => void; aoFechar: () => void;
}) {
  const [busca, setBusca] = useState('');
  const [excluindo, setExcluindo] = useState<Compra | null>(null);
  const mes = hojeIso().slice(0, 7);
  const anterior = mesAnterior(mes);
  const [agora, antes] = [gastoNoMes(compras, mes), gastoNoMes(compras, anterior)];
  const achados = produtos.filter((p) => semAcento(comTamanho(p)).includes(semAcento(busca)));
  return (
    <Janela titulo="Nossas compras" aoFechar={aoFechar}>
      <div className="janela-corpo compras">
        {compras.length === 0 ? (
          <p className="vazio">Depois do mercado, fotografe o cupom fiscal. O Carrinho guarda os preços e mostra a média de cada produto.</p>
        ) : (
          <>
            <section>
              <h3>Gasto em {nomeDoMes(mes)}</h3>
              <p className="preco">{reais(agora.total)}</p>
              <p className="apoio">{plural(agora.vezes, 'compra', 'compras')}{antes.vezes > 0 && `. Em ${nomeDoMes(anterior)}, ${reais(antes.total)}`}</p>
            </section>
            <section>
              <h3>Preço médio</h3>
              {produtos.length > 8 && <Busca rotulo="Buscar produto" value={busca} onChange={(e) => setBusca(e.target.value)} />}
              <ul className="precos">
                {achados.map((p) => (
                  <li key={p.chave}>
                    <button type="button" onClick={() => aoAbrir(p.chave)}>
                      <strong>{comTamanho(p)}</strong>
                      <span className="precos-valor">{porMedida(p, p.media)}<span className="apoio">{situacao(p)}</span></span>
                    </button>
                  </li>
                ))}
              </ul>
              {!achados.length && <p className="apoio">Nenhum produto com esse nome.</p>}
            </section>
            <section>
              <h3>Compras</h3>
              <ul className="precos">
                {compras.map((c) => (
                  <li key={c.id}>
                    <span><strong>{c.mercado}</strong><span className="apoio">{diaDe(c.data)}, {plural(c.itens.length, 'item', 'itens')}</span></span>
                    <span className="precos-valor">{reais(c.totalCentavos)}</span>
                    <button type="button" className="item-remover" aria-label={`Excluir a compra de ${diaDe(c.data)} em ${c.mercado}`} onClick={() => setExcluindo(c)}><Icone nome="fechar" tamanho={16} /></button>
                  </li>
                ))}
              </ul>
            </section>
          </>
        )}
      </div>
      <footer className="janela-rodape"><button type="button" className="botao" onClick={aoLer}>Ler cupom</button></footer>
      {excluindo && (
        <Confirmar titulo="Excluir esta compra?" texto={`${excluindo.mercado}, ${diaDe(excluindo.data)}, ${reais(excluindo.totalCentavos)}. Os preços dela saem das médias.`} acao="Excluir"
          aoConfirmar={() => mudar('DELETE', `/compras/${excluindo.id}`)} aoFechar={() => setExcluindo(null)} />
      )}
    </Janela>
  );
}

function Produto({ produto: p, aoRenomear, aoFechar }: { produto: ProdutoAnalisado; aoRenomear: (chave: string) => void; aoFechar: () => void }) {
  const [editando, setEditando] = useState(false);
  const { ocupado, agir, aviso } = useAcao();
  return (
    <Janela titulo={comTamanho(p)} aoFechar={aoFechar}>
      <div className="janela-corpo compras">
        <section>
          <h3>Preço médio</h3>
          <p className="preco">{porMedida(p, p.media)}</p>
          <p className="apoio">em {plural(p.historico.length, 'compra', 'compras')}. Último preço: {porMedida(p, p.ultimo)}</p>
          {p.historico.length > 1 && <><Grafico produto={p} /><p className="apoio">A linha tracejada é a média.</p></>}
        </section>
        <section>
          <h3>Por mercado</h3>
          <ul className="precos">
            {p.mercados.map((m, i) => (
              <li key={m.mercado}>
                <span><strong>{m.mercado}</strong><span className="apoio">{plural(m.vezes, 'compra', 'compras')}</span></span>
                <span className="precos-valor">{porMedida(p, m.media)}{i === 0 && p.mercados.length > 1 && <span className="apoio">mais barato</span>}</span>
              </li>
            ))}
          </ul>
        </section>
        <section>
          {editando ? (
            <form className="compras-nome" onSubmit={(e) => {
              const nome = valores(e.currentTarget).nome!.trim();
              enviar(() => void agir(async () => {
                if (!nome) throw new Error('Escreva o nome do produto.');
                await mudar('PUT', '/compras/produto', { de: p.nome, para: nome, tamanho: p.tamanho, medida: p.medida });
                aoRenomear(`${semAcento(nome)}|${semAcento(p.tamanho)}|${p.medida}`);
                setEditando(false);
              }))(e);
            }}>
              <Campo rotulo="Nome do produto" name="nome" defaultValue={p.nome} maxLength={80} autoComplete="off" apoio="Com o nome de outro produto, os dois viram um só." />
              {aviso}
              <button className="botao" disabled={ocupado}>{ocupado ? 'Salvando…' : 'Salvar nome'}</button>
            </form>
          ) : <button type="button" className="link" onClick={() => setEditando(true)}>Corrigir o nome</button>}
        </section>
      </div>
    </Janela>
  );
}

const LARGURA = 320;
const ALTURA = 156;

function Grafico({ produto }: { produto: ProdutoAnalisado }) {
  const pontos = produto.historico.slice(-12);
  const valoresPagos = [...pontos.map((h) => h.centavos), produto.media];
  const [min, max] = [Math.min(...valoresPagos), Math.max(...valoresPagos)];
  const x = (i: number) => 24 + (i * (LARGURA - 48)) / (pontos.length - 1);
  const y = (c: number) => (max === min ? 70 : 112 - ((c - min) / (max - min)) * 84);
  const ultimo = pontos.length - 1;
  // O preço fica do lado oposto ao da linha.
  const alturaTexto = (i: number) => y(pontos[i]!.centavos) + (pontos[i ? i - 1 : 1]!.centavos > pontos[i]!.centavos ? 20 : -12);
  const lado = (i: number) => (i === 0 ? 'start' : 'end');
  return (
    <svg className="grafico" viewBox={`0 0 ${LARGURA} ${ALTURA}`} role="img"
      aria-label={`Preços pagos: ${pontos.map((h) => `${diaDe(h.data)}, ${reais(h.centavos)}`).join('; ')}. Média ${reais(produto.media)}.`}>
      <line x1="0" x2={LARGURA} y1={y(produto.media)} y2={y(produto.media)} className="grafico-media" />
      <polyline points={pontos.map((h, i) => `${x(i)},${y(h.centavos)}`).join(' ')} />
      {pontos.map((h, i) => <circle key={i} cx={x(i)} cy={y(h.centavos)} r="5"><title>{`${diaDe(h.data)}, ${h.mercado}: ${reais(h.centavos)}`}</title></circle>)}
      {[0, ultimo].map((i) => (
        <g key={i} textAnchor={lado(i)}>
          <text x={i ? LARGURA : 0} y={alturaTexto(i)} className="grafico-valor">{reais(pontos[i]!.centavos)}</text>
          <text x={i ? LARGURA : 0} y={ALTURA - 6}>{diaDe(pontos[i]!.data)}</text>
        </g>
      ))}
    </svg>
  );
}
