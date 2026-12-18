// Módulo Medição: conferência (alertas), glosa dos equipamentos, contratado com vigência, efetivo real e fechamento com
// foto congelada (public/contas/medicao-fechamento.js e public/contas/medicao-contrato.js). Dados fictícios.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { origemLinha, linhaSugerida, contratado, vigenciaNova, funDoMes, gradeEquipFrota, gradeEquip, funDoTipo, vagasDoContrato, gradePessoas, criarGlosa, glosaPadrao } from '../public/contas/medicao-contrato.js';
import { alertasConj, ordenar, bloqueios, efetivoReal, fotoConj, difFoto, compararPlanilha, podeAcao, novoFech, passoAtual } from '../public/contas/medicao-fechamento.js';

const util = dt => ![0, 6].includes(new Date(dt + 'T12:00:00').getDay());
const dias = ['2026-11-02', '2026-11-03', '2026-11-04']; // seg, ter, qua

test('origem da linha do contrato: de-para, regra pelo nome do cargo ou padrão (Executante sem confirmação)', () => {
  assert.equal(origemLinha('LÍDER DE LIMPEZA', false, {}), 'regra');
  assert.equal(origemLinha('EXECUTANTE', true, {}), 'regra');
  assert.equal(origemLinha('ANALISTA DE PLANEJAMENTO', false, {}), 'padrao', 'cargo que nenhuma regra reconhece');
  assert.equal(origemLinha('', false, {}), 'padrao', 'sem cargo');
  assert.equal(origemLinha('ANALISTA DE PLANEJAMENTO', false, { 'ANALISTA DE PLANEJAMENTO|A': 'sup' }), 'depara');
  assert.equal(origemLinha('Analista de planejamento', false, { 'ANALISTA DE PLANEJAMENTO': '' }), 'depara', 'de-para sem o regime e sem acento/caixa');
  assert.equal(linhaSugerida('ANALISTA DE PLANEJAMENTO', false), 'execA', 'continua contando como Executante (o alerta avisa)');
  assert.equal(linhaSugerida('TÉCNICO DE PROCESSO', false), '', 'Técnico de Processo fora');
});

test('contratado com vigência: o mês usa a mais recente que já começou; meses antigos não mudam', () => {
  assert.deepEqual(contratado(null, 'patio', 'execA', '2026-11'), { adm: 74, turno: 0 }, 'sem configuração: novembro');
  const cf0 = { fun: { execA: { adm: 70 } } };
  assert.deepEqual(contratado(cf0, 'patio', 'execA', '2026-11'), { adm: 70, turno: 0 });
  assert.deepEqual(contratado(cf0, 'patio', 'liderA', '2026-11'), { adm: 0, turno: 0 }, 'configurado: função sem número = zero');
  const vig = vigenciaNova(cf0, 'patio', '2027-01', { execA: { adm: 80 } });
  const cf1 = { ...cf0, vig };
  assert.deepEqual(contratado(cf1, 'patio', 'execA', '2026-12'), { adm: 70, turno: 0 }, 'dezembro fica com o de antes');
  assert.deepEqual(contratado(cf1, 'patio', 'execA', '2027-01'), { adm: 80, turno: 0 });
  assert.deepEqual(contratado(cf1, 'patio', 'execA', '2027-05'), { adm: 80, turno: 0 });
  const vig2 = vigenciaNova(cf1, 'patio', '2027-03', { execA: { adm: 82 } });
  assert.equal(Object.keys(vig2).length, 3, 'não cria outra vigência antiga');
  assert.equal(funDoMes({ vig: vig2 }, '2027-02').execA.adm, 80);
  // a grade usa o contratado do mês dos dias
  const g = gradePessoas({ k: 'patio', cfgConj: cf1, pessoas: [], dias: ['2027-01-04'], util, turnoDe: () => false, presente: () => false });
  assert.equal(g.linhas.find(l => l.id === 'execA').adm, 80);
});

