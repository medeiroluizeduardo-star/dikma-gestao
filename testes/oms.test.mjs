// Operação › Solicitações de OM: contas sem tela (public/contas/oms.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { veOmsU, trataOmU, areasQueAbre, abreOmU, planejaOmU, areasQuePlaneja, diaDe, atrasada, visaoHoje, visaoSemana, visaoMes, acoesDe, conferirSolicitacao, mudar, tempos, duracao, minutosEntre, filtrar, resumo, linhasExcel, avisosOms, agoraLocal, clienteDe, palpiteCliente, conferirDocs, docsResumo, prazosDe, conferirPrazos, prazoOm, foraDoPrazo, ehClienteDa, PRAZO_PADRAO, observacoes, STATUS, ABERTAS } from '../public/contas/oms.js';

const U = {
  lider: { uid: 'lider', papel: 'lider', area: 'RECEBIMENTO', acesso: { operacao: 'lider' }, escopos: ['patio'] },
  sup: { uid: 'sup', papel: 'supervisor', area: 'PREPARAÇÃO', area2: 'RECEBIMENTO', acesso: { operacao: 'supervisor' }, escopos: ['patio'] },
  tec: { uid: 'tec', papel: 'leitor', acesso: { operacao: 'tecnico' }, escopos: ['patio'] },
  tecBat: { uid: 'tecBat', papel: 'leitor', acesso: { operacao: 'tecnico' }, escopos: ['bateria'] },
  leitor: { uid: 'leitor', papel: 'leitor', acesso: { operacao: 'leitor' }, escopos: ['patio'] },
  rh: { uid: 'rh', papel: 'administrativo', acesso: { rh: 'administrativo' }, escopos: [] },
  adm: { uid: 'adm', papel: 'admin', acesso: { administracao: 'admin' } }
};
const om = (x = {}) => ({ id: 'o1', conj: 'patio', area: 'RECEBIMENTO', titulo: 'Troca de rolete', local: 'Correia 3', status: 'solicitada', solPor: 'lider', hSol: '2026-11-17T07:40', hist: [], ...x });

test('quem vê, abre e trata', () => {
  assert.ok(veOmsU(U.leitor, 'patio') && !veOmsU(U.rh, 'patio') && !veOmsU(U.tecBat, 'patio'));
  assert.ok(trataOmU(U.tec, 'patio') && trataOmU(U.adm, 'patio') && !trataOmU(U.lider, 'patio') && !trataOmU(U.tecBat, 'patio'));
  assert.deepEqual(areasQueAbre(U.lider, 'patio'), ['RECEBIMENTO']);
  assert.deepEqual(areasQueAbre(U.sup, 'patio').sort(), ['PREPARAÇÃO', 'RECEBIMENTO']);
  assert.equal(areasQueAbre(U.adm, 'patio'), null);
  assert.ok(!abreOmU(U.tec, 'patio') && !abreOmU(U.leitor, 'patio') && abreOmU(U.lider, 'patio', 'RECEBIMENTO') && !abreOmU(U.lider, 'patio', 'PREPARAÇÃO'));
});

test('botões conforme a situação e a pessoa', () => {
  assert.deepEqual(acoesDe(om(), U.lider), ['editar', 'cancelar', 'obs', 'docs']);
  assert.deepEqual(acoesDe(om(), U.tec), ['editar', 'aprovar', 'devolver', 'cancelar', 'obs', 'docs', 'apagar']);
  assert.deepEqual(acoesDe(om({ status: 'aprovada' }), U.tec), ['editar', 'enviar', 'cancelar', 'obs', 'docs', 'apagar']);
  assert.deepEqual(acoesDe(om({ status: 'enviada' }), U.tec), ['editar', 'ciente', 'recusar', 'cancelar', 'obs', 'docs', 'apagar'], 'enviada: primeiro a OM atribuída');
  assert.deepEqual(acoesDe(om({ status: 'enviada', hCiente: '2026-11-17T08:40' }), U.tec), ['editar', 'liberar', 'recusar', 'cancelar', 'obs', 'docs', 'apagar'], 'só depois da OM atribuída, liberar');
  assert.deepEqual(acoesDe(om({ status: 'liberada' }), U.lider), ['finalizar', 'obs', 'docs'], 'o líder da área finaliza');
  assert.deepEqual(acoesDe(om({ status: 'aprovada' }), U.lider), ['obs', 'docs'], 'depois de aprovada, o líder só acompanha e marca a documentação');
  assert.deepEqual(acoesDe(om({ status: 'finalizada', hDesb: '2026-11-17T17:00' }), U.tec), ['editar', 'apagar'], 'quem trata edita e apaga mesmo finalizada');
  assert.deepEqual(acoesDe(om(), U.leitor), []);
});

test('solicitação: obrigatórios, área permitida e hora', () => {
  const ok = { area: 'RECEBIMENTO', titulo: 'Troca de rolete', local: 'Correia 3', hSol: '2026-11-17T07:40', prio: 'xx', tipo: 'yy' };
  const y = conferirSolicitacao(ok, ['RECEBIMENTO']); assert.equal(y.prio, 'media'); assert.equal(y.tipo, 'corretiva');
  assert.throws(() => conferirSolicitacao({ ...ok, area: 'PREPARAÇÃO' }, ['RECEBIMENTO']), /só abre OM/);
  assert.throws(() => conferirSolicitacao({ ...ok, titulo: 'oi' }), e => e.campo === 'omTit');
  assert.throws(() => conferirSolicitacao({ ...ok, local: '' }), e => e.campo === 'omLocal');
  assert.throws(() => conferirSolicitacao({ ...ok, hSol: '17/11 07:40' }), e => e.campo === 'omHSol');
  assert.match(agoraLocal(new Date(2026, 10, 17, 7, 5)), /^2026-11-17T07:05$/);
});

test('caminho completo: aprovar, enviar, liberar, finalizar, com horas e histórico', () => {
  const q = { uid: 'tec', nome: 'Técnico' };
  let o = om();
  o = { ...o, ...mudar(o, 'aprovar', q) }; assert.equal(o.status, 'aprovada'); assert.equal(o.aprovNome, 'Técnico');
  o = { ...o, ...mudar(o, 'enviar', q, { numero: ' 4500123 ', cliente: { uid: 'cliP', nome: 'Usuário Pátio' }, contato: 'Ramal 1234', hEnvio: '2026-11-17T08:30' }) }; assert.equal(o.numero, '4500123'); assert.equal(o.cliente, 'Usuário Pátio'); assert.equal(o.clienteUid, 'cliP'); assert.equal(o.contato, 'Ramal 1234'); assert.equal(o.hEnvio, '2026-11-17T08:30');
  assert.throws(() => mudar(o, 'liberar', q, { confirma: true, hEletr: '2026-11-17T09:00' }), /Primeiro registre a OM atribuída/);
  o = { ...o, ...mudar(o, 'ciente', q, { numero: '4500123' }), hCiente: '2026-11-17T08:40' };
  assert.throws(() => mudar(o, 'liberar', q, { hEletr: '2026-11-17T09:00' }), e => e.campo === 'omConf', 'precisa confirmar que o eletricista liberou');
  assert.throws(() => mudar(o, 'liberar', q, { confirma: true }), e => e.campo === 'omHEletr', 'precisa da hora do eletricista');
  assert.throws(() => mudar(o, 'liberar', q, { confirma: true, hEletr: '2026-11-17T08:30' }), e => e.campo === 'omHEletr', 'eletricista antes da OM atribuída');
  assert.throws(() => mudar(o, 'liberar', q, { confirma: true, hEletr: '2099-01-01T00:00' }), e => e.campo === 'omHEletr', 'eletricista depois de agora');
  o = { ...o, ...mudar(o, 'liberar', q, { confirma: true, hEletr: '2026-11-17T13:00' }), hLib: '2026-11-17T13:10' }; assert.equal(o.status, 'liberada'); assert.equal(o.hEletr, '2026-11-17T13:00');
  assert.throws(() => mudar(o, 'finalizar', q, { hFim: '2026-11-17T12:00' }), /antes da liberação/);
  o = { ...o, ...mudar(o, 'finalizar', { uid: 'lider', nome: 'Líder' }, { hFim: '2026-11-17T16:40', obs: 'Testado' }) };
  assert.equal(o.status, 'finalizada'); assert.equal(o.obsFim, 'Testado');
  assert.deepEqual(o.hist.map(h => h.s), ['aprovada', 'enviada', 'ciente', 'liberada', 'finalizada']);
  const x = tempos(o); assert.equal(x.espera, 330); assert.equal(x.execucao, 210); assert.equal(duracao(x.espera), '5h 30'); assert.equal(duracao(x.total), '9h');
  assert.equal(duracao(minutosEntre('2026-11-15T07:00', '2026-11-17T09:00')), '2d 2h');
});

