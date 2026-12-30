// Gestão › Medição: contas sem tela (public/contas/medicao.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registrosPresenca, registrosParadas, juntarMes, ocultosDoMes, resumoMes, conferirManual, lerHoras, idPres, idPar, catParada, linhasExcel, horasDe } from '../public/contas/medicao.js';

const colabs = [{ id: 12, nome: 'FULANO DE TAL', area: 'RECEBIMENTO' }, { id: 13, nome: 'BELTRANO', area: 'PREPARAÇÃO' }];
const sit = { '12|2026-11-03': 'FT', '12|2026-11-04': 'AT', '13|2026-11-03': 'HE', '13|2026-11-05': 'HE', '13|2026-11-06': 'P', '12|2026-11-20': 'FT', '12|2026-10-31': 'FT' };
const info = key => ({ '12|2026-11-03': { jus: { mot: 'Problema familiar', obs: 'avisou' } }, '13|2026-11-03': { hed: { ini: '18:00', fim: '22:00', int: 30, mot: 'Cobertura' }, he: 'ARCELOR' } }[key] || {});
const pres = () => registrosPresenca({ k: 'patio', colabs, sit, info, ym: '2026-11', hoje: '2026-11-10', estimativa: () => 8 });

test('faltas e horas extras da Escala do dia, só do mês e até hoje, com os ids do Meu painel', () => {
  const r = pres();
  assert.equal(r.length, 4);
  const ft = r.find(x => x.id === idPres('patio', '12|2026-11-03'));
  assert.equal(ft.id, 'dk_patio_12_2026-11-03');
  assert.deepEqual([ft.tipo, ft.cat, ft.quem, ft.conj], ['falta', 'Justificada', 'Fulano de Tal', 'patio']);
  assert.match(ft.desc, /Problema familiar · avisou/);
  assert.equal(r.find(x => x.data === '2026-11-04').cat, 'Atestado médico');
  const he = r.find(x => x.id === 'dk_patio_13_2026-11-03');
  assert.equal(he.horas, 3.5); assert.equal(he.semHora, false); assert.match(he.desc, /a pedido da ArcelorMittal/);
  const est = r.find(x => x.id === 'dk_patio_13_2026-11-05');
  assert.equal(est.horas, 8); assert.equal(est.semHora, true);
  assert.equal(horasDe({ ini: '22:00', fim: '06:00' }), 8, 'atravessa a meia-noite');
});

test('horas perdidas: paradas fechadas do mês, sem as com substituição', () => {
  const ps = [
    { id: 'p1', eq: 'PC-03', data: '2026-11-02', ini: '08:00', fim: '10:30', causa: 'MECÂNICA', desc: 'vazamento', os: '55', conj: 'patio' },
    { id: 'p2', eq: 'PC-03', data: '2026-11-02', ini: '11:00', fim: null, causa: 'MECÂNICA' },
    { id: 'p3', eq: 'PC-04', data: '2026-11-03', ini: '08:00', fim: '09:00', subst: 'PC-05', causa: 'X' },
    { id: 'p4', eq: 'PC-04', data: '2026-11-03', ini: '08:00', fim: '09:00', causa: 'CHUVA', conj: 'bateria' }
  ];
  const r = registrosParadas(ps, '2026-11', '2026-11-10', c => (c === 'MECÂNICA' ? 'EQUIPAMENTO' : ''));
  assert.deepEqual(r.map(x => x.id), [idPar('p1'), 'dk_par_p4']);
  assert.equal(r[0].horas, 2.5); assert.equal(r[0].cat, 'Manutenção corretiva'); assert.match(r[0].desc, /OS 55/);
  assert.equal(r[1].cat, 'Condição climática');
  assert.equal(catParada('SEM OPERADOR', 'OPERADOR'), 'Falta de operador');
});