test('glosa: quebra e operador descontam; processo e cliente não; a escolha gravada manda', () => {
  assert.equal(glosaPadrao('PNEU FURADO', 'EQUIPAMENTO'), true);
  assert.equal(glosaPadrao('FALTA DE OPERADOR', 'OPERADOR'), true);
  assert.equal(glosaPadrao('ÁREA NÃO LIBERADA', 'PROCESSO'), false);
  assert.equal(glosaPadrao('', ''), true, 'sem causa desconta');
  const gl = criarGlosa({ 'ÁREA NÃO LIBERADA': 1, 'PNEU FURADO': 0 });
  assert.equal(gl('ÁREA NÃO LIBERADA', 'PROCESSO'), true);
  assert.equal(gl('PNEU FURADO', 'EQUIPAMENTO'), false);
  const frota = [{ id: 'MP01', tipo: 'MINI PÁ' }];
  const lanc = [
    { eq: 'MP01', data: '2026-11-02', jan: 9, hoper: 5, pc: [{ causa: 'PNEU FURADO', resp: 'EQUIPAMENTO', dur: 2 }, { causa: 'ÁREA NÃO LIBERADA', resp: 'PROCESSO', dur: 2 }] },
    { eq: 'MP01', data: '2026-11-03', jan: 9, hoper: 9, pc: [] }
  ];
  const cf = { eq: { MP01: { cont: 1, h: 9 } } };
  const sem = gradeEquipFrota({ cfgConj: cf, frota, lanc, dias, util });
  assert.equal(sem.lista[0].real['2026-11-02'], 5, 'sem glosa configurada: horas operadas (como antes)');
  const com = gradeEquipFrota({ cfgConj: cf, frota, lanc, dias, util, glosa: criarGlosa({}) });
  const e = com.lista[0];
  assert.equal(e.real['2026-11-02'], 7, 'alocado 9 − 2 h de quebra; as 2 h de área não liberada são abonadas');
  assert.equal(e.gl['2026-11-02'], 2); assert.equal(e.ab['2026-11-02'], 2);
  assert.equal(e.real['2026-11-04'], 0, 'dia útil sem lançamento: zero');
  assert.equal(e.nl['2026-11-04'], undefined);
  assert.equal(e.tot.real, 16); assert.equal(e.tot.prev, 27);
  assert.deepEqual(Object.keys(e.causas).sort(), ['PNEU FURADO', 'ÁREA NÃO LIBERADA']);
  const sc = gradeEquipFrota({ cfgConj: cf, frota, lanc: [{ eq: 'MP01', data: '2026-11-02', jan: 9, hoper: 8, pc: [{ causa: '', resp: '', dur: 1 }] }], dias, util, glosa: criarGlosa({}) });
  assert.deepEqual(sc.lista[0].semCausa, ['2026-11-02']);
});