test('devolver e cancelar pedem o motivo; reenviar limpa o motivo', () => {
  const q = { uid: 'tec', nome: 'Técnico' };
  assert.throws(() => mudar(om(), 'devolver', q, { motivo: '' }), e => e.campo === 'omMotivo');
  const dv = { ...om(), ...mudar(om(), 'devolver', q, { motivo: 'Falta o ponto exato' }) };
  assert.equal(dv.status, 'devolvida'); assert.equal(dv.motivo, 'Falta o ponto exato');
  const rv = mudar(dv, 'reenviar', { uid: 'lider' }); assert.equal(rv.status, 'solicitada'); assert.equal(rv.motivo, '');
  assert.throws(() => mudar(om(), 'cancelar', q, { motivo: 'x' }), /motivo/);
});

test('lista, cartões e Excel', () => {
  const l = [om({ id: 'a' }), om({ id: 'b', status: 'devolvida' }), om({ id: 'c', status: 'enviada', numero: '9' }), om({ id: 'd', status: 'finalizada', hLib: '2026-11-10T10:00', hFim: '2026-11-10T12:00', hSol: '2026-11-10T08:00' }), om({ id: 'e', status: 'cancelada' })];
  assert.deepEqual(filtrar(l, { status: 'abertas' }).map(o => o.id), ['b', 'a', 'c']);
  assert.deepEqual(filtrar(l, { q: '9' }).map(o => o.id), ['c']);
  const r = resumo(l, '2026-11'); assert.equal(r.solicitada, 1); assert.equal(r.comCliente, 1); assert.equal(r.finalizadasMes, 1); assert.equal(r.esperaMedia, 120); assert.equal(r.execMedia, 120);
  const x = linhasExcel(l); assert.equal(x.length, 6); assert.equal(x[0].length, x[1].length);
});

test('avisos: nova para quem trata no conjunto; devolvida e liberada para quem abriu; só mudanças recentes', () => {
  const us = Object.fromEntries(Object.entries(U).map(([k, u]) => [k, { ...u }]));
  const l = avisosOms([om({ id: 'n', hist: [{ s: 'solicitada', em: '2026-11-17T07:40' }] }), om({ id: 'd', status: 'devolvida', hist: [{ s: 'devolvida', em: '2026-11-17T08:00' }] }), om({ id: 'velha', hSol: '2026-10-01T07:00' })], us, '2026-11-17');
  assert.deepEqual(l.filter(x => x.tipo === 'nova').map(x => x.uid).sort(), ['adm', 'tec']);
  assert.deepEqual(l.filter(x => x.tipo === 'devolvida').map(x => x.uid), ['lider']);
  assert.ok(!l.some(x => x.om.id === 'velha'));
});

test('cliente: usuário do conjunto, obrigatório no envio, sugestão pelo nome e aviso ao cliente', () => {
  assert.throws(() => mudar(om({ status: 'aprovada' }), 'enviar', { uid: 'tec' }, { numero: '1' }), e => e.campo === 'omCli');
  const cfg = { clientes: { patio: { uid: 'cliP', nome: 'Usuário Pátio' } } };
  assert.deepEqual(clienteDe(cfg, 'patio'), { uid: 'cliP', nome: 'Usuário Pátio' }); assert.equal(clienteDe(cfg, 'bateria'), null); assert.equal(clienteDe(null, 'patio'), null);
  const us = [{ uid: 'a', nome: 'Líder do Pátio' }, { uid: 'b', nome: 'Usuário Pátio' }, { uid: 'c', nome: 'Usuário Bateria' }, { uid: 'd', nome: 'Bateria velho', papel: 'bloqueado' }];
  assert.equal(palpiteCliente(us, 'patio').uid, 'b'); assert.equal(palpiteCliente(us, 'bateria').uid, 'c'); assert.equal(palpiteCliente([], 'patio'), null);
  const hoje = '2026-11-17';
  const env = om({ id: 'e', status: 'enviada', clienteUid: 'cliP', cliente: 'Usuário Pátio', hist: [{ s: 'enviada', em: '2026-11-17T08:30' }] });
  const av = avisosOms([env], { cliP: { papel: 'leitor', acesso: { operacao: 'leitor' }, escopos: ['patio'] } }, hoje);
  assert.deepEqual(av.map(x => [x.uid, x.tipo]), [['cliP', 'enviada']]);
  assert.equal(filtrar([env], { q: 'usuário pátio' }).length, 1);
});

test('OM planejada: técnico e líder planejam, no dia vira solicitação com um toque', () => {
  assert.ok(planejaOmU(U.tec, 'patio') && planejaOmU(U.lider, 'patio', 'RECEBIMENTO') && !planejaOmU(U.leitor, 'patio') && !planejaOmU(U.tecBat, 'patio'));
  assert.equal(areasQuePlaneja(U.tec, 'patio'), null, 'técnico planeja em todas as áreas do conjunto');
  assert.deepEqual(areasQuePlaneja(U.lider, 'patio'), ['RECEBIMENTO']);
  const ok = { area: 'RECEBIMENTO', titulo: 'Lubrificar mancais', local: 'Correia 2', hSol: '2026-11-17T07:40' };
  assert.throws(() => conferirSolicitacao({ ...ok, dPrev: '' }, null, true), e => e.campo === 'omDPrev');
  const y = conferirSolicitacao({ ...ok, dPrev: '2026-11-20' }, null, true); assert.equal(y.hSol, ''); assert.equal(y.dPrev, '2026-11-20');
  assert.equal(conferirSolicitacao(ok).dPrev, '2026-11-17', 'sem data prevista, vale o dia da solicitação');
  const pl = om({ status: 'planejada', solPor: 'tec', hSol: '', dPrev: '2026-11-20' });
  assert.deepEqual(acoesDe(pl, U.lider), ['solicitar', 'obs', 'docs'], 'o líder da área pede no dia');
  assert.deepEqual(acoesDe(pl, U.tec), ['editar', 'solicitar', 'cancelar', 'obs', 'docs', 'apagar']);
  assert.deepEqual(acoesDe(pl, U.leitor), []);
  const m = mudar(pl, 'solicitar', { uid: 'lider', nome: 'Líder' }, { hSol: '2026-11-20T07:10' });
  assert.equal(m.status, 'solicitada'); assert.equal(m.hSol, '2026-11-20T07:10'); assert.match(m.hist[0].txt, /planejada para 20\/11/);
  // Aviso de solicitação nova: quem trata, menos quem acabou de pedir; o técnico que planejou também recebe.
  const av = avisosOms([{ ...pl, ...m }], Object.fromEntries(Object.entries(U).map(([k, u]) => [k, { ...u }])), '2026-11-20');
  assert.deepEqual(av.map(x => x.uid).sort(), ['adm', 'tec']);
  assert.ok(filtrar([pl], { status: 'abertas' }).length === 1, 'planejada conta como em aberto');
});

