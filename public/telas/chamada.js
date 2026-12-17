// Chamada do turno: a Escala do dia simplificada do líder (Operação › Escala). Só hoje e só as pessoas que trabalham
// hoje nas áreas do líder, por turno. Cada pessoa tem Veio / Atrasou / Faltou; cada botão abre no máximo uma janela
// com tudo o que precisa (atestado com foto/PDF, hora que chegou, motivo, quem cobre). Hora extra tem botão próprio,
// numa janela só (quem, a pedido de quem, horário e quem está cobrindo). O envio ao RH só libera com todos marcados.
// A Escala completa (semana, rotas, mover de rota, filtros) continua a um toque ("Ver a escala completa").
// Contas: contas/chamada.js. Gravação: as mesmas da Escala do dia (situação, justificativa, cobertura, hora extra).
import { AREA_S, AUSENCIA } from '../contas/cal.js';
import { estadoChamada, resumoChamada, podeEnviarChamada, marcaVeio } from '../contas/chamada.js';
import { AUS_COBRIVEL } from '../contas/situacao.js';
import { MOTIVOS_JUS, pedirJus } from '../ui/presenca.js';
import { campoBusca } from '../ui/busca.js';
import { etiqueta } from '../ui/padrao.js';
import { abrirAtestado } from '../ui/atestado.js';
import { DB, TODAY, esc, title, $ } from '../nucleo/base.js';
import { ME, COLABS, SK, UI, isAdmin, perfil } from '../nucleo/estado.js';
import { acoes } from '../nucleo/acoes.js';
import { sitDia, folgaEscala, folgaNoDia, removerCobertura, cobertoPor, nomeDe, curto, turmaDe, desligadoNoDia, areasSitDe, HE_ORIG, SIT_NOME } from '../calc/presenca.js';
import { formSheet, sheet, toast } from '../ui/janelas.js';
import { render } from '../ui/shell.js';
import { ocorrOpc, salvarJus, horarioHE, MOTIVOS_HE, horasHE, textoHE } from './horas-justificativas.js';
import { estadoEf, podeEf } from '../contas/efetivo-dia.js';
import { editaAdm } from '../contas/acessos.js';
import { cardPontoLider } from './ponto-lider.js';
import { equipeCheckin, editaDia, PER_NOME, lancarEfetivo, pedirEnvioEf, opcoesSubst, aplicarCobertura, salvarJusAt, diasAt } from './efetivo.js';

const DIA_SEM = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const hojeTxt = () => { const [a, m, d] = TODAY.split('-'); return `${DIA_SEM[new Date(+a, +m - 1, +d).getDay()]}, ${d}/${m}`; };
const horaAgora = () => new Date().toTimeString().slice(0, 5);
const chave = c => c.id + '|' + TODAY;

// O líder abre direto na chamada; supervisor e acima abrem na escala completa (e chegam aqui pelo atalho).
export const temChamada = () => !!ME && equipeCheckin().length > 0;
export const modoChamada = () => temChamada() && (UI.eModo || (perfil('operacao') === 'lider' && !isAdmin() ? 'chamada' : 'completa')) === 'chamada';

// Grupos do dia (área × turno) com o estado de cada pessoa.
function grupos() {
  const ck = DB.sitExtraMes(TODAY.slice(0, 7)).ck || {};
  return equipeCheckin().map(g => {
    const ps = g.ps.map(x => ({ c: x.c, v: x.v, e: estadoChamada({ cod: DB.sit(chave(x.c)) || '', ck: ck[chave(x.c)] || '', grupoOk: g.ck }) }));
    return { ...g, ps, r: resumoChamada(ps.map(p => p.e)), ed: editaDia(g.a, TODAY) };
  });
}
// Resumo para o atalho na escala completa
export function faltamChamada() { return grupos().reduce((n, g) => n + (g.ed ? g.r.faltam : 0), 0); }

