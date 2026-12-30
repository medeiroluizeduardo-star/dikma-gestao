// Tela Apontar: o líder marca o que foi feito no dia (e a justificativa do que não foi).
import { AREA_S, DAYS, MOTIVOS, pd, add, ddmm, weeksOfMonth, monthLabel } from '../contas/cal.js';
import { DB, TODAY, esc, title, $ } from '../nucleo/base.js';
import { PL, COLABS, AREAS, UI, admDe, myAreas, myArea, areaScope, canEdit, podeForaProg, gravarUI } from '../nucleo/estado.js';
import { acoes } from '../nucleo/acoes.js';
import { I } from '../ui/icones.js';
import { st, stats, docsFor, feriadoDe, rotasDa, diasDe, localChange, setSt, tirarFora, areasAprov, areasVerAprov, aprovDe, estAprov, valFotosDe, gravarApont, CHIP, ST_NOME } from '../calc/atividades.js';
import { aprovacaoAtividadesLocal, validacaoFotosLocal } from '../contas/aprovacao.js';
import { curto, movDoDia } from '../calc/presenca.js';
import { partesRota } from '../contas/mover-rota.js';
import { sheet, formSheet, toast } from '../ui/janelas.js';
import { render, desenharLogo, schedule } from '../ui/shell.js';
import { precisaFotos, passoFotos, passoFotosCel, montarFotos, verFotosCel, verFotosLocal, cfgF } from './fotos.js';
import { exigeFoto, fotosDaCel, FASES_FOTO } from '../contas/fotos.js';
import { motivoBase, lerMotivo, montarMotivo, faltaDetalhe, DETALHE_MOTIVO } from '../contas/justificativa.js';
import { resumoExec, agruparLocais, mesmoLocal, fotosDoLocal, SITUACAO } from '../contas/execucao.js';
import { vProg, vAprovar, seloAprov } from './atividades.js';
import { indicadores, vazio } from '../ui/padrao.js';
// Visual padrão (29/12/2026): selos da situação com as etiquetas de ui/padrao.js (cor + texto), no lugar das pílulas antigas.
const ETQ = { ok: 'ok', bad: 'critico', warn: 'atencao', neu: 'neutro', ext: 'info' };
import { ESQUELETO } from '../ui/movimento.js';
import { abrirFora, editarFora } from './fora-prog.js';
import { partesFP, textoFP } from '../contas/fora-prog.js';

