export const TAXA = 16_000;
/** 32 ms de áudio. */
export const BLOCO = 512;

const blocos = (ms: number) => Math.round((ms / 1000) * TAXA / BLOCO);
const ANTES = blocos(400);
const PAUSA = blocos(800);
const FALA_MINIMA = blocos(190);
const FALA_MAXIMA = blocos(15_000);
const VOLUME_MINIMO = 0.01;

const volume = (b: Float32Array) => Math.sqrt(b.reduce((s, v) => s + v * v, 0) / b.length);

/** Recorta cada fala do som contínuo, comparando com o barulho do ambiente, que ele vai aprendendo. */
export class Detector {
  private ruido = 0.004;
  private antes: Float32Array[] = [];
  private fala: Float32Array[] | null = null;
  private altos = 0;
  private quietos = 0;
  private menor = Infinity;

  get falando() {
    return this.fala !== null;
  }

  /** Devolve a fala inteira quando ela termina. */
  processar(bloco: Float32Array): Float32Array[] | null {
    const v = volume(bloco);
    const alto = v > Math.max(VOLUME_MINIMO, this.ruido * 3);
    if (!this.fala) {
      this.antes.push(bloco);
      if (this.antes.length > ANTES) this.antes.shift();
      this.altos = alto ? this.altos + 1 : 0;
      if (!alto) this.ruido = this.ruido * 0.95 + v * 0.05;
      if (this.altos >= 3) {
        this.fala = this.antes;
        this.antes = [];
        this.quietos = 0;
        this.menor = v;
      }
      return null;
    }
    this.fala.push(bloco);
    this.menor = Math.min(this.menor, v);
    if (alto) this.altos++;
    this.quietos = alto ? 0 : this.quietos + 1;
    const longa = this.fala.length >= FALA_MAXIMA;
    if (this.quietos < PAUSA && !longa) return null;
    const pronta = this.altos >= FALA_MINIMA ? this.fala : null;
    // Som que nunca baixa é barulho novo (exaustor, chuva): passa a contar como ambiente.
    if (longa) this.ruido = Math.max(this.ruido, this.menor);
    this.fala = null;
    this.altos = 0;
    return pronta;
  }
}

export function paraWav(partes: Float32Array[]): ArrayBuffer {
  const total = partes.reduce((n, p) => n + p.length, 0);
  const saida = new DataView(new ArrayBuffer(44 + total * 2));
  const escrever = (em: number, t: string) => [...t].forEach((l, i) => saida.setUint8(em + i, l.charCodeAt(0)));
  escrever(0, 'RIFF');
  saida.setUint32(4, 36 + total * 2, true);
  escrever(8, 'WAVEfmt ');
  saida.setUint32(16, 16, true);
  saida.setUint16(20, 1, true);
  saida.setUint16(22, 1, true);
  saida.setUint32(24, TAXA, true);
  saida.setUint32(28, TAXA * 2, true);
  saida.setUint16(32, 2, true);
  saida.setUint16(34, 16, true);
  escrever(36, 'data');
  saida.setUint32(40, total * 2, true);
  let em = 44;
  for (const p of partes) for (const v of p) {
    saida.setInt16(em, Math.max(-1, Math.min(1, v)) * 0x7fff, true);
    em += 2;
  }
  return saida.buffer as ArrayBuffer;
}