test('juntar o mês: lançado de todos, ocultos fora, digitado repetido aparece uma vez', () => {
  const auto = pres();
  const d = {
    l: { 'dk_patio_12_2026-11-03': { por: 'u1', nome: 'Ana Souza', em: '2026-11-04T10:00' } },
    oc: { 'dk_patio_13_2026-11-05': { por: 'u1' } },
    man: {
      m1: { tipo: 'he', data: '2026-11-03', quem: 'beltrano', conj: 'patio', horas: 4, desc: 'digitado' },
      m2: { tipo: 'ind', data: '2026-11-05', cat: 'ICCC', desc: 'faltou 1 dia', st: 'pendente' }
    }
  };
  const r = juntarMes(auto, d);
  assert.equal(r.length, 4, '4 automáticos − 1 oculto − 1 repetido + 2 digitados');
  assert.ok(r.find(x => x.id === 'dk_patio_12_2026-11-03').lanc);
  const m1 = r.find(x => x.id === 'm1'); assert.equal(m1.tambem, 'dk_patio_13_2026-11-03'); assert.equal(m1.origem, 'man');
  assert.ok(!r.some(x => x.id === 'dk_patio_13_2026-11-03'));
  assert.deepEqual(ocultosDoMes(auto, d).map(x => x.id), ['dk_patio_13_2026-11-05']);
  const s = resumoMes(r);
  assert.deepEqual([s.falta.n, s.falta.pend, s.he.n, s.he.horas, s.ind.pend], [2, 1, 1, 4, 1]);
  const x = linhasExcel(r);
  assert.deepEqual(x.map(a => a.nome), ['Faltas', 'Horas extras', 'Horas perdidas', 'ICCC-ICCP']);
  assert.equal(x[0].linhas[1][6], 'Ana Souza');
});

test('registro digitado: confere e explica o erro', () => {
  assert.equal(lerHoras('2,5'), 2.5); assert.ok(Number.isNaN(lerHoras('25'))); assert.ok(Number.isNaN(lerHoras('abc')));
  const ok = conferirManual('hp', { data: '2026-11-03', quem: 'PC-03', conj: 'bateria', cat: 'Outro', horas: '1,5', desc: '  x  ' }, '2026-11');
  assert.deepEqual(ok, { tipo: 'hp', data: '2026-11-03', quem: 'PC-03', conj: 'bateria', cat: 'Outro', horas: 1.5, desc: 'x' });
  assert.equal(conferirManual('ind', { data: '2026-11-03', cat: 'ICCP', desc: 'errado' }, '2026-11').st, 'pendente');
  assert.throws(() => conferirManual('ind', { data: '2026-11-03', cat: 'ICCP', desc: '' }, '2026-11'), /divergência/);
  assert.throws(() => conferirManual('falta', { data: '2026-10-03', quem: 'Fulano', conj: 'patio', cat: 'Justificada' }, '2026-11'), /mês aberto/);
  assert.throws(() => conferirManual('he', { data: '2026-11-03', quem: 'Fulano', conj: 'patio', horas: '0' }, '2026-11'), /Horas inválidas/);
  assert.throws(() => conferirManual('falta', { data: '2026-11-03', quem: 'Fulano', conj: 'x', cat: 'Justificada' }, '2026-11'), /conjunto/);
});

test('ponto do Senior na Medição: faltas e horas extras que a escala não tem; painel por dia e área', async () => {
  const { registrosPonto, painelPeriodo } = await import('../public/contas/medicao.js');
  const { pontoParaMedicao, medDia } = await import('../public/contas/ponto.js');
  const dias = { '2026-12-03': { p: { 7: { b: '', pv: '', s: '123:540' }, 8: { b: '07:00 17:00', pv: '', s: '1:540;306:90' }, 9: { b: '07:00 17:00', pv: '', s: '1:540' } } }, '2026-12-04': { parcial: true, p: { 7: { b: '', s: '' } } } };
  const pm = pontoParaMedicao(dias);
  assert.deepEqual(Object.keys(pm['2026-12']), ['2026-12-03'], 'o dia parcial fica de fora');
  const med = { '2026-12-03': medDia(pm['2026-12']['2026-12-03']) };
  assert.deepEqual(med['2026-12-03'].get('8'), { cod: 'P', he: 90, heN: 0 });
  const colabs = [{ id: 'C7', nome: 'FULANO', mat: '007', area: 'RECEBIMENTO' }, { id: 'C8', nome: 'CICLANO', mat: '8', area: 'RECEBIMENTO' }, { id: 'C9', nome: 'BELTRANO', mat: '9', area: 'TRILHO' }];
  const esc = { 'C7|2026-12-03': 'P', 'C8|2026-12-03': 'P', 'C9|2026-12-03': 'FT' };
  const r = registrosPonto({ k: 'patio', colabs, med, ym: '2026-12', hoje: '2026-12-08', escalaDe: (c, dt) => esc[c.id + '|' + dt] });
  assert.equal(r.length, 2);
  const f = r.find(x => x.tipo === 'falta'); assert.equal(f.quem, 'Fulano'); assert.equal(f.fonte, 'ponto'); assert.equal(f.cat, 'Sem justificativa');
  const h = r.find(x => x.tipo === 'he'); assert.equal(h.horas, 1.5);
  assert.equal(registrosPonto({ k: 'patio', colabs, med, ym: '2026-12', hoje: '2026-12-08', escalaDe: () => 'FT' }).filter(x => x.tipo === 'falta').length, 0, 'falta que a escala já tem não repete');
  const P = painelPeriodo([...r, { tipo: 'falta', data: '2026-12-03', area: 'TRILHO', cat: 'Justificada' }, { tipo: 'hp', data: '2026-12-02', horas: 2 }], '2026-12-01', '2026-12-07');
  assert.deepEqual(P.tot, { falta: 2, semJus: 1, ponto: 1, he: 1.5, hp: 2 });
  assert.equal(P.dias['2026-12-03'].falta, 2); assert.equal(P.areas.RECEBIMENTO.he, 1.5); assert.equal(P.areas.Equipamentos.hp, 2);
});

