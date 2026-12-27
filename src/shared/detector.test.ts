import { expect, it } from 'vitest';
import { BLOCO, Detector, paraWav, TAXA } from './detector';

const som = (ms: number, forca: number) =>
  Array.from({ length: Math.round((ms / 1000) * TAXA / BLOCO) }, () => Float32Array.from({ length: BLOCO }, (_, i) => Math.sin(i / 4) * forca * 1.414));
const ouvir = (d: Detector, ...trechos: Float32Array[][]) => trechos.flat().map((b) => d.processar(b)).filter((f) => f !== null);

it('recorta duas falas separadas por uma pausa', () => {
  expect(ouvir(new Detector(), som(1000, 0.002), som(700, 0.1), som(1000, 0.002), som(900, 0.1), som(1000, 0.002))).toHaveLength(2);
});
it('não corta a fala numa pausa curta e guarda o começo', () => {
  const falas = ouvir(new Detector(), som(1000, 0.002), som(500, 0.1), som(400, 0.002), som(500, 0.1), som(1000, 0.002));
  expect(falas).toHaveLength(1);
  expect(falas[0]!.length * BLOCO / TAXA).toBeGreaterThan(2.3);
});
it('ignora silêncio e estalos', () => {
  expect(ouvir(new Detector(), som(3000, 0.002), som(110, 0.2), som(2000, 0.002))).toHaveLength(0);
});
it('acostuma com um barulho constante e ainda ouve a fala por cima', () => {
  const d = new Detector();
  ouvir(d, som(20_000, 0.03));
  expect(ouvir(d, som(10_000, 0.03))).toHaveLength(0);
  expect(ouvir(d, som(800, 0.3), som(1200, 0.03))).toHaveLength(1);
});
it('gera um WAV de 16 kHz', () => {
  const v = new DataView(paraWav([new Float32Array([0, 1, -1])]));
  expect([v.byteLength, v.getUint32(24, true), v.getInt16(46, true), v.getInt16(48, true)]).toEqual([50, 16000, 32767, -32767]);
});