// Texto da etiqueta de quem já foi marcado
function rotuloMarcado(c, e) {
  const inf = DB.sitInfo(chave(c)); const j = inf.jus && inf.jus.cod === e.cod ? inf.jus : null;
  const cob = cobertoPor(c.id, TODAY);
  if (e.tipo === 'veio') return ['Veio', 'ok'];
  if (e.tipo === 'atrasou') return [`Atrasou${j && j.chegada ? ' · ' + j.chegada : ''}${j ? '' : ' · falta o motivo'}`, 'atencao'];
  if (e.tipo === 'faltou') return [`Faltou${j ? ' · ' + j.mot : ' · falta o motivo'}${cob ? ' · coberto por ' + curto(nomeDe(cob)) : ''}`, 'critico'];
  if (e.tipo === 'atestado') return [`Atestado${j && j.at ? '' : ' · falta lançar'}${cob ? ' · coberto por ' + curto(nomeDe(cob)) : ''}`, 'critico'];
  if (e.tipo === 'he') return [`Hora extra${inf.he ? ' · ' + HE_ORIG[inf.he] : ''}${inf.hed ? ' · ' + textoHE(inf.hed) : ''}`, 'info'];
  return [SIT_NOME[e.cod] || e.cod, 'neutro'];
}

export function vChamada() {
  const gs = grupos();
  const tot = gs.reduce((a, g) => ({ total: a.total + g.r.total, faltam: a.faltam + (g.ed ? g.r.faltam : 0) }), { total: 0, faltam: 0 });
  const marc = tot.total - tot.faltam; const pc = tot.total ? Math.round(marc / tot.total * 100) : 0;
  const topo = `<div class="card chtopo"><div class="body"><div class="chprog"><span class="chbig num">${marc}<small>/${tot.total}</small></span><div class="minw" style="flex:1"><b>${tot.faltam ? `Falta marcar ${tot.faltam} pessoa${tot.faltam === 1 ? '' : 's'}` : 'Todos marcados'}</b><div class="chbar" role="progressbar" aria-valuenow="${pc}" aria-valuemin="0" aria-valuemax="100"><b style="width:${pc}%"></b></div></div></div>
    <p class="muted small m0">${esc(hojeTxt())} · hoje · toque em <b>Veio</b>, <b>Atrasou</b> ou <b>Faltou</b> para cada pessoa</p></div></div>`;
  const cards = gs.map(g => {
    const turmas = [...new Set(g.ps.map(p => turmaDe(p.c)).filter(Boolean))].sort();
    const pend = g.ps.filter(p => !p.e.marcado), feitos = g.ps.filter(p => p.e.marcado);
    const linhaP = p => `<div class="chrow"><div class="minw"><b>${esc(title(p.c.nome))}</b><span class="muted small">${esc(p.c.rota)}</span></div>${g.ed ? `<div class="chbt"><button type="button" class="btn sm" data-act="chVeio" data-id="${esc(p.c.id)}">Veio</button><button type="button" class="btn sm" data-act="chAtr" data-id="${esc(p.c.id)}">Atrasou</button><button type="button" class="btn sm" data-act="chFalta" data-id="${esc(p.c.id)}">Faltou</button></div>` : ''}</div>`;
    const linhaF = p => { const [t, tom] = rotuloMarcado(p.c, p.e); return `<div class="chrow feito"><div class="minw"><b>${esc(title(p.c.nome))}</b> ${etiqueta(t, tom)}</div>${g.ed ? `<button type="button" class="btn ghost link" data-act="chMudar" data-id="${esc(p.c.id)}">mudar</button>` : ''}</div>`; };
    // Quem veio sem nada a mais fica resumido numa linha (toque para abrir)
    const veio = feitos.filter(p => p.e.tipo === 'veio'), outros = feitos.filter(p => p.e.tipo !== 'veio');
    return `<div class="card chcard"><header><h2>${esc(PER_NOME[g.per])} · ${esc(AREA_S[g.a] || g.a)}</h2><p>${turmas.length ? `turma ${esc(turmas.join(', '))} · ` : ''}${g.ps.length} pessoa${g.ps.length === 1 ? '' : 's'} hoje${g.ed ? '' : ' · dia validado pelo RH (somente leitura)'}</p></header>
      ${pend.length ? `<div class="chsec">Falta marcar · ${pend.length}</div>${pend.map(linhaP).join('')}${g.ed && pend.length > 1 ? `<div class="body pt0 chtodos"><button type="button" class="btn sm" data-ckok="${esc(g.a)}|${g.per}">Os outros ${pend.length} vieram</button></div>` : ''}` : ''}
      ${feitos.length ? `<div class="chsec">Já marcados · ${feitos.length}</div>${outros.map(linhaF).join('')}${veio.length ? `<details class="chveio"><summary>${veio.length} ${veio.length === 1 ? "veio" : "vieram"} · ver</summary>${veio.map(linhaF).join('')}</details>` : ''}` : ''}
    </div>`;
  }).join('');
  const he = gs.some(g => g.ed) ? `<button type="button" class="chhe" data-act="chHE">+ Alguém fez hora extra hoje?</button>` : '';
  // Envio ao RH por área: só libera com todos marcados (quem já enviou ainda pode reenviar depois de corrigir)
  const areas = [...new Set(gs.map(g => g.a))];
  const env = areas.map(a => {
    const doc = DB.efDia(SK, TODAY, a); const e = estadoEf(doc, TODAY, TODAY); const q = { lanca: editaDia(a, TODAY) || isAdmin(), valida: editaAdm(ME), admin: isAdmin() };
    const r = resumoChamada(gs.filter(g => g.a === a).flatMap(g => g.ps.map(p => p.e)));
    const pode = podeEf('enviado', doc, q);
    const bt = !pode ? '' : podeEnviarChamada(r) ? `<button type="button" class="btn pri chenv" data-act="chEnviar" data-ef="${esc(a)}">${doc && doc.st === 'enviado' ? 'Reenviar para o RH' : 'Enviar para o RH'}</button>` : `<button type="button" class="btn chenv" data-act="chIrFalta">Falta marcar ${r.faltam} para enviar</button>`;
    return `<div class="chenvl"><div class="row-gap"><b>${esc(AREA_S[a] || a)}</b>${etiqueta(e.nome, e.tom)}</div>${bt}</div>`;
  }).join('');
  return topo + cardPontoLider() + cards + he + `<div class="card efenvcard"><header><h2>Enviar para o RH</h2><p>O botão libera quando todos estiverem marcados. Depois que o RH valida, o dia fica travado.</p></header><div class="body stackcol">${env}</div></div>`
    + `<div class="body chlink"><button type="button" class="btn ghost link" data-act="chModo" data-m="completa">Ver a escala completa (semana, rotas, mover de rota)</button></div>`;
}

