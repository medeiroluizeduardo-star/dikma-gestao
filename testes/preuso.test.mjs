// Contas do checklist de pré-uso (public/contas/preuso.js): modelo FO-RED-001, avaliação, conferência, jornada e quadro.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as PU from '../public/contas/preuso.js';

const tudo = v => Object.fromEntries(PU.MODELO_PADRAO.itens.map(i => [i.n, v]));

test('modelo FO-RED-001: 22 itens em ordem, 1 a 14 impeditivos', () => {
  const it = PU.MODELO_PADRAO.itens;
  assert.deepEqual(it.map(i => i.n), Array.from({ length: 22 }, (_, k) => k + 1));
  assert.equal(it.filter(i => i.imp).length, 14); assert.ok(it.slice(0, 14).every(i => i.imp));
});

test('avaliar: impeditivo reprova, comum dá ressalva', () => {
  assert.equal(PU.avaliar(tudo('C')).st, 'ok');
  assert.equal(PU.avaliar({ ...tudo('C'), 20: 'N' }).st, 'ressalva');
  const r = PU.avaliar({ ...tudo('C'), 3: 'N', 20: 'N' }); assert.equal(r.st, 'reprovado'); assert.deepEqual(r.imp, [3]); assert.deepEqual(r.ncs, [3, 20]);
  assert.equal(PU.avaliar(tudo('X')).st, 'ok');
});

test('conferirChecklist: chave, turno, todos os itens, descrição e foto do impeditivo', () => {
  const base = { r: tudo('C'), chave: true, turno: 'ADM', horim: '1520,5', litros: '' };
  const ok = PU.conferirChecklist(base); assert.equal(ok.ok, true); assert.equal(ok.item.horim, 1520.5); assert.equal(ok.item.litros, null); assert.equal(ok.item.st, 'ok');
  assert.equal(PU.conferirChecklist({ ...base, chave: false }).ok, false);
  assert.equal(PU.conferirChecklist({ ...base, turno: '' }).ok, false);
  const falta = PU.conferirChecklist({ ...base, r: { ...tudo('C'), 7: undefined } }); assert.equal(falta.ok, false); assert.deepEqual(falta.faltam, [7]);
  assert.equal(PU.conferirChecklist({ ...base, r: { ...tudo('C'), 20: 'N' } }).ok, false, 'N sem descrição');
  const res = PU.conferirChecklist({ ...base, r: { ...tudo('C'), 20: 'N' }, nc: { 20: 'amassado na porta' } }); assert.equal(res.ok, true); assert.equal(res.item.st, 'ressalva');
  assert.equal(PU.conferirChecklist({ ...base, r: { ...tudo('C'), 8: 'N' }, nc: { 8: 'freio fraco' } }).ok, false, 'impeditivo sem foto');
  const rep = PU.conferirChecklist({ ...base, r: { ...tudo('C'), 8: 'N' }, nc: { 8: 'freio fraco' }, fn: [8] }); assert.equal(rep.ok, true); assert.equal(rep.item.st, 'reprovado');
  assert.equal(PU.conferirChecklist({ ...base, horim: 'abc' }).ok, false);
});

test('jornada: checklist vale 13 horas; consulta por crachá, nome e equipamento', () => {
  const l = [{ id: 'a', cra: 'c1', op: 'JOAO', eq: 'MP-01', data: '2026-12-16', hora: '06:10', st: 'ok' }, { id: 'b', cra: 'c1', op: 'JOAO', eq: 'MP-02', data: '2026-12-15', hora: '06:00', st: 'reprovado' }];
  const agora = new Date(2026, 11, 16, 15, 0).getTime();
  assert.equal(PU.doOperador(l, 'c1', agora).id, 'a');
  assert.equal(PU.doOperador(l, 'JOAO', agora).id, 'a');
  assert.equal(PU.doOperador(l, 'c1', new Date(2026, 11, 16, 20, 0).getTime()), null, 'passou da jornada');
  assert.equal(PU.situacao(null), 'pendente');
  assert.equal(PU.doEquipamento(l, 'MP-01', agora).id, 'a');
});

test('quadro do dia, anomalias abertas e histórico', () => {
  const l = [{ id: 'a', op: 'A', eq: 'MP-01', data: '2026-12-16', hora: '06:10', st: 'reprovado', nc: { 8: 'x', 20: 'y' }, trat: { 20: { por: 'u' } } },
    { id: 'b', op: 'B', eq: 'RT-01', data: '2026-12-16', hora: '07:00', st: 'ok' }];
  const q = PU.quadroDoDia(l, [{ id: 'MP-01' }, { id: 'RT-01' }, { id: 'MP-09' }], '2026-12-16');
  assert.deepEqual(q.linhas.map(x => x.eq), ['MP-01', 'RT-01', 'MP-09']); assert.deepEqual(q.n, { ok: 1, ressalva: 0, reprovado: 1, pendente: 1 });
  assert.deepEqual(PU.anomaliasAbertas(l).map(a => a.n), [8]);
  assert.deepEqual(PU.historico(l, { eq: 'RT-01' }).map(p => p.id), ['b']);
  assert.deepEqual(PU.historico(l, { op: 'a' }).map(p => p.id), ['a']);
});

