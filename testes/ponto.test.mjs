// Folha de ponto (contas/ponto.js): ler o relatório do Senior, traduzir as situações e comparar com a Escala do dia.
// Linhas inventadas no formato do relatório "Apuração Colaborador" (nenhum dado real).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tirarAntesDaAdmissao, codLider, deLider, pontoParaLider, difsLider, sitsDe, sitsTexto, lerApuracao, resumoDia, compararDia, pontoParaBanco, diferencasDoDia, numerosDoDia, resumoPessoaPonto, minutos, tipoSenior, difHE, EXPLICA, TIPOS_DIF, catSenior, extratoDia, SIT_PONTO, pontoParaMedicao, medDia, novaValidacao, validacaoDe, semValidacao, textoValidacao, LADO_VAL, pontoMudou } from '../public/contas/ponto.js';

const LINHAS = [
  ['Apuração Colaborador'], [1, 'EMPRESA EXEMPLO'], ['Pag.:', 1], [],
  ['Período:', '20/12/2026', 'a', '03/01/2027'], ['Escala', 'Turma', 'Horário'], [], ['Situações Apuradas', 'Observações'], ['Dia              Marcações'],
  [1001, 'PESSOA UM'],
  [117, 1, 24, '07:00 11:00 12:00 17:00'],
  ['30/12', 'Qua', '07:57 11:00 12:00 17:00', 1, 'Trabalhando', '008:03'],
  [null, null, null, 103, 'Atraso', '000:57'],
  ['31/12', 'Qui', '', 123, 'Faltas - Apuração', '009:00'],
  ['HRAP001.APU  -  02/01/2027  -  10:07:06        EMPRESA EXEMPLO       Usuário: x'],
  ['Apuração Colaborador'], ['Dia              Marcações'],
  [1001, 'PESSOA UM'],
  [117, 1, 9999, null],
  ['02/01', 'Sáb', '06:00 11:00 12:00 15:00', 308, 'Horas Extras 120%', '008:00'],
  ['Total Colaborador:'],
  [2002, 'PESSOA DOIS'],
  [117, 1, 24, '07:00 11:00 12:00 17:00'],
  ['30/12', 'Qua', '', 14, 'Atestado', '009:00'],
  ['31/12', 'Qui', '07:00 11:00', 999, 'Marcações Inválidas', '000:00'],
  [3003, 'OUTRA UNIDADE'],
  ['30/12', 'Qua', '07:00 11:00 12:00 17:00', 1, 'Trabalhando', '009:00']
];

test('lê período, geração, pessoas (mesmo depois da quebra de página) e o ano de cada dia', () => {
  const l = lerApuracao(LINHAS);
  assert.equal(l.ini, '2026-12-20'); assert.equal(l.fim, '2027-01-03'); assert.equal(l.gerado, '2027-01-02'); assert.equal(l.hora, '10:07');
  assert.equal(l.pessoas.size, 3);
  const um = l.pessoas.get('1001');
  assert.deepEqual(Object.keys(um.dias).sort(), ['2026-12-30', '2026-12-31', '2027-01-02']);
  assert.deepEqual(um.dias['2026-12-30'].s, [[1, 483], [103, 57]]);
  assert.equal(um.dias['2026-12-30'].pv, '07:00 11:00 12:00 17:00');
  assert.equal(um.dias['2027-01-02'].pv, 'folga');
});

test('traduz o dia do ponto para o código do sistema', () => {
  const l = lerApuracao(LINHAS); const um = l.pessoas.get('1001').dias; const dois = l.pessoas.get('2002').dias;
  assert.equal(resumoDia(um['2026-12-30']).cod, 'ATR');
  assert.equal(resumoDia(um['2026-12-31']).cod, 'FT');
  const he = resumoDia(um['2027-01-02']); assert.equal(he.cod, 'HE'); assert.equal(he.he, 480);
  assert.equal(resumoDia(dois['2026-12-30']).cod, 'AT');
  assert.equal(resumoDia(dois['2026-12-31']).conf, true);
  assert.equal(minutos('010:39'), 639);
  assert.deepEqual(sitsDe(sitsTexto([[1, 483], [777, 30, 'Nova: situação']])), [[1, 483], [777, 30, 'Nova  situação']]); assert.equal(tipoSenior(777, 'Horas Extras 150%'), 'he');
});

