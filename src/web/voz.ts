import { useEffect, useRef, useState } from 'react';
import { BLOCO, Detector, paraWav, TAXA } from '../shared/detector';
import { ErroApi, ouvirAudio } from './loja';

/** Só o que usamos da API de voz do navegador, que o TypeScript não descreve por inteiro. */
interface Reconhecedor {
  lang: string;
  interimResults: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
}
type ComVoz = { SpeechRecognition?: new () => Reconhecedor; webkitSpeechRecognition?: new () => Reconhecedor };

export const classe = () => (window as ComVoz).SpeechRecognition ?? (window as ComVoz).webkitSpeechRecognition;

const ERROS: Record<string, string> = {
  'not-allowed': 'Libere o microfone para o Carrinho nas permissões do navegador.',
  'service-not-allowed': 'A voz está desligada neste navegador.',
  'audio-capture': 'Não encontrei um microfone neste aparelho.',
  network: 'A voz precisa de internet. Sem sinal, digite o item.',
  'no-speech': 'Não ouvi nada. Toque e fale de novo.',
};

/** Ouve uma fala por toque; o navegador encerra sozinho quando a pessoa para de falar. */
export function useVoz(aoOuvir: (fala: string) => void, aoFalhar: (erro: string) => void) {
  const [ouvindo, setOuvindo] = useState(false);
  const [parcial, setParcial] = useState('');
  const atual = useRef<Reconhecedor | null>(null);
  const retorno = useRef({ aoOuvir, aoFalhar });
  useEffect(() => {
    retorno.current = { aoOuvir, aoFalhar };
  });
  useEffect(() => () => {
    const r = atual.current;
    atual.current = null;
    r?.abort();
  }, []);

  function alternar() {
    if (atual.current) return atual.current.stop();
    const Classe = classe();
    if (!Classe) return;
    const r = new Classe();
    let fala = '';
    let erro = '';
    r.lang = 'pt-BR';
    r.interimResults = true;
    r.onresult = (e) => {
      fala = Array.from(e.results, (x) => x[0]!.transcript.trim()).join(' ');
      setParcial(fala);
    };
    r.onerror = (e) => {
      if (e.error !== 'aborted') erro = ERROS[e.error] ?? 'Não consegui ouvir. Tente de novo.';
    };
    r.onend = () => {
      if (atual.current !== r) return;
      atual.current = null;
      setOuvindo(false);
      setParcial('');
      if (fala) retorno.current.aoOuvir(fala);
      else if (erro) retorno.current.aoFalhar(erro);
    };
    atual.current = r;
    try {
      r.start();
      setOuvindo(true);
    } catch {
      atual.current = null;
      aoFalhar('Não consegui ligar o microfone. Tente de novo.');
    }
  }

  return { disponivel: !!classe(), ouvindo, parcial, alternar };
}

/** Sinal curto, para saber sem olhar a tela se a fala virou item. */
export function tocar(tipo: 'anotado' | 'aviso') {
  try {
    som ??= new AudioContext();
    const notas = tipo === 'anotado' ? [660, 880] : [330];
    notas.forEach((hz, i) => {
      const inicio = som!.currentTime + i * 0.11;
      const nota = som!.createOscillator();
      const volume = som!.createGain();
      nota.frequency.value = hz;
      volume.gain.setValueAtTime(0.2, inicio);
      volume.gain.exponentialRampToValueAtTime(0.001, inicio + 0.16);
      nota.connect(volume).connect(som!.destination);
      nota.start(inicio);
      nota.stop(inicio + 0.17);
    });
  } catch {
    // Sem som, a tela já mostra o resultado.
  }
}
let som: AudioContext | undefined;

const SEM_CONSERTO = new Set(['not-allowed', 'service-not-allowed', 'audio-capture']);
const TENTATIVAS = 5;

