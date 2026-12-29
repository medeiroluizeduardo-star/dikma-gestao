// Dikma Gestão — contas do cadastro do RH (sem tela), usadas por RH › Colaboradores (telas/colaboradores.js):
// unidade (Coqueria, Sinter, Alto Forno), cadastro completo, prazos da experiência (45 + 45 dias), desligamento com
// motivo e a linha do tempo da ficha (admissão, trocas de turma, férias, desligamento e cada alteração gravada do cadastro).
import { resumoFeriasPessoa } from './ferias.js';

export const UNIDADES = ['Coqueria', 'Sinter', 'Alto Forno'];
const semAc = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();

// Unidade da pessoa: a escolhida na ficha (campo un); sem escolha, Sinter e Alto Forno pela área de atuação ou pela
// Área/Setor do RH, e o resto é Coqueria.
export function unidadeDe(c, area = '') {
  if (c && UNIDADES.includes(c.un)) return c.un;
  const t = `${semAc(area)} | ${semAc(c && c.setor)} | ${semAc(c && c.subsetor)}`;
  if (/SINTER/.test(t)) return 'Sinter';
  if (/ALTO\s*FORNO/.test(t)) return 'Alto Forno';
  return 'Coqueria';
}

// Cadastro completo: o que falta na ficha (dados que o RH controla). extra = { lider } quando o líder vem de outro lugar.
export const CAMPOS_CADASTRO = [['matArc', 'Matrícula Arcelor'], ['adm', 'Admissão'], ['funcao', 'Função'], ['setor', 'Área (RH)'], ['turma', 'Turma / turno'], ['lider', 'Líder imediato']];
// Desejáveis: aparecem no que falta, mas não deixam o cadastro "incompleto" (a Matrícula Arcelor chega depois da admissão).
export const CAMPOS_DESEJAVEIS = new Set(['matArc']);
/** Só o que falta e é obrigatório. @param {any} c */
export const cadastroFaltaObrig = c => CAMPOS_CADASTRO.filter(([k]) => !CAMPOS_DESEJAVEIS.has(k) && !String((c && c[k]) || '').trim()).map(([, t]) => t);
export function cadastroFalta(c) {
  return CAMPOS_CADASTRO.filter(([k]) => !String((c && c[k]) || '').trim()).map(([, t]) => t);
}
// Campo "Unidade" dos formulários da ficha (vazio = automática, pela área).
export function campoUnidade(id, c, area = '') {
  const auto = unidadeDe({ ...(c || {}), un: '' }, area);
  const o = (v, t) => `<option value="${v}" ${(c && c.un || '') === v ? 'selected' : ''}>${t}</option>`;
  return `<label class="sel"><span>Unidade</span><select class="in" id="${id}">${o('', `Automática (${auto})`)}${UNIDADES.map(u => o(u, u)).join('')}</select></label>`;
}
export const cadastroPct = c => Math.round(100 * (CAMPOS_CADASTRO.length - cadastroFalta(c).length) / CAMPOS_CADASTRO.length);

