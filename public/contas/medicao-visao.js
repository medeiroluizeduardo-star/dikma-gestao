// Medição (sem tela): o que a Grade do contrato e o Painel mostram de forma resumida. Resumo por função, cor de cada
// número do dia, a linha do ICCP/ICCC dia a dia, a previsão do mês e a evolução dos meses fechados (pela foto do
// fechamento, sem recalcular). Usado por telas/medicao-contrato.js e telas/medicao-modulo.js; testes em
// testes/medicao-visao.test.mjs.
import { vagasDoContrato, funDoTipo } from './medicao-contrato.js';

const r1 = x => Math.round((Number(x) || 0) * 10) / 10;
const r2 = x => Math.round((Number(x) || 0) * 100) / 100;
const pct = (real, prev) => (prev > 0 ? r1(real / prev * 100) : null);

// Cor de um número da grade: abaixo do previsto em amarelo; abaixo de 90% do previsto em vermelho.
export function tomDia(real, prev) {
  const p = Number(prev) || 0; if (p <= 0) return '';
  const r = Number(real) || 0; if (r >= p) return '';
  return r / p < 0.9 ? 'critico' : 'atencao';
}
// O mesmo para um percentual (meta 95%): verde na meta, amarelo até 5 pontos abaixo, vermelho abaixo disso.
export const tomPct = (p, meta = 95) => (p == null ? '' : p >= meta ? 'ok' : p >= meta - 5 ? 'atencao' : 'critico');

// Uma linha por função com contrato ou com gente contada (as zeradas ficam de fora).
//   pes: gradePessoas(...) · Devolve [{ id, nome, fixo, cont, prev, real, falta, pct, tom }]
export function resumoFuncoes(pes) {
  return ((pes && pes.linhas) || []).filter(l => l.adm || l.turno || (l.tot && l.tot.real))
    .map(l => { const p = pct(l.tot.real, l.tot.prev); return { id: l.id, nome: l.nome, fixo: !!l.fixo, cont: r2((l.adm || 0) + (l.turno || 0)), prev: r2(l.tot.prev), real: r2(l.tot.real), falta: r2(l.tot.real - l.tot.prev), pct: p, tom: tomPct(p) }; });
}
// Esconde da grade dia a dia as funções sem contrato e sem ninguém contado.
export const linhaVisivel = l => !!(l.adm || l.turno || (l.tot && l.tot.real));

// O índice (pessoas) dia a dia: só os dias com previsto. pes.tot = { prev: {dia: n}, real: {dia: n} }
export function serieIndice(pes, dias) {
  const t = (pes && pes.tot) || {};
  return dias.filter(d => (t.prev || {})[d] > 0).map(d => ({ dt: d, pct: pct((t.real || {})[d], t.prev[d]) }));
}

// Previsão do fechamento: os dias que faltam no mês seguem o ritmo dos últimos 7 dias com previsto.
//   pes: gradePessoas · dias: dias já contados · resto: dias que ainda faltam no mês · util(dt): dia útil
// Devolve { agora, prev (fim do mês), base (ritmo usado, %), piores: [{ nome, pct, falta }] (até 3) } ou null sem dados.
export function previsaoMes({ pes, dias, resto = [], util }) {
  const t = (pes && pes.tot) || {}; const sPrev = Number(t.sPrev) || 0, sReal = Number(t.sReal) || 0;
  if (!sPrev) return null;
  const ult = dias.filter(d => ((t.prev || {})[d] || 0) > 0).slice(-7);
  const pv7 = ult.reduce((s, d) => s + (t.prev[d] || 0), 0), rl7 = ult.reduce((s, d) => s + ((t.real || {})[d] || 0), 0);
  const ritmo = pv7 ? rl7 / pv7 : sReal / sPrev;
  // previsto dos dias que faltam: ADM só em dia útil; turno todo dia; o coordenador (fixo) conta como ADM
  const linhas = pes.linhas || []; const adm = linhas.reduce((s, l) => s + (l.adm || 0), 0), turno = linhas.reduce((s, l) => s + (l.turno || 0), 0);
  const prevResto = resto.reduce((s, d) => s + (util(d) ? adm : 0) + turno, 0);
  const piores = resumoFuncoes(pes).filter(f => f.falta < 0 && f.pct != null).sort((a, b) => a.falta - b.falta).slice(0, 3).map(f => ({ nome: f.nome, pct: f.pct, falta: f.falta }));
  return { agora: pct(sReal, sPrev), prev: pct(sReal + ritmo * prevResto, sPrev + prevResto), base: r1(ritmo * 100), piores };
}