test('Conferência: dia sem validação é vermelho; dias antigos, ponto, cargo, matrícula e equipamentos são amarelos; o RH mudar é azul', () => {
  const as = alertasConj({ k: 'patio', nome: 'Pátio',
    areasDias: [{ dt: '2026-11-03', area: 'RECEBIMENTO', st: 'validado' }, { dt: '2026-11-03', area: 'PREPARAÇÃO', st: 'enviado' }, { dt: '2026-11-04', area: 'RECEBIMENTO', st: 'pendente' }, { dt: '2026-11-10', area: 'RECEBIMENTO', st: 'antigo' }],
    difsRH: [{ dt: '2026-11-03', area: 'RECEBIMENTO', nome: 'FULANO', de: 'P', para: 'FT' }],
    difsPonto: [{ dt: '2026-11-03', nome: 'BELTRANO', escala: 'P', ponto: 'FT' }],
    pessoas: [{ nome: 'FULANO', cargo: 'EXECUTANTE', mat: '10', turno: false }, { nome: 'CICLANO', cargo: 'ANALISTA', mat: '', turno: false }],
    depara: {}, equip: [{ id: 'MP01', tipo: 'MINI PÁ', semHoras: ['2026-11-04'] }], paradasSemCausa: [{ dt: '2026-11-02', eq: 'MP01' }], cfgSalvo: false, escMes: { st: 'enviado' } });
  const por = id => as.find(a => a.id === id);
  assert.equal(por('naoval|patio|2026-11-03').nivel, 'critico');
  assert.match(por('naoval|patio|2026-11-03').det, /PREPARAÇÃO/);
  assert.ok(!por('naoval|patio|2026-11-03').det.includes('RECEBIMENTO'), 'área validada não entra');
  assert.equal(por('naoval|patio|2026-11-04').nivel, 'critico');
  assert.equal(por('antigo|patio|2026-11').nivel, 'atencao');
  assert.equal(por('rh|patio|2026-11-03|RECEBIMENTO').nivel, 'info');
  assert.equal(por('ponto|patio|2026-11-03').nivel, 'critico'); // diferença com o ponto só sai com decisão
  assert.equal(por('cargo|patio|ANALISTA|A').nivel, 'atencao');
  assert.ok(!as.some(a => a.id.startsWith('cargo|patio|EXECUTANTE')), 'cargo reconhecido não gera alerta');
  assert.equal(por('semmat|patio').det, 'CICLANO');
  assert.equal(por('eqsem|patio|MP01').nivel, 'atencao');
  assert.ok(por('parsem|patio')); assert.ok(por('cfg|patio')); assert.equal(por('escmes|patio').nivel, 'atencao');
  assert.equal(alertasConj({ k: 'patio', escMes: null }).find(a => a.id === 'escmes|patio').nivel, 'info', 'sem Escala do mês: só para saber');
  assert.equal(alertasConj({ k: 'patio', escMes: { st: 'aprovado' } }).length, 0, 'tudo certo: nenhum alerta');
  // diferença do ponto validada pelo RH (Folha de ponto): sai do alerta amarelo e vira selo azul
  const vs = alertasConj({ k: 'patio', escMes: { st: 'aprovado' }, difsPonto: [{ dt: '2026-11-03', nome: 'BELTRANO', escala: 'P', ponto: 'FT', val: 'Validado pela escala · Outro · Ana 03/11 10:00' }, { dt: '2026-11-03', nome: 'FULANO', escala: 'FT', ponto: 'FT', val: 'Validado pelo ponto · Ana 03/11 10:00', bate: true }, { dt: '2026-11-04', nome: 'CICLANO', escala: 'P', ponto: 'FT' }] });
  assert.ok(!vs.some(a => a.id === 'ponto|patio|2026-11-03'), 'dia com tudo validado: sem alerta');
  assert.equal(vs.find(a => a.id === 'ponto|patio|2026-11-04').aValidar, 1);
  const sel = vs.find(a => a.id === 'pontoval|patio|2026-11'); assert.equal(sel.nivel, 'info'); assert.ok(sel.selo);
  assert.match(sel.det, /BELTRANO 03\/11 \(Validado pela escala\)/); assert.match(sel.det, /escala ajustada/);
  assert.equal(bloqueios(vs, {}).total, 1, 'só a que falta validar pede justificativa');
  const ord = ordenar(as); assert.equal(ord[0].nivel, 'critico'); assert.equal(ord[ord.length - 1].nivel, 'info');
  const b = bloqueios(as, { 'ponto|patio|2026-11-03': { txt: 'Ponto esqueceu de bater, conferido com o líder' } });
  assert.equal(b.criticos.length, 3);
  assert.ok(b.criticos.some(a => a.id === 'ponto|patio|2026-11-03'), 'justificar não tira a diferença com o ponto');
  assert.equal(b.total, 3 + as.filter(a => a.nivel === 'atencao').length);
});

test('efetivo real: quadro por função (ADM e turno) × contratado, e quem fica fora da medição', () => {
  const pessoas = [{ nome: 'A', cargo: 'EXECUTANTE', turno: false }, { nome: 'B', cargo: 'EXECUTANTE', turno: false }, { nome: 'C', cargo: 'OPERADOR DE PROCESSOS', turno: true }, { nome: 'D', cargo: 'TÉCNICO DE PROCESSO', turno: false }];
  const cf = { fun: { execA: { adm: 3 }, opT: { turno: 1 } } };
  const grade = gradePessoas({ k: 'patio', cfgConj: cf, pessoas: pessoas.map((p, i) => ({ ...p, id: String(i) })), dias, util, turnoDe: p => p.turno, presente: () => true });
  const ef = efetivoReal({ k: 'patio', ym: '2026-11', cfgConj: cf, pessoas, grade, diasUteis: 3, dias: 3 });
  const ex = ef.linhas.find(l => l.id === 'execA');
  assert.equal(ex.quadroA, 2); assert.equal(ex.difA, -1); assert.equal(ex.mediaA, 2);
  const op = ef.linhas.find(l => l.id === 'opT');
  assert.equal(op.quadroT, 1); assert.equal(op.turno, 1); assert.equal(op.mediaT, 1);
  assert.deepEqual(ef.fora, [{ cargo: 'TÉCNICO DE PROCESSO', nomes: ['D'] }]);
  assert.equal(ef.tot.adm, 3); assert.equal(ef.tot.quadroA, 2);
});

