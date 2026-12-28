// Operação › Meu turno (28/12/2026): a tela de entrada do líder e do supervisor. Três botões grandes (Chamada, Apontar,
// Pendências), o resumo do turno feito com o que a tela já tem em memória (faltas de hoje, atividades atrasadas e
// esquecidas) e a Passagem de turno: recados para o próximo líder (passagem/{conj}_{dia}_{área}, 2 leituras ao abrir).
import { AREA_S, add, ddmm } from '../contas/cal.js';
import { esquecidas, ESQUECIDA_VEZES } from '../contas/hoje.js';
import { AUSENCIA } from '../contas/situacao.js';
import { DB, TODAY, esc, title, $ } from '../nucleo/base.js';
import { ME, PL, SK, UI, myAreas, myArea, selMinhaArea } from '../nucleo/estado.js';
import { acoes } from '../nucleo/acoes.js';
import { I } from '../ui/icones.js';
import { atrasadasAll } from '../calc/atividades.js';
import { colabsDaNoDia, sitDia, SIT_NOME } from '../calc/presenca.js';
import { toast } from '../ui/janelas.js';
import { render } from '../ui/shell.js';

const hhmm = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
// Turno pela hora: das 6h às 18h é o dia, o resto é a noite (só para identificar o recado).
const turnoAgora = () => { const h = new Date().getHours(); return h >= 6 && h < 18 ? 'D' : 'N'; };
const TURNO = { D: 'dia', N: 'noite' };
const passId = (dt, area) => `${SK}_${dt}_${area}`;

export function vMeuTurno() {
  const area = myArea() || (UI.area !== 'TODAS' ? UI.area : null);
  const nome = title(String((ME && ME.nome) || '').split(' ')[0]);
  let h = myAreas().length > 1 ? `<div class="filters">${selMinhaArea('fArea')}</div>` : '';
  h += `<p class="muted m0">Olá, <b>${esc(nome)}</b>${area ? ` · ${esc(AREA_S[area] || area)}` : ''} · turno do ${TURNO[turnoAgora()]} · ${ddmm(TODAY)}</p>`;
  h += `<div class="mt-botoes"><button type="button" class="mt-bt" data-go="esdia">${I.presenca}<b>Chamada do turno</b><small>Quem veio e quem faltou</small></button><button type="button" class="mt-bt" data-go="apontar">${I.apontar}<b>Apontar</b><small>O que foi feito em cada local</small></button><button type="button" class="mt-bt" data-go="pend">${I.pend}<b>Pendências</b><small>O que ficou para trás</small></button></div>`;
  if (!area) return h + '<div class="card"><div class="empty">Escolha uma área no topo para ver o resumo do turno.</div></div>';
  // Resumo do turno (nada é lido a mais: presença e semanas já estão na memória)
  const aus = colabsDaNoDia(area, TODAY).map(c => ({ c, v: sitDia(c, TODAY).v })).filter(x => AUSENCIA.has(x.v));
  const atr = atrasadasAll(area).filter(x => x.dt >= add(TODAY, -7));
  const esq = esquecidas(DB.cache.semanas, { areas: [area], hoje: TODAY });
  const local = pid => { const p = PL.get(pid); return p ? `${title(p.rota)} · ${p.local ? p.local + ' · ' : ''}${p.ativ || ''}` : String(pid); };
  h += `<div class="mini compacta"><div><b class="num" style="color:${aus.length ? 'var(--st-atr)' : 'inherit'}">${aus.length}</b><span>Ausentes hoje</span></div><div><b class="num" style="color:${atr.length ? 'var(--st-atr)' : 'inherit'}">${atr.length}</b><span>Atrasadas (7 dias)</span></div><div><b class="num" style="color:${esq.length ? 'var(--st-nreal)' : 'inherit'}">${esq.length}</b><span>Esquecidas (${ESQUECIDA_VEZES}× sem fazer)</span></div></div>`;
  const det = [];
  if (aus.length) det.push(`<p class="small m0"><b>Ausentes:</b> ${aus.slice(0, 12).map(x => `${esc(title(x.c.nome))} <span class="muted">(${esc(SIT_NOME[x.v] || x.v)})</span>`).join(', ')}${aus.length > 12 ? ` e mais ${aus.length - 12}` : ''}</p>`);
  if (esq.length) det.push(`<p class="small m0"><b>Esquecidas:</b> ${esq.slice(0, 8).map(e => esc(local(e.pid))).join(' · ')}${esq.length > 8 ? ` e mais ${esq.length - 8}` : ''}</p>`);
  if (det.length) h += `<div class="card"><div class="body">${det.join('')}</div></div>`;
  // Passagem de turno: recados de ontem e de hoje, do mais novo para o mais antigo
  const ontem = add(TODAY, -1);
  for (const dt of [ontem, TODAY]) DB.passagemWatch(SK, dt, area);
  const doc = dt => (DB.cache.passagem || {})[passId(dt, area)] || { r: [], loaded: false };
  const recados = [...doc(ontem).r.map(r => ({ ...r, dt: ontem })), ...doc(TODAY).r.map(r => ({ ...r, dt: TODAY }))].reverse().slice(0, 10);
  const erro = doc(TODAY).erro || doc(ontem).erro;
  h += `<div class="card"><header><h2>Passagem de turno</h2><p>Recado para o próximo líder: o que ficou pendente, equipamento parado, OM aberta, cuidado com algum local</p></header><div class="body">
    ${erro ? `<p class="err">Não foi possível ler os recados (${esc(erro)}).</p>` : ''}
    <label class="sel"><span>Novo recado</span><textarea class="in" id="mtTxt" rows="3" maxlength="500" placeholder="Ex.: Correia 3 parada desde 14h, OM aberta. Faltou limpar a calha da torre 2."></textarea></label>
    <div class="row-gap"><button type="button" class="btn pri" data-act="mtRecado" data-mtarea="${esc(area)}">Deixar recado</button></div>
    ${recados.length ? `<ul class="mt-recados">${recados.map(r => `<li><div class="small muted">${r.dt === TODAY ? 'Hoje' : 'Ontem'} ${esc(r.h || '')} · turno do ${TURNO[r.p] || '—'} · <b>${esc(title(r.n || ''))}</b></div><div>${esc(r.t || '')}</div></li>`).join('')}</ul>` : `<p class="muted small m0">${doc(TODAY).loaded ? 'Nenhum recado de ontem nem de hoje.' : 'Carregando os recados…'}</p>`}
  </div></div>`;
  return h;
}

acoes.mtRecado = async (t, d) => {
  const el = $('mtTxt'); const txt = String((el && el.value) || '').trim().slice(0, 500);
  if (!txt) { toast('Escreva o recado antes de salvar.'); if (el) el.focus(); return; }
  const area = d.mtarea; if (!area) return;
  t.disabled = true;
  try {
    await DB.passagemAdd(SK, TODAY, area, { t: txt, n: String((ME && ME.nome) || '').slice(0, 80), h: hhmm(), p: turnoAgora() });
    toast('Recado salvo para o próximo turno');
  } catch (e) { toast('Não foi possível salvar: ' + (e.code || e.message)); t.disabled = false; return; }
  render();
};
