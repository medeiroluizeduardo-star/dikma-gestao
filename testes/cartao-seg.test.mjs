// Contas do Cartão de Segurança com QR (public/contas/cartao-seg.js) e os pontos do "Eu vi você" no Reconhecimento.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as CS from '../public/contas/cartao-seg.js';
import { pontosPessoa, donosSeg } from '../public/contas/reconhecimento.js';

const AG = { data: '2026-12-23', hora: '09:15' };
const COD = 'abcdefghjk23', COL = 'mnpqrstuvw45';

test('senha: 6 números, sem as fáceis, as duas iguais', () => {
  const facil = 'Essa senha é fácil de adivinhar. Escolha outra.';
  for (const x of ['123456', '777777', '121212', '123123', '654321']) assert.equal(CS.conferirSenha(x), facil, x);
  assert.equal(CS.conferirSenha('3851'), 'A senha tem 6 números.');
  assert.equal(CS.conferirSenha('12a456'), 'A senha tem 6 números.');
  assert.equal(CS.conferirSenha('385192', '385193'), 'As duas senhas não são iguais.');
  assert.equal(CS.conferirSenha('385192', '385192'), '');
});

test('tentativas: contagem do dia, segredo da sessão e o resumo', async () => {
  assert.equal(CS.proxTent(null, 100), 1);
  assert.equal(CS.proxTent({ n: 3, dia: 100 }, 100), 4);
  assert.equal(CS.proxTent({ n: 20, dia: 99 }, 100), 1);
  const a = CS.novoSegredo(), b = CS.novoSegredo();
  assert.match(a, /^[0-9a-f]{40}$/); assert.notEqual(a, b);
  assert.equal(await CS.sha256Hex('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});

test('hash da senha: SHA-256 de "código:senha", 64 letras, muda com o código e com a senha', async () => {
  const a = await CS.hashSenha(COD, '3851'); const b = await CS.hashSenha(COD, '3852'); const c = await CS.hashSenha(COL, '3851');
  assert.match(a, /^[0-9a-f]{64}$/);
  assert.notEqual(a, b); assert.notEqual(a, c);
  assert.equal(a, await CS.hashSenha(COD, ' 3851 '));
});

test('rascunho: interação, anomalia e Cartão Amarelo pedem área, local e o que viu', () => {
  assert.equal(CS.conferirRascunho({ cod: COD, tipo: 'x' }, AG).erro, 'Escolha o que vai registrar.');
  assert.equal(CS.conferirRascunho({ cod: 'ABC', tipo: 'inter' }, AG).erro, 'Cartão inválido. Leia o QR de novo.');
  assert.equal(CS.conferirRascunho({ cod: COD, tipo: 'anom', area: 'BATERIA', local: '', desc: 'guarda-corpo solto' }, AG).erro, 'Escreva o local.');
  assert.equal(CS.conferirRascunho({ cod: COD, tipo: 'cartao', area: 'BATERIA', local: 'topo', desc: 'abc' }, AG).erro, 'Conte por que você parou a atividade.');
  const r = CS.conferirRascunho({ cod: COD, tipo: 'inter', n: 'Carlos Silva', area: 'Pátio de carvão', local: 'correia  c5', desc: 'Colega sem óculos, conversamos', desvio: true }, AG);
  assert.ok(r.ok);
  assert.deepEqual(r.item, { cod: COD, tipo: 'inter', n: 'Carlos', data: '2026-12-23', mes: '2026-12', hora: '09:15', area: 'PÁTIO DE CARVÃO', local: 'CORREIA C5', desc: 'Colega sem óculos, conversamos', extra: '', st: 'pendente', nf: 0, desvio: true });
});

test('rascunho "Eu vi você": precisa do cartão do colega (não o próprio), do que fez certo e do texto', () => {
  const base = { cod: COD, tipo: 'evv', cat: CS.CAT_EVV[0], desc: 'Usou o protetor auricular' };
  assert.equal(CS.conferirRascunho({ ...base }, AG).erro, 'Leia o QR do cartão do colega.');
  assert.equal(CS.conferirRascunho({ ...base, ac: COD }, AG).erro, 'Esse é o seu próprio cartão. Leia o cartão do colega.');
  assert.equal(CS.conferirRascunho({ ...base, ac: COL, cat: 'qualquer' }, AG).erro, 'Escolha o que o colega fez certo.');
  const r = CS.conferirRascunho({ ...base, ac: COL, an: 'Rafael Souza' }, AG);
  assert.ok(r.ok); assert.equal(r.item.ac, COL); assert.equal(r.item.an, 'Rafael'); assert.equal(r.item.area, '');
});

test('formulário oficial preenchido com o rascunho e o dono do cartão', () => {
  const r = { tipo: 'anom', data: '2026-12-22', hora: '14:30', area: 'BATERIA', local: 'TOPO', desc: 'Guarda-corpo solto', extra: 'Queda', n: 'Rafael' };
  assert.deepEqual(CS.preencherOficial(r, { nome: 'Rafael Souza', mat: '123' }), { data: '2026-12-22', area: 'BATERIA', local: 'TOPO', mat: '123', hora: '14:30', comunic: 'Rafael Souza', desc: 'Guarda-corpo solto', conseq: 'Queda', acao: '', causas: '', sugest: '' });
  const c = CS.preencherOficial({ ...r, tipo: 'cartao', extra: 'Pedir bloqueio' }, null);
  assert.equal(c.comunic, 'RAFAEL'); assert.equal(c.motivo, 'Guarda-corpo solto'); assert.equal(c.comoSeguro, 'Pedir bloqueio');
});

test('caixa de entrada: Cartão Amarelo primeiro, depois o mais antigo', () => {
  const l = [{ id: 'a', tipo: 'inter', em: 3 }, { id: 'b', tipo: 'cartao', em: 5 }, { id: 'c', tipo: 'anom', em: 1 }].sort(CS.ordemEntrada);
  assert.deepEqual(l.map(x => x.id), ['b', 'c', 'a']);
});

test('"Eu vi você" válidos: só confirmados, ninguém a si mesmo, a mesma dupla uma vez no mês', () => {
  const ev = (id, data, de, para, st = 'ok') => ({ id, tipo: 'evv', st, data, em: 1, dono: de, alvo: para });
  const A = { nome: 'ANA LIMA', mat: '10' }, B = { nome: 'BRUNO REIS', mat: '20' }, C = { nome: 'CAIO', mat: '' };
  const l = CS.evvValidos([ev('1', '2026-12-02', A, B), ev('2', '2026-12-05', A, B), ev('3', '2026-12-03', B, A), ev('4', '2026-12-04', A, A), ev('5', '2026-12-06', C, B, 'pendente'),
    { id: '6', tipo: 'evv', st: 'ok', data: '2026-12-07', porNome: 'Supervisor X', alvo: C }]);
  assert.deepEqual(l.map(x => x.id), ['1', '3', '6']);
});

test('Reconhecimento: +5 por reconhecimento recebido e +2 por dado, até 10 vezes cada no mês', () => {
  const rec = Array.from({ length: 12 }, (_, i) => ({ dt: `2026-12-${String(i + 1).padStart(2, '0')}`, cat: 'Usou o EPI certo', de: 'Ana' }));
  const deu = [{ dt: '2026-12-03', para: 'Bruno' }];
  const r = pontosPessoa({ dias: [], evv: { rec, deu } });
  const it = k => r.itens.find(i => i.k === k);
  assert.equal(it('evv').p, 50); assert.match(it('evv').det, /^12 vezes, valem no máximo 10 no mês: 10 × 5 = \+50\. /);
  assert.equal(it('evvDeu').p, 2);
  assert.equal(r.total, 52);
  assert.deepEqual(CS.pontosEvv(rec, deu), { recebe: 50, deu: 2, nr: 10, nd: 1, totR: 12, totD: 1 });
});

test('Reconhecimento: registro oficial que veio do cartão pontua o dono, não quem conferiu', () => {
  const colabs = [{ id: '1', nome: 'ANA LIMA', mat: '10' }, { id: '2', nome: 'TECNICO SEGURANCA', mat: '99' }];
  const d = donosSeg([{ mat: '10', comunic: 'Ana Lima', porNome: 'Tecnico Seguranca', orig: 'cartao', dt: '2026-12-02', tipo: 'Anomalia' }], colabs);
  assert.deepEqual([...d.por.keys()], ['1']);
  const d2 = donosSeg([{ mat: '10', comunic: 'Ana Lima', porNome: 'Tecnico Seguranca', dt: '2026-12-02', tipo: 'Anomalia' }], colabs);
  assert.deepEqual([...d2.por.keys()].sort(), ['1', '2']);
});

test('cartões: sem cartão, só no Pré-uso (liberar) e ativo com ou sem senha', () => {
  const colabs = [{ id: '1', nome: 'Ana Lima' }, { id: '2', nome: 'Bruno Reis' }, { id: '3', nome: 'Caio Melo' }];
  const crachas = { [COD]: { nome: 'BRUNO REIS', ativo: true }, [COL]: { nome: 'x', cid: '3', ativo: true }, zzzzzzzzzzzz: { nome: 'Ana Lima', ativo: false } };
  const l = CS.situacaoCartoes(colabs, crachas, { [COL]: { s: true, a: true } });
  assert.deepEqual(l.map(x => [x.c.id, x.cod, x.st, x.senha]), [['1', '', 'sem', false], ['2', COD, 'liberar', false], ['3', COL, 'ativo', true]]);
  assert.deepEqual(CS.publicoDe({ nome: 'Ana Lima Souza', conj: 'patio' }), { n: 'Ana', conj: 'patio', s: false, a: true });
});

test('painel do cartão: item curto, junta sem repetir, mais novo primeiro, e resumo do mês', () => {
  const r = { id: 'r1', tipo: 'anom', data: '2026-12-10', area: 'PÁTIO', st: 'recusado', mot: 'repetido', desc: 'não vai' };
  const x = CS.itemPainel(r);
  assert.deepEqual(x, { i: 'r1', t: 'anom', r: 'fez', d: '2026-12-10', st: 'recusado', a: 'PÁTIO', m: 'repetido' });
  const e = CS.itemPainel({ id: 'e1', tipo: 'evv', data: '2026-12-12', st: 'ok', cat: 'Usou o EPI certo', area: 'X' }, 'recebeu', 'CARLOS SILVA');
  assert.deepEqual(e, { i: 'e1', t: 'evv', r: 'recebeu', d: '2026-12-12', st: 'ok', c: 'Usou o EPI certo', de: 'CARLOS' });
  let l = CS.juntarPainel([], x); l = CS.juntarPainel(l, e); l = CS.juntarPainel(l, { ...x, st: 'ok' });
  assert.equal(l.length, 2); assert.equal(l[0].i, 'e1'); assert.equal(l[1].st, 'ok');
  const muitos = Array.from({ length: 60 }, (_, i) => ({ i: 'm' + i, t: 'inter', r: 'fez', d: '2026-11-' + String((i % 28) + 1).padStart(2, '0'), st: 'ok' }));
  assert.equal(muitos.reduce(CS.juntarPainel, []).length, CS.PAINEL_MAX);
  const lista = [{ t: 'inter', r: 'fez', d: '2026-12-01', st: 'ok' }, { t: 'anom', r: 'fez', d: '2026-12-02', st: 'recusado' }, { t: 'inter', r: 'fez', d: '2026-11-30', st: 'ok' },
    ...Array(12).fill({ t: 'evv', r: 'recebeu', d: '2026-12-05', st: 'ok' }), { t: 'evv', r: 'deu', d: '2026-12-06', st: 'ok' }];
  assert.deepEqual(CS.resumoPainel(lista, '2026-12'), { reg: 1, rec: 12, deu: 1, recus: 1, pontos: 5 + 50 + 2 });
});

test('cartão único: chave da busca, id em hash e nome repetido pede a matrícula', async () => {
  assert.equal(CS.chaveBusca(' 00123 '), 'm:123');
  assert.equal(CS.chaveBusca('1'), '');
  assert.equal(CS.chaveBusca('joão  da silva'), 'n:JOAO DA SILVA');
  assert.equal(CS.chaveBusca('Maria'), '', 'só o primeiro nome não vale');
  const id = await CS.idBusca('m:123'); assert.match(id, /^[0-9a-f]{64}$/); assert.equal(id, await CS.idBusca('m:123'));
  const sit = [
    { st: 'ativo', cod: 'aaaaaaaaaaa2', c: { nome: 'José Lima', mats: ['0101', '9001'] } },
    { st: 'ativo', cod: 'bbbbbbbbbbb2', c: { nome: 'JOSE LIMA', mats: ['0202'] } },
    { st: 'sem', cod: '', c: { nome: 'Ana Reis', mats: ['303'] } }
  ];
  const e = Object.fromEntries(CS.entradasBusca(sit).map(x => [x.chave, x.c]));
  assert.deepEqual(e, { 'm:101': 'aaaaaaaaaaa2', 'm:9001': 'aaaaaaaaaaa2', 'n:JOSE LIMA': '', 'm:202': 'bbbbbbbbbbb2' });
  assert.equal(CS.linkUnico('https://x/'), 'https://x/?cs=1');
});