const dadosConj = (real = 1) => {
  const pes = { linhas: [{ id: 'execA', real: { [dias[0]]: real, [dias[1]]: 1 }, tot: { prev: 2, real: real + 1 } }, { id: 'sup', real: {}, tot: { prev: 0, real: 0 } }], tot: { sPrev: 2, sReal: real + 1 } };
  const equ = { lista: [{ id: 'MP01', real: { [dias[0]]: 9 } }], tot: { sPrev: 18, sReal: 9 } };
  return { dias: dias.slice(0, 2), pes, equ, he: { diurnas: { s: 3 }, noturnas: { s: 1 } } };
};
test('foto do fechamento: guarda totais e o dia a dia; acusa o que mudou depois', () => {
  const f = fotoConj(dadosConj());
  assert.deepEqual(f.fun, { execA: [1, 1] }, 'só funções com previsto ou realizado');
  assert.deepEqual(f.eq, { MP01: [9, 0] });
  assert.equal(f.real, 2); assert.equal(f.eqReal, 9); assert.equal(f.heD, 3); assert.equal(f.fim, '2026-11-03');
  assert.deepEqual(difFoto(f, fotoConj(dadosConj())), [], 'iguais');
  const d = difFoto(f, fotoConj(dadosConj(0)));
  assert.ok(d.some(t => t.startsWith('Pessoas realizadas: era 2, agora 1')));
  assert.ok(d.some(t => t.startsWith('Executante Adm: mudou nos dias 01')));
  assert.deepEqual(difFoto(null, f), []);
});

test('comparação com a planilha oficial', () => {
  const r = compararPlanilha({ prev: 100, real: 95.5, eq: '' }, { prev: 100, real: 96, eqReal: 50 });
  assert.equal(r.length, 2, 'campo vazio fica de fora');
  assert.deepEqual(r[1], { rot: 'Pessoas realizadas (pessoa-dia)', ofi: 95.5, sis: 96, dif: 0.5 });
  assert.deepEqual(compararPlanilha(null, {}), []);
});

