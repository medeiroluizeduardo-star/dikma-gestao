// Testes da conta única de presença (public/contas/situacao.js) e das contas que dependem dela (hoje.js, aprovacao.js,
// acessos.js). Não precisa do emulador: node --test testes/situacao.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CODIGOS, SITS, NOMES_CODIGO, AUSENTE, AUSENCIA, PARCIAL, AUS_COBRIVEL, CODIGOS_LANC, JUS_CODS, CONTA, SIT_OPERACAO,
  textoOperacao, presente, situacaoDoDia, contagemDia, criarTurmaFicha, feriadosOperacao
} from '../public/contas/situacao.js';
import * as cal from '../public/contas/cal.js';
import * as presenca from '../public/ui/presenca.js';
import { NOMES_CODIGO as NOMES_PLANILHA } from '../public/contas/planilhas-adm.js';
import { criarEscala } from '../public/contas/escala.js';
import { listaAtrasadas, efetivoRota, coberturasDoDia, resumoAtividades, resumoSemana, JANELA_ATRASADAS } from '../public/contas/hoje.js';
import { listarAprov, contarPendentes, agruparAprov, historicoAprov, comHistorico, HIST_MAX } from '../public/contas/aprovacao.js';
import { resumoFerias, indiceDesligados, indiceAdmissao, resumoDesligados, indiceFerias } from '../public/contas/acessos.js';

// ---------- tabela única de códigos ----------
test('tabela de códigos: as listas antigas saem dela, com o mesmo conteúdo e a mesma ordem', () => {
  assert.deepEqual(SITS, [['P', 'Presente'], ['F', 'Folga'], ['FE', 'Férias'], ['AT', 'Atestado'], ['AF', 'Afastado'], ['TR', 'Treinamento'], ['FT', 'Falta'], ['ASO', 'ASO vencido'], ['DS', 'Desligado'], ['HE', 'Hora extra'], ['ATR', 'Atrasado'], ['SA', 'Saída antecipada'], ['AB', 'Abono'], ['SP', 'Suspensão']]);
  assert.deepEqual([...AUSENTE].sort(), ['AB', 'AF', 'ASO', 'AT', 'DS', 'F', 'FE', 'FT', 'SP', 'TR']);
  assert.deepEqual([...AUSENCIA].sort(), ['AB', 'AF', 'ASO', 'AT', 'FT', 'SP', 'TR']);
  assert.deepEqual([...PARCIAL].sort(), ['ATR', 'SA']);
  assert.deepEqual([...AUS_COBRIVEL].sort(), ['AF', 'ASO', 'AT', 'F', 'FE', 'FT', 'TR']);
  // Férias não se lança à mão (vem da ficha): fora da lista de lançar.
  assert.deepEqual(CODIGOS_LANC, ['P', 'F', 'FT', 'ASO', 'ATR', 'SA', 'AT', 'AB', 'HE', 'AF', 'TR', 'SP', 'DS']);
  assert.deepEqual(JUS_CODS, ['FT', 'ATR', 'SA', 'AT', 'AF', 'AB', 'SP', 'TR']);
  assert.deepEqual(CONTA, ['FT', 'ASO', 'ATR', 'SA', 'AT', 'AB', 'SP', 'HE']);
  assert.deepEqual(SIT_OPERACAO, { F: 'FOLGA', FE: 'FÉRIAS', AT: 'ATESTADO MÉDICO', AF: 'AFASTAMENTO (INSS)', TR: 'TREINAMENTO', FT: 'FALTA', ASO: 'ASO VENCIDO', DS: 'DESLIGADO', AB: 'ABONO', SP: 'SUSPENSÃO' });
  for (const c of ['P', 'HE', 'ATR', 'SA']) assert.equal(textoOperacao(c), null, c + ' = trabalhando');
  assert.equal(textoOperacao('XX'), 'OUTRO');
  // ausência de verdade é sempre ausente; parcial nunca é ausente
  for (const c of AUSENCIA) assert.ok(AUSENTE.has(c));
  for (const c of PARCIAL) assert.ok(!AUSENTE.has(c) && presente(c));
  assert.ok(!presente('') && !presente('DS') && presente('P') && presente('HE'));
  // cada código tem nome; quem pede justificativa tem nome no plural quando entra no resumo semanal
  for (const [c, x] of Object.entries(CODIGOS)) assert.ok(x.nome, c);
  for (const c of AUSENCIA) assert.ok(CODIGOS[c].plural, c);
});

