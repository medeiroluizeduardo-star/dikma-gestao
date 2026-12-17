// Gestão › Reconhecimento: contas sem tela (public/contas/reconhecimento.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { congelar, descongelar, premiados, historicoPessoa, destaqueDoAno, avisosReconhecimento, podeFecharComp, fechaFolha, idFech, selo, resumoTopo, podioDe, iniciais, relatorioExcel, PONTOS, MIN_DIAS, compMais, limitesComp, mesesDaComp, nomeComp, assiduidade, execPorRota, pontosOcorrencia, pontosPessoa, ranking, conferirDestaque, confirmaDestaque, apagaQualquer, veReconhecimento } from '../public/contas/reconhecimento.js';

const dias = (n, v = 'P', ini = 16) => Array.from({ length: n }, (_, i) => ({ dt: `2026-11-${String(ini + i).padStart(2, '0')}`, v, jus: null }));

test('competência da folha: 16 do mês anterior a 15, virada do ano e nome', () => {
  assert.deepEqual(limitesComp('2026-12'), { ini: '2026-11-16', fim: '2026-12-15' });
  assert.deepEqual(limitesComp('2027-01'), { ini: '2026-12-16', fim: '2027-01-15' });
  assert.equal(compMais('2027-01', -1), '2026-12');
  assert.equal(compMais('2026-12', 1), '2027-01');
  assert.deepEqual(mesesDaComp('2027-01'), ['2026-12', '2027-01']);
  assert.equal(nomeComp('2026-12'), 'Folha de dezembro/2026 (16/11 a 15/12)');
});

test('assiduidade: mês sem falta e presença plena; atestado não tira ponto, só a presença plena', () => {
  const ok = pontosPessoa({ dias: dias(20) });
  assert.equal(ok.total, PONTOS.semFalta + PONTOS.plena);
  const at = pontosPessoa({ dias: [...dias(19), { dt: '2026-12-05', v: 'AT', jus: null }] });
  assert.equal(at.total, PONTOS.semFalta, 'atestado: fica o mês sem falta, sai só a presença plena');
  const ft = pontosPessoa({ dias: [...dias(18), { dt: '2026-12-05', v: 'FT', jus: null }, { dt: '2026-12-06', v: 'FT', jus: { mot: 'Problema familiar' } }] });
  assert.equal(ft.total, PONTOS.falta, 'só a falta sem justificativa tira ponto; a justificada tira o bônus');
  assert.match(ft.itens[0].det, /05\/12/);
  const ferias = pontosPessoa({ dias: [...dias(MIN_DIAS - 1), ...dias(10, 'FE', 25)] });
  assert.equal(ferias.total, 0, 'quem quase não trabalhou não ganha bônus');
  const sp = assiduidade([...dias(10), { dt: '2026-12-01', v: 'SP' }]);
  assert.equal(sp.sp.length, 1);
  assert.equal(pontosPessoa({ dias: [...dias(10), { dt: '2026-12-01', v: 'SP' }] }).total, 0, 'suspensão tira o mês sem falta');
});

test('execução da rota, melhorias (até 3) e segurança (até 3)', () => {
  const m = execPorRota([
    { area: 'A', rota: 'R1', c: 'R' }, { area: 'A', rota: 'R1', c: 'R' }, { area: 'A', rota: 'R1', c: 'N' }, { area: 'A', rota: 'R1', c: '_' }, { area: 'A', rota: 'R1', c: 'E' },
    { area: 'A', rota: 'R2', c: 'R' }
  ]);
  assert.deepEqual(m.get('A|R1'), { prog: 3, feitas: 2, pct: 67 });
  assert.equal(m.get('A|R2').pct, 100);
  const base = dias(20);
  const r = pontosPessoa({ dias: base, exec: { prog: 10, feitas: 9, pct: 90 }, melhorias: [1, 2, 3, 4].map(i => ({ dt: '2026-11-2' + i, t: 'M' + i })), seg: [1, 2, 3, 4].map(() => ({ dt: '2026-11-20', tipo: 'Interação' })) });
  const k = x => r.itens.find(i => i.k === x).p;
  assert.equal(k('exec'), PONTOS.exec90);
  assert.equal(k('melhoria'), PONTOS.melhoria * PONTOS.melhoriaMax);
  assert.equal(k('seg'), PONTOS.seg * 4, 'segurança: todos os registros contam');
  assert.equal(pontosPessoa({ dias: base, exec: { prog: 10, feitas: 7, pct: 70 } }).itens.find(i => i.k === 'exec').p, PONTOS.exec70);
  assert.equal(pontosPessoa({ dias: base, exec: { prog: 10, feitas: 6, pct: 60 } }).itens.find(i => i.k === 'exec'), undefined);
  assert.equal(pontosPessoa({ dias: base, seg: null, ocorr: null }).total, PONTOS.semFalta + PONTOS.plena, 'fonte sem acesso não conta');
});

