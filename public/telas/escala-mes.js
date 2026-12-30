// Gestão › Escala do mês: em que rota cada pessoa vai trabalhar no mês, por área (quadro por rota).
// Uma coluna por rota com "tem X / precisa Y" (Y = efetivo padrão da rota, de Rotas e configurações). Toca nas pessoas
// para marcar e "Mover para…" leva todas de uma vez para outra rota. O plano fica em escmes/{conjunto}_{AAAA-MM}
// (contas/escala-mes.js; firestore.rules › escmes). Supervisor (das áreas dele), coordenador e gestor da Gestão
// montam o rascunho com o período (início e fim) e enviam para aprovação; o Técnico de Processo E o coordenador
// aprovam (qualquer um devolve com o motivo). Aprovada, as mudanças aparecem em RH › Colaboradores como "ajustes da
// escala" e o RH troca a rota no cadastro a partir do início do período (só então vale na Escala do dia).
// (Até 2026-12-03 o administrador confirmava e aplicava daqui; docs antigos 'confirmado' contam como aprovados.)
// "Imprimir escala": uma folha por área com as rotas do mês escolhido (já com o plano), pessoas, líder e assinaturas.
// (Antes ficava em Indicadores › Resumo das atividades › Escala das áreas; mudou para cá em 2026-12-02.)
import { SETS, SET_KEYS, AREA_S, areasDoSet, today, monthLabel } from '../contas/cal.js';
import { indiceFerias, areasDoCadastro } from '../contas/acessos.js';
import { erroMov, MAX_MOVS, emprestimos } from '../contas/escala-mes.js';
import { ST_NOME, rotaPlanejada, idEscMes, mesesEscolha, quadro, mudancas, moverNoPlano, podeMontar, podeConfirmar, podeAprovarTec, podeAprovarCoord, travada, aprovada, aprovar, LIMPA_APROV, itensPlano, periodo, erroPeriodo, textoPeriodo, dataBR, fimDoMes, feriasNoMes, textoFerias } from '../contas/escala-mes.js';
import { vazio, carregando } from '../ui/padrao.js';
import { DB, esc, title, framed, MARCA_PAPEL } from '../nucleo/base.js';
import { ME, UI, SK, isAdmin, admDe, perfil, setsDe } from '../nucleo/estado.js';
import { acoes } from '../nucleo/acoes.js';
import { turmaDe, desligadoDe, regimeNome } from '../calc/presenca.js';
import { I } from '../ui/icones.js';
import { formSheet, toast } from '../ui/janelas.js';
import { render } from '../ui/shell.js';
import { vCalendario } from './escala-calendario.js';

const U = () => (UI.em ||= { mes: '', area: '', sel: [], imp: false, impArea: '' });
const hoje = () => today();
const cfg = () => (DB.dados(SK) && DB.dados(SK).config) || null;
const rotasDa = area => ((cfg() && cfg().rotas) || []).filter(r => r.area === area);
const nomesRotas = area => rotasDa(area).map(r => r.rota);
const colabsDa = area => ((DB.dados(SK) && DB.dados(SK).colabs[area]) || []);
const areasComRota = () => SETS[SK].areas.filter(a => rotasDa(a).length);
const quem = () => ({ admin: isAdmin(), admAtiv: admDe('ativ'), perfilGestao: perfil('gestao'), perfilOp: perfil('operacao'), areas: areasDoCadastro(ME, true), escopo: setsDe(ME).includes(SK) });
const mesAtual = () => { const u = U(); const ms = mesesEscolha(hoje()); if (!ms.includes(u.mes)) u.mes = ms[1]; return u.mes; };
const areaAtual = () => { const u = U(); const l = areasComRota(); if (!l.includes(u.area)) { const minhas = quem().areas.filter(a => l.includes(a)); u.area = minhas[0] || l[0] || ''; } return u.area; };
const docMes = () => { const mes = mesAtual(); if (DB.escMesWatch) DB.escMesWatch(SK, mes); return (DB.cache.escmes || {})[idEscMes(SK, mes)] || { loaded: false, d: null }; };
const planoDoc = () => (docMes().d && docMes().d.rotas) || {};
// Pessoas da área que ainda estão na empresa no começo do mês.
const ativos = (area, mes) => colabsDa(area).filter(c => { const d = desligadoDe(c); return !d || d >= mes + '-01'; });
let FERi = null, FERv = null;
const feriasDe = (c, dt) => { const l = (DB.cache.adm && DB.cache.adm.fLoaded && DB.cache.adm.ferias) || DB.cache.feriasAtivas || []; if (FERv !== l) { FERi = indiceFerias(l); FERv = l; } return FERi({ mat: c.mat, nome: c.nome }, dt); };