test('tabela de códigos: os nomes antigos continuam exportados (cal, presenca, planilhas-adm)', () => {
  assert.equal(cal.SITS, SITS); assert.equal(cal.AUSENTE, AUSENTE); assert.equal(cal.AUSENCIA, AUSENCIA);
  assert.equal(presenca.CODIGOS_LANC, CODIGOS_LANC); assert.equal(presenca.JUS_CODS, JUS_CODS);
  assert.equal(NOMES_PLANILHA, NOMES_CODIGO);
  assert.equal(NOMES_CODIGO.SA, 'Saída antecipada');
});

// ---------- situação do dia ----------
// 4x4 (DDNN) turma A a partir de 01/10/2026 e 3x3 (DDN) turma I a partir de 01/10/2026
const E = criarEscala({ regimes: { '4x4': { turmas: { A: '2026-10-01', B: '2026-10-05' } }, '3x3': { turmas: { I: '2026-10-01', J: '2026-10-04' } } }, feriados: [{ data: '2026-11-20', desc: 'Consciência Negra' }] }, {},
  feriadosOperacao({ feriados: [{ data: '2026-11-02', desc: 'Finados', semOp: true }, { data: '2026-11-15', desc: 'República', semOp: false }, { data: '2026-10-12', desc: 'Padroeira' }] }));
const base = { escala: E };

test('situacaoDoDia: 4x4 pela letra (2 dias, 2 noites, 4 de folga)', () => {
  const p = { id: 'C1', nome: 'Ana', regime: 'TURNO 4X4', turma: 'A' };
  const dia = d => situacaoDoDia(p, d, base);
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => dia(`2026-10-0${n}`).v), ['P', 'P', 'P', 'P', 'F', 'F', 'F', 'F', 'P']);
  assert.equal(dia('2026-10-01').periodo, 'D'); assert.equal(dia('2026-10-03').periodo, 'N');
  assert.equal(dia('2026-10-05').por, 'escala'); assert.equal(dia('2026-10-05').auto, true);
  assert.match(dia('2026-10-05').motivo, /turma A/);
});

test('situacaoDoDia: 3x3 pela letra (2 dias, 1 noite, 3 de folga)', () => {
  const p = { id: 'B1', nome: 'Bia', regime: '3X3', turma: 'I' };
  const r = ['2026-10-01', '2026-10-02', '2026-10-03', '2026-10-04', '2026-10-05', '2026-10-06', '2026-10-07'].map(d => situacaoDoDia(p, d, base));
  assert.deepEqual(r.map(x => x.v), ['P', 'P', 'P', 'F', 'F', 'F', 'P']);
  assert.deepEqual(r.slice(0, 3).map(x => x.periodo), ['D', 'D', 'N']);
});

test('situacaoDoDia: administrativo folga no fim de semana e nos feriados (os da Operação só com "sem operação")', () => {
  const p = { id: 'C2', nome: 'Caio', regime: 'ADMINISTRATIVO' };
  const v = d => situacaoDoDia(p, d, base).v;
  assert.equal(v('2026-10-28'), 'P'); // quarta
  assert.equal(v('2026-10-31'), 'F'); // sábado
  assert.equal(v('2026-11-02'), 'F'); // feriado da Operação sem operação
  assert.equal(v('2026-11-20'), 'F'); // feriado de Escalas e turnos
  assert.equal(v('2026-10-12'), 'P'); // feriado da Operação sem "sem operação": trabalha (mesma regra do eqcalc)
  assert.equal(situacaoDoDia(p, '2026-11-02', base).motivo, 'Finados');
  assert.equal(situacaoDoDia(p, '2026-10-28', base).periodo, '');
});

