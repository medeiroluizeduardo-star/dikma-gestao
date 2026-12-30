// Dikma Gestão — RH › Férias: controle mensal e planejamento das férias (contas/ferias-plano.js).
// Abas (29/12/2026): Mês (calendário dia a dia + lista), Plano do ano, Disponibilidade (turmas × semanas, quem fica),
// Saldo e vencimento e Pendências. Status: planejada, pendente de aprovação, aprovada, em gozo e realizada (contas).
// Antes, três abas: Mês (quem sai no mês, por área e turma, com etapa, aviso e substituto; PDF e Excel da programação),
// Plano do ano (12 meses: saídas, pico no mesmo dia, planejadas sem data, limites e, por área, quantos saem) e
// Pendências (limite vencido ou chegando sem férias marcadas, aviso de 30 dias, sem substituto, turma com gente demais).
// O formulário das férias é o mesmo da ficha (administrativo.js › formFerias). O máximo de pessoas da mesma área e
// turma de férias ao mesmo tempo fica em adm/feriasRegras { maxTurma } (RH Administrativo e administrador mudam).
import { DB, esc, title, TODAY, framed } from '../nucleo/base.js';
import { UI, ME, meEm } from '../nucleo/estado.js';
import { PES, carregarModulo } from '../nucleo/modulos.js';
import { editaAdm } from '../contas/acessos.js';
import { AREA_GERAL } from '../contas/pessoas.js';
import { indiceFeriasPessoa, saldoFerias, resumoSaldo, SIT_SALDO } from '../contas/ferias.js';
import { UNIDADES, unidadeDe } from '../contas/colab-rh.js';
import { normNome } from '../contas/planilhas-adm.js';
import { STATUS_FERIAS, disponibilidade, MIN_DISP_PADRAO, comHistorico, etapaFerias, quadroDoMes, conflitosDoMes, pendenciasFerias, planoDoAno, periodosDaJanela, semanasDoPlano, mesesDoPlano, fimDoMes, segundaDe, somarDias, diasEntre, pessoaDoPeriodo, turmaCurta, nomeMes, mesCurto, somarMeses, mesSugerido, MAX_TURMA_PADRAO } from '../contas/ferias-plano.js';
import { abas, etiqueta, tabela, vazio, carregando, indicadores, passo } from '../ui/padrao.js';
import { acoes } from '../nucleo/acoes.js';
import { I } from '../ui/icones.js';
import { sheet, formSheet, toast } from '../ui/janelas.js';
import { render, isMobile } from '../ui/shell.js';
import { imprimirRelatorio, agoraTxt } from '../ui/indicadores-acoes.js';
import { dBR, ddmm } from '../contas/formato.js';

const F = UI.fp || (UI.fp = { aba: 'mes', mes: TODAY.slice(0, 7), fa: '', un: '', q: '', tu: '', st: '' });
if (F.q === undefined) F.q = '';
if (F.tu === undefined) F.tu = '';
if (F.st === undefined) F.st = '';
const $ = id => document.getElementById(id);
const lista = () => ((DB.cache.adm && DB.cache.adm.rhLoaded) ? DB.cache.adm.rh : []) || [];
const ferias = () => ((DB.cache.adm && DB.cache.adm.ferias) || []).filter(f => !f.apagado);
const pronto = () => !!(DB.cache.adm && DB.cache.adm.rhLoaded && DB.cache.adm.fLoaded);
const edita = () => editaAdm(meEm('rh'));
const minDisp = () => { const r = DB.cache.adm && DB.cache.adm.regras; const n = r && +r.minDisp; return n >= 1 && n <= 100 ? n : MIN_DISP_PADRAO; };
const maxTurma = () => { const r = DB.cache.adm && DB.cache.adm.regras; const n = r && +r.maxTurma; return n >= 1 ? n : MAX_TURMA_PADRAO; };
const comForm = fn => carregarModulo('AD').then(m => { if (m) fn(m); });

// Contexto das contas (refeito só quando o cadastro ou as férias mudam).
let CX = null, CXk = [];
function ctx() {
  const L = lista(), FL = (DB.cache.adm && DB.cache.adm.ferias) || [];
  if (CX && CXk[0] === L && CXk[1] === FL && CXk[2] === TODAY) return CX;
  const lot = PES.lotacoes(L); const idx = indiceFeriasPessoa(FL, L); const achar = pessoaDoPeriodo(L);
  const grupoDe = (p, f) => {
    if (!p) return { area: '', areaNome: f && f.setor ? title(f.setor) : 'Sem cadastro', turma: '', un: unidadeDe({ setor: f && f.setor }) };
    const l = lot.get(String(p.mat)) || {}; const area = l.area || p.area || AREA_GERAL;
    const turma = turmaCurta(p.turma || (l.patio && l.patio.turma) || (l.op && l.op.turma) || '');
    return { area, areaNome: PES.areaNome(area), turma, un: unidadeDe(p, area) };
  };
  CX = { L, achar, grupoDe, feriasDe: c => idx(c).filter(f => !f.apagado) }; CXk = [L, FL, TODAY];
  return CX;
}
const daArea = g => (!F.fa || (g && g.area) === F.fa) && (!F.un || (g && g.un) === F.un) && (!F.tu || (g && g.turma) === F.tu);
// Filtro de status (só nas listas e calendários de períodos com etapa).
const doStatus = etapa => !F.st || (etapa && etapa.k) === F.st;
// Busca por nome (ou matrícula): sem acento, maiúsculas e minúsculas tanto faz.
const temBusca = () => !!String(F.q || '').trim();
const casaNome = (nome, mat) => { const q = normNome(F.q || ''); const n = String(F.q || '').replace(/\D/g, ''); return (!!q && normNome(nome).includes(q)) || (!!n && String(mat || '').includes(n)); };
const doNome = (p, f) => !temBusca() || casaNome((p && p.nome) || (f && f.nome) || '', (p && p.mat) || (f && f.mat));
const nomePessoa = (p, f) => title((p && p.nome) || f.nome || '');
const linkFicha = (p, f) => (p ? `<button type="button" class="btn ghost link" data-act="fpPessoa" data-mat="${esc(p.mat)}" title="Histórico de férias">${esc(nomePessoa(p, f))}</button>` : `<b>${esc(nomePessoa(p, f))}</b> <span class="muted small">sem cadastro</span>`);
const turmaTxt = g => [g.areaNome, g.turma ? `turma ${g.turma}` : ''].filter(Boolean).join(' · ');

function pendencias() {
  const c = ctx();
  return pendenciasFerias({ cadastro: c.L, ferias: ferias(), hoje: TODAY, feriasDe: c.feriasDe, grupoDe: c.grupoDe, achar: c.achar, max: maxTurma() })
    .filter(x => (x.tipo === 'conflito' ? daArea(x.g) && (!temBusca() || x.nomes.some(n => casaNome(n))) : daArea(c.grupoDe(x.p, x.f)) && doNome(x.p, x.f)));
}

