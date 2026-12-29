// Telas de Atividades: Painel, Aprovação, Etiquetas QR, Programação, Pendências e Folha do líder.
import { motivoBase } from '../contas/justificativa.js';
import { textoFP } from '../contas/fora-prog.js';
import { esquecidas, ESQUECIDA_VEZES } from '../contas/hoje.js';
import { SETS, AREA_S, DAYS, DL, pd, add, ddmm, weeksOfMonth, weekLabel, monthLabel, addMonth } from '../contas/cal.js';
import { baixarExcel, dataBR } from '../ui/exportar.js';
import * as M from '../ui/movimento.js';
import { DB, TODAY, framed, esc, pct, title, fmtAt, n0, $ } from '../nucleo/base.js';
import { ME, PL, COLABS, SK, AREAS, UI, tipos, isAdmin, myAreas, myArea, areaScope, canEdit, selMinhaArea } from '../nucleo/estado.js';
import { acoes } from '../nucleo/acoes.js';
import { I } from '../ui/icones.js';
import { docsFor, diasDe, st, stats, rotasDa, atrasadasAll, localChange, aprovador, acompanha, areasAprov, areasVerAprov, aprovDe, valFotosDe, listaAprov, gravarApont, aprovar, devolver, CHIP, ST_NOME } from '../calc/atividades.js';
import { curto } from '../calc/presenca.js';
import { sheet, formSheet, toast } from '../ui/janelas.js';
import { render, isMobile } from '../ui/shell.js';
import { cardAusencias, cardBalanco } from './efetivo.js';
import { fotosSemana, indicadorFotos, cfgF, verFotosCel } from './fotos.js';
import { fotosDaCel } from '../contas/fotos.js';
import { agruparAprov, historicoAprov } from '../contas/aprovacao.js';
import { abre, filtrosRecolhidos } from '../ui/dobra.js';
import { comModulo } from '../nucleo/modulos.js';
import { modsHistorico } from '../contas/acessos.js';
import { execPorLocal, resumoExec, chipDoLocal } from '../contas/execucao.js';
import { relatorioAtividades } from '../contas/ativ-relatorio.js';
import { metaDe } from '../contas/contrato.js';
import { registrarRelatorio, agoraTxt } from '../ui/indicadores-acoes.js';
import { atencao, indicadores, tabela, vazio } from '../ui/padrao.js';
import { atencaoAtividades } from '../contas/ind-atencao.js';
import { podeAbrir } from '../nucleo/navegacao.js';