test('situacaoDoDia: férias, lançamento e a ordem entre eles', () => {
  const p = { id: 'C3', nome: 'Dora', mat: '77', regime: 'ADMINISTRATIVO' };
  const ferias = indiceFerias([{ mat: '77', nome: 'DORA', inicio: '2026-10-26', termino: '2026-11-04' }]);
  const lanc = { 'C3|2026-10-27': 'HE' };
  const f = { ...base, ferias, lancado: (x, d) => lanc[x.id + '|' + d] };
  assert.deepEqual(situacaoDoDia(p, '2026-10-26', f), { v: 'FE', auto: true, por: 'ferias', periodo: '' });
  assert.equal(situacaoDoDia(p, '2026-10-27', f).v, 'HE'); // o lançado vale mais
  assert.equal(situacaoDoDia(p, '2026-10-27', f).por, 'lancado');
  assert.equal(situacaoDoDia(p, '2026-10-31', f).v, 'FE'); // férias vale mais que o fim de semana
  assert.equal(situacaoDoDia(p, '2026-11-05', f).v, 'P');
});

test('situacaoDoDia: antes da admissão a pessoa fica fora do quadro (nem o lançado vale)', () => {
  const fichas = [{ mat: '0702', nome: 'Nova Pessoa', adm: '2026-12-01' }, { mat: '', nome: 'Sem Matrícula', adm: '2026-11-20' }, { mat: '703', nome: 'Data Ruim', adm: '01/12/2026' }];
  const adm = indiceAdmissao(fichas);
  assert.equal(adm({ mat: '702' }), '2026-12-01'); // matrícula com zero à esquerda
  assert.equal(adm({ mat: '999', nome: 'Nova Pessoa' }), ''); // com matrícula, não procura pelo nome
  assert.equal(adm({ nome: 'sem matricula' }), '2026-11-20');
  assert.equal(adm({ mat: '703' }), ''); // data fora do formato é ignorada
  const f = { ...base, admitidoEm: adm };
  const p = { id: 'C9', nome: 'NOVA PESSOA', mat: '702', regime: 'ADM' };
  assert.deepEqual(situacaoDoDia(p, '2026-11-28', f), { v: 'DS', auto: true, por: 'admissao', periodo: '' });
  assert.equal(situacaoDoDia(p, '2026-11-28', { ...f, lancado: () => 'P' }).por, 'admissao');
  assert.equal(situacaoDoDia(p, '2026-12-01', f).v, 'P');
  assert.equal(contagemDia([p], '2026-11-30', f).quadro, 0);
  assert.equal(contagemDia([p], '2026-12-02', f).presentes, 1);
});

test('situacaoDoDia: demissão na ficha vira DS automático a partir da data', () => {
  const fichas = [{ mat: '501', nome: 'Érico Lima', dem: '2026-10-20' }, { mat: '', nome: 'Sem Matrícula', dem: '2026-10-10' }];
  const dem = indiceDesligados(fichas);
  const f = { ...base, desligadoEm: dem };
  const p = { id: 'C4', nome: 'ERICO LIMA', mat: '501', regime: 'ADM' };
  assert.equal(situacaoDoDia(p, '2026-10-19', f).v, 'P');
  assert.deepEqual(situacaoDoDia(p, '2026-10-20', f), { v: 'DS', auto: true, por: 'desligado', periodo: '' });
  assert.equal(situacaoDoDia(p, '2026-10-24', f).v, 'DS'); // sábado: desligado, não folga
  assert.equal(situacaoDoDia({ nome: 'sem matricula' }, '2026-10-12', f).v, 'DS'); // sem matrícula: pelo nome
  assert.equal(situacaoDoDia({ ...p, id: 'X' }, '2026-10-21', { ...f, lancado: () => 'HE' }).v, 'HE'); // o lançado ainda vale mais
  assert.deepEqual(resumoDesligados([...fichas, { nome: 'Ativo', dem: null }]).map(x => x.nome), ['Sem Matrícula', 'Érico Lima']);
});

