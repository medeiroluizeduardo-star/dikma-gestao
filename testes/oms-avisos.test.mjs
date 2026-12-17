// Alerta das OMs na tela (public/contas/oms-avisos.js): quem recebe, o que vai ao banco e o que aparece no topo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { caixasDe, recebeTecU, montarAlerta, pendentesPara, marcaVisto, vistos, situacaoAlerta, paraTec } from '../public/contas/oms-avisos.js';

const U = {
  lider: { uid: 'lider', papel: 'lider', area: 'RECEBIMENTO', acesso: { operacao: 'lider' }, escopos: ['patio'] },
  tec: { uid: 'tec', papel: 'leitor', acesso: { operacao: 'tecnico' }, escopos: ['patio', 'bateria'] },
  coord: { uid: 'coord', papel: 'coordenador', acesso: { operacao: 'coordenador' }, escopos: ['patio'] },
  admin: { uid: 'admin', papel: 'admin', acesso: { administracao: 'admin' }, escopos: [] },
  cli: { uid: 'cli', papel: 'leitor', acesso: { operacao: 'leitor' }, escopos: ['patio'] },
  bloq: { uid: 'b', papel: 'bloqueado', acesso: { operacao: 'tecnico' }, escopos: ['patio'] }
};

test('quem escuta o quê: o técnico e o administrador recebem os alertas dos técnicos; todos a própria caixa', () => {
  assert.deepEqual(caixasDe(U.tec), ['tec', 'tec:patio', 'tec:bateria']);
  assert.deepEqual(caixasDe(U.admin), ['admin', 'tec:patio', 'tec:bateria', 'tec:sinter']);
  assert.deepEqual(caixasDe(U.lider), ['lider'], 'o líder só recebe o que for para ele');
  assert.deepEqual(caixasDe(U.coord), ['coord'], 'o coordenador não recebe o alerta do técnico');
  assert.deepEqual(caixasDe(U.cli), ['cli']);
  assert.deepEqual(caixasDe(U.bloq), []);
  assert.equal(recebeTecU(U.tec, 'sinter'), false, 'fora do conjunto dele');
});

test('o alerta que vai ao banco', () => {
  const om = { id: 'om1', conj: 'patio', titulo: '  Troca   de rolete ' };
  const a = montarAlerta(om, 'tec', ' Preciso   hoje ', { uid: 'lider', nome: 'Líder' }, '2026-12-15T07:40');
  assert.deepEqual(a, { conj: 'patio', omId: 'om1', titulo: 'Troca de rolete', para: paraTec('patio'), msg: 'Preciso hoje', de: 'lider', deNome: 'Líder', hEm: '2026-12-15T07:40' });
  assert.equal(montarAlerta(om, { uid: 'cli' }, '', { uid: 'tec', nome: 'T' }, '2026-12-15T08:00').para, 'cli');
  assert.equal(montarAlerta(om, 'tec', 'x'.repeat(700), { uid: 'l', nome: 'L' }, '').msg.length, 600);
  assert.throws(() => montarAlerta(om, {}, '', { uid: 'l' }, ''), /destinatário/);
  assert.throws(() => montarAlerta({ id: 'x', conj: 'outro' }, 'tec', '', { uid: 'l' }, ''), /conjunto/);
});

test('o que aparece no topo: só os não vistos, dos últimos dias, que não foram mandados pela própria pessoa', () => {
  const agora = Date.parse('2026-12-15T12:00:00Z');
  const l = [
    { id: 'a', de: 'lider', hEm: '2026-12-15T07:40', em: new Date('2026-12-15T10:40:00Z') },
    { id: 'b', de: 'lider', hEm: '2026-12-15T08:00', em: new Date('2026-12-15T11:00:00Z'), vistos: { tec: marcaVisto('Técnico', '2026-12-15T08:05') } },
    { id: 'c', de: 'tec', hEm: '2026-12-15T09:00', em: new Date('2026-12-15T12:00:00Z') },
    { id: 'd', de: 'lider', hEm: '2026-12-01T09:00', em: new Date('2026-12-01T12:00:00Z') },
    { id: 'e', de: 'lider', hEm: '2026-12-15T09:30', em: null }
  ];
  assert.deepEqual(pendentesPara(l, 'tec', agora).map(a => a.id), ['e', 'a'], 'mais novo primeiro; o recém-criado (sem hora do banco ainda) aparece');
});

test('quem mandou vê se já foi visto', () => {
  const a = { vistos: { x: marcaVisto('Técnico B', '2026-12-15T08:10'), y: marcaVisto('Técnico A', '2026-12-15T08:05') } };
  assert.deepEqual(vistos(a).map(v => v.nome), ['Técnico A', 'Técnico B']);
  assert.equal(situacaoAlerta(a), 'Visto por Técnico A 2026-12-15T08:05, Técnico B 2026-12-15T08:10');
  assert.equal(situacaoAlerta({}), 'Ainda não visto');
});
