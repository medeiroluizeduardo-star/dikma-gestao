// Gestão › Medição › Medição do contrato: a grade do mês no modelo que vai para o cliente (ArcelorMittal), por conjunto
// (Pátio = ICCP, Bateria = ICCC): pessoas por função (Previsto, Realizado, Faltas), equipamentos (horas) e horas extras
// diurnas e noturnas. Contas em contas/medicao-contrato.js. Configuração (contratado, de-para de cargos, equipamentos do
// contrato) em config/medicao; ajustes do mês (gordura e descontos, com motivo) em medicao/{mês}.aj.
import { FUNCOES, funcaoDe, contratado, linhaDe, linhaSugerida, chaveCargo, gradePessoas, gradeEquip, gradeEquipFrota, vagasDoContrato, gradeHE, gradeHEEquip, porArea, indiceMes, fteLinha, horasEqDia, textoHorasEq, criarGlosa, vigenciaNova } from '../contas/medicao-contrato.js';
import { estadoEf } from '../contas/efetivo-dia.js';
import { fotoConj, difFoto } from '../contas/medicao-fechamento.js';
import { tomDia, resumoFuncoes, linhaVisivel } from '../contas/medicao-visao.js';
import { mesMais } from '../contas/contrato.js';
import { emprestimos, conjDoDia } from '../contas/escala-mes.js';
import { medDia, validacaoDe, textoValidacao, compararDia, pontoMudou } from '../contas/ponto.js';
import { presente as presenteCod, NOMES_CODIGO } from '../contas/situacao.js';
import { fmtNum } from '../contas/contrato.js';
import { today, add, foraDaCoqueria, setDaArea, AREA_S, SET_KEYS } from '../contas/cal.js';
import { colabsDoSet, escala, regimeDe, sitDiaK, fichaDe } from '../calc/presenca.js';
import { indicadores, vazio, carregando, recolhido } from '../ui/padrao.js';
import { DB, esc } from '../nucleo/base.js';
import { modulo } from '../nucleo/modulos.js';
import { acoes } from '../nucleo/acoes.js';
import { I } from '../ui/icones.js';
import { formSheet, sheet, toast } from '../ui/janelas.js';
import { render } from '../ui/shell.js';
import { baixarExcel } from '../ui/exportar.js';
import { criarPrevia } from './medicao-previa.js';
// Última quinta e última sexta do mês (para mostrar as horas do equipamento pela jornada que vale no fim do mês).
const diasRefMes = ym => { const [y, m] = ym.split('-').map(Number); const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; const ult = w => { const d = new Date(y, m, 0); while (d.getDay() !== w) d.setDate(d.getDate() - 1); return iso(d); }; return [ult(4), ult(5)]; };

const TODAY = today();
const NOME_CJ = { patio: 'Pátio', bateria: 'Bateria' };
const INDICE = { patio: 'ICCP', bateria: 'ICCC' };
const fimDoMes = ym => new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).toISOString().slice(0, 10);
const nmMat = m => { const t = String(m == null ? '' : m).trim(); return /^\d+$/.test(t) ? String(+t) : t; };
const nd = v => { const x = Math.round((Number(v) || 0) * 100) / 100; return x ? x.toLocaleString('pt-BR', { maximumFractionDigits: 2 }) : '0'; };
const r2 = v => Math.round((Number(v) || 0) * 100) / 100;
// Configurar contrato: ao digitar o total de pessoas do turno, mostra os postos por dia (metade) ao lado.
document.addEventListener('input', e => {
  const el = /** @type {HTMLInputElement} */ (e.target); if (!el || !el.classList || !el.classList.contains('mdcf-n') || el.dataset.l !== 'turno') return;
  const td = document.querySelector(`.mdcf-postos[data-f="${el.dataset.f}"]`); const v = Number(String(el.value || '0').replace(',', '.'));
  if (td) td.textContent = Number.isFinite(v) && v >= 0 ? nd(v / 2) : '—';
});

