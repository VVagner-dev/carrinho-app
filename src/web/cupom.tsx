import { useRef, useState } from 'react';
import { lerChave, numero } from '../shared/cupom';
import { lerPreco, semAcento } from '../shared/regras';
import { MAX_PARTES_CUPOM, type Compra, type CupomLido, type ItemCompra, type ItemMercado } from '../shared/tipos';
import { Icone } from './arte';
import { hojeIso, paraCampo, reais } from './formato';
import { lerCupom, mudar, mudarMercado } from './loja';
import { Campo, Cancelar, enviar, Janela, useAcao } from './pecas';

const LARGURA_MAX = 1000;
/** Altura de cada parte e quanto ela repete da anterior, em larguras. A IA lê mal um cupom comprido numa imagem só. */
const FATIA = 2;
const REPETE = 0.25;

interface FotoCupom {
  src: string;
  partes: string[];
  chave: string | null;
}

interface LeitorQr {
  detect(img: ImageBitmap): Promise<{ rawValue: string }[]>;
}

/** O QR code traz o mês certo e impede salvar o mesmo cupom duas vezes. Nem todo aparelho lê. */
async function chaveDaFoto(img: ImageBitmap): Promise<string | null> {
  const Leitor = (window as { BarcodeDetector?: new (o: { formats: string[] }) => LeitorQr }).BarcodeDetector;
  if (!Leitor) return null;
  try {
    for (const { rawValue } of await new Leitor({ formats: ['qr_code'] }).detect(img)) {
      const chave = lerChave(rawValue);
      if (chave) return chave;
    }
  } catch {
    // Sem leitor de QR neste aparelho: segue sem a chave.
  }
  return null;
}

async function preparar(arquivo: File): Promise<FotoCupom> {
  const img = await createImageBitmap(arquivo).catch(() => {
    throw new Error('Não consegui abrir essa imagem. Tente uma foto JPG ou PNG.');
  });
  const chave = await chaveDaFoto(img);
  const escala = Math.min(1, LARGURA_MAX / img.width);
  const largura = Math.max(1, Math.round(img.width * escala));
  const altura = Math.max(1, Math.round(img.height * escala));
  const fatia = Math.min(altura, Math.round(largura * FATIA));
  const partes: string[] = [];
  const tela = document.createElement('canvas');
  tela.width = largura;
  tela.height = fatia;
  const c = tela.getContext('2d')!;
  for (let y = 0; ; y = Math.min(y + fatia - Math.round(largura * REPETE), altura - fatia)) {
    c.fillStyle = '#fff';
    c.fillRect(0, 0, largura, fatia);
    c.drawImage(img, 0, y / escala, img.width, fatia / escala, 0, 0, largura, fatia);
    partes.push(tela.toDataURL('image/jpeg', 0.85));
    if (y + fatia >= altura) break;
  }
  img.close();
  return { src: partes[0]!, partes: partes.map((p) => p.slice(p.indexOf(',') + 1)), chave };
}