test('fichas de acompanhamento: reconhecimento soma, advertências e suspensão tiram', () => {
  assert.equal(pontosOcorrencia('Reconhecimento'), PONTOS.fichaRec);
  assert.equal(pontosOcorrencia('Advertência verbal'), PONTOS.advVerbal);
  assert.equal(pontosOcorrencia('ADVERTÊNCIA ESCRITA'), PONTOS.advEscrita);
  assert.equal(pontosOcorrencia('Suspensão'), PONTOS.suspensao);
  assert.equal(pontosOcorrencia('Uso de celular'), null);
  const r = pontosPessoa({ dias: [], ocorr: [{ data: '2026-11-20', tipo: 'Reconhecimento' }, { data: '2026-11-21', tipo: 'Reconhecimento' }, { data: '2026-11-22', tipo: 'Reconhecimento' }, { data: '2026-11-23', tipo: 'Advertência escrita' }, { data: '2026-11-24', tipo: 'Uso de EPI' }] });
  assert.equal(r.total, PONTOS.fichaRec * PONTOS.fichaRecMax + PONTOS.advEscrita);
});

test('destaques: só os confirmados contam; ranking com empate', () => {
  const r = pontosPessoa({ dias: [], destaques: [{ tipo: 'Boa prática', desc: 'x', pts: 10, st: 'ok' }, { tipo: 'Elogio do cliente', desc: 'y', pts: 10, st: 'indicado' }, { tipo: 'Outro', desc: 'z', pts: 10, st: 'recusado' }] });
  assert.equal(r.total, 10);
  const rk = ranking([{ nome: 'Bia', total: 30 }, { nome: 'Ana', total: 30 }, { nome: 'Caio', total: 50 }, { nome: 'Davi', total: -10 }]);
  assert.deepEqual(rk.map(x => [x.nome, x.pos]), [['Caio', 1], ['Ana', 2], ['Bia', 2], ['Davi', 4]]);
});

test('destaque digitado e quem faz o quê', () => {
  assert.match(conferirDestaque({ tipo: 'Boa prática', desc: 'Ajudou muito' }).erro, /colaborador/);
  assert.match(conferirDestaque({ cid: 'C1', tipo: 'Inventado', desc: 'Ajudou muito' }).erro, /tipo/);
  assert.match(conferirDestaque({ cid: 'C1', tipo: 'Boa prática', desc: 'oi' }).erro, /pelo menos/);
  assert.deepEqual(conferirDestaque({ cid: 7, tipo: 'Boa prática', desc: '  Ajudou   muito ' }).v, { cid: '7', tipo: 'Boa prática', desc: 'Ajudou muito', pts: PONTOS.destaque });
  assert.ok(confirmaDestaque('supervisor') && !confirmaDestaque('lider'));
  assert.ok(apagaQualquer('coordenador') && !apagaQualquer('supervisor'));
  assert.ok(veReconhecimento('lider') && !veReconhecimento('leitor') && !veReconhecimento('administrativo'));
});

test('desempate: menos faltas, depois mais destaques, depois mais melhorias', () => {
  const ass = (ft = 0) => ({ ftSem: Array(ft).fill('d'), ftJus: [], sp: [] });
  const rk = ranking([
    { nome: 'A', total: 40, ass: ass(1), itens: [] },
    { nome: 'B', total: 40, ass: ass(0), itens: [] },
    { nome: 'C', total: 40, ass: ass(0), itens: [{ k: 'destaque', p: 10 }] },
    { nome: 'D', total: 40, ass: ass(0), itens: [] }
  ]);
  assert.deepEqual(rk.map(x => [x.nome, x.pos]), [['C', 1], ['B', 2], ['D', 2], ['A', 4]]);
});

