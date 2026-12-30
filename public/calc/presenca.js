// Contas da presença (sem tela): escala, situação de cada pessoa no dia, coberturas (substitutos) e hora extra.
// A regra do dia fica em situacao.js (a mesma de todos os módulos); aqui ficam as ligações com os dados e a memória.
import { SETS, SITS, AUSENTE, add, today } from '../contas/cal.js';
import { situacaoDoDia, contagemDia, criarTurmaFicha, feriadosOperacao, AUS_COBRIVEL, ehDeclaracao } from '../contas/situacao.js';
import { efetivoRota, coberturasDoDia, subDeOutroConjunto } from '../contas/hoje.js';
import { indiceFerias, indiceDesligados, areasDoCadastro } from '../contas/acessos.js';
import { criarEscala, normRegime, letra, fatorRota, comoEra, escalaDaFicha } from '../contas/escala.js';
import { aprovadasDoDia, movsDoDia, pessoasDaRota, pessoasDaArea } from '../contas/mover-rota.js';
import { movsDoMesEscala, mesMais, rotasAntesDoPeriodo } from '../contas/escala-mes.js';
import { DB, title } from '../nucleo/base.js';
import { ME, PL, COLABS, SK, DATAV, podeItem, setsDe, perfil } from '../nucleo/estado.js';