// Atalho na escala completa (supervisor ou líder que trocou de tela)
export function cardAtalhoChamada() {
  if (!temChamada()) return '';
  const n = faltamChamada();
  return `<div class="card chatalho"><div class="body row-between"><span><b>Chamada do turno de hoje</b><br><span class="muted small">${n ? `Falta marcar ${n} pessoa${n === 1 ? '' : 's'}` : 'Todos marcados'}</span></span><button type="button" class="btn sm${n ? ' pri' : ''}" data-act="chModo" data-m="chamada">Abrir a chamada</button></div></div>`;
}

const colabDe = id => COLABS.find(x => x.id === id);
const podeMexer = c => { if (!c) return false; if (!editaDia(c.area, TODAY)) { toast('Este dia já foi validado pelo RH. Para mudar, peça ao RH para reabrir o dia.'); return false; } return true; };
// Limpa o que era do lançamento anterior (justificativa de outro código, hora extra, quem cobre)
function limpar(c, cod) {
  const k = chave(c);
  if (!AUS_COBRIVEL.has(cod)) removerCobertura(c.id, TODAY);
  if (cod !== 'HE') { DB.setSitExtra('he', k, null); DB.setSitExtra('hed', k, null); }
  const j = DB.sitInfo(k).jus; if (j && j.cod !== cod) DB.setSitExtra('jus', k, null);
}

function marcarVeio(c) {
  const k = chave(c);
  limpar(c, 'P'); DB.setSit(k, folgaEscala(c, TODAY) ? 'P' : null);
  DB.setSitExtra('ck', k, marcaVeio(ME.uid, horaAgora()));
  DB.log(`${title(c.nome)} · chamada: veio em ${TODAY.slice(8)}/${TODAY.slice(5, 7)}`, 'operacao');
  render();
}

