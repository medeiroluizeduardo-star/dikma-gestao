// Medição › Prévia por período e alerta de faltas em apuração (18/12/2026).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fimPadrao, iniPadrao, mesesDoPeriodo, erroPeriodo, consolidarPrevia, codigoPrevia, novaVersao } from '../public/contas/medicao-previa.js';
import { alertaFaltas, idFolha } from '../public/contas/ponto-alerta.js';

// Conta de um mês no formato da Medição do contrato (dadosConj), com 2 funções e os dias dados.
function mes(dias, f = 1) {
  const o = v => Object.fromEntries(dias.map(d => [d, v]));
  return {
    dias,
    pes: { linhas: [{ id: 'execA', nome: 'Executante Adm', adm: 10, turno: 0, prev: o(10), real: o(9 * f) }, { id: 'retro', nome: 'Operador de Retro', adm: 0, turno: 0, prev: o(0), real: o(0) }],
      tot: { prev: o(10), real: o(9 * f) } },
    equ: { tot: { prev: o(18), real: o(16), gl: o(2) } },
    he: { diurnas: { tot: o(1.5) }, noturnas: { tot: o(0.5) } },
    val: { [dias[0]]: { tot: 2, ok: 1 } },
    areasDias: [{ dt: dias[0], area: 'RECEBIMENTO', st: 'pendente' }, { dt: dias[1], area: 'RECEBIMENTO', st: 'validado' }],
    difsPonto: [{ dt: dias[0], nome: 'Ana', escala: 'P', ponto: 'FT', bate: false, val: '' }, { dt: dias[1], nome: 'Bia', escala: 'P', ponto: 'FT', bate: false, val: 'Vale o ponto' }],
    eqAlerta: [{ id: 'retro', nome: 'Retro', semHoras: [dias[1]] }]
  };
}

test('prévia: datas sugeridas por tipo e meses do período', () => {
  assert.equal(fimPadrao('sem', '2026-12-01'), '2026-12-07');
  assert.equal(fimPadrao('qui', '2026-12-01'), '2026-12-15');
  assert.equal(fimPadrao('mes', '2026-02-10'), '2026-02-28');
  assert.equal(fimPadrao('per', '2026-12-03'), '2026-12-03');
  assert.equal(iniPadrao('sem', '2026-12-17'), '2026-12-14', 'segunda-feira da semana');
  assert.equal(iniPadrao('qui', '2026-12-17'), '2026-12-16');
  assert.equal(iniPadrao('qui', '2026-12-05'), '2026-12-01');
  assert.equal(iniPadrao('mes', '2026-12-17'), '2026-12-01');
  assert.deepEqual(mesesDoPeriodo('2026-11-25', '2027-01-02'), ['2026-11', '2026-12', '2027-01']);
});

test('prévia: período válido só até ontem e no máximo 62 dias', () => {
  assert.equal(erroPeriodo('2026-12-01', '2026-12-07', '2026-12-18'), '');
  assert.match(erroPeriodo('', '2026-12-07', '2026-12-18'), /Escolha/);
  assert.match(erroPeriodo('2026-12-08', '2026-12-07', '2026-12-18'), /antes da inicial/);
  assert.match(erroPeriodo('2026-12-18', '2026-12-20', '2026-12-18'), /antes de hoje/);
  assert.match(erroPeriodo('2026-09-01', '2026-12-01', '2026-12-18'), /muito longo/);
});

