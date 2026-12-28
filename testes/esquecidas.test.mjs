// Atividade esquecida: o mesmo local "não feito" ou sem apontar nas últimas 3 vezes em que estava programado.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { esquecidas } from '../public/contas/hoje.js';

const sem = (area, ini, linhas) => ({ area, ini, ids: Object.keys(linhas), s: linhas });

test('3 vezes seguidas não feito ou sem apontar (mesmo virando a semana) entra na lista', () => {
  const semanas = {
    a: sem('RECEBIMENTO', '2026-12-14', { L1: '____N_N', L2: 'RRRRRRR', L3: '__N____' }),
    b: sem('RECEBIMENTO', '2026-12-21', { L1: 'P______', L2: 'NNN____', L3: 'R______' })
  };
  const r = esquecidas(semanas, { hoje: '2026-12-23' });
  assert.deepEqual(r.map(x => x.pid), ['L1']);
  assert.deepEqual(r[0].dts, ['2026-12-18', '2026-12-20', '2026-12-21']);
});
test('hoje não conta, dispensada e feriado não contam, e filtra por área', () => {
  const semanas = { a: sem('PREPARAÇÃO', '2026-12-21', { L1: 'NNNN___', L2: 'NDNFN__' }) };
  assert.deepEqual(esquecidas(semanas, { hoje: '2026-12-26' }).map(x => x.pid), ['L1', 'L2']);
  assert.deepEqual(esquecidas(semanas, { hoje: '2026-12-24' }).map(x => x.pid), ['L1']);
  assert.deepEqual(esquecidas(semanas, { hoje: '2026-12-23' }), []);
  assert.deepEqual(esquecidas(semanas, { hoje: '2026-12-26', areas: ['RECEBIMENTO'] }), []);
});