test('selos, números do topo, pódio e iniciais', () => {
  assert.equal(selo(60).t, 'Ouro'); assert.equal(selo(45).t, 'Prata'); assert.equal(selo(20).t, 'Bronze'); assert.equal(selo(19), null);
  const l = [{ total: 60 }, { total: 30 }, { total: 0 }];
  assert.deepEqual(resumoTopo(l, [{ st: 'ok' }, { st: 'indicado' }]), { participantes: 3, media: 30, comSelo: 2, destaques: 1, aConfirmar: 1 });
  assert.equal(podioDe(ranking([{ nome: 'a', total: 0 }])).length, 0, 'sem ponto não sobe no pódio');
  assert.equal(iniciais('Alan Dias da Silva'), 'AS');
  assert.equal(iniciais('ana'), 'A');
});

test('Excel do ranking: painel, ranking, extrato e destaques; o arquivo abre', async () => {
  const rk = ranking([{ nome: 'Ana', area: 'RECEBIMENTO', rota: 'ROTA 1', mat: '1', total: 45, itens: [{ k: 'semFalta', t: 'Mês sem falta', p: 20, det: '' }, { k: 'exec', t: 'Execução', p: 25, det: '' }] }]);
  const rel = relatorioExcel({ comp: '2026-12', conjNome: 'Pátio', rk, dest: [{ nome: 'ANA', area: 'RECEBIMENTO', tipo: 'Boa prática', desc: 'Ajudou', st: 'ok', pts: 10 }], agora: new Date('2026-12-07T12:00:00Z') });
  assert.deepEqual(rel.tabelas.map(t => t.aba), ['Top 10', 'Ranking', 'Extrato', 'Por área', 'Por cargo', 'Atenção', 'Destaques']);
  assert.deepEqual(rel.tabelas[1].linhas[0], [1, 'Ana', '1', '', 'RECEBIMENTO', 'ROTA 1', 'Prata', 20, 25, 0, 45]);
  assert.equal(rel.kpis.find(k => k.rot === '1º lugar').v, 'Ana');
  const { montarXlsx } = await import('../public/ui/excel-relatorio.js');
  assert.ok(montarXlsx(rel).length > 1000);
});

test('Fechar a folha: congelar/descongelar, premiados, histórico, destaque do ano e avisos', () => {
  const pessoa = (id, area, exec, ft = 0) => { const itens = [{ k: 'semFalta', p: ft ? 0 : 20 }, { k: 'exec', p: exec }, { k: 'falta', p: -10 * ft }].filter(i => i.p);
    return { c: { id }, nome: 'P' + id, mat: 'M' + id, area, rota: 'R', itens, total: itens.reduce((s, i) => s + i.p, 0), ass: { trab: 20, ftSem: Array(ft).fill('d'), ftJus: [], sp: [], outras: [] } }; };
  const rk = ranking([pessoa('a', 'REC', 15), pessoa('b', 'REC', 5), pessoa('c', 'PREP', 0), pessoa('d', 'PREP', 0, 2)]);
  const f = congelar(rk);
  assert.equal(f.n, 4); assert.equal(f.rk[0].cid, 'a'); assert.equal(f.rk[0].g.reduce((s, v) => s + v, 0), f.rk[0].total, 'grupos somam o total');
  assert.deepEqual(f.areas, { REC: 'a', PREP: 'c' }, '1º de cada área');
  const d = descongelar(f.rk[0]); assert.equal(d.c.id, 'a'); assert.equal(d.itens.reduce((s, i) => s + i.p, 0), d.total);
  const pr = premiados({ ...f, comp: '2026-11' });
  assert.deepEqual(pr.map(x => x.cid), ['a', 'b', 'c'], 'top 3 sem repetir o destaque da área');
  assert.match(pr[0].motivo, /1º lugar · Destaque da área/);
  assert.match(pr[2].motivo, /3º lugar · Destaque da área/);
  const f2 = { comp: '2026-12', rk: f.rk.map(x => x.cid === 'b' ? { ...x, pos: 1, total: 99 } : x) };
  const h = historicoPessoa([{ comp: '2026-11', rk: f.rk }, f2, null], 'b');
  assert.deepEqual(h.map(x => [x.comp, x.pos]), [['2026-12', 1], ['2026-11', 2]], 'mais nova primeiro');
  const ano = destaqueDoAno([{ comp: '2026-11', rk: f.rk }, f2, { comp: '2025-12', rk: f.rk }], '2026');
  assert.deepEqual(ano.folhas, ['2026-11', '2026-12']); assert.equal(ano.rk[0].cid, 'b'); assert.equal(ano.rk[0].primeiros, 1);
  assert.equal(podeFecharComp('2026-12', '2026-12-15'), false); assert.equal(podeFecharComp('2026-12', '2026-12-16'), true);
  assert.ok(fechaFolha('coordenador') && !fechaFolha('supervisor')); assert.equal(idFech('patio', '2026-12'), 'patio_2026-12');
  const dest = [{ conj: 'patio', comp: '2027-01', area: 'REC', st: 'indicado' }, { conj: 'patio', comp: '2027-01', area: 'REC', st: 'ok' }, { conj: 'bateria', comp: '2026-11', area: 'X', st: 'indicado' }];
  const av = avisosReconhecimento({ dest, fechados: new Set(['bateria_2026-11', 'patio_2026-12', 'bateria_2026-12']), hoje: '2026-12-17' });
  assert.deepEqual(av.indicados, [{ conj: 'patio', area: 'REC', n: 1 }], 'folha fechada não conta');
  assert.deepEqual(av.fechar, [{ conj: 'sinter', comp: '2026-12' }], 'no dia 17/12 a folha de dezembro (16/11 a 15/12) terminou');
  assert.deepEqual(avisosReconhecimento({ dest, hoje: '2026-12-05' }).fechar, [], 'fora do dia 16 a 25');
});

