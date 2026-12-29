// Central de pendências (contas/pendencias.js): cada fonte vira itens no mesmo formato, com atraso, prioridade e responsável.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../public/contas/pendencias.js';
import { niveisDoPerfil, nivelMaior, NIVEIS } from '../public/contas/permissoes.js';

const HOJE = '2026-12-29';
const sem = (area, ini, linhas) => ({ id: `${area}|${ini}`, area, ini, ids: Object.keys(linhas), d: Object.values(linhas), s: linhas, m: {} });

test('aprovação: agrupa por área, conta o atraso depois de 1 dia de tolerância e dá o responsável', () => {
  const semanas = { a: sem('RECEBIMENTO', '2026-12-21', { L1: 'RR_____', L2: '_R_____' }), b: sem('PREPARAÇÃO', '2026-12-28', { L3: 'R______' }) };
  const r = P.pendAprovacao({ set: 'patio', semanas, aprov: {}, areas: ['RECEBIMENTO', 'PREPARAÇÃO'], hoje: HOJE, resp: (a, q) => `${q}:${a}` });
  const rec = r.find(x => x.id === 'apr-pend|patio|RECEBIMENTO');
  assert.equal(rec.n, 3); assert.equal(rec.desde, '2026-12-21'); assert.equal(rec.atraso, 7); assert.equal(rec.prio, 'alta'); assert.equal(rec.resp, 'aprova:RECEBIMENTO'); assert.equal(rec.ir, 'aprovar');
  const prep = r.find(x => x.id === 'apr-pend|patio|PREPARAÇÃO');
  assert.equal(prep.atraso, 0); assert.equal(prep.prio, 'baixa');
  // aprovado não aparece; devolvido vira "devolvida" para o líder
  const ap = { [semanas.b.id]: { 'L3|0': { s: 'A', c: 'R' } }, [semanas.a.id]: {} };
  const semanas2 = { ...semanas, c: sem('TRILHO', '2026-12-21', { L9: 'P______' }) };
  const ap2 = { ...ap, [semanas2.c.id]: { 'L9|0': { s: 'D' } } };
  const r2 = P.pendAprovacao({ set: 'patio', semanas: semanas2, aprov: ap2, areas: ['PREPARAÇÃO', 'TRILHO'], hoje: HOJE });
  assert.equal(r2.filter(x => x.tipo === 'aprovacao').length, 0);
  assert.equal(r2.find(x => x.tipo === 'devolvida').ir, 'apontar');
  assert.deepEqual(P.pendAprovacao({ set: 'patio', semanas, aprov: {}, areas: [], hoje: HOJE }), []);
});

test('atividades sem apontar, efetivo e atestados', () => {
  const semanas = { a: sem('RECEBIMENTO', '2026-12-21', { L1: 'PPR____' }) };
  const a = P.pendAtrasadas({ set: 'patio', semanas, areas: ['RECEBIMENTO'], hoje: HOJE });
  assert.equal(a[0].n, 2); assert.equal(a[0].atraso, 8); assert.equal(a[0].ir, 'pend');
  const ef = { x: { st: 'enviado', data: '2026-12-27', area: 'RECEBIMENTO' }, y: { st: 'validado', data: '2026-12-26', area: 'RECEBIMENTO' } };
  const e = P.pendEfetivo({ set: 'bateria', ef, hoje: HOJE });
  assert.equal(e.length, 1); assert.equal(e[0].n, 1); assert.equal(e[0].atraso, 1); assert.equal(e[0].prio, 'media'); assert.equal(e[0].mod, 'rh');
  assert.deepEqual(P.pendEfetivo({ set: 'bateria', ef: {}, hoje: HOJE }), []);
  const at = [{ st: 'conferir', diaLanc: '2026-12-20' }, { st: 'conferido', diaLanc: '2026-12-20' }, { st: 'recusado', diaLanc: '2026-12-28', por: 'u1' }, { apagado: true, diaLanc: '2026-12-01' }];
  const r = P.pendAtestados({ lista: at, hoje: HOJE });
  assert.equal(r[0].n, 1); assert.equal(r[0].atraso, 7);
  assert.equal(P.pendAtestadosMeus({ lista: at, por: 'u1', hoje: HOJE })[0].n, 1);
  assert.deepEqual(P.pendAtestadosMeus({ lista: at, por: 'u2', hoje: HOJE }), []);
});

