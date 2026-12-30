// Gestão › Medição do contrato (sem tela): a grade que vai para o cliente, no modelo da medição mensal da ArcelorMittal
// (Pátio = ICCP, Bateria = ICCC). Funções do contrato nas linhas, dias do mês nas colunas:
//   Pessoas: Previsto (contratado do dia), Realizado (presentes limitados ao contratado + ajustes) e Faltas.
//   Equipamentos: horas previstas (equipamento do contrato × horas do dia útil) e horas reais trabalhadas.
//   Horas extras diurnas e noturnas por função (do ponto do Senior) e por tipo de equipamento.
// Regras (Eduardo, 23/11/2026): o feriado zera o ADM como o fim de semana; o equipamento conta a hora real alocada; o dia só
// com hora extra fica fora do efetivo (vai para as horas extras); Técnico de Processo e Almoxarife ficam fora.
// Configuração em config/medicao: { patio: { fun: { id: { adm, turno } }, depara: { CARGO: id | '' }, eq: { id: { cont, h } } }, bateria: {...} }.
// Ajustes do mês (gordura + / descontos −, com motivo) em medicao/{AAAA-MM}.aj['conj|funcao|data'] = { v, mot, por, nome, em }.

import { HORAS_EQ_ANTES, horasEqDia } from './jornada.js';
export { horasEqDia, textoHorasEq } from './jornada.js';

// As 16 linhas do contrato (ordem da medição). turno: a linha é só de turno; fixo: entra com o contratado em todo dia útil.
export const FUNCOES = [
  { id: 'coord', nome: 'Coordenador', fixo: true },
  { id: 'sup', nome: 'Supervisor' },
  { id: 'liderA', nome: 'Líder Adm' },
  { id: 'liderT', nome: 'Líder Turno', turno: true },
  { id: 'tst', nome: 'TST' },
  { id: 'artif', nome: 'Artífice' },
  { id: 'execA', nome: 'Executante Adm' },
  { id: 'execT', nome: 'Executante Turno', turno: true },
  { id: 'opA', nome: 'Operador de Processos Adm' },
  { id: 'opT', nome: 'Operador de Processos Turno', turno: true },
  { id: 'retro', nome: 'Operador de Retro' },
  { id: 'miniesc', nome: 'Operador Mini Escavadeira' },
  { id: 'motMP', nome: 'Mot Op equipamentos (Média pressão)' },
  { id: 'motAP', nome: 'Mot Op equipamentos (Alta pressão)' },
  { id: 'jat', nome: 'Jatista' },
  { id: 'minipa', nome: 'Operador Mini Pá Carregadeira' }
];
export const funcaoDe = id => FUNCOES.find(f => f.id === id) || null;
// Contratado de novembro/2026 (medição de novembro e planilha Org). Valem até alguém mudar na tela.
export const CONTRATADO_PADRAO = {
  patio: { coord: { adm: 0.5 }, sup: { adm: 2 }, liderA: { adm: 5 }, tst: { adm: 1 }, artif: { adm: 3 }, execA: { adm: 74 }, execT: { turno: 2 }, opA: { adm: 1 }, opT: { turno: 3 }, motMP: { adm: 3 }, minipa: { adm: 3 } },
  bateria: { coord: { adm: 0.5 }, sup: { adm: 1 }, liderA: { adm: 3 }, tst: { adm: 1 }, artif: { adm: 2 }, execA: { adm: 17 }, opA: { adm: 10 }, opT: { turno: 6 }, motMP: { adm: 1 }, minipa: { adm: 2, turno: 2 } }
};
// Horas de um equipamento do contrato no dia útil: 9 h até 15/12/2026; desde 16/12, pela jornada (contas/jornada.js).
export const HORAS_EQ = HORAS_EQ_ANTES;

const semAc = s => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
export const chaveCargo = semAc;
const r2 = x => Math.round(x * 100) / 100;

