// Pré-uso dos equipamentos (contas/preuso.js; banco em nucleo/data.js › puWatch, puSalvar, crachas).
//   Celular de campo (perfil Pré-uso da Operação): só esta tela. O operador lê o QR do crachá e do equipamento (ou
//     escolhe o equipamento) e responde o checklist FO-RED-001 (C, N ou X). Impeditivo "N" reprova: "não usar".
//   SESMT e Segurança › Pré-uso (29/12/2026: saiu da Operação, onde sobra só o celular de campo): Painel (o dia e o
//     que precisa de atenção), Não conformidades (tratamento com ação, responsável, prazo e histórico), Equipamentos
//     (irregularidades e onde a frota mais falha), Histórico, Crachás e QR (gerar e imprimir) e Modelo. Visto do
//     supervisor e parada confirmada com um toque. O supervisor da área sem perfil na Segurança também vê.
//   Ler o QR do crachá com a câmera de qualquer celular conectado abre a consulta do operador (?pu=CÓDIGO).
import * as PU from '../contas/preuso.js';
import { add } from '../contas/cal.js';
import { vazio, carregando, abas, etiqueta, tabela, dados, indicadores, botaoAcao, recolhido } from '../ui/padrao.js';
import { DB, TODAY, esc, title } from '../nucleo/base.js';
import { ME, UI, perfil, isAdmin } from '../nucleo/estado.js';
import { acoes } from '../nucleo/acoes.js';
import { I } from '../ui/icones.js';
import { formSheet, toast } from '../ui/janelas.js';
import { render } from '../ui/shell.js';
import { reduzirFotoAtividade, verFotoGrande } from '../ui/fotos.js';
import { ddmm, dBR } from '../contas/formato.js';
import { respostas } from '../ui/preuso-publico.js';
import { lerQr, temCamera } from '../ui/ler-qr.js';

const M = PU.MODELO_PADRAO;
const $ = id => /** @type {any} */ (document.getElementById(id));
const campo = () => perfil('operacao') === 'preuso';
const U = () => (UI.pu ||= { aba: 'hoje', sel: null, dia: TODAY, f: { eq: '', op: '', dias: 7, st: '' }, cons: null });
const lista = () => Object.values((DB.cache.preuso && DB.cache.preuso.d) || {});
const frota = () => ((DB.cache.e && DB.cache.e.cad && DB.cache.e.cad.frota) || []);
const operadores = () => ((DB.cache.e && DB.cache.e.cad && DB.cache.e.cad.operadores) || []);
const base = () => location.origin + location.pathname;
const agora = () => { const d = new Date(); const z = n => String(n).padStart(2, '0'); return { data: `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`, hora: `${z(d.getHours())}:${z(d.getMinutes())}` }; };
const pOp = () => perfil('operacao'); const pSeg = () => perfil('seguranca');
// Quem dá o visto e trata a anomalia (as regras do banco fazem a mesma conta).
const podeVisto = () => isAdmin() || ['lider', 'supervisor', 'coordenador', 'gestor'].includes(pOp()) || ['trata', 'gestor'].includes(pSeg());
// Quem gera crachás e confirma a parada: supervisor para cima da Operação com Equipamentos, e o administrador.
const temEq = () => Array.isArray(ME && ME.escopos) && ME.escopos.includes('equipamentos');
const podeGerir = () => isAdmin() || (['supervisor', 'coordenador', 'gestor'].includes(pOp()) && temEq());
const etq = st => etiqueta(PU.ST[st] || st, PU.ST_COR[st] || 'neutro');
const hora = p => `${ddmm(p.data)} ${esc(p.hora || '')}`;

/* ---------- celular de campo: estado guardado no aparelho (o QR lido pela câmera recarrega a página) ---------- */
const LS = 'dk-preuso-campo';
let K = null; let FOTOS = []; let fim = null;
// Meus últimos checklists (16/12): só os do crachá lido, vindos do resumo do crachá (preusoPub), nunca a lista de todos.
let MEUS = null;
const novoK = () => ({ cra: null, eq: null, r: {}, nc: {}, turno: '', chave: false, horim: '', litros: '', obs: '' });
function lerK() { if (K) return K; try { K = { ...novoK(), ...JSON.parse(localStorage.getItem(LS) || '{}') }; } catch (e) { K = novoK(); } return K; }
function gravarK() { try { localStorage.setItem(LS, JSON.stringify(K)); } catch (e) { /* sem espaço: segue na memória */ } }

// Link lido (?pu= / ?pe=): no celular de campo preenche o operador ou o equipamento; nos outros, abre a consulta.
function usarLink() {
  const l = UI.puLink; if (!l) return; UI.puLink = null;
  if (campo()) { if (l.c) lerCracha(l.c); if (l.e) escolherEq(l.e); return; }
  U().cons = { c: l.c, e: l.e, carregando: true, res: null, nome: '' }; U().sel = null; consultar();
}
async function lerCracha(c) {
  if (!PU.codigoOk(c)) { toast('Este QR não é um crachá do pré-uso'); return; }
  try {
    const x = await DB.crachaLer(c);
    if (!x || x.ativo === false) { toast('Crachá não encontrado ou desativado. Procure o supervisor.'); return; }
    lerK(); K.cra = { c, nome: x.nome }; const o = operadores().find(op => op.nome === x.nome); if (o && !K.turno) K.turno = PU.turnoDe(o);
    gravarK(); render(); toast(`Operador: ${title(x.nome)}`);
  } catch (e) { toast(e && e.code === 'permission-denied' ? 'Sem permissão para ler o crachá' : 'Sem sinal para conferir o crachá. Tente de novo.'); }
}
function escolherEq(id) {
  const f = frota().find(x => x.id === id); lerK();
  K.eq = { id, tipo: (f && f.tipo) || '' }; gravarK(); render();
}
async function consultar() {
  const c = U().cons; if (!c) return;
  try {
    if (c.c) { const x = await DB.crachaLer(c.c); c.nome = x ? x.nome : ''; c.res = x ? await DB.puUltimos('cra', c.c, 5) : []; if (!x) c.erro = 'Crachá não encontrado ou desativado.'; }
    else c.res = await DB.puUltimos('eq', c.e, 5);
  } catch (e) { c.erro = e && e.code === 'permission-denied' ? 'Sem permissão para consultar o pré-uso.' : 'Não foi possível consultar agora (sinal?).'; c.res = []; }
  c.carregando = false; render();
}

/* ---------- desenho ---------- */
// Não conformidades dos checklists carregados (últimos 30 dias), com a situação do acompanhamento.
const ncs = () => PU.naoConformidades(lista(), Date.now());
export function renderView(v) {
  usarLink();
  if (campo()) return vCampo();
  DB.puWatch(add(TODAY, -30));
  const u = U(); const b = DB.cache.preuso || { loaded: false };
  const consulta = u.cons ? vConsulta(u.cons) : '';
  if (u.sel) { const p = (b.d || {})[u.sel] || ((u.cons && u.cons.res) || []).find(x => x.id === u.sel); if (p) return consulta + vDetalhe(p); u.sel = null; }
  const rn = b.loaded && !b.erro ? PU.resumoNc(ncs()) : null; const pend = rn ? rn.aberta + rn.andamento : 0;
  const ls = [['hoje', 'Painel'], ['nc', `Não conformidades${pend ? ` (${pend})` : ''}`], ['eqs', 'Equipamentos'], ['hist', 'Histórico'], ...(podeGerir() ? [['cracha', 'Crachás e QR']] : []), ['modelo', 'Modelo do checklist']];
  if (!ls.some(([k]) => k === u.aba)) u.aba = 'hoje';
  if (!b.loaded) return consulta + abas(ls, u.aba, 'pu-aba', 'Pré-uso') + carregando();
  if (b.erro) return consulta + vazio('Não foi possível ler o pré-uso', `O servidor recusou a leitura (${b.erro}).`);
  const corpo = u.aba === 'hist' ? vHist() : u.aba === 'nc' ? vNc() : u.aba === 'eqs' ? vEqs() : u.aba === 'cracha' ? vCrachas() : u.aba === 'modelo' ? vModelo() : vHoje();
  return consulta + abas(ls, u.aba, 'pu-aba', 'Pré-uso') + corpo;
}

