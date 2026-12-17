// Plano padrão → Programação já gerada (public/contas/planoaplica.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const lib = path.join(raiz, 'testes', '.lib-plano'); fs.mkdirSync(lib, { recursive: true });
for (const f of ['planoaplica', 'cal', 'situacao', 'escala', 'acessos', 'planilhas-adm']) if (fs.existsSync(path.join(raiz, 'public', 'contas', f + '.js'))) fs.writeFileSync(path.join(lib, f + '.mjs'), fs.readFileSync(path.join(raiz, 'public', 'contas', f + '.js'), 'utf8').replace(/from '\.\/([\w-]+)\.js'/g, "from './$1.mjs'"));
const { planoNasSemanas, resumoMudanca, semanaComPlano } = await import(path.join(lib, 'planoaplica.mjs'));

// semana de seg 02/11/2026 a dom 08/11/2026; hoje = qua 04/11
const sem = (s, extra = {}) => ({ id: 'REC|2026-11-02', area: 'REC', ini: '2026-11-02', ids: Object.keys(s), s, ...extra });
const hoje = '2026-11-04';

test('dia desmarcado: só a célula programada de hoje em diante sai; passado e apontadas ficam', () => {
  const m = planoNasSemanas([sem({ A: 'RRPPPPP' })], { id: 'A', dias: '1110111' }, { hoje });
  assert.equal(m.length, 1); assert.equal(m[0].linha, 'RRP_PPP'); assert.equal(m[0].n, 1);
  const m2 = planoNasSemanas([sem({ A: 'RRRPPPP' })], { id: 'A', dias: '1100000' }, { hoje });
  assert.equal(m2[0].linha, 'RRR____', 'a realizada de qua (hoje) fica; o resto sai');
});
test('dia marcado: célula vazia de hoje em diante vira programada, menos feriado, dispensada ou fora da programação', () => {
  const m = planoNasSemanas([sem({ A: 'RR_____' }, { fe: { 'A|5': 'Feriado X' }, dx: { 'A|6': '2026-11-01' } })], { id: 'A', dias: '1111111' }, { hoje, fer: new Map([['2026-11-06', 'Feriado']]) });
  assert.equal(m[0].linha, 'RRPP___', 'qua (hoje) e qui viram P; sex é feriado; sáb marcado fe; dom dispensado');
});
test('atividade tirada do plano: tudo o que falta sai', () => {
  const m = planoNasSemanas([sem({ A: 'RPPPPP_' })], { id: 'A', dias: '1111110', ativo: false }, { hoje });
  assert.equal(m[0].linha, 'RP_____');
});
test('atividade nova entra nas semanas geradas só de hoje em diante', () => {
  const m = planoNasSemanas([sem({ B: 'PPPPP__' })], { id: 'NOVA', dias: '1111100' }, { hoje });
  assert.equal(m.length, 1); assert.equal(m[0].novo, true); assert.equal(m[0].linha, '__PPP__');
});
test('nada a mudar: não devolve nada; resumo em texto', () => {
  assert.deepEqual(planoNasSemanas([sem({ A: 'RRPPPPP' })], { id: 'A', dias: '1111111' }, { hoje }), []);
  assert.equal(resumoMudanca([{ id: 'x', n: 2 }, { id: 'y', n: 1 }]), 'Semanas ajustadas ao plano: 3 dias em 2 semanas, de hoje em diante');
  assert.equal(resumoMudanca([]), '');
});

// Plano padrão na hora: a semana em memória segue o plano de hoje em diante, sem esperar gravar (telas e avisos).
test('semanaComPlano: segue o plano de hoje em diante, inclui atividade nova e não mexe no passado', () => {
  const hoje = '2026-12-01'; // terça
  const doc = { ini: '2026-11-30', area: 'X', ids: ['A', 'B'], s: { A: 'P______', B: 'RP_____' }, d: ['P______', 'RP_____'], fe: {}, dx: {}, fp: {} };
  const itens = [{ id: 'A', dias: '0110000' }, { id: 'B', dias: '1000000' }, { id: 'C', dias: '0010000' }, { id: 'D', dias: '1111111', ativo: false }];
  assert.ok(semanaComPlano(doc, itens, { hoje }) > 0);
  assert.deepEqual(doc.ids, ['A', 'B', 'C']);
  assert.deepEqual(doc.d, ['PPP____', 'R______', '__P____']); // segunda (passado) fica como estava
  assert.equal(semanaComPlano(doc, itens, { hoje }), 0); // de novo, nada muda
  // linha gravada por quem apontou, sem a atividade em ids: aparece
  const d2 = { ini: '2026-11-30', ids: [], s: { C: '__R____' }, d: [] };
  semanaComPlano(d2, [{ id: 'C', dias: '0010000' }], { hoje });
  assert.deepEqual(d2.d, ['__R____']);
  // semana que já passou inteira: não muda
  const velha = { ini: '2026-11-16', ids: ['A'], s: { A: '_______' }, d: ['_______'] };
  assert.equal(semanaComPlano(velha, [{ id: 'A', dias: '1111111' }], { hoje }), 0);
});