// Linha do contrato pelo nome do cargo e pelo regime do dia (turno = escala em ciclo): o id, '' = fora da medição
// (Técnico de Processo, Almoxarife) ou null = cargo que nenhuma regra reconhece (cai em Executante, ver linhaSugerida).
function porRegra(cargo, turno) {
  const c = semAc(cargo);
  if (!c) return null;
  if (/TECNICO DE PROCESSO|ALMOXARIF/.test(c)) return '';
  if (/COORDEN/.test(c)) return 'coord';
  if (/SUPERVIS/.test(c)) return 'sup';
  if (/LIDER/.test(c)) return turno ? 'liderT' : 'liderA';
  if (/\bTST\b|TEC.*SEGURAN/.test(c)) return 'tst';
  if (/ARTIF/.test(c)) return 'artif';
  if (/OPERADOR DE PROCESSO/.test(c)) return turno ? 'opT' : 'opA';
  if (/RETRO/.test(c)) return 'retro';
  if (/ESCAVADEIRA/.test(c)) return 'miniesc';
  if (/JATISTA|HIDROJAT/.test(c)) return 'jat';
  if (/MINI ?PA|CARREGADEIRA/.test(c)) return 'minipa';
  if (/MOTORISTA|CAMINH|OPERADOR DE EQUIP/.test(c)) return /ALTA/.test(c) ? 'motAP' : 'motMP';
  if (/EXECUTANTE|AJUDANTE|AUXILIAR|SERVICOS GERAIS/.test(c)) return turno ? 'execT' : 'execA';
  return null;
}
// Linha do contrato pelo cargo da ficha e pelo regime do dia. '' = fora da medição. Cargo não reconhecido = Executante.
export function linhaSugerida(cargo, turno) {
  const r = porRegra(cargo, turno);
  return r == null ? (turno ? 'execT' : 'execA') : r;
}
// De onde veio a linha de uma pessoa: 'depara' (escolhido em Configurar contrato), 'regra' (reconhecido pelo nome do
// cargo) ou 'padrao' (cargo vazio ou desconhecido, contado como Executante sem ninguém confirmar). A Conferência avisa o 'padrao'.
export function origemLinha(cargo, turno, depara = {}) {
  const k = semAc(cargo);
  if ((k + (turno ? '|T' : '|A')) in depara || (k && k in depara)) return 'depara';
  return porRegra(cargo, turno) == null ? 'padrao' : 'regra';
}
// Linha de uma pessoa: o de-para gravado (por cargo, com o turno separado: 'CARGO|T') manda; senão, a sugestão.
export function linhaDe(cargo, turno, depara = {}) {
  const k = semAc(cargo); const kt = k + (turno ? '|T' : '|A');
  if (kt in depara) return depara[kt] || '';
  if (k in depara) { const v = depara[k] || ''; const f = funcaoDe(v); if (!f) return ''; return v; }
  return linhaSugerida(cargo, turno);
}
// Contratado de uma linha no conjunto ({ adm, turno }) no mês ym. Vigência (cfgConj.vig = { 'AAAA-MM': { id: { adm, turno } } }):
// vale a mais recente que começou até o mês; sem vigência, cfgConj.fun; sem configuração, o padrão de novembro.
export function funDoMes(cfgConj, ym) {
  const vig = cfgConj && cfgConj.vig;
  if (vig && ym) { const ks = Object.keys(vig).filter(m => m <= ym).sort(); if (ks.length) return vig[ks[ks.length - 1]] || {}; }
  return (cfgConj && cfgConj.fun) || null;
}
export function contratado(cfgConj, k, id, ym) {
  const fun = funDoMes(cfgConj, ym); const g = fun && fun[id];
  const p = (CONTRATADO_PADRAO[k] || {})[id] || {};
  const x = fun ? g || {} : p; return { adm: Number(x.adm) || 0, turno: Number(x.turno) || 0 };
}
// Grava o contratado novo a partir do mês desde: guarda o de antes como vigência antiga (para os meses passados não mudarem).
export function vigenciaNova(cfgConj, k, desde, fun) {
  const vig = { ...((cfgConj && cfgConj.vig) || {}) };
  if (!Object.keys(vig).some(m => m < desde)) {
    const antes = {}; for (const f of FUNCOES) { const c = contratado(cfgConj, k, f.id, desde); if (c.adm || c.turno) antes[f.id] = c; }
    vig['2000-01'] = antes;
  }
  vig[desde] = fun; return vig;
}