test('situacaoDoDia: turma pela ficha quando a pessoa não tem letra (uma regra só)', () => {
  const p = { id: 'C5', nome: 'José  da Silva', regime: '4x4', turma: '' };
  assert.equal(situacaoDoDia(p, '2026-10-05', base).v, 'P');
  assert.equal(situacaoDoDia(p, '2026-10-05', base).semTurma, true);
  const turmaFicha = criarTurmaFicha([{ nome: 'JOSE DA SILVA', turma: 'A' }], [{ nome: 'José da Silva', turma: 'B', escala: '4x4' }]);
  assert.equal(turmaFicha('José da Silva'), 'A'); // a ficha vale mais que o cadastro da Operação
  const f = { ...base, turmaFicha };
  assert.equal(situacaoDoDia(p, '2026-10-05', f).v, 'F');
  assert.equal(situacaoDoDia({ ...p, turma: 'B' }, '2026-10-05', f).v, 'P'); // com letra própria, vale a dela
  assert.equal(criarTurmaFicha([], [{ nome: 'Op', turma: 'C', escala: 'ADM' }])('Op'), ''); // operador fora do 4x4 não dá turma
});

test('situacaoDoDia: dia futuro sem lançamento fica vazio quando pedido (folha de frequência)', () => {
  const p = { id: 'C6', nome: 'Edu', regime: 'ADM' };
  assert.equal(situacaoDoDia(p, '2026-10-28', { ...base, hoje: '2026-10-27' }).v, '');
  assert.equal(situacaoDoDia(p, '2026-10-27', { ...base, hoje: '2026-10-27' }).v, 'P');
  assert.equal(situacaoDoDia(p, '2026-10-31', { ...base, hoje: '2026-10-27' }).v, 'F');
});

// ---------- contagem do dia ----------
test('contagemDia: quadro, folga, férias, escalados, ausentes e presentes', () => {
  const ps = ['P', 'F', 'Fl', 'FE', 'FT', 'AT', 'ATR', 'HE', 'DS', 'SA', ''].map((v, i) => ({ id: 'X' + i, v }));
  const sitDe = p => (p.v === 'Fl' ? { v: 'F', por: 'lancado' } : p.v === 'P' || p.v === 'HE' ? { v: p.v, periodo: p.v === 'P' ? 'D' : 'N' } : { v: p.v });
  const r = contagemDia(ps, '2026-10-27', { sitDe });
  assert.equal(r.desligados, 1);
  assert.equal(r.quadro, 10);
  assert.equal(r.folga, 2); // da escala e lançada
  assert.equal(r.ferias, 1);
  assert.equal(r.escalados, 7);
  assert.equal(r.ausentes, 2);
  assert.equal(r.presentes, 4); // P, ATR, HE, SA (o vazio é dia futuro: escalado, ainda sem presença)
  assert.equal(r.parciais, 2);
  assert.deepEqual(r.porCodigo, { FT: 1, AT: 1, ATR: 1, SA: 1 });
  assert.deepEqual(r.periodo, { D: 1, N: 1 });
});

test('contagemDia: sem sitDe usa a situacaoDoDia (mesmo número em qualquer tela)', () => {
  const ps = [{ id: 'A', nome: 'A', regime: '4x4', turma: 'A' }, { id: 'B', nome: 'B', regime: '4x4', turma: 'B' }, { id: 'C', nome: 'C', regime: 'ADM' }];
  const lanc = { 'C|2026-10-02': 'FT' };
  const r = contagemDia(ps, '2026-10-02', { ...base, lancado: (p, d) => lanc[p.id + '|' + d] });
  assert.deepEqual([r.quadro, r.folga, r.escalados, r.ausentes, r.presentes], [3, 1, 2, 1, 1]);
});

// ---------- contas que usam a situação ----------
test('efetivoRota: disponíveis com as coberturas e déficit (Dimensionamento = Meu dia = aviso)', () => {
  const r = { area: 'RECEBIMENTO', rota: 'RECEBIMENTO', ef: 3, carga: 30 };
  const cs = [{ id: 'C1' }, { id: 'C2' }, { id: 'C3' }];
  const sit = { C1: { v: 'P' }, C2: { v: 'FT' }, C3: { v: 'P' } };
  const sem = efetivoRota(r, { cs, prog: 30, sitDe: c => sit[c.id] });
  assert.deepEqual([sem.disp, sem.nec, sem.deficit], [2, 3, true]);
  const cob = coberturasDoDia({ 'C2|2026-10-28': 'C9', 'C2|2026-10-29': 'C8' }, '2026-10-28');
  assert.deepEqual(cob, [{ aus: 'C2', sub: 'C9' }]);
  const com = efetivoRota(r, { cs, prog: 30, sitDe: c => sit[c.id], cob, subOk: s => s === 'C9' });
  assert.deepEqual([com.disp, com.deficit], [3, false]);
  // quem sai desta rota para cobrir outra, sai daqui
  const sai = efetivoRota(r, { cs, prog: 30, sitDe: c => sit[c.id], cob: [{ aus: 'Z1', sub: 'C1' }] });
  assert.equal(sai.disp, 1);
  // GESTÃO nunca entra como déficit
  assert.equal(efetivoRota({ ...r, rota: 'GESTÃO', carga: 0 }, { cs, prog: 1, sitDe: c => sit[c.id] }).deficit, false);
});

