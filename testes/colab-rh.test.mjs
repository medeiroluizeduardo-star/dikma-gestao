// Contas do cadastro do RH (RH › Colaboradores): contas/colab-rh.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { unidadeDe, cadastroFalta, cadastroFaltaObrig, cadastroPct, experiencia, experienciaVence, desligadoNoMes, admitidoNoMes, linhaDoTempo } from '../public/contas/colab-rh.js';

const HOJE = '2026-11-25';

test('unidade: Sinter e Alto Forno pela área ou pelo setor do RH; o resto é Coqueria', () => {
  assert.equal(unidadeDe({ setor: 'Coqueria - Pátio' }, 'RECEBIMENTO'), 'Coqueria');
  assert.equal(unidadeDe({}, 'SINTER'), 'Sinter');
  assert.equal(unidadeDe({ setor: 'Sinterização' }), 'Sinter');
  assert.equal(unidadeDe({ subsetor: 'ALTO-FORNO 2' }), 'Coqueria');
  assert.equal(unidadeDe({ subsetor: 'Alto Forno 2' }), 'Alto Forno');
  assert.equal(unidadeDe(null), 'Coqueria');
});

test('cadastro completo: o que falta e a porcentagem', () => {
  const c = { matArc: '1', adm: '2026-01-01', funcao: 'X', setor: 'S', turma: 'A', lider: 'L' };
  assert.deepEqual(cadastroFalta(c), []); assert.equal(cadastroPct(c), 100);
  assert.deepEqual(cadastroFalta({ ...c, matArc: '', lider: ' ' }), ['Matrícula Arcelor', 'Líder imediato']);
  assert.equal(cadastroPct({ ...c, matArc: '', lider: '' }), 67);
  // Matrícula Arcelor é desejável: não deixa o cadastro incompleto.
  assert.deepEqual(cadastroFaltaObrig({ ...c, matArc: '' }), []);
  assert.deepEqual(cadastroFaltaObrig({ ...c, matArc: '', lider: '' }), ['Líder imediato']);
});

test('experiência 45 + 45 dias', () => {
  const e = experiencia({ adm: '2026-11-01' }, HOJE);
  assert.equal(e.fim1, '2026-12-15'); assert.equal(e.fim2, '2027-01-29'); assert.equal(e.periodo, 1); assert.equal(e.faltam, 20);
  assert.ok(!experienciaVence({ adm: '2026-11-01' }, HOJE));
  assert.ok(experienciaVence({ adm: '2026-10-20' }, HOJE)); // 1º período até 03/12
  assert.equal(experiencia({ adm: '2026-10-01' }, HOJE).periodo, 2);
  assert.equal(experiencia({ adm: '2026-01-01' }, HOJE), null);
  assert.equal(experiencia({ adm: '2026-11-01', dem: '2026-11-20' }, HOJE), null);
});

test('mês de admissão e desligamento', () => {
  assert.ok(desligadoNoMes({ dem: '2026-11-03' }, '2026-11'));
  assert.ok(!desligadoNoMes({}, '2026-11'));
  assert.ok(admitidoNoMes({ adm: '2026-11-03' }, '2026-11'));
});

test('linha do tempo: admissão, experiência, troca de turma, férias e desligamento, do mais novo ao mais antigo', () => {
  const c = { adm: '2025-01-10', funcao: 'OPERADOR', turma: 'B', escHist: [{ ate: '2026-03-31', turma: 'A' }], dem: '2026-11-20', demMot: 'Pedido de demissão' };
  const ev = linhaDoTempo(c, [{ inicio: '2026-07-01', dias: 30, retorno: '2026-07-31' }, { inicio: '2027-01-01', dias: 30 }], HOJE);
  assert.deepEqual(ev.map(x => x.t), ['Desligamento', 'Retorno das férias', 'Saída de férias', 'Troca de turma', 'Fim da experiência', 'Admissão']);
  assert.equal(ev[0].d, 'Pedido de demissão');
  assert.equal(ev[3].d, 'A → B'); assert.equal(ev[3].data, '2026-04-01');
});