test('Painel e extrato: próximo selo, selos, origem, por área, atenção, posições e regulamento', async () => {
  const m = await import('../public/contas/reconhecimento.js');
  assert.deepEqual(m.proximoSelo(15), { k: 'bronze', t: 'Bronze', min: 20, falta: 5 });
  assert.deepEqual(m.proximoSelo(45), { k: 'ouro', t: 'Ouro', min: 60, falta: 15 });
  assert.equal(m.proximoSelo(60), null);
  const p = (id, area, itens, ftSem = []) => ({ c: { id }, nome: 'P' + id, area, rota: 'R', itens, total: itens.reduce((s, i) => s + i.p, 0), ass: { trab: 20, ftSem, ftJus: [], sp: [], outras: [] } });
  const rk = m.ranking([
    p('a', 'REC', [{ k: 'semFalta', p: 20 }, { k: 'plena', p: 10 }, { k: 'exec', p: 15 }, { k: 'destaque', p: 10 }, { k: 'melhoria', p: 10 }]),
    p('b', 'REC', [{ k: 'semFalta', p: 20 }, { k: 'exec', p: 5 }]),
    p('c', 'PREP', [{ k: 'falta', t: 'Falta', p: -20 }, { k: 'ficha', t: 'Ficha: Advertência verbal', p: -10 }], ['2026-11-20', '2026-11-21'])
  ]);
  assert.deepEqual(m.distribSelos(rk), { ouro: 1, prata: 0, bronze: 1, sem: 1 });
  const o = m.origemPontos(rk);
  assert.equal(o.find(x => x.k === 'semFalta').p, 40); assert.equal(o.find(x => x.k === 'falta').p, -20); assert.ok(!o.some(x => x.k === 'seg'), 'critério sem pontos não aparece');
  const pa = m.porArea(rk);
  assert.deepEqual(pa.map(a => [a.area, a.n, a.media, a.semFalta, a.top && a.top.c.id]), [['REC', 2, 45, 2, 'a'], ['PREP', 1, -30, 0, null]]);
  const at = m.atencao(rk);
  assert.equal(at.length, 1); assert.match(at[0].mot, /2 faltas sem justificativa · Advertência verbal · saldo negativo/);
  assert.deepEqual(m.posNaArea(rk, 'b'), { pos: 2, de: 2 });
  const ant = { comp: '2026-11', rk: [{ cid: 'b', total: 50, pos: 1 }, { cid: 'a', total: 10, pos: 2 }] };
  assert.equal(m.posicoesAnteriores(ant).get('b'), 1);
  assert.equal(m.faltasDe({ dmp: [3, 0, 0] }), 3); assert.equal(m.faltasDe(rk[2]), 2);
  assert.equal(m.diasParaFechar('2026-12', '2026-12-08'), 7); assert.equal(m.diasParaFechar('2026-12', '2026-12-15'), 0); assert.equal(m.diasParaFechar('2026-12', '2026-12-16'), null);
  assert.ok(m.REGULAMENTO.length >= 8 && m.REGULAMENTO.every(([t, l]) => t && l.length));
  assert.ok(m.REGULAMENTO.some(([t, l]) => t === 'Atestado' && /não tira ponto/.test(l[0])));
  const rel = m.relatorioExcel({ comp: '2026-12', rk, dest: [] });
  assert.deepEqual(rel.tabelas.map(t => t.aba), ['Top 10', 'Ranking', 'Extrato', 'Por área', 'Por cargo', 'Atenção', 'Destaques']);
});