/* ---------- desenho ---------- */
// Cartão da pessoa numa linha (10/12/2026): nome e a turma (ou Adm.); a função só aparece quando é diferente da mais
// comum da rota (funcaoRota). O texto completo fica na dica ao passar o mouse.
function cartao(p, mes, pode, sel, funcaoRota = '') {
  const c = p.c; const t = turmaDe(c, mes + '-01'); const fe = textoFerias(feriasNoMes(c, mes, feriasDe));
  const marc = sel.includes(c.id);
  const fn = c.funcao ? title(c.funcao) : '';
  const info = [fn && fn !== funcaoRota ? fn : '', t ? t : 'Adm.'].filter(Boolean).join(' · ');
  const dica = [title(c.nome), fn, t ? `Turma ${t}` : 'Adm.'].filter(Boolean).join(' · ');
  const chips = `${p.de ? `<span class="pill warn">vem de ${esc(p.de)}</span>` : ''}${fe ? `<span class="pill neu">férias ${esc(fe)}</span>` : ''}`;
  const corpo = `<span class="em-l1" title="${esc(dica)}"><span class="em-n">${esc(title(c.nome))}</span><span class="em-i">${esc(info)}</span></span>${chips ? `<span class="em-chips">${chips}</span>` : ''}`;
  return pode ? `<button type="button" class="em-p${marc ? ' sel' : ''}${p.de ? ' mud' : ''}" data-act="emSel" data-id="${esc(c.id)}" aria-pressed="${marc}">${corpo}</button>`
    : `<div class="em-p${p.de ? ' mud' : ''}">${corpo}</div>`;
}
function coluna(col, mes, pode, sel) {
  const tom = !col.rota ? 'warn' : col.rota === 'GESTÃO' || !col.ef ? 'neu' : col.falta ? 'bad' : 'ok';
  const cont = col.rota && col.ef && col.rota !== 'GESTÃO' ? `${col.tem} / ${col.ef}` : `${col.tem}`;
  // "completa" saiu (o número verde já diz); fica só o que pede atenção.
  const dica = !col.rota ? 'rota que não existe mais' : col.rota === 'GESTÃO' ? 'liderança da área' : col.ef ? (col.falta ? `falta${col.falta > 1 ? 'm' : ''} ${col.falta}` : '') : 'sem efetivo padrão';
  const tit = col.rota && col.ef && col.rota !== 'GESTÃO' ? `${col.tem} ${col.tem === 1 ? 'escalado' : 'escalados'} de ${col.ef} do efetivo padrão` : `${col.tem} ${col.tem === 1 ? 'pessoa' : 'pessoas'}`;
  const conta = {}; col.pessoas.forEach(p => { const f = p.c.funcao ? title(p.c.funcao) : ''; if (f) conta[f] = (conta[f] || 0) + 1; });
  const fRota = (Object.entries(conta).sort((a, b) => b[1] - a[1])[0] || [''])[0];
  return `<section class="em-col" aria-label="${esc(col.rota || 'Sem rota')}"><header><b>${esc(col.rota || 'Sem rota')}</b><span class="pill ${tom}" title="${esc(tit)}">${cont}</span>${dica ? `<small>${esc(dica)}</small>` : ''}${fRota ? `<small class="em-fn">${esc(fRota)}</small>` : ''}</header>
    <div class="em-ps">${col.pessoas.length ? col.pessoas.map(p => cartao(p, mes, pode, sel, fRota)).join('') : '<p class="muted small m0">Ninguém nesta rota</p>'}</div></section>`;
}
function vEscalaMes() {
  if (!cfg()) return carregando();
  const u = U(), q = quem(), mes = mesAtual(), area = areaAtual();
  if (!area) return vazio('Nenhuma área com rotas', 'Crie as rotas em Administração › Rotas e configurações.');
  const dm = docMes(); if (!dm.loaded) return carregando();
  if (u.imp) return vImprimir(mes, dm.d || null);
  const d = dm.d || null, st = (d && d.st) || 'rascunho';
  const pode = podeMontar(q, area) && !travada(d), conf = podeConfirmar(q);
  const plano = planoDoc(), pa = plano[area] || {};
  const cs = ativos(area, mes), rs = rotasDa(area);
  const cols = quadro({ colabs: cs, rotas: rs, planoArea: pa });
  u.sel = u.sel.filter(id => cs.some(c => c.id === id));
  const mudArea = mudancas(cs, pa, nomesRotas(area));
  const todas = areasComRota().flatMap(a => mudancas(ativos(a, mes), plano[a] || {}, nomesRotas(a)).map(x => ({ ...x, area: a })));
  const faltam = cols.filter(c => c.falta).length;
  const ms = mesesEscolha(hoje());

  const per = periodo(d, mes);
  const quemAp = (n, em) => (n ? `${esc(title(n))}${em ? ` em ${esc(dataBR(String(em).slice(0, 10)))}` : ''}` : '');
  const stPill = `<span class="pill ${aprovada(d) || st === 'aplicado' ? 'ok' : st === 'enviado' ? 'warn' : 'neu'}">${ST_NOME[st] || st}</span>`;
  const aTec = podeAprovarTec(q), aCoord = podeAprovarCoord(q);
  const enviado = st === 'enviado';
  const botoes = [
    st !== 'enviado' && !aprovada(d) && pode ? '<button type="button" class="btn sm" data-act="emPeriodo">Mudar período</button>' : '',
    st !== 'enviado' && !aprovada(d) && pode && (todas.length || Object.keys((d && d.movs) || {}).length) ? '<button type="button" class="btn sm pri" data-act="emEnviar">Enviar para aprovação</button>' : '',
    enviado && aTec && !d.apTec ? '<button type="button" class="btn sm pri" data-act="emAprovar" data-q="tec">Aprovar (Técnico de Processo)</button>' : '',
    enviado && aCoord && !d.apCoord ? '<button type="button" class="btn sm pri" data-act="emAprovar" data-q="coord">Aprovar (coordenador)</button>' : '',
    enviado && (aTec || aCoord) ? '<button type="button" class="btn sm" data-act="emDevolver">Devolver</button>' : '',
    enviado && podeMontar(q, area) ? '<button type="button" class="btn sm ghost" data-act="emReabrir">Cancelar envio</button>' : '',
    aprovada(d) && conf ? '<button type="button" class="btn sm ghost" data-act="emReabrir">Reabrir (volta a rascunho)</button>' : '',
    `<button type="button" class="btn sm" data-act="emImprimir">${I.print} Imprimir escala</button>`,
    pode && mudArea.length ? `<button type="button" class="btn sm ghost" data-act="emLimparArea">Desfazer mudanças de ${esc(AREA_S[area] || area)}</button>` : ''
  ].join('');
  // Quadro da aprovação: Técnico de Processo e coordenador.
  const caixa = (t, n, em) => `<div class="em-ap${n ? ' ok' : ''}"><span>${t}</span><b>${n ? `✓ ${quemAp(n, em)}` : enviado ? 'Aguardando' : '—'}</b></div>`;
  const aprov = d && (enviado || aprovada(d))
    ? `<div class="em-aps">${caixa('Técnico de Processo', d.apTec ? d.apTecNome || 'aprovado' : '', d.apTecEm)}${caixa('Coordenador', d.apCoord ? d.apCoordNome || 'aprovado' : '', d.apCoordEm)}${st === 'confirmado' && d.confNome ? caixa('Administrador (antes da aprovação dupla)', d.confNome, d.confEm) : ''}</div>` : '';
  const aviso = enviado ? `<p class="em-aviso">Enviada${d.envNome ? ` por ${esc(title(d.envNome))}` : ''} para aprovação. Precisa do <b>Técnico de Processo</b> e do <b>coordenador</b>; enquanto isso o plano fica travado.</p>`
    : aprovada(d) ? `<p class="em-aviso"><b>Aprovada.</b> As mudanças aparecem em <b>RH › Colaboradores</b> como ajustes da escala. Quando o RH trocar a rota (a partir de ${esc(dataBR(per.ini))}), ela passa a valer na Escala do dia para os líderes apontarem.</p>`
      : st === 'rascunho' && d && d.devMot ? `<p class="em-aviso"><b>Devolvida${d.devNome ? ` por ${esc(title(d.devNome))}` : ''}:</b> ${esc(d.devMot)}</p>`
        : !pode && !aTec && !aCoord ? '<p class="muted small m0">Só para ver. Quem monta: supervisor (das áreas dele), coordenador e gestor da Gestão.</p>' : '';
  const ajuda = pode ? '<details class="legdet em-ajuda"><summary>Como funciona</summary><p class="muted small m0">Monte o rascunho, confira o período e envie para aprovação do Técnico de Processo e do coordenador. Toque nas pessoas para marcar e depois em "Mover para…"; tocar de novo desmarca.</p></details>' : '';

  const topo = `<div class="card em-topo"><div class="body">
    <div class="em-filtros"><div class="seg em-mes" role="tablist" aria-label="Mês">${ms.map(m => `<button type="button" role="tab" data-act="emMes" data-m="${m}" aria-selected="${m === mes}">${esc(monthLabel(m))}</button>`).join('')}</div>
    <label class="sel"><span>Área</span><select class="in" id="emArea">${areasComRota().map(a => `<option value="${esc(a)}" ${a === area ? 'selected' : ''}>${esc(AREA_S[a] || a)}${(plano[a] && Object.keys(plano[a]).length) ? ' •' : ''}</option>`).join('')}</select></label>
    ${stPill}<span class="pill neu" title="Período da escala">Período: ${esc(textoPeriodo(per))}</span>${botoes ? `<div class="row-gap em-bts">${botoes}</div>` : ''}</div>
    <p class="em-res"><span><b class="num">${cs.length}</b> ${cs.length === 1 ? 'pessoa' : 'pessoas'}</span><span><b class="num">${rs.length}</b> ${rs.length === 1 ? 'rota' : 'rotas'}</span><span><b class="num${faltam ? ' bad' : ''}">${faltam}</b> com falta</span><span><b class="num">${mudArea.length}</b> ${mudArea.length === 1 ? 'muda' : 'mudam'} de rota</span></p>
    ${aprov}${aviso}${ajuda}</div></div>`;

  const grade = `<div class="em-grade">${cols.map(col => coluna(col, mes, pode, u.sel)).join('')}</div>`;
  const barra = pode && u.sel.length ? `<div class="em-barra" role="region" aria-label="Pessoas marcadas"><b>${u.sel.length} marcada${u.sel.length > 1 ? 's' : ''}</b><button type="button" class="btn pri" data-act="emMover">Mover para…</button><button type="button" class="btn" data-act="emMovArea">Outra área…</button><button type="button" class="btn ghost" data-act="emLimparSel">Desmarcar</button></div>` : '';
  // Aprovada: a lista mostra o que o RH já trocou no cadastro (Feito) e o que falta (Pendente no RH).
  const comSit = aprovada(d);
  const linhas = comSit ? areasComRota().flatMap(a => itensPlano(ativos(a, mes), plano[a] || {}, nomesRotas(a), ((d && d.antes) || {})[a] || {}).map(x => ({ ...x, area: a }))) : todas;
  const nPend = comSit ? linhas.filter(x => !x.feito).length : 0;
  const colExtra = comSit ? '<th>No cadastro</th>' : pode || conf ? '<th></th>' : '';
  const celExtra = x => (comSit ? `<td data-l="No cadastro">${x.feito ? '<span class="pill ok">Feito</span>' : '<span class="pill warn">Pendente no RH</span>'}</td>`
    : (podeMontar(q, x.area) && !travada(d)) ? `<td><button type="button" class="btn sm ghost" data-act="emTirar" data-area="${esc(x.area)}" data-id="${esc(x.id)}">Desfazer</button></td>` : pode || conf ? '<td></td>' : '');
  const lista = linhas.length ? `<div class="card"><header><h2>Quem muda de rota · ${esc(textoPeriodo(per))}</h2><p>${linhas.length} pessoa${linhas.length > 1 ? 's' : ''} · todas as áreas de ${esc(SETS[SK].nome)}${comSit ? ` · ${nPend ? `${nPend} pendente${nPend > 1 ? 's' : ''} no RH` : 'todas feitas no cadastro'}` : ''}</p></header><div class="tw"><table class="tcard"><thead><tr><th>Pessoa</th><th>Área</th><th>De</th><th>Para</th>${colExtra}</tr></thead><tbody>
    ${linhas.map(x => `<tr><td data-l="Pessoa">${esc(title(x.nome))}</td><td data-l="Área">${esc(AREA_S[x.area] || x.area)}</td><td data-l="De">${esc(x.de || '')}</td><td data-l="Para"><b>${esc(x.para)}</b></td>${celExtra(x)}</tr>`).join('')}</tbody></table></div></div>`
    : `<p class="muted small em-nada">Nenhuma mudança planejada para ${esc(textoPeriodo(per))}: todo mundo segue na rota de hoje.</p>`;
  const movs = Object.entries((d && d.movs) || {});
  const podeMov = pode && (q.perfilGestao !== 'supervisor' || isAdmin());
  const listaMov = movs.length ? `<div class="card"><header><h2>Movimentações entre áreas</h2><p>${movs.length} pessoa${movs.length > 1 ? 's' : ''} · ${aprovada(d) ? 'valem sozinhas na Escala do dia no período, sem mudar o cadastro' : 'passam a valer quando a escala for aprovada'}</p></header><div class="tw"><table class="tcard"><thead><tr><th>Pessoa</th><th>De</th><th>Para</th><th>Período</th><th>Motivo</th>${podeMov ? '<th></th>' : ''}</tr></thead><tbody>
    ${movs.map(([id, m]) => `<tr><td data-l="Pessoa">${esc(title(m.nome || id))}</td><td data-l="De">${esc(AREA_S[m.ao] || m.ao)} · ${esc(String(m.de || '').split('|')[1] || '')}</td><td data-l="Para"><b>${m.k && SETS[m.k] ? esc(SETS[m.k].curto) + ' · ' : ''}${esc(AREA_S[m.ap] || m.ap)}${String(m.para || '').split('|')[1] ? ' · ' + esc(String(m.para).split('|')[1]) : ''}</b>${m.k ? '<div class="muted small">outro conjunto: conta na Medição de lá</div>' : ''}</td><td data-l="Período" class="nowrap">${esc(dataBR(m.ini))} a ${esc(dataBR(m.fim))}</td><td data-l="Motivo">${esc(m.mot || '')}</td>${podeMov ? `<td><button type="button" class="btn sm ghost" data-act="emTirarMov" data-id="${esc(id)}">Desfazer</button></td>` : ''}</tr>`).join('')}</tbody></table></div></div>` : '';
  const hist = d && d.st === 'aplicado' && d.aplEm ? `<p class="muted small m0">Última aplicação: ${esc(String(d.aplEm).slice(8, 10) + '/' + String(d.aplEm).slice(5, 7))}${d.aplNome ? ' por ' + esc(title(d.aplNome)) : ''}.</p>` : '';
  // Quem vem de outro conjunto no período (aprovado lá): só para ver; a presença continua sendo lançada no conjunto de origem.
  const por = {}; for (const k2 of SET_KEYS) if (k2 !== SK) { DB.escMesWatch(k2, mesAtual()); const x = (DB.cache.escmes || {})[k2 + '_' + mesAtual()]; por[k2] = x && x.d ? [x.d] : []; }
  const vindos = emprestimos(por).filter(e => e.k === SK);
  const listaVindos = vindos.length ? `<div class="card"><header><h2>Vindos de outro conjunto</h2><p>${vindos.length} pessoa${vindos.length > 1 ? 's' : ''} · aprovado no conjunto de origem; a presença é lançada lá e conta na Medição daqui</p></header><div class="tw"><table class="tcard"><thead><tr><th>Pessoa</th><th>De</th><th>Para</th><th>Período</th><th>Motivo</th></tr></thead><tbody>
    ${vindos.map(e => `<tr><td data-l="Pessoa">${esc(title(e.nome || e.id))}</td><td data-l="De">${esc(SETS[e.k0] ? SETS[e.k0].curto : e.k0)} · ${esc(AREA_S[e.ao] || e.ao)}</td><td data-l="Para"><b>${esc(AREA_S[e.ap] || e.ap)}</b></td><td data-l="Período" class="nowrap">${esc(dataBR(e.ini))} a ${esc(dataBR(e.fim))}</td><td data-l="Motivo">${esc(e.mot)}</td></tr>`).join('')}</tbody></table></div></div>` : '';
  return `<div class="stackcol em">${topo}${grade}${lista}${listaMov}${listaVindos}${hist}${barra}</div>`;
}