test('passos do fechamento: conferir → fechar → reabrir, com quem pode e o que bloqueia', () => {
  const ctx = (x = {}) => ({ st: 'aberto', perfil: 'confere', mesAcabou: true, bloq: 0, ...x });
  assert.equal(podeAcao('conferir', ctx()), '');
  assert.match(podeAcao('conferir', ctx({ perfil: 'leitor' })), /perfil Gestor ou Confere/);
  assert.match(podeAcao('conferir', ctx({ mesAcabou: false })), /não terminou/);
  assert.match(podeAcao('conferir', ctx({ bloq: 3 })), /3 pendências/);
  assert.match(podeAcao('fechar', ctx({ st: 'conferido' })), /Gestor/, 'Confere não fecha');
  assert.equal(podeAcao('fechar', ctx({ st: 'conferido', perfil: 'gestor' })), '');
  assert.match(podeAcao('fechar', ctx({ st: 'aberto', perfil: 'admin' })), /conferir/);
  assert.match(podeAcao('fechar', ctx({ st: 'conferido', perfil: 'admin', bloq: 1 })), /1 pendência/);
  assert.equal(podeAcao('voltar', ctx({ st: 'conferido' })), '');
  assert.equal(podeAcao('reabrir', ctx({ st: 'fechado', perfil: 'admin' })), '');
  assert.notEqual(podeAcao('reabrir', ctx({ st: 'fechado', perfil: 'gestor' })), '', 'só o administrador reabre');
  const q = { uid: 'u1', nome: 'Fulano' };
  const c = novoFech({}, 'conferir', q, '2026-12-02T10:00:00Z');
  assert.equal(c.st, 'conferido'); assert.equal(c.conf.nome, 'Fulano'); assert.equal(c.hist.length, 1);
  assert.throws(() => novoFech(c, 'fechar', q, '2026-12-02T11:00:00Z'), /números/);
  const f = novoFech(c, 'fechar', q, '2026-12-02T11:00:00Z', { snap: { patio: {} } });
  assert.equal(f.st, 'fechado'); assert.equal(f.ver, 1); assert.deepEqual(f.snap, { patio: {} });
  assert.throws(() => novoFech({ ...c, ...f }, 'reabrir', q, '2026-12-03T09:00:00Z'), /motivo/);
  const r = novoFech({ ...c, ...f }, 'reabrir', q, '2026-12-03T09:00:00Z', { mot: 'Atestado entregue depois' });
  assert.equal(r.st, 'aberto'); assert.equal(r.hist[r.hist.length - 1].mot, 'Atestado entregue depois'); assert.equal(r.snap, undefined, 'a foto antiga fica');
  const f2 = novoFech({ ...c, ...f, ...r }, 'fechar', q, '2026-12-03T10:00:00Z', { snap: {} });
  assert.equal(f2.ver, 2, 'versão sobe a cada fechamento');
  assert.equal(passoAtual({ st: 'aberto', mesAcabou: true, naoValidados: 2, bloq: 5 }).n, 1);
  assert.equal(passoAtual({ st: 'aberto', mesAcabou: true, naoValidados: 0, bloq: 5 }).n, 2);
  assert.equal(passoAtual({ st: 'aberto', mesAcabou: true, naoValidados: 0, bloq: 0 }).n, 3);
  assert.equal(passoAtual({ st: 'conferido' }).n, 4);
  assert.match(passoAtual({ st: 'aberto', mesAcabou: true, naoValidados: 2, bloq: 5 }).txt, /2 dias/);
});