test('Regulamento editável e classificação por cargo', async () => {
  const m = await import('../public/contas/reconhecimento.js');
  const pad = m.regulamentoDe(null);
  assert.ok(pad.some(([t]) => t === m.REG_AUTO), '"Como pontua" sempre aparece');
  assert.ok(!m.regulamentoPadrao().some(x => x.t === m.REG_AUTO), 'e não se edita');
  const ed = m.regulamentoDe({ reg: [{ t: 'Objetivo', l: ['Valorizar'] }, { t: 'Período', l: ['16 a 15'] }, { t: 'Prêmio', l: ['Vale-compras'] }] });
  assert.deepEqual(ed.map(([t]) => t), ['Objetivo', 'Período', m.REG_AUTO, 'Prêmio'], 'entra depois de Período');
  const ok = m.conferirRegulamento([{ t: ' Objetivo ', txt: '- Valorizar\n\n• Reconhecer  quem faz' }, { t: '', txt: '' }]);
  assert.equal(ok.erro, ''); assert.deepEqual(ok.v, [{ t: 'Objetivo', l: ['Valorizar', 'Reconhecer quem faz'] }]);
  assert.match(m.conferirRegulamento([{ t: '', txt: 'sem título' }]).erro, /título/);
  assert.match(m.conferirRegulamento([{ t: 'Como pontua', txt: 'x' }]).erro, /pontos do sistema/);
  assert.match(m.conferirRegulamento([{ t: 'A', txt: '' }]).erro, /sem texto/);
  assert.match(m.conferirRegulamento([]).erro, /pelo menos uma/);
  assert.ok(m.editaRegulamento('coordenador') && !m.editaRegulamento('supervisor'));
  const p = (id, func, total) => ({ c: { id }, nome: 'P' + id, area: 'REC', func, total, itens: [{ k: 'semFalta', p: total }], ass: { trab: 20, ftSem: [], ftJus: [], sp: [], outras: [] } });
  const rk = m.ranking([p('a', 'AJUDANTE', 40), p('b', 'AJUDANTE', 20), p('c', 'OPERADOR', 30), p('d', '', 10)]);
  const pc = m.porCargo(rk);
  assert.deepEqual(pc.map(x => [x.cargo, x.n, x.media, x.top && x.top.c.id]), [['AJUDANTE', 2, 30, 'a'], ['OPERADOR', 1, 30, 'c'], ['Sem função', 1, 10, 'd']]);
  assert.equal(m.congelar(rk).rk[0].func, 'AJUDANTE', 'o cargo fica guardado na folha fechada');
});

test('Segurança e fichas: acha os registros da pessoa pela matrícula Dikma ou Arcelor, pelo responsável ou por quem registrou', async () => {
  const m = await import('../public/contas/reconhecimento.js');
  const c = { id: 'k', nome: 'JOAO TESTE DA SILVA', mat: '4321', matArc: '0012345' };
  const regs = [
    { mat: '4321', resp: 'OUTRO', porNome: 'Outro', dt: '2026-11-20', tipo: 'Interação' },
    { mat: '12345', resp: '', porNome: '', dt: '2026-11-21', tipo: 'Interação' },
    { mat: '999', resp: 'Joao Teste da Silva', porNome: '', dt: '2026-11-22', tipo: 'Interação' },
    { mat: '', resp: 'Fulano', porNome: 'Joao  Teste Da Silva', dt: '2026-11-23', tipo: 'Interação' },
    { mat: '777', resp: 'Fulano', porNome: 'Fulano', dt: '2026-11-24', tipo: 'Interação' }
  ];
  assert.deepEqual(m.segDaPessoa(regs, c).map(r => r.dt), ['2026-11-20', '2026-11-21', '2026-11-22', '2026-11-23']);
  assert.deepEqual(m.segDaPessoa(regs, null), []);
  const oc = [{ mat: '04321', tipo: 'Reconhecimento' }, { mat: '', nome: 'Joao Teste da Silva', tipo: 'Advertência verbal' }, { mat: '1', nome: 'JOAO TESTE DA SILVA', tipo: 'x' }];
  assert.equal(m.ocorrDaPessoa(oc, c).length, 2, 'com matrícula no registro, vale a matrícula');
});