test('agenda: Hoje, Semana e Mês', () => {
  const hj = '2026-11-18';
  const l = [
    om({ id: 'p1', status: 'planejada', hSol: '', dPrev: '2026-11-18', prio: 'baixa' }),
    om({ id: 'p0', status: 'planejada', hSol: '', dPrev: '2026-11-17', prio: 'alta' }),
    om({ id: 'p9', status: 'planejada', hSol: '', dPrev: '2026-11-21' }),
    om({ id: 'e', status: 'enviada', hSol: '2026-11-18T07:00', dPrev: '2026-11-18' }),
    om({ id: 'li', status: 'liberada', hSol: '2026-11-16T07:00' }),
    om({ id: 'f', status: 'finalizada', hSol: '2026-11-18T06:00', hFim: '2026-11-18T09:00', dPrev: '2026-11-18' }),
    om({ id: 'fv', status: 'finalizada', hSol: '2026-11-03T06:00', hFim: '2026-11-03T09:00', dPrev: '2026-11-03' }),
    om({ id: 'c', status: 'cancelada', dPrev: '2026-11-18' })
  ];
  assert.equal(diaDe(l[4]), '2026-11-16', 'antiga sem data prevista: dia da solicitação');
  assert.ok(atrasada(l[1], hj) && atrasada(l[4], hj) && !atrasada(l[0], hj) && !atrasada(l[6], hj));
  const h = visaoHoje(l, hj);
  assert.deepEqual([h.pedir, h.comCliente, h.liberadas, h.atrasadas], [2, 1, 1, 2]);
  assert.deepEqual(h.lista.map(o => o.id), ['e', 'p1', 'f'], 'só as de hoje: sem atrasadas, finalizadas de hoje no fim, planejadas futuras fora');
  assert.deepEqual(h.listaAtrasadas.map(o => o.id), ['li', 'p0'], 'atrasadas à parte, da mais antiga para a mais nova');
  const s = visaoSemana(l, '2026-11-20');
  assert.equal(s[0].dia, '2026-11-16'); assert.equal(s.length, 7);
  assert.deepEqual(s[2].oms.map(o => o.id), ['e', 'f', 'p1'], 'quarta: sem a cancelada, por prioridade e situação');
  assert.deepEqual(s[5].oms.map(o => o.id), ['p9'], 'sábado');
  const m = visaoMes(l, '2026-11', hj);
  assert.equal(m.previstas, 7); assert.equal(m.finalizadas, 2); assert.equal(m.planejadas, 3); assert.equal(m.atrasadas, 2); assert.equal(m.aderencia, 29);
  assert.equal(m.dias['2026-11-18'].previstas, 3); assert.equal(m.semanas.reduce((a, x) => a + x.previstas, 0), 7);
  assert.equal(m.semanas[0].ini, '2026-10-26');
});

test('documentação: não obrigatória, pronto, pendente ou não precisa', () => {
  const d = conferirDocs({ pt: 'ok', apr: 'xx', bloq: 'na', outro: 'ok' });
  assert.deepEqual(d, { pt: 'ok', apr: 'pend', bloq: 'na', isol: 'pend', acomp: 'pend' });
  const r = docsResumo({ docs: d }); assert.equal(r.total, 4); assert.equal(r.prontos, 1); assert.equal(r.completa, false);
  assert.equal(docsResumo(om()), null, 'OM antiga sem a lista');
  // A documentação não trava o caminho: aprova e envia com tudo pendente.
  const q = { uid: 'tec', nome: 'Técnico' };
  assert.equal(mudar(om({ docs: conferirDocs({}) }), 'aprovar', q).status, 'aprovada');
});

test('cliente: Ciente e Liberar (prioridade do cliente), técnico registra se ele liberou por fora', () => {
  const cli = { uid: 'cliP', nome: 'Usuário Pátio', papel: 'leitor', acesso: { operacao: 'leitor' }, escopos: ['patio'] };
  const env = om({ status: 'enviada', clienteUid: 'cliP', cliente: 'Usuário Pátio', hEnvio: '2026-11-17T08:30' });
  assert.ok(ehClienteDa(env, cli) && !ehClienteDa(env, U.tec) && !ehClienteDa(env, { ...cli, papel: 'bloqueado' }));
  assert.deepEqual(acoesDe(env, cli), ['ciente', 'recusar', 'cancelar', 'obs'], 'antes da OM atribuída, não há como liberar');
  assert.deepEqual(acoesDe({ ...env, hCiente: '2026-11-17T08:40' }, cli), ['liberar', 'recusar', 'cancelar', 'obs'], 'ciente uma vez só');
  assert.deepEqual(acoesDe({ ...env, status: 'aprovada' }, cli), [], 'só depois de enviada');
  assert.deepEqual(acoesDe(env, U.leitor), [], 'outro leitor só acompanha');
  assert.throws(() => mudar(env, 'ciente', cli), e => e.campo === 'omNum', 'OM atribuída pede o número');
  const c = mudar(env, 'ciente', cli, { numero: ' 4500777 ' }); assert.equal(c.numero, '4500777'); assert.equal(c.cienteNome, 'Usuário Pátio'); assert.ok(c.hCiente); assert.equal(c.hist[0].s, 'ciente'); assert.equal(c.status, undefined, 'continua com o cliente');
  assert.throws(() => mudar(env, 'liberar', cli, { peloCliente: true, confirma: true, hEletr: '2026-11-17T09:00' }), /Primeiro registre a OM atribuída/, 'sem OM atribuída, não libera');
  const ger = { ...env, hCiente: '2026-11-17T08:40', numero: '4500777' };
  assert.throws(() => mudar(ger, 'liberar', cli, { peloCliente: true, confirma: true }), e => e.campo === 'omHEletr', 'o cliente informa quando o eletricista liberou');
  assert.throws(() => mudar(ger, 'liberar', cli, { peloCliente: true, hEletr: '2026-11-17T09:00' }), e => e.campo === 'omConf', 'e confirma');
  const l = mudar(ger, 'liberar', cli, { peloCliente: true, confirma: true, hLib: '2000-01-01T00:00', hEletr: '2026-11-17T09:00' });
  assert.equal(l.status, 'liberada'); assert.equal(l.libCli, true); assert.equal(l.libNome, 'Usuário Pátio'); assert.notEqual(l.hLib, '2000-01-01T00:00', 'vale a hora do toque');
  assert.equal(l.hCiente, undefined, 'a OM atribuída fica como estava'); assert.equal(l.hEletr, '2026-11-17T09:00'); assert.match(l.hist[0].txt, /pelo cliente/);
  const t = mudar(ger, 'liberar', { uid: 'tec', nome: 'Técnico' }, { confirma: true, hEletr: '2026-11-17T09:50' });
  assert.equal(t.libCli, false); assert.equal(t.hEletr, '2026-11-17T09:50'); assert.equal(t.hCiente, undefined);
  // Avisos: liberada pelo cliente avisa quem abriu e quem trata.
  const us = Object.fromEntries(Object.entries(U).map(([k, u]) => [k, { ...u }]));
  const av = avisosOms([{ ...ger, ...l, hist: [{ s: 'liberada', em: '2026-11-17T09:00' }] }], us, '2026-11-17', null, '2026-11-17T09:05');
  assert.deepEqual(av.map(x => x.uid).sort(), ['adm', 'lider', 'tec']);
});

