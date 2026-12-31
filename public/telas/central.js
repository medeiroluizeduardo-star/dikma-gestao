// Central de pendências (Administração, só o administrador) e Central de avisos (cada pessoa, em todos os módulos).
// As duas usam a mesma conta (contas/pendencias.js) sobre os dados que o aparelho JÁ tem: nenhuma leitura a mais no banco.
// A do administrador mostra tudo; a de cada pessoa, só o que é dela resolver (pelo perfil em cada módulo e pelas áreas).
import { SETS, AREA_S } from '../contas/cal.js';
import * as P from '../contas/pendencias.js';
import * as PU from '../contas/preuso.js';
import { areasDoCadastro, perfilDe, editaAdm } from '../contas/acessos.js';
import { aprovaPapel, aprovaTodas } from '../contas/aprovacao.js';
import { trataAnom, comigoSeg } from '../contas/segcalc.js';
import { veTreinos } from '../contas/treinos.js';
import { sesmtU } from '../contas/sesmt.js';
import { DB, TODAY, esc, title } from '../nucleo/base.js';
import { ddmm } from '../contas/cal.js';
import { ME, UI, DATAV, isAdmin, perfil, setsDe, temEquipEm } from '../nucleo/estado.js';
import { acoes } from '../nucleo/acoes.js';
import { VIEWS, veAba, irPara, podeAbrir } from '../nucleo/navegacao.js';
import { indicadores, etiqueta, vazio } from '../ui/padrao.js';
import { baixarExcel } from '../ui/exportar.js';
import { I } from '../ui/icones.js';
import { toast } from '../ui/janelas.js';
import { render } from '../ui/shell.js';

const COR_PRIO = { alta: 'critico', media: 'atencao', baixa: 'neutro' };
const dBR = s => (s ? `${s.slice(8, 10)}/${s.slice(5, 7)}` : '');
const lista = x => (Array.isArray(x) ? x : Object.values(x || {}));

// Quem resolve, pelo cadastro de usuários (só o administrador lê a lista): supervisores ou líderes da área.
function respDaArea(area, quem) {
  const us = (DB.cache.usuarios || []).filter(u => u.papel !== 'bloqueado');
  const papel = quem === 'aprova' ? 'supervisor' : 'lider';
  const nomes = us.filter(u => perfilDe(u, 'operacao') === papel && areasDoCadastro(u, papel === 'supervisor').includes(area)).map(u => title(u.nome || u.login || ''));
  if (nomes.length) return nomes.slice(0, 2).join(', ') + (nomes.length > 2 ? ` +${nomes.length - 2}` : '');
  return quem === 'aprova' ? `Supervisor ou Técnico de Processo (${AREA_S[area] || area})` : `Líder da área (${AREA_S[area] || area})`;
}
// Aba do pré-uso: muda de lugar entre versões (Operação ou SESMT); usa a que a pessoa enxerga.
const abaPreuso = () => (VIEWS.find(v => /preuso/.test(v.id) && veAba(v.id)) || {}).id || 'segpreuso';

// Conferência do cadastro (Administração › Conferência): a tela de configurações registra a conta quando abre.
let fonteCadastro = null;
export const definirFonteCadastro = f => { fonteCadastro = f; };

