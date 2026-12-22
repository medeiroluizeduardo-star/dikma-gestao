// Dikma Gestão — formulário ÚNICO da hora extra. O mesmo em todas as telas que lançam hora extra:
// janela de situação (Escala do dia e Frequência), Chamada do líder ("Hora extra hoje") e RH › Horas extras.
// Mesmos campos (a pedido de quem, início, fim, intervalo, motivo, observação, onde foi feita com a autorização e,
// em "Mais detalhes", o equipamento) e as mesmas regras. Quem chama decide onde grava (situacao.he e situacao.hed).
import { SETS, AREA_S, SET_KEYS, areasDoSet, setDaArea } from '../contas/cal.js';
import { esc, title, $ } from '../nucleo/base.js';

export const MOTIVOS_HE = ['Cobertura de ausência', 'Demanda operacional', 'Parada ou emergência', 'Limpeza ou serviço programado', 'Treinamento', 'Outro'];
export const LIMITE_HE = 16; // horas num dia
const minDe = t => { const m = /^(\d{1,2}):(\d{2})$/.exec(t || ''); return m ? +m[1] * 60 + +m[2] : null; };
// Horas da hora extra (fim menor que o início = virou o dia), descontado o intervalo
export const horasHE = d => { if (!d) return null; const a = minDe(d.ini), b = minDe(d.fim); if (a == null || b == null) return null; const t = ((b - a + 1440) % 1440 || 1440) - (+d.int || 0); return t > 0 ? Math.round(t / 6) / 10 : null; };
export const fmtH = h => (h == null ? '—' : `${Math.floor(h)}h${String(Math.round((h % 1) * 60)).padStart(2, '0')}`);
// Quem autoriza hora extra em outra área (resposta P5 do plano de 17/12: "os dois e eu"): os dois supervisores juntos ou o gestor.
export const AUT_HE = [['so', 'Supervisor da área de origem'], ['sd', 'Supervisor da área de destino'], ['g', 'Gestor / administrador']];
export const autHEOk = q => q.includes('g') || (q.includes('so') && q.includes('sd'));
// Áreas onde a hora extra pode ter sido feita (todas as da Coqueria e da Sinter, menos a da própria pessoa).
const areasHE = propria => SET_KEYS.flatMap(k => areasDoSet(k)).filter((a, i, l) => a && a !== propria && l.indexOf(a) === i);
const nomeArea = a => AREA_S[a] || title(a || '');

/**
 * HTML dos campos. o = { p: prefixo dos ids, d: hed atual, orig: a pedido de (undefined = novo), heOrig: { DIKMA: 'Dikma', ... },
 *   area: área da pessoa (quando se sabe), semHorario: o horário pode ficar para depois }
 */
export function camposHE(o) {
  const p = o.p; const d = o.d || {}; const ks = Object.keys(o.heOrig || {});
  const ehOutro = d.mot && !MOTIVOS_HE.includes(d.mot); // registros antigos com o motivo escrito à mão
  const marcado = o.orig === undefined || o.orig === null ? ks[0] : o.orig;
  const orig = [...ks.map(v => [v, o.heOrig[v]]), ['', 'Não informar agora']];
  return `<div class="sel"><span>A pedido de quem?</span><div class="mchips">${orig.map(([v, t]) => `<label class="mchip"><input type="radio" name="${p}Orig" value="${esc(v)}" ${v === marcado ? 'checked' : ''}><span>${esc(t)}</span></label>`).join('')}</div></div>
    <div class="g2eq"><label class="sel"><span>Início</span><input class="in" type="time" id="${p}Ini" value="${esc(d.ini || '')}"></label><label class="sel"><span>Fim</span><input class="in" type="time" id="${p}Fim" value="${esc(d.fim || '')}"></label></div>
    <label class="sel"><span>Intervalo (minutos, se houve)</span><input class="in" type="number" id="${p}Int" min="0" max="240" step="5" inputmode="numeric" value="${+d.int || 0}"></label>
    <p class="hetot" id="${p}Tot" role="status"></p>
    <label class="sel"><span>Motivo</span><select class="in" id="${p}Mot">${MOTIVOS_HE.map(m => `<option ${m === (ehOutro ? 'Outro' : d.mot || MOTIVOS_HE[0]) ? 'selected' : ''}>${esc(m)}</option>`).join('')}</select></label>
    <label class="sel"><span>Observação (opcional; obrigatória em "Outro")</span><input class="in" id="${p}Obs" maxlength="200" placeholder="Ex.: cobriu a falta do turno da noite na DG1" value="${esc(ehOutro ? d.mot : d.obs || '')}"></label>
    <label class="sel"><span>Onde foi feita</span><select class="in" id="${p}ExA"><option value="">Na própria área${o.area ? ` (${esc(nomeArea(o.area))})` : ''}</option>${areasHE(o.area).map(a => `<option value="${esc(a)}" ${a === d.exA ? 'selected' : ''}>${esc(nomeArea(a))}${o.area && setDaArea(a) !== setDaArea(o.area) && SETS[setDaArea(a)] ? ` · ${esc(SETS[setDaArea(a)].curto)}` : ''}</option>`).join('')}</select></label>
    <div id="${p}ExBox" ${d.exA ? '' : 'hidden'}><fieldset class="sel he-aut"><legend>Quem autorizou (supervisores das duas áreas ou o gestor)</legend>${AUT_HE.map(([v, t]) => `<label class="chk"><input type="checkbox" class="${p}AutQ" value="${v}" ${(d.autQ || []).includes(v) ? 'checked' : ''}> ${t}</label>`).join('')}</fieldset>
    <label class="sel"><span>Nome de quem autorizou</span><input class="in" id="${p}Aut" maxlength="80" placeholder="Ex.: supervisor do Pátio e supervisor da Bateria" value="${esc(d.aut || '')}"></label>
    <label class="sel"><span>Justificativa da transferência de custo</span><input class="in" id="${p}Jt" maxlength="200" placeholder="Ex.: reforço no Final do Pátio na descarga extra" value="${esc(d.jt || '')}"></label>
    <p class="muted small m0">Se a área for de outro conjunto (Pátio × Bateria), as horas vão para a medição de lá.</p></div>
    <details class="he-mais" ${d.eq ? 'open' : ''}><summary>Mais detalhes (equipamento)</summary><label class="sel"><span>Equipamento (se usou)</span><input class="in" id="${p}Eq" maxlength="20" placeholder="Ex.: DKMP25003" value="${esc(d.eq || '')}"></label></details>
    <p class="muted small m0">${o.semHorario ? 'O horário pode ficar para depois (fica "sem horário" no RH). ' : ''}Fim menor que o início = virou o dia. Limite de ${LIMITE_HE} h num dia.</p>`;
}