// Consulta pelo QR (crachá ou equipamento): a situação na hora, para quem faz a interação.
function vConsulta(c) {
  const fechar = '<button type="button" class="btn ghost sm" data-act="puConsFechar">Fechar</button>';
  if (c.carregando) return `<div class="card pu-cons"><div class="body">${carregando()}</div></div>`;
  if (c.erro) return `<div class="card pu-cons"><div class="body row-between"><b>${esc(c.erro)}</b>${fechar}</div></div>`;
  const p = c.c ? PU.doOperador(c.res, c.c, Date.now()) : PU.doEquipamento(c.res, c.e, Date.now()); const st = PU.situacao(p);
  const quem = c.c ? `Operador <b>${esc(title(c.nome))}</b>` : `Equipamento <b class="mono">${esc(c.e)}</b>`;
  return `<div class="card pu-cons pu-${st}"><div class="body stackcol">
    <div class="row-between"><span class="muted small">Consulta pelo QR</span>${fechar}</div>
    <div class="pu-banner pu-${st}"><b>${esc(PU.ST[st])}</b><span>${quem}</span></div>
    ${p ? dados([['Equipamento', `<b class="mono">${esc(p.eq)}</b> ${esc(title(p.tipo || ''))}`], ['Operador', esc(title(p.op))], ['Checklist', `${dBR(p.data)} às ${esc(p.hora)} · ${esc(p.turno || '')}`], ['Anomalias', Object.keys(p.nc || {}).length ? Object.entries(p.nc).map(([n, d]) => `<div>Item ${n}: ${esc(d)}</div>`).join('') : 'Nenhuma']])
      + `<div class="row-gap"><button class="btn" data-act="puVer" data-id="${esc(p.id)}">Ver respostas e fotos</button></div>`
      : `<p class="m0">${c.c ? 'Sem checklist de pré-uso nesta jornada.' : 'Sem checklist deste equipamento nas últimas horas.'}</p>${(c.res || []).length ? `<p class="muted small m0">Último: ${hora(c.res[0])} · ${esc(PU.ST[c.res[0].st] || '')}</p>` : ''}`}
  </div></div>`;
}

// Checklists de quem é de fora da Dikma (sem login, coleção preusoExt): os 50 últimos, lidos uma vez ao abrir a aba.
let EXT = null;
function cardExternos() {
  if (!EXT) { EXT = { l: null }; DB.puExternos().then(l => { EXT.l = l; }, () => { EXT.l = []; EXT.erro = true; }).finally(render); }
  const l = (EXT.l || []).slice(0, 50); if (!l.length) return '';
  const nv = l.filter(p => !p.visto).length;
  return recolhido(`Checklists de quem é de fora · ${l.length}${nv ? ` (${nv} sem visto)` : ''}`, tabela([{ t: 'Equipamento' }, { t: 'Quem preencheu' }, { t: 'Quando' }, { t: 'Situação' }, { t: '' }], l.map(p => [
    `<b class="mono">${esc(p.eq)}</b><div class="muted small">${esc(title(p.tipo || ''))}</div>`, `${esc(title(p.nome))}<div class="muted small">${esc(p.empresa)}${p.doc ? ' · ' + esc(p.doc) : ''}</div>`,
    p.em ? `${dBR(new Date(p.em).toISOString().slice(0, 10))} ${new Date(p.em).toTimeString().slice(0, 5)}` : '', `${etq(p.st)}${p.visto ? ' ' + etiqueta('Visto', 'ok') : ''}`,
    `<button class="btn sm" data-act="puExtVer" data-id="${esc(p.id)}">Abrir</button>${isAdmin() ? ` <button class="btn sm danger" data-act="puExtApagar" data-id="${esc(p.id)}" aria-label="Apagar o checklist de ${esc(title(p.nome))}">${I.lixo || 'Apagar'}</button>` : ''}`]), { rotulo: 'Checklists de quem é de fora' }));
}
acoes.puExtVer = (t, d) => {
  const p = ((EXT && EXT.l) || []).find(x => x.id === d.id); if (!p) return;
  formSheet(`Checklist externo · ${p.eq}`, `${esc(title(p.nome))} · ${esc(p.empresa)}`, `<div class="pu-banner pu-${p.st}"><b>${esc(PU.ST[p.st] || '')}</b><span>Preenchido sem login, por quem é de fora da Dikma (sem fotos)</span></div>${respostas(p)}`,
    p.visto ? 'Fechar' : 'Dar o visto', async () => { if (!p.visto) { const v = eu(); await DB.puExtVisto(p.id, v); p.visto = v; render(); } });
};

// Painel: o dia (situação de cada equipamento) e o acompanhamento dos últimos 30 dias, com o que pede ação primeiro.
function vHoje() {
  const u = U(); const l = lista(); const q = PU.quadroDoDia(l, frota(), u.dia); const nc = ncs(); const rn = PU.resumoNc(nc);
  const d30 = l.filter(p => p.data >= add(TODAY, -29)); const okp = x => (x.length ? Math.round(x.filter(p => p.st === 'ok').length / x.length * 100) : null);
  const conf = okp(d30); const serie = [];
  for (let i = 6; i >= 0; i--) { const v = okp(l.filter(p => p.data === add(TODAY, -i))); if (v != null) serie.push(v); }
  const ehHoje = u.dia === TODAY;
  let h = `<h3 class="pu-sec">${ehHoje ? 'Hoje' : dBR(u.dia)} · situação da frota</h3>` + indicadores([
    { rotulo: 'Liberados', valor: String(q.n.ok), situacao: 'ok' },
    { rotulo: 'Com ressalva', valor: String(q.n.ressalva), situacao: q.n.ressalva ? 'atencao' : '' },
    { rotulo: 'Reprovados: não usar', valor: String(q.n.reprovado), situacao: q.n.reprovado ? 'critico' : '' },
    { rotulo: 'Sem checklist', valor: String(q.n.pendente) }
  ]);
  h += '<h3 class="pu-sec">Acompanhamento · últimos 30 dias</h3>' + indicadores([
    { rotulo: 'Não conformidades em aberto', valor: String(rn.aberta + rn.andamento), situacao: rn.aberta + rn.andamento ? 'atencao' : 'ok' },
    { rotulo: 'Impeditivas em aberto', valor: String(rn.impAbertas), situacao: rn.impAbertas ? 'critico' : '' },
    { rotulo: 'Prazo vencido', valor: String(rn.atrasadas), situacao: rn.atrasadas ? 'critico' : '' },
    { rotulo: 'Checklists sem anomalia', valor: conf == null ? '—' : String(conf), unidade: conf == null ? '' : '%', serie }
  ]);
  // Precisa de atenção: reprovado sem parada confirmada, reprovado sem visto e não conformidade com prazo vencido.
  const at = [];
  for (const x of q.linhas) if (x.p && x.p.st === 'reprovado' && !x.p.parada) at.push([`<b class="mono">${esc(x.eq)}</b> reprovado às ${esc(x.p.hora)} · ${podeGerir() ? 'confirme a parada' : 'falta confirmar a parada'}`, x.p.id, 'critico']);
  for (const x of q.linhas) if (x.p && x.p.st !== 'ok' && !x.p.visto && x.p.st !== 'reprovado') at.push([`<b class="mono">${esc(x.eq)}</b> com ressalva às ${esc(x.p.hora)} · falta o visto do supervisor`, x.p.id, 'atencao']);
  for (const x of nc.filter(y => y.atrasada).slice(0, 8)) at.push([`<b class="mono">${esc(x.p.eq)}</b> item ${x.n} (${esc(x.nome)}) · prazo venceu em ${ddmm(x.prazo)}${x.t && x.t.resp ? ` · ${esc(x.t.resp)}` : ''}`, x.p.id, 'critico']);
  if (at.length) h += `<div class="card pu-atencao"><header><h2>Precisa de atenção · ${at.length}</h2></header><ul class="pu-at">${at.map(([t, id, s]) => `<li class="${s}"><span>${t}</span><button class="btn sm" data-act="puVer" data-id="${esc(id)}">Abrir</button></li>`).join('')}</ul></div>`;
  h += `<div class="card"><div class="body lbar"><label class="sel"><span>Dia</span><input class="in" type="date" id="puDia" value="${esc(u.dia)}" max="${TODAY}"></label><p class="muted small m0">${q.feitos} checklist${q.feitos === 1 ? '' : 's'} no dia · reprovados primeiro</p></div></div>`;
  h += cardExternos();
  if (!q.linhas.length) return h + vazio('Nenhum equipamento aqui', 'Os checklists aparecem quando o operador conclui no celular de campo.');
  return h + tabela([{ t: 'Equipamento' }, { t: 'Operador' }, { t: 'Hora' }, { t: 'Situação' }, { t: '' }], q.linhas.map(x => [
    `<b class="mono">${esc(x.eq)}</b><div class="muted small">${esc(title(x.tipo))}</div>`, x.p ? esc(title(x.p.op)) : '<span class="muted">—</span>', x.p ? esc(x.p.hora) : '',
    `${etq(PU.situacao(x.p))}${x.p && Object.keys(x.p.nc || {}).length ? ` <span class="muted small">${Object.keys(x.p.nc).length} NC</span>` : ''}${x.p && x.p.parada ? ' ' + etiqueta('Parada confirmada', 'critico') : ''}${x.p && x.p.visto ? ' ' + etiqueta('Visto', 'ok') : ''}`,
    x.p ? `<button class="btn sm" data-act="puVer" data-id="${esc(x.p.id)}">Abrir</button>` : '']), { rotulo: 'Pré-uso do dia' });
}