test('resumoAtividades: déficit de amanhã considera a cobertura gravada', () => {
  const hoje = '2026-10-27', amanha = '2026-10-28', ini = '2026-10-26';
  const doc = { area: 'RECEBIMENTO', ini, ids: ['R1'], s: { R1: 'PPPPPPP' } };
  const d = {
    areas: ['RECEBIMENTO'], plano: [{ id: 'R1', rota: 'REC' }], semanas: { ['RECEBIMENTO|' + ini]: doc }, hoje,
    colabs: [{ id: 'C1', area: 'RECEBIMENTO', rota: 'REC' }, { id: 'C2', area: 'RECEBIMENTO', rota: 'REC' }, { id: 'C9', area: 'PREPARAÇÃO', rota: 'X' }],
    sit: { ['C2|' + amanha]: 'FT' }, rotas: [{ area: 'RECEBIMENTO', rota: 'REC', ef: 2, carga: 1 }]
  };
  assert.equal(resumoAtividades(d).deficit.length, 1);
  assert.equal(resumoAtividades({ ...d, cob: { ['C2|' + amanha]: 'C9' } }).deficit.length, 0);
  assert.equal(resumoAtividades({ ...d, cob: { ['C2|' + amanha]: 'bateria:B3' } }).deficit.length, 0); // substituto de outro conjunto
});

test('atrasadas: janela fixa de 60 dias, a mesma no menu, em Pendências e no Meu dia', () => {
  assert.equal(JANELA_ATRASADAS, 60);
  const hoje = '2026-10-27';
  const sem = (ini, s) => ({ id: 'A|' + ini, area: 'A', ini, ids: ['X'], s: { X: s } });
  const semanas = { a: sem('2026-08-24', 'PPPPPPP'), b: sem('2026-10-26', 'PPPPPPP'), c: sem('2026-06-01', 'PPPPPPP'), d: { ...sem('2026-10-19', 'RRRRRRR'), area: 'B' } };
  const l = listaAtrasadas(semanas, { hoje });
  // 24/08 a 27/08 ficam fora (antes de 28/08); 28 a 30/08 entram; 26/10 entra; hoje e junho não
  assert.deepEqual(l.map(x => x.dt), ['2026-08-28', '2026-08-29', '2026-08-30', '2026-10-26']);
  assert.equal(listaAtrasadas(semanas, { hoje, areas: ['B'] }).length, 0);
  assert.equal(resumoAtividades({ areas: ['A'], plano: [], semanas, colabs: [], sit: {}, rotas: [], hoje }).atrasadas, 4);
});

test('Meu dia: atrasadas dos últimos 7 dias em destaque, por rota, e o total de 60 dias como detalhe', () => {
  const hoje = '2026-10-27';
  const plano = [{ id: 'X', rota: 'R1' }, { id: 'Y', rota: 'R2' }];
  const semanas = { a: { id: 'A|2026-08-31', area: 'A', ini: '2026-08-31', ids: ['X', 'Y'], d: ['PPPPPPP', 'PPPPPPP'] }, b: { id: 'A|2026-10-19', area: 'A', ini: '2026-10-19', ids: ['X', 'Y'], d: ['___PPPP', '______P'] } };
  const r = resumoAtividades({ areas: ['A'], plano, semanas, colabs: [], sit: {}, rotas: [], hoje });
  assert.equal(r.atrasadas, 19); // 14 de setembro + 5 da semana de 19/10
  assert.equal(r.atrasadasRecentes, 5); // 20/10 em diante: X em 22 a 25/10, Y em 25/10
  assert.deepEqual(r.atrasadasRotas, [{ area: 'A', rota: 'R1', n: 4 }, { area: 'A', rota: 'R2', n: 1 }]);
  // sem nenhuma recente: as rotas contam a janela toda
  const so = resumoAtividades({ areas: ['A'], plano, semanas: { a: semanas.a }, colabs: [], sit: {}, rotas: [], hoje });
  assert.equal(so.atrasadasRecentes, 0);
  assert.deepEqual(so.atrasadasRotas.map(x => x.n), [7, 7]);
});

