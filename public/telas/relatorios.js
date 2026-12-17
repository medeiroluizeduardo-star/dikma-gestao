// Painel › Resumos: Atividades, Horas extras, Operação e Frequência, do dia, da semana ou do mês, prontos para imprimir.
// O de Atividades fica só com as atividades; presença, ausências e hora extra ficam no de Frequência (mesmas contas da
// aba Frequência e da Escala do dia) e no de Horas extras.
import { SETS, AREA_S, areasDoSet, DAYS, pd, add, ddmm, weekLabel, monthLabel } from '../contas/cal.js';
import { indicadoresSeg } from '../contas/segcalc.js';
import * as M from '../ui/movimento.js';
import { DB, TODAY, CUR_WEEK, framed, esc, pct, title, n0, MARCA_PAPEL } from '../nucleo/base.js';
import { competenciaDe, diasDaCompetencia } from '../contas/planilhas-adm.js';
import { ME, PL, SK, AREAS, UI, areaScope, modsReais, setsDe, temEquipEm } from '../nucleo/estado.js';
import { conjsInd, areasInd } from '../contas/acessos.js';
import { I } from '../ui/icones.js';
import { docsFor, stats, listaAprov } from '../calc/atividades.js';
import { cobDoDia, nomeDe, HE_ORIG } from '../calc/presenca.js';
import { contarCausas } from './atividades.js';
import { MOTIVOS_HE, fmtH, heCfg, registrosHE } from './horas-justificativas.js';
import { modulo } from '../nucleo/modulos.js';
import { passo } from '../ui/padrao.js';


