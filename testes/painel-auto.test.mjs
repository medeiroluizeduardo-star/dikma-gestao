// Painel (dashboard) automático das planilhas exportadas: contas/painel-auto.js e a aba Painel em ui/excel-relatorio.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { painelAuto, listasDaAba, dataDe } from '../public/contas/painel-auto.js';
import { relDeListas, arquivosXlsx, completarPainel } from '../public/ui/excel-relatorio.js';

const just = [['Data', 'Nome', 'Área', 'Situação', 'Minutos de atraso', 'Observação'],
  ['01/12/2026', 'Ana', 'Pátio', 'Falta', '', 'avisou o líder por telefone antes de começar'],
  ['01/12/2026', 'Bruno', 'Bateria', 'Atraso', 15, ''],
  ['02/12/2026', 'Ana', 'Pátio', 'Atraso', 10, ''],
  ['03/12/2026', 'Caio', 'Pátio', 'Atraso', 5, '']];

test('lista de registros: quantos, pessoas, soma, mais comum, por grupo e por dia', () => {
  const p = painelAuto([{ nome: 'Justificativas', linhas: just }]);
  const k = Object.fromEntries(p.kpis.map(x => [x.rot, x.v]));
  assert.equal(k['Registros na planilha'], 4);
  assert.equal(k.Pessoas, 3);
  assert.equal(k['Minutos de atraso (total)'], 30);
  assert.equal(k['Situação: Atraso'], 3);
  const t = Object.fromEntries(p.tabelas.map(x => [x.titulo, x]));
  assert.deepEqual(t['Por situação'].linhas, [['Atraso', 3, 75, 30], ['Falta', 1, 25, 0]]);
  assert.deepEqual(t['Por área'].linhas[0], ['Pátio', 3, 75, 15]);
  assert.deepEqual(t['Registros por dia'].linhas, [['01/12', 2, 15], ['02/12', 1, 10], ['03/12', 1, 5]]);
  assert.ok(!t['Por observação'] && !t['Por nome'], 'texto livre e nomes não viram quadro');
  assert.ok(p.tabelas.every(x => x.painel));
  assert.equal(p.graficos[0].tipo, 'rosca');
  assert.ok(p.graficos.at(-1).largo, 'evolução por dia fica por último, na largura toda');
});

test('lista resumida (um item por linha) vira ranking e grade por dia vira total e evolução', () => {
  const p = painelAuto([{ nome: 'Por função', linhas: [['Função', 'Contratado', 'No quadro'], ['Executante', 20, 18], ['Líder', 4, 4], ['Operador', 6, 7]] }]);
  assert.equal(p.kpis[0].rot, 'Contratado (total)'); assert.equal(p.kpis[0].v, 30);
  assert.deepEqual(p.tabelas[0].linhas, [['Executante', 20, 18], ['Operador', 6, 7], ['Líder', 4, 4]]);
  assert.deepEqual(p.graficos[0].series, [1, 2]);
  const ds = ['01/12', '02/12', '03/12', '04/12', '05/12', '06/12'];
  const g = painelAuto([{ nome: 'Medição', linhas: [['Função', ...ds, 'Total'], ['A', 1, 1, 1, 1, 1, 1, 6], ['B', 2, 2, 2, 2, 2, 2, 12], ['PREVISTO', 3, 3, 3, 3, 3, 4, 19], ['REALIZADO', 3, 3, 3, 3, 3, 3, 18]] }]);
  assert.equal(g.kpis[0].v, 18); assert.equal(g.kpis.find(x => /^PREVISTO/.test(x.rot)).v, 19);
  assert.deepEqual(g.tabelas[0].linhas, [['B', 12], ['A', 6]]);
  const ev = g.tabelas.find(x => x.titulo === 'Evolução por dia');
  assert.equal(ev.linhas.length, 6); assert.deepEqual(ev.linhas[5], ['06/12', 4, 3]);
});

test('folha Resumo dos Indicadores vira os números do topo; listas separadas por linha em branco', () => {
  const p = painelAuto([{ nome: 'Resumo', linhas: [['Indicador', 'Valor', 'Meta', 'Detalhe'], ['Válidos', 312, '', 'de 340'], ['Aderência', '91,8%', '', '']] }]);
  assert.deepEqual(p.kpis.map(k => [k.rot, k.v, k.det]), [['Válidos', 312, 'de 340'], ['Aderência', '91,8%', '']]);
  const l = listasDaAba([['Título solto'], [], ['Dia', 'Valor'], ['01/12', 3], [], ['Item', 'Valor'], ['X', 1]]);
  assert.equal(l.length, 2); assert.deepEqual(l[1].dados, [['X', 1]]);
  assert.equal(dataDe('05/12/2026'), '2026-12-05'); assert.equal(dataDe('2026-12-05T10:00'), '2026-12-05'); assert.equal(dataDe('x'), null);
  assert.deepEqual(painelAuto([{ nome: 'Vazia', linhas: [] }]), { kpis: [], tabelas: [], graficos: [] });
});

test('a aba Painel do arquivo: números, gráficos ligados aos resumos e as listas depois', () => {
  const rel = relDeListas('justificativas', [{ nome: 'Justificativas', linhas: just }], new Date(2026, 11, 29));
  assert.equal(rel.semPainel, false);
  const f = arquivosXlsx(rel);
  assert.match(f['xl/workbook.xml'], /<sheet name="Painel" sheetId="1"[^>]*\/><sheet name="Como ler"[^>]*\/><sheet name="Justificativas"/);
  assert.match(f['xl/worksheets/sheet1.xml'], /Registros na planilha/);
  assert.match(f['xl/worksheets/sheet1.xml'], /Resumos/);
  assert.match(f['xl/worksheets/sheet1.xml'], /<drawing r:id="rId1"\/>/);
  const charts = Object.keys(f).filter(k => /^xl\/charts\/chart\d+\.xml$/.test(k));
  assert.equal(charts.length, rel.graficos.length);
  // O gráfico lê as células do resumo no Painel (nome na coluna A, quantidade na coluna C, que é a coluna do número).
  assert.match(f['xl/charts/chart1.xml'], /<c:f>'Painel'!\$A\$\d+:\$A\$\d+<\/c:f>/);
  assert.match(f['xl/charts/chart1.xml'], /<c:f>'Painel'!\$C\$\d+:\$C\$\d+<\/c:f>/);
  assert.doesNotMatch(f['xl/worksheets/sheet3.xml'], /Resumos/);
  // Relatório pronto sem gráficos ganha os automáticos, mantendo os números dele.
  const r2 = completarPainel({ titulo: 'Férias', kpis: [{ rot: 'Períodos', v: 2 }], graficos: [], tabelas: [{ id: 'l', aba: 'Programação', lista: true, cols: [{ t: 'Colaborador' }, { t: 'Área' }, { t: 'Etapa' }], linhas: [['A', 'Pátio', 'Aviso'], ['B', 'Bateria', 'Aviso'], ['C', 'Pátio', 'Gozo']] }] });
  assert.deepEqual(r2.kpis, [{ rot: 'Períodos', v: 2 }]); assert.ok(r2.graficos.length >= 2);
  assert.ok(arquivosXlsx(r2)['xl/charts/chart1.xml']);
});
