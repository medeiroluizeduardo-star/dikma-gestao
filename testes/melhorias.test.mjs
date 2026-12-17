// Melhorias (Apontar › Melhorias): contas sem tela de public/contas/melhorias.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../public/contas/melhorias.js';
import * as FA from '../public/contas/fotos-arquivo.js';

test('chave, "atividade" das fotos e dia da semana', () => {
  const key = M.chaveNovaML(3, 1700000000000, 0.5);
  assert.match(key, /^M\|3\|[0-9a-z]{11}$/);
  assert.equal(M.pidFotoML(key), 'ML-' + key.split('|')[2]);
  assert.equal(M.ehPidML('ML-abc'), true); assert.equal(M.ehPidML('QZ-abc'), false);
  assert.equal(M.segundaDe('2026-12-03'), '2026-11-30'); assert.equal(M.segundaDe('2026-11-30'), '2026-11-30'); assert.equal(M.segundaDe('2026-12-06'), '2026-11-30');
  assert.equal(M.diaK('2026-11-30'), 0); assert.equal(M.diaK('2026-12-06'), 6);
  assert.equal(M.fotosML({ f: 2 }), 2); assert.equal(M.fotosML(null), 0);
});
test('validação: o que foi feito e local obrigatórios; espaços limpos; rota e observação opcionais', () => {
  assert.match(M.validarML({ t: 'ab', l: 'Torre' }).erro, /o que foi feito/i);
  assert.match(M.validarML({ t: 'Pintura', l: '' }).erro, /local/i);
  assert.match(M.validarML({ t: 'x'.repeat(M.ML_TXT_MAX + 1), l: 'Torre' }).erro, /muito grande/);
  assert.deepEqual(M.validarML({ t: '  Pintura   do  piso ', l: ' Torre 3 ', r: '', o: '' }), { v: { t: 'Pintura do piso', l: 'Torre 3' }, erro: '' });
  assert.deepEqual(M.validarML({ t: 'Pintura', l: 'Torre', r: 'Rota 2', o: 'pedido da inspeção' }).v, { t: 'Pintura', l: 'Torre', r: 'Rota 2', o: 'pedido da inspeção' });
});
test('"Quem fez" (Reconhecimento): ids sem repetir, opcional e com limite', () => {
  assert.deepEqual(M.validarML({ t: 'Pintura', l: 'Torre', q: ['C1', ' C2 ', 'C1', ''] }).v.q, ['C1', 'C2']);
  assert.equal('q' in M.validarML({ t: 'Pintura', l: 'Torre', q: [] }).v, false);
  assert.match(M.validarML({ t: 'Pintura', l: 'Torre', q: Array.from({ length: M.ML_QUEM_MAX + 1 }, (_, i) => 'C' + i) }).erro, /até/);
});
const sem = (area, ini, ml) => ({ id: `${area}|${ini}`, area, ini, ml });
test('melhorias do dia e do período (mais nova primeiro, filtro por área e datas)', () => {
  const w1 = sem('RECEBIMENTO', '2026-11-23', { 'M|0|b': { t: 'B', l: 'L' }, 'M|0|a': { t: 'A', l: 'L' }, 'M|4|c': { t: 'C', l: 'L' } });
  const w2 = sem('PREPARAÇÃO', '2026-11-30', { 'M|1|d': { t: 'D', l: 'L' } });
  assert.deepEqual(M.melhoriasDoDia(w1, 0).map(x => x.v.t), ['A', 'B']);
  assert.deepEqual(M.melhoriasDoPeriodo([w1, w2], '2026-11-01', '2026-12-31').map(x => x.v.t), ['D', 'C', 'B', 'A']);
  assert.deepEqual(M.melhoriasDoPeriodo({ a: w1, b: w2 }, '2026-11-25', '2026-12-31', ['RECEBIMENTO']).map(x => [x.v.t, x.dt, x.k]), [['C', '2026-11-27', 4]]);
});
test('registros do relatório: uma melhoria por registro, texto atual da semana, fotos do antes antes das do depois', () => {
  const w = sem('RECEBIMENTO', '2026-11-23', { 'M|2|x1': { t: 'Pintura corrigida', l: 'Escada', o: 'obs' } });
  const foto = (id, ref, fase, h, extra = {}) => ({ id, refs: [ref], area: 'RECEBIMENTO', dia: '2026-11-25', fase, at: new Date(`2026-11-25T${h}:00:00`), porNome: 'Líder A', ativ: 'Melhoria: Pintura', local: 'Escada', ...extra });
  const fotos = [foto('d', `${w.id}|ML-x1|2`, 'depois', '15'), foto('a', `${w.id}|ML-x1|2`, 'antes', '09'),
    foto('q', `${w.id}|QZ-1|2`, '', '10'), foto('o', 'PREPARAÇÃO|2026-11-23|ML-y|2', 'antes', '10', { area: 'PREPARAÇÃO', ativ: 'Melhoria: Outra', local: 'Pátio' })];
  const regs = M.registrosMelhorias(fotos, [w], { de: '2026-11-23', ate: '2026-11-29', areas: ['RECEBIMENTO'], ordemFotos: FA.ordemFotos });
  assert.equal(regs.length, 1);
  assert.equal(regs[0].titulo, 'Pintura corrigida'); assert.equal(regs[0].local, 'Escada'); assert.equal(regs[0].obs, 'obs');
  assert.deepEqual(regs[0].fotos.map(f => f.id), ['a', 'd']);
  assert.deepEqual(regs[0].colabs, ['Líder A']);
  assert.equal(regs[0].feitas[0].ativ, 'Pintura corrigida');
  // sem a semana: o texto gravado na foto
  const r2 = M.registrosMelhorias(fotos, {}, {});
  assert.equal(r2.length, 2); assert.ok(r2.some(g => g.titulo === 'Melhoria: Outra'));
  // os registros entram no modelo do relatório de limpeza (seção por área)
  assert.deepEqual(FA.rotasDosRegistros(regs).map(r => [r.area, r.grupos.length, r.fotos]), [['RECEBIMENTO', 1, 2]]);
});
test('fotos das melhorias têm o tipo próprio e não entram no relatório das atividades', () => {
  const ml = { id: 'm', refs: ['RECEBIMENTO|2026-11-23|ML-x1|2'] };
  assert.equal(FA.ehML(ml), true); assert.equal(FA.tipoFoto(ml), 'ml');
  assert.deepEqual(FA.doTipo([ml], 'ativ'), []); assert.equal(FA.TIPOS_REL.ml, 'Melhorias');
});
test('períodos do relatório', () => {
  const p = Object.fromEntries(M.periodosML('2026-12-01').map(x => [x.id, [x.de, x.ate]]));
  assert.deepEqual(p, { sem: ['2026-11-30', '2026-12-06'], ant: ['2026-11-23', '2026-11-29'], mes: ['2026-12-01', '2026-12-31'], mesant: ['2026-11-01', '2026-11-30'] });
  assert.deepEqual(M.periodosML('2026-01-10').find(x => x.id === 'mesant'), { id: 'mesant', nome: 'Mês passado', de: '2025-12-01', ate: '2025-12-31' });
});