/* ---------- imprimir ---------- */
// Uma folha por área: as rotas da área com quem trabalha em cada uma no mês (cadastro + plano do mês), líder e
// assinaturas. Inclui as áreas gerais (Coqueria Geral/Pátio/Bateria), que não têm rota de atividades.
const pessoasDa = a => (DB.dados(SK) && DB.dados(SK).colabs && DB.dados(SK).colabs[a]) || (DB.cache.colabs && DB.cache.colabs[a]) || [];
const areasImp = () => areasDoSet(SK).filter(a => rotasDa(a).length || pessoasDa(a).length);
function folhaArea(a, mes, d, plano) {
  const dia1 = mes + '-01'; const nomes = nomesRotas(a); const pa = plano[a] || {};
  const pes = ativos(a, mes).map(c => ({ c, rota: rotaPlanejada(c, pa, nomes) || '' }));
  const comMat = pes.some(p => p.c.mat);
  const cfgR = rotasDa(a); const todas = [...new Set([...cfgR.map(r => r.rota), ...pes.map(p => p.rota)])];
  const grupos = todas.map(rota => ({ rota, r: cfgR.find(x => x.rota === rota), p: pes.filter(p => p.rota === rota).sort((x, y) => String(x.c.nome).localeCompare(String(y.c.nome))) })).filter(g => g.p.length || g.r);
  grupos.sort((x, y) => (x.rota === 'GESTÃO' ? -1 : y.rota === 'GESTÃO' ? 1 : 0) || Number(!x.rota) - Number(!y.rota) || x.rota.localeCompare(y.rota, 'pt-BR', { numeric: true }));
  const escalaDe = c => { const r = regimeNome(c, dia1), t = turmaDe(c, dia1); const fe = textoFerias(feriasNoMes(c, mes, feriasDe)); return [r, t && t !== 'ADM' && !/adm/i.test(r) ? 'turma ' + t : '', fe ? 'férias ' + fe : ''].filter(Boolean).join(' · '); };
  const lider = g => { const n = {}; g.p.forEach(({ c }) => { if (c.lider) n[title(c.lider)] = (n[title(c.lider)] || 0) + 1; }); return Object.entries(n).sort((x, y) => y[1] - x[1]).map(x => x[0]).slice(0, 2).join(', '); };
  const linha = ({ c, rota }, i) => `<tr><td class="r">${i + 1}</td>${comMat ? `<td class="nowrap">${esc(c.mat || '')}</td>` : ''}<td>${esc(title(c.nome))}${rota !== (c.rota || '') ? `<div class="muted small">vem de ${esc(c.rota || 'sem rota')}</div>` : ''}</td><td>${esc(title(c.funcao || ''))}</td><td>${esc(escalaDe(c))}</td></tr>`;
  const tab = g => { const l = lider(g); return `<div class="escrota"><h4>${esc(g.rota || 'Sem rota')} <span class="muted">· ${g.p.length} ${g.p.length === 1 ? 'pessoa' : 'pessoas'}${g.r && g.r.ef ? ` · efetivo padrão ${g.r.ef}` : ''}${l ? ` · líder: ${esc(l)}` : ''}</span></h4>${g.p.length ? `<table><thead><tr><th class="r escn">Nº</th>${comMat ? '<th class="escm">Matrícula</th>' : ''}<th>Colaborador</th><th class="escf">Função</th><th class="esce">Escala</th></tr></thead><tbody>${g.p.map(linha).join('')}</tbody></table>` : '<p class="muted">Ninguém nesta rota.</p>'}</div>`; };
  const nRot = grupos.filter(g => g.rota && g.rota !== 'GESTÃO').length;
  const st = (d && d.st) || 'rascunho'; const h = hoje();
  return `<div class="paper resumo escfolha"><div class="hd"><div><h3>ESCALA DO MÊS · ${esc((AREA_S[a] || title(a)).toUpperCase())}</h3><div class="meta"><span><b>${esc(SETS[SK].nome)}</b></span><span><b>Período:</b> ${esc(textoPeriodo(periodo(d, mes)))}</span>${d ? `<span><b>Situação:</b> ${esc(ST_NOME[st] || st)}</span>` : ''}<span><b>Rotas:</b> ${nRot}</span><span><b>Colaboradores:</b> ${pes.length}</span><span><b>Gerado em:</b> ${h.slice(8, 10)}/${h.slice(5, 7)}/${h.slice(0, 4)}</span></div></div>${MARCA_PAPEL}</div>
    ${grupos.length ? grupos.map(tab).join('') : '<p class="muted">Nenhum colaborador cadastrado nesta área.</p>'}
    <div class="sign"><div>Técnico de Processo${d && d.apTecNome ? `<br><small>${esc(title(d.apTecNome))}</small>` : ''}</div><div>Coordenador${d && d.apCoordNome ? `<br><small>${esc(title(d.apCoordNome))}</small>` : ''}</div></div></div>`;
}
function vImprimir(mes, d) {
  const u = U(), l = areasImp();
  const sel = u.impArea === 'TODAS' || l.includes(u.impArea) ? u.impArea : (l.includes(areaAtual()) ? areaAtual() : 'TODAS');
  const plano = (d && d.rotas) || {};
  const folhas = (sel === 'TODAS' ? l : [sel]).map(a => folhaArea(a, mes, d, plano));
  const ms = mesesEscolha(hoje());
  const st = (d && d.st) || 'rascunho';
  const nota = st === 'aplicado' || !Object.keys(plano).length ? 'Rotas do cadastro, sem os desligados.' : `Já com as mudanças planejadas para ${esc(monthLabel(mes))} (${esc(ST_NOME[st].toLowerCase())}); quem muda aparece com “vem de”.`;
  return `<div class="row-between noprint"><div class="row-gap"><button type="button" class="btn ghost" data-act="emVoltarQuadro">‹ Voltar ao quadro</button><div class="seg em-mes" role="tablist" aria-label="Mês">${ms.map(m => `<button type="button" role="tab" data-act="emMes" data-m="${m}" aria-selected="${m === mes}">${esc(monthLabel(m))}</button>`).join('')}</div></div>${!framed ? `<button type="button" class="btn pri" data-act="print">${I.print} Imprimir / salvar PDF</button>` : ''}</div>
  <div class="row-gap noprint escfiltro"><label for="emImpArea"><b>Área</b></label><select id="emImpArea" aria-label="Área da escala"><option value="TODAS" ${sel === 'TODAS' ? 'selected' : ''}>Todas as áreas (uma por folha)</option>${l.map(a => `<option value="${esc(a)}" ${a === sel ? 'selected' : ''}>${esc(AREA_S[a] || title(a))}</option>`).join('')}</select><span class="muted small">${nota}</span></div>
  <div class="tw escfolhas">${folhas.join('')}</div>`;
}