/* ---------------- ESCALA DE TURNO ---------------- */
// Fonte única (config/escalas, com as turmas da Operação como reserva). Sem lançamento no dia, a situação vem da escala:
// administrativo folga no fim de semana e feriado (de Escalas e turnos e os "sem operação" da Operação);
// turno folga nos dias de folga da letra da turma. A conta do dia fica em situacao.js (a mesma de todos os módulos).
let ESC = null, ESCc = undefined, ESCe = undefined;
export function escala() { const c = DB.cache.escalas || null; const e = (DB.cache.e && DB.cache.e.config) || null; if (!ESC || ESCc !== c || ESCe !== e) { ESC = criarEscala(c || {}, e && e.turmas, feriadosOperacao(e)); ESCc = c; ESCe = e; } return ESC; }
let TURk = '', TUR = () => '';
// Turma pela ficha do Efetivo ou pelo cadastro da Operação (mesmo nome), quando a pessoa não tem letra nas Atividades.
export function turmaFicha(nome) {
  const g = (DB.cache.g && DB.cache.g.colabs) || []; const ops = (DB.cache.e && DB.cache.e.cad && DB.cache.e.cad.operadores) || [];
  const k = `${g.length}|${ops.length}|${DB.cache.gVersao || 0}|${DB.cache.eVersao || 0}`;
  if (TURk !== k) { TUR = criarTurmaFicha(g, ops); TURk = k; }
  return TUR(nome);
}
// Data de demissão da ficha (Efetivo): vale como DS automático a partir dela. Vem das fichas quando a pessoa as lê
// (Efetivo ou Frequência) e, para os demais, do resumo adm/desligados que a rotina diária grava.
let DEMi = null, DEMk = null;
export function desligadoDe(p) {
  const g = (DB.cache.g && DB.cache.g.colabs) || [], rh = (DB.cache.adm && DB.cache.adm.rh) || [], res = DB.cache.desligados || [];
  if (!DEMi || DEMk[0] !== g || DEMk[1] !== rh || DEMk[2] !== res) { DEMi = indiceDesligados([...res, ...rh, ...g]); DEMk = [g, rh, res]; }
  return DEMi(p);
}
// Ficha (RH › Colaboradores) da pessoa: pela matrícula; sem ela, pelo nome igual (sem acento). A ficha ativa vale
// mais; a de quem já foi desligado continua valendo (matrícula, função, escala), para os dias antes da demissão
// seguirem aparecendo na Folha de ponto, na Conferência e na Medição (depois dela a situação é DS).
let FIi = null, FIk = [];
const nomeK = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
export function fichaDe(c) {
  const g = (DB.cache.g && DB.cache.g.colabs) || [], rh = (DB.cache.adm && DB.cache.adm.rh) || [];
  if (!FIi || FIk[0] !== g || FIk[1] !== rh) {
    const m = new Map(), n = new Map(), dm = new Map(), dn = new Map(); const hoje = today();
    for (const f of [...g, ...rh]) {
      if (!f || !f.nome) continue;
      const [M, N] = f.dem && f.dem <= hoje ? [dm, dn] : [m, n];
      if (f.mat && !M.has(String(f.mat))) M.set(String(f.mat), f); if (!N.has(nomeK(f.nome))) N.set(nomeK(f.nome), f);
    }
    FIi = { m, n, dm, dn }; FIk = [g, rh];
  }
  if (!c) return null;
  const k = nomeK(c.nome);
  const M = c.mat ? String(c.mat) : '';
  return (M && (FIi.m.get(M) || FIi.dm.get(M))) || FIi.n.get(k) || FIi.dn.get(k) || null;
}
// Escala pela ficha no dia ({ regime, turma } ou null): a ficha manda na letra e na escala (escala.js › escalaDaFicha).
export const escalaFicha = (c, dt) => escalaDaFicha(fichaDe(c), dt || today(), escala().regimes);
// Com a data, valem o regime e a turma daquele dia (a troca de escala só vale a partir da data dela).
export const turmaDe = (c, dt) => { const pf = escalaFicha(c, dt); if (pf) return pf.turma; const x = dt ? comoEra(c, dt) : c; return letra(x.turma) || turmaFicha(x.nome); };
export const regimeDe = (c, dt) => { const pf = escalaFicha(c, dt); if (pf) return normRegime(pf.regime, escala().regimes); return normRegime((dt ? comoEra(c, dt) : c).regime, escala().regimes); };
export const regimeNome = (c, dt) => { const r = escala().regimes[regimeDe(c, dt)]; return r ? r.nome : title((dt ? comoEra(c, dt) : c).regime || ''); };
// { v: código, auto: veio da escala, motivo, semTurma }
// Férias marcadas em Frequência e férias entram sozinhas como FE (o lançamento do dia ainda vale mais).
let FERI = null, FERIv = null;
// A lista completa (Frequência e férias) vale mais quando está carregada; senão, o resumo adm/feriasAtivas.
const feriasDe = (c, dt) => { const l = (DB.cache.adm && DB.cache.adm.fLoaded && DB.cache.adm.ferias) || DB.cache.feriasAtivas || []; if (FERIv !== l) { FERI = indiceFerias(l); FERIv = l; } return FERI({ mat: c.mat, nome: c.nome }, dt); };
// Escala prevista da pessoa no dia (letra da turma × regime), guardada até os dados mudarem.
let PVM = new Map(), PVv = -1, PVe = null;
function previstoDe(c, dt) {
  const e = escala(); if (PVv !== DATAV || PVe !== e) { PVM = new Map(); PVv = DATAV; PVe = e; }
  const rg = regimeDe(c, dt), t = turmaDe(c, dt); const ch = rg + '|' + t + '|' + dt;
  if (PVM.has(ch)) return PVM.get(ch);
  const p = e.previsto(rg, t, dt); PVM.set(ch, p); return p;
}
// sitDia é chamado milhares de vezes por desenho (Painel, balanço, escala): guarda o resultado até os dados mudarem.
let SDM = new Map(), SDv = -1;
const chaveSD = (c, dt) => { const f = fichaDe(c); return c.id + '|' + dt + '|' + (c.regime || '') + '|' + (c.turma || '') + '|' + (c.nome || '') + '|' + ((c.escHist || []).length) + '|' + ((f && f.turma) || '') + '|' + ((f && f.escHist && f.escHist.length) || 0) + '|' + ((f && f.adm) || ''); };
export function sitDia(c, dt) {
  if (SDv !== DATAV) { SDM = new Map(); SDv = DATAV; }
  const ch = chaveSD(c, dt);
  let r = SDM.get(ch); if (r) return r;
  r = Object.freeze(sitDiaCalc(c, dt)); SDM.set(ch, r); return r;
}
// Situação do dia de quem é do conjunto k, qualquer que seja o conjunto aberto: a Medição mostra Pátio e Bateria
// e não troca o conjunto ativo (sitDia lê o lançado do conjunto ativo, que pode ser outro).
let SKM = new Map(), SKv = -1;
export function sitDiaK(k, c, dt) {
  if (!k || k === SK) return sitDia(c, dt);
  if (SKv !== DATAV) { SKM = new Map(); SKv = DATAV; }
  const ch = k + '|' + chaveSD(c, dt);
  let r = SKM.get(ch); if (r) return r;
  r = Object.freeze(comDecl(sitTela(situacaoDoDia(c, dt, fontesSit(key => sitDoSet(k, key)))), c, dt, k)); SKM.set(ch, r); return r;
}
// Data de admissão da ficha: antes dela a pessoa não tem escala nem ponto (fica fora do quadro).
export const admitidoDe = c => { const f = fichaDe(c); const a = f && f.adm ? String(f.adm) : ''; return /^\d{4}-\d{2}-\d{2}$/.test(a) ? a : ''; };
// Fontes da conta do dia (situacao.js): o lançado (get), admissão e demissão da ficha, férias, escala e turma pela ficha.
// turnoDesde: quem é de turno segue a escala da turma nos dias futuros (F/P gravados adiantado não valem).
export const fontesSit = get => ({ lancado: (c, dt) => get(c.id + '|' + dt), desligadoEm: desligadoDe, admitidoEm: admitidoDe, ferias: feriasDe, escala: escala(), turmaFicha, escalaFicha, turnoDesde: today() });
// Formato usado pelas telas: auto = folga pela escala (vira hora extra se trabalhar); férias e desligamento da ficha
// não são "auto" (são ausências), mas vêm marcados (ferias, desligado) para a tela dizer de onde vieram.
export const sitTela = s => (s.por === 'escala' ? { v: 'F', auto: true, motivo: s.motivo, por: s.por, periodo: '' }
  : s.por === 'ferias' ? { v: 'FE', auto: false, ferias: true, por: s.por, periodo: '' }
    : s.por === 'desligado' ? { v: 'DS', auto: false, desligado: true, por: s.por, periodo: '' }
      : s.por === 'admissao' ? { v: 'DS', auto: false, naoAdmitido: true, por: s.por, periodo: '' }
      : s.por === 'padrao' ? { v: 'P', auto: false, semTurma: s.semTurma, por: s.por, periodo: s.periodo }
        : { v: s.v, auto: false, por: s.por, periodo: s.periodo });