export function vFerias() {
  if (!pronto()) return carregando();
  const c = ctx();
  const areas = [...new Set(c.L.filter(p => (!p.dem || p.dem > TODAY) && (!F.un || c.grupoDe(p).un === F.un)).map(p => c.grupoDe(p).area))].sort((a, b) => PES.areaNome(a).localeCompare(PES.areaNome(b)));
  if (F.fa && !areas.includes(F.fa)) F.fa = '';
  const turmas = [...new Set(c.L.filter(p => (!p.dem || p.dem > TODAY)).map(p => c.grupoDe(p)).filter(g => (!F.fa || g.area === F.fa) && (!F.un || g.un === F.un)).map(g => g.turma).filter(Boolean))].sort();
  if (F.tu && !turmas.includes(F.tu)) F.tu = '';
  const P = pendencias();
  const mesHoje = TODAY.slice(0, 7);
  const doMesAtual = quadroDoMes({ ferias: ferias(), mes: mesHoje, achar: c.achar, grupoDe: c.grupoDe, hoje: TODAY }).filter(l => daArea(l.g) && doNome(l.p, l.f));
  const agora = doMesAtual.filter(l => l.etapa.k === 'gozo').length;
  const saem = doMesAtual.filter(l => l.f.inicio && l.f.inicio.slice(0, 7) === mesHoje).length;
  const nLim = P.filter(x => ['vencido', 'lim30', 'lim60', 'depoisLimite'].includes(x.tipo)).length;
  const nAviso = P.filter(x => x.tipo === 'aviso').length;
  const nAprovar = P.filter(x => x.tipo === 'aprovar').length;
  const topo = indicadores([
    { rotulo: 'De férias hoje', valor: String(agora), variacao: `<span class="p-ind-var neutro">${saem} saem em ${esc(mesCurto(mesHoje))}</span>` },
    { rotulo: 'Limite vencido ou em 60 dias', valor: String(nLim), situacao: nLim ? 'critico' : 'ok' },
    { rotulo: 'Avisos a entregar', valor: String(nAviso), situacao: nAviso ? 'atencao' : 'ok' },
    { rotulo: 'Pendentes de aprovação', valor: String(nAprovar), situacao: nAprovar ? 'atencao' : 'ok' }]);
  const filtro = `<div class="p-form co-filtros"><label class="p-campo co-busca"><span>Buscar</span><input type="search" id="fpQ" placeholder="Nome ou matrícula" value="${esc(F.q)}"></label><label class="p-campo"><span>Unidade</span><select id="fpUn"><option value="">Todas</option>${UNIDADES.map(u => `<option value="${u}" ${F.un === u ? 'selected' : ''}>${u}</option>`).join('')}</select></label><label class="p-campo"><span>Área de atuação</span><select id="fpFa"><option value="">Todas as áreas</option>${areas.map(a => `<option value="${esc(a)}" ${F.fa === a ? 'selected' : ''}>${esc(PES.areaNome(a))}</option>`).join('')}</select></label><label class="p-campo"><span>Turma</span><select id="fpTu"><option value="">Todas</option>${turmas.map(t => `<option value="${esc(t)}" ${F.tu === t ? 'selected' : ''}>${esc(t === 'ADM' ? 'Administrativo' : 'Turma ' + t)}</option>`).join('')}</select></label><label class="p-campo"><span>Situação</span><select id="fpSt"><option value="">Todas</option>${STATUS_FERIAS.map(([k, t]) => `<option value="${k}" ${F.st === k ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>
    <div class="fp-max"><p class="m0 small"><b>Máximo por turma:</b> ${maxTurma()} ${maxTurma() === 1 ? 'pessoa' : 'pessoas'} da mesma área e turma de férias ao mesmo tempo</p>${edita() ? '<button type="button" class="btn sm ghost" data-act="fpMax">Alterar</button>' : ''}</div></div>`;
  const aba = ['mes', 'ano', 'disp', 'pend', 'saldo'].includes(F.aba) ? F.aba : 'mes';
  const corpo = aba === 'ano' ? vAno() : aba === 'disp' ? vDisp() : aba === 'pend' ? vPend(P) : aba === 'saldo' ? vSaldo() : vMes();
  return `${topo}<div class="card"><div class="body stackcol">${filtro}
    ${abas([['mes', 'Mês'], ['ano', 'Plano do ano'], ['disp', 'Disponibilidade'], ['saldo', 'Saldo e vencimento'], ['pend', `Pendências (${P.length})`]], aba, 'fp-aba', 'Férias')}
    ${corpo}</div></div>`;
}

// ---- Mês ----
function linhasDoMes(mes, todos = false) { const c = ctx(); return quadroDoMes({ ferias: ferias(), mes, achar: c.achar, grupoDe: c.grupoDe, hoje: TODAY }).filter(l => daArea(l.g) && (todos || (doNome(l.p, l.f) && doStatus(l.etapa)))); }
const avisoTxt = l => (!l.f.inicio ? '' : l.f.avisoEm ? `Entregue ${ddmm(l.f.avisoEm)}` : ['gozo', 'gozada'].includes(l.etapa.k) ? '' : `Até ${ddmm(l.aviso)}${l.aviso < TODAY ? ' (atrasado)' : ''}`);
const periodoTxt = l => (l.f.inicio ? `<span class="nowrap">${ddmm(l.f.inicio)} a ${ddmm(l.termino)}</span>${l.f.dias ? `<span class="muted small fp-dias">${l.f.dias} dias</span>` : ''}` : '<span class="muted">Sem data</span>');

function vMes() {
  const mes = F.mes || TODAY.slice(0, 7); const ls = linhasDoMes(mes);
  const conf = conflitosDoMes(linhasDoMes(mes, true), mes, maxTurma()).filter(x => !temBusca() || x.nomes.some(n => casaNome(n)));
  const nav = `<div class="row-gap fp-nav">${passo({ texto: esc(nomeMes(mes)), ant: 'data-act="fpMes" data-d="-1"', prox: 'data-act="fpMes" data-d="1"', rotAnt: 'Mês anterior', rotProx: 'Próximo mês', extra: mes !== TODAY.slice(0, 7) ? '<button type="button" class="btn sm ghost" data-act="fpMes" data-d="0">Mês atual</button>' : '' })}
    ${!framed ? `<span class="fp-acoes"><button type="button" class="btn sm" data-act="fpPdf">${I.dl} Programação do mês (PDF)</button><button type="button" class="btn sm ghost" data-act="fpXls">${I.dl} Excel</button><button type="button" class="btn sm ghost" data-act="fpExpTodos" title="Todos os períodos de férias de todos, num Excel">${I.dl} Todos os períodos</button></span>` : ''}</div>`;
  let h = nav;
  if (conf.length) h += `<div class="aviso"><b>Turma com gente demais de férias</b> (máximo ${maxTurma()}):<ul class="m0">${conf.map(x => `<li>${esc(turmaTxt(x.g))}: ${x.pico} ao mesmo tempo (${x.nomes.map(n => esc(title(n))).join(', ')})</li>`).join('')}</ul></div>`;
  if (!ls.length) return h + (temBusca() ? vazio('Ninguém com esse nome de férias neste mês', 'Troque o mês ou apague a busca.') : vazio('Ninguém de férias neste mês', 'Troque o mês ou a área, ou planeje em Pendências.'));
  const cel = isMobile();
  const etq = l => etiqueta(l.etapa.t, l.etapa.s) + (l.etapa.k === 'pendente' && edita() ? ` <button type="button" class="btn sm" data-act="fpAprovar" data-id="${esc(l.f.id)}">Aprovar</button>` : '');
  const ab = l => `<button type="button" class="btn ghost link" data-act="fpAbrir" data-id="${esc(l.f.id)}">${periodoTxt(l)}</button>`;
  const colunas = cel ? [{ t: 'Colaborador' }, { t: 'Etapa' }] : [{ t: 'Colaborador' }, { t: 'Área · turma' }, { t: 'Período' }, { t: 'Retorno' }, { t: 'Aviso (30 dias)' }, { t: 'Substituto' }, { t: 'Etapa' }];
  const linhas = ls.map(l => (cel
    ? [`${linkFicha(l.p, l.f)}<div class="muted small">${esc(turmaTxt(l.g))}</div><div class="small">${ab(l)}</div>${avisoTxt(l) ? `<div class="muted small">Aviso: ${esc(avisoTxt(l))}</div>` : ''}${l.f.substituto ? `<div class="muted small">Substituto: ${esc(l.f.substituto)}</div>` : ''}`, etq(l)]
    : [linkFicha(l.p, l.f), esc(turmaTxt(l.g)), ab(l), l.f.retorno ? ddmm(l.f.retorno) : '—', esc(avisoTxt(l)) || '—', l.f.substituto ? esc(l.f.substituto) : (l.f.inicio && !['gozada'].includes(l.etapa.k) ? '<span class="p-falta">sem substituto</span>' : '—'), etq(l)]));
  return `${h}${calendarioMes(mes, ls)}<h3 class="p-t3 m0">Lista do mês</h3><p class="muted small m0">${ls.length} ${ls.length === 1 ? 'período' : 'períodos'} em ${esc(nomeMes(mes))}. Toque no período para mudar datas, aviso, substituto ou situação; no nome, para ver o histórico de férias da pessoa.</p>${tabela(colunas, linhas, { rotulo: 'Férias de ' + nomeMes(mes) })}`;
}

// ---- Plano do ano (2026-12-01: calendário; 2026-12-22: mais fácil de ler) ----
// 1) Como ler + números do ano + "O que resolver" (turmas acima do máximo, mês a mês).
// 2) Quadro de concentração: área × mês (padrão, 12 meses) ou área × semana (53 semanas); número = pessoas de férias,
//    borda vermelha = turma acima do máximo. Tocar no quadrinho abre a lista de quem está de férias ali.
// 3) Calendário: uma linha por pessoa com as barras das férias marcadas (cor da etapa); tocar abre o período.
// 4) Resumo por mês (a tabela de antes), fechado. "+ Programar férias" escolhe a pessoa e abre o formulário da ficha.
const NSEM = 53;
let JAN = { m: [], s: [] };
const nomeArea = (k, per) => { const x = per.find(y => (y.g.area || '') === k); return (x && x.g.areaNome) || 'Sem área'; };
function vAno() {
  const c = ctx();
  const mes0 = TODAY.slice(0, 7);
  const ini = segundaDe(mes0 + '-01'); const fimSem = somarDias(ini, NSEM * 7 - 1); const total = diasEntre(ini, fimSem) + 1;
  const fimMes = fimDoMes(somarMeses(mes0, 11)); const fimJan = fimMes > fimSem ? fimMes : fimSem;
  const fer = ferias().filter(f => daArea(c.grupoDe(c.achar(f), f)) && doNome(c.achar(f), f) && doStatus(etapaFerias(f, TODAY)));
  const perTudo = periodosDaJanela({ ferias: fer, ini, fim: fimJan, achar: c.achar, grupoDe: c.grupoDe, hoje: TODAY });
  // As contas (quadro, números e lista do quadrinho) valem de hoje em diante: férias já gozadas não entram.
  const perConta = perTudo.filter(x => x.fim >= TODAY).map(x => (x.ini < TODAY ? { ...x, ini: TODAY } : x));
  const verGoz = !!F.anoGoz;
  const nGoz = perTudo.filter(x => x.ini <= fimSem && x.etapa.k === 'gozada').length;
  const per = perTudo.filter(x => x.ini <= fimSem && (verGoz || x.etapa.k !== 'gozada')).map(x => (x.fim > fimSem ? { ...x, fim: fimSem } : x));
  const sems = semanasDoPlano(perConta, ini, NSEM, maxTurma());
  const mses = mesesDoPlano(perConta, mes0, 12, maxTurma());
  JAN = { m: mses, s: sems };
  const verSem = F.anoVer === 'sem';
  const jan = verSem ? sems : mses;
  const cel = isMobile();
  const mx = maxTurma();
  const semData = fer.filter(f => !f.inicio && f.mesPlanejado && f.mesPlanejado >= mes0).length;
  let h = `<div class="row-between fp-anotopo"><p class="muted small m0">De ${esc(nomeMes(mes0))} a ${esc(nomeMes(somarMeses(mes0, 11)))}${temBusca() || F.fa || F.un ? ' · com os filtros acima' : ''}.</p>${edita() ? `<button type="button" class="btn sm pri" data-act="fpProgramar">${I.plus} Programar férias</button>` : ''}</div>`;
  // Como ler
  h += `<details class="fpc-guia"${cel ? '' : ' open'}><summary><b>Como ler esta aba</b></summary><ol class="m0">
    <li><b>Quadro de concentração:</b> cada quadrinho mostra quantas pessoas estão de férias ${verSem ? 'naquela semana' : 'naquele mês'}. Quanto mais escuro, mais gente fora. Conta de hoje em diante (férias já gozadas não entram).</li>
    <li><b>Borda vermelha</b> = numa mesma turma da área, mais de ${mx} ${mx === 1 ? 'pessoa sai' : 'pessoas saem'} no mesmo dia (o máximo por turma). É o que precisa ser remarcado.</li>
    <li><b>Toque no quadrinho</b> para ver os nomes, as datas e a turma. Toque no nome para mudar as datas.</li></ol></details>`;
  // Números do ano
  const pessoasAno = new Set(perConta.filter(x => x.ini <= fimMes).map(x => (x.p && x.p.mat) || x.f.mat || x.f.nome)).size;
  const cheio = mses.reduce((a, w) => (w.total > a.total ? w : a), mses[0]);
  const confM = mses.flatMap(w => w.conflitos.map(k => ({ w, k })));
  h += indicadores([
    { rotulo: 'Com férias marcadas (de hoje em diante)', valor: String(pessoasAno) },
    { rotulo: 'Mês mais cheio', valor: cheio && cheio.total ? `${mesCurto(cheio.mes)} · ${cheio.total}` : '—' },
    { rotulo: 'Turmas acima do máximo', valor: String(confM.length), situacao: confM.length ? 'critico' : 'ok' },
    { rotulo: 'Planejadas sem data', valor: String(semData), situacao: semData ? 'atencao' : 'ok' }]);
  // O que resolver
  if (confM.length) {
    const LIMC = 8;
    h += `<div class="aviso fpc-resolver"><b>O que resolver: turma com gente demais de férias ao mesmo tempo</b> (máximo ${mx})<ul class="m0">${confM.slice(0, LIMC).map(({ w, k }) => `<li><button type="button" class="btn ghost link" data-act="fpJanela" data-v="m" data-i="${mses.indexOf(w)}" data-a="${esc(k.area || '')}">${esc(nomeMes(w.mes))} · ${esc(k.areaNome || 'Sem área')} · turma ${esc(k.turma)}</button>: ${k.pico} no mesmo dia (${k.nomes.map(n => esc(title(n))).join(', ')})</li>`).join('')}</ul>${confM.length > LIMC ? `<p class="muted small m0">E mais ${confM.length - LIMC}. Veja todas em Pendências.</p>` : ''}</div>`;
  }
  // Régua dos meses (posição em % da janela de semanas), usada no quadro por semana e no calendário.
  const ms = []; for (let m = ini.slice(0, 7); m <= fimSem.slice(0, 7); m = somarMeses(m, 1)) { if (m + '-01' < ini) continue; ms.push({ m, x: diasEntre(ini, m + '-01') / total * 100 }); }
  const regua = `<div class="fpc-regua" aria-hidden="true">${ms.map((x, i) => `<span style="left:${x.x}%"${i && cel && i % 2 ? ' class="fpc-imp"' : ''}>${esc(mesCurto(x.m))}</span>`).join('')}<i class="fpc-hoje" style="left:${diasEntre(ini, TODAY) / total * 100}%"></i></div>`;
  // Quadro de concentração
  const areas = [...new Set(perConta.map(x => x.g.area || ''))].map(k => [k, nomeArea(k, perConta)]).sort((x, y) => x[1].localeCompare(y[1]));
  const maior = Math.max(1, ...jan.map(w => w.total));
  const quando = w => (verSem ? `Semana de ${ddmm(w.ini)}` : nomeMes(w.mes));
  const celula = (w, i, n, conf, ak) => `<button type="button" class="fpc-q${conf ? ' conf' : ''}${n / maior > 0.55 ? ' esc' : ''}" style="--a:${n ? (0.18 + 0.82 * n / maior).toFixed(2) : 0}" data-act="fpJanela" data-v="${verSem ? 's' : 'm'}" data-i="${i}" data-a="${esc(ak)}" title="${esc(quando(w))}: ${n} de férias${conf ? ' · turma acima do máximo' : ''}" aria-label="${esc(quando(w))}: ${n} de férias${conf ? ', turma acima do máximo' : ''}">${n || ''}</button>`;
  const linhaMapa = (nome, ak, fn, conf) => `<div class="fpc-l"><span class="fpc-n">${esc(nome)}</span><div class="fpc-qs${verSem ? '' : ' m12'}">${jan.map((w, i) => celula(w, i, fn(w), conf(w), ak)).join('')}</div></div>`;
  const cab = verSem
    ? regua.replace('fpc-regua', 'fpc-regua fpc-rq')
    : `<div class="fpc-l fpc-cab" aria-hidden="true"><span></span><div class="fpc-qs m12">${mses.map(w => `<span>${esc(cel ? mesCurto(w.mes).slice(0, 3) : mesCurto(w.mes))}</span>`).join('')}</div></div>`;
  const nConf = jan.filter(w => w.conflitos.length).length;
  h += `<section class="fpc-sec" aria-label="Concentração de férias"><div class="row-between"><h3 class="p-t3 m0">Quantas pessoas de férias por ${verSem ? 'semana' : 'mês'}</h3>
    <div class="fpc-ver" role="group" aria-label="Ver por"><button type="button" class="btn sm${verSem ? ' ghost' : ' pri'}" data-act="fpAnoVer" data-v="mes" aria-pressed="${!verSem}">Por mês</button><button type="button" class="btn sm${verSem ? ' pri' : ' ghost'}" data-act="fpAnoVer" data-v="sem" aria-pressed="${verSem}">Por semana</button></div></div>
    <p class="muted small m0">${nConf ? `<b class="fpc-alerta">${nConf} ${verSem ? (nConf > 1 ? 'semanas' : 'semana') : (nConf > 1 ? 'meses' : 'mês')} com turma acima do máximo</b> (borda vermelha).` : 'Nenhuma turma acima do máximo.'} Toque no quadrinho para ver quem está de férias.</p>
    <div class="fpc-rol"><div class="fpc-in${verSem ? '' : ' m12'}">${cab}
    ${linhaMapa('Todas as áreas', '*', w => w.total, w => w.conflitos.length > 0)}
    ${areas.length > 1 ? areas.map(([k, n]) => linhaMapa(n, k, w => w.porArea[k] || 0, w => w.conflitos.some(x => (x.area || '') === k))).join('') : ''}</div></div></section>`;
  // Calendário por pessoa
  if (!per.length) return h + vazio(temBusca() ? 'Ninguém com esse nome com férias marcadas' : 'Nenhuma férias marcada nos próximos meses', 'Programe pelo botão acima ou pelas Pendências.') + (nGoz ? `<p class="m0"><button type="button" class="btn sm ghost" data-act="fpAnoGoz">Mostrar também as já gozadas (${nGoz})</button></p>` : '');
  const conflitoDe = x => sems.some(w => w.ini <= x.fim && somarDias(w.ini, 6) >= x.ini && w.conflitos.some(k => k.area === x.g.area && k.turma === x.g.turma && k.nomes.includes(String(x.f.nome || ''))));
  const porPessoa = new Map();
  for (const x of per) { const k = (x.p && x.p.mat) || x.f.mat || x.f.nome; if (!porPessoa.has(k)) porPessoa.set(k, { x, l: [] }); porPessoa.get(k).l.push(x); }
  const grupos = new Map();
  for (const v of porPessoa.values()) { const a = v.x.g.areaNome || 'Sem área'; if (!grupos.has(a)) grupos.set(a, []); grupos.get(a).push(v); }
  const LIM = 400; let n = 0;
  const barra = x => { const l = diasEntre(ini, x.ini) / total * 100; const w = Math.max(0.6, (diasEntre(x.ini, x.fim) + 1) / total * 100); const conf = conflitoDe(x);
    return `<button type="button" class="fpc-b et-${esc(x.etapa.k)}${conf ? ' conf' : ''}" style="left:${l}%;width:${w}%" data-act="fpAbrir" data-id="${esc(x.f.id)}" title="${esc(nomePessoa(x.p, x.f))}: ${ddmm(x.f.inicio)} a ${ddmm(x.termino)} · ${esc(x.etapa.t)}${conf ? ' · turma acima do máximo' : ''}" aria-label="${esc(nomePessoa(x.p, x.f))}: férias de ${ddmm(x.f.inicio)} a ${ddmm(x.termino)}, ${esc(x.etapa.t)}"></button>`; };
  h += `<section class="fpc-sec" aria-label="Calendário de férias"><h3 class="p-t3 m0">Calendário por pessoa</h3>
    ${legendaStatus()}<p class="muted small m0">Borda vermelha = turma acima do máximo · toque na barra para mudar as datas</p>
    ${nGoz ? `<p class="m0"><button type="button" class="btn sm ghost" data-act="fpAnoGoz" aria-pressed="${verGoz}">${verGoz ? `Esconder as já gozadas (${nGoz})` : `Mostrar também as já gozadas (${nGoz})`}</button></p>` : ''}
    <div class="fpc-rol"><div class="fpc-in">${regua}`;
  for (const [a, ps] of grupos) {
    h += `<p class="fpc-area">${esc(a)} <span>${ps.length}</span></p>`;
    for (const { x, l } of ps) { if (n++ >= LIM) break; const nm = x.p ? `<button type="button" class="btn ghost link" data-act="fpFicha" data-mat="${esc(x.p.mat)}">${esc(nomePessoa(x.p, x.f))}</button>` : `<span>${esc(nomePessoa(x.p, x.f))}</span>`;
      h += `<div class="fpc-l"><span class="fpc-n" title="${esc(nomePessoa(x.p, x.f))}${x.g.turma ? ' · turma ' + esc(x.g.turma) : ''}">${nm}${x.g.turma ? `<small> · ${esc(x.g.turma)}</small>` : ''}</span><div class="fpc-t">${l.map(barra).join('')}</div></div>`; }
  }
  h += `</div></div>${n > LIM ? `<p class="muted small">Mostrando ${LIM} pessoas. Use a busca ou a área para ver as outras.</p>` : ''}</section>`;
  // Resumo por mês (o quadro de antes)
  const pl = planoDoAno({ cadastro: c.L.filter(p => daArea(c.grupoDe(p)) && doNome(p)), ferias: fer, hoje: TODAY, feriasDe: c.feriasDe, grupoDe: c.grupoDe, achar: c.achar, max: maxTurma() });
  const mesBtn = m => `<button type="button" class="btn ghost link" data-act="fpIrMes" data-m="${m.mes}">${esc(nomeMes(m.mes))}</button>`;
  const alerta = m => [m.conflitos ? etiqueta(`${m.conflitos} turma${m.conflitos > 1 ? 's' : ''} acima do máximo`, 'atencao') : '', m.limites ? etiqueta(`${m.limites} limite${m.limites > 1 ? 's' : ''} sem férias`, 'critico') : ''].filter(Boolean).join(' ') || '<span class="muted">—</span>';
  const colunas = cel ? [{ t: 'Mês' }, { t: 'Férias', n: true }, { t: 'Alertas' }] : [{ t: 'Mês' }, { t: 'Saem', n: true }, { t: 'De férias no mês', n: true }, { t: 'Máx. no mesmo dia', n: true }, { t: 'Planejadas sem data', n: true }, { t: 'Alertas' }];
  const linhas = pl.meses.map(m => (cel ? [mesBtn(m), String(m.ferias + m.planejadas), alerta(m)] : [mesBtn(m), String(m.saem), String(m.ferias), String(m.pico), String(m.planejadas), alerta(m)]));
  h += `<details class="fpc-res"><summary>Resumo por mês (12 meses)</summary>${tabela(colunas, linhas, { rotulo: 'Plano de férias por mês' })}</details>`;
  return h;
}
// Programar férias de alguém (escolhe a pessoa; o formulário é o mesmo da ficha, com o mês sugerido pela data limite).
acoes.fpProgramar = () => {
  if (!edita()) return;
  const c = ctx(); const ativos = c.L.filter(p => (!p.dem || p.dem > TODAY) && daArea(c.grupoDe(p))).sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt-BR'));
  formSheet('Programar férias', 'Escolha o colaborador. Depois abre o formulário das férias (o mesmo da ficha).',
    `<label class="sel"><span>Colaborador</span><input class="in" id="fpPessoa" list="fpPessoas" placeholder="Nome ou matrícula" autocomplete="off"></label><datalist id="fpPessoas">${ativos.map(p => `<option value="${esc(title(p.nome))} · ${esc(p.mat)}"></option>`).join('')}</datalist>`,
    'Continuar', async () => {
      const v = String($('fpPessoa').value || ''); const mat = (v.match(/·\s*(\S+)\s*$/) || [])[1] || v.replace(/\D/g, '');
      const p = ativos.find(x => String(x.mat) === String(mat)) || ativos.find(x => normNome(x.nome) === normNome(v));
      if (!p) throw new Error('Escolha um colaborador da lista.');
      setTimeout(() => acoes.fpPlanejar(null, { mat: p.mat }), 0);
    });
};

// ---- Legenda das cores do status (a mesma no calendário do mês, no plano do ano e no histórico da pessoa) ----
const legendaStatus = () => `<div class="fpc-leg fpc-leg2" aria-label="Cores das férias">${STATUS_FERIAS.filter(([k]) => k !== 'planejada').map(([k, t]) => `<span><i class="et-${k}"></i>${esc(t)}</span>`).join('')}</div>`;

// ---- Calendário do mês (29/12/2026): uma linha por pessoa, um quadrinho por dia, na cor do status ----
// Embaixo, quantas pessoas estão de férias em cada dia (o dia mais cheio em destaque).
const DSEM = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
function calendarioMes(mes, ls) {
  const fim = fimDoMes(mes); const nd = +fim.slice(8, 10);
  const dias = []; for (let i = 1; i <= nd; i++) dias.push(`${mes}-${String(i).padStart(2, '0')}`);
  const comData = ls.filter(l => l.f.inicio);
  if (!comData.length) return '';
  const porPessoa = new Map();
  for (const l of comData) { const k = (l.p && l.p.mat) || l.f.mat || l.f.nome; if (!porPessoa.has(k)) porPessoa.set(k, { l, ps: [] }); porPessoa.get(k).ps.push(l); }
  const grupos = new Map();
  for (const v of porPessoa.values()) { const a = v.l.g.areaNome || 'Sem área'; if (!grupos.has(a)) grupos.set(a, []); grupos.get(a).push(v); }
  const noDia = dias.map(d => new Set(comData.filter(l => l.f.inicio <= d && (l.termino || l.f.inicio) >= d).map(l => (l.p && l.p.mat) || l.f.mat || l.f.nome)).size);
  const maior = Math.max(0, ...noDia);
  const wd = d => new Date(d + 'T12:00:00').getDay();
  const colCls = d => `${[0, 6].includes(wd(d)) ? ' fds' : ''}${d === TODAY ? ' hoje' : ''}`;
  const cab = `<div class="fpm-l fpm-cab" aria-hidden="true"><span class="fpm-n">Colaborador</span>${dias.map((d, i) => `<span class="fpm-d${colCls(d)}" style="grid-column:${i + 2}"><b>${+d.slice(8)}</b><small>${DSEM[wd(d)]}</small></span>`).join('')}</div>`;
  const fundo = dias.map((d, i) => `<span class="fpm-c${colCls(d)}" style="grid-column:${i + 2}"></span>`).join('');
  // Cada período é uma barra só, do primeiro ao último dia dentro do mês, com as datas escritas quando cabem.
  const barra = (l, x) => {
    const a = x.f.inicio < dias[0] ? dias[0] : x.f.inicio; const t = x.termino || x.f.inicio; const b = t > fim ? fim : t;
    const i = +a.slice(8) + 1, j = +b.slice(8) + 2; const larga = j - i >= 6;
    const txt = `${ddmm(x.f.inicio)} a ${ddmm(t)}`;
    return `<button type="button" class="fpm-b et-${esc(x.etapa.k)}${x.f.inicio < dias[0] ? ' antes' : ''}${t > fim ? ' depois' : ''}" style="grid-column:${i} / ${j}" data-act="fpAbrir" data-id="${esc(x.f.id)}" title="${esc(nomePessoa(l.p, l.f))}: ${txt} · ${esc(x.etapa.t)}" aria-label="${esc(nomePessoa(l.p, l.f))}, férias de ${txt}, ${esc(x.etapa.t)}">${larga ? `<span>${txt}</span>` : ''}</button>`;
  };
  let corpo = '';
  for (const [a, vs] of [...grupos.entries()].sort((x, y) => x[0].localeCompare(y[0]))) {
    corpo += `<div class="ecal-area"><b>${esc(a)}</b><span class="ecal-qt">${vs.length} ${vs.length === 1 ? 'pessoa' : 'pessoas'}</span></div>`;
    for (const { l, ps } of vs.sort((x, y) => nomePessoa(x.l.p, x.l.f).localeCompare(nomePessoa(y.l.p, y.l.f)))) {
      const o = ps.slice().sort((x, y) => x.f.inicio.localeCompare(y.f.inicio));
      const sub = [l.g.turma ? (l.g.turma === 'ADM' ? 'Administrativo' : 'Turma ' + l.g.turma) : '', o.map(x => x.etapa.t).filter((v, i, arr) => arr.indexOf(v) === i).join(' · ')].filter(Boolean).join(' · ');
      const nome = l.p ? `<button type="button" class="btn ghost link" data-act="fpPessoa" data-mat="${esc(l.p.mat)}">${esc(nomePessoa(l.p, l.f))}</button>` : `<b>${esc(nomePessoa(l.p, l.f))}</b>`;
      corpo += `<div class="fpm-l"><span class="fpm-n" title="${esc(nomePessoa(l.p, l.f))}${sub ? ' · ' + esc(sub) : ''}">${nome}<small>${esc(sub)}</small></span>${fundo}${o.map(x => barra(l, x)).join('')}</div>`;
    }
  }
  const tot = `<div class="fpm-l fpm-tot"><span class="fpm-n">De férias no dia</span>${noDia.map((n, i) => `<span class="fpm-d${colCls(dias[i])}${n && n === maior ? ' pico' : ''}" style="grid-column:${i + 2}">${n || ''}</span>`).join('')}</div>`;
  return `<section class="fpc-sec" aria-label="Calendário de férias do mês"><h3 class="p-t3 m0">Calendário de ${esc(nomeMes(mes))}</h3>${legendaStatus()}
    <div class="fpc-rol"><div class="fpm" style="--nd:${nd}">${cab}${corpo}${tot}</div></div>
    <p class="muted small m0">Dia mais cheio: <b>${maior}</b> ${maior === 1 ? 'pessoa' : 'pessoas'} de férias ao mesmo tempo. Toque na barra para abrir o período e no nome para ver o histórico da pessoa.</p></section>`;
}

// ---- Disponibilidade do efetivo (29/12/2026): turma × semana, de hoje até 16 semanas ----
// Quadro = pessoas ativas da área e turma (pela ficha); disponíveis = quadro menos o pico de férias da semana.
// Vermelho = abaixo do mínimo disponível ou turma acima do máximo de férias ao mesmo tempo. Só férias (as folgas da
// escala e os afastamentos ficam na Gestão › Efetivo e escala › Calendário do mês, que mostra dia a dia).
const NSEM_DISP = 16;
let DISP = null;
function vDisp() {
  const c = ctx(); const ini0 = segundaDe(TODAY); const fimJ = somarDias(ini0, NSEM_DISP * 7 - 1);
  const chave = x => String((x.p && x.p.mat) || x.f.mat || normNome(x.f.nome || ''));
  const pessoas = c.L.filter(p => (!p.dem || p.dem > TODAY)).map(p => ({ chave: String(p.mat || normNome(p.nome)), g: c.grupoDe(p), adm: p.adm || '', dem: p.dem || '' })).filter(p => daArea(p.g));
  const per = periodosDaJanela({ ferias: ferias(), ini: ini0, fim: fimJ, achar: c.achar, grupoDe: c.grupoDe, hoje: TODAY }).map(x => ({ ...x, chave: chave(x) }));
  const r = disponibilidade({ pessoas, periodos: per, ini0, nSem: NSEM_DISP, max: maxTurma(), minPct: minDisp() });
  DISP = r;
  const cel = isMobile();
  const todas = r.linhas.flatMap(l => l.cel);
  const pior = todas.filter(x => x.quadro).reduce((a, x) => (!a || x.pct < a.pct ? x : a), null);
  const semAlerta = new Set(r.linhas.flatMap(l => l.cel.filter(x => x.acimaMax || x.baixo).map(x => x.ini))).size;
  const turmasAlerta = r.linhas.filter(l => l.alertas).length;
  let h = `<div class="row-between fp-anotopo"><p class="muted small m0">De ${ddmm(ini0)} a ${ddmm(fimJ)} (${NSEM_DISP} semanas), por área e turma${F.fa || F.un || F.tu ? ' · com os filtros acima' : ''}.</p>${edita() ? '<button type="button" class="btn sm ghost" data-act="fpMinDisp">Mínimo disponível: ' + minDisp() + '%</button>' : `<span class="muted small">Mínimo disponível: ${minDisp()}%</span>`}</div>`;
  h += indicadores([
    { rotulo: 'Turmas acompanhadas', valor: String(r.linhas.length) },
    { rotulo: 'Turmas com alerta', valor: String(turmasAlerta), situacao: turmasAlerta ? 'critico' : 'ok' },
    { rotulo: 'Semanas com alerta', valor: String(semAlerta), situacao: semAlerta ? 'atencao' : 'ok' },
    { rotulo: 'Pior semana', valor: pior && pior.pico ? `${ddmm(pior.ini)} · ${pior.pct}%` : '—', situacao: pior && pior.pct < minDisp() ? 'critico' : '' }]);
  if (!r.linhas.length) return h + vazio('Ninguém nos filtros escolhidos', 'Troque a unidade, a área ou a turma.');
  const alertas = r.linhas.flatMap(l => l.cel.filter(x => x.acimaMax || x.baixo).map(x => ({ l, x })));
  if (alertas.length) h += `<div class="aviso fpc-resolver"><b>Conflitos de programação</b> (turma com menos de ${minDisp()}% disponível ou mais de ${maxTurma()} de férias ao mesmo tempo)<ul class="m0">${alertas.slice(0, 8).map(({ l, x }) => `<li><button type="button" class="btn ghost link" data-act="fpDispCel" data-k="${esc(l.k)}" data-i="${r.semanas.findIndex(w => w.ini === x.ini)}">Semana de ${ddmm(x.ini)} · ${esc(turmaTxt(l.g) || 'Sem turma')}</button>: ${x.disp} de ${x.quadro} disponíveis no pior dia (${x.pct}%), ${x.pico} de férias</li>`).join('')}</ul>${alertas.length > 8 ? `<p class="muted small m0">E mais ${alertas.length - 8}.</p>` : ''}</div>`;
  const tom = x => (!x.quadro ? 'vz' : x.acimaMax || x.baixo ? 'bad' : x.pico ? 'meio' : 'ok');
  const celula = (l, x, i) => `<button type="button" class="fpd-c ${tom(x)}" data-act="fpDispCel" data-k="${esc(l.k)}" data-i="${i}" title="Semana de ${ddmm(x.ini)}: ${x.disp} de ${x.quadro} disponíveis no pior dia (${x.pct}%) · ${x.pico} de férias" aria-label="Semana de ${ddmm(x.ini)}, ${esc(turmaTxt(l.g))}: ${x.disp} de ${x.quadro} disponíveis">${x.quadro ? (cel ? `${x.pct}` : `${x.disp}/${x.quadro}`) : ''}</button>`;
  const cab = `<div class="fpd-l fpd-cab" aria-hidden="true"><span class="fpd-n">Área · turma</span>${r.semanas.map(w => `<span>${ddmm(w.ini)}</span>`).join('')}</div>`;
  let area = '', corpo = '';
  for (const l of r.linhas) {
    if (l.g.areaNome !== area) { area = l.g.areaNome; corpo += `<p class="fpm-area">${esc(area || 'Sem área')}</p>`; }
    corpo += `<div class="fpd-l"><span class="fpd-n">${esc(l.g.turma ? (l.g.turma === 'ADM' ? 'Administrativo' : 'Turma ' + l.g.turma) : 'Sem turma na ficha')} <small>${l.quadro}</small></span>${l.cel.map((x, i) => celula(l, x, i)).join('')}</div>`;
  }
  h += `<section class="fpc-sec" aria-label="Disponibilidade por semana"><h3 class="p-t3 m0">Disponíveis no pior dia de cada semana</h3>
    <p class="fpc-leg muted small m0"><i class="fpd-ok"></i>Todos disponíveis <i class="fpd-meio"></i>Com férias, dentro do limite <i class="fpd-bad"></i>Conflito: abaixo do mínimo ou acima do máximo · ${cel ? 'número = % disponível' : 'disponíveis / quadro da turma'} · toque para ver quem sai</p>
    <div class="fpc-rol"><div class="fpd" style="--ns:${NSEM_DISP}">${cab}${corpo}</div></div></section>`;
  return h;
}
acoes.fpDispCel = (t, d) => {
  const l = DISP && DISP.linhas.find(x => x.k === d.k); const x = l && l.cel[+d.i]; if (!x) return;
  const opts = x.lista.map(q => ({ t: nomePessoa(q.p, q.f), d: `${ddmm(q.f.inicio)} a ${ddmm(q.termino)} · ${q.etapa.t}`, id: q.f.id, mat: q.p && q.p.mat }));
  if (!opts.length) opts.push({ t: 'Ninguém de férias nesta semana', d: 'Toda a turma disponível (fora folgas e afastamentos).', larga: true, nada: true });
  sheet(`Semana de ${ddmm(x.ini)} a ${ddmm(x.fim)}`, `${esc(turmaTxt(l.g) || 'Sem turma')} · quadro ${x.quadro} · ${x.disp} disponíveis no pior dia (${ddmm(x.dia)}) · ${x.pct}%${x.acimaMax ? ` · <b class="fpc-alerta">acima do máximo de ${maxTurma()}</b>` : ''}${x.baixo ? ` · <b class="fpc-alerta">abaixo de ${minDisp()}%</b>` : ''}`, opts, o => { if (o.nada) return; if (edita() || !o.mat) return acoes.fpAbrir(null, { id: o.id }); acoes.fpPessoa(null, { mat: o.mat }); }, { fechar: 'Fechar' });
};
acoes.fpMinDisp = () => {
  if (!edita()) return;
  formSheet('Mínimo disponível por turma', 'Abaixo disso a semana aparece como conflito na Disponibilidade', `<label class="sel"><span>Mínimo da turma disponível (%)</span><input class="in" type="number" id="fpMinN" min="1" max="100" value="${minDisp()}"></label><p class="muted small m0">Conta só as férias: ${minDisp()}% quer dizer que, numa turma de 10, pelo menos ${Math.ceil(10 * minDisp() / 100)} ficam trabalhando.</p>`, 'Salvar', async () => {
    const n = Math.round(+$('fpMinN').value); if (!(n >= 1 && n <= 100)) throw new Error('Informe um número de 1 a 100.');
    await DB.feriasRegrasSalvar({ minDisp: n }); DB.log(`RH: mínimo disponível nas férias mudou para ${n}%`, 'rh'); toast('Mínimo salvo'); render();
  });
};

// ---- Aprovar (RH Administrativo e administrador): registra quem aprovou e entra no histórico ----
acoes.fpAprovar = async (t, d) => {
  if (!edita()) return;
  const f = ferias().find(x => x.id === d.id); if (!f || !f.inicio) return;
  const nome = String((ME && (ME.nome || ME.login)) || ''); const em = new Date().toISOString();
  try {
    await DB.feriasSalvar(f.id, { st: 'aprovada', apNome: nome, apEm: em, hist: comHistorico(f.hist, { em, por: nome, t: 'Aprovou' }) });
    DB.log(`RH: aprovou as férias de ${title(f.nome)} de ${ddmm(f.inicio)} a ${ddmm(f.termino)}`, 'rh'); toast('Férias aprovadas'); render();
  } catch (e) { toast('Não foi possível aprovar: ' + (e.message || e)); }
};

// ---- Histórico de férias da pessoa (todos os períodos, com o status e as alterações de cada um) ----
acoes.fpPessoa = (t, d) => {
  const c = ctx(); const p = c.L.find(x => String(x.mat) === String(d.mat)); if (!p) return;
  const fs = c.feriasDe(p).slice().sort((a, b) => String(b.inicio || b.mesPlanejado || '').localeCompare(String(a.inicio || a.mesPlanejado || '')));
  const aq = resumoSaldo(saldoFerias(p.adm || '', fs, TODAY));
  const linhas = fs.map(f => { const e = etapaFerias(f, TODAY); const h = Array.isArray(f.hist) ? f.hist : [];
    return `<li class="fp-pl"><div class="row-between"><button type="button" class="btn ghost link" data-act="fpAbrir" data-id="${esc(f.id)}">${f.inicio ? `${dBR(f.inicio)} a ${dBR(f.termino)} · ${f.dias || ''} dias` : `Planejada${f.mesPlanejado ? ' para ' + esc(nomeMes(f.mesPlanejado)) : ''}`}</button>${etiqueta(e.t, e.s)}</div>
      ${f.apNome && e.k !== 'pendente' && f.inicio ? `<div class="muted small">Aprovada por ${esc(title(f.apNome))}${f.apEm ? ' em ' + dBR(String(f.apEm).slice(0, 10)) : ''}</div>` : ''}
      ${h.length ? `<ul class="fp-hist">${h.slice().reverse().map(x => `<li><b>${esc(dBR(String(x.em || '').slice(0, 10)))}</b> ${esc(x.t || '')}${x.por ? ` <span class="muted">· ${esc(title(x.por))}</span>` : ''}</li>`).join('')}</ul>` : '<div class="muted small">Sem alterações registradas (lançada antes de 29/12/2026 ou pela importação).</div>'}</li>`; }).join('');
  const g = c.grupoDe(p);
  formSheet(`Férias de ${title(p.nome)}`, `${esc(turmaTxt(g))} · matrícula ${esc(p.mat)}${p.adm ? ' · admissão ' + dBR(p.adm) : ''}${p.adm ? ` · saldo ${aq.saldo} dia${aq.saldo === 1 ? '' : 's'}` : ''}`,
    `${fs.length ? `${legendaStatus()}<ul class="fp-pls">${linhas}</ul>` : '<p class="muted m0">Nenhum período de férias lançado.</p>'}${edita() ? `<p class="m0"><button type="button" class="btn sm" data-act="fpPlanejar" data-mat="${esc(p.mat)}">${I.plus} Programar férias</button></p>` : ''}`,
    'Abrir a ficha', async () => { setTimeout(() => acoes.fpFicha(null, { mat: p.mat }), 0); }, { cancelarTxt: 'Fechar' });
  // A janela não deixa o clique chegar às ações da tela: liga os botões daqui (abrir o período, programar).
  document.querySelectorAll('#layer [data-act="fpAbrir"], #layer [data-act="fpPlanejar"]').forEach(b => b.addEventListener('click', e => {
    e.preventDefault(); const ds = /** @type {HTMLElement} */ (b).dataset; const L = $('layer'); if (L) L.innerHTML = '';
    if (ds.act === 'fpAbrir') acoes.fpAbrir(null, { id: ds.id }); else acoes.fpPlanejar(null, { mat: ds.mat });
  }));
};

// ---- Pendências ----
const ACAO = { aprovar: 'Aprovar', vencido: 'Planejar', lim30: 'Planejar', lim60: 'Planejar', lim90: 'Planejar', depoisLimite: 'Abrir', aviso: 'Registrar aviso', semSub: 'Definir', conflito: 'Ver o mês' };
// ---- Saldo e vencimento (17/12/2026): aquisitivo, concessivo e saldo de cada um, pela admissão da ficha ----
const TOM_SALDO = { vencido: 'critico', logo: 'atencao', gozar: 'info', aquisicao: 'neutro', quitado: 'ok' };
const ORD_SALDO = ['vencido', 'logo', 'gozar', 'aquisicao', 'quitado'];
function vSaldo() {
  const c = ctx(); const ano = TODAY.slice(0, 4);
  const ativos = c.L.filter(p => (!p.dem || p.dem > TODAY) && daArea(c.grupoDe(p)) && doNome(p));
  const ls = ativos.map(p => { const fs = c.feriasDe(p); const aq = saldoFerias(p.adm || '', fs, TODAY); return { p, fs, r: resumoSaldo(aq), semAdm: !p.adm }; });
  const n = k => ls.filter(x => !x.semAdm && x.r.sit === k).length;
  const fsAno = ls.flatMap(x => x.fs);
  const real = fsAno.filter(f => f.inicio && f.termino && f.inicio.slice(0, 4) === ano && f.termino < TODAY).length;
  const prog = fsAno.filter(f => f.inicio && f.inicio.slice(0, 4) === ano && (f.termino || f.inicio) >= TODAY).length;
  const prev = fsAno.filter(f => !f.inicio && f.mesPlanejado && String(f.mesPlanejado).slice(0, 4) >= ano).length;
  const topo = indicadores([
    { rotulo: 'Férias vencidas', valor: String(n('vencido')), situacao: n('vencido') ? 'critico' : 'ok' },
    { rotulo: 'Vencem em 90 dias', valor: String(n('logo')), situacao: n('logo') ? 'atencao' : 'ok' },
    { rotulo: `Realizadas em ${ano}`, valor: String(real) },
    { rotulo: 'Programadas · previstas', valor: `${prog} · ${prev}` }]);
  const ord = ls.slice().sort((a, b) => (a.semAdm - b.semAdm) || (ORD_SALDO.indexOf(a.r.sit) - ORD_SALDO.indexOf(b.r.sit)) || String((a.r.atual || {}).lim || '').localeCompare(String((b.r.atual || {}).lim || '')));
  const linhas = ord.slice(0, 400).map(x => {
    const a = x.r.atual;
    return [linkFicha(x.p, {}) + `<div class="muted small">${esc(turmaTxt(c.grupoDe(x.p)))}</div>`, x.p.adm ? dBR(x.p.adm) : '<span class="muted">sem admissão</span>',
      a ? `${dBR(a.ini)} a ${dBR(a.fim)}` : '—', a && a.sit !== 'aquisicao' ? dBR(a.lim) : '—', x.semAdm ? '—' : `<b>${x.r.saldo}</b> dia${x.r.saldo === 1 ? '' : 's'}`,
      x.semAdm ? etiqueta('Sem admissão na ficha', 'neutro') : etiqueta(SIT_SALDO[x.r.sit] + (x.r.nVencidos > 1 ? ` (${x.r.nVencidos})` : ''), TOM_SALDO[x.r.sit])];
  });
  return `${topo}<p class="muted small m0">Período aquisitivo = cada 12 meses desde a admissão (30 dias de direito). Os dias precisam começar até a data limite (12 meses depois). Os períodos lançados pagam o aquisitivo mais antigo. Programadas = com data marcada; previstas = só com o mês planejado. Faltas que reduzem o direito não são descontadas: confira na ficha.</p>
    ${tabela([{ t: 'Colaborador' }, { t: 'Admissão' }, { t: 'Período aquisitivo' }, { t: 'Gozar até' }, { t: 'Saldo' }, { t: 'Situação' }], linhas, { rotulo: 'Saldo de férias' })}${ord.length > 400 ? `<p class="muted small">Mostrando 400 de ${ord.length}. Use a busca ou a área.</p>` : ''}`;
}

function vPend(P) {
  if (!P.length) return vazio('Nada pendente', 'Ninguém com limite vencendo sem férias, avisos em dia e turmas dentro do máximo.');
  const c = ctx();
  const botao = x => {
    if (x.tipo === 'conflito') return `<button type="button" class="btn sm" data-act="fpIrMes" data-m="${x.mes}">${ACAO.conflito}</button>`;
    if (!edita()) return x.f ? `<button type="button" class="btn sm ghost" data-act="fpAbrir" data-id="${esc(x.f.id)}">Ver</button>` : '';
    if (x.f && x.tipo === 'aprovar') return `<button type="button" class="btn sm pri" data-act="fpAprovar" data-id="${esc(x.f.id)}">Aprovar</button> <button type="button" class="btn sm ghost" data-act="fpAbrir" data-id="${esc(x.f.id)}">Ver</button>`;
    if (x.f) return `<button type="button" class="btn sm" data-act="fpAbrir" data-id="${esc(x.f.id)}">${ACAO[x.tipo]}</button>`;
    if (x.plan) return `<button type="button" class="btn sm" data-act="fpAbrir" data-id="${esc(x.plan.id)}">Marcar as datas</button>`;
    return x.p ? `<button type="button" class="btn sm" data-act="fpPlanejar" data-mat="${esc(x.p.mat)}">${ACAO[x.tipo]}</button>` : '';
  };
  const quem = x => (x.tipo === 'conflito' ? `<b>${esc(turmaTxt(x.g))}</b><div class="muted small">${x.nomes.map(n => esc(title(n))).join(', ')}</div>` : `${linkFicha(x.p, x.f || {})}<div class="muted small">${esc(turmaTxt(c.grupoDe(x.p, x.f)))}</div>`);
  const det = x => `${esc(x.t)}${x.f && x.f.inicio ? `<div class="muted small">Férias de ${ddmm(x.f.inicio)} a ${ddmm(x.f.termino)}</div>` : ''}${['vencido', 'lim30', 'lim60', 'lim90'].includes(x.tipo) ? `<div class="muted small">Data limite ${dBR(x.data)}</div>` : ''}`;
  const cel = isMobile();
  const colunas = cel ? [{ t: 'Pendência' }, { t: '' }] : [{ t: 'Gravidade' }, { t: 'Colaborador' }, { t: 'O que falta' }, { t: '' }];
  const GRAV = { critico: 'Urgente', atencao: 'Atenção', info: 'Planejar' };
  const linhas = P.slice(0, 300).map(x => (cel ? [`<div>${etiqueta(GRAV[x.s], x.s)}</div>${quem(x)}<div class="small">${det(x)}</div>`, botao(x)] : [etiqueta(GRAV[x.s], x.s), quem(x), det(x), botao(x)]));
  return `<p class="muted small m0">Da mais urgente para a mais leve. O aviso de férias vai ao colaborador pelo menos 30 dias antes do início; férias depois da data limite são pagas em dobro.</p>${tabela(colunas, linhas, { rotulo: 'Pendências das férias' })}${P.length > 300 ? `<p class="muted small">Mostrando 300 de ${P.length}.</p>` : ''}`;
}

// ---- Programação do mês (PDF e Excel), no padrão dos resumos ----
function relatorioMes(mes) {
  const ls = linhasDoMes(mes); const conf = conflitosDoMes(ls, mes, maxTurma());
  const area = [F.un, F.fa ? PES.areaNome(F.fa) : ''].filter(Boolean).join(' · ') || 'Todas as áreas';
  const porArea = new Map(); for (const l of ls) { const k = l.g.areaNome || 'Sem área'; porArea.set(k, (porArea.get(k) || 0) + 1); }
  const semAviso = ls.filter(l => l.f.inicio && !l.f.avisoEm && !['gozo', 'gozada'].includes(l.etapa.k)).length;
  const semSub = ls.filter(l => l.f.inicio && !String(l.f.substituto || '').trim()).length;
  return {
    titulo: `Programação de férias · ${nomeMes(mes)}`, papel: 'PROGRAMAÇÃO DE FÉRIAS DO MÊS', arquivo: [nomeMes(mes).replace('/', '-'), F.fa || F.un ? area : ''].filter(Boolean),
    meta: ['ArcelorMittal · Coqueria', `Mês: ${nomeMes(mes)}`, `Área: ${area}`, ...(temBusca() ? [`Busca: ${F.q.trim()}`] : []), `Gerado em: ${agoraTxt()}`],
    kpis: [
      { rot: 'Períodos no mês', v: ls.length, fmt: 'int', det: `${ls.filter(l => !l.f.inicio).length} planejados sem data` },
      { rot: 'Saem no mês', v: ls.filter(l => l.f.inicio && l.f.inicio.slice(0, 7) === mes).length, fmt: 'int', det: 'começam neste mês' },
      { rot: 'Sem aviso entregue', v: semAviso, fmt: 'int', det: 'aviso 30 dias antes' },
      { rot: 'Sem substituto', v: semSub, fmt: 'int', det: conf.length ? `${conf.length} turma(s) acima do máximo` : 'turmas dentro do máximo' }],
    tabelas: [
      { id: 'area', titulo: 'Por área', sub: 'Pessoas com férias no mês', meia: true, cols: [{ t: 'Área' }, { t: 'Pessoas', fmt: 'int' }], linhas: [...porArea.entries()].sort((a, b) => a[0].localeCompare(b[0])), vazio: 'Ninguém de férias.' },
      { id: 'lista', titulo: 'Programação', sub: 'Por data de início', aba: 'Programação', lista: true, filtro: true,
        cols: ['Colaborador', 'Matrícula', 'Área', 'Turma', 'Início', 'Término', 'Dias', 'Retorno', 'Aviso entregue', 'Substituto', 'Etapa'].map(t => ({ t, fmt: t === 'Dias' ? 'int' : 'txt' })),
        linhas: ls.map(l => [nomePessoa(l.p, l.f), (l.p && l.p.mat) || l.f.mat || '', l.g.areaNome || '', l.g.turma || '', dBR(l.f.inicio) || 'Sem data', dBR(l.termino), l.f.inicio ? +l.f.dias || null : null, dBR(l.f.retorno), dBR(l.f.avisoEm), l.f.substituto || '', l.etapa.t]),
        vazio: 'Ninguém de férias neste mês.' }],
    graficos: [],
    assinaturas: ['RH Administrativo (Dikma)', 'Gestor do contrato (Dikma)']
  };
}

acoes.fpMes = (t, d) => { const n = +d.d; F.mes = n === 0 ? TODAY.slice(0, 7) : somarMeses(F.mes || TODAY.slice(0, 7), n); render(); };
acoes.fpIrMes = (t, d) => { F.mes = d.m; F.aba = 'mes'; render(); scrollTo(0, 0); };
acoes.fpFicha = (t, d) => { Object.assign(UI.co, { mat: d.mat, aba: 'fer' }); UI.view = 'rcolab'; render(); scrollTo(0, 0); };
acoes.fpAnoGoz = () => { F.anoGoz = !F.anoGoz; render(); };
acoes.fpAnoVer = (t, d) => { F.anoVer = d.v === 'sem' ? 'sem' : 'mes'; render(); };
// Quem está de férias no quadrinho tocado (mês ou semana, todas as áreas ou uma).
acoes.fpJanela = (t, d) => {
  const w = (d.v === 's' ? JAN.s : JAN.m)[+d.i]; if (!w) return;
  const todas = d.a === '*'; const ak = todas ? null : (d.a || '');
  const ls = w.lista.filter(x => todas || (x.g.area || '') === ak)
    .sort((x, y) => String(x.g.areaNome || '').localeCompare(String(y.g.areaNome || '')) || String(x.g.turma || '').localeCompare(String(y.g.turma || '')) || x.f.inicio.localeCompare(y.f.inicio));
  const confs = w.conflitos.filter(k => todas || (k.area || '') === ak);
  const quando = d.v === 's' ? `semana de ${ddmm(w.ini)} a ${ddmm(w.fim)}` : nomeMes(w.mes);
  const titulo = `Férias em ${quando}${todas ? '' : ' · ' + nomeArea(ak, w.lista)}`;
  const nP = new Set(ls.map(x => (x.p && x.p.mat) || x.f.mat || x.f.nome)).size;
  const sub = `${nP} ${nP === 1 ? 'pessoa' : 'pessoas'} de férias${confs.length ? `. <b class="fpc-alerta">Turma acima do máximo (${maxTurma()}):</b> ${confs.map(k => `${esc(k.areaNome || 'Sem área')} · turma ${esc(k.turma)} com ${k.pico} no mesmo dia`).join('; ')}` : ''}. Toque no nome para mudar as datas.`;
  const emConf = x => confs.some(k => (k.area || '') === (x.g.area || '') && k.turma === x.g.turma && k.nomes.includes(String(x.f.nome || '')));
  const opts = ls.map(x => ({ t: `${emConf(x) ? '⚠ ' : ''}${nomePessoa(x.p, x.f)}`, d: [x.g.areaNome, x.g.turma ? 'turma ' + x.g.turma : 'sem turma', `${ddmm(x.f.inicio)} a ${ddmm(x.termino)}`, x.etapa.t].filter(Boolean).join(' · '), cls: emConf(x) ? 'fpc-opconf' : '', id: x.f.id, mat: x.p && x.p.mat }));
  if (d.v === 'm') opts.push({ t: 'Abrir a programação do mês', d: 'Aba Mês: aviso, substituto, PDF e Excel', larga: true, mes: w.mes });
  if (!ls.length) opts.unshift({ t: 'Ninguém de férias aqui', d: 'Nenhum período com data neste intervalo.', larga: true, nada: true });
  sheet(titulo, sub, opts, o => {
    if (o.nada) return;
    if (o.mes) return acoes.fpIrMes(null, { m: o.mes });
    if (edita() || !o.mat) return acoes.fpAbrir(null, { id: o.id });
    acoes.fpFicha(null, { mat: o.mat });
  }, { fechar: 'Fechar' });
};
acoes.fpAbrir = (t, d) => comForm(m => m.formFerias(d.id));
acoes.fpPlanejar = (t, d) => {
  const c = lista().find(x => String(x.mat) === String(d.mat)); if (!c) return;
  const r = ctx().feriasDe(c).map(f => f.limite).filter(Boolean).sort().find(l => l >= TODAY) || ctx().feriasDe(c).map(f => f.limite).filter(Boolean).sort().pop();
  comForm(m => m.formFerias(null, { nome: c.nome, mat: c.mat, setor: c.setor || '', mes: mesSugerido(r, TODAY), limite: r || null }));
};
acoes.fpPdf = () => { const v = $('view'); if (v) imprimirRelatorio(v, relatorioMes(F.mes || TODAY.slice(0, 7))); };
acoes.fpXls = async () => {
  try {
    const rel = relatorioMes(F.mes || TODAY.slice(0, 7)); const { baixarRelatorioExcel } = await import('../ui/excel-relatorio.js');
    baixarRelatorioExcel(['Programacao de ferias', ...rel.arquivo].join(' - ').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[\\/:*?"<>|]/g, '-').slice(0, 120), rel);
    toast('Planilha baixada');
  } catch (e) { toast('Não foi possível exportar: ' + (e.message || e)); }
};
acoes.fpMax = () => {
  if (!edita()) return;
  formSheet('Máximo por turma', 'Pessoas da mesma área e turma de férias ao mesmo tempo', `<label class="sel"><span>Máximo de pessoas</span><input class="in" type="number" id="fpMaxN" min="1" max="20" value="${maxTurma()}"></label><p class="muted small m0">Acima disso, o mês e a turma aparecem em Pendências. Vale para todas as áreas.</p>`, 'Salvar', async () => {
    const n = Math.round(+$('fpMaxN').value); if (!(n >= 1 && n <= 20)) throw new Error('Informe um número de 1 a 20.');
    await DB.feriasRegrasSalvar({ maxTurma: n }); DB.log(`RH: máximo de férias por turma mudou para ${n}`, 'rh'); toast('Máximo salvo'); render();
  });
};
document.addEventListener('click', e => { const t = e.target.closest('[data-fp-aba]'); if (!t || UI.view !== 'rferias') return; F.aba = t.dataset.fpAba; render(); });
document.addEventListener('input', e => {
  if (e.target.id !== 'fpQ') return;
  F.q = e.target.value; clearTimeout(window._fpq);
  window._fpq = setTimeout(() => { const pos = e.target.selectionStart; render(); const n = $('fpQ'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } }, 250);
});
document.addEventListener('change', e => { if (e.target.id === 'fpFa') { F.fa = e.target.value; F.tu = ''; render(); } if (e.target.id === 'fpUn') { F.un = e.target.value; F.fa = ''; F.tu = ''; render(); } if (e.target.id === 'fpTu') { F.tu = e.target.value; render(); } if (e.target.id === 'fpSt') { F.st = e.target.value; render(); } });

// Lista completa dos períodos (era o "Exportar férias" de RH › Colaboradores; ficou só aqui em 08/12/2026).
acoes.fpExpTodos = () => carregarModulo('AD').then(m => { if (m) m.exportarFerias(); });
