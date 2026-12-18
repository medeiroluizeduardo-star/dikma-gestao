// SESMT e Segurança: contas sem tela (public/contas/sesmt.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../public/contas/sesmt.js';

const u = (uid, seguranca, extra = {}) => ({ uid, nome: uid, papel: 'leitor', acesso: seguranca ? { seguranca } : {}, escopos: [], ...extra });
const admin = { uid: 'adm', nome: 'Adm', papel: 'admin', acesso: { administracao: 'admin' }, escopos: [] };
const tec = u('tec', 'trata'), reg = u('reg', 'registra'), lei = u('lei', 'leitor'), nada = u('nada', null);
const sup = { uid: 'sup', nome: 'Sup', papel: 'supervisor', area: 'PREPARAÇÃO', acesso: { operacao: 'supervisor' }, escopos: ['patio'] };

test('checklists: FPS começa vazio (critérios da empresa) e 5S, NR-18 e NR-24 com os tópicos pedidos', () => {
  assert.equal(S.checklist(null, 'fps').length, 0);
  assert.deepEqual(S.checklist(null, 's5').map(i => i.t), ['Organização', 'Limpeza', 'Descarte', 'Identificação', 'Conservação']);
  assert.equal(S.checklist(null, 'nr18').length, 5);
  assert.equal(S.checklist(null, 'nr24')[0].t, 'Instalações sanitárias');
  const cfg = { check: { fps: [{ id: 'fps1', t: 'Critério A', ref: 'PRO-1' }, { id: 'fps2', t: 'Critério B', ativo: false }] } };
  assert.deepEqual(S.itensInsp(cfg, 'fps'), [{ id: 'fps1', t: 'Critério A', ref: 'PRO-1', r: '', obs: '' }]);
  assert.equal(S.novoIdItem(cfg.check.fps, 'fps'), 'fps3');
});

test('conformidade: conformes ÷ (conformes + não conformes), uma casa; N/A não conta', () => {
  const it = (...rs) => rs.map(r => ({ r }));
  assert.equal(S.conformidade(it('c', 'c', 'nc')), 66.7);
  assert.equal(S.conformidade(it('c', 'na')), 100);
  assert.equal(S.conformidade(it('na')), null);
  assert.equal(S.faixa(95), 'ok'); assert.equal(S.faixa(80), 'atencao'); assert.equal(S.faixa(50), 'critico');
});

test('permissões: SESMT edita tudo, registra só o próprio aberto, leitor só vê, supervisor vê a área', () => {
  const r = { tipo: 'sopsif', por: 'reg', conj: 'patio', status: 'aberta', em: Date.now() };
  assert.ok(S.editaU(tec, r)); assert.ok(S.editaU(admin, r)); assert.ok(S.editaU(reg, r));
  assert.ok(!S.editaU(reg, { ...r, status: 'concluida' }), 'concluído: só o SESMT');
  assert.ok(S.editaU(tec, { ...r, status: 'concluida' }));
  assert.ok(!S.editaU(lei, r)); assert.ok(!S.editaU(u('reg2', 'registra'), r));
  const insp = { tipo: 'fps', por: 'reg', status: 'concluida', em: Date.now() - 25 * 36e5 };
  assert.ok(!S.editaU(reg, insp), 'inspeção: autor só nas primeiras 24 h');
  assert.ok(S.editaU(reg, { ...insp, em: Date.now() }));
  assert.ok(S.veU(lei, r)); assert.ok(S.veU(sup, r)); assert.ok(!S.veU(sup, { ...r, conj: 'bateria' }));
  assert.ok(!S.veU(nada, r)); assert.ok(S.veU(nada, { ...r, respUid: 'nada' }), 'o responsável vê a ação dele');
  assert.ok(!S.criaU(lei) && S.criaU(reg) && !S.configuraU(tec) && S.configuraU(u('g', 'gestor')));
});

test('execução da ação: responsável e supervisor da área até concluir; reabrir só o SESMT', () => {
  const a = { por: 'tec', respUid: 'reg', conj: 'patio', status: 'aberta' };
  assert.ok(S.executaU(reg, a)); assert.ok(S.executaU(sup, a)); assert.ok(!S.executaU(lei, a));
  assert.ok(!S.executaU(reg, { ...a, status: 'concluida' })); assert.ok(S.executaU(tec, { ...a, status: 'concluida' }));
});

