// Dikma Gestão — RH › Colaboradores: o cadastro único das pessoas (gcolab), com a ficha individual em abas.
// Lista (busca, área, situação e férias) e ficha: Dados (nome, matrículas Dikma e Arcelor, admissão, função…), Lotação (área
// de atuação, rota, regime, líder imediato e supervisor imediato, este calculado pelo líder do líder, como na Frequência) e
// Férias (períodos, data limite e próximas; o formulário é o da Frequência, administrativo.js, carregado sob demanda).
// A importação da planilha de férias continua em RH › Importar planilhas.
// A ficha de acompanhamento (ocorrências e assinaturas) continua na Gestão; um botão leva de uma para a outra.
// Quem edita: o RH · Administrativo e o administrador, os dois com o formulário completo (gestao.js): dados do cadastro,
// área de atuação, rota, regime, função e Equipamentos, que mudam também Atividades e Equipamentos. O administrador
// grava pelas fichas da Gestão; o RH · Administrativo, pelo cadastro do RH (fonteRH, desde 2026-12-02). O formulário
// curto que o RH tinha antes saiu. A Matrícula de sempre (chave de tudo) é a da Dikma; a da Arcelor é o campo matArc.
import { DB, esc, title, TODAY, framed } from '../nucleo/base.js';
import { UI, ME, meEm, admDe, temFichas, modsDe } from '../nucleo/estado.js';
import { PES, carregarModulo } from '../nucleo/modulos.js';
import { editaAdm } from '../contas/acessos.js';
import { AREA_GERAL, ehAreaAtiv } from '../contas/pessoas.js';
import { criarLiderancaDaFicha } from '../contas/folha-ficha.js';
import { cadastrosDuplicados } from '../contas/duplicados.js';
import { indiceFeriasPessoa, situacaoPeriodo, resumoFeriasPessoa, deFeriasHoje, feriasEmBreve, limiteProximo, feriasSemCadastro } from '../contas/ferias.js';
import { UNIDADES, unidadeDe, cadastroFalta, cadastroFaltaObrig, CAMPOS_CADASTRO, experiencia, experienciaVence, desligadoNoMes, admitidoNoMes, linhaDoTempo, vencimentosRH, VENC_TIPO } from '../contas/colab-rh.js';
import { abas, dados, etiqueta, tabela, vazio, carregando, botaoAcao, recolhido } from '../ui/padrao.js';
import { acoes } from '../nucleo/acoes.js';
import { I } from '../ui/icones.js';
import { formSheet, toast } from '../ui/janelas.js';
import { render, isMobile } from '../ui/shell.js';
import { registrarAcesso, botaoQuemAbriu } from '../ui/acessos-ficha.js';
import { botaoLembrar } from '../ui/lembrar.js';
import { podeVerDP, podeEditarDP, vDadosPessoais, editarDP, importarDP } from './dados-pessoais.js';
import { atestadosDaPessoa, etiquetasAt, cfgAt, ehDecl } from '../contas/atestados.js';
import { abrirDe as abrirAtestadoDe } from './atestados.js';
import { ajustesPendentes, aplicarArea, textoPeriodo, dataBR } from '../contas/escala-mes.js';
import { SETS, AREA_S } from '../contas/cal.js';
import { dBR, ddmm } from '../contas/formato.js';

const C = UI.co;
const $ = id => document.getElementById(id);
const dias = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 864e5);

// O cadastro como o RH recebe (todas as áreas); sem RH, a lista da Gestão.
const lista = () => ((DB.cache.adm && DB.cache.adm.rhLoaded) ? DB.cache.adm.rh : (DB.cache.g && DB.cache.g.colabs)) || [];
const pronto = () => !!((DB.cache.adm && DB.cache.adm.rhLoaded) || (DB.cache.g && DB.cache.g.loaded));
// Formulário completo (com área, rota e função, que mudam os outros módulos): quem administra as fichas.
const completo = () => admDe('fichas') && temFichas(ME);
// RH · Administrativo: o mesmo formulário completo e os Líderes, gravando no cadastro do RH (gcolab, todas as áreas).
const rhCompleto = () => !completo() && editaAdm(meEm('rh'));
const fonteRH = { lista: () => lista(), pronto: () => !!(DB.rhCompletoPronto && DB.rhCompletoPronto()), salvar: (n, area, op) => DB.rhSalvarFicha(n, area, op), salvarVarios: (itens, op) => DB.rhSalvarVarias(itens, op) };
const fonte = () => (completo() ? null : fonteRH);
const formCompleto = () => completo() || rhCompleto();
const podeEditar = formCompleto;
const ativo = c => !c.dem || c.dem > TODAY;
const emExp = c => ativo(c) && !!c.adm && dias(c.adm, TODAY) >= 0 && dias(c.adm, TODAY) < 90;
function tempoCasa(adm) {
  if (!adm) return '';
  const [y1, m1, d1] = adm.split('-').map(Number), [y2, m2, d2] = TODAY.split('-').map(Number);
  let m = (y2 - y1) * 12 + (m2 - m1) - (d2 < d1 ? 1 : 0); if (m < 0) m = 0;
  const a = Math.floor(m / 12), r = m % 12;
  return [a ? `${a} ano${a > 1 ? 's' : ''}` : '', r || !a ? `${r} ${r === 1 ? 'mês' : 'meses'}` : ''].filter(Boolean).join(' e ');
}