// Liga a conta do total e o quadro de autorização (chamar depois de pôr o HTML na tela)
export function ligarHE(p) {
  const conta = () => { const t = $(p + 'Tot'); if (!t) return; const a = $(p + 'Ini').value, b = $(p + 'Fim').value; const h = horasHE({ ini: a, fim: b, int: $(p + 'Int').value }); t.innerHTML = h == null ? (a || b ? 'Informe o início e o fim' : '') : `Total: <b>${fmtH(h)}</b>${h > LIMITE_HE ? ` · confira, passou de ${LIMITE_HE} h` : ''}`; t.hidden = !t.innerHTML; };
  [p + 'Ini', p + 'Fim', p + 'Int'].forEach(i => $(i) && $(i).addEventListener('input', conta)); conta();
  const ex = $(p + 'ExA'); if (ex) ex.addEventListener('change', () => { $(p + 'ExBox').hidden = !ex.value; });
}

/**
 * Lê e confere os campos. Devolve { orig, hed } (hed = null quando o horário ficou para depois). Lança Error com a mensagem.
 * o = { area: área da pessoa, semHorario: aceita início e fim em branco }
 */
export function lerHE(p, o = {}) {
  const orig = (document.querySelector(`input[name="${p}Orig"]:checked`) || {}).value || '';
  const ini = $(p + 'Ini').value, fim = $(p + 'Fim').value;
  let exA = $(p + 'ExA').value || ''; if (exA && exA === o.area) exA = '';
  if (!ini && !fim) {
    if (!o.semHorario) throw new Error('Informe o início e o fim da hora extra.');
    if (exA) throw new Error('Hora extra em outra área: informe o início e o fim.');
    return { orig, hed: null };
  }
  if (!ini || !fim) throw new Error('Informe o início e o fim da hora extra' + (o.semHorario ? ' (ou deixe os dois em branco).' : '.'));
  const x = { ini, fim, int: Math.max(0, Math.min(240, Math.round(+$(p + 'Int').value || 0))), mot: $(p + 'Mot').value, obs: ($(p + 'Obs').value || '').replace(/\s+/g, ' ').trim().slice(0, 200) };
  if (x.mot === 'Outro' && !x.obs) throw new Error('Em "Outro", escreva o motivo na observação.');
  const h = horasHE(x); if (h == null) throw new Error('O intervalo é maior que a hora extra: confira o horário.');
  if (h > LIMITE_HE) throw new Error(`Mais de ${LIMITE_HE} horas de hora extra num dia: confira o horário.`);
  const eq = (($(p + 'Eq') || {}).value || '').trim().toUpperCase().slice(0, 20); if (eq) x.eq = eq;
  if (exA) {
    Object.assign(x, { exA, exK: setDaArea(exA) || '', aut: ($(p + 'Aut').value || '').trim().slice(0, 80), jt: ($(p + 'Jt').value || '').trim().slice(0, 200) });
    x.autQ = [...document.querySelectorAll(`.${p}AutQ:checked`)].map(e => /** @type {HTMLInputElement} */ (e).value);
    if (!autHEOk(x.autQ)) throw new Error('A hora extra em outra área precisa da autorização dos dois supervisores (origem e destino) ou do gestor.');
    if (!x.aut) throw new Error('Informe o nome de quem autorizou.');
    if (!x.jt) throw new Error('Informe a justificativa da transferência de custo.');
  }
  return { orig, hed: x };
}
