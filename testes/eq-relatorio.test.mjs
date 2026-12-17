// Indicadores › Equipamentos: planilha do mês (contas/eq-relatorio.js) numa aba só, no padrão dos relatórios.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { relatorioEquip } from '../public/contas/eq-relatorio.js';
import { arquivosXlsx } from '../public/ui/excel-relatorio.js';

const kBase = {
  aloc: 10, fora: 1, manut: 0, efet: 0.9, hprev: 100, hoper: 90, aprov: 0.9, nPar: 3, parEq: 2, hParEq: 5, disp: 0.95, mttr: 2.5, mtbf: 45, semLib: 1, parOp: 1, hParOp: 1,
  heH: 4, alocHE: 2, cobert: 1, notaMedia: 82.4, classificados: 2, pendentes: 1, inspecoes: 3, opsAtivos: 2, equipUsados: 2, reincidentes: 1, diasOperados: 4, diasUteis: 5,
  janela: ['2026-11-02', '2026-11-06'],
  porDia: [{ data: '2026-11-02', aloc: 5, hoper: 45, hpar: 3 }, { data: '2026-11-03', aloc: 5, hoper: 45, hpar: 2 }, { data: '2026-11-30', aloc: 0, hoper: 0, hpar: 0 }],
  pareto: [{ causa: 'PNEU FURADO', resp: 'EQUIPAMENTO', qtd: 2, horas: 5, pc: 5 / 6, ac: 5 / 6 }, { causa: 'SEM OPERADOR', resp: 'OPERADOR', qtd: 1, horas: 1, pc: 1 / 6, ac: 1 }],
  equip: [{ id: 'PC-01', tipo: 'PÁ CARREGADEIRA', aloc: 6, hprev: 60, npar: 2, hpar: 5, disp: 0.9167, reincidente: true, causaRep: 'PNEU FURADO', maxRep: 2 }, { id: 'PC-02', tipo: 'PÁ CARREGADEIRA', aloc: 4, hprev: 40, npar: 0, hpar: 0, disp: 1 }, { id: 'RES-9', tipo: 'X', aloc: 0, npar: 0, hpar: 0, disp: 0 }]
};
const op = (nome, pos, nota) => ({ o: { nome }, pos, nota, ranked: true, classe: 'BOM', pend: 0, aloc: 5, hoper: 45, hparOp: 0.5, cobEsc: 1, scProd: 98, proatD: 4, segD: 5, s5D: null, faltas: 0, atest: 1 });
const atual = { k: { ...kBase, destaque: op('ANA SOUZA', 1, 85) }, rk: [op('ANA SOUZA', 1, 85), op('BRUNO LIMA', 2, 79.8)], ops: [], pars: [
  { data: '2026-11-03', eq: 'PC-01', tipo: 'PÁ CARREGADEIRA', op: 'ANA SOUZA', causa: 'PNEU FURADO', resp: 'EQUIPAMENTO', ini: '08:00', fim: '10:30', dur: 2.5, situacao: 'LIBERADO' },
  { data: '2026-11-02', eq: 'PC-01', tipo: 'PÁ CARREGADEIRA', op: 'BRUNO LIMA', causa: 'PNEU FURADO', resp: 'EQUIPAMENTO', ini: '09:00', fim: '', dur: 2.5, situacao: 'SEM LIBERAÇÃO' }
] };
const anterior = { k: { ...kBase, disp: 0.9, aloc: 8, nPar: 5 } };
const metas = { disp: 0.92, efet: 0.95, aprov: 0.85, mttr: 2, mtbf: 40, semlib: 0, parop: 0, nota: 80 };
const base = { atual, anterior, metas, semaforo: { disp: 1, efet: 2, aprov: 1, mttr: 3, mtbf: 1, semlib: 3, parop: 3, nota: 1 }, nome: 'Novembro/2026', conjunto: 'Coqueria', gerado: '30/11/2026 10:00' };

test('números com meta, situação e mês anterior', () => {
  const r = relatorioEquip(base); const k = Object.fromEntries(r.kpis.map(x => [x.rot, x]));
  assert.equal(k['Disponibilidade física'].v, 95); assert.equal(k['Disponibilidade física'].fmt, 'pct1');
  assert.equal(k['Disponibilidade física'].meta, '≥ 92%'); assert.equal(k['Disponibilidade física'].sitTxt, 'Na meta'); assert.equal(k['Disponibilidade física'].ant, 90);
  assert.equal(k['MTTR (tempo médio de reparo)'].sit, 'bad'); assert.equal(k.Paradas.ant, 5);
  assert.equal(k['Destaque do mês'].v, 'Ana Souza');
  // sem mês anterior: comparação em branco
  assert.equal(relatorioEquip({ ...base, anterior: null }).kpis[0].ant, null);
});

test('tabelas: dia a dia até a janela, equipamentos do menor para o maior e paradas em ordem', () => {
  const r = relatorioEquip(base); const t = id => r.tabelas.find(x => x.id === id);
  assert.deepEqual(t('dia').linhas.map(l => l[0]), ['seg 02/11', 'ter 03/11']); // dia sem lançamento fica de fora
  assert.deepEqual(t('equip').linhas.map(l => l[0]), ['PC-01', 'PC-02']); // sem uso no mês fica de fora
  assert.equal(t('equip').linhas[0][6], 91.7); assert.equal(t('equip').linhas[0][7], 'Sim');
  assert.equal(t('causa').linhas[0][0], 'Pneu Furado');
  assert.deepEqual(t('par').linhas.map(l => l[0]), ['02/11/2026', '03/11/2026']); assert.equal(t('par').linhas[0][7], 'em aberto');
  assert.equal(t('oper').linhas[0][0], 'Ana Souza');
});

test('Excel numa aba só, com gráficos apontando para ela e filtro na lista de paradas', () => {
  const f = arquivosXlsx(relatorioEquip(base));
  assert.equal((f['xl/workbook.xml'].match(/<sheet /g) || []).length, 1);
  assert.match(f['xl/workbook.xml'], /name="Indicadores"/);
  assert.ok(!f['xl/worksheets/sheet2.xml']);
  assert.ok(f['xl/charts/chart4.xml'] && !f['xl/charts/chart5.xml']);
  assert.match(f['xl/charts/chart1.xml'], /<c:f>'Indicadores'!\$A\$\d+:\$A\$\d+<\/c:f>/);
  const s = f['xl/worksheets/sheet1.xml'];
  assert.match(s, /<autoFilter ref="A\d+:J\d+"\/>/);
  assert.match(s, /Na meta/); assert.match(s, /Fora da meta/); assert.match(s, /Mês anterior/);
  assert.match(s, /<v>0\.95<\/v>/); // 95% guardado como fração
  assert.match(f['xl/styles.xml'], /formatCode="0\.0%"/);
});
