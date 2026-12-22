// Dikma Gestão — lançar a presença de uma pessoa num dia. O MESMO jeito na Frequência (Administrativo)
// e no Efetivo diário (Operação): toque no dia → escolha a situação → escolha até quando vale.
// Quem chama decide onde grava (situacao, folha) e o que vem depois (substituto, hora extra).
import { NOMES_CODIGO, CODIGOS_LANC, JUS_CODS } from '../contas/situacao.js';
import { minutosAtraso, minutosSaida } from '../contas/janela-situacao.js';

const DIA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const dBR = s => `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}`;
const ddmm = s => `${s.slice(8, 10)}/${s.slice(5, 7)}`;
const diaSem = s => DIA[new Date(s + 'T12:00:00').getDay()];
const escH = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Justificativa de ausências e atrasos: o mesmo jeito no Efetivo diário e na Frequência.
// Situações que podem ser lançadas e as que pedem justificativa: saem da tabela única (situacao.js).
export { CODIGOS_LANC, JUS_CODS };
export const MOTIVOS_JUS = {
  FT: ['Sem justificativa', 'Problema de saúde', 'Problema familiar', 'Transporte', 'Compromisso pessoal', 'Outro'],
  SA: ['Problema de saúde', 'Consulta ou exame médico', 'Problema familiar', 'Liberado pela liderança', 'Compromisso pessoal', 'Sem justificativa', 'Outro'],
  ATR: ['Transporte / ônibus', 'Trânsito', 'Problema de saúde', 'Problema familiar', 'Compromisso pessoal', 'Sem justificativa', 'Outro'],
  AT: ['Atestado médico', 'Atestado odontológico', 'Acompanhamento de familiar', 'Declaração de comparecimento', 'Outro'],
  AF: ['Auxílio-doença (INSS)', 'Acidente de trabalho', 'Licença maternidade / paternidade', 'Outro'],
  AB: ['Abono do gestor', 'Banco de horas', 'Doação de sangue', 'Outro'],
  SP: ['Medida disciplinar', 'Outro'],
  TR: ['Integração', 'NR / segurança', 'Treinamento operacional', 'Outro']
};
// Texto curto: "Trânsito · chegou às 07:40 (40 min) · ônibus quebrou"
export const textoJus = j => (j && j.mot ? [j.mot, j.chegada ? `chegou às ${j.chegada}${j.min ? ` (${j.min} min)` : ''}` : j.saida ? `saiu às ${j.saida}${j.min ? ` (${j.min} min antes)` : ''}` : j.min ? `${j.min} min ${j.cod === 'SA' ? 'antes do fim do turno' : 'de atraso'}` : '', j.obs].filter(Boolean).join(' · ') : '');
// entrada e fim do turno usados por último neste aparelho (o sistema não sabe o horário de cada turno)
const TURNO = 'dk-turno-horario';
export const lerTurno = () => { try { return JSON.parse(localStorage.getItem(TURNO) || '{}') || {}; } catch (e) { return {}; } };
export const guardarTurno = (campo, v) => { if (!v) return; try { const t = lerTurno(); t[campo] = v; localStorage.setItem(TURNO, JSON.stringify(t)); } catch (e) { /* sem armazenamento */ } };
// Motivo em botões (o mesmo jeito da janela de situação)
export const chipsMotivo = (nome, lista, marcado) => `<div class="mchips">${lista.map(m => `<label class="mchip"><input type="radio" name="${nome}" value="${escH(m)}" ${m === marcado ? 'checked' : ''}><span>${escH(m)}</span></label>`).join('')}</div>`;
export const DICA_DETALHE = { ATR: 'Ex.: ônibus da linha 12 quebrou', SA: 'Ex.: saiu para levar o filho ao médico', FT: 'Ex.: avisou por telefone às 6h' };
// Formulário ÚNICO da justificativa (RH › Justificativas, Chamada e "corrigir" da Escala do dia): os mesmos campos e
// regras da janela de situação — motivo em botões, horário de chegada/saída com os minutos calculados pelo horário
// do turno, detalhe ("Outro" pede o detalhe) e, quando cabe, a ocorrência na ficha.
// o = { formSheet, nome, dt, cod, atual, salvar(j), depois() } — depois roda ao salvar ou ao fechar ("Agora não")
export function pedirJus(o) {
  const at = o.atual && o.atual.cod === o.cod ? o.atual : {}; const ms = MOTIVOS_JUS[o.cod] || ['Outro']; const t = lerTurno();
  const hora = o.cod === 'ATR' || o.cod === 'SA';
  const html = `<div class="sj-lab">Motivo</div>${chipsMotivo('jsMot', ms, at.mot || '')}
    ${o.cod === 'ATR' ? `<div class="g2eq"><label class="sel"><span>Que horas chegou?</span><input class="in" type="time" id="jsHora" value="${escH(at.chegada || '')}"></label><label class="sel"><span>Entrada do turno</span><input class="in" type="time" id="jsTurno" value="${escH(t.ini || '')}"></label></div>` : ''}
    ${o.cod === 'SA' ? `<div class="g2eq"><label class="sel"><span>Que horas saiu?</span><input class="in" type="time" id="jsHora" value="${escH(at.saida || '')}"></label><label class="sel"><span>Fim do turno</span><input class="in" type="time" id="jsTurno" value="${escH(t.fim || '')}"></label></div>` : ''}
    ${hora ? `<label class="sel"><span>${o.cod === 'ATR' ? 'Minutos de atraso' : 'Minutos antes do fim'}</span><input class="in" type="number" id="jsMin" min="1" max="720" inputmode="numeric" value="${at.min || ''}"></label><p class="sj-calc" id="jsCalc" hidden></p>` : ''}
    <label class="sel"><span>Detalhe ${o.cod === 'AT' ? '(quantos dias · não escreva o CID nem a doença)' : '(opcional; obrigatório em "Outro")'}</span><input class="in" id="jsObs" maxlength="300" placeholder="${escH(DICA_DETALHE[o.cod] || 'Escreva se precisar')}" value="${escH(at.obs || '')}"></label>
    ${o.ocorr ? `<label class="switch"><input type="checkbox" id="jsOc"><span>Registrar também como ocorrência na ficha</span></label><label class="sel" id="jsOcBox" hidden><span>Tipo de ocorrência</span><select class="in" id="jsOcTipo">${o.ocorr.tipos.map(x => `<option>${escH(x)}</option>`).join('')}</select></label>` : ''}
    <p class="muted small m0">Fica junto do lançamento e aparece na Escala do dia, na Frequência e nos resumos.</p>`;
  let salvo = false;
  const g = id => /** @type {HTMLInputElement} */ (document.getElementById(id));
  o.formSheet(`Justificativa · ${NOMES_CODIGO[o.cod] || o.cod}`, `${escH(o.nome)} · ${diaSem(o.dt)}, ${dBR(o.dt)}`, html, 'Salvar justificativa', async () => {
    const mot = (/** @type {HTMLInputElement|null} */ (document.querySelector('input[name="jsMot"]:checked')) || { value: '' }).value;
    if (!mot) throw new Error('Escolha o motivo (pode ser "Sem justificativa").');
    const j = { cod: o.cod, mot, obs: (g('jsObs').value || '').replace(/\s+/g, ' ').trim().slice(0, 300) };
    if (hora) { const h = g('jsHora').value, mi = Math.round(+g('jsMin').value || 0); if (h) j[o.cod === 'ATR' ? 'chegada' : 'saida'] = h; if (mi > 0) j.min = mi; guardarTurno(o.cod === 'ATR' ? 'ini' : 'fim', g('jsTurno').value); }
    if (j.mot === 'Outro' && !j.obs) throw new Error('Em "Outro", escreva o motivo no detalhe.');
    if (at.at) j.at = at.at; // declaração já anexada continua ligada
    if (g('jsOc') && g('jsOc').checked) j.ocorr = g('jsOcTipo').value;
    await o.salvar(j); salvo = true; if (o.depois) setTimeout(o.depois, 30);
  }, { cancelarTxt: 'Agora não', aoCancelar: () => { if (!salvo && o.depois) setTimeout(o.depois, 30); } });
  const oc = g('jsOc'); if (oc) oc.addEventListener('change', () => { g('jsOcBox').hidden = !oc.checked; });
  if (hora) {
    const conta = () => { const tu = g('jsTurno').value, h = g('jsHora').value; const m = o.cod === 'ATR' ? minutosAtraso(tu, h) : minutosSaida(h, tu); if (m) g('jsMin').value = String(m); const out = g('jsCalc'); out.textContent = m ? (o.cod === 'ATR' ? `${m} minutos de atraso (entrada ${tu})` : `${m} minutos antes do fim (${tu})`) : h && !tu ? `Informe ${o.cod === 'ATR' ? 'a entrada' : 'o fim'} do turno para calcular os minutos` : ''; out.hidden = !out.textContent; };
    ['jsHora', 'jsTurno'].forEach(i => g(i).addEventListener('input', conta)); if (!at.min) conta();
  }
}
// Chip colorido da situação (o mesmo da grade)
export const chipSit = (v, ok) => `<span class="sit ${v}">${v === 'P' ? ok || '✓' : v}</span>`;

