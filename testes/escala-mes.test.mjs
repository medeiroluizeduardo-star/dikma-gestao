// Gestão › Escala do mês (public/contas/escala-mes.js): quadro por rota, mover no plano, aplicar no cadastro e quem pode.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { quadro, mudancas, moverNoPlano, limparPlano, aplicarArea, podeMontar, podeConfirmar, podeAprovarTec, podeAprovarCoord, aprovar, aprovada, periodo, erroPeriodo, textoPeriodo, ajustesPendentes, itensPlano, travada, mesesEscolha, mesMais, diasDoMes, feriasNoMes, textoFerias, idEscMes } from '../public/contas/escala-mes.js';

const rotas = [{ rota: 'ROTA 1', ef: 2 }, { rota: 'ROTA 2', ef: 2 }, { rota: 'GESTÃO', ef: 1 }];
const colabs = [
  { id: 'C1', nome: 'ANA', rota: 'ROTA 1' }, { id: 'C2', nome: 'BRUNO', rota: 'ROTA 1' },
  { id: 'C3', nome: 'CARLA', rota: 'ROTA 2' }, { id: 'C4', nome: 'DIEGO', rota: 'ROTA VELHA' }
];

test('quadro: uma coluna por rota, tem / precisa e quem vem de outra rota', () => {
  const q = quadro({ colabs, rotas, planoArea: { C2: 'ROTA 2' } });
  const r1 = q.find(c => c.rota === 'ROTA 1'), r2 = q.find(c => c.rota === 'ROTA 2');
  assert.equal(r1.tem, 1); assert.equal(r1.falta, 1);
  assert.equal(r2.tem, 2); assert.equal(r2.falta, 0);
  assert.deepEqual(r2.pessoas.map(p => [p.c.id, p.de]), [['C2', 'ROTA 1'], ['C3', '']]);
  assert.equal(q.find(c => c.rota === 'GESTÃO').falta, 0, 'a rota de gestão não conta falta');
  assert.deepEqual(q.find(c => c.rota === '').pessoas.map(p => p.c.id), ['C4'], 'rota que não existe mais fica em "Sem rota"');
});

test('plano com rota que não existe é ignorado', () => {
  const q = quadro({ colabs, rotas, planoArea: { C1: 'ROTA X' } });
  assert.equal(q.find(c => c.rota === 'ROTA 1').tem, 2);
  assert.deepEqual(mudancas(colabs, { C1: 'ROTA X', C3: 'ROTA 1' }, ['ROTA 1', 'ROTA 2']), [{ id: 'C3', nome: 'CARLA', de: 'ROTA 2', para: 'ROTA 1' }]);
});

test('mover no plano: vários de uma vez; voltar para a rota de hoje tira do plano', () => {
  let p = moverNoPlano({}, colabs, ['C1', 'C2'], 'ROTA 2');
  assert.deepEqual(p, { C1: 'ROTA 2', C2: 'ROTA 2' });
  p = moverNoPlano(p, colabs, ['C1'], 'ROTA 1');
  assert.deepEqual(p, { C2: 'ROTA 2' });
});

test('limpar plano: tira quem saiu da área, rota inexistente e quem já está na rota', () => {
  const de = { 'RECEBIMENTO': colabs };
  const r = limparPlano({ RECEBIMENTO: { C1: 'ROTA 2', C2: 'ROTA 1', C9: 'ROTA 2', C3: 'ROTA X' }, PREPARAÇÃO: { C5: 'ROTA 1' } }, a => de[a], () => ['ROTA 1', 'ROTA 2']);
  assert.deepEqual(r, { RECEBIMENTO: { C1: 'ROTA 2' } });
});

test('aplicar: muda só a rota de quem está no plano e diz de onde saiu', () => {
  const r = aplicarArea(colabs, { C1: 'ROTA 2', C3: 'ROTA 2' }, ['ROTA 1', 'ROTA 2']);
  assert.deepEqual(r.mud, [{ id: 'C1', nome: 'ANA', de: 'ROTA 1', para: 'ROTA 2' }]);
  assert.equal(r.itens.find(c => c.id === 'C1').rota, 'ROTA 2');
  assert.equal(r.itens.find(c => c.id === 'C2'), colabs[1], 'quem não muda fica igual');
});