// Data "vale a partir de" (07/12/2026): até a véspera segue o plano anterior; da data em diante, o novo.
const { comData, cancelarAgendada, agendada } = await import(path.join(lib, 'planoaplica.mjs'));
const { novaSemana, diasEm } = await import(path.join(lib, 'cal.mjs'));
test('comData: data futura guarda o plano de hoje; hoje ou sem data vale na hora', () => {
  const a = { id: 'A', dias: '1111100', ativo: true };
  const m = comData(a, { ...a, dias: '1000000' }, '2026-11-06', hoje);
  assert.equal(m.de, '2026-11-06'); assert.equal(m.antes, '1111100'); assert.ok(agendada(m, hoje));
  // segunda mudança agendada: o "antes" continua sendo o que vale hoje
  const m2 = comData(m, { ...m, dias: '0100000' }, '2026-11-07', hoje);
  assert.equal(m2.antes, '1111100'); assert.equal(m2.de, '2026-11-07');
  // mudança para valer hoje: some a data antiga e nada fica undefined
  const m3 = comData(m2, { ...m2, dias: '0010000' }, hoje, hoje);
  assert.deepEqual(m3, { id: 'A', dias: '0010000', ativo: true });
  assert.equal(comData(null, { id: 'N', dias: '1111111' }, '2026-11-10', hoje).antes, '0000000');
  // cancelar: volta ao de hoje; atividade nova que ainda não começou sai
  assert.deepEqual(cancelarAgendada(m), { id: 'A', dias: '1111100', ativo: true });
  assert.equal(cancelarAgendada({ id: 'N', dias: '1111111', ativo: true, de: '2026-11-10', antes: '0000000' }).ativo, false);
});
test('diasEm e semana já gerada: antes da data o plano anterior, depois o novo', () => {
  const it = { id: 'A', dias: '0000011', de: '2026-11-06', antes: '1111100' }; // muda na sexta
  assert.equal(diasEm(it, '2026-11-05'), '1111100'); assert.equal(diasEm(it, '2026-11-06'), '0000011');
  const m = planoNasSemanas([sem({ A: 'RRPPP__' })], it, { hoje });
  assert.equal(m[0].linha, 'RRPP_PP', 'qua e qui seguem; sex sai; sáb e dom entram');
  // atividade nova que só começa no sábado
  const n = planoNasSemanas([sem({ B: 'PPPPP__' })], { id: 'N', dias: '1111111', de: '2026-11-07', antes: '0000000' }, { hoje });
  assert.equal(n[0].linha, '_____PP');
  // exclusão agendada para sexta: até quinta continua
  const x = planoNasSemanas([sem({ A: 'RRPPPP_' })], { id: 'A', dias: '1111110', ativo: false, de: '2026-11-06', antes: '1111110' }, { hoje });
  assert.equal(x[0].linha, 'RRPP___');
  // semanaComPlano usa as mesmas contas
  const doc = { ini: '2026-11-02', ids: ['A'], s: { A: 'RRPPP__' } };
  semanaComPlano(doc, [it], { hoje }); assert.equal(doc.s.A, 'RRPP_PP');
});
test('novaSemana (Gerador de meses) respeita a data', () => {
  const itens = [{ id: 'A', dias: '0000011', ativo: true, de: '2026-11-12', antes: '1111100' }, { id: 'N', dias: '1111111', ativo: true, de: '2026-11-20', antes: '0000000' }, { id: 'X', dias: '1000000', ativo: false, de: '2026-11-10', antes: '1000000' }];
  const w = novaSemana('REC', '2026-11-09', itens); // seg 09 a dom 15
  assert.equal(w.s.A, 'PPP__PP'); assert.equal(w.s.N, '_______'); assert.equal(w.s.X, 'P______');
  const w2 = novaSemana('REC', '2026-11-16', itens);
  assert.equal(w2.s.A, '_____PP'); assert.equal(w2.s.N, '____PPP'); assert.ok(!w2.ids.includes('X'));
});

// Limpar e restaurar a programação (07/12/2026)
const { limparPlano, restaurarPlano } = await import(path.join(lib, 'planoaplica.mjs'));
test('limpar e restaurar: por área ou rota, guarda os dias e devolve', () => {
  const itens = [{ id: 'A', rota: 'R1', dias: '1111100', ativo: true }, { id: 'B', rota: 'R2', dias: '0000011', ativo: true }, { id: 'C', rota: 'R1', dias: '1000000', ativo: false }];
  const l = limparPlano(itens, { rota: 'R1', hoje });
  assert.equal(l.n, 1); assert.deepEqual(l.itens[0], { id: 'A', rota: 'R1', dias: '0000000', ativo: true, guardado: '1111100' });
  assert.equal(l.itens[1], itens[1]); assert.equal(l.itens[2], itens[2]);
  const l2 = limparPlano(l.itens, { hoje }); // área toda: só B ainda tem dias
  assert.equal(l2.n, 1); assert.equal(l2.itens[1].guardado, '0000011');
  const r = restaurarPlano(l2.itens, { hoje });
  assert.equal(r.n, 2); assert.deepEqual(r.itens[0], { id: 'A', rota: 'R1', dias: '1111100', ativo: true }); assert.equal(r.itens[1].dias, '0000011');
  // com data: até a véspera segue com os dias; cancelar a limpeza agendada volta sem nada guardado
  const ag = limparPlano(itens, { de: '2026-11-07', hoje });
  assert.equal(ag.itens[0].de, '2026-11-07'); assert.equal(ag.itens[0].antes, '1111100'); assert.equal(diasEm(ag.itens[0], '2026-11-06'), '1111100'); assert.equal(diasEm(ag.itens[0], '2026-11-07'), '0000000');
  assert.deepEqual(cancelarAgendada(ag.itens[0]), { id: 'A', rota: 'R1', dias: '1111100', ativo: true });
  assert.equal(restaurarPlano(itens, { hoje }).n, 0);
});