test('vencida e situação do plano de trabalho', () => {
  assert.ok(S.vencida({ status: 'aberta', prazo: '2026-12-01' }, '2026-12-02'));
  assert.ok(!S.vencida({ status: 'concluida', prazo: '2026-12-01' }, '2026-12-02'));
  assert.ok(!S.vencida({ status: 'aberta', prazo: '' }, '2026-12-02'));
  assert.equal(S.situacaoTrab({ status: 'aberta', data: '2026-12-01' }, '2026-12-02'), 'atrasada');
  assert.equal(S.situacaoTrab({ status: 'aberta', data: '2026-12-01', prazo: '2026-12-05' }, '2026-12-02'), 'pendente');
  assert.equal(S.situacaoTrab({ status: 'concluida', data: '2026-12-01' }, '2026-12-09'), 'realizada');
});

test('repetição: semanal, quinzenal e mensal até a data final (31 vira o último dia do mês)', () => {
  assert.deepEqual(S.datasRepeticao('2026-12-01', 'semanal', '2026-12-22'), ['2026-12-01', '2026-12-08', '2026-12-15', '2026-12-22']);
  assert.deepEqual(S.datasRepeticao('2026-12-01', 'quinzenal', '2026-12-31'), ['2026-12-01', '2026-12-15', '2026-12-29']);
  assert.deepEqual(S.datasRepeticao('2027-01-31', 'mensal', '2027-04-30'), ['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30']);
  assert.deepEqual(S.datasRepeticao('2026-12-01', '', '2027-12-01'), ['2026-12-01']);
  assert.equal(S.datasRepeticao('2026-01-01', 'semanal', '2030-01-01').length, S.MAX_REPETE);
  assert.deepEqual(S.semanaDe('2026-12-16'), ['2026-12-14', '2026-12-20']);
  assert.deepEqual(S.mesDe('2027-02-10'), ['2027-02-01', '2027-02-28']);
  assert.equal(S.calendarioMes('2026-12', [], () => '').length, 5);
});

test('ações geradas: só os itens não conformes e desvios com plano e sem ação; nada duplicado', () => {
  const plano = { desc: 'Arrumar', resp: 'Fulano', respUid: 'f', prazo: '2026-12-20' };
  const insp = { id: 'i1', tipo: 'cant', cat: 's5', data: '2026-12-10', area: 'PÁTIO', conj: 'patio', itens: [{ r: 'c' }, { r: 'nc', obs: 'x', plano }, { r: 'nc', obs: 'y', acao: 'jaTem', plano }, { r: 'nc', obs: 'z' }] };
  const g = S.acoesAGerar(insp, '2026-12-10');
  assert.equal(g.length, 1); assert.equal(g[0].i, 1);
  assert.deepEqual(g[0].dados.origem, { tipo: 'cant', id: 'i1', rot: 'Inspeção 5S · PÁTIO · 10/12/2026' });
  assert.equal(g[0].dados.status, 'aberta'); assert.equal(g[0].dados.prazo, '2026-12-20'); assert.equal(g[0].dados.aberta, '2026-12-10');
  const cam = { id: 'c1', tipo: 'cam', data: '2026-12-10', area: 'PÁTIO', obs: [{ tipo: 'boa', t: 'ok', plano }, { tipo: 'desvio', t: 'sem óculos', plano }] };
  assert.deepEqual(S.acoesAGerar(cam, '2026-12-10').map(x => x.i), [1]);
  assert.equal(S.acoesAGerar({ tipo: 'sopsif' }, '2026-12-10').length, 0);
});

test('o que falta: campos obrigatórios, plano incompleto e evidência para concluir a ação', () => {
  assert.ok(S.faltaReg({ tipo: 'sopsif', data: '2026-12-10' }).some(f => f.includes('número')));
  const cant = { tipo: 'cant', cat: 's5', data: '2026-12-10', area: 'PÁTIO', resp: 'Eu', itens: [{ r: 'nc', obs: '', plano: { desc: 'x' } }] };
  const f = S.faltaReg(cant, '2026-12-10');
  assert.ok(f.some(x => x.includes('descreva a não conformidade'))); assert.ok(f.some(x => x.includes('responsável'))); assert.ok(f.some(x => x.includes('prazo')));
  assert.ok(S.faltaReg({ tipo: 'fps', data: '2026-12-10', area: 'A', resp: 'E', itens: [] }).some(x => x.includes('Checklists do SESMT')));
  assert.deepEqual(S.faltaReg({ tipo: 'cam', data: '2026-12-10', hora: '09:00', area: 'A', resp: 'E', obs: [{ tipo: 'boa', t: 'bom' }] }, '2026-12-10'), []);
  assert.ok(S.faltaReg({ tipo: 'cam', data: '2026-12-11', hora: '09:00', area: 'A', resp: 'E', obs: [{ tipo: 'boa', t: 'b' }] }, '2026-12-10').some(x => x.includes('futuro')));
  assert.ok(S.faltaAcao({ desc: 'x', area: 'A', resp: 'R', prazo: '2026-12-10', status: 'concluida' }).some(x => x.includes('evidência')));
  assert.deepEqual(S.faltaAcao({ desc: 'x', area: 'A', resp: 'R', prazo: '2026-12-10', status: 'concluida', evid: 'feito' }), []);
});