// Junta as pendências. tudo = visão do administrador (todas as áreas e módulos); senão, só o que é da pessoa.
export function coletar(tudo = isAdmin()) {
  if (!ME) return [];
  const out = []; const agora = new Date(); const pOp = perfil('operacao');
  const respOk = tudo && (DB.cache.usuarios || []).length ? respDaArea : () => 'Você';
  for (const k of setsDe(ME)) {
    const S = DB.dados ? DB.dados(k) : null; if (!S || !S.semanas) continue;
    const todasK = SETS[k].areas;
    const minhas = areasDoCadastro(ME, pOp === 'supervisor').filter(a => todasK.includes(a));
    const noPlano = (() => { const ids = new Set(Object.values(S.plano || {}).flatMap(l => (l || []).map(p => p.id))); return ids.size ? pid => ids.has(pid) : null; })();
    // aprovação: administrador e técnico de processo, todas as áreas; supervisor, as dele
    const areasApr = tudo ? todasK : aprovaPapel(pOp) ? (aprovaTodas(pOp) ? todasK : minhas) : [];
    out.push(...P.pendAprovacao({ set: k, semanas: S.semanas, aprov: S.aprov, areas: areasApr, hoje: TODAY, noPlano, resp: respOk }).filter(x => tudo || x.tipo === 'aprovacao'));
    // devolvidas e atrasadas: o líder e o supervisor das áreas dele
    const areasLid = tudo ? todasK : ['lider', 'supervisor'].includes(pOp) ? minhas : [];
    if (!tudo && areasLid.length) out.push(...P.pendAprovacao({ set: k, semanas: S.semanas, aprov: S.aprov, areas: areasLid, hoje: TODAY, noPlano, resp: () => 'Você' }).filter(x => x.tipo === 'devolvida'));
    if (areasLid.length) out.push(...P.pendAtrasadas({ set: k, semanas: S.semanas, areas: areasLid, hoje: TODAY, resp: tudo ? respOk : () => 'Você' }));
    if ((tudo || editaAdm(ME)) && DB.efDocs) out.push(...P.pendEfetivo({ set: k, ef: DB.efDocs(k), hoje: TODAY }));
  }
  // Operação: paradas e OMs
  const E = DB.cache.e;
  if (E && E.loaded && (tudo || (temEquipEm(ME, 'operacao') && ['supervisor', 'coordenador', 'gestor', 'tecnico'].includes(pOp)))) out.push(...P.pendParadas({ paradas: E.par, agora, resp: 'Supervisor e manutenção' }));
  const oms = Object.values(DB.cache.oms || {}).flatMap(c => lista(c && c.d));
  if (oms.length && (tudo || ['tecnico', 'coordenador', 'gestor'].includes(pOp))) out.push(...P.pendOms({ oms, cfg: DB.cache.omsCfg && DB.cache.omsCfg.d, hoje: TODAY, resp: 'Técnico de Processo' }));
  // RH: atestados
  const at = DB.cache.atest && DB.cache.atest.loaded ? lista(DB.cache.atest.d) : [];
  if (at.length && (tudo || editaAdm(ME))) out.push(...P.pendAtestados({ lista: at, hoje: TODAY }));
  if (at.length && !tudo) out.push(...P.pendAtestadosMeus({ lista: at, por: ME.uid, hoje: TODAY }));
  // SESMT e Segurança
  const anom = ((DB.cache.seg && DB.cache.seg.anom) || []).filter(a => tudo || trataAnom(ME, a) || comigoSeg(ME, a));
  out.push(...P.pendAnomalias({ anom, hoje: TODAY }));
  const ac = ((DB.cache.ses && DB.cache.ses.acoes) || []).filter(a => tudo || sesmtU(ME) || (a.respUid && a.respUid === ME.uid));
  out.push(...P.pendAcoesSesmt({ acoes: ac, hoje: TODAY }));
  if (typeof PU.naoConformidades === 'function' && DB.cache.preuso && DB.cache.preuso.loaded && (tudo || sesmtU(ME))) {
    try { out.push(...P.pendNcPreuso({ ncs: PU.naoConformidades(lista(DB.cache.preuso.d), Date.now()), hoje: TODAY, ir: abaPreuso() })); } catch (e) { /* formato antigo do pré-uso */ }
  }
  if (DB.cache.tLoaded && (tudo || veTreinos(ME))) out.push(...P.pendTreinos({ lista: DB.cache.treinos || [], hoje: TODAY }));
  // Agenda pessoal (só a da própria pessoa está no aparelho)
  if (DB.cache.agenda && DB.cache.agenda.loaded) out.push(...P.pendAgenda({ itens: lista(DB.cache.agenda.d), hoje: TODAY }));
  if (tudo && fonteCadastro) { try { out.push(...P.pendCadastro({ itens: fonteCadastro() })); } catch (e) { /* conferência ainda sem dados */ } }
  // Na visão do administrador, "Você" vira o nome dele (a lista mostra o responsável de cada item).
  if (tudo) for (const x of out) if (x.resp === 'Você') x.resp = title(ME.nome || ME.login || 'Administrador');
  return P.ordenar(out);
}
// Para o selo da Central de avisos: a mesma conta, refeita quando os dados mudam, no máximo a cada 5 s (no celular os
// dados chegam em rajadas e o menu é redesenhado a cada uma).
let MEMO = { k: '', t: 0, l: [] };
export function minhas() {
  const k = `${DATAV}|${TODAY}|${ME && ME.uid}`; const agora = Date.now();
  if (MEMO.k !== k && (agora - MEMO.t > 5000 || !String(MEMO.k).endsWith(`|${ME && ME.uid}`))) MEMO = { k, t: agora, l: coletar(false) };
  return MEMO.l;
}

