// FTE do dia (Escala do dia): contas/fte.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contarFte, foraDoFteOperacao, mediaFte } from '../public/contas/fte.js';

test('técnicos, coordenação e supervisão ficam fora do FTE da operação; líderes e operadores entram', () => {
  for (const f of ['Técnico de Segurança do Trabalho', 'TEC. PROCESSO', 'TST', 'Coordenador', 'Supervisor de Operações', 'técnica de enfermagem']) assert.ok(foraDoFteOperacao(f), f);
  for (const f of ['Líder', 'Operador de Processos', 'Executante de Limpeza', 'Motorista', 'Artífice', '', null]) assert.ok(!foraDoFteOperacao(f), String(f));
});

test('conta presentes (P, atraso, saída antecipada); férias, folga, faltas e desligados não contam; hora extra fica à parte', () => {
  const ps = [
    { funcao: 'Líder', v: 'P' }, { funcao: 'Operador', v: 'ATR' }, { funcao: 'Executante', v: 'SA' },
    { funcao: 'Supervisor', v: 'P' }, { funcao: 'Técnico de Segurança', v: 'P' },
    { funcao: 'Executante', v: 'FE' }, { funcao: 'Executante', v: 'F' }, { funcao: 'Executante', v: 'FT' },
    { funcao: 'Executante', v: 'AT' }, { funcao: 'Executante', v: 'DS' }, { funcao: 'Executante', v: 'HE' }, { funcao: 'Coordenador', v: 'HE' }
  ];
  const r = contarFte(ps, p => p.v);
  assert.deepEqual(r, { total: 5, operacao: 3, foraOperacao: 2, he: 2, heOperacao: 1 });
});

test('média só dos dias com número, uma casa decimal', () => {
  assert.equal(mediaFte([10, 11, null, null]), 10.5);
  assert.equal(mediaFte([10, 10, 11]), 10.3);
  assert.equal(mediaFte([null]), null);
});