// Férias (ferias/{id}, lidas pelo RH): índice refeito só quando a lista ou o cadastro mudam.
const ferLista = () => (DB.cache.adm && DB.cache.adm.ferias) || [];
const ferPronto = () => !!(DB.cache.adm && DB.cache.adm.fLoaded);
let FX = null, FXl = null, FXc = null;
const feriasDe = c => { const l = ferLista(), L = lista(); if (FXl !== l || FXc !== L) { FX = indiceFeriasPessoa(l, L); FXl = l; FXc = L; } return FX(c); };
const editaFerias = () => editaAdm(meEm('rh'));
const comFerias = fn => carregarModulo('AD').then(m => { if (m) fn(m); });
// Etiqueta curta das férias na lista: de férias agora, começa em breve ou data limite chegando.
function etqFerias(c) {
  const r = resumoFeriasPessoa(feriasDe(c), TODAY);
  if (r.atual) return etiqueta(`De férias até ${ddmm(r.atual.termino)}`, 'atencao');
  if (r.proxima && feriasEmBreve(feriasDe(c), TODAY)) return etiqueta(`Férias em ${ddmm(r.proxima.inicio)}`, 'info');
  if (r.limite && limiteProximo(feriasDe(c), TODAY)) return etiqueta(`${r.limite < TODAY ? 'Limite vencido' : 'Limite'} ${dBR(r.limite)}`, 'critico');
  return '';
}
const etqExp = c => { const e = experiencia(c, TODAY); return e ? etiqueta(`Experiência até ${ddmm(e.prox)}`, e.faltam <= 15 ? 'atencao' : 'info') : etiqueta('Em experiência', 'info'); };
const situacao = c => (!ativo(c) ? etiqueta(c.demMot ? `Desligado · ${c.demMot}` : 'Desligado', 'neutro') : (etqFerias(c) || (emExp(c) ? etqExp(c) : etiqueta('Ativo', 'ok'))));
// Coluna que muda com o filtro: férias, o que falta no cadastro, a experiência ou a admissão.
function colExtra(f, c) {
  if (f.startsWith('fer')) return ['Férias', txtFerias(c) || '—'];
  if (f === 'incompleto') return ['Falta no cadastro', esc(falta(c).join(', ')) || '—'];
  if (f === 'exp' || f === 'expVence') { const e = experiencia(c, TODAY); return ['Experiência', e ? `${e.periodo}º período até ${dBR(e.prox)} <span class="muted small">· ${e.faltam} dia${e.faltam === 1 ? '' : 's'}</span>` : '—']; }
  if (f === 'deslMes' || f === 'desl') return ['Demissão', c.dem ? `${dBR(c.dem)}${c.demMot ? `<div class="muted small">${esc(c.demMot)}</div>` : ''}` : '—'];
  return ['Admissão', dBR(c.adm) || '—'];
}
// Cadastro completo: função e turma podem vir das Atividades / Equipamentos quando a ficha não tem.
let LOTc = null, LOTk = null;
const lotDe = c => { const L = lista(); if (LOTk !== L) { LOTc = PES.lotacoes(L); LOTk = L; } return LOTc.get(String(c.mat)) || {}; };
const falta = c => { const l = lotDe(c); const at = l.patio || {}; return cadastroFalta({ ...c, funcao: c.funcao || at.funcao, turma: c.turma || at.turma || (l.op && l.op.turma) }); };
const faltaObrig = c => { const l = lotDe(c); const at = l.patio || {}; return cadastroFaltaObrig({ ...c, funcao: c.funcao || at.funcao, turma: c.turma || at.turma || (l.op && l.op.turma) }); };
const pctCad = c => Math.round(100 * (CAMPOS_CADASTRO.length - falta(c).length) / CAMPOS_CADASTRO.length);
let ULTIMA = { l: [], area: () => '' }; // a lista da tela, para o Exportar lista

// Cadastro repetido (contas/duplicados.js): fichas com o mesmo nome ou matrícula, ou matrícula diferente da Escala do dia.
let DUP = null, DUPk = [];
const dups = () => { const k = [lista(), ...(PES.naEscala ? [PES.naEscala().length] : [])]; if (!DUP || k.some((x, i) => x !== DUPk[i])) { DUP = cadastrosDuplicados({ fichas: lista(), escala: PES.naEscala ? PES.naEscala() : [], hoje: TODAY }); DUPk = k; } return DUP; };
const dupMats = () => new Set(dups().flatMap(d => d.mats.map(String)));
const FILTROS = [['ativos', 'Ativos', ativo], ['exp', 'Em experiência', emExp], ['semArc', 'Sem matrícula Arcelor', c => ativo(c) && !c.matArc],
  ['ferAgora', 'De férias agora', c => ativo(c) && deFeriasHoje(feriasDe(c), TODAY)],
  ['ferProx', 'Férias nos próximos 60 dias', c => ativo(c) && feriasEmBreve(feriasDe(c), TODAY)],
  ['ferLim', 'Data limite em 60 dias, sem férias marcadas', c => ativo(c) && limiteProximo(feriasDe(c), TODAY)],
  ['expVence', 'Experiência vence em 15 dias', c => ativo(c) && experienciaVence(c, TODAY)],
  ['incompleto', 'Cadastro incompleto', c => ativo(c) && faltaObrig(c).length > 0],
  ['admMes', 'Admitidos no mês', c => admitidoNoMes(c, TODAY.slice(0, 7))],
  ['dup', 'Cadastro repetido', c => ativo(c) && dupMats().has(String(c.mat))],
  ['deslMes', 'Desligados no mês', c => desligadoNoMes(c, TODAY.slice(0, 7))],
  ['desl', 'Desligados', c => !ativo(c)], ['todos', 'Todos', () => true]];
// Coluna de férias da lista (quando o filtro é de férias).
function txtFerias(c) {
  const r = resumoFeriasPessoa(feriasDe(c), TODAY); const f = r.atual || r.proxima;
  if (f) return `${dBR(f.inicio)} a ${dBR(f.termino)}${f.retorno ? ` <span class="muted small">· volta ${dBR(f.retorno)}</span>` : ''}`;
  return r.limite ? `Limite ${dBR(r.limite)}, sem férias marcadas` : '';
}