test('aprovação: a mesma lista no app e no Meu dia, ignorando atividade fora do plano', () => {
  const doc = { id: 'A|2026-10-19', area: 'A', ini: '2026-10-19', ids: ['X', 'Y'], d: ['RRR____', 'R______'], m: {} };
  const aprov = { 'A|2026-10-19': { 'X|0': { s: 'A', c: 'R' } } };
  const l = listarAprov({ [doc.id]: doc }, aprov, ['A'], '2026-10-27');
  assert.deepEqual(l.pend.map(x => x.pid + '|' + x.k), ['X|1', 'X|2', 'Y|0']);
  assert.equal(contarPendentes({ [doc.id]: doc }, aprov, ['A'], '2026-10-27', 'pend', pid => pid === 'X'), 2);
});

test('resumo semanal conta as mesmas ausências do Balanço (inclui treinamento e abono)', () => {
  const ini = '2026-10-19';
  const r = resumoSemana({ areas: ['A'], semanas: {}, colabs: [{ id: 'C1', area: 'A' }], sit: { 'C1|2026-10-19': 'FT', 'C1|2026-10-20': 'TR', 'C1|2026-10-21': 'AB', 'C1|2026-10-22': 'ATR' } }, ini);
  assert.deepEqual(r.aus, { FT: 1, TR: 1, AB: 1 });
});

test('resumo de férias: de 2 meses antes a 6 meses depois de hoje', () => {
  const l = [{ nome: 'A', inicio: '2026-07-01', termino: '2026-07-30' }, { nome: 'B', inicio: '2026-08-10', termino: '2026-08-20' }, { nome: 'C', inicio: '2027-04-25', termino: '2027-05-10' }, { nome: 'D', inicio: '2027-05-01', termino: '2027-05-10' }, { nome: 'E', inicio: '', termino: '2026-10-01' }];
  assert.deepEqual(resumoFerias(l, '2026-10-27').map(x => x.nome), ['B', 'C']);
});

// Aprovação: a fila agrupada por dia (mais antigo primeiro) e rota, com as contas de realizadas, não realizadas e extras.
test('agruparAprov junta por dia e rota, mais antigo primeiro', () => {
  const g = agruparAprov([
    { dt: '2026-11-03', area: 'B', rota: 'Rota 2', c: 'R' },
    { dt: '2026-11-02', area: 'A', rota: 'Rota 1', c: 'N' },
    { dt: '2026-11-03', area: 'A', rota: 'Rota 1', c: 'E' },
    { dt: '2026-11-03', area: 'B', rota: 'Rota 2', c: 'N' },
    { dt: '2026-11-03', area: 'A', rota: 'Rota 1', c: 'R' },
  ]);
  assert.deepEqual(g.map(d => [d.dt, d.n, d.rotas.length]), [['2026-11-02', 1, 1], ['2026-11-03', 4, 2]]);
  const [r1, r2] = g[1].rotas;
  assert.deepEqual([r1.key, r1.n, r1.R, r1.N, r1.E], ['2026-11-03|A|Rota 1', 2, 1, 0, 1]);
  assert.deepEqual([r2.key, r2.n, r2.R, r2.N, r2.E, r2.itens.length], ['2026-11-03|B|Rota 2', 2, 1, 1, 0, 2]);
  assert.deepEqual(agruparAprov([]), []);
});

