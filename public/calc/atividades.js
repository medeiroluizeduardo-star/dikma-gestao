// Contas das atividades (sem tela): semanas do período, totais, atrasadas, apontamentos e aprovação.
import { DAYS, add, ddmm } from '../contas/cal.js';
import { APROV_DESDE, aprovaPapel, aprovaTodas, acompanhaPapel, estadoAprov, listarAprov } from '../contas/aprovacao.js';
import { listaAtrasadas } from '../contas/hoje.js';
import { textoFP } from '../contas/fora-prog.js';
import { DB, TODAY } from '../nucleo/base.js';
import { ME, PL, SK, AREAS, DATAV, mudouDados, UI, rotas, podeItem, todasAreas, myAreas, canEdit, podeForaProg, perfil, isAdmin, modAqui } from '../nucleo/estado.js';
import { toast } from '../ui/janelas.js';
import { render } from '../ui/shell.js';


/* ---------------- consultas ---------------- */
export const docsFor = ({ mes, ini, area }) => Object.values(DB.cache.semanas).filter(d => (!mes || d.mes === mes) && (!ini || d.ini === ini) && (!area || area === 'TODAS' || d.area === area));
// Datas dos 7 dias de cada semana, calculadas uma vez só (as telas grandes chamam isso milhares de vezes).
export const diasDe = doc => (doc._dias && doc._dias.ini === doc.ini ? doc._dias.v : (doc._dias = { ini: doc.ini, v: DAYS.map((_, k) => add(doc.ini, k)) }).v);
// Código para a tela: 'A' = programada em dia que já passou · 'X' = sem programação · 'D' = dispensada na limpeza de dados
// (no banco a célula é '_' e a semana guarda a marca dx: não conta em nenhuma conta, só aparece com um traço; limpeza.js)
// · 'F' = feriado sem operação (célula '_' com a marca fe = descrição do feriado; feriados.js).
export function st(doc, i, k) { const c = doc.d[i][k]; if (c === 'P' && diasDe(doc)[k] < TODAY) return 'A'; if (c !== '_') return c; const key = doc.ids[i] + '|' + k; return doc.fe && doc.fe[key] ? 'F' : doc.dx && doc.dx[key] ? 'D' : 'X'; }
// Descrição do feriado de uma célula marcada (ou '').
export const feriadoDe = (doc, i, k) => (doc.d[i][k] === '_' && doc.fe && doc.fe[doc.ids[i] + '|' + k]) || '';
export function stats(docs, { rota = 'TODAS', tipo = 'TODOS' } = {}) {
  const s = { prog: 0, R: 0, N: 0, P: 0, A: 0, E: 0, FP: 0, progHoje: 0, Rhoje: 0, day: Array.from({ length: 7 }, () => ({ R: 0, N: 0, P: 0, A: 0, E: 0 })) };
  for (const doc of docs) for (let i = 0; i < doc.ids.length; i++) {
    const p = PL.get(doc.ids[i]); if (!p) continue;
    if (rota !== 'TODAS' && p.rota !== rota) continue; if (tipo !== 'TODOS' && p.tipo !== tipo) continue;
    const str = doc.d[i];
    for (let k = 0; k < 7; k++) {
      const c = str[k]; if (c === '_') continue;
      const dt = diasDe(doc)[k];
      if (c === 'E') { s.E++; s.day[k].E++; continue; }
      if (doc.fp && doc.fp[doc.ids[i] + '|' + k]) s.FP++;
      s.prog++; if (dt <= TODAY) s.progHoje++;
      if (c === 'R') { s.R++; s.day[k].R++; if (dt <= TODAY) s.Rhoje++; }
      else if (c === 'N') { s.N++; s.day[k].N++; }
      else { s.P++; if (dt < TODAY) { s.A++; s.day[k].A++; } else s.day[k].P++; }
    }
  }
  return s;
}
export const rotasDa = area => rotas().filter(r => area === 'TODAS' || r.area === area);
const ATR_MEMO = new Map();
// Atrasadas dos últimos 60 dias (janela fixa, a mesma do Meu dia e de Pendências: hoje.js)
export function atrasadasAll(area) {
  const mk = `${typeof DATAV === 'undefined' ? 0 : DATAV}|${SK}|${TODAY}|${area}`; // o menu pede isto a cada desenho
  if (ATR_MEMO.has(mk)) return ATR_MEMO.get(mk);
  if (ATR_MEMO.size > 20) ATR_MEMO.clear();
  const out = listaAtrasadas(DB.cache.semanas, { areas: area && area !== 'TODAS' ? [area] : null, hoje: TODAY });
  ATR_MEMO.set(mk, out); return out;
}