function vLista() {
  const L = lista(); const lot = PES.lotacoes(L);
  const areaDe = c => (lot.get(String(c.mat)) || {}).area || c.area || AREA_GERAL;
  const unDe = c => unidadeDe(c, areaDe(c));
  const areas = [...new Set(L.filter(c => ativo(c) && (!C.un || unDe(c) === C.un)).map(areaDe))].sort((a, b) => PES.areaNome(a).localeCompare(PES.areaNome(b)));
  if (C.fa && !areas.includes(C.fa)) C.fa = '';
  if (C.un && !UNIDADES.includes(C.un)) C.un = '';
  const base = L.filter(c => (!C.fa || areaDe(c) === C.fa) && (!C.un || unDe(c) === C.un));
  const f = FILTROS.find(x => x[0] === C.f) || FILTROS[0];
  const q = C.q.trim().toLowerCase();
  const l = base.filter(f[2]).filter(c => !q || `${c.mat} ${c.matArc || ''} ${c.nome} ${c.funcao || ''}`.toLowerCase().includes(q)).sort((a, b) => String(a.nome).localeCompare(String(b.nome)));
  const n = fn => base.filter(fn).length;
  const filtros = `<div class="p-form co-filtros">
    <label class="p-campo co-busca"><span>Buscar</span><input type="search" id="coQ" placeholder="Nome, matrícula ou função" value="${esc(C.q)}"></label>
    <label class="p-campo"><span>Unidade</span><select id="coUn"><option value="">Todas</option>${UNIDADES.map(u => `<option value="${u}" ${C.un === u ? 'selected' : ''}>${u}</option>`).join('')}</select></label>
    <label class="p-campo"><span>Área de atuação</span><select id="coFa"><option value="">Todas as áreas</option>${areas.map(a => `<option value="${esc(a)}" ${C.fa === a ? 'selected' : ''}>${esc(PES.areaNome(a))}</option>`).join('')}</select></label>
    <label class="p-campo"><span>Mostrar</span><select id="coF">${FILTROS.map(([k, t, fn]) => `<option value="${k}" ${f[0] === k ? 'selected' : ''}>${t} (${n(fn)})</option>`).join('')}</select></label>
  </div>`;
  const ferF = f[0].startsWith('fer');
  const exp = ''; // Exportar férias: só em RH › Férias ("Todos os períodos"), desde 08/12/2026
  const imp = podeEditarDP() && !framed ? '<button class="btn" data-act="coImpDP" title="CPF, endereço, telefone, rota de ônibus e matrícula Arcelor a partir da planilha do RH">Importar dados pessoais</button>' : '';
  const botoes = podeEditar() || completo() || exp || imp ? `<div class="row-gap co-acoes">${podeEditar() ? botaoAcao('Novo colaborador', 'data-act="coNovo"', I.plus) : ''}${formCompleto() ? '<button class="btn" data-act="coLideres" title="Trocar ou renomear o líder de várias pessoas de uma vez">Líderes</button>' : ''}${exp}${imp}</div>` : '';
  // Números do quadro (tocar filtra a lista).
  const nf = k => { const x = FILTROS.find(y => y[0] === k); return x ? n(x[2]) : 0; };
  const nExp = n(emExp), nVence = nf('expVence');
  const cards = [['ativos', 'Ativos', nf('ativos'), ''], ['exp', 'Em experiência', nExp, nVence ? `${nVence} vence${nVence > 1 ? 'm' : ''} em 15 dias` : ''], ['incompleto', 'Cadastro incompleto', nf('incompleto'), ''], ['deslMes', 'Desligados no mês', nf('deslMes'), `${nf('admMes')} admitido${nf('admMes') === 1 ? '' : 's'} no mês`]];
  const painel = `<div class="co-cards" role="group" aria-label="Quadro de pessoas">${cards.map(([k, t, v, d]) => `<button type="button" class="co-card${f[0] === k ? ' on' : ''}${k === 'incompleto' && v ? ' alerta' : ''}" data-act="coCard" data-f="${k}" aria-pressed="${f[0] === k}"><span class="co-card-t">${t}</span><b class="num">${v}</b>${d ? `<span class="co-card-d">${d}</span>` : ''}</button>`).join('')}</div>`;
  const expL = !framed && l.length ? `<button class="btn" data-act="coExpLista" title="A lista como está na tela (filtros e busca)">${I.dl} Exportar lista</button>` : '';
  // Vencimentos dos próximos 30 dias (experiência e férias), numa lista por data; recolhido para não empurrar a lista.
  const venc = ferPronto() ? vencimentosRH(lista(), feriasDe, TODAY) : [];
  const vencH = venc.length ? recolhido(`Vencimentos dos próximos 30 dias (${venc.length})`, `<ul class="co-venc small">${venc.slice(0, 80).map(v => `<li><b class="num">${esc(dBR(v.dt))}</b> · ${esc(VENC_TIPO[v.tipo])} · <button type="button" class="btn ghost link" data-act="coFicha" data-mat="${esc(v.c.mat)}">${esc(title(v.c.nome))}</button></li>`).join('')}</ul>${venc.length > 80 ? `<p class="muted small">Mais ${venc.length - 80}.</p>` : ''}`) : '';
  let h = `${vAjustesEscala()}${painel}${vencH}<div class="card"><div class="body stackcol">${filtros}${botoes}${expL ? `<div class="row-gap">${expL}</div>` : ''}</div></div>`;
  const D = dups();
  if (D.length && f[0] === 'dup') h += `<div class="aviso"><b>Cadastro repetido</b>: a mesma pessoa aparece duas vezes na Frequência. Abra a ficha certa e corrija a matrícula (ou desligue a ficha repetida). A troca de letra e de escala também é feita aqui, na ficha.<ul class="m0">${D.map(d => `<li>${d.mats.filter(Boolean).map(m => `<button type="button" class="btn ghost link" data-act="coFicha" data-mat="${esc(m)}">${esc(title(d.nome))} · ${esc(m)}</button>`).join(' · ') || esc(title(d.nome))}: ${esc(d.motivo)}</li>`).join('')}</ul></div>`;
  else if (D.length) h += `<div class="aviso">${D.length} ${D.length === 1 ? 'cadastro repetido' : 'cadastros repetidos'} (a pessoa aparece duas vezes na Frequência). <button type="button" class="btn sm" data-act="irDuplicados">Ver e corrigir</button></div>`;
  if (ferF && !ferPronto()) return h + carregando();
  if (ferF) { // férias que não acham ninguém no cadastro: aparecem aqui para não sumirem
    const sem = feriasSemCadastro(ferLista().filter(x => x.inicio ? (x.termino || '') >= TODAY : true), L);
    if (sem.length) h += `<p class="muted small m0">${sem.length} ${sem.length === 1 ? 'período de férias' : 'períodos de férias'} de agora em diante sem ninguém com a mesma matrícula ou nome no cadastro: ${sem.slice(0, 8).map(x => esc(title(x.nome))).join(', ')}${sem.length > 8 ? '…' : ''}.</p>`;
  }
  if (!l.length) return h + vazio('Ninguém com esse filtro', 'Troque a busca, a área ou o que mostrar.');
  const lim = Math.min(UI.more || 200, l.length);
  const nome = c => `<button type="button" class="btn ghost link co-nome" data-act="coFicha" data-mat="${esc(c.mat)}">${esc(title(c.nome))}</button>${c.funcao ? `<div class="muted small">${esc(title(c.funcao))}</div>` : ''}`;
  const cel = isMobile();
  ULTIMA = { l, area: c => (lot.get(String(c.mat)) || {}).txt || PES.areaNome(c.area), un: unDe };
  const extraF = !ferF && f[0] !== 'ativos' && f[0] !== 'todos' && f[0] !== 'dup' && f[0] !== 'semArc' && f[0] !== 'admMes';
  const colunas = cel ? [{ t: 'Colaborador' }, { t: 'Situação' }] : [{ t: 'Colaborador' }, { t: 'Matrícula Dikma' }, { t: 'Matrícula Arcelor' }, { t: 'Área de atuação' }, { t: 'Líder imediato' }, { t: colExtra(f[0], {})[0] }, { t: 'Situação' }];
  const linhas = l.slice(0, lim).map(c => (cel
    ? [`${nome(c)}<div class="muted small mono">${esc(c.mat)}${c.matArc ? ' · Arcelor ' + esc(c.matArc) : ''}</div>${ferF || extraF ? `<div class="small">${colExtra(f[0], c)[1]}</div>` : ''}`, situacao(c)]
    : [nome(c), `<span class="mono">${esc(c.mat)}</span>`, c.matArc ? `<span class="mono">${esc(c.matArc)}</span>` : '<span class="p-falta">—</span>', esc((lot.get(String(c.mat)) || {}).txt || PES.areaNome(c.area)), c.lider ? esc(title(c.lider)) : '<span class="p-falta">—</span>', colExtra(f[0], c)[1], situacao(c)]));
  h += `<p class="muted small co-total">${l.length} ${l.length === 1 ? 'pessoa' : 'pessoas'}</p>${tabela(colunas, linhas, { rotulo: 'Colaboradores' })}`;
  if (l.length > lim) h += `<div class="row-gap"><button class="btn center" data-act="more" data-n="${lim + 200}">Mostrar mais ${Math.min(200, l.length - lim)} (faltam ${l.length - lim})</button></div>`;
  return h;
}