// ---------- turno: a escala da turma manda nos dias futuros ----------
test('turno: F e P gravados adiantado (planilha) não valem depois de hoje; ocorrências de verdade valem', () => {
  const E = criarEscala({ regimes: { '4x4': { turmas: { D: '2026-11-18' } } } });
  const pes = { id: 'C1', nome: 'FULANO DE TAL', regime: 'TURNO 4X4', turma: 'D' };
  const grav = { '2026-12-04': 'F', '2026-11-30': 'P', '2026-12-05': 'AT', '2026-11-22': 'F', '2026-12-12': 'F' };
  const f = { lancado: (_p, d) => grav[d] || '', escala: E, hoje: '2026-11-23', turnoDesde: '2026-11-23' };
  // 04/12 é dia de trabalho da turma D (ciclo 4x4 a partir de 18/11): o F gravado não vale
  assert.equal(situacaoDoDia(pes, '2026-12-04', f).por, 'padrao');
  assert.equal(situacaoDoDia(pes, '2026-12-04', f).periodo, 'D');
  // 30/11 é folga da turma: o P gravado não vale, fica a folga da escala
  assert.equal(situacaoDoDia(pes, '2026-11-30', f).por, 'escala');
  // atestado gravado continua valendo
  assert.equal(situacaoDoDia(pes, '2026-12-05', f).v, 'AT');
  // dia passado: o lançado vale (é o que aconteceu)
  assert.equal(situacaoDoDia(pes, '2026-11-22', f).por, 'lancado');
  // administrativo: nada muda (sábado com F gravado continua o lançado)
  const adm = { ...pes, regime: 'ADMINISTRATIVO', turma: '' };
  assert.equal(situacaoDoDia(adm, '2026-12-12', f).por, 'lancado');
  // sem turnoDesde, comportamento antigo
  assert.equal(situacaoDoDia(pes, '2026-12-04', { ...f, turnoDesde: undefined }).por, 'lancado');
});

test('fotos do local: aprovação das atividades (supervisor) separada da validação das fotos (técnico de processo)', async () => {
  const { aprovacaoAtividadesLocal, validacaoFotosLocal } = await import('../public/contas/aprovacao.js');
  assert.equal(aprovacaoAtividadesLocal([]), null);
  assert.equal(aprovacaoAtividadesLocal([{ est: null }]), null);
  assert.deepEqual(aprovacaoAtividadesLocal([{ est: 'pend' }, { est: null }]), { tom: 'neu', texto: 'Aguardando a aprovação do supervisor' });
  assert.equal(aprovacaoAtividadesLocal([{ est: 'ok', a: { nome: 'Ana', em: '2026-12-07T15:20:00.000Z' } }, { est: 'pend' }]).texto, 'Aprovadas 1 de 2 (faltam 1)');
  const ok = aprovacaoAtividadesLocal([{ est: 'ok', a: { nome: 'Ana', em: '2026-12-07T15:20:00.000Z' } }, { est: 'ok', a: { nome: 'Bia', em: '2026-12-07T16:05:00.000Z' } }]);
  assert.deepEqual(ok, { tom: 'ok', texto: 'Aprovadas · Bia em 07/12 13:05' });
  assert.equal(aprovacaoAtividadesLocal([{ est: 'ok', a: {} }, { est: 'dev', a: { nome: 'Caio', mot: 'foto errada' } }]).texto, 'Reprovada por Caio: foto errada');
  assert.equal(validacaoFotosLocal([]), null);
  assert.deepEqual(validacaoFotosLocal([null, undefined]), { tom: 'neu', texto: 'Aguardando a validação do técnico de processo' });
  assert.equal(validacaoFotosLocal([{ nome: 'Edu', em: '2026-12-07T15:20:00.000Z' }, null]).texto, 'Validadas em parte: 1 de 2 atividades (faltam 1)');
  assert.deepEqual(validacaoFotosLocal([{ nome: 'Edu', em: '2026-12-07T15:20:00.000Z' }]), { tom: 'ok', texto: 'Validadas · Edu em 07/12 12:20' });
  assert.deepEqual(validacaoFotosLocal([{ nome: 'Edu', em: '2026-12-07T15:20:00.000Z' }, { s: 'R', nome: 'Edu', em: '2026-12-07T15:30:00.000Z', mot: 'não mostra o local' }]), { tom: 'bad', texto: 'Não validadas · Edu em 07/12 12:30: não mostra o local' });
});