// Grade de pessoas do mês.
// pessoas: [{ id, nome, cargo }] · dias: ['AAAA-MM-DD'] · util(dt) → dia útil (não é fim de semana nem feriado)
// turnoDe(p, dt) → a pessoa está em escala de turno · presente(p, dt) → trabalhou (sem contar o dia só de hora extra)
// codDe(p, dt) (opcional) → código do dia de quem não trabalhou ('' = não é do conjunto no dia): vai para aus, a lista das ausências
// aj: { 'id|dt': { v } } ajustes (gordura +, descontos −) · cfgConj e k para o contratado e o de-para.
// Devolve { linhas: [{ id, nome, adm, turno, prev: {dt}, pres: {dt}, real: {dt}, quem: {dt: [nomes]}, tot }], prev, real, falta, fora }
export function gradePessoas({ k, ym, cfgConj, pessoas, dias, util, turnoDe, presente, codDe, aj = {} }) {
  const dep = (cfgConj && cfgConj.depara) || {};
  const L = FUNCOES.map(f => ({ ...f, ...contratado(cfgConj, k, f.id, ym || (dias[0] || '').slice(0, 7)), prev: {}, pres: {}, presA: {}, presT: {}, real: {}, quem: {}, aus: {}, aj: {}, tot: { prev: 0, real: 0, falta: 0 } }));
  const porId = new Map(L.map(l => [l.id, l]));
  const fora = new Map();
  for (const dt of dias) {
    for (const p of pessoas || []) {
      const pr = presente(p, dt);
      if (!pr && !codDe) continue;
      const t = !!turnoDe(p, dt); const id = linhaDe(p.cargo, t, dep);
      if (!pr) { const v = id && codDe(p, dt); if (v) (porId.get(id).aus[dt] ||= []).push({ nome: p.nome, v }); continue; }
      if (!id) { fora.set(p.cargo || '—', (fora.get(p.cargo || '—') || 0) + 1); continue; }
      const l = porId.get(id); const lado = !l.turno ? 'A' : (!l.adm && !l.fixo) ? 'T' : t ? 'T' : 'A';
      (lado === 'T' ? l.presT : l.presA)[dt] = ((lado === 'T' ? l.presT : l.presA)[dt] || 0) + 1;
      (l.quem[dt] ||= []).push(p.nome);
    }
  }
  const tot = { prev: {}, real: {}, falta: {} };
  for (const l of L) {
    let sp = 0, sr = 0;
    for (const dt of dias) {
      const u = util(dt);
      const pa = u ? l.adm : 0; const pt = l.turno; const pv = r2(pa + pt);
      const a = (aj[`${l.id}|${dt}`] || {}).v; const ajv = Number(a) || 0;
      let rv;
      if (l.fixo) rv = pa + Math.min(pt, l.presT[dt] || 0);
      else rv = Math.min(pa, l.presA[dt] || 0) + Math.min(pt, l.presT[dt] || 0);
      rv = Math.max(0, Math.min(pv, r2(rv + ajv)));
      l.prev[dt] = pv; l.pres[dt] = (l.presA[dt] || 0) + (l.presT[dt] || 0); l.real[dt] = r2(rv); if (ajv) l.aj[dt] = ajv;
      sp += pv; sr += rv;
      tot.prev[dt] = r2((tot.prev[dt] || 0) + pv); tot.real[dt] = r2((tot.real[dt] || 0) + rv);
    }
    l.tot = { prev: r2(sp), real: r2(sr), falta: r2(sr - sp) };
  }
  for (const dt of dias) tot.falta[dt] = r2((tot.real[dt] || 0) - (tot.prev[dt] || 0));
  const soma = o => r2(Object.values(o).reduce((s, v) => s + v, 0));
  return { linhas: L, tot: { ...tot, sPrev: soma(tot.prev), sReal: soma(tot.real), sFalta: soma(tot.falta) }, fora: [...fora.entries()].map(([cargo, n]) => ({ cargo, n })) };
}

// Glosa dos equipamentos: a parada desconta as horas da medição conforme a causa. Escolha gravada em config/medicao.glosa
// ({ CAUSA: 1 desconta | 0 não desconta }); sem escolha, desconta quando a causa é do EQUIPAMENTO (quebra) ou do OPERADOR, e
// quando a parada não tem causa. Causa de outro responsável (processo, cliente, clima...) não desconta.
export const RESP_GLOSA = ['EQUIPAMENTO', 'OPERADOR'];
export function glosaPadrao(causa, resp) { return !causa || RESP_GLOSA.includes(String(resp || '').toUpperCase()); }
export const criarGlosa = (cfgGlosa = {}) => (causa, resp) => (causa && causa in cfgGlosa ? !!Number(cfgGlosa[causa]) : glosaPadrao(causa, resp));

