// Relatório fotográfico de limpeza (só as atividades feitas) e planilha de limpeza com painel (pedido de 28/11/2026).
// contas/fotos-arquivo.js › registrosFeitos, contas/limpeza-planilha.js e ui/excel-limpeza.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as FA from '../public/contas/fotos-arquivo.js';
import * as LP from '../public/contas/limpeza-planilha.js';
import { arquivosPlanilhaLimpeza, montarPlanilhaLimpeza } from '../public/ui/excel-limpeza.js';

// Semana de 16 a 22/11/2026 do Recebimento: p1 piso zero, p2 piso superior (mesmo local), p3 correia (outra rota).
const plano = new Map([
  ['p1', { rota: 'ROTA 1', local: 'Casa de máquinas', ativ: 'Limpeza do piso zero', tipo: 'Diária' }],
  ['p2', { rota: 'ROTA 1', local: 'Casa de máquinas', ativ: 'Limpeza do piso superior', tipo: 'Diária' }],
  ['p3', { rota: 'ROTA 2', local: 'Correia 3', ativ: 'Limpeza da correia', tipo: 'Semanal' }]
]);
const sem = 'RECEBIMENTO|2026-11-16';
const semanas = { [sem]: { area: 'RECEBIMENTO', ini: '2026-11-16', ids: ['p1', 'p2', 'p3'], d: ['RRP____', 'NR_____', 'E__N___'],
  m: { 'p2|0': 'Chuva / condição climática: alagado', 'p3|3': 'texto livre' }, ft: { 'p1|0': 2, 'p2|0': 1, 'p3|0': 1 } } };
const foto = (id, refs, h, extra = {}) => ({ id, dia: '2026-11-16', area: 'RECEBIMENTO', rota: 'ROTA 1', refs, porNome: 'JOAO DA SILVA', at: new Date(`2026-11-16T${h}:00`), mes: '2026-11', w: 1280, h: 960, ...extra });
const fotos = [
  foto('a', [`${sem}|p1|0`], '08:00', { fase: 'antes' }), foto('b', [`${sem}|p1|0`], '09:00', { fase: 'depois' }),
  foto('c', [`${sem}|p2|0`], '08:30'),                     // só vale para a não realizada: fica fora
  foto('d', [`${sem}|p1|0`, `${sem}|p2|0`], '10:00'),     // vale para as duas: entra só com a feita
  foto('e', [`${sem}|p3|0`], '11:00', { rota: 'ROTA 2' }), // extra
  foto('q', [`${sem}|QZ-1|0`], '12:00')                    // queda zero: não é atividade
];

test('relatório: só as fotos das atividades marcadas como feitas (Realizada ou Extra)', () => {
  const rel = FA.montarRelatorio({ semanas, plano, fotos: FA.doTipo(fotos, 'ativ'), de: '2026-11-16', ate: '2026-11-22', hoje: '2026-11-28' });
  const regs = FA.registrosFeitos(rel.grupos);
  const ids = regs.flatMap(g => g.fotos.map(f => f.id)).sort();
  assert.deepEqual(ids, ['a', 'b', 'd', 'e']);
  const d = regs.find(g => g.fotos.some(f => f.id === 'd'));
  assert.deepEqual(d.feitas.map(x => x.ativ), ['Limpeza do piso zero'], 'a não realizada (piso superior) não aparece');
  assert.equal(d.local, 'Casa de máquinas');
  // ordem por rota e as aberturas de rota
  const rotas = FA.rotasDosRegistros(regs);
  assert.deepEqual(rotas.map(r => r.rota), ['ROTA 1', 'ROTA 2']);
  assert.equal(rotas[0].fotos, 3);
  // grupo com mais de 4 fotos continua no slide seguinte
  const g5 = { ...regs[0], fotos: Array.from({ length: 5 }, (_, i) => ({ id: 'x' + i })) };
  const pags = FA.paginasRegistros([g5]);
  assert.equal(pags.length, 2); assert.deepEqual(pags.map(p => p.fotos.length), [4, 1]); assert.deepEqual(pags[1].parte, [2, 2]);
  assert.equal(FA.registrosFeitos([]).length, 0);
});