/* ---------------- gravações ---------------- */
export function localChange(doc, i, k, c, motivo) {
  mudouDados();
  const a = [...doc.d[i]]; a[k] = c; const str = a.join('');
  const pid = doc.ids[i];
  doc.d[i] = str; if (doc.s) doc.s[pid] = str;
  const mk = pid + '|' + k; if (c === 'N' && motivo) doc.m[mk] = motivo; else delete doc.m[mk];
  return { pid, str, k, motivo: c === 'N' ? motivo : null };
}
// fotos (opcional): [{ meta, dados }] gravadas no mesmo lote do apontamento (telas/fotos.js › montarFotos).
export function setSt(doc, i, k, c, motivo, fotos) {
  if (!canEdit(doc.area)) { toast('Seu perfil não pode apontar nesta área'); return; }
  const ch = localChange(doc, i, k, c, motivo);
  UI.flash = { id: doc.id, i, k, t: Date.now() };
  gravarApont(doc, [ch], fotos);
  const p = PL.get(doc.ids[i]); const nm = { R: 'realizada', N: 'não realizada', P: 'voltou para programada', E: 'extra', _: 'extra removida' }[c];
  DB.log(`${p ? p.ativ : doc.ids[i]} · ${p ? p.rota : ''} · ${DAYS[k]} ${ddmm(add(doc.ini, k))} → ${nm}${c === 'N' && motivo ? ' (' + motivo + ')' : ''}`, 'operacao');
}

