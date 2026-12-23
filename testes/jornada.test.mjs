import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jornadaAdm, fimAdm, horasEqDia, textoHorasEq } from '../public/contas/jornada.js';
import { gradeEquip } from '../public/contas/medicao-contrato.js';
import { criarCalc } from '../public/contas/eqcalc.js';

test('jornada nova do ADM vale só a partir de 16/12/2026', () => {
  assert.equal(jornadaAdm('2026-12-15'), null);
  assert.equal(fimAdm('2026-12-15'), null); // antes: vale a configuração
  assert.equal(fimAdm('2026-12-17'), '16:30'); // quinta
  assert.equal(fimAdm('2026-12-18'), '16:00'); // sexta
  assert.equal(horasEqDia('2026-11-20'), 9); // sexta antiga: 9 h, como era
  assert.equal(horasEqDia('2026-12-15'), 9);
  assert.equal(horasEqDia('2026-12-16'), 8.5);
  assert.equal(horasEqDia('2026-12-18'), 8);
  assert.match(textoHorasEq(), /até 15\/12\/2026; desde 16\/12\/2026, 8,5 h de seg a qui e 8 h na sexta/);
});

test('janela do equipamento ADM: 17h antes, 16h30 depois de 16/12', () => {
  const cfg = { turno: { x4Ini: '07:00', x4Fim: '19:00', x4Int: 1, admIni: '07:00', admFim: '17:00', admFimSex: '16:00', almIni: '11:00', almFim: '12:00' }, turmas: {}, feriados: [], causas: [], situacoes: [] };
  const cad = { operadores: [{ nome: 'OP', escala: 'ADM' }], frota: [{ id: 'E1', tipo: 'MINI PÁ' }] };
  const c = criarCalc(cfg, cad, () => null);
  assert.equal(c.janela({ data: '2026-12-15', op: 'OP' }), 9);
  assert.equal(c.janela({ data: '2026-12-11', op: 'OP' }), 8); // sexta antiga
  assert.equal(c.janela({ data: '2026-12-17', op: 'OP' }), 8.5);
  assert.equal(c.janela({ data: '2026-12-18', op: 'OP' }), 8);
  assert.equal(c.janela({ data: '2026-12-17', op: 'OP', fim: '18:00' }), 10); // horário digitado continua valendo
});

test('Medição: vaga do equipamento com 9 h até 15/12 e pela jornada depois', () => {
  const cfgConj = { fun: { motMP: { adm: 1 } } };
  const dias = ['2026-12-15', '2026-12-17', '2026-12-18'];
  const lanc = dias.map(d => ({ eq: 'E1', data: d, jan: 9, status: 'EM OPERAÇÃO' }));
  const r = gradeEquip({ k: 'patio', ym: '2026-12', cfgConj, frota: [{ id: 'E1', tipo: 'MÉDIA PRESSÃO' }], lanc, dias, util: () => true });
  const v = r.lista[0];
  assert.ok(v, 'tem a vaga do contrato');
  assert.deepEqual(dias.map(d => v.prev[d]), [9, 8.5, 8]);
  assert.deepEqual(dias.map(d => v.real[d]), [9, 8.5, 8]);
});