function vFicha(c) {
  registrarAcesso(c, 'rh');
  const L = lista(); const lot = PES.lotacao(c); const ld = criarLiderancaDaFicha(L)(c);
  const at = lot.ativ ? lot.ativ.x : null, op = lot.op;
  const aba = ['dados', 'lot', 'fer', 'hist', ...(podeVerDP() ? ['pes'] : []), ...(veAtest() ? ['atest'] : [])].includes(C.aba) ? C.aba : 'dados';
  const corpo = aba === 'pes' ? vDadosPessoais(c) : aba === 'atest' ? vAtestFicha(c) : aba === 'fer' ? vFeriasFicha(c) : aba === 'hist' ? vLinhaTempo(c) : aba === 'dados'
    ? dados([
      ['Nome completo', esc(c.nome)], ['Matrícula Dikma', `<span class="mono">${esc(c.mat)}</span>`], ['Matrícula Arcelor', c.matArc ? `<span class="mono">${esc(c.matArc)}</span>` : ''],
      ['Admissão', c.adm ? `${dBR(c.adm)} <span class="muted small">· ${tempoCasa(c.adm)} de casa</span>` : ''],
      ...((e => (e ? [['Experiência', `1º período até ${dBR(e.fim1)} · 2º até ${dBR(e.fim2)} ${etiqueta(`${e.faltam} dia${e.faltam === 1 ? '' : 's'} para o fim do ${e.periodo}º`, e.faltam <= 15 ? 'atencao' : 'info')}`]] : []))(experiencia(c, TODAY))),
      ['Demissão', c.dem ? `${dBR(c.dem)}${c.demMot ? ` <span class="muted small">· ${esc(c.demMot)}</span>` : ''}` : ''],
      ['Cadastro', (fl => (fl.length ? `${pctCad(c)}% completo <span class="muted small">· falta: ${esc(fl.join(', '))}</span>` : `${etiqueta('Completo', 'ok')}`))(falta(c))],
      ['Função', esc(title(c.funcao || (at && at.funcao) || ''))], ['Unidade', `${esc(unidadeDe(c, lot.area))}${c.un ? '' : ' <span class="muted small">· automática</span>'}`], ['Área (RH)', esc(c.setor || '')], ['Setor (RH)', esc(c.subsetor || '')]])
    : dados([
      ['Área de atuação', esc(lot.txt || PES.areaNome(lot.area))], ['Rota', at && ehAreaAtiv(at.area) ? esc(at.rota) : ''],
      ['Regime', at ? esc(title(at.regime || '')) : ''], ['Turma / turno', esc(c.turma || (at && at.turma) || '')],
      ...(op ? [['Equipamentos', esc(`Escala ${op.escala || 'ADM'}${op.turma ? ' · turma ' + op.turma : ''}`)]] : []),
      ['Líder imediato', ld.lider ? esc(title(ld.lider)) : ''], ['Supervisor imediato', ld.sup ? `${esc(title(ld.sup))} <span class="muted small">· líder do líder</span>` : '']]);
  const botoes = [
    podeEditar() ? botaoAcao('Editar', `data-act="coEditar" data-mat="${esc(c.mat)}"`) : '',
    temFichas(ME) && modsDe(ME).includes('gestao') ? `<button class="btn" data-act="irFicha" data-mat="${esc(c.mat)}">${I.ficha} Ficha de acompanhamento</button>` : '',
    botaoQuemAbriu(c),
    botaoLembrar({ m: 'rh', v: 'rcolab', act: 'coFicha', mat: c.mat, r: `Ficha: ${title(c.nome)}` }, `Ficha: ${title(c.nome)}`, 'btn'),
    formCompleto() ? `<button class="btn ghost danger" data-act="coExcluir" data-mat="${esc(c.mat)}">Excluir</button>` : ''
  ].join('');
  return `<div class="row-gap"><button class="btn" data-act="coVoltar">← Colaboradores</button></div>
  <div class="card"><div class="body stackcol">
    <div class="co-hd"><div class="minw"><h2 class="p-t2">${esc(title(c.nome))}</h2>
      <p class="muted m0">Matrícula Dikma <b class="mono">${esc(c.mat)}</b>${c.matArc ? ` · Arcelor <b class="mono">${esc(c.matArc)}</b>` : ''}</p>
      <div class="row-gap co-etq">${situacao(c)}${c.adm && emExp(c) ? etiqueta(`${dias(c.adm, TODAY)} dias de casa`, 'info') : ''}</div></div>
      ${botoes ? `<div class="row-gap">${botoes}</div>` : ''}</div>
    ${abas([['dados', 'Dados'], ...(podeVerDP() ? [['pes', 'Dados pessoais']] : []), ['lot', 'Lotação e liderança'], ['fer', 'Férias'], ...(veAtest() ? [['atest', 'Atestados']] : []), ['hist', 'Linha do tempo']], aba, 'co-aba', 'Ficha do colaborador')}
    ${corpo}
    ${avisoAjusteFicha(c)}
    ${aba === 'lot' && lot.outros && lot.outros.length ? `<div class="aviso small">Esta pessoa está cadastrada em ${lot.outros.length + 1} lugares das Atividades (${esc(lot.txt.replace(/ \+ Equipamentos$/, ''))}) e por isso aparece em mais de uma Escala do dia.${formCompleto() ? ' Toque em Editar, escolha a área de atuação certa e salve: ela fica só nesse lugar.' : ' Peça ao administrador para abrir Editar e salvar a ficha: ela fica só na área escolhida.'}</div>` : ''}
    ${aba === 'lot' ? '<p class="muted small m0">O supervisor imediato é o líder da ficha do líder (o mesmo que agrupa a Frequência). Área de atuação e rota vêm das Atividades e dos Equipamentos.</p>' : ''}
  </div></div>`;
}

