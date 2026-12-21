// Dikma Gestão — janela de situação da Escala do dia (Operação): uma janela só, com Presente em destaque, os botões
// em grupos (Veio, Não veio e RH), o ponto do Senior e os últimos 7 dias no topo, a sugestão do ponto e, ao tocar
// numa situação, os campos dela na própria janela (até quando, motivo, horário, quem cobre, hora extra) com um Salvar.
// Serve também para marcar várias pessoas de uma vez (o.varios). As contas ficam em contas/janela-situacao.js; quem
// chama (telas/efetivo.js) decide como gravar.
import { NOMES_CODIGO } from '../contas/situacao.js';
import { DICA, minutosAtraso, minutosSaida } from '../contas/janela-situacao.js';
import { campoBusca } from './busca.js';
import { esc, $ } from '../nucleo/base.js';

const DIA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const ddmm = s => `${s.slice(8, 10)}/${s.slice(5, 7)}`;
const diaSem = s => DIA[new Date(s + 'T12:00:00').getDay()];
const horaAgora = () => new Date().toTimeString().slice(0, 5);
const chip = (v, ok) => `<span class="sit ${v}">${v === 'P' ? ok || '✓' : esc(v)}</span>`;
// entrada e fim do turno usados por último neste aparelho (o sistema não sabe o horário de cada turno)
const TURNO = 'dk-turno-horario';
const lerTurno = () => { try { return JSON.parse(localStorage.getItem(TURNO) || '{}') || {}; } catch (e) { return {}; } };
const guardarTurno = (campo, v) => { if (!v) return; try { const t = lerTurno(); t[campo] = v; localStorage.setItem(TURNO, JSON.stringify(t)); } catch (e) { /* sem armazenamento */ } };

// Códigos que pedem "até quando" (Presente, atraso, saída e hora extra valem só no dia; atestado: o atestado diz)
const COM_ATE = ['F', 'FT', 'ASO', 'TR', 'AF', 'AB', 'SP', 'DS'];
const COM_MOTIVO = ['FT', 'ATR', 'SA', 'AF', 'AB', 'SP', 'TR'];

/**
 * @param {any} o
 * o = { nome, dt, meta, ok (ícone de presente), atual: { v, auto, motivo, ferias }, manual (tem lançamento à mão),
 *       grupos: [{ id, titulo, cods }], ponto: { texto, alerta, sugestao } | null, pontoTxt (sem ponto do dia),
 *       resumo: { dias, faltas } | null, quem: { nome, dia, hora, cod } | null, varios: nº de pessoas (marcar vários),
 *       depois: [datas], fim: { t, v }, jus (justificativa atual), he: { orig, hed }, motivos: { cod: [] },
 *       heOrig: { DIKMA: 'Dikma', ... }, motivosHE: [], ocorr(cod) → { tipos } | null,
 *       cobre(cod) → mostra "quem cobre", subst: { atual, opcoes, viraHE(sid) }, extras: [{ t, d, v, ic }],
 *       aoExtra(v), aoAuto(), aoAtestado(), aoSalvar(cod, dias, dados) (pode lançar erro: aparece na janela),
 *       aoDeclaracao(cod, jus) (atraso/saída com declaração: abre o formulário depois de salvar) }
 */