test('equipamentos pelo contrato: vagas = operadores ADM; glosa das paradas; manutenção e fora de operação; reserva cobre', () => {
  assert.equal(funDoTipo('MÉDIA PRESSÃO'), 'motMP'); assert.equal(funDoTipo('Caminhão Alta Pressão'), 'motAP');
  assert.equal(funDoTipo('MINI PÁ'), 'minipa'); assert.equal(funDoTipo('MINI RETRO'), 'miniesc'); assert.equal(funDoTipo('RETRO'), 'retro'); assert.equal(funDoTipo('VARREDEIRA'), '');
  // padrão de novembro: Pátio 3 motoristas MP + 3 Mini Pá; Bateria 1 + 2 (o turno da Mini Pá não soma)
  assert.deepEqual(vagasDoContrato({}, 'patio', '2026-12').map(v => [v.fun, v.qtd]), [['minipa', 3], ['motMP', 3]]);
  assert.deepEqual(vagasDoContrato({}, 'bateria', '2026-12').map(v => [v.fun, v.qtd]), [['minipa', 2], ['motMP', 1]]);
  const ds = ['2026-12-01', '2026-12-02', '2026-12-06'];
  const ut = dt => dt !== '2026-12-06';
  const cf = { fun: { motMP: { adm: 2 } } };
  const frota = [{ id: 'C1', tipo: 'MÉDIA PRESSÃO' }, { id: 'C2', tipo: 'MÉDIA PRESSÃO' }, { id: 'C3', tipo: 'MÉDIA PRESSÃO' }, { id: 'V1', tipo: 'VARREDEIRA' }, { id: 'MP1', tipo: 'MINI PÁ' }];
  const lanc = [
    { eq: 'C1', data: '2026-12-01', jan: 9, status: 'EM OPERAÇÃO', pc: [{ causa: 'PNEU', resp: 'EQUIPAMENTO', dur: 2 }, { causa: 'ÁREA', resp: 'PROCESSO', dur: 1 }] },
    { eq: 'C2', data: '2026-12-01', jan: 9, status: 'EM MANUTENÇÃO', pc: [] },
    { eq: 'C1', data: '2026-12-02', jan: 9, status: 'FORA DE OPERAÇÃO', pc: [] },
    { eq: 'C2', data: '2026-12-02', jan: 5, status: 'EM OPERAÇÃO', pc: [{ causa: 'MOTOR', resp: 'EQUIPAMENTO', dur: 5 }] },
    { eq: 'C3', data: '2026-12-02', jan: 4, status: 'EM OPERAÇÃO', pc: [] }, // reserva entrou no lugar do C2
    { eq: 'V1', data: '2026-12-01', jan: 9, status: 'EM OPERAÇÃO', pc: [] },
    { eq: 'MP1', data: '2026-12-01', jan: 9, status: 'EM OPERAÇÃO', pc: [] }, // Mini Pá sem operador no contrato: fora
    { eq: 'C1', data: '2026-12-06', jan: 9, status: 'HORA EXTRA', pc: [] }
  ];
  const g = gradeEquip({ k: 'patio', ym: '2026-12', cfgConj: cf, frota, lanc, dias: ds, util: ut, statusHE: ['HORA EXTRA', 'HE NOTURNA'], glosa: criarGlosa({}) });
  assert.deepEqual(g.lista.map(v => v.nome), ['Caminhão Média Pressão 1', 'Caminhão Média Pressão 2'], 'uma vaga por operador; não lista a frota');
  assert.equal(g.tot.prev['2026-12-01'], 18); assert.equal(g.tot.prev['2026-12-06'], 0);
  assert.equal(g.tot.real['2026-12-01'], 7, 'C1: 9 − 2 de quebra (a hora de processo é abonada); C2 em manutenção sem parada = 0');
  assert.equal(g.tot.gl['2026-12-01'], 11);
  assert.equal(g.tot.real['2026-12-02'], 13, 'fora de operação sem parada é abonado (9) + reserva 4; o C2 parado 5 h vira glosa');
  assert.equal(g.tot.real['2026-12-06'], 0, 'fim de semana e hora extra fora');
  assert.equal(g.tot.sPrev, 36); assert.equal(g.tot.sReal, 20);
  assert.deepEqual(g.semTipo, ['V1']);
  const gr = g.grupos[0]; assert.equal(gr.qtd, 2); assert.equal(gr.det['2026-12-02'].length, 3);
  assert.deepEqual(gr.semLanc, []);
  assert.ok(gr.causas['EM MANUTENÇÃO (sem parada lançada)'].desc); assert.equal(gr.causas['FORA DE OPERAÇÃO (sem parada lançada)'].desc, false);
  // vaga sem lançamento em dia útil
  const g2 = gradeEquip({ k: 'patio', ym: '2026-12', cfgConj: { fun: { motMP: { adm: 3 } } }, frota, lanc: lanc.slice(0, 2), dias: ds, util: ut, glosa: criarGlosa({}) });
  assert.deepEqual(g2.grupos[0].semLanc.map(s => [s.dt, s.falta]), [['2026-12-01', 1], ['2026-12-02', 3]]);
  // 4 caminhões lançados e 3 no contrato: no máximo 27 h
  const muitos = ['C1', 'C2', 'C3', 'C4'].map(eq => ({ eq, data: '2026-12-01', jan: 9, status: 'EM OPERAÇÃO', pc: [] }));
  const g3 = gradeEquip({ k: 'patio', ym: '2026-12', cfgConj: { fun: { motMP: { adm: 3 } } }, frota: [...frota, { id: 'C4', tipo: 'MÉDIA PRESSÃO' }], lanc: muitos, dias: ['2026-12-01'], util: ut, glosa: criarGlosa({}) });
  assert.equal(g3.tot.sReal, 27);
});