// o = { sheet, nome, dt, atual: { v, auto, motivo }, codigos: ['P','F',...], linhaInfo, extras: [{ t, d, v, ic }],
//       depois: [datas seguintes que podem receber o mesmo código], fim: { t, v } (última opção do "até quando"),
//       aoEscolher(cod, datas), aoExtra(v), ok: ícone de presente, semAte: códigos que não perguntam "até quando" (AT: o atestado diz),
//       mesmoDepois: [datas seguidas, depois de dt, com o mesmo lançamento à mão] (para "Voltar ao automático" em vários dias) }
export function abrirLancamento(o) {
  const { sheet } = o; const at = o.atual || {};
  const agora = at.v ? `${NOMES_CODIGO[at.v] || at.v}${at.auto ? (at.motivo ? ` (${at.motivo})` : at.motivo === '' ? '' : ' (automático)') : ''}` : 'sem lançamento';
  const sub = `${diaSem(o.dt)}, ${dBR(o.dt)} · agora: <b>${agora}</b>${o.linhaInfo ? `<br>${o.linhaInfo}` : ''}`;
  const opts = [
    ...o.codigos.map(c => ({ t: NOMES_CODIGO[c] || c, v: c, ic: chipSit(c, o.ok), cur: !at.auto && at.v === c })),
    ...(!at.auto && at.v ? [{ t: 'Voltar ao automático', d: 'Pela escala, férias e presença padrão', v: '', larga: true, ic: '<span class="sit auto">↺</span>' }] : []),
    ...(o.extras || []).map(x => ({ ...x, larga: true }))
  ];
  sheet(o.nome, sub, opts, x => {
    if (navigator.vibrate) try { navigator.vibrate(8); } catch (e) { /* sem vibração */ }
    if (x.extra) return o.aoExtra && o.aoExtra(x.v);
    const cod = x.v; const dep = (o.depois || []);
    // presente e hora extra valem só no dia tocado (o comum); o resto pergunta até quando.
    // "Voltar ao automático" pergunta até quando só se o dia seguinte tem o mesmo lançamento (desfazer vários dias de uma vez).
    if (!cod && !(o.mesmoDepois && o.mesmoDepois.length)) return o.aoEscolher(cod, [o.dt]);
    if (cod === 'P' || cod === 'HE' || !dep.length || (o.semAte || []).includes(cod)) return o.aoEscolher(cod, [o.dt]);
    if (!cod) {
      // os dias seguidos com o mesmo lançamento à mão: "só este dia" ou "todos, até o último"
      const ult = o.mesmoDepois[o.mesmoDepois.length - 1], n = o.mesmoDepois.length + 1;
      return sheet('Voltar ao automático até quando?', `Lançamento à mão (${NOMES_CODIGO[at.v] || at.v}) a partir de ${diaSem(o.dt)}, ${dBR(o.dt)}`, [
        { t: 'Só este dia', d: `${diaSem(o.dt)}, ${ddmm(o.dt)}`, v: o.dt, ic: '<span class="sit auto">↺</span>' },
        { t: `Os ${n} dias seguidos`, d: `até ${diaSem(ult)}, ${ddmm(ult)}`, v: ult, ic: '<span class="sit auto">↺</span>' }
      ], y => o.aoEscolher('', [o.dt, ...o.mesmoDepois.filter(d => d <= y.v)]));
    }
    const passos = [2, 4, 6, 14, 29].filter(n => dep[n - 1]).map(n => ({ t: `${n + 1} dias`, d: `até ${diaSem(dep[n - 1])}, ${ddmm(dep[n - 1])}`, v: dep[n - 1] }));
    const fim = o.fim && dep.includes(o.fim.v) && !passos.some(p => p.v === o.fim.v) ? [{ t: o.fim.t, d: `${diaSem(o.fim.v)}, ${ddmm(o.fim.v)}`, v: o.fim.v }] : [];
    const ate = [{ t: 'Só este dia', d: `${diaSem(o.dt)}, ${ddmm(o.dt)}`, v: o.dt }, ...fim, ...passos].sort((a, b) => (a.v < b.v ? -1 : 1));
    sheet('Até quando?', `${NOMES_CODIGO[cod] || cod} a partir de ${diaSem(o.dt)}, ${dBR(o.dt)}`, ate.map(a => ({ ...a, ic: chipSit(cod, o.ok) })), y => {
      o.aoEscolher(cod, [o.dt, ...dep.filter(d => d <= y.v)]);
    });
  }, { grade: true });
}