export function criarMedContrato({ U, conjs, vista, docMes, editaMedicao, nomeMes, marca, temEq, fech = () => null, extras = () => ({}) }) {
  // Fonte da presença: sempre a Frequência (o lançado na Escala do dia e conferido pelo RH; dia sem validação =
  // provisório). O ponto do Senior entra só na Conferência; dadosConj(k, ym, 'ponto') ainda existe para as contas.
  const fonteDe = () => 'freq';
  const fechado = () => { const f = fech(); return !!f && f.st === 'fechado'; };
  const cfg = () => { if (DB.medCfgWatch) DB.medCfgWatch(); return DB.cache.medCfg; };
  const cfgDe = k => ((cfg() || {})[k]) || {};
  const diasDe = ym => { const out = []; const fim = fimDoMes(ym); const lim = add(TODAY, -1); for (let d = ym + '-01'; d <= fim && d <= lim; d = add(d, 1)) out.push(d); return out; };
  const util = dt => { const w = new Date(dt + 'T12:00:00').getDay(); return w !== 0 && w !== 6 && !escala().feriados.has(dt); };
  const turnoDe = (p, dt) => { const r = escala().regimes[regimeDe(p.c, dt)]; return !!r && r.tipo === 'ciclo'; };

  // Pessoas do conjunto com cargo (da ficha) e matrícula; null enquanto a Escala do mês carrega.
  function pessoasDe(k, ym) {
    const st = DB.dados(k); if (!st || !st.config) return null;
    if (DB.watchMonthsDe) DB.watchMonthsDe(k, [ym]);
    if (!st.monthsLoaded || !st.monthsLoaded.has(ym)) return null;
    if (!DB.isMock && (!(ym in (st.sitByMonth || {})) || !st.colabsLoaded)) return null;
    return colabsDoSet(k).filter(c => !foraDaCoqueria(c.area)).map(c => { const f = fichaDe(c) || {}; return { id: String(c.id), nome: c.nome, cargo: f.funcao || c.funcao || '', mat: nmMat(c.mat || f.mat || ''), c }; });
  }
  function pontoMes(ym) {
    if (!DB.pontoMedWatch) return {};
    DB.pontoMedWatch(ym); const pm = (DB.cache.pontoMed || {})[ym];
    if (pm === undefined) return DB.isMock ? {} : null;
    if (!pm || pm.erro) return {};
    return Object.fromEntries(Object.entries((pm && pm.d) || {}).map(([dt, s]) => [dt, medDia(s)]));
  }
  function equipMes(ym) {
    const nada = { frota: [], linhas: [], statusHE: [] };
    if (!temEq()) return nada;
    const EQ = modulo('EQ'); if (!EQ) return null; if (!EQ.lancMes) return nada;
    return EQ.lancMes(ym, true);
  }
  // Tudo de um conjunto no mês; null enquanto carrega.
  const MEMO = new Map();
  // Marca do Efetivo do dia (muda quando qualquer área é enviada, validada ou reaberta), para refazer a conta.
  const efTag = docs => (docs ? Object.values(docs).map(x => `${x.data}${x.area}${x.st}`).join('|').length + ':' + Object.keys(docs).length + ':' + Object.values(docs).filter(x => x.st === 'validado').length : '');
  // Marca das validações da Folha de ponto do mês (o demo grava no mesmo objeto, então conta)
  // Marca das horas extras transferidas (onde foi feita) dos dois conjuntos
  const hedTag = ym => ['patio', 'bateria'].map(k2 => Object.entries((((DB.dados(k2) || {}).sitExtra || {})[ym] || {}).hed || {}).filter(([, h]) => h && h.exK).map(([c, h]) => c + h.exK).join(',')).join('/');
  const hePedTag = ym => ['patio', 'bateria'].map(k2 => Object.entries((((DB.dados(k2) || {}).sitExtra || {})[ym] || {}).he || {}).map(([c, v]) => c + v).join(',')).join('/');
  const ptTag = (k, ym) => { const pt = (((DB.dados(k) || {}).sitExtra || {})[ym] || {}).pt || {}; return Object.entries(pt).filter(([, r]) => r && r.rh).map(([c, r]) => c + r.rh.lado).join(','); };
  // fonteF: força a fonte (a Conferência e o Fechamento usam sempre a Frequência, qualquer que seja a escolhida na grade).
  // Empréstimos entre conjuntos aprovados na Escala do mês (17/12/2026): a presença conta no conjunto de destino.
  function empDoMes(ym) {
    const por = {};
    for (const k2 of SET_KEYS) { por[k2] = [ym, mesMais(ym, -1), mesMais(ym, -2)].map(m => { if (DB.escMesWatch) DB.escMesWatch(k2, m); const x = (DB.cache.escmes || {})[k2 + '_' + m]; return x && x.d; }).filter(Boolean); }
    return emprestimos(por);
  }
  const empTag = l => l.map(e => `${e.k0}${e.id}${e.k}${e.ini}${e.fim}`).join(',');
  function dadosConj(k, ym, fonteF) {
    const ps = pessoasDe(k, ym); const med = pontoMes(ym); const eq = equipMes(ym); const d = docMes(ym);
    if (!ps || !med || !eq || !d) return null;
    const fonte = fonteF || fonteDe(); const cf = cfgDe(k); const glosaCfg = (cfg() || {}).glosa || null; const aj = Object.fromEntries(Object.entries((d.d && d.d.aj) || {}).filter(([x]) => x.startsWith(k + '|')).map(([x, v]) => [x.slice(k.length + 1), v]));
    const ch = [k, ym, fonte].join('|'); const m = MEMO.get(ch);
    const efv = DB.efDocs ? DB.efDocs(k) : null;
    const emp = empDoMes(ym);
    if (m && m.ps === ps.length && m.cf === cf && m.gc === glosaCfg && m.aj === (d.d && d.d.aj) && m.med === med && m.eq === eq && m.v === DB.cache.gVersao && m.sit === (DB.dados(k).sitByMonth || {})[ym] && m.efn === efTag(efv) && m.ptn === ptTag(k, ym) && m.hdn === hedTag(ym) && m.hpn === hePedTag(ym) && m.emn === empTag(emp)) return m.out;
    const dias = diasDe(ym);
    // antes da data de admissão (ficha) a pessoa não conta, nem pelo ponto
    const antesAdm = (p, dt) => !!p.c && sitDiaK(k, p.c, dt).por === 'admissao';
    const presente = fonte === 'ponto'
      ? (p, dt) => { if (antesAdm(p, dt)) return false; const x = p.mat && med[dt] ? med[dt].get(p.mat) : null; return !!x && ['P', 'ATR', 'SA'].includes(x.cod); }
      : (p, dt) => { const v = sitDiaK(k, p.c, dt).v; return v !== 'HE' && presenteCod(v); };
    // Quem está emprestado para outro conjunto não conta aqui nesses dias; quem veio de outro conjunto conta (presença lançada lá).
    const presente0 = presente;
    const psEmp = emp.filter(e => e.k === k && e.k0 !== k).flatMap(e => (pessoasDe(e.k0, ym) || []).filter(p => p.id === e.id).map(p => ({ ...p, k0: e.k0 })));
    const presK = (p, dt) => { const k0 = p.k0 || k; if (conjDoDia(emp, k0, p.id, dt) !== k) return false;
      if (!p.k0) return presente0(p, dt); const v = sitDiaK(p.k0, p.c, dt); return v.por !== 'admissao' && v.v !== 'HE' && presenteCod(v.v); };
    // Quem não trabalhou no dia, com o código (falta, atestado, folga...): a lista das ausências na janela do dia.
    // Fica de fora quem ainda não era admitido, já foi desligado ou está emprestado para outro conjunto.
    const codDe = (p, dt) => { const k0 = p.k0 || k; if (conjDoDia(emp, k0, p.id, dt) !== k) return '';
      const s = sitDiaK(k0, p.c, dt); if (s.por === 'admissao' || s.v === 'DS') return ''; return s.v || 'P'; };
    const pes = gradePessoas({ k, ym, cfgConj: cf, pessoas: [...ps, ...psEmp], dias, util, turnoDe, presente: presK, codDe, aj });
    // Lançamentos do conjunto pela área do próprio lançamento (17/12/2026): o reserva cadastrado no Pátio que trabalhou
    // na Bateria conta na Bateria. O tipo (vaga) vem do cadastro de toda a frota.
    const frota = eq.frota.filter(f => f.conj === k);
    const lancK = eq.linhas.filter(l => (l.conj || (eq.frota.find(f => f.id === l.eq) || {}).conj) === k);
    const frotaK = eq.frota.filter(f => f.conj === k || lancK.some(l => l.eq === f.id));
    // Mês fechado antes de 10/12/2026 (foto com as placas, sem vagas) continua no modelo antigo, para a foto não mudar.
    const fF = fech(); const snapEq = fF && fF.st === 'fechado' && fF.snap && fF.snap[k] && fF.snap[k].eq ? Object.keys(fF.snap[k].eq) : null;
    const antigo = !!(snapEq && snapEq.length && !snapEq.some(id => id.includes('#')));
    const equ = (antigo ? gradeEquipFrota : gradeEquip)({ k, ym, cfgConj: cf, frota: antigo ? frota : frotaK, lanc: antigo ? eq.linhas : lancK, dias, util, statusHE: eq.statusHE, glosa: criarGlosa(glosaCfg || {}) });
    // Validação do RH (Efetivo do dia) de cada área com gente presente, o que o líder enviou × o que ficou, e Frequência × ponto.
    const presEsc = (p, dt) => { const v = sitDiaK(k, p.c, dt).v; return v !== 'HE' && presenteCod(v); };
    const areasDias = [], difsRH = [], difsPonto = [], val = {};
    for (const dt of dias) {
      const porArea = new Map();
      for (const p of ps) if (presEsc(p, dt)) { const a = p.c.area || '—'; porArea.set(a, (porArea.get(a) || 0) + 1); }
      const v = (val[dt] = { tot: 0, ok: 0 });
      for (const area of [...porArea.keys()].sort()) {
        const doc = DB.efDia ? DB.efDia(k, dt, area) : null; const e = estadoEf(doc, dt, TODAY); const st = e ? e.st : 'pendente';
        areasDias.push({ dt, area, st }); v.tot++; if (st === 'validado') v.ok++;
        if (doc && doc.env && st === 'validado') for (const p of ps) if ((p.c.area || '—') === area && p.id in doc.env) { const agora = sitDiaK(k, p.c, dt).v || ''; if ((doc.env[p.id] || '') !== agora) difsRH.push({ dt, area, nome: p.nome, de: doc.env[p.id] || '', para: agora }); }
      }
      // Validação do RH na Folha de ponto (situacao.pt[...].rh): a diferença validada sai do alerta e ganha o selo
      const ptm = (((DB.dados(k).sitExtra || {})[dt.slice(0, 7)] || {}).pt) || {};
      for (const p of ps) {
        const x = p.mat && med[dt] ? med[dt].get(p.mat) : null; if (!x || antesAdm(p, dt)) continue; const pe = presEsc(p, dt); const pp = ['P', 'ATR', 'SA'].includes(x.cod);
        const vd0 = p.id ? validacaoDe(ptm[p.id + '|' + dt]) : null;
        // A decisão foi tomada com outro ponto e ainda não bate: volta a ser pendência ("o ponto mudou depois")
        const mudou = pe !== pp && pontoMudou(vd0, x.cod) ? vd0.pc : ''; const vd = mudou ? null : vd0;
        if (pe !== pp || vd) {
          // Para a Conferência lado a lado: quem é (id/matrícula/área), o que o líder enviou e o tipo da diferença
          const area = p.c.area || '—'; const ed = DB.efDia ? DB.efDia(k, dt, area) : null; const esc0 = sitDiaK(k, p.c, dt).v || '';
          const dif = compararDia({ cod: x.cod }, { v: esc0 });
          difsPonto.push({ dt, nome: p.nome, escala: esc0, ponto: x.cod, val: vd ? textoValidacao(vd) : '', bate: pe === pp,
            id: p.id, mat: p.mat, area, lider: ed && ed.env && p.id in ed.env ? ed.env[p.id] || '' : null, tipo: dif ? dif.tipo : 'diferente', lado: vd ? vd.lado : '', mudou, antes: mudou ? textoValidacao(vd0) : '' });
        }
      }
    }
    const contados = [...ps, ...psEmp].filter(p => dias.some(dt => presK(p, dt))).map(p => ({ nome: p.nome, cargo: p.cargo, mat: p.mat, turno: dias.filter(dt => turnoDe(p, dt)).length * 2 > dias.length }));
    const eqAlerta = equ.grupos
      ? equ.grupos.map(g => ({ id: g.fun, tipo: g.nome, nome: `${g.nome} (${g.qtd} no contrato)`, semHoras: g.semLanc.map(s => s.dt) }))
      : equ.lista.map(e => ({ id: e.id, tipo: e.tipo, semHoras: dias.filter(dt => util(dt) && !e.nl[dt]) }));
    const parSem = equ.grupos ? equ.grupos.flatMap(g => g.semCausa) : equ.lista.flatMap(e => e.semCausa.map(dt => ({ dt, eq: e.id })));
    // Hora extra feita em outro conjunto vai para a medição de lá (RH › Banco de horas extras › "onde foi feita").
    const outrosK = ['patio', 'bateria'].filter(k2 => k2 !== k && DB.dados(k2) && DB.dados(k2).config);
    const psFora = outrosK.flatMap(k2 => (pessoasDe(k2, ym) || []).map(p => ({ ...p, k0: k2 })));
    const destHE = (p, dt) => { const h = (((((DB.dados(p.k0 || k) || {}).sitExtra || {})[ym] || {}).hed || {})[p.id + '|' + dt]) || null; return (h && h.exK) || p.k0 || k; };
    // 30/12/2026 (Eduardo): na medição só a hora extra a pedido da ArcelorMittal; Dikma e "sem a pedido de" ficam fora.
    // Mês já fechado continua como foi fechado (todas as horas do ponto).
    const regraHE = !(fF && fF.st === 'fechado');
    // Na demonstração não há "a pedido de" lançado: inventa um (a maioria ArcelorMittal), só para a tela ter o que mostrar.
    const pedDemo = (p, dt) => { const n = [...(p.id + dt)].reduce((t, c) => t + c.charCodeAt(0), 0) % 6; return n < 4 ? 'ARCELOR' : n === 4 ? 'DIKMA' : ''; };
    const pedHE = (p, dt) => (((((DB.dados(p.k0 || k) || {}).sitExtra || {})[ym] || {}).he || {})[p.id + '|' + dt]) || (DB.isMock ? pedDemo(p, dt) : '');
    const he = gradeHE({ cfgConj: cf, pessoas: [...ps, ...psFora], med, dias, turnoDe, destino: destHE, k, origem: p => p.k0 || k, pedido: regraHE ? pedHE : null });
    const heq = gradeHEEquip({ frota: frotaK, lanc: lancK, dias, soArcelor: regraHE });
    const hedDe = (p, dt) => (((((DB.dados(p.k0 || k) || {}).sitExtra || {})[ym] || {}).hed || {})[p.id + '|' + dt]) || null;
    const areas = porArea({ k, pessoas: [...ps, ...psFora.filter(p => !psEmp.some(q => q.id === p.id && q.k0 === p.k0)), ...psEmp.map(p => ({ ...p, k0: undefined, kEmp: p.k0 }))], dias, presente: (p, dt) => presK(p.kEmp ? { ...p, k0: p.kEmp } : p, dt), areaDe: (p, dt) => { if (!p.kEmp) return ''; const e = emp.find(x => x.k0 === p.kEmp && x.id === p.id && x.ini <= dt && dt <= x.fim); return e ? e.ap : ''; }, med, areaHE: (p, dt) => { const h = hedDe(p, dt); return (h && h.exA) || ''; }, lanc: lancK, conjDe: setDaArea, contaHE: regraHE ? (p, dt) => pedHE(p, dt) === 'ARCELOR' : null, contaEqHE: regraHE ? l => l.heOrigem === 'ARCELOR' : null });
    const cargos = [...new Set(ps.map(p => p.cargo || ''))].sort();
    // Hora extra: a escala (código HE ou hora extra lançada no dia) × o ponto (minutos de HE). A Medição soma a do ponto;
    // a diferença vira aviso para ninguém perder hora extra feita (18/12/2026). E o ADM que trabalhou em fim de semana ou
    // feriado: o previsto do dia é zero, então só conta se o ponto tiver a hora extra.
    const sx = (((DB.dados(k) || {}).sitExtra || {})[ym]) || {}; const heEsc = (p, dt) => { const ch = p.id + '|' + dt; return sitDiaK(k, p.c, dt).v === 'HE' || !!(sx.he || {})[ch] || !!(sx.hed || {})[ch]; };
    const difsHE = [], admFds = [];
    for (const dt of dias) {
      if (!med[dt]) continue;
      for (const p of ps) {
        if (!p.mat || antesAdm(p, dt)) continue; const x = med[dt].get(p.mat); const hp = x && x.he ? x.he : 0; const he0 = heEsc(p, dt);
        if (he0 !== !!hp) difsHE.push({ dt, nome: p.nome, escala: he0, ponto: Math.round(hp / 6) / 10 });
        if (!util(dt) && !turnoDe(p, dt) && !hp && presEsc(p, dt)) admFds.push({ dt, nome: p.nome });
      }
    }
    // Ajustes manuais do mês (gordura/desconto), com quem fez: o Painel mostra todos para o gestor confirmar no fechamento.
    const ajs = Object.entries(aj).map(([c, v]) => { const [fun, dt] = c.split('|'); return { fun, nomeF: (FUNCOES.find(f => f.id === fun) || {}).nome || fun, dt, v: Number(v && v.v) || 0, mot: (v && v.mot) || '', obs: (v && v.obs) || '', nome: (v && v.nome) || '', em: (v && v.em) || '' }; }).filter(a => a.v).sort((a, b) => a.dt.localeCompare(b.dt));
    const out = { k, ym, dias, pes, equ, he, heq, areas, cargos, ps, med, difsHE, admFds, ajs, regraHE, heFora: he.fora || [], heqFora: heq.fora || [], semPonto: !Object.keys(med).length, fonte, val, areasDias, difsRH, difsPonto, contados, eqAlerta, parSem, eqSemTipo: equ.semTipo || [], cfgSalvo: !!(cf.fun || cf.vig), depara: cf.depara || {}, cf };
    MEMO.set(ch, { ps: ps.length, cf, gc: glosaCfg, aj: d.d && d.d.aj, med, eq, v: DB.cache.gVersao, sit: (DB.dados(k).sitByMonth || {})[ym], efn: efTag(efv), ptn: ptTag(k, ym), hdn: hedTag(ym), hpn: hePedTag(ym), emn: empTag(emp), out }); return out;
  }

  /* ---------- desenho ---------- */
  const dd = dt => dt.slice(8, 10);
  // val: validação do RH por dia ({ dt: { tot, ok } }); dia com área sem validação fica marcado como provisório.
  const prov = (val, d) => !!val && !!val[d] && val[d].ok < val[d].tot;
  const cab = (dias, extra = [], val = null) => `<tr><th class="mdg-f">Função</th>${extra.map(t => `<th class="n">${t}</th>`).join('')}${dias.map(d => `<th class="n${util(d) ? '' : ' mdg-fds'}${prov(val, d) ? ' mdg-prov' : ''}"${prov(val, d) ? ` title="Provisório: ${val[d].tot - val[d].ok} de ${val[d].tot} áreas sem validação do RH"` : ''}>${dd(d)}${prov(val, d) ? '*' : ''}</th>`).join('')}<th class="n mdg-t">Total</th></tr>`;
  const celula = (v, k, f, d, tipo) => `<td class="n${util(d) ? '' : ' mdg-fds'}"><button type="button" class="mdg-c" data-act="mdCel" data-k="${k}" data-f="${f}" data-d="${d}" data-t="${tipo}">${nd(v)}</button></td>`;
  function tabPessoas(x) {
    const { pes, dias, k } = x;
    const ls = pes.linhas.filter(linhaVisivel).map(l => `<tr><th class="mdg-f">${esc(l.nome)}${l.fixo ? ' <span class="muted small">(fixo)</span>' : ''}</th><td class="n">${nd(l.adm)}</td><td class="n">${nd(l.turno)}</td>${dias.map(d => celula(l.real[d], k, l.id, d, 'p').replace('class="mdg-c"', `class="mdg-c${l.aj[d] ? ' aj' : ''} ${tomDia(l.real[d], l.prev[d])}"`)).join('')}<td class="n mdg-t">${nd(l.tot.real)}</td></tr>`).join('');
    const t = pes.tot; const somaC = c => nd(pes.linhas.reduce((s, l) => s + l[c], 0));
    const tot = (rot, o, s, cls = '') => `<tr class="mdg-tot ${cls}"><th class="mdg-f">${rot}</th><td class="n">${rot === 'PREVISTO' ? somaC('adm') : ''}</td><td class="n">${rot === 'PREVISTO' ? somaC('turno') : ''}</td>${dias.map(d => `<td class="n">${nd(o[d])}</td>`).join('')}<td class="n mdg-t">${nd(s)}</td></tr>`;
    return `<div class="mdg-wrap"><table class="mdg" aria-label="Pessoas por função · ${NOME_CJ[k]}"><thead>${cab(dias, ['Adm', 'Turno'], x.fonte === 'freq' ? x.val : null)}</thead><tbody>${ls}${tot('PREVISTO', t.prev, t.sPrev)}${tot('REALIZADO', t.real, t.sReal)}${tot('QTDE FALTAS', t.falta, t.sFalta, 'neg')}</tbody></table></div>`;
  }
  const nomeEq = e => e.nome || (e.tipo ? `${e.tipo} · ${e.id}` : e.id);
  function tabEquip(x) {
    const { equ, dias, k } = x;
    if (!equ.lista.length) return equ.grupos ? vazio('Nenhum operador de equipamento no contrato deste conjunto', 'O previsto de equipamentos vem do contratado dos operadores (Mot Op equipamentos, Mini Pá, Retro...) em Configurar contrato.') : vazio('Nenhum equipamento do contrato neste conjunto', 'Marque os equipamentos em Configurar contrato.');
    const t = equ.tot; const nCont = nd(equ.lista.reduce((a, e) => a + e.cont, 0));
    const tot = (rot, o, s, cls = '', c = '') => `<tr class="mdg-tot ${cls}"><th class="mdg-f">${rot}</th><td class="n">${c}</td>${dias.map(d => `<td class="n">${nd(o[d])}</td>`).join('')}<td class="n mdg-t">${nd(s)}</td></tr>`;
    const faixa = tit => `<tr class="mdg-tot"><th class="mdg-f" colspan="${dias.length + 3}">${esc(tit)}</th></tr>`;
    const fat = equ.lista.map(e => `<tr><th class="mdg-f">${esc(nomeEq(e))}</th><td class="n">${nd(e.cont)}</td>${dias.map(d => celula(e.real[d], k, e.id, d, 'e').replace('class="mdg-c"', `class="mdg-c ${tomDia(e.real[d], e.prev[d])}"`)).join('')}<td class="n mdg-t">${nd(e.tot.real)}</td></tr>`).join('');
    const fimFat = `${tot('PREVISTO', t.prev, t.sPrev, '', nCont)}${tot('REALIZADO', t.real, t.sReal)}${tot('QTDE FALTAS', t.falta, Math.round((t.sReal - t.sPrev) * 100) / 100, 'neg')}`;
    if (!equ.grupos) return `<div class="mdg-wrap"><table class="mdg" aria-label="Equipamentos · ${NOME_CJ[k]}"><thead>${cab(dias, ['Cont.'])}</thead><tbody>${fat}${fimFat}</tbody></table></div>`;
    const lin = (e, o, s) => `<tr><th class="mdg-f">${esc(nomeEq(e))}</th><td class="n">${nd(e.cont)}</td>${dias.map(d => `<td class="n${util(d) ? '' : ' mdg-fds'}">${nd(o[d] || 0)}</td>`).join('')}<td class="n mdg-t">${nd(s)}</td></tr>`;
    const prev = equ.lista.map(e => lin(e, e.prev, e.tot.prev)).join('');
    const man = equ.lista.map(e => lin(e, e.gl, e.tot.gl)).join('');
    return `<div class="mdg-wrap"><table class="mdg" aria-label="Equipamentos · ${NOME_CJ[k]}"><thead>${cab(dias, ['Cont.'])}</thead><tbody>
      ${faixa('EQUIPAMENTOS - OPERADORES (previsto)')}${prev}${tot('PREVISTO', t.prev, t.sPrev, '', nCont)}
      ${faixa('EQUIPAMENTOS - MANUTENÇÃO (horas de glosa)')}${man}${tot('REALIZADO', t.gl, t.sGl)}
      ${faixa('EQUIPAMENTOS - FATURAMENTO')}${fat}${fimFat}</tbody></table></div>`;
  }
  // Horas extras feitas em outro conjunto (origem → destino do custo), do ponto com o "onde foi feita" do RH.
  function transfHE(x) {
    const ts = (x.he.transf || []).slice().sort((a, b) => (a.dt < b.dt ? -1 : 1)); if (!ts.length) return '';
    return `<h4 class="mdg-sub">Feitas em outro conjunto</h4><div class="tw"><table class="mdcf"><thead><tr><th>Dia</th><th>Colaborador</th><th>De</th><th>Para</th><th class="n">Horas</th></tr></thead><tbody>${ts.map(t => `<tr><td>${t.dt.slice(8, 10)}/${t.dt.slice(5, 7)}</td><td>${esc(t.nome)}</td><td>${esc(NOME_CJ[t.de] || t.de)}</td><td><b>${esc(NOME_CJ[t.para] || t.para)}</b></td><td class="n">${nd(t.h)}</td></tr>`).join('')}</tbody></table></div><p class="muted small">Contam na medição do conjunto de destino (onde o serviço foi feito), informado em RH › Banco de horas extras.</p>`;
  }
  // Hora extra fora do faturamento (30/12/2026): a pedido da Dikma e sem "a pedido de" (pendente de classificar).
  function foraHE(x) {
    if (!x.regraHE) return '<p class="muted small">Mês fechado antes da regra de 30/12/2026: contam todas as horas extras do ponto.</p>';
    const fs = x.heFora || [], qs = x.heqFora || [];
    const regra = '<p class="muted small">Na medição entra só a hora extra <b>a pedido da ArcelorMittal</b> (o "a pedido de" lançado na Escala do dia, Frequência, Chamada ou RH › Horas extras). As horas são as do ponto do Senior.</p>';
    if (!fs.length && !qs.length) return regra;
    const sem = fs.filter(f => !f.ped), dik = fs.filter(f => f.ped === 'DIKMA');
    const tab = (ls, cab) => `<div class="tw"><table class="mdcf"><thead><tr><th>Dia</th><th>${cab}</th><th class="n">Horas</th></tr></thead><tbody>${ls.slice().sort((a, b) => (a.dt < b.dt ? -1 : a.dt > b.dt ? 1 : (a.nome || a.eq || '').localeCompare(b.nome || b.eq || ''))).map(f => `<tr><td>${f.dt.slice(8, 10)}/${f.dt.slice(5, 7)}</td><td>${esc(f.nome || `${f.tipo || ''} ${f.eq || ''}`.trim())}</td><td class="n">${nd(f.h)}</td></tr>`).join('')}</tbody></table></div>`;
    const sm = ls => nd(r2(ls.reduce((t, f) => t + f.h, 0)));
    return `${regra}${sem.length ? `<h4 class="mdg-sub">Sem "a pedido de" · ${sm(sem)} h <span class="muted small">(pendente: não fatura até classificar)</span></h4>${recolhido(`${sem.length} ${sem.length === 1 ? 'lançamento' : 'lançamentos'} para classificar`, `${tab(sem, 'Colaborador')}<p class="muted small">Para faturar, marque "a pedido da ArcelorMittal" na hora extra do dia (Escala do dia, Frequência ou RH › Horas extras).</p>`)}` : ''}${dik.length ? `<h4 class="mdg-sub">A pedido da Dikma · ${sm(dik)} h <span class="muted small">(não fatura)</span></h4>${recolhido(`${dik.length} ${dik.length === 1 ? 'lançamento' : 'lançamentos'}`, tab(dik, 'Colaborador'))}` : ''}${qs.length ? `<h4 class="mdg-sub">Equipamentos fora · ${sm(qs)} h</h4>${recolhido(`${qs.length} ${qs.length === 1 ? 'lançamento' : 'lançamentos'} de equipamento sem "a pedido da ArcelorMittal"`, tab(qs, 'Equipamento'))}` : ''}`;
  }
  // Quebra por área (centro de custo): pessoa-dia, horas extras pela área onde foram feitas e horas dos equipamentos.
  function tabAreas(x) {
    const l = x.areas || []; if (!l.length) return '<p class="muted small">Sem dados por área neste mês.</p>';
    const s = f => nd(Math.round(l.reduce((t, a) => t + a[f], 0) * 100) / 100);
    return `<div class="tw"><table class="mdcf"><thead><tr><th>Área</th><th class="n">Pessoa-dia presente</th><th class="n">Horas extras (h)</th><th class="n">Equipamentos (h operadas)</th><th class="n">Equip. em hora extra (h)</th></tr></thead><tbody>${l.map(a => `<tr><td>${esc(AREA_S[a.area] || a.area)}</td><td class="n">${nd(a.pd)}</td><td class="n">${nd(a.he)}</td><td class="n">${nd(a.eqh)}</td><td class="n">${nd(a.eqhe)}</td></tr>`).join('')}<tr class="mdg-tot"><th>TOTAL</th><td class="n">${s('pd')}</td><td class="n">${s('he')}</td><td class="n">${s('eqh')}</td><td class="n">${s('eqhe')}</td></tr></tbody></table></div><p class="muted small">De onde vem: presença pela área da ficha; horas extras do ponto do Senior, na área onde foram feitas (RH › Banco de horas extras); equipamentos pela área do lançamento do dia.</p>`;
  }
  // Número da hora extra vira botão (dia com hora): toca e vê quem fez. f = função ou '*' (todas do dia).
  const celHE = (v, k, f, d, t) => (v ? `<td class="n${util(d) ? '' : ' mdg-fds'}"><button type="button" class="mdg-c" data-act="mdHE" data-k="${k}" data-f="${f}" data-d="${d}" data-t="${t}">${nd(v)}</button></td>` : `<td class="n${util(d) ? '' : ' mdg-fds'}">${nd(v)}</td>`);
  function tabHE(g, eqs, dias, rot, k) {
    const t = rot === 'noturnas' ? 'n' : 'd';
    const vis = g.linhas.filter(l => l.tot);
    const ls = (vis.length ? vis : []).map(l => `<tr><th class="mdg-f">${esc(l.nome)}</th>${dias.map(d => celHE(l.v[d], k, l.id, d, t)).join('')}<td class="n mdg-t">${nd(l.tot)}</td></tr>`).join('');
    const le = eqs.map(l => `<tr class="mdg-eq"><th class="mdg-f">${esc(l.nome)} <span class="muted small">(equipamento)</span></th>${dias.map(d => `<td class="n">${nd(l.v[d])}</td>`).join('')}<td class="n mdg-t">${nd(l.tot)}</td></tr>`).join('');
    if (!vis.length && !eqs.length) return `<p class="muted small">Nenhuma hora extra ${rot} no mês.</p>`;
    return `<div class="mdg-wrap"><table class="mdg" aria-label="Horas extras ${rot}"><thead>${cab(dias)}</thead><tbody>${ls}<tr class="mdg-tot"><th class="mdg-f">REALIZADO (pessoas)</th>${dias.map(d => celHE(g.tot[d], k, '*', d, t)).join('')}<td class="n mdg-t">${nd(g.s)}</td></tr>${le}</tbody></table></div>`;
  }
  // Pessoas por função em resumo (uma linha por função, com a cor do %); o dia a dia abre no botão ou ao tocar na função.
  function tabResumo(x) {
    const fs = resumoFuncoes(x.pes); const t = x.pes.tot;
    if (!fs.length) return vazio('Nenhuma função com contrato neste conjunto', 'Confira o contratado em Configurar contrato.');
    const pc = (r, p) => (p > 0 ? fmtNum(Math.round(r / p * 1000) / 10) + '%' : '—');
    const ls = fs.map(f => `<tr><th class="mdg-f"><button type="button" class="mdg-fun" data-act="mdFun" data-k="${x.k}" data-f="${esc(f.id)}">${esc(f.nome)}</button>${f.fixo ? ' <span class="muted small">(fixo)</span>' : ''}</th><td class="n">${nd(f.cont)}</td><td class="n">${nd(f.prev)}</td><td class="n">${nd(f.real)}</td><td class="n${f.falta < 0 ? ' mdg-neg' : ''}">${nd(f.falta)}</td><td class="n"><span class="mdg-pct ${f.tom}">${f.pct == null ? '—' : fmtNum(f.pct) + '%'}</span></td></tr>`).join('');
    return `<div class="mdg-wrap"><table class="mdg mdg-res" aria-label="Resumo por função · ${NOME_CJ[x.k]}"><thead><tr><th class="mdg-f">Função</th><th class="n">Contratado</th><th class="n">Previsto</th><th class="n">Realizado</th><th class="n">Diferença</th><th class="n">%</th></tr></thead><tbody>${ls}<tr class="mdg-tot"><th class="mdg-f">TOTAL</th><td class="n"></td><td class="n">${nd(t.sPrev)}</td><td class="n">${nd(t.sReal)}</td><td class="n${t.sFalta < 0 ? ' mdg-neg' : ''}">${nd(t.sFalta)}</td><td class="n">${pc(t.sReal, t.sPrev)}</td></tr></tbody></table></div>`;
  }
  function blocoConj(x) {
    const { k, pes, equ, he } = x; const idx = indiceMes(pes); const eqPct = equ.tot.sPrev ? Math.round(equ.tot.sReal / equ.tot.sPrev * 1000) / 10 : null;
    const inds = indicadores([
      { rotulo: `${INDICE[k]} (pessoas)`, valor: idx == null ? '—' : fmtNum(idx), unidade: '%', situacao: idx == null ? '' : idx >= 95 ? 'ok' : 'critico', meta: '95' },
      { rotulo: 'Faltas (pessoa-dia)', valor: nd(-pes.tot.sFalta), situacao: pes.tot.sFalta ? 'atencao' : 'ok' },
      { rotulo: 'Equipamentos (horas)', valor: eqPct == null ? '—' : fmtNum(eqPct), unidade: '%', situacao: eqPct == null ? '' : eqPct >= 95 ? 'ok' : 'atencao' },
      { rotulo: 'Horas extras (diurnas + noturnas)', valor: nd(he.diurnas.s + he.noturnas.s), unidade: 'h' }
    ]);
    const dia = U().gv === 'dia';
    const seg = `<div class="seg" role="tablist" aria-label="Ver as funções"><button type="button" role="tab" data-act="mdGv" data-v="res" aria-selected="${!dia}">Resumo</button><button type="button" role="tab" data-act="mdGv" data-v="dia" aria-selected="${dia}">Dia a dia</button></div>`;
    const fte = recolhido(`FTE do mês por função: real × contratado`, `<div class="mdg-wrap"><table class="mdg"><thead><tr><th class="mdg-f">Função</th><th class="n">Contratado</th><th class="n">FTE real</th><th class="n">Diferença</th></tr></thead><tbody>${pes.linhas.filter(linhaVisivel).map(l => { const c = l.adm + l.turno; const r = fteLinha(l); return `<tr><th class="mdg-f">${esc(l.nome)}</th><td class="n">${nd(c)}</td><td class="n">${nd(r)}</td><td class="n${r < c ? ' mdg-neg' : ''}">${nd(r - c)}</td></tr>`; }).join('')}</tbody></table></div><p class="muted small">FTE = realizado do mês ÷ 19 dias (ADM) ou 16 (turno), como a planilha de medição.</p>`);
    const fora = pes.fora.length ? `<p class="muted small">Fora da medição (cargo sem linha no contrato): ${pes.fora.map(f => `${esc(f.cargo || 'sem cargo')} (${f.n} pessoa-dia)`).join(' · ')}.</p>` : '';
    const nHE = nd(he.diurnas.s + he.noturnas.s); const ex = extras(x) || {};
    return `<section class="mdc-conj"><h3 class="mdc-tit">Coqueria · ${NOME_CJ[k]} · FATURAMENTO</h3>${inds}
      <div class="card"><header class="mdg-hd"><h2>Pessoas por função</h2>${seg}</header><div class="body">${dia ? tabPessoas(x) : tabResumo(x)}${fora}<p class="muted small">${dia ? `Amarelo: abaixo do previsto; vermelho: abaixo de 90%. Toque num número para ver quem foi contado${editaMedicao() ? ' e lançar gordura ou desconto' : ''}.` : 'Toque numa função para ver o dia a dia. Funções sem contrato e sem ninguém contado ficam de fora.'}</p></div></div>
      ${recolhido(`Equipamentos e glosa${eqPct == null ? '' : ` · ${fmtNum(eqPct)}%`}`, (ex.eq || '') + `<h4 class="mdg-sub">Dia a dia (horas)</h4><p class="muted small">Toque num número para ver os equipamentos do dia.</p>` + tabEquip(x))}
      ${recolhido(`Horas extras · ${nHE} h`, `<h4 class="mdg-sub">Diurnas</h4>${tabHE(he.diurnas, x.heq.diurnas, x.dias, 'diurnas', x.k)}<h4 class="mdg-sub">Noturnas</h4>${tabHE(he.noturnas, x.heq.noturnas, x.dias, 'noturnas', x.k)}${transfHE(x)}<h4 class="mdg-sub">Fora do faturamento</h4>${foraHE(x)}`)}
      ${recolhido('Por área (centro de custo)', tabAreas(x))}
      ${ex.ef ? recolhido('Efetivo real: quadro de fichas × contratado', ex.ef) : ''}${fte}</section>`;
  }
  const conjsVista = () => { const v = vista(); const cs = conjs(); return v === 'coq' ? cs : [v]; };
  const COMO = `<ul class="small mdg-como">
    <li><b>Pessoas</b>: presença pela Frequência (o lançado na Escala do dia e validado pelo RH). Cada função conta os presentes do dia, limitados ao contratado, mais os ajustes (gordura e descontos). Dia com * é provisório: alguma área ainda não foi validada pelo RH (veja a Conferência).</li>
    <li>Feriado e fim de semana zeram o ADM; o turno conta todo dia, até os postos do dia (metade do total de pessoas do turno). O dia só com hora extra fica fora (vai para as horas extras).</li>
    <li><b>Equipamentos</b>: cada operador ADM de equipamento no contrato é uma vaga de ${textoHorasEq()}. Faturado = horas lançadas em Operação › Equipamentos menos as paradas que descontam (glosa); o reserva cobre a vaga.</li>
    <li><b>Horas extras</b>: só as feitas <b>a pedido da ArcelorMittal</b>, com as horas do ponto do Senior (60% e 120%, diurnas e noturnas); a pedido da Dikma ou sem "a pedido de" ficam fora. Equipamentos pelos lançamentos em hora extra a pedido da ArcelorMittal.</li>
    <li><b>Índice</b> (ICCP no Pátio, ICCC na Bateria) = realizado ÷ previsto do mês. Meta: 95%.</li></ul>`;
  let PV = null; const prev = () => (PV ||= criarPrevia({ U, dadosConj, conjsVista, vista, editaMedicao }));
  function render0() {
    const u = U(); const ym = u.mes; const c = cfg();
    if (c === undefined) return carregando();
    const xs = conjsVista().map(k => dadosConj(k, ym));
    const barra = `<div class="row-gap mdc-barra"><button type="button" class="btn pri" data-act="mdcPdf">${I.dl} PDF para o cliente</button><button type="button" class="btn" data-act="mdcExcel">${I.dl} Excel</button>${prev().botao()}${editaMedicao() && !fechado() ? `<button type="button" class="btn" data-act="mdcCfg">Configurar contrato</button>` : ''}</div>`;
    const aviso = c && c.erro ? `<p class="err">Não foi possível ler a configuração do contrato (${c.erro === 'permission-denied' ? 'sem permissão' : esc(c.erro)}). Valem os números de novembro. Atualize a página; se continuar, confira o acesso ao módulo Medição em Administração › Usuários.</p>` : '';
    if (xs.some(x => !x)) return barra + aviso + carregando();
    const ate = xs[0].dias.length ? xs[0].dias[xs[0].dias.length - 1] : '';
    const f = fech(); const nProv = xs.reduce((s, x) => s + Object.values(x.val).filter(v => v.ok < v.tot).length, 0);
    const selo = f && f.st === 'fechado' ? `<p class="ok-box small"><b>Medição fechada</b> (versão ${f.ver || 1}${f.fech ? `, por ${esc(f.fech.nome || '')} em ${esc(String(f.fech.em || '').slice(8, 10))}/${esc(String(f.fech.em || '').slice(5, 7))}` : ''}). Ajustes travados; para mudar, o administrador reabre em Painel e fechamento.</p>` : '';
    const txt = selo + `<p class="ic-placar">${esc(nomeMes(ym))}${ate && ate < fimDoMes(ym) ? ` até ${ate.slice(8, 10)}/${ate.slice(5, 7)}` : ''} · pela Frequência validada pelo RH.${nProv ? ' <b class="md-aviso">Dias com * são provisórios.</b>' : ''}${xs.some(x => x.semPonto) ? ' <b>O ponto deste mês ainda não foi importado</b> (horas extras depois).' : ''}</p>` + recolhido('Como é calculado?', COMO);
    if (!xs[0].dias.length) return barra + aviso + vazio('O mês ainda não tem dias fechados');
    return barra + aviso + prev().bloco() + txt + xs.map(blocoConj).join('');
  }

  /* ---------- toque na célula: quem foi contado e ajuste ---------- */
  acoes.mdGv = (t, d) => { U().gv = d.v; render(); };
  // Toque numa função do resumo: o dia a dia dela (previsto × realizado), com as mesmas cores da grade.
  acoes.mdFun = (t, d) => {
    const x = dadosConj(d.k, U().mes); if (!x) return; const l = x.pes.linhas.find(z => z.id === d.f); if (!l) return;
    const ds = x.dias.filter(dt => l.prev[dt] || l.real[dt]);
    const tb = ds.length ? `<div class="mdg-wrap"><table class="mdg"><thead><tr><th class="mdg-f">Dia</th><th class="n">Pessoas</th><th class="n">Ausentes</th><th class="n">Previsto</th><th class="n">Realizado</th><th class="n">Diferença</th></tr></thead><tbody>${ds.map(dt => `<tr><th class="mdg-f">${dd(dt)} <span class="muted small">${['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'][new Date(dt + 'T12:00:00').getDay()]}</span></th><td class="n">${nd((l.pres[dt] || 0) + (l.aus[dt] || []).length)}</td><td class="n">${nd((l.aus[dt] || []).length)}</td><td class="n">${nd(l.prev[dt])}</td><td class="n"><button type="button" class="mdg-c ${tomDia(l.real[dt], l.prev[dt])}" data-act="mdCel" data-k="${x.k}" data-f="${esc(l.id)}" data-d="${dt}" data-t="p">${nd(l.real[dt])}</button></td><td class="n${(l.real[dt] || 0) < (l.prev[dt] || 0) ? ' mdg-neg' : ''}">${nd((l.real[dt] || 0) - (l.prev[dt] || 0))}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted small">Nenhum dia com previsto ou gente contada.</p>';
    sheet(`${l.nome} · ${NOME_CJ[x.k]}`, `<p>Contratado: <b>${nd(l.adm + l.turno)}</b> · previsto no mês: <b>${nd(l.tot.prev)}</b> · realizado: <b>${nd(l.tot.real)}</b></p>${tb}<p class="muted small">Pessoas = presentes + ausentes da função no dia. O previsto é o número do contrato: quem passa dele cobre ausências. Toque num realizado para ver os nomes.</p>`, [], () => {}, { fechar: 'Fechar' });
  };
  // Ausências do dia agrupadas pelo código (faltas primeiro, folgas por último)
  const ORD_AUS = ['FT', 'ASO', 'AT', 'AF', 'SP', 'AB', 'TR', 'FE', 'HE', 'F'];
  const ausDoDia = ls => {
    if (!ls || !ls.length) return '<p class="muted small">Nenhuma ausência desta função no dia.</p>';
    const g = new Map(); for (const a of ls) (g.get(a.v) || g.set(a.v, []).get(a.v)).push(a.nome);
    const ord = [...g.keys()].sort((a, b) => ((ORD_AUS.indexOf(a) + 1) || 50) - ((ORD_AUS.indexOf(b) + 1) || 50) || a.localeCompare(b));
    return `<p class="small m0"><b>Ausências (${ls.length}):</b></p>${ord.map(c => { const ns = g.get(c).sort(); return `<p class="small"><b>${esc(c === 'HE' ? 'Só hora extra' : NOMES_CODIGO[c] || c)} (${ns.length}):</b> ${ns.map(n => esc(n)).join(' · ')}</p>`; }).join('')}`;
  };
  // Quem fez hora extra no dia (do ponto do Senior), por função; na linha REALIZADO, todas as funções do dia.
  acoes.mdHE = (t, d) => {
    const x = dadosConj(d.k, U().mes); if (!x) return;
    const dt = d.d; const dBR = `${dt.slice(8, 10)}/${dt.slice(5, 7)}`; const g = d.t === 'n' ? x.he.noturnas : x.he.diurnas;
    const ls = d.f === '*' ? g.linhas.filter(l => l.quem && l.quem[dt]) : g.linhas.filter(l => l.id === d.f);
    const bloco = l => { const qs = (l.quem[dt] || []).slice().sort((a, b) => b.h - a.h || a.nome.localeCompare(b.nome)); const h = r2(qs.reduce((s2, q) => s2 + q.h, 0));
      return `${d.f === '*' ? `<h4 class="mdg-sub">${esc(l.nome)} · ${nd(h)} h</h4>` : ''}<table class="mdcf"><thead><tr><th>Colaborador</th><th class="n">Horas</th></tr></thead><tbody>${qs.map(q => `<tr><td>${esc(q.nome)}</td><td class="n">${nd(q.h)}</td></tr>`).join('')}</tbody></table>`; };
    const nP = new Set(ls.flatMap(l => (l.quem[dt] || []).map(q => q.mat))).size; const tot = r2(ls.reduce((s2, l) => s2 + (l.v[dt] || 0), 0));
    const tit = d.f === '*' ? 'Horas extras' : (ls[0] ? ls[0].nome : 'Horas extras');
    sheet(`${tit} ${d.t === 'n' ? 'noturnas' : 'diurnas'} · ${dBR}`, `<p>Pessoas: <b>${nP}</b> · horas: <b>${nd(tot)} h</b></p>${ls.length ? ls.map(bloco).join('') : '<p class="muted small">Ninguém com hora extra no dia.</p>'}<p class="muted small">Só a pedido da ArcelorMittal, com as horas do ponto do Senior. Hora extra feita em outro conjunto conta onde o serviço foi feito (RH › Banco de horas extras).</p>`, [], () => {}, { fechar: 'Fechar' });
  };
  acoes.mdCel = (t, d) => {
    const x = dadosConj(d.k, U().mes); if (!x) return;
    const dt = d.d; const dBR = `${dt.slice(8, 10)}/${dt.slice(5, 7)}`;
    if (d.t === 'e') {
      const e = x.equ.lista.find(z => z.id === d.f); if (!e) return;
      const g = x.equ.grupos ? x.equ.grupos.find(z => z.fun === e.fun) : null;
      if (g) {
        const ls = g.det[dt] || [];
        const tb = ls.length ? `<table class="mdcf"><thead><tr><th>Equipamento</th><th>Área do dia</th><th>Situação</th><th>Horas</th><th>Glosa</th><th>Abonado</th><th>Faturável</th></tr></thead><tbody>${ls.map(l => `<tr><th>${esc(`${l.tipo} ${l.eq}`.trim())}</th><td>${esc(l.area || "—")}</td><td>${esc(String(l.status || '').toLowerCase())}</td><td>${nd(l.alo)}</td><td>${nd(l.gl)}</td><td>${nd(l.ab)}</td><td><b>${nd(l.fat)}</b></td></tr>`).join('')}</tbody></table>` : '<p class="muted small">Nenhum equipamento deste tipo lançado no dia.</p>';
        sheet(`${g.nome} · ${dBR}`, `<p>No contrato: <b>${g.qtd}</b> (${nd(g.qtd * horasEqDia(dt))} h neste dia útil) · lançados: <b>${ls.length}</b> · faturado no dia: <b>${nd(x.equ.lista.filter(v => v.fun === g.fun).reduce((s2, v) => s2 + (v.real[dt] || 0), 0))} h</b></p>${tb}<p class="muted small">As horas vêm de Operação › Equipamentos. "Em manutenção" sem parada lançada conta o dia todo como glosa; "Fora de operação" sem parada é abonado. O que cada causa desconta fica em Medição › Equipamentos e glosa.</p>`, [], () => {}, { fechar: 'Fechar' });
        return;
      }
      sheet(`${e.tipo || ''} ${e.id} · ${dBR}`.trim(), `<p>Previsto: <b>${nd(e.prev[dt])} h</b> · operado: <b>${nd(e.op[dt] || 0)} h</b> · paradas que descontam (glosa): <b>${nd(e.gl[dt] || 0)} h</b> · paradas abonadas: <b>${nd(e.ab[dt] || 0)} h</b> · faturado: <b>${nd(e.real[dt])} h</b></p><p class="muted small">Mês fechado no modelo antigo.</p>`, [], () => {}, { fechar: 'Fechar' });
      return;
    }
    const l = x.pes.linhas.find(z => z.id === d.f); if (!l) return;
    const quem = (l.quem[dt] || []).slice().sort();
    const ajK = `${d.k}|${l.id}|${dt}`; const aj = ((docMes(U().mes) || {}).d || {}).aj || {}; const a = aj[ajK];
    // Pessoas da função no dia = presentes + ausentes. O previsto é o contrato, não o quadro: a sobra cobre ausências.
    const nAus = (l.aus[dt] || []).length; const nPes = (l.pres[dt] || 0) + nAus; const sobra = Math.max(0, nPes - (l.prev[dt] || 0));
    const leitura = l.prev[dt] ? `<p class="small muted">${nd(nPes)} ${nPes === 1 ? 'pessoa' : 'pessoas'} na função · ${nd(nAus)} ${nAus === 1 ? 'ausente' : 'ausentes'}${sobra ? ` · ${nd(sobra)} a mais que o contrato, que ${sobra === 1 ? 'cobre' : 'cobrem'} ausências` : ''}. O previsto (${nd(l.prev[dt])}) é o número do contrato, não o de pessoas.</p>` : '';
    const info = `<p>Pessoas na função: <b>${nd(nPes)}</b> · ausentes: <b>${nd(nAus)}</b> · presentes: <b>${nd(l.pres[dt] || 0)}</b> · previsto: <b>${nd(l.prev[dt])}</b> · realizado: <b>${nd(l.real[dt])}</b>${a ? ` · ajuste: <b>${a.v > 0 ? '+' : ''}${nd(a.v)}</b> (${esc(a.mot || '')})` : ''}</p>${leitura}
      ${quem.length ? `<p class="small"><b>Contados (${quem.length}):</b> ${quem.map(n => esc(n)).join(' · ')}</p>` : '<p class="muted small">Ninguém desta função presente no dia.</p>'}
      ${ausDoDia(l.aus[dt])}`;
    if (!editaMedicao() || fechado()) { sheet(`${l.nome} · ${dBR}`, info + (fechado() ? '<p class="muted small">Medição fechada: ajustes travados.</p>' : ''), [], () => {}, { fechar: 'Fechar' }); return; }
    formSheet(`${l.nome} · ${dBR}`, NOME_CJ[d.k], `${info}<div class="p-form"><label class="sel"><span>Ajuste (gordura +, desconto −)</span><input class="in" id="mdAjV" inputmode="decimal" value="${a ? String(a.v).replace('.', ',') : ''}" placeholder="Ex.: 1 ou -1"></label>
      <label class="sel"><span>Motivo</span><select class="in" id="mdAjM">${['Gordura (reforço de outra área)', 'ASO vencido', 'Pessoa de outra área cobrindo', 'Correção da presença', 'Outro'].map(m => `<option ${a && a.mot === m ? 'selected' : ''}>${esc(m)}</option>`).join('')}</select></label>
      <label class="sel"><span>Observação</span><input class="in" id="mdAjO" maxlength="150" value="${esc((a && a.obs) || '')}"></label><p class="muted small">Deixe o ajuste vazio para tirar.</p></div>`, 'Salvar', async () => {
      const s = String(document.getElementById('mdAjV').value || '').trim().replace(',', '.');
      if (s && !/^-?\d+(\.\d+)?$/.test(s)) throw new Error('Use um número, com vírgula se precisar (ex.: 1 ou -0,5).');
      const v = s ? Number(s) : 0; if (Math.abs(v) > 50) throw new Error('Ajuste grande demais.');
      await DB.medGravar(U().mes, 'aj', ajK, v ? { v, mot: document.getElementById('mdAjM').value, obs: document.getElementById('mdAjO').value.trim(), ...marca() } : null);
      DB.log(`Medição ${nomeMes(U().mes)}: ajuste ${v ? (v > 0 ? '+' : '') + v : 'retirado'} em ${l.nome} (${NOME_CJ[d.k]}) dia ${dBR}`, 'medicao');
      toast(v ? 'Ajuste salvo' : 'Ajuste retirado'); render();
    });
  };

  /* ---------- configurar o contrato ---------- */
  acoes.mdcCfg = () => {
    if (!editaMedicao()) return;
    if (fechado()) { toast('Medição deste mês fechada: reabra em Medição › Painel e fechamento para mudar o contrato.'); return; }
    const k = vista() === 'coq' ? conjs()[0] : vista(); const x = dadosConj(k, U().mes); const cf = cfgDe(k);
    const ymC = U().mes; const fun = FUNCOES.map(f => { const c = contratado(cf, k, f.id, ymC); return `<tr><th>${esc(f.nome)}</th><td><input class="in mdcf-n" data-f="${f.id}" data-l="adm" inputmode="decimal" value="${String(c.adm).replace('.', ',')}" aria-label="${esc(f.nome)} ADM"></td><td><input class="in mdcf-n" data-f="${f.id}" data-l="turno" inputmode="decimal" value="${String(r2(c.turno * 2)).replace('.', ',')}" aria-label="${esc(f.nome)} turno: total de pessoas"></td><td class="mdcf-postos" data-f="${f.id}">${nd(c.turno)}</td></tr>`; }).join('');
    const opt = sel => `<option value="">Fora da medição</option>${FUNCOES.map(f => `<option value="${f.id}" ${sel === f.id ? 'selected' : ''}>${esc(f.nome)}</option>`).join('')}`;
    const dep = cf.depara || {};
    const cargos = (x ? x.cargos : []).flatMap(c => [[c, false], [c, true]]).filter(([c, t]) => (x.ps || []).some(p => (p.cargo || '') === c && (x.dias.some(dt => turnoDe(p, dt)) === t)));
    const dp = cargos.map(([c, t]) => `<tr><th>${esc(c || 'Sem cargo')} <span class="muted small">${t ? 'turno' : 'ADM'}</span></th><td><select class="in mdcf-d" data-c="${esc(chaveCargo(c) + (t ? '|T' : '|A'))}">${opt(linhaDe(c, t, dep))}</select></td></tr>`).join('');
    const vg = vagasDoContrato(cf, k, ymC);
    const [hQui, hSex] = diasRefMes(ymC).map(horasEqDia);
    const eqs = vg.map(g => `<tr><th>${esc(g.nome)}</th><td>${g.qtd}</td><td>${hQui === hSex ? `${nd(g.qtd * hQui)} h` : `${nd(g.qtd * hQui)} h seg a qui · ${nd(g.qtd * hSex)} h sexta`}</td></tr>`).join('');
    formSheet(`Configurar contrato · ${NOME_CJ[k]}`, 'Vale para todos os meses até mudar. Os números de novembro já vêm preenchidos.',
      `<h4>Contratado por função</h4><label class="sel"><span>Vale a partir de</span><select class="in" id="mdcfDesde">${[-2, -1, 0, 1, 2].map(n => mesMais(ymC, n)).map(m => `<option value="${m}" ${m === ymC ? 'selected' : ''}>${esc(nomeMes(m))}</option>`).join('')}</select></label><p class="muted small">Os meses antes desta data continuam com o contratado de antes.</p><p class="muted small">No turno, digite o <b>total de pessoas</b> do contrato (todas as turmas). O sistema divide por 2 e conta os postos por dia (ex.: 12 pessoas = 6 postos).</p><table class="mdcf"><thead><tr><th>Função</th><th>ADM</th><th>Turno: total de pessoas</th><th>Postos por dia</th></tr></thead><tbody>${fun}</tbody></table>
      <h4>Cargo da ficha → função do contrato</h4><p class="muted small">Sugerido pelo nome do cargo. Mude só o que estiver errado.</p><table class="mdcf"><tbody>${dp || '<tr><td class="muted">Carregando as pessoas…</td></tr>'}</tbody></table>
      <h4>Equipamentos do contrato</h4><p class="muted small">Saem sozinhos do contratado ADM dos operadores acima (Mot Op equipamentos, Operador Mini Pá, Operador de Retro, Mini Escavadeira): cada operador = um equipamento de ${textoHorasEq()}. Para mudar, mude o contratado do operador. O tipo de cada equipamento vem do cadastro da frota.</p><table class="mdcf"><thead><tr><th>Equipamento</th><th>Quantidade</th><th>Horas no dia útil (fim do mês)</th></tr></thead><tbody>${eqs || '<tr><td class="muted">Nenhum operador de equipamento no contrato.</td></tr>'}</tbody></table>`, 'Salvar', async () => {
        const num = s => { const v = Number(String(s || '0').replace(',', '.')); if (!Number.isFinite(v) || v < 0 || v > 500) throw new Error('Contratado inválido: use números de 0 a 500.'); return v; };
        // No turno a pessoa digita o total de pessoas; o contrato guarda os postos por dia (metade)
        const funN = {}; document.querySelectorAll('.mdcf-n').forEach(i => { (funN[i.dataset.f] ||= {})[i.dataset.l] = i.dataset.l === 'turno' ? r2(num(i.value) / 2) : num(i.value); });
        const depN = { ...(cf.depara || {}) }; document.querySelectorAll('.mdcf-d').forEach(s => { const [c, t] = [s.dataset.c.slice(0, -2), s.dataset.c.slice(-1) === 'T']; const sug = linhaSugerida(c, t); if (s.value === sug) delete depN[s.dataset.c]; else depN[s.dataset.c] = s.value; });
        const desde = (document.getElementById('mdcfDesde') || {}).value || ymC;
        await DB.medCfgGravar(k, { fun: funN, vig: vigenciaNova(cf, k, desde, funN), depara: depN, eq: cf.eq || {} });
        DB.log(`Medição: configuração do contrato (${NOME_CJ[k]}) alterada, contratado a partir de ${nomeMes(desde)}`, 'medicao'); toast('Contrato salvo'); render();
      });
  };

  /* ---------- PDF e Excel no modelo do cliente ---------- */
  function papelConj(x) {
    const { pes, equ, he, heq, dias, k } = x;
    const th = (extra = []) => `<tr><th class="f">Função</th>${extra.map(t => `<th>${t}</th>`).join('')}${dias.map(d => `<th>${d.slice(8, 10)}/${['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'][+d.slice(5, 7) - 1]}</th>`).join('')}<th>Total</th></tr>`;
    const row = (nome, extra, vals, tot, cls = '') => `<tr class="${cls}"><td class="f">${esc(nome)}</td>${extra.map(v => `<td>${v}</td>`).join('')}${dias.map(d => `<td>${nd(vals[d])}</td>`).join('')}<td class="t">${nd(tot)}</td></tr>`;
    const faixa = (t, n) => `<tr class="faixa"><td colspan="${n}">${esc(t)}</td></tr>`;
    const nP = dias.length + 4, nH = dias.length + 2;
    const pess = `<table class="mdp"><thead>${th(['Adm', 'Turno'])}</thead><tbody>${faixa(`Coqueria - ${NOME_CJ[k]} - FATURAMENTO`, nP)}${pes.linhas.map(l => row(l.nome, [nd(l.adm), nd(l.turno)], l.real, l.tot.real)).join('')}
      ${row('PREVISTO', [nd(pes.linhas.reduce((s, l) => s + l.adm, 0)), nd(pes.linhas.reduce((s, l) => s + l.turno, 0))], pes.tot.prev, pes.tot.sPrev, 'tot')}${row('REALIZADO', ['', ''], pes.tot.real, pes.tot.sReal, 'tot')}${row('QTDE FALTAS', ['', ''], pes.tot.falta, pes.tot.sFalta, 'tot')}
      ${equ.grupos && equ.lista.length ? `${faixa('EQUIPAMENTOS - OPERADORES', nP)}${equ.lista.map(e => row(nomeEq(e), [nd(e.cont), ''], e.prev, e.tot.prev)).join('')}${row('PREVISTO', [nd(equ.lista.length), ''], equ.tot.prev, equ.tot.sPrev, 'tot')}
      ${faixa('EQUIPAMENTOS - MANUTENÇÃO', nP)}${equ.lista.map(e => row(nomeEq(e), ['', ''], e.gl, e.tot.gl)).join('')}${row('REALIZADO', ['', ''], equ.tot.gl, equ.tot.sGl, 'tot')}` : ''}
      ${faixa('EQUIPAMENTOS - FATURAMENTO', nP)}${equ.lista.map(e => row(equ.grupos ? nomeEq(e) : `${e.tipo} ${e.id}`.trim(), [nd(e.cont), ''], e.real, e.tot.real)).join('')}
      ${row('PREVISTO', [nd(equ.lista.reduce((s, e) => s + e.cont, 0)), ''], equ.tot.prev, equ.tot.sPrev, 'tot')}${row('REALIZADO', ['', ''], equ.tot.real, equ.tot.sReal, 'tot')}${row('QTDE FALTAS', ['', ''], equ.tot.falta, Math.round((equ.tot.sReal - equ.tot.sPrev) * 100) / 100, 'tot')}</tbody></table>`;
    const tabHe = (g, eqs, tit) => `<table class="mdp"><thead>${th()}</thead><tbody>${faixa(`Coqueria - ${NOME_CJ[k]} - ${tit}`, nH)}${g.linhas.map(l => row(l.nome, [], l.v, l.tot)).join('')}${row('REALIZADO', [], g.tot, g.s, 'tot')}
      ${faixa('EQUIPAMENTOS', nH)}${eqs.length ? eqs.map(l => row(l.nome, [], l.v, l.tot)).join('') : `<tr><td class="f" colspan="${nH}">Sem horas extras de equipamentos</td></tr>`}</tbody></table>`;
    const idx = indiceMes(pes);
    const f = fech(); const stTxt = f && f.st === 'fechado' ? `Versão ${f.ver || 1} · fechada${f.fech && f.fech.em ? ` em ${String(f.fech.em).slice(8, 10)}/${String(f.fech.em).slice(5, 7)}/${String(f.fech.em).slice(0, 4)}` : ''}` : 'PRÉVIA · medição ainda não fechada';
    const pg = (tit, corpo) => `<div class="mdpag"><div class="mdp-hd"><img src="img/relatorio/logos.png" alt="Dikma e ArcelorMittal"><div><b>${esc(tit)}</b><span>${esc(nomeMes(x.ym))} · Coqueria ${NOME_CJ[k]}${idx != null && tit.startsWith('MEDIÇÃO') ? ` · ${INDICE[k]} ${fmtNum(idx)}%` : ''} · ${esc(stTxt)}</span></div></div>${corpo}<div class="mdp-ass"><div><span></span>ASSINATURA DIKMA</div><div><span></span>ASSINATURA ARCELORMITTAL</div></div></div>`;
    return pg(`MEDIÇÃO DIKMA - ${nomeMes(x.ym).toUpperCase()}`, pess) + pg('HORAS EXTRAS DIKMA - DIURNAS', tabHe(he.diurnas, heq.diurnas, 'HORAS EXTRAS DIURNAS')) + pg('HORAS EXTRAS DIKMA - NOTURNAS', tabHe(he.noturnas, heq.noturnas, 'HORAS EXTRAS NOTURNAS'));
  }
  // Mês fechado: o PDF e o Excel só saem se os números de agora forem os mesmos da foto do fechamento.
  const mudouDepois = xs => { const f = fech(); if (!f || f.st !== 'fechado' || !f.snap) return []; return xs.flatMap(x => difFoto(f.snap[x.k], fotoConj(x)).map(t => `${NOME_CJ[x.k]}: ${t}`)); };
  acoes.mdcPdf = () => {
    const xs = conjsVista().map(k => dadosConj(k, U().mes)); if (xs.some(x => !x)) { toast('Espere o mês terminar de carregar'); return; }
    const md = mudouDepois(xs); if (md.length) { sheet('Os números mudaram depois do fechamento', `<p>O PDF não foi gerado: a medição fechada não bate com os dados de agora.</p><ul>${md.slice(0, 12).map(t => `<li>${esc(t)}</li>`).join('')}</ul><p class="muted small">Desfaça a mudança ou peça ao administrador para reabrir o mês em Medição › Painel e fechamento.</p>`, [], () => {}, { fechar: 'Fechar' }); return; }
    const view = document.getElementById('view'); if (!view) return;
    const box = document.createElement('div'); box.className = 'mdpapelbox paper'; box.innerHTML = xs.map(papelConj).join('');
    view.prepend(box); document.body.classList.add('mdprint');
    let feito = false; const volta = () => { if (feito) return; feito = true; box.remove(); document.body.classList.remove('mdprint'); window.removeEventListener('afterprint', volta); };
    window.addEventListener('afterprint', volta);
    setTimeout(() => window.print(), 300);
  };
  acoes.mdcExcel = async () => {
    const xs = conjsVista().map(k => dadosConj(k, U().mes)); if (xs.some(x => !x)) { toast('Espere o mês terminar de carregar'); return; }
    if (mudouDepois(xs).length) { toast('Os números mudaram depois do fechamento: veja em Medição › Conferência.'); return; }
    const abas = [];
    for (const x of xs) {
      const N = NOME_CJ[x.k]; const ds = x.dias; const cd = ds.map(d => `${d.slice(8, 10)}/${d.slice(5, 7)}`);
      const r = v => Math.round((Number(v) || 0) * 100) / 100;
      abas.push({ nome: `${N} - Medição`, linhas: [['Função', 'Adm', 'Turno', ...cd, 'Total'], ...x.pes.linhas.map(l => [l.nome, l.adm, l.turno, ...ds.map(d => r(l.real[d])), r(l.tot.real)]),
        ['PREVISTO', '', '', ...ds.map(d => r(x.pes.tot.prev[d])), r(x.pes.tot.sPrev)], ['REALIZADO', '', '', ...ds.map(d => r(x.pes.tot.real[d])), r(x.pes.tot.sReal)], ['QTDE FALTAS', '', '', ...ds.map(d => r(x.pes.tot.falta[d])), r(x.pes.tot.sFalta)],
        ...(x.equ.grupos && x.equ.lista.length ? [[], ['EQUIPAMENTOS - OPERADORES', 'Cont.', ''], ...x.equ.lista.map(e => [nomeEq(e), e.cont, '', ...ds.map(d => r(e.prev[d])), r(e.tot.prev)]), ['PREVISTO', x.equ.lista.length, '', ...ds.map(d => r(x.equ.tot.prev[d])), r(x.equ.tot.sPrev)],
          [], ['EQUIPAMENTOS - MANUTENÇÃO', '', ''], ...x.equ.lista.map(e => [nomeEq(e), '', '', ...ds.map(d => r(e.gl[d])), r(e.tot.gl)]), ['REALIZADO', '', '', ...ds.map(d => r(x.equ.tot.gl[d])), r(x.equ.tot.sGl)]] : []),
        [], ['EQUIPAMENTOS - FATURAMENTO', 'Cont.', ''], ...x.equ.lista.map(e => [x.equ.grupos ? nomeEq(e) : `${e.tipo} ${e.id}`.trim(), e.cont, '', ...ds.map(d => r(e.real[d])), r(e.tot.real)]),
        ['PREVISTO', '', '', ...ds.map(d => r(x.equ.tot.prev[d])), r(x.equ.tot.sPrev)], ['REALIZADO', '', '', ...ds.map(d => r(x.equ.tot.real[d])), r(x.equ.tot.sReal)], ['QTDE FALTAS', '', '', ...ds.map(d => r(x.equ.tot.falta[d])), r(x.equ.tot.sReal - x.equ.tot.sPrev)]] });
      for (const [g, eqs, nm] of [[x.he.diurnas, x.heq.diurnas, 'HE diurnas'], [x.he.noturnas, x.heq.noturnas, 'HE noturnas']]) {
        abas.push({ nome: `${N} - ${nm}`, linhas: [['Função', ...cd, 'Total'], ...g.linhas.map(l => [l.nome, ...ds.map(d => r(l.v[d])), r(l.tot)]), ['REALIZADO', ...ds.map(d => r(g.tot[d])), r(g.s)], [], ['EQUIPAMENTOS'], ...eqs.map(l => [l.nome, ...ds.map(d => r(l.v[d])), r(l.tot)])] });
      }
      // Ajustes com motivo, para conferência
      const aj = Object.entries(((docMes(x.ym) || {}).d || {}).aj || {}).filter(([kk]) => kk.startsWith(x.k + '|'));
      if (aj.length) abas.push({ nome: `${N} - Ajustes`, linhas: [['Data', 'Função', 'Ajuste', 'Motivo', 'Observação', 'Por'], ...aj.map(([kk, v]) => { const [, f, d] = kk.split('|'); return [`${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`, (funcaoDe(f) || {}).nome || f, v.v, v.mot || '', v.obs || '', v.nome || '']; })] });
    }
    await baixarExcel(`Medição DIKMA - ${nomeMes(U().mes)}`, abas).catch(e => toast(e.message || 'Não foi possível exportar'));
  };
  return { render: render0, dadosConj, cfg };
}
