import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dentroDaPausa, aparelhoParado, horaValida } from '../public/contas/pausa.js';

const cfg = { on: true, ini: '22:00', fim: '05:00', aparelho: 'ap1' };
test('pausa da noite passa da meia-noite', () => {
  assert.equal(dentroDaPausa(cfg, '21:59'), false);
  assert.equal(dentroDaPausa(cfg, '22:00'), true);
  assert.equal(dentroDaPausa(cfg, '02:30'), true);
  assert.equal(dentroDaPausa(cfg, '04:59'), true);
  assert.equal(dentroDaPausa(cfg, '05:00'), false);
  assert.equal(dentroDaPausa(cfg, '12:00'), false);
});
test('faixa no mesmo dia, desligada ou inválida', () => {
  assert.equal(dentroDaPausa({ on: true, ini: '12:00', fim: '13:00' }, '12:30'), true);
  assert.equal(dentroDaPausa({ on: true, ini: '12:00', fim: '13:00' }, '13:00'), false);
  assert.equal(dentroDaPausa({ ...cfg, on: false }, '23:00'), false);
  assert.equal(dentroDaPausa({ on: true, ini: '22:00', fim: '22:00' }, '22:00'), false);
  assert.equal(dentroDaPausa({ on: true, ini: '25:00', fim: '05:00' }, '23:00'), false);
  assert.equal(dentroDaPausa(null, '23:00'), false);
  assert.equal(horaValida('7:00'), false);
});
test('o aparelho liberado não para', () => {
  assert.equal(aparelhoParado(cfg, '23:00', 'ap1'), false);
  assert.equal(aparelhoParado(cfg, '23:00', 'ap2'), true);
  assert.equal(aparelhoParado({ ...cfg, aparelho: '' }, '23:00', ''), true);
});