// Medição do contrato (public/contas/medicao-contrato.js): grade por função no modelo do cliente.
import { FUNCOES, linhaSugerida, linhaDe, contratado, gradePessoas, gradeEquipFrota, gradeHE, gradeHEEquip, indiceMes, fteLinha } from '../public/contas/medicao-contrato.js';

test('medição do contrato: cargo da ficha vira a linha certa (com turno e de-para)', () => {
  assert.equal(FUNCOES.length, 16);
  assert.equal(linhaSugerida('Auxiliar de Limpeza', false), 'execA');
  assert.equal(linhaSugerida('Auxiliar de Limpeza', true), 'execT');
  assert.equal(linhaSugerida('Líder de Equipe', true), 'liderT');
  assert.equal(linhaSugerida('OPERADOR DE PROCESSOS', false), 'opA');
  assert.equal(linhaSugerida('Técnico de Processo', false), '');
  assert.equal(linhaSugerida('Almoxarife', false), '');
  assert.equal(linhaSugerida('Motorista Operador Alta Pressão', false), 'motAP');
  assert.equal(linhaSugerida('Operador de Mini Pá Carregadeira', true), 'minipa');
  assert.equal(linhaDe('AUXILIAR', false, { 'AUXILIAR|A': 'jat' }), 'jat');
  assert.equal(linhaDe('AUXILIAR', false, { 'AUXILIAR|A': '' }), '');
  assert.deepEqual(contratado({}, 'patio', 'execA'), { adm: 74, turno: 0 });
  assert.deepEqual(contratado({ fun: { execA: { adm: 70 } } }, 'patio', 'execA'), { adm: 70, turno: 0 });
});