export function LerCupom({ compras, mercado, aoFechar }: { compras: Compra[]; mercado: ItemMercado[]; aoFechar: () => void }) {
  const [fotos, setFotos] = useState<FotoCupom[]>([]);
  const [lido, setLido] = useState<{ cupom: CupomLido; chave: string | null } | null>(null);
  const { ocupado, erro, setErro, agir, aviso } = useAcao();
  const camera = useRef<HTMLInputElement>(null);
  const galeria = useRef<HTMLInputElement>(null);
  const [abrindo, setAbrindo] = useState(false);

  if (lido) return <Conferir cupom={lido.cupom} chave={lido.chave} compras={compras} mercado={mercado} aoFechar={aoFechar} />;

  async function juntar(campo: HTMLInputElement) {
    const arquivos = [...(campo.files ?? [])];
    campo.value = '';
    if (!arquivos.length) return;
    setErro('');
    setAbrindo(true);
    try {
      const novas: FotoCupom[] = [];
      for (const a of arquivos) novas.push(await preparar(a));
      const todas = [...fotos, ...novas];
      if (todas.reduce((n, f) => n + f.partes.length, 0) > MAX_PARTES_CUPOM) setErro('São fotos demais para um cupom só. Tire uma delas.');
      else setFotos(todas);
    } catch (e) {
      setErro((e as Error).message);
    }
    setAbrindo(false);
  }

  const chave = fotos.find((f) => f.chave)?.chave ?? null;
  const ler = () => agir(async () => {
    if (chave && compras.some((c) => c.chave === chave)) throw new Error('Esse cupom já foi salvo.');
    setLido({ cupom: await lerCupom(fotos.flatMap((f) => f.partes), hojeIso(), chave), chave });
  });

  return (
    <Janela titulo="Ler cupom" alterado={fotos.length > 0} descarte="As fotos do cupom não serão lidas." aoFechar={aoFechar}>
      <div className="janela-corpo cupom">
        <p>Deixe o cupom esticado, com boa luz, e chegue perto até ler as letras.</p>
        <p className="apoio">Cupom comprido: tire duas ou três fotos, de cima para baixo, repetindo alguns itens entre uma e outra. Se o CPF aparecer, cubra. A foto é lida pela IA da Cloudflare e o Carrinho não a guarda.</p>
        <div className="fotos-lista">
          {fotos.map((f, i) => (
            <span className="foto-form" key={f.src}>
              <img src={f.src} alt={`Foto ${i + 1} do cupom`} />
              {!ocupado && <button type="button" aria-label={`Tirar foto ${i + 1}`} onClick={() => setFotos(fotos.filter((x) => x !== f))}><Icone nome="fechar" /></button>}
            </span>
          ))}
        </div>
        {!ocupado && (
          <div className="vozes">
            <button type="button" className={`botao falar ${fotos.length ? 'botao-secundario' : ''}`} disabled={abrindo} onClick={() => camera.current!.click()}>{abrindo ? 'Abrindo…' : fotos.length ? 'Mais uma foto' : 'Tirar foto'}</button>
            <button type="button" className="botao botao-secundario falar" disabled={abrindo} onClick={() => galeria.current!.click()}>Escolher foto</button>
          </div>
        )}
        <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => void juntar(e.target)} />
        <input ref={galeria} type="file" accept="image/*" multiple hidden onChange={(e) => void juntar(e.target)} />
        <p role="status">{ocupado && 'Lendo o cupom. Leva até um minuto; deixe esta tela aberta.'}</p>
        {erro && aviso}
      </div>
      {fotos.length > 0 && (
        <footer className="janela-rodape"><button type="button" className="botao" disabled={ocupado || abrindo} onClick={() => void ler()}>{ocupado ? 'Lendo…' : 'Ler cupom'}</button></footer>
      )}
    </Janela>
  );
}

type ItemForm = ItemCompra & { n: number; conferir: boolean };

const quantia = (i: ItemCompra) => (i.medida === 'kg' ? `${String(i.quantidade).replace('.', ',')} kg` : String(i.quantidade));
/** "Arroz" na lista combina com "Arroz branco" no cupom, e o contrário. */
const combina = (a: string, b: string) => {
  const [x, y] = [semAcento(a), semAcento(b)];
  return x === y || x.startsWith(`${y} `) || y.startsWith(`${x} `);
};