// Atrasou: marca o atraso e abre uma janela só (hora que chegou, minutos, motivo, observação)
function marcarAtraso(c) {
  const k = chave(c); const antes = DB.sitInfo(k).jus;
  limpar(c, 'ATR'); DB.setSit(k, 'ATR'); render();
  pedirJus({ formSheet, nome: title(c.nome), dt: TODAY, cod: 'ATR', atual: antes, ocorr: ocorrOpc(c, 'ATR'), salvar: j => salvarJus(c, [TODAY], j), depois: () => render() });
}

// Faltou: uma janela com "tem atestado?", motivo (sem atestado) e quem cobre (opcional).
// Com atestado, segue para o formulário do atestado (foto ou PDF, quantos dias) e grava tudo junto.
function marcarFalta(c) {
  const k = chave(c); const j0 = DB.sitInfo(k).jus; const oc = ocorrOpc(c, 'FT');
  const ms = MOTIVOS_JUS.FT;
  const html = `<p class="q m0"><b>Trouxe atestado?</b></p>
    <div class="mchips chat"><label class="mchip"><input type="radio" name="chAt" value="sim"><span>Sim, tem atestado</span></label><label class="mchip"><input type="radio" name="chAt" value="nao" checked><span>Não</span></label></div>
    <div id="chAtSim" hidden><p class="muted small m0">Ao salvar, abre o atestado para tirar a foto ou anexar o PDF e dizer quantos dias.</p></div>
    <div id="chAtNao"><label class="sel"><span>Motivo da falta</span><select class="in" id="chMot">${ms.map(m => `<option ${j0 && j0.cod === 'FT' && j0.mot === m ? 'selected' : ''}>${esc(m)}</option>`).join('')}</select></label>
      <label class="sel"><span>Observação (opcional)</span><input class="in" id="chObs" maxlength="300" placeholder="Ex.: avisou por telefone às 6h"></label>
      ${oc ? `<label class="switch"><input type="checkbox" id="chOc"><span>Registrar também como ocorrência na ficha</span></label><label class="sel" id="chOcBox" hidden><span>Tipo de ocorrência</span><select class="in" id="chOcTipo">${oc.tipos.map(t => `<option>${esc(t)}</option>`).join('')}</select></label>` : ''}</div>
    <div class="sel"><span>Alguém vai cobrir? (opcional)</span>${campoBusca('chSub', cobertoPor(c.id, TODAY), opcoesSubst(c, TODAY), { placeholder: 'Digite o nome de quem cobre', vazio: '—' })}</div>
    <div id="chSubHe" hidden><p class="small m0">Quem cobre está de folga: vira <b>hora extra</b>. A pedido de:</p><div class="mchips">${Object.entries(HE_ORIG).map(([v, n], i) => `<label class="mchip"><input type="radio" name="chHeo" value="${v}" ${i === 0 ? 'checked' : ''}><span>${n}</span></label>`).join('')}</div></div>`;
  formSheet(`${curto(title(c.nome))} faltou`, `${esc(hojeTxt())}`, html, 'Salvar', async () => {
    const sim = (document.querySelector('input[name="chAt"]:checked') || {}).value === 'sim';
    const sid = $('chSub').value; const heOrig = (document.querySelector('input[name="chHeo"]:checked') || {}).value || 'DIKMA';
    const cobrir = dias => { if (!sid) return; const { r, s, feitos } = aplicarCobertura(c, TODAY, dias, sid, heOrig); if (feitos.length) setTimeout(() => horarioHE({ ...s, id: r.id }, feitos, () => render(), r.k), 350); };
    if (sim) {
      // a falta só é gravada quando o atestado é salvo (cancelar o atestado não muda nada)
      setTimeout(() => abrirAtestado({ c, conj: SK, dt: TODAY, aoSalvar: (x, it) => {
        const dias = diasAt(it);
        dias.forEach(d => { const kk = c.id + '|' + d; DB.setSit(kk, 'AT'); DB.setSitExtra('he', kk, null); DB.setSitExtra('hed', kk, null); });
        salvarJusAt(c, dias, x); cobrir(dias);
        DB.log(`${title(c.nome)} · chamada: atestado${dias.length > 1 ? ` (${dias.length} dias)` : ''}`, 'operacao'); render();
      } }), 30);
      return;
    }
    const obs = ($('chObs').value || '').replace(/\s+/g, ' ').trim().slice(0, 300); const mot = $('chMot').value;
    if (mot === 'Outro' && !obs) throw new Error('Em "Outro", escreva o motivo na observação.');
    limpar(c, 'FT'); DB.setSit(k, 'FT');
    const j = { cod: 'FT', mot, obs }; if ($('chOc') && $('chOc').checked) j.ocorr = $('chOcTipo').value;
    salvarJus(c, [TODAY], j); cobrir([TODAY]);
    DB.log(`${title(c.nome)} · chamada: faltou`, 'operacao'); render();
  });
  const troca = () => { const sim = (document.querySelector('input[name="chAt"]:checked') || {}).value === 'sim'; $('chAtSim').hidden = !sim; $('chAtNao').hidden = sim; const b = document.querySelector('#fSheet [type=submit]'); if (b) b.textContent = sim ? 'Próximo: o atestado' : 'Salvar'; };
  document.querySelectorAll('input[name="chAt"]').forEach(i => i.addEventListener('change', troca));
  const ocb = $('chOc'); if (ocb) ocb.addEventListener('change', () => { $('chOcBox').hidden = !ocb.checked; });
  const mostrarHe = () => { const o = opcoesSubst(c, TODAY)().find(x => x.v === $('chSub').value); $('chSubHe').hidden = !(o && /vira hora extra/.test(o.tag)); };
  $('chSub').addEventListener('change', mostrarHe);
}

