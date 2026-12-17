// Indicadores › Atividades: planilha do período (contas/ativ-relatorio.js) no padrão dos relatórios.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { relatorioAtividades } from '../public/contas/ativ-relatorio.js';
import { arquivosXlsx } from '../public/ui/excel-relatorio.js';

// Semana de 03/11/2026 (segunda); hoje = quarta 05/11.
const PL = { a1: { rota: 'Rota 1', local: 'Esteira A', ativ: 'Varrição' }, a2: { rota: 'Rota 2', local: 'Silo', ativ: 'Lavar' } };
const doc = { area: 'RECEBIMENTO', ini: '2026-11-02', ids: ['a1', 'a2', 'x'], d: ['RNPPP__', 'RRE_P__', 'RRRRRRR'], m: { 'a1|1': 'Chuva / condição climática: forte' }, fp: { 'a2|1': 1 } };
const base = { semanas: [doc], plano: pid => PL[pid] || null, hoje: '2026-11-04', area: 'TODAS', tipo: 'semana', nome: 'S1 · 02/11 a 08/11', fotosDaCel: () => 1, fotos: { total: 4, comFoto: 3, semFoto: 1 }, anterior: 50, meta: 90 };

test('números do período iguais ao painel', () => {
  const r = relatorioAtividades(base);
  const k = Object.fromEntries(r.kpis.map(x => [x.rot, x.v]));
  // programadas: a1 5 (R N P P P) + a2 3 (R R P; E não conta) = 8; até hoje (02 a 04): a1 R N P (04 = hoje, a fazer), a2 R R → 5
  assert.equal(k.Programadas, 8); assert.equal(k.Realizadas, 3); assert.equal(k['Não realizadas'], 1);
  assert.equal(k.Atrasadas, 0); assert.equal(k['Eficiência até hoje'], 60); assert.equal(k['Fora da programação'], 2);
  assert.equal(k['Atividades com foto'], 75);
  assert.match(r.kpis[0].det, /meta 90%.*semana anterior: 50%/);
});

test('abas organizadas e listas', () => {
  const r = relatorioAtividades(base); const t = id => r.tabelas.find(x => x.id === id);
  assert.deepEqual(t('causa').linhas, [['Chuva / condição climática', 1, 100]]);
  assert.equal(t('nf').linhas.length, 1); assert.equal(t('nf').linhas[0][6], 'Não realizada'); assert.match(t('nf').linhas[0][7], /Chuva/);
  assert.equal(t('fora').linhas.length, 2);
  assert.equal(t('dia').linhas.length, 5); // dias com programação
  assert.ok(!t('sem')); // só no mês
  const f = arquivosXlsx(r);
  assert.match(f['xl/workbook.xml'], /name="Painel"[\s\S]*name="Áreas e rotas"[\s\S]*name="Evolução"[\s\S]*name="Situação e causas"[\s\S]*name="Locais"[\s\S]*name="Não realizadas"[\s\S]*name="Fora da programação"/);
  assert.ok(f['xl/charts/chart1.xml'].includes('1E8A4C'));
});

test('mês tem semana a semana; período vazio não quebra', () => {
  const r = relatorioAtividades({ ...base, tipo: 'mes', nome: 'Novembro 2026', semanasDoMes: [{ ini: '2026-11-02', nome: 'S1' }] });
  assert.deepEqual(r.tabelas.find(x => x.id === 'sem').linhas[0].slice(0, 2), ['S1', 8]);
  const v = relatorioAtividades({ ...base, semanas: [] });
  assert.equal(v.kpis[0].v, null);
  assert.ok(arquivosXlsx(v)['xl/workbook.xml']);
});

test('fora da programação mostra motivo, quem pediu e o que fazer', () => {
  const fp = { 'a2|1': { por: 'u', nome: 'X', em: '2026-11-03', mot: 'cliente', sol: 'Carlos', urg: true, obs: 'Limpar a correia' } };
  const r = relatorioAtividades({ ...base, semanas: [{ ...doc, fp }] });
  const l = r.tabelas.find(x => x.id === 'fora').linhas.find(x => x[6] === 'Incluída · realizada');
  assert.deepEqual(l.slice(7), ['Pedido do cliente (urgente)', 'Carlos', 'Limpar a correia', 1]);
});