test('unidade escolhida na ficha vale mais que a área e o setor', () => {
  assert.equal(unidadeDe({ un: 'Sinter', setor: 'Coqueria - Pátio' }, 'RECEBIMENTO'), 'Sinter');
  assert.equal(unidadeDe({ un: 'Coqueria' }, 'SINTER'), 'Coqueria');
  assert.equal(unidadeDe({ un: 'qualquer' }, 'SINTER'), 'Sinter', 'valor desconhecido: volta para a automática');
});

test('vencimentosRH: experiência, férias (início, volta e data limite) nos próximos 30 dias, por data', async () => {
  const { vencimentosRH } = await import('../public/contas/colab-rh.js');
  const H = '2026-12-28';
  const pessoas = [
    { mat: '1', nome: 'ANA', adm: '2026-11-20' },            // 1º período vence 03/01, 2º em 17/02 (fora)
    { mat: '2', nome: 'BETO', adm: '2020-01-01' },
    { mat: '3', nome: 'CARLA', adm: '2020-01-01', dem: '2026-12-01' } // desligada: fora
  ];
  const fer = { 2: [{ inicio: '2027-01-05', termino: '2027-01-24', limite: '2027-06-30' }], 3: [{ inicio: '2027-01-02', termino: '2027-01-10' }] };
  const r = vencimentosRH(pessoas, c => fer[c.mat] || [], H);
  assert.deepEqual(r.map(x => [x.dt, x.tipo, x.c.nome]), [['2027-01-03', 'exp1', 'ANA'], ['2027-01-05', 'ferIni', 'BETO'], ['2027-01-25', 'ferFim', 'BETO']]);
  const r2 = vencimentosRH([{ mat: '4', nome: 'DIA', adm: '2020-01-01' }], () => [{ limite: '2027-01-10' }], H);
  assert.deepEqual(r2.map(x => x.tipo), ['ferLim']);
});

test('histórico da ficha: o que mudou entre duas versões, cadastro novo, ficha excluída e os eventos da linha do tempo', async () => {
  const { mudancasFicha, mudancasFichas, textoMudanca } = await import('../public/contas/colab-rh.js');
  const a = { mat: '10', nome: 'FULANO', funcao: 'AJUDANTE', lider: 'BELTRANO', intAnt: false, escHist: [{ ate: '2026-01-01', turma: 'A' }] };
  const d = { ...a, funcao: 'EXECUTANTE', lider: 'CICLANO', escHist: [] };
  assert.deepEqual(mudancasFicha(a, d), [{ c: 'funcao', de: 'AJUDANTE', para: 'EXECUTANTE' }, { c: 'lider', de: 'BELTRANO', para: 'CICLANO' }], 'escHist e mat não entram');
  assert.deepEqual(mudancasFicha({ intAnt: undefined }, { intAnt: false }), [], 'integração vazia e "Não" são iguais');
  assert.equal(textoMudanca({ c: 'adm', de: '', para: '2026-03-19' }), 'Admissão: — → 19/03/2026');
  const l = mudancasFichas([a, { mat: '20', nome: 'SAIU' }], [d, { mat: '30', nome: 'NOVO', funcao: 'LÍDER' }]);
  assert.deepEqual(l.map(x => [x.mat, !!x.novo, !!x.saiu]), [['10', false, false], ['30', true, false], ['20', false, true]]);
  assert.deepEqual(mudancasFichas([a], [{ ...a }]), [], 'sem mudança, sem linha');
  const ev = linhaDoTempo({ mat: '10', adm: '2026-03-19', funcao: 'EXECUTANTE' }, [], '2026-12-29', [
    { at: new Date(2026, 11, 29, 10, 5), nome: 'ADMIN', ori: 'RH › Colaboradores', mud: [{ c: 'funcao', de: 'AJUDANTE', para: 'EXECUTANTE' }] },
    { at: new Date(2026, 11, 29, 8, 0), nome: 'ADMIN', ori: 'Troca de líder', mud: [{ c: 'lider', de: 'X', para: 'Y' }] },
  ]);
  assert.deepEqual(ev.map(x => x.t), ['Mudança de função', 'Troca de líder', 'Fim da experiência', 'Admissão'], 'mesmo dia: a mais nova primeiro');
  assert.equal(ev[0].hora, '10:05'); assert.deepEqual(ev[0].itens, ['Função: AJUDANTE → EXECUTANTE']); assert.equal(ev[0].por, 'ADMIN');
  const ev2 = linhaDoTempo({ mat: '10', turma: 'B', escHist: [{ ate: '2026-12-31', turma: 'A' }] }, [], '', [{ at: new Date(2026, 11, 29, 9, 0), nome: 'ADMIN', mud: [{ c: 'turma', de: 'A', para: 'B' }] }]);
  assert.deepEqual(ev2.map(x => x.t), ['Troca de turma ou escala'], 'a mesma troca não aparece duas vezes');
  assert.deepEqual(ev2[0].itens, ['Turma / turno: A → B (vale a partir de 01/01/2027)']);
});