// Aba Férias da ficha: resumo (agora, próximas, data limite) e todos os períodos; tocar num período abre para editar.
function vFeriasFicha(c) {
  if (!ferPronto()) return carregando();
  const per = feriasDe(c); const r = resumoFeriasPessoa(per, TODAY);
  const novo = editaFerias() && ativo(c) ? botaoAcao('Novas férias', `data-act="coFerNova" data-mat="${esc(c.mat)}"`, I.plus) : '';
  const resumo = dados([
    ['Agora', r.atual ? `${etiqueta('De férias', 'atencao')} ${dBR(r.atual.inicio)} a ${dBR(r.atual.termino)} <span class="muted small">· volta ${dBR(r.atual.retorno)}</span>` : 'Trabalhando'],
    ['Próximas férias', r.proxima ? `${dBR(r.proxima.inicio)} a ${dBR(r.proxima.termino)} <span class="muted small">· ${r.proxima.dias || ''} dias</span>` : ''],
    ['Data limite', r.limite ? `${dBR(r.limite)}${r.limite < TODAY ? ` ${etiqueta('Vencida', 'critico')}` : limiteProximo(per, TODAY) ? ` ${etiqueta('Em 60 dias', 'critico')}` : ''}` : r.marcada ? '<span class="muted">Férias já marcadas</span>' : '']]);
  if (!per.length) return `${resumo}${vazio('Nenhum período de férias', 'Lance as férias aqui ou importe a planilha em Frequência › Importar planilhas.', novo)}`;
  const cel = isMobile();
  const per1 = f => `<button type="button" class="btn ghost link" data-act="coFer" data-id="${esc(f.id)}">${f.inicio ? `${dBR(f.inicio)} a ${dBR(f.termino)}` : `Planejada${f.mesPlanejado ? ' para ' + f.mesPlanejado.slice(5) + '/' + f.mesPlanejado.slice(0, 4) : ''}`}</button>${f.substituto ? `<div class="muted small">${esc(f.substituto)}</div>` : ''}`;
  const etq = f => { const s = situacaoPeriodo(f, TODAY); return etiqueta(s.t, s.s); };
  const colunas = cel ? [{ t: 'Período' }, { t: 'Situação' }] : [{ t: 'Período' }, { t: 'Dias', n: true }, { t: 'Retorno' }, { t: 'Data limite' }, { t: 'Situação' }];
  const linhas = per.map(f => (cel
    ? [`${per1(f)}<div class="muted small">${f.inicio ? `${f.dias || ''} dias · volta ${dBR(f.retorno)}` : ''}${f.limite ? ` · limite ${dBR(f.limite)}` : ''}</div>`, etq(f)]
    : [per1(f), f.inicio ? String(f.dias || '') : '', dBR(f.retorno) || '—', dBR(f.limite) || '—', etq(f)]));
  return `${resumo}${novo ? `<div class="row-gap">${novo}</div>` : ''}${tabela(colunas, linhas, { rotulo: 'Férias de ' + title(c.nome) })}`;
}

