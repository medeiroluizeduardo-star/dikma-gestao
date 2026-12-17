// Atividade fora da programação: detalhes (motivo, quem pediu, horário, urgente, o que fazer) e o resumo em texto.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montarDetalhesFP, textoFP, partesFP, temDetalhesFP, nomeMotivoFP } from '../public/contas/fora-prog.js';

test('pede atividade e motivo', () => {
  assert.match(montarDetalhesFP({ n: 0, mot: 'cliente' }).erro, /atividade/);
  assert.match(montarDetalhesFP({ n: 2 }).erro, /motivo/);
  assert.match(montarDetalhesFP({ n: 1, mot: 'xyz' }).erro, /motivo/);
});
test('outro motivo exige o texto; horário inválido é recusado', () => {
  assert.match(montarDetalhesFP({ n: 1, mot: 'outro', obs: ' ok ' }).erro, /Explique/);
  assert.ok(montarDetalhesFP({ n: 1, mot: 'outro', obs: 'Limpar a canaleta' }).info);
  assert.match(montarDetalhesFP({ n: 1, mot: 'cliente', hr: '25:00' }).erro, /Horário/);
});
test('grava só o que foi preenchido, com espaços limpos', () => {
  const { info } = montarDetalhesFP({ n: 3, mot: 'cliente', sol: '  Carlos   (Arcelor) ', hr: '14:30', urg: true, obs: 'Limpar\n a correia' });
  assert.deepEqual(info, { mot: 'cliente', sol: 'Carlos (Arcelor)', hr: '14:30', urg: true, obs: 'Limpar a correia' });
  assert.deepEqual(montarDetalhesFP({ n: 1, mot: 'adiantar', sol: '', hr: '', obs: '' }).info, { mot: 'adiantar' });
});
test('editar detalhes não pede atividade', () => {
  assert.ok(montarDetalhesFP({ n: null, mot: 'emergencia' }, false).info);
});
test('resumo em texto e registros antigos', () => {
  assert.equal(textoFP({ mot: 'cliente', sol: 'Carlos', hr: '14:30', urg: true, obs: 'Limpar' }), 'Pedido do cliente · pedido por Carlos · às 14:30 · urgente · Limpar');
  assert.equal(textoFP({ mot: 'lideranca', obs: 'x' }, { comObs: false }), 'Pedido da liderança');
  assert.equal(textoFP({ por: 'u', nome: 'X', em: '2026-12-01' }), '');
  assert.equal(textoFP(1), '');
  assert.equal(partesFP(null).motivo, '');
  assert.equal(temDetalhesFP({ por: 'u' }), false);
  assert.equal(temDetalhesFP({ mot: 'retrabalho' }), true);
  assert.equal(nomeMotivoFP('emergencia'), 'Emergência / ocorrência');
});