test('histórico: mudanças em frases curtas e no máximo 300 entradas', () => {
  const m = S.mudancas({ status: 'aberta', prazo: '2026-12-01', resp: 'A' }, { status: 'concluida', prazo: '2026-12-05', resp: 'A' }, { status: 'status', prazo: 'Prazo', resp: 'Responsável' }, 'trab');
  assert.deepEqual(m, ['Situação: Programada → Realizada', 'Prazo: 05/12/2026']);
  assert.equal(S.juntarHist(Array(299).fill({ t: 'x' }), [{ t: 'a' }, { t: 'b' }]).length, 300);
  assert.equal(S.histItem({ uid: 'u', nome: 'N' }, 'oi', 'X').t, 'oi');
});

test('filtros e painel: período, área, situação e os números do SESMT', () => {
  const h = '2026-12-15';
  const regs = [
    { id: 'a', tipo: 'sopsif', data: '2026-12-01', area: 'PÁTIO', status: 'aberta', prazo: '2026-12-10', num: '1', desc: 'd', resp: 'R' },
    { id: 'b', tipo: 'sopsif', data: '2026-11-01', area: 'BATERIA', status: 'concluida', prazo: '2026-11-10', num: '2', desc: 'd', resp: 'R' },
    { id: 'c', tipo: 'cant', cat: 's5', data: '2026-12-05', area: 'PÁTIO', status: 'concluida', itens: [{ r: 'c' }, { r: 'nc' }] },
    { id: 'd', tipo: 'fps', data: '2026-12-06', area: 'PÁTIO', status: 'concluida', itens: [{ r: 'c' }] },
    { id: 'e', tipo: 'trab', data: '2026-12-02', area: 'PÁTIO', status: 'concluida' },
    { id: 'f', tipo: 'trab', data: '2026-12-03', area: 'PÁTIO', status: 'aberta' },
    { id: 'g', tipo: 'cam', data: '2026-12-04', area: 'PÁTIO', status: 'concluida', obs: [{ tipo: 'desvio' }, { tipo: 'boa' }] },
    { id: 'p', tipo: 'plano', data: '2026-10-01', area: 'PÁTIO', status: 'andamento', prazo: '2027-01-01', etapas: [{ feita: true }, { feita: false }] },
    { id: 'x', tipo: 'sopsif', data: '2026-12-01', area: 'PÁTIO', status: 'aberta', apagado: true }
  ];
  const acoes = [{ id: 'a1', aberta: '2026-12-05', area: 'PÁTIO', status: 'aberta', prazo: '2026-12-10', origem: { tipo: 'cant' } }, { id: 'a2', aberta: '2026-12-05', area: 'PÁTIO', status: 'concluida', prazo: '2026-12-10', origem: { tipo: 'cam' } }];
  assert.equal(S.filtrar(regs, { de: '2026-12-01', ate: '2026-12-31', status: 'vencida', hoje: h }).length, 2, 'SOPSIF vencida e atividade atrasada');
  assert.equal(S.filtrar(regs, { area: 'BATERIA' }).length, 1);
  assert.equal(S.filtrar(acoes, { cat: 'cam' }).length, 1);
  const P = S.painel(regs, acoes, { de: '2026-12-01', ate: '2026-12-31' }, h);
  assert.deepEqual(P.sopsif, { total: 1, abertas: 1, concluidas: 0, vencidas: 1 });
  assert.equal(P.acoes.pendentes, 1); assert.equal(P.acoes.vencidas, 1); assert.equal(P.acoes.pct, 50);
  assert.deepEqual([P.trab.programadas, P.trab.realizadas, P.trab.atrasadas, P.trab.pct], [2, 1, 1, 50]);
  assert.equal(P.insp.total, 2); assert.equal(P.insp.conf, 75); assert.equal(P.insp.porCat.s5.media, 50);
  assert.deepEqual([P.cam.total, P.cam.desvios, P.cam.boas], [1, 1, 1]);
  assert.equal(P.planos.andamento, 1); assert.equal(S.pctPlano(regs[7]), 50);
  assert.equal(P.prioridades[0].tipo, 'trab');
});

