// Módulo Medição: Painel e fechamento e Conferência; Efetivo real e Equipamentos e glosa entram recolhidos na grade do
// contrato (telas/medicao-contrato.js, aba gmed; extrasGrade) e as contas, sem tela, em contas/medicao-fechamento.js e contas/medicao-contrato.js.
// A fonte oficial da presença é a Frequência (o lançado na Escala do dia e validado pelo RH); o ponto do Senior entra
// como conferência. O mês fechado guarda uma foto dos números (medFech/{AAAA-MM}); depois disso, qualquer mudança vira
// alerta vermelho e o PDF do cliente não sai até alguém resolver.
import { corDosDias, diaInicial, proximoPendente, linhasDoDia, alertaDaGrade, pendencias, textoPendencias, gruposDif, diasProntos, diasConferidos, diasDaVista, alertasConj, ordenar, bloqueios, efetivoReal, fotoConj, difFoto, compararPlanilha, podeAcao, novoFech, passoAtual, NIVEL, ST_FECH } from '../contas/medicao-fechamento.js';
import { indiceMes, criarGlosa } from '../contas/medicao-contrato.js';
import { fmtNum, mesMais } from '../contas/contrato.js';
import { serieIndice, previsaoMes, evolucaoMeses, tomPct, ondePerdemos } from '../contas/medicao-visao.js';
import { diaSemCurto, today, add } from '../contas/cal.js';
const ws = d => `<i class="cf-ws${/^(sáb|dom)$/.test(diaSemCurto(d)) ? ' fds' : ''}">${diaSemCurto(d)}</i>`;
import { desligadoDe, escala, regimeDe, sitDiaK } from '../calc/presenca.js';
import { nomeCod, MOTIVOS_PONTO, LADO_VAL, semValidacao } from '../contas/ponto.js';
import { editaAdm } from '../contas/acessos.js';
import { presente as presenteCod } from '../contas/situacao.js';
import { modulo } from '../nucleo/modulos.js';
import { etiqueta, tabela, vazio, carregando, recolhido, indicadores } from '../ui/padrao.js';
import { DB, esc } from '../nucleo/base.js';
import { ME, UI, isAdmin, perfil } from '../nucleo/estado.js';
import { irPara, veAba } from '../nucleo/navegacao.js';
import { acoes } from '../nucleo/acoes.js';
import { formSheet, sheet, toast } from '../ui/janelas.js';
import { render } from '../ui/shell.js';
import { U, vista, conjs, conjsDaVista, MC, editaMedicao, temEq, nomeMes, MES_HOJE } from './medicao.js';

const NOME_CJ = { patio: 'Pátio', bateria: 'Bateria' };
const INDICE = { patio: 'ICCP', bateria: 'ICCC' };
const nd = v => { const x = Math.round((Number(v) || 0) * 100) / 100; return x.toLocaleString('pt-BR', { maximumFractionDigits: 2 }); };
const pctTxt = (a, b) => (b ? `${fmtNum(Math.round(a / b * 1000) / 10)}%` : '—');
const dataHora = iso => (iso ? `${String(iso).slice(8, 10)}/${String(iso).slice(5, 7)}/${String(iso).slice(0, 4)} ${String(iso).slice(11, 16)}` : '');
const quemMarca = () => ({ uid: ME.uid, nome: ME.nome || ME.login || '' });
const perfilMed = () => (isAdmin() ? 'admin' : perfil('medicao') || '');
const mesAcabou = ym => ym < MES_HOJE;
const M = () => (UI.mm ||= {});
const TODAY = today();

/* ---------- dados ---------- */
// Documento do fechamento do mês ({} = ainda não começou); null enquanto carrega.
export function fechDoMes(ym) {
  if (DB.medFechWatch) DB.medFechWatch(ym);
  const x = (DB.cache.medFech || {})[ym]; if (!x || !x.loaded) return DB.isMock ? {} : null;
  return x.d || {};
}
const erroFech = ym => ((DB.cache.medFech || {})[ym] || {}).erro || '';
// Escala do mês do conjunto: { st }, null (não montada) ou undefined (carregando ou sem acesso).
function escMesDe(k, ym) {
  if (!DB.escMesWatch) return undefined;
  DB.escMesWatch(k, ym); const x = (DB.cache.escmes || {})[k + '_' + ym];
  if (!x || !x.loaded || x.erro) return undefined;
  return x.d ? { st: x.d.st } : null;
}
// Os conjuntos do mês, sempre pela Frequência; null enquanto carrega.
function dadosMes(ym, ks = conjs()) {
  const xs = ks.map(k => MC().dadosConj(k, ym, 'freq'));
  return xs.some(x => !x) ? null : xs;
}
// Os alertas do mês dos conjuntos da vista (só calcula o conjunto escolhido; Coqueria = os dois) e o que bloqueia o
// fechamento. O fechamento usa sempre os dois (ks = conjs()).
function conferencia(ym, ks = conjsDaVista(vista())) {
  const xs = dadosMes(ym, ks); const f = fechDoMes(ym);
  if (!xs || !f) return null;
  let as = [];
  for (const x of xs) {
    as = as.concat(alertasConj({ k: x.k, nome: NOME_CJ[x.k], areasDias: x.areasDias, difsRH: x.difsRH, difsPonto: x.difsPonto, pessoas: x.contados, depara: x.depara,
      equip: temEq() ? x.eqAlerta : [], paradasSemCausa: temEq() ? x.parSem : [], eqSemTipo: temEq() ? x.eqSemTipo || [] : [], cfgSalvo: x.cfgSalvo, escMes: escMesDe(x.k, ym), difsHE: x.difsHE || [], admFds: x.admFds || [], heSem: (x.heFora || []).filter(f => !f.ped) }));
    if (f.st === 'fechado' && f.snap && f.snap[x.k]) {
      const df = difFoto(f.snap[x.k], fotoConj(x));
      if (df.length) as.push({ id: `mudou|${x.k}`, nivel: 'critico', tipo: 'Fechamento', titulo: `${NOME_CJ[x.k]}: os números mudaram depois do fechamento`, det: df.slice(0, 8).join(' · '), ir: 'mpainel' });
    }
  }
  as = ordenar(as);
  const just = f.just || {};
  const pend = pendencias({ areasDias: xs.flatMap(x => x.areasDias.map(y => ({ ...y, k: x.k }))), difsPonto: xs.flatMap(x => x.difsPonto.map(d => ({ ...d, k: x.k }))), alertas: as, just });
  return { xs, f, alertas: as, just, pend, bloq: bloqueios(as, just) };
}