test('compara com a Escala do dia', () => {
  const P = { cod: 'P' }, FT = { cod: 'FT' };
  assert.equal(compararDia(P, { v: 'P', auto: true }), null);
  assert.equal(compararDia(FT, { v: 'P', auto: true }).tipo, 'faltaPonto');
  assert.equal(compararDia(P, { v: 'FT' }).tipo, 'veioPonto');
  assert.equal(compararDia(null, { v: 'P', auto: true }).tipo, 'semRegistro');
  assert.equal(compararDia(null, { v: 'F', auto: true }), null);
  assert.equal(compararDia({ cod: 'AT' }, { v: 'FT' }).tipo, 'diferente');
  assert.equal(compararDia({ cod: 'ATR' }, { v: 'P' }).nivel, 'detalhe');
  assert.equal(compararDia({ cod: 'AB' }, { v: 'F', auto: true }), null);
  assert.equal(compararDia({ cod: 'P', conf: true }, { v: 'P' }).tipo, 'conferir');
  // dia parcial (o da geração): só quem não bateu a entrada
  assert.equal(compararDia({ cod: 'SA', b: '07:00' }, { v: 'P' }, { parcial: true }), null);
  assert.equal(compararDia(null, { v: 'P' }, { parcial: true }).tipo, 'semEntrada');
  assert.equal(compararDia(null, { v: 'F' }, { parcial: true }), null);
});

test('para o banco: só as matrículas do sistema e só os dias pedidos; diferenças e números do dia', () => {
  const l = lerApuracao(LINHAS);
  const r = pontoParaBanco(l, new Set(['1001', '2002']), { desde: '2026-12-31', ate: '2027-01-02' });
  assert.equal(r.ligadas, 2); assert.equal(r.fora, 1);
  assert.deepEqual(Object.keys(r.dias).sort(), ['2026-12-31', '2027-01-02']);
  assert.ok(!('3003' in r.dias['2026-12-31'].p));
  assert.equal(r.dias['2026-12-31'].p['1001'].s, '123:540'); // texto: o banco não guarda lista dentro de lista
  const doc = r.dias['2026-12-31'];
  const ps = [{ mat: '1001', nome: 'PESSOA UM', sis: { v: 'P', auto: true } }, { mat: '2002', nome: 'PESSOA DOIS', sis: { v: 'P' } }, { mat: '', nome: 'SEM MAT', sis: { v: 'P' } }, { mat: '4004', nome: 'FORA DO PONTO', sis: { v: 'P', auto: true } }];
  const d = diferencasDoDia(ps, doc);
  assert.deepEqual(d.map(x => [x.mat, x.dif.tipo]), [['1001', 'faltaPonto'], ['4004', 'semRegistro'], ['2002', 'conferir']]);
  assert.deepEqual(diferencasDoDia(ps, null), []);
  const n = numerosDoDia(doc); assert.equal(n.FT, 1); assert.equal(n.conf, 1); assert.equal(n.pessoas, 2);
  const t = resumoPessoaPonto(r.dias, '1001'); assert.equal(t.FT, 1); assert.equal(t.he, 480); assert.equal(t.trab, 1);
  // dia parcial não entra no resumo da competência
  r.dias['2027-01-02'].parcial = true; assert.equal(resumoPessoaPonto(r.dias, '1001').he, 0);
});

test('para o líder: só o código e a entrada, por conjunto; diferenças da equipe', () => {
  const l = lerApuracao(LINHAS);
  assert.equal(codLider(l.pessoas.get('1001').dias['2026-12-30']), 'ATR|07:57');
  assert.equal(codLider(l.pessoas.get('2002').dias['2026-12-31']), 'P|07:00|c');
  assert.deepEqual(deLider('FT|'), { cod: 'FT', e: '', conf: false });
  const pl = pontoParaLider(l, { patio: new Set(['1001']), bateria: new Set(['2002']), sinter: new Set() }, { desde: '2026-12-30', ate: '2027-01-02' });
  assert.deepEqual(Object.keys(pl).sort(), ['bateria', 'patio']);
  assert.deepEqual(pl.patio.d, { '2026-12-30': { 1001: 'ATR|07:57' }, '2026-12-31': { 1001: 'FT|' } });
  assert.equal(pl.patio.todos, '1001');
  const ps = [{ id: 'C1', mat: '1001', nome: 'PESSOA UM', area: 'A' }, { id: 'C9', mat: '9999', nome: 'FORA DO ARQUIVO', area: 'A' }];
  const sis = { 'C1|2026-12-31': { v: 'P', auto: false }, 'C1|2026-12-30': { v: 'P' }, 'C9|2026-12-31': { v: 'P' } };
  const d = difsLider(ps, pl.patio, { sitDe: (c, dt) => sis[c.id + '|' + dt] || { v: 'F', auto: true }, resposta: k => (k === 'C1|2026-12-30' ? { ok: 'escala' } : null), hoje: '2027-01-02' });
  // 30/12 é atraso × presente (só detalhe: não vai ao líder); 31/12 é falta × presente; quem não está no arquivo fica de fora
  assert.deepEqual(d.map(x => [x.chave, x.dif.tipo]), [['C1|2026-12-31', 'faltaPonto']]);
  assert.equal(difsLider(ps, pl.patio, { sitDe: () => ({ v: 'P' }), pode: () => false }).length, 0);
  assert.deepEqual(difsLider(ps, null, { sitDe: () => ({ v: 'P' }) }), []);
});