/* ---------------- RESUMO DA SEMANA ---------------- */
// Três resumos separados: Atividades, Operação (equipamentos) e Frequência — cada pessoa vê os dos módulos dela.
// Resumos ficam no módulo Indicadores: atividades e horas extras com Pátio/Bateria, Equipamentos com o escopo;
// a Frequência é o Resumo da frequência (aberto pelos Indicadores da frequência).
const TIPOS_RES = [['ativ', 'Atividades', u => setsDe(u, 'indicadores').length > 0], ['he', 'Horas extras', u => setsDe(u, 'indicadores').length > 0], ['oper', 'Equipamentos', u => temEquipEm(u, 'indicadores')], ['freq', 'Frequência', u => conjsInd(u).length > 0 || modsReais(u).includes('frequencia')]];
// Cada resumo mostra só o da aba de onde veio: Atividades (com Horas extras), Equipamentos ou Frequência.
// A escala das áreas para imprimir mudou para Gestão › Escala do mês (telas/escala-mes.js) em 2026-12-02.
const DA_ABA = { resumo: ['ativ', 'he'], eresumo: ['oper'], fresumo: ['freq'] };
const tiposRes = () => TIPOS_RES.filter(t => ME && t[2](ME) && (DA_ABA[UI.view] || DA_ABA.resumo).includes(t[0]));
// Conjuntos do resumo: os do escopo nos Indicadores.
export const conjsRes = () => (UI.modulo === 'indicadores' ? conjsInd(ME) : setsDe(ME));
export const resTipo = () => { const l = tiposRes(); return l.some(t => t[0] === UI.resTipo) ? UI.resTipo : (l[0] || ['ativ'])[0]; };
export const rConj = () => { const ss = conjsRes(); return ss.length === 1 ? ss[0] : ss.includes(UI.rConj) ? UI.rConj : ss.includes(SK) ? SK : ss[0] || 'patio'; };
const abasResumo = () => { const l = tiposRes(); return l.length > 1 ? `<div class="seg resabas noprint" role="tablist" aria-label="Tipo de resumo">${l.map(([k, n]) => `<button type="button" role="tab" data-rtipo="${k}" aria-selected="${resTipo() === k}">${n}</button>`).join('')}</div>` : ''; };
// Resumo do dia ou da semana (vale para os três tipos).
if (UI.rPer == null) { try { UI.rPer = localStorage.getItem('dikma-rper') || 'sem'; } catch (e) { UI.rPer = 'sem'; } }
const rDia = () => UI.rPer === 'dia';
// O mês inteiro: Atividades e Horas extras (mês do calendário, no topo) e Frequência (a folha de 16 a 15).
const COM_MES = ['ativ', 'he', 'freq'];
const rMes = () => UI.rPer === 'mes' && COM_MES.includes(resTipo());
const perResumo = () => `<div class="seg resabas noprint" role="tablist" aria-label="Período do resumo"><button type="button" role="tab" data-rper="dia" aria-selected="${rDia()}">Do dia</button><button type="button" role="tab" data-rper="sem" aria-selected="${!rDia() && !rMes()}">Da semana</button>${COM_MES.includes(resTipo()) ? `<button type="button" role="tab" data-rper="mes" aria-selected="${rMes()}">Do mês</button>` : ''}</div>`;
const periodoComp = c => { const d = diasDaCompetencia(c); const i = d[0], f = d[d.length - 1]; return `${ddmm(i)} a ${ddmm(f)}/${f.slice(0, 4)}`; };
// Mesmas pessoas da aba Frequência: a folha e quem está na Escala do dia fora dela.
const metaFreq = (conj, area) => `<span><b>Frequência · ${SETS[conj].nome}</b> · folha e Escala do dia</span>${area !== 'TODAS' ? `<span><b>Área:</b> ${esc(AREA_S[area] || title(area))}</span>` : ''}`;
// Frequência por área (pela área de cada pessoa na Escala do dia); "Todas" = o conjunto inteiro.
// Nos Indicadores, o "Vê" com área no cadastro escolhe só entre as áreas dele.
const areasFreq = conj => { const l = areasDoSet(conj); const lim = UI.modulo === 'indicadores' ? areasInd(ME).filter(a => l.includes(a)) : []; return lim.length ? lim : l; };
const soAsMinhas = conj => areasFreq(conj).length < areasDoSet(conj).length;
const freqArea = conj => { const l = areasFreq(conj); return l.includes(UI.rfArea) ? UI.rfArea : soAsMinhas(conj) ? l[0] : 'TODAS'; };
const filtroArea = (conj, sel) => `<div class="row-gap noprint escfiltro"><label for="rfArea"><b>Área</b></label><select id="rfArea" data-rfarea="1" aria-label="Área da frequência">${soAsMinhas(conj) ? '' : '<option value="TODAS">Todas as áreas</option>'}${areasFreq(conj).map(a => `<option value="${esc(a)}" ${a === sel ? 'selected' : ''}>${esc(AREA_S[a] || title(a))}</option>`).join('')}</select><span class="muted small">${sel === 'TODAS' ? 'Escolha uma área para ver os nomes dos presentes, das ausências e da hora extra no resumo do dia.' : rDia() ? 'Com os nomes dos presentes, das ausências e da hora extra.' : 'Só as pessoas desta área; os nomes do dia aparecem em “Do dia”.'}</span></div>`;
const dataLonga = d => { const x = pd(d); return `${['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'][x.getDay()]}, ${ddmm(d)}/${d.slice(0, 4)}`; };
export function vResumoOutro() {
  const tipo = resTipo();
  const conj = rConj();
  if (rDia()) {
    const d = UI.rDiaO && UI.rDiaO <= TODAY ? UI.rDiaO : TODAY; UI.rDiaO = d;
    const md = modulo(tipo === 'oper' ? 'EQ' : 'AD'); // sem o arquivo ainda: esqueleto até chegar
    const area = tipo === 'oper' ? 'TODAS' : freqArea(conj);
    const r = !md ? null : tipo === 'oper' ? md.resumoDia(d) : md.resumoDia(d, conj, area);
    const nav = `<div class="row-between noprint"><div class="row-gap">${abasResumo()}${perResumo()}</div>${passo({ texto: dataLonga(d), ant: 'data-rdiao="-1"', prox: 'data-rdiao="1"', rotAnt: 'Dia anterior', rotProx: 'Próximo dia', proxOff: d >= TODAY })}${!framed ? `<button class="btn pri" data-act="print">${I.print} Imprimir / salvar PDF</button>` : ''}</div>${tipo === 'oper' ? '' : filtroArea(conj, area)}`;
    if (!r) return nav + M.ESQUELETO;
    const meta = tipo === 'oper' ? '<span><b>Equipamentos</b></span>' : metaFreq(conj, area);
    return `${nav}<div class="tw"><div class="paper resumo"><div class="hd"><div><h3>RESUMO DO DIA · ${tipo === 'oper' ? 'OPERAÇÃO' : 'FREQUÊNCIA'}</h3><div class="meta">${meta}<span><b>Dia:</b> ${dataLonga(d)}</span><span><b>Gerado em:</b> ${ddmm(TODAY)}</span></div></div>${MARCA_PAPEL}</div>
  <div class="rkpis">${r.kpis.map(([v, l]) => `<div><b>${v}</b><span>${l}</span></div>`).join('')}</div>${r.corpo}
  <div class="sign"><div>Supervisor</div><div>Gestor</div></div></div></div>`;
  }
  if (rMes()) { // Frequência do mês: a folha de 16 a 15
    const max = competenciaDe(TODAY); const comp = UI.rComp && UI.rComp <= max ? UI.rComp : max; UI.rComp = comp;
    const area = freqArea(conj); const md = modulo('AD'); const r = md && md.resumoMes ? md.resumoMes(comp, conj, area) : null;
    const nav = `<div class="row-between noprint"><div class="row-gap">${abasResumo()}${perResumo()}</div>${passo({ texto: `${monthLabel(comp)} · ${periodoComp(comp)}`, ant: 'data-rcomp="-1"', prox: 'data-rcomp="1"', rotAnt: 'Mês anterior', rotProx: 'Próximo mês', proxOff: comp >= max })}${!framed ? `<button class="btn pri" data-act="print">${I.print} Imprimir / salvar PDF</button>` : ''}</div>${filtroArea(conj, area)}`;
    if (!r) return nav + M.ESQUELETO;
    return `${nav}<div class="tw"><div class="paper resumo"><div class="hd"><div><h3>RESUMO DO MÊS · FREQUÊNCIA</h3><div class="meta">${metaFreq(conj, area)}<span><b>Folha:</b> ${monthLabel(comp)} (${periodoComp(comp)})</span><span><b>Gerado em:</b> ${ddmm(TODAY)}</span></div></div>${MARCA_PAPEL}</div>
  <div class="rkpis">${r.kpis.map(([v, l]) => `<div><b>${v}</b><span>${l}</span></div>`).join('')}</div>${r.corpo}
  <div class="sign"><div>Supervisor</div><div>Gestor</div></div></div></div>`;
  }
  const ini = UI.rIni || UI.ini || CUR_WEEK; UI.rIni = ini; const fim = add(ini, 6);
  const md = modulo(tipo === 'oper' ? 'EQ' : 'AD');
  const area = tipo === 'oper' ? 'TODAS' : freqArea(conj);
  const r = !md ? null : tipo === 'oper' ? md.resumoSemana(ini) : md.resumoSemana(ini, conj, area);
  const nav = `<div class="row-between noprint"><div class="row-gap">${abasResumo()}${perResumo()}</div><div class="compnav"><button class="btn ghost sm" data-rsem="-1" aria-label="Semana anterior">‹</button><b>${ddmm(ini)} a ${ddmm(fim)}</b><button class="btn ghost sm" data-rsem="1" aria-label="Próxima semana" ${ini >= CUR_WEEK ? 'disabled' : ''}>›</button></div>${!framed ? `<button class="btn pri" data-act="print">${I.print} Imprimir / salvar PDF</button>` : ''}</div>${tipo === 'oper' ? '' : filtroArea(conj, area)}`;
  if (!r) return nav + M.ESQUELETO;
  const meta = tipo === 'oper' ? '<span><b>Equipamentos</b></span>' : metaFreq(conj, area);
  return `${nav}<div class="tw"><div class="paper resumo"><div class="hd"><div><h3>RESUMO DA SEMANA · ${tipo === 'oper' ? 'OPERAÇÃO' : 'FREQUÊNCIA'}</h3><div class="meta">${meta}<span><b>Semana:</b> ${ddmm(ini)} a ${ddmm(fim)}/${fim.slice(0, 4)}</span><span><b>Gerado em:</b> ${ddmm(TODAY)}</span></div></div>${MARCA_PAPEL}</div>
  <div class="rkpis">${r.kpis.map(([v, l]) => `<div><b>${v}</b><span>${l}</span></div>`).join('')}</div>${r.corpo}
  <div class="sign"><div>Supervisor</div><div>Gestor</div></div></div></div>`;
}
function vResumoDia() {
  const area = areaScope(); const dias = DAYS.map((_, k) => add(UI.ini, k));
  if (!UI.rDia || !dias.includes(UI.rDia)) UI.rDia = dias.includes(TODAY) ? TODAY : dias[0];
  const d = UI.rDia, k = dias.indexOf(d); const passou = d < TODAY;
  const docs = docsFor({ ini: UI.ini, area });
  const rot = new Map(); const nao = []; const tot = { prog: 0, R: 0, N: 0, P: 0, A: 0, E: 0 };
  for (const doc of docs) for (let i = 0; i < doc.ids.length; i++) {
    const p = PL.get(doc.ids[i]); if (!p) continue; const c = doc.d[i][k]; if (c === '_') continue;
    const key = doc.area + '|' + p.rota; const g = rot.get(key) || { area: doc.area, rota: p.rota, prog: 0, R: 0, N: 0, P: 0, E: 0 }; rot.set(key, g);
    if (c === 'E') { tot.E++; g.E++; continue; }
    tot.prog++; g.prog++;
    if (c === 'R') { tot.R++; g.R++; } else if (c === 'N') { tot.N++; g.N++; nao.push({ p, area: doc.area, m: doc.m[doc.ids[i] + '|' + k] || 'Sem justificativa' }); } else { g.P++; if (passou) tot.A++; else tot.P++; }
  }
  const as = area === 'TODAS' ? AREAS : [area]; const ids = new Set(docs.map(x => x.id));
  const pa = listaAprov(as).filter(x => ids.has(x.doc.id) && x.k === k).length;
  const linhas = [...rot.values()].filter(g => g.prog || g.E).sort((a, b) => (b.N + b.P) - (a.N + a.P) || a.rota.localeCompare(b.rota));
  const ef = pct(tot.R, tot.prog);
  const chipsDia = `<div class="dayscroll noprint" role="group" aria-label="Dia">${dias.map((x, j) => `<button class="dbtn ${x === TODAY ? 'hoje' : ''}" data-rdia="${x}" aria-pressed="${x === d}"><small>${DAYS[j]}</small><b>${x.slice(8)}</b></button>`).join('')}</div>`;
  return `<div class="row-between noprint"><div class="row-gap">${abasResumo()}${perResumo()}</div>${!framed ? `<button class="btn pri" data-act="print">${I.print} Imprimir / salvar PDF</button>` : ''}</div>
  ${chipsDia}<p class="muted m0 noprint">${area === 'TODAS' ? 'Todas as áreas' : AREA_S[area]} · troque a semana e a área no topo.</p>
  <div class="tw"><div class="paper resumo"><div class="hd"><div><h3>RESUMO DO DIA</h3><div class="meta"><span><b>${SETS[SK].nome}</b></span><span><b>Área:</b> ${area === 'TODAS' ? 'Todas' : AREA_S[area]}</span><span><b>Dia:</b> ${dataLonga(d)}</span><span><b>Gerado em:</b> ${ddmm(TODAY)}</span></div></div>${MARCA_PAPEL}</div>
  <div class="rkpis"><div><b>${ef}%</b><span>Eficiência do dia</span></div><div><b>${n0(tot.prog)}</b><span>Programadas</span></div><div><b>${n0(tot.R)}</b><span>Realizadas</span></div><div><b>${n0(tot.N)}</b><span>Não realizadas</span></div><div><b>${n0(passou ? tot.A : tot.P)}</b><span>${passou ? 'Sem apontamento' : 'A fazer'}</span></div><div><b>${n0(tot.E)}</b><span>Extras</span></div></div>
  <h4>Por rota</h4>${linhas.length ? `<table><thead><tr><th>Rota</th><th class="r">Programadas</th><th class="r">Realizadas</th><th class="r">Não realizadas</th><th class="r">${passou ? 'Sem apont.' : 'A fazer'}</th><th class="r">Extras</th><th class="r">Eficiência</th></tr></thead><tbody>${linhas.map(g => `<tr><td>${esc(g.rota)}${area === 'TODAS' ? `<div class="muted small">${AREA_S[g.area]}</div>` : ''}</td><td class="r">${g.prog}</td><td class="r">${g.R}</td><td class="r">${g.N || ''}</td><td class="r">${g.P || ''}</td><td class="r">${g.E || ''}</td><td class="r"><b>${pct(g.R, g.prog)}%</b></td></tr>`).join('')}</tbody></table>` : '<p class="muted">Nada programado neste dia.</p>'}
  <h4>Não realizadas e o motivo</h4>${nao.length ? `<table><tbody>${nao.slice(0, 30).map(x => `<tr><td>${esc(x.p.ativ)}<div class="muted small">${esc(x.p.local)} · ${esc(x.p.rota)}</div></td><td>${esc(x.m)}</td></tr>`).join('')}</tbody></table>${nao.length > 30 ? `<p class="muted small">e mais ${nao.length - 30}.</p>` : ''}` : '<p class="muted">Nenhuma não realizada.</p>'}
  <h4>Aprovação</h4><table><tbody><tr><td>Aguardando aprovação</td><td class="r">${pa}</td></tr></tbody></table>
  <div class="sign"><div>Supervisor</div><div>Gestor</div></div></div></div>`;
}
// Resumo das horas extras (dia, semana ou mês): horas com horário informado e estimadas, por pessoa, por motivo e a pedido de quem.
function vResumoHE() {
  const area = areaScope(); const semana = DAYS.map((_, k) => add(UI.ini, k));
  if (!UI.rDia || !semana.includes(UI.rDia)) UI.rDia = semana.includes(TODAY) ? TODAY : semana[0];
  const mes = !rDia() && rMes(); const fimM = add(add(UI.mes + '-01', 32).slice(0, 7) + '-01', -1);
  const diasMes = mes ? Array.from({ length: +fimM.slice(8) }, (_, k) => add(UI.mes + '-01', k)) : [];
  const dias = rDia() ? [UI.rDia] : mes ? diasMes : semana; const cfg = heCfg();
  // os mesmos registros do Banco de horas extras (registrosHE), só que do dia ou da semana
  const regs = registrosHE(area, null, dias).map(x => { const cob = cobDoDia(x.d).find(y => y.sub === x.c.id); return { ...x, cobre: cob ? nomeDe(cob.aus) : '' }; });
  regs.sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : a.c.nome.localeCompare(b.c.nome)));
  const soma = l => l.reduce((n, x) => n + x.conta, 0);
  const tot = soma(regs), inf = regs.filter(x => x.horas != null), sem = regs.filter(x => x.horas == null);
  const porO = o => soma(regs.filter(x => x.orig === o));
  const pess = new Map(); regs.forEach(x => { const p = pess.get(x.c.id) || { c: x.c, dias: 0, h: 0, D: 0, A: 0 }; p.dias++; p.h += x.conta; if (x.orig === 'DIKMA') p.D += x.conta; if (x.orig === 'ARCELOR') p.A += x.conta; pess.set(x.c.id, p); });
  const mot = {}; regs.forEach(x => { const k = x.det && x.det.mot ? (MOTIVOS_HE.includes(x.det.mot) ? x.det.mot : 'Outro') : 'Sem horário informado'; mot[k] = (mot[k] || 0) + x.conta; });
  const chipsDia = rDia() ? `<div class="dayscroll noprint" role="group" aria-label="Dia">${semana.map((x, j) => `<button class="dbtn ${x === TODAY ? 'hoje' : ''}" data-rdia="${x}" aria-pressed="${x === UI.rDia}"><small>${DAYS[j]}</small><b>${x.slice(8)}</b></button>`).join('')}</div>` : '';
  const periodo = rDia() ? dataLonga(UI.rDia) : mes ? monthLabel(UI.mes) : weekLabel(UI.ini);
  // Do mês: horas por semana (segunda a domingo) no lugar da tabela por dia
  const semM = []; diasMes.forEach(d => { if (!semM.length || pd(d).getDay() === 1) semM.push([]); semM[semM.length - 1].push(d); });
  const porSemana = mes ? `<h4>Por semana</h4><table><thead><tr><th>Semana</th><th class="r">Horas</th><th class="r">Pessoas</th><th class="r">Lançamentos</th></tr></thead><tbody>${semM.map(l => { const r = regs.filter(x => l.includes(x.d)); return `<tr><td>${ddmm(l[0])} a ${ddmm(l[l.length - 1])}</td><td class="r">${r.length ? fmtH(soma(r)) : ''}</td><td class="r">${new Set(r.map(x => x.c.id)).size || ''}</td><td class="r">${r.length || ''}</td></tr>`; }).join('')}<tr><td><b>Total</b></td><td class="r"><b>${fmtH(tot)}</b></td><td class="r">${pess.size}</td><td class="r">${regs.length}</td></tr></tbody></table>` : '';
  return `<div class="row-between noprint"><div class="row-gap">${abasResumo()}${perResumo()}</div>${!framed ? `<button class="btn pri" data-act="print">${I.print} Imprimir / salvar PDF</button>` : ''}</div>
  ${chipsDia}<p class="muted m0 noprint">${area === 'TODAS' ? 'Todas as áreas' : AREA_S[area]} · troque ${mes ? 'o mês' : 'a semana'} e a área no topo. Sem horário informado, conta a estimativa de ${cfg.ciclo} h (turno) ou ${cfg.adm} h (administrativo).</p>
  <div class="tw"><div class="paper resumo"><div class="hd"><div><h3>RESUMO ${rDia() ? 'DO DIA' : mes ? 'DO MÊS' : 'DA SEMANA'} · HORAS EXTRAS</h3><div class="meta"><span><b>${SETS[SK].nome}</b></span><span><b>Área:</b> ${area === 'TODAS' ? 'Todas' : AREA_S[area]}</span><span><b>${rDia() ? 'Dia' : mes ? 'Mês' : 'Semana'}:</b> ${periodo}</span><span><b>Gerado em:</b> ${ddmm(TODAY)}</span></div></div>${MARCA_PAPEL}</div>
  <div class="rkpis"><div><b>${fmtH(tot)}</b><span>Horas extras</span></div><div><b>${pess.size}</b><span>Pessoas</span></div><div><b>${regs.length}</b><span>Lançamentos</span></div><div><b>${fmtH(soma(inf))}</b><span>Com horário informado</span></div><div><b>${fmtH(porO('DIKMA'))}</b><span>A pedido da Dikma</span></div><div><b>${fmtH(porO('ARCELOR'))}</b><span>A pedido da ArcelorMittal</span></div></div>
  ${porSemana}${!rDia() && !mes ? `<h4>Por dia</h4><table><thead><tr><th></th>${semana.map((d, k) => `<th class="r">${DAYS[k]} ${ddmm(d)}</th>`).join('')}<th class="r">Total</th></tr></thead><tbody><tr><td>Horas</td>${semana.map(d => { const v = soma(regs.filter(x => x.d === d)); return `<td class="r">${v ? fmtH(v) : ''}</td>`; }).join('')}<td class="r"><b>${fmtH(tot)}</b></td></tr><tr><td>Pessoas</td>${semana.map(d => { const v = regs.filter(x => x.d === d).length; return `<td class="r">${v || ''}</td>`; }).join('')}<td class="r"></td></tr></tbody></table>` : ''}
  <div class="rcols"><div><h4>Por pessoa</h4>${pess.size ? `<table><thead><tr><th>Colaborador</th><th class="r">Dias</th><th class="r">Horas</th><th class="r">Dikma</th><th class="r">Arcelor</th></tr></thead><tbody>${[...pess.values()].sort((a, b) => b.h - a.h).map(p => `<tr><td>${esc(title(p.c.nome))}<div class="muted small">${esc(p.c.rota)}</div></td><td class="r">${p.dias}</td><td class="r"><b>${fmtH(p.h)}</b></td><td class="r">${p.D ? fmtH(p.D) : ''}</td><td class="r">${p.A ? fmtH(p.A) : ''}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">Nenhuma hora extra no período.</p>'}</div>
  <div><h4>Por motivo</h4>${Object.keys(mot).length ? `<table><tbody>${Object.entries(mot).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<tr><td>${esc(k)}</td><td class="r">${fmtH(v)}</td><td class="r">${pct(v, tot)}%</td></tr>`).join('')}</tbody></table>` : '<p class="muted">—</p>'}
  <h4>Atenção</h4><table><tbody><tr><td>Sem horário informado</td><td class="r">${sem.length}</td></tr><tr><td>Sem “a pedido de”</td><td class="r">${regs.filter(x => !x.orig).length}</td></tr><tr><td>Cobrindo ausência</td><td class="r">${regs.filter(x => x.cobre).length}</td></tr></tbody></table></div></div>
  ${regs.length ? `<h4>Lançamentos</h4><table><thead><tr><th>Dia</th><th>Colaborador</th><th>Horário</th><th class="r">Horas</th><th>Motivo</th><th>A pedido de</th></tr></thead><tbody>${regs.slice(0, 80).map(x => `<tr><td class="nowrap">${ddmm(x.d)}</td><td>${esc(title(x.c.nome))}<div class="muted small">${esc(x.c.rota)}${x.cobre ? ' · cobrindo ' + esc(x.cobre) : ''}</div></td><td class="nowrap">${x.det && x.det.ini ? `${esc(x.det.ini)} às ${esc(x.det.fim)}` : '<span class="muted">sem horário</span>'}</td><td class="r">${fmtH(x.conta)}${x.horas == null ? '*' : ''}</td><td>${esc((x.det && (x.det.mot || '')) || '')}${x.det && x.det.obs ? `<div class="muted small">${esc(x.det.obs)}</div>` : ''}</td><td>${x.orig ? HE_ORIG[x.orig] : '<span class="muted">—</span>'}</td></tr>`).join('')}</tbody></table>${regs.length > 80 ? `<p class="muted small">e mais ${regs.length - 80} lançamentos (veja o Banco de horas extras).</p>` : ''}${sem.length ? '<p class="muted small">* estimativa: sem horário informado.</p>' : ''}` : ''}
  <div class="sign"><div>Supervisor</div><div>Gestor</div></div></div></div>`;
}
export function vResumo() {
  if (resTipo() === 'he') return vResumoHE();
  if (rDia()) return vResumoDia();
  // Do mês: o mesmo resumo com o mês inteiro (relatório para a reunião com o cliente), mais a Segurança do mês.
  const mes = rMes(); const per = mes ? { mes: UI.mes } : { ini: UI.ini };
  const fimMes = mes ? add(add(UI.mes + '-01', 32).slice(0, 7) + '-01', -1) : null;
  const area = areaScope(); const docs = docsFor({ ...per, area }); const s = stats(docs);
  const ef = pct(s.Rhoje, s.progHoje);
  const porArea = (area === 'TODAS' ? AREAS : [area]).map(a => ({ a, x: stats(docsFor({ ...per, area: a })) }));
  const { por, total } = contarCausas(docs); const causas = Object.entries(por).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const as = area === 'TODAS' ? AREAS : [area]; const ids = new Set(docs.map(d => d.id));
  const pa = listaAprov(as).filter(x => ids.has(x.doc.id)).length, dv = listaAprov(as, 'dev').filter(x => ids.has(x.doc.id)).length;
  return `<div class="row-between noprint"><div class="row-gap">${abasResumo()}${perResumo()}</div></div><div class="row-between noprint"><p class="muted m0">${mes ? monthLabel(UI.mes) : weekLabel(UI.ini)} · ${area === 'TODAS' ? 'todas as áreas' : AREA_S[area]} · troque ${mes ? 'o mês' : 'a semana'} e a área no topo.</p>${!framed ? `<button class="btn pri" data-act="print">${I.print} Imprimir / salvar PDF</button>` : ''}</div>
  <div class="tw"><div class="paper resumo"><div class="hd"><div><h3>${mes ? 'RESUMO DO MÊS' : 'RESUMO DA SEMANA'}</h3><div class="meta"><span><b>${SETS[SK].nome}</b></span><span><b>Área:</b> ${area === 'TODAS' ? 'Todas' : AREA_S[area]}</span>${mes ? `<span><b>Mês:</b> ${monthLabel(UI.mes)}</span>` : `<span><b>Semana:</b> ${weekLabel(UI.ini)}</span>`}<span><b>Gerado em:</b> ${ddmm(TODAY)}</span></div></div>${MARCA_PAPEL}</div>
  <div class="rkpis"><div><b>${ef}%</b><span>Eficiência até ${ddmm(mes ? (TODAY < fimMes ? TODAY : fimMes) : TODAY < add(UI.ini, 6) ? TODAY : add(UI.ini, 6))}</span></div><div><b>${n0(s.prog)}</b><span>Programadas</span></div><div><b>${n0(s.R)}</b><span>Realizadas</span></div><div><b>${n0(s.N)}</b><span>Não realizadas</span></div><div><b>${n0(s.A)}</b><span>Atrasadas</span></div><div><b>${n0(s.E)}</b><span>Extras</span></div></div>
  <h4>Por área</h4><table><thead><tr><th>Área</th><th class="r">Programadas</th><th class="r">Realizadas</th><th class="r">Não realizadas</th><th class="r">Atrasadas</th><th class="r">Eficiência</th></tr></thead><tbody>${porArea.map(({ a, x }) => `<tr><td>${AREA_S[a]}</td><td class="r">${x.prog}</td><td class="r">${x.R}</td><td class="r">${x.N}</td><td class="r">${x.A}</td><td class="r"><b>${pct(x.Rhoje, x.progHoje)}%</b></td></tr>`).join('')}</tbody></table>
  <div class="rcols"><div><h4>Principais causas das não realizadas</h4>${causas.length ? `<table><tbody>${causas.map(([c, n]) => `<tr><td>${esc(c)}</td><td class="r">${n}</td><td class="r">${pct(n, total)}%</td></tr>`).join('')}</tbody></table>` : '<p class="muted">Nenhuma não realizada.</p>'}</div>
  <div><h4>Aprovação</h4><table><tbody><tr><td>Aguardando aprovação</td><td class="r">${pa}</td></tr><tr><td>Devolvidas ao líder</td><td class="r">${dv}</td></tr></tbody></table></div></div>
  ${mes ? segDoMes() : ''}
  <div class="sign"><div>Supervisor</div><div>Gestor</div></div></div></div>`;
}
// Segurança no resumo do mês (só quem vê a Segurança): interações e anomalias, sem nomes.
function segDoMes() {
  const S = DB.cache.seg; if (!S || !S.on || !S.loaded) return '';
  const i = indicadoresSeg({ inter: S.inter, anom: S.anom, mes: UI.mes, hoje: TODAY });
  return `<h4>Segurança</h4><table><tbody><tr><td>Interações</td><td class="r">${i.interMes}</td></tr><tr><td>Anomalias registradas</td><td class="r">${i.anomMes}</td></tr><tr><td>Anomalias em aberto agora</td><td class="r">${i.abertasAgora}</td></tr></tbody></table>`;
}