test('prazos do cliente: configuráveis, OM vermelha e aviso quando passa', () => {
  assert.deepEqual(prazosDe(null), PRAZO_PADRAO);
  assert.deepEqual(prazosDe({ prazos: { alta: 12, media: -1, baixa: 0 } }), { ...PRAZO_PADRAO, alta: 12, baixa: 0 });
  assert.deepEqual(conferirPrazos({ emergencia: '4', alta: '12', media: 48, baixa: '0' }), { emergencia: 4, alta: 12, media: 48, baixa: 0 });
  assert.throws(() => conferirPrazos({ emergencia: '1,5', alta: 1, media: 1, baixa: 1 }), e => e.campo === 'omPz_emergencia');
  assert.throws(() => conferirPrazos({ emergencia: 1, alta: 1, media: 1, baixa: 721 }), e => e.campo === 'omPz_baixa');
  const env = om({ status: 'enviada', prio: 'alta', clienteUid: 'cliP', hEnvio: '2026-11-17T08:00' });
  const p = prazoOm(env, null, '2026-11-17T20:00'); assert.equal(p.horas, 24); assert.equal(p.resta, 12 * 60); assert.equal(p.fora, false);
  assert.ok(foraDoPrazo(env, null, '2026-11-18T08:01'));
  assert.ok(!foraDoPrazo(env, { prazos: { alta: 0 } }, '2026-11-30T08:00'), '0 = sem prazo');
  assert.equal(prazoOm({ ...env, status: 'aprovada' }, null, '2026-11-20T08:00'), null, 'só conta depois de enviada');
  const lib = prazoOm({ ...env, status: 'liberada', hLib: '2026-11-18T10:00' }, null, '2026-11-30T00:00'); assert.ok(lib.fora && !lib.aberta, 'liberou fora do prazo');
  assert.equal(visaoHoje([env], '2026-11-18', null, '2026-11-18T09:00').foraPrazo, 1);
  // Aviso: o cliente e quem trata, mesmo que a última mudança seja antiga; uma vez por envio.
  const us = { ...Object.fromEntries(Object.entries(U).map(([k, u]) => [k, { ...u }])), cliP: { papel: 'leitor', acesso: { operacao: 'leitor' }, escopos: ['patio'] } };
  const av = avisosOms([{ ...env, hEnvio: '2026-11-10T08:00', hist: [{ s: 'enviada', em: '2026-11-10T08:00' }] }], us, '2026-11-18', null, '2026-11-18T09:00');
  assert.deepEqual(av.filter(x => x.tipo === 'prazo').map(x => x.uid).sort(), ['adm', 'cliP', 'tec']);
  assert.ok(av.every(x => x.chave.endsWith('|prazo|2026-11-10T08:00')));
  assert.equal(linhasExcel([env], a => a, null)[0].length, linhasExcel([env], a => a, null)[1].length);
});

test('cliente recusa ou cancela, com motivo e hora; o técnico reenvia a recusada', () => {
  const cli = { uid: 'cliP', papel: 'leitor', acesso: { operacao: 'leitor' }, escopos: ['patio'] };
  const env = om({ status: 'enviada', prio: 'alta', clienteUid: 'cliP', cliente: 'Usuário Pátio', hEnvio: '2026-11-17T08:00', hCiente: '2026-11-17T08:10', cienteNome: 'Usuário Pátio' });
  assert.ok(ABERTAS.includes('recusada') && STATUS.recusada);
  assert.throws(() => mudar(env, 'recusar', { uid: 'cliP', nome: 'Usuário Pátio' }, { motivo: 'não', peloCliente: true }), e => e.campo === 'omMotivo');
  const r = mudar(env, 'recusar', { uid: 'cliP', nome: 'Usuário Pátio' }, { motivo: 'Falta a APR assinada', obs: 'Liberamos amanhã', peloCliente: true });
  assert.equal(r.status, 'recusada'); assert.equal(r.cancCli, true); assert.equal(r.cancNome, 'Usuário Pátio'); assert.ok(r.hCanc);
  assert.equal(r.hist[0].txt, 'Falta a APR assinada'); assert.equal(r.hist[0].obs, 'Liberamos amanhã');
  const rec = { ...env, ...r };
  assert.deepEqual(acoesDe(rec, cli), [], 'depois de recusar, o cliente só acompanha');
  assert.deepEqual(acoesDe(rec, U.tec), ['editar', 'enviar', 'cancelar', 'obs', 'docs', 'apagar'], 'o técnico ajusta e reenvia ou cancela');
  const re = mudar(rec, 'enviar', { uid: 'tec', nome: 'Técnico' }, { cliente: { uid: 'cliP', nome: 'Usuário Pátio' }, obs: 'APR anexada' });
  assert.equal(re.status, 'enviada'); assert.equal(re.motivo, ''); assert.equal(re.cancCli, false); assert.equal(re.hCiente, '', 'o cliente confirma de novo');
  assert.match(re.hist.at(-1).txt, /^reenviada/); assert.equal(re.hist.at(-1).obs, 'APR anexada');
  // Técnico registra a recusa que veio por fora.
  const rt = mudar(env, 'recusar', { uid: 'tec', nome: 'Técnico' }, { motivo: 'Cliente pediu outra data' });
  assert.equal(rt.cancCli, false); assert.match(rt.hist[0].txt, /registrada pelo técnico/);
  // Cancelar pelo cliente, também com a OM já liberada.
  const lib = { ...env, status: 'liberada', hLib: '2026-11-17T09:00' };
  assert.ok(acoesDe(lib, cli).includes('cancelar'));
  const c = mudar(lib, 'cancelar', { uid: 'cliP', nome: 'Usuário Pátio' }, { motivo: 'Equipamento entrou em produção', peloCliente: true });
  assert.equal(c.status, 'cancelada'); assert.equal(c.cancCli, true); assert.match(c.hist[0].txt, /^pelo cliente/);
  // Avisos: recusa e cancelamento pelo cliente vão para quem abriu e quem trata (não para o próprio cliente).
  const us = { ...Object.fromEntries(Object.entries(U).map(([k, u]) => [k, { ...u }])), cliP: cli };
  const av = avisosOms([{ ...rec, id: 'r1' }, { ...lib, ...c, id: 'c1' }], us, '2026-11-17', null, agoraLocal());
  const hoje = agoraLocal().slice(0, 10);
  const av2 = avisosOms([{ ...rec, id: 'r1' }, { ...lib, ...c, id: 'c1' }], us, hoje, null, agoraLocal());
  assert.deepEqual(av2.filter(x => x.tipo === 'recusada').map(x => x.uid).sort(), ['adm', 'lider', 'tec']);
  assert.deepEqual(av2.filter(x => x.tipo === 'cancelada').map(x => x.uid).sort(), ['adm', 'lider', 'tec']);
  assert.ok(Array.isArray(av));
  // Cancelada pelo Dikma não avisa.
  assert.equal(avisosOms([{ ...env, ...mudar(env, 'cancelar', { uid: 'tec', nome: 'T' }, { motivo: 'Duplicada' }) }], us, hoje, null, agoraLocal()).length, 0);
});