test('ASO vencido: não trabalha, pede substituto e conta como falta (Medição)', async () => {
  const { FALTA_COD } = await import('../public/contas/medicao.js');
  const { grupoCod } = await import('../public/contas/ponto.js');
  assert.ok(!presente('ASO') && AUSENCIA.has('ASO') && AUS_COBRIVEL.has('ASO'));
  assert.ok(FALTA_COD.ASO);
  assert.equal(grupoCod('ASO'), grupoCod('FT')); // ponto com falta e escala com ASO vencido batem
});

test('declaração lançada num dia de AT aparece como DC (as contas continuam AT)', async () => {
  const { ehDeclaracao, siglaDe, nomeSitDe, CONTA_DECL } = await import('../public/contas/situacao.js');
  assert.ok(ehDeclaracao({ cod: 'AT', mot: 'Declaração de comparecimento' }));
  assert.ok(!ehDeclaracao({ cod: 'AT', mot: 'Atestado médico' }));
  assert.ok(!ehDeclaracao({ cod: 'AT' }), 'AT de um toque, ainda sem documento, é atestado');
  assert.ok(!ehDeclaracao({ cod: 'ATR', mot: 'Declaração de comparecimento' }), 'atraso com declaração continua atraso');
  assert.equal(siglaDe({ v: 'AT', decl: true }), 'DC'); assert.equal(siglaDe({ v: 'AT' }), 'AT');
  assert.equal(nomeSitDe({ v: 'AT', decl: true }), 'Declaração');
  assert.equal(CONTA_DECL[CONTA_DECL.indexOf('AT') + 1], 'DC');
});

test('aprovação unificada no Apontar: lista das aprovadas e histórico das decisões com quem decidiu', () => {
  const doc = { id: 'A|2026-10-19', area: 'A', ini: '2026-10-19', ids: ['X', 'Y'], d: ['RP_____', 'N______'], m: { 'Y|0': 'Chuva' } };
  const aprov = { 'A|2026-10-19': {
    'X|0': { s: 'A', c: 'R', nome: 'Sup', em: '2026-10-20T12:00:00Z', mot: 'antigo', h: [{ s: 'D', c: 'P', ant: 'R', nome: 'Tec', em: '2026-10-19T20:00:00Z', mot: 'sem foto' }] },
    'X|1': { s: 'D', c: 'P', ant: 'R', nome: 'Sup', em: '2026-10-21T09:00:00Z', mot: 'não foi feita' }
  } };
  const vf = { 'A|2026-10-19': { 'X|0': { nome: 'Tec', em: '2026-10-20T13:00:00Z' } } };
  const l = listarAprov({ [doc.id]: doc }, aprov, ['A'], '2026-10-27');
  assert.deepEqual(l.ok.map(x => x.pid + '|' + x.k), ['X|0']);
  assert.deepEqual(l.dev.map(x => x.pid + '|' + x.k), ['X|1']);
  assert.deepEqual(l.pend.map(x => x.pid + '|' + x.k), ['Y|0']);
  const h = historicoAprov({ [doc.id]: doc }, aprov, vf, ['A']);
  assert.deepEqual(h.map(x => x.tipo + ' ' + x.pid + '|' + x.k + ' ' + x.nome), ['D X|1 Sup', 'VF X|0 Tec', 'A X|0 Sup', 'D X|0 Tec']);
  assert.equal(h.find(x => x.tipo === 'A').mot, '', 'motivo antigo que ficou no registro não aparece na aprovação');
  assert.equal(h[0].c, 'R', 'reprovada mostra como o líder tinha apontado');
  assert.equal(historicoAprov({ [doc.id]: doc }, aprov, vf, ['B']).length, 0, 'só as áreas pedidas');
});

test('histórico da aprovação: guarda as decisões anteriores, até o limite', () => {
  assert.deepEqual(comHistorico({ s: 'A', em: '2' }, null), { s: 'A', em: '2' });
  const r = comHistorico({ s: 'A', em: '3' }, { s: 'D', em: '2', mot: 'x', h: [{ s: 'A', em: '1' }] });
  assert.deepEqual(r.h, [{ s: 'A', em: '1' }, { s: 'D', em: '2', mot: 'x' }]);
  let x = null; for (let i = 0; i < 10; i++) x = comHistorico({ s: 'A', em: String(i) }, x);
  assert.equal(x.h.length, HIST_MAX); assert.equal(x.h[HIST_MAX - 1].em, '8');
});