test('quem pode: supervisor só nas áreas dele, coordenador e gestor em todas; administrador confirma', () => {
  const sup = { perfilGestao: 'supervisor', areas: ['RECEBIMENTO'], escopo: true };
  assert.equal(podeMontar(sup, 'RECEBIMENTO'), true);
  assert.equal(podeMontar(sup, 'PREPARAÇÃO'), false);
  assert.equal(podeMontar({ perfilGestao: 'coordenador', escopo: true }, 'PREPARAÇÃO'), true);
  assert.equal(podeMontar({ perfilGestao: 'coordenador', escopo: false }, 'PREPARAÇÃO'), false, 'sem o conjunto');
  assert.equal(podeMontar({ perfilGestao: 'lider', areas: ['RECEBIMENTO'], escopo: true }, 'RECEBIMENTO'), false);
  assert.equal(podeConfirmar({ admin: true }), true);
  assert.equal(podeConfirmar({ admAtiv: true }), true);
  assert.equal(podeConfirmar({ perfilGestao: 'gestor', escopo: true }), false);
  assert.equal(travada({ st: 'confirmado' }), true);
  assert.equal(travada({ st: 'enviado' }), true, 'enviada: ninguém mexe no plano');
  assert.equal(travada({ st: 'aprovado' }), true);
  assert.equal(travada({ st: 'aplicado' }), false);
  assert.equal(travada({ st: 'rascunho' }), false);
  assert.equal(travada(null), false);
});

test('aprovação: Técnico de Processo E coordenador', () => {
  assert.equal(podeAprovarTec({ perfilOp: 'tecnico', escopo: true }), true);
  assert.equal(podeAprovarTec({ perfilOp: 'tecnico', escopo: false }), false, 'sem o conjunto');
  assert.equal(podeAprovarTec({ perfilGestao: 'coordenador', escopo: true }), false);
  assert.equal(podeAprovarCoord({ perfilGestao: 'coordenador', escopo: true }), true);
  assert.equal(podeAprovarCoord({ perfilOp: 'coordenador', escopo: true }), true);
  assert.equal(podeAprovarCoord({ perfilGestao: 'supervisor', escopo: true }), false);
  assert.equal(podeAprovarTec({ admin: true }) && podeAprovarCoord({ admin: true }), true);
  const d = { st: 'enviado' };
  const a1 = aprovar(d, 'tec', { uid: 'u1', nome: 'Tec' }, 'T1');
  assert.deepEqual(a1, { apTec: 'u1', apTecNome: 'Tec', apTecEm: 'T1', st: 'enviado' }, 'uma aprovação só: continua enviada');
  const a2 = aprovar({ ...d, ...a1 }, 'coord', { uid: 'u2', nome: 'Coord' }, 'T2');
  assert.equal(a2.st, 'aprovado', 'as duas: aprovada');
  assert.equal(aprovada({ st: 'aprovado' }), true);
  assert.equal(aprovada({ st: 'confirmado' }), true, 'confirmada do jeito antigo vale');
  assert.equal(aprovada({ st: 'enviado' }), false);
});

test('período da escala', () => {
  assert.deepEqual(periodo(null, '2027-02'), { ini: '2027-02-01', fim: '2027-02-28' }, 'sem período: mês civil');
  assert.deepEqual(periodo({ ini: '2027-01-16', fim: '2027-02-15' }, '2027-01'), { ini: '2027-01-16', fim: '2027-02-15' });
  assert.equal(erroPeriodo('2027-01-16', '2027-02-15', '2027-01'), '');
  assert.match(erroPeriodo('2027-02-01', '2027-02-15', '2027-01'), /mês da escala/);
  assert.match(erroPeriodo('2027-01-16', '2027-01-10', '2027-01'), /depois do início/);
  assert.match(erroPeriodo('2027-01-01', '2027-04-01', '2027-01'), /no máximo/);
  assert.match(erroPeriodo('', '2027-01-10', '2027-01'), /Preencha/);
  assert.equal(textoPeriodo({ ini: '2027-01-16', fim: '2027-02-15' }), '16/01 a 15/02/2027');
});