/* ---------------- APONTAR ---------------- */
// O líder vê os locais/equipamentos da rota no dia; abre um local, marca no checklist o que foi feito e o que não foi
// (com a justificativa), junta as fotos do local e salva tudo de uma vez. Execução = feitas ÷ previstas (contas/execucao.js).
// Ver por Dia (o checklist), Semana (programado × realizado dos 7 dias, a mesma visão da Programação) ou Mês (semana a semana).
// Área aberta no Apontar (quem vê todas as áreas usa a última escolhida).
export const apArea = () => { const a = areaScope(); return a === 'TODAS' ? (UI.apArea || AREAS[0]) : a; };
// Pendentes de uma área num dia da semana (para escolher a área e a rota que abrem primeiro).
function pendDia(area, k) { const d = DB.cache.semanas[area + '|' + UI.ini]; return d ? d.ids.reduce((n, id, i) => n + (d.d[i][k] === 'P' ? 1 : 0), 0) : 0; }
export function vApontar() {
  // Quem vê todas as áreas não precisa escolher antes: abre na última área usada ou na que tem mais coisa para apontar hoje.
  if (UI.dia == null || UI.dia < 0 || UI.dia > 6) { const t = Math.round((pd(TODAY) - pd(UI.ini)) / 864e5); UI.dia = t >= 0 && t < 7 ? t : 0; }
  let area = areaScope();
  const varias = !myArea() || myAreas().length > 1;
  if (area === 'TODAS') { area = AREAS.includes(UI.apArea) ? UI.apArea : AREAS.slice().sort((a, b) => pendDia(b, UI.dia) - pendDia(a, UI.dia))[0]; }
  if (!AREAS.length) return vazio('Sem áreas com rota', 'Este conjunto ainda não tem áreas com rota. Quando as áreas e rotas forem cadastradas, as atividades aparecem aqui.');
  UI.apArea = area;
  const per = perAp();
  // Aprovação (telas/atividades.js › vAprovar) fica aqui dentro: apontar, conferir e aprovar num lugar só.
  const sa = temAprov() ? seloAprov() : { n: 0 };
  const segPer = `<div class="seg apper" role="tablist" aria-label="Ver as atividades por">${perAps().map(([v, n]) => `<button type="button" role="tab" data-act="apPer" data-k="${v}" aria-selected="${v === per}">${n}${v === 'aprov' && sa.n ? ` <span class="badge num" title="${sa.n} ${sa.txt}">${sa.n > 99 ? "99+" : sa.n}</span>` : ''}</button>`).join('')}</div>`;
  if (per === 'aprov') return segPer + vAprovar();
  const areasLista = myArea() ? myAreas() : AREAS;
  const chipsArea = varias ? `<div class="rchips linha" role="group" aria-label="Área">${areasLista.map(a => { const p = pendDia(a, UI.dia); return `<button class="rchip" data-aparea="${a}" aria-pressed="${a === area}">${AREA_S[a]}${p ? `<span class="c num">${p}</span>` : ''}</button>`; }).join('')}</div>` : '';
  // Melhorias (telas/melhorias.js): registro livre das melhorias da área, com fotos do antes e do depois
  if (per === 'melhorias') return segPer + chipsArea + vMelhorias(area);
  if (per !== 'dia' && !UI.apLocal) return segPer + chipsArea + vApPeriodo(area, per);
  const doc = DB.cache.semanas[area + '|' + UI.ini];
  if (!doc) return segPer + chipsArea + vazio('Semana ainda não gerada', `Esta semana ainda não foi gerada para ${AREA_S[area]}.${admDe('ativ') ? '' : ' O administrador gera os meses em Gerador de meses.'}`, admDe('ativ') ? '<button class="btn sm" data-go="gerador">Abrir o Gerador de meses</button>' : '');
  const k = UI.dia;
  const rts = rotasDa(area).filter(r => r.carga > 0).map(r => r.rota);
  const edit = canEdit(area);
  const cnt = r => doc.ids.reduce((n, id, i) => n + (PL.get(id) && PL.get(id).rota === r && doc.d[i][k] !== '_' ? 1 : 0), 0);
  const pendR = r => doc.ids.reduce((n, id, i) => n + (PL.get(id) && PL.get(id).rota === r && doc.d[i][k] === 'P' ? 1 : 0), 0);
  // Rota: a escolhida antes nesta área; senão a primeira com algo para apontar
  UI.aRotaPor = UI.aRotaPor || {};
  if (UI.aRota && rts.includes(UI.aRota)) UI.aRotaPor[area] = UI.aRota;
  UI.aRota = rts.includes(UI.aRotaPor[area]) ? UI.aRotaPor[area] : (rts.find(r => pendR(r)) || rts[0]);
  UI.aRotaPor[area] = UI.aRota;
  const items = doc.ids.map((id, i) => ({ i, p: PL.get(id) })).filter(x => x.p && x.p.rota === UI.aRota && doc.d[x.i][k] !== '_');
  // Feriado sem operação: as atividades programadas do dia aparecem em cinza, sem botão (feriados.js)
  const fers = doc.ids.map((id, i) => ({ i, p: PL.get(id) })).filter(x => x.p && x.p.rota === UI.aRota && feriadoDe(doc, x.i, k));
  const ferDia = j => { for (const [key, v] of Object.entries(doc.fe || {})) if (v && key.endsWith('|' + j)) return v; return ''; };
  const proxima = rts.find(r => r !== UI.aRota && pendR(r));
  const done = items.filter(x => 'RNE'.includes(doc.d[x.i][k])).length;
  const R = items.filter(x => doc.d[x.i][k] === 'R').length, N = items.filter(x => doc.d[x.i][k] === 'N').length, E = items.filter(x => doc.d[x.i][k] === 'E').length;
  const t = items.length || 1;
  const rRes = resumoExec(items.map(x => doc.d[x.i][k]), add(UI.ini, k) < TODAY);
  const apAqui = areasAprov().includes(area) ? items.filter(x => estAprov(doc, x.i, k) === 'pend').length : 0;
  let h = segPer + chipsArea + `<div class="dayscroll" role="group" aria-label="Dia">${DAYS.map((d, j) => { const dt = add(UI.ini, j); const fd = ferDia(j); return `<button class="dbtn ${dt === TODAY ? 'hoje' : ''}${fd ? ' fer' : ''}" data-dia="${j}" aria-pressed="${j === k}"${fd ? ` title="Feriado · ${esc(fd)}" aria-label="${d} ${dt.slice(8)} · feriado"` : ''}><small>${d}</small><b>${dt.slice(8)}</b></button>`; }).join('')}</div>
  <div class="rchips linha" role="group" aria-label="Rota">${rts.map(r => { const c = cnt(r), p = pendR(r); return `<button class="rchip" data-arota="${esc(r)}" aria-pressed="${r === UI.aRota}">${esc(r)}<span class="c num">${p ? p : c ? '✓' : '—'}</span></button>`; }).join('')}</div>
  <div class="apbar"><div class="row-between"><b>${esc(UI.aRota)}${varias ? ` · ${AREA_S[area]}` : ''} · ${DAYS[k]} ${ddmm(add(UI.ini, k))}</b><span class="muted num">${!items.length && fers.length ? `Feriado · ${esc(ferDia(k))}` : `${rRes.pct == null ? '—' : rRes.pct + '% executado'} · ${done} de ${items.length} apontadas`}</span></div>
  <div class="stack"><i style="width:${R / t * 100}%;background:var(--st-real)"></i><i style="width:${N / t * 100}%;background:var(--st-nreal)"></i><i style="width:${E / t * 100}%;background:var(--st-extra)"></i></div>
  ${edit || podeForaProg(area) ? `<div class="row-gap">${podeForaProg(area) ? `<button class="btn sm" data-act="foraProg">${I.plus} Fora da programação</button>` : ''}${apAqui ? `<button class="btn sm" data-act="aprvGrupo" data-k="${esc(add(UI.ini, k) + '|' + area + '|' + UI.aRota)}">${I.ok} Aprovar ${apAqui}</button>` : ''}</div>` : '<p class="muted small m0">Somente leitura nesta área.</p>'}</div>`;
  if (items.length && done === items.length) h += `<div class="card fimrota"><div class="body row-between"><span><b>Rota concluída.</b>${proxima ? ` Próxima com pendência: ${esc(proxima)} (${pendR(proxima)}).` : ' Nenhuma outra rota pendente neste dia.'}</span>${proxima ? `<button class="btn pri sm" data-arota="${esc(proxima)}">Ir para ${esc(proxima)}</button>` : ''}</div></div>`;
  if (ferDia(k)) h += `<p class="ferav"><b>Feriado · ${esc(ferDia(k))}</b> — dia sem operação. ${fers.length ? `${fers.length === 1 ? 'A atividade programada desta rota não conta' : `As ${fers.length} atividades programadas desta rota não contam`} como atrasada${fers.length === 1 ? '' : 's'} nem pendente${fers.length === 1 ? '' : 's'}.` : 'As atividades programadas não contam como atrasadas nem pendentes.'}</p>`;
  if (!items.length && !fers.length) h += vazio('Nada programado', `Nada programado para esta rota em ${DAYS[k]}.${podeForaProg(area) ? ' Use “Fora da programação” para incluir uma atividade.' : ''}`);
  // extras que o supervisor devolveu (saíram da lista): o líder vê o motivo e registra de novo se for o caso
  const exDev = doc.ids.map((id, i) => ({ i, p: PL.get(id) })).filter(x => x.p && x.p.rota === UI.aRota && doc.d[x.i][k] === '_' && estAprov(doc, x.i, k) === 'dev');
  if (exDev.length) h += `<p class="aviso">${exDev.map(x => { const a = aprovDe(doc, x.p.id, k) || {}; return `Extra reprovada: <b>${esc(x.p.ativ)}</b> — ${esc(a.mot || '')}${a.nome ? ` (${esc(title(curto(a.nome)))})` : ''}`; }).join('<br>')}</p>`;
  // Mover de rota no dia (Escala do dia): quem veio para esta rota e quem saiu dela neste dia (só as aprovadas).
  { const dt = add(UI.ini, k), rk = area + '|' + UI.aRota; const nm = v => { const c = COLABS.find(x => x.id === v.id); return c ? title(curto(c.nome)) : v.id; };
    const mv = movDoDia(dt).filter(v => v.st === 'aprovado' && (v.para === rk || v.de === rk));
    if (mv.length) h += `<p class="aviso">${mv.map(v => v.para === rk ? `<b>${esc(nm(v))}</b> veio da ${esc(partesRota(v.de).rota)} neste dia` : `<b>${esc(nm(v))}</b> foi para a ${esc(partesRota(v.para).rota)} neste dia`).join('<br>')}</p>`; }
  const grupos = agruparLocais(items.map(x => ({ ...x, local: x.p.local })));
  const aberto = UI.apLocal && grupos.find(g => mesmoLocal(g.local, UI.apLocal));
  if (aberto) {
    // Próximo local: o seguinte da lista que ainda tem algo a fazer; senão, o seguinte.
    const ix = grupos.indexOf(aberto); const depois = grupos.slice(ix + 1);
    const prox = depois.find(g => g.itens.some(x => doc.d[x.i][k] === 'P')) || depois[0] || null;
    return vLocal(doc, k, area, aberto, edit, varias, prox);
  }
  if (UI.apRasc) UI.apRasc = null; // saiu do local: o rascunho não salvo fica para trás (a tela já perguntou)
  if (grupos.length) h += `<p class="muted small m0 aplead">${grupos.length === 1 ? '1 local' : `${grupos.length} locais`} nesta rota. Toque no local para abrir o checklist${edit ? ', marcar o que foi feito e juntar as fotos' : ''}.</p>`;
  h += '<div class="lclista">';
  for (const g of grupos) {
    const r = resumoExec(g.itens.map(x => doc.d[x.i][k]), add(UI.ini, k) < TODAY); const sit = SITUACAO[r.situ];
    const nf = fotosDoLocal(g.itens.map(x => fotosDaCel(doc, x.p.id, k)));
    const pend = g.itens.filter(x => estAprov(doc, x.i, k) === 'pend').length, dev = g.itens.filter(x => estAprov(doc, x.i, k) === 'dev').length;
    const ext = g.itens.filter(x => doc.d[x.i][k] === 'E').length;
    const nfp = g.itens.filter(x => doc.fp && doc.fp[x.p.id + '|' + k]).length; const urg = g.itens.some(x => { const f = doc.fp && doc.fp[x.p.id + '|' + k]; return f && f.urg && doc.d[x.i][k] === 'P'; });
    h += `<button type="button" class="lcard ${r.situ === 'afazer' || r.situ === 'vazio' ? 'neu' : r.faixa}${dev ? ' devolvida' : ''}" data-act="apLocal" data-k="${esc(g.local)}" aria-label="${esc(g.local)}: ${r.feitas} de ${r.prev} feitas${r.pct == null ? '' : `, ${r.pct}%`}, ${sit.t}">
      <span class="lc-top"><b>${esc(g.local)}</b>${urg ? '<span class="p-etq critico">urgente</span>' : ''}<span class="p-etq ${ETQ[sit.c]}">${sit.t}</span></span>
      <span class="lc-sub">${r.prev} atividade${r.prev === 1 ? '' : 's'}${ext ? ` · ${ext} extra${ext > 1 ? 's' : ''}` : ''}${nfp ? ` · ${nfp} fora da programação` : ''}${nf ? ` · <span class="lc-foto">${I.cam}<span class="num">${nf}</span></span>` : ''}${pend ? ` · ${pend} aguardando aprovação` : ''}${dev ? ` · <b class="semt">${dev} reprovada${dev > 1 ? 's' : ''}</b>` : ''}</span>
      <span class="lc-bar"><span class="meter"><i style="width:${r.pct || 0}%"></i></span><span class="lc-p num">${r.pct == null ? '—' : r.pct + '%'}</span></span>
      <span class="lc-num num">${r.feitas} feita${r.feitas === 1 ? '' : 's'} · ${r.nao} não feita${r.nao === 1 ? '' : 's'} · ${r.pend} a fazer</span>
    </button>`;
  }
  return h + '</div>';
}
/* ---------------- ver por Semana ou Mês ---------------- */
// Melhorias (telas/melhorias.js) só baixa quando a pessoa abre a aba (não entra na abertura do app).
let ML = null;
function vMelhorias(area) {
  if (ML) return ML.vMelhorias(area);
  import('./melhorias.js').then(m => { ML = m; schedule(); }, () => toast('Não foi possível abrir as Melhorias agora. Confira o sinal e tente de novo.'));
  return ESQUELETO;
}
const PER_AP = [['dia', 'Dia'], ['semana', 'Semana'], ['mes', 'Mês'], ['melhorias', 'Melhorias'], ['aprov', 'Aprovação']];
// Aprovação aparece para quem aprova, quem acompanha e o líder (que só acompanha o que apontou).
const temAprov = () => areasVerAprov().length > 0;
const perAps = () => PER_AP.filter(([v]) => v !== 'aprov' || temAprov());
const perAp = () => (perAps().some(([v]) => v === UI.apPer) ? UI.apPer : 'dia');
// Rota escolhida na Semana e no Mês: uma rota ou 'TODAS' (começa na rota aberta no Dia).
function rotaPer(area, rts) {
  const r = UI.apRotaP === 'TODAS' || rts.includes(UI.apRotaP) ? UI.apRotaP : (rts.includes(UI.aRota) ? UI.aRota : 'TODAS');
  UI.apRotaP = r; return r;
}
function vApPeriodo(area, per) {
  const rts = rotasDa(area).filter(r => r.carga > 0).map(r => r.rota);
  const rota = rotaPer(area, rts);
  const chips = `<div class="rchips linha" role="group" aria-label="Rota">${['TODAS', ...rts].map(r => `<button class="rchip" data-act="apRotaP" data-k="${esc(r)}" aria-pressed="${r === rota}">${r === 'TODAS' ? 'Todas as rotas' : esc(r)}</button>`).join('')}</div>`;
  return chips + (per === 'semana' ? vProg({ area, rota }) : vApMes(area, rota, rts));
}
// Mês: cada linha é uma rota (Todas as rotas) ou um local da rota; cada coluna, uma semana do mês, com a execução até
// hoje (feitas ÷ previstas). Semana que ainda não chegou mostra quantas estão programadas. Tocar abre a semana.
function vApMes(area, rota, rts) {
  const ws = weeksOfMonth(UI.mes);
  const docs = docsFor({ mes: UI.mes, area });
  if (!docs.length) return vazio('Mês ainda não gerado', `${monthLabel(UI.mes)} ainda não foi gerado para ${AREA_S[area]}.`, admDe('ativ') ? '<button class="btn sm" data-go="gerador">Abrir o Gerador de meses</button>' : '');
  const porIni = new Map(docs.map(d => [d.ini, d]));
  const nomeDe = p => (rota === 'TODAS' ? p.rota : String(p.local || '').trim() || 'Sem local');
  const linhas = new Map();
  for (const doc of docs) doc.ids.forEach((id, i) => {
    const p = PL.get(id); if (!p || (rota !== 'TODAS' && p.rota !== rota)) return;
    const nome = nomeDe(p); const key = nome.toUpperCase();
    if (!linhas.has(key)) linhas.set(key, { nome, sem: new Map() });
    const L = linhas.get(key); if (!L.sem.has(doc.ini)) L.sem.set(doc.ini, []);
    L.sem.get(doc.ini).push(doc.d[i]);
  });
  const ordem = rota === 'TODAS' ? [...linhas.values()].sort((a, b) => (rts.indexOf(a.nome) + 1 || 999) - (rts.indexOf(b.nome) + 1 || 999)) : [...linhas.values()];
  const s = stats(docs, { rota });
  const ate = resumoExec(docs.flatMap(d => d.ids.flatMap((id, i) => { const p = PL.get(id); if (!p || (rota !== 'TODAS' && p.rota !== rota)) return []; return [...d.d[i]].filter((c, k) => add(d.ini, k) <= TODAY); })));
  const PILL = { ok: 'ok', atencao: 'warn', critico: 'bad' };
  const celula = (L, ini) => {
    const linhasSem = L.sem.get(ini); if (!porIni.has(ini) || !linhasSem) return '<span class="muted">—</span>';
    const ateHoje = linhasSem.flatMap(l => [...l].filter((c, k) => add(ini, k) <= TODAY));
    const r = resumoExec(ateHoje); const tudo = resumoExec(linhasSem.flatMap(l => [...l]));
    const abre = `${ini}|${rota === 'TODAS' ? L.nome : rota}`;
    const tit = r.prev ? `Semana de ${ddmm(ini)}: ${r.feitas} de ${r.prev} feitas até hoje` : `Semana de ${ddmm(ini)}: ${tudo.prev} programadas`;
    if (!r.prev && !tudo.prev) return '<span class="muted">—</span>';
    return `<button type="button" class="pill ${r.prev ? PILL[r.faixa] : 'neu'} num apmes-c" data-act="apSemana" data-k="${esc(abre)}" title="${esc(tit)}" aria-label="${esc(tit)}, abrir a semana">${r.prev ? `${r.pct}%<small>${r.feitas}/${r.prev}</small>` : `${tudo.prev}<small>prog.</small>`}</button>`;
  };
  const semHoje = ini => TODAY >= ini && TODAY <= add(ini, 6);
  // Até 4 números no topo (visual padrão): executado até hoje, realizadas (de quantas programadas), não realizadas e atrasadas.
  const det = t => `<span>${esc(t)}</span>`;
  let h = indicadores([
    { rotulo: 'Executado até hoje', valor: ate.pct == null ? '—' : String(ate.pct), unidade: ate.pct == null ? '' : '%', situacao: ate.pct == null ? '' : ate.faixa, variacao: det('Feitas ÷ previstas até hoje') },
    { rotulo: 'Realizadas', valor: String(s.R), situacao: 'ok', variacao: det(`de ${s.prog} programadas no mês`) },
    { rotulo: 'Não realizadas', valor: String(s.N), situacao: s.N ? 'critico' : '', variacao: det('Com justificativa') },
    { rotulo: 'Atrasadas', valor: String(s.A), situacao: s.A ? 'atencao' : 'ok', variacao: det('Sem apontamento') }
  ]);
  h += `<p class="muted small m0">${monthLabel(UI.mes)} · ${rota === 'TODAS' ? 'cada linha é uma rota' : 'cada linha é um local da rota'}. Porcentagem = feitas ÷ previstas até hoje. Toque numa semana para ver os dias.</p>`;
  if (!ordem.length) return h + vazio('Nada programado', `Nada programado ${rota === 'TODAS' ? 'nesta área' : 'nesta rota'} em ${monthLabel(UI.mes)}.`);
  h += `<div class="card"><div class="tw"><table class="apmes"><thead><tr><th>${rota === 'TODAS' ? 'Rota' : 'Local / equipamento'}</th>${ws.map(w => `<th class="c${semHoje(w) ? ' today' : ''}">${ddmm(w)}<br><span class="thd">a ${ddmm(add(w, 6))}</span></th>`).join('')}</tr></thead><tbody>`;
  for (const L of ordem) h += `<tr><td><b>${esc(L.nome)}</b></td>${ws.map(w => `<td class="c${semHoje(w) ? ' today' : ''}">${celula(L, w)}</td>`).join('')}</tr>`;
  return h + '</tbody></table></div></div>';
}
acoes.apPer = (t, d) => { if (!perAps().some(([v]) => v === d.k)) return; UI.apPer = d.k; UI.apLocal = null; UI.confirm = null; UI.more = 0; gravarUI(); render(); };
acoes.apRotaP = (t, d) => { UI.apRotaP = d.k; if (d.k !== 'TODAS') { UI.aRota = d.k; UI.aRotaPor = { ...(UI.aRotaPor || {}), [apArea()]: d.k }; } UI.more = 0; render(); };
acoes.apSemana = (t, d) => { const [ini, ...r] = String(d.k).split('|'); UI.ini = ini; UI.apPer = 'semana'; acoes.apRotaP(t, { k: r.join('|') || 'TODAS' }); scrollTo(0, 0); };

