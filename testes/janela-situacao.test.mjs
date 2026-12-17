// Janela de situação da Escala do dia: grupos por perfil, minutos de atraso/saída, ponto do Senior, 7 dias e "quem mudou"
import test from 'node:test';
import assert from 'node:assert/strict';
import { GRUPOS, DICA, gruposDoPerfil, minutosEntre, minutosAtraso, minutosSaida, lerPonto, resumoDias, marcaQuem, lerQuem, agoraLocal } from '../public/contas/janela-situacao.js';
import { CODIGOS_LANC } from '../public/contas/situacao.js';

test('os grupos cobrem todas as situações que se lançam (menos Presente, que fica à parte) e todas têm explicação', () => {
  const nos = GRUPOS.flatMap(g => g.cods);
  assert.deepEqual([...nos, 'P'].sort(), [...CODIGOS_LANC].sort());
  for (const c of CODIGOS_LANC) assert.ok(DICA[c], 'sem dica: ' + c);
});

test('o líder não vê o grupo RH, a não ser a situação já marcada; marcar vários não tem atestado', () => {
  assert.deepEqual(gruposDoPerfil({ lider: true }).map(g => g.id), ['veio', 'nao']);
  const comSp = gruposDoPerfil({ lider: true, atual: 'SP' });
  assert.deepEqual(comSp.find(g => g.id === 'rh').cods, ['SP']);
  assert.deepEqual(gruposDoPerfil({}).map(g => g.id), ['veio', 'nao', 'rh']);
  assert.ok(!gruposDoPerfil({ varios: true }).flatMap(g => g.cods).includes('AT'));
});

test('minutos de atraso e de saída antecipada, inclusive virando a meia-noite', () => {
  assert.equal(minutosAtraso('07:00', '07:42'), 42);
  assert.equal(minutosAtraso('23:00', '00:15'), 75);
  assert.equal(minutosSaida('13:30', '15:00'), 90);
  assert.equal(minutosEntre('07:00', '07:00'), null);
  assert.equal(minutosEntre('', '07:10'), null);
  assert.equal(minutosEntre('07:00', '25:00'), null);
  assert.equal(minutosEntre('07:00', '20:00'), null, 'mais de 12 h não é atraso');
});

test('ponto do Senior: texto, alerta e sugestão só quando ele e a escala dizem coisas diferentes', () => {
  const atr = lerPonto({ cod: 'ATR', e: '07:42' }, { v: 'P' }, CODIGOS_LANC);
  assert.equal(atr.texto, 'atraso · entrada 07:42');
  assert.deepEqual({ cod: atr.sugestao.cod, chegada: atr.sugestao.chegada }, { cod: 'ATR', chegada: '07:42' });
  assert.equal(lerPonto({ cod: 'P', e: '06:58' }, { v: 'P' }, CODIGOS_LANC).sugestao, null, 'bateu');
  const ft = lerPonto({ cod: 'FT', e: '' }, { v: 'P' }, CODIGOS_LANC);
  assert.equal(ft.sugestao.cod, 'FT'); assert.match(ft.alerta, /falta/);
  assert.equal(lerPonto({ cod: 'AT', e: '' }, { v: 'FT' }, CODIGOS_LANC).sugestao, null, 'atestado pede a foto: não sugere');
  assert.equal(lerPonto({ cod: 'P', e: '07:00', conf: true }, { v: 'P' }, CODIGOS_LANC).sugestao, null, 'batida com problema: só alerta');
  assert.equal(lerPonto({ cod: 'ATR', e: '07:42' }, { v: 'P' }, ['P']).sugestao, null, 'código que a pessoa não lança');
  assert.equal(lerPonto(null, { v: 'P' }), null);
});

test('últimos 7 dias e faltas do mês (folga da escala não conta)', () => {
  const s = { '2026-12-01': { v: 'FT' }, '2026-12-02': { v: 'F', auto: true }, '2026-12-03': { v: 'FT' }, '2026-12-04': { v: 'P' } };
  const r = resumoDias(d => s[d] || { v: 'P' }, ['2026-12-03', '2026-12-04'], ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04']);
  assert.equal(r.faltas, 2);
  assert.deepEqual(r.dias.map(d => d.v), ['FT', 'P']);
});

test('quem mudou: grava nome, data e hora e o código; lê de volta', () => {
  const m = marcaQuem('Maria | Silva', '2026-12-09T08:41:22', 'FT');
  assert.equal(m, 'Maria   Silva|2026-12-09T08:41|FT');
  assert.deepEqual(lerQuem(m), { nome: 'Maria   Silva', em: '2026-12-09T08:41', cod: 'FT', dia: '09/12', hora: '08:41' });
  assert.equal(lerQuem(marcaQuem('', '2026-12-09T08:41', '')).cod, '');
  assert.equal(lerQuem(null), null);
  assert.match(agoraLocal(new Date(2026, 11, 9, 5, 7)), /^2026-12-09T05:07$/);
});