/* ---------- gravar ---------- */
const CAMPOS = ['st', 'ini', 'fim', 'rotas', 'movs', 'antes', 'envNome', 'envEm', 'apTec', 'apTecNome', 'apTecEm', 'apCoord', 'apCoordNome', 'apCoordEm', 'devNome', 'devEm', 'devMot', 'conf', 'confNome', 'confEm', 'aplNome', 'aplEm'];
function salvar(mud) {
  const d = docMes().d || {}; const x = {};
  for (const k of CAMPOS) if (d[k] !== undefined) x[k] = d[k];
  Object.assign(x, mud);
  if (!x.st) x.st = 'rascunho';
  if (!x.rotas) x.rotas = {};
  for (const k of Object.keys(x)) if (x[k] === undefined) delete x[k];
  return DB.escMesSalvar(SK, mesAtual(), x);
}
// Grava o plano de uma área (o resto do documento fica como está). Só no rascunho.
function gravarArea(area, pa) {
  const rotas = { ...planoDoc() };
  if (Object.keys(pa).length) rotas[area] = pa; else delete rotas[area];
  return salvar({ rotas, st: 'rascunho', ...LIMPA_APROV });
}
const falhou = e => toast('Não foi possível gravar: ' + ((e && e.message) || e));
const meuNome = () => ME.nome || ME.login || '';
const agoraISO = () => new Date().toISOString();

