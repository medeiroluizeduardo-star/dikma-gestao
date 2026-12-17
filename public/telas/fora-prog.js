// Formulário "Incluir fora da programação" (Apontar): escolher o local e as atividades com busca, dizer o motivo,
// quem pediu, o horário, se é urgente e o que precisa ser feito. Também edita os detalhes de uma já incluída.
// As contas e o texto do resumo ficam em contas/fora-prog.js; a gravação em calc/atividades.js.
import { DAYS, add, ddmm } from '../contas/cal.js';
import { esc, title, $ } from '../nucleo/base.js';
import { PL } from '../nucleo/estado.js';
import { incluirForaVarias, detalhesFora } from '../calc/atividades.js';
import { MOTIVOS_FP, MAX_OBS_FP, montarDetalhesFP } from '../contas/fora-prog.js';
import { agruparLocais, mesmoLocal } from '../contas/execucao.js';
import { semAcento, filtrarLista, caixaBusca } from '../ui/busca.js';
import { formSheet, toast } from '../ui/janelas.js';
import { render } from '../ui/shell.js';

const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

// Campos do porquê (os mesmos para incluir e para editar). v = valores atuais (fp gravado) ou {}.
function camposDetalhes(v) {
  return `<fieldset class="fpf-bloco"><legend><span class="fpf-n">2</span> Por que fora da programação? <b class="obr" aria-hidden="true">*</b></legend>
    <div class="fpf-mot" role="radiogroup" aria-label="Motivo">${MOTIVOS_FP.map(m => `<label class="fpf-mo"><input type="radio" name="fpMot" value="${m.k}" ${v.mot === m.k ? 'checked' : ''}><span><b>${esc(m.t)}</b><small>${esc(m.d)}</small></span></label>`).join('')}</div>
    <div class="fpf-linha"><label class="sel"><span id="fpSolRot">Quem pediu</span><input class="in" id="fpSol" maxlength="60" autocomplete="off" placeholder="Ex.: Carlos (Arcelor)" value="${esc(v.sol || '')}"></label>
    <label class="sel fpf-hr"><span>Horário</span><input class="in" id="fpHr" type="time" value="${esc(v.hr || '')}"></label></div>
    <label class="fpf-urg"><input type="checkbox" id="fpUrg" ${v.urg ? 'checked' : ''}> <span><b>Urgente</b> · fazer o quanto antes</span></label></fieldset>
  <fieldset class="fpf-bloco"><legend><span class="fpf-n">3</span> O que precisa ser feito</legend>
    <textarea class="in" id="fpObs" aria-label="O que precisa ser feito" rows="3" maxlength="${MAX_OBS_FP}" placeholder="Ex.: limpar o carvão derramado na correia TC-12, perto da torre 3">${esc(v.obs || '')}</textarea>
    <p class="muted small m0"><span id="fpObsN">0</span> de ${MAX_OBS_FP} · <span id="fpObsDica">opcional, ajuda o líder a entender o serviço</span></p></fieldset>`;
}
const lerDetalhes = n => montarDetalhesFP({ n, mot: (document.querySelector('input[name=fpMot]:checked') || {}).value, sol: $('fpSol').value, hr: $('fpHr').value, urg: $('fpUrg').checked, obs: $('fpObs').value }, n != null);
// Liga os campos: contador do texto, e "Outro motivo" deixa o texto obrigatório.
function ligarDetalhes() {
  const t = $('fpObs'), n = $('fpObsN'), dica = $('fpObsDica');
  const at = () => {
    const mot = (document.querySelector('input[name=fpMot]:checked') || {}).value; const m = MOTIVOS_FP.find(x => x.k === mot) || {};
    if (n) n.textContent = t.value.length;
    if (dica) dica.textContent = m.pedeObs ? 'obrigatório para "Outro motivo"' : 'opcional, ajuda o líder a entender o serviço';
    const r = $('fpSolRot'); if (r) r.textContent = m.pedeQuem ? 'Quem pediu (recomendado)' : 'Quem pediu';
  };
  t.addEventListener('input', at); document.querySelectorAll('input[name=fpMot]').forEach(x => x.addEventListener('change', at)); at();
}

