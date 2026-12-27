import '@fontsource-variable/bricolage-grotesque/index.css';
import '@fontsource-variable/instrument-sans/index.css';
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { ItemMercado } from '../shared/tipos';
import { Icone, Logo } from './arte';
import './estilo.css';
import { plural } from './formato';
import { Entrada } from './entrada';
import { useLoja } from './loja';
import { Mercado } from './mercado';
import { JanelaProduto, ListaProdutos, NovoProduto } from './produtos';

function useRota() {
  const [rota, setRota] = useState(location.hash.slice(1));
  useEffect(() => {
    const mudou = () => setRota(location.hash.slice(1));
    addEventListener('hashchange', mudou);
    return () => removeEventListener('hashchange', mudou);
  }, []);
  return rota;
}

const falta = (n: number) => (n === 1 ? 'Falta' : 'Faltam');
const tituloProdutos = (n: number) => (n ? `${falta(n)} ${plural(n, 'coisa', 'coisas')} em casa` : 'Não falta nada em casa');
function tituloMercado(itens: ItemMercado[]) {
  if (!itens.length) return 'Lista do mercado vazia';
  const n = itens.filter((i) => !i.riscado).length;
  return n ? `${falta(n)} ${plural(n, 'item', 'itens')} no mercado` : 'Tudo no carrinho';
}

function App() {
  const { acesso, estado, semSinal } = useLoja();
  const rota = useRota();
  const [criando, setCriando] = useState(false);
  const aba = rota ? (rota === 'mercado' ? 'mercado' : 'produtos') : (localStorage.getItem('aba') ?? 'produtos');
  useEffect(() => localStorage.setItem('aba', aba), [aba]);

  if (!acesso) return <Entrada />;
  if (!estado) return <p className="vazio carregando">{semSinal ? 'Sem conexão. Tentando de novo…' : 'Carregando…'}</p>;

  const faltam = estado.produtos.filter((p) => p.compradoEm === null).length;
  const aberto = rota.startsWith('produto/') ? estado.produtos.find((p) => p.id === rota.slice(8) && p.compradoEm === null) : undefined;
  const nav = (
    <>
      <a href="#produtos" aria-current={aba === 'produtos' ? 'page' : undefined}><Icone nome="casa" tamanho={26} />Produtos</a>
      <a href="#mercado" aria-current={aba === 'mercado' ? 'page' : undefined}><Icone nome="cesta" tamanho={26} />Mercado</a>
    </>
  );

  return (
    <div className={`app aba-${aba}`}>
      <header className="topo">
        <div className="topo-marca">
          <div className="marca"><Logo /><span>Carrinho</span></div>
          <nav aria-label="Principal">{nav}</nav>
        </div>
        <div className="topo-chamada">
          <h1>{aba === 'mercado' ? tituloMercado(estado.mercado) : tituloProdutos(faltam)}</h1>
        </div>
      </header>
      {semSinal && <p className="sem-sinal" role="status">Sem conexão. O Mercado continua funcionando e envia tudo quando o sinal voltar.</p>}
      <main className="conteudo">
        {aba === 'produtos' && <ListaProdutos produtos={estado.produtos} aoCriar={() => setCriando(true)} />}
        <Mercado estado={estado} emPainel={aba === 'produtos'} />
      </main>
      <nav className="navegacao" aria-label="Principal">{nav}</nav>
      {criando && <NovoProduto aoFechar={() => setCriando(false)} />}
      {aberto && <JanelaProduto key={aberto.id} produto={aberto} aoFechar={() => void (location.hash = 'produtos')} />}
    </div>
  );
}

createRoot(document.getElementById('raiz')!).render(<StrictMode><App /></StrictMode>);

if (import.meta.env.PROD && 'serviceWorker' in navigator) void navigator.serviceWorker.register('/sw.js');