// Inclui no dia atividades que não estavam programadas: entram como "a fazer" e o líder aponta se foram feitas.
// det = detalhes do formulário (contas/fora-prog.js › montarDetalhesFP): motivo, quem pediu, horário, urgente, o que fazer.
export function incluirForaVarias(doc, is, k, det = {}) {
  if (!podeForaProg(doc.area)) { toast('Seu perfil não inclui atividades fora da programação nesta área'); return 0; }
  const em = new Date().toISOString(); let n = 0;
  for (const i of is) {
    const pid = doc.ids[i]; const a = [...doc.d[i]]; if (a[k] !== '_') continue; a[k] = 'P'; const str = a.join('');
    doc.d[i] = str; if (doc.s) doc.s[pid] = str; doc.fp = doc.fp || {};
    const info = { por: ME.uid, nome: ME.nome || ME.login || '', em, ...det }; doc.fp[pid + '|' + k] = info;
    DB.setForaProg(doc.id, pid, k, str, info); n++;
    const p = PL.get(pid); DB.log(`${p ? p.ativ : pid} · ${p ? p.rota : ''} · ${DAYS[k]} ${ddmm(add(doc.ini, k))} → incluída fora da programação${det.mot ? ' (' + textoFP(det, { comObs: false }) + ')' : ''}`, 'operacao');
  }
  if (n) mudouDados();
  return n;
}
export const incluirFora = (doc, i, k, det) => { if (incluirForaVarias(doc, [i], k, det)) { toast('Incluída fora da programação · agora é só apontar se foi feita'); render(); } };
// Troca os detalhes (motivo, quem pediu...) de uma atividade já incluída; o resto do registro fica.
export function detalhesFora(doc, i, k, det) {
  if (!podeForaProg(doc.area)) return;
  const pid = doc.ids[i]; const key = pid + '|' + k; const ant = doc.fp && doc.fp[key]; if (!ant) return;
  const base = typeof ant === 'object' ? ant : {};
  const info = { por: base.por || ME.uid, nome: base.nome || '', em: base.em || new Date().toISOString(), ...det, ed: new Date().toISOString(), edNome: ME.nome || ME.login || '' };
  doc.fp[key] = info; mudouDados(); DB.setForaProg(doc.id, pid, k, doc.d[i], info);
  const p = PL.get(pid); DB.log(`${p ? p.ativ : pid} · ${DAYS[k]} ${ddmm(add(doc.ini, k))} → detalhes da atividade fora da programação: ${textoFP(det)}`, 'operacao');
  toast('Detalhes salvos'); render();
}
// Tira a atividade incluída, enquanto o líder ainda não apontou.
export function tirarFora(doc, i, k) {
  if (!podeForaProg(doc.area)) return;
  const pid = doc.ids[i]; const a = [...doc.d[i]]; if (a[k] !== 'P' || !(doc.fp && doc.fp[pid + '|' + k])) { toast('Já foi apontada: não dá para tirar'); return; }
  a[k] = '_'; const str = a.join(''); mudouDados(); doc.d[i] = str; if (doc.s) doc.s[pid] = str; delete doc.fp[pid + '|' + k];
  DB.setForaProg(doc.id, pid, k, str, null);
  const p = PL.get(pid); DB.log(`${p ? p.ativ : pid} · ${DAYS[k]} ${ddmm(add(doc.ini, k))} → tirada da programação`, 'operacao');
  toast('Atividade tirada do dia'); render();
}
/* ---------------- aprovação dos apontamentos ---------------- */
// O líder aponta; o supervisor (nas áreas dele), o técnico de processo e o administrador (em todas as áreas do conjunto)
// aprovam ou devolvem com o motivo.
// O que ainda espera aprovação já conta nos números, com o selo "aguardando". Vale dos apontamentos a partir de APROV_DESDE.
// Aprovar é da Operação: vale o perfil da Operação, em qualquer tela.
export const aprovador = () => !!ME && (aprovaPapel(perfil('operacao')) || isAdmin()) && podeItem('i_aprovar', 'operacao');
// Acompanha (vê a Aprovação, cria ações): supervisor para cima, no módulo pedido (padrão: o da tela).
export const acompanha = (mod = modAqui()) => !!ME && acompanhaPapel(perfil(mod));
// Áreas em que a pessoa aprova: administrador e técnico de processo, todas as do conjunto; supervisor, as dele.
export const areasAprov = () => (!aprovador() ? [] : isAdmin() || aprovaTodas(perfil('operacao')) ? AREAS : myAreas('operacao'));
// Quem vê a Aprovação (Apontar › Aprovação): quem aprova, quem acompanha e o líder (só as áreas dele, sem aprovar nem
// reprovar: a tela não mostra os botões e as regras do banco recusam a gravação).
export const areasVerAprov = () => (aprovador() ? areasAprov() : acompanha('operacao') ? (todasAreas() ? AREAS : myAreas('operacao')) : myAreas('operacao').filter(canEdit));
export const aprovDe = (doc, pid, k) => ((DB.cache.aprov || {})[doc.id] || {})[pid + '|' + k];
// Validação das fotos (separada da aprovação): só o Técnico de Processo do conjunto ou o administrador. As regras conferem.
export const valFotosDe = (doc, pid, k) => ((DB.cache.vfotos || {})[doc.id] || {})[pid + '|' + k] || null;
export const validaFotos = area => !!ME && (isAdmin() || (aprovaTodas(perfil('operacao')) && AREAS.includes(area)));
export function validarFotos(doc, pids, k, desfazer = false, extra = null) {
  if (!pids.length) return;
  Promise.resolve(DB.setValFotos(doc.id, doc.area, doc.mes, pids.map(pid => pid + '|' + k), desfazer, extra)).catch(() => toast(desfazer ? 'Não foi possível desfazer a validação' : 'Não foi possível validar as fotos'));
  mudouDados();
}
// 'pend' (aguardando) · 'ok' (aprovada) · 'dev' (devolvida ao líder) · null (nada a aprovar)
export const estAprov = (doc, i, k) => estadoAprov(doc.d[i][k], diasDe(doc)[k], aprovDe(doc, doc.ids[i], k), TODAY, doc.m[doc.ids[i] + '|' + k]);
// A lista é usada no menu, no Painel, no Apontar e no Meu dia a cada desenho: guarda até os dados mudarem.
const APROV_MEMO = new Map();
export function listaAprov(areas, est = 'pend') {
  // uma passada só separa aguardando e devolvidas (as telas pedem as duas)
  const mk = `${DATAV}|${SK}|${TODAY}|${areas.join(',')}`;
  if (!APROV_MEMO.has(mk)) {
    if (APROV_MEMO.size > 20) APROV_MEMO.clear();
    // a mesma conta do Meu dia (aprovacao.js): só atividade que ainda está no plano
    const l = listarAprov(DB.cache.semanas, DB.cache.aprov, areas, TODAY, pid => PL.has(pid));
    const com = xs => xs.map(x => ({ ...x, p: PL.get(x.pid) }));
    const res = { pend: com(l.pend), dev: com(l.dev), ok: com(l.ok) };
    const ord = (a, b) => (a.dt < b.dt ? 1 : a.dt > b.dt ? -1 : a.p.rota.localeCompare(b.p.rota) || a.p.id.localeCompare(b.p.id));
    res.pend.sort(ord); res.dev.sort(ord); res.ok.sort(ord); APROV_MEMO.set(mk, res);
  }
  return APROV_MEMO.get(mk)[est] || [];
}
// Grava o apontamento; quando quem aponta é supervisor para cima, já fica aprovado.
// Com fotos, apontamento e fotos vão num lote só (data.js › apontarComFotos); ch pode ser vazio (só juntar fotos).
export function gravarApont(doc, ch, fotos) {
  mudouDados();
  if (fotos && fotos.length) DB.apontarComFotos(doc.id, ch, fotos);
  else if (ch.length) DB.setStatusMany(doc.id, ch);
  if (!ch.length) return;
  if (!areasAprov().includes(doc.area) || !canEdit(doc.area)) return; // quem aprova a área (supervisor ou administrador)
  const it = {};
  for (const x of ch) { const c = x.str[x.k]; if ((c === 'R' || c === 'N' || c === 'E') && add(doc.ini, x.k) >= APROV_DESDE) it[x.pid + '|' + x.k] = c === 'N' ? { s: 'A', c, m: x.motivo || '' } : { s: 'A', c }; }
  if (Object.keys(it).length) Promise.resolve(DB.setAprov(doc.id, doc.area, doc.mes, it)).catch(() => toast('Não foi possível registrar a aprovação'));
}
export function aprovar(itens) {
  mudouDados();
  const porDoc = new Map();
  for (const x of itens) { if (!porDoc.has(x.doc)) porDoc.set(x.doc, {}); const c = x.doc.d[x.i][x.k]; const key = x.doc.ids[x.i] + '|' + x.k; porDoc.get(x.doc)[key] = c === 'N' ? { s: 'A', c, m: x.doc.m[key] || '' } : { s: 'A', c }; }
  for (const [doc, it] of porDoc) Promise.resolve(DB.setAprov(doc.id, doc.area, doc.mes, it)).catch(() => toast('Não foi possível aprovar'));
  if (itens.length) DB.log(`Aprovou ${itens.length === 1 ? `${itens[0].p.ativ} · ${itens[0].p.rota} · ${ddmm(itens[0].dt)}` : `${itens.length} apontamentos`}`, 'operacao');
}
export function devolver(x, mot) {
  const { doc, i, k } = x; const ant = doc.d[i][k];
  const ch = localChange(doc, i, k, ant === 'E' ? '_' : 'P');
  DB.setStatusMany(doc.id, [ch]);
  Promise.resolve(DB.setAprov(doc.id, doc.area, doc.mes, { [doc.ids[i] + '|' + k]: { s: 'D', c: 'P', ant, mot } })).catch(() => toast('Não foi possível devolver'));
  DB.log(`Devolveu ao líder: ${x.p.ativ} · ${x.p.rota} · ${ddmm(x.dt)} (${mot})`, 'operacao');
}
export const CHIP = { P: '', R: '✓', N: '✕', E: '+', A: '!', X: '·', D: '–', F: '–' };
export const ST_NOME = { P: 'Programado', R: 'Realizado', N: 'Não realizado', E: 'Extra', A: 'Atrasado', X: 'Não programada', D: 'Dispensada na limpeza', F: 'Feriado' };