function sitDiaCalc(c, dt) { return comDecl(sitTela(situacaoDoDia(c, dt, fontesSit(DB.sit))), c, dt); }
// AT lançado com documento de declaração: decl = true (as telas mostram DC · Declaração; as contas seguem como AT)
function comDecl(r, c, dt, k) { if (r.v !== 'AT' || r.auto || !DB.sitInfo) return r; const j = k && k !== SK ? DB.sitInfo(c.id + '|' + dt, k).jus : DB.sitInfo(c.id + '|' + dt).jus; return ehDeclaracao(j) ? { ...r, decl: true } : r; }
export const desligadoNoDia = (c, dt) => sitDia(c, dt).v === 'DS';
// Contagem do dia (quadro, folga, férias, escalados, ausentes, presentes): a mesma no topo, no rodapé e nos grupos.
export const contarDia = (cs, dt) => contagemDia(cs, dt, { sitDe: sitDia });
// Turno do dia pela letra: 'D' diurno, 'N' noturno, '' administrativo / folga / sem turma (a noite conta no dia em que começa)
export const periodoDe = (c, dt) => { const p = previstoDe(c, dt); return p && p.trab && p.periodo ? p.periodo : ''; };
export const marcaPer = per => (per ? `<i class="peri ${per}" aria-hidden="true">${per}</i>` : '');
export const folgaEscala = (c, dt) => { const p = previstoDe(c, dt); return !!(p && !p.trab); };
// mesma regra para outros conjuntos (Meu dia): get(chave) devolve o lançado; presente sem nada lançado = undefined
export const sitDiaDe = get => (c, dt) => { const s = situacaoDoDia(c, dt, fontesSit(get)); return s.por === 'padrao' ? undefined : s.v; };
const indisponivel = (c, dt) => { const v = sitDia(c, dt).v; return v !== 'DS' && AUSENTE.has(v); };
let ERM = new Map(), ERv = -1;
export function escalaRota(r, ini) {
  if (ERv !== DATAV) { ERM = new Map(); ERv = DATAV; }
  const ch = r.area + '|' + r.rota + '|' + ini + '|' + r.carga + '|' + r.ef + '|' + COLABS.length;
  if (!ERM.has(ch)) ERM.set(ch, escalaRotaCalc(r, ini));
  return ERM.get(ch);
}
function escalaRotaCalc(r, ini) {
  const cs = COLABS.filter(c => c.area === r.area && c.rota === r.rota);
  const doc = DB.cache.semanas[r.area + '|' + ini];
  const fator = fatorRota(cs, escala().regimes); // rota de turno: só parte do quadro trabalha por dia
  const todos = idsColabs();
  // atividades programadas da rota em cada dia da semana (uma passada só)
  const progK = [0, 0, 0, 0, 0, 0, 0];
  if (doc) doc.ids.forEach((id, i) => { const p = PL.get(id); if (!p || p.rota !== r.rota) return; const d = doc.d[i]; for (let k = 0; k < 7; k++) if (d[k] !== '_') progK[k]++; });
  const out = [];
  for (let k = 0; k < 7; k++) {
    const dt = add(ini, k);
    // quem está na rota no dia: o cadastro com as movimentações aprovadas (Mover de rota, Escala do dia)
    const csd = colabsDaRotaNoDia(r.area, r.rota, dt, cs);
    // disponíveis × necessários com as coberturas: a mesma conta do Meu dia e do aviso das 17h (hoje.js)
    const e = efetivoRota(r, { cs: csd, prog: progK[k], sitDe: c => sitDia(c, dt), cob: cobDoDia(dt), subOk: x => todos.has(x) || subDeOutroConjunto(x), fator });
    const per = { D: 0, N: 0 };
    for (const c of csd) { if (!indisponivel(c, dt) && !desligadoNoDia(c, dt)) { const p = periodoDe(c, dt); if (p) per[p]++; } } // quem está disponível de dia e de noite (turno pela letra)
    out.push({ disp: e.disp, nec: e.nec, prog: e.prog, aloc: e.aloc, mov: e.mov, dispD: per.D, dispN: per.N });
  }
  return { cs, days: out };
}
/* ---------------- MOVER DE ROTA NO DIA ---------------- */
// Movimentações do dia (contas/mover-rota.js), do conjunto aberto. Só as aprovadas mudam a rota da pessoa no dia.
let MVM = new Map(), MVv = -1;
const movCache = () => { if (MVv !== DATAV) { MVM = new Map(); MVv = DATAV; } return MVM; };
// Movimentações do mês: as do dia (Escala do dia) por cima das que vêm da Escala do mês aprovada (entre áreas, por período).
function movMesTudo(m) {
  const c = movCache(); const ch = 'm|' + m + '|' + SK; if (c.has(ch)) return c.get(ch);
  const ids = [m, mesMais(m, -1), mesMais(m, -2)].map(x => SK + '_' + x);
  if (DB.escMesWatch && ME) ids.forEach(id => DB.escMesWatch(SK, id.slice(SK.length + 1)));
  const docs = ids.map(id => ((DB.cache.escmes || {})[id] || {}).d).filter(Boolean);
  const r = { ...movsDoMesEscala(docs, m), ...DB.movMes(m) }; c.set(ch, r); return r;
}
export function movAprovDia(dt) { const m = movCache(); const ch = 'a|' + dt; if (!m.has(ch)) m.set(ch, aprovadasDoDia(movMesTudo(dt.slice(0, 7)), dt)); return m.get(ch); }
export const movDoDia = dt => movsDoDia(movMesTudo(dt.slice(0, 7)), dt);
export const movDe = (id, dt) => movMesTudo(dt.slice(0, 7))[id + '|' + dt] || null;
// Cadastro como era no dia (30/12/2026): antes do início de uma Escala do mês aprovada, quem já teve a rota trocada pelo
// RH aparece na rota de antes (contas/escala-mes.js › rotasAntesDoPeriodo). Sem troca, devolve o próprio COLABS.
// Lê as escalas do mês do dia até o mês atual (no máximo 4 meses à frente).
export function colabsNoDia(dt) {
  const c = movCache(); const ch = 'h|' + dt + '|' + SK; if (c.has(ch)) return c.get(ch);
  const hoje = today().slice(0, 7); const ms = []; for (let m = dt.slice(0, 7), i = 0; m <= hoje && i < 5; m = mesMais(m, 1), i++) ms.push(m);
  if (DB.escMesWatch && ME) ms.forEach(m => DB.escMesWatch(SK, m));
  const docs = ms.map(m => ((DB.cache.escmes || {})[SK + '_' + m] || {}).d).filter(Boolean);
  const mud = dt < today() ? rotasAntesDoPeriodo(docs, dt, COLABS) : new Map();
  const r = mud.size ? COLABS.map(x => (mud.has(x.id) ? { ...x, rota: mud.get(x.id) } : x)) : COLABS; c.set(ch, r); return r;
}
// Pessoas na rota no dia (sem movimentação aprovada no dia, as do cadastro como era no dia).
export function colabsDaRotaNoDia(area, rota, dt, base) {
  const L = colabsNoDia(dt);
  const ap = movAprovDia(dt); if (!ap.size) return L === COLABS && base ? base : L.filter(c => c.area === area && c.rota === rota);
  return pessoasDaRota(L, area, rota, ap);
}
// Pessoas da área no dia ('TODAS' = todas): quem foi para outra área sai, quem veio entra.
export const colabsDaNoDia = (area, dt) => { const L = colabsNoDia(dt); const ap = movAprovDia(dt); return ap.size ? pessoasDaArea(L, area, ap) : L.filter(c => area === 'TODAS' || c.area === area); };
let IDC = null, IDCv = null;
const idsColabs = () => { if (IDCv !== COLABS) { IDC = new Set(COLABS.map(c => c.id)); IDCv = COLABS; } return IDC; };
/* ---------------- NOMES DAS SITUAÇÕES ---------------- */
export const SIT_NOME = Object.fromEntries(SITS);
// PARCIAL (situacao.js): presente, mas chegou depois ou saiu antes; conta como presente e pede justificativa.
export const SIT_TOM = { F: 'neu', FE: 'ext', AT: 'warn', AF: 'warn', TR: 'neu', FT: 'bad', ASO: 'bad', ATR: 'warn', SA: 'warn' };
export const colabsDa = area => COLABS.filter(c => area === 'TODAS' || c.area === area);
// Seletor rápido da situação: abre colado no dia tocado, um toque aplica. "Repetir" leva até o fim da semana.
// ---- Substituição (quem cobre uma ausência) e origem da hora extra ----
export const HE_ORIG = { DIKMA: 'Dikma', ARCELOR: 'ArcelorMittal' };
export const HE_SIG = { DIKMA: 'D', ARCELOR: 'A' };
// AUS_COBRIVEL (situacao.js): ausências que pedem substituto
// coberturas de um dia: [{ aus: id de quem faltou, sub: id de quem cobre }]
let CDM = new Map(), CDv = -1;
export function cobDoDia(dt) { if (CDv !== DATAV) { CDM = new Map(); CDv = DATAV; } let r = CDM.get(dt); if (!r) { r = cobDoDiaCalc(dt); CDM.set(dt, r); } return r; }
function cobDoDiaCalc(dt) { return coberturasDoDia(DB.sitExtraMes(dt.slice(0, 7)).cob, dt); }
export const cobertoPor = (id, dt) => DB.sitInfo(id + '|' + dt).cob;
export const cobrindo = (id, dt) => { const x = cobDoDia(dt).find(y => y.sub === id); return x ? x.aus : ''; };
// Substituto pode ser de outro conjunto (ex.: falta na Bateria coberta por alguém do Pátio): guardado como "conjunto:id".
export const refSub = v => { const s = String(v || ''); const i = s.indexOf(':'); const k = i > 0 && SETS[s.slice(0, i)] ? s.slice(0, i) : SK; const id = i > 0 && SETS[s.slice(0, i)] ? s.slice(i + 1) : s;
  const c = k === SK ? COLABS.find(x => x.id === id) : Object.values((DB.dados(k) || {}).colabs || {}).flat().find(x => x.id === id); return { k, id, c: c || null, outro: k !== SK }; };
