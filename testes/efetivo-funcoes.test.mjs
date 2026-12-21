// Gestão › Efetivo › Por função: quantitativo por função do contrato × contratado (mesma regra da Medição).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detalharFuncoes, linhasExcel } from '../public/contas/efetivo-funcoes.js';

const pessoas = [
  { nome: 'A', cargo: 'Executante', turno: false, area: 'RECEBIMENTO', presente: true },
  { nome: 'B', cargo: 'Ajudante', turno: false, area: 'PREPARAÇÃO', presente: false },
  { nome: 'C', cargo: 'Executante', turno: true, area: 'RECEBIMENTO', presente: true },
  { nome: 'D', cargo: 'Líder de Equipe', turno: false, area: 'COQUERIA GERAL', presente: true },
  { nome: 'E', cargo: 'Técnico de Processo', turno: false, area: 'COQUERIA GERAL', presente: true },
  { nome: 'F', cargo: 'Pintor', turno: false, area: 'RECEBIMENTO', presente: true }
];
const cfg = { fun: { execA: { adm: 3 }, execT: { turno: 1 }, liderA: { adm: 2 } } };

test('conta por função, ADM e turno, com o contratado da Medição', () => {
  const d = detalharFuncoes({ k: 'patio', ym: '2026-12', cfgConj: cfg, pessoas });
  const ex = d.linhas.find(l => l.id === 'execA');
  assert.equal(ex.quadroA, 3); // A, B e F (cargo não reconhecido cai em Executante)
  assert.equal(ex.pres, 2); assert.equal(ex.contA, 3); assert.equal(ex.dif, 0);
  assert.deepEqual(ex.areas, { RECEBIMENTO: 2, 'PREPARAÇÃO': 1 });
  const et = d.linhas.find(l => l.id === 'execT');
  assert.equal(et.quadroT, 1); assert.equal(et.postos, 1); assert.equal(et.contT, 2); assert.equal(et.dif, -1);
  const li = d.linhas.find(l => l.id === 'liderA');
  assert.equal(li.quadro, 1); assert.equal(li.dif, -1);
  assert.deepEqual(d.fora, [{ cargo: 'Técnico de Processo', nomes: ['E'] }]);
  assert.deepEqual(d.semRegra, [{ cargo: 'Pintor', nomes: ['F'] }]);
  assert.equal(d.tot.quadro, 5); assert.equal(d.tot.cont, 7); assert.equal(d.tot.dif, -2);
  assert.ok(!d.linhas.some(l => l.id === 'retro')); // funções sem ninguém e sem contrato somem
});

test('de-para de Configurar contrato manda, igual à Medição', () => {
  const d = detalharFuncoes({ k: 'patio', ym: '2026-12', cfgConj: { ...cfg, depara: { 'PINTOR|A': 'artif' } }, pessoas });
  assert.equal(d.linhas.find(l => l.id === 'artif').quadroA, 1);
  assert.deepEqual(d.semRegra, []);
});

test('sem contrato (Sinter ou área filtrada) não compara', () => {
  const d = detalharFuncoes({ k: 'sinter', ym: '2026-12', pessoas, comContrato: false });
  assert.equal(d.tot.dif, null); assert.equal(d.tot.cont, 0);
  assert.ok(d.linhas.every(l => l.dif === null && l.quadro > 0));
  const x = linhasExcel(d, false); assert.equal(x[0].length, 6); assert.equal(x[x.length - 1][0], 'TOTAL');
});

test('de férias aparece na função, mas fica fora do quadro e da conta do contrato', () => {
  const ps = [...pessoas, { nome: 'G', cargo: 'Executante', turno: false, area: 'RECEBIMENTO', presente: false, ferias: true }];
  const d = detalharFuncoes({ k: 'patio', ym: '2026-12', cfgConj: cfg, pessoas: ps });
  const ex = d.linhas.find(l => l.id === 'execA');
  assert.equal(ex.quadroA, 3); assert.equal(ex.ferias, 1); assert.equal(ex.dif, 0);
  assert.equal(ex.pessoas[ex.pessoas.length - 1].nome, 'G'); // férias no fim da lista
  assert.equal(d.tot.quadro, 5); assert.equal(d.tot.ferias, 1); assert.equal(d.tot.dif, -2);
  const x = linhasExcel(d); assert.equal(x[0][7], 'De férias (fora do quadro)'); assert.equal(x[x.length - 1][7], 1);
});