// Fontes que ainda não estão no aparelho: a pessoa pode pedir para carregar (cada uma lê o banco uma vez).
function fontesFaltando(tudo) {
  const f = [];
  if (DB.cache.atest && !DB.cache.atest.loaded && DB.atWatch && (tudo || editaAdm(ME))) f.push(['atest', 'Atestados']);
  if (DB.omsWatch && !Object.keys(DB.cache.oms || {}).length && (tudo || ['tecnico', 'coordenador', 'gestor'].includes(perfil('operacao')))) f.push(['oms', 'OMs']);
  if (DB.treinosWatch && !DB.cache.tLoaded && (tudo || veTreinos(ME))) f.push(['treinos', 'Treinamentos e ASO']);
  if (DB.agendaWatch && DB.cache.agenda && !DB.cache.agenda.loaded) f.push(['agenda', 'Minha agenda']);
  return f;
}
acoes.pdCarregar = (t, d) => {
  const q = d.f;
  if (q === 'atest') DB.atWatch(editaAdm(ME) || isAdmin());
  if (q === 'oms') setsDe(ME).forEach(k => DB.omsWatch(k));
  if (q === 'treinos') DB.treinosWatch();
  if (q === 'agenda') DB.agendaWatch();
  toast('Carregando…'); render();
};
acoes.pdIr = (t, d) => { if (d.set) UI.esSet = d.set; if (!veAba(d.v)) { toast('Você não tem acesso a esta aba'); return; } irPara(d.v); };

function linha(x) {
  const atr = x.atraso > 0 ? etiqueta(`${x.atraso} dia${x.atraso > 1 ? 's' : ''} de atraso`, x.atraso >= 3 ? 'critico' : 'atencao') : x.prazo ? etiqueta(`prazo ${dBR(x.prazo)}`, 'info') : '';
  return `<div class="pd-it pd-${x.prio}"><div class="pd-txt"><b>${esc(x.titulo)}</b><span class="small muted">${esc(x.det)}</span>
    <span class="pd-meta">${etiqueta(P.PRIO_NOME[x.prio], COR_PRIO[x.prio])}${atr}${x.desde ? `<span class="small muted">desde ${dBR(x.desde)}</span>` : ''}${x.resp ? `<span class="small">${I.users} ${esc(x.resp)}</span>` : ''}</span></div>
    <div class="pd-n"><b class="num">${x.n}</b>${veAba(x.ir) ? `<button class="btn sm" data-act="pdIr" data-v="${esc(x.ir)}"${x.set ? ` data-set="${esc(x.set)}"` : ''}>Abrir</button>` : ''}</div></div>`;
}

