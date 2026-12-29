// Indicadores › Visão geral › Situação dos módulos e Relatório gerencial (public/contas/situacao-modulos.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blocoSeguranca, blocoTreinos, blocoOms, blocoMedicao, situacaoModulos, atencaoModulos, relatorioGerencial } from '../public/contas/situacao-modulos.js';
import { arquivosXlsx } from '../public/ui/excel-relatorio.js';

const hoje = '2026-12-29', ym = '2026-12';
const anom = (o = {}) => ({ mes: ym, data: '2026-12-10', area: 'A', conj: 'patio', status: 'aberta', em: 1, ...o });

test('Segurança: filtra pelo conjunto da vista e marca vencidas e sem responsável', () => {
  const seg = { inter: [{ mes: ym, conj: 'patio', area: 'A', desvios: ['EPI'] }, { mes: ym, conj: 'bateria', area: 'B' }],
    anom: [anom({ trat: { prazo: '2026-12-20', resp: 'X' } }), anom({}), anom({ conj: 'bateria' })], cartao: [] };
  const b = blocoSeguranca(seg, { ym, hoje, conjs: ['patio'], todos: false });
  assert.equal(b.itens[0].v, 1, 'só a interação do Pátio');
  assert.equal(b.itens[1].v, 2); assert.equal(b.itens[1].s, 'critico');
  const p = atencaoModulos([b]);
  assert.equal(p[0].s, 'critico'); assert.match(p[0].t, /1 anomalia com prazo vencido/);
  assert.ok(p.some(x => /sem responsável/.test(x.t)));
  assert.equal(blocoSeguranca(null, { ym, hoje }), null, 'sem acesso ou carregando: sem bloco');
});

test('Treinamentos: vencidos são críticos; sem controle, sem bloco', () => {
  assert.equal(blocoTreinos({ total: { ok: 0, vence: 0, vencido: 0 } }), null);
  const b = blocoTreinos({ total: { ok: 8, vence: 1, vencido: 1, conformidade: 80 }, pessoas: 5, pessoasComPendencia: 2 });
  assert.equal(b.itens[0].s, 'atencao'); assert.equal(b.itens[1].s, 'critico');
  assert.deepEqual(atencaoModulos([b]).map(x => x.s), ['critico', 'info']);
});

test('OMs: sem carregar pede Carregar; atrasadas viram ponto de atenção', () => {
  assert.equal(blocoOms(null, { ym, hoje }).carregar, true);
  assert.equal(situacaoModulos({ oms: false, ym, hoje }).length, 0, 'sem acesso às OMs: nada');
  const oms = [{ status: 'aprovada', dia: '2026-12-05', prio: 'media' }, { status: 'finalizada', dia: '2026-12-06', hFim: '2026-12-06T10:00' }];
  const b = blocoOms(oms, { ym, hoje });
  assert.ok(b.itens.length === 4 || b.nota, 'números ou aviso de mês vazio');
});

test('Medição: mês passado sem fechar é crítico, fechado fica ok', () => {
  const b = blocoMedicao({ '2026-11': { st: 'aberto' } }, { ym, hoje });
  assert.equal(b.itens.length, 1); assert.equal(b.itens[0].s, 'critico');
  assert.match(atencaoModulos([b])[0].t, /Novembro\/2026/);
  assert.equal(blocoMedicao({ '2026-11': { st: 'fechado' } }, { ym, hoje }).itens[0].s, 'ok');
  assert.equal(blocoMedicao({}, { ym, hoje }), null);
});

test('Relatório gerencial: papel e Excel com os 8 indicadores, atenção e módulos', () => {
  const serie = { efic: [{ ym: '2026-11', v: 92 }, { ym, v: 85 }] };
  const blocos = [blocoTreinos({ total: { ok: 8, vence: 1, vencido: 1, conformidade: 80 }, pessoas: 5, pessoasComPendencia: 2 }), blocoOms(null, { ym, hoje })];
  const rel = relatorioGerencial({ ym, vista: 'Coqueria (Pátio + Bateria)', vals: { efic: 85 }, serie, cfg: {}, pontos: atencaoModulos(blocos), blocos, agora: '29/12/2026 08:00', hoje });
  assert.equal(rel.kpis.length, 8);
  const ef = rel.kpis.find(k => k.rot.startsWith('Efici'));
  assert.equal(ef.v, 85); assert.equal(ef.ant, 92);
  assert.match(rel.papel, /RELATÓRIO GERENCIAL/);
  assert.ok(rel.tabelas.find(t => t.id === 'mod').linhas.some(l => l[0] === 'Solicitações de OM'));
  const arq = arquivosXlsx(rel);
  assert.ok(Object.keys(arq).some(n => /sheet/.test(n)));
});

test('Relatório personalizado: período de vários meses e só as partes escolhidas', () => {
  const serie = { efic: [{ ym: '2026-09', v: 80 }, { ym: '2026-10', v: 90 }, { ym: '2026-11', v: 92 }, { ym, v: 85 }] };
  const rel = relatorioGerencial({ ym, de: '2026-10', partes: ['tend', 'aten'], vista: 'Pátio de Carvão', vals: { efic: 85 }, serie, cfg: {}, pontos: [], blocos: [], agora: 'x', hoje });
  assert.equal(rel.kpis.length, 0, 'sem Indicadores do contrato, sem números do topo');
  assert.deepEqual(rel.tabelas.map(t => t.id), ['aten', 'tend']);
  const t = rel.tabelas.find(x => x.id === 'tend');
  assert.equal(t.cols.length, 2 + 3, 'outubro a dezembro');
  assert.match(rel.titulo, /Outubro\/2026 a Dezembro\/2026/);
});