/** Ouve sem parar enquanto a tela estiver aberta: o navegador encerra a cada pausa, então liga de novo. */
export function useEscuta(ligada: boolean, aoOuvir: (fala: string) => void, descansoMs: number) {
  const [ouvindo, setOuvindo] = useState(false);
  const [parcial, setParcial] = useState('');
  const [erro, setErro] = useState('');
  const retorno = useRef(aoOuvir);
  useEffect(() => {
    retorno.current = aoOuvir;
  });
  const parar = useRef(() => {});

  useEffect(() => {
    if (!ligada) return;
    let vivo = true;
    let atual: Reconhecedor | null = null;
    let religar: ReturnType<typeof setTimeout> | undefined;
    let falhas = 0;
    let ultimaFala = Date.now();

    const desligar = (motivo = '') => {
      vivo = false;
      clearTimeout(religar);
      atual?.abort();
      atual = null;
      setOuvindo(false);
      setParcial('');
      setErro(motivo);
    };
    parar.current = () => desligar();

    function ligar() {
      const Classe = classe();
      if (!vivo || atual || !Classe || document.visibilityState !== 'visible') return;
      if (Date.now() - ultimaFala > descansoMs) return desligar('Parei de ouvir para poupar bateria');
      const r = new Classe();
      let fala = '';
      let falhou = '';
      r.lang = 'pt-BR';
      r.interimResults = true;
      r.onresult = (e) => {
        fala = Array.from(e.results, (x) => x[0]!.transcript.trim()).join(' ');
        setParcial(fala);
      };
      r.onerror = (e) => {
        falhou = e.error;
      };
      r.onend = () => {
        if (atual !== r) return;
        atual = null;
        setParcial('');
        if (fala) {
          falhas = 0;
          ultimaFala = Date.now();
          retorno.current(fala);
        } else if (SEM_CONSERTO.has(falhou)) return desligar(ERROS[falhou]);
        else if (falhou && falhou !== 'no-speech' && falhou !== 'aborted') falhas++;
        if (falhas >= TENTATIVAS) return desligar(ERROS[falhou] ?? 'Não consegui ouvir. Tente de novo.');
        religar = setTimeout(ligar, 150 + falhas * 1000);
      };
      atual = r;
      try {
        r.start();
        setOuvindo(true);
      } catch {
        atual = null;
        if (++falhas >= TENTATIVAS) desligar('Não consegui ligar o microfone. Tente de novo.');
        else religar = setTimeout(ligar, falhas * 1000);
      }
    }

    // Ao trocar de app o sistema corta o microfone; na volta, liga de novo.
    const visibilidade = () => {
      if (!vivo) return;
      if (document.visibilityState === 'visible') {
        ultimaFala = Date.now();
        ligar();
      } else {
        clearTimeout(religar);
        const r = atual;
        atual = null;
        r?.abort();
        setOuvindo(false);
        setParcial('');
      }
    };
    document.addEventListener('visibilitychange', visibilidade);
    ligar();
    return () => {
      document.removeEventListener('visibilitychange', visibilidade);
      desligar();
    };
  }, [ligada, descansoMs]);

  return { ouvindo, parcial, erro, parar: () => parar.current() };
}

/** Mantém a tela acesa enquanto o componente existir. O sistema solta a trava ao trocar de app. */
export function useTelaAcesa() {
  useEffect(() => {
    let vivo = true;
    let trava: { release(): Promise<void> } | null = null;
    const pedir = async () => {
      if (document.visibilityState !== 'visible') return;
      const nova = (await navigator.wakeLock?.request('screen').catch(() => null)) ?? null;
      if (vivo) trava = nova;
      else void nova?.release().catch(() => {});
    };
    document.addEventListener('visibilitychange', pedir);
    void pedir();
    return () => {
      vivo = false;
      document.removeEventListener('visibilitychange', pedir);
      void trava?.release().catch(() => {});
    };
  }, []);
}

/** Roda fora da tela e entrega o som em blocos do tamanho que o detector espera. */
const CAPTURA = `registerProcessor('captura', class extends AudioWorkletProcessor {
  b = new Float32Array(${BLOCO}); n = 0;
  process([[canal]]) {
    for (const v of canal ?? []) { this.b[this.n++] = v; if (this.n === ${BLOCO}) { this.port.postMessage(this.b.slice()); this.n = 0; } }
    return true;
  }
});`;

export const iaOuve = () => !!navigator.mediaDevices?.getUserMedia && 'AudioWorkletNode' in window;