test('paradas, anomalias, planos de ação, não conformidades, treinamentos e agenda', () => {
  const agora = new Date('2026-12-29T12:00:00');
  const par = P.pendParadas({ paradas: [{ eq: 'PC-01', data: '2026-12-29', ini: '02:00' }, { eq: 'PC-02', data: '2026-12-29', ini: '11:30' }, { eq: 'PC-03', data: '2026-12-28', ini: '08:00', fim: '09:00' }], agora });
  assert.equal(par[0].n, 1); assert.equal(par[0].prio, 'alta');
  const anom = [{ status: 'tratamento', trat: { prazo: '2026-12-20', resp: 'Ana' } }, { status: 'aberta', em: Date.parse('2026-12-20T12:00:00Z') }, { status: 'concluida', trat: { prazo: '2026-12-01' } }, { status: 'aberta', em: Date.parse('2026-12-28T12:00:00Z') }];
  const an = P.pendAnomalias({ anom, hoje: HOJE });
  assert.equal(an.find(x => x.id === 'anom-v|Ana').atraso, 9);
  assert.equal(an.find(x => x.id === 'anom-s').n, 1);
  const ac = P.pendAcoesSesmt({ acoes: [{ status: 'aberta', prazo: '2026-12-28', resp: 'Bia', aberta: '2026-12-10' }, { status: 'concluida', prazo: '2026-12-01', resp: 'Bia' }, { status: 'andamento', prazo: '2027-01-10', resp: 'Bia' }], hoje: HOJE });
  assert.equal(ac.length, 1); assert.equal(ac[0].prio, 'alta'); assert.equal(ac[0].atraso, 1);
  const nc = P.pendNcPreuso({ ncs: [{ sit: 'aberta', imp: true, prazo: '2026-12-30', p: { data: '2026-12-29' } }, { sit: 'concluida', prazo: '2026-12-01' }], hoje: HOJE });
  assert.equal(nc[0].n, 1); assert.equal(nc[0].prio, 'alta'); assert.equal(nc[0].atraso, 0);
  const tr = P.pendTreinos({ lista: [{ id: 1, mat: '1', tipo: 'NR 35 TRABALHO EM ALTURA', validade: '2026-12-01' }, { id: 2, mat: '2', tipo: 'NR 35 TRABALHO EM ALTURA', validade: '2027-01-10' }, { id: 3, mat: '3', tipo: 'NR 35 TRABALHO EM ALTURA', validade: '2028-01-10' }], hoje: HOJE });
  assert.deepEqual(tr.map(x => [x.id, x.n, x.prio]), [['trein-v', 1, 'alta'], ['trein-p', 1, 'baixa']]);
  const ag = P.pendAgenda({ itens: [{ tipo: 'tarefa', data: '2026-12-26', titulo: 'Enviar medição' }, { tipo: 'tarefa', data: '2026-12-30', titulo: 'Depois' }, { tipo: 'nota', data: '2026-12-01' }, { tipo: 'tarefa', data: '2026-12-01', feito: true }], hoje: HOJE });
  assert.equal(ag[0].n, 1); assert.equal(ag[0].atraso, 3); assert.equal(ag[0].prio, 'alta');
});

test('OMs fora da data prevista e cadastro', () => {
  const om = P.pendOms({ oms: [{ status: 'aprovada', dPrev: '2026-12-26', numero: 'X' }, { status: 'finalizada', dPrev: '2026-12-01' }], hoje: HOJE, agora: '2026-12-29T10:00' });
  assert.equal(om.length, 1); assert.equal(om[0].id, 'oms-prev'); assert.equal(om[0].atraso, 3);
  const cad = P.pendCadastro({ itens: [{ grav: 'bad', t: 'Cadastros repetidos', nomes: ['a', 'b'] }, { grav: 'neu', t: 'Para saber', nomes: [] }] });
  assert.equal(cad.length, 1); assert.equal(cad[0].n, 2); assert.equal(cad[0].mod, 'administracao');
});

test('ordenar, filtrar, resumo, contagem por módulo e Excel', () => {
  const l = [
    { id: 1, mod: 'rh', titulo: 'B', det: '', n: 2, atraso: 0, prio: 'baixa', resp: 'RH' },
    { id: 2, mod: 'operacao', titulo: 'A', det: 'Bateria', n: 5, atraso: 4, prio: 'alta', resp: 'Ana' },
    { id: 3, mod: 'operacao', titulo: 'C', det: '', n: 1, atraso: 1, prio: 'media', resp: 'Ana', desde: '2026-12-20', prazo: '2026-12-21' }
  ];
  assert.deepEqual(P.ordenar(l).map(x => x.id), [2, 3, 1]);
  assert.deepEqual(P.filtrar(l, { mod: 'operacao', atrasadas: true }).map(x => x.id), [2, 3]);
  assert.deepEqual(P.filtrar(l, { q: 'bateria' }).map(x => x.id), [2]);
  assert.deepEqual(P.filtrar(l, { resp: 'RH' }).map(x => x.id), [1]);
  assert.deepEqual(P.resumo(l), { itens: 3, registros: 8, atrasados: 2, alta: 1, modulos: 2 });
  assert.deepEqual(P.contarPorModulo(l).map(x => [x.mod, x.itens, x.alta]), [['operacao', 2, 1], ['rh', 1, 0]]);
  assert.deepEqual(P.responsaveis(l), ['Ana', 'RH']);
  const x = P.linhasExcel([l[2]]);
  assert.equal(x[0][0], 'Prioridade'); assert.deepEqual(x[1].slice(5, 8), ['20/12/2026', '21/12/2026', 1]);
});

test('níveis de acesso: o administrador tem todos; leitura só consulta', () => {
  assert.deepEqual(niveisDoPerfil('operacao', 'admin'), NIVEIS.map(([k]) => k));
  assert.deepEqual(niveisDoPerfil('rh', 'leitor'), ['consulta']);
  assert.ok(niveisDoPerfil('operacao', 'supervisor').includes('aprova'));
  assert.ok(!niveisDoPerfil('operacao', 'lider').includes('aprova'));
  assert.equal(nivelMaior('administracao', 'admin'), 'Administra');
  assert.equal(nivelMaior('medicao', 'confere'), 'Edita');
  assert.equal(nivelMaior('operacao', 'inexistente'), '');
});