/* ---------------- checklist do local ---------------- */
// Rascunho do checklist: o que o líder marcou e ainda não salvou ({ chave, v: {i: R|N|P}, m: {i: motivo}, imgs: [] }).
const chaveLocal = (doc, k, local) => `${doc.id}|${k}|${String(local).trim().toUpperCase()}`;
function rascDe(doc, k, local) {
  const ch = chaveLocal(doc, k, local);
  if (!UI.apRasc || UI.apRasc.chave !== ch) UI.apRasc = { chave: ch, v: {}, m: {}, imgs: [] };
  return UI.apRasc;
}
const efetivo = (doc, k, r, i) => (r.v[i] != null ? r.v[i] : doc.d[i][k]);
const motivoDe = (doc, k, r, i) => (r.m[i] != null ? r.m[i] : doc.m[doc.ids[i] + '|' + k] || '');
// O que mudou em relação ao que está gravado (situação ou justificativa).
function mudancas(doc, k, r) {
  const out = [];
  for (const [si, v] of Object.entries(r.v)) {
    const i = +si; const ant = doc.d[i][k];
    if (ant === 'E' || ant === '_') continue;
    const m = v === 'N' ? motivoDe(doc, k, r, i) : null;
    if (v !== ant || (v === 'N' && m !== (doc.m[doc.ids[i] + '|' + k] || ''))) out.push({ i, v, m });
  }
  return out;
}
const sujo = (doc, k, r) => mudancas(doc, k, r).length > 0 || r.imgs.length > 0;
// Fotos exigidas para salvar o local: quando alguma atividade vai ficar numa situação que pede foto.
function fotosExigidas(doc, k, g, r) {
  const cfg = cfgF(); if (!cfg.obrig || diasDe(doc)[k] < cfg.desde) return 0;
  const pede = g.itens.some(x => { const v = efetivo(doc, k, r, x.i); return 'RN'.includes(v) && exigeFoto(cfg, v, !!(doc.fp && doc.fp[x.p.id + '|' + k])); });
  return pede ? cfg.min : 0;
}
const temFotos = (doc, k, g) => fotosDoLocal(g.itens.map(x => fotosDaCel(doc, x.p.id, k)));
const localAberto = () => {
  const doc = DB.cache.semanas[apArea() + '|' + UI.ini]; const k = UI.dia; if (!doc || !UI.apLocal) return null;
  const itens = doc.ids.map((id, i) => ({ i, p: PL.get(id) })).filter(x => x.p && x.p.rota === UI.aRota && doc.d[x.i][k] !== '_' && mesmoLocal(x.p.local, UI.apLocal));
  return itens.length ? { doc, k, g: { local: itens[0].p.local, itens } } : null;
};
function vLocal(doc, k, area, g, edit, varias, prox) {
  const r = rascDe(doc, k, g.local); const passou = add(UI.ini, k) < TODAY;
  const res = resumoExec(g.itens.map(x => efetivo(doc, k, r, x.i)), passou); const sit = SITUACAO[res.situ];
  const nSalvas = temFotos(doc, k, g); const exig = fotosExigidas(doc, k, g, r); const cfg = cfgF();
  const faltaF = Math.max(0, exig - nSalvas - r.imgs.length); const mud = mudancas(doc, k, r); const dirty = mud.length > 0 || r.imgs.length > 0;
  const pendAp = g.itens.filter(x => efetivo(doc, k, r, x.i) === 'P').length;
  let h = `<div class="apbar lchead"><div class="row-between"><button type="button" class="btn sm ckvoltar" data-act="ckVoltar">← Voltar aos locais</button><span class="p-etq ${ETQ[sit.c]}">${sit.t}</span></div>
    <div><h2 class="lc-tit">${esc(g.local)}</h2><p class="muted small m0">${esc(UI.aRota)}${varias ? ` · ${AREA_S[area]}` : ''} · ${DAYS[k]} ${ddmm(add(UI.ini, k))} · ${res.prev} atividade${res.prev === 1 ? '' : 's'} previstas</p></div>
    <div class="lc-bar ${res.situ === 'afazer' ? '' : res.faixa}"><span class="meter"><i style="width:${res.pct || 0}%"></i></span><span class="lc-p num ${res.situ === 'afazer' ? '' : res.faixa}">${res.pct == null ? '—' : res.pct + '%'}</span></div>
    <p class="muted small m0 num">Execução: ${res.feitas} feita${res.feitas === 1 ? '' : 's'} de ${res.prev} · ${res.nao} não feita${res.nao === 1 ? '' : 's'} · ${res.pend} a fazer</p>
    ${podeForaProg(area) ? `<div class="row-gap"><button type="button" class="btn sm" data-act="foraProgLocal">${I.plus} Fora da programação neste local</button></div>` : ''}
    ${UI.confirm === 'sairLocal' ? `<p class="confirm m0">Sair sem salvar o que você marcou? <button class="btn sm" data-act="ckDescartar">Sair sem salvar</button><button class="btn sm pri" data-act="ckSalvar">Salvar</button></p>` : ''}</div>`;
  h += `<div class="card"><header><h2>Checklist das atividades</h2><p>${edit ? 'Marque ✓ feita ou ✕ não feita (pede a justificativa)' : 'Somente leitura nesta área'}</p>${edit && pendAp ? `<span class="r ckacoes"><button class="btn sm" data-act="ckTudo">${I.ok} Tudo feito</button><button class="btn sm nada" data-act="ckNada"><span aria-hidden="true">✕</span> Nada feito</button></span>` : ''}</header><div class="body"><div class="mlist cklist">`;
  for (const { i, p } of g.itens) {
    const raw = doc.d[i][k]; const v = efetivo(doc, k, r, i); const c = v === 'P' && passou ? 'A' : v; const m = motivoDe(doc, k, r, i);
    const ea = estAprov(doc, i, k); const av = ea ? aprovDe(doc, p.id, k) || {} : null; const fp = doc.fp && doc.fp[p.id + '|' + k];
    const alterada = r.v[i] != null && (v !== raw || (v === 'N' && m !== (doc.m[p.id + '|' + k] || '')));
    const selo = alterada ? ' · <span class="p-etq neutro">não salvo</span>' : ea === 'pend' ? ' · <span class="p-etq neutro">aguardando aprovação</span>' : ea === 'ok' ? ' · <span class="p-etq ok">aprovada</span>' : ea === 'dev' ? ' · <span class="p-etq critico">devolvida</span>' : '';
    h += `<div class="act ${c}${ea === 'dev' && !alterada ? ' devolvida' : ''}"><div class="minw"><div class="t">${esc(p.ativ)}</div><div class="l">${p.tipo ? esc(title(p.tipo)) + ' · ' : ''}<span class="mono">${p.id}</span>${raw === 'E' ? ' · <span class="p-etq info">extra</span>' : ''}${fp ? ` · <span class="p-etq info">fora da programação</span>${fp.urg && v === 'P' ? ' <span class="p-etq critico">urgente</span>' : ''}` : ''}${c === 'A' ? ' · <span class="p-etq atencao">atrasada</span>' : ''}${selo}</div>${fp ? blocoFP(fp, i, k, raw === 'P' && v === 'P' && podeForaProg(area), podeForaProg(area)) : ''}${v === 'N' ? `<div class="m">${m ? `Justificativa: ${esc(m)}` : '<span class="semt">Sem justificativa</span>'}${edit ? ` <button class="btn ghost link" data-act="ckJust" data-k="${i}">${m ? 'editar' : 'justificar'}</button>` : ''}</div>` : ''}${ea === 'dev' && !alterada ? `<div class="m devm">Reprovada${av.nome ? ` por ${esc(title(curto(av.nome)))}` : ''}: ${esc(av.mot || '')}. Confira e aponte de novo.</div>` : ''}</div>
    ${edit ? `<div class="bt">${raw === 'E' ? `<button class="no-btn" data-ap="${i}|${k}|rmE" aria-label="Remover extra" title="Remover extra">✕</button>` : `<button class="ok-btn" data-act="ckR" data-k="${i}" aria-pressed="${v === 'R'}" aria-label="Feita">✓</button><button class="no-btn" data-act="ckN" data-k="${i}" aria-pressed="${v === 'N'}" aria-label="Não feita">✕</button>`}</div>` : `<span class="p-etq ${ETQ[{ R: 'ok', E: 'ok', N: 'bad', A: 'warn' }[c] || 'neu']}">${{ R: 'Feita', E: 'Extra', N: 'Não feita', A: 'Atrasada', P: 'A fazer' }[c] || ST_NOME[c] || ''}</span>`}</div>`;
  }
  h += '</div></div></div>';
  // Fotos do local: valem para todas as atividades do local no dia (guardadas uma vez só).
  const maxNovas = Math.max(0, cfg.max - nSalvas - r.imgs.length);
  // duas validações separadas: as atividades (supervisor) e as fotos (técnico de processo)
  const va = aprovacaoAtividadesLocal(g.itens.map(({ i, p }) => ({ est: estAprov(doc, i, k), a: aprovDe(doc, p.id, k) })));
  const vf = nSalvas ? validacaoFotosLocal(g.itens.filter(({ p }) => fotosDaCel(doc, p.id, k) > 0).map(({ p }) => valFotosDe(doc, p.id, k))) : null;
  const pv = (rot, v) => `<span class="fv-l"><span class="muted">${rot}:</span> <span class="p-etq ${ETQ[v.tom]}">${v.tom === 'ok' ? '✓ ' : ''}${esc(v.texto)}</span></span>`;
  h += `<div class="card"><header><h2>Fotos do local</h2><p>${exig ? `Obrigatória: pelo menos ${exig} foto${exig > 1 ? 's' : ''} do local` : 'Opcional: comprove o local com foto'} · máximo ${cfg.max}</p>${nSalvas ? `<span class="r"><button class="btn sm" data-act="ckVerFotos">${I.cam} Ver as ${nSalvas} salva${nSalvas > 1 ? 's' : ''}</button></span>` : ''}</header><div class="body">
    ${va || vf ? `<p class="m0 small fvalid">${va ? pv('Atividades (supervisor)', va) : ''}${vf ? pv('Fotos (técnico de processo)', vf) : ''}</p>` : ''}
    ${r.imgs.length ? `<div class="sgfotos">${r.imgs.map((f, j) => `<div class="sgfth"><img src="${f.thumb}" alt="Foto nova ${j + 1}"><button type="button" class="btn sm ghost" data-act="ckFotoRm" data-k="${j}" aria-label="Tirar a foto nova ${j + 1}">✕</button>${FASES_FOTO[f.fase] ? `<button type="button" class="ffase ${f.fase}" data-act="ckFotoFase" data-k="${j}" aria-label="Foto nova ${j + 1}: ${FASES_FOTO[f.fase]}. Tocar para trocar" title="Tocar para trocar">${FASES_FOTO[f.fase]}</button>` : ''}</div>`).join('')}</div>` : ''}
    ${edit ? `<div class="row-gap">${maxNovas ? `<button type="button" class="btn" data-act="ckFoto" data-k="antes">${I.cam} Foto do antes</button><button type="button" class="btn" data-act="ckFoto" data-k="depois">${I.cam} Foto do depois</button>` : `<span class="muted small">Chegou ao máximo de fotos.${nSalvas ? ' Para trocar uma, toque em <b>Ver as salvas</b> e use <b>Apagar</b>.' : ''}</span>`}${r.imgs.length ? `<span class="muted small">${r.imgs.length} foto${r.imgs.length > 1 ? 's' : ''} nova${r.imgs.length > 1 ? 's' : ''}: sobe${r.imgs.length > 1 ? 'm' : ''} ao salvar</span>` : ''}</div>` : nSalvas ? '' : '<p class="muted small m0">Nenhuma foto neste local.</p>'}
    ${faltaF && edit ? `<p class="fcont falta m0">Falta${faltaF > 1 ? 'm' : ''} ${faltaF} foto${faltaF > 1 ? 's' : ''} do local para salvar.</p>` : ''}</div></div>`;
  // Barra fixa no pé: Voltar, Salvar e ir para o próximo local (salva antes, se tiver algo marcado).
  const pTxt = prox ? `Próximo: ${prox.local}` : '';
  h += `<div class="lcsalvar"><button type="button" class="btn" data-act="ckVoltar" aria-label="Voltar aos locais da rota">←<span class="lcs-t"> Voltar</span></button>${edit ? `<button type="button" class="btn pri" data-act="ckSalvar"${!dirty || faltaF ? ' disabled' : ''}>Salvar</button>` : ''}${prox ? `<button type="button" class="btn lcprox" data-act="ckProx" data-k="${esc(prox.local)}" title="${esc(pTxt)}" aria-label="${edit && dirty ? 'Salvar e ir para o próximo local' : 'Ir para o próximo local'}: ${esc(prox.local)}"><span class="lcs-t">${edit && dirty ? 'Salvar e próximo' : 'Próximo local'}</span> →</button>` : ''}<span class="muted small lcs-st">${!edit ? '' : dirty ? `${mud.length ? `${mud.length} mudança${mud.length > 1 ? 's' : ''}` : ''}${mud.length && r.imgs.length ? ' e ' : ''}${r.imgs.length ? `${r.imgs.length} foto${r.imgs.length > 1 ? 's' : ''}` : ''} para salvar` : 'Tudo salvo'}${prox ? ` · próximo: <b>${esc(prox.local)}</b>` : ''}</span></div>`;
  return h;
}
const comLocal = f => (t, d) => { const x = localAberto(); if (!x || !canEdit(x.doc.area)) return; const r = rascDe(x.doc, x.k, x.g.local); f(x, r, d); };
// Voltar do celular (ou do navegador): abrir um local entra no histórico; o Voltar fecha o local e mostra a lista.
const marcarLocalHist = () => { const st = history.state || {}; if (!st.loc) history.pushState({ ...st, loc: 1 }, ''); };
const tirarLocalHist = () => { if ((history.state || {}).loc) history.back(); };
function sairDoLocal() { UI.apLocal = null; UI.apRasc = null; UI.confirm = null; render(); tirarLocalHist(); }
const rascSujo = () => { const x = localAberto(); return !!(x && canEdit(x.doc.area) && UI.apRasc && sujo(x.doc, x.k, UI.apRasc)); };
// Chamado pelo Voltar do aparelho (eventos.js). true = ficou no local (há marcações sem salvar: pergunta antes).
export function voltarDoLocal() {
  if (rascSujo()) { history.pushState({ ...(history.state || {}), loc: 1 }, ''); UI.confirm = 'sairLocal'; render(); scrollTo(0, 0); return true; }
  UI.apLocal = null; UI.apRasc = null; UI.confirm = null; return false;
}
acoes.apLocal = (t, d) => { UI.apLocal = d.k; UI.apRasc = null; UI.confirm = null; marcarLocalHist(); render(); scrollTo(0, 0); };
acoes.ckVoltar = () => { if (rascSujo()) { UI.confirm = 'sairLocal'; render(); scrollTo(0, 0); return; } sairDoLocal(); };
acoes.ckDescartar = () => sairDoLocal();
acoes.ckR = comLocal(({ doc, k }, r, d) => { const i = +d.k; r.v[i] = efetivo(doc, k, r, i) === 'R' ? 'P' : 'R'; UI.confirm = null; render(); });
acoes.ckN = comLocal(({ doc, k }, r, d) => {
  const i = +d.k; if (efetivo(doc, k, r, i) === 'N') { r.v[i] = 'P'; UI.confirm = null; render(); return; }
  pedirJustificativa(doc, i, k, m => { r.v[i] = 'N'; r.m[i] = m; UI.confirm = null; render(); }, motivoDe(doc, k, r, i));
});
acoes.ckJust = comLocal(({ doc, k }, r, d) => { const i = +d.k; pedirJustificativa(doc, i, k, m => { r.v[i] = 'N'; r.m[i] = m; render(); }, motivoDe(doc, k, r, i)); });
acoes.ckTudo = comLocal(({ doc, k, g }, r) => { let n = 0; for (const x of g.itens) if (doc.d[x.i][k] !== 'E' && efetivo(doc, k, r, x.i) === 'P') { r.v[x.i] = 'R'; n++; } toast(n === 1 ? '1 atividade marcada como feita · falta salvar' : `${n} atividades marcadas como feitas · falta salvar`); render(); });
// Nada feito: uma justificativa só para todas as atividades ainda a fazer do local. Depois dá para editar cada uma.
acoes.ckNada = comLocal(({ doc, k, g }, r) => {
  const alvo = g.itens.filter(x => doc.d[x.i][k] !== 'E' && efetivo(doc, k, r, x.i) === 'P').map(x => x.i);
  if (!alvo.length) { toast('Não há atividades a fazer neste local'); return; }
  pedirJustificativa(doc, alvo[0], k, m => {
    for (const i of alvo) { r.v[i] = 'N'; r.m[i] = m; }
    UI.confirm = null;
    toast(alvo.length === 1 ? '1 atividade marcada como não feita · falta salvar' : `${alvo.length} atividades marcadas como não feitas · falta salvar`);
    render();
  }, '', { n: alvo.length, local: g.local });
});
acoes.ckFotoRm = comLocal((x, r, d) => { r.imgs.splice(+d.k, 1); render(); });
acoes.ckVerFotos = () => { const x = localAberto(); if (x) verFotosLocal(x.doc, x.g.itens.map(y => y.i), x.k, x.g.local); };
acoes.ckFotoFase = comLocal((x, r, d) => { const f = r.imgs[+d.k]; if (f) f.fase = f.fase === 'antes' ? 'depois' : 'antes'; render(); });
acoes.ckFoto = comLocal(({ doc, k, g }, r, d) => {
  const cfg = cfgF(); const tem = temFotos(doc, k, g) + r.imgs.length; const exig = fotosExigidas(doc, k, g, r);
  passoFotos({ titulo: 'Fotos do local', sub: `<b>${esc(g.local)}</b><br>${esc(UI.aRota)} · ${DAYS[k]} ${ddmm(add(UI.ini, k))}`, cfg: { obrig: true, min: Math.max(1, exig - tem), max: cfg.max }, tem, lote: g.itens.length > 1 ? g.itens.length : 0, rotuloOk: 'Juntar ao local', fase: d && d.k,
    aoConfirmar: imgs => { if (UI.apRasc === r) r.imgs.push(...imgs); render(); }, aoCancelar: () => render() });
});
// Salva o checklist do local aberto. Devolve false quando falta algo (foto ou justificativa) e fica no local.
function salvarLocal({ doc, k, g }, r) {
  const mud = mudancas(doc, k, r);
  if (!mud.length && !r.imgs.length) return true;
  const falta = fotosExigidas(doc, k, g, r) - temFotos(doc, k, g) - r.imgs.length;
  if (falta > 0) { UI.confirm = null; toast(`Falta${falta > 1 ? 'm' : ''} ${falta} foto${falta > 1 ? 's' : ''} do local para salvar`); render(); return false; }
  if (mud.some(x => x.v === 'N' && !x.m)) { toast('Falta a justificativa de uma atividade não feita'); render(); return false; }
  const ch = mud.map(x => localChange(doc, x.i, k, x.v, x.m));
  const fotos = r.imgs.length ? montarFotos(doc, k, g.itens.map(x => x.i), r.imgs, 'R') : null;
  gravarApont(doc, ch, fotos);
  const res = resumoExec(g.itens.map(x => doc.d[x.i][k]), add(UI.ini, k) < TODAY);
  const nR = mud.filter(x => x.v === 'R').length, nN = mud.filter(x => x.v === 'N').length;
  DB.log(`${g.local} · ${UI.aRota} · ${DAYS[k]} ${ddmm(add(UI.ini, k))}: checklist salvo (${nR} feita${nR === 1 ? '' : 's'}, ${nN} não feita${nN === 1 ? '' : 's'}${r.imgs.length ? `, ${r.imgs.length} foto${r.imgs.length > 1 ? 's' : ''}` : ''}) · execução ${res.pct == null ? '—' : res.pct + '%'}`, 'operacao');
  toast(`${g.local}: salvo · execução ${res.pct == null ? '—' : res.pct + '%'}${r.imgs.length ? ` · ${r.imgs.length === 1 ? '1 foto' : r.imgs.length + ' fotos'}` : ''}`);
  desenharLogo();
  return true;
}
acoes.ckSalvar = comLocal((x, r) => { if (!salvarLocal(x, r)) return; sairDoLocal(); scrollTo(0, 0); });
// Próximo local: salva o que foi marcado (se tiver) e abre o próximo sem passar pela lista.
acoes.ckProx = (t, d) => {
  const x = localAberto(); if (!x) return;
  if (canEdit(x.doc.area) && UI.apRasc && !salvarLocal(x, rascDe(x.doc, x.k, x.g.local))) return;
  UI.apLocal = d.k; UI.apRasc = null; UI.confirm = null; marcarLocalHist(); render(); scrollTo(0, 0);
};
acoes.ferInfo = (t, d) => { const doc = DB.cache.semanas[apArea() + '|' + UI.ini]; const [i, k] = String(d.k).split('|').map(Number); if (doc && doc.ids[i]) cellMenu(doc, i, k); };
const chipIc = c => `<span class="chip ${c}">${CHIP[c]}</span>`;
export function cellMenu(doc, i, k) {
  const p = PL.get(doc.ids[i]); const raw = doc.d[i][k]; const c = st(doc, i, k);
  const sub = `${esc(p.rota)} · ${DAYS[k]} ${ddmm(add(doc.ini, k))}<br>${esc(p.local)}`;
  const fp = doc.fp && doc.fp[p.id + '|' + k]; const pf = podeForaProg(doc.area);
  // Dia sem programação: coordenador, supervisor e líder da área podem incluir a atividade fora da programação.
  if (raw === '_') {
    if (c === 'D') { toast('Dispensada na limpeza de dados: não conta como programada nem como pendência'); return; }
    if (c === 'F') {
      const info = { t: `Feriado · ${feriadoDe(doc, i, k)}`, d: 'Dia sem operação: a atividade não conta como programada, atrasada nem pendente', ic: chipIc('F'), larga: true };
      if (pf) return sheet(p.ativ, sub, [info, { t: 'Incluir fora da programação', d: 'Se houve operação nesta atividade: entra como "a fazer" e o líder aponta', v: 'FP', ic: chipIc('P') }], o => { if (o.v === 'FP') abrirFora(doc, k, p.rota, { local: p.local, pre: [i] }); });
      return sheet(p.ativ, sub, [info], () => {}, { fechar: 'Fechar' });
    }
    if (pf) return sheet(p.ativ, sub, [{ t: 'Incluir fora da programação', d: 'Entra no dia como "a fazer"; o líder aponta se foi feita', v: 'FP', ic: chipIc('P') }], () => abrirFora(doc, k, p.rota, { local: p.local, pre: [i] }));
    toast('Não programada neste dia'); return;
  }
  // Quem só acompanha (somente leitura, ou outra área) não aponta, mas vê por que a atividade não foi feita.
  if (!canEdit(doc.area)) {
    if (fp && pf) return sheet(p.ativ, sub + subFP(fp), [...(raw === 'P' ? [{ t: 'Tirar da programação', d: 'O líder ainda não apontou', v: 'rmFP', ic: chipIc('X') }] : []), { t: 'Editar os detalhes', d: 'Motivo, quem pediu, horário, o que fazer', v: 'edFP', larga: true }], x => (x.v === 'rmFP' ? tirarFora(doc, i, k) : editarFora(doc, i, k)));
    if (fp && !fotosDaCel(doc, p.id, k) && c !== 'N') return sheet(p.ativ, sub + subFP(fp), [{ t: ST_NOME[c], d: 'Seu perfil só acompanha esta área', ic: chipIc(c), larga: true }], () => {}, { fechar: 'Fechar' });
    if (fotosDaCel(doc, p.id, k)) return verFotosCel(doc, i, k);
    if (c !== 'N') { toast(`${ST_NOME[c]} · seu perfil só acompanha esta área`); return; }
    const m = doc.m[p.id + '|' + k];
    return sheet(p.ativ, sub, [{ t: m || 'Sem justificativa registrada', d: 'Justificativa de por que não foi feita', ic: chipIc('N'), larga: true }], () => {}, { fechar: 'Fechar' });
  }
  const o = raw === 'E'
    ? [{ t: 'Remover extra', d: 'Registro antigo de atividade extra', v: '_', ic: chipIc('X') }]
    : [{ t: 'Realizado', v: 'R', ic: chipIc('R'), cur: raw === 'R' }, { t: 'Não realizado', d: 'Pede a justificativa', v: 'N', ic: chipIc('N'), cur: raw === 'N' }, { t: 'Programado', d: c === 'A' ? 'Continua atrasado' : 'Sem apontamento', v: 'P', ic: chipIc(c === 'A' ? 'A' : 'P'), cur: raw === 'P' },
      ...(fp && raw === 'P' && pf ? [{ t: 'Tirar da programação', d: 'Foi incluída fora da programação', v: 'rmFP', ic: chipIc('X') }] : []),
      ...(fp && pf ? [{ t: 'Editar os detalhes', d: 'Motivo, quem pediu, horário, o que fazer', v: 'edFP', larga: true }] : [])];
  const nf = fotosDaCel(doc, p.id, k);
  if (nf || 'RNE'.includes(raw)) o.push({ t: nf ? `Ver as fotos (${nf})` : 'Adicionar foto', d: nf ? 'Miniaturas; toque para ver grande' : exigeFoto(cfgF(), raw, !!fp) ? 'Esta atividade está sem foto' : 'Opcional: se quiser, comprove com foto', v: 'FOTOS', ic: `<span class="chip P fotoic">${I.cam}</span>`, larga: true });
  sheet(p.ativ, fp ? sub + subFP(fp) : sub, o, x => (x.v === 'rmFP' ? tirarFora(doc, i, k) : x.v === 'edFP' ? editarFora(doc, i, k) : x.v === 'FOTOS' ? verFotosCel(doc, i, k) : apply(doc, i, k, x.v)));
}
// Justificativa de por que a atividade não foi feita: um motivo da lista ou escrito pela pessoa (obrigatória).
// lote = { n, local }: a mesma justificativa vale para n atividades do local (botão Nada feito).
export function pedirJustificativa(doc, i, k, ok, agora, lote) {
  const p = PL.get(doc.ids[i]); const atual = agora != null ? agora : doc.m[p.id + '|' + k] || '';
  const base = motivoBase(atual);
  const nome = lote ? `${lote.n} ${lote.n === 1 ? 'atividade' : 'atividades'} · ${esc(lote.local)}` : esc(p.ativ);
  const sub = `${lote ? `<b>Vale para ${nome}</b>` : nome} · ${esc(p.rota)} · ${DAYS[k]} ${ddmm(add(doc.ini, k))}${atual ? `<br>Agora: <b>${esc(atual)}</b>` : ''}${lote ? '<br>Depois dá para editar cada uma.' : ''}`;
  const de = t => (DETALHE_MOTIVO[t] ? DETALHE_MOTIVO[t].campos.map(c => c.rot).join(' e ') : '');
  const voltar = () => pedirJustificativa(doc, i, k, ok, agora, lote);
  sheet('Por que não foi feita?', sub, [...MOTIVOS.map(t => ({ t, d: de(t) ? `Pede: ${de(t).toLowerCase()}` : '', cur: t === base })), { t: 'Escrever a justificativa…', d: 'Explique com as suas palavras', outro: true, larga: true, cur: !!atual && !base }], o => {
    // Motivo que pede detalhe: o líder escreve (obrigatório). "Voltar" retorna à lista de motivos.
    if (!o.outro && DETALHE_MOTIVO[o.t]) {
      const d = DETALHE_MOTIVO[o.t]; const v0 = base === o.t ? lerMotivo(atual) : {};
      formSheet(d.titulo, `<b>${esc(o.t)}</b> · ${nome}`, d.campos.map(c => `<label class="sel"><span>${esc(c.rot)} <b class="obr" aria-hidden="true">*</b></span><input class="in" id="jsd_${c.k}" maxlength="${c.max}" autocomplete="off" placeholder="${esc(c.ex)}" value="${esc(v0[c.k] || '')}"></label>`).join('') + '<p class="muted small m0">Obrigatório. Aparece na Aprovação, nos resumos e no Excel.</p>', 'Salvar', async () => {
        const v = {}; for (const c of d.campos) v[c.k] = ($('jsd_' + c.k).value || '');
        const falta = faltaDetalhe(o.t, v); if (falta) throw new Error(falta);
        ok(montarMotivo(o.t, v));
      }, { cancelarTxt: '← Voltar', aoCancelar: voltar });
      return;
    }
    if (!o.outro) return ok(o.t);
    formSheet('Justificativa', nome, `<label class="sel"><span>Por que não foi feita</span><textarea class="in" id="jsTxt" rows="6" maxlength="500" placeholder="Ex.: caminhão de vácuo quebrado desde as 8h">${base ? '' : esc(atual)}</textarea></label><p class="muted small m0"><span id="jsCont">0</span> de 500 caracteres. O supervisor vê na Aprovação.</p>`, 'Salvar', async () => {
      const t = ($('jsTxt').value || '').replace(/\s+/g, ' ').trim(); if (t.length < 5) throw new Error('Escreva a justificativa (pelo menos 5 letras).');
      ok(t);
    }, { cancelarTxt: '← Voltar', aoCancelar: voltar });
    { const t = $('jsTxt'), n = $('jsCont'); if (t && n) { const f = () => { n.textContent = t.value.length; }; t.addEventListener('input', f); f(); } }
  }, { grade: false });
}
// fotos: já escolhidas no passo de fotos. Situação que exige foto abre o passo ANTES de concluir; cancelar não marca.
export function apply(doc, i, k, v, motivo, fotos) {
  if (v === 'N' && !motivo) return pedirJustificativa(doc, i, k, m => apply(doc, i, k, 'N', m));
  // cancelar: o botão marcado na hora (eventos.js) volta a mostrar a situação gravada
  const voltar = () => { document.querySelectorAll(`[data-ap^="${i}|${k}|"]`).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.ap.endsWith('|' + doc.d[i][k])))); render(); };
  if (!fotos && canEdit(doc.area) && precisaFotos(doc, i, k, v)) return passoFotosCel(doc, i, k, v, imgs => apply(doc, i, k, v, motivo, montarFotos(doc, k, [i], imgs, v)), voltar);
  setSt(doc, i, k, v, motivo, fotos);
  toast(({ R: 'Marcada como realizada', N: 'Marcada como não realizada', P: 'Apontamento desfeito', E: 'Extra registrada', _: 'Extra removida' }[v] || 'Atualizado') + (fotos && fotos.length ? ` · ${fotos.length === 1 ? '1 foto' : fotos.length + ' fotos'}` : ''));
  desenharLogo();
}
acoes.foraProg = () => { const doc = DB.cache.semanas[apArea() + '|' + UI.ini]; if (doc) abrirFora(doc, UI.dia, UI.aRota); };
acoes.foraProgLocal = () => { const x = localAberto(); const doc = x ? x.doc : DB.cache.semanas[apArea() + '|' + UI.ini]; if (doc) abrirFora(doc, UI.dia, UI.aRota, { local: x ? x.g.local : UI.apLocal }); };
acoes.fpEditar = (t, d) => { const doc = DB.cache.semanas[apArea() + '|' + UI.ini]; const [i, k] = String(d.k).split('|').map(Number); if (doc && doc.ids[i]) editarFora(doc, i, k); };
// Quadro do checklist com o porquê da atividade fora da programação (quem incluiu, motivo, quem pediu, o que fazer).
function blocoFP(fp, i, k, podeTirar, podeEditar) {
  const p = partesFP(fp); const quem = title(curto((fp && fp.nome) || ''));
  const em = fp && fp.em ? new Date(fp.em) : null; const quando = em && !isNaN(em) ? `${em.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} às ${em.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : '';
  const linha = [p.motivo && `<b>${esc(p.motivo)}</b>`, p.quem && `pedido por ${esc(p.quem)}`, p.hora && `às ${esc(p.hora)}`].filter(Boolean).join(' · ');
  return `<div class="fpbox${p.urg ? ' urg' : ''}">${linha ? `<div>${linha}</div>` : ''}${p.obs ? `<div class="fpobs">${esc(p.obs)}</div>` : ''}<div class="muted small">Incluída${quem ? ` por ${esc(quem)}` : ''}${quando ? ` em ${quando}` : ''}${!p.motivo ? ' · sem detalhes' : ''}${podeEditar ? ` · <button class="btn ghost link" data-act="fpEditar" data-k="${i}|${k}">${p.motivo ? 'editar detalhes' : 'pôr detalhes'}</button>` : ''}${podeTirar ? ` · <button class="btn ghost link" data-tirafp="${i}|${k}">tirar do dia</button>` : ''}</div></div>`;
}
const subFP = fp => { const t = textoFP(fp); return `<br><b>Fora da programação</b>${t ? ` · ${esc(t)}` : ''}`; };