test('medição do contrato: previsto, realizado limitado ao contratado, feriado zera ADM, ajuste e fora', () => {
  const dias = ['2026-11-02', '2026-11-03'];
  const util = dt => dt !== '2026-11-02'; // 02/11 feriado
  const cfg = { fun: { execA: { adm: 2 }, opT: { turno: 1 } } };
  const pessoas = [
    { id: '1', nome: 'A', cargo: 'Auxiliar' }, { id: '2', nome: 'B', cargo: 'Auxiliar' }, { id: '3', nome: 'C', cargo: 'Auxiliar' },
    { id: '4', nome: 'D', cargo: 'Operador de Processos', t: true }, { id: '5', nome: 'E', cargo: 'Almoxarife' }
  ];
  const g = gradePessoas({ k: 'teste', cfgConj: { fun: { ...cfg.fun, coord: { adm: 0.5 } } }, pessoas, dias, util, turnoDe: p => !!p.t, presente: (p, dt) => !(p.id === '4' && dt === '2026-11-03'), aj: { 'execA|2026-11-03': { v: -1 } } });
  const ex = g.linhas.find(l => l.id === 'execA'); const op = g.linhas.find(l => l.id === 'opT'); const co = g.linhas.find(l => l.id === 'coord');
  assert.equal(ex.prev['2026-11-02'], 0); assert.equal(ex.real['2026-11-02'], 0); // feriado: ADM zerado
  assert.equal(ex.prev['2026-11-03'], 2); assert.equal(ex.pres['2026-11-03'], 3); assert.equal(ex.real['2026-11-03'], 1); // 3 presentes → 2, ajuste −1
  assert.equal(op.prev['2026-11-02'], 1); assert.equal(op.real['2026-11-02'], 1); assert.equal(op.real['2026-11-03'], 0); // turno vale todo dia
  assert.equal(co.real['2026-11-03'], 0.5); assert.equal(co.real['2026-11-02'], 0); // coordenador fixo no dia útil
  assert.deepEqual(g.fora, [{ cargo: 'Almoxarife', n: 2 }]);
  assert.equal(g.tot.falta['2026-11-03'], -2);
  assert.equal(indiceMes(g), Math.round(g.tot.sReal / g.tot.sPrev * 1000) / 10);
  // Ausências (codDe): quem não trabalhou entra em aus com o código; '' fica de fora (desligado, emprestado)
  const g2 = gradePessoas({ k: 'teste', cfgConj: { fun: { ...cfg.fun, coord: { adm: 0.5 } } }, pessoas, dias, util, turnoDe: p => !!p.t, presente: (p, dt) => !(p.id === '4' && dt === '2026-11-03'), codDe: p => (p.id === '4' ? 'FT' : '') });
  const op2 = g2.linhas.find(l => l.id === 'opT');
  assert.deepEqual(op2.aus['2026-11-03'], [{ nome: 'D', v: 'FT' }]); assert.equal(op2.real['2026-11-03'], 0); // a conta não muda
  assert.equal(g2.linhas.find(l => l.id === 'execA').aus['2026-11-03'], undefined);
  assert.equal(op.aus['2026-11-03'], undefined); // sem codDe, sem lista
  assert.equal(fteLinha({ turno: 0, tot: { real: 38 } }), 2);
});

test('medição do contrato: equipamentos em horas reais e horas extras diurnas/noturnas', () => {
  const dias = ['2026-11-03', '2026-11-08'];
  const util = dt => dt === '2026-11-03';
  const frota = [{ id: 'MP01', tipo: 'Mini Pá' }, { id: 'RT01', tipo: 'Retro' }];
  const lanc = [{ eq: 'MP01', data: '2026-11-03', hoper: 7.5, status: 'EM OPERAÇÃO' }, { eq: 'MP01', data: '2026-11-08', hoper: 5, he: 5, status: 'HORA EXTRA' }, { eq: 'RT01', data: '2026-11-03', hoper: 3, he: 3, status: 'HE NOTURNA' }];
  const e = gradeEquipFrota({ cfgConj: { eq: { MP01: { cont: 1, h: 9 } } }, frota, lanc, dias, util, statusHE: ['HORA EXTRA', 'HE NOTURNA'] });
  assert.equal(e.lista.length, 1); assert.equal(e.lista[0].prev['2026-11-03'], 9); assert.equal(e.lista[0].real['2026-11-03'], 7.5); assert.equal(e.lista[0].real['2026-11-08'], 0);
  const he = gradeHEEquip({ frota, lanc, dias });
  assert.deepEqual(he.diurnas.map(l => [l.nome, l.tot]), [['Mini Pá', 5]]); assert.deepEqual(he.noturnas.map(l => [l.nome, l.tot]), [['Retro', 3]]);
  const med = { '2026-11-08': new Map([['77', { cod: 'P', he: 600, heN: 120 }]]) };
  const h = gradeHE({ cfgConj: {}, pessoas: [{ mat: '77', cargo: 'Auxiliar' }], med, dias, turnoDe: () => false });
  assert.equal(h.diurnas.linhas.find(l => l.id === 'execA').tot, 8); assert.equal(h.noturnas.linhas.find(l => l.id === 'execA').tot, 2); assert.equal(h.noturnas.s, 2);
});