/* ---------------- PAINEL ---------------- */
export function vPainel() {
  const area = areaScope();
  const scope = UI.escopo === 'semana' ? { ini: UI.ini, area } : { mes: UI.mes, area };
  const docs = docsFor(scope); const s = stats(docs);
  const ef = pct(s.Rhoje, s.progHoje), ap = pct(s.R + s.N, s.progHoje);
  // Comparação com o período anterior (semana ou mês), para ver se está melhorando.
  const sAnt = stats(docsFor(UI.escopo === 'semana' ? { ini: add(UI.ini, -7), area } : { mes: addMonth(UI.mes, -1), area })); const efAnt = sAnt.progHoje ? pct(sAnt.Rhoje, sAnt.progHoje) : null;
  const difEf = efAnt == null || !s.progHoje ? '' : `<small class="dif ${ef >= efAnt ? 'up' : 'down'}" title="${UI.escopo === 'semana' ? 'Semana' : 'Mês'} anterior: ${efAnt}%">${ef === efAnt ? '=' : ef > efAnt ? '▲ ' + (ef - efAnt) : '▼ ' + (efAnt - ef)} pts</small>`;
  const seg = `<div class="filters" role="group" aria-label="Período"><button class="btn ${UI.escopo === 'semana' ? 'dark' : ''}" data-esc="semana">Semana</button><button class="btn ${UI.escopo === 'mes' ? 'dark' : ''}" data-esc="mes">Mês inteiro</button></div>`;
  let h = `<div class="row-between">${seg}<span class="muted">${UI.escopo === 'semana' ? weekLabel(UI.ini) : monthLabel(UI.mes)} · ${area === 'TODAS' ? 'todas as áreas' : AREA_S[area]}</span></div>`;
  if (!docs.length) return h + '<div class="card"><div class="empty"><b>Nenhuma programação gerada para este período.</b><span>Gere os meses em Operação › Gerador de meses (ou escolha outro período acima).</span></div></div>';
  // Pontos de atenção (planejado × realizado): meta de eficiência, queda contra o período anterior, atrasadas, rotas
  // abaixo de 70%, fotos, apontamentos devolvidos ou aguardando e a causa principal das não realizadas.
  const metaEf = metaDe((DB.cache.ind && DB.cache.ind.cfg) || {}, 'efic');
  const rs = rotasDa(area).filter(r => r.carga > 0).map(r => ({ r, x: stats(docsFor({ ...scope, area: r.area }), { rota: r.rota }) })).sort((a, b) => b.x.A - a.x.A || pct(a.x.Rhoje, a.x.progHoje) - pct(b.x.Rhoje, b.x.progHoje));
  const fotosInd = indicadorFotos(docs, area === 'TODAS' ? null : [area]);
  const causas = contarCausas(docs);
  {
    const as = area === 'TODAS' ? AREAS : [area]; const ids = new Set(docs.map(d => d.id)); // só o período que o Painel mostra
    const pa = listaAprov(as).filter(x => ids.has(x.doc.id)).length, dv = listaAprov(as, 'dev').filter(x => ids.has(x.doc.id)).length;
    h += atencao(atencaoAtividades({ ef: s.progHoje ? ef : null, efAnt, meta: metaEf, prog: s.progHoje, A: s.A, rotas: rs.map(({ r, x }) => ({ rota: r.rota, prog: x.progHoje, ef: x.progHoje ? pct(x.Rhoje, x.progHoje) : null })), fotos: fotosInd, pend: pa, dev: dv, causas: Object.entries(causas.por), naoReal: causas.total }), { podeIr: podeAbrir });
  }
  h += `<div class="kpis">
   <div class="kpi hero"><span class="lbl">Eficiência até hoje</span><span class="v num">${ef}%${difEf}</span><span class="s num">${n0(s.Rhoje)} realizadas de ${n0(s.progHoje)} programadas até ${ddmm(TODAY)} · meta ≥ ${metaEf}% ${s.progHoje ? (ef >= metaEf ? '<b class="up">dentro da meta</b>' : '<b class="down">fora da meta</b>') : ''}</span><div class="meter"><i style="width:${ef}%"></i><b class="meta-linha" style="left:${Math.min(100, metaEf)}%" title="Meta ${metaEf}%"></b></div></div>
   <div class="kpi"><span class="lbl">Programadas</span><span class="v num">${n0(s.prog)}</span><span class="s">no período</span></div>
   <div class="kpi"><span class="lbl"><i class="dot" style="background:var(--st-real)"></i>Realizadas</span><span class="v num">${n0(s.R)}</span><span class="s">${pct(s.R, s.prog)}% do período</span></div>
   <div class="kpi"><span class="lbl"><i class="dot" style="background:var(--st-nreal)"></i>Não realizadas</span><span class="v num">${n0(s.N)}</span><span class="s">${pct(s.N, s.progHoje)}% até hoje</span></div>
   <div class="kpi"><span class="lbl"><i class="dot" style="background:var(--st-atr)"></i>Atrasadas</span><span class="v num">${n0(s.A)}</span><span class="s">dia passou, sem apontamento</span></div>
   <div class="kpi"><span class="lbl"><i class="dot" style="background:var(--st-extra)"></i>Fora da programação</span><span class="v num">${s.FP + s.E}</span><span class="s">incluídas pela supervisão · apontamento ${ap}%</span></div>
  </div>`;
  // Fotos das atividades: % das realizadas/extras do período (desde a regra) que têm foto.
  { const f = fotosInd; const pf = f.total ? pct(f.comFoto, f.total) : null;
    h += `<div class="fotoind" role="group" aria-label="Atividades com foto"><span class="fi-ic">${I.cam}</span><span class="fi-t"><b>Atividades com foto</b><small>${f.total ? `${n0(f.comFoto)} de ${n0(f.total)} realizadas/extras desde ${ddmm(f.desde)}${f.semFoto ? ` · <b class="semt">${n0(f.semFoto)} sem foto</b>` : ''}` : `foto ${cfgF().obrig ? 'obrigatória' : 'opcional'} desde ${ddmm(f.desde)} · nada no período`}</small></span><span class="fi-v num">${pf == null ? '—' : pf + '%'}</span>${pf == null ? '' : `<span class="meter fi-m"><i style="width:${pf}%;background:${pf >= 95 ? 'var(--st-real)' : pf >= 80 ? 'var(--st-atr)' : 'var(--st-nreal)'}"></i></span>`}</div>`; }
  const legend = `<div class="legend"><span><i style="background:var(--st-real)"></i>Realizada</span><span><i style="background:var(--st-nreal)"></i>Não realizada</span><span><i style="background:var(--st-atr)"></i>Atrasada</span><span><i style="background:var(--st-prog);opacity:.45"></i>A fazer</span></div>`;
  const bar = x => { const t = x.prog || 1; return `<div class="stack">${[['R', 'st-real', 1], ['N', 'st-nreal', 1], ['A', 'st-atr', 1], ['Pf', 'st-prog', 0.45]].map(([k, c, o]) => { const v = k === 'Pf' ? x.P - x.A : x[k]; return v ? `<i style="width:${v / t * 100}%;background:var(--${c});opacity:${o}" title="${ST_NOME[k === 'Pf' ? 'P' : k]}: ${v}"></i>` : ''; }).join('')}</div>`; };
  let left;
  if (area === 'TODAS') {
    left = `<div class="card"><header><h2>Resultado por área</h2><p>Toque para filtrar</p></header><div class="body">${legend}<div class="bars">${AREAS.map(a => { const x = stats(docsFor({ ...scope, area: a })); return `<button class="barrow" data-area="${a}"><span class="n">${AREA_S[a]}<small class="num">${x.R} de ${x.prog}</small></span>${bar(x)}<span class="p num">${pct(x.Rhoje, x.progHoje)}%</span></button>`; }).join('')}</div></div></div>`;
  } else {
    left = `<div class="card"><header><h2>Resultado por rota</h2><p>${AREA_S[area]}</p></header><div class="body">${legend}<div class="bars">${rotasDa(area).filter(r => r.carga > 0).map(r => { const x = stats(docs, { rota: r.rota }); return `<div class="barrow"><span class="n">${esc(r.rota)}<small class="num">${x.R} de ${x.prog}</small></span>${bar(x)}<span class="p num">${pct(x.Rhoje, x.progHoje)}%</span></div>`; }).join('')}</div></div></div>`;
  }
  let right;
  if (UI.escopo === 'semana') {
    const mx = Math.max(1, ...s.day.map(d => d.R + d.N + d.P + d.A + d.E));
    right = `<div class="card"><header><h2>Dia a dia</h2><p>${weekLabel(UI.ini)}</p></header><div class="body">${legend.replace('</div>', '<span><i style="background:var(--st-extra)"></i>Extra</span></div>')}
    <div class="cols" role="img" aria-label="Atividades por dia da semana">${s.day.map((d, k) => { const t = d.R + d.N + d.P + d.A + d.E; return `<div class="col" title="${DAYS[k]}: ${d.R} realizadas, ${d.N} não realizadas, ${d.A} atrasadas, ${d.P} a fazer, ${d.E} extras"><span class="tot num">${t || ''}</span>${[['P', 'st-prog', 0.45], ['A', 'st-atr', 1], ['N', 'st-nreal', 1], ['E', 'st-extra', 1], ['R', 'st-real', 1]].map(([kk, c, o]) => (d[kk] ? `<i style="height:${d[kk] / mx * 100}%;background:var(--${c});opacity:${o}"></i>` : '')).join('')}</div>`; }).join('')}</div>
    <div class="colx">${DAYS.map((d, k) => `<div class="${add(UI.ini, k) === TODAY ? 'today' : ''}">${(() => { const x = s.day[k]; const b = x.R + x.N + x.A; return b ? `<em class="num" style="color:${pct(x.R, b) >= 90 ? 'var(--st-real)' : pct(x.R, b) >= 70 ? 'var(--st-atr)' : 'var(--st-nreal)'}" title="Realizadas ÷ (realizadas + não realizadas + atrasadas)">${pct(x.R, b)}%</em>` : '<em class="muted">—</em>'; })()}<b>${d}</b>${ddmm(add(UI.ini, k))}</div>`).join('')}</div></div></div>`;
  } else {
    right = `<div class="card"><header><h2>Semana a semana</h2><p>${monthLabel(UI.mes)}</p></header><div class="body">${legend}<div class="bars">${weeksOfMonth(UI.mes).map(w => { const x = stats(docsFor({ ini: w, area })); return `<div class="barrow"><span class="n">${weekLabel(w).split(' · ')[0]}<small>${weekLabel(w).split(' · ')[1]}</small></span>${bar(x)}<span class="p num">${x.progHoje ? pct(x.Rhoje, x.progHoje) + '%' : '—'}</span></div>`; }).join('')}</div></div></div>`;
  }
  h += `<div class="grid2">${left}${right}</div>`;
  h += `<div class="grid2 g-ef">${cardAusencias(area)}${cardBalanco(area, UI.ini)}</div>`;
  const todasRotas = !!UI.rotasTodas || rs.length <= 8;
  h += `<div class="card"><header><h2>Rotas que pedem atenção</h2><p>Ordenadas por atrasadas${todasRotas ? '' : ` · as 8 primeiras de ${rs.length}`}</p>${rs.length > 8 ? `<span class="r"><button class="btn sm" data-act="rotasTodas">${UI.rotasTodas ? 'Só as 8 primeiras' : `Ver todas (${rs.length})`}</button></span>` : ''}</header><div class="tw"><table><thead><tr><th>Rota</th><th>Área</th><th class="r">Programadas</th><th class="r">Realizadas</th><th class="r">Não realiz.</th><th class="r">Atrasadas</th><th>Eficiência até hoje</th></tr></thead><tbody>
  ${(todasRotas ? rs : rs.slice(0, 8)).map(({ r, x }) => { const e = pct(x.Rhoje, x.progHoje); return `<tr class="clicavel" data-progrota="${esc(r.area + '|' + r.rota)}" title="Abrir a Programação desta rota"><td><b>${esc(r.rota)}</b></td><td class="muted">${AREA_S[r.area]}</td><td class="r num">${x.prog}</td><td class="r num">${x.R}</td><td class="r num">${x.N}</td><td class="r num">${x.A ? `<span class="pill warn">${x.A}</span>` : '0'}</td><td><span class="ef"><i style="width:${e}%"></i></span><span class="num">${e}%</span></td></tr>`; }).join('')}
  </tbody></table></div></div>`;
  // Execução por local/equipamento (feitas ÷ previstas até hoje): os locais com a menor execução primeiro.
  { const ls = execPorLocal(docs, pid => PL.get(pid) || null, diasDe, TODAY).filter(x => x.pct < 100); const todos = !!UI.locaisTodos || ls.length <= 8;
    if (ls.length) h += `<div class="card"><header><h2>Locais que pedem atenção</h2><p>Execução = feitas ÷ previstas até hoje · menor primeiro${todos ? '' : ` · os 8 primeiros de ${ls.length}`}</p>${ls.length > 8 ? `<span class="r"><button class="btn sm" data-act="locaisTodos">${UI.locaisTodos ? 'Só os 8 primeiros' : `Ver todos (${ls.length})`}</button></span>` : ''}</header><div class="tw"><table><thead><tr><th>Local / equipamento</th><th>Rota</th><th>Área</th><th class="r">Previstas</th><th class="r">Feitas</th><th class="r">Não feitas</th><th class="r">A fazer</th><th>Execução</th></tr></thead><tbody>
    ${(todos ? ls : ls.slice(0, 8)).map(x => `<tr><td><b>${esc(x.local)}</b></td><td>${esc(x.rota)}</td><td class="muted">${AREA_S[x.area] || esc(x.area)}</td><td class="r num">${x.prev}</td><td class="r num">${x.feitas}</td><td class="r num">${x.nao}</td><td class="r num">${x.pend ? `<span class="pill warn">${x.pend}</span>` : '0'}</td><td><span class="ef ${x.faixa}"><i style="width:${x.pct}%"></i></span><span class="num">${x.pct}%</span></td></tr>`).join('')}
    </tbody></table></div></div>`; }
  { const { por, total } = causas; const cs = Object.entries(por).sort((a, b) => b[1] - a[1]).slice(0, 5); const mx = cs.length ? cs[0][1] : 1;
    h += `<div class="grid2"><div class="card"><header><h2>Por que não foi feito</h2><p>Principais causas no período</p></header><div class="body">${cs.length ? `<div class="bars">${cs.map(([c, n]) => `<div class="barrow"><span class="n">${esc(c)}<small>${pct(n, total)}% das não realizadas</small></span><div class="stack"><i style="width:${n / mx * 100}%;background:var(--st-nreal)"></i></div><span class="p num">${n}</span></div>`).join('')}</div>` : '<div class="empty">Nenhuma não realizada no período.</div>'}</div></div>
    ${veLog() ? `<div class="card"><header><h2>Últimos registros</h2><p>Quem apontou o quê, em tempo real</p></header><div class="body">${logHtml(8)}</div></div>` : ''}</div>`; }
  return h;
}
// Indicadores › Atividades › "Exportar para o Excel": planilha no padrão dos relatórios (Painel com gráficos e abas
// organizadas), do período e da área que estão na tela (contas/ativ-relatorio.js).
function relatorioPainel() {
  const area = areaScope(); const sem = UI.escopo === 'semana';
  const docs = docsFor(sem ? { ini: UI.ini, area } : { mes: UI.mes, area });
  const sAnt = stats(docsFor(sem ? { ini: add(UI.ini, -7), area } : { mes: addMonth(UI.mes, -1), area }));
  const rel = relatorioAtividades({
    semanas: docs, plano: pid => PL.get(pid) || null, hoje: TODAY, area, tipo: sem ? 'semana' : 'mes',
    nome: sem ? weekLabel(UI.ini) : monthLabel(UI.mes), conjunto: (SETS[SK] || {}).nome || '',
    semanasDoMes: sem ? [] : weeksOfMonth(UI.mes).map(ini => ({ ini, nome: weekLabel(ini) })),
    fotos: indicadorFotos(docs, area === 'TODAS' ? null : [area]), fotosDaCel,
    anterior: sAnt.progHoje ? pct(sAnt.Rhoje, sAnt.progHoje) : null, meta: metaDe((DB.cache.ind && DB.cache.ind.cfg) || {}, 'efic'), gerado: agoraTxt()
  });
  // Nome do arquivo: conjunto, período e área (sem a semana do filtro quando é o mês inteiro).
  rel.arquivo = [(SETS[SK] || {}).curto || '', sem ? weekLabel(UI.ini).replace(' · ', ' ') : monthLabel(UI.mes), area === 'TODAS' ? 'Todas as areas' : AREA_S[area]].filter(Boolean);
  return rel;
}
registrarRelatorio('painel', relatorioPainel);
// Últimos registros: só o histórico da Operação, e só para quem lê esse histórico (administrador e Gestor da Operação).
const veLog = () => modsHistorico(ME).includes('operacao');
function logHtml(n) {
  const L = (DB.cache.log || []).filter(l => l.mod === 'operacao');
  if (!L.length) return '<div class="empty"><b>Nenhum registro ainda</b><span>Os apontamentos feitos no Apontar aparecem aqui.</span></div>';
  return `<div class="log">${L.slice(0, n).map(l => `<div><time>${fmtAt(l.at)}</time><span><b>${esc(title(l.nome))}</b> · ${esc(l.t)}</span></div>`).join('')}</div>`;
}