// Não conformidades: cada item "N" é acompanhado até concluir (ação, responsável, prazo e histórico).
const ncEtq = x => `${etiqueta(PU.NC_SIT[x.sit], PU.NC_COR[x.sit])}${x.atrasada ? ' ' + etiqueta('Prazo vencido', 'critico') : ''}`;
function vNc() {
  const u = U(); const f = (u.nf ||= { sit: 'pend', eq: '', cat: '' });
  const todas = ncs(); const r = PU.resumoNc(todas);
  const l = todas.filter(x => (f.sit === 'pend' ? x.sit !== 'concluida' : f.sit === 'atrasada' ? x.atrasada : f.sit === 'todas' ? true : x.sit === f.sit) && (!f.eq || x.p.eq === f.eq) && (!f.cat || x.cat === f.cat));
  const eqs = [...new Set(todas.map(x => x.p.eq))].sort();
  const sits = [['pend', `Pendentes (${r.aberta + r.andamento})`], ['aberta', `Abertas (${r.aberta})`], ['andamento', `Em tratamento (${r.andamento})`], ['atrasada', `Prazo vencido (${r.atrasadas})`], ['concluida', `Concluídas (${r.concluida})`], ['todas', `Todas (${todas.length})`]];
  let h = `<div class="card"><div class="body lbar">
    <label class="sel"><span>Situação</span><select class="in" id="puNSit">${sits.map(([k, t]) => `<option value="${k}" ${k === f.sit ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>
    <label class="sel"><span>Equipamento</span><select class="in" id="puNEq"><option value="">Todos</option>${eqs.map(e => `<option ${e === f.eq ? 'selected' : ''}>${esc(e)}</option>`).join('')}</select></label>
    <label class="sel"><span>Categoria</span><select class="in" id="puNCat"><option value="">Todas</option>${PU.CATEGORIAS.map(c => `<option value="${c.k}" ${c.k === f.cat ? 'selected' : ''}>${esc(c.nome)}</option>`).join('')}</select></label>
    <p class="muted small m0">Checklists dos últimos 30 dias. Prazo sugerido: impeditivo 1 dia, os outros 7.</p></div></div>`;
  if (!l.length) return h + vazio(f.sit === 'pend' ? 'Nenhuma não conformidade pendente' : 'Nada com esses filtros', f.sit === 'pend' ? 'Tudo o que o pré-uso apontou já foi tratado.' : '');
  const pv = podeVisto();
  return h + tabela([{ t: 'Equipamento' }, { t: 'Item' }, { t: 'Problema' }, { t: 'Aberta em' }, { t: 'Ação e prazo' }, { t: 'Situação' }, { t: '' }], l.slice(0, 200).map(x => [
    `<b class="mono">${esc(x.p.eq)}</b><div class="muted small">${esc(title(x.p.op))}</div>`,
    `<b>${x.n}</b> ${esc(x.nome)}${x.imp ? ' ' + etiqueta('Impeditivo', 'critico') : ''}<div class="muted small">${esc(PU.nomeCategoria(x.cat))}</div>`,
    `${esc(x.desc)}${(x.p.fn || []).includes(x.n) ? ` <span class="muted small">${I.cam || ''} foto</span>` : ''}`,
    `${hora(x.p)}<div class="muted small">${x.sit === 'concluida' ? '' : x.dias ? `há ${x.dias} dia${x.dias > 1 ? 's' : ''}` : 'hoje'}</div>`,
    x.t ? `${esc(x.t.acao || x.t.obs || '')}<div class="muted small">${x.t.resp ? esc(x.t.resp) + ' · ' : ''}${x.sit === 'concluida' ? `concluída por ${esc(title(x.t.nome || ''))}` : `prazo ${ddmm(x.prazo)}`}</div>` : `<span class="muted small">Prazo sugerido ${ddmm(x.prazo)}</span>`,
    ncEtq(x),
    pv ? `<button class="btn sm${x.sit === 'aberta' ? ' pri' : ''}" data-act="puTratar" data-id="${esc(x.p.id)}" data-n="${x.n}">${x.sit === 'aberta' ? 'Tratar' : x.sit === 'andamento' ? 'Atualizar' : 'Ver'}</button>` : `<button class="btn sm" data-act="puVer" data-id="${esc(x.p.id)}">Abrir</button>`]), { rotulo: 'Não conformidades do pré-uso' });
}

// Equipamentos com irregularidades (últimos 30 dias) e onde a frota mais falha, por categoria.
const CRIT = { critico: ['Crítico', 'critico'], atencao: ['Atenção', 'atencao'], ok: ['Em dia', 'ok'], pendente: ['Sem checklist', 'info'] };
function vEqs() {
  const l = lista().filter(p => p.data >= add(TODAY, -29)); const e = PU.porEquipamento(l, frota());
  const irr = e.filter(x => x.crit === 'critico' || x.crit === 'atencao').length;
  const cats = PU.ncPorCategoria(l); const max = Math.max(1, ...cats.map(c => c.n)); const tot = cats.reduce((n, c) => n + c.n, 0);
  let h = `<p class="muted small">Últimos 30 dias · ${e.length} equipamento${e.length === 1 ? '' : 's'} · <b>${irr} com irregularidade</b> (crítico = impeditivo em aberto ou último checklist reprovado)</p>`;
  h += tabela([{ t: 'Equipamento' }, { t: 'Situação' }, { t: 'Checklists', n: true }, { t: 'Sem anomalia', n: true }, { t: 'Reprovados', n: true }, { t: 'NC em aberto', n: true }, { t: 'Item que mais falha' }, { t: 'Último checklist' }, { t: '' }], e.map(x => [
    `<b class="mono">${esc(x.eq)}</b><div class="muted small">${esc(title(x.tipo))}</div>`, etiqueta(CRIT[x.crit][0], CRIT[x.crit][1]),
    String(x.n), x.conf == null ? '—' : `${x.conf}%`, x.reprov ? `<b class="pu-txt-crit">${x.reprov}</b>` : '0', x.abertas ? `<b class="pu-txt-crit">${x.abertas}</b>${x.imp ? ` <span class="muted small">(${x.imp} imp.)</span>` : ''}` : '0',
    x.top ? `${x.top.n}. ${esc((M.itens.find(i => i.n === x.top.n) || {}).nome || '')} <span class="muted small">${x.top.vezes}×</span>` : '<span class="muted">—</span>',
    x.ult ? `${hora(x.ult)} ${etq(x.ult.st)}` : '<span class="muted">—</span>',
    x.n ? `<button class="btn sm" data-act="puEqHist" data-eq="${esc(x.eq)}">Histórico</button>` : '']), { rotulo: 'Equipamentos no pré-uso' });
  if (tot) h += `<div class="card"><header><h2>Onde a frota mais falha</h2><p>Não conformidades por categoria do checklist (30 dias, ${tot} no total)</p></header><div class="body pu-barras">${cats.map(c => `<div class="pu-barra"><span>${esc(c.nome)}</span><i style="--w:${Math.round(c.n / max * 100)}%"></i><b>${c.n}</b></div>`).join('')}</div></div>`;
  return h;
}

function vHist() {
  const u = U(); const f = u.f;
  const l = PU.historico(lista(), { eq: f.eq, op: f.op, st: f.st, de: add(TODAY, -(f.dias - 1)) });
  const eqs = [...new Set([...frota().map(x => x.id), ...lista().map(p => p.eq)])].sort();
  let h = `<div class="card"><div class="body lbar">
    <label class="sel"><span>Equipamento</span><select class="in" id="puFEq"><option value="">Todos</option>${eqs.map(e => `<option ${e === f.eq ? 'selected' : ''}>${esc(e)}</option>`).join('')}</select></label>
    <label class="sel"><span>Operador</span><input class="in" type="search" id="puFOp" value="${esc(f.op)}" placeholder="Nome" autocomplete="off"></label>
    <label class="sel"><span>Situação</span><select class="in" id="puFSt"><option value="">Todas</option>${['ok', 'ressalva', 'reprovado'].map(s => `<option value="${s}" ${s === f.st ? 'selected' : ''}>${PU.ST[s]}</option>`).join('')}</select></label>
    <label class="sel"><span>Período</span><select class="in" id="puFDias">${[[1, 'Hoje'], [7, '7 dias'], [30, '30 dias']].map(([n, t]) => `<option value="${n}" ${n === f.dias ? 'selected' : ''}>${t}</option>`).join('')}</select></label></div></div>`;
  if (!l.length) return h + vazio('Nenhum checklist com esses filtros');
  const nc = l.reduce((n, p) => n + Object.keys(p.nc || {}).length, 0);
  h += `<p class="muted small">${l.length} checklist${l.length > 1 ? 's' : ''} · ${l.filter(p => p.st === 'ok').length} sem anomalia (${Math.round(l.filter(p => p.st === 'ok').length / l.length * 100)}%) · ${nc} anomalia${nc === 1 ? '' : 's'}</p>`;
  return h + tabela([{ t: 'Quando' }, { t: 'Equipamento' }, { t: 'Operador' }, { t: 'Situação' }, { t: '' }], l.slice(0, 300).map(p => [hora(p), `<b class="mono">${esc(p.eq)}</b>`, esc(title(p.op)), etq(p.st), `<button class="btn sm" data-act="puVer" data-id="${esc(p.id)}">Abrir</button>`]), { rotulo: 'Histórico do pré-uso' });
}

// Detalhe: resumo das não conformidades (com o acompanhamento), respostas por categoria, visto e parada.
function vDetalhe(p) {
  const pv = podeVisto(); const MD = PU.modeloDoTipo(p.tipo);
  const quando = x => (x && x.em ? new Date(x.em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '');
  const ncsP = PU.naoConformidades([p], Date.now());
  const itemHtml = i => {
    const r = (p.r || {})[i.n] || ''; const d = (p.nc || {})[i.n]; const x = ncsP.find(y => y.n === i.n);
    const fts = (p.fn || []).map((n, k) => (n === i.n && (p.minis || [])[k] ? `<button type="button" class="pu-mini" data-act="puFoto" data-id="${esc(p.id)}" data-i="${k}" aria-label="Abrir a foto do item ${i.n}"><img src="${p.minis[k]}" alt=""></button>` : '')).join('');
    return `<div class="pu-li${r === 'N' ? ' nc' : ''}"><span class="pu-n">${i.n}</span><div class="minw"><b>${esc(i.nome)}</b>${i.imp ? ' ' + etiqueta('Impeditivo', r === 'N' ? 'critico' : 'neutro') : ''}
      ${d ? `<div class="pu-desc">${esc(d)}</div>` : ''}${fts ? `<div class="pu-fotos">${fts}</div>` : ''}
      ${x ? `<div class="pu-trat">${ncEtq(x)}${x.t ? ` <span class="muted small">${esc(x.t.acao || x.t.obs || '')}${x.t.resp ? ' · ' + esc(x.t.resp) : ''}${x.sit !== 'concluida' ? ` · prazo ${ddmm(x.prazo)}` : ` · ${esc(title(x.t.nome || ''))} ${quando(x.t)}`}</span>` : ''}${pv ? ` <button class="btn sm" data-act="puTratar" data-id="${esc(p.id)}" data-n="${i.n}">${x.sit === 'aberta' ? 'Tratar' : x.sit === 'andamento' ? 'Atualizar' : 'Ver o histórico'}</button>` : ''}</div>` : ''}</div>
      <span class="pu-r r${r}" title="${esc(PU.RESPOSTAS[r] || '')}">${esc(r || '—')}</span></div>`;
  };
  // Itens do tipo do equipamento e os que tiverem resposta (checklists antigos com o formulário inteiro).
  const its = M.itens.filter(i => MD.itens.some(y => y.n === i.n) || (p.r || {})[i.n]);
  const grupos = PU.porCategoria({ itens: its }).map(g => { const nN = g.itens.filter(i => (p.r || {})[i.n] === 'N').length;
    return `<div class="pu-cat"><div class="pu-cat-t"><b>${esc(g.nome)}</b>${nN ? etiqueta(`${nN} não conforme${nN > 1 ? 's' : ''}`, 'critico') : etiqueta('Conforme', 'ok')}</div>${g.itens.map(itemHtml).join('')}</div>`; }).join('');
  const bt = [];
  if (pv && !p.visto) bt.push(botaoAcao('Dar o visto', `data-act="puVisto" data-id="${esc(p.id)}"`, I.ok || ''));
  if (podeGerir() && p.st === 'reprovado' && !p.parada) bt.push(`<button class="btn danger" data-act="puParada" data-id="${esc(p.id)}">Confirmar parada do equipamento</button>`);
  if (isAdmin()) bt.push(`<button class="btn danger" data-act="puApagar" data-id="${esc(p.id)}">${I.lixo || ''} Apagar check list</button>`);
  const nNc = ncsP.length; const nPend = ncsP.filter(x => x.sit !== 'concluida').length;
  return `<div class="row-gap"><button class="btn" data-act="puVoltar">← Pré-uso</button></div>
  <div class="card"><div class="body stackcol">
    <div class="pu-banner pu-${p.st}"><b>${esc(PU.ST[p.st] || '')}</b><span><b class="mono">${esc(p.eq)}</b> · ${esc(title(p.op))} · ${dBR(p.data)} às ${esc(p.hora)}${nNc ? ` · ${nNc} não conformidade${nNc > 1 ? 's' : ''}${nPend ? ` (${nPend} pendente${nPend > 1 ? 's' : ''})` : ' (todas concluídas)'}` : ''}</span></div>
    ${dados([['Equipamento', `<b class="mono">${esc(p.eq)}</b> ${esc(title(p.tipo || ''))}`], ['Operador (crachá)', esc(title(p.op))], ['Data e hora', `${dBR(p.data)} às ${esc(p.hora)} · ${esc(p.turno || '')}`],
      ['Horímetro inicial', p.horim != null ? String(p.horim).replace('.', ',') : ''], ['Combustível', p.litros != null ? `${String(p.litros).replace('.', ',')} L` : ''],
      ['Chave no 1º estágio', p.chave ? 'Confirmado' : ''], ['Feito no aparelho de', esc(title(p.porNome || ''))], ['Formulário', `${esc(p.modelo || M.id)} rev. ${M.rev}`],
      ['Observações do operador', p.obs ? esc(p.obs) : ''],
      ['Visto do supervisor', p.visto ? `${esc(title(p.visto.nome || ''))} · ${quando(p.visto)}` : ''],
      ['Parada', p.parada ? `Confirmada por ${esc(title(p.parada.nome || ''))} · ${quando(p.parada)} · ${esc(p.parada.causa || '')}` : '']])}
    ${bt.length ? `<div class="row-gap">${bt.join('')}</div>` : ''}
    <div class="pu-lista">${grupos}</div>
  </div></div>`;
}

// Crachás (um por operador) e etiquetas QR dos equipamentos, para imprimir.
let QR = null; const QR_SVG = new Map();
const svg = url => { let t = QR_SVG.get(url); if (!t) { const q = QR(0, 'M'); q.addData(url); q.make(); t = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); QR_SVG.set(url, t); } return t; };
function vCrachas() {
  DB.crachasWatch();
  if (!QR) { import('../vendor/qrcode.js').then(m => { QR = m.default || m.qrcode; render(); }).catch(() => toast('Não foi possível carregar o gerador de QR Code')); return carregando(); }
  const cb = DB.cache.crachas || { loaded: false }; if (!cb.loaded) return carregando();
  const ativos = Object.values(cb.d || {}).filter(c => c.ativo !== false);
  const porNome = new Map(ativos.map(c => [c.nome, c]));
  const ops = operadores(); const sem = ops.filter(o => !porNome.has(o.nome));
  const u = U(); const imp = u.imp || '';
  if (imp === 'crachas') return `<div class="row-between noprint"><button class="btn" data-act="puImpVoltar">← Voltar</button><button class="btn pri" data-act="print">${I.print} Imprimir crachás</button></div>
    <div class="qrgrid">${ativos.sort((a, b) => a.nome.localeCompare(b.nome)).map(c => `<div class="qret"><div class="qrsvg">${svg(PU.linkCracha(base(), c.id))}</div><div class="qrtxt"><b>${esc(title(c.nome))}</b><span>Operador de equipamentos · Dikma</span><small>Crachá do pré-uso: leia antes de usar o equipamento</small></div></div>`).join('')}</div>`;
  if (imp === 'eqs') return `<div class="row-between noprint"><button class="btn" data-act="puImpVoltar">← Voltar</button><button class="btn pri" data-act="print">${I.print} Imprimir etiquetas</button></div>
    <div class="qrgrid">${frota().map(f => `<div class="qret"><div class="qrsvg">${svg(PU.linkEq(base(), f.id))}</div><div class="qrtxt"><b class="mono">${esc(f.id)}</b><span>${esc(title(f.tipo || ''))}</span><small>Checklist de pré-uso ${esc(M.id)}: leia antes de usar</small></div></div>`).join('')}</div>`;
  return `<div class="card"><div class="body stackcol">
    <p class="m0">Cada operador recebe um crachá com QR. O código é secreto: se o crachá for perdido, gere um novo (o antigo para de valer). Cole a etiqueta de cada equipamento num lugar visível da cabine.</p>
    <div class="row-gap">${ativos.length ? `<button class="btn" data-act="puImp" data-t="crachas">${I.print} Imprimir os ${ativos.length} crachás</button>` : ''}<button class="btn" data-act="puImp" data-t="eqs">${I.print} Etiquetas dos ${frota().length} equipamentos</button>${sem.length ? botaoAcao(`Gerar ${sem.length} crachá${sem.length > 1 ? 's' : ''} que falta${sem.length > 1 ? 'm' : ''}`, 'data-act="puGerarTodos"') : ''}</div>
  </div></div>` + tabela([{ t: 'Operador' }, { t: 'Crachá' }, { t: '' }], ops.map(o => { const c = porNome.get(o.nome); return [esc(title(o.nome)), c ? etiqueta('Ativo', 'ok') : etiqueta('Sem crachá', 'atencao'),
    c ? `<button class="btn sm" data-act="puNovoCra" data-nome="${esc(o.nome)}">Perdeu: novo crachá</button>` : `<button class="btn sm" data-act="puNovoCra" data-nome="${esc(o.nome)}">Gerar crachá</button>`]; }), { rotulo: 'Crachás dos operadores' });
}

function vModelo() {
  const linhas = PU.porCategoria(M).flatMap(g => [[`<b>${esc(g.nome)}</b>`, '', ''], ...g.itens.map(i => [`${i.n}${i.imp ? ' ' + etiqueta('Impeditivo', 'critico') : ''}`, `<b>${esc(i.nome)}</b>${PU.SO_GRUPO[i.n] ? `<div class="muted small">Só ${PU.SO_GRUPO[i.n] === 'caminhao' ? 'caminhões' : 'máquinas (mini pá, retro, mini retro)'}</div>` : ''}`, `${esc(i.met)}<div class="muted small">${esc(i.acao)}</div>`])]);
  return `<div class="card"><header><h2>${esc(M.id)} · revisão ${esc(M.rev)}</h2><p>${esc(M.nome)}. ${esc(M.obs)}</p></header>
    ${tabela([{ t: 'Item' }, { t: 'O que verificar' }, { t: 'Método e ação' }], linhas, { rotulo: 'Itens do checklist' })}</div>
    <p class="muted small">Os itens estão agrupados em ${PU.CATEGORIAS.length} categorias, com a numeração do papel. Impeditivo marcado N (não conforme) reprova o equipamento e pede foto. A numeração segue de 1 a 22 (no papel, rev. 06, o 17 aparece duas vezes e falta o 19).</p>
    ${recolhido('O que fazer em caso de emergência', `<ul class="pu-emerg">${M.emergencia.map(([t, d]) => `<li><b>${esc(t)}:</b> ${esc(d)}</li>`).join('')}</ul>`)}`;
}

/* ---------- celular de campo ---------- */
function vCampo() {
  const k = lerK();
  if (fim) return `<div class="pu-fim pu-${fim.st}"><b>${esc(PU.ST[fim.st])}</b><span class="mono">${esc(fim.eq)}</span><span>${esc(title(fim.op))} · ${esc(fim.hora)}</span>
    <p>${fim.st === 'reprovado' ? 'NÃO use o equipamento. Avise o supervisor e a manutenção agora.' : fim.st === 'ressalva' ? 'Pode usar. A anomalia foi registrada para a manutenção.' : 'Checklist registrado. Bom trabalho e cuide bem do seu equipamento.'}</p>
    <button class="btn pri" data-act="puNovo">Novo checklist</button></div>`;
  // 21/12: o botão aparece em qualquer aparelho com câmera (no iPhone, que não tem BarcodeDetector, lê com vendor/jsqr.js).
  const lerBt = temCamera() ? `<button class="btn" data-act="puLerQr">${I.qr || ''} Ler QR</button>` : '';
  const MD = PU.modeloDoTipo(k.eq && k.eq.tipo); // checklist do tipo do equipamento escolhido
  const resp = MD.itens.filter(i => k.r[i.n]).length;
  const passo1 = k.cra ? `<div class="pu-escolhido"><b>${esc(title(k.cra.nome))}</b><button class="btn ghost sm" data-act="puTrocar" data-q="cra">Trocar</button></div>
    ${MEUS && MEUS.c === k.cra.c ? vMeus() : '<button type="button" class="btn sm" data-act="puMeus">Meus últimos checklists</button>'}`
    : `<p class="m0">${lerBt ? 'Toque em Ler QR e aponte para o QR do seu crachá.' : 'Leia o QR do seu crachá com a câmera do celular.'}</p>${lerBt}`;
  const eqs = frota();
  const passo2 = k.eq ? `<div class="pu-escolhido"><b class="mono">${esc(k.eq.id)}</b><span>${esc(title(k.eq.tipo || ''))}</span><button class="btn ghost sm" data-act="puTrocar" data-q="eq">Trocar</button></div>`
    : `<p class="m0">Leia o QR colado no equipamento ou escolha na lista.</p><div class="row-gap">${lerBt}<select class="in" id="puEqSel"><option value="">Escolher o equipamento…</option>${eqs.map(f => `<option value="${esc(f.id)}">${esc(f.id)} · ${esc(title(f.tipo || ''))}</option>`).join('')}</select></div>`;
  const itemCampo = i => {
    const r = k.r[i.n] || ''; const fts = FOTOS.filter(f => f.n === i.n);
    return `<div class="pu-item${r === 'N' ? ' nc' : ''}${r ? ' feito' : ''}" id="pui${i.n}"><div class="pu-q"><span class="pu-n">${i.n}</span><div class="minw"><b>${esc(i.nome)}</b>${i.imp ? ' <span class="pu-imp">Impeditivo</span>' : ''}<small>${esc(i.met)}</small></div></div>
      <div class="pu-cnx" role="group" aria-label="Resposta do item ${i.n}">${['C', 'N', 'X'].map(x => `<button type="button" class="r${x}" data-pur="${i.n}|${x}" aria-pressed="${r === x}">${x === 'C' ? 'C Conforme' : x === 'N' ? 'N Não conforme' : 'X Não se aplica'}</button>`).join('')}</div>
      ${r === 'N' ? `<div class="pu-ncbox"><label class="sel"><span>O que está errado?</span><textarea class="in" rows="2" maxlength="${PU.LIM.desc}" data-punc="${i.n}" placeholder="${esc(i.acao)}">${esc(k.nc[i.n] || '')}</textarea></label>
        <div class="row-gap">${fts.map(f => `<span class="pu-mini"><img src="${f.thumb}" alt="Foto do item ${i.n}"><button type="button" class="btn ghost sm" data-purm="${FOTOS.indexOf(f)}" aria-label="Tirar a foto">✕</button></span>`).join('')}
        ${FOTOS.length < PU.LIM.fotos ? `<label class="btn sm" for="puF${i.n}">${I.cam} Foto${i.imp ? ' (obrigatória)' : ''}</label><input type="file" id="puF${i.n}" data-pufoto="${i.n}" accept="image/*" capture="environment" hidden>` : ''}</div></div>` : ''}
    </div>`;
  };
  // Itens por categoria (29/12), cada grupo com quantos já foram respondidos.
  const itens = PU.porCategoria(MD).map(g => { const f = g.itens.filter(i => k.r[i.n]).length; const nN = g.itens.filter(i => k.r[i.n] === 'N').length;
    return `<section class="pu-cat-c"><div class="pu-cat-t"><b>${esc(g.nome)}</b><span class="${nN ? 'pu-txt-crit' : f === g.itens.length ? 'pu-txt-ok' : 'muted'}">${nN ? `${nN} não conforme${nN > 1 ? 's' : ''} · ` : ''}${f} de ${g.itens.length}</span></div>${g.itens.map(itemCampo).join('')}</section>`; }).join('');
  const av = PU.avaliar(k.r, MD);
  const alerta = av.imp.length ? `<div class="pu-banner pu-reprovado" role="status"><b>Impeditivo não conforme</b><span>Item ${av.imp.join(', ')}: o equipamento vai ficar REPROVADO. Não use e avise o supervisor.</span></div>`
    : av.ncs.length ? `<div class="pu-banner pu-ressalva" role="status"><b>Com ressalva</b><span>Item ${av.ncs.join(', ')} não conforme: pode usar, a anomalia vai para a manutenção.</span></div>` : '';
  const pct = Math.round(resp / (MD.itens.length || 1) * 100);
  return `<div class="pu-campo">
    <div class="card"><div class="body stackcol"><span class="pu-passo">1 · Operador</span>${passo1}</div></div>
    <div class="card"><div class="body stackcol"><span class="pu-passo">2 · Equipamento</span>${passo2}</div></div>
    <div class="card"><div class="body stackcol"><span class="pu-passo">3 · Antes de começar</span>
      <label class="switch"><input type="checkbox" id="puChave" ${k.chave ? 'checked' : ''}><span>A chave está no primeiro estágio</span></label>
      <div class="pu-cnx turno" role="group" aria-label="Horário">${['ADM', 'Turno'].map(t => `<button type="button" data-puturno="${t}" aria-pressed="${k.turno === t}">${t}</button>`).join('')}</div>
      <div class="g2eq"><label class="sel"><span>Horímetro inicial</span><input class="in" id="puHorim" inputmode="decimal" value="${esc(k.horim)}" placeholder="Ex.: 1520,5"></label><label class="sel"><span>Abastecimento (litros)</span><input class="in" id="puLitros" inputmode="decimal" value="${esc(k.litros)}" placeholder="Se abasteceu"></label></div></div></div>
    <div class="pu-passo pu-passo-t">4 · Itens (${resp} de ${MD.itens.length})${MD.grupo ? ` <small class="muted">· ${esc(PU.GRUPO_NOME[MD.grupo])}</small>` : ''}</div>
    <div class="pu-prog" role="progressbar" aria-label="Itens respondidos" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><i style="width:${pct}%"></i></div>
    ${itens}
    <div class="card"><div class="body stackcol"><span class="pu-passo">5 · Observações (opcional)</span>
      <label class="sel"><span>Algo mais que o supervisor ou a manutenção precisam saber?</span><textarea class="in" id="puObs" rows="2" maxlength="${PU.LIM.obs}" placeholder="Ex.: barulho diferente no motor ao ligar">${esc(k.obs || '')}</textarea></label></div></div>
    ${alerta}
    ${recolhido('O que fazer em caso de emergência', `<ul class="pu-emerg">${M.emergencia.map(([t, d]) => `<li><b>${esc(t)}:</b> ${esc(d)}</li>`).join('')}</ul>`)}
    <p class="err" id="puErr" role="alert" hidden></p>
    <button class="btn pri pu-concluir" data-act="puConcluir" ${k.cra && k.eq ? '' : 'disabled'}>Concluir checklist</button>
    ${k.cra && k.eq ? '' : '<p class="muted small">Leia o crachá e escolha o equipamento para concluir.</p>'}
  </div>`;
}

// Lista dos últimos checklists do operador do crachá lido (até 5), cada um com as respostas ao tocar.
function vMeus() {
  const fechar = '<button type="button" class="btn ghost sm" data-act="puMeusFechar">Fechar</button>';
  if (MEUS.carregando) return `<div class="pu-meus">${carregando()}</div>`;
  if (MEUS.erro) return `<div class="pu-meus row-between"><b>${esc(MEUS.erro)}</b>${fechar}</div>`;
  const l = MEUS.lista || [];
  return `<div class="pu-meus stackcol"><div class="row-between"><b>Meus últimos checklists</b>${fechar}</div>
    ${l.length ? l.map(x => `<details class="pu-meus-i"><summary><span>${dBR(x.data)} às ${esc(x.hora)} · <b class="mono">${esc(x.eq)}</b></span><span class="pu-meus-st pu-${esc(x.st)}">${esc(PU.ST[x.st] || '')}</span></summary>${respostas(x) || '<p class="muted small m0">Sem as respostas guardadas.</p>'}</details>`).join('')
      : '<p class="muted m0">Nenhum checklist seu registrado ainda.</p>'}</div>`;
}

/* ---------- ações ---------- */
acoes.puMeus = () => {
  lerK(); if (!K.cra) return; const c = K.cra.c; MEUS = { c, carregando: true };
  render();
  DB.puPublico(PU.idPublico('c', c)).then(x => { if (MEUS && MEUS.c === c) MEUS.lista = x ? (Array.isArray(x.hist) ? x.hist : x.data ? [x] : []) : []; },
    () => { if (MEUS && MEUS.c === c) MEUS.erro = 'Sem sinal para buscar agora. Tente de novo.'; })
    .finally(() => { if (MEUS && MEUS.c === c) MEUS.carregando = false; render(); });
};
acoes.puMeusFechar = () => { MEUS = null; render(); };
acoes.puVer = (t, d) => { U().sel = d.id; render(); scrollTo(0, 0); };
acoes.puVoltar = () => { U().sel = null; render(); };
// Apagar check list (só o administrador; as regras do banco conferem): some o checklist e as fotos dele, sem desfazer.
acoes.puApagar = (t, d) => {
  if (!isAdmin()) return;
  const p = ((DB.cache.preuso || {}).d || {})[d.id]; if (!p) return;
  formSheet('Apagar check list', `<b class="mono">${esc(p.eq)}</b> · ${esc(title(p.op || ''))} · ${esc(dBR(p.data))} ${esc(p.hora || '')}`,
    '<p class="m0">O checklist e as fotos dele saem do sistema e <b>não dá para desfazer</b>.</p>', 'Sim, apagar', async () => {
      await DB.puApagar(p.id); DB.log(`Pré-uso: apagou o checklist de ${p.eq} (${dBR(p.data)} ${p.hora || ''})`, 'administracao');
      U().sel = null; toast('Check list apagado'); render();
    });
};
acoes.puExtApagar = (t, d) => {
  if (!isAdmin()) return;
  const p = ((EXT && EXT.l) || []).find(x => x.id === d.id); if (!p) return;
  formSheet('Apagar check list externo', `<b class="mono">${esc(p.eq)}</b> · ${esc(title(p.nome))} · ${esc(p.empresa)}`,
    '<p class="m0">O checklist sai do sistema e <b>não dá para desfazer</b>.</p>', 'Sim, apagar', async () => {
      await DB.puExtApagar(p.id); EXT.l = EXT.l.filter(x => x.id !== p.id); DB.log(`Pré-uso: apagou o checklist externo de ${p.eq}`, 'administracao');
      toast('Check list apagado'); render();
    });
};
acoes.puConsFechar = () => { U().cons = null; render(); };
acoes.puImp = (t, d) => { U().imp = d.t; render(); };
acoes.puImpVoltar = () => { U().imp = ''; render(); };
acoes.puFoto = async (t, d) => {
  const p = (DB.cache.preuso && DB.cache.preuso.d[d.id]) || ((U().cons && U().cons.res) || []).find(x => x.id === d.id); if (!p) return;
  const i = +d.i; verFotoGrande(async () => { const l = await DB.puFotos(p.id); const f = l.find(x => x.ordem === i) || l[i]; return f ? f.dados : null; }, (p.minis || [])[i], 'Foto do pré-uso', `${p.eq} · item ${(p.fn || [])[i]}`);
};
const eu = () => ({ por: ME.uid, nome: ME.nome || ME.login || '', em: Date.now() });
acoes.puVisto = (t, d) => { DB.puAtualizar(d.id, { visto: eu() }).catch(() => toast('Não foi possível gravar o visto')); toast('Visto registrado'); };
// Tratamento da não conformidade: em tratamento (ação, responsável, prazo) ou concluída; cada passo fica no histórico.
acoes.puTratar = (t, d) => {
  const p = (DB.cache.preuso && DB.cache.preuso.d[d.id]); if (!p) return;
  const n = +d.n; const it = M.itens.find(i => i.n === n) || { nome: `Item ${n}` }; const ant = (p.trat || {})[n] || null; const sit = PU.ncSituacao(ant);
  const hist = (ant && (ant.hist || [ant])) || [];
  const histHtml = hist.length ? `<div class="pu-hist"><b>Histórico</b><ol>${hist.map(h => `<li>${etiqueta(PU.NC_SIT[h.st === 'andamento' ? 'andamento' : 'concluida'], PU.NC_COR[h.st === 'andamento' ? 'andamento' : 'concluida'])} <span>${esc(h.acao || h.obs || '')}${h.resp ? ' · ' + esc(h.resp) : ''}${h.prazo ? ` · prazo ${ddmm(h.prazo)}` : ''}</span><small class="muted">${esc(title(h.nome || ''))}${h.em ? ' · ' + new Date(h.em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : ''}</small></li>`).join('')}</ol></div>` : '';
  const prazo = (ant && ant.prazo) || PU.prazoSugerido(p, n);
  formSheet(`Não conformidade · item ${n}`, `<b class="mono">${esc(p.eq)}</b> · ${esc(it.nome)} · ${hora(p)}`,
    `<p class="pu-desc m0">${esc((p.nc || {})[n] || '')}</p>${histHtml}
    <label class="sel"><span>Situação</span><select class="in" id="puTrSt"><option value="andamento" ${sit !== 'concluida' ? 'selected' : ''}>Em tratamento</option><option value="concluida" ${sit === 'concluida' ? 'selected' : ''}>Concluída</option></select></label>
    <label class="sel"><span>Ação (o que vai ser feito ou o que foi feito)</span><input class="in" id="puTrAcao" maxlength="${PU.LIM.obs}" value="${esc((ant && ant.acao) || '')}" placeholder="Ex.: trocar o pneu dianteiro"></label>
    <div class="g2eq"><label class="sel"><span>Responsável</span><input class="in" id="puTrResp" maxlength="80" value="${esc((ant && ant.resp) || '')}" placeholder="Ex.: Manutenção"></label>
    <label class="sel"><span>Prazo</span><input class="in" type="date" id="puTrPrazo" value="${esc(prazo)}"></label></div>
    <label class="sel"><span>Observação (opcional)</span><input class="in" id="puTrObs" maxlength="${PU.LIM.obs}" placeholder="Ex.: peça pedida, chega amanhã"></label>`,
    'Salvar', async () => {
      const r = PU.novaTratativa(ant, { st: $('puTrSt').value, acao: $('puTrAcao').value, resp: $('puTrResp').value, prazo: $('puTrPrazo').value, obs: $('puTrObs').value }, eu());
      if (!r.ok) throw new Error(r.erro);
      DB.puAtualizar(p.id, { ['trat.' + n]: r.t }).catch(() => toast('Não foi possível gravar'));
      if (DB.log) DB.log(`Pré-uso: não conformidade ${p.eq} item ${n} ${r.t.st === 'concluida' ? 'concluída' : 'em tratamento'}`, 'seguranca');
      toast(r.t.st === 'concluida' ? 'Não conformidade concluída' : 'Tratamento registrado');
    });
};
acoes.puEqHist = (t, d) => { const u = U(); u.f = { ...u.f, eq: d.eq, dias: 30 }; u.aba = 'hist'; render(); };
// Parada confirmada pelo supervisor: entra em Equipamentos › Paradas (disponibilidade e glosa da Medição).
acoes.puParada = (t, d) => {
  const p = DB.cache.preuso && DB.cache.preuso.d[d.id]; if (!p) return;
  const causas = ((DB.cache.e && DB.cache.e.config && DB.cache.e.config.causas) || []).filter(c => c.resp === 'EQUIPAMENTO').map(c => c.causa);
  const lista = causas.length ? causas : ['MECÂNICA'];
  const desc = `PRÉ-USO REPROVADO: ${Object.entries(p.nc || {}).map(([n, x]) => `item ${n} ${x}`).join('; ')}`.toUpperCase().slice(0, 500);
  formSheet('Confirmar a parada', `<b class="mono">${esc(p.eq)}</b> · ${esc(title(p.op))}`, `<p class="m0">A parada entra em Equipamentos › Paradas a partir de ${esc(p.hora)} e conta na disponibilidade e na Medição.</p>
    <label class="sel"><span>Causa</span><select class="in" id="puCausa">${lista.map(c => `<option>${esc(c)}</option>`).join('')}</select></label><p class="muted small m0">${esc(desc)}</p>`, 'Confirmar a parada', async () => {
    const causa = $('puCausa').value;
    const pid = DB.eAdd('par', { data: p.data, mes: p.data.slice(0, 7), eq: p.eq, op: p.op, ini: p.hora, fim: null, causa, desc, os: '', subst: '' });
    DB.puAtualizar(p.id, { parada: { ...eu(), causa, pid: pid || '' } }).catch(() => toast('Não foi possível gravar'));
    if (DB.log) DB.log(`Operação: parada de ${p.eq} confirmada pelo pré-uso reprovado (${causa.toLowerCase()})`, 'operacao');
    toast('Parada registrada em Equipamentos › Paradas');
  });
};
acoes.puNovoCra = (t, d) => {
  const nome = d.nome; const velhos = Object.values((DB.cache.crachas && DB.cache.crachas.d) || {}).filter(c => c.nome === nome && c.ativo !== false);
  for (const c of velhos) DB.crachaSalvar(c.id, { ativo: false }, false);
  DB.crachaSalvar(PU.novoCodigo(), { nome, mat: '', ativo: true }, true).catch(() => toast('Não foi possível gerar o crachá'));
  toast(velhos.length ? 'Crachá novo gerado; o antigo não vale mais' : 'Crachá gerado');
};
acoes.puGerarTodos = () => {
  const tem = new Set(Object.values((DB.cache.crachas && DB.cache.crachas.d) || {}).filter(c => c.ativo !== false).map(c => c.nome));
  const sem = operadores().filter(o => !tem.has(o.nome));
  for (const o of sem) DB.crachaSalvar(PU.novoCodigo(), { nome: o.nome, mat: '', ativo: true }, true).catch(() => {});
  toast(`${sem.length} crachá${sem.length > 1 ? 's' : ''} gerado${sem.length > 1 ? 's' : ''}`);
};
acoes.puNovo = () => { fim = null; MEUS = null; K = novoK(); FOTOS = []; gravarK(); render(); scrollTo(0, 0); };
acoes.puTrocar = (t, d) => { lerK(); K[d.q] = null; if (d.q === 'cra') MEUS = null; gravarK(); render(); };
acoes.puConcluir = () => {
  const k = lerK(); const err = $('puErr');
  const r = PU.conferirChecklist({ r: k.r, nc: k.nc, fn: FOTOS.map(f => f.n), chave: k.chave, horim: k.horim, litros: k.litros, turno: k.turno, obs: k.obs }, PU.modeloDoTipo(k.eq && k.eq.tipo));
  if (!r.ok) { if (err) { err.textContent = r.erro; err.hidden = false; } const el = r.faltam && r.faltam.length ? $('pui' + r.faltam[0]) : null; if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
  const fotos = FOTOS.filter(f => r.item.nc[f.n]);
  const a = agora(); const id = DB.puNovoId();
  const reg = { ...r.item, eq: k.eq.id, tipo: k.eq.tipo || '', op: k.cra.nome, cra: k.cra.c, data: a.data, hora: a.hora, nf: fotos.length, minis: fotos.map(f => f.thumb), fn: fotos.map(f => f.n) };
  DB.puSalvar(id, reg, fotos.map((f, i) => ({ dados: f.dados, ordem: i, n: f.n }))).catch(e => toast(e && e.code === 'permission-denied' ? 'Sem permissão para gravar o checklist' : 'Não foi possível gravar agora'));
  fim = { st: reg.st, eq: reg.eq, op: reg.op, hora: reg.hora }; MEUS = null; K = novoK(); FOTOS = []; gravarK(); render(); scrollTo(0, 0);
};
acoes.puLerQr = () => lerQr(txt => {
  let u = null; try { u = new URL(txt); } catch (e) { /* não é link */ }
  const pu = u && u.searchParams.get('pu'), pe = u && u.searchParams.get('pe');
  if (pu) lerCracha(pu); else if (pe) escolherEq(pe); else toast('Este QR não é do pré-uso');
});

document.addEventListener('click', e => {
  const t = /** @type {any} */ (e.target);
  if (!['epreuso', 'segpreuso'].includes(UI.view)) return;
  const ab = t.closest('[data-pu-aba]'); if (ab) { U().aba = ab.dataset.puAba; U().sel = null; U().imp = ''; render(); return; }
  const r = t.closest('[data-pur]'); if (r) { const [n, x] = r.dataset.pur.split('|'); lerK(); K.r[n] = K.r[n] === x ? '' : x; gravarK(); render(); return; }
  const tu = t.closest('[data-puturno]'); if (tu) { lerK(); K.turno = tu.dataset.puturno; gravarK(); render(); return; }
  const rm = t.closest('[data-purm]'); if (rm) { FOTOS.splice(+rm.dataset.purm, 1); render(); }
});
document.addEventListener('change', async e => {
  const t = /** @type {any} */ (e.target); if (!['epreuso', 'segpreuso'].includes(UI.view)) return;
  const u = U();
  if (t.id === 'puDia') { u.dia = t.value || TODAY; render(); return; }
  if (t.id === 'puFEq') { u.f.eq = t.value; render(); return; }
  if (t.id === 'puFSt') { u.f.st = t.value; render(); return; }
  if (t.id === 'puFOp') { u.f.op = t.value; render(); return; }
  if (t.id === 'puFDias') { u.f.dias = +t.value || 7; render(); return; }
  if (t.id === 'puNSit' || t.id === 'puNEq' || t.id === 'puNCat') { const nf = (u.nf ||= { sit: 'pend', eq: '', cat: '' }); nf[t.id === 'puNSit' ? 'sit' : t.id === 'puNEq' ? 'eq' : 'cat'] = t.value; render(); return; }
  if (t.id === 'puEqSel' && t.value) { escolherEq(t.value); return; }
  if (t.id === 'puChave') { lerK(); K.chave = t.checked; gravarK(); return; }
  if (t.dataset && t.dataset.pufoto) {
    const n = +t.dataset.pufoto; const f = (t.files || [])[0]; t.value = ''; if (!f) return;
    try { const x = await reduzirFotoAtividade(f); FOTOS.push({ n, dados: x.dados, thumb: x.thumb }); render(); } catch (err) { toast((err && err.message) || 'Não foi possível abrir a foto'); }
  }
});
document.addEventListener('input', e => {
  const t = /** @type {any} */ (e.target); if (!['epreuso', 'segpreuso'].includes(UI.view)) return;
  if (t.id === 'puObs') { lerK(); K.obs = t.value; gravarK(); return; }
  if (t.id === 'puHorim' || t.id === 'puLitros') { lerK(); K[t.id === 'puHorim' ? 'horim' : 'litros'] = t.value; gravarK(); return; }
  if (t.dataset && t.dataset.punc) { lerK(); K.nc[t.dataset.punc] = t.value; gravarK(); }
});
