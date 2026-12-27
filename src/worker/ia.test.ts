import { expect, it, vi } from 'vitest';
import { entender, lerItens } from './ia';

it('lê a resposta da IA e recusa o que vem fora do formato', () => {
  expect(lerItens('```json\n{"itens":[{"nome":" Arroz ","quantidade":2}]}\n```')).toEqual([{ nome: 'Arroz', quantidade: '2' }]);
  expect(lerItens({ itens: [{ nome: 'Sal' }, { nome: '' }, null] })).toEqual([{ nome: 'Sal', quantidade: '' }]);
  expect(lerItens('{"itens":[]}')).toEqual([]);
  expect(lerItens('Não entendi')).toBeNull();
  expect(lerItens(undefined)).toBeNull();
});

it('usa a reserva quando o primeiro modelo trava e desiste no limite', async () => {
  vi.useFakeTimers();
  const pedidos: string[] = [];
  const ia = (reserva: () => Promise<unknown>) => ({
    run: (modelo: string) => {
      pedidos.push(modelo);
      return modelo.includes('gemma') ? new Promise(() => {}) : reserva();
    },
  }) as unknown as Ai;
  const boa = entender(ia(async () => ({ response: '{"itens":[{"nome":"Sal"}]}' })), 'sal');
  await vi.advanceTimersByTimeAsync(2000);
  expect(await boa).toEqual([{ nome: 'Sal', quantidade: '' }]);
  await vi.advanceTimersByTimeAsync(5000);
  expect(pedidos).toHaveLength(2);

  const travada = entender(ia(() => new Promise(() => {})), 'sal').catch((e: Error) => e.message);
  await vi.advanceTimersByTimeAsync(9000);
  expect(await travada).toBe('A IA demorou demais');
  vi.useRealTimers();
});