test('observações em todos os passos ficam no histórico', () => {
  const q = { uid: 'tec', nome: 'Técnico' };
  assert.equal(mudar(om(), 'aprovar', q, { obs: 'Ver com a elétrica' }).hist[0].obs, 'Ver com a elétrica');
  assert.equal(mudar(om({ status: 'planejada', dPrev: '2026-11-20' }), 'solicitar', q, { obs: 'Urgente' }).hist[0].obs, 'Urgente');
  assert.equal(mudar(om({ status: 'devolvida' }), 'reenviar', q, { obs: 'Foto incluída' }).hist[0].obs, 'Foto incluída');
  assert.equal(mudar(om(), 'aprovar', q, {}).hist[0].obs, undefined, 'sem observação, a linha fica limpa');
  assert.throws(() => mudar(om(), 'obs', q, { obs: ' ' }), e => e.campo === 'omObs');
  const o = mudar(om({ status: 'enviada' }), 'obs', q, { obs: 'Equipamento só para às 14h' });
  assert.deepEqual(Object.keys(o), ['hist'], 'observação avulsa não muda a situação');
  const x = { ...om(), hist: [...o.hist, { s: 'aprovada', em: '2026-11-17T08:00' }] };
  assert.deepEqual(observacoes(x).map(y => y.obs), ['Equipamento só para às 14h']);
  const ex = linhasExcel([x]); assert.equal(ex[0].length, ex[1].length); assert.match(ex[1][ex[0].indexOf('Observações')], /14h/);
});

// Indicadores › OMs (public/contas/oms-indicadores.js)
import { numerosOms, caminhoOms, temposOms, proximasOms, painelOms, faixaPct, faixa, porDiaOms, porSemanaOms } from '../public/contas/oms-indicadores.js';
test('Indicadores das OMs: aderência, prazo do cliente, recusas e documentação do mês', () => {
  const p = (s, em, txt) => ({ s, em, ...(txt ? { txt } : {}) });
  const l = [
    // prevista e finalizada no mês; liberada em 3 h (prioridade alta, prazo 24 h): no prazo
    om({ id: 'a', prio: 'alta', status: 'finalizada', dPrev: '2026-11-10', hSol: '2026-11-10T07:00', hAprov: '2026-11-10T07:30', hEnvio: '2026-11-10T08:00', hLib: '2026-11-10T11:00', hFim: '2026-11-10T15:00',
      docs: { pt: 'ok', apr: 'ok', bloq: 'na', isol: 'na', acomp: 'na' }, hist: [p('enviada', '2026-11-10T08:00'), p('liberada', '2026-11-10T11:00')] }),
    // recusada e reenviada, liberada em 60 h (média, prazo 48 h): fora do prazo; documentação pendente
    om({ id: 'b', area: 'PREPARAÇÃO', status: 'liberada', dPrev: '2026-11-12', hSol: '2026-11-11T07:00', hEnvio: '2026-11-11T08:00', hLib: '2026-11-13T20:00',
      docs: { pt: 'ok', apr: 'pend', bloq: 'na', isol: 'na', acomp: 'na' }, hist: [p('enviada', '2026-11-11T07:30'), p('recusada', '2026-11-11T07:50', 'registrada pelo técnico: Falta a APR'), p('enviada', '2026-11-11T08:00')] }),
    // cancelada pelo cliente (não entra na aderência)
    om({ id: 'c', status: 'cancelada', dPrev: '2026-11-14', cancCli: true, hEnvio: '2026-11-14T08:00', hist: [p('enviada', '2026-11-14T08:00'), p('cancelada', '2026-11-14T09:00', 'pelo cliente: Área em carga')] }),
    // planejada para o dia 20 (atrasada no dia 25) e outra de outubro
    om({ id: 'd', status: 'planejada', dPrev: '2026-11-20', hSol: '' }),
    om({ id: 'e', status: 'finalizada', dPrev: '2026-10-05', hFim: '2026-10-05T10:00' })
  ];
  const n = numerosOms(l, '2026-11', '2026-11-25', null);
  assert.equal(n.previstas, 3); assert.equal(n.finalizadas, 1); assert.equal(n.aderencia, 33); assert.equal(n.atrasadas, 2);
  assert.equal(n.liberadas, 2); assert.equal(n.noPrazo, 1); assert.equal(n.pctPrazo, 50);
  assert.equal(n.respMedia, (180 + 60 * 60) / 2);
  assert.equal(n.envios, 4); assert.equal(n.recusas, 1); assert.equal(n.cancelamentos, 1); assert.equal(n.pctCliente, 50);
  assert.deepEqual(n.eventos.map(e => e.motivo), ['Área em carga', 'Falta a APR']);
  assert.equal(n.comDocs, 2); assert.equal(n.docsProntos, 1); assert.equal(n.pctDocs, 50);
  // no meio do mês, só as previstas até hoje contam na aderência
  assert.deepEqual((({ previstas, finalizadas, aderencia }) => [previstas, finalizadas, aderencia])(numerosOms(l, '2026-11', '2026-11-13')), [2, 1, 50]);
  // prazo 0 = sem prazo: a liberação não entra no %
  assert.equal(numerosOms(l, '2026-11', '2026-11-25', { prazos: { emergencia: 2, alta: 0, media: 48, baixa: 120 } }).comPrazo, 1);
  assert.deepEqual(caminhoOms(l, '2026-11'), [['Na agenda do mês', 4], ['Solicitadas', 3], ['Enviadas ao cliente', 3], ['Liberadas', 2], ['Finalizadas', 1], ['Canceladas', 1]]);
  assert.deepEqual(temposOms(l, '2026-11').map(x => x[1]), [30, null, null, null, null, null, (180 + 3600) / 2, 240, null, 480]);
  assert.deepEqual(proximasOms(l, '2026-11-18').map(o => o.id), ['d']);
  assert.deepEqual(proximasOms(l, '2026-11-21').map(o => o.id), []);
  const pn = painelOms(l, { ym: '2026-11', meses: ['2026-10', '2026-11'], hoje: '2026-11-25', anterior: '2026-10' });
  assert.equal(pn.ant.aderencia, 100); assert.equal(pn.serie.length, 2);
  assert.deepEqual(pn.porArea.map(x => [x.area, x.previstas]), [['RECEBIMENTO', 2], ['PREPARAÇÃO', 1]]);
  assert.deepEqual(pn.porPrio.map(x => x.prio), ['alta', 'media']);
  assert.equal(numerosOms([], '2026-11', '2026-11-25').aderencia, null);
  assert.deepEqual([faixaPct(95), faixaPct(75), faixaPct(10), faixaPct(null)], ['ok', 'atencao', 'critico', '']);
});