export function abrirSituacao(o) {
  const L = $('layer'); const at = o.atual || {}; let sel = '';
  const agoraTxt = at.v ? `${NOMES_CODIGO[at.v] || at.v}${at.auto ? (at.motivo ? ` (${at.motivo})` : ' (automático)') : ''}` : 'sem lançamento';
  const ehAtual = c => at.v === c;
  const tagAtual = c => (ehAtual(c) ? `<span class="sj-tag">✓ atual${at.auto ? ' · escala' : ''}</span>` : '');
  const btn = c => `<button type="button" class="sj-b${ehAtual(c) ? ' cur' : ''}" data-sj="${c}" ${ehAtual(c) ? 'aria-current="true"' : ''} title="${esc(DICA[c] || '')}">${chip(c, o.ok)}<span>${esc(NOMES_CODIGO[c] || c)}</span>${tagAtual(c)}<small class="sj-dica" hidden>${esc(DICA[c] || '')}</small></button>`;
  const dot = d => `<span class="sit ${esc(d.v || 'vz')}${d.auto ? ' auto' : ''}" title="${esc(diaSem(d.dt))} ${ddmm(d.dt)}: ${esc(d.auto ? 'folga pela escala' : NOMES_CODIGO[d.v] || 'sem lançamento')}">${d.v === 'P' ? o.ok || '✓' : esc(d.v || '·')}</span>`;
  const topo = o.varios ? `<p class="sj-meta">${o.varios} pessoas · ${diaSem(o.dt)}, ${ddmm(o.dt)} · a mesma situação para todas</p>` : `<p class="sj-meta">${o.meta || ''}</p><p class="sj-meta">Agora: <b>${esc(agoraTxt)}</b></p>
    ${o.ponto || o.pontoTxt || o.resumo ? `<div class="sj-info">
      ${o.ponto ? `<div class="sj-l"><span>Ponto (Senior)</span><span class="${o.ponto.alerta ? 'sj-warn' : ''}">${esc(o.ponto.texto)}</span></div>${o.ponto.alerta ? `<div class="sj-alerta">${esc(o.ponto.alerta)}</div>` : ''}` : o.pontoTxt ? `<div class="sj-l"><span>Ponto (Senior)</span><span class="muted">${esc(o.pontoTxt)}</span></div>` : ''}
      ${o.resumo ? `<div class="sj-l"><span>Últimos 7 dias</span><span>${o.resumo.faltas ? `<b class="sj-bad">${o.resumo.faltas} falta${o.resumo.faltas === 1 ? '' : 's'}</b> no mês` : 'nenhuma falta no mês'}</span></div><div class="sj-dots">${o.resumo.dias.map(dot).join('')}</div>` : ''}
    </div>` : ''}
    ${o.ponto && o.ponto.sugestao ? `<div class="sj-sug"><span class="sit ${esc(o.ponto.sugestao.cod)}">${esc(o.ponto.sugestao.cod)}</span><div class="minw"><b>${esc(o.ponto.sugestao.nome)}${o.ponto.sugestao.chegada ? ' ' + esc(o.ponto.sugestao.chegada) : ''}?</b><small>Sugestão pelo ponto do Senior</small></div><button type="button" class="btn sm sj-usar" data-sjsug="1">Usar</button></div>` : ''}`;
  // Validar o dia (RH › Folha de ponto): vale o ponto ou vale a escala. Outra situação marcada também valida (vale o RH).
  const V = o.validar || null;
  const ladoDe = c => (!V ? '' : c === V.pontoCod ? 'ponto' : c === V.escalaCod ? 'escala' : 'rh');
  const pontoOk = V && V.pontoCod && (V.pontoCod === 'P' || o.grupos.some(g => g.cods.includes(V.pontoCod)));
  const vbox = !V ? '' : `<div class="sj-val"><div class="sj-vt">Validar este dia para a Medição</div><div class="sj-vg">
      <button type="button" class="sj-vc" data-sjval="ponto" ${pontoOk ? '' : 'disabled'}>${V.pontoCod ? chip(V.pontoCod, o.ok) : '<span class="sit auto">·</span>'}<b>Vale o ponto</b><small>${pontoOk ? `A escala vira ${esc(NOMES_CODIGO[V.pontoCod] || V.pontoCod)}.` : 'O ponto não tem uma situação para usar.'}</small></button>
      <button type="button" class="sj-vc" data-sjval="escala">${V.escalaCod ? chip(V.escalaCod, o.ok) : '<span class="sit auto">·</span>'}<b>Vale a escala</b><small>Fica ${esc(V.escalaTxt || NOMES_CODIGO[V.escalaCod] || 'como está')}. Pede por que o ponto está diferente.</small></button>
    </div>${V.feito ? `<p class="sj-meta m0">Já validado: ${esc(V.feito)}. Validar de novo troca a validação.</p>` : ''}</div><div class="sj-gt">Ou marque outra situação</div>`;
  const presente = `<button type="button" class="sj-pres${ehAtual('P') ? ' cur' : ''}" data-sj="P" ${ehAtual('P') ? 'aria-current="true"' : ''}>${chip('P', o.ok)}<span class="minw"><b>Presente</b>${ehAtual('P') ? `<small>${at.auto || !o.manual ? 'automático, pela escala' : 'marcado à mão'}</small>` : '<small>veio e trabalhou o turno</small>'}</span>${ehAtual('P') ? '<span class="sj-tag">✓ atual</span>' : ''}</button>`;
  const grupos = o.grupos.map(g => `<div class="sj-gt">${esc(g.titulo)}</div><div class="sj-grid${g.cods.length > 3 ? ' g4' : ''}">${g.cods.map(btn).join('')}</div>`).join('');
  const pe = o.varios ? '' : `<div class="sj-pe"><span>${o.quem ? `Última mudança: <b>${esc(o.quem.nome)}</b> · ${esc(o.quem.dia)} ${esc(o.quem.hora)}${o.quem.cod ? ` → ${esc(NOMES_CODIGO[o.quem.cod] || o.quem.cod)}` : ' → automático'}` : 'Ninguém mudou este dia à mão'}</span>${o.manual ? '<button type="button" class="btn ghost link" data-sjauto="1">↺ Voltar ao automático</button>' : ''}</div>`;
  const extras = (o.extras || []).length ? `<div class="sj-gt">Mais</div><div class="sj-extras">${o.extras.map((x, i) => `<button type="button" class="opt larga" data-sjx="${i}">${x.ic || ''}<span>${esc(x.t)}${x.d ? `<br><small class="muted">${esc(x.d)}</small>` : ''}</span></button>`).join('')}</div>` : '';
  L.innerHTML = `<div class="scrim" id="scrim"><div class="sheet sitjan" role="dialog" aria-modal="true" aria-label="${esc(o.nome)}">
    <button type="button" class="sj-x" data-sjfechar="1" aria-label="Fechar">✕</button><h3>${esc(o.nome)}</h3>
    ${topo}${vbox}${presente}${grupos}
    <div id="sjPane" hidden></div>
    <p class="sj-ajuda"><button type="button" class="btn ghost link" data-sjdicas="1">O que significa cada situação?</button><span class="muted"> · ou segure o botão</span></p>
    <p class="sj-dicaum" id="sjDica" role="status" hidden></p>
    ${extras}${pe}</div></div>`;
  const sheetEl = L.querySelector('.sitjan');
  const kd = e => { if (e.key === 'Escape') fechar(); };
  const fechar = () => { L.innerHTML = ''; document.removeEventListener('keydown', kd); };
  document.addEventListener('keydown', kd);

  // ---- campos de cada situação ----
  const dep = o.depois || [];
  const opcoesAte = () => {
    const passos = [2, 4, 6, 14].filter(n => dep[n - 1]).map(n => ({ t: `${n + 1} dias`, v: dep[n - 1] }));
    const fim = o.fim && dep.includes(o.fim.v) && !passos.some(p => p.v === o.fim.v) ? [{ t: o.fim.t, v: o.fim.v }] : [];
    return [{ t: 'Só este dia', v: o.dt }, ...fim, ...passos].sort((a, b) => (a.v < b.v ? -1 : 1));
  };
  const radios = (nome, itens, marcado) => `<div class="mchips">${itens.map(x => `<label class="mchip"><input type="radio" name="${nome}" value="${esc(x.v)}" ${x.v === marcado ? 'checked' : ''}><span>${esc(x.t)}</span></label>`).join('')}</div>`;
  const paneEscala = () => {
    const r = V.resp || {};
    return `<div class="sj-pt">${V.escalaCod ? chip(V.escalaCod, o.ok) : ''} <b>Vale a escala</b><span class="muted small"> · fica ${esc(V.escalaTxt || NOMES_CODIGO[V.escalaCod] || 'como está')}</span></div>
      <div class="sj-lab">Por que o ponto está diferente?</div>${radios('sjMotV', (V.motivos || ['Outro']).map(m => ({ v: m, t: m })), r.mot || '')}
      <label class="sel"><span>Detalhe (opcional)</span><input class="in" id="sjObsV" maxlength="150" value="${esc(r.obs || '')}" placeholder="Ex.: bateu no relógio da portaria 2"></label>
      ${r.mot ? `<p class="muted small m0">Resposta do líder: ${esc(r.mot)}${r.obs ? ' · ' + esc(r.obs) : ''}</p>` : ''}
      <p class="err" id="sjErr" role="alert" hidden></p><button type="button" class="btn pri sj-salvar" data-sjsalvar="1">Salvar e validar pela escala</button>`;
  };
  const paneHtml = c => {
    if (c === '#ESC') return paneEscala();
    const j = o.jus && o.jus.cod === c ? o.jus : {}; const t = lerTurno(); const sug = o.ponto && o.ponto.sugestao && o.ponto.sugestao.cod === c ? o.ponto.sugestao : null;
    let h = '';
    if (c === 'ATR') {
      const ch = j.chegada || (sug && sug.chegada) || '';
      h += `<div class="sj-lab">Que horas chegou?</div><div class="sj-hora"><input class="in" type="time" id="sjCheg" value="${esc(ch)}"><button type="button" class="btn sm" data-sjagora="sjCheg">Agora</button>${sug && sug.chegada ? '<span class="muted small">veio do ponto</span>' : ''}</div>
        <div class="g2eq"><label class="sel"><span>Entrada do turno</span><input class="in" type="time" id="sjTurno" value="${esc(t.ini || '')}"></label><label class="sel"><span>Minutos de atraso</span><input class="in" type="number" id="sjMin" min="1" max="720" inputmode="numeric" value="${j.min || ''}"></label></div><p class="sj-calc" id="sjCalc"></p>`;
    }
    if (c === 'SA') {
      h += `<div class="sj-lab">Que horas saiu?</div><div class="sj-hora"><input class="in" type="time" id="sjSai" value="${esc(j.saida || '')}"><button type="button" class="btn sm" data-sjagora="sjSai">Agora</button></div>
        <div class="g2eq"><label class="sel"><span>Fim do turno</span><input class="in" type="time" id="sjTurno" value="${esc(t.fim || '')}"></label><label class="sel"><span>Minutos antes do fim</span><input class="in" type="number" id="sjMin" min="1" max="720" inputmode="numeric" value="${j.min || ''}"></label></div><p class="sj-calc" id="sjCalc"></p>`;
    }
    if (c === 'HE') {
      const he = o.he || {}; const d = he.hed || {};
      h += `<div class="sj-lab">A pedido de quem?</div>${radios('sjHeo', [...Object.entries(o.heOrig).map(([v, n]) => ({ v, t: n })), { v: '', t: 'Não informar agora' }], he.orig || Object.keys(o.heOrig)[0])}
        <div class="g2eq"><label class="sel"><span>Início</span><input class="in" type="time" id="sjHeIni" value="${esc(d.ini || '')}"></label><label class="sel"><span>Fim</span><input class="in" type="time" id="sjHeFim" value="${esc(d.fim || '')}"></label></div>
        <label class="sel"><span>Motivo da hora extra</span><select class="in" id="sjHeMot">${o.motivosHE.map(m => `<option ${m === d.mot ? 'selected' : ''}>${esc(m)}</option>`).join('')}</select></label>
        <p class="sj-calc" id="sjCalc"></p><p class="muted small m0">O horário pode ficar para depois. Fim menor que o início = virou o dia.</p>`;
    }
    if (COM_ATE.includes(c) && dep.length) {
      h += `<div class="sj-lab">Até quando?</div>${radios('sjAte', [...opcoesAte(), { t: 'Outra data', v: 'outra' }], o.dt)}<input class="in" type="date" id="sjAteData" min="${dep[0]}" max="${dep[dep.length - 1]}" hidden>`;
    }
    if (COM_MOTIVO.includes(c)) {
      const ms = (o.motivos[c] || ['Outro']);
      h += `<div class="sj-lab">Motivo${c === 'ATR' || c === 'SA' ? '' : ' (pode ficar para depois)'}</div>${radios('sjMot', ms.map(m => ({ v: m, t: m })), j.mot || '')}
        <label class="sel"><span>Detalhe (opcional)</span><input class="in" id="sjObs" maxlength="300" value="${esc(j.obs || '')}" placeholder="${c === 'ATR' ? 'Ex.: ônibus da linha 12 quebrou' : c === 'FT' ? 'Ex.: avisou por telefone às 6h' : 'Escreva se precisar'}"></label>`;
      if ((c === 'ATR' || c === 'SA') && !o.varios && o.aoDeclaracao) h += `<label class="switch"><input type="checkbox" id="sjDecl" ${j.at ? 'checked disabled' : ''}><span>${j.at ? 'Declaração já anexada' : 'Trouxe declaração (anexar a foto ou o PDF depois de salvar)'}</span></label>`;
      const oc = !o.varios && o.ocorr ? o.ocorr(c) : null;
      if (oc) h += `<label class="switch"><input type="checkbox" id="sjOc"><span>Registrar também como ocorrência na ficha</span></label><label class="sel" id="sjOcBox" hidden><span>Tipo de ocorrência</span><select class="in" id="sjOcTipo">${oc.tipos.map(x => `<option>${esc(x)}</option>`).join('')}</select></label>`;
    }
    if (!o.varios && o.cobre && o.cobre(c) && o.subst) {
      h += `<div class="sel"><span>Quem cobre? (opcional)</span>${campoBusca('sjSub', o.subst.atual || '', o.subst.opcoes, { placeholder: 'Digite o nome do substituto', vazio: '—' })}</div>
        <div id="sjSubHe" hidden><p class="small m0">Está de folga pela escala: vira <b>hora extra</b>. A pedido de:</p>${radios('sjSubHeo', Object.entries(o.heOrig).map(([v, n]) => ({ v, t: n })), Object.keys(o.heOrig)[0])}</div>`;
    }
    const verbo = { ATR: 'atraso', SA: 'saída antecipada', HE: 'hora extra', FT: 'falta', ASO: 'ASO vencido', F: 'folga', TR: 'treinamento', AF: 'afastamento', AB: 'abono', SP: 'suspensão', DS: 'desligamento' }[c] || (NOMES_CODIGO[c] || c).toLowerCase();
    return `<div class="sj-pt">${chip(c, o.ok)} <b>${esc(NOMES_CODIGO[c] || c)}</b><span class="muted small"> · complete aqui mesmo</span></div>${h}<p class="err" id="sjErr" role="alert" hidden></p><button type="button" class="btn pri sj-salvar" data-sjsalvar="1">Salvar ${esc(verbo)}${o.varios ? ` (${o.varios})` : ''}${V ? ` e validar ${ladoDe(c) === 'ponto' ? 'pelo ponto' : ladoDe(c) === 'escala' ? 'pela escala' : ''}` : ''}</button>`;
  };
  const conta = () => {
    const out = $('sjCalc'); if (!out) return;
    if (sel === 'HE') { const a = $('sjHeIni').value, b = $('sjHeFim').value; const m = a && b ? ((+b.slice(0, 2) * 60 + +b.slice(3)) - (+a.slice(0, 2) * 60 + +a.slice(3)) + 1440) % 1440 || 1440 : 0; out.textContent = m ? `Total: ${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}` : ''; out.hidden = !m; return; }
    const t = $('sjTurno').value; const h = sel === 'ATR' ? $('sjCheg').value : $('sjSai').value;
    const m = sel === 'ATR' ? minutosAtraso(t, h) : minutosSaida(h, t);
    if (m) $('sjMin').value = String(m);
    out.textContent = m ? (sel === 'ATR' ? `${m} minutos de atraso (entrada ${t})` : `${m} minutos antes do fim (${t})`) : t ? '' : `Informe ${sel === 'ATR' ? 'a entrada' : 'o fim'} do turno para calcular os minutos`;
    out.hidden = !out.textContent;
  };
  const abrirPane = (c, pre) => {
    sel = c;
    sheetEl.querySelectorAll('[data-sj]').forEach(b => { b.classList.toggle('on', b.dataset.sj === c); b.classList.toggle('dim', b.dataset.sj !== c); });
    sheetEl.querySelectorAll('[data-sjval]').forEach(b => b.classList.toggle('on', (c === '#ESC' && b.dataset.sjval === 'escala') || (c !== '#ESC' && V && c === V.pontoCod && b.dataset.sjval === 'ponto')));
    const p = $('sjPane'); p.innerHTML = paneHtml(c); p.hidden = false;
    if (pre && pre.chegada && $('sjCheg')) $('sjCheg').value = pre.chegada;
    ['sjCheg', 'sjSai', 'sjTurno', 'sjHeIni', 'sjHeFim'].forEach(i => $(i) && $(i).addEventListener('input', conta)); if ($('sjCalc')) conta();
    const oc = $('sjOc'); if (oc) oc.addEventListener('change', () => { $('sjOcBox').hidden = !oc.checked; });
    p.querySelectorAll('input[name="sjAte"]').forEach(r => r.addEventListener('change', () => { $('sjAteData').hidden = r.value !== 'outra' || !r.checked; }));
    const sub = $('sjSub'); if (sub) { const mostra = () => { $('sjSubHe').hidden = !(sub.value && o.subst.viraHE(sub.value)); }; sub.addEventListener('change', mostra); mostra(); }
    setTimeout(() => p.scrollIntoView({ behavior: 'smooth', block: 'start' }), 30);
  };
  const lerDias = () => {
    const r = sheetEl.querySelector('input[name="sjAte"]:checked'); if (!r) return [o.dt];
    let ate = r.value; if (ate === 'outra') { ate = $('sjAteData').value; if (!ate || !dep.includes(ate)) throw new Error('Escolha a data final (até 30 dias).'); }
    return [o.dt, ...dep.filter(d => d <= ate)];
  };
  const salvar = async () => {
    if (sel === '#ESC') {
      const mot = (sheetEl.querySelector('input[name="sjMotV"]:checked') || {}).value || ''; const obs = (($('sjObsV') || {}).value || '').replace(/\s+/g, ' ').trim().slice(0, 150);
      if (!mot) throw new Error('Escolha por que o ponto está diferente.'); if (mot === 'Outro' && !obs) throw new Error('Em "Outro", escreva o detalhe.');
      return V.aoValidar('escala', { mot, obs });
    }
    const c = sel; const dias = lerDias(); const dados = {};
    const mot = (sheetEl.querySelector('input[name="sjMot"]:checked') || {}).value || '';
    const obs = (($('sjObs') || {}).value || '').replace(/\s+/g, ' ').trim().slice(0, 300);
    if (c === 'ATR' || c === 'SA') {
      const hora = (c === 'ATR' ? $('sjCheg') : $('sjSai')).value; const min = Math.round(+$('sjMin').value || 0);
      if (!mot && (hora || min || obs)) throw new Error('Escolha o motivo (pode ser "Sem justificativa").');
      guardarTurno(c === 'ATR' ? 'ini' : 'fim', $('sjTurno').value);
      if (mot) { dados.jus = { cod: c, mot, obs }; if (hora) dados.jus[c === 'ATR' ? 'chegada' : 'saida'] = hora; if (min > 0) dados.jus.min = min; }
    } else if (COM_MOTIVO.includes(c) && mot) dados.jus = { cod: c, mot, obs };
    if (dados.jus && dados.jus.mot === 'Outro' && !dados.jus.obs) throw new Error('Em "Outro", escreva o motivo no detalhe.');
    if (dados.jus && $('sjOc') && $('sjOc').checked) dados.jus.ocorr = $('sjOcTipo').value;
    if (!dados.jus && obs) throw new Error('Escolha o motivo para guardar o detalhe.');
    if (c === 'HE') {
      dados.heOrig = (sheetEl.querySelector('input[name="sjHeo"]:checked') || {}).value || '';
      const ini = $('sjHeIni').value, fim = $('sjHeFim').value;
      if (!!ini !== !!fim) throw new Error('Informe o início e o fim da hora extra (ou deixe os dois em branco).');
      if (ini) dados.hed = { ini, fim, int: 0, mot: $('sjHeMot').value, obs: '' };
    }
    const sub = $('sjSub'); if (sub && sub.value) { dados.sub = sub.value; dados.subHeo = (sheetEl.querySelector('input[name="sjSubHeo"]:checked') || {}).value || Object.keys(o.heOrig)[0]; }
    const decl = (c === 'ATR' || c === 'SA') && $('sjDecl') && $('sjDecl').checked && !$('sjDecl').disabled;
    if (decl && !dados.jus) throw new Error('Escolha o motivo antes de anexar a declaração.');
    await o.aoSalvar(c, dias, dados);
    if (V) await V.aoValidar(ladoDe(c), {});
    if (decl) setTimeout(() => o.aoDeclaracao(c, dados.jus), 350);
  };

  // ---- toques ----
  let segurou = false, tSeg = 0;
  const mostrarDica = c => { const d = $('sjDica'); if (!d) return; d.innerHTML = `${chip(c, o.ok)} <b>${esc(NOMES_CODIGO[c] || c)}:</b> ${esc(DICA[c] || '')}`; d.hidden = false; };
  sheetEl.addEventListener('pointerdown', e => { const b = e.target.closest('[data-sj]'); if (!b) return; segurou = false; clearTimeout(tSeg); tSeg = setTimeout(() => { segurou = true; mostrarDica(b.dataset.sj); if (navigator.vibrate) try { navigator.vibrate(12); } catch (x) { /* sem vibração */ } }, 500); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => sheetEl.addEventListener(ev, () => clearTimeout(tSeg)));
  sheetEl.addEventListener('contextmenu', e => { if (e.target.closest('[data-sj]')) e.preventDefault(); });
  $('scrim').onclick = async e => {
    e.stopPropagation();
    if (e.target.id === 'scrim' || e.target.closest('[data-sjfechar]')) return fechar();
    const t = e.target;
    const b = t.closest('[data-sj]');
    if (b) {
      if (segurou) { segurou = false; return; }
      const c = b.dataset.sj; if (navigator.vibrate) try { navigator.vibrate(8); } catch (x) { /* sem vibração */ }
      if (c === 'P') { fechar(); await o.aoSalvar('P', [o.dt], {}); if (V) V.aoValidar(ladoDe('P'), {}); return; }
      if (c === 'AT') { fechar(); return o.aoAtestado(ladoDe('AT')); }
      return abrirPane(c);
    }
    const vb = t.closest('[data-sjval]');
    if (vb && !vb.disabled) {
      if (vb.dataset.sjval === 'escala') return abrirPane('#ESC');
      const pc = V.pontoCod; if (pc === 'P') { fechar(); await o.aoSalvar('P', [o.dt], {}); V.aoValidar('ponto', {}); return; }
      if (pc === 'AT') { fechar(); return o.aoAtestado('ponto'); }
      return abrirPane(pc, o.ponto && o.ponto.sugestao && o.ponto.sugestao.cod === pc ? o.ponto.sugestao : null);
    }
    if (t.closest('[data-sjsug]')) { const s = o.ponto.sugestao; if (s.cod === 'P') { fechar(); return o.aoSalvar('P', [o.dt], {}); } return abrirPane(s.cod, s); }
    if (t.closest('[data-sjagora]')) { const i = $(t.closest('[data-sjagora]').dataset.sjagora); i.value = horaAgora(); conta(); return; }
    if (t.closest('[data-sjdicas]')) { sheetEl.classList.toggle('comdicas'); sheetEl.querySelectorAll('.sj-dica').forEach(x => { x.hidden = !sheetEl.classList.contains('comdicas'); }); return; }
    if (t.closest('[data-sjauto]')) { fechar(); return o.aoAuto(); }
    const x = t.closest('[data-sjx]'); if (x) { fechar(); return o.aoExtra(o.extras[+x.dataset.sjx].v); }
    if (t.closest('[data-sjsalvar]')) {
      const bt = t.closest('[data-sjsalvar]'); bt.disabled = true;
      try { await salvar(); fechar(); } catch (err) { const el = $('sjErr'); if (el) { el.textContent = (err && err.message) || String(err); el.hidden = false; } bt.disabled = false; }
    }
  };
  const f = sheetEl.querySelector('.sj-pres'); if (f) f.focus({ preventScroll: true });
}