test('Conferência lado a lado: cor dos dias, dia que abre, próximo pendente e linhas do dia', async () => {
  const { corDosDias, diaInicial, proximoPendente, linhasDoDia, alertaDaGrade } = await import('../public/contas/medicao-fechamento.js');
  const dias = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05'];
  const cores = corDosDias({
    dias,
    areasDias: [{ dt: '2026-12-01', area: 'A', st: 'validado' }, { dt: '2026-12-03', area: 'A', st: 'enviado' }, { dt: '2026-12-03', area: 'B', st: 'pendente' }, { dt: '2026-12-04', area: 'A', st: 'antigo' }],
    difsPonto: [{ dt: '2026-12-02', nome: 'X' }, { dt: '2026-12-02', nome: 'Y' }, { dt: '2026-12-03', nome: 'Z' }, { dt: '2026-12-04', nome: 'W', val: 'Validado pelo ponto' }],
    temPonto: dt => dt !== '2026-12-05'
  });
  assert.deepEqual(cores.map(c => c.st), ['ok', 'dif', 'rh', 'ok', 'sem']);
  assert.equal(cores[1].n, 2); assert.equal(cores[2].n, 2); assert.equal(cores[2].dif, 1);
  assert.equal(diaInicial(cores), '2026-12-02');
  assert.equal(diaInicial(cores, '2026-12-05'), '2026-12-05');
  assert.equal(diaInicial(cores, '2026-11-30'), '2026-12-02');
  assert.equal(diaInicial(corDosDias({ dias: ['2026-12-01', '2026-12-02'] })), '2026-12-02');
  assert.equal(proximoPendente(cores, '2026-12-02'), '2026-12-03');
  assert.equal(proximoPendente(cores, '2026-12-03'), '2026-12-02');
  assert.equal(proximoPendente(corDosDias({ dias }), '2026-12-01'), '');
  const difs = [{ id: '2', nome: 'Bia', val: 'Validado pela escala' }, { id: '1', nome: 'Caio' }, { id: '3', nome: 'Ana' }];
  assert.deepEqual(linhasDoDia(difs).map(l => `${l.nome}:${l.est}`), ['Ana:dif', 'Caio:dif', 'Bia:val']);
  const todos = [{ id: '1', nome: 'Caio' }, { id: '9', nome: 'Davi' }, { id: '8', nome: 'Abel' }];
  assert.deepEqual(linhasDoDia(difs, todos, { mostrarTodos: true }).map(l => `${l.nome}:${l.est}`), ['Ana:dif', 'Caio:dif', 'Bia:val', 'Abel:ok', 'Davi:ok']);
  assert.ok(alertaDaGrade({ id: 'naoval|patio|2026-12-01' })); assert.ok(alertaDaGrade({ id: 'pontoval|patio|2026-12' })); assert.ok(!alertaDaGrade({ id: 'rh|patio|x' }));
});

test('um número só de pendências, decidir em lote e dias prontos para o RH validar', async () => {
  const { pendencias, textoPendencias, gruposDif, diasProntos, corDosDias } = await import('../public/contas/medicao-fechamento.js');
  const areasDias = [{ dt: '2026-12-01', area: 'A', st: 'enviado' }, { dt: '2026-12-01', area: 'B', st: 'pendente' }, { dt: '2026-12-02', area: 'A', st: 'validado' }, { dt: '2026-12-03', area: 'A', st: 'antigo' }];
  const difsPonto = [{ k: 'patio', dt: '2026-12-02', id: '1', nome: 'Ana', escala: 'F', ponto: 'P' }, { k: 'patio', dt: '2026-12-02', id: '2', nome: 'Bia', escala: 'F', ponto: 'P' },
    { k: 'patio', dt: '2026-12-03', id: '1', nome: 'Ana', escala: 'F', ponto: 'P' }, { k: 'bateria', dt: '2026-12-02', id: '9', nome: 'Caio', escala: 'P', ponto: 'FT' },
    { k: 'patio', dt: '2026-12-04', id: '3', nome: 'Davi', escala: 'P', ponto: 'FT', val: 'Validado pelo ponto' }];
  const alertas = [{ id: 'naoval|patio|2026-12-01', nivel: 'critico' }, { id: 'ponto|patio|2026-12-02', nivel: 'atencao' }, { id: 'cargo|patio|X|A', nivel: 'atencao' }, { id: 'semmat|patio', nivel: 'atencao' }, { id: 'escmes|patio', nivel: 'info' }];
  // 1 dia sem validação (as 2 áreas do dia 01 contam como 1), 4 diferenças sem decisão, 2 avisos (cargo e matrícula)
  assert.deepEqual(pendencias({ areasDias, difsPonto, alertas }), { rh: 1, difs: 4, outros: 2, total: 7 });
  // o aviso justificado sai da conta; a diferença com o ponto só sai com decisão
  const just = { 'ponto|patio|2026-12-02': { txt: 'conferido com o líder' }, 'semmat|patio': { txt: 'terceiro' } };
  assert.deepEqual(pendencias({ areasDias, difsPonto, alertas, just }), { rh: 1, difs: 4, outros: 1, total: 6 }); // a justificativa não tira diferença com o ponto
  assert.equal(textoPendencias({ rh: 1, difs: 2, outros: 0 }), '1 dia sem validação do RH · 2 diferenças com o ponto');
  assert.equal(textoPendencias({ rh: 0, difs: 0, outros: 0 }), '');
  // grupos: o par (escala, ponto) junta; a validada fica de fora; o maior primeiro
  const gs = gruposDif(difsPonto);
  assert.deepEqual(gs.map(g => [g.ch, g.itens.length, g.pessoas]), [['F>P', 3, 2], ['P>FT', 1, 1]]);
  assert.deepEqual(gs[0].itens.map(d => `${d.dt.slice(8)} ${d.nome}`), ['02 Ana', '02 Bia', '03 Ana']);
  // prontos: dia com área sem validação, sem diferença e com ponto
  const cores = corDosDias({ dias: ['2026-12-01', '2026-12-02', '2026-12-05'], areasDias: [...areasDias, { dt: '2026-12-02', area: 'B', st: 'enviado' }, { dt: '2026-12-05', area: 'A', st: 'enviado' }], difsPonto });
  assert.deepEqual(diasProntos(cores, dt => dt !== '2026-12-05'), ['2026-12-01']);
});