function Conferir({ cupom, chave, compras, mercado, aoFechar }: {
  cupom: CupomLido; chave: string | null; compras: Compra[]; mercado: ItemMercado[]; aoFechar: () => void;
}) {
  const [itens, setItens] = useState<ItemForm[]>(() => cupom.itens.map((i, n) => ({ ...i, n })));
  const [aberto, setAberto] = useState<number | null>(null);
  const [loja, setLoja] = useState(cupom.mercado);
  const [data, setData] = useState(cupom.data);
  const [total, setTotal] = useState(paraCampo(cupom.totalCentavos));
  const [tirar, setTirar] = useState(true);
  const { ocupado, agir, aviso } = useAcao();
  const soma = itens.reduce((s, i) => s + i.totalCentavos, 0);
  const comprados = mercado.filter((m) => itens.some((i) => combina(i.nome, m.nome)));
  const mercados = [...new Set(compras.map((c) => c.mercado))];
  const paraConferir = itens.filter((i) => i.conferir).length;

  const salvar = () => agir(async () => {
    if (!loja.trim()) throw new Error('Escreva o nome do mercado.');
    if (!data || data > hojeIso()) throw new Error('Confira a data da compra.');
    const totalCentavos = lerPreco(total);
    if (!totalCentavos) throw new Error('Confira o total pago.');
    await mudar('POST', '/compras', {
      mercado: loja.trim(), cnpj: cupom.cnpj, chave, data, totalCentavos,
      itens: itens.map(({ descricao, nome, tamanho, medida, quantidade, totalCentavos: valor }) => ({ descricao, nome, tamanho, medida, quantidade, totalCentavos: valor })),
    });
    if (tirar && comprados.length) {
      for (const m of comprados) if (!m.riscado) mudarMercado({ tipo: 'riscar', id: m.id, riscado: true });
      mudarMercado({ tipo: 'finalizar', ids: comprados.map((m) => m.id) });
    }
    aoFechar();
  });

  const trocar = (novo: ItemForm) => {
    setItens(itens.map((i) => (i.n === novo.n ? novo : i)));
    setAberto(null);
  };

  return (
    <Janela titulo="Confira a compra" alterado descarte="O cupom lido não será salvo." aoFechar={aoFechar}>
      <div className="janela-corpo cupom">
        {cupom.avisos.map((a) => <p key={a} className="cupom-aviso">{a}</p>)}
        <Campo rotulo="Mercado" value={loja} onChange={(e) => setLoja(e.target.value)} maxLength={80} list="mercados-usados" autoComplete="off" />
        <datalist id="mercados-usados">{mercados.map((m) => <option key={m} value={m} />)}</datalist>
        <div className="cupom-dupla">
          <Campo rotulo="Data" type="date" value={data} max={hojeIso()} onChange={(e) => setData(e.target.value)} />
          <Campo rotulo="Total pago" value={total} onChange={(e) => setTotal(e.target.value)} inputMode="decimal" autoComplete="off" />
        </div>
        <section>
          <h3>{itens.length} itens, {reais(soma)}</h3>
          <p className="apoio">{paraConferir ? `Toque nos marcados para conferir (${paraConferir}).` : 'Toque em um item para corrigir.'}</p>
          <ul className="precos">
            {itens.map((i) => (
              <li key={i.n}>
                {aberto === i.n ? (
                  <EditarItem item={i} aoSalvar={trocar} aoExcluir={() => {
                    setItens(itens.filter((x) => x !== i));
                    setAberto(null);
                  }} />
                ) : (
                  <button type="button" onClick={() => setAberto(i.n)}>
                    <span><strong>{i.nome} {i.tamanho}</strong>{i.descricao && <span className="apoio">{i.descricao}</span>}{i.conferir && <span className="aviso-incompleta">Confira</span>}</span>
                    <span className="precos-valor">{reais(i.totalCentavos)}<span className="apoio">{quantia(i)}</span></span>
                  </button>
                )}
              </li>
            ))}
          </ul>
          <button type="button" className="link" onClick={() => {
            const n = Math.max(-1, ...itens.map((i) => i.n)) + 1;
            setItens([...itens, { n, descricao: '', nome: '', tamanho: '', medida: 'un', quantidade: 1, totalCentavos: 0, conferir: true }]);
            setAberto(n);
          }}>Adicionar item que faltou</button>
        </section>
      </div>
      <footer className="form-rodape">
        {comprados.length > 0 && (
          <label className="cupom-tirar"><input type="checkbox" checked={tirar} onChange={(e) => setTirar(e.target.checked)} />Tirar da lista: {comprados.map((m) => m.nome).join(', ')}</label>
        )}
        {aviso}
        <Cancelar />
        <button type="button" className="botao" disabled={ocupado || !itens.length || aberto !== null} onClick={() => void salvar()}>{ocupado ? 'Salvando…' : 'Salvar compra'}</button>
      </footer>
    </Janela>
  );
}

function EditarItem({ item, aoSalvar, aoExcluir }: { item: ItemForm; aoSalvar: (i: ItemForm) => void; aoExcluir: () => void }) {
  const [erro, setErro] = useState('');
  const form = useRef<HTMLFormElement>(null);
  return (
    <form ref={form} className="cupom-item" onSubmit={enviar(() => {
      const v = Object.fromEntries(new FormData(form.current!)) as Record<string, string>;
      const quantidade = numero(v.quantidade);
      const totalCentavos = lerPreco(v.valor);
      if (!v.nome!.trim()) return setErro('Escreva o nome do produto.');
      if (!quantidade || !totalCentavos) return setErro('Confira a quantidade e o valor.');
      aoSalvar({ ...item, nome: v.nome!.trim(), tamanho: v.tamanho!.trim(), medida: v.medida === 'kg' ? 'kg' : 'un', quantidade, totalCentavos, conferir: false });
    })}>
      {item.descricao && <p className="apoio">No cupom: {item.descricao}</p>}
      <Campo rotulo="Produto" name="nome" defaultValue={item.nome} maxLength={80} autoComplete="off" autoFocus />
      <div className="cupom-dupla">
        <Campo rotulo="Quantidade" name="quantidade" defaultValue={item.totalCentavos ? String(item.quantidade).replace('.', ',') : '1'} inputMode="decimal" autoComplete="off" />
        <Campo rotulo="Valor total" name="valor" defaultValue={item.totalCentavos ? paraCampo(item.totalCentavos) : ''} inputMode="decimal" autoComplete="off" />
      </div>
      <div className="cupom-dupla">
        <fieldset className="escolha">
          <legend>Vendido por</legend>
          <label><input type="radio" name="medida" value="un" defaultChecked={item.medida === 'un'} /><span>Unidade</span></label>
          <label><input type="radio" name="medida" value="kg" defaultChecked={item.medida === 'kg'} /><span>Quilo</span></label>
        </fieldset>
        <Campo rotulo="Tamanho" name="tamanho" defaultValue={item.tamanho} maxLength={20} placeholder="500 g" autoComplete="off" />
      </div>
      {erro && <p className="erro" role="alert">{erro}</p>}
      <div className="cupom-acoes"><button type="button" className="link link-perigo" onClick={aoExcluir}>Excluir item</button><button className="botao">Pronto</button></div>
    </form>
  );
}