// MODELO ANTIGO (até 10/12/2026), só para mês fechado com ele: uma linha por placa marcada em Configurar contrato.
// Grade de equipamentos do mês. frota: [{ id, tipo }] do conjunto · lanc: [{ eq, data, hoper, jan?, pc?, status }] (eqcalc › mes().linhas;
// jan = horas alocadas, pc = paradas da alocação [{ causa, resp, dur }]) · cfgConj.eq: { id: { cont: 0|1, h } } · sem configuração,
// conta 1 (com HORAS_EQ) todo equipamento que trabalhou no mês. glosa(causa, resp): com ela, faturado = alocado − paradas que
// descontam (as outras paradas são abonadas); sem ela, faturado = horas operadas (alocado − todas as paradas).
// Cada equipamento traz prev, real, uso (faturável no dia), op (operado), gl (horas de glosa) e ab (horas abonadas) por dia.
export function gradeEquipFrota({ cfgConj, frota, lanc, dias, util, statusHE = [], glosa = null }) {
  const ceq = (cfgConj && cfgConj.eq) || null;
  const lista = (frota || []).map(f => { const c = ceq ? ceq[f.id] || { cont: 0 } : { cont: (lanc || []).some(l => l.eq === f.id && dias.includes(l.data)) ? 1 : 0 }; return { id: f.id, tipo: f.tipo || '', cont: Number(c.cont) || 0, h: Number(c.h) || HORAS_EQ, prev: {}, real: {}, uso: {}, op: {}, gl: {}, ab: {}, nl: {}, semCausa: [], causas: {} }; })
    .filter(e => e.cont);
  const porId = new Map(lista.map(e => [e.id, e]));
  for (const l of lanc || []) {
    const e = porId.get(l.eq); if (!e || !dias.includes(l.data) || statusHE.includes(l.status)) continue;
    e.nl[l.data] = (e.nl[l.data] || 0) + 1;
    for (const p of l.pc || []) if (!p.causa && !e.semCausa.includes(l.data)) e.semCausa.push(l.data);
    const op = Number(l.hoper) || 0; let fat = op;
    if (glosa && l.jan != null) {
      const jan = Number(l.jan) || 0; let g = 0, ab = 0;
      for (const p of l.pc || []) {
        const dur = Number(p.dur) || 0; if (!dur) continue;
        const desc = glosa(p.causa || '', p.resp || '');
        if (desc) g += dur; else ab += dur;
        const ck = p.causa || 'SEM CAUSA'; const cc = (e.causas[ck] ||= { h: 0, desc, resp: p.resp || '' }); cc.h = r2(cc.h + dur);
      }
      g = Math.min(jan, g); ab = Math.min(Math.max(0, jan - g), ab);
      fat = Math.max(0, jan - g);
      e.gl[l.data] = r2((e.gl[l.data] || 0) + g); e.ab[l.data] = r2((e.ab[l.data] || 0) + ab);
    }
    e.op[l.data] = r2((e.op[l.data] || 0) + op);
    e.uso[l.data] = r2((e.uso[l.data] || 0) + fat);
  }
  const tot = { prev: {}, real: {} };
  for (const e of lista) {
    let sp = 0, sr = 0;
    for (const dt of dias) {
      const pv = util(dt) ? r2(e.cont * e.h) : 0; const rv = r2(Math.min(pv, e.uso[dt] || 0));
      e.prev[dt] = pv; e.real[dt] = rv; sp += pv; sr += rv;
      tot.prev[dt] = r2((tot.prev[dt] || 0) + pv); tot.real[dt] = r2((tot.real[dt] || 0) + rv);
    }
    const sm = o => r2(Object.values(o).reduce((s, v) => s + v, 0));
    e.tot = { prev: r2(sp), real: r2(sr), falta: r2(sr - sp), op: sm(e.op), gl: sm(e.gl), ab: sm(e.ab) };
  }
  const soma = o => r2(Object.values(o).reduce((s, v) => s + v, 0));
  return { lista, tot: { ...tot, sPrev: soma(tot.prev), sReal: soma(tot.real), falta: Object.fromEntries(dias.map(d => [d, r2((tot.real[d] || 0) - (tot.prev[d] || 0))])) } };
}

