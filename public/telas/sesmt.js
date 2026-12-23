// Dikma Gestão — SESMT e Segurança › partes do SESMT: Painel, Planos de ação (todas as origens), Anomalias SOPSIF,
// Inspeção FPS, Inspeção de canteiro (5S, NR-18, NR-24), Caminhada segura, Plano de trabalho e Plano de segurança, e
// Administração › Checklists do SESMT. Carregado sob demanda (nucleo/modulos.js, tela 'SE'); abas em navegacao.js.
// Contas e permissões: contas/sesmt.js · banco: nucleo/data-ses.js (sesreg, sesacoes, config/sesmt, fotos em segfotos).
// Celular primeiro: os formulários ocupam a tela inteira e funcionam sem sinal (sobem quando a conexão voltar).
import { today, add, SET_KEYS } from '../contas/cal.js';
import * as S from '../contas/sesmt.js';
import { listasSeg } from '../contas/segcalc.js';
import { vazio, carregando, abas, etiqueta, passo, indicadores, tabela } from '../ui/padrao.js';
import { DB, esc, $ } from '../nucleo/base.js';
import { ME, UI, salvarUI } from '../nucleo/estado.js';
import { acoes } from '../nucleo/acoes.js';
import { I } from '../ui/icones.js';
import { toast } from '../ui/janelas.js';
import { render } from '../ui/shell.js';
import { carregarImg, jpeg, verFotoGrande } from '../ui/fotos.js';
import { baixarExcel } from '../ui/exportar.js';
import { papelRelatorio } from '../ui/indicadores-acoes.js';
import { campoBusca } from '../ui/busca.js';
import { abasDoXLSX, normNome } from '../contas/planilhas-adm.js';
import { sheet } from '../ui/janelas.js';

const hoje = () => today();
const B = () => DB.cache.ses || { loaded: false, regs: [], acoes: [], cfg: null };
const U = () => (UI.ses ||= { f: {}, trab: { per: 'semana', ref: hoje(), vista: 'lista' }, cat: 's5', ck: 'fps', planos: 'ativos' });
const br = S.br;
const PERIODOS = [['mes', 'Este mês'], ['mesant', 'Mês passado'], ['3m', 'Últimos 3 meses'], ['ano', 'Este ano'], ['tudo', 'Tudo'], ['livre', 'Escolher datas']];
function periodo(p, f) {
  const h = hoje(), m = h.slice(0, 7);
  if (p === 'mes') return [m + '-01', S.mesDe(h)[1]];
  if (p === 'mesant') { const a = S.mesDe(add(m + '-01', -1)); return a; }
  if (p === 'ano') return [h.slice(0, 4) + '-01-01', h.slice(0, 4) + '-12-31'];
  if (p === '3m') return [add(h, -90), S.mesDe(h)[1]];
  if (p === 'livre') return [f.de || '', f.ate || ''];
  return ['', ''];
}
// Filtros de cada aba (guardados no aparelho): período, área, responsável, situação, categoria e busca.
const PADRAO_F = { sespainel: { p: 'mes' }, sesacoes: { p: 'tudo', status: 'abertas' }, sessop: { p: 'tudo' }, sesfps: { p: '3m' }, sescant: { p: '3m' }, sescam: { p: '3m' }, sesplano: { p: 'tudo' }, sesdcp: { p: '3m' }, sescap: { p: 'tudo' } };
const F = v => (U().f[v] ||= { p: 'tudo', area: '', resp: '', status: '', cat: '', q: '', de: '', ate: '', ...(PADRAO_F[v] || {}) });
const filtroDe = v => { const f = F(v); const [de, ate] = periodo(f.p, f); return { ...f, de, ate, hoje: hoje() }; };
const areas = () => listasSeg(DB.cache.seg && DB.cache.seg.cfg).areas;
const conjDe = a => (areas().find(x => x.nome === a) || {}).conj || '';
// Área escrita na planilha ('FINAL PATIO', 'Preparação') → a área do cadastro da Segurança; sem par, o texto em maiúsculas.
const chArea = t => normNome(String(t || '').replace(/\b(DO|DA|DE|DOS|DAS)\b/gi, ' ')).replace(/[^A-Z0-9]/gi, '').toUpperCase();
const areaDoTexto = t => { const k = chArea(t); if (!k) return ''; const a = areas().find(x => chArea(x.nome) === k); return a ? a.nome : String(t).replace(/\s+/g, ' ').trim().toUpperCase().slice(0, 60); };
const resps = () => S.responsaveis(B().cfg, B().regs, B().acoes);
const regsDe = tipo => B().regs.filter(r => r.tipo === tipo);
const acoesDe = reg => B().acoes.filter(a => a.origem && a.origem.id === reg.id && a.origem.tipo === reg.tipo);
const achaReg = id => B().regs.find(r => r.id === id);
const achaAcao = id => B().acoes.find(a => a.id === id);
const nomeP = s => String(s || '').trim();