test('ajustes pendentes para o RH: só escala aprovada, no período, quem ainda não trocou', () => {
  const cad = { patio: { RECEBIMENTO: [{ id: 'C1', mat: '10', nome: 'Ana', rota: 'ROTA 1' }, { id: 'C2', mat: '11', nome: 'Bia', rota: 'ROTA 2' }, { id: 'C3', nome: 'Caio', rota: 'ROTA 1' }] } };
  const colabsDe = (k, a) => (cad[k] || {})[a] || [];
  const rotasDe = () => ['ROTA 1', 'ROTA 2'];
  const docs = [
    { set: 'patio', mes: '2027-01', st: 'aprovado', ini: '2027-01-16', fim: '2027-02-15', rotas: { RECEBIMENTO: { C1: 'ROTA 2', C2: 'ROTA 2', C3: 'ROTA 9' } } },
    { set: 'patio', mes: '2026-12', st: 'enviado', rotas: { RECEBIMENTO: { C3: 'ROTA 2' } } },
    { set: 'patio', mes: '2026-11', st: 'aprovado', rotas: { RECEBIMENTO: { C3: 'ROTA 2' } } }
  ];
  const l = ajustesPendentes(docs, colabsDe, rotasDe, '2027-01-10');
  assert.equal(l.length, 1, 'C2 já está na rota, C3 vai para rota que não existe, enviada e período vencido ficam de fora');
  assert.deepEqual({ id: l[0].id, de: l[0].de, para: l[0].para, pode: l[0].pode, mat: l[0].mat }, { id: 'C1', de: 'ROTA 1', para: 'ROTA 2', pode: false, mat: '10' });
  assert.equal(ajustesPendentes(docs, colabsDe, rotasDe, '2027-01-16')[0].pode, true, 'do início em diante dá para fazer');
  const it = itensPlano(cad.patio.RECEBIMENTO, { C1: 'ROTA 2', C2: 'ROTA 2' }, ['ROTA 1', 'ROTA 2'], { C1: 'ROTA 1', C2: 'ROTA 1' });
  assert.deepEqual(it.map(x => [x.id, x.de, x.feito]), [['C1', 'ROTA 1', false], ['C2', 'ROTA 1', true]]);
});

test('meses e férias no mês', () => {
  assert.deepEqual(mesesEscolha('2026-12-02'), ['2026-12', '2027-01']);
  assert.equal(mesMais('2026-12', 1), '2027-01');
  assert.equal(diasDoMes('2027-02').length, 28);
  assert.equal(idEscMes('patio', '2027-01'), 'patio_2027-01');
  const fe = (c, d) => (d >= '2027-01-05' && d <= '2027-01-20' ? { inicio: '2027-01-05' } : null);
  const dias = feriasNoMes({}, '2027-01', fe);
  assert.equal(dias.length, 16);
  assert.equal(textoFerias(dias), '05 a 20/01');
  assert.equal(textoFerias(['2027-01-03', '2027-01-09']), '2 dias');
  assert.equal(textoFerias([]), '');
});

