// Medição › Medição do contrato › Prévia por período (18/12/2026): escolhe o tipo (semanal, quinzenal, mensal ou
// personalizado) e as datas no calendário, soma os dias do período com as mesmas contas da grade (dadosConj de cada mês) e
// mostra a prévia na tela, com PDF e Excel. Cada prévia gerada fica registrada (medPrevia) com código, período, quem gerou,
// data e hora e a situação (Prévia, Atualizada, Substituída). A prévia NÃO fecha o mês, não trava lançamentos e não muda
// a medição oficial (medFech), que continua no Painel e fechamento. Contas em contas/medicao-previa.js.
import { TIPOS_PREVIA, ST_PREVIA, fimPadrao, iniPadrao, mesesDoPeriodo, erroPeriodo, consolidarPrevia, codigoPrevia, novaVersao } from '../contas/medicao-previa.js';
import { fmtNum } from '../contas/contrato.js';
import { add, today } from '../contas/cal.js';
import { agoraLocal } from '../contas/janela-situacao.js';
import { DB, esc } from '../nucleo/base.js';
import { ME } from '../nucleo/estado.js';
import { acoes } from '../nucleo/acoes.js';
import { I } from '../ui/icones.js';
import { recolhido } from '../ui/padrao.js';
import { formSheet, toast } from '../ui/janelas.js';
import { render } from '../ui/shell.js';
import { baixarExcel } from '../ui/exportar.js';

const NOME = { patio: 'Pátio', bateria: 'Bateria', coq: 'Coqueria (Pátio e Bateria)' };
const INDICE = { patio: 'ICCP', bateria: 'ICCC' };
const br = dt => (dt ? `${dt.slice(8, 10)}/${dt.slice(5, 7)}/${dt.slice(0, 4)}` : '');
const brh = s => (s ? `${br(s.slice(0, 10))} ${s.slice(11, 16)}` : '');
const nd = v => { const x = Math.round((Number(v) || 0) * 100) / 100; return x ? x.toLocaleString('pt-BR', { maximumFractionDigits: 2 }) : '0'; };
const pct = v => (v == null ? '—' : fmtNum(v) + '%');
const tomPct = v => (v == null ? '' : v >= 95 ? 'ok' : v >= 90 ? 'atencao' : 'critico');
const ST_TOM = { previa: 'info', atualizada: 'ok', substituida: 'neutro' };
const selo = st => `<span class="mpv-st ${ST_TOM[st] || 'info'}">${esc(ST_PREVIA[st] || st)}</span>`;

// Escolha do tipo: preenche as datas sugeridas (dá para mudar no calendário depois).
document.addEventListener('change', e => {
  const el = /** @type {HTMLSelectElement} */ (e.target); if (!el || !el.id) return;
  const ini = /** @type {HTMLInputElement} */ (document.getElementById('mpvIni')), fim = /** @type {HTMLInputElement} */ (document.getElementById('mpvFim'));
  if (!ini || !fim) return;
  if (el.id === 'mpvTipo' && el.value !== 'per') { ini.value = iniPadrao(el.value, add(today(), -1)); fim.value = fimPadrao(el.value, ini.value); }
  if (el.id === 'mpvIni') { const t = /** @type {HTMLSelectElement} */ (document.getElementById('mpvTipo')); if (t && t.value !== 'per') fim.value = fimPadrao(t.value, ini.value); }
});