test('Indicadores das OMs por dia, por semana e pelo mês (resumos impressos e Excel)', () => {
  const l = [
    om({ id: 'a', status: 'finalizada', dPrev: '2026-11-10', hSol: '2026-11-10T07:00', hEnvio: '2026-11-10T08:00', hLib: '2026-11-10T11:00', hFim: '2026-11-10T15:00' }),
    om({ id: 'b', status: 'liberada', dPrev: '2026-11-12', hSol: '2026-11-11T07:00', hEnvio: '2026-11-11T08:00', hLib: '2026-11-13T20:00' }),
    om({ id: 'd', status: 'planejada', dPrev: '2026-11-20', hSol: '' }),
    om({ id: 'e', status: 'finalizada', dPrev: '2026-10-31', hFim: '2026-10-31T10:00' })
  ];
  assert.deepEqual(faixa('2026-11'), { ini: '2026-11-01', fim: '2026-11-30' });
  assert.deepEqual(faixa('2026-02'), { ini: '2026-02-01', fim: '2026-02-28' });
  assert.deepEqual(faixa('2026-11-10'), { ini: '2026-11-10', fim: '2026-11-10' });
  // o mês continua igual; o dia e a semana contam só as datas dentro deles
  assert.equal(numerosOms(l, '2026-11', '2026-11-25').previstas, 3);
  assert.deepEqual((({ previstas, finalizadas, aderencia, liberadas }) => [previstas, finalizadas, aderencia, liberadas])(numerosOms(l, '2026-11-10', '2026-11-25')), [1, 1, 100, 1]);
  const sem = numerosOms(l, { ini: '2026-11-09', fim: '2026-11-15' }, '2026-11-25');
  assert.deepEqual([sem.previstas, sem.finalizadas, sem.liberadas, sem.atrasadas], [2, 1, 2, 1]);
  // por dia: só os dias com algo (ou os 7, na semana); por semana: segunda a domingo, cortada no mês
  assert.deepEqual(porDiaOms(l, '2026-11', '2026-11-25').map(x => x.dia), ['2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13', '2026-11-20']);
  assert.equal(porDiaOms(l, { ini: '2026-11-09', fim: '2026-11-15' }, '2026-11-25', null, { todos: true }).length, 7);
  const ss = porSemanaOms(l, '2026-11', '2026-11-25');
  assert.deepEqual(ss.map(x => [x.ini, x.fim]), [['2026-11-01', '2026-11-01'], ['2026-11-02', '2026-11-08'], ['2026-11-09', '2026-11-15'], ['2026-11-16', '2026-11-22'], ['2026-11-23', '2026-11-29'], ['2026-11-30', '2026-11-30']]);
  assert.deepEqual(ss.map(x => x.previstas), [0, 0, 2, 1, 0, 0]);
  // painel de um período (semana): por área e caminho só da semana
  const pn = painelOms(l, { ym: { ini: '2026-11-09', fim: '2026-11-15' }, hoje: '2026-11-25' });
  assert.equal(pn.caminho[0][1], 2); assert.equal(pn.serie.length, 1);
});

test('processo do bloqueio: aprovar e enviar num toque, OM atribuída, sala, eletricista, liberado e desbloqueio', () => {
  const tec = { uid: 'tec', nome: 'Técnico' }; const cli = { uid: 'cliP', nome: 'Usuário Pátio', papel: 'leitor', acesso: { operacao: 'leitor' }, escopos: ['patio'] };
  let o = om();
  o = { ...o, ...mudar(o, 'aprovar', tec, { enviar: true, cliente: { uid: 'cliP', nome: 'Usuário Pátio' }, contato: 'Ramal 1' }) };
  assert.equal(o.status, 'enviada'); assert.equal(o.clienteUid, 'cliP'); assert.ok(o.hAprov && o.hAprov === o.hEnvio); assert.deepEqual(o.hist.map(h => h.s), ['aprovada', 'enviada']);
  assert.equal(mudar(om(), 'aprovar', tec).status, 'aprovada', 'sem o cliente definido, só aprova');
  o = { ...o, hEnvio: '2026-11-17T08:00', ...mudar(o, 'ciente', cli, { numero: '4500123' }), hCiente: '2026-11-17T08:20' };
  assert.equal(STATUS.recusada, 'Não liberada');
  assert.throws(() => mudar(o, 'liberar', cli, { peloCliente: true, confirma: true, hSala: '2026-11-17T08:10', hEletr: '2026-11-17T09:00' }), e => e.campo === 'omHSala', 'sala antes da OM atribuída');
  assert.throws(() => mudar(o, 'liberar', cli, { peloCliente: true, confirma: true, hSala: '2026-11-17T08:30', hEletr: '2026-11-17T08:25' }), e => e.campo === 'omHEletr', 'eletricista antes da sala');
  const lib = mudar(o, 'liberar', cli, { peloCliente: true, confirma: true, hSala: '2026-11-17T08:30', hEletr: '2026-11-17T09:10' });
  o = { ...o, ...lib, hLib: '2026-11-17T09:25' };
  assert.equal(o.hSala, '2026-11-17T08:30'); assert.match(lib.hist.slice(-1)[0].txt, /eletricista liberou 17\/11 09:10/);
  assert.throws(() => mudar(o, 'finalizar', { uid: 'lider' }, { hFim: '2026-11-17T12:00', hDesb: '2026-11-17T11:00' }), e => e.campo === 'omHDesb');
  o = { ...o, ...mudar(o, 'finalizar', { uid: 'lider', nome: 'Líder' }, { hFim: '2026-11-17T12:00' }) };
  assert.equal(o.hDesb, undefined); assert.deepEqual(acoesDe(o, U.lider), ['desbloqueio'], 'falta o desbloqueio: o líder marca depois');
  o = { ...o, ...mudar(o, 'desbloqueio', { uid: 'lider', nome: 'Líder' }, { hDesb: '2026-11-17T12:30' }) };
  assert.deepEqual(acoesDe(o, U.lider), []); assert.equal(o.hist.slice(-1)[0].s, 'desbloqueio');
  const x = tempos(o);
  assert.deepEqual([x.bloqueio, x.sala, x.eletricista, x.aviso, x.desbloqueio], [50, 10, 40, 15, 30]);
  const f = mudar({ ...o, status: 'liberada', hDesb: '' }, 'finalizar', { uid: 'lider' }, { hFim: '2026-11-17T12:00', hDesb: '2026-11-17T12:40' });
  assert.equal(f.hDesb, '2026-11-17T12:40'); assert.deepEqual(f.hist.slice(-2).map(h => h.s), ['finalizada', 'desbloqueio']);
  assert.equal(resumo([o], '2026-11').bloqMedia, 50);
  const xl = linhasExcel([o]); const i = xl[0].indexOf('Tempo de bloqueio (OM atribuída até o eletricista liberar)');
  assert.equal(xl[1][i], '50 min'); assert.equal(xl[1][xl[0].indexOf('Hora do desbloqueio')], '17/11 12:30');
  const n = numerosOms([o], '2026-11', '2026-11-25'); assert.equal(n.bloqMedia, 50); assert.equal(n.bloqueios, 1);
  assert.equal(temposOms([o], '2026-11')[2][1], 50);
});

// Programação da semana (contas/oms-programacao.js): o PDF que vai ao cliente e o aviso da sexta.
import { programacaoSemana, semanaDaProgramacao, avisosProgramacao, docsFalta, PROG_HORA } from '../public/contas/oms-programacao.js';

test('programação da semana: OMs dia a dia, em aberto de antes e semana anterior', () => {
  const l = [
    om({ id: 'a', status: 'planejada', dPrev: '2026-11-24', prio: 'media', docs: { pt: 'ok', apr: 'pend', bloq: 'ok', isol: 'na', acomp: 'pend' } }),
    om({ id: 'b', status: 'planejada', dPrev: '2026-11-23', prio: 'alta' }),
    om({ id: 'c', status: 'cancelada', dPrev: '2026-11-25' }),
    om({ id: 'd', status: 'aprovada', dPrev: '2026-11-19' }),
    om({ id: 'e', status: 'finalizada', dPrev: '2026-11-18', hFim: '2026-11-18T15:00' }),
    om({ id: 'f', conj: 'bateria', status: 'planejada', dPrev: '2026-11-29', area: 'BATERIA 1', prio: 'emergencia', docs: { pt: 'ok', apr: 'ok', bloq: 'ok', isol: 'ok', acomp: 'na' } })
  ];
  const p = programacaoSemana(l, '2026-11-23', '2026-11-20');
  assert.deepEqual(p.oms.map(o => o.id), ['b', 'a', 'f'], 'por dia, sem a cancelada');
  assert.equal(p.dias.length, 7); assert.equal(p.dias[0].oms.length, 1); assert.equal(p.dias[6].oms[0].id, 'f');
  assert.deepEqual(p.pendentes.map(o => o.id), ['d'], 'aberta de antes da semana');
  assert.equal(p.total, 3); assert.equal(p.urgentes, 2); assert.equal(p.docsPend, 1); assert.equal(p.semLista, 1); assert.equal(p.planejadas, 3);
  assert.equal(p.anterior.ini, '2026-11-16'); assert.equal(p.anterior.previstas, 2); assert.equal(p.anterior.finalizadas, 1); assert.equal(p.anterior.aderencia, 50);
  assert.equal(programacaoSemana(l, '2026-12-07', '2026-11-20').anterior, null, 'semana anterior ainda não começou');
  assert.equal(docsFalta(l[0]), 'Falta: APR, Acompanhamento do cliente');
  assert.equal(docsFalta(l[1]), 'Sem a lista'); assert.equal(docsFalta(l[5]), 'Pronta');
  assert.equal(docsFalta(om({ docs: { pt: 'na', apr: 'na', bloq: 'na', isol: 'na', acomp: 'na' } })), 'Não precisa');
});

