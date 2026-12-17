// Uso das abas (contas/uso-abas.js): fila do aparelho, relatório e pessoas sem acesso.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contarAbertura, filaVazia, linhasUso, semAcesso } from '../public/contas/uso-abas.js';

test('contarAbertura: soma aberturas e conta a pessoa só na primeira vez do mês', () => {
  const vistas = new Set();
  let f = contarAbertura(null, { aba: 'apontar', uid: 'u1', mes: '2026-12', vistas });
  f = contarAbertura(f, { aba: 'apontar', uid: 'u1', mes: '2026-12', vistas });
  f = contarAbertura(f, { aba: 'apontar', uid: 'u2', mes: '2026-12', vistas });
  assert.deepEqual(f, { mes: '2026-12', a: { apontar: 3 }, p: { apontar: 2 } });
  const g = contarAbertura(f, { aba: 'prog', uid: 'u1', mes: '2027-01', vistas });
  assert.deepEqual(g, { mes: '2027-01', a: { prog: 1 }, p: { prog: 1 } }, 'mês novo começa outra fila');
  assert.equal(contarAbertura(f, { aba: 'x.y', uid: 'u1', mes: '2026-12', vistas }), f, 'id estranho é ignorado');
  assert.equal(contarAbertura(f, { aba: 'prog', uid: '', mes: '2026-12', vistas }), f, 'sem login não conta');
  assert.ok(filaVazia(null) && filaVazia({ a: {} }) && !filaVazia(f));
});

test('linhasUso: lista todas as abas, marca as sem uso e ordena pelas mais abertas', () => {
  const abas = [{ id: 'apontar', nome: 'Apontar', mod: 'operacao' }, { id: 'prog', nome: 'Programação', mod: 'gestao' }, { id: 'gagenda', nome: 'Minha agenda', mod: 'gestao' }];
  const l = linhasUso(abas, { a: { prog: 5, apontar: 9 }, p: { prog: 2, apontar: 4 } }, { a: { prog: 20 } });
  assert.deepEqual(l.map(x => x.id), ['prog', 'apontar', 'gagenda']);
  assert.deepEqual(l.find(x => x.id === 'gagenda'), { id: 'gagenda', nome: 'Minha agenda', mod: 'gestao', aberturas: 0, pessoas: 0, antes: 0, pessoasAntes: 0, semUso: true });
  assert.equal(linhasUso(abas, null, null).every(x => x.semUso), true);
});

test('semAcesso: contas ativas sem entrar há mais de 30 dias (bloqueadas ficam de fora)', () => {
  const agora = Date.parse('2026-12-02T12:00:00Z');
  const us = [
    { uid: 'a', nome: 'Ana', ultimoAcesso: new Date('2026-11-30') },
    { uid: 'b', nome: 'Bia', ultimoAcesso: { toMillis: () => Date.parse('2026-10-01') } },
    { uid: 'c', nome: 'Caio' },
    { uid: 'd', nome: 'Davi', papel: 'bloqueado' }
  ];
  assert.deepEqual(semAcesso(us, agora).map(u => u.uid), ['c', 'b']);
});