/* ---------- pedaços de tela ---------- */
const sitAcao = (a, h) => (a.status === 'concluida' ? ['Concluída', 'ok'] : a.status === 'cancelada' ? ['Cancelada', 'neutro'] : S.vencida(a, h) ? [`Vencida há ${S.diasAtraso(a.prazo, h)} d`, 'critico'] : a.status === 'andamento' ? ['Em andamento', 'info'] : ['Aberta', 'atencao']);
const etqAcao = a => { const [t, s] = sitAcao(a, hoje()); return etiqueta(t, s); };
const etqConf = p => etiqueta(p == null ? 'Sem itens avaliados' : `${String(p).replace('.', ',')}% conforme`, S.faixa(p));
function barraFiltros(v, { status = [], cat = null, periodoOk = true } = {}) {
  const f = F(v); const rs = resps();
  const sel = (id, rot, val, ops) => `<label class="sel"><span>${rot}</span><select class="in" data-sesf="${v}|${id}">${ops.map(([k, t]) => `<option value="${esc(k)}" ${k === val ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
  let x = '<div class="ses-filtros">';
  if (periodoOk) x += sel('p', 'Período', f.p, PERIODOS);
  if (periodoOk && f.p === 'livre') x += `<label class="sel"><span>De</span><input class="in" type="date" data-sesf="${v}|de" value="${esc(f.de)}"></label><label class="sel"><span>Até</span><input class="in" type="date" data-sesf="${v}|ate" value="${esc(f.ate)}"></label>`;
  x += sel('area', 'Área', f.area, [['', 'Todas'], ...areas().map(a => [a.nome, a.nome])]);
  x += sel('resp', 'Responsável', f.resp, [['', 'Todos'], ...rs.map(r => [r.nome, r.nome])]);
  if (status.length) x += sel('status', 'Situação', f.status, [['', 'Todas'], ...status]);
  if (cat) x += sel('cat', 'Categoria', f.cat, [['', 'Todas'], ...cat]);
  x += `<label class="sel ses-busca"><span>Buscar</span><input class="in" type="search" data-sesq="${v}" value="${esc(f.q)}" placeholder="Número, descrição, local…" autocomplete="off"></label>`;
  return x + '</div>';
}
const STATUS_ACAO = [['abertas', 'Em aberto (todas)'], ['aberta', 'Aberta'], ['andamento', 'Em andamento'], ['vencida', 'Vencida'], ['concluida', 'Concluída'], ['cancelada', 'Cancelada']];
const botao = (t, attrs, pri = false) => `<button type="button" class="btn${pri ? ' pri' : ''}" ${attrs}>${t}</button>`;
const topoLista = (n, nome, botoes) => `<div class="ses-barra"><span class="muted small">${n} ${nome}</span><span class="ses-botoes">${botoes}</span></div>`;
const linha = (act, id, titulo, sub, dir) => `<button type="button" class="ses-lin" data-act="${act}" data-id="${esc(id)}"><span class="minw"><b>${titulo}</b><small>${sub}</small></span><span class="ses-dir">${dir}</span></button>`;
const minis = (r, max = 12) => (r.minis || []).slice(0, max).map((m, i) => `<button type="button" class="sgmini" data-act="sesFoto" data-id="${esc((r.fotos || [])[i] || '')}" aria-label="Ver a foto ${i + 1}">${m ? `<img src="${m}" alt="">` : 'Ver'}</button>`).join('');
const carregandoOu = fn => (B().loaded ? fn() : carregando());
const avisoErro = () => (B().erro && !B().regs.length && !B().acoes.length ? `<p class="err">Não foi possível ler os registros do SESMT (${esc(B().erro)}).</p>` : '');

/* ---------- Painel do SESMT ---------- */
const pct = p => (p == null ? '—' : String(p).replace('.', ','));
const barra = (p, cls = '') => `<span class="ses-bar ${cls}" title="${pct(p)}%"><i style="width:${Math.max(0, Math.min(100, p || 0))}%"></i></span>`;
// Interações da Segurança no período do painel (pede ao banco os meses que faltarem, no máximo 12).
function interacoes(f) {
  const seg = DB.cache.seg; if (!seg || !seg.on) return [];
  const h = hoje(); const de = (f.de || add(h, -330)).slice(0, 7), ate = (f.ate || h).slice(0, 7); const ms = [];
  for (let m = ate; m >= de && ms.length < 12; m = add(m + '-01', -1).slice(0, 7)) ms.push(m);
  if (DB.segWatch && ms.some(m => !seg.meses.has(m))) DB.segWatch(ms);
  return seg.inter || [];
}
// Cartão de segurança com QR no período (o "Eu vi você" não tem área: entra mesmo com filtro de área).
function cardCartao(f) {
  const seg = DB.cache.seg; const l = ((seg && seg.cart) || []).filter(r => r && (!f.de || r.data >= f.de) && (!f.ate || r.data <= f.ate) && (!f.area || r.tipo === 'evv' || r.area === f.area));
  const reg = l.filter(r => r.tipo !== 'evv' && r.por === ''), evv = l.filter(r => r.tipo === 'evv' && r.st === 'ok');
  const num = (rot, val) => `<div class="ses-num"><b>${val}</b><span>${esc(rot)}</span></div>`;
  return `<div class="card"><header><h2>Cartão de segurança</h2><p>O que chegou pelo cartão com QR no período</p></header><div class="body"><div class="ses-nums">${num('Registros pelo cartão', reg.length)}${num('Aguardando conferência', l.filter(r => r.st === 'pendente').length)}${num('Cartões Amarelos', reg.filter(r => r.tipo === 'cartao').length)}${num('"Eu vi você" confirmados', evv.length)}</div></div></div>`;
}
function vPainel() {
  const v = 'sespainel'; const f = filtroDe(v); const h = hoje();
  const P = S.painel(B().regs, B().acoes, f, h, interacoes(f));
  let x = barraFiltros(v, { cat: Object.entries(S.ORIGENS), status: STATUS_ACAO.slice(0, 5) });
  x += indicadores([
    { rotulo: 'Ações pendentes', valor: String(P.acoes.pendentes), situacao: P.acoes.pendentes ? 'atencao' : 'ok' },
    { rotulo: 'Ações vencidas', valor: String(P.acoes.vencidas), situacao: P.acoes.vencidas ? 'critico' : 'ok' },
    { rotulo: 'Execução do planejamento', valor: pct(P.trab.pct), unidade: P.trab.pct == null ? '' : '%', situacao: P.trab.pct == null ? '' : P.trab.pct >= 90 ? 'ok' : P.trab.pct >= 70 ? 'atencao' : 'critico' },
    { rotulo: 'Conformidade das inspeções', valor: pct(P.insp.conf), unidade: P.insp.conf == null ? '' : '%', situacao: S.faixa(P.insp.conf) }
  ]);
  const pr = P.prioridades.slice(0, 8);
  x += `<div class="card"><header><h2>Prioridades</h2><p>O que passou do prazo, do mais atrasado ao mais novo</p></header><div class="body">${pr.length ? `<div class="ses-lista">${pr.map(p => {
    const o = p.x; const tit = p.tipo === 'acao' ? esc(o.desc) : p.tipo === 'trab' ? esc(o.ativ) : `SOPSIF nº ${esc(o.num)}`;
    const sub = `${p.tipo === 'acao' ? 'Ação' : p.tipo === 'trab' ? 'Plano de trabalho' : 'Anomalia SOPSIF'} · ${esc(o.area)} · ${esc(o.resp || '—')}`;
    return linha(p.tipo === 'acao' ? 'sesAcao' : 'sesReg', o.id, tit, sub, etiqueta(`${p.dias} d de atraso`, 'critico'));
  }).join('')}</div>${P.prioridades.length > pr.length ? `<p class="muted small">+ ${P.prioridades.length - pr.length} em Planos de ação e no Plano de trabalho.</p>` : ''}` : '<p class="muted m0">Nada atrasado com estes filtros.</p>'}</div></div>`;
  const num = (rot, val, det = '') => `<div class="ses-num"><b>${val}</b><span>${esc(rot)}</span>${det ? `<small>${det}</small>` : ''}</div>`;
  x += `<div class="ses-grade">
    <div class="card"><header><h2>Planos de ação</h2><p>Abertas no período</p></header><div class="body"><div class="ses-nums">${num('Total', P.acoes.total)}${num('Pendentes', P.acoes.pendentes)}${num('Vencidas', P.acoes.vencidas)}${num('Concluídas', P.acoes.concluidas, P.acoes.pct == null ? '' : pct(P.acoes.pct) + '% de conclusão')}</div>${barra(P.acoes.pct)}</div></div>
    <div class="card"><header><h2>Anomalias SOPSIF</h2><p>Lançadas no período</p></header><div class="body"><div class="ses-nums">${num('Total', P.sopsif.total)}${num('Abertas', P.sopsif.abertas)}${num('Concluídas', P.sopsif.concluidas)}${num('Vencidas', P.sopsif.vencidas)}</div></div></div>
    <div class="card"><header><h2>Plano de trabalho</h2><p>Programadas no período</p></header><div class="body"><div class="ses-nums">${num('Programadas', P.trab.programadas)}${num('Realizadas', P.trab.realizadas)}${num('Atrasadas', P.trab.atrasadas)}${num('Execução', pct(P.trab.pct) + (P.trab.pct == null ? '' : '%'))}</div>${barra(P.trab.pct)}</div></div>
    <div class="card"><header><h2>Inspeções</h2><p>${P.insp.total} no período · conformidade média por categoria</p></header><div class="body"><div class="ses-cats">${Object.entries(S.CATS).map(([k, n]) => { const c = P.insp.porCat[k]; return `<span>${esc(n)} <small class="muted">${c.n}</small></span>${barra(c.media, S.faixa(c.media))}<small>${pct(c.media)}${c.media == null ? '' : '%'}</small>`; }).join('')}</div></div></div>
    <div class="card"><header><h2>Caminhadas seguras</h2><p>No período</p></header><div class="body"><div class="ses-nums">${num('Caminhadas', P.cam.total)}${num('Desvios', P.cam.desvios)}${num('Boas práticas', P.cam.boas)}</div></div></div>
    <div class="card"><header><h2>Planos de segurança</h2><p>Situação hoje</p></header><div class="body"><div class="ses-nums">${num('Em andamento', P.planos.andamento)}${num('Concluídos', P.planos.concluidos)}${num('Vencidos', P.planos.vencidos)}</div></div></div>
    <div class="card"><header><h2>DCP</h2><p>Divulgações com participação no período</p></header><div class="body"><div class="ses-nums">${num('DCP', P.dcp.total)}${num('Participantes', P.dcp.participantes)}${num('Ações geradas', P.dcp.acoes)}</div></div></div>
    ${cardCartao(f)}
    <div class="card"><header><h2>Troca de capacete</h2><p>Colaboradores novos nas áreas</p></header><div class="body"><div class="ses-nums">${num('Aguardando troca', P.cap.aguardando, P.cap.diasAguardando == null ? '' : `média de ${P.cap.diasAguardando} dias na área`)}${num('Trocados no período', P.cap.trocados, P.cap.diasAteTroca == null ? '' : `média de ${P.cap.diasAteTroca} dias até a troca`)}</div></div></div>
  </div>`;
  if (P.porLider.length) x += `<div class="card"><header><h2>Interações e DCP por supervisor e líder</h2><p>Interações registradas na Segurança e DCP divulgados no período</p></header><div class="body">${tabela([{ t: 'Supervisor / líder' }, { t: 'Interações', n: 1 }, { t: 'DCP', n: 1 }, { t: 'Total', n: 1 }, { t: 'Último registro' }], P.porLider.slice(0, 40).map(l => [esc(l.nome), l.inter, l.dcp, l.inter + l.dcp, br(l.ult)]), { rotulo: 'Interações e DCP por líder' })}</div></div>`;
  if (P.porArea.length) x += `<div class="card"><header><h2>Comparação entre áreas</h2></header><div class="body">${tabela([{ t: 'Área' }, { t: 'Inspeções', n: 1 }, { t: 'Conformidade', n: 1 }, { t: 'Ações em aberto', n: 1 }, { t: 'Vencidas', n: 1 }, { t: 'Desvios nas caminhadas', n: 1 }], P.porArea.map(a => [esc(a.area), a.insp, a.conf == null ? '—' : pct(a.conf) + '%', a.abertas, a.vencidas ? `<b class="ses-ruim">${a.vencidas}</b>` : 0, a.desvios]), { rotulo: 'Comparação entre áreas' })}</div></div>`;
  if (P.porMes.length > 1) x += `<div class="card"><header><h2>Inspeções mês a mês</h2><p>Para comparar os períodos</p></header><div class="body"><div class="ses-cats">${P.porMes.map(m => `<span>${m.mes.slice(5)}/${m.mes.slice(0, 4)} <small class="muted">${m.n}</small></span>${barra(m.conf, S.faixa(m.conf))}<small>${pct(m.conf)}${m.conf == null ? '' : '%'}</small>`).join('')}</div></div></div>`;
  x += `<div class="ses-barra"><span class="muted small">O resultado das inspeções mostra só o que foi marcado no checklist interno; não atesta conformidade legal.</span><span class="ses-botoes">${botao(`${I.print} Relatório consolidado`, 'data-act="sesRelPainel"')}${botao(`${I.dl} Excel consolidado`, 'data-act="sesExcel" data-v="sespainel"')}</span></div>`;
  return x;
}

/* ---------- Planos de ação ---------- */
function listaAcoes(lista) {
  const h = hoje();
  return lista.sort((a, b) => (S.FINAL.includes(a.status) - S.FINAL.includes(b.status)) || String(a.prazo).localeCompare(String(b.prazo))).map(a =>
    linha('sesAcao', a.id, `${esc(a.desc)}`, `${esc(S.codigo(a.id))} · ${esc(S.ORIGENS[a.origem && a.origem.tipo] || 'Ação')}${a.origem && a.origem.rot ? ' · ' + esc(a.origem.rot) : ''} · ${esc(a.area)} · ${esc(a.resp || '—')} · prazo ${br(a.prazo)}`, etqAcao(a) + (S.vencida(a, h) ? '' : ''))).join('');
}
function vAcoes() {
  const v = 'sesacoes'; const f = filtroDe(v);
  const l = S.filtrar(B().acoes, f, a => a.aberta);
  const meu = B().acoes.filter(a => a.respUid === ME.uid && !S.FINAL.includes(a.status));
  let x = barraFiltros(v, { status: STATUS_ACAO, cat: Object.entries(S.ORIGENS) });
  if (meu.length) x += `<p class="ses-aviso">${I.alvo} Você é responsável por ${meu.length} ${meu.length === 1 ? 'ação em aberto' : 'ações em aberto'}${meu.some(a => S.vencida(a, hoje())) ? ', com prazo vencido' : ''}. Toque na ação para registrar o andamento e a evidência.</p>`;
  x += topoLista(l.length, l.length === 1 ? 'ação' : 'ações', (S.criaU(ME) ? botao(`${I.plus} Ação avulsa`, 'data-act="sesNovaAcao"', true) : '') + botao(`${I.dl} Excel`, 'data-act="sesExcel" data-v="sesacoes"'));
  x += l.length ? `<div class="ses-lista">${listaAcoes(l)}</div>` : vazio('Nenhuma ação com estes filtros', 'As ações nascem das anomalias SOPSIF, das inspeções, das caminhadas e dos planos, ou como ação avulsa.');
  return x;
}

/* ---------- listas dos registros ---------- */
const STATUS_REG = [['abertas', 'Em aberto'], ['aberta', 'Aberta'], ['andamento', 'Em andamento'], ['vencida', 'Vencida'], ['concluida', 'Concluída']];
function vSopsif() {
  const v = 'sessop'; const l = S.filtrar(regsDe('sopsif'), filtroDe(v)).sort((a, b) => b.data.localeCompare(a.data));
  let x = barraFiltros(v, { status: STATUS_REG });
  x += topoLista(l.length, l.length === 1 ? 'anomalia' : 'anomalias', (S.criaU(ME) ? botao(`${I.plus} Nova anomalia`, 'data-act="sesNovo" data-tipo="sopsif"', true) : '') + botao(`${I.dl} Excel`, 'data-act="sesExcel" data-v="sessop"'));
  const h = hoje();
  x += l.length ? `<div class="ses-lista">${l.map(r => { const ac = acoesDe(r); const ab = ac.filter(a => !S.FINAL.includes(a.status)).length;
    const st = r.status === 'concluida' ? etiqueta('Concluída', 'ok') : S.vencida(r, h) ? etiqueta('Vencida', 'critico') : etiqueta(S.nomeStatus(r.status), r.status === 'andamento' ? 'info' : 'atencao');
    return linha('sesReg', r.id, `SOPSIF nº ${esc(r.num)} · ${esc(r.desc.slice(0, 90))}${r.desc.length > 90 ? '…' : ''}`, `${br(r.data)} · ${esc(r.area)} · ${esc(r.resp)} · prazo ${br(r.prazo) || '—'} · ${ac.length} ${ac.length === 1 ? 'ação' : 'ações'}${ab ? ` (${ab} em aberto)` : ''}`, st); }).join('')}</div>`
    : vazio('Nenhuma anomalia SOPSIF', 'Registre o número, a descrição, o responsável e o plano de ação de cada anomalia do SOPSIF.');
  return x;
}
function vInsp(tipo) {
  const v = tipo === 'fps' ? 'sesfps' : 'sescant'; const u = U();
  let l = S.filtrar(regsDe(tipo), filtroDe(v)).sort((a, b) => b.data.localeCompare(a.data));
  let x = '';
  if (tipo === 'cant') {
    x += abas([['', 'Todas'], ...S.CATS_CANTEIRO.map(k => [k, S.CATS[k]])], u.catLista || '', 'ses-cat', 'Categoria da inspeção');
    if (u.catLista) l = l.filter(r => r.cat === u.catLista);
  }
  x += barraFiltros(v);
  // Resultado separado por categoria (canteiro) e a média do período.
  const media = ll => { const n = ll.map(r => S.conformidade(r.itens)).filter(p => p != null); return n.length ? Math.round(n.reduce((a, b) => a + b, 0) / n.length * 10) / 10 : null; };
  if (tipo === 'cant') x += indicadores(S.CATS_CANTEIRO.map(k => { const ll = S.filtrar(regsDe('cant'), filtroDe(v)).filter(r => r.cat === k); const m = media(ll); return { rotulo: `${S.CATS[k]} · ${ll.length} inspeç${ll.length === 1 ? 'ão' : 'ões'}`, valor: pct(m), unidade: m == null ? '' : '%', situacao: S.faixa(m) }; }));
  else x += indicadores([{ rotulo: 'Inspeções no período', valor: String(l.length) }, { rotulo: 'Conformidade média', valor: pct(media(l)), unidade: media(l) == null ? '' : '%', situacao: S.faixa(media(l)) }, { rotulo: 'Não conformidades', valor: String(l.reduce((s, r) => s + S.naoConformes(r.itens).length, 0)) }]);
  const semItens = tipo === 'fps' && !S.itensInsp(B().cfg, 'fps').length;
  if (semItens) x += `<p class="ses-aviso">${I.nota} O checklist da Inspeção FPS ainda está vazio: os critérios oficiais da empresa são cadastrados pelo administrador em Administração › Checklists do SESMT.${S.configuraU(ME) ? ' <button type="button" class="btn sm" data-go="sescheck">Abrir checklists</button>' : ''}</p>`;
  x += topoLista(l.length, l.length === 1 ? 'inspeção' : 'inspeções', (S.criaU(ME) && !semItens ? botao(`${I.plus} Nova inspeção`, `data-act="sesNovo" data-tipo="${tipo}"`, true) : '') + botao(`${I.dl} Excel`, `data-act="sesExcel" data-v="${v}"`));
  x += l.length ? `<div class="ses-lista">${l.map(r => { const nc = S.naoConformes(r.itens).length;
    return linha('sesReg', r.id, `${tipo === 'cant' ? esc(S.CATS[r.cat]) + ' · ' : ''}${esc(r.area)}${r.local ? ' · ' + esc(r.local) : ''}`, `${br(r.data)} · ${esc(r.resp)} · ${nc} não conformidade${nc === 1 ? '' : 's'}`, etqConf(S.conformidade(r.itens))); }).join('')}</div>`
    : vazio('Nenhuma inspeção com estes filtros', 'Faça a inspeção no celular: cada item marcado como não conforme pode virar uma ação com responsável e prazo.');
  return x;
}
function vCaminhadas() {
  const v = 'sescam'; const l = S.filtrar(regsDe('cam'), filtroDe(v)).sort((a, b) => (b.data + b.hora).localeCompare(a.data + a.hora));
  let x = barraFiltros(v);
  const d = l.reduce((s, r) => s + (r.obs || []).filter(o => o.tipo === 'desvio').length, 0), bo = l.reduce((s, r) => s + (r.obs || []).filter(o => o.tipo === 'boa').length, 0);
  x += indicadores([{ rotulo: 'Caminhadas no período', valor: String(l.length) }, { rotulo: 'Boas práticas', valor: String(bo), situacao: 'ok' }, { rotulo: 'Desvios', valor: String(d), situacao: d ? 'atencao' : '' }]);
  x += topoLista(l.length, l.length === 1 ? 'caminhada' : 'caminhadas', (S.criaU(ME) ? botao(`${I.plus} Nova caminhada`, 'data-act="sesNovo" data-tipo="cam"', true) : '') + botao(`${I.dl} Excel`, 'data-act="sesExcel" data-v="sescam"'));
  x += l.length ? `<div class="ses-lista">${l.map(r => { const os = r.obs || []; const dv = os.filter(o => o.tipo === 'desvio').length;
    return linha('sesReg', r.id, `${esc(r.area)}${r.local ? ' · ' + esc(r.local) : ''}`, `${br(r.data)} ${esc(r.hora || '')} · ${esc(r.resp)} · ${os.length - dv} boa${os.length - dv === 1 ? '' : 's'} prática${os.length - dv === 1 ? '' : 's'} · ${dv} desvio${dv === 1 ? '' : 's'}`, `${acoesDe(r).length ? etiqueta(`${acoesDe(r).length} ação${acoesDe(r).length === 1 ? '' : 'ões'}`, 'info') : ''}`); }).join('')}</div>`
    : vazio('Nenhuma caminhada com estes filtros', 'Registre as caminhadas de segurança: boas práticas, desvios e as ações que precisam ser feitas.');
  return x;
}

// Nomes dos colaboradores que a pessoa já tem no aparelho (sugestões ao digitar; nada é pedido ao banco por isso).
function nomesColab() {
  const m = new Set(); const add1 = c => { const n = String((c && c.nome) || '').trim().toUpperCase(); if (n) m.add(n); };
  for (const c of (DB.cache.adm && DB.cache.adm.rh) || []) add1(c);
  for (const c of (DB.cache.g && DB.cache.g.colabs) || []) add1(c);
  for (const k of SET_KEYS) { const d = DB.dados ? DB.dados(k) : null; for (const l of Object.values((d && d.colabs) || {})) for (const c of l || []) add1(c); }
  return [...m].sort().slice(0, 3000);
}
const arquivo = tipo => `<input type="file" id="sesArq" accept=".xls,.xlsx,.xlsm" data-tipo="${tipo}" hidden>`;
async function lerArquivo(file) {
  const XLSX = await import('../vendor/xlsx.js');
  const wb = XLSX.read(new Uint8Array(await file.arrayBuffer()), { type: 'array', cellDates: true });
  return abasDoXLSX(XLSX, wb);
}
// DCP preenchido (o formulário da empresa em Excel): abre o formulário já preenchido para conferir e salvar.
async function importarDCP(file) {
  try {
    const r = S.lerDCP(await lerArquivo(file));
    if (!r) return toast('Não achei o formulário do DCP nesta planilha (título "DCP - Divulgação com Participação").');
    const d = r.dcp; const x = rascunho('dcp', null);
    Object.assign(x, { ocorr: d.ocorr, empresa: d.empresa, data: d.data && d.data <= hoje() ? d.data : x.data, area: areaDoTexto(d.areaTxt), pergs: d.pergs.length ? d.pergs : x.pergs, pessoas: d.pessoas.length ? d.pessoas.map(p => ({ ...p, area: p.area || areaDoTexto(d.areaTxt) })) : x.pessoas });
    if (d.resp) { const rr = resps().find(q => normNome(q.nome) === normNome(d.resp)); x.resp = rr ? rr.nome : d.resp; x.respUid = rr ? rr.uid : ''; }
    x.conj = conjDe(x.area);
    FM = { tipo: 'dcp', reg: null, x, fotos: [] };
    folha({ titulo: 'Novo DCP', sub: `Importado de ${esc(file.name)}: confira antes de salvar`, corpo: (r.avisos.length ? `<p class="ses-aviso">${r.avisos.map(esc).join('<br>')}</p>` : '') + corpoForm(), rodape: `<button type="button" class="btn pri" data-act="sesSalvar">Salvar</button><button type="button" class="btn" data-sesfechar>Cancelar</button>` });
  } catch (e) { toast('Não foi possível ler a planilha: ' + ((e && e.message) || e)); }
}
// Aba TROCA DE CAPACETE: mostra o resumo (novos, já cadastrados, com erro) e grava só depois de confirmar.
async function importarCap(file) {
  try {
    const r = S.lerCapacete(await lerArquivo(file));
    if (!r) return toast('Não achei a aba da troca de capacete (colunas COLABORADOR e DATA DE TROCA).');
    const ja = new Set(regsDe('cap').map(S.chaveCapacete)); const h = hoje();
    const novos = [], erros = [...r.erros]; let rep = 0;
    for (const it of r.itens) {
      const area = areaDoTexto(it.areaTxt) || 'SEM ÁREA';
      const x = { tipo: 'cap', data: it.data, area, conj: conjDe(area), colab: it.colab, mat: it.mat, resp: it.resp, respUid: '', troca: it.troca && it.troca <= h ? it.troca : '', nota: it.nota, obs: it.obs, status: it.troca ? 'concluida' : 'aberta' };
      const f = S.faltaReg(x, h); if (f.length) { erros.push(`${it.colab}: ${f[0]}`); continue; }
      if (ja.has(S.chaveCapacete(x))) { rep++; continue; } ja.add(S.chaveCapacete(x));
      novos.push({ ...x, fotos: [], minis: [], hist: [S.histItem(ME, `Importado da planilha ${file.name.slice(0, 80)}`)] });
    }
    const pl = (n, a, b) => `${n} ${n === 1 ? a : b}`;
    const sub = `${esc(file.name)} · aba ${esc(r.aba)}<br><b>${pl(novos.length, 'colaborador novo', 'colaboradores novos')}</b> (${novos.filter(x => x.troca).length} já trocaram)${rep ? ` · ${pl(rep, 'já cadastrado', 'já cadastrados')} (ficam como estão)` : ''}${erros.length ? `<br><br>Não entram:<br>${erros.slice(0, 6).map(esc).join('<br>')}${erros.length > 6 ? '<br>…' : ''}` : ''}`;
    if (!novos.length) return sheet('Importar troca de capacete', sub, [], () => {}, { fechar: 'Fechar' });
    sheet('Importar troca de capacete', sub, [{ t: `Gravar ${pl(novos.length, 'colaborador', 'colaboradores')}`, v: 'ok', cls: 'pri' }], o => {
      if (o.v !== 'ok') return;
      try { DB.sesSalvarSerie(novos); DB.log(`SESMT: importou ${novos.length} troca(s) de capacete da planilha`, 'seguranca'); toast(`${pl(novos.length, 'colaborador importado', 'colaboradores importados')}`); render(); }
      catch (e) { toast('Não foi possível gravar: ' + ((e && e.message) || e)); }
    });
  } catch (e) { toast('Não foi possível ler a planilha: ' + ((e && e.message) || e)); }
}

/* ---------- DCP (Divulgação com Participação) ---------- */
function vDcp() {
  const v = 'sesdcp'; const l = S.filtrar(regsDe('dcp'), filtroDe(v)).sort((a, b) => b.data.localeCompare(a.data));
  let x = barraFiltros(v);
  const np = l.reduce((s, r) => s + (r.pessoas || []).length, 0), na = l.reduce((s, r) => s + acoesDe(r).length, 0);
  x += indicadores([{ rotulo: 'DCP no período', valor: String(l.length) }, { rotulo: 'Participantes', valor: String(np) }, { rotulo: 'Ações geradas', valor: String(na), situacao: na ? 'atencao' : '' }]);
  x += topoLista(l.length, 'DCP', (S.criaU(ME) ? botao(`${I.plus} Novo DCP`, 'data-act="sesNovo" data-tipo="dcp"', true) + botao(`${I.file} Importar DCP preenchido`, 'data-act="sesImportar" data-tipo="dcp"') : '') + botao(`${I.dl} Excel`, 'data-act="sesExcel" data-v="sesdcp"'));
  x += l.length ? `<div class="ses-lista">${l.map(r => linha('sesReg', r.id, esc(r.ocorr), `${br(r.data)} · ${esc(r.area)}${r.empresa ? ' · ' + esc(r.empresa) : ''} · ${esc(r.resp)} · ${(r.pessoas || []).length} participante${(r.pessoas || []).length === 1 ? '' : 's'}`, acoesDe(r).length ? etiqueta(`${acoesDe(r).length} ação${acoesDe(r).length === 1 ? '' : 'ões'}`, 'info') : '')).join('')}</div>`
    : vazio('Nenhum DCP com estes filtros', 'Registre a divulgação da ocorrência para a equipe: as 5 perguntas, a lista de participantes e as ações que saírem da conversa.');
  return x + arquivo('dcp');
}

/* ---------- Troca de capacete ---------- */
function vCap() {
  const v = 'sescap'; const h = hoje(); const f = filtroDe(v);
  const todos = S.filtrar(regsDe('cap'), { ...f, de: '', ate: '', status: '' });
  const l = todos.filter(r => (!f.status || (f.status === 'aguardando' ? !r.troca : !!r.troca)) && (!f.de || (r.troca || r.data) >= f.de) && (!f.ate || (r.troca || r.data) <= f.ate))
    .sort((a, b) => (!!a.troca - !!b.troca) || (a.troca ? b.troca.localeCompare(a.troca) : a.data.localeCompare(b.data)));
  const rk = S.rankingCapacete(todos);
  const ag = todos.filter(r => !r.troca);
  let x = barraFiltros(v, { status: [['aguardando', 'Aguardando troca'], ['trocado', 'Trocado']] });
  x += indicadores([{ rotulo: 'Aguardando troca', valor: String(ag.length), situacao: ag.length ? 'atencao' : 'ok' }, { rotulo: 'Trocados', valor: String(todos.length - ag.length), situacao: 'ok' }, { rotulo: 'Maior tempo aguardando', valor: ag.length ? String(Math.max(...ag.map(r => S.diasCapacete(r, h)))) : '—', unidade: ag.length ? 'dias' : '' }]);
  x += topoLista(l.length, l.length === 1 ? 'colaborador' : 'colaboradores', (S.criaU(ME) ? botao(`${I.plus} Novo colaborador`, 'data-act="sesNovo" data-tipo="cap"', true) + botao(`${I.file} Importar planilha`, 'data-act="sesImportar" data-tipo="cap"') : '') + botao(`${I.dl} Excel`, 'data-act="sesExcel" data-v="sescap"'));
  x += l.length ? `<div class="ses-lista">${l.map(r => { const d = S.diasCapacete(r, h); const k = rk.get(r.id);
    return linha('sesReg', r.id, esc(r.colab), `${esc(r.area)} · líder ${esc(r.resp || '—')} · na área desde ${br(r.data)}${r.troca ? ` · trocado em ${br(r.troca)}` : ''}${r.nota !== '' && r.nota != null ? ` · nota ${esc(String(r.nota))}${k ? ` (${k}º)` : ''}` : ''}`, r.troca ? etiqueta(`Trocado · ${d} d`, 'ok') : etiqueta(`Aguardando · ${d} d`, d > 90 ? 'critico' : 'atencao')); }).join('')}</div>`
    : vazio('Nenhum colaborador com estes filtros', 'Cadastre o colaborador novo na área com o líder e a data de início; registre a troca do capacete e a nota quando ele for liberado.');
  return x + arquivo('cap');
}

/* ---------- Plano de trabalho ---------- */
const SIT_TRAB = { realizada: 'ok', cancelada: 'neutro', atrasada: 'critico', andamento: 'info', pendente: 'atencao' };
function vTrab() {
  const u = U().trab; const h = hoje(); const v = 'sestrab';
  const [de, ate] = u.per === 'mes' ? S.mesDe(u.ref) : S.semanaDe(u.ref);
  const f = { ...F(v), de, ate, hoje: h };
  const l = S.filtrar(regsDe('trab'), { ...f, status: '' }).sort((a, b) => a.data.localeCompare(b.data));
  const fs = F(v).status; const ls = fs ? l.filter(t => S.situacaoTrab(t, h) === fs) : l;
  const val = l.filter(t => t.status !== 'cancelada'); const real = val.filter(t => t.status === 'concluida').length; const atr = l.filter(t => S.situacaoTrab(t, h) === 'atrasada').length;
  const texto = u.per === 'mes' ? `${['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'][+de.slice(5, 7) - 1]} de ${de.slice(0, 4)}` : `${br(de).slice(0, 5)} a ${br(ate)}`;
  let x = `<div class="ses-barra">${abas([['semana', 'Semana'], ['mes', 'Mês']], u.per, 'ses-per', 'Programação')}${passo({ texto: esc(texto), ant: 'data-act="sesTrabNav" data-n="-1"', prox: 'data-act="sesTrabNav" data-n="1"', extra: '<button type="button" class="btn sm" data-act="sesTrabNav" data-n="0">Hoje</button>' })}${abas([['lista', 'Lista'], ['cal', 'Calendário']], u.vista, 'ses-vista', 'Vista')}</div>`;
  x += barraFiltros(v, { periodoOk: false, status: Object.entries(S.NOMES_SIT_TRAB) });
  x += indicadores([{ rotulo: 'Previstas', valor: String(val.length) }, { rotulo: 'Realizadas', valor: String(real), situacao: 'ok' }, { rotulo: 'Atrasadas', valor: String(atr), situacao: atr ? 'critico' : 'ok' }, { rotulo: 'Execução do planejamento', valor: pct(val.length ? Math.round(real / val.length * 1000) / 10 : null), unidade: val.length ? '%' : '' }]);
  x += topoLista(ls.length, ls.length === 1 ? 'atividade' : 'atividades', (S.criaU(ME) ? botao(`${I.plus} Programar atividade`, 'data-act="sesNovo" data-tipo="trab"', true) : '') + botao(`${I.dl} Excel`, 'data-act="sesExcel" data-v="sestrab"'));
  if (u.vista === 'cal') {
    const ym = (u.per === 'mes' ? de : u.ref).slice(0, 7);
    const sem = S.calendarioMes(ym, ls, t => t.data);
    x += `<div class="ses-cal" role="grid" aria-label="Calendário de atividades"><div class="ses-cal-h" role="row">${['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'].map(d => `<span role="columnheader">${d}</span>`).join('')}</div>${sem.map(s => `<div class="ses-cal-s" role="row">${s.map(c => `<div role="gridcell" class="ses-cal-d${c.fora ? ' fora' : ''}${c.d === h ? ' hoje' : ''}"><span class="ses-cal-n">${+c.d.slice(8)}</span>${c.itens.slice(0, 3).map(t => `<button type="button" class="ses-cal-i ${S.situacaoTrab(t, h)}" data-act="sesReg" data-id="${esc(t.id)}" title="${esc(t.ativ)}">${esc(t.ativ)}</button>`).join('')}${c.itens.length > 3 ? `<small class="muted">+${c.itens.length - 3}</small>` : ''}</div>`).join('')}</div>`).join('')}</div>`;
    return x;
  }
  x += ls.length ? `<div class="ses-lista">${ls.map(t => { const s = S.situacaoTrab(t, h);
    return linha('sesReg', t.id, esc(t.ativ), `${br(t.data)}${t.prazo && t.prazo !== t.data ? ' · prazo ' + br(t.prazo) : ''} · ${esc(t.area)} · ${esc(t.resp)}${t.freq ? ' · ' + esc(S.FREQ[t.freq]) : ''}`, etiqueta(S.NOMES_SIT_TRAB[s], SIT_TRAB[s])); }).join('')}</div>`
    : vazio('Nada programado neste período', 'Programe as atividades do SESMT da semana e do mês; as que se repetem são criadas de uma vez.');
  return x;
}

/* ---------- Plano de segurança ---------- */
function vPlanos() {
  const v = 'sesplano'; const u = U(); const h = hoje();
  let l = S.filtrar(regsDe('plano'), { ...filtroDe(v), de: '', ate: '' });
  l = u.planos === 'concluidos' ? l.filter(p => S.FINAL.includes(p.status)) : l.filter(p => !S.FINAL.includes(p.status));
  let x = abas([['ativos', 'Ativos'], ['concluidos', 'Concluídos e suspensos']], u.planos, 'ses-planos', 'Planos');
  x += barraFiltros(v, { periodoOk: false });
  x += topoLista(l.length, l.length === 1 ? 'plano' : 'planos', (S.criaU(ME) ? botao(`${I.plus} Novo plano`, 'data-act="sesNovo" data-tipo="plano"', true) : '') + botao(`${I.dl} Excel`, 'data-act="sesExcel" data-v="sesplano"'));
  x += l.length ? `<div class="ses-lista">${l.sort((a, b) => String(a.prazo).localeCompare(String(b.prazo))).map(p => { const pc = S.pctPlano(p); const ev = (p.etapas || []).filter(e => S.etapaVencida(e, h)).length;
    const st = p.status === 'concluida' ? etiqueta('Concluído', 'ok') : p.status === 'cancelada' ? etiqueta('Suspenso', 'neutro') : S.vencida(p, h) ? etiqueta('Prazo vencido', 'critico') : ev ? etiqueta(`${ev} etapa${ev === 1 ? '' : 's'} atrasada${ev === 1 ? '' : 's'}`, 'atencao') : etiqueta(S.nomeStatus(p.status, 'plano'), 'info');
    return `<button type="button" class="ses-lin" data-act="sesReg" data-id="${esc(p.id)}"><span class="minw"><b>${esc(p.nome)}</b><small>${esc(p.area)} · ${esc(p.resp)} · ${br(p.data)} a ${br(p.prazo)} · ${(p.etapas || []).filter(e => e.feita).length} de ${(p.etapas || []).length} etapas</small>${barra(pc)}</span><span class="ses-dir">${st}<small>${pc}%</small></span></button>`; }).join('')}</div>`
    : vazio(u.planos === 'concluidos' ? 'Nenhum plano concluído' : 'Nenhum plano de segurança em andamento', 'Cadastre o plano com objetivo, etapas, indicadores e metas e acompanhe o percentual de execução.');
  return x;
}

/* ---------- Administração › Checklists do SESMT ---------- */
let CK = null; // rascunho: { cat, itens }
function vChecklists() {
  const u = U(); const cat = u.ck || 'fps';
  if (!CK || CK.cat !== cat) CK = { cat, itens: S.checklist(B().cfg, cat).map(i => ({ ...i })), mudou: false };
  let x = abas(Object.entries(S.CATS).map(([k, n]) => [k, n]), cat, 'ses-ck', 'Checklist');
  x += `<p class="muted small">${cat === 'fps' ? 'Cadastre aqui os critérios oficiais da Inspeção FPS usados pela empresa. Nenhum critério vem pronto.' : 'Detalhe os itens e ligue cada um ao requisito ou procedimento interno aplicável.'} As inspeções já feitas guardam o texto do dia e não mudam. Item desligado não aparece nas inspeções novas.</p>`;
  x += `<div class="ses-ck">${CK.itens.map((i, k) => `<div class="ses-ck-i" data-k="${k}"><span class="ses-ck-n">${k + 1}</span><label class="sel"><span>Item avaliado</span><input class="in" data-sesck="${k}|t" maxlength="300" value="${esc(i.t)}"></label><label class="sel"><span>Requisito ou procedimento interno</span><input class="in" data-sesck="${k}|ref" maxlength="200" value="${esc(i.ref)}" placeholder="Ex.: PRO-SEG-012 item 4.2"></label><label class="switch"><input type="checkbox" data-sesck="${k}|ativo" ${i.ativo ? 'checked' : ''}><span>Em uso</span></label><span class="ses-ck-b"><button type="button" class="btn sm ghost" data-act="sesCkMover" data-k="${k}" data-n="-1" aria-label="Subir" ${k ? '' : 'disabled'}>↑</button><button type="button" class="btn sm ghost" data-act="sesCkMover" data-k="${k}" data-n="1" aria-label="Descer" ${k < CK.itens.length - 1 ? '' : 'disabled'}>↓</button><button type="button" class="btn sm ghost danger" data-act="sesCkTirar" data-k="${k}" aria-label="Tirar o item">✕</button></span></div>`).join('') || '<p class="muted">Nenhum item ainda.</p>'}</div>`;
  x += `<div class="row-gap">${botao(`${I.plus} Novo item`, 'data-act="sesCkNovo"')}${botao('Salvar checklist', 'data-act="sesCkSalvar"', true)}${CK.mudou ? '<span class="muted small">Alterações ainda não salvas</span>' : ''}</div>`;
  if (ME && S.adminU(ME)) { const n = ((B().cfg && B().cfg.resps) || []).length; x += `<div class="card" style="margin-top:16px"><header><h2>Responsáveis com acesso</h2><p>Lista usada para escolher o responsável das ações (quem tem o SESMT e Segurança ou é supervisor de área)</p></header><div class="body"><p class="m0">${n} pessoa${n === 1 ? '' : 's'} na lista. Ela é atualizada sozinha quando o administrador abre o SESMT.</p><div class="row-gap">${botao('Atualizar agora', 'data-act="sesResps"')}</div></div></div>`; }
  return x;
}

/* ---------- desenho da aba ---------- */
export function renderView(v) {
  sincronizarResps();
  if (v === 'sescheck') return B().cfgLoaded ? vChecklists() : carregando();
  return avisoErro() + carregandoOu(() => ({ sespainel: vPainel, sesacoes: vAcoes, sessop: vSopsif, sesfps: () => vInsp('fps'), sescant: () => vInsp('cant'), sescam: vCaminhadas, sestrab: vTrab, sesplano: vPlanos, sesdcp: vDcp, sescap: vCap }[v] || vPainel)());
}
export const topo = () => '';
// O administrador mantém a lista de responsáveis (uid e nome) em config/sesmt: os técnicos não leem os usuários.
let sincronizou = false;
function sincronizarResps(forcar) {
  if (!ME || !S.adminU(ME) || !B().cfgLoaded || (sincronizou && !forcar)) return;
  const us = DB.cache.usuarios || []; if (!us.length) return;
  sincronizou = true;
  const nova = S.respsDoSistema(us); const atual = (B().cfg && B().cfg.resps) || [];
  if (JSON.stringify(nova) !== JSON.stringify(atual)) DB.sesSalvarCfg({ resps: nova });
  else if (forcar) toast('A lista já está em dia');
}

/* ---------- janela (folha) de formulário e de detalhe ---------- */
function folha({ titulo, sub = '', corpo, rodape = '', aoFechar }) {
  const Lr = $('layer');
  Lr.innerHTML = `<div class="scrim" id="scrim"><div class="sheet sgsheet wide ses-folha" id="sesSheet" role="dialog" aria-modal="true" aria-label="${esc(titulo)}"><div class="sgs-top"><div class="minw"><h3>${esc(titulo)}</h3>${sub ? `<div class="sub">${sub}</div>` : ''}</div><button type="button" class="btn ghost sgs-x" data-sesfechar aria-label="Fechar">✕</button></div><div class="sgs-corpo" id="sesCorpo">${corpo}</div>${rodape ? `<div class="sgs-pe" id="sesPe">${rodape}</div>` : ''}</div></div>`;
  const kd = e => { if (e.key === 'Escape' && !document.querySelector('.sgfoto')) fechar(); };
  function fechar() { if (!Lr.querySelector('#sesSheet')) return; Lr.innerHTML = ''; document.removeEventListener('keydown', kd); FM = null; if (aoFechar) aoFechar(); }
  document.addEventListener('keydown', kd);
  $('scrim').onclick = async e => {
    e.stopPropagation();
    if (e.target.id === 'scrim' || e.target.closest('[data-sesfechar]')) return fechar();
    const b = e.target.closest('[data-act]'); if (b && Object.hasOwn(acoes, b.dataset.act)) await acoes[b.dataset.act](b, b.dataset);
  };
  return { fechar };
}
const fecharFolha = () => { const b = document.querySelector('[data-sesfechar]'); if (b) b.click(); };
const verFoto = (id, mini) => verFotoGrande(() => DB.segFoto(id), mini, 'Evidência fotográfica');
async function reduzir(file) {
  const im = await carregarImg(file);
  let lado = 1280, q = 0.7, dados = jpeg(im, lado, q);
  while (dados.length > 650000 && (q > 0.4 || lado > 640)) { if (q > 0.4) q -= 0.1; else lado = Math.round(lado * 0.8); dados = jpeg(im, lado, q); }
  return { dados, mini: jpeg(im, 320, 0.6) };
}
const blocoFotos = (r, novas) => `<div class="sgfotos" id="sesFotosL">${r ? minis(r) : ''}${novas.map((f, i) => `<span class="sgmini novo"><img src="${f.mini}" alt=""><button type="button" class="sgx" data-act="sesTirarFoto" data-i="${i}" aria-label="Tirar a foto">✕</button></span>`).join('')}</div>
  ${((r && r.fotos) || []).length + novas.length < S.MAX_FOTOS ? `<div class="row-gap"><label class="btn" for="sesFotoIn">${I.cam} Tirar ou escolher foto</label><span class="muted small">Até ${S.MAX_FOTOS} fotos · reduzidas no aparelho</span></div><input type="file" id="sesFotoIn" accept="image/*" multiple hidden>` : ''}`;
// Redesenha só as miniaturas do formulário aberto (as já guardadas, menos no detalhe, e as novas).
function pintarFotos() {
  const l = $('sesFotosL'); if (!l || !FM) return;
  l.innerHTML = `${FM.reg && !FM.detalhe ? minis(FM.reg) : ''}${FM.fotos.map((f, i) => `<span class="sgmini novo"><img src="${f.mini}" alt=""><button type="button" class="sgx" data-act="sesTirarFoto" data-i="${i}" aria-label="Tirar a foto">✕</button></span>`).join('')}`;
}
const campo = (rot, html, obr) => `<label class="sel"><span>${esc(rot)}${obr ? ' <b class="ses-obr">*</b>' : ''}</span>${html}</label>`;
const txt = (id, v, max = 200, extra = '') => `<input class="in" id="${id}" value="${esc(v || '')}" maxlength="${max}" autocomplete="off" ${extra}>`;
const area = (id, v, max = 3000, rows = 3) => `<textarea class="in" id="${id}" rows="${rows}" maxlength="${max}">${esc(v || '')}</textarea>`;
const data = (id, v, extra = '') => `<input class="in" type="date" id="${id}" value="${esc(v || '')}" ${extra}>`;
const selArea = (id, v) => `<select class="in" id="${id}"><option value="">Escolha</option>${areas().map(a => `<option ${a.nome === v ? 'selected' : ''}>${esc(a.nome)}</option>`).join('')}${v && !areas().some(a => a.nome === v) ? `<option selected>${esc(v)}</option>` : ''}</select>`;
const opResp = () => resps().map(r => ({ v: r.nome, t: r.nome, d: r.uid ? 'Usuário do sistema' : 'Sem acesso ao sistema' }));
const selResp = (id, v) => campoBusca(id, v || '', opResp, { livre: true, placeholder: 'Digite o nome' });
const uidDe = nome => { const r = resps().find(x => x.nome.toLowerCase() === String(nome || '').trim().toLowerCase()); return r ? r.uid : ''; };
const val = id => { const el = document.getElementById(id); return el ? String(el.value || '').trim() : ''; };
const erroForm = l => { const e = $('sesErr'); if (e) { e.innerHTML = l.map(esc).join('<br>'); e.hidden = !l.length; if (l.length) e.scrollIntoView({ block: 'nearest' }); } };

// FM = formulário aberto: { tipo, reg (null = novo), x (rascunho), fotos (novas) }
let FM = null;
function rascunho(tipo, reg) {
  if (reg) return JSON.parse(JSON.stringify(reg));
  const h = hoje(); const eu = nomeP(ME.nome || ME.login);
  const b = { tipo, data: h, area: '', conj: '', resp: eu, respUid: ME.uid, status: tipo === 'cant' || tipo === 'fps' || tipo === 'cam' ? 'concluida' : 'aberta', obs: '' };
  if (tipo === 'sopsif') return { ...b, num: '', desc: '', plano: '', prazo: '', conclEm: '' };
  if (tipo === 'fps') return { ...b, local: '', itens: S.itensInsp(B().cfg, 'fps') };
  if (tipo === 'cant') { const c = U().catLista || 's5'; return { ...b, cat: c, local: '', itens: S.itensInsp(B().cfg, c) }; }
  if (tipo === 'cam') return { ...b, hora: new Date().toTimeString().slice(0, 5), local: '', partic: '', recom: '', obs: [] };
  if (tipo === 'trab') return { ...b, ativ: '', desc: '', prazo: '', freq: '', ate: '', conclEm: '', obs: '' };
  if (tipo === 'dcp') return { ...b, status: 'concluida', resp: '', respUid: '', ocorr: '', empresa: '', pergs: S.PERGUNTAS_DCP.map(p => ({ p, r: '' })), pessoas: [{ mat: '', nome: '', area: '' }] };
  if (tipo === 'cap') return { ...b, resp: '', respUid: '', colab: '', mat: '', troca: '', nota: '', obs: '' };
  return { ...b, nome: '', obj: '', desc: '', prazo: '', inds: '', metas: '', etapas: [] };
}
// Lê os campos da tela para o rascunho (antes de redesenhar uma parte ou de salvar).
function lerForm() {
  const x = FM.x; const g = (k, id = 'ses_' + k) => { if (document.getElementById(id)) x[k] = val(id); };
  ['data', 'area', 'num', 'desc', 'plano', 'prazo', 'conclEm', 'local', 'hora', 'partic', 'recom', 'ativ', 'freq', 'ate', 'nome', 'obj', 'inds', 'metas', 'status', 'cat', 'ocorr', 'empresa', 'colab', 'mat', 'troca', 'nota'].forEach(k => g(k));
  if (document.getElementById('ses_obsG')) x[x.tipo === 'cam' ? 'obsG' : 'obs'] = val('ses_obsG');
  if (x.tipo === 'cap') { x.colab = String(x.colab || '').toUpperCase(); x.nota = x.nota === '' || x.nota == null ? '' : Number(x.nota); x.status = x.troca ? 'concluida' : 'aberta'; }
  if (document.getElementById('ses_resp')) { x.resp = val('ses_resp'); x.respUid = uidDe(x.resp); }
  x.conj = conjDe(x.area);
  const lerPlano = (pre, alvo) => { if (!document.getElementById(pre + 'desc')) return; alvo.plano = { desc: val(pre + 'desc'), resp: val(pre + 'resp'), respUid: uidDe(val(pre + 'resp')), prazo: val(pre + 'prazo') }; };
  if (Array.isArray(x.itens)) x.itens.forEach((it, k) => { const o = document.getElementById(`ses_io${k}`); if (o) it.obs = o.value.trim(); if (!it.acao) lerPlano(`ses_ip${k}_`, it); });
  if (x.tipo === 'cam') x.obs.forEach((o, k) => { const t = document.getElementById(`ses_ot${k}`); if (t) o.t = t.value.trim(); const r = document.getElementById(`ses_or${k}`); if (r) o.rec = r.value.trim(); if (o.tipo === 'desvio' && !o.acao) lerPlano(`ses_op${k}_`, o); });
  if (x.tipo === 'dcp') {
    x.pergs.forEach((p, k) => { const r = document.getElementById(`ses_pr${k}`); if (r) p.r = r.value.trim(); if (!p.acao) lerPlano(`ses_pp${k}_`, p); });
    x.pessoas.forEach((p, k) => { for (const [c, id] of [['mat', 'ses_pm'], ['nome', 'ses_pn'], ['area', 'ses_pa']]) { const el = document.getElementById(id + k); if (el) p[c] = el.value.trim().toUpperCase(); } });
  }
  if (x.tipo === 'plano') x.etapas.forEach((e, k) => { const t = document.getElementById(`ses_et${k}`); if (t) { e.t = t.value.trim(); e.resp = val(`ses_er${k}`); e.prazo = val(`ses_ep${k}`); e.feita = document.getElementById(`ses_ef${k}`).checked; } });
}
const blocoPlano = (pre, p, rot) => `<div class="ses-plano"><b>${esc(rot)}</b> <span class="muted small">(opcional: preencha para gerar a ação no Planos de ação)</span>
  ${campo('Ação a fazer', area(pre + 'desc', p && p.desc, 2000, 2))}<div class="row2">${campo('Responsável', selResp(pre + 'resp', p && p.resp))}${campo('Prazo', data(pre + 'prazo', p && p.prazo))}</div></div>`;
function corpoForm() {
  const x = FM.x; const t = x.tipo; const ed = !FM.reg;
  let c = '<div class="p-form">';
  if (t === 'sopsif') {
    c += `<div class="row2">${campo('Número da anomalia (SOPSIF)', txt('ses_num', x.num, 40, 'inputmode="text"'), 1)}${campo('Data de lançamento', data('ses_data', x.data), 1)}</div>`;
    c += campo('Descrição da anomalia', area('ses_desc', x.desc), 1);
    c += `<div class="row2">${campo('Área relacionada', selArea('ses_area', x.area), 1)}${campo('Responsável pelo tratamento', selResp('ses_resp', x.resp), 1)}</div>`;
    c += campo('Plano de ação', area('ses_plano', x.plano, 3000, 2));
    c += `<div class="row2">${campo('Prazo de conclusão', data('ses_prazo', x.prazo))}${campo('Situação', `<select class="in" id="ses_status">${['aberta', 'andamento', 'concluida'].map(s => `<option value="${s}" ${s === x.status ? 'selected' : ''}>${S.nomeStatus(s)}</option>`).join('')}</select>`)}</div>`;
    c += campo('Data de conclusão', data('ses_conclEm', x.conclEm));
    c += `<p class="muted small m0">As ações do plano, cada uma com responsável, prazo e situação, são incluídas depois de salvar, na própria anomalia.</p>`;
  }
  if (t === 'fps' || t === 'cant') {
    if (t === 'cant') c += campo('Categoria da inspeção', `<div class="sgops" role="radiogroup">${S.CATS_CANTEIRO.map(k => `<label class="sgop"><input type="radio" name="ses_cat_r" value="${k}" data-act="sesCat" data-cat="${k}" ${k === x.cat ? 'checked' : ''} ${ed ? '' : 'disabled'}><span>${esc(S.CATS[k])}</span></label>`).join('')}</div><input type="hidden" id="ses_cat" value="${esc(x.cat)}">`, 1);
    c += `<div class="row2">${campo('Data da inspeção', data('ses_data', x.data, `max="${hoje()}"`), 1)}${campo('Área inspecionada', selArea('ses_area', x.area), 1)}</div>`;
    c += `<div class="row2">${campo('Local', txt('ses_local', x.local, 120))}${campo('Responsável pela inspeção', selResp('ses_resp', x.resp), 1)}</div>`;
    c += `<h4 class="ses-h4">Checklist <span class="muted small" id="sesConf">${esc(confTxt(x.itens))}</span></h4>`;
    c += x.itens.length ? x.itens.map((it, k) => `<div class="ses-item${it.r === 'nc' ? ' nc' : ''}"><div class="ses-item-t"><span class="ses-ck-n">${k + 1}</span><span class="minw"><b>${esc(it.t)}</b>${it.ref ? `<small class="muted">${esc(it.ref)}</small>` : ''}</span></div>
      <div class="ses-res" role="radiogroup" aria-label="Resultado do item ${k + 1}">${S.RESULT.map(([r, n]) => `<button type="button" class="ses-rb ${r}" data-act="sesRes" data-k="${k}" data-r="${r}" aria-pressed="${it.r === r}">${n}</button>`).join('')}</div>
      ${it.r === 'nc' ? `${campo('Não conformidade (o que foi visto)', `<textarea class="in" id="ses_io${k}" rows="2" maxlength="300">${esc(it.obs)}</textarea>`, 1)}${it.acao ? `<p class="small m0">Ação gerada: <button type="button" class="btn sm" data-act="sesAcao" data-id="${esc(it.acao)}">${esc(S.codigo(it.acao))} · ver</button></p>` : blocoPlano(`ses_ip${k}_`, it.plano, 'Plano de ação')}` : it.obs ? `${campo('Observação', `<textarea class="in" id="ses_io${k}" rows="1" maxlength="300">${esc(it.obs)}</textarea>`)}` : ''}</div>`).join('')
      : `<p class="ses-aviso">${t === 'fps' ? 'O checklist da Inspeção FPS ainda não tem itens: o administrador cadastra os critérios oficiais em Administração › Checklists do SESMT.' : 'Esta categoria não tem itens ativos no checklist.'}</p>`;
    c += campo('Observações gerais', area('ses_obsG', x.obs, 2000, 2));
  }
  if (t === 'cam') {
    c += `<div class="row2">${campo('Data', data('ses_data', x.data, `max="${hoje()}"`), 1)}${campo('Horário', `<input class="in" type="time" id="ses_hora" value="${esc(x.hora)}">`, 1)}</div>`;
    c += `<div class="row2">${campo('Área visitada', selArea('ses_area', x.area), 1)}${campo('Local', txt('ses_local', x.local, 120))}</div>`;
    c += `<div class="row2">${campo('Responsável', selResp('ses_resp', x.resp), 1)}${campo('Participantes', txt('ses_partic', x.partic, 500), 0)}</div>`;
    c += `<h4 class="ses-h4">Observações <span class="muted small">${x.obs.length}</span></h4>`;
    c += x.obs.map((o, k) => `<div class="ses-item ${o.tipo === 'desvio' ? 'nc' : 'boa'}"><div class="ses-item-t"><span class="ses-ck-n">${k + 1}</span><b class="minw">${o.tipo === 'desvio' ? 'Desvio (oportunidade de melhoria)' : 'Boa prática'}</b>${o.acao ? '' : `<button type="button" class="btn sm ghost danger" data-act="sesObsTirar" data-k="${k}" aria-label="Tirar a observação">✕</button>`}</div>
      ${campo(o.tipo === 'desvio' ? 'O que foi visto' : 'Boa prática identificada', `<textarea class="in" id="ses_ot${k}" rows="2" maxlength="1000">${esc(o.t)}</textarea>`, 1)}
      ${o.tipo === 'desvio' ? `${campo('Recomendação', `<textarea class="in" id="ses_or${k}" rows="2" maxlength="1000">${esc(o.rec)}</textarea>`)}${o.acao ? `<p class="small m0">Ação gerada: <button type="button" class="btn sm" data-act="sesAcao" data-id="${esc(o.acao)}">${esc(S.codigo(o.acao))} · ver</button></p>` : blocoPlano(`ses_op${k}_`, o.plano, 'Ação necessária')}` : ''}</div>`).join('');
    c += `<div class="row-gap">${botao(`${I.plus} Boa prática`, 'data-act="sesObsNova" data-tipo="boa"')}${botao(`${I.plus} Desvio`, 'data-act="sesObsNova" data-tipo="desvio"')}</div>`;
    c += campo('Recomendações gerais', area('ses_recom', x.recom, 2000, 2));
    c += campo('Observações', area('ses_obsG', x.obsG, 2000, 2));
  }
  if (t === 'trab') {
    c += campo('Atividade', txt('ses_ativ', x.ativ, 200), 1) + campo('Descrição', area('ses_desc', x.desc, 2000, 2));
    c += `<div class="row2">${campo('Área', selArea('ses_area', x.area), 1)}${campo('Responsável', selResp('ses_resp', x.resp), 1)}</div>`;
    c += `<div class="row2">${campo('Data programada', data('ses_data', x.data), 1)}${campo('Prazo', data('ses_prazo', x.prazo))}</div>`;
    if (!FM.reg) c += `<div class="row2">${campo('Frequência', `<select class="in" id="ses_freq">${Object.entries(S.FREQ).map(([k, n]) => `<option value="${k}" ${k === x.freq ? 'selected' : ''}>${n}</option>`).join('')}</select>`)}${campo('Repetir até', data('ses_ate', x.ate))}</div><p class="muted small m0">Com frequência, cada data vira uma atividade própria (até ${S.MAX_REPETE}), para marcar como realizada uma a uma.</p>`;
    else c += `<div class="row2">${campo('Situação', `<select class="in" id="ses_status">${S.STATUS.map(s => `<option value="${s}" ${s === x.status ? 'selected' : ''}>${S.nomeStatus(s, 'trab')}</option>`).join('')}</select>`)}${campo('Data de realização', data('ses_conclEm', x.conclEm))}</div>`;
    c += campo('Observações', area('ses_obsG', x.obs, 2000, 2));
  }
  if (t === 'dcp') {
    c += campo('Ocorrência divulgada', txt('ses_ocorr', x.ocorr, 200, 'placeholder="Ex.: fatalidade, queda de material, princípio de incêndio"'), 1);
    c += `<div class="row2">${campo('Data', data('ses_data', x.data, `max="${hoje()}"`), 1)}${campo('Empresa / local da ocorrência', txt('ses_empresa', x.empresa, 120))}</div>`;
    c += `<div class="row2">${campo('Supervisor / líder que divulgou', selResp('ses_resp', x.resp), 1)}${campo('Área', selArea('ses_area', x.area), 1)}</div>`;
    c += `<h4 class="ses-h4">Perguntas</h4>`;
    c += x.pergs.map((p, k) => `<div class="ses-item"><div class="ses-item-t"><span class="ses-ck-n">${k + 1}</span><b class="minw">${esc(p.p)}</b></div>${campo('Resposta da equipe', `<textarea class="in" id="ses_pr${k}" rows="2" maxlength="2000">${esc(p.r)}</textarea>`)}${p.acao ? `<p class="small m0">Ação gerada: <button type="button" class="btn sm" data-act="sesAcao" data-id="${esc(p.acao)}">${esc(S.codigo(p.acao))} · ver</button></p>` : k >= 3 || (p.plano && p.plano.desc) ? blocoPlano(`ses_pp${k}_`, p.plano, 'Providência') : ''}</div>`).join('');
    c += `<h4 class="ses-h4">Participantes <span class="muted small">${x.pessoas.filter(p => p.nome).length}</span></h4>`;
    c += `<div class="ses-pessoas">${x.pessoas.map((p, k) => `<div class="ses-pessoa"><span class="ses-ck-n">${k + 1}</span><input class="in" id="ses_pm${k}" maxlength="30" value="${esc(p.mat)}" placeholder="Registro" aria-label="Registro do participante ${k + 1}"><input class="in" id="ses_pn${k}" maxlength="120" value="${esc(p.nome)}" placeholder="Nome" aria-label="Nome do participante ${k + 1}" list="sesColabs"><input class="in" id="ses_pa${k}" maxlength="60" value="${esc(p.area)}" placeholder="Área" aria-label="Área do participante ${k + 1}"><button type="button" class="btn sm ghost danger" data-act="sesPessoaTirar" data-k="${k}" aria-label="Tirar o participante ${k + 1}">✕</button></div>`).join('')}</div>`;
    c += `<datalist id="sesColabs">${nomesColab().map(n => `<option value="${esc(n)}">`).join('')}</datalist>`;
    c += `<div class="row-gap">${botao(`${I.plus} Participante`, 'data-act="sesPessoaNova"')}<span class="muted small">Até ${S.MAX_PESSOAS} · a lista em papel com as assinaturas sai no Relatório</span></div>`;
  }
  if (t === 'cap') {
    c += `<div class="row2">${campo('Colaborador', txt('ses_colab', x.colab, 120, 'list="sesColabs" style="text-transform:uppercase"'), 1)}${campo('Matrícula', txt('ses_mat', x.mat, 30))}</div><datalist id="sesColabs">${nomesColab().map(n => `<option value="${esc(n)}">`).join('')}</datalist>`;
    c += `<div class="row2">${campo('Área', selArea('ses_area', x.area), 1)}${campo('Líder', selResp('ses_resp', x.resp))}</div>`;
    c += `<div class="row2">${campo('Data de início na área', data('ses_data', x.data, `max="${hoje()}"`), 1)}${campo('Data da troca do capacete', data('ses_troca', x.troca, `max="${hoje()}"`))}</div>`;
    c += campo('Nota', `<input class="in" type="number" id="ses_nota" min="0" max="1000" step="1" value="${esc(String(x.nota ?? ''))}" inputmode="numeric">`);
    c += campo('Observação', area('ses_obsG', x.obs, 2000, 2));
  }
  if (t === 'plano') {
    c += campo('Nome do plano', txt('ses_nome', x.nome, 200), 1) + campo('Objetivo', area('ses_obj', x.obj, 2000, 2), 1) + campo('Descrição', area('ses_desc', x.desc, 3000, 2));
    c += `<div class="row2">${campo('Área responsável', selArea('ses_area', x.area), 1)}${campo('Responsável pela execução', selResp('ses_resp', x.resp), 1)}</div>`;
    c += `<div class="row2">${campo('Data de início', data('ses_data', x.data), 1)}${campo('Prazo final', data('ses_prazo', x.prazo), 1)}</div>`;
    c += `<div class="row2">${campo('Indicadores', area('ses_inds', x.inds, 1000, 2))}${campo('Metas', area('ses_metas', x.metas, 1000, 2))}</div>`;
    if (FM.reg) c += campo('Situação', `<select class="in" id="ses_status">${S.STATUS.map(s => `<option value="${s}" ${s === x.status ? 'selected' : ''}>${S.nomeStatus(s, 'plano')}</option>`).join('')}</select>`);
    c += `<h4 class="ses-h4">Etapas <span class="muted small">${S.pctPlano(x)}% feito</span></h4>`;
    c += x.etapas.map((e, k) => `<div class="ses-etapa"><label class="switch"><input type="checkbox" id="ses_ef${k}" ${e.feita ? 'checked' : ''}><span class="p-sr">Feita</span></label><input class="in" id="ses_et${k}" maxlength="300" value="${esc(e.t)}" placeholder="O que fazer" aria-label="Etapa ${k + 1}"><input class="in" id="ses_er${k}" maxlength="120" value="${esc(e.resp || '')}" placeholder="Responsável" aria-label="Responsável da etapa ${k + 1}"><input class="in" type="date" id="ses_ep${k}" value="${esc(e.prazo || '')}" aria-label="Prazo da etapa ${k + 1}"><button type="button" class="btn sm ghost danger" data-act="sesEtapaTirar" data-k="${k}" aria-label="Tirar a etapa">✕</button></div>`).join('');
    c += `<div class="row-gap">${botao(`${I.plus} Etapa`, 'data-act="sesEtapaNova"')}</div>`;
  }
  c += `<h4 class="ses-h4">Evidências fotográficas</h4>${blocoFotos(FM.reg, FM.fotos)}`;
  return c + '<p class="err" id="sesErr" role="alert" hidden></p></div>';
}
const confTxt = itens => { const p = S.conformidade(itens); return p == null ? '' : `${String(p).replace('.', ',')}% conforme`; };
function abrirForm(tipo, reg) {
  if (reg && !S.editaU(ME, reg)) return toast('Você não pode alterar este registro.');
  FM = { tipo, reg: reg || null, x: rascunho(tipo, reg), fotos: [] };
  const TIT = { sopsif: ['Nova anomalia SOPSIF', 'Editar anomalia SOPSIF'], fps: ['Nova Inspeção FPS', 'Editar Inspeção FPS'], cant: ['Nova inspeção de canteiro', 'Editar inspeção de canteiro'], cam: ['Nova caminhada segura', 'Editar caminhada segura'], trab: ['Programar atividade', 'Editar atividade'], plano: ['Novo plano de segurança', 'Editar plano de segurança'], dcp: ['Novo DCP', 'Editar DCP'], cap: ['Troca de capacete', 'Editar troca de capacete'] }[tipo];
  folha({ titulo: TIT[reg ? 1 : 0], sub: reg ? S.rotuloReg(reg) : '', corpo: corpoForm(), rodape: `<button type="button" class="btn pri" data-act="sesSalvar">Salvar</button><button type="button" class="btn" data-sesfechar>Cancelar</button>` });
}
function redesenharForm() { lerForm(); const c = $('sesCorpo'); if (!c) return; const y = c.scrollTop; c.innerHTML = corpoForm(); c.scrollTop = y; }
async function salvarForm() {
  lerForm(); const x = FM.x; const h = hoje();
  if (x.tipo === 'cant' && !x.cat) x.cat = val('ses_cat');
  const f = S.faltaReg(x, h); if (FM.fotos.length + ((FM.reg && FM.reg.fotos) || []).length > S.MAX_FOTOS) f.push(`No máximo ${S.MAX_FOTOS} fotos.`);
  if (f.length) return erroForm(f);
  const rot = { data: 'Data', area: 'Área', resp: 'Responsável', status: 'status', prazo: 'Prazo', desc: 'Descrição', plano: 'Plano de ação', num: 'Número', conclEm: 'Data de conclusão', ativ: 'Atividade', nome: 'Nome', obj: 'Objetivo', inds: 'Indicadores', metas: 'Metas', local: 'Local', ocorr: 'Ocorrência', empresa: 'Empresa', colab: 'Colaborador', troca: 'Data da troca', nota: 'Nota' };
  const campos = { sopsif: ['tipo', 'data', 'area', 'conj', 'num', 'desc', 'resp', 'respUid', 'plano', 'prazo', 'status', 'conclEm'], fps: ['tipo', 'data', 'area', 'conj', 'local', 'resp', 'respUid', 'itens', 'obs', 'status'], cant: ['tipo', 'cat', 'data', 'area', 'conj', 'local', 'resp', 'respUid', 'itens', 'obs', 'status'],
    cam: ['tipo', 'data', 'hora', 'area', 'conj', 'local', 'resp', 'respUid', 'partic', 'obs', 'recom', 'obsG', 'status'], trab: ['tipo', 'data', 'area', 'conj', 'ativ', 'desc', 'resp', 'respUid', 'prazo', 'freq', 'status', 'conclEm', 'obs'], plano: ['tipo', 'data', 'area', 'conj', 'nome', 'obj', 'desc', 'resp', 'respUid', 'prazo', 'inds', 'metas', 'etapas', 'status'],
    dcp: ['tipo', 'data', 'area', 'conj', 'ocorr', 'empresa', 'resp', 'respUid', 'pergs', 'pessoas', 'status'], cap: ['tipo', 'data', 'area', 'conj', 'colab', 'mat', 'resp', 'respUid', 'troca', 'nota', 'obs', 'status'] }[x.tipo];
  const limpo = o => JSON.parse(JSON.stringify(o));
  const d = {}; for (const k of campos) if (x[k] !== undefined) d[k] = limpo(x[k]);
  if (Array.isArray(d.itens)) d.itens = d.itens.map(i => ({ id: i.id || '', t: i.t, ref: i.ref || '', r: i.r, obs: i.r === 'nc' || i.obs ? i.obs || '' : '', ...(i.acao ? { acao: i.acao } : {}), ...(i.r === 'nc' && !i.acao && i.plano && (i.plano.desc || i.plano.resp) ? { plano: i.plano } : {}) }));
  if (x.tipo === 'dcp') { d.pessoas = d.pessoas.filter(p => p.nome).map(p => ({ mat: p.mat || '', nome: p.nome, area: p.area || '' })); d.pergs = d.pergs.map(p => ({ p: p.p, r: p.r || '', ...(p.acao ? { acao: p.acao } : {}), ...(!p.acao && p.plano && (p.plano.desc || p.plano.resp) ? { plano: p.plano } : {}) })); }
  if (x.tipo === 'cam') d.obs = d.obs.map(o => ({ tipo: o.tipo, t: o.t, rec: o.rec || '', ...(o.acao ? { acao: o.acao } : {}), ...(o.tipo === 'desvio' && !o.acao && o.plano && (o.plano.desc || o.plano.resp) ? { plano: o.plano } : {}) }));
  if (['fps', 'cant'].includes(x.tipo)) d.pct = S.conformidade(d.itens);
  if (x.tipo === 'sopsif' && d.status !== 'concluida') d.conclEm = '';
  if (x.tipo === 'trab' && d.status === 'concluida' && !d.conclEm) d.conclEm = h;
  if (x.tipo === 'plano') { d.pctExec = S.pctPlano(d); if (d.etapas.length && d.etapas.every(e => e.feita) && d.status !== 'cancelada' && FM.reg) d.status = 'concluida'; }
  // Histórico: o que mudou (registro novo: "Registro criado").
  const novos = FM.reg ? S.mudancas(FM.reg, d, rot, x.tipo) : ['Registro criado'];
  if (FM.fotos.length) novos.push(`${FM.fotos.length} foto${FM.fotos.length === 1 ? '' : 's'} anexada${FM.fotos.length === 1 ? '' : 's'}`);
  if (FM.reg && JSON.stringify(FM.reg.itens || FM.reg.etapas || FM.reg.pergs || (x.tipo === 'cam' ? FM.reg.obs : null)) !== JSON.stringify(d.itens || d.etapas || d.pergs || (x.tipo === 'cam' ? d.obs : null)) && !novos.length) novos.push(x.tipo === 'plano' ? 'Etapas atualizadas' : x.tipo === 'cam' ? 'Observações atualizadas' : x.tipo === 'dcp' ? 'Respostas atualizadas' : 'Checklist atualizado');
  if (FM.reg && x.tipo === 'dcp' && JSON.stringify(FM.reg.pessoas || []) !== JSON.stringify(d.pessoas)) novos.push(`Participantes: ${d.pessoas.length}`);
  if (FM.reg && !novos.length) { fecharFolha(); return; }
  d.hist = S.juntarHist(FM.reg && FM.reg.hist, novos.map(t => S.histItem(ME, t)));
  // Ações geradas (itens não conformes e desvios com plano, ainda sem ação): no mesmo lote, sem duplicar.
  const comId = { ...(FM.reg || {}), ...d, id: FM.reg ? FM.reg.id : '' };
  const ger = S.acoesAGerar(comId, h).map(a => ({ ...a, dados: { ...a.dados, hist: [S.histItem(ME, `Ação aberta a partir de: ${S.rotuloReg(comId)}`)] } }));
  if (ger.length) { const lista = S.listaItens(x.tipo); d[lista] = d[lista].map(o => { const { plano, ...r } = o; return r; }); d.hist = S.juntarHist(d.hist, [S.histItem(ME, `${ger.length} ação${ger.length === 1 ? '' : 'ões'} gerada${ger.length === 1 ? '' : 's'} no Planos de ação`)]); }
  try {
    if (x.tipo === 'trab' && !FM.reg && x.freq) {
      const ds = S.datasRepeticao(d.data, x.freq, x.ate); const desloca = d.prazo ? Math.round((Date.parse(d.prazo) - Date.parse(d.data)) / 864e5) : null;
      DB.sesSalvarSerie(ds.map(dt => ({ ...d, data: dt, prazo: desloca == null ? '' : add(dt, desloca), fotos: [], minis: [] })));
      DB.log(`SESMT: programou "${d.ativ}" (${ds.length} data${ds.length === 1 ? '' : 's'})`, 'seguranca');
      toast(`${ds.length} atividade${ds.length === 1 ? '' : 's'} programada${ds.length === 1 ? '' : 's'}`);
    } else {
      DB.sesSalvarReg(FM.reg, d, FM.fotos, ger);
      DB.log(`SESMT: ${FM.reg ? 'alterou' : 'registrou'} ${S.TIPOS_REG[x.tipo].toLowerCase()} · ${S.rotuloReg(comId)}${ger.length ? ` (+${ger.length} ação)` : ''}`, 'seguranca');
      toast(FM.reg ? 'Registro atualizado' : `Registro salvo${ger.length ? ` · ${ger.length} ação${ger.length === 1 ? '' : 'ões'} gerada${ger.length === 1 ? '' : 's'}` : ''}`);
    }
    fecharFolha(); render();
  } catch (e) { erroForm([`Não foi possível salvar: ${e.message || e}`]); }
}

/* ---------- detalhe do registro ---------- */
const histHtml = h => ((h || []).length ? `<ol class="ses-hist">${[...h].reverse().map(i => `<li><b>${esc(i.t)}</b><small>${esc(i.nome || '')} · ${new Date(i.em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</small></li>`).join('')}</ol>` : '<p class="muted small m0">Sem alterações registradas.</p>');
const dl = itens => `<dl class="p-dados">${itens.filter(([, v]) => v !== null).map(([r, v]) => `<div><dt>${esc(r)}</dt><dd>${v === '' || v == null ? '<span class="p-falta">—</span>' : v}</dd></div>`).join('')}</dl>`;
function detalheReg(r) {
  const h = hoje(); const ac = acoesDe(r); let c = '';
  if (r.tipo === 'sopsif') c += dl([['Número', esc(r.num)], ['Data de lançamento', br(r.data)], ['Área', esc(r.area)], ['Responsável', esc(r.resp)], ['Prazo', br(r.prazo) + (S.vencida(r, h) ? ' ' + etiqueta('Vencida', 'critico') : '')], ['Situação', esc(S.nomeStatus(r.status))], ['Data de conclusão', br(r.conclEm)], ['Descrição', esc(r.desc)], ['Plano de ação', esc(r.plano)]]);
  if (r.tipo === 'fps' || r.tipo === 'cant') {
    c += dl([['Categoria', r.tipo === 'fps' ? 'FPS' : esc(S.CATS[r.cat])], ['Data', br(r.data)], ['Área', esc(r.area)], ['Local', esc(r.local)], ['Responsável', esc(r.resp)], ['Conformidade', etqConf(S.conformidade(r.itens))], ['Observações', esc(r.obs)]]);
    c += `<h4 class="ses-h4">Checklist</h4>${tabela([{ t: '#' }, { t: 'Item' }, { t: 'Resultado' }, { t: 'Observação' }, { t: 'Ação' }], (r.itens || []).map((i, k) => [k + 1, `${esc(i.t)}${i.ref ? `<br><small class="muted">${esc(i.ref)}</small>` : ''}`, etiqueta((S.RESULT.find(x => x[0] === i.r) || ['', '—'])[1], i.r === 'c' ? 'ok' : i.r === 'nc' ? 'critico' : 'neutro'), esc(i.obs), i.acao ? `<button type="button" class="btn sm" data-act="sesAcao" data-id="${esc(i.acao)}">${esc(S.codigo(i.acao))}</button>` : '']), { rotulo: 'Checklist' })}`;
  }
  if (r.tipo === 'cam') {
    c += dl([['Data e horário', `${br(r.data)} ${esc(r.hora)}`], ['Área visitada', esc(r.area)], ['Local', esc(r.local)], ['Responsável', esc(r.resp)], ['Participantes', esc(r.partic)], ['Recomendações gerais', esc(r.recom)], ['Observações', esc(r.obsG)]]);
    c += `<h4 class="ses-h4">Observações da caminhada</h4><div class="ses-lista">${(r.obs || []).map((o, k) => `<div class="ses-item ${o.tipo === 'desvio' ? 'nc' : 'boa'}"><div class="ses-item-t"><span class="ses-ck-n">${k + 1}</span><span class="minw"><b>${o.tipo === 'desvio' ? 'Desvio' : 'Boa prática'}</b> ${esc(o.t)}${o.rec ? `<small>Recomendação: ${esc(o.rec)}</small>` : ''}</span>${o.acao ? `<button type="button" class="btn sm" data-act="sesAcao" data-id="${esc(o.acao)}">Ação ${esc(S.codigo(o.acao))}</button>` : ''}</div></div>`).join('')}</div>`;
  }
  if (r.tipo === 'dcp') {
    c += dl([['Ocorrência', esc(r.ocorr)], ['Data', br(r.data)], ['Empresa / local', esc(r.empresa)], ['Supervisor / líder', esc(r.resp)], ['Área', esc(r.area)]]);
    c += `<h4 class="ses-h4">Perguntas</h4>${tabela([{ t: '#' }, { t: 'Pergunta' }, { t: 'Resposta da equipe' }, { t: 'Ação' }], (r.pergs || []).map((p, k) => [k + 1, esc(p.p), esc(p.r), p.acao ? `<button type="button" class="btn sm" data-act="sesAcao" data-id="${esc(p.acao)}">${esc(S.codigo(p.acao))}</button>` : '']), { rotulo: 'Perguntas do DCP' })}`;
    c += `<h4 class="ses-h4">Participantes <span class="muted small">${(r.pessoas || []).length}</span></h4>${tabela([{ t: '#' }, { t: 'Registro' }, { t: 'Nome' }, { t: 'Área' }], (r.pessoas || []).map((p, k) => [k + 1, esc(p.mat), esc(p.nome), esc(p.area)]), { rotulo: 'Participantes' })}`;
  }
  if (r.tipo === 'cap') { const d = S.diasCapacete(r, h); c += dl([['Colaborador', esc(r.colab)], ['Matrícula', esc(r.mat)], ['Área', esc(r.area)], ['Líder', esc(r.resp)], ['Início na área', br(r.data)], ['Troca do capacete', r.troca ? `${br(r.troca)} ${etiqueta(`${d} dias na área`, 'ok')}` : etiqueta(`Aguardando · ${d} dias na área`, d > 90 ? 'critico' : 'atencao')], ['Nota', esc(String(r.nota ?? ''))], ['Observação', esc(r.obs)]]); }
  if (r.tipo === 'trab') { const s = S.situacaoTrab(r, h); c += dl([['Atividade', esc(r.ativ)], ['Descrição', esc(r.desc)], ['Área', esc(r.area)], ['Responsável', esc(r.resp)], ['Data programada', br(r.data)], ['Prazo', br(r.prazo)], ['Frequência', esc(S.FREQ[r.freq || ''])], ['Situação', etiqueta(S.NOMES_SIT_TRAB[s], SIT_TRAB[s])], ['Data de realização', br(r.conclEm)], ['Observações', esc(r.obs)]]); }
  if (r.tipo === 'plano') {
    const pc = S.pctPlano(r);
    c += dl([['Objetivo', esc(r.obj)], ['Descrição', esc(r.desc)], ['Área responsável', esc(r.area)], ['Responsável', esc(r.resp)], ['Início e prazo final', `${br(r.data)} a ${br(r.prazo)}${S.vencida(r, h) ? ' ' + etiqueta('Prazo vencido', 'critico') : ''}`], ['Situação', esc(S.nomeStatus(r.status, 'plano'))], ['Execução', `${pc}% ${barra(pc)}`], ['Indicadores', esc(r.inds)], ['Metas', esc(r.metas)]]);
    c += `<h4 class="ses-h4">Etapas</h4>${(r.etapas || []).length ? tabela([{ t: 'Etapa' }, { t: 'Responsável' }, { t: 'Prazo' }, { t: 'Situação' }], r.etapas.map(e => [esc(e.t), esc(e.resp || ''), br(e.prazo), e.feita ? etiqueta('Feita', 'ok') : S.etapaVencida(e, h) ? etiqueta('Atrasada', 'critico') : etiqueta('A fazer', 'atencao')]), { rotulo: 'Etapas' }) : '<p class="muted small">Sem etapas.</p>'}`;
  }
  if ((r.fotos || []).length) c += `<h4 class="ses-h4">Evidências fotográficas</h4><div class="sgfotos">${minis(r)}</div>`;
  const podeAcao = S.criaU(ME) && ['sopsif', 'plano', 'fps', 'cant', 'cam', 'dcp'].includes(r.tipo);
  if (ac.length || podeAcao) c += `<h4 class="ses-h4">Ações vinculadas <span class="muted small">${ac.length}</span></h4>${ac.length ? `<div class="ses-lista">${listaAcoes(ac)}</div>` : '<p class="muted small m0">Nenhuma ação ainda.</p>'}${podeAcao ? `<div class="row-gap">${botao(`${I.plus} Ação`, `data-act="sesNovaAcao" data-origem="${esc(r.id)}"`)}</div>` : ''}`;
  if (r.tipo === 'plano' && S.editaU(ME, r)) c += `<h4 class="ses-h4">Registrar atualização</h4><div class="p-form">${campo('O que foi feito', area('ses_atu', '', 1000, 2))}${blocoFotos(null, FM ? FM.fotos : [])}<div class="row-gap">${botao('Registrar atualização', `data-act="sesAtualizar" data-id="${esc(r.id)}"`)}</div><p class="err" id="sesErr" role="alert" hidden></p></div>`;
  c += `<h4 class="ses-h4">Histórico</h4>${histHtml(r.hist)}<p class="muted small">Registrado por ${esc(r.porNome || '—')}.</p>`;
  return c;
}
function abrirReg(id) {
  const r = achaReg(id); if (!r) return toast('Registro não encontrado (pode ter sido excluído).');
  FM = { tipo: r.tipo, reg: r, x: null, fotos: [], detalhe: true };
  const pe = [S.editaU(ME, r) ? `<button type="button" class="btn pri" data-act="sesEditar" data-id="${esc(r.id)}">Editar</button>` : '', `<button type="button" class="btn" data-act="sesRelReg" data-id="${esc(r.id)}">${I.print} Relatório</button>`, S.adminU(ME) ? `<button type="button" class="btn ghost danger" data-act="sesExcluir" data-col="sesreg" data-id="${esc(r.id)}">Excluir</button>` : ''].join('');
  folha({ titulo: S.TIPOS_REG[r.tipo], sub: esc(S.rotuloReg(r)), corpo: detalheReg(r), rodape: pe });
}

/* ---------- ação: detalhe, acompanhamento e nova ---------- */
function corpoAcao(a, nova) {
  const x = FM.x; const edTudo = nova || S.sesmtU(ME) || (S.criaU(ME) && a.por === ME.uid && !S.FINAL.includes(a.status)); const exe = nova || S.executaU(ME, a);
  let c = '';
  if (!nova) {
    const o = a.origem || {}; const reg = o.id ? achaReg(o.id) : null;
    c += dl([['Identificação', esc(S.codigo(a.id))], ['Origem', `${esc(S.ORIGENS[o.tipo] || '—')}${o.rot ? ' · ' + esc(o.rot) : ''}${reg ? ` <button type="button" class="btn sm" data-act="sesReg" data-id="${esc(reg.id)}">Abrir</button>` : ''}`], ['Data de abertura', br(a.aberta)], ['Situação', etqAcao(a)], ['Data de conclusão', br(a.conclEm)], ['Aberta por', esc(a.porNome || '')]]);
  }
  c += '<div class="p-form">';
  c += edTudo ? campo('Descrição da ação', area('ses_desc', x.desc, 2000, 2), 1) : dl([['Ação', esc(a.desc)]]);
  c += edTudo ? `<div class="row2">${campo('Área', selArea('ses_area', x.area), 1)}${campo('Responsável', selResp('ses_resp', x.resp), 1)}</div>${campo('Prazo', data('ses_prazo', x.prazo), 1)}` : dl([['Área', esc(a.area)], ['Responsável', esc(a.resp)], ['Prazo', br(a.prazo)]]);
  if (!nova && exe) {
    const sts = S.sesmtU(ME) ? S.STATUS : ['aberta', 'andamento', 'concluida'];
    c += `<div class="row2">${campo('Situação', `<select class="in" id="ses_status">${sts.map(s => `<option value="${s}" ${s === x.status ? 'selected' : ''}>${S.nomeStatus(s)}</option>`).join('')}</select>`)}${campo('Andamento (vai para o histórico)', txt('ses_nota', '', 300, 'placeholder="Ex.: material pedido"'))}</div>`;
    c += campo('Evidência de execução', area('ses_evid', x.evid, 2000, 2));
    c += `<h4 class="ses-h4">Fotos da evidência</h4>${blocoFotos(a, FM.fotos)}`;
  } else if (!nova) c += dl([['Evidência de execução', esc(a.evid)]]) + ((a.fotos || []).length ? `<div class="sgfotos">${minis(a)}</div>` : '');
  if (nova) c += `<h4 class="ses-h4">Fotos (opcional)</h4>${blocoFotos(null, FM.fotos)}`;
  c += '<p class="err" id="sesErr" role="alert" hidden></p></div>';
  if (!nova) c += `<h4 class="ses-h4">Histórico</h4>${histHtml(a.hist)}`;
  return c;
}
function abrirAcao(id, origemId) {
  const a = id ? achaAcao(id) : null; if (id && !a) return toast('Ação não encontrada (pode ter sido excluída ou não estar no seu acesso).');
  const reg = origemId ? achaReg(origemId) : null;
  const x = a ? JSON.parse(JSON.stringify(a)) : S.novaAcao({ origem: reg ? S.origemDe(reg) : undefined, area: reg ? reg.area : '', conj: reg ? reg.conj : '', resp: '', prazo: '' }, hoje());
  FM = { tipo: 'acao', reg: a, x, fotos: [], origem: reg };
  const pode = !a || S.executaU(ME, a);
  const pe = [pode ? `<button type="button" class="btn pri" data-act="sesSalvarAcao">${a ? 'Salvar' : 'Abrir ação'}</button>` : '', a ? `<button type="button" class="btn" data-act="sesRelAcao" data-id="${esc(a.id)}">${I.print} Relatório</button>` : '', a && S.adminU(ME) ? `<button type="button" class="btn ghost danger" data-act="sesExcluir" data-col="sesacoes" data-id="${esc(a.id)}">Excluir</button>` : '', `<button type="button" class="btn" data-sesfechar>${pode ? 'Cancelar' : 'Fechar'}</button>`].join('');
  folha({ titulo: a ? `Ação ${S.codigo(a.id)}` : 'Nova ação', sub: reg ? esc(S.rotuloReg(reg)) : a ? esc(a.origem && a.origem.rot) : 'Ação avulsa', corpo: corpoAcao(a, !a), rodape: pe });
}
async function salvarAcao() {
  const a = FM.reg; const x = FM.x;
  const ler = id => (document.getElementById(id) ? val(id) : null);
  for (const k of ['desc', 'area', 'prazo', 'status', 'evid']) { const v = ler('ses_' + k); if (v !== null) x[k] = v; }
  if (document.getElementById('ses_resp')) { x.resp = val('ses_resp'); x.respUid = uidDe(x.resp); }
  x.conj = conjDe(x.area);
  const f = S.faltaAcao({ ...x, novaFoto: FM.fotos.length > 0 }); if (FM.fotos.length + ((a && a.fotos) || []).length > S.MAX_FOTOS) f.push(`No máximo ${S.MAX_FOTOS} fotos.`);
  if (f.length) return erroForm(f);
  const h = hoje();
  try {
    if (!a) {
      const d = { ...x, aberta: h, hist: [S.histItem(ME, FM.origem ? `Ação aberta a partir de: ${S.rotuloReg(FM.origem)}` : 'Ação avulsa aberta')] };
      if (FM.origem) d.origem = S.origemDe(FM.origem);
      DB.sesSalvarAcao(null, d, FM.fotos);
      DB.log(`SESMT: abriu ação "${d.desc.slice(0, 60)}" (${d.resp})`, 'seguranca'); toast('Ação aberta');
    } else {
      const edTudo = S.sesmtU(ME) || (S.criaU(ME) && a.por === ME.uid && !S.FINAL.includes(a.status));
      const campos = edTudo ? ['desc', 'area', 'conj', 'resp', 'respUid', 'prazo', 'status', 'evid'] : ['status', 'evid'];
      const d = {}; for (const k of campos) if ((x[k] ?? '') !== (a[k] ?? '')) d[k] = x[k];
      if (d.status === 'concluida') d.conclEm = h; else if (d.status && a.status === 'concluida') d.conclEm = '';
      const novos = S.mudancas(a, d, { status: 'status', resp: 'Responsável', prazo: 'Prazo', desc: 'Descrição', area: 'Área', evid: 'Evidência' }, 'acao');
      const nota = val('ses_nota'); if (nota) novos.push('Andamento: ' + nota);
      if (FM.fotos.length) novos.push(`${FM.fotos.length} foto${FM.fotos.length === 1 ? '' : 's'} de evidência`);
      if (!novos.length) { fecharFolha(); return; }
      d.hist = S.juntarHist(a.hist, novos.map(t => S.histItem(ME, t)));
      DB.sesSalvarAcao(a, d, FM.fotos);
      DB.log(`SESMT: ação ${S.codigo(a.id)} · ${novos.join('; ').slice(0, 200)}`, 'seguranca'); toast('Ação atualizada');
    }
    fecharFolha(); render();
  } catch (e) { erroForm([`Não foi possível salvar: ${e.message || e}`]); }
}

/* ---------- relatórios (papel / PDF) e Excel ---------- */
function imprimir(rel, extra = '') {
  const view = $('view'); if (!view) return;
  fecharFolha();
  const box = document.createElement('div'); box.className = 'indpapelbox'; box.innerHTML = papelRelatorio(rel) + (extra ? `<div class="paper resumo indpapel ses-papel-fotos">${extra}</div>` : '');
  view.prepend(box); document.body.classList.add('indpapel');
  let feito = false;
  const volta = () => { if (feito) return; feito = true; box.remove(); document.body.classList.remove('indpapel'); window.removeEventListener('afterprint', volta); };
  window.addEventListener('afterprint', volta);
  setTimeout(() => window.print(), 150);
}
const fotosPapel = (titulo, l) => (l.length ? `<h4>${esc(titulo)}</h4><div class="ses-papel-g">${l.map(([m, leg]) => `<figure><img src="${m}" alt=""><figcaption>${esc(leg)}</figcaption></figure>`).join('')}</div>` : '');
const agora = () => new Date().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
const tabAcoes = (l, titulo = 'Ações vinculadas') => ({ titulo, cols: [{ t: 'Código' }, { t: 'Ação' }, { t: 'Responsável' }, { t: 'Prazo' }, { t: 'Situação' }, { t: 'Conclusão' }, { t: 'Evidência' }], linhas: l.map(a => [S.codigo(a.id), a.desc, a.resp, br(a.prazo), sitAcao(a, hoje())[0], br(a.conclEm), a.evid || '']), vazio: 'Nenhuma ação.' });
function relReg(r) {
  const ac = acoesDe(r); const meta = [`Área: ${r.area}`, `Responsável: ${r.resp || '—'}`, `Data: ${br(r.data)}`, `Gerado em: ${agora()}`];
  const tabelas = []; const kpis = [];
  if (r.tipo === 'sopsif') { kpis.push({ v: S.nomeStatus(r.status), rot: 'Situação' }, { v: br(r.prazo) || '—', rot: 'Prazo' }, { v: ac.length, rot: 'Ações' }); tabelas.push({ titulo: 'Anomalia', cols: [{ t: 'Campo' }, { t: 'Informação' }], linhas: [['Número', r.num], ['Descrição', r.desc], ['Plano de ação', r.plano || ''], ['Data de conclusão', br(r.conclEm)]] }); }
  if (r.tipo === 'fps' || r.tipo === 'cant') { const p = S.conformidade(r.itens); kpis.push({ v: p, fmt: 'pct1', rot: 'Conformidade' }, { v: S.naoConformes(r.itens).length, rot: 'Não conformidades' }, { v: ac.length, rot: 'Ações' }); tabelas.push({ titulo: `Checklist ${r.tipo === 'fps' ? 'FPS' : S.CATS[r.cat]}${r.local ? ' · ' + r.local : ''}`, sub: 'Resultado do checklist interno; não atesta conformidade legal.', cols: [{ t: '#' }, { t: 'Item' }, { t: 'Requisito interno' }, { t: 'Resultado' }, { t: 'Observação' }], linhas: (r.itens || []).map((i, k) => [k + 1, i.t, i.ref || '', (S.RESULT.find(x => x[0] === i.r) || ['', ''])[1], i.obs || '']) }); if (r.obs) tabelas.push({ titulo: 'Observações gerais', cols: [{ t: 'Texto' }], linhas: [[r.obs]] }); }
  if (r.tipo === 'cam') { const os = r.obs || []; kpis.push({ v: os.filter(o => o.tipo === 'boa').length, rot: 'Boas práticas' }, { v: os.filter(o => o.tipo === 'desvio').length, rot: 'Desvios' }, { v: ac.length, rot: 'Ações' }); meta.splice(2, 0, `Horário: ${r.hora}`, `Participantes: ${r.partic || '—'}`); tabelas.push({ titulo: 'Observações', cols: [{ t: '#' }, { t: 'Tipo' }, { t: 'Descrição' }, { t: 'Recomendação' }], linhas: os.map((o, k) => [k + 1, o.tipo === 'desvio' ? 'Desvio' : 'Boa prática', o.t, o.rec || '']) }); if (r.recom) tabelas.push({ titulo: 'Recomendações gerais', cols: [{ t: 'Texto' }], linhas: [[r.recom]] }); }
  if (r.tipo === 'trab') { kpis.push({ v: S.NOMES_SIT_TRAB[S.situacaoTrab(r, hoje())], rot: 'Situação' }, { v: br(r.conclEm) || '—', rot: 'Realizada em' }); tabelas.push({ titulo: r.ativ, cols: [{ t: 'Campo' }, { t: 'Informação' }], linhas: [['Descrição', r.desc || ''], ['Prazo', br(r.prazo)], ['Frequência', S.FREQ[r.freq || '']], ['Observações', r.obs || '']] }); }
  if (r.tipo === 'plano') { kpis.push({ v: S.pctPlano(r), fmt: 'pct', rot: 'Execução' }, { v: S.nomeStatus(r.status, 'plano'), rot: 'Situação' }, { v: br(r.prazo), rot: 'Prazo final' }); tabelas.push({ titulo: r.nome, cols: [{ t: 'Campo' }, { t: 'Informação' }], linhas: [['Objetivo', r.obj], ['Descrição', r.desc || ''], ['Indicadores', r.inds || ''], ['Metas', r.metas || '']] }, { titulo: 'Etapas', cols: [{ t: 'Etapa' }, { t: 'Responsável' }, { t: 'Prazo' }, { t: 'Situação' }], linhas: (r.etapas || []).map(e => [e.t, e.resp || '', br(e.prazo), e.feita ? 'Feita' : 'A fazer']) }); }
  if (r.tipo === 'dcp') {
    meta.splice(0, 0, `Ocorrência: ${r.ocorr}`, `Empresa: ${r.empresa || '—'}`); kpis.push({ v: (r.pessoas || []).length, rot: 'Participantes' }, { v: ac.length, rot: 'Ações' });
    tabelas.push({ titulo: 'Perguntas', cols: [{ t: '#' }, { t: 'Pergunta' }, { t: 'Resposta da equipe' }], linhas: (r.pergs || []).map((p, k) => [k + 1, p.p, p.r || '']) },
      { titulo: 'Participantes', sub: 'Lista de presença', cols: [{ t: 'Ordem' }, { t: 'Registro' }, { t: 'Nome' }, { t: 'Área' }, { t: 'Assinatura' }], linhas: (r.pessoas || []).map((p, k) => [k + 1, p.mat || '', p.nome, p.area || '', '']) });
  }
  if (r.tipo === 'cap') { kpis.push({ v: S.diasCapacete(r, hoje()), rot: r.troca ? 'Dias até a troca' : 'Dias na área' }, { v: r.nota === '' ? '—' : r.nota, rot: 'Nota' }); tabelas.push({ titulo: r.colab, cols: [{ t: 'Campo' }, { t: 'Informação' }], linhas: [['Matrícula', r.mat || ''], ['Líder', r.resp || ''], ['Início na área', br(r.data)], ['Troca do capacete', br(r.troca) || 'Aguardando'], ['Observação', r.obs || '']] }); }
  if (ac.length) tabelas.push(tabAcoes(ac));
  tabelas.push({ titulo: 'Histórico', cols: [{ t: 'Quando' }, { t: 'Quem' }, { t: 'O quê' }], linhas: (r.hist || []).map(i => [new Date(i.em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }), i.nome || '', i.t]) });
  const fotos = [...(r.minis || []).map(m => [m, 'Registro']), ...ac.flatMap(a => (a.minis || []).map(m => [m, `Ação ${S.codigo(a.id)}`]))];
  imprimir({ titulo: S.TIPOS_REG[r.tipo], papel: `${S.TIPOS_REG[r.tipo].toUpperCase()} · ${S.rotuloReg(r)}`, meta, kpis, tabelas }, fotosPapel('Evidências fotográficas', fotos));
}
function relAcao(a) {
  imprimir({ titulo: 'Ação', papel: `AÇÃO ${S.codigo(a.id)} · ${S.ORIGENS[a.origem && a.origem.tipo] || ''}`, meta: [`Área: ${a.area}`, `Responsável: ${a.resp}`, `Origem: ${(a.origem && a.origem.rot) || 'avulsa'}`, `Gerado em: ${agora()}`],
    kpis: [{ v: sitAcao(a, hoje())[0], rot: 'Situação' }, { v: br(a.aberta), rot: 'Abertura' }, { v: br(a.prazo), rot: 'Prazo' }, { v: br(a.conclEm) || '—', rot: 'Conclusão' }],
    tabelas: [{ titulo: 'Ação', cols: [{ t: 'Campo' }, { t: 'Informação' }], linhas: [['Descrição', a.desc], ['Evidência de execução', a.evid || '']] }, { titulo: 'Histórico', cols: [{ t: 'Quando' }, { t: 'Quem' }, { t: 'O quê' }], linhas: (a.hist || []).map(i => [new Date(i.em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }), i.nome || '', i.t]) }] }, fotosPapel('Evidências fotográficas', (a.minis || []).map(m => [m, 'Evidência'])));
}
const txtFiltros = v => { const f = filtroDe(v); return [f.de || f.ate ? `Período: ${br(f.de) || 'início'} a ${br(f.ate) || 'hoje'}` : 'Período: tudo', f.area ? `Área: ${f.area}` : '', f.resp ? `Responsável: ${f.resp}` : '', f.cat ? `Categoria: ${S.ORIGENS[f.cat] || S.CATS[f.cat] || f.cat}` : ''].filter(Boolean); };
function relPainel() {
  const f = filtroDe('sespainel'); const P = S.painel(B().regs, B().acoes, f, hoje());
  const ac = S.filtrar(B().acoes, f, a => a.aberta);
  imprimir({ titulo: 'Painel do SESMT', papel: 'SESMT · RELATÓRIO CONSOLIDADO', meta: [...txtFiltros('sespainel'), `Gerado em: ${agora()}`],
    kpis: [{ v: P.acoes.pendentes, rot: 'Ações pendentes' }, { v: P.acoes.vencidas, rot: 'Ações vencidas' }, { v: P.acoes.pct, fmt: 'pct1', rot: 'Conclusão das ações' }, { v: P.trab.pct, fmt: 'pct1', rot: 'Execução do planejamento' }, { v: P.insp.conf, fmt: 'pct1', rot: 'Conformidade das inspeções' }, { v: P.cam.total, rot: 'Caminhadas seguras' }],
    tabelas: [
      { titulo: 'Resumo', meia: true, cols: [{ t: 'Indicador' }, { t: 'Valor', fmt: 'int' }], linhas: [['Anomalias SOPSIF', P.sopsif.total], ['SOPSIF abertas', P.sopsif.abertas], ['SOPSIF concluídas', P.sopsif.concluidas], ['Atividades programadas', P.trab.programadas], ['Atividades realizadas', P.trab.realizadas], ['Inspeções realizadas', P.insp.total], ['Desvios nas caminhadas', P.cam.desvios], ['Planos em andamento', P.planos.andamento]] },
      { titulo: 'Conformidade por categoria', meia: true, sub: 'Checklists internos; não atesta conformidade legal.', cols: [{ t: 'Categoria' }, { t: 'Inspeções', fmt: 'int' }, { t: 'Conformidade', fmt: 'pct1' }], linhas: Object.entries(S.CATS).map(([k, n]) => [n, P.insp.porCat[k].n, P.insp.porCat[k].media]) },
      { titulo: 'Por área', cols: [{ t: 'Área' }, { t: 'Inspeções', fmt: 'int' }, { t: 'Conformidade', fmt: 'pct1' }, { t: 'Ações em aberto', fmt: 'int' }, { t: 'Vencidas', fmt: 'int' }, { t: 'Desvios', fmt: 'int' }], linhas: P.porArea.map(a => [a.area, a.insp, a.conf, a.abertas, a.vencidas, a.desvios]) },
      tabAcoes(ac.filter(a => !S.FINAL.includes(a.status)), 'Ações em aberto')
    ] });
}
const linhasRegs = (tipo, l) => {
  if (tipo === 'sopsif') return [['Número', 'Data de lançamento', 'Área', 'Descrição', 'Responsável', 'Plano de ação', 'Prazo', 'Situação', 'Data de conclusão', 'Ações', 'Fotos'], ...l.map(r => [r.num, br(r.data), r.area, r.desc, r.resp, r.plano || '', br(r.prazo), S.nomeStatus(r.status), br(r.conclEm), acoesDe(r).length, (r.fotos || []).length])];
  if (tipo === 'fps' || tipo === 'cant') return [['Data', 'Categoria', 'Área', 'Local', 'Responsável', 'Conformidade (%)', 'Itens avaliados', 'Não conformidades', 'Ações geradas', 'Observações'], ...l.map(r => [br(r.data), r.tipo === 'fps' ? 'FPS' : S.CATS[r.cat], r.area, r.local || '', r.resp, S.conformidade(r.itens), (r.itens || []).filter(i => i.r !== 'na').length, S.naoConformes(r.itens).length, acoesDe(r).length, r.obs || ''])];
  if (tipo === 'cam') return [['Data', 'Horário', 'Área', 'Local', 'Responsável', 'Participantes', 'Boas práticas', 'Desvios', 'Ações geradas', 'Recomendações'], ...l.map(r => [br(r.data), r.hora, r.area, r.local || '', r.resp, r.partic || '', (r.obs || []).filter(o => o.tipo === 'boa').length, (r.obs || []).filter(o => o.tipo === 'desvio').length, acoesDe(r).length, r.recom || ''])];
  if (tipo === 'trab') return [['Atividade', 'Descrição', 'Área', 'Responsável', 'Data programada', 'Prazo', 'Frequência', 'Situação', 'Data de realização', 'Observações'], ...l.map(r => [r.ativ, r.desc || '', r.area, r.resp, br(r.data), br(r.prazo), S.FREQ[r.freq || ''], S.NOMES_SIT_TRAB[S.situacaoTrab(r, hoje())], br(r.conclEm), r.obs || ''])];
  if (tipo === 'dcp') return [['Data', 'Ocorrência', 'Empresa', 'Supervisor / líder', 'Área', ...S.PERGUNTAS_DCP.map((p, k) => `Pergunta ${k + 1}`), 'Participantes', 'Nomes dos participantes', 'Ações geradas'], ...l.map(r => [br(r.data), r.ocorr, r.empresa || '', r.resp, r.area, ...S.PERGUNTAS_DCP.map((p, k) => ((r.pergs || [])[k] || {}).r || ''), (r.pessoas || []).length, (r.pessoas || []).map(p => p.nome).join('; '), acoesDe(r).length])];
  if (tipo === 'cap') { const rk = S.rankingCapacete(l); return [['Colaborador', 'Matrícula', 'Área', 'Líder', 'Início na área', 'Data da troca', 'Dias até a troca / na área', 'Situação', 'Observação', 'Nota', 'Ranking'], ...l.map(r => [r.colab, r.mat || '', r.area, r.resp || '', br(r.data), br(r.troca), S.diasCapacete(r, hoje()), r.troca ? 'Trocado' : 'Aguardando troca', r.obs || '', r.nota === '' ? '' : r.nota, rk.get(r.id) || ''])]; }
  return [['Plano', 'Objetivo', 'Área', 'Responsável', 'Início', 'Prazo final', 'Etapas', 'Etapas feitas', 'Execução (%)', 'Situação', 'Indicadores', 'Metas'], ...l.map(r => [r.nome, r.obj, r.area, r.resp, br(r.data), br(r.prazo), (r.etapas || []).length, (r.etapas || []).filter(e => e.feita).length, S.pctPlano(r), S.nomeStatus(r.status, 'plano'), r.inds || '', r.metas || ''])];
};
const linhasAcoes = l => [['Código', 'Origem', 'Registro de origem', 'Descrição', 'Área', 'Responsável', 'Abertura', 'Prazo', 'Situação', 'Conclusão', 'Evidência', 'Fotos'], ...l.map(a => [S.codigo(a.id), S.ORIGENS[a.origem && a.origem.tipo] || '', (a.origem && a.origem.rot) || '', a.desc, a.area, a.resp, br(a.aberta), br(a.prazo), sitAcao(a, hoje())[0], br(a.conclEm), a.evid || '', (a.fotos || []).length])];
async function excel(v) {
  const TIPO = { sessop: 'sopsif', sesfps: 'fps', sescant: 'cant', sescam: 'cam', sestrab: 'trab', sesplano: 'plano', sesdcp: 'dcp', sescap: 'cap' };
  let abasX;
  if (v === 'sesacoes') abasX = [{ nome: 'Planos de ação', linhas: linhasAcoes(S.filtrar(B().acoes, filtroDe(v), a => a.aberta)) }];
  else if (v === 'sespainel') { const f = filtroDe(v); abasX = [['sopsif', 'SOPSIF'], ['fps', 'Inspeção FPS'], ['cant', 'Canteiro'], ['cam', 'Caminhadas'], ['trab', 'Plano de trabalho'], ['plano', 'Planos de segurança'], ['dcp', 'DCP'], ['cap', 'Troca de capacete']].map(([t, n]) => ({ nome: n, linhas: linhasRegs(t, S.filtrar(regsDe(t), { ...f, status: '', ...(t === 'plano' || t === 'cap' ? { de: '', ate: '' } : {}) })) })); abasX.unshift({ nome: 'Planos de ação', linhas: linhasAcoes(S.filtrar(B().acoes, f, a => a.aberta)) }); }
  else if (v === 'sestrab') { const u = U().trab; const [de, ate] = u.per === 'mes' ? S.mesDe(u.ref) : S.semanaDe(u.ref); abasX = [{ nome: 'Plano de trabalho', linhas: linhasRegs('trab', S.filtrar(regsDe('trab'), { ...F(v), de, ate, status: '' })) }]; }
  else abasX = [{ nome: S.TIPOS_REG[TIPO[v]], linhas: linhasRegs(TIPO[v], S.filtrar(regsDe(TIPO[v]), { ...filtroDe(v), ...(v === 'sesplano' || v === 'sescap' ? { de: '', ate: '', status: '' } : {}) })) }];
  try { await baixarExcel(`SESMT - ${v === 'sespainel' ? 'consolidado' : abasX[0].nome} - ${hoje()}`, abasX); toast('Planilha baixada'); } catch (e) { toast('Não foi possível exportar: ' + (e.message || e)); }
}

/* ---------- ações dos botões ---------- */
Object.assign(acoes, {
  sesNovo: (t, d) => { if (!S.criaU(ME)) return toast('Seu perfil não registra no SESMT.'); abrirForm(d.tipo, null); },
  sesReg: (t, d) => abrirReg(d.id),
  sesEditar: (t, d) => { const r = achaReg(d.id); if (r) abrirForm(r.tipo, r); },
  sesSalvar: () => salvarForm(),
  sesAcao: (t, d) => abrirAcao(d.id),
  sesNovaAcao: (t, d) => { if (!S.criaU(ME)) return; abrirAcao('', d.origem || ''); },
  sesSalvarAcao: () => salvarAcao(),
  sesFoto: (t, d) => { if (d.id) verFoto(d.id, (t.querySelector('img') || {}).src); },
  sesTirarFoto: (t, d) => { if (!FM) return; FM.fotos.splice(+d.i, 1); pintarFotos(); },
  sesRes: (t, d) => { if (!FM || !FM.x) return; lerForm(); const it = FM.x.itens[+d.k]; it.r = it.r === d.r ? '' : d.r; redesenharForm(); },
  sesCat: (t, d) => { if (!FM || FM.reg) return; lerForm(); FM.x.cat = d.cat; FM.x.itens = S.itensInsp(B().cfg, d.cat); const c = $('sesCorpo'); if (c) c.innerHTML = corpoForm(); },
  sesObsNova: (t, d) => { lerForm(); FM.x.obs.push({ tipo: d.tipo, t: '', rec: '' }); redesenharForm(); },
  sesObsTirar: (t, d) => { lerForm(); FM.x.obs.splice(+d.k, 1); redesenharForm(); },
  sesPessoaNova: () => { lerForm(); if (FM.x.pessoas.length >= S.MAX_PESSOAS) return toast(`No máximo ${S.MAX_PESSOAS} participantes.`); FM.x.pessoas.push({ mat: '', nome: '', area: FM.x.area || '' }); redesenharForm(); const n = document.getElementById(`ses_pn${FM.x.pessoas.length - 1}`); if (n) n.focus(); },
  sesPessoaTirar: (t, d) => { lerForm(); FM.x.pessoas.splice(+d.k, 1); if (!FM.x.pessoas.length) FM.x.pessoas.push({ mat: '', nome: '', area: '' }); redesenharForm(); },
  sesImportar: (t, d) => { if (!S.criaU(ME)) return; const i = $('sesArq'); if (!i) return; i.dataset.tipo = d.tipo; i.value = ''; i.click(); },
  sesEtapaNova: () => { lerForm(); FM.x.etapas.push({ t: '', resp: '', prazo: '', feita: false }); redesenharForm(); },
  sesEtapaTirar: (t, d) => { lerForm(); FM.x.etapas.splice(+d.k, 1); redesenharForm(); },
  sesAtualizar: (t, d) => {
    const r = achaReg(d.id); const nota = val('ses_atu'); if (!r) return;
    if (!nota && !FM.fotos.length) return erroForm(['Escreva o que foi feito ou anexe uma foto.']);
    if (FM.fotos.length + (r.fotos || []).length > S.MAX_FOTOS) return erroForm([`No máximo ${S.MAX_FOTOS} fotos.`]);
    DB.sesSalvarReg(r, { hist: S.juntarHist(r.hist, [S.histItem(ME, `Atualização: ${nota || 'evidência anexada'}${FM.fotos.length ? ` (+${FM.fotos.length} foto${FM.fotos.length === 1 ? '' : 's'})` : ''}`)]) }, FM.fotos);
    DB.log(`SESMT: atualização no plano "${r.nome}"`, 'seguranca'); toast('Atualização registrada'); fecharFolha(); render();
  },
  sesExcluir: (t, d) => {
    if (!S.adminU(ME)) return;
    if (t.dataset.ok !== '1') { t.dataset.ok = '1'; t.textContent = 'Confirmar exclusão'; toast('Toque de novo para excluir. O registro sai das telas, mas fica guardado no banco.'); return; }
    DB.sesApagar(d.col, d.id); DB.log(`SESMT: excluiu ${d.col === 'sesacoes' ? 'a ação' : 'o registro'} ${S.codigo(d.id)}`, 'seguranca'); toast('Excluído'); fecharFolha(); render();
  },
  sesRelReg: (t, d) => { const r = achaReg(d.id); if (r) relReg(r); },
  sesRelAcao: (t, d) => { const a = achaAcao(d.id); if (a) relAcao(a); },
  sesRelPainel: () => relPainel(),
  sesExcel: (t, d) => excel(d.v),
  sesTrabNav: (t, d) => { const u = U().trab; const n = +d.n; if (!n) u.ref = hoje(); else if (u.per === 'mes') { const [y, m] = u.ref.split('-').map(Number); const x = new Date(Date.UTC(y, m - 1 + n, 1)); u.ref = `${x.getUTCFullYear()}-${String(x.getUTCMonth() + 1).padStart(2, '0')}-01`; } else u.ref = add(u.ref, 7 * n); salvarUI(); render(); },
  sesCkNovo: () => { CK.itens.push({ id: S.novoIdItem([...CK.itens, ...S.checklist(B().cfg, CK.cat)], CK.cat), t: '', ref: '', ativo: true }); CK.mudou = true; render(); },
  sesCkTirar: (t, d) => { CK.itens.splice(+d.k, 1); CK.mudou = true; render(); },
  sesCkMover: (t, d) => { const k = +d.k, j = k + +d.n; if (j < 0 || j >= CK.itens.length) return; [CK.itens[k], CK.itens[j]] = [CK.itens[j], CK.itens[k]]; CK.mudou = true; render(); },
  sesCkSalvar: () => {
    if (!S.configuraU(ME)) return toast('Só o administrador e o Gestor da Segurança alteram os checklists.');
    const itens = CK.itens.filter(i => i.t.trim()).slice(0, S.MAX_ITENS);
    const check = { ...((B().cfg && B().cfg.check) || {}), [CK.cat]: itens };
    DB.sesSalvarCfg({ check }); DB.log(`SESMT: checklist ${S.CATS[CK.cat]} salvo (${itens.length} itens)`, 'seguranca');
    CK = null; toast('Checklist salvo'); render();
  },
  sesResps: () => sincronizarResps(true)
});
// Seletores de aba (data-ses-*), filtros (data-sesf) e itens do checklist (data-sesck).
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-ses-cat],[data-ses-per],[data-ses-vista],[data-ses-planos],[data-ses-ck]'); if (!b) return;
  const u = U(); const d = b.dataset;
  if (d.sesCat !== undefined) u.catLista = d.sesCat;
  if (d.sesPer) u.trab.per = d.sesPer;
  if (d.sesVista) u.trab.vista = d.sesVista;
  if (d.sesPlanos) u.planos = d.sesPlanos;
  if (d.sesCk) { u.ck = d.sesCk; CK = null; }
  salvarUI(); render();
});
document.addEventListener('change', async e => {
  const t = e.target; const d = t.dataset || {};
  if (d.sesf) { const [v, k] = d.sesf.split('|'); F(v)[k] = t.value; salvarUI(); render(); return; }
  if (d.sesck && CK) { const [k, c] = d.sesck.split('|'); CK.itens[+k][c] = c === 'ativo' ? t.checked : t.value; CK.mudou = true; return; }
  if (t.id === 'sesArq' && t.files && t.files[0]) { const f = t.files[0]; if (t.dataset.tipo === 'cap') importarCap(f); else importarDCP(f); return; }
  if (t.id === 'sesFotoIn' && FM) {
    const fs = [...(t.files || [])]; t.value = '';
    const ja = FM.reg ? (FM.reg.fotos || []).length : 0;
    for (const f of fs) { if (FM.fotos.length + ja >= S.MAX_FOTOS) { toast(`No máximo ${S.MAX_FOTOS} fotos.`); break; } try { FM.fotos.push(await reduzir(f)); } catch (err) { toast(err.message || 'Não foi possível abrir a foto.'); } }
    pintarFotos();
  }
});
document.addEventListener('input', e => {
  const t = e.target; if (!t.dataset || !t.dataset.sesq) return;
  const v = t.dataset.sesq; F(v).q = t.value; clearTimeout(window._sesq);
  window._sesq = setTimeout(() => { render(); const i = document.querySelector(`[data-sesq="${v}"]`); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 300);
});