// Hora extra: uma janela só (quem, a pedido de quem, horário, motivo e quem está cobrindo)
function abrirHE() {
  const areas = areasSitDe(SK).filter(a => editaDia(a, TODAY));
  if (!areas.length) return toast('Hoje já foi validado pelo RH.');
  const doDia = COLABS.filter(c => areas.includes(c.area) && !desligadoNoDia(c, TODAY));
  const quem = () => doDia.map(c => { const x = sitDia(c, TODAY); const folga = folgaNoDia(x); const ja = x.v === 'HE';
    return { v: c.id, t: title(c.nome), d: c.rota, tag: ja ? '<span class="pill ext">já em hora extra</span>' : folga ? '<span class="pill neu">de folga hoje</span>' : AUSENCIA.has(x.v) ? `<span class="pill warn">${esc(SIT_NOME[x.v] || x.v)}</span>` : '<span class="pill ok">trabalhando</span>', ord: ja ? 2 : folga ? 0 : 1, k: [c.funcao, c.mat].filter(Boolean).join(' ') }; })
    .sort((a, b) => a.ord - b.ord || a.t.localeCompare(b.t));
  const ausentes = () => doDia.filter(c => { const x = sitDia(c, TODAY); return !x.auto && AUS_COBRIVEL.has(x.v); }).map(c => ({ v: c.id, t: title(c.nome), d: `${c.rota} · ${SIT_NOME[sitDia(c, TODAY).v] || ''}` }));
  const html = `<div class="sel"><span>Quem fez?</span>${campoBusca('heQuem', '', quem, { placeholder: 'Digite o nome', vazio: '—' })}</div>
    <p class="small m0"><b>A pedido de quem?</b></p><div class="mchips">${Object.entries(HE_ORIG).map(([v, n], i) => `<label class="mchip"><input type="radio" name="heOrigC" value="${v}" ${i === 0 ? 'checked' : ''}><span>${n}</span></label>`).join('')}</div>
    <div class="g2eq"><label class="sel"><span>Começou</span><input class="in" type="time" id="heCIni" required></label><label class="sel"><span>Terminou</span><input class="in" type="time" id="heCFim" required></label></div>
    <label class="sel"><span>Motivo</span><select class="in" id="heCMot">${MOTIVOS_HE.map(m => `<option>${esc(m)}</option>`).join('')}</select></label>
    <div class="sel"><span>Está cobrindo alguém? (opcional)</span>${campoBusca('heCob', '', ausentes, { placeholder: 'Quem faltou e ele está cobrindo', vazio: '—' })}</div>
    <p class="muted small m0">Quando o fim é menor que o início, conta como virada para o dia seguinte.</p>`;
  formSheet('Hora extra hoje', esc(hojeTxt()), html, 'Salvar hora extra', async () => {
    const id = $('heQuem').value; const c = colabDe(id); if (!c) throw new Error('Escolha da lista quem fez a hora extra.');
    const x = { ini: $('heCIni').value, fim: $('heCFim').value, int: 0, mot: $('heCMot').value, obs: '' };
    const h = horasHE(x); if (h == null) throw new Error('Informe a hora que começou e a que terminou.'); if (h > 16) throw new Error('Mais de 16 horas de hora extra num dia: confira o horário.');
    const orig = (document.querySelector('input[name="heOrigC"]:checked') || {}).value || 'DIKMA';
    const k = chave(c); limpar(c, 'HE');
    DB.setSit(k, 'HE'); DB.setSitExtra('he', k, orig); DB.setSitExtra('hed', k, { ...x, por: ME.uid, nome: ME.nome || ME.login || '', em: new Date().toISOString() });
    const aus = $('heCob').value; if (aus && aus !== id) { removerCobertura(aus, TODAY); DB.setSitExtra('cob', aus + '|' + TODAY, id); }
    DB.log(`${title(c.nome)} · hora extra ${TODAY.slice(8)}/${TODAY.slice(5, 7)} a pedido da ${HE_ORIG[orig]}${aus ? ` cobrindo ${title(nomeDe(aus))}` : ''}`, 'operacao');
    toast(`${curto(title(c.nome))}: hora extra salva`); render();
  });
}