test('melhorias: explicação de cada diferença, hora extra ponto × escala e lista de quem está no arquivo', () => {
  for (const k of Object.keys(TIPOS_DIF)) assert.ok(EXPLICA[k], 'explicação de ' + k);
  assert.match(difHE(90, false), /1h30/);
  assert.equal(difHE(10, false), null, 'menos de 30 min não conta');
  assert.match(difHE(0, true), /Escala com hora extra/);
  assert.equal(difHE(120, true), null);
  const lido = lerApuracao([['HRAP001.APU - 10/11/2026 - 10:00:00'], ['Período: 01/11/2026 a 10/11/2026'], [7, 'FULANO'], ['A', 1, 100, '08:00'], ['05/11', 'Qui', '07:00 16:00', 1, 'Horas Normais', '08:00'], [8, 'CICLANO'], ['A', 1, 100, '08:00'], ['05/11', 'Qui', '07:00 16:00', 1, 'Horas Normais', '08:00']]);
  const r = pontoParaBanco(lido, new Set(['7']), { desde: '2026-11-01', ate: '2026-11-10' });
  assert.ok(Object.keys(r.dias).length, 'tem dias'); for (const d of Object.values(r.dias)) assert.equal(d.todos, '7', 'só as matrículas do sistema');
});

test('extrato do ponto: situações do Senior nas categorias do RH e horas extras noturnas separadas', () => {
  const esp = { 1: 'trab', 306: 'he60', 307: 'he60', 308: 'he120', 309: 'he120', 353: 'inter', 999: 'inval', 123: 'falta', 14: 'atest', 197: 'abono', 2: 'ferias', 101: 'sa', 103: 'atr', 68: 'decl', 351: 'outros', 319: 'outros' };
  for (const [c, cat] of Object.entries(esp)) assert.equal(catSenior(+c), cat, 'código ' + c);
  assert.equal(catSenior(777, 'Declaração de horas'), 'decl');
  for (const k of Object.values(esp)) assert.ok(SIT_PONTO[k]);
  const e = extratoDia({ s: '1:480;306:90;103:15' });
  assert.deepEqual([...e.cats], ['trab', 'he60', 'atr']); assert.equal(e.l[1].min, 90);
  const pm = pontoParaMedicao({ '2026-12-03': { p: { 5: { s: '1:480;306:60;307:30' } } } });
  assert.equal(pm['2026-12']['2026-12-03'], '5:P:90:30');
  assert.deepEqual(medDia(pm['2026-12']['2026-12-03']).get('5'), { cod: 'P', he: 90, heN: 30 });
});

test('Validação do RH na Folha de ponto: vale o ponto / vale a escala, junto da resposta do líder', () => {
  const lider = { ok: 'escala', mot: 'Esqueceu de bater o ponto', obs: '', por: 'u1', nome: 'Lider', em: '2026-12-09T10:00:00Z' };
  const v = novaValidacao(lider, { lado: 'escala', cod: 'P', tipo: 'faltaPonto', mot: 'Esqueceu de bater o ponto' }, { uid: 'rh1', nome: 'Ana', em: '2026-12-09T10:12' });
  assert.equal(v.ok, 'escala', 'a resposta do líder fica');
  assert.equal(v.rh.lado, 'escala'); assert.equal(v.rh.tipo, 'faltaPonto'); assert.equal(v.rh.nome, 'Ana');
  assert.equal(validacaoDe(v), v.rh); assert.equal(validacaoDe(lider), null); assert.equal(validacaoDe(null), null);
  assert.equal(textoValidacao(v.rh), 'Validado pela escala · Esqueceu de bater o ponto · Ana 09/12 10:12');
  const p = novaValidacao(null, { lado: 'ponto', cod: 'FT' }, {});
  assert.deepEqual(Object.keys(p), ['rh']); assert.equal(LADO_VAL[p.rh.lado], 'Validado pelo ponto');
  assert.deepEqual(semValidacao(v), lider, 'desfazer volta à resposta do líder');
  assert.equal(semValidacao(p), null, 'sem resposta do líder: a chave sai');
  assert.throws(() => novaValidacao(null, { lado: 'xx' }));
});