/* ---------------- APROVAÇÃO ---------------- */
const NOME_AP = { R: 'Realizada', N: 'Não realizada', E: 'Extra' };
const TOM_AP = { R: 'ok', N: 'bad', E: 'ext' };
// Hora gravada em UTC (ISO) mostrada no horário de Brasília: "29/12 08:15".
const quandoAp = em => { const d = em ? new Date(em) : null; return d && !isNaN(d.getTime()) ? d.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(',', '') : ''; };
const diaAp = dt => `${DAYS[(new Date(dt + 'T12:00:00').getDay() + 6) % 7]} ${ddmm(dt)}`;
const ABAS_APR = [['pend', 'Pendentes'], ['dev', 'Reprovadas'], ['ok', 'Aprovadas'], ['hist', 'Histórico']];
// Quantos apontamentos esperam a pessoa (selo da aba Apontar e do botão Aprovação): quem aprova vê o que é dele aprovar;
// o líder vê as reprovadas que ele precisa corrigir.
export function seloAprov() {
  if (aprovador()) return { n: listaAprov(areasAprov()).length, txt: 'aguardando aprovação' };
  const l = areasVerAprov(); if (!l.length || acompanha('operacao')) return { n: 0, txt: '' };
  return { n: listaAprov(l, 'dev').length, txt: 'reprovadas para corrigir' };
}
// Apontar › Aprovação: os apontamentos e a validação num lugar só. Pendentes, reprovadas, aprovadas e o histórico das
// decisões. O líder aponta, junta as fotos e acompanha; aprovar e reprovar é só de quem tem o perfil (supervisor da área,
// técnico de processo, administrador). As regras do banco (firestore.rules › aprova) recusam a gravação de qualquer outro.
export function vAprovar() {
  const minhas = areasVerAprov(); const podeA = a => areasAprov().includes(a);
  if (!minhas.length) return '<div class="card"><div class="empty">Seu perfil não acompanha a aprovação dos apontamentos.</div></div>';
  const lider = !aprovador() && !acompanha('operacao');
  const area = minhas.includes(UI.aprArea) ? UI.aprArea : 'TODAS';
  const sel = area === 'TODAS' ? minhas : [area];
  const todas = listaAprov(minhas);
  const xs = listaAprov(sel); const dev = listaAprov(sel, 'dev'); const ok = listaAprov(sel, 'ok');
  const meus = xs.filter(x => podeA(x.doc.area)); const pode = sel.some(podeA);
  const fila = pode ? meus : xs; const outros = xs.length - meus.length;
  // prazo de aprovação: o que o líder apontou num dia deve ser aprovado até o fim do dia seguinte
  const PRAZO_APROV = 1; const limite = add(TODAY, -PRAZO_APROV); const foraPrazo = fila.filter(x => x.dt < limite).length;
  const aba = ABAS_APR.some(([v]) => v === UI.aprAba) ? UI.aprAba : lider && dev.length ? 'dev' : 'pend';
  let h = minhas.length > 1 ? `<div class="rchips linha" role="group" aria-label="Área"><button class="rchip" data-aprarea="TODAS" aria-pressed="${area === 'TODAS'}">Todas as áreas</button>${minhas.map(a => { const n = todas.filter(x => x.doc.area === a).length; return `<button class="rchip" data-aprarea="${a}" aria-pressed="${a === area}">${AREA_S[a]}<span class="c num">${n || '✓'}</span></button>`; }).join('')}</div>` : '';
  h += `<div class="mini"><div><b class="num" style="color:${fila.length ? 'var(--st-atr)' : 'inherit'}">${fila.length}</b><span>${pode ? 'Para você aprovar' : 'Aguardando aprovação'}</span></div><div><b class="num" style="color:${foraPrazo ? 'var(--st-nreal)' : 'inherit'}">${foraPrazo}</b><span>Fora do prazo (mais de 1 dia)</span></div><div><b class="num" style="color:${dev.length ? 'var(--st-nreal)' : 'inherit'}">${dev.length}</b><span>Reprovadas (com o líder)</span></div><div><b class="num" style="color:${ok.length ? 'var(--st-real)' : 'inherit'}">${ok.length}</b><span>Aprovadas no mês</span></div></div>`;
  const n = { pend: fila.length, dev: dev.length, ok: ok.length, hist: 0 };
  h += `<div class="seg aprabas" role="tablist" aria-label="Situação dos apontamentos">${ABAS_APR.map(([v, t]) => `<button type="button" role="tab" data-act="aprAba" data-k="${v}" aria-selected="${v === aba}">${t}${n[v] ? ` <span class="num">${n[v]}</span>` : ''}</button>`).join('')}</div>`;
  const quem = lider
    ? 'Você aponta, junta as fotos e acompanha aqui. Quem aprova ou reprova é o supervisor da área, o técnico de processo ou o administrador. Reprovada volta para você corrigir no Apontar.'
    : pode ? 'O que o líder aponta já conta nos números, com o selo “aguardando”. Confira as fotos e a justificativa, aprove o dia, a rota ou um item, ou reprove com o motivo.'
    : 'Quem aprova ou reprova é o supervisor da área, o técnico de processo ou o administrador. Aqui você acompanha.';
  h += `<p class="muted small m0">${quem}${pode && outros && aba === 'pend' ? ` Mais <b class="num">${outros}</b> aguardam o supervisor de ${area === 'TODAS' ? 'outras áreas' : 'a área'} (você só acompanha).` : ''}</p>`;
  if (aba === 'dev') return h + listaReprovadas(dev, minhas.length > 1, lider);
  if (aba === 'ok') return h + listaAprovadas(ok, minhas.length > 1, podeA);
  if (aba === 'hist') return h + historicoAp(sel, minhas.length > 1);
  if (pode && meus.length > 1) h += `<div class="row-between"><span></span>${UI.confirm === 'aprvTudo' ? `<span class="confirm">Aprovar os ${meus.length}? <button class="btn pri sm" data-act="aprvTudo">Confirmar</button><button class="btn sm" data-act="cancel">Cancelar</button></span>` : `<button class="btn pri sm" data-act="askAprvTudo">${I.ok} Aprovar tudo</button>`}</div>`;
  if (!xs.length) return h + '<div class="card"><div class="empty ok">Nada aguardando aprovação. Tudo o que os líderes apontaram já foi conferido.</div></div>';
  // Lista por dia (mais antigo primeiro, o fora do prazo fica no topo) e, dentro do dia, uma linha por rota, fechada.
  const dias = agruparAprov(xs.map(x => ({ dt: x.dt, area: x.doc.area, rota: x.p.rota, c: x.doc.d[x.i][x.k], x })));
  const nDias = UI.aprDias || 14; const abertas = UI.aprTodas || [];
  // só o dia mais antigo vem aberto; os outros mostram o resumo e abrem com um toque
  const diasAbertos = UI.aprDiasAbertos || (dias[0] ? [dias[0].dt] : []);
  for (const d of dias.slice(0, nDias)) {
    const meusDia = d.rotas.filter(r => podeA(r.area)).reduce((s, r) => s + r.n, 0);
    const aberto = diasAbertos.includes(d.dt);
    const atraso = d.dt < limite ? Math.round((pd(TODAY) - pd(d.dt)) / 864e5) : 0;
    h += `<div class="card aprov"><header><h2>${diaAp(d.dt)}</h2><p>${d.n} aguardando · ${d.rotas.length} rota${d.rotas.length > 1 ? 's' : ''}${atraso ? ` · <span class="pill bad">fora do prazo · há ${atraso} dia${atraso > 1 ? 's' : ''}</span>` : ''}</p><span class="r"><button class="btn sm" data-act="aprDia" data-k="${d.dt}" aria-expanded="${aberto}">${aberto ? 'Fechar' : 'Ver rotas'}</button>${meusDia ? `<button class="btn sm" data-act="aprvDia" data-k="${d.dt}">${I.ok} Aprovar o dia${meusDia < d.n ? ` (${meusDia})` : ''}</button>` : ''}</span></header>`;
    if (!aberto) { h += '</div>'; continue; }
    h += '<div class="body"><div class="plist">';
    for (const r of d.rotas) {
      const aberta = abertas.includes(r.key);
      const det = [r.R && `${r.R} realizada${r.R > 1 ? 's' : ''}`, r.N && `<span class="nreal">${r.N} não realizada${r.N > 1 ? 's' : ''}</span>`, r.E && `${r.E} extra${r.E > 1 ? 's' : ''}`].filter(Boolean).join(' · ');
      const nf = r.itens.reduce((s, { x }) => s + (fotosDaCel(x.doc, x.p.id, x.k) ? 1 : 0), 0);
      h += `<div class="pitem arota"><div class="minw"><div class="t">${esc(r.rota)}</div><div class="l">${minhas.length > 1 ? AREA_S[r.area] + ' · ' : ''}${det}${nf ? ` · ${I.cam} ${nf} com foto` : ''}</div></div><div class="bt"><button class="btn sm" data-act="aprTodas" data-k="${esc(r.key)}" aria-expanded="${aberta}">${aberta ? 'Fechar' : 'Conferir'}</button>${podeA(r.area) ? `<button class="btn sm" data-act="aprvGrupo" data-k="${esc(r.key)}">${I.ok} Aprovar</button>` : ''}</div></div>`;
      if (aberta) h += r.itens.map(({ x }) => itemAp(x, podeA(x.doc.area) ? ['aprv', 'devl'] : [])).join('');
    }
    h += '</div></div></div>';
  }
  if (dias.length > nDias) h += `<div class="row-between"><p class="muted small m0">Mostrando os ${nDias} dias mais antigos de ${dias.length}.</p><button class="btn sm" data-act="aprMaisDias">Mostrar mais dias</button></div>`;
  return h;
}
// Uma atividade apontada com tudo o que é preciso para decidir: local, código, situação, justificativa, fora da
// programação, fotos (com a validação do técnico) e a última decisão. bts = botões de quem pode decidir.
function itemAp(x, bts, extra = '') {
  const c = x.doc.d[x.i][x.k]; const m = x.doc.m[x.p.id + '|' + x.k]; const ref = `${esc(x.doc.id)}|${x.i}|${x.k}`;
  const nf = fotosDaCel(x.doc, x.p.id, x.k); const vf = valFotosDe(x.doc, x.p.id, x.k);
  const fotos = nf ? `<button type="button" class="btn sm ghost" data-act="aprFotos" data-k="${ref}">${I.cam} Ver ${nf} foto${nf > 1 ? 's' : ''}</button>${vf ? (vf.s === 'R' ? '<span class="pill bad">fotos não validadas</span>' : '<span class="pill ok">fotos validadas</span>') : ''}` : '<span class="muted small">sem foto</span>';
  const b = bts.map(t => t === 'aprv' ? `<button class="ok-btn sm" data-act="aprv" data-k="${ref}" aria-label="Aprovar" title="Aprovar">✓</button>` : `<button class="no-btn sm dev-btn" data-act="devl" data-k="${ref}" aria-label="Reprovar e devolver ao líder" title="Reprovar">✕</button>`).join('');
  return `<div class="pitem aitem"><div class="minw"><div class="t">${esc(x.p.ativ)}</div><div class="l">${esc(x.p.local)} · <span class="mono">${x.p.id}</span>${NOME_AP[c] ? ` · <span class="pill ${TOM_AP[c]}">${NOME_AP[c]}</span>` : ''}</div>${m ? `<div class="l just">Justificativa: ${esc(m)}</div>` : ''}${fpAprov(x)}<div class="l row-gap">${fotos}</div>${extra}</div>${b ? `<div class="bt">${b}</div>` : ''}</div>`;
}
// Atividade incluída fora da programação: quem aprova vê o porquê (motivo, quem pediu, o que fazer).
function fpAprov(x) {
  const fp = x.doc.fp && x.doc.fp[x.p.id + '|' + x.k]; if (!fp) return '';
  const t = textoFP(fp); const quem = typeof fp === 'object' && fp.nome ? title(curto(fp.nome)) : '';
  return `<div class="l fpl"><span class="pill ext">fora da programação</span>${t ? ` ${esc(t)}` : ''}${quem ? ` · incluída por ${esc(quem)}` : ''}</div>`;
}
const decisao = (a, txt) => (a && a.nome ? `<div class="l">${txt} por <b>${esc(title(curto(a.nome)))}</b>${a.em ? ` em ${quandoAp(a.em)}` : ''}${a.mot ? `: ${esc(a.mot)}` : ''}</div>` : '');
// Reprovadas: voltaram para o líder corrigir no Apontar (com o motivo, quem reprovou e quando).
function listaReprovadas(dev, varias, lider) {
  if (!dev.length) return '<div class="card"><div class="empty ok">Nenhum apontamento reprovado esperando correção.</div></div>';
  const lim = UI.aprDevN || 30;
  let h = `<div class="card"><header><h2>Reprovadas</h2><p>Voltaram para o líder corrigir · ${dev.length}</p></header><div class="body"><div class="plist">`;
  h += dev.slice(0, lim).map(x => {
    const a = aprovDe(x.doc, x.p.id, x.k) || {}; const ref = `${esc(x.doc.id)}|${x.i}|${x.k}`;
    const ant = NOME_AP[a.ant] ? ` · apontada como <span class="pill ${TOM_AP[a.ant]}">${NOME_AP[a.ant]}</span>` : '';
    return `<div class="pitem aitem"><div class="minw"><div class="t">${esc(x.p.ativ)}</div><div class="l">${varias ? AREA_S[x.doc.area] + ' · ' : ''}${esc(x.p.rota)} · ${esc(x.p.local)} · ${diaAp(x.dt)}${ant}</div>${decisao(a, '<span class="pill bad">Reprovada</span>')}</div>${canEdit(x.doc.area) ? `<div class="bt"><button class="btn sm${lider ? ' pri' : ''}" data-act="aprCorrigir" data-k="${ref}">Corrigir</button></div>` : ''}</div>`;
  }).join('');
  if (dev.length > lim) h += `<div class="row-between"><p class="muted small m0">Mostrando ${lim} de ${dev.length}.</p><button class="btn sm" data-act="aprMais" data-k="aprDevN">Mostrar mais</button></div>`;
  return h + '</div></div></div>';
}
// Aprovadas no mês (a mais recente primeiro), com quem aprovou e quando; quem aprova ainda pode reprovar.
function listaAprovadas(ok, varias, podeA) {
  if (!ok.length) return '<div class="card"><div class="empty">Nenhum apontamento aprovado neste mês ainda.</div></div>';
  const lim = UI.aprOkN || 40; let h = ''; let dia = '';
  for (const x of ok.slice(0, lim)) {
    if (x.dt !== dia) { if (dia) h += '</div></div></div>'; dia = x.dt; const nd = ok.filter(y => y.dt === dia).length; h += `<div class="card"><header><h2>${diaAp(dia)}</h2><p>${nd} aprovada${nd > 1 ? 's' : ''}</p></header><div class="body"><div class="plist">`; }
    const a = aprovDe(x.doc, x.p.id, x.k) || {};
    h += itemAp({ ...x, p: { ...x.p, local: `${varias ? AREA_S[x.doc.area] + ' · ' : ''}${x.p.rota} · ${x.p.local}` } }, podeA(x.doc.area) ? ['devl'] : [], decisao({ ...a, mot: '' }, '<span class="pill ok">Aprovada</span>'));
  }
  h += '</div></div></div>';
  if (ok.length > lim) h += `<div class="row-between"><p class="muted small m0">Mostrando ${lim} de ${ok.length}.</p><button class="btn sm" data-act="aprMais" data-k="aprOkN">Mostrar mais</button></div>`;
  return h;
}
// Histórico das decisões do mês: aprovações, reprovações e validação das fotos, com quem decidiu e quando.
const HIST_TIPO = { A: ['ok', 'Aprovada'], D: ['bad', 'Reprovada'], VF: ['ok', 'Fotos validadas'], VR: ['bad', 'Fotos não validadas'] };
function historicoAp(areas, varias) {
  const l = historicoAprov(DB.cache.semanas, DB.cache.aprov, DB.cache.vfotos, areas).filter(x => PL.has(x.pid));
  const nota = '<p class="muted small m0">Cada decisão fica registrada com o nome de quem decidiu e a hora (Brasília). Quem apontou e quando está no Registro de alterações da Operação.</p>';
  if (!l.length) return nota + '<div class="card"><div class="empty">Nenhuma decisão registrada neste mês.</div></div>';
  const lim = UI.aprHistN || 60;
  let h = nota + '<div class="card"><div class="body"><div class="plist">';
  h += l.slice(0, lim).map(x => { const p = PL.get(x.pid); const [tom, txt] = HIST_TIPO[x.tipo]; return `<div class="pitem"><div class="minw"><div class="t">${esc(p.ativ)}</div><div class="l">${varias ? AREA_S[x.doc.area] + ' · ' : ''}${esc(p.rota)} · ${esc(p.local)} · ${diaAp(x.dt)}${NOME_AP[x.c] ? ` · ${NOME_AP[x.c]}` : ''}</div><div class="l"><span class="pill ${tom}">${txt}</span> por <b>${esc(title(curto(x.nome)))}</b> em ${quandoAp(x.em)}${x.mot ? `: ${esc(x.mot)}` : ''}</div></div></div>`; }).join('');
  if (l.length > lim) h += `<div class="row-between"><p class="muted small m0">Mostrando ${lim} de ${l.length}.</p><button class="btn sm" data-act="aprMais" data-k="aprHistN">Mostrar mais</button></div>`;
  return h + '</div></div></div>';
}
function achaAprov(ref) {
  const [id, i, k] = [ref.slice(0, ref.lastIndexOf('|', ref.lastIndexOf('|') - 1)), ...ref.split('|').slice(-2).map(Number)];
  const doc = DB.cache.semanas[id]; if (!doc) return null; const p = PL.get(doc.ids[i]); if (!p) return null;
  return { doc, i, k, dt: diasDe(doc)[k], p };
}
const MOTIVOS_DEV = ['Não foi feita', 'Foi feita em outro dia', 'Justificativa não confere', 'Atividade errada'];
function pedirDevolucao(x) {
  const c = x.doc.d[x.i][x.k];
  sheet('Reprovar o apontamento', `${esc(x.p.ativ)} · ${esc(x.p.rota)} · ${ddmm(x.dt)} · apontada como <b>${NOME_AP[c] || c}</b>. Volta para o líder corrigir. Escolha o motivo:`, [...MOTIVOS_DEV.map(t => ({ t })), { t: 'Outro motivo…', d: 'Escrever o motivo', outro: true, larga: true }], o => {
    if (!o.outro) { devolver(x, o.t); toast('Reprovada · voltou para o líder corrigir'); render(); return; }
    formSheet('Motivo da reprovação', esc(x.p.ativ), '<label class="sel"><span>Motivo</span><input class="in" id="devMot" maxlength="120" autocomplete="off"></label>', 'Reprovar', async () => {
      const m = ($('devMot').value || '').trim(); if (!m) throw new Error('Escreva o motivo.');
      devolver(x, m); toast('Reprovada · voltou para o líder corrigir'); render();
    });
  });
}