test('Segurança: nome abreviado do usuário, quem comunicou e registros sem dono', async () => {
  const m = await import('../public/contas/reconhecimento.js');
  assert.ok(m.mesmoNome('Maria Costa', 'MARIA TESTE DA COSTA'), 'nome do usuário abreviado');
  assert.ok(m.mesmoNome('maria.costa', 'Maria Teste da Costa'), 'login com ponto');
  assert.ok(!m.mesmoNome('Maria', 'MARIA TESTE DA COSTA'), 'só o primeiro nome não basta');
  assert.ok(!m.mesmoNome('Teste Costa', 'MARIA TESTE DA COSTA'), 'primeiro nome precisa bater');
  assert.ok(!m.mesmoNome('Maria Pereira', 'MARIA TESTE DA COSTA'));
  const cs = [{ id: 'k', nome: 'MARIA TESTE DA COSTA', mat: '8367' }, { id: 'j1', nome: 'JOAO PEREIRA SILVA', mat: '1' }, { id: 'j2', nome: 'JOAO SILVA COSTA', mat: '2' }];
  const regs = [
    { mat: '55555', resp: 'Maria Costa', porNome: 'Maria Costa', dt: '2026-12-01', tipo: 'Interação' },
    { mat: '', comunic: 'MARIA TESTE DA COSTA', porNome: 'Tecnico', dt: '2026-12-02', tipo: 'Cartão Amarelo' },
    { mat: '', porNome: 'Maria Teste', dt: '2026-12-03', tipo: 'Inspeção' },
    { mat: '', porNome: 'Joao Silva', dt: '2026-12-04', tipo: 'Anomalia' },
    { mat: '999', resp: 'Ninguem Daqui', dt: '2026-12-05', tipo: 'Interação' }
  ];
  const d = m.donosSeg(regs, cs);
  assert.deepEqual(d.por.get('k').map(r => r.dt), ['2026-12-01', '2026-12-02', '2026-12-03']);
  assert.equal(d.por.get('j1'), undefined, 'nome abreviado de duas pessoas não conta para nenhuma');
  assert.deepEqual(d.semDono.map(r => r.dt), ['2026-12-04', '2026-12-05']);
});

test('extrato: segurança sem limite e lista em ordem de data; melhorias com a conta do limite', async () => {
  const m = await import('../public/contas/reconhecimento.js');
  const dias = Array.from({ length: 20 }, (_, i) => ({ dt: '2026-11-' + String(16 + i).padStart(2, '0'), v: 'P', jus: null }));
  const seg = ['2026-11-25', '2026-11-19', '2026-12-02', '2026-11-16', '2026-11-20', '2026-11-21', '2026-11-22', '2026-11-23', '2026-11-24'].map(dt => ({ dt, tipo: 'Interação' }));
  const r = m.pontosPessoa({ dias, seg, melhorias: [1, 2, 3, 4, 5].map(i => ({ dt: '2026-11-2' + i, t: 'M' + i })) });
  const it = r.itens.find(i => i.k === 'seg');
  assert.equal(it.p, 9 * m.PONTOS.seg, '9 registros = +45');
  assert.ok(it.det.startsWith('16/11 Interação'), it.det);
  assert.ok(it.det.endsWith('02/12 Interação'));
  const ml = r.itens.find(i => i.k === 'melhoria');
  assert.ok(ml.det.startsWith(`5 melhorias, valem no máximo ${m.PONTOS.melhoriaMax} no mês: `), ml.det);
});