// ---- Equipamentos pelo contrato (Eduardo, 10/12/2026) ----
// O previsto de equipamentos sai do contratado ADM dos operadores: cada operador previsto é uma vaga de equipamento do tipo
// dele, com HORAS_EQ por dia útil (como a planilha: "Caminhão Média Pressão 1, 2, 3"). O turno usa as mesmas máquinas.
export const EQ_FUNCOES = [
  { fun: 'minipa', nome: 'Mini Pá Carregadeira' },
  { fun: 'retro', nome: 'Retro' },
  { fun: 'miniesc', nome: 'Mini Retro / Mini Escavadeira' },
  { fun: 'motMP', nome: 'Caminhão Média Pressão' },
  { fun: 'motAP', nome: 'Caminhão Alta Pressão' }
];
// Função do operador pelo tipo do equipamento no cadastro da frota ('' = tipo que não entra na medição).
export function funDoTipo(tipo) {
  const t = semAc(tipo);
  if (!t) return '';
  if (/ALTA/.test(t) && /PRESS|CAMINH|HIDRO/.test(t)) return 'motAP';
  if (/MEDIA PRESS|CAMINH/.test(t)) return 'motMP';
  if (/MINI ?PA|CARREGADEIRA/.test(t)) return 'minipa';
  if (/MINI ?RETRO|ESCAVADEIRA/.test(t)) return 'miniesc';
  if (/RETRO/.test(t)) return 'retro';
  return '';
}
export function nomeVaga(id) {
  const [f, n] = String(id || '').split('#'); const g = EQ_FUNCOES.find(x => x.fun === f);
  return g ? `${g.nome}${n ? ' ' + n : ''}` : String(id || '');
}
// Vagas do contrato no conjunto e no mês: [{ fun, nome, qtd }] (só as funções com operador ADM contratado).
export const vagasDoContrato = (cfgConj, k, ym) => EQ_FUNCOES.map(g => ({ ...g, qtd: Math.round(contratado(cfgConj, k, g.fun, ym).adm) })).filter(g => g.qtd > 0);
const ST_MANUT = 'EM MANUTENÇÃO', ST_FORA = 'FORA DE OPERAÇÃO';