/* ---------------- CAUSAS E AÇÕES ---------------- */
// Causas das não realizadas: usado no Painel e no Resumo. A aba Causas e ações saiu em 2026-11-26 (os dados ficaram no banco).
const OUTRAS = 'Outras justificativas (escritas)';
const causaDe = m => motivoBase(m) || OUTRAS;
export function contarCausas(docs, rota) {
  const por = {}, escritas = {}; let total = 0;
  for (const d of docs) d.ids.forEach((id, i) => { const p = PL.get(id); if (!p || (rota && p.rota !== rota)) return; for (let k = 0; k < 7; k++) if (d.d[i][k] === 'N') { const m = d.m[id + '|' + k] || 'Sem justificativa'; const c = m === 'Sem justificativa' ? m : causaDe(m); por[c] = (por[c] || 0) + 1; total++; if (c === OUTRAS) escritas[m] = (escritas[m] || 0) + 1; } });
  return { por, escritas, total };
}
/* ---------------- ETIQUETAS QR ---------------- */
// Uma etiqueta por rota: o link abre o Apontar de hoje já na rota (?r=ÁREA|ROTA). Imprimir e colar no local.
let QR = null;
 const QR_SVG = new Map();
 // o desenho de cada código fica guardado: atualizar a tela não refaz os QR