test('conferir dia a dia: conta os dias marcados que continuam batendo e os que voltaram a ter pendência', async () => {
  const { diasConferidos, diasDaVista } = await import('../public/contas/medicao-fechamento.js');
  const cores = [{ dt: '2026-12-01', st: 'ok' }, { dt: '2026-12-02', st: 'ok' }, { dt: '2026-12-03', st: 'dif' }, { dt: '2026-12-04', st: 'rh' }, { dt: '2026-12-05', st: 'sem' }];
  const dias = { '2026-12-01': { nome: 'Ana' }, '2026-12-03': { nome: 'Ana' } };
  assert.deepEqual(diasConferidos(cores, dias), { total: 5, conf: 1, aConferir: ['2026-12-02'], perdeu: ['2026-12-03'] });
  assert.deepEqual(diasConferidos(cores), { total: 5, conf: 0, aConferir: ['2026-12-01', '2026-12-02'], perdeu: [] });
  // por conjunto: na Coqueria o dia só conta com os dois marcados
  const m = { 'patio|2026-12-01': { nome: 'Ana' }, 'bateria|2026-12-01': { nome: 'Ana' }, 'patio|2026-12-02': { nome: 'Ana' } };
  assert.deepEqual(Object.keys(diasDaVista(m, ['patio'])), ['2026-12-01', '2026-12-02']);
  assert.deepEqual(Object.keys(diasDaVista(m, ['patio', 'bateria'])), ['2026-12-01']);
  assert.deepEqual(diasDaVista(m, []), {});
});

test('medição: hora extra da escala × ponto e ADM em fim de semana viram aviso (18/12/2026)', () => {
  const as = alertasConj({ k: 'patio', difsHE: [{ dt: '2026-12-05', nome: 'Ana', escala: true, ponto: 0 }, { dt: '2026-12-06', nome: 'Bia', escala: false, ponto: 2.5 }], admFds: [{ dt: '2026-12-06', nome: 'Caio' }] });
  const he = as.find(a => a.id === 'hedif|patio'); assert.equal(he.nivel, 'atencao'); assert.match(he.titulo, /2 pessoas-dia/);
  assert.match(he.det, /Na escala e não no ponto.*Ana 05\/12/); assert.match(he.det, /No ponto e não na escala.*Bia 06\/12 \(2,5 h\)/);
  assert.equal(as.find(a => a.id === 'admfds|patio').nivel, 'info');
  assert.ok(!alertasConj({ k: 'patio' }).some(a => /^(hedif|admfds)\|/.test(a.id)), 'sem diferença, sem aviso');
});
