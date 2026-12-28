// Revisão por horas de uso dos equipamentos (contas/eqcalc.js › horasDeUso e estadoRevisao).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { horasDeUso, estadoRevisao } from '../public/contas/eqcalc.js';

// Calc de mentira: janela = 8 h e a parada dura o que diz p.h
const C = { janela: () => 8, duracao: p => p.h };
test('soma as horas desde a revisão, tira as paradas do mesmo dia e operador e ignora fora de operação', () => {
  const lanc = [
    { eq: 'CB-01', data: '2026-12-01', op: 'A', status: 'EM OPERAÇÃO' },
    { eq: 'CB-01', data: '2026-12-10', op: 'A', status: 'EM OPERAÇÃO' },
    { eq: 'CB-01', data: '2026-12-11', op: 'B', status: 'EM MANUTENÇÃO' },
    { eq: 'CB-01', data: '2026-12-12', op: 'B', status: 'EM OPERAÇÃO' },
    { eq: 'CB-02', data: '2026-12-12', op: 'C', status: 'EM OPERAÇÃO' }
  ];
  const par = [{ eq: 'CB-01', data: '2026-12-10', op: 'A', h: 2.5 }, { eq: 'CB-01', data: '2026-12-12', op: 'B', h: 1, subst: true }];
  assert.equal(horasDeUso(C, lanc, par, 'CB-01', '2026-12-05'), 13.5);
  assert.equal(horasDeUso(C, lanc, par, 'CB-01', ''), 21.5);
});
test('estado: ok, atenção a partir de 90% e crítico quando passa; sem intervalo não acompanha', () => {
  assert.equal(estadoRevisao({ cada: 250 }, 100).tom, 'ok');
  assert.equal(estadoRevisao({ cada: 250 }, 230).tom, 'atencao');
  assert.deepEqual(estadoRevisao({ cada: 250 }, 260), { feitas: 260, cada: 250, falta: -10, pct: 104, tom: 'critico' });
  assert.equal(estadoRevisao({}, 10), null);
});