test('linha do tempo: férias (programar, reprogramar, excluir), dados pessoais sem valor, afastamentos e retornos, ficha de acompanhamento, motivo', async () => {
  const { mudancasFerias, mudancasDP, mudancasFichas } = await import('../public/contas/colab-rh.js');
  const f0 = { inicio: '2027-01-04', dias: 30, termino: '2027-02-02' };
  const novo = mudancasFerias(null, f0), rep = mudancasFerias(f0, { ...f0, inicio: '2027-02-01', termino: '2027-03-02' }), exc = mudancasFerias(f0, null);
  assert.equal(novo[0].c, '_novo'); assert.deepEqual(rep.map(x => x.c), ['f_inicio', 'f_termino']); assert.equal(exc[0].c, '_ferias');
  assert.deepEqual(mudancasFerias(f0, { ...f0 }), [], 'sem mudança');
  const dp = mudancasDP({ cpf: '1', tel: '2' }, { cpf: '1', tel: '3' });
  assert.deepEqual(dp, [{ c: 'dp_tel', de: '', para: '' }], 'só o campo, sem o valor');
  assert.equal(mudancasFichas([], [{ mat: '9', nome: 'X', funcao: 'A' }])[0].mud[0].c, '_novo');
  const at = (ms, mud, x = {}) => ({ at: new Date(ms), nome: 'RH', mud, ...x });
  const ev = linhaDoTempo({ mat: '9' }, [], '2026-12-29', [
    at(Date.UTC(2026, 11, 20, 12), novo), at(Date.UTC(2026, 11, 21, 12), rep), at(Date.UTC(2026, 11, 22, 12), exc),
    at(Date.UTC(2026, 11, 23, 12), dp), at(Date.UTC(2026, 11, 24, 12), [{ c: '_novo', de: '', para: 'cadastro' }, { c: 'funcao', de: '', para: 'A' }]),
    at(Date.UTC(2026, 11, 25, 12), [{ c: 'lider', de: 'X', para: 'Y' }], { just: 'troca de turno' }),
  ], { atestados: [{ ini: '2026-10-01', fim: '2026-10-20', dias: 20, tipo: 'Atestado médico' }, { ini: '2026-11-03', fim: '2026-11-03', dias: 1, tipo: 'Atestado médico' }, { ini: '2026-11-05', dias: 1, tipo: 'Declaração', st: '' }, { ini: '2026-11-06', dias: 1, tipo: 'Atestado', st: 'recusado' }],
    ocorr: [{ data: '2026-09-01', tipo: 'Integração', status: 'assinada' }] });
  assert.deepEqual(ev.map(x => x.t), ['Troca de líder', 'Cadastro no sistema', 'Dados pessoais alterados', 'Férias excluídas', 'Férias reprogramadas', 'Férias programadas', 'Atestado', 'Retorno do afastamento', 'Afastamento', 'Ficha de acompanhamento']);
  assert.equal(ev[0].d, 'Motivo: troca de turno');
  assert.deepEqual(ev[1].itens, ['Função: — → A'], 'a marca de cadastro novo não vira texto');
  assert.deepEqual(ev[2].itens, ['Telefone alterado']);
  assert.equal(ev[7].data, '2026-10-21');
});
