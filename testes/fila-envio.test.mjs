// Fila de envios (contas/fila-envio.js): resumo por aba, falhas, motivo e fila guardada no aparelho.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resumoFila, juntarFalha, motivoFalha, haQuanto, lerGuardada, MAX_FALHAS } from '../public/contas/fila-envio.js';

test('resumoFila agrupa por aba, da mais antiga para a mais nova', () => {
  const r = resumoFila([{ t: 300, aba: 'apontar' }, { t: 100, aba: 'elanc', antigo: true }, { t: 200, aba: 'apontar' }, { t: 50, aba: '' }]);
  assert.deepEqual(r, [
    { aba: '', n: 1, desde: 50, antigo: false },
    { aba: 'elanc', n: 1, desde: 100, antigo: true },
    { aba: 'apontar', n: 2, desde: 200, antigo: false }
  ]);
  assert.deepEqual(resumoFila(null), []);
});

test('juntarFalha põe a nova no começo e guarda no máximo MAX_FALHAS', () => {
  let l = [];
  for (let i = 0; i < MAX_FALHAS + 3; i++) l = juntarFalha(l, { t: i });
  assert.equal(l.length, MAX_FALHAS);
  assert.equal(l[0].t, MAX_FALHAS + 2);
  const orig = [{ t: 1 }]; juntarFalha(orig, { t: 2 }); assert.equal(orig.length, 1);
});

test('motivoFalha explica os erros comuns em português', () => {
  assert.equal(motivoFalha({ code: 'permission-denied' }), 'Sem permissão para essa alteração');
  assert.match(motivoFalha({ code: 'firestore/resource-exhausted' }), /Limite diário/);
  assert.match(motivoFalha({ code: 'aborted' }), /mesmo tempo/);
  assert.match(motivoFalha({ message: 'x' }), /^Erro ao gravar: x$/);
  assert.equal(motivoFalha(null), 'Erro ao gravar');
});

test('haQuanto', () => {
  const a = 10 * 864e5;
  assert.equal(haQuanto(a - 30e3, a), 'agora');
  assert.equal(haQuanto(a - 5 * 60e3, a), 'há 5 min');
  assert.equal(haQuanto(a - 2 * 3600e3, a), 'há 2 h');
  assert.equal(haQuanto(a - 864e5, a), 'há 1 dia');
  assert.equal(haQuanto(a - 3 * 864e5, a), 'há 3 dias');
  assert.equal(haQuanto(a + 5000, a), 'agora');
});

test('lerGuardada aceita só itens válidos', () => {
  assert.deepEqual(lerGuardada('[{"t":5,"aba":"apontar"},{"x":1},null,{"t":"7"}]'), [{ t: 5, aba: 'apontar' }, { t: 7, aba: '' }]);
  assert.deepEqual(lerGuardada('lixo'), []);
  assert.deepEqual(lerGuardada('{"t":1}'), []);
  assert.deepEqual(lerGuardada(null), []);
});