acoes.emImprimir = () => { const u = U(); u.imp = true; u.impArea = u.impArea || areaAtual(); render(); };
acoes.emVoltarQuadro = () => { U().imp = false; render(); };
acoes.emMes = (t, d) => { const u = U(); u.mes = d.m; u.sel = []; render(); };
acoes.emSel = (t, d) => { const u = U(); u.sel = u.sel.includes(d.id) ? u.sel.filter(x => x !== d.id) : [...u.sel, d.id]; render(); };
acoes.emLimparSel = () => { U().sel = []; render(); };
acoes.emMover = () => {
  const u = U(), area = areaAtual(), cs = colabsDa(area); const n = u.sel.length; if (!n) return;
  const rs = rotasDa(area);
  formSheet('Mover para outra rota', `${n} pessoa${n > 1 ? 's' : ''} · ${esc(AREA_S[area] || area)} · ${esc(textoPeriodo(periodo(docMes().d, mesAtual())))}`,
    `<label class="sel"><span>Rota</span><select class="in" id="emPara">${rs.map(r => `<option>${esc(r.rota)}</option>`).join('')}</select></label>
     <p class="muted small m0">Vale para o período da escala. Para trocar um dia só, use Mover de rota na Escala do dia.</p>`, 'Mover', async () => {
      const para = /** @type {HTMLSelectElement} */ (document.getElementById('emPara')).value;
      const pa = moverNoPlano(planoDoc()[area] || {}, cs, u.sel, para);
      u.sel = [];
      gravarArea(area, pa).catch(falhou);
      toast(`${n} pessoa${n > 1 ? 's' : ''} em ${para}`);
      render();
    });
};
// Movimentar para uma rota de outra área do conjunto, por um período dentro do da escala (não muda o cadastro).
acoes.emMovArea = () => {
  const u = U(), area = areaAtual(), cs = colabsDa(area); const ids = u.sel.slice(); if (!ids.length) return;
  const q = quem(); if (q.perfilGestao === 'supervisor' && !isAdmin()) { toast('Movimentação entre áreas: coordenador, gestor ou administrador.'); return; }
  const per = periodo(docMes().d, mesAtual());
  const outras = areasComRota().filter(a => a !== area);
  // Áreas gerais do conjunto (30/12/2026, pedido do Eduardo): Coqueria Pátio, Coqueria Geral... não têm rota de
  // atividades; a pessoa vai para a área inteira só no período (sem mudar o cadastro nem os dias anteriores).
  const gerais = (SETS[SK].gerais || []).filter(a => a !== area);
  // Outros conjuntos (17/12/2026): só a área; a pessoa segue na presença daqui e o custo vai para lá.
  // Desde 30/12/2026 entram também as áreas gerais de lá (ex.: Coqueria Bateria a partir do Pátio).
  const outrosK = SET_KEYS.filter(k2 => k2 !== SK).map(k2 => ({ k2, as: [...(SETS[k2].gerais || []), ...SETS[k2].areas] })).filter(x => x.as.length);
  if (!outras.length && !gerais.length && !outrosK.length) { toast('Não há outra área para movimentar.'); return; }
  formSheet('Movimentar para outra área', `${ids.length} pessoa${ids.length > 1 ? 's' : ''} · de ${esc(AREA_S[area] || area)}`,
    `<label class="sel"><span>Para (área e rota)</span><select class="in" id="emMvPara">${gerais.length ? `<optgroup label="Áreas gerais de ${esc(SETS[SK].curto)} (sem rota)">${gerais.map(a => `<option value="${esc(a + '|')}">${esc(AREA_S[a] || title(a))}</option>`).join('')}</optgroup>` : ''}${outras.map(a => `<optgroup label="${esc(AREA_S[a] || a)}">${rotasDa(a).map(r => `<option value="${esc(a + '|' + r.rota)}">${esc(r.rota)}</option>`).join('')}</optgroup>`).join('')}${outrosK.map(x => `<optgroup label="Outro conjunto: ${esc(SETS[x.k2].nome)}">${x.as.map(a => `<option value="${esc(x.k2 + ':' + a + '|')}">${esc(AREA_S[a] || title(a))}</option>`).join('')}</optgroup>`).join('')}</select></label>
     <p class="muted small m0">Outro conjunto: a pessoa continua na Escala do dia daqui (o líder daqui lança a presença) e as horas e a presença contam na Medição do conjunto de destino no período.</p>
     <div class="g2eq"><label class="sel"><span>De</span><input type="date" class="in" id="emMvIni" value="${per.ini}" min="${per.ini}" max="${per.fim}"></label><label class="sel"><span>Até</span><input type="date" class="in" id="emMvFim" value="${per.fim}" min="${per.ini}" max="${per.fim}"></label></div>
     <label class="sel"><span>Motivo</span><input class="in" id="emMvMot" maxlength="150" placeholder="Ex.: reforço no Final do Pátio"></label>
     <p class="muted small m0">Não muda o cadastro: com a escala aprovada, vale sozinha na Escala do dia, no Apontar e no Efetivo de cada dia do período. Depois a pessoa volta para a rota de origem.</p>`, 'Movimentar', async () => {
      const v = /** @type {HTMLSelectElement} */ (document.getElementById('emMvPara')).value; const ik = v.indexOf(':'); const kD = ik > 0 && SETS[v.slice(0, ik)] ? v.slice(0, ik) : '';
      const para = kD ? v.slice(ik + 1) : v; const ap = para.split('|')[0];
      const ini = /** @type {HTMLInputElement} */ (document.getElementById('emMvIni')).value, fim = /** @type {HTMLInputElement} */ (document.getElementById('emMvFim')).value;
      const mot = String(/** @type {HTMLInputElement} */ (document.getElementById('emMvMot')).value || '').trim().slice(0, 150);
      if (!mot) throw new Error('Informe o motivo.');
      const movs = { ...((docMes().d && docMes().d.movs) || {}) };
      for (const id of ids) {
        const c = cs.find(x => x.id === id); if (!c) continue;
        const m = { ao: area, de: area + '|' + (c.rota || ''), ap, para, ini, fim, mot, nome: c.nome, ...(kD ? { k: kD } : {}) };
        const e = erroMov(m, per); if (e) throw new Error(e);
        movs[id] = m;
      }
      if (Object.keys(movs).length > MAX_MOVS) throw new Error(`No máximo ${MAX_MOVS} movimentações por escala.`);
      u.sel = [];
      salvar({ movs, st: 'rascunho', ...LIMPA_APROV }).catch(falhou);
      toast(`${ids.length} pessoa${ids.length > 1 ? 's' : ''} movimentada${ids.length > 1 ? 's' : ''} para ${AREA_S[ap] || ap}`);
      render();
    });
};
acoes.emTirarMov = (t, d) => { const movs = { ...((docMes().d && docMes().d.movs) || {}) }; delete movs[d.id]; salvar({ movs, st: 'rascunho', ...LIMPA_APROV }).catch(falhou); render(); };
acoes.emTirar = (t, d) => { const pa = { ...(planoDoc()[d.area] || {}) }; delete pa[d.id]; gravarArea(d.area, pa).catch(falhou); render(); };
acoes.emLimparArea = () => {
  const area = areaAtual();
  formSheet('Desfazer mudanças', `${esc(AREA_S[area] || area)} · ${esc(monthLabel(mesAtual()))}`, '<p class="m0">Todo mundo desta área volta para a rota de hoje no plano da escala.</p>', 'Desfazer', async () => { gravarArea(area, {}).catch(falhou); render(); });
};
// Período da escala: início no mês escolhido e fim até 62 dias depois (ex.: 16/12 a 15/01).
acoes.emPeriodo = () => {
  const mes = mesAtual(), p = periodo(docMes().d, mes);
  formSheet('Período da escala', `${esc(SETS[SK].nome)} · ${esc(monthLabel(mes))}`,
    `<div class="row-gap"><label class="sel"><span>Início</span><input type="date" class="in" id="emIni" value="${p.ini}" min="${mes}-01" max="${fimDoMes(mes)}"></label>
     <label class="sel"><span>Fim</span><input type="date" class="in" id="emFim" value="${p.fim}" min="${mes}-01"></label></div>
     <p class="muted small m0">O início fica no mês de ${esc(monthLabel(mes))}. Mudar o período tira as aprovações já dadas.</p>`, 'Salvar', async () => {
      const ini = /** @type {HTMLInputElement} */ (document.getElementById('emIni')).value, fim = /** @type {HTMLInputElement} */ (document.getElementById('emFim')).value;
      const e = erroPeriodo(ini, fim, mes); if (e) throw new Error(e);
      salvar({ ini, fim, st: 'rascunho', ...LIMPA_APROV }).catch(falhou); toast('Período: ' + textoPeriodo({ ini, fim })); render();
    });
};
// Enviar para aprovação: guarda de que rota cada um sai (antes) e trava o plano.
acoes.emEnviar = () => {
  const mes = mesAtual(), p = periodo(docMes().d, mes), plano = planoDoc();
  const mud = areasComRota().flatMap(a => mudancas(ativos(a, mes), plano[a] || {}, nomesRotas(a)).map(x => ({ ...x, area: a })));
  if (!mud.length) return toast('Nenhuma mudança para enviar');
  formSheet('Enviar para aprovação', `${mud.length} pessoa${mud.length > 1 ? 's' : ''} mudam de rota · ${esc(SETS[SK].nome)}`,
    `<p class="m0">Período: <b>${esc(textoPeriodo(p))}</b>.</p><p class="muted small m0">O Técnico de Processo e o coordenador precisam aprovar. Depois de aprovada, o RH faz os ajustes em RH › Colaboradores.</p>`, 'Enviar', async () => {
      const antes = {}; for (const x of mud) (antes[x.area] ||= {})[x.id] = x.de;
      const rotas = {}; for (const x of mud) (rotas[x.area] ||= {})[x.id] = x.para;
      salvar({ st: 'enviado', ini: p.ini, fim: p.fim, rotas, antes, envNome: meuNome(), envEm: agoraISO(), devNome: undefined, devEm: undefined, devMot: undefined, aplNome: undefined, aplEm: undefined, ...LIMPA_APROV }).catch(falhou);
      DB.log(`Escala do mês: enviou ${textoPeriodo(p)} de ${SETS[SK].nome} para aprovação (${mud.length} pessoa${mud.length === 1 ? '' : 's'})`, 'gestao');
      toast('Enviada para aprovação'); render();
    });
};
acoes.emAprovar = (t, dd) => {
  const d = docMes().d; if (!d || d.st !== 'enviado') return;
  const papel = dd.q === 'tec' ? 'Técnico de Processo' : 'coordenador';
  formSheet('Aprovar a escala', `${esc(SETS[SK].nome)} · ${esc(textoPeriodo(periodo(d, mesAtual())))}`, `<p class="m0">Aprovar como <b>${papel}</b>?</p>`, 'Aprovar', async () => {
    const x = aprovar(d, dd.q, { uid: ME.uid, nome: meuNome() }, agoraISO());
    salvar(x).catch(falhou);
    DB.log(`Escala do mês: aprovou (${papel}) ${textoPeriodo(periodo(d, mesAtual()))} de ${SETS[SK].nome}${x.st === 'aprovado' ? ' — aprovada' : ''}`, 'gestao');
    toast(x.st === 'aprovado' ? 'Escala aprovada: os ajustes aparecem em RH › Colaboradores' : 'Aprovação registrada'); render();
  });
};
acoes.emDevolver = () => {
  formSheet('Devolver a escala', `${esc(SETS[SK].nome)} · ${esc(monthLabel(mesAtual()))}`,
    '<label class="sel"><span>O que precisa mudar</span><textarea class="in" id="emMot" rows="3" maxlength="300"></textarea></label>', 'Devolver', async () => {
      const mot = /** @type {HTMLTextAreaElement} */ (document.getElementById('emMot')).value.trim();
      if (!mot) throw new Error('Escreva o motivo.');
      salvar({ st: 'rascunho', devNome: meuNome(), devEm: agoraISO(), devMot: mot, ...LIMPA_APROV }).catch(falhou);
      DB.log(`Escala do mês: devolveu ${monthLabel(mesAtual())} de ${SETS[SK].nome}`, 'gestao');
      toast('Escala devolvida'); render();
    });
};
// Cancelar o envio (quem monta) ou reabrir a aprovada (administrador): volta a rascunho sem as aprovações.
acoes.emReabrir = () => { salvar({ st: 'rascunho', ...LIMPA_APROV }).catch(falhou); render(); };

document.addEventListener('change', e => {
  const t = /** @type {HTMLSelectElement} */ (e.target);
  if (t && t.id === 'emArea') { const u = U(); u.area = t.value; u.sel = []; render(); }
  if (t && t.id === 'emImpArea') { U().impArea = t.value; render(); }
});

// O Calendário do mês (Efetivo e escala) vem no mesmo pacote: telas/escala-calendario.js.
export const renderView = v => (v === 'esmcal' ? vCalendario() : vEscalaMes());
