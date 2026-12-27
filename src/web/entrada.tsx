import { Logo } from './arte';
import { entrar } from './loja';
import { Campo, useAcao } from './pecas';

export function Entrada() {
  const { ocupado, agir, aviso } = useAcao();
  return (
    <main className="entrada">
      <header className="entrada-topo"><div className="marca"><Logo /><h1>Carrinho</h1></div></header>
      <form className="formulario" onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        void agir(() => entrar({ codigo: String(f.get('codigo')).trim(), pessoa: String(f.get('pessoa')).trim() }));
      }}>
        <Campo rotulo="Seu nome" name="pessoa" required maxLength={40} autoComplete="given-name" />
        <Campo rotulo="Código da casa" name="codigo" required autoComplete="off" autoCapitalize="none" spellCheck={false} />
        <p className="apoio">Você só precisa fazer isso uma vez neste aparelho.</p>
        {aviso}
        <button className="botao" disabled={ocupado}>{ocupado ? 'Entrando…' : 'Entrar'}</button>
      </form>
    </main>
  );
}