// Início por função (31/12/2026): atalhos grandes para o que cada função mais faz no dia, antes da lista do que resolver.
// Só aparecem as telas que a pessoa pode abrir; no máximo 4.
const FUNCAO = { lider: 'Líder', supervisor: 'Supervisor', tecnico: 'Técnico de Processo', coordenador: 'Coordenador', gestor: 'Gestor' };
export function atalhosFuncao() {
  const l = []; const pOp = perfil('operacao'), pGe = perfil('gestao');
  const add = (id, rot, txt, ic, extra = '') => { if (l.length < 4 && !l.some(x => x.id === id) && podeAbrir(id)) l.push({ id, rot, txt, ic, extra }); };
  const aprovar = () => add('apontar', 'Aprovar atividades', 'O que os líderes apontaram', 'ok', ' data-apper="aprov"');
  if (pOp === 'supervisor' || pOp === 'lider') { add('meuturno', 'Meu turno', 'Resumo e passagem do turno', 'presenca'); aprovar(); add('esdia', 'Escala do dia', 'Quem veio e quem faltou', 'presenca'); add('pend', 'Pendências', 'O que ficou para trás', 'pend'); }
  if (pOp === 'tecnico') { aprovar(); add('oms', 'Solicitações de OM', 'Aprovar e enviar ao cliente', 'ficha'); add('esdia', 'Escala do dia', 'Quem veio e quem faltou', 'presenca'); add('opmes', 'Escala do mês', 'Aprovar a escala enviada', 'rota'); }
  if (['coordenador', 'gestor'].includes(pOp) || ['coordenador', 'gestor'].includes(pGe)) { add('ivisao', 'Indicadores do contrato', 'Resultado e meta do mês', 'medidor'); add('esmcal', 'Efetivo e escala', 'Quem trabalha em cada dia', 'agenda'); add('mpainel', 'Medição', 'Painel e fechamento do mês', 'painel'); aprovar(); }
  if (perfil('rh')) { add('afreq', 'Folha de frequência', 'Validar o efetivo dos líderes', 'freq'); add('aponto', 'Folha de ponto', 'Conferir o ponto do Senior', 'relogio'); add('ratest', 'Atestados', 'Conferir os que chegaram', 'cam'); add('rferias', 'Férias', 'Quem sai neste mês', 'ferias'); }
  if (perfil('seguranca')) { add('sespainel', 'Painel do SESMT', 'Prioridades e prazos', 'painel'); add('sesacoes', 'Planos de ação', 'Ações com prazo', 'alvo'); add('sganom', 'Anomalias', 'A fila das anomalias', 'anomalia'); }
  if (perfil('medicao')) add('mpainel', 'Medição', 'Painel e fechamento do mês', 'painel');
  return l;
}
function cabecaInicio() {
  const nome = title(String((ME && ME.nome) || '').split(' ')[0]);
  const f = FUNCAO[perfil('operacao')] || FUNCAO[perfil('gestao')] || (perfil('rh') ? 'RH' : '');
  const at = atalhosFuncao();
  let h = `<p class="muted m0">Olá, <b>${esc(nome)}</b>${f ? ` · ${esc(f)}` : ''} · ${ddmm(TODAY)}</p>`;
  if (at.length) h += `<div class="mt-botoes q${at.length}">${at.map(x => `<button type="button" class="mt-bt" data-go="${x.id}"${x.extra}>${I[x.ic] || ''}<b>${esc(x.rot)}</b><small>${esc(x.txt)}</small></button>`).join('')}</div>`;
  return h;
}