// Evolução dos meses: pela foto do fechamento (medFech/{mês}.snap), sem recalcular nada.
//   docs: { 'AAAA-MM': doc do fechamento ou null } · ks: conjuntos · Devolve [{ ym, fechado, ver, por: { k: { pct, eqPct } } }] do mais novo ao mais velho
export function evolucaoMeses(docs, ks) {
  return Object.keys(docs || {}).sort().reverse().map(ym => {
    const d = docs[ym] || {}; const fechado = d.st === 'fechado' && !!d.snap;
    const por = {}; for (const k of ks) { const s = fechado ? d.snap[k] : null; por[k] = s ? { pct: pct(s.real, s.prev), eqPct: pct(s.eqReal, s.eqPrev) } : null; }
    return { ym, fechado, ver: d.ver || 0, por };
  });
}

// Aviso ao líder (rotina "Avisos no celular", de manhã): vagas de equipamento do contrato sem lançamento no dia útil
// anterior. cfg = config/medicao · frota = eq/cadastro.frota [{ id, tipo, area }] · lanc = lançamentos do dia
// [{ eq, tipo, area, status }] (sem os apagados) · ks = conjuntos. Devolve { k: [{ nome, qtd, lanc, falta }] } só com o que falta.
// O conjunto vem da área do lançamento (onde o equipamento trabalhou no dia); a do cadastro só se faltar.
const conjDoEq = a => (/BATERIA|TRILHO|CDQ/i.test(a || '') ? 'bateria' : 'patio');
export function vagasSemLancamento({ cfg, frota = [], lanc = [], dt, ks = ['patio', 'bateria'], statusHE = [] }) {
  const cad = new Map(frota.map(f => [f.id, f]));
  const out = {};
  for (const k of ks) {
    const vagas = vagasDoContrato((cfg || {})[k] || {}, k, dt.slice(0, 7)); if (!vagas.length) continue;
    const n = {};
    for (const l of lanc) {
      if (statusHE.includes(l.status)) continue;
      const f = cad.get(l.eq) || {}; if (conjDoEq(l.area || f.area) !== k) continue;
      const fun = funDoTipo(f.tipo || l.tipo || ''); if (fun) n[fun] = (n[fun] || 0) + 1;
    }
    const falta = vagas.map(v => ({ nome: v.nome, qtd: v.qtd, lanc: n[v.fun] || 0, falta: Math.max(0, v.qtd - (n[v.fun] || 0)) })).filter(v => v.falta > 0);
    if (falta.length) out[k] = falta;
  }
  return out;
}

// Onde estamos perdendo (28/12/2026): os 5 maiores motivos de perda do mês, separados porque as unidades são diferentes.
//   pessoas: funções com realizado abaixo do previsto (pessoa-dia que faltou) · equip: causas de parada que viram glosa (h).
//   pes: gradePessoas(...) · equ: gradeEquipFrota(...) (lista[].causas = { causa: { h, desc } })
export function ondePerdemos(pes, equ, n = 5) {
  const pessoas = resumoFuncoes(pes).filter(f => f.falta < 0).map(f => ({ nome: f.nome, perda: r2(-f.falta) }))
    .sort((a, b) => b.perda - a.perda).slice(0, n);
  const porCausa = new Map();
  for (const e of (equ && equ.lista) || []) for (const [causa, c] of Object.entries(e.causas || {})) {
    if (!c || !c.desc || !(c.h > 0)) continue;
    const x = porCausa.get(causa) || { nome: causa, perda: 0, eqs: new Set() }; x.perda = r2(x.perda + c.h); x.eqs.add(e.id); porCausa.set(causa, x);
  }
  const equip = [...porCausa.values()].map(x => ({ nome: x.nome, perda: x.perda, eqs: x.eqs.size })).sort((a, b) => b.perda - a.perda).slice(0, n);
  return { pessoas, equip };
}