test('prévia: soma só os dias do período, com os números de cada dia da grade, atravessando meses', () => {
  const nov = mes(['2026-11-29', '2026-11-30']); const dez = mes(['2026-12-01', '2026-12-02', '2026-12-03'], 0.8);
  const r = consolidarPrevia('patio', [nov, dez], '2026-11-30', '2026-12-02');
  assert.deepEqual(r.dias, ['2026-11-30', '2026-12-01', '2026-12-02']);
  assert.equal(r.funcoes.length, 1, 'função sem previsto nem realizado fica de fora');
  assert.equal(r.funcoes[0].prev, 30);
  assert.equal(r.funcoes[0].real, 9 + 7.2 + 7.2);
  assert.equal(r.pes.prev, 30); assert.equal(r.pes.falta, -6.6); assert.equal(r.pes.idx, 78);
  assert.deepEqual([r.equ.prev, r.equ.real, r.equ.gl], [54, 48, 6]);
  assert.deepEqual(r.he, { d: 4.5, n: 1.5 });
  assert.equal(r.porDia.length, 3);
  // pendências do período: a área de 01/12 sem validação, a diferença sem decisão de 01/12, o equipamento de 30/11 e 02/12
  assert.equal(r.pend.areas, 1); assert.equal(r.pend.difs, 1); assert.equal(r.pend.eq, 2);
  assert.deepEqual(r.pend.prov, ['2026-12-01']);
  assert.equal(r.pend.total, 4);
});

test('prévia: código, versão e substituição das anteriores do mesmo período', () => {
  assert.equal(codigoPrevia('patio', '2026-12-18T09:05'), 'PV-P-261218-0905');
  assert.equal(codigoPrevia('coq', '2026-12-18T14:30'), 'PV-C-261218-1430');
  assert.deepEqual(novaVersao([], 'patio', '2026-12-01', '2026-12-07'), { st: 'previa', ver: 1, substituir: [] });
  const l = [{ id: 'a', k: 'patio', ini: '2026-12-01', fim: '2026-12-07', st: 'substituida', ver: 1 }, { id: 'b', k: 'patio', ini: '2026-12-01', fim: '2026-12-07', st: 'atualizada', ver: 2 },
    { id: 'c', k: 'bateria', ini: '2026-12-01', fim: '2026-12-07', st: 'previa', ver: 1 }, { id: 'd', k: 'patio', ini: '2026-12-01', fim: '2026-12-15', st: 'previa', ver: 1 }];
  assert.deepEqual(novaVersao(l, 'patio', '2026-12-01', '2026-12-07'), { st: 'atualizada', ver: 3, substituir: ['b'] });
});

test('alerta de faltas: estados Nova, Visualizada, Pendente, Em apuração e Regularizada', () => {
  const folha = { gerado: '2026-12-18', hora: '08:10' };
  const c1 = { nome: 'ANA', area: 'RECEBIMENTO' }, c2 = { nome: 'BIA', area: 'PATIO' };
  const difs = [{ c: c1, dt: '2026-12-16', dif: { tipo: 'faltaPonto' } }, { c: c2, dt: '2026-12-17', dif: { tipo: 'semRegistro' } }, { c: c2, dt: '2026-12-15', dif: { tipo: 'veioPonto' } }];
  const agora = Date.parse('2026-12-18T10:00:00'); const disp = Date.parse('2026-12-18T08:30:00');
  const a = alertaFaltas(difs, { folha, visto: '', agoraMs: agora, dispMs: disp });
  assert.equal(a.st, 'nova'); assert.equal(a.abertas, 2); assert.equal(a.total, 2, 'só faltas (trabalhou pelo ponto não conta)');
  assert.deepEqual([a.ini, a.fim], ['2026-12-16', '2026-12-17']); assert.deepEqual(a.areas, ['PATIO', 'RECEBIMENTO']);
  assert.equal(a.id, idFolha(folha));
  assert.equal(alertaFaltas(difs, { folha, visto: a.id, agoraMs: agora, dispMs: disp }).st, 'visualizada');
  assert.equal(alertaFaltas(difs, { folha, visto: a.id, agoraMs: disp + 25 * 36e5, dispMs: disp }).st, 'pendente');
  assert.equal(alertaFaltas(difs, { folha: { gerado: '2026-12-19', hora: '08:00' }, visto: a.id, agoraMs: agora, dispMs: disp }).st, 'nova', 'folha nova volta a ser Nova');
  const resp = difs.map(x => ({ ...x, resp: { ok: 'escala' } }));
  const b = alertaFaltas(resp, { folha, visto: '' });
  assert.equal(b.st, 'apuracao'); assert.equal(b.respondidas, 2); assert.equal(b.abertas, 0);
  assert.equal(alertaFaltas([difs[2]], { folha }), null, 'sem falta = regularizada (sem alerta)');
});
