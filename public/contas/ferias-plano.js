// Dikma Gestão — planejamento das férias (sem tela): etapas de cada período, quadro do mês, plano do ano e pendências.
// Usado por RH › Férias (telas/ferias-plano.js) e pelos testes (testes/ferias-plano.test.mjs).
// Período = ferias/{id} ({ mat, nome, inicio, dias, termino, retorno, limite, mesPlanejado, substituto, avisoEm }).
// Etapas: Planejada (só o mês) → Pendente de aprovação (st 'pendente') → Aprovada (com datas) → Aviso entregue
// (avisoEm) → Em gozo → Realizada. Períodos antigos sem st, com data, contam como aprovados (o RH já tinha marcado).
// Os períodos pendentes já entram nas contas (plano, escala, disponibilidade): o status só mostra se falta aprovar.
// O aviso de férias é entregue com pelo menos 30 dias de antecedência (CLT, art. 135).
import { resumoFeriasPessoa } from './ferias.js';
import { normNome } from './planilhas-adm.js';

export const AVISO_DIAS = 30;
export const MAX_TURMA_PADRAO = 2;
const pd = s => new Date(s + 'T12:00:00');
export const somarDias = (s, n) => { const d = pd(s); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
export const diasEntre = (a, b) => Math.round((+pd(b) - +pd(a)) / 864e5);
export const fimDoMes = m => { const [y, mm] = m.split('-').map(Number); return new Date(Date.UTC(y, mm, 0)).toISOString().slice(0, 10); };
export const somarMeses = (m, n) => { const [y, mm] = m.split('-').map(Number); const t = y * 12 + (mm - 1) + n; return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`; };
const NOMES_MES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
export const nomeMes = m => `${NOMES_MES[+m.slice(5, 7) - 1]}/${m.slice(0, 4)}`;
export const mesCurto = m => `${NOMES_MES[+m.slice(5, 7) - 1].slice(0, 3)}/${m.slice(2, 4)}`;
const terminoDe = f => f.termino || (f.inicio ? somarDias(f.inicio, (+f.dias || 30) - 1) : null);

// Data até a qual o aviso precisa ser entregue (30 dias antes do início).
export const prazoAviso = f => (f && f.inicio ? somarDias(f.inicio, -AVISO_DIAS) : null);

// Etapa de um período hoje: { k, t, s } (k = chave, t = texto, s = situação da etiqueta).
// k: planejada | pendente | marcada (aprovada) | avisada (aprovada com aviso) | gozo | gozada (realizada)
export function etapaFerias(f, hoje) {
  if (!f || !f.inicio) return { k: 'planejada', t: f && f.mesPlanejado ? `Planejada · ${mesCurto(f.mesPlanejado)}` : 'Planejada', s: 'neutro' };
  const fim = terminoDe(f);
  if (fim && fim < hoje) return { k: 'gozada', t: 'Realizada', s: 'ok' };
  if (f.inicio <= hoje) return { k: 'gozo', t: 'Em gozo', s: 'atencao' };
  if (f.st === 'pendente') return { k: 'pendente', t: 'Pendente de aprovação', s: 'atencao' };
  if (f.avisoEm) return { k: 'avisada', t: 'Aprovada · aviso entregue', s: 'ok' };
  return { k: 'marcada', t: 'Aprovada', s: 'info' };
}
// Status das férias para cores e filtros (o mesmo da etapa, com os nomes da tela).
export const STATUS_FERIAS = [['planejada', 'Planejada (sem data)'], ['pendente', 'Pendente de aprovação'], ['marcada', 'Aprovada'], ['avisada', 'Aprovada · aviso entregue'], ['gozo', 'Em gozo'], ['gozada', 'Realizada']];

// ---- Histórico das alterações de um período (campo hist: [{ em, por, t }], o mais novo no fim, até HIST_MAX) ----
export const HIST_MAX = 40;
const dmy = s => (s ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : '');
const perTxt = f => (f && f.inicio ? `${dmy(f.inicio)} a ${dmy(terminoDe(f))}` : f && f.mesPlanejado ? `sem data (planejada para ${mesCurto(f.mesPlanejado)})` : 'sem data');
// O que mudou entre o período de antes (null = novo) e o novo, num texto curto. '' = nada que importe.
export function textoMudanca(antes, depois) {
  if (!antes) return `Programou ${perTxt(depois)}${depois.inicio ? (depois.st === 'pendente' ? ' · pendente de aprovação' : ' · aprovada') : ''}`;
  const out = [];
  const datas = (antes.inicio || null) !== (depois.inicio || null) || (+antes.dias || 0) !== (+depois.dias || 0) || (!depois.inicio && (antes.mesPlanejado || null) !== (depois.mesPlanejado || null));
  if (datas) out.push(antes.inicio && depois.inicio ? `Reprogramou de ${perTxt(antes)} para ${perTxt(depois)}` : depois.inicio ? `Marcou as datas: ${perTxt(depois)}` : `Mudou para ${perTxt(depois)}`);
  const stA = antes.inicio ? antes.st || 'aprovada' : '', stD = depois.inicio ? depois.st || 'aprovada' : '';
  if (stD && stA !== stD) out.push(stD === 'pendente' ? 'Voltou para pendente de aprovação' : 'Aprovou');
  if ((antes.avisoEm || null) !== (depois.avisoEm || null)) out.push(depois.avisoEm ? `Aviso entregue em ${dmy(depois.avisoEm)}` : 'Tirou a data do aviso');
  if (String(antes.substituto || '') !== String(depois.substituto || '')) out.push(depois.substituto ? `Substituto: ${depois.substituto}` : 'Tirou o substituto');
  if ((antes.limite || null) !== (depois.limite || null)) out.push(`Data limite ${depois.limite ? dmy(depois.limite) : 'apagada'}`);
  return out.join(' · ');
}
// Lista nova do histórico com mais uma linha (corta as mais antigas além de HIST_MAX).
export function comHistorico(hist, linha) {
  const l = Array.isArray(hist) ? hist.slice() : [];
  if (linha && linha.t) l.push({ em: String(linha.em || ''), por: String(linha.por || '').slice(0, 80), t: String(linha.t).slice(0, 300) });
  return l.slice(-HIST_MAX);
}

// ---- Disponibilidade do efetivo por período (RH › Férias › Disponibilidade) ----
// Grupos (área · turma) × semanas: quadro (ativos na semana), pico de férias no mesmo dia, disponíveis no pior dia e a
// porcentagem. Alerta quando a turma passa do máximo de férias ao mesmo tempo ou fica abaixo do mínimo disponível.
// pessoas: [{ chave, g: { area, areaNome, turma }, adm, dem }]; periodos: periodosDaJanela (com x.g e chave da pessoa).
export const MIN_DISP_PADRAO = 75; // % mínimo do quadro da turma disponível (sem contar férias)
export function disponibilidade({ pessoas = [], periodos = [], ini0, nSem = 16, max = MAX_TURMA_PADRAO, minPct = MIN_DISP_PADRAO }) {
  const grupos = new Map();
  for (const p of pessoas) { const k = `${p.g.area || ''}|${p.g.turma || ''}`; if (!grupos.has(k)) grupos.set(k, { k, g: p.g, pessoas: [] }); grupos.get(k).pessoas.push(p); }
  const semanas = []; for (let i = 0; i < nSem; i++) { const a = somarDias(ini0, 7 * i); semanas.push({ ini: a, fim: somarDias(a, 6) }); }
  const porGrupo = new Map(); for (const x of periodos) { const k = `${x.g.area || ''}|${x.g.turma || ''}`; if (!porGrupo.has(k)) porGrupo.set(k, []); porGrupo.get(k).push(x); }
  const linhas = [];
  for (const gr of grupos.values()) {
    const ps = porGrupo.get(gr.k) || [];
    const cel = semanas.map(w => {
      const quadro = gr.pessoas.filter(p => (!p.adm || p.adm <= w.fim) && (!p.dem || p.dem > w.ini)).length;
      const na = ps.filter(x => x.ini <= w.fim && x.fim >= w.ini);
      let pico = 0, dia = w.ini; const fora = new Set();
      for (let d = w.ini; d <= w.fim; d = somarDias(d, 1)) { const s = new Set(na.filter(x => x.ini <= d && x.fim >= d).map(x => x.chave)); if (s.size > pico) { pico = s.size; dia = d; } }
      na.forEach(x => fora.add(x.chave));
      const disp = Math.max(0, quadro - pico); const pct = quadro ? Math.round(disp / quadro * 100) : 100;
      const acimaMax = !!gr.g.turma && pico > max; const baixo = quadro > 0 && pico > 0 && pct < minPct;
      return { ...w, quadro, pico, dia, disp, pct, acimaMax, baixo, lista: na, nFora: fora.size };
    });
    linhas.push({ k: gr.k, g: gr.g, quadro: gr.pessoas.length, cel, alertas: cel.filter(c => c.acimaMax || c.baixo).length });
  }
  linhas.sort((a, b) => String(a.g.areaNome || '').localeCompare(String(b.g.areaNome || '')) || String(a.g.turma || '').localeCompare(String(b.g.turma || '')));
  return { semanas, linhas, alertas: linhas.reduce((n, l) => n + l.alertas, 0) };
}

// Turma curta da ficha ("TURMA C", "4X4 C" → "C"; "ADM" fica "ADM"; vazio = "").
export function turmaCurta(t) {
  const s = String(t || '').trim().toUpperCase(); if (!s) return '';
  const m = s.match(/(?:^|[\s\-/])([A-Z])$/); return m ? m[1] : s;
}

// Liga cada período à pessoa do cadastro: pela matrícula Dikma, senão pelo nome. Devolve f → pessoa | null.
export function pessoaDoPeriodo(cadastro = []) {
  const porMat = new Map(), porNome = new Map();
  for (const c of cadastro) { if (c.mat) porMat.set(String(c.mat), c); if (c.nome && !porNome.has(normNome(c.nome))) porNome.set(normNome(c.nome), c); }
  return f => (f.mat && porMat.get(String(f.mat))) || (f.nome && porNome.get(normNome(f.nome))) || null;
}

// O período toca o mês? (com datas: algum dia dentro do mês; sem datas: mês planejado igual)
export function noMes(f, mes) {
  if (!f.inicio) return f.mesPlanejado === mes;
  const fim = terminoDe(f) || f.inicio; return f.inicio <= fimDoMes(mes) && fim >= mes + '-01';
}

// Maior número de pessoas de férias no mesmo dia, dentro do mês (só os períodos com data).
export function picoNoMes(periodos, mes) {
  const ini = mes + '-01', fim = fimDoMes(mes); const ev = [];
  for (const f of periodos) {
    if (!f.inicio) continue; const t = terminoDe(f) || f.inicio;
    const a = f.inicio > ini ? f.inicio : ini, b = t < fim ? t : fim; if (a > b) continue;
    ev.push([a, 1], [somarDias(b, 1), -1]);
  }
  ev.sort((x, y) => (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : x[1] - y[1]));
  let n = 0, max = 0; for (const [, d] of ev) { n += d; if (n > max) max = n; } return max;
}

// Períodos do mês com a pessoa e o grupo (área · turma). grupoDe(pessoa, periodo) → { area, areaNome, turma }.
export function quadroDoMes({ ferias = [], mes, achar, grupoDe, hoje }) {
  const linhas = ferias.filter(f => !f.apagado && noMes(f, mes)).map(f => {
    const p = achar(f); const g = grupoDe(p, f);
    return { f, p, g, etapa: etapaFerias(f, hoje), aviso: prazoAviso(f), termino: terminoDe(f) };
  });
  linhas.sort((a, b) => String(a.f.inicio || '9999').localeCompare(String(b.f.inicio || '9999')) || String(a.f.nome).localeCompare(String(b.f.nome)));
  return linhas;
}

// Grupos (área · turma) com mais gente de férias ao mesmo tempo do que o máximo. Só turmas conhecidas entram na conta.
export function conflitosDoMes(linhas, mes, max = MAX_TURMA_PADRAO) {
  const por = new Map();
  for (const l of linhas) { if (!l.g || !l.g.turma || !l.f.inicio) continue; const k = `${l.g.area}|${l.g.turma}`; if (!por.has(k)) por.set(k, { g: l.g, ls: [] }); por.get(k).ls.push(l); }
  const out = [];
  for (const { g, ls } of por.values()) { const pico = picoNoMes(ls.map(l => l.f), mes); if (pico > max) out.push({ g, pico, nomes: ls.map(l => l.f.nome) }); }
  return out.sort((a, b) => b.pico - a.pico);
}

// Pendências do planejamento, da mais grave para a mais leve.
// tipo: vencido | depoisLimite | lim30 | lim60 | lim90 | aprovar | aviso | semSub | conflito
export function pendenciasFerias({ cadastro = [], ferias = [], hoje, feriasDe, grupoDe, achar, max = MAX_TURMA_PADRAO, meses = 12 }) {
  const out = [];
  const ativos = cadastro.filter(c => !c.dem || c.dem > hoje);
  for (const c of ativos) {
    const per = feriasDe(c); const r = resumoFeriasPessoa(per, hoje);
    if (r.limite) {
      const n = diasEntre(hoje, r.limite);
      const plan = per.find(f => !f.inicio && f.mesPlanejado && f.mesPlanejado >= hoje.slice(0, 7));
      if (n < 0) out.push({ tipo: 'vencido', s: 'critico', p: c, data: r.limite, plan, t: 'Limite vencido sem férias marcadas: risco de pagar em dobro' });
      else if (n <= 90) out.push({ tipo: n <= 30 ? 'lim30' : n <= 60 ? 'lim60' : 'lim90', s: n <= 30 ? 'critico' : n <= 60 ? 'atencao' : 'info', p: c, data: r.limite, plan, t: `Limite em ${n} dia${n === 1 ? '' : 's'}, sem férias marcadas${plan ? ` (planejada para ${mesCurto(plan.mesPlanejado)})` : ''}` });
    }
  }
  for (const f of ferias) {
    if (f.apagado || !f.inicio) continue;
    const fim = terminoDe(f); if (fim && fim < hoje) continue;
    const p = achar(f);
    if (p && p.dem && p.dem <= hoje) continue;
    if (f.limite && fim && fim > f.limite) out.push({ tipo: 'depoisLimite', s: 'critico', p, f, data: f.limite, t: `Termina depois da data limite (${f.limite.slice(8, 10)}/${f.limite.slice(5, 7)}): risco de pagar em dobro` });
    if (f.inicio > hoje && !f.avisoEm) {
      const pz = prazoAviso(f); const n = diasEntre(hoje, pz);
      if (n <= 15) out.push({ tipo: 'aviso', s: n < 0 ? 'critico' : 'atencao', p, f, data: pz, t: n < 0 ? `Aviso de férias atrasado (era até ${pz.slice(8, 10)}/${pz.slice(5, 7)})` : `Entregar o aviso de férias até ${pz.slice(8, 10)}/${pz.slice(5, 7)}` });
    }
    if (f.st === 'pendente' && f.inicio > hoje) out.push({ tipo: 'aprovar', s: diasEntre(hoje, f.inicio) <= 30 ? 'critico' : 'atencao', p, f, data: f.inicio, t: 'Férias pendentes de aprovação' });
    if (!String(f.substituto || '').trim() && diasEntre(hoje, f.inicio) <= 60) out.push({ tipo: 'semSub', s: 'atencao', p, f, data: f.inicio, t: 'Sem substituto definido' });
  }
  const mes0 = hoje.slice(0, 7);
  for (let i = 0; i < meses; i++) {
    const mes = somarMeses(mes0, i);
    for (const c of conflitosDoMes(quadroDoMes({ ferias, mes, achar, grupoDe, hoje }), mes, max)) out.push({ tipo: 'conflito', s: 'atencao', mes, g: c.g, pico: c.pico, nomes: c.nomes, data: mes + '-01', t: `${c.pico} pessoas de ${c.g.areaNome || c.g.area} · turma ${c.g.turma} de férias ao mesmo tempo em ${nomeMes(mes)} (máximo ${max})` });
  }
  const ORD = { vencido: 0, depoisLimite: 1, lim30: 2, aprovar: 3, aviso: 3, conflito: 4, lim60: 5, semSub: 6, lim90: 7 };
  return out.sort((a, b) => ORD[a.tipo] - ORD[b.tipo] || String(a.data || '').localeCompare(String(b.data || '')));
}

// Plano dos próximos meses: por mês, quantos saem, quantos ficam de férias, o pico no mesmo dia, as planejadas sem
// data, os limites que vencem no mês sem férias marcadas e, por área, quantas pessoas têm férias no mês.
export function planoDoAno({ cadastro = [], ferias = [], hoje, feriasDe, grupoDe, achar, max = MAX_TURMA_PADRAO, meses = 12 }) {
  const mes0 = hoje.slice(0, 7); const ativos = cadastro.filter(c => !c.dem || c.dem > hoje);
  const limites = new Map();
  for (const c of ativos) { const r = resumoFeriasPessoa(feriasDe(c), hoje); if (r.limite && r.limite >= mes0 + '-01') { const m = r.limite.slice(0, 7); limites.set(m, (limites.get(m) || 0) + 1); } }
  const areas = new Map();
  const lista = [];
  for (let i = 0; i < meses; i++) {
    const mes = somarMeses(mes0, i);
    const ls = quadroDoMes({ ferias, mes, achar, grupoDe, hoje });
    const comData = ls.filter(l => l.f.inicio);
    const porArea = {};
    for (const l of ls) { const a = (l.g && l.g.area) || ''; porArea[a] = (porArea[a] || 0) + 1; if (!areas.has(a)) areas.set(a, (l.g && l.g.areaNome) || a || 'Sem área'); }
    lista.push({ mes, saem: comData.filter(l => l.f.inicio.slice(0, 7) === mes).length, ferias: comData.length, pico: picoNoMes(comData.map(l => l.f), mes),
      planejadas: ls.length - comData.length, limites: limites.get(mes) || 0, conflitos: conflitosDoMes(ls, mes, max).length, porArea });
  }
  return { meses: lista, areas: [...areas.entries()].map(([k, nome]) => ({ k, nome })).sort((a, b) => a.nome.localeCompare(b.nome)) };
}

// Mês sugerido para planejar: o mês anterior ao da data limite (para terminar antes), nunca antes do mês atual.
export function mesSugerido(limite, hoje) {
  const m0 = hoje.slice(0, 7); if (!limite) return m0;
  const m = somarMeses(limite.slice(0, 7), -1); return m < m0 ? m0 : m;
}

// ---- Plano do ano em calendário (2026-12-01) ----
// Segunda-feira da semana de uma data.
export const segundaDe = s => somarDias(s, -((pd(s).getDay() + 6) % 7));
// Períodos com data que tocam a janela [ini, fim]: [{ f, p, g, etapa, ini, fim (já cortados na janela), termino }].
// Um por período (o mesmo período em vários meses aparece uma vez), ordenados por área, início e nome.
export function periodosDaJanela({ ferias = [], ini, fim, achar, grupoDe, hoje }) {
  const out = [];
  for (const f of ferias) {
    if (!f || f.apagado || !f.inicio) continue;
    const t = terminoDe(f); if (!t || t < ini || f.inicio > fim) continue;
    const p = achar(f); const g = grupoDe(p, f);
    out.push({ f, p, g, etapa: etapaFerias(f, hoje), termino: t, ini: f.inicio < ini ? ini : f.inicio, fim: t > fim ? fim : t });
  }
  return out.sort((a, b) => String(a.g.areaNome || '').localeCompare(String(b.g.areaNome || '')) || a.f.inicio.localeCompare(b.f.inicio) || String(a.f.nome || '').localeCompare(String(b.f.nome || '')));
}
// Concentração em janelas de dias [{ ini, fim }] (semanas ou meses): em cada janela, quantas PESSOAS (cada pessoa conta
// uma vez, mesmo com dois períodos) de cada área estão de férias em algum dia, o total, quem são e as turmas
// (área · turma conhecida) com mais gente ao mesmo tempo do que o máximo (pico no mesmo dia).
// [{ ini, fim, total, porArea: { area: n }, lista: [período], conflitos: [{ area, areaNome, turma, pico, nomes }] }]
const chavePessoa = x => String((x.p && x.p.mat) || x.f.mat || normNome(x.f.nome || '') || x.f.id);
export function concentracao(periodos, janelas, max = MAX_TURMA_PADRAO) {
  return janelas.map(({ ini: a, fim: b }) => {
    const na = periodos.filter(x => x.ini <= b && x.fim >= a);
    const pessoas = new Map(); for (const x of na) { const k = chavePessoa(x); if (!pessoas.has(k)) pessoas.set(k, x); }
    const porArea = {}; for (const x of pessoas.values()) { const k = x.g.area || ''; porArea[k] = (porArea[k] || 0) + 1; }
    const grupos = new Map();
    for (const x of na) { if (!x.g.turma) continue; const k = `${x.g.area}|${x.g.turma}`; if (!grupos.has(k)) grupos.set(k, { g: x.g, l: [] }); grupos.get(k).l.push(x); }
    const conflitos = [];
    for (const { g, l } of grupos.values()) {
      if (new Set(l.map(chavePessoa)).size <= max) continue;
      let pico = 0; const dentro = new Set();
      for (let d = a; d <= b; d = somarDias(d, 1)) { const hoje = l.filter(x => x.ini <= d && x.fim >= d); const n = new Set(hoje.map(chavePessoa)).size; if (n > max) hoje.forEach(x => dentro.add(String(x.f.nome || ''))); pico = Math.max(pico, n); }
      if (pico > max) conflitos.push({ area: g.area, areaNome: g.areaNome, turma: g.turma, pico, nomes: [...dentro].sort((p, q) => p.localeCompare(q)) });
    }
    return { ini: a, fim: b, total: pessoas.size, porArea, lista: na, conflitos: conflitos.sort((p, q) => q.pico - p.pico) };
  });
}
// Concentração por semana (segunda ini0 + 7·i).
export function semanasDoPlano(periodos, ini0, nSem = 53, max = MAX_TURMA_PADRAO) {
  const js = []; for (let i = 0; i < nSem; i++) { const a = somarDias(ini0, 7 * i); js.push({ ini: a, fim: somarDias(a, 6) }); }
  return concentracao(periodos, js, max);
}
// Concentração por mês (mes0 e os seguintes, mês civil).
export function mesesDoPlano(periodos, mes0, nMeses = 12, max = MAX_TURMA_PADRAO) {
  const js = []; for (let i = 0; i < nMeses; i++) { const m = somarMeses(mes0, i); js.push({ ini: m + '-01', fim: fimDoMes(m), mes: m }); }
  return concentracao(periodos, js, max).map((x, i) => ({ ...x, mes: js[i].mes }));
}