// Lançamento feito fora do Efetivo diário (Frequência, check-in): a mesma limpeza do Efetivo.
// Sai da ausência → tira o substituto (e a HE dele, se só existia pela cobertura); deixa de ser HE → tira a origem e o horário.
export function limparPresenca(conj, id, dt, cod) {
  const key = id + '|' + dt; const inf = DB.sitInfo(key, conj);
  if (cod !== 'HE' && (inf.he || inf.hed)) { DB.setSitExtra('he', key, null, conj); DB.setSitExtra('hed', key, null, conj); }
  if (AUS_COBRIVEL.has(cod) || !inf.cob) return;
  DB.setSitExtra('cob', key, null, conj);
  const v = String(inf.cob); const i = v.indexOf(':'); const sk = i > 0 && SETS[v.slice(0, i)] ? v.slice(0, i) : conj; const sid = i > 0 && SETS[v.slice(0, i)] ? v.slice(i + 1) : v;
  const sc = Object.values((DB.dados(sk) || {}).colabs || {}).flat().find(x => x.id === sid); if (!sc) return;
  const skey = sid + '|' + dt; const scod = (((DB.dados(sk) || {}).sitByMonth || {})[dt.slice(0, 7)] || {})[skey];
  const prev = escala().previsto(regimeDe(sc, dt), turmaDe(sc, dt), dt);
  if (scod === 'HE' && prev && !prev.trab) { DB.setSit(skey, null, sk); DB.setSitExtra('he', skey, null, sk); DB.setSitExtra('hed', skey, null, sk); }
}
// Situação de quem está em outro conjunto: o lançado lá, as férias e a folga pela escala.
function sitOutro(k, c, dt) {
  const st = DB.dados(k) || {}; const m = ((st.sitByMonth || {})[dt.slice(0, 7)] || {})[c.id + '|' + dt]; if (m) return { v: m, auto: false };
  if (feriasDe(c, dt)) return { v: 'FE', auto: false, ferias: true };
  const p = escala().previsto(regimeDe(c, dt), turmaDe(c, dt), dt); if (p && !p.trab) return { v: 'F', auto: true, motivo: p.motivo };
  return { v: 'P', auto: false };
}
export const sitDoSub = (r, dt) => (r.outro ? sitOutro(r.k, r.c, dt) : sitDia(r.c, dt));
// De folga no dia (pela escala ou lançada): cobrir vira hora extra.
export const folgaNoDia = x => x.auto || x.v === 'F';
export const nomeDe = id => { const r = refSub(id); return r.c ? title(r.c.nome) + (r.outro ? ` (${SETS[r.k].curto})` : '') : '—'; };
export const curto = n => { const p = String(n || '').split(' '); return p.length > 1 ? p[0] + ' ' + p[p.length - 1] : p[0]; };
// Tira a cobertura e desfaz a hora extra que ela tinha criado (quando o substituto estava de folga pela escala).
export function removerCobertura(ausId, dt) {
  const sid = cobertoPor(ausId, dt); if (!sid) return;
  DB.setSitExtra('cob', ausId + '|' + dt, null);
  const r = refSub(sid); if (!r.c) return; const key = r.id + '|' + dt;
  const cod = r.outro ? (((DB.dados(r.k) || {}).sitByMonth || {})[dt.slice(0, 7)] || {})[key] : DB.sit(key);
  const prev = escala().previsto(regimeDe(r.c, dt), turmaDe(r.c, dt), dt);
  if (cod === 'HE' && prev && !prev.trab) { DB.setSit(key, null, r.k); DB.setSitExtra('he', key, null, r.k); DB.setSitExtra('hed', key, null, r.k); }
}
// Áreas de um conjunto (Pátio ou Bateria) em que a pessoa lança a presença — sem depender do módulo aberto.
export const areasSitDe = k => { const p = perfil('operacao'); if (!ME || !setsDe(ME, 'operacao').includes(k) || !podeItem('i_efetivo', 'operacao') || !['admin', 'gestor', 'coordenador', 'supervisor', 'lider'].includes(p)) return []; if (p === 'admin' || ['gestor', 'coordenador'].includes(p)) return SETS[k].areas; return areasDoCadastro(ME, p === 'supervisor').filter(a => SETS[k].areas.includes(a)); };
export const colabsDoSet = k => Object.values((DB.dados(k) || {}).colabs || {}).flat();
export const sitDoSet = (k, key) => { const m = key.split('|')[1].slice(0, 7); return (((DB.dados(k) || {}).sitByMonth || {})[m] || {})[key]; };

// Faltas e atestados que se repetem (28/12/2026): conta FT e AT lançados nos últimos N dias, só nos meses que a tela
// já carregou (não lê nada a mais do banco). Liga a ficha (matrícula) à pessoa das Atividades pela matrícula.
export const AUS_REPETE = { dias: 60, min: 3, cods: ['FT', 'AT'] };
let AUSi = null, AUSk = null;
export function ausenciasRecentes(mat) {
  const m = mat ? String(mat) : ''; if (!m) return 0;
  const hoje = today();
  if (AUSk !== COLABS || !AUSi || AUSi.dia !== hoje) { AUSi = { dia: hoje, por: new Map(COLABS.filter(c => c.mat).map(c => [String(c.mat), c])) }; AUSk = COLABS; }
  const c = AUSi.por.get(m); let n = 0;
  if (c) for (let i = 0; i < AUS_REPETE.dias; i++) { const dt = add(hoje, -i); if (AUS_REPETE.cods.includes(DB.sit(c.id + '|' + dt))) n++; }
  return n;
}
export const ausRepete = mat => ausenciasRecentes(mat) >= AUS_REPETE.min;