test('movimentação entre áreas por período: vale só aprovada e só nos dias do período', async () => {
  const { movsDoMesEscala, erroMov } = await import('../public/contas/escala-mes.js');
  const m = { ao: 'RECEBIMENTO', de: 'RECEBIMENTO|ROTA 1', ap: 'FINAL DO PÁTIO', para: 'FINAL DO PÁTIO|ROTA 2', ini: '2026-12-30', fim: '2027-01-02', mot: 'reforço' };
  const per = { ini: '2026-12-16', fim: '2027-01-15' };
  assert.equal(erroMov(m, per), '');
  assert.match(erroMov({ ...m, ap: 'RECEBIMENTO' }, per), /mesma área/);
  assert.match(erroMov({ ...m, fim: '2027-02-01' }, per), /dentro do período/);
  const doc = { set: 'patio', mes: '2026-12', st: 'enviado', movs: { C1: m } };
  assert.deepEqual(movsDoMesEscala([doc], '2027-01'), {}, 'enviada ainda não vale');
  const ap = { ...doc, st: 'aprovado' };
  assert.deepEqual(Object.keys(movsDoMesEscala([ap], '2026-12')), ['C1|2026-12-30', 'C1|2026-12-31']);
  const jan = movsDoMesEscala([ap], '2027-01');
  assert.deepEqual(Object.keys(jan), ['C1|2027-01-01', 'C1|2027-01-02']);
  assert.equal(jan['C1|2027-01-01'].st, 'aprovado'); assert.equal(jan['C1|2027-01-01'].para, 'FINAL DO PÁTIO|ROTA 2');
});

test('empréstimo para outro conjunto: não muda a presença e a Medição conta no destino', async () => {
  const { movsDoMesEscala, emprestimos, conjDoDia } = await import('../public/contas/escala-mes.js');
  const doc = { st: 'aprovado', movs: { c1: { ao: 'RECEBIMENTO', de: 'RECEBIMENTO|R1', ap: 'BATERIA 1', para: 'BATERIA 1|', k: 'bateria', ini: '2026-12-05', fim: '2026-12-07', mot: 'reforço', nome: 'X' },
    c2: { ao: 'RECEBIMENTO', de: 'RECEBIMENTO|R1', ap: 'PREPARAÇÃO', para: 'PREPARAÇÃO|P1', ini: '2026-12-05', fim: '2026-12-05', mot: 'm', nome: 'Y' } } };
  const mv = movsDoMesEscala([doc], '2026-12');
  assert.ok(mv['c2|2026-12-05']); assert.ok(!mv['c1|2026-12-05']);
  const e = emprestimos({ patio: [doc], bateria: [{ st: 'rascunho', movs: { z: { k: 'patio', ini: '2026-12-01', fim: '2026-12-02' } } }] });
  assert.equal(e.length, 1); assert.equal(e[0].k, 'bateria');
  assert.equal(conjDoDia(e, 'patio', 'c1', '2026-12-06'), 'bateria');
  assert.equal(conjDoDia(e, 'patio', 'c1', '2026-12-08'), 'patio');
});

// 30/12/2026: dias antes do início do período mostram a rota de antes (depois do ajuste do RH no cadastro).
test('rotasAntesDoPeriodo: desfaz as trocas das escalas aprovadas que começam depois do dia', async () => {
  const { rotasAntesDoPeriodo } = await import('../public/contas/escala-mes.js');
  const jan = { st: 'aprovado', ini: '2027-01-16', fim: '2027-02-15', rotas: { FP: { X: 'B', Y: 'B' } }, antes: { FP: { X: 'A', Y: 'A' } } };
  const fev = { st: 'aprovado', ini: '2027-02-16', fim: '2027-03-15', rotas: { FP: { X: 'C' } }, antes: { FP: { X: 'B' } } };
  const rasc = { st: 'rascunho', ini: '2027-01-20', rotas: { FP: { Z: 'Q' } }, antes: { FP: { Z: 'P' } } };
  const cs = [{ id: 'X', area: 'FP', rota: 'C' }, { id: 'Y', area: 'FP', rota: 'A' }, { id: 'Z', area: 'FP', rota: 'Q' }];
  const r1 = rotasAntesDoPeriodo([jan, fev, rasc], '2027-01-10', cs);
  assert.equal(r1.get('X'), 'A'); // C → B (fev) → A (jan)
  assert.equal(r1.has('Y'), false); // RH ainda não fez o ajuste: nada muda
  assert.equal(r1.has('Z'), false); // escala não aprovada
  assert.equal(rotasAntesDoPeriodo([jan, fev], '2027-02-01', cs).get('X'), 'B');
  assert.equal(rotasAntesDoPeriodo([jan, fev], '2027-02-16', cs).size, 0); // do início em diante vale o cadastro
});