test('ponto: nada antes da admissão (arquivo e comparação)', () => {
  const lido = { pessoas: new Map([['702', { mat: '702', dias: { '2026-11-28': { s: [] }, '2026-11-30': { s: [] }, '2026-12-01': { s: [] } } }], ['10', { mat: '10', dias: { '2026-11-28': { s: [] } } }]]) };
  assert.equal(tirarAntesDaAdmissao(lido, m => (m === '702' ? '2026-12-01' : '')), 2);
  assert.deepEqual(Object.keys(lido.pessoas.get('702').dias), ['2026-12-01']);
  assert.deepEqual(Object.keys(lido.pessoas.get('10').dias), ['2026-11-28']);
  assert.equal(compararDia(null, { v: 'DS', por: 'admissao' }), null);
  assert.equal(compararDia({ cod: 'P' }, { v: 'DS', por: 'admissao' }), null);
  assert.equal(compararDia(null, { v: 'P' }).tipo, 'semRegistro');
});

test('validação guarda o código do ponto e percebe quando ele muda depois', () => {
  const v = novaValidacao(null, { lado: 'escala', cod: 'P', pc: 'FT' }, {}).rh;
  assert.equal(v.pc, 'FT');
  assert.equal(pontoMudou(v, 'FT'), false);
  assert.equal(pontoMudou(v, 'AT'), true);
  assert.equal(pontoMudou({ lado: 'escala', cod: 'P' }, 'AT'), false, 'decisão antiga, sem pc, não sabe');
  assert.equal('pc' in novaValidacao(null, { lado: 'ponto', cod: 'FT' }, {}).rh, false);
});

test('linhasPeriodo: uma linha por pessoa e dia com ponto, em ordem de data e nome', async () => {
  const { linhasPeriodo } = await import('../public/contas/ponto.js');
  const docs = { '2026-12-02': { p: { 5: { s: '1:480;306:90', b: '07:00 17:30' } } }, '2026-12-01': { p: { 5: { s: '1:480' }, 6: { s: '1:480' } } }, '2026-12-03': { parcial: true, p: { 5: { s: '1:480' } } } };
  const pessoas = [{ mat: '6', nome: 'BRUNO', area: 'RECEBIMENTO', c: {} }, { mat: '5', nome: 'ANA', area: 'RECEBIMENTO', c: { '2026-12-02': { v: 'P' } } }, { mat: '', nome: 'SEM MAT', c: {} }];
  const l = linhasPeriodo({ dias: ['2026-12-01', '2026-12-02', '2026-12-03'], pessoas, docs });
  assert.deepEqual(l.map(x => x.d + ' ' + x.nome), ['2026-12-01 ANA', '2026-12-01 BRUNO', '2026-12-02 ANA']);
  assert.ok(l[2].he > 0); assert.equal(l[2].b, '07:00 17:30');
});

test('mesmo nome com outra matrícula no ponto: acha, liga pela ficha e não junta homônimos', async () => {
  const { apelidosDoPonto, aplicarApelidos, mesmoNomeOutraMat } = await import('../public/contas/ponto.js');
  const lido = () => ({ pessoas: new Map([
    ['8927', { mat: '8927', nome: 'FULANO DE TAL', dias: { '2026-12-16': { b: '06:58', pv: '', s: [] } } }],
    ['100', { mat: '100', nome: 'BELTRANO', dias: {} }],
    ['300', { mat: '300', nome: 'JOSE SILVA', dias: {} }],
  ]) });
  const sis = [{ mat: '8954', nome: 'Fulano de Tal' }, { mat: '100', nome: 'Beltrano' }, { mat: '301', nome: 'José Silva' }, { mat: '302', nome: 'JOSE SILVA' }];
  // Fulano: no ponto 8927, no sistema 8954 → aparece; José tem dois no sistema (homônimo) → fica de fora
  assert.deepEqual(mesmoNomeOutraMat(lido(), sis), [{ nome: 'FULANO DE TAL', matPonto: '8927', mat: '8954' }]);
  // ficha com matPonto: o ponto entra na matrícula do sistema
  const ap = apelidosDoPonto([{ mat: 8954, nome: 'Fulano de Tal', matPonto: '08927' }, { mat: '100', matPonto: '100' }]);
  assert.deepEqual([...ap], [['8927', '8954']]);
  const l = lido(); const feitos = aplicarApelidos(l, ap);
  assert.deepEqual(feitos, [{ nome: 'FULANO DE TAL', mat: '8954', matPonto: '8927' }]);
  assert.ok(l.pessoas.has('8954') && !l.pessoas.has('8927'));
  assert.equal(l.pessoas.get('8954').mat, '8954');
  assert.equal(mesmoNomeOutraMat(l, sis).length, 0);
  // se a matrícula do sistema também está no arquivo, não junta
  const l2 = lido(); l2.pessoas.set('8954', { mat: '8954', nome: 'FULANO DE TAL', dias: {} });
  assert.deepEqual(aplicarApelidos(l2, ap), []);
  assert.ok(l2.pessoas.has('8927'));
});
