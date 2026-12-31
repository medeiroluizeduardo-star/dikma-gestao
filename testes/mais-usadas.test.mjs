// Menu mais curto (31/12/2026): conta das telas mais usadas em cada aparelho (public/nucleo/mais-usadas.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { somar, ordem, principais, MINIMO } from '../public/nucleo/mais-usadas.js';

test('soma as aberturas por módulo e, ao virar o mês, o antigo vale a metade', () => {
  let s = { mes: '2026-12', c: {}, dia: '', snap: {} };
  for (let i = 0; i < 5; i++) s = somar(s, 'rh', 'afreq', '2026-12-30');
  s = somar(s, 'rh', 'rferias', '2026-12-30');
  assert.deepEqual(s.c.rh, { afreq: 5, rferias: 1 });
  s = somar(s, 'rh', 'aponto', '2027-01-02');
  assert.equal(s.mes, '2027-01');
  assert.deepEqual(s.c.rh, { afreq: 2, aponto: 1 }, 'metade arredondada para baixo; abaixo de 1 some');
});

test('ordem só vale com aberturas que bastem, da mais usada para a menos', () => {
  assert.deepEqual(ordem({ a: 3, b: 2 }), [], `menos de ${MINIMO} aberturas: ordem padrão`);
  assert.deepEqual(ordem({ a: 3, b: 9, c: 3 }, 10), ['b', 'a', 'c']);
});

test('principais: as mais usadas (ou as padrão), na ordem do menu, completando com as padrão', () => {
  const menu = ['meuturno', 'apontar', 'pend', 'oms', 'quedazero', 'esdia', 'opmes', 'elanc'];
  assert.deepEqual(principais(menu, [], ['apontar', 'pend', 'esdia', 'elanc'], 4), ['apontar', 'pend', 'esdia', 'elanc']);
  assert.deepEqual(principais(menu, ['oms', 'esdia'], ['apontar', 'pend'], 4), ['apontar', 'pend', 'oms', 'esdia'], 'mantém a ordem do menu');
  assert.deepEqual(principais(menu, ['xx', 'quedazero'], ['apontar'], 2), ['apontar', 'quedazero'], 'aba que a pessoa não vê fica de fora');
});