// Aba Atestados da ficha (só o RH · Administrativo e o administrador: é dado de saúde). Os dos últimos 13 meses.
const veAtest = () => editaAdm(ME);
function vAtestFicha(c) {
  if (DB.atWatch) DB.atWatch(true);
  const b = DB.cache.atest || { loaded: false }; if (!b.loaded) return carregando();
  const l = atestadosDaPessoa(Object.values(b.d || {}), c.mat, c.nome); const cfg = cfgAt(DB.cache.atCfg && DB.cache.atCfg.d);
  if (!l.length) return vazio('Nenhum atestado nos últimos 13 meses', 'Os atestados aparecem aqui quando o líder lança AT na Escala do dia.');
  const dd = s => `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(2, 4)}`;
  const dias = l.filter(a => a.st !== 'recusado' && !ehDecl(a.tipo)).reduce((n, a) => n + (a.dias || 1), 0);
  return `<p class="muted small m0">${l.length} atestado${l.length > 1 ? 's' : ''} · <b class="num">${dias}</b> dias (sem recusados e declarações)</p>${tabela([{ t: 'Período' }, { t: 'Tipo' }, { t: 'Situação' }],
    l.map(a => [`<button type="button" class="btn ghost link" data-act="coAtest" data-id="${esc(a.id)}">${dd(a.ini)}${a.dias > 1 ? ' a ' + dd(a.fim) : ''}</button><div class="muted small">${ehDecl(a.tipo) ? `${String(a.horas || '').replace('.', ',')} h` : `${a.dias || 1} dia${(a.dias || 1) > 1 ? 's' : ''}`}</div>`, esc(a.tipo), etiquetasAt(a, cfg).map(([t, x]) => etiqueta(t, x)).join(' ')]),
    { rotulo: 'Atestados de ' + title(c.nome) })}`;
}
// Linha do tempo: admissão, fim da experiência, trocas de turma, férias, desligamento e cada alteração gravada do
// cadastro (fichahist, 29/12/2026: quem mudou, quando, de onde e o que era antes). Filtro por tipo de evento.
const histFicha = {};   // mat → { l, erro } (lido uma vez por abertura da ficha)
function lerHistFicha(mat, de_novo = false) {
  const k = String(mat); if (!DB.fichaHistDe || (histFicha[k] && !de_novo)) return;
  histFicha[k] = { carregando: true, l: (histFicha[k] && histFicha[k].l) || [] };
  DB.fichaHistDe(k).then(l => { histFicha[k] = { l }; render(); }, e => { histFicha[k] = { l: [], erro: (e && e.code) || 'erro' }; render(); });
}
const FILTROS_LT = [['tudo', 'Tudo'], ['alt', 'Alterações'], ['funcao', 'Função'], ['lot', 'Área e rota'], ['lider', 'Líder, turno e escala'], ['ferias', 'Férias'], ['afast', 'Afastamentos']];
const passaLT = (x, f) => f === 'tudo' || (f === 'alt' ? x.tipo === 'alt'
  : f === 'funcao' ? x.tipo === 'adm' || /função/i.test(x.t)
    : f === 'lot' ? /área|rota/i.test(x.t)
      : f === 'lider' ? x.tipo === 'turma' || /líder|turma|escala/i.test(x.t)
        : f === 'ferias' ? x.tipo === 'ferias' || /férias/i.test(x.t)
          : f === 'afast' ? x.tipo === 'afast' || x.tipo === 'dem' : true);
