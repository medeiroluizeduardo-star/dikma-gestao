// Chamada do turno (Escala do dia do líder): contas/chamada.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estadoChamada, resumoChamada, podeEnviarChamada, marcaVeio } from '../public/contas/chamada.js';

test('sem lançamento e sem marca: falta marcar', () => {
  assert.deepEqual(estadoChamada({}), { marcado: false, tipo: '', cod: '' });
  assert.equal(estadoChamada({ cod: '' }).marcado, false);
});

test('marca "Veio" da pessoa ou turno confirmado contam como veio', () => {
  assert.equal(estadoChamada({ ck: 'u1|07:05' }).tipo, 'veio');
  assert.equal(estadoChamada({ grupoOk: 'u1|Ana|07:10|10/10' }).tipo, 'veio');
});

test('lançamento à mão manda, mesmo com a marca "Veio" antiga', () => {
  assert.deepEqual(estadoChamada({ cod: 'FT', ck: 'u1|07:05' }), { marcado: true, tipo: 'faltou', cod: 'FT' });
  assert.equal(estadoChamada({ cod: 'ATR' }).tipo, 'atrasou');
  assert.equal(estadoChamada({ cod: 'AT' }).tipo, 'atestado');
  assert.equal(estadoChamada({ cod: 'HE' }).tipo, 'he');
  assert.equal(estadoChamada({ cod: 'P' }).tipo, 'veio');
  assert.equal(estadoChamada({ cod: 'TR' }).tipo, 'outro');
});

test('resumo e envio: só libera com todos marcados', () => {
  const r = resumoChamada([estadoChamada({ cod: 'FT' }), estadoChamada({}), estadoChamada({ ck: 'x' })]);
  assert.deepEqual(r, { total: 3, marcados: 2, faltam: 1 });
  assert.equal(podeEnviarChamada(r), false);
  assert.equal(podeEnviarChamada(resumoChamada([estadoChamada({ ck: 'x' })])), true);
  assert.equal(podeEnviarChamada(resumoChamada([])), false);
});

test('marca "Veio" guarda quem e a hora', () => {
  assert.equal(marcaVeio('u1', '07:05:33'), 'u1|07:05');
});