// "mudar": as três opções da chamada e, para o resto (saída antecipada, treinamento...), a janela completa
function mudar(c) {
  const e = estadoChamada({ cod: DB.sit(chave(c)) || '' });
  sheet(title(c.nome), `${esc(hojeTxt())} · agora: <b>${esc(rotuloMarcado(c, e.marcado ? e : { tipo: 'veio' })[0])}</b>`, [
    { t: 'Veio', v: 'P' }, { t: 'Atrasou', v: 'ATR' }, { t: 'Faltou', v: 'FT' },
    ...(e.tipo === 'atrasou' || e.tipo === 'faltou' ? [{ t: e.tipo === 'atrasou' ? 'Corrigir o horário ou o motivo' : 'Corrigir o motivo', v: 'jus' }] : []),
    { t: 'Outras situações', d: 'Saída antecipada, treinamento, folga, abono…', v: 'mais' }
  ], o => {
    if (o.v === 'P') return marcarVeio(c);
    if (o.v === 'ATR') return marcarAtraso(c);
    if (o.v === 'FT') return marcarFalta(c);
    if (o.v === 'jus') { const cod = DB.sit(chave(c)); const j = DB.sitInfo(chave(c)).jus; return pedirJus({ formSheet, nome: title(c.nome), dt: TODAY, cod, atual: j, ocorr: j && j.ocorr ? null : ocorrOpc(c, cod), salvar: jj => salvarJus(c, [TODAY], jj), depois: () => render() }); }
    if (o.v === 'mais') return lancarEfetivo(chave(c));
  });
}

acoes.chVeio = (t, d) => { const c = colabDe(d.id); if (podeMexer(c)) marcarVeio(c); };
acoes.chAtr = (t, d) => { const c = colabDe(d.id); if (podeMexer(c)) marcarAtraso(c); };
acoes.chFalta = (t, d) => { const c = colabDe(d.id); if (podeMexer(c)) marcarFalta(c); };
acoes.chMudar = (t, d) => { const c = colabDe(d.id); if (podeMexer(c)) mudar(c); };
acoes.chHE = () => abrirHE();
acoes.chEnviar = (t, d) => pedirEnvioEf(d.ef, TODAY);
acoes.chModo = (t, d) => { UI.eModo = d.m === 'chamada' ? 'chamada' : 'completa'; render(); window.scrollTo(0, 0); };
acoes.chIrFalta = () => { const b = document.querySelector('[data-act="chVeio"]'); if (b) { b.scrollIntoView({ behavior: 'smooth', block: 'center' }); b.focus({ preventScroll: true }); } };