// Grade de equipamentos do mês pelo contrato.
// frota: [{ id, tipo }] do conjunto · lanc: [{ eq, data, hoper, jan?, pc?: [{ causa, resp, dur }], status }] (Operação › Equipamentos)
// glosa(causa, resp) → a parada desconta. Para cada lançamento do dia: horas = alocado (até HORAS_EQ); paradas que descontam
// = glosa, as outras são abonadas; "Em manutenção" sem parada = dia todo de glosa; "Fora de operação" sem parada = abonado.
// No dia, as horas faturáveis de todos os equipamentos do tipo somam até vagas × HORAS_EQ (o reserva cobre a vaga).
// Devolve { lista (uma linha por vaga: prev, real, gl, ab, nl), grupos (por tipo, com o detalhe dos lançamentos), semTipo, tot }.
export function gradeEquip({ k, ym, cfgConj, frota, lanc, dias, util, statusHE = [], glosa = null }) {
  const gl = glosa || criarGlosa({});
  const mes = ym || (dias[0] || '').slice(0, 7);
  const tipoDe = new Map((frota || []).map(f => [f.id, f.tipo || '']));
  const vagas = vagasDoContrato(cfgConj, k, mes);
  const grupos = vagas.map(v => ({ ...v, h: HORAS_EQ, det: {}, causas: {}, semCausa: [], tot: { prev: 0, real: 0, gl: 0, ab: 0 }, vagas: [], semLanc: [] }));
  const porFun = new Map(grupos.map(g => [g.fun, g]));
  const semTipo = new Set();
  for (const l of lanc || []) {
    if (!dias.includes(l.data) || statusHE.includes(l.status) || !tipoDe.has(l.eq)) continue;
    const f = funDoTipo(tipoDe.get(l.eq)); if (!f) { semTipo.add(l.eq); continue; }
    const g = porFun.get(f); if (!g) continue;
    const alo = Math.min(horasEqDia(l.data), Math.max(0, Number(l.jan != null ? l.jan : l.hoper) || 0));
    let G = 0, A = 0; const pc = (l.pc || []).filter(p => Number(p.dur) > 0);
    for (const p of pc) {
      const dur = Number(p.dur); const desc = gl(p.causa || '', p.resp || '');
      if (desc) G += dur; else A += dur;
      const ck = p.causa || 'SEM CAUSA'; const cc = (g.causas[ck] ||= { h: 0, desc, resp: p.resp || '' }); cc.h = r2(cc.h + dur);
      if (!p.causa && !g.semCausa.some(s => s.dt === l.data && s.eq === l.eq)) g.semCausa.push({ dt: l.data, eq: l.eq });
    }
    if (!pc.length && l.status === ST_MANUT) { G = alo; const cc = (g.causas['EM MANUTENÇÃO (sem parada lançada)'] ||= { h: 0, desc: true, resp: 'EQUIPAMENTO', fixo: true }); cc.h = r2(cc.h + alo); }
    if (!pc.length && l.status === ST_FORA) { A = alo; const cc = (g.causas['FORA DE OPERAÇÃO (sem parada lançada)'] ||= { h: 0, desc: false, resp: '', fixo: true }); cc.h = r2(cc.h + alo); }
    G = Math.min(alo, G); A = Math.min(alo - G, A);
    (g.det[l.data] ||= []).push({ eq: l.eq, tipo: tipoDe.get(l.eq) || '', area: l.area || '', status: l.status || '', alo: r2(alo), gl: r2(G), ab: r2(A), fat: r2(alo - G) });
  }
  const lista = [];
  const tot = { prev: {}, real: {}, gl: {} };
  for (const g of grupos) {
    const vs = Array.from({ length: g.qtd }, (_, i) => ({ id: `${g.fun}#${i + 1}`, fun: g.fun, tipo: g.nome, nome: `${g.nome} ${i + 1}`, cont: 1, h: g.h, prev: {}, real: {}, gl: {}, ab: {}, nl: {}, semCausa: [], causas: {}, tot: { prev: 0, real: 0, falta: 0, gl: 0, ab: 0, op: 0 } }));
    for (const dt of dias) {
      const ls = g.det[dt] || []; const u = util(dt);
      let R = ls.reduce((s, x) => s + x.fat, 0), Gt = ls.reduce((s, x) => s + x.gl, 0), At = ls.reduce((s, x) => s + x.ab, 0);
      vs.forEach((v, i) => {
        const pv = u ? horasEqDia(dt) : 0; const rv = r2(Math.min(pv, R)); R = r2(R - rv);
        const gv = r2(Math.min(pv - rv, Gt)); Gt = r2(Gt - gv); const av = r2(Math.min(pv - rv - gv, At)); At = r2(At - av);
        v.prev[dt] = pv; v.real[dt] = rv; if (gv) v.gl[dt] = gv; if (av) v.ab[dt] = av; if (ls.length > i) v.nl[dt] = 1;
        tot.prev[dt] = r2((tot.prev[dt] || 0) + pv); tot.real[dt] = r2((tot.real[dt] || 0) + rv); tot.gl[dt] = r2((tot.gl[dt] || 0) + gv);
      });
    }
    const sm = o => r2(Object.values(o).reduce((s, v) => s + v, 0));
    for (const v of vs) { v.tot = { prev: sm(v.prev), real: sm(v.real), falta: r2(sm(v.real) - sm(v.prev)), gl: sm(v.gl), ab: sm(v.ab), op: sm(v.real) }; lista.push(v); }
    if (vs.length) { vs[0].causas = g.causas; vs[0].semCausa = g.semCausa.map(s => s.dt); }
    g.vagas = vs.map(v => v.id);
    g.tot = { prev: r2(vs.reduce((s, v) => s + v.tot.prev, 0)), real: r2(vs.reduce((s, v) => s + v.tot.real, 0)), gl: r2(vs.reduce((s, v) => s + v.tot.gl, 0)), ab: r2(vs.reduce((s, v) => s + v.tot.ab, 0)) };
    g.semLanc = dias.filter(dt => util(dt) && (g.det[dt] || []).length < g.qtd).map(dt => ({ dt, falta: g.qtd - (g.det[dt] || []).length }));
  }
  const soma = o => r2(Object.values(o).reduce((s, v) => s + v, 0));
  return { modelo: 'contrato', lista, grupos, semTipo: [...semTipo].sort(),
    tot: { ...tot, sPrev: soma(tot.prev), sReal: soma(tot.real), sGl: soma(tot.gl), falta: Object.fromEntries(dias.map(d => [d, r2((tot.real[d] || 0) - (tot.prev[d] || 0))])) } };
}