function vLinhaTempo(c) {
  lerHistFicha(c.mat);
  const H = histFicha[String(c.mat)] || { l: [] };
  // afastamentos (atestados) e ficha de acompanhamento, quando a pessoa pode ver (os mesmos dados das outras abas)
  let ats = [];
  if (veAtest()) { if (DB.atWatch) DB.atWatch(true); const b = DB.cache.atest; if (b && b.loaded) ats = atestadosDaPessoa(Object.values(b.d || {}), c.mat, c.nome); }
  const oc = ((DB.cache.g && DB.cache.g.ocorr) || []).filter(o => String(o.mat) === String(c.mat));
  const ev = linhaDoTempo(c, ferPronto() ? feriasDe(c) : [], TODAY, H.l, { atestados: ats, ocorr: oc });
  const f = FILTROS_LT.some(([k]) => k === C.lt) ? C.lt : 'tudo';
  const vis = ev.filter(x => passaLT(x, f));
  const nAlt = ev.filter(x => x.tipo === 'alt').length;
  const item = x => `<li class="${x.tipo === 'alt' ? 'co-tempo-alt' : ''}"><span class="co-tempo-d">${dBR(x.data)}${x.hora ? `<small>${esc(x.hora)}</small>` : ''}</span><div><b>${esc(x.t)}</b>${x.d ? `<div class="muted small">${esc(x.d)}</div>` : ''}`
    + `${x.itens && x.itens.length ? `<ul class="co-tempo-mud">${x.itens.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}`
    + `${x.por || x.ori ? `<div class="muted small">${[x.por ? 'por ' + esc(title(x.por)) : '', x.ori ? esc(x.ori) : ''].filter(Boolean).join(' · ')}</div>` : ''}</div></li>`;
  const topo = `<div class="co-tempo-topo">${abas(FILTROS_LT, f, 'co-lt', 'Filtrar a linha do tempo')}<span class="muted small">${ev.length} evento${ev.length === 1 ? '' : 's'}${nAlt ? ` · ${nAlt} alteraç${nAlt === 1 ? 'ão' : 'ões'} do cadastro` : ''}</span></div>`;
  const pe = `${H.carregando ? '<p class="muted small m0">Carregando as alterações…</p>' : ''}${H.erro ? '<p class="muted small m0">Não foi possível ler as alterações do cadastro agora.</p>' : ''}${ferPronto() ? '' : '<p class="muted small m0">Carregando as férias…</p>'}`
    + '<p class="muted small m0">Montada sozinha pelo sistema. As alterações do cadastro, das férias e dos dados pessoais ficam registradas a partir de 29/12/2026, com quem mudou, quando, o valor de antes e o motivo (se escrito). Nada é apagado quando a ficha muda.</p>';
  if (!ev.length) return `${vazio('Nada registrado ainda', 'A admissão, as alterações do cadastro, as trocas de turma, as férias e o desligamento aparecem aqui.')}${pe}`;
  return `${topo}${vis.length ? `<ol class="co-tempo">${vis.map(item).join('')}</ol>` : vazio('Nenhum evento deste tipo')}${pe}`;
}
document.addEventListener('click', e => { const t = e.target.closest('[data-co-lt]'); if (!t || UI.view !== 'rcolab') return; C.lt = t.dataset.coLt; render(); });

export function vColaboradores() {
  if (!pronto()) return carregando();
  if (C.mat) { const c = lista().find(x => String(x.mat) === String(C.mat)); if (c) return vFicha(c); C.mat = null; }
  return vLista();
}

// ---- edição ----
// O formulário completo (gestao.js): área, rota, função e escala, que vão para os outros módulos.
const comGestao = fn => carregarModulo('GE').then(m => { if (m) fn(m); });

// ---- Ajustes da Escala do mês (contas/escala-mes.js) ----
// Escala aprovada pelo Técnico de Processo e pelo coordenador (Gestão › Escala do mês): quem precisa trocar de rota
// no cadastro. O RH · Administrativo (ou o administrador) faz a troca a partir do início do período; aí a rota nova vale
// na Escala do dia (os líderes apontam a presença), na Programação e no Apontar. Trocar a rota pela ficha (Editar)
// também tira a pessoa da lista.
const colabsSet = (k, a) => (DB.dados(k) && DB.dados(k).colabs && DB.dados(k).colabs[a]) || [];
const rotasSet = (k, a) => ((DB.dados(k) && DB.dados(k).config && DB.dados(k).config.rotas) || []).filter(r => r.area === a).map(r => r.rota);
function ajustes() {
  if (!formCompleto() || !DB.escMesAprovadasWatch) return [];
  DB.escMesAprovadasWatch();
  const ap = DB.cache.escmesAprov;
  return ap && ap.loaded && !ap.erro ? ajustesPendentes(ap.l, colabsSet, rotasSet, TODAY) : [];
}
const ondeAj = x => `${(SETS[x.set] && SETS[x.set].curto) || x.set} · ${AREA_S[x.area] || title(x.area)}`;
function vAjustesEscala() {
  const l = ajustes(); if (!l.length) return '';
  const ja = l.filter(x => x.pode).length;
  const linhas = l.map(x => [
    x.mat ? `<button type="button" class="btn ghost link co-nome" data-act="coFicha" data-mat="${esc(x.mat)}">${esc(title(x.nome))}</button>` : esc(title(x.nome)),
    esc(ondeAj(x)), `${esc(x.de)} → <b>${esc(x.para)}</b>`, esc(textoPeriodo(x)),
    x.pode ? `<button type="button" class="btn sm pri" data-act="coAj" data-k="${esc(x.set)}" data-a="${esc(x.area)}" data-id="${esc(x.id)}">Fazer ajuste</button>` : etiqueta(`começa ${dataBR(x.ini)}`, 'info')]);
  return `<div class="card co-ajustes"><header><h2>Ajustes da Escala do mês</h2><p>${l.length} ${l.length === 1 ? 'pessoa muda' : 'pessoas mudam'} de rota pela escala aprovada (Técnico de Processo e coordenador). A rota nova só vale na Escala do dia depois do ajuste.</p></header><div class="body stackcol">
    ${ja > 1 ? `<div class="row-gap"><button type="button" class="btn pri" data-act="coAjTodos">Fazer os ${ja} ajustes de hoje</button></div>` : ''}
    ${tabela([{ t: 'Colaborador' }, { t: 'Onde' }, { t: 'Rota' }, { t: 'Período' }, { t: '' }], linhas, { rotulo: 'Ajustes da escala' })}</div></div>`;
}
function avisoAjusteFicha(c) {
  const x = ajustes().find(y => y.mat && String(y.mat) === String(c.mat)); if (!x) return '';
  return `<div class="aviso small"><b>Ajuste da Escala do mês:</b> ${esc(ondeAj(x))}, de ${esc(x.de)} para <b>${esc(x.para)}</b> (${esc(textoPeriodo(x))}). ${x.pode ? `<button type="button" class="btn sm" data-act="coAj" data-k="${esc(x.set)}" data-a="${esc(x.area)}" data-id="${esc(x.id)}">Fazer ajuste</button>` : `Fazer a partir de ${esc(dataBR(x.ini))}.`}</div>`;
}
// Troca a rota no cadastro das Atividades (colaboradores/{ÁREA}), uma gravação por área.
function fazerAjustes(l) {
  if (!l.length) return;
  const um = l.length === 1 ? l[0] : null;
  formSheet('Fazer ajuste da escala', um ? `${esc(title(um.nome))} · ${esc(ondeAj(um))}` : `${l.length} pessoas`,
    `${um ? `<p class="m0">Rota: ${esc(um.de)} → <b>${esc(um.para)}</b>.</p>` : `<ul class="m0">${l.map(x => `<li>${esc(title(x.nome))}: ${esc(x.de)} → <b>${esc(x.para)}</b></li>`).join('')}</ul>`}
     <p class="muted small m0">A rota nova vale de hoje em diante na Escala do dia, na Programação e no Apontar. Os dias que já passaram não mudam.</p>`, 'Fazer ajuste', async () => {
      if (rhCompleto() && !fonteRH.pronto()) throw new Error('Os dados das áreas ainda estão chegando. Espere alguns segundos e tente de novo.');
      const grupos = new Map();
      for (const x of l) { const g = x.set + '|' + x.area; if (!grupos.has(g)) grupos.set(g, { k: x.set, a: x.area, p: {} }); grupos.get(g).p[x.id] = x.para; }
      const t = []; let n = 0;
      for (const { k, a, p } of grupos.values()) {
        const r = aplicarArea(colabsSet(k, a), p, rotasSet(k, a)); if (!r.mud.length) continue;
        DB.dados(k).colabs[a] = r.itens; t.push(DB.salvarColabsArea(a, r.itens, k)); n += r.mud.length;
      }
      await Promise.all(t);
      DB.log(`RH: ajuste da Escala do mês (${n} pessoa${n === 1 ? '' : 's'} mudaram de rota)`, 'rh');
      toast(n ? `${n} ajuste${n > 1 ? 's' : ''} feito${n > 1 ? 's' : ''}` : 'Nada para ajustar'); render();
    });
}
acoes.coAj = (t, d) => fazerAjustes(ajustes().filter(x => x.pode && x.set === d.k && x.area === d.a && x.id === d.id));
acoes.coAjTodos = () => fazerAjustes(ajustes().filter(x => x.pode));
acoes.coFicha = (t, d) => { C.mat = d.mat; C.aba = 'dados'; C.lt = 'tudo'; delete histFicha[String(d.mat)]; render(); scrollTo(0, 0); };
acoes.coVoltar = () => { C.mat = null; render(); };
acoes.coAtest = (t, d) => { abrirAtestadoDe(d.id); UI.view = 'ratest'; render(); scrollTo(0, 0); };
// RH · Administrativo: espera os dados das áreas (rotas, pessoas e operadores) para abrir o formulário completo.
const quandoPronto = fn => {
  if (!rhCompleto() || fonteRH.pronto()) return fn();
  toast('Carregando as áreas e rotas… tente de novo em alguns segundos.');
};
acoes.coEditar = (t, d) => { if (formCompleto()) quandoPronto(() => comGestao(m => m.editarColab(d.mat, fonte()))); };
acoes.coNovo = () => { if (formCompleto()) quandoPronto(() => comGestao(m => m.editarColab(null, fonte()))); };
// Excluir a ficha (administrador e RH · Administrativo): sai do cadastro e, marcado, também das Atividades e dos
// Equipamentos. As ocorrências da ficha de acompanhamento ficam guardadas com o nome da pessoa (apagar só pela Gestão).
// Para quem saiu da empresa o normal é a data de demissão; excluir é para cadastro errado ou repetido.
function excluir(mat) {
  const c = lista().find(x => String(x.mat) === String(mat)); if (!c) return;
  const lot = PES.lotacao(c); const emMod = !!(lot.ativ || lot.op);
  formSheet('Excluir colaborador', `${esc(title(c.nome))} · ${esc(c.mat)}`, `
    <p class="m0">A ficha sai do cadastro do RH. Não dá para desfazer.</p>
    <p class="small muted m0">Se a pessoa saiu da empresa, prefira Editar e preencher a demissão: o histórico continua.</p>
    ${emMod ? `<label class="switch"><input type="checkbox" id="coExMod" checked><span>Tirar também de ${esc(lot.txt)}</span></label>` : ''}
    <label class="switch"><input type="checkbox" id="coExOk"><span>Confirmo a exclusão</span></label>`, 'Excluir', async () => {
    if (!$('coExOk').checked) throw new Error('Marque "Confirmo a exclusão".');
    const mod = emMod && $('coExMod').checked;
    if (mod && !fonteRH.pronto()) throw new Error('Os dados das áreas ainda estão chegando. Espere alguns segundos e tente de novo.');
    DB.rhExcluirFicha(c.mat);
    if (mod) PES.sincronizarVarios([{ antes: c, c, o: { area: AREA_GERAL, op: false } }]);
    DB.log(`RH: excluiu ${title(c.nome)} (${c.mat})${mod ? ', também dos outros módulos' : ''}`, 'rh');
    C.mat = null; toast('Colaborador excluído'); render();
  });
}
acoes.coExcluir = (t, d) => { if (formCompleto()) excluir(d.mat); };
acoes.coLideres = () => { if (formCompleto()) comGestao(m => m.lideres(fonte())); };
acoes.coFer = (t, d) => comFerias(m => m.formFerias(d.id));
acoes.coFerNova = (t, d) => { const c = lista().find(x => String(x.mat) === String(d.mat)); if (c) comFerias(m => m.formFerias(null, { nome: c.nome, mat: c.mat, setor: c.setor || '' })); };
acoes.coExpFerias = () => comFerias(m => m.exportarFerias());
acoes.coCard = (t, d) => { C.f = C.f === d.f ? 'ativos' : d.f; UI.more = 0; render(); };
acoes.coExpLista = async () => {
  const { baixarExcel } = await import('../ui/exportar.js');
  const sit = c => (!ativo(c) ? 'Desligado' : emExp(c) ? 'Em experiência' : 'Ativo');
  baixarExcel('colaboradores', [{ nome: 'Colaboradores', linhas: [['Nome', 'Matrícula Dikma', 'Matrícula Arcelor', 'Unidade', 'Área de atuação', 'Função', 'Turma / turno', 'Líder imediato', 'Admissão', 'Fim da experiência', 'Demissão', 'Motivo do desligamento', 'Situação', 'Cadastro (%)', 'Falta no cadastro'],
    ...ULTIMA.l.map(c => { const e = experiencia(c, TODAY); return [title(c.nome), c.mat, c.matArc || '', ULTIMA.un ? ULTIMA.un(c) : '', ULTIMA.area(c), title(c.funcao || ''), c.turma || '', title(c.lider || ''), dBR(c.adm), e ? dBR(e.prox) : '', dBR(c.dem), c.demMot || '', sit(c), pctCad(c), falta(c).join(', ')]; })] }]).catch(e => toast('Não foi possível exportar: ' + e.message));
};
acoes.coImpDP = () => { if (podeEditarDP()) importarDP(lista()); };
acoes.dpEditar = (t, d) => { const c = lista().find(x => String(x.mat) === String(d.mat)); if (c) editarDP(c); };
document.addEventListener('click', e => { const t = e.target.closest('[data-co-aba]'); if (!t || UI.view !== 'rcolab') return; C.aba = t.dataset.coAba; render(); });
document.addEventListener('input', e => {
  if (e.target.id !== 'coQ') return;
  C.q = e.target.value; UI.more = 0; clearTimeout(window._coq);
  window._coq = setTimeout(() => { const pos = e.target.selectionStart; render(); const n = $('coQ'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } }, 250);
});
document.addEventListener('change', e => {
  if (e.target.id === 'coFa') { C.fa = e.target.value; UI.more = 0; render(); }
  if (e.target.id === 'coUn') { C.un = e.target.value; C.fa = ''; UI.more = 0; render(); }
  if (e.target.id === 'coF') { C.f = e.target.value; UI.more = 0; render(); }
});
