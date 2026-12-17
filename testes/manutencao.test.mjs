// Modo atualização (public/contas/manutencao.js): quem ligou vê tudo; os demais, só a Escala do dia e a Frequência.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { restrito, isento, ativa, modsLiberados, abaLiberada, mensagem, MSG_PADRAO } from '../public/contas/manutencao.js';

test('desligado ou sem documento: ninguém fica restrito', () => {
  assert.equal(restrito(null, { uid: 'a' }), false);
  assert.equal(restrito({ on: false, por: 'x' }, { uid: 'a' }), false);
  assert.equal(ativa(undefined), false);
});
test('ligado: só quem ligou fica livre', () => {
  const m = { on: true, por: 'edu' };
  assert.equal(restrito(m, { uid: 'edu' }), false);
  assert.equal(isento(m, { uid: 'edu' }), true);
  assert.equal(restrito(m, { uid: 'lider1' }), true);
  assert.equal(restrito({ on: true }, { uid: 'edu' }), true, 'sem "por", ninguém é isento');
});
test('módulos e abas liberados', () => {
  assert.deepEqual(modsLiberados(['operacao', 'gestao', 'seguranca', 'rh', 'indicadores', 'administracao']), ['operacao', 'rh']);
  assert.deepEqual(modsLiberados(['gestao']), []);
  assert.equal(abaLiberada('operacao', 'esdia'), true);
  assert.equal(abaLiberada('operacao', 'apontar'), false);
  assert.equal(abaLiberada('rh', 'afreq'), true);
  assert.equal(abaLiberada('rh', 'rcolab'), false);
  assert.equal(abaLiberada('administracao', 'cfgeral'), false);
});
test('comunicado: o texto gravado ou o padrão', () => {
  assert.equal(mensagem({ msg: '  Volta amanhã  ' }), 'Volta amanhã');
  assert.equal(mensagem({ msg: '' }), MSG_PADRAO);
  assert.equal(mensagem(null), MSG_PADRAO);
});
