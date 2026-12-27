import { useEffect, useRef, useState } from 'react';
import { MAX_FOTOS } from '../shared/tipos';
import { Icone } from './arte';
import { enderecoFoto, mudar } from './loja';

const LADO_MAX = 1280;

/** Foto no formulário; sem id enquanto não foi enviada. */
export interface FotoForm {
  src: string;
  id?: string;
}

export const fotosSalvas = (ids: string[] = []): FotoForm[] => ids.map((id) => ({ id, src: enderecoFoto(id) }));

/** Foto de celular tem vários MB: reduz antes de enviar. */
async function reduzir(arquivo: File): Promise<string> {
  const img = await createImageBitmap(arquivo).catch(() => {
    throw new Error('Não consegui abrir essa imagem. Tente uma foto JPG ou PNG.');
  });
  const escala = Math.min(1, LADO_MAX / Math.max(img.width, img.height));
  const tela = document.createElement('canvas');
  tela.width = Math.max(1, Math.round(img.width * escala));
  tela.height = Math.max(1, Math.round(img.height * escala));
  const c = tela.getContext('2d')!;
  c.fillStyle = '#fff';
  c.fillRect(0, 0, tela.width, tela.height);
  c.drawImage(img, 0, 0, tela.width, tela.height);
  img.close();
  return tela.toDataURL('image/jpeg', 0.8);
}

/** Envia as novas e devolve os ids na ordem. Guarda o id para uma nova tentativa não reenviar. */
export async function enviarFotos(fotos: FotoForm[]): Promise<string[]> {
  for (const f of fotos) {
    f.id ??= (await mudar<{ id: string }>('POST', '/fotos', { dados: f.src.slice(f.src.indexOf(',') + 1) })).id;
  }
  return fotos.map((f) => f.id!);
}

export function CampoFotos({ fotos, aoMudar }: { fotos: FotoForm[]; aoMudar: (f: FotoForm[]) => void }) {
  const arquivos = useRef<HTMLInputElement>(null);
  const [erro, setErro] = useState('');
  const [lendo, setLendo] = useState(false);

  async function juntar(novos: File[]) {
    const cabem = novos.slice(0, MAX_FOTOS - fotos.length);
    setErro(cabem.length < novos.length ? `Cabem até ${MAX_FOTOS} fotos.` : '');
    setLendo(true);
    const prontas: FotoForm[] = [];
    try {
      for (const a of cabem) prontas.push({ src: await reduzir(a) });
    } catch (e) {
      setErro((e as Error).message);
    }
    setLendo(false);
    // A mesma foto colada duas vezes entra uma só.
    const unicas = new Map([...fotos, ...prontas].map((f) => [f.src, f]));
    if (unicas.size > fotos.length) aoMudar([...unicas.values()]);
  }

  // Ctrl+V vale na janela toda, sem precisar clicar no campo antes.
  useEffect(() => {
    const colar = (e: ClipboardEvent) => {
      const imagens = [...(e.clipboardData?.files ?? [])].filter((a) => a.type.startsWith('image/'));
      if (e.defaultPrevented || lendo || !imagens.length) return;
      e.preventDefault();
      void juntar(imagens);
    };
    document.addEventListener('paste', colar);
    return () => document.removeEventListener('paste', colar);
  });

  return (
    <div className="fotos" role="group" aria-label="Fotos">
      <span className="fotos-rotulo">Fotos (opcional)</span>
      <div className="fotos-lista">
        {fotos.map((f, i) => (
          <span className="foto-form" key={f.src}>
            <img src={f.src} alt={`Foto ${i + 1}`} />
            <button type="button" aria-label={`Tirar foto ${i + 1}`} onClick={() => aoMudar(fotos.filter((x) => x !== f))}><Icone nome="fechar" /></button>
          </span>
        ))}
        {fotos.length < MAX_FOTOS && (
          <button type="button" className="foto-nova" disabled={lendo} onClick={() => arquivos.current!.click()}>
            <Icone nome="mais" />{lendo ? 'Lendo…' : 'Escolher foto'}
          </button>
        )}
      </div>
      <input ref={arquivos} type="file" accept="image/*" multiple hidden onChange={(e) => {
        const lista = [...(e.target.files ?? [])];
        e.target.value = '';
        if (lista.length) void juntar(lista);
      }} />
      <span className="apoio so-pc">Ou copie uma imagem e cole aqui com Ctrl+V.</span>
      <p className="erro" role="alert">{erro}</p>
    </div>
  );
}

/** Miniaturas das fotos além da capa. */
export function Galeria({ ids, aoAmpliar }: { ids: string[]; aoAmpliar: (id: string) => void }) {
  return (
    <div className="galeria">
      {ids.map((id, i) => (
        <button type="button" key={id} aria-label={`Ampliar foto ${i + 2}`} onClick={() => aoAmpliar(id)}><img src={enderecoFoto(id)} alt="" loading="lazy" /></button>
      ))}
    </div>
  );
}

export function FotoGrande({ id, aoFechar }: { id: string; aoFechar: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog ref={ref} className="foto-grande" aria-label="Foto ampliada" onClick={aoFechar} onCancel={(e) => {
      e.preventDefault();
      e.stopPropagation();
      aoFechar();
    }}>
      <button type="button" className="fechar" aria-label="Fechar foto"><Icone nome="fechar" /></button>
      <img src={enderecoFoto(id)} alt="" />
    </dialog>
  );
}
