import type { Urgencia } from '../shared/tipos';

export const NOME_URGENCIA: Record<Urgencia, string> = { urgente: 'Urgente', normal: 'Normal', sem_pressa: 'Sem pressa' };

export function reais(centavos: number): string {
  return (centavos / 100).toLocaleString('pt-BR', {
    style: 'currency', currency: 'BRL', minimumFractionDigits: centavos % 100 ? 2 : 0,
  });
}

export const paraCampo = (centavos: number | null) =>
  centavos === null ? '' : (centavos / 100).toFixed(2).replace('.', ',').replace(/,00$/, '');

const diaMes = (d: Date) =>
  `${d.getDate()} ${d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')}`;

export const dataCurta = (ms: number) => diaMes(new Date(ms));
export const ate = (iso: string) => `até ${diaMes(new Date(`${iso}T12:00:00`))}`;
export const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
/** Hoje no fuso do aparelho, AAAA-MM-DD. */
export const hojeIso = () => new Date().toLocaleDateString('sv-SE');
export const diaDe = (iso: string) => diaMes(new Date(`${iso}T12:00:00`));
export const nomeDoMes = (anoMes: string) => new Date(`${anoMes}-15T12:00:00`).toLocaleDateString('pt-BR', { month: 'long' });