// Horas extras do mês por linha do contrato: diurnas e noturnas, em horas, do ponto (pontoMed: minutos total e noturna).
// pessoas: [{ mat, cargo }] · med: { dt: Map(mat → { he, heN }) } · turnoDe(p, dt).
// HE em outro conjunto (17/12/2026): destino(p, dt) diz o conjunto onde a hora extra foi feita (RH › Banco de horas
// extras, campo "onde foi feita"); com k, só conta a hora extra feita em k. transf = as que vieram de outro conjunto ou
// foram para outro: [{ nome, mat, dt, h, de, para }] (de/para = conjunto), para mostrar a origem e o destino do custo.
// pedido(p, dt) (30/12/2026, Eduardo): na medição só entra a hora extra feita A PEDIDO DA ARCELORMITTAL ('ARCELOR', o
// "a pedido de" da Escala do dia, Frequência, Chamada ou RH). A pedido da Dikma não é faturada; sem "a pedido de" fica
// fora até alguém classificar. Os dois vão para fora: [{ nome, mat, dt, h, ped: 'DIKMA' | '' }]. As horas são as do ponto.
// Sem pedido (mês fechado antes da regra), tudo do ponto conta, como antes.
export function gradeHE({ cfgConj, pessoas, med, dias, turnoDe, destino = null, k = null, origem = null, pedido = null }) {
  const dep = (cfgConj && cfgConj.depara) || {};
  const D = {}, N = {}, QD = {}, QN = {}; const z = () => Object.fromEntries(FUNCOES.map(f => [f.id, {}]));
  Object.assign(D, z()); Object.assign(N, z()); Object.assign(QD, z()); Object.assign(QN, z());
  // Quem fez a hora extra no dia (nome e horas), por função: aparece ao tocar no número da grade.
  const poe = (Q, id, dt, p, mat, min) => { (Q[id][dt] ||= []).push({ nome: p.nome || '', mat: String(mat), h: r2(min / 60) }); };
  const porMat = new Map((pessoas || []).filter(p => p.mat).map(p => [String(p.mat), p]));
  const transf = [], fora = [];
  for (const dt of dias) {
    const m = med && med[dt]; if (!m) continue;
    for (const [mat, x] of m) {
      const p = porMat.get(String(mat)); if (!p || !x.he) continue;
      const ped = pedido ? pedido(p, dt) || '' : 'ARCELOR';
      if (ped !== 'ARCELOR') { if (!destino || !k || (destino(p, dt) || k) === k) fora.push({ nome: p.nome || '', mat: String(mat), dt, h: r2(x.he / 60), ped }); continue; }
      if (destino && k) {
        const para = destino(p, dt) || k, de = (origem && origem(p)) || k;
        if (para !== de) transf.push({ nome: p.nome || '', mat: String(mat), dt, h: r2(x.he / 60), de, para });
        if (para !== k) continue;
      }
      const id = linhaDe(p.cargo, !!turnoDe(p, dt), dep); if (!id) continue;
      const n = Math.min(x.he, x.heN || 0); const d = x.he - n;
      if (d) { D[id][dt] = r2((D[id][dt] || 0) + d / 60); poe(QD, id, dt, p, mat, d); }
      if (n) { N[id][dt] = r2((N[id][dt] || 0) + n / 60); poe(QN, id, dt, p, mat, n); }
    }
  }
  const linhas = (g, q) => FUNCOES.map(f => ({ id: f.id, nome: f.nome, v: g[f.id], quem: q[f.id], tot: r2(Object.values(g[f.id]).reduce((s, v) => s + v, 0)) }));
  const tot = g => Object.fromEntries(dias.map(dt => [dt, r2(FUNCOES.reduce((s, f) => s + (g[f.id][dt] || 0), 0))]));
  const dl = linhas(D, QD), nl = linhas(N, QN), dt0 = tot(D), nt0 = tot(N);
  const soma = o => r2(Object.values(o).reduce((s, v) => s + v, 0));
  return { diurnas: { linhas: dl, tot: dt0, s: soma(dt0) }, noturnas: { linhas: nl, tot: nt0, s: soma(nt0) }, transf, fora };
}
// Horas extras dos equipamentos por tipo (Mini Pá, Retro, Caminhão...): lançamentos em hora extra (diurna ou noturna).
// soArcelor (30/12/2026): só a hora extra do equipamento a pedido da ArcelorMittal (heOrigem 'ARCELOR'); o resto vai para fora.
export function gradeHEEquip({ frota, lanc, dias, statusDiurna = 'HORA EXTRA', statusNoturna = 'HE NOTURNA', soArcelor = false }) {
  const tipo = new Map((frota || []).map(f => [f.id, f.tipo || f.id]));
  const D = {}, N = {}; const fora = [];
  for (const l of lanc || []) {
    if (!dias.includes(l.data)) continue; const t = tipo.get(l.eq) || l.eq || '—'; const h = Number(l.he) || Number(l.hoper) || 0; if (!h) continue;
    if (soArcelor && (l.status === statusNoturna || l.status === statusDiurna) && l.heOrigem !== 'ARCELOR') { fora.push({ eq: l.eq, tipo: t, dt: l.data, h: r2(h), ped: l.heOrigem || '' }); continue; }
    if (l.status === statusNoturna) { (N[t] ||= {})[l.data] = r2(((N[t] || {})[l.data] || 0) + h); } else if (l.status === statusDiurna) { (D[t] ||= {})[l.data] = r2(((D[t] || {})[l.data] || 0) + h); }
  }
  const lin = g => Object.keys(g).sort().map(t => ({ nome: t, v: g[t], tot: r2(Object.values(g[t]).reduce((s, v) => s + v, 0)) }));
  return { diurnas: lin(D), noturnas: lin(N), fora };
}
// ICCP / ICCC do mês em %: realizado ÷ previsto (pessoas). null sem previsto.
export const indiceMes = g => (g && g.tot && g.tot.sPrev ? Math.round(g.tot.sReal / g.tot.sPrev * 1000) / 10 : null);
// FTE do mês por linha: realizado ÷ dias de trabalho (19 no ADM, 16 no turno, como a planilha) — mostrado ao lado do contratado.
export const fteLinha = l => r2((l.tot ? l.tot.real : 0) / (l.turno ? 16 : 19));
// Quebra por área (centro de custo = área, resposta do Eduardo no plano de 17/12/2026): pessoa-dia presente pela área da
// ficha, horas extras do ponto pela área onde foram feitas (RH › Banco de horas extras › "onde foi feita") e horas
// operadas dos equipamentos pela área do lançamento do dia. Só entram as áreas do conjunto k (conjDe(area) === k).
export function porArea({ k, pessoas, dias, presente, med, areaHE, lanc, conjDe, areaDe = null, contaHE = null, contaEqHE = null }) {
  const A = new Map();
  const g = a => { const n = a || '—'; if (!A.has(n)) A.set(n, { area: n, pd: 0, he: 0, eqh: 0, eqhe: 0 }); return A.get(n); };
  const doK = a => !conjDe || !a || conjDe(a) === k;
  const porMat = new Map((pessoas || []).filter(p => p.mat).map(p => [String(p.mat), p]));
  for (const p of pessoas || []) {
    if (p.k0 && p.k0 !== k) continue; const a0 = (p.c && p.c.area) || p.area || '';
    for (const dt of dias) if (presente(p, dt)) g((areaDe && areaDe(p, dt)) || a0).pd++;
  }
  for (const dt of dias) {
    const m = med && med[dt]; if (!m) continue;
    for (const [mat, x] of m) {
      const p = porMat.get(String(mat)); if (!p || !x.he || (contaHE && !contaHE(p, dt))) continue;
      const a = (areaHE && areaHE(p, dt)) || (p.c && p.c.area) || '';
      if (!doK(a)) continue; if (p.k0 && p.k0 !== k && !(areaHE && areaHE(p, dt))) continue;
      g(a).he += x.he / 60;
    }
  }
  for (const l of lanc || []) {
    if (!dias.includes(l.data) || !doK(l.area)) continue;
    const x = g(l.area || ''); x.eqh += Number(l.hoper) || 0; x.eqhe += contaEqHE && !contaEqHE(l) ? 0 : Number(l.he) || 0;
  }
  return [...A.values()].map(x => ({ ...x, he: r2(x.he), eqh: r2(x.eqh), eqhe: r2(x.eqhe) }))
    .filter(x => x.pd || x.he || x.eqh || x.eqhe).sort((a, b) => a.area.localeCompare(b.area));
}