// Abre o formulário para incluir. local: abre já filtrado no local (botão dentro do checklist); pre: índices já marcados.
export function abrirFora(doc, k, rota, { local = null, pre = [] } = {}) {
  let opts = doc.ids.map((id, i) => ({ i, p: PL.get(id) })).filter(x => x.p && x.p.rota === rota && doc.d[x.i][k] === '_');
  if (local) opts = opts.filter(x => mesmoLocal(x.p.local, local));
  if (!opts.length) {
    toast(local ? 'Todas as atividades deste local já estão no dia' : 'Todas as atividades desta rota já estão programadas neste dia');
    return;
  }
  const grupos = agruparLocais(opts.map(x => ({ ...x, local: x.p.local })));
  const marcado = new Set(pre);
  const sozinho = grupos.length === 1;
  const lista = grupos.map((g, j) => {
    const nM = g.itens.filter(x => marcado.has(x.i)).length;
    return `<fieldset class="fpf-loc" data-grupo><legend><label><input type="checkbox" data-fploc="${j}" ${nM && nM === g.itens.length ? 'checked' : ''}> <b>${esc(g.local)}</b></label><small class="muted">${plural(g.itens.length, 'atividade', 'atividades')}</small></legend>
      ${g.itens.map(x => `<label class="fpf-at" data-k="${esc(semAcento([g.local, x.p.ativ, x.p.tipo, x.p.id].filter(Boolean).join(' ')))}"><input type="checkbox" name="fpAt" value="${x.i}" data-g="${j}" ${marcado.has(x.i) ? 'checked' : ''}><span>${esc(x.p.ativ)}<small>${x.p.tipo ? esc(title(x.p.tipo)) + ' · ' : ''}<span class="mono">${esc(x.p.id)}</span></small></span></label>`).join('')}</fieldset>`;
  }).join('');
  const html = `<div class="fpf">
    <fieldset class="fpf-bloco"><legend><span class="fpf-n">1</span> ${sozinho ? 'Quais atividades?' : 'Onde e quais atividades?'} <b class="obr" aria-hidden="true">*</b></legend>
      ${opts.length > 6 ? caixaBusca('fpBusca', '', 'Buscar local ou atividade') : ''}
      <div class="fpf-lista" id="fpLista">${lista}<p class="muted small m0" data-vazio hidden>Nada encontrado. Tente outra palavra.</p></div>
      <p class="muted small m0 fpf-cont" id="fpCont" aria-live="polite"></p></fieldset>
    ${camposDetalhes({})}
    <p class="muted small m0">Entra no dia como <b>a fazer</b>. Quem abrir a atividade vê o motivo e os detalhes; o líder aponta se foi feita.</p></div>`;
  formSheet('Incluir fora da programação', `${esc(rota)} · ${DAYS[k]} ${ddmm(add(doc.ini, k))}${local ? `<br>Local: <b>${esc(local)}</b>` : ''}`, html, 'Incluir', async () => {
    const is = [...document.querySelectorAll('input[name=fpAt]:checked')].map(x => +x.value);
    const r = lerDetalhes(is.length); if (r.erro) throw new Error(r.erro);
    const n = incluirForaVarias(doc, is, k, r.info);
    if (!n) throw new Error('Nenhuma atividade incluída: confira se ainda estão fora do dia.');
    toast(`${n === 1 ? '1 atividade incluída' : `${n} atividades incluídas`} fora da programação · agora é só apontar`);
    setTimeout(render, 0);
  });
  // Liga a lista: busca, marcar o local inteiro, contador e o texto do botão.
  const raiz = $('fpLista'); const btn = document.querySelector('#fSheet [type=submit]');
  const atualizar = () => {
    const sel = [...raiz.querySelectorAll('input[name=fpAt]:checked')];
    raiz.querySelectorAll('[data-fploc]').forEach(c => { const fs = raiz.querySelectorAll(`input[data-g="${c.dataset.fploc}"]`); const m = [...fs].filter(x => x.checked).length; c.checked = m > 0 && m === fs.length; c.indeterminate = m > 0 && m < fs.length; });
    const nLoc = new Set(sel.map(x => x.dataset.g)).size;
    $('fpCont').textContent = sel.length ? `${plural(sel.length, 'atividade escolhida', 'atividades escolhidas')}${nLoc > 1 ? ` em ${nLoc} locais` : ''}` : 'Marque uma ou mais atividades.';
    if (btn) btn.textContent = sel.length > 1 ? `Incluir ${sel.length} atividades` : 'Incluir';
  };
  raiz.addEventListener('change', e => {
    const c = e.target.closest('[data-fploc]');
    if (c) raiz.querySelectorAll(`input[data-g="${c.dataset.fploc}"]`).forEach(x => { if (!x.closest('[hidden]')) x.checked = c.checked; });
    atualizar();
  });
  const b = $('fpBusca'); if (b) b.addEventListener('input', () => filtrarLista(raiz, b.value));
  // um local só e uma atividade só: já vem marcada
  if (opts.length === 1) raiz.querySelector('input[name=fpAt]').checked = true;
  atualizar(); ligarDetalhes();
  if (b) b.focus();
}

// Editar os detalhes (motivo, quem pediu...) de uma atividade já incluída fora da programação.
export function editarFora(doc, i, k) {
  const p = PL.get(doc.ids[i]); const fp = (doc.fp || {})[doc.ids[i] + '|' + k]; if (!p || !fp) return;
  const v = typeof fp === 'object' ? fp : {};
  formSheet('Fora da programação', `<b>${esc(p.ativ)}</b><br>${esc(p.local)} · ${esc(p.rota)} · ${DAYS[k]} ${ddmm(add(doc.ini, k))}`, `<div class="fpf">${camposDetalhes(v).replace('<span class="fpf-n">2</span> ', '').replace('<span class="fpf-n">3</span> ', '')}</div>`, 'Salvar', async () => {
    const r = lerDetalhes(null); if (r.erro) throw new Error(r.erro);
    detalhesFora(doc, i, k, r.info);
  });
  ligarDetalhes();
}