/** Grava sem parar, recorta cada fala e manda transcrever. As respostas são tratadas na ordem em que foram ditas. */
export function useEscutaIA(ligada: boolean, aoOuvir: (fala: string) => Promise<void> | void, aoFaltarIA: () => void, descansoMs: number) {
  const [ouvindo, setOuvindo] = useState(false);
  const [falando, setFalando] = useState(false);
  const [pendentes, setPendentes] = useState(0);
  const [erro, setErro] = useState('');
  const retorno = useRef({ aoOuvir, aoFaltarIA });
  useEffect(() => {
    retorno.current = { aoOuvir, aoFaltarIA };
  });
  const parar = useRef(() => {});

  useEffect(() => {
    if (!ligada) return;
    let vivo = true;
    let sessao = 0;
    let fila = Promise.resolve();
    let ultimaFala = Date.now();
    let soltar = () => {};

    const desligar = (motivo = '') => {
      sessao++;
      soltar();
      soltar = () => {};
      setOuvindo(false);
      setFalando(false);
      if (motivo) {
        vivo = false;
        setErro(motivo);
      }
    };
    parar.current = () => {
      vivo = false;
      desligar();
    };

    function mandar(fala: Float32Array[]) {
      setPendentes((n) => n + 1);
      const resposta = ouvirAudio(paraWav(fala));
      resposta.catch(() => {});
      // O que já foi dito ainda é anotado, mesmo se a tela fechar antes da resposta.
      fila = fila.then(async () => {
        try {
          const { texto } = await resposta;
          setErro('');
          if (!texto) return;
          ultimaFala = Date.now();
          await retorno.current.aoOuvir(texto);
          // A próxima fala precisa enxergar a lista já com esta mudança.
          await new Promise((ok) => setTimeout(ok, 60));
        } catch (e) {
          if (e instanceof ErroApi && e.status === 0) setErro('Sem internet. Repita quando o sinal voltar.');
          else if (vivo) {
            parar.current();
            retorno.current.aoFaltarIA();
          }
        } finally {
          setPendentes((n) => n - 1);
        }
      });
    }

    async function ligar() {
      const minha = ++sessao;
      let trilha: MediaStream | undefined;
      let contexto: AudioContext | undefined;
      const fechar = () => {
        trilha?.getTracks().forEach((t) => t.stop());
        void contexto?.close().catch(() => {});
      };
      try {
        trilha = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
        contexto = new AudioContext({ sampleRate: TAXA });
        const endereco = URL.createObjectURL(new Blob([CAPTURA], { type: 'text/javascript' }));
        await contexto.audioWorklet.addModule(endereco).finally(() => URL.revokeObjectURL(endereco));
        await contexto.resume();
        if (minha !== sessao) return fechar();
        const detector = new Detector();
        const captura = new AudioWorkletNode(contexto, 'captura');
        captura.port.onmessage = ({ data }: MessageEvent<Float32Array>) => {
          if (minha !== sessao) return;
          const fala = detector.processar(data);
          setFalando(detector.falando);
          if (fala) mandar(fala);
          else if (Date.now() - ultimaFala > descansoMs) desligar('Parei de ouvir para poupar bateria');
        };
        contexto.createMediaStreamSource(trilha).connect(captura).connect(contexto.destination);
        // Outro app ou uma ligação pode tomar o microfone.
        trilha.getTracks().forEach((t) => (t.onended = () => minha === sessao && desligar('O microfone foi desligado. Abra o Mãos livres de novo.')));
        soltar = fechar;
        setOuvindo(true);
      } catch (e) {
        fechar();
        if (minha !== sessao) return;
        const nome = (e as Error).name;
        if (nome === 'NotAllowedError') desligar(ERROS['not-allowed']);
        else if (nome === 'NotFoundError') desligar(ERROS['audio-capture']);
        else {
          parar.current();
          retorno.current.aoFaltarIA();
        }
      }
    }

    const visibilidade = () => {
      if (!vivo) return;
      if (document.visibilityState !== 'visible') return desligar();
      ultimaFala = Date.now();
      void ligar();
    };
    document.addEventListener('visibilitychange', visibilidade);
    void ligar();
    return () => {
      vivo = false;
      document.removeEventListener('visibilitychange', visibilidade);
      desligar();
    };
  }, [ligada, descansoMs]);

  return { ouvindo, falando, entendendo: pendentes > 0, erro, parar: () => parar.current() };
}