test('programação da semana: sexta em diante mostra a próxima semana', () => {
  assert.equal(semanaDaProgramacao('2026-11-19'), '2026-11-16', 'quinta: a semana corrente');
  assert.equal(semanaDaProgramacao('2026-11-20'), '2026-11-23', 'sexta: a próxima');
  assert.equal(semanaDaProgramacao('2026-11-22'), '2026-11-23', 'domingo: a próxima');
  assert.equal(semanaDaProgramacao('2026-11-23'), '2026-11-23');
});

test('programação da semana: aviso da sexta ao cliente e a quem trata, por conjunto, uma vez', () => {
  const us = { tec: U.tec, tecBat: U.tecBat, lider: U.lider, cli: { papel: 'leitor', acesso: { operacao: 'leitor' }, escopos: ['patio'] } };
  const cfg = { clientes: { patio: { uid: 'cli', nome: 'Usuário Pátio' } } };
  const l = [om({ id: 'a', status: 'planejada', dPrev: '2026-11-24', prio: 'alta' }), om({ id: 'b', status: 'planejada', dPrev: '2026-11-29' }), om({ id: 'c', status: 'planejada', dPrev: '2026-11-30' })];
  assert.deepEqual(avisosProgramacao(l, us, '2026-11-19', 15, cfg), [], 'quinta não');
  assert.deepEqual(avisosProgramacao(l, us, '2026-11-20', PROG_HORA - 1, cfg), [], 'antes das 14h não');
  const r = avisosProgramacao(l, us, '2026-11-20', PROG_HORA, cfg);
  assert.deepEqual(r.map(x => x.uid).sort(), ['cli', 'tec'], 'cliente e técnico do Pátio (não o da Bateria nem o líder)');
  assert.equal(r[0].n, 2); assert.equal(r[0].urgentes, 1); assert.equal(r[0].ini, '2026-11-23');
  assert.equal(r.find(x => x.uid === 'cli').chave, 'omprog|cli|patio|2026-11-23');
  assert.deepEqual(avisosProgramacao([om({ dPrev: '2026-12-01', status: 'planejada' })], us, '2026-11-20', 15, cfg), [], 'nada na próxima semana: sem aviso');
});

/* ---------- 2026-11-24: OMs mais fáceis de entender ---------- */
import { nomeSit, etapas, comQuem, proximo, inicioPrazo, resumo7h, conferirHoras, mudouTxt } from '../public/contas/oms.js';
import { conferirRecorrente, datasDa, aCriar, idDaOm, freqTxt, proximaData, HORIZONTE } from '../public/contas/oms-recorrentes.js';

test('barra de passos, com quem está e o próximo passo de cada um', () => {
  const cli = { uid: 'cliP', papel: 'leitor', acesso: { operacao: 'leitor' }, escopos: ['patio'] };
  const e = etapas(om({ status: 'solicitada' }));
  assert.deepEqual(e.map(p => p.k), ['pedido', 'tecnico', 'om', 'lib', 'fim', 'desb']);
  assert.ok(e[0].feito && e[1].atual && !e[1].feito);
  const env = om({ status: 'enviada', clienteUid: 'cliP', hEnvio: '2026-11-17T08:00', hAprov: '2026-11-17T07:50' });
  assert.ok(etapas(env)[2].atual); assert.ok(etapas({ ...env, hCiente: '2026-11-17T08:10' })[3].atual, 'OM atribuída: falta liberar');
  assert.ok(etapas(om({ status: 'recusada' }))[2].prob, 'não liberada fica vermelha');
  assert.ok(etapas(om({ status: 'finalizada', hFim: '2026-11-17T16:00' }))[5].atual, 'falta o desbloqueio');
  assert.ok(etapas(om({ status: 'finalizada', hFim: '2026-11-17T16:00', hDesb: '2026-11-17T17:00' })).every(p => p.feito));
  assert.equal(nomeSit(om({ status: 'finalizada', hFim: '2026-11-17T16:00' })), 'Aguardando desbloqueio');
  assert.equal(nomeSit(om({ status: 'finalizada', hDesb: '2026-11-17T17:00' })), 'Finalizada');
  assert.equal(nomeSit(om({ status: 'aprovada' })), 'Aguardando envio');
  assert.match(comQuem(om()), /Técnico/); assert.match(comQuem(om({ status: 'liberada' })), /líder/);
  // O botão grande: técnico aprova; cliente gera a OM e depois libera; líder executa e marca o desbloqueio.
  assert.equal(proximo(om(), U.tec), 'aprovar');
  assert.equal(proximo(env, cli), 'ciente'); assert.equal(proximo({ ...env, hCiente: '2026-11-17T08:10' }, cli), 'liberar');
  assert.equal(proximo(env, U.tec), null, 'com o cliente, o técnico só acompanha (liberar por fora fica em Mais)');
  assert.equal(proximo({ ...env, clienteUid: '' }, U.tec), 'ciente', 'sem cliente no sistema, o técnico registra a OM atribuída');
  assert.equal(proximo({ ...env, clienteUid: '', hCiente: '2026-11-17T08:10' }, U.tec), 'liberar', 'e depois que o eletricista liberou');
  assert.equal(proximo(om({ status: 'liberada' }), U.lider), 'finalizar');
  assert.equal(proximo(om({ status: 'finalizada', hFim: '2026-11-17T16:00' }), U.lider), 'desbloqueio');
  assert.equal(proximo(om({ status: 'devolvida' }), U.lider), 'editar');
  assert.equal(proximo(om({ status: 'planejada', dPrev: '2026-11-20' }), U.lider), 'solicitar');
  assert.equal(proximo(om(), U.leitor), null);
});

test('um relógio só: o prazo conta da OM atribuída até o eletricista liberar', () => {
  const env = om({ status: 'enviada', prio: 'alta', clienteUid: 'cliP', hEnvio: '2026-11-17T08:00' });
  assert.equal(inicioPrazo(env), '2026-11-17T08:00', 'sem OM atribuída, conta do envio');
  const ger = { ...env, hCiente: '2026-11-17T10:00' };
  assert.equal(inicioPrazo(ger), '2026-11-17T10:00');
  assert.equal(prazoOm(ger, null, '2026-11-18T09:00').resta, 60, 'alta = 24 h desde a OM atribuída');
  assert.ok(!foraDoPrazo(ger, null, '2026-11-18T09:00') && foraDoPrazo(ger, null, '2026-11-18T10:01'));
  const lib = { ...ger, status: 'liberada', hEletr: '2026-11-18T09:30', hLib: '2026-11-18T11:00' };
  const p = prazoOm(lib, null); assert.ok(!p.fora && !p.aberta, 'termina quando o eletricista liberou, não no toque do cliente');
  assert.equal(p.usado, tempos(lib).bloqueio, 'é o mesmo número do tempo de bloqueio');
});

