// Medição: resumo por função, cor dos números, linha do índice, previsão do mês e evolução pelos fechamentos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tomDia, tomPct, resumoFuncoes, linhaVisivel, serieIndice, previsaoMes, evolucaoMeses, vagasSemLancamento } from '../public/contas/medicao-visao.js';

const pes = {
  linhas: [
    { id: 'coord', nome: 'Coordenador', fixo: true, adm: 0.5, turno: 0, tot: { prev: 1, real: 1 } },
    { id: 'execA', nome: 'Executante Adm', adm: 10, turno: 0, tot: { prev: 20, real: 16 } },
    { id: 'retro', nome: 'Operador de Retro', adm: 0, turno: 0, tot: { prev: 0, real: 0 } },
    { id: 'execT', nome: 'Executante Turno', adm: 0, turno: 2, tot: { prev: 8, real: 7 } }
  ],
  tot: { prev: { '2026-12-01': 12.5, '2026-12-02': 12.5, '2026-12-05': 2 }, real: { '2026-12-01': 11, '2026-12-02': 10, '2026-12-05': 2 }, sPrev: 29, sReal: 24 }
};

test('cor dos números e dos percentuais', () => {
  assert.equal(tomDia(10, 10), ''); assert.equal(tomDia(9.5, 10), 'atencao'); assert.equal(tomDia(8, 10), 'critico'); assert.equal(tomDia(0, 0), '');
  assert.equal(tomPct(96), 'ok'); assert.equal(tomPct(92), 'atencao'); assert.equal(tomPct(80), 'critico'); assert.equal(tomPct(null), '');
});

test('resumo por função esconde as zeradas e calcula %', () => {
  const r = resumoFuncoes(pes);
  assert.deepEqual(r.map(f => f.id), ['coord', 'execA', 'execT']);
  assert.deepEqual(r[1], { id: 'execA', nome: 'Executante Adm', fixo: false, cont: 10, prev: 20, real: 16, falta: -4, pct: 80, tom: 'critico' });
  assert.equal(linhaVisivel(pes.linhas[2]), false);
});

test('linha do índice e previsão do mês', () => {
  assert.deepEqual(serieIndice(pes, ['2026-12-01', '2026-12-02', '2026-12-03']), [{ dt: '2026-12-01', pct: 88 }, { dt: '2026-12-02', pct: 80 }]);
  const util = d => !['2026-12-06'].includes(d);
  const p = previsaoMes({ pes, dias: ['2026-12-01', '2026-12-02', '2026-12-05'], resto: ['2026-12-06', '2026-12-07'], util });
  // ritmo dos últimos dias = 23/27; faltam 2 (domingo: só turno 2) + 12,5 = 14,5 de previsto
  assert.equal(p.agora, 82.8); assert.equal(p.base, 85.2); assert.equal(p.prev, 83.6);
  assert.deepEqual(p.piores.map(f => f.nome), ['Executante Adm', 'Executante Turno']);
  assert.equal(previsaoMes({ pes: { linhas: [], tot: { sPrev: 0 } }, dias: [], util }), null);
});

test('evolução pelos fechamentos, sem recalcular', () => {
  const docs = { '2026-10': { st: 'fechado', ver: 2, snap: { patio: { prev: 100, real: 97, eqPrev: 50, eqReal: 45 } } }, '2026-11': { st: 'conferido' }, '2026-09': null };
  const e = evolucaoMeses(docs, ['patio', 'bateria']);
  assert.deepEqual(e.map(x => x.ym), ['2026-11', '2026-10', '2026-09']);
  assert.deepEqual(e[1].por, { patio: { pct: 97, eqPct: 90 }, bateria: null });
  assert.equal(e[0].fechado, false); assert.equal(e[1].ver, 2);
});

test('aviso de vagas de equipamento sem lançamento', () => {
  const frota = [{ id: 'C1', tipo: 'Caminhão média pressão', area: 'PÁTIO' }, { id: 'M1', tipo: 'Mini pá', area: 'PÁTIO' }, { id: 'M2', tipo: 'Mini pá', area: 'PÁTIO' }, { id: 'M3', tipo: 'Mini pá', area: 'PÁTIO' }, { id: 'B1', tipo: 'Mini pá', area: 'BATERIA 3' }];
  const lanc = [{ eq: 'C1' }, { eq: 'M1' }, { eq: 'M2' }, { eq: 'M3' }, { eq: 'M1', status: 'HORA EXTRA' }, { eq: 'B1' }, { eq: 'X9', tipo: 'Mini pá', area: 'BATERIA 4' }];
  const r = vagasSemLancamento({ cfg: {}, frota, lanc, dt: '2026-12-14', statusHE: ['HORA EXTRA'] });
  // Pátio (contrato padrão 3 + 3): faltam 2 caminhões; Bateria (2 mini pás + 1 caminhão): falta o caminhão
  assert.deepEqual(r.patio, [{ nome: 'Caminhão Média Pressão', qtd: 3, lanc: 1, falta: 2 }]);
  assert.deepEqual(r.bateria, [{ nome: 'Caminhão Média Pressão', qtd: 1, lanc: 0, falta: 1 }]);
});

test('vaga conta na área do lançamento, não na do cadastro (reserva do Pátio na Bateria)', () => {
  const frota = [{ id: 'DKMP25001', tipo: 'Caminhão média pressão', area: 'BATERIA 3' }, { id: 'DKMP25003', tipo: 'Caminhão média pressão', area: 'PÁTIO' }];
  const lanc = [{ eq: 'DKMP25003', area: 'BATERIA 3' }];
  const r = vagasSemLancamento({ cfg: {}, frota, lanc, dt: '2026-12-01', ks: ['bateria'] });
  assert.ok(!(r.bateria || []).some(v => /Caminh/.test(v.nome))); // o 25003 cobriu a vaga da Bateria
});

test('ondePerdemos: maiores faltas por função e causas de glosa dos equipamentos', async () => {
  const { ondePerdemos } = await import('../public/contas/medicao-visao.js');
  const pes = { linhas: [
    { id: 'a', nome: 'Executante', adm: 10, turno: 0, tot: { prev: 100, real: 90 } },
    { id: 'b', nome: 'Líder', adm: 2, turno: 0, tot: { prev: 20, real: 20 } },
    { id: 'c', nome: 'Operador', adm: 3, turno: 0, tot: { prev: 30, real: 25 } }
  ] };
  const equ = { lista: [
    { id: 'E1', causas: { 'Pneu': { h: 5, desc: true }, 'Chuva': { h: 9, desc: false } } },
    { id: 'E2', causas: { 'Pneu': { h: 3, desc: true }, 'Motor': { h: 2, desc: true } } }
  ] };
  const r = ondePerdemos(pes, equ);
  assert.deepEqual(r.pessoas, [{ nome: 'Executante', perda: 10 }, { nome: 'Operador', perda: 5 }]);
  assert.deepEqual(r.equip, [{ nome: 'Pneu', perda: 8, eqs: 2 }, { nome: 'Motor', perda: 2, eqs: 1 }]);
  assert.deepEqual(ondePerdemos(null, null), { pessoas: [], equip: [] });
});