test('código do crachá: 12 letras sem caracteres confusos; links', () => {
  const c = PU.novoCodigo(); assert.equal(PU.codigoOk(c), true); assert.notEqual(c, PU.novoCodigo());
  assert.equal(PU.codigoOk('ABC'), false); assert.equal(PU.codigoOk('abcdefghijk0'), false);
  assert.equal(PU.linkCracha('https://x.app/', 'abc'), 'https://x.app/?pu=abc');
  assert.equal(PU.linkEq('https://x.app/', 'MP 01'), 'https://x.app/?pe=MP%2001');
  assert.equal(PU.turnoDe({ escala: '4x4' }), 'Turno'); assert.equal(PU.turnoDe({}), 'ADM');
});

test('consulta sem login (16/12): id por crachá e equipamento, só o primeiro nome, com as respostas e sem fotos, vale a jornada', () => {
  assert.equal(PU.idPublico('c', 'abcdefghjkmn'), 'c_abcdefghjkmn');
  assert.equal(PU.idPublico('e', 'PC 01/A'), 'e_PC%2001%2FA');
  assert.equal(PU.primeiroNome('  JOSE DA SILVA '), 'JOSE');
  const r = PU.resumoPublico({ eq: 'PC-01', tipo: 'PÁ', op: 'JOSE DA SILVA', data: '2026-12-16', hora: '06:10', turno: 'Turno', st: 'reprovado', nc: { 7: 'corte', 9: 'x' }, r: { 1: 'C' }, minis: ['f'] });
  assert.deepEqual(r, { eq: 'PC-01', tipo: 'PÁ', op: 'JOSE', data: '2026-12-16', hora: '06:10', turno: 'Turno', st: 'reprovado', nnc: 2, r: { 1: 'C' }, nc: { 7: 'corte', 9: 'x' } });
  const t = new Date(2026, 11, 16, 6, 10).getTime();
  assert.equal(PU.situacaoPublica(r, t + 3600e3), 'reprovado');
  assert.equal(PU.situacaoPublica(r, t + 14 * 3600e3), 'pendente');
  assert.equal(PU.situacaoPublica(null, t), 'pendente');
});

test('histórico do crachá (16/12): o mais novo primeiro, no máximo 5, aproveita o resumo antigo sem lista', () => {
  const a = { eq: 'A', data: '2026-12-15', hora: '06:00', st: 'ok', por: 'x', em: 1 };
  assert.deepEqual(PU.juntarHist(null, { eq: 'N' }), [{ eq: 'N' }]);
  assert.deepEqual(PU.juntarHist(a, { eq: 'N' }), [{ eq: 'N' }, { eq: 'A', data: '2026-12-15', hora: '06:00', st: 'ok' }]);
  const h = PU.juntarHist({ hist: [1, 2, 3, 4, 5].map(i => ({ eq: 'E' + i })) }, { eq: 'N' });
  assert.equal(h.length, PU.PUB_HIST); assert.equal(h[0].eq, 'N'); assert.equal(h[4].eq, 'E4');
});

test('checklist do tipo do equipamento: itens só de caminhão ou só de máquina', () => {
  assert.equal(PU.grupoTipo('Caminhão Alta Pressão'), 'caminhao');
  assert.equal(PU.grupoTipo('Mini Pá Carregadeira'), 'maquina');
  assert.equal(PU.grupoTipo('Gerador'), '');
  const cam = PU.modeloDoTipo('Caminhão Média Pressão').itens.map(i => i.n);
  const maq = PU.modeloDoTipo('Retroescavadeira').itens.map(i => i.n);
  assert.ok(cam.includes(5) && cam.includes(18) && !cam.includes(19) && !cam.includes(22));
  assert.ok(!maq.includes(5) && !maq.includes(18) && maq.includes(19) && maq.includes(22));
  assert.equal(PU.modeloDoTipo('').itens.length, PU.MODELO_PADRAO.itens.length);
  // o checklist da máquina fecha sem responder os itens de caminhão
  const md = PU.modeloDoTipo('Mini Pá'); const r = Object.fromEntries(md.itens.map(i => [i.n, 'C']));
  assert.equal(PU.conferirChecklist({ r, chave: true, turno: 'ADM' }, md).ok, true);
});

test('conferirExterno: pede nome, empresa, todas as respostas e a descrição do não conforme', async () => {
  const PU = await import('../public/contas/preuso.js');
  const M = PU.MODELO_PADRAO; const r = Object.fromEntries(M.itens.map(i => [i.n, 'C']));
  assert.equal(PU.conferirExterno({ eq: 'mp-01', nome: 'Jo', empresa: 'X', r }).ok, false);
  assert.match(PU.conferirExterno({ eq: 'mp-01', nome: 'João', empresa: 'Arcelor', r: { 1: 'C' } }).erro, /Responda/);
  assert.match(PU.conferirExterno({ eq: 'mp-01', nome: 'João', empresa: 'Arcelor', r: { ...r, 2: 'N' } }).erro, /item 2/);
  const ok = PU.conferirExterno({ eq: 'mp-01', nome: 'João', empresa: 'Arcelor', r: { ...r, 20: 'N' }, nc: { 20: 'pneu baixo' } });
  assert.equal(ok.ok, true); assert.equal(ok.item.eq, 'MP-01'); assert.equal(ok.item.orig, 'externo'); assert.equal(ok.item.st, 'ressalva'); assert.equal(ok.item.nnc, 1);
});