// Experiência: 1º período termina no 45º dia e o 2º no 90º (contando o dia da admissão).
const somar = (s, n) => { const d = new Date(s + 'T12:00:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
const dias = (a, b) => Math.round((+new Date(b + 'T12:00:00') - +new Date(a + 'T12:00:00')) / 864e5);
export function experiencia(c, hoje) {
  if (!c || !c.adm || (c.dem && c.dem <= hoje)) return null;
  const fim1 = somar(c.adm, 44), fim2 = somar(c.adm, 89);
  if (fim2 < hoje) return null;
  const prox = fim1 >= hoje ? fim1 : fim2;
  return { fim1, fim2, prox, periodo: fim1 >= hoje ? 1 : 2, faltam: dias(hoje, prox) };
}
// Vence (1º ou 2º período) nos próximos dias.
export const experienciaVence = (c, hoje, n = 15) => { const e = experiencia(c, hoje); return !!e && e.faltam <= n; };

// Desligamento: motivo (gravado na ficha como demMot).
export const MOTIVOS_DEM = ['Pedido de demissão', 'Dispensa sem justa causa', 'Dispensa por justa causa', 'Fim do contrato de experiência', 'Fim do contrato / obra', 'Acordo entre as partes', 'Transferência', 'Outro'];
export const desligadoNoMes = (c, mes) => !!(c && c.dem && c.dem.slice(0, 7) === mes);
export const admitidoNoMes = (c, mes) => !!(c && c.adm && c.adm.slice(0, 7) === mes);

// Histórico da ficha (29/12/2026, pedido do Eduardo: "linha do tempo com o histórico completo das alterações"). Cada
// gravação do cadastro compara a ficha antes e depois e guarda o que mudou em fichahist/{id}
// { at, uid, nome, mat, pessoa, ori, mud: [{ c, de, para }] } (nucleo/data.js › fichaHist). Só valores do cadastro:
// dados pessoais (CPF, endereço...) ficam fora.
export const CAMPOS_HIST = {
  nome: 'Nome', funcao: 'Função', area: 'Área de atuação', rota: 'Rota', regime: 'Regime', escala: 'Escala (Equipamentos)', turmaOp: 'Turma 4x4 (Equipamentos)',
  turma: 'Turma / turno', lider: 'Líder imediato', setor: 'Área (RH)', subsetor: 'Setor (RH)', un: 'Unidade', matArc: 'Matrícula Arcelor', matPonto: 'Matrícula do ponto',
  adm: 'Admissão', dem: 'Demissão', demMot: 'Motivo do desligamento', intAnt: 'Integração anterior ao sistema',
  // férias (ferias/{id}): prefixo f_
  f_inicio: 'Início das férias', f_dias: 'Dias de férias', f_termino: 'Término das férias', f_retorno: 'Retorno das férias', f_limite: 'Data limite das férias',
  f_mesPlanejado: 'Mês planejado das férias', f_avisoEm: 'Aviso de férias entregue em', f_substituto: 'Substituto / observação das férias', f_horario: 'Horário (férias)', f_st: 'Situação das férias',
  // dados pessoais (dpessoais): prefixo dp_, só o nome do campo (o valor não vai para o histórico, LGPD)
  dp_cpf: 'CPF', dp_tel: 'Telefone', dp_end: 'Endereço', dp_rotaOn: 'Rota de ônibus',
};
const CAMPOS_FER = ['inicio', 'dias', 'termino', 'retorno', 'limite', 'mesPlanejado', 'avisoEm', 'substituto', 'horario', 'st'];
/** Férias: o que mudou num período (antes = null: novo; depois = null: excluído). Campos com prefixo f_. */
export function mudancasFerias(antes, depois) {
  if (antes && !depois) return [{ c: '_ferias', de: [antes.inicio, antes.termino].filter(Boolean).join(' a '), para: 'excluídas' }];
  const out = antes ? [] : [NOVO];
  for (const k of CAMPOS_FER) { const de = txtHist(antes && antes[k]), para = txtHist(depois && depois[k]); if (de !== para) out.push({ c: 'f_' + k, de, para }); }
  return out.length === 1 && !antes ? [] : out;
}
/** Dados pessoais: só QUAIS campos mudaram (de/para vazios: o valor não fica no histórico). */
export function mudancasDP(antes, depois) {
  return ['cpf', 'tel', 'end', 'rotaOn'].filter(k => txtHist(antes && antes[k]) !== txtHist(depois && depois[k])).map(k => ({ c: 'dp_' + k, de: '', para: '' }));
}
const IGNORA_HIST = new Set(['mat', 'escHist', 'atualizadoPor', 'atualizadoEm']);
const NOVO = { c: '_novo', de: '', para: 'cadastro' };   // marca de registro novo (cadastro ou férias), fica fora do texto
const txtHist = v => (v === true ? 'Sim' : v === false ? 'Não' : v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v)).slice(0, 200);
/** O que mudou entre duas versões da ficha: [{ c, de, para }] (c = campo). antes = null: cadastro novo. */
export function mudancasFicha(antes, depois) {
  const a = antes || {}, d = depois || {}, out = [];
  const chaves = [...Object.keys(CAMPOS_HIST), ...new Set([...Object.keys(a), ...Object.keys(d)].filter(k => !(k in CAMPOS_HIST)))];
  for (const k of chaves) {
    if (IGNORA_HIST.has(k) || k.startsWith('_')) continue;
    const de = txtHist(a[k]), para = txtHist(d[k]);
    if (de !== para && !(k === 'intAnt' && !de && para === 'Não') && !(k === 'intAnt' && de === 'Não' && !para)) out.push({ c: k, de, para });
  }
  return out.slice(0, 40);
}
/** Compara duas listas de fichas (pela matrícula Dikma): [{ mat, pessoa, mud, novo, saiu }] de quem mudou. */
export function mudancasFichas(antes, depois) {
  const m = new Map((antes || []).map(c => [String(c.mat), c])), out = [], vistos = new Set();
  for (const c of depois || []) {
    const k = String(c.mat); vistos.add(k); const o = m.get(k);
    const mud = mudancasFicha(o || null, c);
    if (mud.length) out.push({ mat: k, pessoa: c.nome || (o && o.nome) || '', mud: o ? mud : [NOVO, ...mud].slice(0, 40), novo: !o });
  }
  for (const [k, o] of m) if (!vistos.has(k)) out.push({ mat: k, pessoa: o.nome || '', mud: [{ c: '_ficha', de: 'cadastrada', para: 'excluída' }], saiu: true });
  return out;
}
const dBRc = s => (/^\d{4}-\d{2}-\d{2}$/.test(s) ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : s);
/** Um campo mudado em texto: "Função: EXECUTANTE → LÍDER". */
export function textoMudanca(x) {
  if (x.c === '_ficha') return `Ficha ${x.para}`;
  if (x.c === '_ferias') return `Férias excluídas${x.de ? ' (' + x.de.split(' a ').map(dBRc).join(' a ') + ')' : ''}`;
  if (x.c.startsWith('dp_')) return `${CAMPOS_HIST[x.c] || x.c} alterado`;
  const r = CAMPOS_HIST[x.c] || x.c;
  const v = s => (s ? dBRc(s) : '—');
  return `${r}: ${v(x.de)} → ${v(x.para)}`;
}
// Título do evento pelo que mudou (o mais importante primeiro).
function tituloHist(h) {
  const cs = new Set((h.mud || []).map(x => x.c));
  if (cs.has('_ficha')) return 'Ficha excluída';
  if (cs.has('_ferias')) return 'Férias excluídas';
  if ([...cs].some(c => c.startsWith('f_'))) return cs.has('_novo') ? 'Férias programadas' : 'Férias reprogramadas';
  if ([...cs].every(c => c.startsWith('dp_'))) return 'Dados pessoais alterados';
  if (h.novo || cs.has('_novo')) return 'Cadastro no sistema';
  if (cs.has('dem') && (h.mud.find(x => x.c === 'dem') || {}).para) return 'Desligamento registrado';
  if (cs.has('funcao')) return 'Mudança de função';
  if (cs.has('area') || cs.has('rota')) return 'Mudança de área ou rota';
  if (cs.has('lider')) return 'Troca de líder';
  if (cs.has('turma') || cs.has('regime') || cs.has('escala') || cs.has('turmaOp')) return 'Troca de turma ou escala';
  return 'Alteração cadastral';
}
const diaHist = at => { const d = at instanceof Date ? at : new Date(at || 0); if (isNaN(+d)) return ''; const p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
const horaHist = at => { const d = at instanceof Date ? at : new Date(at || 0); return isNaN(+d) ? '' : `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

// Linha do tempo da ficha, do mais novo para o mais antigo: [{ data, t, d, tipo, hora?, por?, ori?, itens? }].
// ferias = períodos da pessoa (contas/ferias.js); escHist = [{ ate, turma }] (o que valia antes de cada troca);
// hist = alterações gravadas (fichahist: { at (Date ou ms), nome, ori, mud }).
// tipo: adm | exp | turma | ferias | dem | alt (para o filtro da tela).
// outros = { atestados: [...] (contas/atestados.js › atestadosDaPessoa), ocorr: [...] (ocorrências da ficha de acompanhamento) }
export function linhaDoTempo(c, ferias = [], hoje = '', hist = [], outros = {}) {
  const ev = [];
  if (c.adm) ev.push({ data: c.adm, t: 'Admissão', d: [c.funcao, c.setor].filter(Boolean).join(' · '), tipo: 'adm' });
  const ex = c.adm ? { fim1: somar(c.adm, 44), fim2: somar(c.adm, 89) } : null;
  if (ex && (!c.dem || c.dem > ex.fim2) && (!hoje || ex.fim2 <= hoje)) ev.push({ data: ex.fim2, t: 'Fim da experiência', d: '90 dias', tipo: 'exp' });
  const h = (c.escHist || []).filter(x => x && x.ate).sort((a, b) => (a.ate < b.ate ? -1 : 1));
  h.forEach((x, i) => { const depois = h[i + 1] ? h[i + 1].turma : c.turma; ev.push({ data: somar(x.ate, 1), t: 'Troca de turma', d: `${x.turma || 'sem turma'} → ${depois || 'sem turma'}`, tipo: 'turma', vale: true }); });
  for (const f of ferias) if (f.inicio && !f.apagado && (!hoje || f.inicio <= hoje)) {
    ev.push({ data: f.inicio, t: 'Saída de férias', d: `${f.dias || ''} dias${f.retorno ? ', volta ' + f.retorno.slice(8, 10) + '/' + f.retorno.slice(5, 7) : ''}`, tipo: 'ferias' });
    if (f.retorno && (!hoje || f.retorno <= hoje)) ev.push({ data: f.retorno, t: 'Retorno das férias', d: '', tipo: 'ferias' });
  }
  // afastamentos e retornos: atestados e afastamentos conferidos ou a conferir (recusados e declarações de horas ficam fora)
  for (const a of outros.atestados || []) {
    if (!a || !a.ini || a.st === 'recusado' || /declara/i.test(a.tipo || '') || (hoje && a.ini > hoje)) continue;
    const n = a.dias || 1, af = /afast|inss|licen/i.test(a.tipo || '') || n >= 15;
    ev.push({ data: a.ini, t: af ? 'Afastamento' : 'Atestado', d: [a.tipo, `${n} dia${n > 1 ? 's' : ''}`].filter(Boolean).join(' · '), tipo: 'afast' });
    const volta = a.fim ? somar(a.fim, 1) : '';
    if (af && volta && (!hoje || volta <= hoje)) ev.push({ data: volta, t: 'Retorno do afastamento', d: a.tipo || '', tipo: 'afast' });
  }
  // registros da ficha de acompanhamento (integrações, advertências, treinamentos...)
  for (const o of outros.ocorr || []) {
    if (!o || !o.data) continue;
    ev.push({ data: o.data, t: 'Ficha de acompanhamento', d: [o.tipo, o.status === 'assinada' ? 'assinada' : o.status === 'recusada' ? 'recusou assinar' : 'aguardando assinatura'].filter(Boolean).join(' · '), tipo: 'acomp' });
  }
  if (c.dem) ev.push({ data: c.dem, t: 'Desligamento', d: c.demMot || '', tipo: 'dem' });
  for (const x of hist || []) {
    const mud = (x.mud || []).filter(m => m && m.c); if (!mud.length) continue;
    const data = diaHist(x.at); if (!data) continue;
    ev.push({ data, hora: horaHist(x.at), ms: +new Date(x.at), t: tituloHist({ ...x, mud }), d: x.just ? 'Motivo: ' + x.just : '', itens: mud.filter(m => m.c !== '_novo').map(textoMudanca), por: x.nome || '', ori: x.ori || '', tipo: 'alt' });
  }
  // a troca de turma gravada no histórico (com quem mudou) substitui a mesma troca vinda da ficha (escHist)
  const fora = new Set();
  for (const x of ev.filter(e => e.tipo === 'alt')) {
    const m = ((hist || []).find(h => diaHist(h.at) === x.data && +new Date(h.at) === x.ms) || { mud: [] }).mud.find(y => y.c === 'turma');
    if (!m) continue;
    const t = ev.find(e => e.tipo === 'turma' && !fora.has(e) && e.d === `${m.de || 'sem turma'} → ${m.para || 'sem turma'}` && e.data >= x.data);
    if (t) { fora.add(t); if (t.data !== x.data) x.itens = x.itens.map(s => (s.startsWith(CAMPOS_HIST.turma + ':') ? `${s} (vale a partir de ${dBRc(t.data)})` : s)); }
  }
  return ev.filter(e => !fora.has(e)).sort((a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : (b.ms || 0) - (a.ms || 0)));
}

// Vencimentos do RH (28/12/2026): o que vence de hoje até N dias, numa lista por data. Fim do 1º e do 2º período de
// experiência, início e volta das férias marcadas e a data limite de quem ainda não marcou as férias.
//   pessoas: fichas (adm, dem, nome, mat) · periodosDe(c) → períodos de férias da pessoa ({ inicio, termino, limite })
// Devolve [{ dt, tipo, c }] em ordem de data. tipo: exp1 | exp2 | ferIni | ferFim | ferLim
export const VENC_TIPO = { exp1: 'Fim do 1º período de experiência (45 dias)', exp2: 'Fim da experiência (90 dias)', ferIni: 'Começa as férias', ferFim: 'Volta das férias', ferLim: 'Data limite para marcar as férias' };
export function vencimentosRH(pessoas, periodosDe, hoje, n = 30) {
  const ate = somar(hoje, n); const out = []; const dentro = dt => dt && dt >= hoje && dt <= ate;
  for (const c of pessoas || []) {
    if (!c || (c.dem && c.dem <= hoje)) continue;
    const e = experiencia(c, hoje);
    if (e) { if (dentro(e.fim1)) out.push({ dt: e.fim1, tipo: 'exp1', c }); if (dentro(e.fim2)) out.push({ dt: e.fim2, tipo: 'exp2', c }); }
    const ps = (periodosDe && periodosDe(c)) || [];
    for (const f of ps) { if (dentro(f.inicio)) out.push({ dt: f.inicio, tipo: 'ferIni', c }); if (f.termino && dentro(somar(f.termino, 1))) out.push({ dt: somar(f.termino, 1), tipo: 'ferFim', c }); }
    const r = resumoFeriasPessoa(ps, hoje); if (dentro(r.limite)) out.push({ dt: r.limite, tipo: 'ferLim', c });
  }
  return out.sort((a, b) => (a.dt < b.dt ? -1 : a.dt > b.dt ? 1 : String(a.c.nome).localeCompare(String(b.c.nome))));
}