const linkRota = r => `${location.origin}${location.pathname}?m=operacao&v=apontar&r=${encodeURIComponent(r.area + '|' + r.rota)}`;
export function vEtiquetas() {
  if (!QR) { import('../vendor/qrcode.js').then(m => { QR = m.default || m.qrcode; render(); }).catch(() => toast('Não foi possível carregar o gerador de QR Code')); return M.ESQUELETO; }
  const area = areaScope(); const rs = rotasDa(area).filter(r => r.carga > 0 || r.rota !== 'GESTÃO');
  const svg = url => { let t = QR_SVG.get(url); if (!t) { const q = QR(0, 'M'); q.addData(url); q.make(); t = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); QR_SVG.set(url, t); } return t; };
  return `<div class="row-between noprint"><p class="muted m0">${rs.length} etiqueta${rs.length === 1 ? '' : 's'} · ${area === 'TODAS' ? 'todas as áreas' : AREA_S[area]}. Ao ler o código com a câmera do celular, abre o Apontar de hoje nesta rota (é preciso estar com o login feito).</p>${!framed ? `<button class="btn pri" data-act="print">${I.print} Imprimir etiquetas</button>` : ''}</div>
  <div class="qrgrid">${rs.map(r => `<div class="qret"><div class="qrsvg">${svg(linkRota(r))}</div><div class="qrtxt"><b>${esc(r.rota)}</b><span>${AREA_S[r.area]} · ${SETS[SK].nome}</span><small>Aponte a câmera para abrir esta rota no Dikma Gestão</small></div></div>`).join('')}</div>`;
}