// A cor de cada dia (até ontem) dos conjuntos da vista: a mesma régua da Conferência e do Painel.
function coresDaVista(xv) {
  return corDosDias({ dias: xv.length ? xv[0].dias : [], areasDias: xv.flatMap(x => x.areasDias), difsPonto: xv.flatMap(x => x.difsPonto.map(d => ({ ...d, k: x.k }))), temPonto: dt => xv.some(x => x.med && x.med[dt] && x.med[dt].size) });
}
/* ---------- Painel e fechamento ---------- */
// Uma aba só (15/12/2026): o passo do mês, o que falta (um número só), os botões do fechamento, os números de cada
// conjunto e, recolhidos, os totais com a comparação da planilha e o histórico. Quem tinha o Fechamento aberto cai aqui (aba inicial do módulo).
function passos(n) {
  const ps = ['RH valida os dias na Frequência', 'Conferência sem pendências', 'Alguém confere', 'O Gestor fecha'];
  return `<ol class="mm-passos">${ps.map((t, i) => `<li class="${i + 1 < n ? 'ok' : i + 1 === n ? 'agora' : ''}"><span>${i + 1 < n ? '✓' : i + 1}</span>${esc(t)}</li>`).join('')}</ol>`;
}
const pendDe = (c, k) => pendencias({ areasDias: c.xs.filter(x => x.k === k).flatMap(x => x.areasDias.map(y => ({ ...y, k }))), difsPonto: c.xs.filter(x => x.k === k).flatMap(x => x.difsPonto.map(d => ({ ...d, k }))), alertas: c.alertas.filter(a => a.id.split('|')[1] === k), just: c.just });
// Dias do mês que ainda não foram contados (de hoje até o fim) e dia útil (ADM): para a previsão.
const util = dt => { const w = new Date(dt + 'T12:00:00').getDay(); return w !== 0 && w !== 6 && !escala().feriados.has(dt); };
function diasQueFaltam(ym) { const out = []; const fim = fimMes(ym); for (let d = TODAY; d <= fim; d = new Date(Date.parse(d + 'T12:00:00Z') + 864e5).toISOString().slice(0, 10)) out.push(d); return out; }
// O índice (ICCP/ICCC) dia a dia: uma linha, a meta de 95% tracejada e o mês anterior pontilhado. Sem JavaScript:
// cada ponto tem a dica (title) com o dia e o valor.
function grafIndice(serie, ym, nome, pAnt) {
  if (serie.length < 2) return '';
  const W = 480, H = 190, L = 30, R = 98, T = 12, B = 22; const n = +fimMes(ym).slice(8, 10);
  const vals = serie.map(p => p.pct).filter(v => v != null).concat([95], pAnt != null ? [pAnt] : []);
  const lo = Math.max(0, Math.floor((Math.min(...vals) - 3) / 5) * 5), hi = Math.min(150, Math.ceil((Math.max(...vals) + 2) / 5) * 5);
  const X = d => L + (d - 1) / Math.max(1, n - 1) * (W - L - R); const Y = v => T + (hi - v) / Math.max(1, hi - lo) * (H - T - B);
  const passo = hi - lo > 30 ? 10 : 5; const grade = []; for (let v = Math.ceil(lo / passo) * passo; v <= hi; v += passo) grade.push(v);
  const pts = serie.filter(p => p.pct != null).map(p => ({ d: +p.dt.slice(8, 10), v: p.pct, dt: p.dt }));
  const linha = pts.map(p => `${X(p.d).toFixed(1)},${Y(p.v).toFixed(1)}`).join(' ');
  const ult = pts[pts.length - 1];
  const svg = `<svg class="mm-graf" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(nome)} dia a dia, meta 95%">
    ${grade.map(v => `<line class="g" x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}"/><text class="ax" x="${L - 6}" y="${Y(v) + 4}" text-anchor="end">${v}</text>`).join('')}
    ${[1, 8, 15, 22, n].map(d => `<text class="ax" x="${X(d)}" y="${H - 6}" text-anchor="middle">${d}</text>`).join('')}
    <line class="meta" x1="${L}" x2="${W - R}" y1="${Y(95)}" y2="${Y(95)}"/><text class="rot" x="${W - R + 6}" y="${Y(95) + 4}">Meta 95%</text>
    ${pAnt != null ? `<line class="ant" x1="${L}" x2="${W - R}" y1="${Y(pAnt)}" y2="${Y(pAnt)}"/><text class="rot" x="${W - R + 6}" y="${Y(pAnt) + (Math.abs(pAnt - 95) < (hi - lo) / 12 ? 16 : 4)}">${['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'][+mesMais(ym, -1).slice(5, 7) - 1]} ${fmtNum(pAnt)}%</text>` : ''}
    <polyline class="l" points="${linha}"/>
    ${pts.map(p => `<g><circle class="hit" cx="${X(p.d)}" cy="${Y(p.v)}" r="9"/><circle class="p${p.v < 95 ? ' baixo' : ''}" cx="${X(p.d)}" cy="${Y(p.v)}" r="3.5"/><title>${dBR(p.dt)}: ${fmtNum(p.v)}%</title></g>`).join('')}
    <text class="rot forte" x="${X(ult.d) + 8}" y="${Y(ult.v) + (Math.abs(ult.v - 95) < (hi - lo) / 10 ? 16 : 4)}">${fmtNum(ult.v)}%</text></svg>`;
  return `<div class="mm-graf-box"><p class="small m0"><b>${esc(nome)} dia a dia</b> <span class="muted">(realizado ÷ previsto de cada dia; tracejado = meta${pAnt != null ? ', pontilhado = mês anterior' : ''}; toque num ponto para ver o valor)</span></p>${svg}</div>`;
}
// Os mesmos nomes em todas as telas da Medição (ponto 10 da revisão de 18/12/2026)
const GLOSSARIO = `<dl class="small mm-glos">${[
  ['Escala do dia, Frequência, Efetivo', 'O mesmo registro: o que o líder lança no dia (P, FT, AT...) e o RH valida por área. É a fonte da presença.'],
  ['Ponto', 'As marcações do Senior importadas pelo RH. Serve para conferir a escala e é a fonte da hora extra.'],
  ['Contratado', 'O número de cada função no contrato (Configurar contrato). Vale a partir do mês escolhido.'],
  ['Previsto', 'O contratado no dia: ADM só em dia útil, turno todo dia. Não é o número de pessoas cadastradas.'],
  ['Pessoas na função', 'Presentes + ausentes da função naquele dia (pelo cargo da ficha).'],
  ['Presentes', 'Quem trabalhou: P, atraso, saída antecipada. Falta, atestado, férias, folga e dia só de hora extra não contam.'],
  ['Realizado', 'O menor entre presentes e previsto, mais o ajuste manual. Gente a mais cobre ausência, mas não passa do previsto.'],
  ['Faltas (pessoa-dia)', 'Realizado − previsto. Não é o mesmo que as faltas (FT) do ponto: a sobra de pessoas cobre parte delas.'],
  ['ICCP / ICCC', 'Soma dos realizados ÷ soma dos previstos do mês: ICCP no Pátio, ICCC na Bateria. Meta 95%.'],
  ['Vaga de equipamento', 'Cada operador de equipamento do contrato vira uma vaga de 9 h por dia útil.'],
  ['Glosa / abonado', 'Parada que desconta das horas (equipamento, operador ou sem causa) / parada que não desconta.'],
  ['Ajuste', 'Gordura (+) ou desconto (−) manual num dia e função, com motivo. Aparece no Painel antes de fechar.'],
  ['Conferida / Fechada', 'Conferida: quem confere checou o mês. Fechada: os números viram uma foto que não muda; só o administrador reabre.']
].map(([t, d]) => `<dt><b>${t}</b></dt><dd>${d}</dd>`).join('')}</dl>`;
let jaAbriu = false;
function vPainel() {
  const ym = U().mes; const c = conferencia(ym);
  if (!c) return carregando();
  const { xs, f, pend } = c; const st = f.st || 'aberto'; const pf = perfilMed();
  // Abre onde tem trabalho: na primeira vez da sessão, com pendências que a pessoa resolve, vai direto para a Conferência.
  if (!jaAbriu) { jaAbriu = true; if (st !== 'fechado' && pend.total && (editaMedicao() || podeValidar() || podeValidarEf()) && veAba('mconf')) { setTimeout(() => { irPara('mconf'); toast(`Abrimos a Conferência: ${pend.total} ${pend.total === 1 ? 'pendência' : 'pendências'} no mês`); }, 0); } }
  const ctx = { st, perfil: pf, mesAcabou: mesAcabou(ym), bloq: pend.total };
  const doisConj = conjs().length === 2 && xs.length === 2;
  const bt = (acao, txt, pri) => { const motivo = doisConj ? podeAcao(acao, ctx) : conjs().length === 2 ? 'Para conferir e fechar, escolha Coqueria no topo.' : 'O fechamento pede acesso ao Pátio e à Bateria.'; return motivo && acao !== 'conferir' && acao !== 'fechar' ? '' : `<button type="button" class="btn${pri && !motivo ? ' pri' : ''}" data-act="mmFech" data-v="${acao}"${motivo ? ` disabled title="${esc(motivo)}"` : ''}>${esc(txt)}</button>`; };
  const p = passoAtual({ st, mesAcabou: mesAcabou(ym), naoValidados: pend.rh, bloq: pend.total });
  const info = [f.conf && f.conf.nome ? `Conferida por <b>${esc(f.conf.nome)}</b> em ${esc(dataHora(f.conf.em))}` : '', f.fech && f.fech.nome && st === 'fechado' ? `Fechada por <b>${esc(f.fech.nome)}</b> em ${esc(dataHora(f.fech.em))} (versão ${f.ver || 1})` : ''].filter(Boolean).join(' · ');
  const err = erroFech(ym) ? `<p class="err">Não foi possível ler o fechamento (${esc(erroFech(ym))}).</p>` : '';
  const motivoF = !doisConj ? '' : st === 'aberto' ? podeAcao('conferir', ctx) : st === 'conferido' ? podeAcao('fechar', ctx) : '';
  const xvP = xs.filter(x => conjsDaVista(vista()).includes(x.k)); const dcP = diasConferidos(coresDaVista(xvP), diasDaVista(f.dias, xvP.map(x => x.k)));
  const diasH = st === 'aberto' && dcP.total ? `<p class="small m0">${etiqueta(`${dcP.conf} de ${dcP.total} dias conferidos`, dcP.conf === dcP.total ? 'ok' : 'info')} ${dcP.aConferir.length ? `${dcP.aConferir.length === 1 ? 'Falta conferir 1 dia que já bate' : `Faltam conferir ${dcP.aConferir.length} dias que já batem`} (Conferência, um por um, no dia seguinte).` : ''}${dcP.perdeu.length ? ` ${dcP.perdeu.length === 1 ? '1 dia conferido voltou' : `${dcP.perdeu.length} dias conferidos voltaram`} a ter pendência.` : ''}</p>` : '';
  const falta = st !== 'fechado' && pend.total ? `<p class="small m0">${etiqueta(`${pend.total} ${pend.total === 1 ? 'pendência' : 'pendências'}`, pend.rh ? 'critico' : 'atencao')} ${esc(textoPendencias(pend))}</p>` : '';
  const acoesH = `<div class="row-gap">${st !== 'fechado' && pend.total ? `<button type="button" class="btn pri" data-act="mmIr" data-v="mconf">Resolver pendências (${pend.total})</button>` : ''}${st === 'aberto' ? bt('conferir', 'Marcar como conferida', true) : ''}${st === 'conferido' ? bt('fechar', 'Fechar a medição', true) + bt('voltar', 'Voltar para conferência') : ''}${st === 'fechado' ? bt('reabrir', 'Reabrir (administrador)') : ''}<button type="button" class="btn" data-act="mmIr" data-v="gmed">Grade do contrato</button></div>${motivoF && !pend.total ? `<p class="muted small m0">${esc(motivoF)}</p>` : ''}${!doisConj && conjs().length === 2 && st !== 'fechado' ? '<p class="muted small m0">Mostrando só um conjunto. Para conferir e fechar o mês, escolha Coqueria no topo.</p>' : ''}`;
  const topo = `<div class="card"><header><h2>${esc(nomeMes(ym))} · ${etiqueta(ST_FECH[st].nome, ST_FECH[st].tom)}${f.ver ? ` <span class="muted small">versão ${f.ver}</span>` : ''}</h2><p>${esc(p.txt)}${info ? '<br>' + info : ''}</p></header><div class="body">${err}${passos(p.n)}${falta}${diasH}${acoesH}</div></div>`;
  // Diferenças depois do fechamento
  const mud = st === 'fechado' && f.snap ? xs.flatMap(x => difFoto(f.snap[x.k], fotoConj(x)).map(t => `${NOME_CJ[x.k]}: ${t}`)) : [];
  const mudH = mud.length ? `<div class="card mm-alerta critico"><header><h2>Os números mudaram depois do fechamento</h2><p>O PDF do cliente fica bloqueado até resolver.</p></header><div class="body"><ul>${mud.slice(0, 20).map(t => `<li>${esc(t)}</li>`).join('')}</ul></div></div>` : '';
  const vs = conjsDaVista(vista());
  // Meses anteriores (uma leitura só de cada): mês passado no gráfico e a evolução dos fechados, pela foto guardada.
  const yms = [1, 2, 3, 4, 5, 6].map(i => mesMais(ym, -i)); if (DB.medFechLer) DB.medFechLer(yms);
  const antes = evolucaoMeses(Object.fromEntries(yms.map(m => [m, ((DB.cache.medFech || {})[m] || {}).d || null])), vs);
  const blocos = xs.filter(x => vs.includes(x.k)).map(x => {
    const idx = indiceMes(x.pes); const eqP = x.equ.tot.sPrev; const tv = Object.values(x.val); const tot = tv.reduce((s0, v) => s0 + v.tot, 0), ok = tv.reduce((s0, v) => s0 + v.ok, 0);
    const pk = pendDe(c, x.k);
    const ind = indicadores([
      { rotulo: `${INDICE[x.k]} (pessoas)`, valor: idx == null ? '—' : fmtNum(idx), unidade: '%', situacao: idx == null ? '' : idx >= 95 ? 'ok' : 'critico', meta: '95' },
      { rotulo: 'Equipamentos (horas)', valor: eqP ? fmtNum(Math.round(x.equ.tot.sReal / eqP * 1000) / 10) : '—', unidade: '%', situacao: !eqP ? '' : x.equ.tot.sReal / eqP >= 0.95 ? 'ok' : 'atencao' },
      { rotulo: 'Áreas-dia validadas pelo RH', valor: `${ok}/${tot}`, situacao: tot && ok === tot ? 'ok' : 'critico' },
      { rotulo: 'Pendências', valor: String(pk.total), situacao: pk.rh ? 'critico' : pk.total ? 'atencao' : 'ok' }
    ]);
    const res = `<p class="muted small">Pessoas: ${nd(x.pes.tot.sReal)} realizadas de ${nd(x.pes.tot.sPrev)} previstas (pessoa-dia) · faltas ${nd(-x.pes.tot.sFalta)} · equipamentos ${nd(x.equ.tot.sReal)} h de ${nd(eqP)} h · horas extras ${nd(x.he.diurnas.s + x.he.noturnas.s)} h.</p>`;
    const ant = antes.find(m => m.ym === mesMais(ym, -1)); const pAnt = ant && ant.por[x.k] ? ant.por[x.k].pct : null;
    const prv = st !== 'fechado' && ym === MES_HOJE ? previsaoMes({ pes: x.pes, dias: x.dias, resto: diasQueFaltam(ym), util }) : null;
    const prvH = prv ? `<p class="small m0 mm-prev">Previsão do fechamento: <span class="mdg-pct ${tomPct(prv.prev)}">${fmtNum(prv.prev)}%</span> <span class="muted">(se o resto do mês seguir os últimos 7 dias, ${fmtNum(prv.base)}%)</span>${prv.piores.length ? `. Onde mais falta: ${prv.piores.map(p0 => `${esc(p0.nome)} (${nd(p0.falta)} pessoa-dia)`).join(', ')}.` : '.'}</p>` : '';
    // Onde estamos perdendo: as 5 funções com mais pessoa-dia faltando e as 5 causas de parada que mais viram glosa.
    const op = ondePerdemos(x.pes, x.equ);
    const lst = (l, un) => `<ol class="small m0">${l.map(i => `<li>${esc(i.nome)}: <b>${nd(i.perda)} ${un}</b>${i.eqs ? ` <span class="muted">(${i.eqs} equip.)</span>` : ''}</li>`).join('')}</ol>`;
    const perdH = op.pessoas.length || op.equip.length ? `<div class="mm-perda grid2"><div><p class="small m0"><b>Onde estamos perdendo · pessoas</b></p>${op.pessoas.length ? lst(op.pessoas, 'pessoa-dia') : '<p class="muted small m0">Nenhuma função abaixo do previsto.</p>'}</div><div><p class="small m0"><b>Onde estamos perdendo · equipamentos (glosa)</b></p>${op.equip.length ? lst(op.equip, 'h') : '<p class="muted small m0">Nenhuma parada com glosa.</p>'}</div></div>` : '';
    return `<section class="mdc-conj"><h3 class="mdc-tit">Coqueria · ${NOME_CJ[x.k]}</h3>${ind}${grafIndice(serieIndice(x.pes, x.dias), ym, INDICE[x.k], pAnt)}${prvH}${perdH}${res}</section>`;
  }).join('');
  // Totais (da foto, se fechada; senão, de agora) e comparação com a planilha oficial, recolhidos
  const ed = editaMedicao() && st !== 'fechado';
  const comp = xs.map(x => {
    const foto = st === 'fechado' && f.snap && f.snap[x.k] ? f.snap[x.k] : fotoConj(x); const ref = (f.ref || {})[x.k] || null;
    const cp = compararPlanilha(ref, foto);
    const tot = tabela([{ t: 'Número' }, { t: st === 'fechado' ? 'No fechamento' : 'Agora', n: true }], [['Pessoas previstas (pessoa-dia)', nd(foto.prev)], ['Pessoas realizadas (pessoa-dia)', nd(foto.real)], [`${INDICE[x.k]}`, pctTxt(foto.real, foto.prev)], ['Equipamentos previstos (h)', nd(foto.eqPrev)], ['Equipamentos faturados (h)', nd(foto.eqReal)], ['Horas extras diurnas (h)', nd(foto.heD)], ['Horas extras noturnas (h)', nd(foto.heN)]], { rotulo: `Totais · ${NOME_CJ[x.k]}` });
    const cpH = cp.length ? tabela([{ t: 'Comparação com a planilha' }, { t: 'Planilha', n: true }, { t: 'Sistema', n: true }, { t: 'Diferença', n: true }], cp.map(r => [esc(r.rot), nd(r.ofi), nd(r.sis), `<b${r.dif ? ' class="mdg-neg"' : ''}>${r.dif > 0 ? '+' : ''}${nd(r.dif)}</b>`]), { rotulo: 'Comparação com a planilha oficial' }) : '<p class="muted small">Para conferir em paralelo com a planilha oficial, digite os totais dela.</p>';
    return `<h4 class="m0">${NOME_CJ[x.k]}</h4>${tot}${cpH}${ed ? `<button type="button" class="btn sm" data-act="mmRef" data-k="${x.k}">Digitar os números da planilha</button>` : ''}`;
  }).join('');
  const hist = (f.hist || []).slice().reverse().map(h => `<li>${esc(dataHora(h.em))} · <b>${esc(h.nome || '')}</b>: ${esc({ conferir: 'conferiu', voltar: 'voltou para conferência', fechar: 'fechou', reabrir: 'reabriu' }[h.a] || h.a)}${h.mot ? ` (motivo: ${esc(h.mot)})` : ''}</li>`).join('');
  const fechados = antes.filter(m => m.fechado);
  const evo = fechados.length ? tabela([{ t: 'Mês' }, ...vs.flatMap(k => [{ t: INDICE[k], n: true }, { t: `Equip. ${NOME_CJ[k]}`, n: true }])], fechados.map(m => [esc(nomeMes(m.ym)) + (m.ver > 1 ? ` <span class="muted small">v${m.ver}</span>` : ''), ...vs.flatMap(k => { const o = m.por[k]; return [o && o.pct != null ? `<span class="mdg-pct ${tomPct(o.pct)}">${fmtNum(o.pct)}%</span>` : '—', o && o.eqPct != null ? `${fmtNum(o.eqPct)}%` : '—']; })]), { rotulo: 'Evolução dos meses fechados' }) : '<p class="muted small">Nenhum dos 6 meses anteriores foi fechado no sistema ainda.</p>';
  // Fichas a acertar (cargo e matrícula) com prazo até o dia 5, feriados do ano seguinte e os ajustes manuais do mês
  const fichas = c.alertas.filter(a => a.tipo === 'Cadastro' && vs.includes(a.id.split('|')[1]) && !(c.just[a.id] && c.just[a.id].txt));
  const hoje = today(); const atrasado = ym === hoje.slice(0, 7) && +hoje.slice(8) > 5;
  const fichasH = fichas.length && st !== 'fechado' ? `<div class="card mm-alerta ${atrasado ? 'critico' : 'atencao'}"><header><h2>Fichas a acertar até o dia 5 (${fichas.length})</h2><p>${atrasado ? 'O prazo do dia 5 passou. ' : ''}Cargo e matrícula da ficha decidem em que função a pessoa conta e se dá para conferir com o ponto.</p></header><div class="body"><ul class="small">${fichas.map(a => `<li><b>${esc(a.titulo)}</b>${a.det ? `: ${esc(a.det)}` : ''}</li>`).join('')}</ul><button type="button" class="btn sm" data-act="mmIr" data-v="mconf">Ver na Conferência</button></div></div>` : '';
  const anoSeg = String(+ym.slice(0, 4) + 1); const semFer = +ym.slice(5) >= 11 && ![...escala().feriados].some(d => String(d).startsWith(anoSeg));
  const ferH = semFer && st !== 'fechado' ? `<div class="card mm-alerta atencao"><div class="body"><p class="m0"><b>Feriados de ${anoSeg} ainda não cadastrados.</b> Sem eles, feriado vira dia útil e aumenta o previsto ADM. Cadastre em Administração › Escalas e turnos.</p></div></div>` : '';
  // A Medição conta o mês do calendário (decisão do Eduardo, 18/12/2026); a Frequência vai do dia 16 ao 15. Avisa quando
  // a folha de uma das duas competências que cobrem o mês (até ontem) ainda não foi aberta: sem ela, o RH não lança nem valida.
  const AD = st !== 'fechado' && podeValidarEf() ? modulo('AD') : null; const ontem = add(today(), -1);
  const comps = [[ym, ym + '-01'], [mesMais(ym, 1), ym + '-16']].filter(([, ini]) => ini <= ontem);
  const semFolha = AD && AD.estadoFolha ? vs.flatMap(k => comps.filter(([cp]) => ['abrir', 'sem'].includes(AD.estadoFolha(k, cp))).map(([cp, ini]) => ({ k, cp, ini }))) : [];
  const folhaH = semFolha.length ? `<div class="card mm-alerta critico"><div class="body">${semFolha.map(f => `<p class="m0"><b>${NOME_CJ[f.k]}: a folha da Frequência de ${esc(dBR(f.ini))} em diante (competência ${esc(nomeMes(f.cp))}) ainda não foi aberta.</b> A Medição conta do dia 1 ao último dia do mês; sem a folha, esses dias não têm lançamento validado.</p>`).join('')}<button type="button" class="btn sm" data-act="mmIr" data-v="afreq">Abrir em RH › Frequência</button></div></div>` : '';
  const ajs = xs.filter(x => vs.includes(x.k)).flatMap(x => (x.ajs || []).map(a => ({ ...a, k: x.k })));
  const ajsH = ajs.length ? tabela([{ t: 'Dia' }, { t: 'Função' }, { t: 'Ajuste', n: true }, { t: 'Motivo' }, { t: 'Quem fez' }], ajs.map(a => [esc(dBR(a.dt)) + (vs.length > 1 ? ` <span class="muted small">${NOME_CJ[a.k]}</span>` : ''), esc(a.nomeF), `<b>${a.v > 0 ? '+' : ''}${nd(a.v)}</b>`, esc(a.mot + (a.obs ? ` (${a.obs})` : '')), esc(a.nome || '—') + (a.em ? ` <span class="muted small">${esc(dataHora(a.em))}</span>` : '')]))
    + `<p class="muted small">Soma: ${nd(ajs.reduce((s0, a) => s0 + a.v, 0))} pessoa-dia. Confira antes de fechar: cada ajuste muda o realizado.</p>` : '';
  return topo + mudH + folhaH + fichasH + ferH + blocos + (ajsH ? recolhido(`Ajustes manuais do mês (${ajs.length})`, ajsH) : '') + recolhido('Evolução mês a mês (meses fechados)', evo) + recolhido(st === 'fechado' ? 'Totais do fechamento e comparação com a planilha' : 'Totais e comparação com a planilha', comp)
    + (hist ? recolhido('Histórico do fechamento', `<ul class="small">${hist}</ul>`) : '')
    + recolhido('Glossário: o que cada palavra quer dizer', GLOSSARIO)
    + `<p class="muted small">Os números vêm da Frequência validada pelo RH (o que o líder lança na Escala do dia e o RH confere). Dia com área sem validação conta como provisório.</p>`;
}

/* ---------- Conferência ---------- */
// Dia a dia, lado a lado: a escala (o que o líder lançou e o RH validou na Frequência) à esquerda, o ponto do Senior à
// direita. Quem pode validar a Folha de ponto decide ali mesmo (mesma gravação da RH › Folha de ponto). Os outros
// alertas (cadastro, equipamentos, contrato...) ficam recolhidos em "Outros avisos do mês".
const IR_NOME = { afreq: 'Abrir a Frequência', aponto: 'Abrir a Folha de ponto', rcolab: 'Abrir Colaboradores', elanc: 'Abrir Equipamentos', esmes: 'Abrir a Escala do mês', cfg: 'Configurar contrato', mpainel: 'Abrir o Painel e fechamento' };
const SEMANA = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const fimMes = ym => new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).toISOString().slice(0, 10);
const dBR = dt => `${dt.slice(8, 10)}/${dt.slice(5, 7)}`;
const diaLongo = dt => `${SEMANA[new Date(dt + 'T12:00:00').getDay()]}, ${dBR(dt)}`;
// Quem decide "vale a escala / vale o ponto": quem valida a Folha de ponto (RH · Administrativo e administrador).
const podeValidar = () => (isAdmin() || editaAdm(ME)) && veAba('aponto');
// Quem valida o Efetivo do dia (as áreas de cada dia): RH · Administrativo e administrador, com a Frequência.
const podeValidarEf = () => (isAdmin() || editaAdm(ME)) && veAba('afreq');
const cod = c => `<span class="cf-cod">${esc(c || '—')}</span>`;
// As batidas do dia (só para quem valida: o ponto completo é dado do RH)
function batidas(dt, mat) {
  if (!podeValidar() || !mat || !DB.pontoWatch) return '';
  DB.pontoWatch(dt); const d = DB.cache.ponto && DB.cache.ponto[dt];
  return (d && d.p && d.p[mat] && d.p[mat].b) || '';
}
function cartaoAlerta(a, just, ed) {
  const j = just[a.id]; const irOk = a.ir === 'cfg' ? editaMedicao() : a.ir && veAba(a.ir);
  const bts = [irOk ? `<button type="button" class="btn sm" data-act="mmIr" data-v="${esc(a.ir)}" data-k="${esc(a.id.split('|')[1] || '')}">${esc(IR_NOME[a.ir] || 'Abrir')}</button>` : '',
    a.nivel === 'atencao' && ed ? `<button type="button" class="btn sm${j ? '' : ' pri'}" data-act="mmJust" data-id="${esc(a.id)}">${j ? 'Mudar justificativa' : 'Justificar'}</button>` : ''].join('');
  return `<div class="card mm-alerta ${NIVEL[a.nivel].tom}"><div class="body"><div class="row-gap">${etiqueta(j && a.nivel === 'atencao' ? 'Justificado' : NIVEL[a.nivel].nome, j && a.nivel === 'atencao' ? 'ok' : NIVEL[a.nivel].tom)}<span class="muted small">${esc(a.tipo)}</span></div>
      <p class="m0"><b>${esc(a.titulo)}</b></p>${a.det ? `<p class="muted small m0">${esc(a.det)}</p>` : ''}${j ? `<p class="small m0">Justificativa de ${esc(j.nome || '')} (${esc(dataHora(j.em))}): ${esc(j.txt)}</p>` : ''}${bts ? `<div class="row-gap">${bts}</div>` : ''}</div></div>`;
}
// Por pessoa: quem tem diferença no mês (à esquerda) e o mês inteiro da escolhida, com a escala em cima e o ponto embaixo.
function porPessoa(xv, difs, dois, val) {
  const m = M(); const grupos = new Map();
  for (const d of difs) { const ch = d.k + '|' + d.id; const g = grupos.get(ch) || grupos.set(ch, { k: d.k, id: String(d.id), nome: d.nome, mat: d.mat, area: d.area, ds: [] }).get(ch); g.ds.push(d); }
  const lista = [...grupos.values()].map(g => ({ ...g, ab: g.ds.filter(d => !d.val).length })).sort((a, b) => (b.ab - a.ab) || String(a.nome).localeCompare(String(b.nome)));
  const q = semAcento(m.pq || ''); const vis = q ? lista.filter(g => semAcento(g.nome).includes(q) || String(g.mat || '').includes(q)) : lista;
  const total = xv.reduce((s, x) => s + x.ps.filter(p => p.mat).length, 0);
  if (!lista.length) return vazio('Ninguém com diferença no mês', 'A escala e o ponto batem para todos até ontem.');
  const sel = lista.find(g => g.k + '|' + g.id === m.pes) || lista.find(g => g.ab) || lista[0]; m.pes = sel.k + '|' + sel.id;
  const esq = `<div class="card cf-plist"><div class="body"><div class="row-gap"><b>Pessoas com diferença</b>${etiqueta(String(lista.length), 'atencao')}</div>
    <input class="in" id="mmPesQ" type="search" placeholder="Buscar nome ou matrícula" value="${esc(m.pq || '')}" aria-label="Buscar pessoa">
    <div class="cf-pl">${vis.map(g => `<button type="button" class="cf-pi" data-act="mmPes" data-v="${esc(g.k + '|' + g.id)}" aria-pressed="${g === sel}"><span>${esc(g.nome)}${dois ? ` <small class="muted">${esc(NOME_CJ[g.k])}</small>` : ''}</span>${g.ab ? etiqueta(`${g.ab} ${g.ab === 1 ? 'dia' : 'dias'}`, 'atencao') : etiqueta('decidido', 'ok')}</button>`).join('') || '<p class="muted small m0">Ninguém com esse nome.</p>'}</div>
    <p class="muted small m0">${Math.max(0, total - lista.length)} pessoas batem o mês todo (escondidas)</p></div></div>`;
  // O mês da pessoa escolhida
  const x = xv.find(y => y.k === sel.k); const p = x && x.ps.find(y => String(y.id) === sel.id);
  let dir = '';
  if (p) {
    const porDia = new Map(sel.ds.map(d => [d.dt, d]));
    const cel = dt => { const e = sitDiaK(x.k, p.c, dt).v || ''; const pt = p.mat && x.med && x.med[dt] ? x.med[dt].get(p.mat) : null; const df = porDia.get(dt);
      return `<div class="cf-mc${df ? (df.val ? ' val' : ' dif') : ''}"><b>${+dt.slice(8)} <small>${diaSemCurto(dt)}</small></b><span>${esc(e || '·')}</span><span>${esc(pt ? pt.cod || '·' : '—')}</span><i>${df ? (df.val ? (df.lado === 'ponto' ? 'ponto' : 'escala') : '?') : ''}</i></div>`; };
    const abertas = sel.ds.filter(d => !d.val).sort((a, b) => a.dt.localeCompare(b.dt));
    const dd = d => `data-k="${esc(sel.k)}" data-id="${esc(sel.id)}" data-mat="${esc(sel.mat || '')}" data-dt="${d.dt}" data-tipo="${esc(d.tipo || '')}" data-nome="${esc(sel.nome)}"`;
    const decidir = abertas.length ? (val ? `<p class="small m0">${abertas.length === 1 ? 'Falta decidir 1 dia' : `Faltam decidir ${abertas.length} dias`}:</p><div class="cf-dec">${abertas.map(d => `<div class="row-gap"><b class="cf-dd">${dBR(d.dt)}</b><button type="button" class="btn sm cf-ve" data-act="mmVal" data-lado="escala" ${dd(d)}>◀ Vale a escala (${esc(d.escala || '—')})</button><button type="button" class="btn sm cf-vp" data-act="mmVal" data-lado="ponto" ${dd(d)}>Vale o ponto (${esc(d.ponto || '—')}) ▶</button></div>`).join('')}</div>`
      : `<p class="small m0">${etiqueta(`${abertas.length} a decidir`, 'atencao')} Quem decide é o RH (Folha de ponto).</p>`) : `<p class="small m0">${etiqueta('Todos os dias decididos', 'ok')}</p>`;
    const i = lista.indexOf(sel); const prox = lista.slice(i + 1).find(g => g.ab) || lista.find((g, j) => j !== i && g.ab);
    const dias = x.dias; const pe = dias.filter(dt => presenteCod(sitDiaK(x.k, p.c, dt).v)).length;
    const pp = dias.filter(dt => { const t = p.mat && x.med && x.med[dt] ? x.med[dt].get(p.mat) : null; return t && ['P', 'ATR', 'SA', 'HE'].includes(t.cod); }).length;
    const ft = dias.filter(dt => { const t = p.mat && x.med && x.med[dt] ? x.med[dt].get(p.mat) : null; return t && t.cod === 'FT'; }).length;
    dir = `<div class="card cf-pdet"><div class="body"><div class="row-gap"><b class="cf-pnome">${esc(sel.nome)}</b><span class="muted small">${[sel.mat ? 'Mat. ' + sel.mat : '', sel.area, dois ? NOME_CJ[sel.k] : ''].filter(Boolean).map(esc).join(' · ')}</span><span class="sp"></span>${sel.ab ? etiqueta(`${sel.ds.length} ${sel.ds.length === 1 ? 'dia não bate' : 'dias não batem'}`, 'atencao') : ''}</div>
      <div class="cf-mesp grande"><div class="cf-mc cab"><b>Dia</b><span>Escala</span><span>Ponto</span><i>Valeu</i></div>${dias.map(cel).join('')}</div>
      ${decidir}<p class="muted small m0">No mês: escala ${pe} ${pe === 1 ? 'presença' : 'presenças'} · ponto ${pp} ${pp === 1 ? 'presença' : 'presenças'}${ft ? `, ${ft} ${ft === 1 ? 'falta' : 'faltas'}` : ''}.</p>
      <div class="row-gap cf-nav"><span class="sp"></span>${prox ? `<button type="button" class="btn sm pri" data-act="mmPes" data-v="${esc(prox.k + '|' + prox.id)}">Próxima pessoa ›</button>` : ''}</div></div></div>`;
  }
  return `<div class="cf-pessoas">${esq}${dir}</div>`;
}
// Em lote: as diferenças iguais (o mesmo par escala → ponto) juntas, do mês inteiro ou de um dia, decididas com um toque.
// Quem decide é quem valida a Folha de ponto; a gravação é a mesma de "Vale a escala / Vale o ponto" (uma por pessoa e dia).
function emLote(difs, val, dois) {
  const m = M(); if (m.loteDia && !difs.some(d => d.dt === m.loteDia && !d.val)) m.loteDia = '';
  const base = m.loteDia ? difs.filter(d => d.dt === m.loteDia) : difs;
  const gs = gruposDif(base);
  const filtro = `<div class="seg" role="tablist" aria-label="Período"><button type="button" role="tab" data-act="mmLoteDia" data-v="" aria-selected="${!m.loteDia}">Mês inteiro</button>${m.loteDia ? `<button type="button" role="tab" aria-selected="true">Só ${esc(diaLongo(m.loteDia))}</button>` : ''}</div>`;
  const ajuda = `<div class="card"><div class="body"><div class="row-gap"><p class="small m0">As diferenças iguais ficam juntas. Abra "Ver quem" para conferir antes de decidir.${val ? ' Dá para desfazer uma a uma na RH › Folha de ponto.' : ' Quem decide é o RH (Folha de ponto).'}</p><span class="sp"></span>${filtro}</div></div></div>`;
  if (!gs.length) return ajuda + vazio('Nenhuma diferença a decidir', 'A escala e o ponto batem, ou tudo já foi decidido.');
  const cartao = g => {
    const n = g.itens.length;
    const quem = g.itens.map(d => `<li>${esc(d.nome)} <span class="muted">· ${dBR(d.dt)}${dois ? ` · ${NOME_CJ[d.k]}` : ''}${d.area ? ` · ${esc(d.area)}` : ''}</span></li>`).join('');
    const bts = val ? `<div class="row-gap"><button type="button" class="btn sm cf-ve" data-act="mmLote" data-g="${esc(g.ch)}" data-lado="escala">◀ Vale a escala (${n})</button><button type="button" class="btn sm cf-vp" data-act="mmLote" data-g="${esc(g.ch)}" data-lado="ponto">Vale o ponto (${n}) ▶</button></div>` : '';
    return `<div class="card cf-lote"><div class="body"><div class="row-gap"><span>Escala ${cod(g.escala)} <small class="muted">${esc(g.escala ? nomeCod(g.escala) : 'vazio')}</small></span><span aria-hidden="true">→</span><span>Ponto ${cod(g.ponto)} <small class="muted">${esc(g.ponto ? nomeCod(g.ponto) : 'sem registro')}</small></span><span class="sp"></span>${etiqueta(`${n} ${n === 1 ? 'dia' : 'dias'}`, 'atencao')}<span class="muted small">${g.pessoas} ${g.pessoas === 1 ? 'pessoa' : 'pessoas'}</span></div>
      ${recolhido('Ver quem', `<ul class="small cf-lote-l">${quem}</ul>`)}${bts}</div></div>`;
  };
  return ajuda + gs.map(cartao).join('');
}
const semAcento = s0 => String(s0 || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().trim();
function vConf() {
  const ym = U().mes; const c = conferencia(ym);
  if (!c) return carregando();
  const { alertas, just, f, xs } = c; const m = M(); const v = vista(); const ed = editaMedicao() && f.st !== 'fechado';
  const xv = xs.filter(x => conjsDaVista(v).includes(x.k)); const dois = xv.length > 1;
  const dias = xv.length ? xv[0].dias : [];
  const difs = xv.flatMap(x => x.difsPonto.map(d => ({ ...d, k: x.k })));
  const cores = corDosDias({ dias, areasDias: xv.flatMap(x => x.areasDias), difsPonto: difs, temPonto: dt => xv.some(x => x.med && x.med[dt] && x.med[dt].size) });
  if (m.chave !== ym + v) { m.chave = ym + v; m.dia = ''; m.todos = false; }
  const dc = diasDaVista(f.dias, xv.map(x => x.k)); const dconf = diasConferidos(cores, dc);
  const dt = (m.dia = diaInicial(cores, m.dia));
  const val = podeValidar() && f.st !== 'fechado';
  if (val) { const AD = modulo('AD'); if (AD && dt) xv.forEach(x => AD.folhaPronta(x.k, dt)); // já pede a folha do dia (e, em lote, a do mês)
    if (AD && m.modo === 'lote') new Set(difs.filter(d => !d.val).map(d => d.k + '|' + d.dt)).forEach(ch => AD.folhaPronta(ch.split('|')[0], ch.split('|')[1])); }
  // Fileira dos dias (os que ainda não chegaram ficam apagados)
  const corDe = new Map(cores.map(x => [x.dt, x])); const fim = fimMes(ym); const todosDias = [];
  for (let d = ym + '-01'; d <= fim; d = new Date(Date.parse(d + 'T12:00:00Z') + 864e5).toISOString().slice(0, 10)) todosDias.push(d);
  const SUB = { ok: 'ok', sem: '—' };
  const chip = d => { const x = corDe.get(d); if (!x) return `<span class="cf-d fut" aria-hidden="true">${ws(d)}${+d.slice(8)}</span>`;
    const ok = x.st === 'ok' && !!dc[d];
    return `<button type="button" class="cf-d ${x.st}${ok ? ' conf' : ''}" data-act="mmDia" data-v="${d}" aria-pressed="${d === dt}" aria-label="${diaSemCurto(d)} ${esc(dBR(d))}: ${x.st === 'rh' ? 'RH não validou' : x.st === 'dif' ? `${x.n} diferenças` : x.st === 'sem' ? 'sem ponto' : ok ? 'bate, conferido' : 'bate, falta conferir'}">${ws(d)}${+d.slice(8)}<small>${x.st === 'rh' ? 'RH' : x.st === 'dif' ? x.n : ok ? '✓' : SUB[x.st]}</small></button>`; };
  const legenda = `<span class="muted small">Verde bate (✓ dia conferido) · amarelo tem diferença com o ponto · vermelho o RH não validou · traço sem ponto</span>`;
  // Um número só para o que falta (o mesmo do Painel) e o atalho para a próxima pendência
  const pv = pendencias({ areasDias: xv.flatMap(x => x.areasDias.map(y => ({ ...y, k: x.k }))), difsPonto: difs, alertas: alertas.filter(a => v === 'coq' || a.id.split('|')[1] === v), just });
  const valEf = podeValidarEf() && f.st !== 'fechado';
  const temPt = d0 => xv.some(x => x.med && x.med[d0] && x.med[d0].size);
  const pendDia = c0 => c0 && (c0.st === 'rh' || c0.st === 'dif');
  m.prox = (m.modo === 'dia' || !m.modo ? proximoPendente(cores, dt) : '') || (cores.find(pendDia) || {}).dt || (pv.outros ? 'outros' : '');
  // Sem pendência: o próximo dia que já bate e falta conferir (quem confere)
  const aConf = ed ? dconf.aConferir.filter(d0 => d0 !== dt) : []; const proxConf = !m.prox && aConf.length ? aConf.find(d0 => d0 > dt) || aConf[0] : '';
  // Dias prontos: a escala bate com o ponto e só falta o RH validar as áreas que o líder já enviou
  const prontos = valEf ? diasProntos(cores, temPt).filter(d0 => xv.some(x => x.areasDias.some(a => a.dt === d0 && a.st === 'enviado'))) : [];
  const resumo = pv.total ? `${etiqueta(`${pv.total} ${pv.total === 1 ? 'pendência' : 'pendências'}`, pv.rh ? 'critico' : 'atencao')}<span class="muted small">${esc(textoPendencias(pv))}</span>` : cores.length ? etiqueta('Tudo batido até ontem', 'ok') : '';
  const modoBt = (k0, t0) => `<button type="button" role="tab" data-act="mmModo" data-v="${k0}" aria-selected="${(m.modo || 'dia') === k0}">${t0}</button>`;
  const prontosH = prontos.length ? `<div class="cf-prontos row-gap"><p class="small m0">${etiqueta(`${prontos.length} ${prontos.length === 1 ? 'dia pronto' : 'dias prontos'}`, 'ok')} A escala bate com o ponto e só falta o RH validar: ${prontos.map(dBR).join(', ')}.</p><button type="button" class="btn sm pri" data-act="mmValDias" data-v="${prontos.join(',')}">Validar ${prontos.length === 1 ? 'o dia' : `os ${prontos.length} dias`}</button></div>` : '';
  const topo = `<div class="card cf-mes"><div class="body"><div class="row-gap cf-mes-tit"><b>${esc(nomeMes(ym))}</b>${resumo}<span class="sp"></span>${dconf.total ? etiqueta(`${dconf.conf}/${dconf.total} dias conferidos`, dconf.conf === dconf.total ? 'ok' : 'info') : ''}${m.prox ? '<button type="button" class="btn sm pri" data-act="mmProx">Próxima pendência ›</button>' : proxConf ? `<button type="button" class="btn sm pri" data-act="mmDia" data-v="${proxConf}">Próximo dia a conferir ›</button>` : ''}<div class="seg" role="tablist" aria-label="Ver">${modoBt('dia', 'Por dia')}${modoBt('pessoa', 'Por pessoa')}${modoBt('lote', 'Em lote')}</div></div>
    ${prontosH}${m.modo === 'pessoa' || m.modo === 'lote' ? '' : `<div class="cf-dias">${todosDias.map(chip).join('')}</div>${legenda}`}</div></div>`;
  // O dia escolhido
  let dia = '';
  if (dt) {
    const cd = corDe.get(dt) || {}; const areasSem = xv.flatMap(x => x.areasDias.filter(a => a.dt === dt && a.st !== 'validado' && a.st !== 'antigo').map(a => (dois ? `${NOME_CJ[x.k]} · ` : '') + a.area));
    const doDia = difs.filter(d => d.dt === dt);
    // Corrigir o dia já validado (RH e administrador): mostra todos, com "Trocar o código" em cada pessoa
    const validado = cd.st !== 'rh' && cd.st !== 'sem'; const corrDia = valEf && validado && m.corr === dt;
    if (m.corr && m.corr !== dt) { m.corr = ''; m.corrMot = ''; }
    if (corrDia) m.todos = true;
    const todos = m.todos ? xv.flatMap(x => x.ps.map(p => { const e = sitDiaK(x.k, p.c, dt).v || ''; const pt = p.mat && x.med && x.med[dt] ? x.med[dt].get(p.mat) : null; return e || pt ? { k: x.k, id: p.id, mat: p.mat, nome: p.nome, area: p.c.area || '—', escala: e, ponto: pt ? pt.cod : '' } : null; }).filter(Boolean)) : [];
    const ls = linhasDoDia(doDia, todos, { mostrarTodos: m.todos });
    const nTodos = m.todos ? ls.length : null;
    const st = cd.st === 'rh' ? etiqueta(`RH não validou ${areasSem.length} ${areasSem.length === 1 ? 'área' : 'áreas'}`, 'critico') : cd.st === 'sem' ? etiqueta('Ponto do dia ainda não importado', 'info') : etiqueta('RH validou o dia', 'ok');
    const envDia = xv.reduce((s0, x) => s0 + x.areasDias.filter(a => a.dt === dt && a.st === 'enviado').length, 0);
    const pronto = cd.st === 'rh' && !cd.dif && temPt(dt);
    const avisoRh = cd.st === 'rh' ? `<div class="cf-rh"><p class="small m0">Sem validação: ${esc(areasSem.join(' · '))}. ${pronto ? '<b>A escala bate com o ponto: pronto para validar.</b>' : 'Enquanto o RH não validar, o dia não fecha.'}${areasSem.length > envDia ? ` ${areasSem.length - envDia === 1 ? '1 área o líder ainda não enviou' : `${areasSem.length - envDia} áreas o líder ainda não enviou`}.` : ''}</p>${valEf && envDia ? `<button type="button" class="btn sm${pronto ? ' pri' : ''}" data-act="mmValDias" data-v="${dt}">Validar o dia inteiro (${envDia} ${envDia === 1 ? 'área' : 'áreas'})</button>` : ''}${veAba('afreq') ? '<button type="button" class="btn sm" data-act="mmIr" data-v="afreq">Abrir a Frequência</button>' : ''}</div>` : '';
    const corrH0 = corrDia ? `<div class="cf-corr"><p class="small m0"><b>Corrigindo o dia</b> (motivo: ${esc(m.corrMot || '')}). Toque em "Trocar o código" na pessoa: abre a mesma janela da Frequência. O dia continua validado e cada troca fica no Registro de alterações.</p><button type="button" class="btn sm pri" data-act="mmCorrFim">Terminar a correção</button></div>`
      : valEf && validado ? `<div class="row-gap"><span class="sp"></span><button type="button" class="btn sm ghost" data-act="mmCorrDia" data-v="${dt}">Corrigir o dia</button></div>` : '';
    const seg = `<div class="seg" role="tablist" aria-label="Mostrar"><button type="button" role="tab" data-act="mmTodos" data-v="0" aria-selected="${!m.todos}">Só diferenças (${doDia.filter(d => !d.val).length})</button><button type="button" role="tab" data-act="mmTodos" data-v="1" aria-selected="${!!m.todos}">Todos${nTodos != null ? ` (${nTodos})` : ''}</button></div>`;
    const linha = l => {
      const liderMudou = l.lider != null && l.lider !== l.escala;
      const subE = [dois ? NOME_CJ[l.k] : '', l.area, liderMudou ? `líder: ${l.lider || 'vazio'} → RH: ${l.escala || 'vazio'}` : nomeCod(l.escala)].filter(Boolean).join(' · ');
      const b = batidas(dt, l.mat);
      const dd = `data-k="${esc(l.k)}" data-id="${esc(l.id || '')}" data-mat="${esc(l.mat || '')}" data-dt="${dt}" data-tipo="${esc(l.tipo || '')}" data-nome="${esc(l.nome)}"`;
      const mudouH = l.mudou ? `<small class="cf-mudou">O ponto mudou depois da decisão (era ${esc(l.mudou)}): decida de novo.</small>` : '';
      const corrH = val && l.id && l.est === 'val' ? `<button type="button" class="btn sm ghost" data-act="mmCorr" data-lado="${esc(l.lado || '')}" data-ponto="${esc(l.ponto || '')}" ${dd}>Corrigir</button>` : '';
      const trocaH = corrDia && l.id ? `<button type="button" class="btn sm" data-act="mmTrocar" ${dd}>Trocar o código</button>` : '';
      const meio = (l.est === 'dif'
        ? (val && l.id ? `<button type="button" class="btn sm cf-ve" data-act="mmVal" data-lado="escala" ${dd}>◀ Vale a escala</button><button type="button" class="btn sm cf-vp" data-act="mmVal" data-lado="ponto" ${dd}>Vale o ponto ▶</button>` : etiqueta('A decidir', 'atencao')) + mudouH
        : l.est === 'val' ? `${etiqueta('✓ ' + (l.lado === 'ponto' ? 'Vale o ponto' : l.lado === 'escala' ? 'Vale a escala' : 'Validado'), 'ok')}<small class="muted">${esc(l.val.split(' · ').slice(1).join(' · '))}</small>${corrH}` : '<span class="muted" aria-label="bate">=</span>') + trocaH;
      return `<div class="cf-lin ${l.est}"><div class="cf-esc"><div class="cf-l1"><button type="button" class="cf-nome" data-act="mmPessoa" data-k="${esc(l.k)}" data-id="${esc(l.id || '')}">${esc(l.nome)}</button>${cod(l.escala)}</div><small class="muted">${esc(subE)}</small></div>
        <div class="cf-meio">${meio}</div><div class="cf-pto"><div class="cf-l1">${cod(l.ponto)}${b ? `<small class="muted">${esc(b)}</small>` : ''}</div><small class="muted">${esc(l.ponto ? nomeCod(l.ponto) : 'sem registro no ponto')}</small></div></div>`;
    };
    const grade = ls.length ? `<div class="cf-grade"><div class="cf-cab"><div class="cf-esc">Escala <small>(líder → Frequência)</small></div><div class="cf-meio">O que vale?</div><div class="cf-pto">Ponto Senior</div></div>${ls.map(linha).join('')}</div>`
      : vazio(cd.st === 'sem' ? 'Sem ponto deste dia' : 'Nenhuma diferença neste dia', cd.st === 'sem' ? 'Quando o RH importar o ponto, a comparação aparece aqui.' : 'A escala e o ponto batem.');
    // Desde 18/12/2026 a diferença com o ponto não se justifica: precisa de decisão (vale o ponto ou vale a escala).
    // Justificativa antiga do dia continua aparecendo, só para registro.
    const aPt = alertas.find(a => a.id.startsWith('ponto|') && a.id.endsWith('|' + dt) && (v === 'coq' || a.id.split('|')[1] === v));
    const jp = aPt && just[aPt.id];
    const justH = jp ? `<p class="small m0 muted">Justificativa antiga de ${esc(jp.nome || '')}: ${esc(jp.txt)}. A diferença ainda precisa de decisão.</p>` : '';
    const ant = cores.filter(x => x.dt < dt).pop(); const prox = proximoPendente(cores, dt);
    const abDia = doDia.filter(d => !d.val).length;
    // Conferir o dia: só o dia que bate (verde). Marcado e com pendência nova: pede conferir de novo.
    const mc = dc[dt]; const quemConf = mc ? `por ${esc(mc.nome || '')}${mc.em ? ` em ${esc(dataHora(mc.em))}` : ''}` : '';
    const confH = cd.st === 'ok' ? (mc ? `<div class="row-gap cf-conf">${etiqueta('✓ Dia conferido', 'ok')}<span class="muted small">${quemConf}</span>${ed ? '<button type="button" class="btn sm ghost" data-act="mmDiaConf" data-v="' + dt + '" data-off="1">Desfazer</button>' : ''}</div>`
      : ed ? `<div class="row-gap cf-conf"><span class="small">A escala bate com o ponto e o RH validou.</span><button type="button" class="btn sm pri" data-act="mmDiaConf" data-v="${dt}">✓ Marcar o dia como conferido</button></div>` : '')
      : mc && (cd.st === 'rh' || cd.st === 'dif') ? `<p class="small m0">${etiqueta('Conferir de novo', 'atencao')} Este dia foi conferido ${quemConf}, mas voltou a ter pendência.</p>` : '';
    const nav = `<div class="row-gap cf-nav">${ls.some(l => l.est !== 'ok') ? '<span class="muted small">Toque no nome para ver o mês da pessoa.</span>' : ''}<span class="sp"></span>${abDia > 1 ? `<button type="button" class="btn sm" data-act="mmLoteDia" data-v="${dt}">Decidir as ${abDia} em lote</button>` : ''}${ant ? `<button type="button" class="btn sm" data-act="mmDia" data-v="${ant.dt}">‹ Dia anterior</button>` : ''}${prox ? `<button type="button" class="btn sm pri" data-act="mmDia" data-v="${prox}">Próximo dia com pendência ›</button>` : ''}</div>`;
    dia = `<div class="card cf-dia"><div class="body"><div class="row-gap cf-dia-tit"><h2 class="m0">${esc(diaLongo(dt))}${v !== 'coq' ? ` · ${esc(NOME_CJ[v])}` : ''}</h2>${st}<span class="sp"></span>${seg}</div>${avisoRh}${corrH0}${grade}${justH}${confH}${nav}</div></div>`;
  }
  // Outros avisos do mês (cadastro, equipamentos, contrato, Escala do mês...), recolhidos
  const doConj = a => v === 'coq' || a.id.split('|')[1] === v;
  const outros = alertas.filter(a => !alertaDaGrade(a) && doConj(a));
  const pend = a => a.nivel === 'critico' || (a.nivel === 'atencao' && !(just[a.id] && just[a.id].txt));
    const resumoO = [['critico', 'Corrigir'], ['atencao', 'Justificar'], ['info', 'Para saber']].map(([n, t]) => { const q = outros.filter(a => a.nivel === n && (n === 'info' || pend(a))).length; return q ? etiqueta(`${t} ${q}`, NIVEL[n].tom) : ''; }).join('');
  const outrosH = outros.length ? `<div class="card cf-outros"><div class="body"><div class="row-gap"><b>Outros avisos do mês</b>${resumoO || etiqueta('Todos justificados', 'ok')}<span class="sp"></span><button type="button" class="btn sm" data-act="mmOutros" aria-expanded="${!!m.outros}">${m.outros ? 'Fechar ▴' : `Abrir (${outros.length}) ▾`}</button></div>${m.outros ? `<div class="cf-outros-l">${outros.map(a => cartaoAlerta(a, just, ed)).join('')}</div>` : ''}</div></div>` : '';
  if (m.modo === 'pessoa' && cores.length) return topo + porPessoa(xv, difs, dois, val) + outrosH;
  if (m.modo === 'lote' && cores.length) return topo + emLote(difs, val, dois) + outrosH;
  if (!cores.length) return topo + vazio('O mês ainda não começou', 'A conferência aparece a partir do 2º dia do mês.') + outrosH;
  return topo + dia + outrosH;
}
/* ---------- Efetivo real ---------- */
// Dentro da grade (recolhido "Efetivo real"): quadro de fichas × contratado de um conjunto.
function efetivoConj(x) {
  const ym = x.ym; const ini = ym + '-01';
  return `<p class="muted small"><b>Quadro</b> = pessoas com ficha ativa na lista do conjunto, na função do contrato pelo cargo; <b>presença média</b> = presentes por dia útil (ADM) ou por dia (turno), pela Frequência. O turno é contratado em postos; cada posto precisa de mais de uma pessoa no revezamento.</p>`
    + [x].map(x => {
      const meio = x.dias[Math.floor(x.dias.length / 2)] || ini;
      const pessoas = x.ps.filter(p => { const dm = desligadoDe(p.c); return !dm || dm >= ini; }).map(p => { const r = escala().regimes[regimeDe(p.c, meio)]; return { nome: p.nome, cargo: p.cargo, turno: !!r && r.tipo === 'ciclo' }; });
      const ef = efetivoReal({ k: x.k, ym, cfgConj: x.cf, pessoas, grade: x.pes, diasUteis: x.dias.filter(d => { const w = new Date(d + 'T12:00:00').getDay(); return w !== 0 && w !== 6 && !escala().feriados.has(d); }).length || 1, dias: x.dias.length || 1 });
      const cls = v => (v < 0 ? ' class="mdg-neg"' : '');
      const linhas = ef.linhas.map(l => [`<b>${esc(l.nome)}</b>`, nd(l.adm), String(l.quadroA), `<span${cls(l.difA)}>${l.difA > 0 ? '+' : ''}${nd(l.difA)}</span>`, nd(l.mediaA), nd(l.turno), String(l.quadroT), nd(l.mediaT)]);
      linhas.push(['<b>TOTAL</b>', `<b>${nd(ef.tot.adm)}</b>`, `<b>${ef.tot.quadroA}</b>`, `<b>${ef.tot.quadroA - ef.tot.adm > 0 ? '+' : ''}${nd(ef.tot.quadroA - ef.tot.adm)}</b>`, '', `<b>${nd(ef.tot.turno)}</b>`, `<b>${ef.tot.quadroT}</b>`, '']);
      const tab = tabela([{ t: 'Função' }, { t: 'Contratado ADM', n: true }, { t: 'Quadro ADM', n: true }, { t: 'Diferença', n: true }, { t: 'Presença média ADM', n: true }, { t: 'Contratado turno (postos)', n: true }, { t: 'Quadro turno', n: true }, { t: 'Presença média turno', n: true }], linhas, { rotulo: `Efetivo real · ${NOME_CJ[x.k]}` });
      const nomes = ef.linhas.filter(l => l.qA.length || l.qT.length).map(l => `<p class="small"><b>${esc(l.nome)}</b>: ${l.qA.length ? `ADM ${l.qA.map(esc).join(', ')}` : ''}${l.qA.length && l.qT.length ? ' · ' : ''}${l.qT.length ? `turno ${l.qT.map(esc).join(', ')}` : ''}</p>`).join('');
      const fora = ef.fora.length ? `<p class="muted small">Fora da medição: ${ef.fora.map(f => `${esc(f.cargo)} (${f.nomes.length})`).join(' · ')}.</p>` : '';
      return `${tab}${fora}<details class="p-recolhe"><summary>Quem está em cada função</summary><div>${nomes || '<p class="muted small">Ninguém.</p>'}</div></details>`;
    }).join('');
}

/* ---------- Equipamentos e glosa ---------- */
// Dentro da grade (recolhido "Equipamentos e glosa"): o mês de cada tipo e o que cada causa de parada faz.
function equipConj(x0) {
  const ym = x0.ym; const xs = [x0];
  const cfgG = (MC().cfg() || {}).glosa || {}; const glosa = criarGlosa(cfgG); const f = fechDoMes(ym) || {};
  const ed = editaMedicao() && f.st !== 'fechado';
  const causas = new Map();
  const blocos = xs.map(x => {
    const tit = '';
    if (x.equ.grupos) {
      for (const g of x.equ.grupos) for (const [c, v] of Object.entries(g.causas)) { const o = causas.get(c) || { h: 0, resp: v.resp, fixo: v.fixo, desc: v.desc }; o.h += v.h; causas.set(c, o); }
      if (!x.equ.grupos.length) return `<section class="mdc-conj">${tit}${vazio('Nenhum operador de equipamento no contrato', 'O previsto de equipamentos vem do contratado dos operadores em Medição do contrato › Configurar contrato.')}</section>`;
      const ls = x.equ.grupos.map(g => [`<b>${esc(g.nome)}</b>`, String(g.qtd), nd(g.tot.prev), nd(g.tot.gl), nd(g.tot.ab), `<b>${nd(g.tot.real)}</b>`, pctTxt(g.tot.real, g.tot.prev), g.semLanc.length ? `${g.semLanc.length}` : '—']);
      const t = x.equ.tot;
      ls.push(['<b>TOTAL</b>', `<b>${x.equ.lista.length}</b>`, `<b>${nd(t.sPrev)}</b>`, `<b>${nd(x.equ.grupos.reduce((s, g) => s + g.tot.gl, 0))}</b>`, `<b>${nd(x.equ.grupos.reduce((s, g) => s + g.tot.ab, 0))}</b>`, `<b>${nd(t.sReal)}</b>`, `<b>${pctTxt(t.sReal, t.sPrev)}</b>`, '']);
      const st = x.equ.semTipo && x.equ.semTipo.length ? `<p class="muted small">Lançados com tipo que não entra na medição: ${x.equ.semTipo.map(esc).join(', ')} (confira o tipo no cadastro da frota).</p>` : '';
      return `<section class="mdc-conj">${tit}<div class="card"><div class="body">${tabela([{ t: 'Equipamento' }, { t: 'No contrato', n: true }, { t: 'Previsto (h)', n: true }, { t: 'Glosa (h)', n: true }, { t: 'Abonado (h)', n: true }, { t: 'Faturado (h)', n: true }, { t: '%', n: true }, { t: 'Dias com vaga sem lançamento', n: true }], ls, { rotulo: `Equipamentos · ${NOME_CJ[x.k]}` })}${st}</div></div></section>`;
    }
    const ls = x.equ.lista.map(e => {
      for (const [c, v] of Object.entries(e.causas)) { const o = causas.get(c) || { h: 0, resp: v.resp }; o.h += v.h; causas.set(c, o); }
      return [`<b>${esc(`${e.tipo} ${e.id}`.trim())}</b>`, nd(e.tot.prev), nd(e.tot.op), nd(e.tot.gl), nd(e.tot.ab), `<b>${nd(e.tot.real)}</b>`, pctTxt(e.tot.real, e.tot.prev)];
    });
    if (!ls.length) return `<section class="mdc-conj">${tit}${vazio('Nenhum equipamento do contrato')}</section>`;
    const t = x.equ.tot;
    ls.push(['<b>TOTAL</b>', `<b>${nd(t.sPrev)}</b>`, `<b>${nd(x.equ.lista.reduce((s, e) => s + e.tot.op, 0))}</b>`, `<b>${nd(x.equ.lista.reduce((s, e) => s + e.tot.gl, 0))}</b>`, `<b>${nd(x.equ.lista.reduce((s, e) => s + e.tot.ab, 0))}</b>`, `<b>${nd(t.sReal)}</b>`, `<b>${pctTxt(t.sReal, t.sPrev)}</b>`]);
    return `<section class="mdc-conj">${tit}<p class="muted small">Mês fechado no modelo antigo (equipamentos marcados um a um).</p><div class="card"><div class="body">${tabela([{ t: 'Equipamento' }, { t: 'Previsto (h)', n: true }, { t: 'Operado (h)', n: true }, { t: 'Glosa (h)', n: true }, { t: 'Abonado (h)', n: true }, { t: 'Faturado (h)', n: true }, { t: '%', n: true }], ls, { rotulo: `Equipamentos · ${NOME_CJ[x.k]}` })}</div></div></section>`;
  }).join('');
  const lc = [...causas.entries()].sort((a, b) => b[1].h - a[1].h).map(([c, v]) => {
    if (v.fixo) return [`<b>${esc(c)}</b>`, esc(String(v.resp || '—').toLowerCase()), nd(v.h), etiqueta(v.desc ? 'Desconta' : 'Não desconta', v.desc ? 'critico' : 'ok') + ' <span class="muted small">(regra fixa)</span>'];
    const desc = glosa(c === 'SEM CAUSA' ? '' : c, v.resp); const escolhido = c in cfgG;
    const bt = ed && c !== 'SEM CAUSA' ? `<button type="button" class="btn sm${desc ? ' pri' : ''}" data-act="mmGlosa" data-c="${esc(c)}" data-v="${desc ? 0 : 1}" aria-pressed="${desc}">${desc ? 'Desconta' : 'Não desconta'}</button>` : etiqueta(desc ? 'Desconta' : 'Não desconta', desc ? 'critico' : 'ok');
    return [`<b>${esc(c)}</b>`, esc(String(v.resp || '—').toLowerCase()), nd(v.h), bt + (escolhido ? '' : ' <span class="muted small">(padrão)</span>')];
  });
  const tabC = lc.length ? tabela([{ t: 'Causa da parada' }, { t: 'Responsável' }, { t: 'Horas no mês', n: true }, { t: 'Na medição' }], lc, { rotulo: 'Causas das paradas' }) : '<p class="muted small">Nenhuma parada de equipamento do contrato no mês.</p>';
  return `<p class="muted small"><b>Previsto</b> = operadores ADM de equipamento no contrato × 9 h no dia útil; <b>faturado</b> = horas lançadas em Operação › Equipamentos menos as paradas que descontam (glosa), até o previsto. "Em manutenção" sem parada lançada = dia todo de glosa; "Fora de operação" sem parada = abonado. Padrão das causas: desconta quebra (equipamento), operador e parada sem causa; não desconta parada de processo, do cliente ou de outro responsável. ${ed ? 'Toque no botão da causa para mudar.' : ''}</p>`
    + blocos + `<h4 class="mdg-sub">O que cada causa faz na medição</h4><p class="muted small">Vale para todos os meses abertos (Pátio e Bateria). Mês fechado não muda.</p>${tabC}`;
}

// O que a grade do contrato mostra a mais de cada conjunto (medicao.js passa para criarMedContrato).
export const extrasGrade = x => ({ ef: efetivoConj(x), eq: temEq() ? equipConj(x) : '' });

export const TELAS = { mpainel: vPainel, mconf: vConf };

/* ---------- ações ---------- */
acoes.mmDia = (t, d) => { M().dia = d.v; render(); const el = document.querySelector('.cf-dia'); if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: 'start' }); };
acoes.mmTodos = (t, d) => { M().todos = d.v === '1'; render(); };
acoes.mmModo = (t, d) => { M().modo = ['pessoa', 'lote'].includes(d.v) ? d.v : 'dia'; if (d.v !== 'lote') M().loteDia = ''; render(); };
// Em lote: só um dia (o botão "Decidir as N em lote" do dia) ou o mês inteiro (v vazio)
acoes.mmLoteDia = (t, d) => { const m = M(); m.modo = 'lote'; m.loteDia = d.v || ''; render(); scrollTo(0, 0); };
// Próxima pendência: o próximo dia com o RH ou diferença a decidir; sem nenhum, abre os outros avisos do mês
acoes.mmProx = () => {
  const m = M(); const alvo = m.prox; if (!alvo) return;
  if (alvo === 'outros') { m.outros = true; render(); const el = document.querySelector('.cf-outros'); if (el) el.scrollIntoView({ block: 'start' }); return; }
  m.modo = 'dia'; m.dia = alvo; render(); const el = document.querySelector('.cf-dia'); if (el) el.scrollIntoView({ block: 'start' });
};
acoes.mmPes = (t, d) => { M().pes = d.v; render(); const el = document.querySelector('.cf-pdet'); if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: 'start' }); };
// Busca da lista "Por pessoa" (redesenha sem perder o cursor)
document.addEventListener('input', e => {
  if (!e.target || e.target.id !== 'mmPesQ') return; M().pq = e.target.value; const pos = e.target.selectionStart; render();
  const el = document.getElementById('mmPesQ'); if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch { /* campo sem cursor */ } }
});
acoes.mmOutros = () => { M().outros = !M().outros; render(); };
// Conferir o dia (ou desfazer): grava em medFech.dias e já vai para o próximo dia que falta conferir.
acoes.mmDiaConf = async (t, d) => {
  const ym = U().mes; const f = fechDoMes(ym) || {}; if (!editaMedicao() || f.st === 'fechado' || !d.v) return;
  const tirar = d.off === '1';
  try {
    const marca = tirar ? null : { por: ME.uid, nome: ME.nome || ME.login || '', em: new Date().toISOString() };
    for (const k of conjsDaVista(vista())) await DB.medFechItem(ym, 'dias', k + '|' + d.v, marca); // Coqueria marca os dois conjuntos
    DB.log(`Medição ${nomeMes(ym)}: dia ${dBR(d.v)} ${tirar ? 'voltou para conferir' : 'conferido'}`, 'medicao');
    toast(tirar ? `${dBR(d.v)} voltou para conferir` : `${dBR(d.v)} conferido`);
    const c = conferencia(ym);
    if (!tirar && c) { const cores = coresDaVista(c.xs.filter(x => conjsDaVista(vista()).includes(x.k))); const falta = diasConferidos(cores, diasDaVista((fechDoMes(ym) || {}).dias, conjsDaVista(vista()))).aConferir; const prox = falta.find(x => x > d.v) || falta[0]; if (prox) M().dia = prox; }
    render();
  } catch (e) { toast(e.message || 'Não foi possível salvar'); }
};
// Em lote: "vale a escala" (um motivo para todas) ou "vale o ponto" para o grupo inteiro. Cada pessoa e dia grava a
// mesma validação da Folha de ponto; a que não dá para fazer direto (atestado, batida com problema) fica para abrir uma a uma.
acoes.mmLote = (t, d) => {
  const m = M(); if (!podeValidar() || m.ocupado) return;
  const AD = modulo('AD'); if (!AD) { toast('Carregando a Frequência. Tente de novo em instantes.'); return; }
  const c = conferencia(U().mes); if (!c || c.f.st === 'fechado') return;
  const difs = c.xs.filter(x => conjsDaVista(vista()).includes(x.k)).flatMap(x => x.difsPonto.map(y => ({ ...y, k: x.k })));
  const g = gruposDif(m.loteDia ? difs.filter(y => y.dt === m.loteDia) : difs).find(y => y.ch === d.g); if (!g) return;
  const itens = g.itens.filter(y => y.id);
  if (itens.some(y => !AD.folhaPronta(y.k, y.dt))) { toast('A folha da Frequência destes dias ainda está carregando (ou ainda não foi aberta no RH). Tente de novo em instantes.'); return; }
  const rodar = async (mot = '') => {
    m.ocupado = true; let n = 0, man = 0; toast(`Validando ${itens.length}…`);
    try {
      for (const y of itens) { try { if (await AD.validarDireto(y.k, y.dt, { ativ: y.id, mat: y.mat }, d.lado, { tipo: y.tipo, mot })) n++; else man++; } catch { man++; } }
    } finally { m.ocupado = false; }
    DB.log(`Medição › Conferência em lote: ${n} diferença(s) ${d.lado === 'ponto' ? 'pelo ponto' : 'pela escala'}${mot ? ' · ' + mot : ''}`, 'rh');
    toast(`${n} ${n === 1 ? 'validada' : 'validadas'} ${d.lado === 'ponto' ? 'pelo ponto' : 'pela escala'}${man ? ` · ${man} ${man === 1 ? 'precisa' : 'precisam'} ser ${man === 1 ? 'aberta' : 'abertas'} uma a uma` : ''}`); render();
  };
  if (d.lado === 'escala') sheet(`Vale a escala · ${itens.length} ${itens.length === 1 ? 'dia' : 'dias'}`, 'Por que o ponto está diferente? O mesmo motivo vale para todas.', MOTIVOS_PONTO.map(t0 => ({ t: t0 })), o => rodar(o.t));
  else sheet(`Vale o ponto · ${itens.length} ${itens.length === 1 ? 'dia' : 'dias'}`, 'A escala de cada uma muda para o que o ponto diz.', [{ t: 'Sim, validar todas pelo ponto', v: 1 }], () => rodar());
};
// Validar o dia inteiro (ou os dias prontos): as áreas que o líder já enviou, do Pátio e da Bateria, de uma vez.
acoes.mmValDias = (t, d) => {
  if (!podeValidarEf()) return;
  const AD = modulo('AD'); if (!AD || !AD.validarAreasDia) { toast('Carregando a Frequência. Tente de novo em instantes.'); return; }
  const c = conferencia(U().mes); if (!c || c.f.st === 'fechado') return;
  const datas = String(d.v || '').split(',').filter(Boolean); const xv = c.xs.filter(x => conjsDaVista(vista()).includes(x.k));
  const l = []; let nao = 0;
  for (const x of xv) for (const dt of datas) {
    const as = x.areasDias.filter(a => a.dt === dt); nao += as.filter(a => !['validado', 'antigo', 'enviado'].includes(a.st)).length;
    const env = as.filter(a => a.st === 'enviado').map(a => a.area); if (env.length) l.push({ k: x.k, dt, as: env });
  }
  if (!l.length) { toast(nao ? 'O líder ainda não enviou essas áreas: só dá para validar depois do envio.' : 'Nada para validar.'); return; }
  const nA = l.reduce((s0, y) => s0 + y.as.length, 0);
  const lista = l.map(y => `<li>${dBR(y.dt)} · ${NOME_CJ[y.k]}: ${y.as.map(esc).join(', ')}</li>`).join('');
  formSheet(datas.length === 1 ? `Validar ${diaLongo(datas[0])}` : `Validar ${datas.length} dias`, 'Efetivo do dia: as áreas que o líder já enviou',
    `<p class="m0">Validar <b>${nA} ${nA === 1 ? 'área' : 'áreas'}</b>:</p><ul class="small">${lista}</ul>${nao ? `<p class="muted small m0">${nao === 1 ? '1 área ainda não foi enviada pelo líder e fica' : `${nao} áreas ainda não foram enviadas pelo líder e ficam`} de fora.</p>` : ''}<p class="muted small m0">Se precisar, o RH reabre uma área depois na Frequência.</p>`,
    'Validar', async () => {
      let n = 0;
      for (const y of l) { const r = AD.validarAreasDia(y.k, y.dt, y.as); if (r === null) throw new Error('O cadastro do RH ainda está carregando. Tente de novo em instantes.'); n += r; }
      toast(`${n} ${n === 1 ? 'área validada' : 'áreas validadas'}`); render();
    });
};
// Vale a escala / vale o ponto: a mesma gravação da RH › Folha de ponto (situacao.pt[PESSOA|DATA].rh). Se não der
// para fazer direto (ponto com atestado ou batida com problema), abre a janela da situação da Frequência.
acoes.mmVal = (t, d) => {
  if (!podeValidar()) return;
  const AD = modulo('AD'); if (!AD) { toast('Carregando a Frequência. Tente de novo em instantes.'); return; }
  if (!AD.folhaPronta(d.k, d.dt)) { toast('A folha da Frequência deste mês ainda está carregando (ou ainda não foi aberta no RH).'); return; }
  const x = { ativ: d.id, mat: d.mat }; const nome = String(d.nome || '').split(' ')[0];
  const fazer = async (mot = '') => {
    try {
      const ok = await AD.validarDireto(d.k, d.dt, x, d.lado, { tipo: d.tipo, mot });
      if (!ok) { AD.lancarPessoa(d.k, d.dt, x, { tipo: d.tipo, aoFim: () => render() }); return; }
      DB.log(`Medição › Conferência: ${d.nome} ${dBR(d.dt)} · ${LADO_VAL[d.lado].toLowerCase()}${mot ? ' · ' + mot : ''}`, 'rh');
      toast(`${nome}: ${d.lado === 'ponto' ? 'vale o ponto' : 'vale a escala'}`); render();
    } catch (e) { toast(e.message || 'Não foi possível salvar'); }
  };
  if (d.lado === 'escala') sheet('Vale a escala', `${esc(d.nome)} · ${dBR(d.dt)}<br>Por que o ponto está diferente?`, MOTIVOS_PONTO.map(t0 => ({ t: t0 })), o => fazer(o.t));
  else fazer();
};
// Corrigir uma decisão já tomada (vale escala / vale ponto): trocar, mudar o código pela janela da Frequência ou desfazer.
// Sempre com motivo, que vai para o Registro de alterações (e para a validação nova, quando há uma).
const pedirMotivo = (tit, sub, fazer) => formSheet(tit, sub, '<label class="sel"><span>Motivo da correção</span><textarea class="in" id="mmCorrMot" rows="2" maxlength="120" placeholder="Ex.: abono do Senior entrou depois"></textarea></label>', 'Continuar', async () => {
  const mot = String(document.getElementById('mmCorrMot').value || '').replace(/\s+/g, ' ').trim();
  if (mot.length < 5) throw new Error('Escreva o motivo (pelo menos 5 letras).');
  await fazer(mot);
});
acoes.mmCorr = (t, d) => {
  if (!podeValidar() || (fechDoMes(U().mes) || {}).st === 'fechado') return;
  const AD = modulo('AD'); if (!AD) { toast('Carregando a Frequência. Tente de novo em instantes.'); return; }
  if (!AD.folhaPronta(d.k, d.dt)) { toast('A folha da Frequência deste mês ainda está carregando (ou ainda não foi aberta no RH).'); return; }
  const x = { ativ: d.id, mat: d.mat }; const ch = d.id + '|' + d.dt; const sub = `${esc(d.nome)} · ${dBR(d.dt)}`;
  const log = (o, mot) => DB.log(`Medição › Conferência: correção de ${d.nome} ${dBR(d.dt)} · ${o} · motivo: ${mot}`, 'rh');
  const ops = [...(d.lado !== 'ponto' && d.ponto ? [{ t: `Vale o ponto (${d.ponto})`, v: 'ponto' }] : []), { t: 'Trocar o código (janela da Frequência)', v: 'janela' }, { t: 'Desfazer a decisão (volta a ser pendência)', v: 'desfazer' }];
  sheet('Corrigir a decisão', sub, ops, o => pedirMotivo('Corrigir a decisão', `${sub} · ${esc(o.t)}`, async mot => {
    if (o.v === 'ponto') {
      const ok = await AD.validarDireto(d.k, d.dt, x, 'ponto', { tipo: d.tipo, mot: ('Correção: ' + mot).slice(0, 80) });
      if (!ok) { toast('Não deu para usar o ponto direto: abra a janela e escolha o código.'); return; }
      log('passa a valer o ponto', mot); toast('Corrigido: vale o ponto');
    } else if (o.v === 'desfazer') {
      await DB.setSitExtra('pt', ch, semValidacao(DB.ptResposta(d.k, ch)), d.k);
      log('decisão desfeita', mot); toast('Decisão desfeita: volta a ser pendência');
    } else {
      log('código trocado pela janela', mot);
      AD.lancarPessoa(d.k, d.dt, x, { tipo: d.tipo, aoFim: () => render() });
      return;
    }
    render();
  }));
};
// Corrigir o dia já validado (RH e administrador): pede o motivo, tira o "dia conferido" e mostra "Trocar o código" em todos.
acoes.mmCorrDia = (t, d) => {
  const ym = U().mes; const f = fechDoMes(ym) || {}; if (!podeValidarEf() || f.st === 'fechado') return;
  const dt = d.v; const ks = conjsDaVista(vista());
  pedirMotivo('Corrigir o dia', `${esc(diaLongo(dt))} · o dia continua validado`, async mot => {
    const m = M(); m.corr = dt; m.corrMot = mot; m.todos = true;
    DB.log(`Medição › Conferência: correção do dia ${dBR(dt)} (${ks.map(k => NOME_CJ[k]).join(' e ')}) · motivo: ${mot}`, 'rh');
    // O dia corrigido precisa ser conferido de novo (sem permissão de mexer no fechamento, a marca fica e avisa se mudar)
    for (const k of ks) if ((f.dias || {})[k + '|' + dt]) DB.medFechItem(ym, 'dias', k + '|' + dt, null).catch(() => {});
    render();
  });
};
acoes.mmCorrFim = () => { const m = M(); m.corr = ''; m.corrMot = ''; render(); };
acoes.mmTrocar = (t, d) => {
  const m = M(); if (!podeValidarEf() || m.corr !== d.dt) return;
  const AD = modulo('AD'); if (!AD || !AD.folhaPronta(d.k, d.dt)) { toast('A folha da Frequência deste mês ainda está carregando (ou ainda não foi aberta no RH).'); return; }
  AD.lancarPessoa(d.k, d.dt, { ativ: d.id, mat: d.mat });
};
// O mês da pessoa: escala em cima, ponto embaixo, dia a dia
acoes.mmPessoa = (t, d) => {
  const c = conferencia(U().mes); const x = c && c.xs.find(y => y.k === d.k); const p = x && x.ps.find(y => String(y.id) === d.id); if (!p) return;
  const difs = new Map(x.difsPonto.filter(y => String(y.id) === d.id).map(y => [y.dt, y]));
  const cel = dt => { const e = sitDiaK(x.k, p.c, dt).v || ''; const pt = p.mat && x.med && x.med[dt] ? x.med[dt].get(p.mat) : null; const df = difs.get(dt);
    return `<div class="cf-mc${df ? (df.val ? ' val' : ' dif') : ''}"><b>${+dt.slice(8)} <small>${diaSemCurto(dt)}</small></b><span>${esc(e || '·')}</span><span>${esc(pt ? pt.cod || '·' : '—')}</span></div>`; };
  const nd0 = [...difs.values()]; const ab = nd0.filter(y => !y.val).length;
  formSheet(String(p.nome), `${esc(p.c.area || '')}${p.mat ? ` · matrícula ${esc(p.mat)}` : ''} · ${esc(nomeMes(U().mes))}`,
    `<div class="cf-mesp"><div class="cf-mc cab"><b>Dia</b><span>Escala</span><span>Ponto</span></div>${x.dias.map(cel).join('')}</div>
    <p class="small">${nd0.length ? `${nd0.length} ${nd0.length === 1 ? 'dia não bate' : 'dias não batem'}${ab ? `, ${ab} sem decisão (amarelo)` : ', todos decididos'}. Verde = já decidido.` : 'A escala e o ponto batem o mês todo.'}</p>`, 'Fechar', async () => {});
};
acoes.mmIr = (t, d) => {
  if (d.v === 'cfg') { if (d.k && conjs().includes(d.k) && conjs().length > 1) U().vista = d.k; if (acoes.mdcCfg) acoes.mdcCfg(); return; }
  if (d.v === 'mfecha') d.v = 'mpainel'; // o Fechamento virou parte do Painel (15/12/2026)
  if (d.v === 'mefetivo' || d.v === 'mequip') d.v = 'gmed'; // Efetivo real e Equipamentos estão dentro da grade (15/12/2026)
  if (['mpainel', 'mconf', 'gmed'].includes(d.v)) { irPara(d.v); return; }
  if (!veAba(d.v)) { toast('Você não tem acesso a essa tela.'); return; }
  irPara(d.v);
};
acoes.mmJust = (t, d) => {
  const ym = U().mes; const f = fechDoMes(ym) || {}; if (!editaMedicao() || f.st === 'fechado') return;
  const c = conferencia(ym); const a = c && c.alertas.find(x => x.id === d.id); if (!a) return;
  const j = (f.just || {})[d.id];
  formSheet('Justificar o alerta', esc(a.titulo), `<label class="sel"><span>Por que está certo assim (ou o que foi feito)</span><textarea class="in" id="mmJustTxt" rows="3" maxlength="300">${esc((j && j.txt) || '')}</textarea></label><p class="muted small">Deixe vazio para tirar a justificativa.</p>`, 'Salvar', async () => {
    const txt = String(document.getElementById('mmJustTxt').value || '').trim();
    if (txt && txt.length < 5) throw new Error('Escreva um pouco mais (pelo menos 5 letras).');
    await DB.medFechItem(ym, 'just', d.id, txt ? { txt, por: ME.uid, nome: ME.nome || ME.login || '', em: new Date().toISOString() } : null);
    DB.log(`Medição ${nomeMes(ym)}: alerta ${txt ? 'justificado' : 'sem justificativa'} (${a.titulo})`, 'medicao');
    toast(txt ? 'Justificativa salva' : 'Justificativa retirada'); render();
  });
};
acoes.mmGlosa = (t, d) => {
  const f = fechDoMes(U().mes) || {}; if (!editaMedicao() || f.st === 'fechado') return;
  const atual = { ...((MC().cfg() || {}).glosa || {}) }; atual[d.c] = +d.v;
  // Volta ao padrão quando a escolha é igual ao padrão (o padrão depende do responsável da causa).
  DB.medCfgGravar('glosa', atual).then(() => { DB.log(`Medição: parada “${d.c}” ${+d.v ? 'passa a descontar' : 'deixa de descontar'} da medição`, 'medicao'); toast(+d.v ? 'Esta causa passa a descontar' : 'Esta causa não desconta mais'); render(); }, e => toast(e.message || 'Não foi possível salvar'));
};
acoes.mmRef = (t, d) => {
  const ym = U().mes; const f = fechDoMes(ym) || {}; if (!editaMedicao() || f.st === 'fechado') return;
  const r = (f.ref || {})[d.k] || {}; const v = x => (x === undefined || x === null ? '' : String(x).replace('.', ','));
  formSheet(`Números da planilha · ${NOME_CJ[d.k]}`, 'Os totais da medição feita na planilha, para comparar com o sistema.', `<label class="sel"><span>Pessoas previstas (soma do mês, pessoa-dia)</span><input class="in" id="mmRp" inputmode="decimal" value="${v(r.prev)}"></label><label class="sel"><span>Pessoas realizadas (soma do mês, pessoa-dia)</span><input class="in" id="mmRr" inputmode="decimal" value="${v(r.real)}"></label><label class="sel"><span>Horas de equipamento faturadas</span><input class="in" id="mmRe" inputmode="decimal" value="${v(r.eq)}"></label>`, 'Salvar', async () => {
    const num = id => { const s = String(document.getElementById(id).value || '').trim().replace(/\./g, '').replace(',', '.'); if (!s) return null; const n = Number(s); if (!Number.isFinite(n) || n < 0 || n > 1e6) throw new Error('Use números (ex.: 2.950,5).'); return n; };
    const o = {}; for (const [k, id] of [['prev', 'mmRp'], ['real', 'mmRr'], ['eq', 'mmRe']]) { const n = num(id); if (n !== null) o[k] = n; }
    await DB.medFechItem(ym, 'ref', d.k, Object.keys(o).length ? o : null);
    toast('Números da planilha salvos'); render();
  });
};
acoes.mmFech = (t, d) => {
  if (conjs().length !== 2) { toast('O fechamento pede acesso ao Pátio e à Bateria.'); return; }
  if (vista() !== 'coq') { toast('Para conferir e fechar, escolha Coqueria no topo.'); return; }
  const ym = U().mes; const c = conferencia(ym, conjs()); if (!c) { toast('Espere o mês terminar de carregar'); return; }
  const { f, pend, xs } = c; const st = f.st || 'aberto';
  const motivo = podeAcao(d.v, { st, perfil: perfilMed(), mesAcabou: mesAcabou(ym), bloq: pend.total }); if (motivo) { toast(motivo); return; }
  const gravar = async (extra = {}) => {
    const novo = novoFech(f, d.v, quemMarca(), new Date().toISOString(), extra);
    await DB.medFechGravar(ym, novo);
    DB.log(`Medição ${nomeMes(ym)}: ${{ conferir: 'conferida', voltar: 'voltou para conferência', fechar: `fechada (versão ${novo.ver || ''})`, reabrir: `reaberta (${extra.mot || ''})` }[d.v]}`, 'medicao');
  };
  if (d.v === 'reabrir') {
    formSheet('Reabrir a medição', 'A medição fechada volta para conferência. A foto do fechamento anterior fica guardada para comparar.', '<label class="sel"><span>Motivo</span><textarea class="in" id="mmMot" rows="3" maxlength="300"></textarea></label>', 'Reabrir', async () => {
      await gravar({ mot: document.getElementById('mmMot').value }); toast('Medição reaberta'); render();
    });
    return;
  }
  if (d.v === 'fechar') {
    const snap = Object.fromEntries(xs.map(x => [x.k, fotoConj(x)]));
    const res = xs.map(x => `<li><b>${NOME_CJ[x.k]}</b>: ${INDICE[x.k]} ${pctTxt(snap[x.k].real, snap[x.k].prev)} · pessoas ${nd(snap[x.k].real)} de ${nd(snap[x.k].prev)} · equipamentos ${nd(snap[x.k].eqReal)} h de ${nd(snap[x.k].eqPrev)} h</li>`).join('');
    formSheet(`Fechar a medição de ${nomeMes(ym)}`, 'Os números abaixo ficam guardados. Depois disso, ajustes ficam travados e qualquer mudança nos dados vira alerta vermelho.', `<ul>${res}</ul>`, 'Fechar a medição', async () => {
      await gravar({ snap }); toast('Medição fechada'); render();
    });
    return;
  }
  gravar().then(() => { toast(d.v === 'conferir' ? 'Medição conferida' : 'Medição voltou para conferência'); render(); }, e => toast(e.message || 'Não foi possível salvar'));
};