function tela(tudo) {
  const F = UI.pd || (UI.pd = { mod: '', prio: '', resp: '', q: '', atr: false });
  const todas = coletar(tudo); const l = P.filtrar(todas, { ...F, atrasadas: F.atr }); const r = P.resumo(todas);
  const faltam = fontesFaltando(tudo);
  const sel = (id, rot, opts, v) => `<label class="sel"><span>${rot}</span><select class="in" id="${id}"><option value="">Todos</option>${opts.map(([k, t]) => `<option value="${esc(k)}" ${k === v ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
  const mods = P.contarPorModulo(todas);
  // Início da pessoa (não administrador): atalhos da função, 3 números e os filtros só quando a lista é grande.
  const inicio = !tudo && UI.view === 'notif';
  let h = inicio ? cabecaInicio() : '';
  h += indicadores([
    { rotulo: inicio ? 'Para resolver' : 'Pendências', valor: String(r.itens), situacao: r.itens ? 'atencao' : 'ok' },
    { rotulo: 'Com atraso', valor: String(r.atrasados), situacao: r.atrasados ? 'critico' : 'ok' },
    { rotulo: 'Prioridade alta', valor: String(r.alta), situacao: r.alta ? 'critico' : 'ok' },
    ...(inicio ? [] : [{ rotulo: 'Registros envolvidos', valor: String(r.registros) }])
  ]);
  const comFiltros = !inicio || todas.length > 8 || F.mod || F.prio || F.q || F.atr;
  if (mods.length > 1) h += `<div class="pd-mods">${mods.map(m => `<button class="pd-mod${F.mod === m.mod ? ' on' : ''}" data-act="pdMod" data-m="${m.mod}"><b>${esc(m.nome)}</b><span>${m.itens} pendência${m.itens > 1 ? 's' : ''}${m.alta ? ` · <em>${m.alta} alta${m.alta > 1 ? 's' : ''}</em>` : ''}</span></button>`).join('')}</div>`;
  h += `<div class="card">${comFiltros ? `<div class="body lbar">
    ${sel('pdMod', 'Módulo', Object.entries(P.MODS_PEND), F.mod)}
    ${sel('pdPrio', 'Prioridade', Object.entries(P.PRIO_NOME), F.prio)}
    ${tudo ? sel('pdResp', 'Responsável', P.responsaveis(todas).map(x => [x, x]), F.resp) : ''}
    <label class="sel grow"><span>Buscar</span><input class="in" id="pdQ" type="search" placeholder="Ex.: aprovação, NR-35, Bateria" value="${esc(F.q)}"></label>
    <label class="switch"><input type="checkbox" id="pdAtr" ${F.atr ? 'checked' : ''}><span class="small">Só com atraso</span></label>
    ${l.length ? `<button class="btn sm" data-act="pdExp">${I.dl} Exportar</button>` : ''}
  </div>` : `<header><h2>Para resolver</h2></header>`}
  ${l.length ? `<div class="body pd-lista">${l.map(linha).join('')}</div>` : `<div class="body">${todas.length ? vazio('Nada com esses filtros', 'Troque o módulo, a prioridade ou a busca.') : vazio(tudo ? 'Nenhuma pendência no sistema' : 'Nada pendente com você', 'Quando algo precisar da sua ação, aparece aqui.')}</div>`}
  <p class="small muted body pt0 m0">${tudo ? 'Junta o que pede ação em todos os módulos, com o responsável, o atraso e a prioridade (alta: 3 dias ou mais de atraso, prazo vencido ou item crítico). Conta com os dados já abertos neste aparelho (sem leitura a mais no banco).' : 'Conta com os dados já abertos neste aparelho.'}</p>
  ${faltam.length ? `<div class="body pt0 row-gap"><span class="small muted">Ainda não carregados aqui:</span>${faltam.map(([k, t]) => `<button class="btn sm" data-act="pdCarregar" data-f="${k}">Incluir ${esc(t)}</button>`).join('')}</div>` : ''}</div>`;
  return h;
}
export const vCentral = () => tela(true);
export const vMinhas = () => tela(isAdmin());

acoes.pdMod = (t, d) => { UI.pd.mod = UI.pd.mod === d.m ? '' : d.m; render(); };
acoes.pdExp = () => {
  const F = UI.pd || {}; const l = P.filtrar(coletar(UI.view === 'cfpend' || isAdmin()), { ...F, atrasadas: F.atr });
  baixarExcel('pendencias', [{ nome: 'Pendências', linhas: P.linhasExcel(l) }]).catch(e => toast('Não foi possível exportar: ' + e.message));
};
document.addEventListener('change', e => {
  const id = e.target.id; if (!UI.pd) return;
  if (id === 'pdMod') { UI.pd.mod = e.target.value; render(); } else if (id === 'pdPrio') { UI.pd.prio = e.target.value; render(); } else if (id === 'pdResp') { UI.pd.resp = e.target.value; render(); } else if (id === 'pdAtr') { UI.pd.atr = e.target.checked; render(); }
});
document.addEventListener('input', e => { if (e.target.id === 'pdQ' && UI.pd) { UI.pd.q = e.target.value; clearTimeout(window._pdq); window._pdq = setTimeout(render, 220); } });