test('responsáveis: lista do sistema e os já usados, sem repetir', () => {
  const l = S.responsaveis({ resps: [{ uid: 'u1', nome: 'Ana' }] }, [{ resp: 'ana' }, { resp: 'Bruno', respUid: '' }], [{ resp: 'Carla', respUid: 'u3' }]);
  assert.deepEqual(l.map(x => [x.nome, x.uid]), [['Ana', 'u1'], ['Bruno', ''], ['Carla', 'u3']]);
  assert.deepEqual(S.respsDoSistema([tec, nada, { ...tec, uid: 'b', papel: 'bloqueado' }, sup]).map(x => x.uid), ['sup', 'tec']);
});

// ---- DCP e Troca de capacete (pedido de 18/12: planilhas DCP e aba TROCA DE CAPACETE da matriz) ----
const vazias = n => Array.from({ length: n }, () => []);
const DCP_ABAS = [
  { nome: 'DCP PAG 1', linhas: [...vazias(4), [null, null, null, null, null, null, 'DCP - DIVILGAÇÃO COM PARTICIPAÇÃO'], [], [null, null, null, null, null, null, 'Ocorrência: Queda de material'],
    [null, null, null, null, null, null, 'Data:', new Date(Date.UTC(2026, 10, 19, 12))], [], [null, null, null, null, null, null, 'Supervisor /Lider:  Fulano Exemplo', null, null, null, null, null, 'Área: PREPARAÇÃO'], [], [null, null, null, null, null, null, 'PERGUNTAS'], [],
    [null, null, null, null, null, null, '1 - Existe em nossas atividades situação/risco semelhante ao da ocorrência? Quais?'], [null, null, null, null, null, null, 'Sim, na limpeza das correias'], [],
    [null, null, null, null, null, null, '2 - Temos controle sobre o risco da atividade semelhante a da ocorrência? Quais?'], [],
    [null, null, null, null, null, null, '4 - Será necessário incluir/criar/revisar algum procedimento? Qual?'], [null, null, null, null, null, null, 'Revisar o PRO de limpeza']] },
  { nome: 'DCP PAG 2', linhas: [[], [], [null, null, null, null, null, 'PARTICIPANTES ', null, null, 'DATA:'], [], [null, null, null, null, null, 'ordem', 'Registro', 'Nome ', 'Área'],
    [null, null, null, null, null, 1, 70000001, 'Pessoa Exemplo Um', 'Preparação'], [null, null, null, null, null, 2, null, 'Pessoa Exemplo Dois', null], [null, null, null, null, null, 3]] }
];
test('DCP: lê o formulário preenchido (ocorrência, data, líder, área, respostas e participantes)', () => {
  const r = S.lerDCP(DCP_ABAS);
  assert.equal(r.dcp.ocorr, 'Queda de material');
  assert.equal(r.dcp.data, '2026-11-19');
  assert.equal(r.dcp.resp, 'Fulano Exemplo');
  assert.equal(r.dcp.areaTxt, 'PREPARAÇÃO');
  assert.equal(r.dcp.pergs.length, 3);
  assert.equal(r.dcp.pergs[0].r, 'Sim, na limpeza das correias');
  assert.equal(r.dcp.pergs[1].r, '');
  assert.equal(r.dcp.pergs[2].r, 'Revisar o PRO de limpeza');
  assert.deepEqual(r.dcp.pessoas, [{ mat: '70000001', nome: 'PESSOA EXEMPLO UM', area: 'PREPARAÇÃO' }, { mat: '', nome: 'PESSOA EXEMPLO DOIS', area: '' }]);
  assert.equal(S.lerDCP([{ nome: 'x', linhas: [['DCP', 'outra coisa']] }]), null, 'planilha sem o formulário');
});
test('DCP: o que falta para salvar e a providência vira uma ação só', () => {
  const x = { tipo: 'dcp', data: '2026-12-10', area: 'PREPARAÇÃO', ocorr: '', resp: '', pergs: S.PERGUNTAS_DCP.map(p => ({ p, r: '' })), pessoas: [{ nome: '' }] };
  assert.deepEqual(S.faltaReg(x, '2026-12-18'), ['Preencha a ocorrência divulgada.', 'Escolha o supervisor ou líder que divulgou.', 'Inclua pelo menos um participante.']);
  x.ocorr = 'Queda'; x.resp = 'Líder'; x.pessoas = [{ nome: 'A' }]; x.pergs[3].plano = { desc: 'Revisar procedimento', resp: 'Técnico', prazo: '' };
  assert.deepEqual(S.faltaReg(x, '2026-12-18'), ['Pergunta 4: preencha o prazo.']);
  x.pergs[3].plano.prazo = '2026-12-30';
  assert.deepEqual(S.faltaReg(x, '2026-12-18'), []);
  const ger = S.acoesAGerar({ ...x, id: 'D1' }, '2026-12-18');
  assert.equal(ger.length, 1); assert.equal(ger[0].i, 3); assert.equal(ger[0].dados.origem.tipo, 'dcp');
  x.pergs[3].acao = 'A1';
  assert.equal(S.acoesAGerar({ ...x, id: 'D1' }, '2026-12-18').length, 0, 'não duplica');
  assert.equal(S.listaItens('dcp'), 'pergs');
});
test('Troca de capacete: lê a aba, dias na área, ranking pela nota e sem repetir', () => {
  const abas = [{ nome: 'TROCA DE CAPACETE', linhas: [['TROCA DE CAPACETE'], [], ['COLABORADOR', 'DATA DE INICIO NA ÁREA', 'LÍDER', 'ÁREA', 'DATA DE TROCA', 'OBSERVAÇÃO', 'NOTA', 'RANKING'],
    ['Pessoa A', 46189, 'Líder X', 'TRATAMENTO DE GÁS', 46276, 'TROCADO', null, null], ['Pessoa B', '17/07/2026', 'Líder X', 'PREPARAÇÃO', null, '', 140, 3], ['Pessoa C', null, 'Líder Y', 'PREPARAÇÃO', null, '', 135, 5]] }];
  const r = S.lerCapacete(abas);
  assert.equal(r.itens.length, 2); assert.equal(r.erros.length, 1);
  assert.deepEqual(r.itens.map(i => [i.colab, i.data, i.troca, i.nota]), [['PESSOA A', '2026-06-16', '2026-09-11', ''], ['PESSOA B', '2026-07-17', '', 140]]);
  assert.equal(S.diasCapacete({ data: '2026-06-16', troca: '2026-09-11' }, '2026-12-18'), 87);
  assert.equal(S.diasCapacete({ data: '2026-12-08', troca: '' }, '2026-12-18'), 10);
  const rk = S.rankingCapacete([{ id: 'a', nota: 140 }, { id: 'b', nota: 150 }, { id: 'c', nota: 140 }, { id: 'd', nota: '' }]);
  assert.deepEqual([rk.get('b'), rk.get('a'), rk.get('c'), rk.get('d')], [1, 2, 2, undefined]);
  assert.equal(S.chaveCapacete({ colab: 'Pessoa  A', data: '2026-06-16' }), S.chaveCapacete({ colab: 'PESSOA A', data: '2026-06-16' }));
  assert.deepEqual(S.faltaReg({ tipo: 'cap', data: '2026-06-16', area: 'X', colab: 'A', troca: '2026-06-01', nota: '' }, '2026-12-18'), ['A data de troca não pode ser antes do início na área.']);
});
test('Painel: DCP, troca de capacete e interações + DCP por líder', () => {
  const regs = [{ id: 'd1', tipo: 'dcp', data: '2026-12-10', area: 'A', resp: 'Líder Um', status: 'concluida', pessoas: [{ nome: 'x' }, { nome: 'y' }] },
    { id: 'c1', tipo: 'cap', data: '2026-10-01', area: 'A', troca: '', status: 'aberta' }, { id: 'c2', tipo: 'cap', data: '2026-09-01', area: 'A', troca: '2026-12-05', status: 'concluida' }];
  const inter = [{ data: '2026-12-11', area: 'A', porNome: 'LÍDER UM' }, { data: '2026-12-12', area: 'A', resp: 'Líder Dois' }, { data: '2025-01-01', area: 'A', porNome: 'Fora' }];
  const P = S.painel(regs, [], { de: '2026-12-01', ate: '2026-12-31' }, '2026-12-18', inter);
  assert.deepEqual(P.dcp, { total: 1, participantes: 2, acoes: 0 });
  assert.equal(P.cap.aguardando, 1); assert.equal(P.cap.trocados, 1); assert.equal(P.cap.diasAguardando, 78);
  assert.deepEqual(P.porLider.map(l => [l.nome, l.inter, l.dcp, l.ult]), [['Líder Um', 1, 1, '2026-12-11'], ['Líder Dois', 1, 0, '2026-12-12']]);
});
