// Indicadores › Pontos de atenção (public/contas/ind-atencao.js): desvios, pendências e pontos críticos achados sozinhos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ordenarPontos, piorandoSeguido, listaCurta, atencaoContrato, atencaoAtividades, atencaoEquip, atencaoQZ, atencaoOMs, atencaoSeg, atencaoFreq, atencaoFichas, atencaoEqAnal } from '../public/contas/ind-atencao.js';
import { atencao } from '../public/ui/padrao.js';

test('críticos primeiro, depois atenção e informação', () => {
  const l = ordenarPontos([{ s: 'info', t: 'a' }, { s: 'critico', t: 'b' }, { s: 'atencao', t: 'c' }, { s: 'critico', t: 'd' }]);
  assert.deepEqual(l.map(x => x.t), ['b', 'd', 'c', 'a']);
  assert.equal(listaCurta(['A', 'B', 'C', 'D', 'E']), 'A, B, C e mais 2');
});
test('piorando 2 meses seguidos, conforme o lado bom do indicador', () => {
  assert.equal(piorandoSeguido([2, 3, 4], -1), true, 'absenteísmo subindo');
  assert.equal(piorandoSeguido([95, 92, 90], 1), true, 'eficiência caindo');
  assert.equal(piorandoSeguido([95, 92, 93], 1), false);
  assert.equal(piorandoSeguido([null, 3, 4], -1), false, 'precisa de 3 meses com número');
});
test('Visão geral: fora da meta é crítico, perto do limite e piora são atenção, ICCC sem valor é informação', () => {
  const l = atencaoContrato({ vals: { abs: 4.2, efic: 91, iccc: null }, series: { abs: [2, 3, 4.2], efic: [91, 91, 91] }, passado: true });
  const t = l.map(x => x.s + ':' + x.t);
  assert.ok(t[0].startsWith('critico:Absenteísmo fora da meta: 4,2%'), t[0]);
  assert.ok(t.includes('atencao:Absenteísmo piorando há 2 meses seguidos'));
  assert.ok(t.includes('atencao:Eficiência da programação perto do limite: 91%'));
  assert.ok(t.includes('info:ICCC do mês ainda sem valor'));
  assert.equal(atencaoContrato({ vals: { iccc: null }, passado: false }).length, 0, 'mês em andamento não cobra ICCC');
});
test('Atividades: meta, atrasadas, rotas baixas, fotos e aprovação', () => {
  const l = atencaoAtividades({ ef: 80, efAnt: 88, meta: 90, prog: 100, A: 12, rotas: [{ rota: 'R1', prog: 10, ef: 60 }, { rota: 'R2', prog: 10, ef: 95 }], fotos: { total: 50, semFoto: 15 }, pend: 3, dev: 1, causas: [['Falta de gente', 6], ['Chuva', 2]], naoReal: 8 });
  const t = l.map(x => x.t);
  assert.equal(l[0].s, 'critico');
  assert.ok(t.includes('Eficiência de 80% abaixo da meta de 90%'));
  assert.ok(t.includes('Eficiência caiu 8 pontos'));
  assert.ok(t.includes('12 atividades atrasadas'));
  assert.ok(t.includes('1 rota abaixo de 70% de eficiência'));
  assert.ok(t.includes('15 atividades feitas sem foto'));
  assert.ok(t.includes('3 apontamentos aguardando aprovação'));
  assert.ok(t.includes('Principal causa de não realizar: Falta de gente'));
  assert.deepEqual(atencaoAtividades({ ef: 0, prog: 0 }), [], 'nada programado, nada a apontar');
});
test('Equipamentos, Queda zero, OMs, Segurança e Frequência', () => {
  const eq = atencaoEquip({ k: { aloc: 10, nPar: 2, semLib: 1, pendentes: 2 }, sm: { disp: 3, mttr: 2, nota: 1 }, M: { disp: 0.9 }, eqs: [{ id: 'E1', disp: 0.8, reincidente: true }, { id: 'E2', disp: 0.95 }] });
  assert.deepEqual(eq.map(x => x.s), ['critico', 'critico', 'atencao', 'atencao', 'atencao', 'info']);
  assert.ok(eq.some(x => x.t === '1 equipamento abaixo da meta de disponibilidade' && x.d === 'E1 (80%)'));
  const qz = atencaoQZ({ r: { n: 4, total: 12, porLocal: [['Forno 3', 8, 3], ['Não informado', 4, 3]], porMotivo: [['Transbordo', 9, 3]] }, ant: { total: 5 } });
  assert.deepEqual(qz.map(x => x.t), ['4 quedas lançadas no mês', 'Material recolhido subiu 140% em relação ao mês anterior', '1 local com queda repetida (3 vezes ou mais)', 'Principal motivo: Transbordo']);
  assert.deepEqual(atencaoQZ({ r: { n: 0 } }), []);
  const om = atencaoOMs({ a: { atrasadas: 2, aderencia: 65, finalizadas: 13, previstas: 20, pctPrazo: 95 }, pendDocs: 1 });
  assert.deepEqual(om.map(x => x.s), ['critico', 'critico', 'atencao']);
  const sg = atencaoSeg({ p: { vencidas: 1, semResp: 2, prazo: { pct: 80, noPrazo: 4, concluidas: 5 }, repetidos: [{ desvio: 'Sem luva', vezes: 4 }], cartaoPendentes: 0 } });
  assert.deepEqual(sg.map(x => x.s), ['critico', 'atencao', 'atencao', 'atencao']);
  const fr = atencaoFreq({ pres: 0.88, grupos: [{ nome: 'Turma A', p: 40, q: 50 }, { nome: 'Turma B', p: 3, q: 4 }], pessoas: [{ t: { ATR: 3 } }, { t: { FT: 2, semJ: 1 } }] });
  assert.deepEqual(fr.map(x => x.t), ['Presença de 88% no período', '1 grupo com presença abaixo de 85%', '1 pessoa com 3 ou mais atrasos ou saídas antecipadas', '1 pessoa com 2 ou mais faltas', '1 ocorrência sem justificativa']);
});
test('o quadro: linha verde sem pontos, botão só para aba que a pessoa abre, resto recolhido', () => {
  assert.match(atencao([]), /p-aten ok/);
  const h = atencao([{ s: 'critico', t: 'A <b>', go: 'x' }, { s: 'info', t: 'B', go: 'y' }, ...Array.from({ length: 4 }, (_, i) => ({ s: 'atencao', t: 'C' + i }))], { podeIr: id => id === 'x' });
  assert.match(h, /1 crítico · 4 de atenção/);
  assert.match(h, /A &lt;b&gt;/, 'texto escapado');
  assert.match(h, /data-go="x"/); assert.doesNotMatch(h, /data-go="y"/);
  assert.match(h, /Mais 2/);
});
test('Fichas de acompanhamento e Análises de equipamentos', () => {
  const f = atencaoFichas({ velhas: 2, aguard: 5, recusas: 1, integInc: 3, urgentes: 1, disc: 2 });
  assert.deepEqual(f.map(x => x.s), ['critico', 'critico', 'atencao', 'atencao', 'info']);
  assert.equal(atencaoFichas({ aguard: 4 })[0].t, '4 fichas aguardando assinatura');
  const k = (disp, efet, mttr) => ({ aloc: 5, parEq: 1, disp, efet, mttr });
  const a = atencaoEqAnal({ rows: [{ m: '1', k: k(0.8, 0.9, 1) }, { m: '2', k: k(0.85, 0.85, 2) }, { m: '3', k: k(0.8, 0.8, 3) }, { m: '4', k: k(0.75, 0.75, 4) }], M: { disp: 0.9 }, nAlertas: 2 });
  assert.deepEqual(a.map(x => x.t), ['Disponibilidade abaixo da meta em 4 dos últimos 4 meses', '2 lançamentos com problema de consistência', 'Disponibilidade caindo há 2 meses seguidos', 'Efetividade caindo há 2 meses seguidos', 'Tempo médio de reparo (MTTR) subindo há 2 meses seguidos']);
  assert.deepEqual(atencaoEqAnal({}), []);
});
