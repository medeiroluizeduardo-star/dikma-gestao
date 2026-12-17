// Testes da transferência de rota entre áreas (public/contas/transferir-rota.js). node --test testes/transferir-rota.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { transferirRota } from '../public/contas/transferir-rota.js';

const base = () => ({
  rotas: [{ area: 'REC', rota: 'GESTÃO' }, { area: 'REC', rota: 'R1', ef: 3, carga: 10 }, { area: 'REC', rota: 'R2' }, { area: 'FIN', rota: 'GESTÃO' }, { area: 'FIN', rota: 'F1' }, { area: 'PRE', rota: 'P1' }],
  planoDe: [{ id: 'REC-001', area: 'REC', rota: 'R1', dias: '1111100' }, { id: 'REC-002', area: 'REC', rota: 'R2', dias: '1000000' }, { id: 'REC-003', area: 'REC', rota: 'R1', dias: '0100000', ativo: false }],
  planoPara: [{ id: 'FIN-001', area: 'FIN', rota: 'F1' }],
  colabsDe: [{ id: 'C1', area: 'REC', rota: 'R1' }, { id: 'C2', area: 'REC', rota: 'R2' }],
  colabsPara: [{ id: 'C9', area: 'FIN', rota: 'F1' }],
  rota: 'R1', de: 'REC', para: 'FIN'
});

test('transfere a rota inteira: rota, atividades (inclusive as desligadas) e pessoas, sem mudar os códigos', () => {
  const r = transferirRota(base());
  assert.equal(r.erro, '');
  assert.deepEqual(r.rotas.map(x => x.area + '/' + x.rota), ['REC/GESTÃO', 'REC/R2', 'FIN/GESTÃO', 'FIN/F1', 'FIN/R1', 'PRE/P1'], 'entra depois das rotas da área de destino');
  assert.equal(r.rotas[4].ef, 3, 'efetivo e carga vão junto');
  assert.deepEqual(r.planoDe.map(p => p.id), ['REC-002']);
  assert.deepEqual(r.planoPara.map(p => p.id + '/' + p.area), ['FIN-001/FIN', 'REC-001/FIN', 'REC-003/FIN']);
  assert.deepEqual(r.colabsDe.map(c => c.id), ['C2']);
  assert.deepEqual(r.colabsPara.map(c => c.id + '/' + c.area), ['C9/FIN', 'C1/FIN']);
  assert.equal(r.itens.length, 2); assert.equal(r.pessoas.length, 1);
});
test('transferir rota: recusa o que não pode', () => {
  assert.match(transferirRota({ ...base(), para: 'REC' }).erro, /já está/);
  assert.match(transferirRota({ ...base(), rota: 'GESTÃO' }).erro, /GESTÃO/);
  assert.match(transferirRota({ ...base(), rota: 'X' }).erro, /não encontrada/);
  assert.match(transferirRota({ ...base(), rotas: [...base().rotas, { area: 'FIN', rota: 'R1' }] }).erro, /já tem uma rota R1/);
  assert.match(transferirRota({ ...base(), planoPara: [{ id: 'REC-001', rota: 'F1' }] }).erro, /REC-001 já existe/);
});
