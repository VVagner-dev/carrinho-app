import { useEffect, useRef, useState } from 'react';
import { nomeConhecido } from '../shared/catalogo';
import { ordenarMercado, semAcento } from '../shared/regras';
import type { Estado, ItemMercado } from '../shared/tipos';
import { comandoFalado, itensFalados, itensNotados, perdeuQuantidade, separarRepetidos, soDizQueTem, soQuantidade } from '../shared/voz';
import { Icone } from './arte';
import { entenderFala, mudarMercado, mudarQuantidades, novoId } from './loja';
import { classe, iaOuve, tocar, useEscuta, useEscutaIA, useTelaAcesa } from './voz';

const DESCANSO_MS = 5 * 60_000;
/** Até quando "dois quilos", dito sozinho, vale para o item anterior. */
const COMPLEMENTO_MS = 30_000;

const comQuantidade = (i: { nome: string; quantidade: string }) => (i.quantidade ? `${i.nome}, ${i.quantidade}` : i.nome);

/** Tela para deixar o celular na mesa: ouve sem parar e só anota o que parece item de mercado. */
export function MaosLivres({ estado, aoFechar }: { estado: Estado; aoFechar: () => void }) {
  const janela = useRef<HTMLDialogElement>(null);
  /** Cada fala anotada vira um lote, para "apaga" desfazer a última inteira. */
  const [lotes, setLotes] = useState<{ ids: string[]; antes: ItemMercado[] }[]>([]);
  const ultimoDito = useRef({ nome: '', em: 0 });
  const [resposta, setResposta] = useState('');
  const [duvida, setDuvida] = useState('');
  /** Sem IA (cota do dia, falha), segue com a voz do navegador. */
  const [comIA, setComIA] = useState(iaOuve);
  useTelaAcesa();

  const daVez = new Set(lotes.flatMap((l) => l.ids));
  const anotados = ordenarMercado(estado.mercado).filter((i) => daVez.has(i.id)).reverse();
  const naLista = new Set(estado.mercado.filter((i) => !i.riscado).map((i) => semAcento(i.nome)));

  function anotar(itens: { nome: string; quantidade: string }[]) {
    ultimoDito.current = { nome: itens.at(-1)!.nome, em: Date.now() };
    const { novos, repetidos, quantidades } = separarRepetidos(itens, naLista);
    const trocados = mudarQuantidades(estado.mercado, quantidades);
    const agora = Date.now();
    const prontos = novos.map((n) => ({ id: novoId(), ...n }));
    prontos.forEach((n, i) => mudarMercado({ tipo: 'adicionar', ...n, criadoEm: agora + i }));
    const mudou = [...prontos, ...quantidades];
    if (mudou.length) setLotes((l) => [...l, { ids: [...prontos.map((n) => n.id), ...trocados.ids], antes: trocados.antes }]);
    setDuvida('');
    setResposta(mudou.length ? mudou.map(comQuantidade).join(' e ') : `${repetidos.join(', ')} já está na lista`);
    tocar(mudou.length ? 'anotado' : 'aviso');
  }

  function apagar(nome: string) {
    ultimoDito.current = { nome: '', em: 0 };
    const nomes = new Set(itensFalados(nome, estado.sugestoes).map((i) => semAcento(i.nome)));
    const ultimo = lotes.findLast((l) => anotados.some((i) => l.ids.includes(i.id)));
    const tirados = anotados.filter((i) => (nome ? nomes.has(semAcento(i.nome)) : ultimo?.ids.includes(i.id)));
    for (const { id } of tirados) mudarMercado({ tipo: 'remover', id });
    if (!nome && ultimo?.antes.length) {
      mudarMercado({ tipo: 'restaurar', itens: ultimo.antes, compra: false });
      // O item de antes volta para o lote de onde veio.
      setLotes((l) => l.filter((x) => x !== ultimo));
    }
    setDuvida('');
    setResposta(tirados.length ? `${!nome && ultimo?.antes.length ? 'Desfiz' : 'Tirei'} ${tirados.map((i) => i.nome).join(', ')}` : 'Não achei esse item entre os anotados agora');
    tocar('aviso');
  }

  async function ouvir(fala: string) {
    const comando = comandoFalado(fala);
    if (comando?.tipo === 'fim') return aoFechar();
    if (comando) return apagar(comando.nome);
    const { nome, em } = ultimoDito.current;
    const quantidade = Date.now() - em < COMPLEMENTO_MS && naLista.has(semAcento(nome)) ? soQuantidade(fala) : '';
    if (quantidade) return anotar([{ nome, quantidade }]);
    const itens = itensNotados(fala, estado.sugestoes);
    if (itens.length && !(comIA && perdeuQuantidade(fala, itens))) return anotar(itens);
    // Conversa não vira item, mas fica na tela para o caso de ser um produto que o app não conhece.
    if (comIA && !soDizQueTem(fala)) {
      const { itens: entendidos } = await entenderFala(fala).catch(() => ({ itens: [] }));
      // A lista pode ter mudado durante a espera: usa a versão atual da função.
      if (entendidos.length) return anotarAgora.current(entendidos.map((i) => ({ ...i, nome: nomeConhecido(i.nome, estado.sugestoes) })));
    }
    if (itens.length) return anotarAgora.current(itens);
    setDuvida(fala);
  }
  const anotarAgora = useRef(anotar);
  useEffect(() => {
    anotarAgora.current = anotar;
  });

  const ia = useEscutaIA(comIA, ouvir, () => setComIA(false), DESCANSO_MS);
  const navegador = useEscuta(!comIA && !!classe(), ouvir, DESCANSO_MS);
  const { ouvindo, erro, parar } = comIA ? ia : navegador;
  const { parcial } = navegador;
  const situacao = erro || (!comIA && !classe() ? 'A voz não está disponível agora. Digite os itens.'
    : !ouvindo ? 'Um instante…' : ia.falando ? 'Estou ouvindo você' : ia.entendendo ? 'Entendendo…' : 'Ouvindo');

  useEffect(() => {
    const d = janela.current!;
    if (!d.open) d.showModal();
    return () => d.close();
  }, []);

  const paraDuvida = duvida ? itensFalados(duvida, estado.sugestoes) : [];
  return (
    <dialog ref={janela} className="maos-livres" aria-label="Mãos livres" onCancel={(e) => {
      e.preventDefault();
      aoFechar();
    }}>
      <div className="maos-livres-corpo">
        <p className={`maos-livres-estado ${ouvindo ? 'falar-ouvindo' : ''}`}><Icone nome="microfone" tamanho={28} />{situacao}</p>
        <p className="maos-livres-fala" role="status">{parcial || resposta || 'Fale o que falta'}</p>
        {duvida && !parcial && (
          <p className="maos-livres-duvida">
            <span>Ouvi “{duvida}” e não anotei.</span>
            {paraDuvida.length > 0 && <button type="button" className="link" onClick={() => anotar(paraDuvida)}>Anotar</button>}
          </p>
        )}
        <ul className="maos-livres-itens" aria-label="Anotados agora">
          {anotados.map((i) => (
            <li key={i.id}>
              <span className="item-nome">{i.nome}</span><span>{i.quantidade}</span>
              <button type="button" className="item-remover" aria-label={`Remover ${i.nome}`} onClick={() => mudarMercado({ tipo: 'remover', id: i.id })}><Icone nome="fechar" tamanho={18} /></button>
            </li>
          ))}
        </ul>
        <footer>
          <p>Diga “falta café” ou “o arroz acabou”. Para desfazer, “apaga”. Para sair, “pronto”.</p>
          <button type="button" className="botao" onClick={() => {
            parar();
            aoFechar();
          }}>Terminar</button>
        </footer>
      </div>
    </dialog>
  );
}