test('hora extra feita em outro conjunto conta no destino (origem → destino, sem duplicar)', () => {
  const dias = ['2026-12-05'];
  const med = { '2026-12-05': new Map([['77', { cod: 'P', he: 120, heN: 0 }], ['88', { cod: 'P', he: 60, heN: 0 }]]) };
  const pessoas = [{ id: 'a', nome: 'A', mat: '77', cargo: 'Auxiliar' }, { id: 'b', nome: 'B', mat: '88', cargo: 'Auxiliar', k0: 'bateria' }];
  const destino = p => (p.mat === '77' ? 'bateria' : p.k0 || 'patio');
  const origem = p => p.k0 || 'patio';
  const pat = gradeHE({ cfgConj: {}, pessoas, med, dias, turnoDe: () => false, destino, k: 'patio', origem });
  const bat = gradeHE({ cfgConj: {}, pessoas, med, dias, turnoDe: () => false, destino, k: 'bateria', origem });
  assert.equal(pat.diurnas.s, 0); // A (Pátio) fez as 2 h na Bateria
  assert.equal(bat.diurnas.s, 3); // 2 h de A + 1 h de B (da própria Bateria)
  assert.equal(pat.diurnas.s + bat.diurnas.s, 3); // total do mês igual, só mudou de conjunto
  assert.deepEqual(bat.transf, [{ nome: 'A', mat: '77', dt: '2026-12-05', h: 2, de: 'patio', para: 'bateria' }]);
  // quem fez a hora extra no dia, por função (aparece ao tocar no número)
  assert.deepEqual(bat.diurnas.linhas.find(l => l.id === 'execA').quem['2026-12-05'].map(q => [q.nome, q.h]), [['A', 2], ['B', 1]]);
});

test('hora extra: na medição só a pedido da ArcelorMittal (30/12/2026); Dikma e sem pedido ficam fora', () => {
  const dias = ['2026-12-05'];
  const med = { '2026-12-05': new Map([['1', { cod: 'P', he: 120 }], ['2', { cod: 'P', he: 60 }], ['3', { cod: 'P', he: 30 }]]) };
  const pessoas = [{ id: 'a', nome: 'A', mat: '1', cargo: 'Auxiliar' }, { id: 'b', nome: 'B', mat: '2', cargo: 'Auxiliar' }, { id: 'c', nome: 'C', mat: '3', cargo: 'Auxiliar' }];
  const ped = { a: 'ARCELOR', b: 'DIKMA' };
  const h = gradeHE({ cfgConj: {}, pessoas, med, dias, turnoDe: () => false, pedido: p => ped[p.id] });
  assert.equal(h.diurnas.s, 2);
  assert.deepEqual(h.fora.map(f => [f.nome, f.h, f.ped]), [['B', 1, 'DIKMA'], ['C', 0.5, '']]);
  const todos = gradeHE({ cfgConj: {}, pessoas, med, dias, turnoDe: () => false });
  assert.equal(todos.diurnas.s, 3.5); // sem a regra (mês fechado antes), conta tudo do ponto
  const lanc = [{ eq: 'MP01', data: '2026-12-05', he: 2, status: 'HORA EXTRA', heOrigem: 'ARCELOR' }, { eq: 'MP01', data: '2026-12-05', he: 3, status: 'HORA EXTRA', heOrigem: 'DIKMA' }];
  const q = gradeHEEquip({ frota: [{ id: 'MP01', tipo: 'Mini Pá' }], lanc, dias, soArcelor: true });
  assert.equal(q.diurnas[0].tot, 2); assert.equal(q.fora.length, 1);
});

test('porArea: pessoa-dia, HE pela área onde foi feita e equipamento pela área do lançamento', async () => {
  const { porArea } = await import('../public/contas/medicao-contrato.js');
  const conjDe = a => (a.startsWith('BAT') ? 'bateria' : 'patio');
  const pessoas = [{ id: '1', mat: '10', c: { area: 'RECEBIMENTO' } }, { id: '2', mat: '20', c: { area: 'BATERIA 1' }, k0: 'bateria' }];
  const med = { '2026-12-01': new Map([['10', { he: 120 }], ['20', { he: 60 }]]) };
  const r = porArea({ k: 'patio', pessoas, dias: ['2026-12-01'], presente: p => p.id === '1', med,
    areaHE: (p) => (p.id === '1' ? 'FINAL DO PÁTIO' : p.id === '2' ? 'PREPARAÇÃO' : ''), conjDe,
    lanc: [{ data: '2026-12-01', area: 'RECEBIMENTO', hoper: 8, he: 0 }, { data: '2026-12-01', area: 'BATERIA 1', hoper: 5 }] });
  const by = Object.fromEntries(r.map(x => [x.area, x]));
  assert.equal(by['RECEBIMENTO'].pd, 1); assert.equal(by['RECEBIMENTO'].eqh, 8);
  assert.equal(by['FINAL DO PÁTIO'].he, 2); assert.equal(by['PREPARAÇÃO'].he, 1);
  assert.ok(!by['BATERIA 1']);
});