test('resumo das 7h: cada um recebe só o que é dele', () => {
  const us = { tec: U.tec, lider: U.lider, leitor: U.leitor, cliP: { papel: 'leitor', acesso: { operacao: 'leitor' }, escopos: ['patio'] } };
  const l = [
    om({ id: 'a', status: 'solicitada' }),
    om({ id: 'b', status: 'planejada', dPrev: '2026-11-24', hSol: '' }),
    om({ id: 'c', status: 'liberada' }),
    om({ id: 'd', status: 'enviada', clienteUid: 'cliP', hEnvio: '2026-11-23T08:00' }),
    om({ id: 'e', status: 'finalizada', hFim: '2026-11-23T16:00' }),
    om({ id: 'f', area: 'PREPARAÇÃO', status: 'liberada' })
  ];
  const r = Object.fromEntries(resumo7h(l, us, '2026-11-24', null, '2026-11-24T07:05').map(x => [x.uid, x]));
  assert.deepEqual(Object.keys(r).sort(), ['cliP', 'lider', 'tec']);
  assert.match(r.tec.corpo, /1 para aprovar/); assert.match(r.tec.corpo, /1 com o cliente/); assert.match(r.tec.corpo, /1 prevista para hoje/);
  assert.match(r.lider.corpo, /1 para solicitar hoje/); assert.match(r.lider.corpo, /1 liberada para executar/); assert.match(r.lider.corpo, /1 sem a hora do desbloqueio/);
  assert.doesNotMatch(r.lider.corpo, /2 liberadas/, 'só as da área dele');
  assert.match(r.cliP.corpo, /1 para gerar a OM/);
  assert.equal(r.tec.chave, 'om7|tec|2026-11-24');
  assert.deepEqual(resumo7h([om({ status: 'finalizada', hDesb: '2026-11-23T17:00' })], us, '2026-11-24'), [], 'nada a fazer, nada de aviso');
});

test('preventivas que se repetem: datas, conferência e o que criar', () => {
  const r = conferirRecorrente({ area: 'RECEBIMENTO', local: 'Correia 2', titulo: 'Lubrificar mancais', freq: 'semana', dias: [0, 3], inicio: '2026-11-24' });
  assert.deepEqual(datasDa(r, '2026-11-23', '2026-12-06'), ['2026-11-26', '2026-11-30', '2026-12-03'], 'seg e qui, nunca antes do início (24/11 é terça)');
  assert.equal(freqTxt(r), 'Toda semana: Seg, Qui');
  const q = { ...r, freq: 'quinzena', dias: [1] };
  assert.deepEqual(datasDa(q, '2026-11-24', '2026-12-15'), ['2026-11-24', '2026-12-08'], 'a cada 2 semanas');
  const m = conferirRecorrente({ area: 'RECEBIMENTO', local: 'Peneira', titulo: 'Troca de tela', freq: 'mes', dia: 5, inicio: '2026-11-01' });
  assert.deepEqual(datasDa(m, '2026-11-01', '2027-01-10'), ['2026-11-05', '2026-12-05', '2027-01-05']);
  assert.throws(() => conferirRecorrente({ area: 'RECEBIMENTO', local: 'x', titulo: 'Lubrificar', freq: 'semana', dias: [], inicio: '2026-11-24' }), e => e.campo === 'orD0');
  assert.throws(() => conferirRecorrente({ area: 'RECEBIMENTO', local: 'x', titulo: 'Lubrificar', freq: 'mes', dia: 31, inicio: '2026-11-24' }), e => e.campo === 'orDia');
  assert.throws(() => conferirRecorrente({ area: 'X', local: 'x', titulo: 'Lubrificar', freq: 'mes', dia: 3, inicio: '2026-11-24' }, ['RECEBIMENTO']), e => e.campo === 'orArea');
  const rec = { ...r, id: 'r1', ate: '' };
  const quem = { uid: 'tec', nome: 'Técnico' };
  const { oms, ate } = aCriar([rec], {}, '2026-11-24', quem);
  assert.equal(ate.r1, '2026-12-15'); assert.equal(HORIZONTE, 21);
  assert.deepEqual(oms.map(x => x.id), ['2026-11-26', '2026-11-30', '2026-12-03', '2026-12-07', '2026-12-10', '2026-12-14'].map(d => idDaOm('r1', d)));
  const o = oms[0].dados; assert.equal(o.status, 'planejada'); assert.equal(o.tipo, 'preventiva'); assert.equal(o.dPrev, '2026-11-26'); assert.match(o.hist[0].txt, /se repete/);
  assert.equal(aCriar([rec], { [idDaOm('r1', '2026-11-26')]: 1 }, '2026-11-24', quem).oms.length, 5, 'a que já existe não se repete');
  assert.equal(aCriar([{ ...rec, ate: '2026-12-15' }], {}, '2026-11-24', quem).oms.length, 0, 'já criadas até o fim: nada (a apagada não volta)');
  assert.equal(aCriar([{ ...rec, ate: '2026-12-15' }], {}, '2026-11-27', quem).oms.map(x => x.dados.dPrev).join(), '2026-12-17', 'dias depois, só a data nova');
  assert.equal(aCriar([{ ...rec, ativa: false }], {}, '2026-11-24', quem).oms.length, 0, 'pausada não planeja');
  assert.equal(proximaData(rec, '2026-11-24'), '2026-11-26');
});

test('editar: quem abriu até a aprovação; quem trata em qualquer situação, com as horas', () => {
  const fin = om({ status: 'finalizada', solPor: 'lider', hSol: '2026-11-17T07:40', hAprov: '2026-11-17T08:00', hEnvio: '2026-11-17T08:00', hCiente: '2026-11-17T08:20', hEletr: '2026-11-17T09:00', hLib: '2026-11-17T09:10', hFim: '2026-11-17T15:00' });
  assert.ok(!acoesDe(fin, U.lider).includes('editar') && acoesDe(om(), U.lider).includes('editar'));
  assert.ok(acoesDe(fin, U.tec).includes('editar') && acoesDe(om({ status: 'cancelada' }), U.adm).includes('editar'));
  assert.ok(!acoesDe(fin, U.leitor).includes('editar'));
  assert.deepEqual(conferirHoras(fin, { hEletr: '2026-11-17T08:50' }), { hEletr: '2026-11-17T08:50' }, 'só a que mudou');
  assert.deepEqual(conferirHoras(fin, {}), {}, 'sem mudança');
  assert.throws(() => conferirHoras(fin, { hEletr: '2026-11-17T08:10' }), e => e.campo === 'omE_hEletr', 'antes da OM atribuída');
  assert.throws(() => conferirHoras(fin, { hFim: '2026-11-17T09:00' }), e => e.campo === 'omE_hFim', 'fim antes da liberação');
  assert.throws(() => conferirHoras(fin, { hLib: '' }), e => e.campo === 'omE_hLib', 'hora registrada não fica em branco');
  assert.deepEqual(Object.keys(conferirHoras(om({ status: 'enviada', hEnvio: '2026-11-17T08:00' }), { hDesb: '2026-11-17T09:00' })), [], 'hora não registrada não entra');
  assert.equal(mudouTxt(fin, { titulo: 'Troca de rolete', prio: 'alta', hEletr: '2026-11-17T08:50', docs: {} }), 'mudou prioridade, hora: eletricista liberou');
  assert.equal(mudouTxt(om({ docs: { pt: 'ok' } }), { docs: { pt: 'ok', apr: 'pend' } }), '', 'documentação igual não conta');
});