test('planilha: linhas das atividades, situação, motivo e fotos', () => {
  const L = LP.linhasAtividades({ semanas, plano, de: '2026-11-16', ate: '2026-11-22', hoje: '2026-11-18' });
  // até hoje (18/11): p1 R R P · p2 N R · p3 E (o N de quinta fica de fora)
  assert.equal(L.length, 6);
  const n = L.find(l => l.sit === 'N');
  assert.equal(n.motivo, 'Chuva / condição climática'); assert.equal(n.area, 'Recebimento'); assert.equal(n.dia, '2026-11-16');
  const c = LP.contar(L);
  assert.deepEqual([c.prog, c.R, c.N, c.P, c.E], [5, 3, 1, 1, 1]);
  assert.equal(c.cumpr, 3 / 5);
  assert.equal(c.pctFoto, 2 / 4, 'feitas com foto: p1 seg e p3 seg');
  assert.deepEqual(LP.contar(L, { rota: 'ROTA 2' }).E, 1);
  const L2 = LP.linhasAtividades({ semanas, plano, de: '2026-11-16', ate: '2026-11-22', hoje: '2026-11-28' });
  assert.equal(L2.find(l => l.sit === 'N' && l.rota === 'ROTA 2').motivo, 'Outro', 'texto livre conta como Outro');
  const F = LP.linhasFotos(fotos, { plano, semanas, de: '2026-11-16', ate: '2026-11-22' });
  assert.equal(F.length, 5, 'sem a foto da queda zero');
  assert.equal(F.find(x => x.hora === '10:00').atividades, 'Limpeza do piso zero');
  assert.equal(F.find(x => x.hora === '08:00').marca, 'Antes');
});

test('planilha: períodos e data do Excel', () => {
  const p = LP.periodosPlanilha('2026-11-28');
  assert.deepEqual(p.map(x => [x.id, x.de, x.ate]), [['sem', '2026-11-23', '2026-11-29'], ['ant', '2026-11-16', '2026-11-22'], ['mes', '2026-11-01', '2026-11-30'], ['mant', '2026-10-01', '2026-10-31']]);
  assert.equal(LP.periodosPlanilha('2027-01-05')[3].de, '2026-12-01');
  assert.equal(LP.serialExcel('2026-11-16'), 46342);
});

test('planilha .xlsx: painel com filtros, fórmulas, gráficos e abas', () => {
  const L = LP.linhasAtividades({ semanas, plano, de: '2026-11-16', ate: '2026-11-22', hoje: '2026-11-28' });
  const F = LP.linhasFotos(fotos, { plano, semanas, de: '2026-11-16', ate: '2026-11-22' });
  const d = { titulo: 'Planilha de limpeza · Pátio <&>', meta: ['x'], linhas: L, fotos: F, areasConj: ['RECEBIMENTO', 'PREPARAÇÃO'], de: '2026-11-16', ate: '2026-11-22', hoje: '2026-11-28' };
  const f = arquivosPlanilhaLimpeza(d);
  assert.match(f['xl/workbook.xml'], /name="Painel"[\s\S]*name="Atividades"[\s\S]*name="Fotos"[\s\S]*name="Listas" sheetId="4" state="hidden"/);
  assert.match(f['xl/workbook.xml'], /fullCalcOnLoad="1"/);
  const p = f['xl/worksheets/sheet1.xml'];
  // as duas caixas de escolha (área e rota) apontam para a aba Listas
  assert.match(p, /<dataValidation type="list"[^>]*sqref="C6"><formula1>Listas!\$A\$1:\$A\$3<\/formula1>/);
  assert.match(p, /<dataValidation type="list"[^>]*sqref="I6"><formula1>Listas!\$B\$1:\$B\$3<\/formula1>/);
  // números do painel são fórmulas com o valor já calculado (todas as áreas e rotas)
  assert.match(p, /<f>\(COUNTIFS\(Atividades!\$D\$\d+:\$D\$\d+,Listas!\$D\$1,Atividades!\$E\$\d+:\$E\$\d+,Listas!\$D\$2,Atividades!\$I\$\d+:\$I\$\d+,&quot;Realizada&quot;\)/);
  assert.match(p, /<conditionalFormatting/);
  assert.match(f['xl/worksheets/sheet4.xml'], /<f>IF\(Painel!\$C\$6=&quot;Todas as áreas&quot;,&quot;\*&quot;,Painel!\$C\$6\)<\/f>/);
  assert.match(f['xl/styles.xml'], /<dxfs count="\d+">/);
  assert.ok(f['xl/charts/chart5.xml'], '5 gráficos');
  assert.match(f['xl/worksheets/sheet2.xml'], /<autoFilter ref="A5:M\d+"\/>/);
  assert.match(f['docProps/core.xml'], /Pátio &lt;&amp;&gt;/);
  const bytes = montarPlanilhaLimpeza(d); assert.equal(bytes[0], 0x50); assert.equal(bytes[1], 0x4b);
  // sem atividades: abas com aviso, sem gráficos quebrados
  const v = arquivosPlanilhaLimpeza({ ...d, linhas: [], fotos: [] });
  assert.match(v['xl/worksheets/sheet2.xml'], /Nenhuma atividade/);
});