/* ---------------- PROGRAMAÇÃO (programado × realizado da semana, por rota) ---------------- */
// Também aparece dentro do Apontar (Ver por Semana): aí a área e a rota vêm do Apontar (emb) e a rota sai do filtro.
export function vProg(emb = null) {
  const area = emb ? emb.area : areaScope();
  let rotaSel = emb ? emb.rota : UI.rota;
  const docs = docsFor({ ini: UI.ini, area }).sort((a, b) => AREAS.indexOf(a.area) - AREAS.indexOf(b.area));
  const rts = [...new Set(docs.flatMap(d => d.ids.map(id => PL.get(id) && PL.get(id).rota)))].filter(Boolean);
  if (rotaSel !== 'TODAS' && !rts.includes(rotaSel)) { rotaSel = 'TODAS'; if (!emb) UI.rota = 'TODAS'; }
  const s = stats(docs, { rota: rotaSel, tipo: UI.tipo });
  const cel = isMobile();
  // Execução até hoje da semana (feitas ÷ previstas, contas/execucao.js), com os mesmos filtros de rota e tipo.
  s.exAte = resumoExec(docs.flatMap(d => d.ids.flatMap((id, i) => { const p = PL.get(id); if (!p || (rotaSel !== 'TODAS' && p.rota !== rotaSel) || (UI.tipo !== 'TODOS' && p.tipo !== UI.tipo)) return []; return [...d.d[i]].filter((c, k) => add(d.ini, k) <= TODAY); })));
  // Feriado sem operação de cada dia da semana (pela marca nas semanas; feriados.js)
  const ferSem = DAYS.map((_, k) => { for (const d of docs) if (d.fe) for (const [key, v] of Object.entries(d.fe)) if (key.endsWith('|' + k) && v) return v; return ''; });
  const selRota = `${emb ? '' : `<label class="sel"><span>Rota</span><select class="in" id="fRota"><option value="TODAS">Todas as rotas</option>${rts.map(r => `<option ${r === rotaSel ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select></label>`}
   <label class="sel"><span>Tipo</span><select class="in" id="fTipo"><option value="TODOS">Todos</option>${tipos().map(t => `<option ${t === UI.tipo ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
  let h = `<div class="filters">
   ${cel ? '' : selRota}
   <label class="sel grow"><span>Buscar</span><input class="in" id="fQ" type="search" placeholder="Local, atividade ou ID" value="${esc(UI.q)}"></label>
   <label class="btn" style="align-self:flex-end"><input type="checkbox" id="fPend" ${UI.soPend ? 'checked' : ''}> Só locais com pendência</label>
  </div>${cel ? filtrosRecolhidos('ativ', selRota, (rotaSel !== 'TODAS' ? 1 : 0) + (UI.tipo !== 'TODOS' ? 1 : 0)) : ''}
  <div class="mini compacta">${s.exAte.pct == null ? '' : `<div title="Vermelho abaixo de 70%, amarelo de 70% a 89%, verde a partir de 90% (a mesma regra das rotas)"><b class="num fx-${s.exAte.faixa}">${s.exAte.pct}%</b><span>Executado até hoje</span></div>`}<div><b class="num">${s.prog}</b><span>Programadas</span></div><div><b class="num" style="color:var(--st-real)">${s.R}</b><span>Realizadas</span></div><div><b class="num" style="color:var(--st-nreal)">${s.N}</b><span>Não realizadas</span></div><div><b class="num" style="color:var(--st-atr)">${s.A}</b><span>Atrasadas</span></div><div><b class="num">${s.P - s.A}</b><span>A fazer</span></div><div><b class="num" style="color:var(--st-extra)">${s.E}</b><span>Extras</span></div></div>
  <details class="legdet"><summary>Legenda</summary><div class="legend">${['P', 'R', 'N', 'A'].map(c => `<span><span class="chip sm ${c}">${CHIP[c]}</span>${ST_NOME[c]}</span>`).join('')}<span><span class="chip sm P fp">${CHIP.P}</span>Fora da programação</span><span><span class="chip sm R ft">${CHIP.R}</span>Com foto · <span class="fotob">${I.cam}<span class="num">n</span></span> abre as fotos</span>${docs.some(d => d.dx && Object.keys(d.dx).length) ? `<span><span class="chip sm D">${CHIP.D}</span>${ST_NOME.D}</span>` : ''}${ferSem.some(Boolean) ? `<span><span class="chip sm F">${CHIP.F}</span>Feriado sem operação (não conta)</span>` : ''}<span class="muted">Linha do local: ✓ concluído · ✕ com não feitas · ! atrasado · 1/3 em andamento · % = executado até hoje</span><span class="muted">${canEdit(area === 'TODAS' ? null : area) || isAdmin() ? 'Toque no local para ver as atividades · toque num dia do local para abrir o checklist no Apontar' : 'Somente leitura · toque no local para ver as atividades e num ✕ para ver a justificativa'}</span></div></details>`;
  if (ferSem.some(Boolean)) h += `<p class="ferav">${DAYS.map((d, k) => (ferSem[k] ? `<b>${d} ${ddmm(add(UI.ini, k))} · Feriado · ${esc(ferSem[k])}</b>` : '')).filter(Boolean).join(' · ')} — dia sem operação: as atividades programadas não contam como programadas nem como atrasadas.</p>`;
  const q = UI.q.trim().toLowerCase();
  // Rota → local/equipamento → atividades (a mesma lógica do Apontar: o local é a unidade; execução = feitas ÷ previstas).
  const grupos = new Map();
  for (const doc of docs) doc.ids.forEach((id, i) => {
    const p = PL.get(id); if (!p) return;
    if (rotaSel !== 'TODAS' && p.rota !== rotaSel) return; if (UI.tipo !== 'TODOS' && p.tipo !== UI.tipo) return;
    if (q && !(p.id + ' ' + p.local + ' ' + p.ativ).toLowerCase().includes(q)) return;
    const key = doc.area + '|' + p.rota;
    if (!grupos.has(key)) grupos.set(key, { area: doc.area, rota: p.rota, doc, locais: new Map() });
    const lnome = String(p.local || '').trim() || 'Sem local'; const lk = key + '|' + lnome.toUpperCase();
    const ls = grupos.get(key).locais; if (!ls.has(lk)) ls.set(lk, { key: lk, local: lnome, rows: [] });
    ls.get(lk).rows.push({ doc, i, p });
  });
  // Só com pendência: fica o local que tem alguma atividade a fazer até hoje (o local inteiro, para o líder ver o checklist todo).
  const atrasou = r => [...r.doc.d[r.i]].some((c, k) => c === 'P' && add(r.doc.ini, k) <= TODAY);
  if (UI.soPend) for (const [key, g] of grupos) { for (const [lk, l] of g.locais) if (!l.rows.some(atrasou)) g.locais.delete(lk); if (!g.locais.size) grupos.delete(key); }
  if (!grupos.size) return h + `<div class="card"><div class="empty">Nenhuma atividade com esses filtros nesta semana.${UI.q || UI.soPend || rotaSel !== 'TODAS' || UI.tipo !== 'TODOS' ? ' <button class="btn sm" data-act="limparProg">Limpar filtros</button>' : ''}</div></div>`;
  const tk = DAYS.map((_, k) => add(UI.ini, k) === TODAY);
  const ate = DAYS.map((_, k) => add(UI.ini, k) <= TODAY); // a execução conta só os dias até hoje (o futuro não pesa)
  const codDia = (rs, k) => rs.map(r => r.doc.d[r.i][k]);
  const execAte = rs => resumoExec(DAYS.flatMap((_, k) => (ate[k] ? codDia(rs, k) : [])));
  const PILL = { ok: 'ok', atencao: 'warn', critico: 'bad' };
  const pctPill = r => (r.pct == null ? '<span class="pill neu">—</span>' : `<span class="pill ${PILL[r.faixa]} num" title="Execução até hoje: ${r.feitas} de ${r.prev} feitas">${r.pct}%</span>`);
  for (const g0 of grupos.values()) { const rs = [...g0.locais.values()].flatMap(l => l.rows); g0.n = rs.length; g0.ex = execAte(rs); g0.A = 0; for (const r of rs) for (let k = 0; k < 7; k++) if (st(r.doc, r.i, k) === 'A') g0.A++; }
  // Rotas recolhidas: cada rota mostra o resumo; o detalhe abre ao tocar. Com busca ou uma rota escolhida, abre tudo.
  const tudoAberto = !!q || rotaSel !== 'TODAS' || grupos.size === 1;
  const abertas = new Set(UI.progAbertas || []);
  const aberto = key => tudoAberto || abertas.has(key);
  const locAbertos = new Set(UI.progLocais || []);
  const locAberto = l => !!q || locAbertos.has(l.key);
  const cabGrupo = (key, x) => { const tag = tudoAberto ? 'div' : 'button'; return `<${tag} class="pgrp${aberto(key) ? ' on' : ''}" ${tudoAberto ? '' : `type="button" data-pgrp="${esc(key)}" aria-expanded="${aberto(key)}"`}>${tudoAberto ? '' : '<svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>'}<span class="pg-t"><b>${esc(x.rota)}</b><small>${area === 'TODAS' ? AREA_S[x.area] + ' · ' : ''}${x.locais.size} ${x.locais.size === 1 ? 'local' : 'locais'} · ${x.n} ${x.n === 1 ? 'atividade' : 'atividades'}</small></span><span class="pres num"${x.ex.pct == null ? '' : ` title="${x.ex.pct}% executado · ${x.ex.feitas} de ${x.ex.prev} até hoje"`}>${x.ex.pct == null ? 'nada previsto até hoje' : `<span class="pbar fx-${x.ex.faixa}" aria-hidden="true"><i style="width:${Math.min(100, x.ex.pct)}%"></i></span><strong class="fx-${x.ex.faixa}">${x.ex.pct}%</strong>`}${x.A ? ` · <span class="atr">${x.A} atrasada${x.A > 1 ? 's' : ''}</span>` : ''}</span></${tag}>`; };
  if (!tudoAberto) h += `<div class="row-gap pgtool"><button class="btn sm" data-act="progTodas">${abertas.size ? 'Recolher todas' : 'Abrir todas'}</button><span class="muted small">${grupos.size} rotas · toque numa rota para ver os locais</span></div>`;
  // Lista corrida: rota, local e (com o local aberto) as atividades dele.
  const linhas = [];
  for (const [key, x] of grupos) { linhas.push({ rota: key }); if (!aberto(key)) continue; for (const l of x.locais.values()) { linhas.push({ loc: l, g: x }); if (locAberto(l)) for (const r of l.rows) linhas.push({ r }); } }
  const chip = (doc, i, k) => { const c = st(doc, i, k); const m = doc.m[doc.ids[i] + '|' + k]; const fp = doc.fp && doc.fp[doc.ids[i] + '|' + k]; const nf = fotosDaCel(doc, doc.ids[i], k); return `<button class="chip ${c}${fp ? ' fp' : ''}${nf ? ' ft' : ''}" data-cell="${esc(doc.id)}|${i}|${k}" aria-label="${DAYS[k]}: ${c === 'F' ? 'Feriado · ' + esc(doc.fe[doc.ids[i] + '|' + k]) : ST_NOME[c]}${nf ? ` · ${nf} foto${nf > 1 ? 's' : ''}` : ''}" title="${DAYS[k]} ${ddmm(diasDe(doc)[k])} · ${c === 'F' ? 'Feriado · ' + esc(doc.fe[doc.ids[i] + '|' + k]) + ' (sem operação, não conta)' : ST_NOME[c]}${m ? ' · ' + esc(m) : ''}${fp ? ' · fora da programação' + (textoFP(fp) ? ': ' + esc(textoFP(fp)) : '') : ''}${nf ? ` · ${nf} foto${nf > 1 ? 's' : ''}` : ''}">${CHIP[c]}</button>`; };
  // Dia do local: a situação do checklist do local naquele dia; quem aponta abre o checklist no Apontar.
  const chipLocal = (l, g, k) => {
    const rs = l.rows; const doc = rs[0].doc;
    if (rs.every(r => st(doc, r.i, k) === 'F')) return `<span class="chip F" title="${DAYS[k]} · Feriado · sem operação">${CHIP.F}</span>`;
    const passou = add(UI.ini, k) < TODAY; const r = resumoExec(codDia(rs, k), passou); const c = chipDoLocal(r, passou);
    const tit = `${DAYS[k]} ${ddmm(add(UI.ini, k))} · ${esc(l.local)} · ${r.prev ? `${({ vazio: 'Sem programação', afazer: 'A fazer', atrasado: 'Atrasado', andamento: 'Em andamento', concluido: 'Concluído', fechado: 'Concluído com não feitas' })[r.situ]} · ${r.feitas} de ${r.prev} feitas` : 'Sem programação'}`;
    if (!r.prev && !rs.some(x => x.doc.d[x.i][k] === 'E')) return `<span class="chip X" title="${tit}">${c.t}</span>`;
    return canEdit(g.area) ? `<button class="chip ${c.c} lchip" data-go="apontar" data-aplocal="${esc(g.area + '|' + g.rota + '|' + k + '|' + l.local)}" title="${tit} · abrir o checklist no Apontar" aria-label="${tit}, abrir o checklist">${c.t}</button>` : `<span class="chip ${c.c} lchip" title="${tit}">${c.t}</span>`;
  };
  const cabLocal = (l, compacto) => { const ex = execAte(l.rows); const on = locAberto(l); const n = l.rows.length; const tag = q ? 'div' : 'button'; return `<${tag} class="lgrp${on ? ' on' : ''}"${q ? '' : ` type="button" data-plocal="${esc(l.key)}" aria-expanded="${on}"`}>${q ? '' : '<svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>'}<span class="lg-t"><b>${esc(l.local)}</b><small>${n} ${n === 1 ? 'atividade' : 'atividades'}${compacto ? '' : ' · toque para ver'}</small></span>${pctPill(ex)}</${tag}>`; };
  // Fotos da atividade na semana: 📷n (abre as fotos do dia; com vários dias, escolhe o dia).
  const fotoBtn = (doc, i) => { const n = fotosSemana(doc, i); return n ? ` <button type="button" class="fotob" data-act="verFotosSem" data-k="${esc(doc.id)}|${i}" aria-label="Ver ${n} foto${n > 1 ? 's' : ''} da semana" title="Fotos da semana">${I.cam}<span class="num">${n}</span></button>` : ''; };
  const LIM = UI.more || (isMobile() ? 80 : 250); // o resto aparece em "Mostrar mais" (abre mais rápido)
  const shown = linhas.slice(0, LIM);
  if (isMobile()) {
    h += '<div class="mlist">';
    for (const x of shown) {
      if (x.rota) { h += cabGrupo(x.rota, grupos.get(x.rota)); continue; }
      if (x.loc) { h += `<div class="mcard lcardp">${cabLocal(x.loc, true)}<div class="days">${DAYS.map((d, k) => `<div>${DL[k]}${chipLocal(x.loc, x.g, k)}</div>`).join('')}</div></div>`; continue; }
      const { doc, i, p } = x.r;
      h += `<div class="mcard msub"><div><div class="t">${esc(p.ativ)}</div></div><div class="row-gap"><span class="tag">${esc(p.tipo)}</span><span class="mono muted">${p.id}</span>${fotoBtn(doc, i)}</div><div class="days">${DAYS.map((d, k) => `<div>${DL[k]}${chip(doc, i, k)}</div>`).join('')}</div></div>`;
    }
    h += '</div>';
  } else {
    // Cabeçalho das colunas só quando alguma rota está aberta (com tudo fechado ele não diz nada).
    const algumaAberta = [...grupos.keys()].some(aberto);
    h += `<div class="card"><div class="tw"><table class="progtab">${!algumaAberta ? '' : `<thead><tr><th>ID</th><th>Local / equipamento</th><th>Atividade</th><th>Tipo</th>${DAYS.map((d, k) => `<th class="c ${tk[k] ? 'today' : ''}${ferSem[k] ? ' fer' : ''}"${ferSem[k] ? ` title="Feriado · ${esc(ferSem[k])} · sem operação"` : ''}>${d}<br><span class="thd">${ddmm(add(UI.ini, k))}</span>${ferSem[k] ? '<br><span class="thf">feriado</span>' : ''}</th>`).join('')}</tr></thead>`}<tbody>`;
    for (const x of shown) {
      if (x.rota) { h += `<tr class="grp"><td colspan="11">${cabGrupo(x.rota, grupos.get(x.rota))}</td></tr>`; continue; }
      if (x.loc) { h += `<tr class="lrow"><td colspan="4">${cabLocal(x.loc)}</td>${DAYS.map((_, k) => `<td class="c ${tk[k] ? 'today' : ''}">${chipLocal(x.loc, x.g, k)}</td>`).join('')}</tr>`; continue; }
      const { doc, i, p } = x.r;
      h += `<tr class="lsub"><td class="mono muted">${p.id}</td><td><div class="loc muted" title="${esc(p.local)}">${esc(p.local)}</div></td><td>${esc(p.ativ)}${fotoBtn(doc, i)}</td><td><span class="tag">${esc(p.tipo)}</span></td>${DAYS.map((_, k) => `<td class="c ${tk[k] ? 'today' : ''}">${chip(doc, i, k)}</td>`).join('')}</tr>`;
    }
    h += '</tbody></table></div></div>';
  }
  if (linhas.length > shown.length) h += `<button class="btn center" data-act="more" data-n="${LIM + 400}">Mostrar mais ${Math.min(400, linhas.length - shown.length)} de ${linhas.length - shown.length}</button>`;
  return h;
}

/* ---------------- PENDÊNCIAS ---------------- */
export function vPend() {
  const area = myArea() || UI.area;
  const at = atrasadasAll(area);
  const byR = new Map();
  for (const x of at) { const p = PL.get(x.doc.ids[x.i]); if (!p) continue; const key = x.doc.area + '|' + p.rota; if (!byR.has(key)) byR.set(key, []); byR.get(key).push(x); }
  const lista = [...byR.entries()].sort((a, b) => b[1].length - a[1].length);
  let h = '';
  if (myAreas().length > 1) h += `<div class="filters">${selMinhaArea('fArea')}</div>`;
  if (!myArea()) h += `<div class="filters"><label class="sel"><span>Área</span><select class="in" id="fArea"><option value="TODAS">Todas as áreas</option>${AREAS.map(a => `<option value="${a}" ${a === UI.area ? 'selected' : ''}>${AREA_S[a]}</option>`).join('')}</select></label></div>`;
  // Visual padrão (29/12/2026): 4 números do topo, tabela e tela vazia de ui/padrao.js.
  const det = t => `<span>${esc(t)}</span>`;
  const n7 = at.filter(x => x.dt >= add(TODAY, -7)).length;
  h += indicadores([
    { rotulo: 'Atrasadas', valor: n0(at.length), situacao: at.length ? 'critico' : 'ok', variacao: det(at.length ? 'Sem apontamento' : 'Tudo apontado') },
    { rotulo: 'Rotas com atraso', valor: n0(lista.length), situacao: lista.length ? 'atencao' : 'ok', variacao: det(lista.length ? 'Mostradas abaixo' : 'Nenhuma') },
    { rotulo: 'Últimos 7 dias', valor: n0(n7), situacao: n7 ? 'atencao' : 'ok', variacao: det('Atrasos recentes') },
    { rotulo: 'Mais antiga', valor: at.length ? ddmm(at[0].dt) : '—', variacao: det('Últimos 60 dias') }
  ]) + `<p class="muted small m0">Considera os últimos 60 dias (a mesma conta do menu). Sem apontamento, a atividade conta como atrasada; marque o que foi feito ou justifique o que não foi.</p>`;
  // Esquecidas: o mesmo local "não feito" ou sem apontar nas últimas 3 vezes em que estava programado (contas/hoje.js).
  { const esq = esquecidas(DB.cache.semanas, { areas: area && area !== 'TODAS' ? [area] : null, hoje: TODAY });
    if (esq.length) h += `<div class="card"><header><h2>Esquecidas · ${ESQUECIDA_VEZES} vezes seguidas sem fazer (${esq.length})</h2><p>O mesmo local e atividade ficou não realizado ou sem apontar nas últimas ${ESQUECIDA_VEZES} vezes em que estava programado. O supervisor recebe aviso às 8h.</p></header><div class="body">${tabela([{ t: 'Rota' }, { t: 'Local · atividade' }, { t: 'Dias', n: true }], esq.slice(0, 40).map(e => { const p = PL.get(e.pid) || {}; return [`${esc(title(p.rota || '—'))}${area === 'TODAS' ? ` <span class="muted small">${esc(AREA_S[e.area] || e.area)}</span>` : ''}`, `${p.local ? esc(p.local) + ' · ' : ''}${esc(p.ativ || e.pid)}`, `<span class="small">${e.dts.map(ddmm).join(', ')}</span>`]; }), { rotulo: 'Atividades esquecidas' })}</div></div>`; }
  if (!at.length) h += vazio('Tudo apontado', 'Nenhuma atividade atrasada nos últimos 60 dias.');
  h += '<div class="grid2"><div class="stackcol">';
  for (const [key, xs] of lista.slice(0, 12)) {
    const [a, r] = key.split('|'); const ed = canEdit(a);
    // Uma rota por seção: no celular começa fechada (só o nome e quantas atrasadas), no computador aberta (ui/dobra.js).
    h += `<details class="card dobra" data-dobra="pend:${esc(key)}"${abre('pend:' + key)}><summary><h2>${esc(r)}</h2><p>${AREA_S[a]} · ${xs.length} atrasada${xs.length > 1 ? 's' : ''}</p></summary><div class="body">${ed ? `<div class="row-gap pendrota">${UI.confirm === 'rota:' + key ? `<span class="confirm">Marcar todas como feitas? <button class="btn pri" data-act="rotaok" data-k="${esc(key)}">Confirmar</button><button class="btn" data-act="cancel">Cancelar</button></span>` : `<button class="btn" data-act="askRota" data-k="${esc(key)}">✓ Todas feitas</button>`}</div>` : ''}<div class="plist">
    ${xs.slice(0, (UI.pendTodas || []).includes(key) ? xs.length : 6).map(x => { const p = PL.get(x.doc.ids[x.i]); return `<div class="pitem"><div class="minw"><div class="t">${esc(p.ativ)}</div><div class="l">${DAYS[x.k]} ${ddmm(x.dt)} · ${esc(p.local)}</div></div>${ed ? `<div class="bt"><button class="ok-btn sm" data-pend="${esc(x.doc.id)}|${x.i}|${x.k}|R" aria-label="Realizada">✓</button><button class="no-btn sm" data-pend="${esc(x.doc.id)}|${x.i}|${x.k}|N" aria-label="Não realizada">✕</button></div>` : ''}</div>`; }).join('')}
    ${xs.length > 6 ? `<div class="pitem"><span class="muted">${(UI.pendTodas || []).includes(key) ? `${xs.length} nesta rota` : `+ ${xs.length - 6} nesta rota`}</span><button class="btn" data-act="pendTodas" data-k="${esc(key)}">${(UI.pendTodas || []).includes(key) ? 'Mostrar menos' : 'Ver todas'}</button></div>` : ''}
    </div></div></details>`;
  }
  h += '</div>';
  const mot = {}; for (const d of docsFor({ area })) for (const v of Object.values(d.m)) { const key = motivoBase(v) || 'Outras justificativas (escritas)'; mot[key] = (mot[key] || 0) + 1; }
  const mt = Object.entries(mot).sort((a, b) => b[1] - a[1]); const mx = Math.max(1, ...mt.map(x => x[1]));
  h += `<div class="stackcol"><div class="card"><header><h2>Por que não foi feito</h2><p>Justificativas das não realizadas</p></header><div class="body">${mt.length ? `<div class="bars">${mt.map(([m, n]) => `<div class="barrow mot"><span class="n">${esc(m)}</span><div class="stack clear"><i style="width:${n / mx * 100}%;background:var(--st-nreal)"></i></div><span class="p num">${n}</span></div>`).join('')}</div>` : vazio('Sem justificativas', 'Nenhuma atividade marcada como não realizada no período.')}</div></div>
</div></div>`;
  return h;
}

/* ---------------- FOLHA DO LÍDER ---------------- */
export function vImprimir() {
  // Folha do líder única (08/12/2026): "Programação da semana" (os dias programados) ou "Planejamento (dias em branco)",
  // que era a Folha de planejamento do Gerador de meses (telas/config.js › folhaPlanejamento).
  const selModelo = `<label class="sel"><span>Modelo da folha</span><select class="in" id="fIModelo"><option value="prog">Programação da semana</option><option value="plan" ${UI.iModelo === 'plan' ? 'selected' : ''}>Planejamento (dias em branco)</option></select></label>`;
  if (UI.iModelo === 'plan') return `<div class="filters noprint">${selModelo}</div>` + comModulo('CF', m => m.folhaPlanejamento());
  const area = myArea() || (UI.area === 'TODAS' ? AREAS[0] : UI.area);
  const doc = DB.cache.semanas[area + '|' + UI.ini];
  const rts = rotasDa(area).filter(r => r.carga > 0).map(r => r.rota);
  if (UI.iRota !== 'TODAS' && !rts.includes(UI.iRota)) UI.iRota = 'TODAS';
  const lid = COLABS.find(c => c.area === area && /^L[IÍ]DER/.test(c.funcao || ''));
  const lider = UI.lider || (lid ? title(lid.nome) : '');
  let h = `<div class="filters noprint">
   ${myAreas().length > 1 ? selMinhaArea('fArea', 'Área da folha') : ''}${!myArea() ? `<label class="sel"><span>Área da folha</span><select class="in" id="fArea">${AREAS.map(a => `<option value="${a}" ${a === area ? 'selected' : ''}>${AREA_S[a]}</option>`).join('')}</select></label>` : ''}
   ${selModelo}
   <label class="sel"><span>Rota</span><select class="in" id="fIRota"><option value="TODAS">Todas</option>${rts.map(r => `<option ${r === UI.iRota ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select></label>
   <label class="sel"><span>Líder</span><input class="in" id="fLider" value="${esc(lider)}"></label>
   ${!framed ? `<button class="btn pri" data-act="print" style="align-self:flex-end">${I.print} Imprimir / salvar PDF</button>` : ''}
   ${!framed && !isMobile() ? `<button class="btn" data-act="csv" style="align-self:flex-end" title="A programação da semana, com o que foi feito">${I.dl} Exportar Excel</button>` : ''}
  </div>`;
  if (!doc) return h + '<div class="card"><div class="empty"><b>Semana não gerada.</b><span>A semana aparece aqui depois que o mês dela é gerado em Operação › Gerador de meses.</span></div></div>';
  const items = doc.ids.map((id, i) => ({ i, p: PL.get(id) })).filter(x => x.p && (UI.iRota === 'TODAS' || x.p.rota === UI.iRota) && doc.d[x.i] !== '_______');
  // Uma folha por rota (página própria): o líder preenche a da rota dele, com o próprio cabeçalho e assinaturas.
  const porRota = new Map(); items.forEach(x => { if (!porRota.has(x.p.rota)) porRota.set(x.p.rota, []); porRota.get(x.p.rota).push(x); });
  if (porRota.size > 1) h += `<p class="muted small noprint">${porRota.size} rotas · cada rota sai numa folha separada.</p>`;
  h += '<div class="tw folhas">' + [...porRota.entries()].map(([rota, its]) => `<div class="paper folha"><div class="hd"><div><h3>PROGRAMAÇÃO SEMANAL DE ATIVIDADES</h3><div class="meta"><span><b>Área:</b> ${AREA_S[area]}</span><span><b>Mês:</b> ${monthLabel(doc.mes)}</span><span><b>Semana:</b> ${weekLabel(doc.ini)}</span><span><b>Rota:</b> ${esc(rota)}</span></div><div class="meta"><span class="liderTxt"><b>Líder responsável:</b> ${esc(lider || '_______________________')}</span><span>☐ programado — marque ✓ feito ou ✕ não feito · — sem programação</span></div></div><div class="rt small"><img class="plogo" src="img/dikma-logo.png" alt="Dikma"><br>${esc(SETS[SK].local)}</div></div>
  <table><thead><tr><th>Nº</th><th>Local / equipamento</th><th>Atividade</th>${DAYS.map((d, k) => `<th class="c">${d}<br>${ddmm(add(doc.ini, k))}</th>`).join('')}<th style="width:120px">Observação</th></tr></thead><tbody>
  ${its.map(({ i, p }, j) => `<tr><td class="c">${j + 1}</td><td>${esc(p.local)}</td><td>${esc(p.ativ)}</td>${DAYS.map((_, k) => `<td class="c">${doc.d[i][k] === '_' ? '—' : '<span class="box"></span>'}</td>`).join('')}<td class="obs">${DAYS.map((d, k) => (doc.d[i][k] === 'N' && doc.m[p.id + '|' + k] ? `${d}: ${esc(doc.m[p.id + '|' + k])}` : '')).filter(Boolean).join('; ')}</td></tr>`).join('')}
  </tbody></table><div class="sign"><div>Líder</div><div>Supervisor</div></div></div>`).join('') + '</div>';
  return h;
}
// Área da semana: no Apontar, a que está aberta nele; na Programação e na Folha do líder, a do filtro.
const areaProg = () => (UI.view === 'apontar' && UI.apArea ? UI.apArea : areaScope());
function exportCSV() {
  const area = areaProg(); const rows = [['ÁREA', 'SEMANA', 'ID', 'ROTA', 'LOCAL', 'ATIVIDADE', 'TIPO', ...DAYS, 'JUSTIFICATIVAS']];
  for (const d of docsFor({ ini: UI.ini, area })) d.ids.forEach((id, i) => { const p = PL.get(id); if (!p) return; rows.push([d.area, weekLabel(d.ini), id, p.rota, p.local, p.ativ, p.tipo, ...[...d.d[i]].map(c => ({ P: 'PROGRAMADO', R: 'REALIZADO', N: 'NÃO REALIZADO', E: 'EXTRA', _: '' }[c])), Object.entries(d.m).filter(([k]) => k.startsWith(id + '|')).map(([k, v]) => DAYS[k.split('|')[1]] + ': ' + v).join('; ')]); });
  baixarExcel(`programacao-${SETS[SK].curto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()}-${UI.ini}`, [{ nome: 'Programação ' + dataBR(UI.ini).slice(0, 5).replace('/', '-'), linhas: rows }]).catch(e => toast('Não foi possível exportar: ' + e.message));
}
acoes.limparProg = (t, d) => { UI.q = ''; UI.soPend = false; UI.rota = 'TODAS'; UI.tipo = 'TODOS'; render(); };
acoes.progTodas = (t, d) => { const area = areaProg(); const ks = new Set(); for (const doc of docsFor({ ini: UI.ini, area })) doc.ids.forEach(id => { const p = PL.get(id); if (p) ks.add(doc.area + '|' + p.rota); }); UI.progAbertas = (UI.progAbertas || []).length ? [] : [...ks]; render(); };
acoes.aprv = (t, d) => { const x = achaAprov(d.k); if (x && areasAprov().includes(x.doc.area)) { aprovar([x]); toast('Aprovada'); render(); } };
acoes.devl = (t, d) => { const x = achaAprov(d.k); if (x && areasAprov().includes(x.doc.area)) pedirDevolucao(x); };
acoes.aprAba = (t, d) => { UI.aprAba = d.k; UI.confirm = null; render(); };
acoes.aprMais = (t, d) => { const pad = { aprDevN: 30, aprOkN: 40, aprHistN: 60 }[d.k]; if (pad) { UI[d.k] = (UI[d.k] || pad) + pad; render(); } };
acoes.aprFotos = (t, d) => { const x = achaAprov(d.k); if (x) verFotosCel(x.doc, x.i, x.k); };
// Reprovada → o líder corrige: abre o Apontar no dia, na rota e no local da atividade.
acoes.aprCorrigir = (t, d) => { const x = achaAprov(d.k); if (!x || !canEdit(x.doc.area)) return; UI.ini = x.doc.ini; UI.mes = x.doc.mes || UI.mes; UI.apPer = 'dia'; UI.apArea = x.doc.area; UI.aRota = x.p.rota; UI.aRotaPor = { ...(UI.aRotaPor || {}), [x.doc.area]: x.p.rota }; UI.dia = x.k; UI.apLocal = String(x.p.local || '').trim() || 'Sem local'; UI.apRasc = null; UI.confirm = null; render(); scrollTo(0, 0); };
acoes.aprvGrupo = (t, d) => { const [dt, a, r] = d.k.split('|'); const xs = listaAprov(areasAprov().filter(z => z === a)).filter(x => x.dt === dt && x.p.rota === r); aprovar(xs); toast(`${xs.length} aprovada${xs.length > 1 ? 's' : ''}`); render(); };
// Aprovar o dia: tudo o que espera aprovação naquele dia, nas áreas que a pessoa aprova (respeita o filtro de área).
const areasDoFiltro = () => { const m = areasAprov(); return m.includes(UI.aprArea) ? [UI.aprArea] : m; };
acoes.aprvDia = (t, d) => { const xs = listaAprov(areasDoFiltro()).filter(x => x.dt === d.k); aprovar(xs); toast(`${xs.length} aprovada${xs.length > 1 ? 's' : ''} em ${ddmm(d.k)}`); render(); };
acoes.aprDia = (t, d) => { const l = UI.aprDiasAbertos || [...document.querySelectorAll('[data-act="aprDia"][aria-expanded="true"]')].map(b => b.dataset.k); UI.aprDiasAbertos = l.includes(d.k) ? l.filter(x => x !== d.k) : [...l, d.k]; render(); };
acoes.aprMaisDias = (t, d) => { UI.aprDias = (UI.aprDias || 14) + 14; render(); };
acoes.askAprvTudo = (t, d) => { UI.confirm = 'aprvTudo'; render(); };
acoes.aprvTudo = (t, d) => { const xs = listaAprov(areasDoFiltro()); aprovar(xs); UI.confirm = null; toast(`${xs.length} apontamentos aprovados`); render(); };
acoes.aprTodas = (t, d) => { const l = UI.aprTodas || []; UI.aprTodas = l.includes(d.k) ? l.filter(x => x !== d.k) : [...l, d.k]; render(); };
acoes.askRota = (t, d) => { UI.confirm = 'rota:' + d.k; render(); };
acoes.rotaok = (t, d) => {
  const [a, r] = d.k.split('|'); const byDoc = new Map();
  for (const x of atrasadasAll(a)) { const p = PL.get(x.doc.ids[x.i]); if (!p || p.rota !== r) continue; if (!byDoc.has(x.doc)) byDoc.set(x.doc, []); byDoc.get(x.doc).push(localChange(x.doc, x.i, x.k, 'R')); }
  let n = 0; for (const [doc, ch] of byDoc) { n += ch.length; gravarApont(doc, ch); }
  DB.log(`${r}: ${n} atrasadas marcadas como realizadas`, 'operacao'); UI.confirm = null; toast(`${n} marcadas como realizadas`); render();
};
acoes.csv = (t, d) => { exportCSV(); };
acoes.rotasTodas = (t, d) => { UI.rotasTodas = !UI.rotasTodas; render(); };
acoes.locaisTodos = (t, d) => { UI.locaisTodos = !UI.locaisTodos; render(); };
acoes.pendTodas = (t, d) => { const k = t.dataset.k; const l = UI.pendTodas || []; UI.pendTodas = l.includes(k) ? l.filter(x => x !== k) : [...l, k]; render(); };