export function criarPrevia({ U, dadosConj, conjsVista, vista, editaMedicao }) {
  const lista = () => { if (DB.medPreviaWatch) DB.medPreviaWatch(); return (DB.cache.medPrevia || { l: [] }).l || []; };
  const kDaVista = () => (vista() === 'coq' ? 'coq' : vista());

  // Soma o período; espera os meses carregarem (até ~20 s). null = não carregou.
  async function calcular(ks, ini, fim) {
    const ms = mesesDoPeriodo(ini, fim);
    for (let i = 0; i < 40; i++) {
      const por = ks.map(k => ms.map(ym => dadosConj(k, ym, 'freq')));
      if (por.every(l => l.every(Boolean))) return ks.map((k, j) => consolidarPrevia(k, por[j], ini, fim));
      await new Promise(r => setTimeout(r, 500));
    }
    return null;
  }
  async function gerar(tipo, ini, fim) {
    const k = kDaVista(); const ks = k === 'coq' ? conjsVista() : [k];
    toast('Calculando a prévia…');
    const res = await calcular(ks, ini, fim);
    if (!res) throw new Error('Os dados do período ainda não carregaram. Tente de novo em alguns segundos.');
    if (!res.some(r => r.dias.length)) throw new Error('Nenhum dia com medição nesse período.');
    const em = agoraLocal(); const nv = novaVersao(lista(), k, ini, fim);
    const rec = { cod: codigoPrevia(k, em), k, tipo, ini, fim, st: nv.st, ver: nv.ver, por: ME.uid, nome: ME.nome || ME.login || '', em,
      res: Object.fromEntries(res.map(r => [r.k, r])) };
    const id = await DB.medPreviaAdd(rec);
    if (!id) throw new Error('Não foi possível gravar a prévia. Confira a internet e tente de novo.');
    for (const v of nv.substituir) await DB.medPreviaSubst(v);
    U().prevAberta = id; render();
    toast(`Prévia ${rec.cod} gerada`);
  }
  acoes.mpvNova = () => {
    const ontem = add(today(), -1); const ini0 = iniPadrao('sem', ontem);
    const op = Object.entries(TIPOS_PREVIA).map(([v, t]) => `<option value="${v}">${t}</option>`).join('');
    formSheet('Prévia da medição por período', `${esc(NOME[kDaVista()] || '')} · para conferir com o cliente antes do fechamento`,
      `<label class="sel"><span>Tipo</span><select class="in" id="mpvTipo">${op}</select></label>
       <div class="row-gap"><label class="sel"><span>Data inicial</span><input class="in" type="date" id="mpvIni" value="${ini0}" max="${ontem}"></label>
       <label class="sel"><span>Data final</span><input class="in" type="date" id="mpvFim" value="${fimPadrao('sem', ini0)}"></label></div>
       <p class="muted small">A prévia não fecha o mês, não trava nada e não muda a medição oficial. Dias depois de ontem ficam de fora.</p>`,
      'Gerar prévia', async () => {
        const tipo = /** @type {HTMLSelectElement} */ (document.getElementById('mpvTipo')).value;
        const ini = /** @type {HTMLInputElement} */ (document.getElementById('mpvIni')).value;
        const fim = /** @type {HTMLInputElement} */ (document.getElementById('mpvFim')).value;
        const er = erroPeriodo(ini, fim, today()); if (er) throw new Error(er);
        await gerar(tipo, ini, fim);
      });
  };
  const achar = id => lista().find(p => p.id === id);
  acoes.mpvVer = (t, d) => { U().prevAberta = d.id; render(); requestAnimationFrame(() => { const el = document.getElementById('mpvPainel'); if (el) el.scrollIntoView({ block: 'start' }); }); };
  acoes.mpvFechar = () => { U().prevAberta = ''; render(); };
  acoes.mpvRefazer = async (t, d) => { const p = achar(d.id); if (!p) return; try { await gerar(p.tipo, p.ini, p.fim); } catch (e) { toast(e.message || 'Não foi possível gerar'); } };

  /* ---------- desenho ---------- */
  function blocoConj(r) {
    const fun = r.funcoes.map(f => `<tr><th class="mdg-f">${esc(f.nome)}</th><td class="n">${nd(f.cont)}</td><td class="n">${nd(f.prev)}</td><td class="n">${nd(f.real)}</td><td class="n${f.falta < 0 ? ' mdg-neg' : ''}">${nd(f.falta)}</td><td class="n"><span class="mdg-pct ${tomPct(f.pct)}">${pct(f.pct)}</span></td></tr>`).join('');
    const p = r.pes, e = r.equ;
    const li = i => `<li><b>${esc(br(i.dt).slice(0, 5))}</b> ${esc(i.tipo)}: ${esc(i.txt)}</li>`;
    const resumoP = `<p class="small m0">${r.pend.areas} área${r.pend.areas === 1 ? '' : 's'}-dia sem validação do RH · ${r.pend.difs} diferença${r.pend.difs === 1 ? '' : 's'} escala × ponto sem decisão · ${r.pend.eq} dia${r.pend.eq === 1 ? '' : 's'} de equipamento sem lançamento</p>`;
    const pend = r.pend.total ? resumoP + `<ul class="mpv-pend">${r.pend.itens.slice(0, 8).map(li).join('')}</ul>${r.pend.itens.length > 8 ? `<details class="chveio"><summary>ver mais ${r.pend.itens.length - 8 + r.pend.mais}</summary><ul class="mpv-pend">${r.pend.itens.slice(8).map(li).join('')}${r.pend.mais ? `<li class="muted">e mais ${r.pend.mais}</li>` : ''}</ul></details>` : ''}` : '<p class="small ok-txt m0">Sem pendências no período.</p>';
    return `<section class="mpv-conj"><h4>${esc(NOME[r.k])} · ${r.dias.length} dia${r.dias.length === 1 ? '' : 's'}</h4>
      <div class="mpv-kpis"><div><span>${INDICE[r.k] || 'Índice'} (pessoas)</span><b class="${tomPct(p.idx)}">${pct(p.idx)}</b></div><div><span>Pessoa-dia previsto</span><b>${nd(p.prev)}</b></div><div><span>Pessoa-dia realizado</span><b>${nd(p.real)}</b></div><div><span>Equipamentos (h)</span><b>${nd(e.real)} <small>de ${nd(e.prev)} · ${pct(e.pct)}</small></b></div><div><span>Horas extras (h)</span><b>${nd(r.he.d + r.he.n)} <small>${nd(r.he.d)} diurnas · ${nd(r.he.n)} noturnas</small></b></div></div>
      <div class="mdg-wrap"><table class="mdg mdg-res"><thead><tr><th class="mdg-f">Função</th><th class="n">Contratado</th><th class="n">Previsto</th><th class="n">Realizado</th><th class="n">Diferença</th><th class="n">%</th></tr></thead><tbody>${fun}
        <tr class="mdg-tot"><th class="mdg-f">TOTAL PARCIAL · PESSOAS</th><td class="n"></td><td class="n">${nd(p.prev)}</td><td class="n">${nd(p.real)}</td><td class="n${p.falta < 0 ? ' mdg-neg' : ''}">${nd(p.falta)}</td><td class="n">${pct(p.idx)}</td></tr>
        <tr class="mdg-tot"><th class="mdg-f">TOTAL PARCIAL · EQUIPAMENTOS (h)</th><td class="n"></td><td class="n">${nd(e.prev)}</td><td class="n">${nd(e.real)}</td><td class="n${e.real < e.prev ? ' mdg-neg' : ''}">${nd(e.real - e.prev)}</td><td class="n">${pct(e.pct)}</td></tr></tbody></table></div>
      <h5 class="mpv-sub">Pendências e divergências${r.pend.total ? ` · ${r.pend.total}` : ''}${r.pend.prov.length ? ` <span class="muted small">(${r.pend.prov.length} dia${r.pend.prov.length === 1 ? '' : 's'} provisório${r.pend.prov.length === 1 ? '' : 's'})</span>` : ''}</h5>${pend}</section>`;
  }
  function painel(p) {
    const rs = Object.values(p.res || {});
    return `<div class="card mpv-painel" id="mpvPainel"><header class="mpv-hd"><div><p class="mpv-marca">PRÉVIA · não é a medição oficial</p><h2>${esc(p.cod)} ${selo(p.st)}</h2>
      <p class="muted small m0">${esc(TIPOS_PREVIA[p.tipo] || '')} · ${esc(br(p.ini))} a ${esc(br(p.fim))} · ${esc(NOME[p.k] || p.k)} · versão ${p.ver || 1} · gerada por ${esc(p.nome || '')} em ${esc(brh(p.em))}</p></div>
      <div class="row-gap"><button type="button" class="btn pri" data-act="mpvPdf" data-id="${esc(p.id)}">${I.dl} PDF</button><button type="button" class="btn" data-act="mpvExcel" data-id="${esc(p.id)}">${I.dl} Excel</button>${editaMedicao() ? `<button type="button" class="btn" data-act="mpvRefazer" data-id="${esc(p.id)}">Gerar nova versão</button>` : ''}<button type="button" class="btn ghost" data-act="mpvFechar">Fechar</button></div></header>
      <div class="body">${p.st === 'substituida' ? '<p class="md-aviso small">Esta prévia foi substituída por uma versão mais nova do mesmo período.</p>' : ''}${rs.map(blocoConj).join('')}
      <p class="muted small">Números calculados como na grade da Medição do contrato, somando só os dias do período. Dias com área sem validação do RH são provisórios e podem mudar até o fechamento.</p></div></div>`;
  }
  function historico() {
    const l = lista(); if (!l.length) return '';
    const k = kDaVista(); const daVista = l.filter(p => p.k === k).slice(0, 15);
    if (!daVista.length) return '';
    const lin = p => `<tr><td><button type="button" class="link" data-act="mpvVer" data-id="${esc(p.id)}">${esc(p.cod)}</button></td><td>${esc(TIPOS_PREVIA[p.tipo] || '')}</td><td>${esc(br(p.ini))} a ${esc(br(p.fim))}</td><td>${esc(p.nome || '')}</td><td>${esc(brh(p.em))}</td><td>${selo(p.st)}</td></tr>`;
    return recolhido(`Prévias geradas · ${daVista.length}`, `<div class="tw"><table class="mdcf mpv-hist"><thead><tr><th>Código</th><th>Tipo</th><th>Período</th><th>Gerada por</th><th>Data e hora</th><th>Situação</th></tr></thead><tbody>${daVista.map(lin).join('')}</tbody></table></div>`);
  }
  // Botão para a barra da grade e o bloco (prévia aberta + histórico) para o topo da tela.
  const botao = () => (editaMedicao() ? `<button type="button" class="btn" data-act="mpvNova">${I.agenda} Prévia por período</button>` : '');
  function bloco() {
    const id = U().prevAberta; const p = id ? achar(id) : null;
    return (p ? painel(p) : '') + historico();
  }

  /* ---------- PDF (imprimir) e Excel ---------- */
  function papel(p) {
    const rs = Object.values(p.res || {});
    const conj = r => `<table class="mdp mpv-p"><thead><tr><th class="f">Função</th><th>Contratado</th><th>Previsto</th><th>Realizado</th><th>Diferença</th><th>%</th></tr></thead><tbody>
      <tr class="faixa"><td colspan="6">COQUERIA - ${esc(NOME[r.k].toUpperCase())} · ${r.dias.length} DIAS · ${INDICE[r.k] || ''} ${pct(r.pes.idx)}</td></tr>
      ${r.funcoes.map(f => `<tr><td class="f">${esc(f.nome)}</td><td>${nd(f.cont)}</td><td>${nd(f.prev)}</td><td>${nd(f.real)}</td><td>${nd(f.falta)}</td><td>${pct(f.pct)}</td></tr>`).join('')}
      <tr class="tot"><td class="f">TOTAL PARCIAL · PESSOAS</td><td></td><td>${nd(r.pes.prev)}</td><td>${nd(r.pes.real)}</td><td>${nd(r.pes.falta)}</td><td>${pct(r.pes.idx)}</td></tr>
      <tr class="tot"><td class="f">TOTAL PARCIAL · EQUIPAMENTOS (h)</td><td></td><td>${nd(r.equ.prev)}</td><td>${nd(r.equ.real)}</td><td>${nd(r.equ.real - r.equ.prev)}</td><td>${pct(r.equ.pct)}</td></tr>
      <tr class="tot"><td class="f">HORAS EXTRAS (h)</td><td></td><td></td><td>${nd(r.he.d + r.he.n)}</td><td colspan="2">${nd(r.he.d)} diurnas · ${nd(r.he.n)} noturnas</td></tr></tbody></table>
      <p class="mpv-p-pend"><b>Pendências e divergências (${r.pend.total}):</b> ${r.pend.total ? `áreas-dia sem validação do RH: ${r.pend.areas} · escala × ponto sem decisão: ${r.pend.difs} · equipamentos sem lançamento: ${r.pend.eq} dia${r.pend.eq === 1 ? '' : 's'}` : 'nenhuma.'}${r.pend.prov.length ? ` · ${r.pend.prov.length} dia${r.pend.prov.length === 1 ? '' : 's'} provisório${r.pend.prov.length === 1 ? '' : 's'}` : ''}</p>`;
    return `<div class="mdpag mpv-pag"><div class="mdp-hd"><img src="img/relatorio/logos.png" alt="Dikma e ArcelorMittal"><div><b>PRÉVIA DA MEDIÇÃO DIKMA · ${esc(p.cod)}</b><span>${esc(TIPOS_PREVIA[p.tipo] || '')} · ${esc(br(p.ini))} a ${esc(br(p.fim))} · ${esc(ST_PREVIA[p.st] || '')} (versão ${p.ver || 1}) · gerada por ${esc(p.nome || '')} em ${esc(brh(p.em))}</span></div></div>
      <p class="mpv-p-aviso">PRÉVIA PARA CONFERÊNCIA · NÃO É A MEDIÇÃO OFICIAL. Os números podem mudar até o fechamento do mês.</p>${rs.map(conj).join('')}</div>`;
  }
  acoes.mpvPdf = (t, d) => {
    const p = achar(d.id); const view = document.getElementById('view'); if (!p || !view) return;
    const box = document.createElement('div'); box.className = 'mdpapelbox paper'; box.innerHTML = papel(p);
    view.prepend(box); document.body.classList.add('mdprint');
    let feito = false; const volta = () => { if (feito) return; feito = true; box.remove(); document.body.classList.remove('mdprint'); window.removeEventListener('afterprint', volta); };
    window.addEventListener('afterprint', volta);
    setTimeout(() => window.print(), 300);
  };
  acoes.mpvExcel = async (t, d) => {
    const p = achar(d.id); if (!p) return;
    const id = [['Prévia', p.cod], ['Situação', ST_PREVIA[p.st] || p.st], ['Versão', p.ver || 1], ['Tipo', TIPOS_PREVIA[p.tipo] || ''], ['Período', `${br(p.ini)} a ${br(p.fim)}`], ['Gerada por', p.nome || ''], ['Data e hora', brh(p.em)], ['Aviso', 'Prévia para conferência. Não é a medição oficial.']];
    const abas = [{ nome: 'Prévia', linhas: id }];
    for (const r of Object.values(p.res || {})) {
      const N = NOME[r.k] || r.k;
      abas.push({ nome: `${N} - Resumo`, linhas: [['Função', 'Contratado', 'Previsto', 'Realizado', 'Diferença', '%'], ...r.funcoes.map(f => [f.nome, f.cont, f.prev, f.real, f.falta, f.pct == null ? '' : f.pct]),
        ['TOTAL PARCIAL · PESSOAS', '', r.pes.prev, r.pes.real, r.pes.falta, r.pes.idx == null ? '' : r.pes.idx], ['TOTAL PARCIAL · EQUIPAMENTOS (h)', '', r.equ.prev, r.equ.real, Math.round((r.equ.real - r.equ.prev) * 100) / 100, r.equ.pct == null ? '' : r.equ.pct],
        ['Horas extras diurnas (h)', '', '', r.he.d], ['Horas extras noturnas (h)', '', '', r.he.n], [], ['Dia', 'Pessoas previsto', 'Pessoas realizado', 'Equip. previsto (h)', 'Equip. realizado (h)'], ...r.porDia.map(x => [br(x.dt), x.prev, x.real, x.eqPrev, x.eqReal])] });
      abas.push({ nome: `${N} - Pendências`, linhas: [['Dia', 'Tipo', 'Detalhe'], ...r.pend.itens.map(i => [br(i.dt), i.tipo, i.txt])] });
    }
    await baixarExcel(`Prévia da medição ${p.cod}`, abas).catch(e => toast(e.message || 'Não foi possível exportar'));
  };
  return { botao, bloco };
}
