// Dikma Gestão — módulo RH: Frequência (folha de 16 a 15), Férias, Importar planilhas e Treinamentos e ASO (telas/treinos.js).
// A presença de quem está nas Atividades é a mesma do Efetivo diário (situacao): o líder marca na Operação,
// a Frequência vê e corrige aqui. Quem não está nas Atividades (gestão, apoio) fica só na folha (freqcomp).
// Férias marcadas aqui aparecem sozinhas como FE no Efetivo diário e na folha.
import { SETS, SET_KEYS, AREA_S, today, add, ddmm, MESES_L, DAYS } from '../contas/cal.js';
import { normRegime, letra, comoEra } from '../contas/escala.js';
import { editaAdm, indiceFerias, indiceAdmissao, ehAdminU } from '../contas/acessos.js';
import { quadroEf, aguardandoEf, podeEf, ultimaEf, horaEf } from '../contas/efetivo-dia.js';
import { etiqueta, passo, atencao as atencaoPainel } from '../ui/padrao.js';
import { atencaoFreq } from '../contas/ind-atencao.js';
import { podeAbrir } from '../nucleo/navegacao.js';
import { baixarExcel, dataBR } from '../ui/exportar.js';
import { diasDaCompetencia, competenciaDe, normNome, criarBusca, prepararImportacao, lerFrequencia, lerFerias, abasDoXLSX, addDias, NOMES_CODIGO, unirGrupos } from '../contas/planilhas-adm.js';
import { CODIGOS_LANC, JUS_CODS, textoJus, MOTIVOS_JUS } from '../ui/presenca.js';
import { abrirSituacao } from '../ui/janela-situacao.js';
import { gruposDoPerfil, lerPonto, resumoDias, agoraLocal } from '../contas/janela-situacao.js';
import { resumoDia as resumoPonto, entrada, MOTIVOS_PONTO, validacaoDe, novaValidacao, textoValidacao, LADO_VAL } from '../contas/ponto.js';
import { HE_ORIG } from '../calc/presenca.js';
import { MOTIVOS_HE } from './horas-justificativas.js';
import { caixaBusca } from '../ui/busca.js';
import { abrirAtestado, verDeclaracao } from '../ui/atestado.js';
import { ehDecl, diasDoAtestado } from '../contas/atestados.js';
import { UNIDADES, unidadeDe } from '../contas/colab-rh.js';
import { passaFiltroFreq, filtrosFreqAtivos, rotasFreq, marcasFreq, passaCartao, CARTOES_FREQ } from '../contas/filtro-freq.js';
import { gruposPelaFicha, folhaPelaFicha, SEM_FICHA } from '../contas/folha-ficha.js';
import { repetidosNaFolha } from '../contas/duplicados.js';
import { situacaoDoDia, contagemDia, CONTA_DECL as CONTA, NOMES_COM_DECL, NOME_DECL, ehDeclaracao, AUSENCIA, presente as presenteSit } from '../contas/situacao.js';
import { dBR as fmtD } from '../contas/formato.js';
import { textoMudanca, comHistorico } from '../contas/ferias-plano.js';
import { criarFolhaPonto } from './folha-ponto.js';

// As abas deste módulo (nome, grupo e subtítulo) ficam declaradas em navegacao.js.

// Códigos que dá para lançar na folha (os mesmos do Efetivo diário, mais abono e suspensão).
const CODS = CODIGOS_LANC;
// CONTA (colunas de total da folha) vem da tabela única de códigos (situacao.js).
const DIA_L = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

export function criarAdministrativo(X) {
  const { DB, esc, title, I, sheet, formSheet, toast, render, UI } = X;
  const ME = () => X.ME;
  const $ = id => document.getElementById(id);
  const TODAY = today();
  const A = () => DB.cache.adm || { ferias: [], comps: {}, sit: { patio: {}, bateria: {}, sinter: {} }, colabs: { patio: [], bateria: [], sinter: [] }, rh: [] };
  const U = UI.a; // valores iniciais em nucleo/estado.js
  const pode = () => editaAdm(ME()) && (!X.podeItem || X.podeItem('i_freq'));
  const dBR = s => fmtD(s, '—');
  const nomeComp = c => { const [a, m] = c.split('-').map(Number); return `${MESES_L[m - 1]} ${a}`; };
  // A folha aparece pelas datas (16 a 15), como o RH confere: "16/10 a 15/11/2026".
  const periodoComp = c => { const d = diasDaCompetencia(c); if (!d.length) return nomeComp(c); const i = d[0], f = d[d.length - 1]; return `${i.slice(8)}/${i.slice(5, 7)}${i.slice(0, 4) !== f.slice(0, 4) ? '/' + i.slice(0, 4) : ''} a ${f.slice(8)}/${f.slice(5, 7)}/${f.slice(0, 4)}`; };
  const compMais = (c, n) => { let [a, m] = c.split('-').map(Number); m += n; while (m > 12) { m -= 12; a++; } while (m < 1) { m += 12; a--; } return `${a}-${String(m).padStart(2, '0')}`; };

  /* ---------- presença de cada pessoa num dia ---------- */
  let FI = null, FIv = null;
  const ferIdx = () => { const l = A().ferias; if (FIv !== l) { FI = indiceFerias(l); FIv = l; } return FI; };
  const colabPorId = conj => { const m = new Map(); (A().colabs[conj] || []).forEach(c => m.set(c.id, c)); return m; };
  // dt: regime e turma daquele dia (a troca de escala só vale a partir da data dela)
  function regimeTurma(conj, g, p, cmap, dt) {
    // a ficha (RH › Colaboradores) manda na letra e na escala quando diz
    const pf = X.escalaFicha ? X.escalaFicha({ mat: p.mat, nome: p.nome }, dt || TODAY) : null; if (pf) return pf;
    const c0 = p.ativ ? cmap.get(p.ativ) : null; const c = c0 && dt ? comoEra(c0, dt) : c0;
    const turno = p.turno != null ? p.turno : g.turno; // grupos pela ficha: cada um leva o turno do grupo da planilha
    const regime = c ? c.regime : turno ? (/3\s*X\s*3/i.test(g.nome) ? '3X3' : '4X4') : 'ADMINISTRATIVO';
    // letra: a da Escala do dia (que vem da ficha); sem ela, a da ficha; a da planilha só em último caso
    return { regime, turma: (c && letra(c.turma)) || (X.turmaFicha ? X.turmaFicha(p.nome) : '') || letra(p.turma) || '' };
  }
  // { v: código, auto: veio da escala/férias/padrão, por: 'lancado' | 'desligado' | 'ferias' | 'escala' | 'padrao' }
  // per: turno do dia pela letra ('D' diurno, 'N' noturno; a noite conta no dia em que começa)
  // A conta é a mesma do Efetivo diário (situacao.js): lançado, depois desligamento (da folha ou da demissão na ficha),
  // férias, folga da escala (com feriados e turma pela ficha quando falta a letra) e presente.
  // Quem foi ligado à Presença depois de a folha ter lançamentos próprios: vale a Escala do dia e, nos dias em que ela não
  // tem nada, o que já estava na folha (nada do histórico se perde).
  const daFolha = (doc, p, dt) => (((doc && doc.d) || {})[p.k] || {})[dt];
  // turno (ciclo conhecido): folga (F) e presente (P) que vieram da folha/planilha não valem; manda a escala da turma.
  // Ocorrências de verdade da folha (falta, atestado, férias, suspensão, abono, hora extra…) continuam valendo.
  const lancadoDe = (conj, doc, p, dt, turno) => {
    const s = p.ativ ? ((A().sit[conj] || {})[dt.slice(0, 7)] || {})[p.ativ + '|' + dt] : ''; if (s) return s;
    const f = daFolha(doc, p, dt); return f && turno && (f === 'F' || f === 'P') ? '' : f;
  };
  // admissão pela ficha do RH: antes dela a pessoa não tem frequência nem ponto (fica "–", fora do quadro)
  let ADMi = null, ADMk = null;
  const admitidoEm = p => { const rh = A().rh || []; if (ADMk !== rh) { ADMi = indiceAdmissao(rh); ADMk = rh; } return ADMi(p); };
  const desligadoEm = p => { const a = p.desligado || '', b = X.desligadoDe ? X.desligadoDe(p) : ''; return a && b ? (a < b ? a : b) : a || b; };
  // Hora extra lançada na Operação (lançamento de equipamento com status de hora extra): entra na folha pelo nome do operador.
  let HEOP = null, HEOPv = -1;
  const heOperacao = (nome, dt) => {
    if (DB.heOpWatch) DB.heOpWatch(dt.slice(0, 7));
    if (!HEOP || HEOPv !== (DB.cache.heOpV || 0)) { HEOPv = DB.cache.heOpV || 0; HEOP = new Map(); for (const l of Object.values(DB.cache.heOp || {}).flat()) HEOP.set(normNome(l.op) + '|' + l.data, l); }
    return HEOP.get(normNome(nome) + '|' + dt) || null;
  };
  function codigo(conj, comp, doc, g, p, dt, cmap) {
    const E = X.escala(); const rt = regimeTurma(conj, g, p, cmap, dt);
    const pv = E.previsto(normRegime(rt.regime, E.regimes), rt.turma || (X.turmaFicha ? X.turmaFicha(p.nome) : ''), dt);
    const s = situacaoDoDia(p, dt, {
      lancado: () => lancadoDe(conj, doc, p, dt, !!(pv && pv.ciclo)), turnoDesde: TODAY, desligadoEm, admitidoEm, ferias: (x, d) => ferIdx()({ mat: x.mat, nome: x.nome }, d),
      escala: E, regime: () => normRegime(rt.regime, E.regimes), turma: () => rt.turma, turmaFicha: X.turmaFicha, hoje: TODAY
    });
    if (s.por === 'lancado') return ['P', 'HE', 'ATR', 'SA'].includes(s.v) ? { v: s.v, auto: false, per: s.periodo } : s.v === 'AT' && ehDeclaracao(jusDe(conj, doc, p, dt)) ? { v: 'AT', auto: false, decl: true } : { v: s.v, auto: false };
    // nada lançado na folha, mas a Operação lançou hora extra para essa pessoa nesse dia
    if ((s.por === 'escala' || s.por === 'padrao') && dt <= TODAY) { const h = heOperacao(p.nome, dt); if (h) return { v: 'HE', auto: true, por: 'operacao', motivo: `lançada na Operação · ${h.eq}${h.he ? ' · ' + String(h.he).replace('.', ',') + ' h' : ''}` }; }
    if (s.por === 'escala') return { v: 'F', auto: true, por: 'escala', motivo: s.motivo };
    if (s.por === 'padrao') return { v: s.v, auto: true, por: 'padrao', per: s.periodo };
    return { v: s.v, auto: true, por: s.por === 'desligado' ? 'padrao' : s.por };
  }
  // Folga no fim de semana (pela escala ou gravada) aparece como S (sábado) ou D (domingo) em vez de F (a conta continua
  // sendo folga). O D de domingo é a letra da célula; o selo redondo D/N (turno dia/noite) só aparece em dia trabalhado.
  const rotuloSit = (c, dt) => { if (c.decl) return 'DC'; if (c.v !== 'F') return c.v; const w = new Date(dt + 'T12:00:00').getDay(); return w === 6 ? 'S' : w === 0 ? 'D' : 'F'; };
  // Grupos do mesmo líder escritos de jeitos diferentes (TOBIAS, TOBIAS SOUZA, TOBIAS SUZA) viram um grupo só;
  // quem edita grava a folha já arrumada.
  const compDoc = (conj, comp) => {
    DB.admWatch(conj, comp); const doc = A().comps[conj + '|' + comp];
    if (doc && !doc._unidos && !folhaPelaFicha(comp)) {
      const u = unirGrupos(doc.grupos || [], A().rh || []); const sig = l => JSON.stringify(l.map(g => [g.nome, g.pessoas.length]));
      const mudou = sig(u) !== sig(doc.grupos || []); doc.grupos = u; doc._unidos = true;
      if (mudou && pode()) DB.admSalvarGrupos(conj, comp, u);
    }
    if (doc && !folhaPelaFicha(comp)) ligarPresenca(conj, doc);
    return doc;
  };
  // Frequência e Presença em sincronia:
  // 1) quem está na folha sem ligação, mas tem o mesmo nome ou matrícula na Escala do dia, passa a usar a mesma presença
  //    (fica gravado na folha na próxima vez que quem edita mexer nos grupos);
  // 2) quem está na Escala do dia e não está na folha aparece no fim, num grupo por área (PRESENÇA · área), com a mesma
  //    presença. Esses grupos não são gravados na folha: tocar no nome inclui a pessoa num grupo da folha.
  const LIG = new WeakMap();
  function ligarPresenca(conj, doc) {
    const cs = A().colabs[conj] || []; if (LIG.get(doc) === cs) return; LIG.set(doc, cs);
    if (!cs.length) return;
    const ids = new Set(cs.map(c => c.id)); const usados = new Set();
    for (const g of doc.grupos || []) for (const p of g.pessoas || []) if (p.ativ && ids.has(p.ativ)) usados.add(p.ativ);
    const busca = criarBusca(cs.filter(c => !usados.has(c.id)));
    for (const g of doc.grupos || []) for (const p of g.pessoas || []) {
      if (p.ativ && ids.has(p.ativ)) continue;
      const at = busca(p.nome, p.mat); if (!at || usados.has(at.item.id)) continue;
      p.ativ = at.item.id; usados.add(at.item.id);
    }
  }
  function foraDaFolha(conj, doc, datas) {
    const usados = new Set(); if (doc) for (const g of doc.grupos || []) for (const p of g.pessoas || []) if (p.ativ) usados.add(p.ativ);
    const por = new Map();
    for (const c of A().colabs[conj] || []) {
      if (usados.has(c.id)) continue;
      const p = { k: 'at:' + c.id, nome: c.nome, mat: c.mat ? String(c.mat) : '', turma: letra(c.turma) || '', obs: '', notas: [], ativ: c.id, desligado: null, virt: true };
      const dem = desligadoEm(p); if (dem && dem <= datas[0]) continue; // já desligado antes do período
      const a = c.area || ''; if (!por.has(a)) por.set(a, []); por.get(a).push(p);
    }
    return [...por.entries()].sort((x, y) => (AREA_S[x[0]] || x[0]).localeCompare(AREA_S[y[0]] || y[0]))
      .map(([a, ps]) => ({ nome: 'PRESENÇA · ' + String(AREA_S[a] || a || 'sem área').toUpperCase(), turno: false, virt: true, pessoas: ps.sort((x, y) => x.nome.localeCompare(y.nome)) }));
  }
  // Grupos da folha + os da Escala do dia que faltam na folha (mesma ordem de índice em toda a tela).
  // Da folha de 16/10 a 15/11/2026 em diante, os grupos vêm das fichas (Gestão › Colaboradores): ver contas/folha-ficha.js.
  const GF = new Map();
  function gruposDaFicha(conj, comp, doc) {
    const ks = Object.keys(A().colabs).sort(); const dep = [doc, A().rh, ...ks.map(k => A().colabs[k])];
    const m = GF.get(conj + '|' + comp); if (m && m.dep.length === dep.length && m.dep.every((x, i) => x === dep[i])) return m.gr;
    const outros = ks.filter(k => k !== conj).flatMap(k => A().colabs[k] || []);
    const gr = gruposPelaFicha({ fichas: A().rh || [], colabs: A().colabs[conj] || [], outros, folha: (doc && doc.grupos) || [], ini: diasDaCompetencia(comp)[0], desligadoEm, letra });
    GF.set(conj + '|' + comp, { dep, gr }); return gr;
  }
  // Unidade (Coqueria, Sinter, Alto Forno): a escolhida na ficha; senão a marca da planilha importada (Sinter) e,
  // por fim, pela área da Escala do dia ou pela Área/Setor da ficha. U.fUn = filtro "Unidade" (vale na Frequência,
  // no Excel da folha, no Conferir para fechar e nos Indicadores da frequência).
  const FM = new WeakMap();
  const fichaPorMat = () => { const rh = A().rh || []; let m = FM.get(rh); if (!m) { m = new Map(rh.map(c => [String(c.mat), c])); FM.set(rh, m); } return m; };
  function unidadeDaPessoa(p, cmap) {
    const fi = (p.mat && fichaPorMat().get(String(p.mat))) || {}; const c = p.ativ ? cmap.get(p.ativ) : null;
    return unidadeDe({ ...fi, un: fi.un || p.un || '' }, (c && c.area) || '');
  }
  const naUnidade = (p, cmap) => !U.fUn || unidadeDaPessoa(p, cmap) === U.fUn;
  const areaNaUnidade = a => !U.fUn || unidadeDe({}, a) === U.fUn;
  const semAcentoArq = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, '-');
  const comUn = t => (U.fUn ? `${t} · ${U.fUn}` : t);
  const gruposDe = (conj, comp, doc) => (folhaPelaFicha(comp) ? gruposDaFicha(conj, comp, doc) : [...((doc && doc.grupos) || []), ...foraDaFolha(conj, doc, diasDaCompetencia(comp))]);

  /* ---------- topo: Pátio | Bateria e competência ---------- */
  // Conjuntos que a pessoa vê aqui (nos Indicadores, só os do escopo) e áreas (o "Vê" com área: só as dele).
  const conjsOk = () => (X.conjs ? X.conjs() : SET_KEYS);
  const areasOk = () => (X.areas ? X.areas() : []);
  const conjOk = () => { const l = conjsOk(); if (l.length && !l.includes(U.conj)) { U.conj = l[0]; U.fArea = U.fRota = ''; } return U.conj; };
  function topo(view) {
    if (view !== 'afreq' && view !== 'fpainel') return '';
    conjOk(); const cs = view === 'fpainel' ? conjsOk() : SET_KEYS;
    return `${cs.length > 1 ? `<div class="seg setsw" role="tablist" aria-label="Conjunto">${cs.map(k => `<button type="button" role="tab" data-a="conj" data-v="${k}" aria-selected="${U.conj === k}">${SETS[k].curto}</button>`).join('')}</div>` : ''}
      ${view === 'fpainel' ? `<label class="sel"><span>Unidade</span><select class="in" id="aUn" aria-label="Unidade"><option value="">Todas</option>${UNIDADES.map(u => `<option value="${u}" ${U.fUn === u ? 'selected' : ''}>${u}</option>`).join('')}</select></label>` : ''}
      ${passo({ texto: periodoComp(U.comp), ant: 'data-a="comp" data-v="-1"', prox: 'data-a="comp" data-v="1"', rotAnt: 'Competência anterior', rotProx: 'Próxima competência' })}`;
  }

  /* ---------- Frequência ---------- */
  function totais(conj, comp, doc, g, p, datas, cmap) {
    const t = { FT: 0, ATR: 0, SA: 0, AT: 0, AB: 0, SP: 0, HE: 0, FE: 0 };
    t.DC = 0; for (const dt of datas) { const x = codigo(conj, comp, doc, g, p, dt, cmap); const c = x.decl ? 'DC' : x.v; if (c in t) t[c]++; }
    return t;
  }
  // Frequência com o mesmo visual e funcionamento do Efetivo diário: grupos que recolhem, busca, filtro de grupo,
  // legenda das siglas, ✓ = presente, rodapé com presentes do dia. A folha vai de 16 a 15.
  const funcaoRH = () => { const m = new Map(); for (const c of A().rh || []) if (c.mat) m.set(String(c.mat), c.funcao || ''); return m; };
  const presente = presenteSit; // tabela única (situacao.js)
  // contagem do dia a partir dos códigos já calculados: a mesma do Efetivo diário (escalados = sem folga, férias e desligado)
  const contar = lista => contagemDia(lista, '', { sitDe: c => c });
  // Justificativa do dia: quem está nas Atividades usa a mesma do Efetivo diário (situacao); os demais, a da folha.
  const jusFolha = (doc, p, dt) => (((doc && doc.jus) || {})[p.k] || {})[dt];
  const jusDe = (conj, doc, p, dt) => { const j = p.ativ ? (((A().jus || {})[conj] || {})[dt.slice(0, 7)] || {})[p.ativ + '|' + dt] || jusFolha(doc, p, dt) : jusFolha(doc, p, dt); return j || null; };
  function vFreq() {
    const conj = U.conj, comp = U.comp, doc = compDoc(conj, comp);
    if (doc === undefined) return '<div class="card skel"><i></i><i></i><i></i></div>';
    if (!doc) {
      const ant = compDoc(conj, compMais(comp, -1));
      return `<div class="card"><div class="empty"><b>A folha de ${periodoComp(comp)} (${SETS[conj].curto}) ainda não foi aberta.</b><br>${ant && pode() ? `<button class="btn pri quebra" data-a="abrirComp">Abrir a folha com os grupos de ${periodoComp(compMais(comp, -1))}</button>` : ant === null ? 'Sem folha anterior. O administrador importa as planilhas em Importar planilhas.' : ''}</div></div>`;
    }
    const datas = diasDaCompetencia(comp); const cmap = colabPorId(conj); const fRH = funcaoRH();
    // No celular a folha mostra uma semana por vez (os 30 dias não cabem): ‹ › troca a semana dentro da competência.
    const mob = X.isMobile();
    const semanas = []; datas.forEach((dt, i) => { const dw = new Date(dt + 'T12:00:00').getDay(); if (!semanas.length || dw === 1) semanas.push([]); semanas[semanas.length - 1].push(i); });
    if (U.fSem == null || !semanas[U.fSem]) { const iH = datas.indexOf(TODAY); U.fSem = iH >= 0 ? semanas.findIndex(w => w.includes(iH)) : 0; }
    if (U.fDia && !datas.includes(U.fDia)) U.fDia = '';
    // Jeito de ver: Dia (abre no dia de hoje), Semana ou Mês (no celular o mês vira semana, porque não cabe).
    if (!['dia', 'semana', 'mes'].includes(U.modo)) U.modo = hojeNaComp(datas) ? 'dia' : mob ? 'semana' : 'mes';
    const diaVer = U.fDia || (U.modo === 'dia' ? (hojeNaComp(datas) ? TODAY : datas[datas.length - 1]) : '');
    const vi = diaVer ? [datas.indexOf(diaVer)] : (mob || U.modo === 'semana') ? semanas[U.fSem] : datas.map((_, i) => i);
    const ncol = vi.length + (mob ? 1 : 2 + CONTA.length);
    const q = normNome(U.q || ''); const ed = pode();
    const GR = gruposDe(conj, comp, doc);
    // mesma pessoa em duas linhas (cadastro repetido ou matrícula diferente entre ficha, Escala do dia e folha)
    const REP = repetidosNaFolha(GR.flatMap(g => g.pessoas.filter(p => !desligadoEm(p) || desligadoEm(p) > datas[0])));
    if (U.grp == null || (U.grp !== '*' && !GR[+U.grp])) U.grp = '*';
    // Filtros: área, rota e turno (contas/filtro-freq.js); a área e a rota vêm da Escala do dia.
    const F = { area: U.fArea || '', rota: U.fRota || '', turno: U.fTurno || '' };
    const unidadeP = p => unidadeDaPessoa(p, cmap);
    const filtra = !!(F.area || F.rota || F.turno || U.fCard || U.fUn); const procura = !!q || filtra;
    const diaRef = U.fDia || (hojeNaComp(datas) ? TODAY : datas[datas.length - 1]);
    const passa = (g, p) => { if (U.fUn && unidadeP(p) !== U.fUn) return false; if (!(F.area || F.rota || F.turno)) return true; const c = p.ativ ? cmap.get(p.ativ) : null; const rt = regimeTurma(conj, g, p, cmap, diaRef); return passaFiltroFreq({ area: (c && c.area) || '', rota: (c && c.rota) || '', regime: rt.regime, turma: rt.turma }, F); };
    const todos = U.grp === '*' || !!q;
    const vis = GR.map((g, gi) => ({ g, gi, ps: g.pessoas.filter(p => (!q || normNome(p.nome).includes(q)) && passa(g, p)) })).filter(x => (x.ps.length || (ed && !procura && !x.g.virt && !x.g.auto)) && (todos || String(x.gi) === String(U.grp))); // grupo vazio: só quem edita vê (para incluir, renomear ou apagar)
    const recolhe = todos && !procura && vis.length > 4;
    const ab = new Set(U.abertos);
    const hojeNa = datas.includes(TODAY);
    const resumo = { FT: 0, AT: 0, AB: 0, SP: 0, HE: 0, FE: 0, pessoas: 0 };
    const pres = datas.map(() => 0), quadro = datas.map(() => 0);
    const cartoes = { atencao: 0, FT: 0, semjus: 0, AT: 0, HE: 0, FE: 0 };
    let corpo = '';
    // De férias no dia de referência (o dia escolhido; na semana ou no mês, hoje, ou o último dia mostrado): saem do grupo
    // do líder e ficam num bloco próprio no fim. Os números do grupo e do rodapé já não contam férias (contagemDia).
    const visDatas = vi.map(j => datas[j]);
    const refFer = diaVer || (visDatas.includes(TODAY) ? TODAY : visDatas[visDatas.length - 1] <= TODAY ? visDatas[visDatas.length - 1] : visDatas[0]);
    const iFer = datas.indexOf(refFer); const ferRows = [];
    for (const x of vis) {
      const { g, gi } = x;
      // Marcas dos dias que estão na tela (cartões do topo); tocar num cartão deixa só quem tem aquilo.
      const cods0 = x.ps.map(p => datas.map(dt => codigo(conj, comp, doc, g, p, dt, cmap)));
      const mk = x.ps.map((p, i) => marcasFreq(vi.map(j => { const c = cods0[i][j]; const dt = datas[j]; return { v: c.v, semJus: !c.auto && JUS_CODS.includes(c.v) && dt <= TODAY && !((ju => ju && ju.cod === c.v)(jusDe(conj, doc, p, dt))) }; }), { duplicado: REP.has(p.k), semFicha: !!p.semFicha }));
      mk.forEach(m => { for (const k of Object.keys(cartoes)) cartoes[k] += k === 'atencao' ? m.atencao : m[k]; });
      const fica = x.ps.map((_, i) => passaCartao(mk[i], U.fCard));
      const ps = x.ps.filter((_, i) => fica[i]); const cods = cods0.filter((_, i) => fica[i]);
      if (!ps.length && U.fCard) continue;
      const tot = cods.map(l => { const t = { FT: 0, AT: 0, AB: 0, SP: 0, HE: 0, FE: 0 }; l.forEach(c => { if (c.v in t) t[c.v]++; }); return t; });
      tot.forEach(t => { for (const k of Object.keys(resumo)) if (k in t) resumo[k] += t[k]; }); resumo.pessoas += ps.length;
      datas.forEach((_, i) => { const ct = contar(cods.map(l => l[i])); quadro[i] += ct.escalados; pres[i] += ct.presentes; });
      const iH = datas.indexOf(TODAY);
      const ctH = hojeNa ? contar(cods.map(l => l[iH])) : null;
      const ph = ctH ? ctH.presentes : null, eh = ctH ? ctH.escalados : null;
      const aberto = !recolhe || ab.has(String(gi));
      const isFer = i => !!(cods[i][iFer] && cods[i][iFer].v === 'FE'); const nFerG = ps.filter((_, i) => isFer(i)).length;
      if (todos && (nFerG < ps.length || (ed && !g.virt && !g.auto))) corpo += `<tr class="grp-row"><th colspan="${ncol}">${recolhe ? `<button type="button" class="efg${aberto ? ' on' : ''}" data-a="grupo" data-v="${gi}" aria-expanded="${aberto}"><svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg><b>${esc(g.nome)}</b></button>` : `<button class="btn ghost link" data-a="soGrupo" data-v="${gi}">${esc(g.nome)}</button>`}${g.virt ? ' <span class="tag">fora da folha</span>' : ''}${ed && !g.virt && !g.auto ? ` <button class="btn ghost sm" data-a="addPessoa" data-v="${gi}">${I.plus} Pessoa</button><button class="btn ghost sm" data-a="renGrupo" data-v="${gi}" aria-label="Renomear o grupo ${esc(g.nome)}">Renomear</button>` : ''}<span class="gcount">${ph != null ? `${ph}/${eh} presentes hoje${(() => { const pp = { D: 0, N: 0 }; cods.forEach(l => { const c = l[iH]; if (presente(c.v) && c.per) pp[c.per]++; }); return pp.D + pp.N ? ` (${pp.D} dia · ${pp.N} noite)` : ''; })()}${ps.length - nFerG > eh ? ` · ${ps.length - nFerG - eh} de folga` : ''}${nFerG ? ` · ${nFerG} de férias` : ''}` : `${ps.length} pessoa${ps.length > 1 ? 's' : ''}`}</span></th></tr>`;
      ps.forEach((p, i) => {
        if (!aberto && !isFer(i)) return;
        const t = tot[i];
        const linha = `<tr><td class="fnome"><button type="button" class="btn ghost link" data-a="pessoa" data-g="${gi}" data-p="${esc(p.k)}"><b>${esc(title(p.nome))}</b></button><div class="muted small">${REP.has(p.k) ? '<span class="tag warn" title="A mesma pessoa aparece em duas linhas: corrija a ficha em RH › Colaboradores">duplicado</span> ' : ''}${q || isFer(i) ? esc(g.nome) + ' · ' : ''}${(tu => (tu ? `<span class="tag">turma ${esc(tu)}</span> ` : ''))(regimeTurma(conj, g, p, cmap, diaRef).turma)}${p.virt ? 'na Presença, fora da folha' : p.ativ ? 'Escala do dia' : 'só na folha'}${p.semFicha ? ' · sem ficha' : ''}${p.desligado ? ' · desligado ' + ddmm(p.desligado) : ''}${mob && fRH.get(String(p.mat)) ? ' · ' + esc(title(fRH.get(String(p.mat)))) : ''}</div></td>${mob ? '' : `<td class="muted small">${esc(title(fRH.get(String(p.mat)) || ''))}</td>`}${vi.map(j => {
          const c = cods[i][j]; const dt = datas[j]; const nm = c.por === 'admissao' ? 'antes da admissão' : c.decl ? NOME_DECL : NOMES_CODIGO[c.v] || 'sem lançamento';
          const ju = !c.auto && JUS_CODS.includes(c.v) ? jusDe(conj, doc, p, dt) : null; const semJus = !c.auto && JUS_CODS.includes(c.v) && !(ju && ju.cod === c.v) && dt <= TODAY;
          const rs = c.por === 'admissao' ? '–' : rotuloSit(c, dt);
          const tt = `${dBR(dt)} · ${rs === 'S' ? 'Sábado, folga' : rs === 'D' ? 'Domingo, folga' : nm}${c.por === 'ferias' ? ' (férias)' : c.por === 'escala' ? ' (folga pela escala)' : c.por === 'operacao' ? ` (${c.motivo})` : ''}${c.per ? ` · turno ${c.per === 'N' ? 'noturno' : 'diurno'}` : ''}${ju && ju.cod === c.v ? ' · ' + textoJus(ju) : semJus ? ' · sem justificativa' : ''}`;
          return `<td class="c${dt === TODAY ? ' today' : ''}"><button class="sit ${c.decl ? 'DC' : c.v}${c.auto && c.v !== 'P' ? ' auto' : ''}${dt > TODAY ? ' fut' : ''}${semJus ? ' semjus' : ''}" ${ed && c.por !== 'admissao' ? `data-a="cel" data-g="${gi}" data-p="${esc(p.k)}" data-dt="${dt}"` : 'disabled'} aria-label="${esc(title(p.nome))}, ${esc(tt)}" title="${esc(tt)}">${c.v === 'P' ? I.ok : rs}${c.per ? `<i class="peri ${c.per}" aria-hidden="true">${c.per}</i>` : ''}</button></td>`;
        }).join('')}${mob ? '' : CONTA.map(k => `<td class="c num tot${t[k] ? ' on' : ''}">${t[k] || ''}</td>`).join('')}</tr>`;
        if (isFer(i)) ferRows.push(linha); else corpo += linha;
      });
    }
    if (ferRows.length) {
      const abF = !recolhe || ab.has('fer');
      corpo += `<tr class="grp-row"><th colspan="${ncol}">${recolhe ? `<button type="button" class="efg${abF ? ' on' : ''}" data-a="grupo" data-v="fer" aria-expanded="${abF}"><svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg><b>DE FÉRIAS</b></button>` : '<b>DE FÉRIAS</b>'}<span class="gcount">${ferRows.length} pessoa${ferRows.length === 1 ? '' : 's'} em ${ddmm(refFer)} · fora do efetivo do dia</span></th></tr>${abF ? ferRows.join('') : ''}`;
    }
    const head = `<tr><th class="fnome">Colaborador</th>${mob ? '' : '<th>Função</th>'}${vi.map(j => datas[j]).map(dt => { const d = new Date(dt + 'T12:00:00'); return `<th class="c${dt === TODAY ? ' today' : ''}${[0, 6].includes(d.getDay()) ? ' fds' : ''}">${DIA_L[d.getDay()]}<br><span class="thd">${dt.slice(8)}</span></th>`; }).join('')}${mob ? '' : CONTA.map(k => `<th class="c" title="${NOMES_COM_DECL[k]}">${k}</th>`).join('')}</tr>`;
    const foot = vis.length ? `<tfoot><tr><th colspan="${mob ? 1 : 2}" class="fnome">Presentes</th>${vi.map(i => [datas[i], i]).map(([dt, i]) => `<td class="c num${dt === TODAY ? ' today' : ''}">${dt > TODAY ? '' : `<b class="${pres[i] < quadro[i] ? 'menos' : ''}">${pres[i]}</b><span class="muted">/${quadro[i]}</span>`}</td>`).join('')}${mob ? '' : CONTA.map(k => `<td class="c num tot">${resumo[k] || ''}</td>`).join('')}</tr></tfoot>` : '';
    const nPes = GR.reduce((n, g) => n + g.pessoas.length, 0); const nFora = GR.filter(g => g.virt).reduce((n, g) => n + g.pessoas.length, 0);
    const nRep = (() => { const ns = new Set(); for (const g of GR) for (const p of g.pessoas) if (REP.has(p.k)) ns.add(normNome(p.nome)); return ns.size; })();
    const pelaFicha = folhaPelaFicha(comp); const nSem = GR.filter(g => g.nome === SEM_FICHA).reduce((n, g) => n + g.pessoas.length, 0);
    const periodoVer = diaVer ? `${DAYS[(new Date(diaVer + 'T12:00:00').getDay() + 6) % 7].toLowerCase()} ${dBR(diaVer)}${diaVer === TODAY ? ' (hoje)' : ''}` : vi.length < datas.length ? `${ddmm(datas[vi[0]])} a ${ddmm(datas[vi[vi.length - 1]])}` : `${dBR(datas[0])} a ${dBR(datas[datas.length - 1])}`;
    const iDv = diaVer ? datas.indexOf(diaVer) : -1;
    const navDia = diaVer ? passo({ classe: 'fq-navdia', texto: periodoVer, ant: `data-a="fdia" data-v="${datas[iDv - 1] || ''}"`, prox: `data-a="fdia" data-v="${datas[iDv + 1] || ''}"`, antOff: !(iDv > 0), proxOff: !(iDv < datas.length - 1), rotAnt: 'Dia anterior', rotProx: 'Dia seguinte', extra: diaVer !== TODAY && hojeNaComp(datas) ? '<button type="button" class="btn ghost sm" data-a="fdia" data-v="' + TODAY + '">Hoje</button>' : '' }) : '';
    const modos = `<div class="fq-modo"><div class="seg" role="tablist" aria-label="Ver por">${[['dia', 'Dia'], ['semana', 'Semana'], ['mes', 'Mês']].map(([k, t]) => `<button type="button" role="tab" data-a="modo" data-v="${k}" aria-selected="${(diaVer ? 'dia' : mob && U.modo === 'mes' ? 'semana' : U.modo) === k}">${t}</button>`).join('')}</div>${navDia}</div>`;
    if (U.fCard && !CARTOES_FREQ.some(c => c[0] === U.fCard)) U.fCard = ''; // cartão que saiu do topo (10/12/2026)
    const cards = `<div class="fq-cards" role="group" aria-label="Mostrar só">${CARTOES_FREQ.map(([k, t]) => `<button type="button" class="fq-card fq-${k}${U.fCard === k ? ' on' : ''}${cartoes[k] ? '' : ' zero'}" data-a="card" data-v="${k}" aria-pressed="${U.fCard === k}"><b class="num">${cartoes[k]}</b><span>${t}</span></button>`).join('')}</div>${U.fCard ? `<p class="m0 small muted">Mostrando só: <b>${esc((CARTOES_FREQ.find(c => c[0] === U.fCard) || [])[1] || '')}</b> em ${periodoVer}. <button type="button" class="btn ghost link" data-a="card" data-v="${esc(U.fCard)}">Mostrar todos</button></p>` : ''}`;
    const ajuda = `<details class="legdet body pb0 pt0"><summary>Como funciona e legenda das siglas</summary><div class="stackcol small">
        <p class="m0">${ed ? 'Toque no dia para mudar a situação; para vários dias seguidos (ex.: atestado de 3 dias), escolha a situação e depois "até quando".' : 'Somente leitura.'} Toque no nome para ver o resumo do mês da pessoa.</p>
        ${pelaFicha ? `<p class="m0 muted">Os grupos vêm do líder imediato de cada ficha em RH › Colaboradores (supervisão = líder da ficha do líder). Para mudar líder, função ou área, edite a ficha.</p>` : ''}
        ${nFora ? `<p class="m0 muted">${nFora} pessoa${nFora === 1 ? '' : 's'} da Escala do dia ${nFora === 1 ? 'não está' : 'não estão'} na folha: ${nFora === 1 ? 'aparece' : 'aparecem'} no fim, em PRESENÇA · área, com a mesma presença.${ed ? ' Toque no nome para incluir num grupo da folha.' : ''}</p>` : ''}
        <div class="legend sitleg"><span><span class="sit P">${I.ok}</span> Presente</span><span><span class="sit P">${I.ok}<i class="peri D">D</i></span> Turno diurno</span><span><span class="sit P">${I.ok}<i class="peri N">N</i></span> Turno noturno (conta no dia em que começa)</span><span><span class="sit F auto">F</span> Folga pela escala</span><span><span class="sit F auto">S</span><span class="sit F auto">D</span> Folga no sábado / domingo</span><span><span class="sit FE auto">FE</span> Férias (do cadastro de férias)</span>${CODS.filter(c => c !== 'P').map(c => `<span><span class="sit ${c}">${c}</span> ${NOMES_CODIGO[c]}</span>`).join('')}<span><span class="sit DC">DC</span> ${NOME_DECL} (lançada em Atestados e declarações)</span><span><span class="sit FT semjus">FT</span> Sem justificativa: toque para justificar</span><span class="muted">Quem está na Escala do dia tem a mesma presença aqui e lá.</span></div></div></details>`;
    return `${quadroEfRH(conj, datas)}
      <div class="card"><header><h2>Frequência</h2><p>${SETS[conj].curto} · folha de ${dBR(datas[0])} a ${dBR(datas[datas.length - 1])}${ed ? '' : ' · somente leitura'}</p><span class="r">${!X.framed ? '<button class="btn sm" data-a="fechar">Conferir para fechar</button>' : ''}${ed && !pelaFicha ? `<button class="btn sm" data-a="novoGrupo">${I.plus} Grupo</button>` : ''}</span></header>
        <div class="body stackcol fq-topo">${modos}${cards}</div>
        <div class="body lbar efbar efbar1">${caixaBusca('aQ', U.q || '', 'Nome do colaborador')}${q ? `<span class="muted small"><b>${resumo.pessoas}</b> encontrado${resumo.pessoas === 1 ? '' : 's'}</span><button class="btn sm ghost" data-a="limparQ">Limpar busca</button>` : `<label class="sel efrota"><span>Grupo</span><select class="in" id="aGrp"><option value="*" ${U.grp === '*' ? 'selected' : ''}>Todos os grupos (${nPes} pessoas)</option>${GR.map((g, gi) => `<option value="${gi}" ${String(U.grp) === String(gi) ? 'selected' : ''}>${esc(g.nome)}</option>`).join('')}</select></label>`}${X.isMobile() ? '' : filtrosFreq(conj, datas, F, resumo.pessoas)}${!X.framed && !X.isMobile() ? `<button class="btn sm" data-a="exportar" style="margin-left:auto">${I.dl} Exportar Excel</button>` : ''}</div>
        ${X.isMobile() ? `<div class="body pt0 lbar efbar ffreq">${filtrosFreq(conj, datas, F, resumo.pessoas)}</div>` : ''}
        ${recolhe ? `<div class="body pt0 pb0 efabre"><button class="btn ghost link" data-a="todos">${ab.size ? 'Recolher todos os grupos' : 'Abrir todos os grupos'}</button><span class="muted small">${vis.length} grupos · toque num grupo para ver as pessoas</span></div>` : ''}
        ${ajuda}
        ${pelaFicha && nSem ? `<p class="body pt0 pb0 m0 small"><button type="button" class="btn sm" data-a="soGrupo" data-v="${GR.findIndex(g => g.nome === SEM_FICHA)}">Ver as ${nSem} pessoa${nSem === 1 ? '' : 's'} sem ficha</button> <span class="muted">cadastre em RH › Colaboradores com a mesma matrícula</span></p>` : ''}
        ${REP.size ? `<div class="body pt0 pb0"><div class="aviso warn small"><b>${nRep} colaborador${nRep === 1 ? ' aparece' : 'es aparecem'} duas vezes</b> (marcado${nRep === 1 ? '' : 's'} com <span class="tag warn">duplicado</span>): cadastro repetido ou matrícula diferente entre a ficha e a Escala do dia. A correção é feita na ficha, em RH › Colaboradores. <button type="button" class="btn sm" data-act="irDuplicados">Corrigir em Colaboradores</button></div></div>` : ''}
        ${!diaVer && vi.length < datas.length ? `<div class="semnav body pt0 pb0"><button class="btn ghost sm" data-a="fsem" data-v="-1" ${U.fSem ? '' : 'disabled'} aria-label="Semana anterior">‹</button><b>${ddmm(datas[vi[0]])} a ${ddmm(datas[vi[vi.length - 1]])}</b><span class="muted small">semana ${U.fSem + 1} de ${semanas.length}</span><button class="btn ghost sm" data-a="fsem" data-v="1" ${U.fSem < semanas.length - 1 ? '' : 'disabled'} aria-label="Próxima semana">›</button></div>` : ''}
        <div class="tw freqtw${!diaVer && vi.length < datas.length ? ' semana' : ''}${diaVer ? ' umdia' : ''}"><table class="efd freq"><thead>${head}</thead><tbody>${corpo || `<tr><td colspan="${ncol}" class="empty">${procura ? 'Ninguém encontrado com essa busca ou esses filtros.' : 'Nenhuma pessoa neste grupo.'}</td></tr>`}</tbody>${foot}</table></div></div>`;
  }
  const hojeNaComp = datas => datas.includes(TODAY);
  // Segunda linha de filtros: dia (uma coluna só), área, rota (da área escolhida) e turno. "Limpar" desliga todos.
  function filtrosFreq(conj, datas, F, n) {
    const cs = A().colabs[conj] || []; const areas = areasEfRH(conj); const rotas = rotasFreq(cs, F.area);
    const turmas = [...new Set(cs.map(c => letra(c.turma)).filter(Boolean))].sort();
    const op = (v, t, at) => `<option value="${esc(v)}" ${v === at ? 'selected' : ''}>${esc(t)}</option>`;
    const sel = (id, rot, opts) => `<label class="sel"><span>${rot}</span><select class="in" id="${id}" aria-label="${rot}">${opts}</select></label>`;
    const nAt = filtrosFreqAtivos({ ...F, dia: '' }) + (U.fCard ? 1 : 0) + (U.fUn ? 1 : 0);
    return `${sel('aUn', 'Unidade', op('', 'Todas', U.fUn || '') + ['Coqueria', 'Sinter', 'Alto Forno'].map(u => op(u, u, U.fUn || '')).join(''))}
      ${sel('aArea', 'Área', op('', 'Todas as áreas', F.area) + areas.map(a => op(a, AREA_S[a] || a, F.area)).join(''))}
      ${sel('aRota', 'Rota', op('', 'Todas as rotas', F.rota) + rotas.map(r => op(r, title(r), F.rota)).join(''))}
      ${sel('aTurno', 'Turno', op('', 'Todos', F.turno) + op('ADM', 'Administrativo', F.turno) + op('TURNO', 'Turno (todas as turmas)', F.turno) + turmas.map(t => op(t, 'Turma ' + t, F.turno)).join(''))}
      ${nAt ? `<span class="muted small"><b>${n}</b> pessoa${n === 1 ? '' : 's'} · ${nAt} filtro${nAt > 1 ? 's' : ''}</span><button type="button" class="btn sm ghost" data-a="limparF">Limpar filtros</button>` : ''}`;
  }
  // Efetivo do dia: cada área com o status do envio do líder; o RH · Administrativo valida ou devolve (com motivo) e
  // reabre o dia validado (o administrador também). Status em contas/efetivo-dia.js; o líder envia na Operação › Presença.
  const quemEf = () => ({ valida: pode(), admin: ehAdminU(ME()) });
  const diasEf = datas => datas.filter(d => d <= TODAY);
  function diaEfRH(datas) { const ds = diasEf(datas); if (!ds.includes(U.efD)) U.efD = ds.includes(TODAY) ? TODAY : ds[ds.length - 1] || null; return U.efD; }
  const areasEfRH = conj => { const tem = new Set((A().colabs[conj] || []).map(c => c.area)); return [...SETS[conj].areas, ...(SETS[conj].gerais || [])].filter(a => tem.has(a)); };
  function quadroEfRH(conj, datas) {
    const dia = diaEfRH(datas); if (!dia || !DB.efDocs) return '';
    const docs = DB.efDocs(conj); const ds = diasEf(datas); const i = ds.indexOf(dia); const q = quemEf();
    const linhas = quadroEf(U.fArea ? [U.fArea] : areasEfRH(conj), docs, dia, TODAY).map(x => {
      const env = ultimaEf(x.doc, 'enviado');
      const det = x.st === 'devolvido' ? `Devolvido por ${esc(x.doc.nome)}: ${esc(x.doc.mot)}` : x.st === 'validado' ? `Validado por ${esc(x.doc.nome)} em ${horaEf((ultimaEf(x.doc, 'validado') || {}).em)}` : x.st === 'aberto' ? `Reaberto por ${esc(x.doc.nome)}; aguardando novo envio` : env ? `Enviado por ${esc(env.nome)} em ${horaEf(env.em)}` : 'O líder ainda não enviou';
      const bts = [podeEf('validado', x.doc, q) ? `<button type="button" class="btn sm pri" data-a="efVal" data-v="${esc(x.area)}">Validar</button>` : '',
        podeEf('devolvido', x.doc, q) ? `<button type="button" class="btn sm" data-a="efDev" data-v="${esc(x.area)}">Devolver</button>` : '',
        podeEf('aberto', x.doc, q) ? `<button type="button" class="btn sm" data-a="efReab" data-v="${esc(x.area)}">Reabrir</button>` : ''].join('');
      return `<div class="efenv"><div class="minw"><div class="row-gap"><b>${esc(AREA_S[x.area] || x.area)}</b>${etiqueta(x.nome, x.tom)}</div><div class="muted small">${det}</div></div>${bts ? `<div class="row-gap">${bts}</div>` : ''}</div>`;
    }).join('');
    const ag = aguardandoEf(docs).filter(d => datas.includes(d.data) && d.data !== dia);
    const nav = passo({ texto: `${dBR(dia)}${dia === TODAY ? ' (hoje)' : ''}`, ant: `data-a="efDia" data-v="${ds[i - 1] || ''}"`, prox: `data-a="efDia" data-v="${ds[i + 1] || ''}"`, antOff: !(i > 0), proxOff: !(i < ds.length - 1), rotAnt: 'Dia anterior', rotProx: 'Dia seguinte' });
    // No celular o quadro fica recolhido (só a contagem), para a folha aparecer logo.
    const st = {}; quadroEf(U.fArea ? [U.fArea] : areasEfRH(conj), docs, dia, TODAY).forEach(x => { st[x.nome] = (st[x.nome] || 0) + 1; });
    const resumoSt = Object.entries(st).map(([k, n]) => `${k}: ${n}`).join(' · ');
    const valTodas = quadroEf(U.fArea ? [U.fArea] : areasEfRH(conj), docs, dia, TODAY).filter(x => podeEf('validado', x.doc, q)).length;
    const btVal = valTodas > 1 ? `<button type="button" class="btn sm pri" data-a="efValTodas">Validar todas (${valTodas})</button>` : '';
    if (X.isMobile()) return `<details class="card efenvcard efrec"><summary><b>Efetivo do dia</b> <span class="muted small">${dBR(dia)}${dia === TODAY ? ' (hoje)' : ''} · ${esc(resumoSt)}</span></summary><div class="body pt0">${nav}</div>
      ${ag.length ? `<div class="body pt0 pb0 efst">Aguardando validação em outros dias: ${ag.slice(0, 8).map(d => `<button type="button" class="btn ghost link" data-a="efDia" data-v="${d.data}">${ddmm(d.data)} · ${esc(AREA_S[d.area] || d.area)}</button>`).join(' ')}</div>` : ''}
      <div class="body stackcol">${linhas || '<p class="muted m0">Nenhuma área com pessoas na Presença.</p>'}</div></details>`;
    // Computador (10/12/2026): fica recolhido numa linha (dia, resumo, Validar todas); "Ver áreas" abre a lista.
    const verAreas = !!U.efVer;
    return `<div class="card efenvcard efcomp"><header><h2>Efetivo do dia</h2><p>${esc(resumoSt) || 'nenhuma área'}</p><span class="r">${nav}${btVal}<button type="button" class="btn sm" data-a="efVer" aria-expanded="${verAreas}">${verAreas ? 'Esconder áreas' : 'Ver áreas'}</button></span></header>
      ${!verAreas ? '' : `${ag.length ? `<div class="body pt0 pb0 efst">Aguardando validação em outros dias: ${ag.slice(0, 8).map(d => `<button type="button" class="btn ghost link" data-a="efDia" data-v="${d.data}">${ddmm(d.data)} · ${esc(AREA_S[d.area] || d.area)}</button>`).join(' ')}${ag.length > 8 ? ` e mais ${ag.length - 8}` : ''}</div>` : ''}
      <div class="body stackcol">${linhas || '<p class="muted m0">Nenhuma área com pessoas na Presença.</p>'}</div>`}${!verAreas && ag.length ? `<div class="body pt0 pb0 efst">Aguardando validação em outros dias: ${ag.length}</div>` : ''}</div>`;
  }
  function efAcaoRH(area, acao, mot = '', ok = '') { efAcao(U.conj, U.efD, area, acao, mot, ok); }
  // Medição › Conferência: validar de uma vez as áreas de um dia que o líder já enviou. Devolve quantas validou
  // (null se o cadastro do RH ainda não chegou).
  function validarAreasDia(conj, dia, areas) {
    if (!(A().colabs[conj] || []).length) return null; // cadastro ainda carregando (a trava do dia precisa das pessoas da área)
    const docs = DB.efDocs(conj) || {}; const q = quemEf(); let n = 0;
    for (const a of areas) if (podeEf('validado', docs[`${dia}_${a}`] || null, q)) { efAcao(conj, dia, a, 'validado'); n++; }
    return n;
  }
  // Validar, devolver ou reabrir o Efetivo do dia de uma área (também usado pela Folha de ponto).
  function efAcao(conj, dia, area, acao, mot = '', ok = '') {
    const doc = DB.efDocs(conj)[`${dia}_${area}`] || null;
    if (!podeEf(acao, doc, quemEf())) { toast('Não é possível fazer isso neste dia.'); return; }
    DB.efGravar(conj, dia, area, acao, mot, (A().colabs[conj] || []).filter(c => c.area === area).map(c => c.id));
    DB.log(`Efetivo do dia: ${{ validado: 'validou', devolvido: 'devolveu', aberto: 'reabriu' }[acao]} ${AREA_S[area] || area} de ${ddmm(dia)} (${SETS[conj].curto})${mot ? ' · ' + mot : ''}`, 'rh');
    if (ok) toast(ok); render();
  }
  const achar = (doc, gi, k, conj = U.conj, comp = U.comp) => { const g = gruposDe(conj, comp, doc)[+gi]; return { g, p: g && g.pessoas.find(x => x.k === k) }; };
  // Lançar: a mesma janela da Escala do dia (ui/janela-situacao.js): grupos, os campos de cada situação numa janela só.
  // opt = { conj, comp, validar } · validar = { tipo, aoFim } (RH › Folha de ponto): mostra "Vale o ponto / Vale a escala".
  function lancar(gi, k, dt, opt = {}) {
    const conj = opt.conj || U.conj, comp = opt.comp || U.comp, doc = A().comps[conj + '|' + comp]; if (!doc) return;
    const { g, p } = achar(doc, gi, k, conj, comp); if (!p) return;
    const cmap = colabPorId(conj); const atual = codigo(conj, comp, doc, g, p, dt, cmap);
    const datas = diasDaCompetencia(comp);
    const jAt0 = jusDe(conj, doc, p, dt); const jAt = jAt0 && jAt0.cod === atual.v ? jAt0 : null;
    // hora extra já gravada (mesma da Escala do dia): a janela mostra tudo e não apaga o que o RH completou
    const heAt0 = (() => { if (!p.ativ || !DB.sitInfo) return {}; const i = DB.sitInfo(p.ativ + '|' + dt, conj); return { orig: i.he || undefined, hed: i.hed }; })();
    const chave = p.ativ ? p.ativ + '|' + dt : '';
    // dias seguidos com o mesmo lançamento à mão ("Voltar ao automático" desfaz todos de uma vez)
    const mesmoDepois = []; if (!atual.auto) for (const d of datas.filter(x => x > dt)) { const c2 = codigo(conj, comp, doc, g, p, d, cmap); if (c2.auto || c2.v !== atual.v) break; mesmoDepois.push(d); }
    const pulsar = () => { const b = document.querySelector(`[data-a="cel"][data-p="${CSS.escape(p.k)}"][data-dt="${dt}"]`); if (b && X.pulsar) X.pulsar(b); };
    const quem = () => ({ uid: ME() ? ME().uid : '', nome: ME() ? (ME().nome || ME().login || '') : '', em: agoraLocal() });
    // grava o código nos dias (e limpa a justificativa de outro código); devolve o desfazer
    const aplicar = (cod, lista) => {
      const antes = lista.map(x => [x, codigo(conj, comp, doc, g, p, x, cmap), jusDe(conj, doc, p, x)]);
      lista.forEach(x => { DB.admSetCodigo(conj, comp, p, x, cod); const ju = jusDe(conj, doc, p, x); if (ju && ju.cod !== cod) DB.admSetJus(conj, comp, p, x, null); if (p.ativ && X.limparPresenca) X.limparPresenca(conj, p.ativ, x, cod); limparFolha(conj, comp, doc, p, x, cod); });
      DB.log(`Frequência: ${title(p.nome)} → ${cod ? NOMES_CODIGO[cod] : 'automático'} ${lista.length > 1 ? `de ${ddmm(dt)} a ${ddmm(lista[lista.length - 1])}` : 'em ' + ddmm(dt)}`, 'rh');
      return () => { antes.forEach(([x, c, ju]) => { DB.admSetCodigo(conj, comp, p, x, c.auto ? '' : c.v); DB.admSetJus(conj, comp, p, x, ju || null); }); render(); };
    };
    const aviso = (cod, lista) => `${title(p.nome).split(' ')[0]}: ${(cod ? NOMES_CODIGO[cod] : 'automático').toLowerCase()}${lista.length > 1 ? ` em ${lista.length} dias` : ''}`;
    // Validação (Folha de ponto): grava junto da resposta do líder (situacao.pt)
    let validar = null;
    if (opt.validar && p.ativ) {
      const pc = pontoDe(p, dt); const r0 = DB.ptResposta ? DB.ptResposta(conj, chave) : null; const rh0 = validacaoDe(r0);
      validar = { pontoCod: pc ? pc.cod : '', escalaCod: atual.v, escalaTxt: (atual.decl ? NOME_DECL : NOMES_CODIGO[atual.v] || atual.v || '').toLowerCase(), resp: r0 && r0.ok ? r0 : (rh0 && rh0.lado === 'escala' ? rh0 : null), motivos: MOTIVOS_PONTO, feito: rh0 ? textoValidacao(rh0) : '',
        aoValidar: async (lado, d) => {
          const cod = lado === 'escala' ? atual.v : codigo(conj, comp, A().comps[conj + '|' + comp] || doc, g, p, dt, cmap).v;
          await DB.setSitExtra('pt', chave, novaValidacao(DB.ptResposta(conj, chave), { lado, cod, tipo: opt.validar.tipo, mot: d.mot, obs: d.obs, pc: validar.pontoCod }, quem()), conj);
          DB.log(`Folha de ponto: ${title(p.nome)} ${ddmm(dt)} · ${LADO_VAL[lado].toLowerCase()}${d.mot ? ' · ' + d.mot : ''}`, 'rh');
          toast(`${title(p.nome).split(' ')[0]}: ${LADO_VAL[lado].toLowerCase()}`); render(); if (opt.validar.aoFim) opt.validar.aoFim();
        } };
    }
    const pt = pontoDe(p, dt);
    const ponto = pt ? lerPonto(pt, { v: atual.v, auto: atual.auto }, CODS) : null;
    if (ponto && pt.b) ponto.texto += ` · ${pt.b}`;
    const sete = datas.filter(x => x <= dt).slice(-7); const mes = datas.filter(x => x <= dt);
    abrirSituacao({
      nome: title(p.nome), dt, ok: I.ok,
      meta: `${esc(dBR(dt))} · ${esc(g.nome || '')}<br>${p.virt ? 'Na Escala do dia, fora da folha · mesma presença' : p.ativ ? 'Mesma presença da Escala do dia' : 'Só na folha (fora das Atividades)'}${jAt ? `<br>Justificativa: ${esc(textoJus(jAt))}` : ''}`,
      atual: atual.auto ? { v: atual.v, auto: true, motivo: atual.por === 'ferias' ? 'férias' : atual.por === 'escala' ? 'pela escala' : '' } : { v: atual.v, nome: atual.decl ? NOME_DECL : '' }, manual: !atual.auto && !!atual.v,
      grupos: gruposDoPerfil({ atual: atual.auto ? '' : atual.v }), ponto, pontoTxt: !pt && p.mat ? (DB.cache.ponto && DB.cache.ponto[dt] && !DB.cache.ponto[dt].parcial ? 'sem ponto deste dia' : 'o ponto deste dia ainda não foi enviado') : '',
      resumo: resumoDias(x => { const c = codigo(conj, comp, doc, g, p, x, cmap); return { v: c.v, auto: c.auto && c.v !== 'P' }; }, sete, mes),
      quem: chave && DB.admQuem ? DB.admQuem(conj, chave) : null,
      depois: datas.filter(x => x > dt), fim: { t: 'Até o fim da competência', v: datas[datas.length - 1] },
      jus: jAt0, he: heAt0, area: colabAt(conj, g, p).area, motivos: MOTIVOS_JUS, heOrig: HE_ORIG, motivosHE: MOTIVOS_HE, validar,
      extras: !atual.auto && (atual.v === 'ATR' || atual.v === 'SA') && jAt && jAt.at ? [{ t: 'Ver a declaração', d: 'Foto ou PDF da declaração do atraso ou da saída', v: 'decl', ic: `<span class="opt-ic">${I.file}</span>` }] : !atual.auto && atual.v === 'AT' ? [jAt && jAt.at ? { t: atual.decl ? 'Ver a declaração' : 'Ver o atestado', d: `${textoJus({ mot: jAt.mot })}${jAt.dias > 1 ? ` · ${jAt.dias} dias` : ''}`, v: 'atest', ic: `<span class="opt-ic">${I.cam}</span>` } : { t: 'Lançar o atestado ou a declaração', d: 'Marcado pela Escala, ainda sem o documento', v: 'atest', ic: `<span class="opt-ic">${I.cam}</span>` }] : [],
      aoExtra: v => { if (v === 'atest') verAtestadoFreq(conj, comp, doc, g, p, dt, jAt); if (v === 'decl') verDeclaracao(colabAt(conj, g, p), conj, jAt, true); },
      aoDeclaracao: (cod, jus) => abrirAtestado({ c: colabAt(conj, g, p), conj, dt, decl: true, rh: true, aoSalvar: x => { const j = jusDe(conj, A().comps[conj + '|' + comp] || doc, p, dt); const base = j && j.cod === cod ? j : { ...jus, por: quem().uid, nomePor: quem().nome, em: new Date().toISOString() }; DB.admSetJus(conj, comp, p, dt, { ...base, at: x.id }); render(); toast('Declaração anexada'); } }),
      // Atestado ou declaração: a Frequência é do RH, então já abre o documento (tipo, dias, foto ou PDF) e grava tudo de
      // uma vez: os dias, o tipo (declaração aparece como DC) e o atestado já conferido. Um lançamento só.
      aoAtestado: lado => abrirAtestado({ c: colabAt(conj, g, p), conj, dt, rh: true, titulo: 'Lançar atestado ou declaração', aoSalvar: (x, it) => { aplicarAt(conj, comp, doc, g, p, dt, x, it, null, true); if (validar && lado) validar.aoValidar(lado, {}); } }),
      aoAuto: () => {
        const vai = lista => { const desf = aplicar('', lista); render(); pulsar(); toast(aviso('', lista), { desfazer: desf }); };
        if (!mesmoDepois.length) return vai([dt]);
        const ult = mesmoDepois[mesmoDepois.length - 1];
        sheet('Voltar ao automático até quando?', `Lançamento à mão (${NOMES_CODIGO[atual.v] || atual.v}) a partir de ${dBR(dt)}`, [
          { t: 'Só este dia', d: dBR(dt), v: dt, ic: '<span class="sit auto">↺</span>' },
          { t: `Os ${mesmoDepois.length + 1} dias seguidos`, d: `até ${dBR(ult)}`, v: ult, ic: '<span class="sit auto">↺</span>' }
        ], y => vai([dt, ...mesmoDepois.filter(d => d <= y.v)]));
      },
      aoSalvar: (cod, lista, dados) => {
        const desf = aplicar(cod, lista);
        if (dados.jus && JUS_CODS.includes(cod)) { const v = { ...dados.jus, por: quem().uid, nomePor: quem().nome, em: new Date().toISOString() }; lista.forEach(x => DB.admSetJus(conj, comp, p, x, v)); }
        if (cod === 'HE' && p.ativ) lista.forEach(x => { if (dados.heOrig) DB.setSitExtra('he', p.ativ + '|' + x, dados.heOrig, conj); if (dados.hed) DB.setSitExtra('hed', p.ativ + '|' + x, { ...dados.hed, por: quem().uid, nome: quem().nome, em: new Date().toISOString() }, conj); });
        render(); pulsar(); toast(aviso(cod, lista), { desfazer: desf });
      }
    });
  }
  // Folha de ponto: acha a pessoa da Frequência (pela Atividade ou pela matrícula) no dia
  const nm = m => { const t = String(m == null ? '' : m).trim(); return /^\d+$/.test(t) ? String(+t) : t; };
  function acharPessoa(conj, dt, x) {
    const comp = competenciaDe(dt); const doc = compDoc(conj, comp); if (!doc) return null;
    const grs = gruposDe(conj, comp, doc);
    for (let gi = 0; gi < grs.length; gi++) for (const p of grs[gi].pessoas || []) if ((x.ativ && p.ativ === x.ativ) || (x.mat && nm(p.mat) === x.mat)) return { conj, comp, doc, gi, g: grs[gi], p };
    return null;
  }
  // Abre a janela da situação para a pessoa (validar = { tipo, aoFim } mostra "Vale o ponto / Vale a escala")
  function lancarPessoa(conj, dt, x, validar) {
    const a = acharPessoa(conj, dt, x); if (!a) { toast('Não achei a pessoa na Frequência desta competência (a folha já foi aberta?).'); return false; }
    lancar(a.gi, a.p.k, dt, { conj, comp: a.comp, validar }); return true;
  }
  // Validar sem abrir a janela (Folha de ponto › "Validar todas"): pela escala só grava a validação;
  // pelo ponto troca a situação do dia pelo código do ponto e valida.
  async function validarDireto(conj, dt, x, lado, { tipo = '', mot = '', obs = '' } = {}) {
    const a = acharPessoa(conj, dt, x); if (!a || !a.p.ativ) return false;
    const { comp, doc, g, p } = a; const cmap = colabPorId(conj); const chave = p.ativ + '|' + dt;
    let cod = codigo(conj, comp, doc, g, p, dt, cmap).v;
    if (lado === 'ponto') {
      const pc = pontoDe(p, dt); if (!pc || pc.conf || !pc.cod || !CODS.includes(pc.cod) || pc.cod === 'AT') return false;
      if (pc.cod !== cod) { DB.admSetCodigo(conj, comp, p, dt, pc.cod); const ju = jusDe(conj, doc, p, dt); if (ju && ju.cod !== pc.cod) DB.admSetJus(conj, comp, p, dt, null); if (X.limparPresenca) X.limparPresenca(conj, p.ativ, dt, pc.cod); limparFolha(conj, comp, doc, p, dt, pc.cod); }
      cod = pc.cod;
    }
    const quem = { uid: ME() ? ME().uid : '', nome: ME() ? (ME().nome || ME().login || '') : '', em: agoraLocal() };
    const pc0 = pontoDe(p, dt);
    await DB.setSitExtra('pt', chave, novaValidacao(DB.ptResposta(conj, chave), { lado, cod, tipo, mot, obs, pc: pc0 ? pc0.cod : '' }, quem), conj);
    return true;
  }
  // O que o ponto diz para a pessoa no dia (para saber se "pelo ponto" dá para fazer direto)
  const pontoDaPessoa = (x, dt) => { const pc = pontoDe({ mat: x.mat }, dt); return pc && !pc.conf && pc.cod && CODS.includes(pc.cod) && pc.cod !== 'AT' ? pc.cod : ''; };
  // O ponto do Senior da pessoa no dia, como a janela lê: { cod, e (entrada), conf, b (batidas) } ou null
  function pontoDe(p, dt) {
    if (!p.mat || !DB.pontoWatch) return null; DB.pontoWatch(dt);
    const d = DB.cache.ponto && DB.cache.ponto[dt]; if (!d || d.parcial || !d.p) return null;
    const m = String(p.mat).trim(); const pd = d.p[/^\d+$/.test(m) ? String(+m) : m]; if (!pd) return d.todos && String(d.todos).split(',').includes(m) ? { cod: '', e: '', conf: false, b: '' } : null;
    const r = resumoPonto(pd); return { cod: r.cod, e: entrada(pd), conf: r.conf, b: pd.b || '' };
  }
  // ---- Atestado pela Frequência (o mesmo de Operação › Escala do dia: ui/atestado.js) ----
  // Na Presença/folha fica só o código AT e uma justificativa curta (tipo, dias e o id do atestado), sem observação;
  // os detalhes e a foto ficam no atestado (só RH · Administrativo, administrador e quem lançou).
  const diasAt = it => (ehDecl(it.tipo) ? [it.ini] : diasDoAtestado(it.ini, it.dias));
  function colabAt(conj, g, p) {
    const c = p.ativ ? colabPorId(conj).get(p.ativ) : null;
    return { id: p.ativ || '', area: (c && c.area) || (g && g.nome) || '', nome: p.nome, mat: p.mat || (c && c.mat) || '' };
  }
  // Grava AT nos dias do atestado. Quem está só na folha fica dentro da competência aberta (a folha é por competência).
  function aplicarAt(conj, comp, doc, g, p, dt, at, it, antes, novo) {
    const cmap = colabPorId(conj); const datas = diasDaCompetencia(comp);
    let dias = diasAt(it); const fora = p.ativ ? [] : dias.filter(d => !datas.includes(d)); if (fora.length) dias = dias.filter(d => datas.includes(d));
    const velhos = antes ? diasAt({ tipo: at.tipo, ini: antes.ini, dias: antes.dias }) : [];
    const guarda = [...new Set([...dias, ...velhos])].map(x => [x, codigo(conj, comp, doc, g, p, x, cmap), jusDe(conj, doc, p, x)]);
    for (const d of velhos.filter(d => !dias.includes(d) && (p.ativ || datas.includes(d)))) if (codigo(conj, comp, doc, g, p, d, cmap).v === 'AT') { DB.admSetCodigo(conj, comp, p, d, null); DB.admSetJus(conj, comp, p, d, null); }
    const j = { cod: 'AT', mot: at.tipo, at: at.id, dias: dias.length, ...(at.horas ? { horas: at.horas } : {}), por: ME() ? ME().uid : '', nomePor: ME() ? (ME().nome || ME().login || '') : '', em: new Date().toISOString() };
    for (const d of dias) { DB.admSetCodigo(conj, comp, p, d, 'AT'); DB.admSetJus(conj, comp, p, d, j); if (p.ativ && X.limparPresenca) X.limparPresenca(conj, p.ativ, d, 'AT'); limparFolha(conj, comp, doc, p, d, 'AT'); }
    DB.log(`Frequência: ${title(p.nome)} → Atestado ${dias.length > 1 ? `de ${ddmm(dias[0])} a ${ddmm(dias[dias.length - 1])}` : 'em ' + ddmm(dias[0] || dt)}`, 'rh');
    render();
    const b = document.querySelector(`[data-a="cel"][data-p="${CSS.escape(p.k)}"][data-dt="${dt}"]`); if (b && X.pulsar) X.pulsar(b);
    const msg = fora.length ? `Atestado salvo · ${fora.length} dia${fora.length > 1 ? 's' : ''} fora desta competência: lance na folha seguinte` : novo ? `${title(p.nome).split(' ')[0]}: atestado em ${dias.length > 1 ? dias.length + ' dias' : ddmm(dias[0])}` : 'Atestado atualizado';
    // Desfazer (só no lançamento novo): volta os dias e apaga o atestado e as fotos.
    toast(msg, novo ? { desfazer: () => { guarda.forEach(([x, c, ju]) => { DB.admSetCodigo(conj, comp, p, x, c.auto ? '' : c.v); DB.admSetJus(conj, comp, p, x, ju || null); }); DB.atFotos(at.id, true).then(l => DB.atApagar(at.id, l.map(f => f.id))).catch(() => {}); render(); } } : undefined);
  }
  // "Ver o atestado" / "Lançar o atestado (com foto)" num dia que já está com AT.
  function verAtestadoFreq(conj, comp, doc, g, p, dt, jus) {
    if (DB.atWatch) DB.atWatch(true);
    const a = jus && jus.at ? ((DB.cache.atest && DB.cache.atest.d) || {})[jus.at] : null;
    if (jus && jus.at && !a) { toast(DB.cache.atest && DB.cache.atest.loaded ? 'Atestado não encontrado (pode ter sido apagado)' : 'Carregando o atestado… toque de novo em instantes'); return; }
    abrirAtestado({ c: colabAt(conj, g, p), conj, dt, atual: a, rh: true, aoSalvar: (x, it, antes) => aplicarAt(conj, comp, doc, g, p, dt, x, it, antes || (a ? null : { ini: dt, dias: 1 }), false) });
  }
  // Ligado à Presença com lançamento antigo só na folha: a mudança vale na Presença e o da folha sai (senão voltaria a aparecer).
  function limparFolha(conj, comp, doc, p, dt, cod) {
    if (!p.ativ || p.virt) return; const sem = { ...p, ativ: null };
    if (daFolha(doc, p, dt)) DB.admSetCodigo(conj, comp, sem, dt, null);
    const j = jusFolha(doc, p, dt); if (j && j.cod !== cod) DB.admSetJus(conj, comp, sem, dt, null);
  }
  function opcoesPessoa() {
    const out = []; const vistos = new Set();
    for (const c of A().rh || []) { const k = normNome(c.nome); if (vistos.has(k)) continue; vistos.add(k); out.push({ nome: c.nome, mat: String(c.mat || '') }); }
    for (const conj of SET_KEYS) for (const c of A().colabs[conj] || []) { const k = normNome(c.nome); if (vistos.has(k)) continue; vistos.add(k); out.push({ nome: c.nome, mat: c.mat || '' }); }
    return out.sort((a, b) => a.nome.localeCompare(b.nome));
  }
  function addPessoa(gi) {
    const conj = U.conj, comp = U.comp, doc = A().comps[conj + '|' + comp]; if (!doc) return;
    const ops = opcoesPessoa();
    formSheet('Incluir na folha', `${esc(doc.grupos[+gi].nome)} · ${periodoComp(comp)}`, `<label class="sel"><span>Nome (escolha da lista ou digite)</span><input class="in" id="apNome" list="apLista" autocomplete="off" required></label><datalist id="apLista">${ops.map(o => `<option value="${esc(o.nome)}">${o.mat ? 'Matrícula ' + esc(o.mat) : ''}</option>`).join('')}</datalist><label class="sel"><span>Turma (turno)</span><input class="in" id="apTurma" maxlength="1" placeholder="A, B, I, J…"></label>`, 'Incluir', async () => {
      const nome = $('apNome').value.trim().toUpperCase(); if (normNome(nome).split(' ').length < 2) throw new Error('Informe o nome completo.');
      const rh = criarBusca(A().rh || [])(nome); const mat = rh ? String(rh.item.mat || '') : '';
      const at = criarBusca(A().colabs[conj] || [])(nome, mat);
      const p = { k: mat || 'n:' + normNome(nome), nome: rh ? rh.item.nome : nome, mat, turma: $('apTurma').value.trim().toUpperCase(), obs: '', notas: [], ativ: at ? at.item.id : null, desligado: null };
      if (doc.grupos.some(g => g.pessoas.some(x => x.k === p.k))) throw new Error('Essa pessoa já está na folha.');
      const grupos = doc.grupos.map((g, i) => (i === +gi ? { ...g, pessoas: [...g.pessoas, p].sort((a, b) => a.nome.localeCompare(b.nome)) } : g));
      doc.grupos = grupos; await DB.admSalvarGrupos(conj, comp, grupos); toast(`${title(p.nome)} incluído${p.ativ ? ' · ligado às Atividades' : ''}`); render();
    });
  }
  // "Ver férias": abre a aba Férias da ficha em RH › Colaboradores (sem achar a ficha, a lista já filtrada pelo nome).
  function verFerias(p) {
    const rh = criarBusca(A().rh || [])(p.nome, p.mat); const mat = p.mat || (rh ? String(rh.item.mat || '') : '');
    Object.assign(UI.co, { mat: mat || null, aba: 'fer', q: mat ? '' : p.nome, f: 'todos' }); UI.view = 'rcolab'; render(); scrollTo(0, 0);
  }
  // Resumo do mês de uma pessoa: totais da folha e cada dia que não foi presença ou folga, com a justificativa.
  function resumoPessoa(gi, k) {
    const conj = U.conj, comp = U.comp, doc = A().comps[conj + '|' + comp]; if (!doc) return;
    const { g, p } = achar(doc, gi, k); if (!p) return;
    const datas = diasDaCompetencia(comp), cmap = colabPorId(conj);
    const cods = datas.map(dt => [dt, codigo(conj, comp, doc, g, p, dt, cmap)]);
    const passados = cods.filter(([dt]) => dt <= TODAY);
    const n = f => passados.filter(([, c]) => f(c.v)).length;
    const pres = n(v => presente(v)), folga = n(v => v === 'F'), fer = n(v => v === 'FE'), vazio = n(v => !v);
    const t = totais(conj, comp, doc, g, p, datas, cmap);
    const ev = cods.filter(([, c]) => c.v && !presente(c.v) && !['F', 'FE'].includes(c.v) || c.v === 'HE');
    const num = (v, r, cor = '') => `<div><b class="num"${cor ? ` style="color:${cor}"` : ''}>${v}</b><span>${r}</span></div>`;
    const html = `<div class="mini compacta">${num(pres, 'Presenças')}${num(t.FT, 'Faltas', 'var(--st-nreal)')}${num(t.AT, 'Atestados', 'var(--st-at)')}${t.DC ? num(t.DC, 'Declarações', 'var(--st-dc)') : ''}${num(t.HE, 'Horas extras', 'var(--st-extra)')}${num(t.ATR, 'Atrasos')}${num(fer, 'Férias')}</div>
      <p class="muted small m0">${folga} folga${folga === 1 ? '' : 's'} até hoje${vazio ? ` · ${vazio} dia${vazio === 1 ? '' : 's'} passado${vazio === 1 ? '' : 's'} sem lançamento` : ''}${t.AB ? ` · ${t.AB} abono${t.AB === 1 ? '' : 's'}` : ''}${t.SP ? ` · ${t.SP} suspens${t.SP === 1 ? 'ão' : 'ões'}` : ''}.</p>
      ${ev.length ? `<div class="tw"><table class="rnomes"><thead><tr><th>Dia</th><th>Situação</th><th>Justificativa</th></tr></thead><tbody>${ev.map(([dt, c]) => { const ju = jusDe(conj, doc, p, dt); const ok = ju && ju.cod === c.v; return `<tr><td>${DIA_L[new Date(dt + 'T12:00:00').getDay()]} ${ddmm(dt)}</td><td>${esc(c.decl ? NOME_DECL : NOMES_CODIGO[c.v] || c.v)}</td><td>${ok ? esc(textoJus(ju)) : JUS_CODS.includes(c.v) && !c.auto && dt <= TODAY ? '<span class="p-falta">sem justificativa</span>' : '—'}</td></tr>`; }).join('')}</tbody></table></div>` : '<p class="m0">Nenhuma falta, atestado, atraso ou hora extra nesta folha.</p>'}`;
    formSheet(title(p.nome), `${p.mat ? 'Matrícula ' + esc(p.mat) + ' · ' : ''}folha de ${periodoComp(comp)}`, html, 'Fechar', async () => {});
  }
  // Conferir antes de fechar a folha: o que ainda falta (efetivo não validado, faltas sem justificativa, sem ficha,
  // cadastro repetido). Só mostra; quem resolve toca em cada item. Depois, o Excel da folha.
  function conferirFechamento() {
    const conj = U.conj, comp = U.comp, doc = A().comps[conj + '|' + comp]; if (!doc) return;
    const datas = diasDaCompetencia(comp), cmap = colabPorId(conj), GR = gruposDe(conj, comp, doc);
    const semJus = [], semFicha = [];
    for (const g of GR) for (const p of g.pessoas) {
      if (!naUnidade(p, cmap)) continue;
      if (p.semFicha) semFicha.push(p);
      for (const dt of datas) {
        if (dt > TODAY) break;
        const c = codigo(conj, comp, doc, g, p, dt, cmap);
        if (!c.auto && JUS_CODS.includes(c.v)) { const ju = jusDe(conj, doc, p, dt); if (!(ju && ju.cod === c.v)) semJus.push({ p, dt, v: c.v }); }
      }
    }
    const doGr = GR.flatMap(g => g.pessoas).filter(p => naUnidade(p, cmap));
    const REP = repetidosNaFolha(doGr); const nRep = new Set(doGr.filter(p => REP.has(p.k)).map(p => normNome(p.nome))).size;
    const docsEf = DB.efDocs ? DB.efDocs(conj) : {}; const naoVal = [];
    for (const dt of diasEf(datas)) for (const x of quadroEf(areasEfRH(conj).filter(areaNaUnidade), docsEf, dt, TODAY)) if (x.st !== 'validado') naoVal.push({ dt, area: x.area, nome: x.nome });
    const item = (ok, tit, det) => `<li class="fq-ck ${ok ? 'ok' : 'pend'}"><b>${ok ? '✓' : '!'}</b><div><div>${tit}</div>${det ? `<div class="muted small">${det}</div>` : ''}</div></li>`;
    const lista = (l, f, max = 8) => l.slice(0, max).map(f).join(' · ') + (l.length > max ? ` e mais ${l.length - max}` : '');
    const tudo = !semJus.length && !naoVal.length && !semFicha.length && !nRep;
    const html = `<ul class="fq-cks">
      ${item(!naoVal.length, naoVal.length ? `${naoVal.length} dia${naoVal.length === 1 ? '' : 's'} de efetivo ainda não validado${naoVal.length === 1 ? '' : 's'}` : 'Efetivo de todos os dias validado', lista(naoVal, x => `${ddmm(x.dt)} ${esc(AREA_S[x.area] || x.area)} (${esc(x.nome.toLowerCase())})`))}
      ${item(!semJus.length, semJus.length ? `${semJus.length} falta${semJus.length === 1 ? '' : 's'}, atraso${semJus.length === 1 ? '' : 's'} ou atestado${semJus.length === 1 ? '' : 's'} sem justificativa` : 'Todas as ausências justificadas', lista(semJus, x => `${esc(title(x.p.nome).split(' ').slice(0, 2).join(' '))} ${ddmm(x.dt)} ${x.v}`))}
      ${item(!semFicha.length, semFicha.length ? `${semFicha.length} pessoa${semFicha.length === 1 ? '' : 's'} sem ficha em Colaboradores` : 'Todos com ficha', lista(semFicha, p => esc(title(p.nome))))}
      ${item(!nRep, nRep ? `${nRep} cadastro${nRep === 1 ? '' : 's'} repetido${nRep === 1 ? '' : 's'}` : 'Nenhum cadastro repetido', nRep ? 'Corrija em RH › Colaboradores › Cadastro repetido' : '')}
    </ul><p class="m0 small ${tudo ? '' : 'muted'}">${tudo ? '<b>Tudo certo:</b> a folha pode ser fechada. Baixe o Excel para mandar ao pagamento.' : 'Resolva os itens marcados com ! e confira de novo. O Excel já pode ser baixado para conferência.'}</p>`;
    formSheet('Conferir para fechar', `${comUn(SETS[conj].curto)} · folha de ${periodoComp(comp)}`, html, X.isMobile() ? 'Fechar' : 'Baixar o Excel', async () => { if (!X.isMobile()) exportar(); });
  }
  function menuPessoa(gi, k) {
    const conj = U.conj, comp = U.comp, doc = A().comps[conj + '|' + comp]; if (!doc) return;
    const { p } = achar(doc, gi, k); if (!p) return;
    const ed = pode();
    if (folhaPelaFicha(comp)) { // grupos pela ficha: líder, função e área se mudam na ficha (RH › Colaboradores)
      sheet(title(p.nome), `${p.mat ? 'Matrícula ' + esc(p.mat) + ' · ' : ''}${p.ativ ? 'Mesma presença da Escala do dia' : 'Só na folha'} · ${p.semFicha ? 'sem ficha: cadastre em RH › Colaboradores com a mesma matrícula' : 'para mudar o líder ou a função, edite a ficha em RH › Colaboradores'}`,
        [{ t: 'Resumo do mês', d: 'Faltas, atestados, horas extras e dias', v: 'res' }, { t: 'Ver férias', v: 'fer' }], o => { if (o.v === 'fer') verFerias(p); if (o.v === 'res') resumoPessoa(gi, k); });
      return;
    }
    if (p.virt) { // da Escala do dia, ainda fora da folha: incluir num grupo da folha
      sheet(title(p.nome), `${p.mat ? 'Matrícula ' + esc(p.mat) + ' · ' : ''}Na Escala do dia (${esc(p.ativ)}), fora da folha · mesma presença`,
        [...(ed ? doc.grupos.map((g, i) => ({ t: 'Incluir em ' + g.nome, v: 'in:' + i })) : []), { t: 'Resumo do mês', v: 'res' }, { t: 'Ver férias', v: 'fer' }],
        async o => {
          if (o.v === 'fer') { verFerias(p); return; }
          if (o.v === 'res') { resumoPessoa(gi, k); return; }
          const i = +o.v.slice(3); const rh = criarBusca(A().rh || [])(p.nome, p.mat); const mat = p.mat || (rh ? String(rh.item.mat || '') : '');
          const novo = { k: mat || 'n:' + normNome(p.nome), nome: p.nome, mat, turma: p.turma, obs: '', notas: [], ativ: p.ativ, desligado: null };
          if (doc.grupos.some(g => g.pessoas.some(x => x.k === novo.k))) { toast('Essa pessoa já está na folha.'); return; }
          const grupos = doc.grupos.map((g, j) => (j === i ? { ...g, pessoas: [...g.pessoas, novo].sort((a, b) => a.nome.localeCompare(b.nome)) } : g));
          doc.grupos = grupos; await DB.admSalvarGrupos(conj, comp, grupos); DB.log(`Frequência: ${title(p.nome)} incluído na folha (${doc.grupos[i].nome})`, 'rh'); toast(`${title(p.nome)} incluído na folha`); render();
        });
      return;
    }
    sheet(title(p.nome), `${p.mat ? 'Matrícula ' + esc(p.mat) + ' · ' : ''}${p.ativ ? 'Presença em comum com a Escala do dia (' + esc(p.ativ) + ')' : 'Só na folha'}${p.notas && p.notas.length ? ' · ' + esc(p.notas.join(' · ')) : ''}`,
      [...(ed ? [...doc.grupos.map((g, i) => (i === +gi ? null : { t: 'Mover para ' + g.nome, v: 'mv:' + i })).filter(Boolean), { t: 'Tirar desta folha', d: 'Os lançamentos ficam guardados', v: 'rm' }] : []), { t: 'Resumo do mês', v: 'res' }, { t: 'Ver férias', v: 'fer' }],
      async o => {
        if (o.v === 'fer') { verFerias(p); return; }
          if (o.v === 'res') { resumoPessoa(gi, k); return; }
        let grupos = doc.grupos.map(g => ({ ...g, pessoas: g.pessoas.filter(x => x.k !== k) }));
        if (o.v.startsWith('mv:')) { const i = +o.v.slice(3); grupos[i] = { ...grupos[i], pessoas: [...grupos[i].pessoas, p].sort((a, b) => a.nome.localeCompare(b.nome)) }; }
        doc.grupos = grupos; await DB.admSalvarGrupos(conj, comp, grupos); toast(o.v === 'rm' ? 'Tirado da folha' : 'Mudou de grupo'); render();
      });
  }
  // Renomear o grupo (ex.: trocar o líder ou a supervisão no nome). Nome igual ao de outro grupo, ou do mesmo líder
  // escrito de outro jeito, junta os dois. Grupo vazio pode ser apagado. Mover uma pessoa: toque no nome dela.
  function renomearGrupo(gi) {
    const conj = U.conj, comp = U.comp, doc = A().comps[conj + '|' + comp]; if (!doc) return;
    const g = doc.grupos[+gi]; if (!g) return;
    const vazio = !g.pessoas.length;
    formSheet('Renomear grupo', `${SETS[conj].curto} · ${periodoComp(comp)} · ${g.pessoas.length} pessoa${g.pessoas.length === 1 ? '' : 's'}`, `<label class="sel"><span>Nome do grupo</span><input class="in" id="rgNome" value="${esc(g.nome)}" required style="text-transform:uppercase" autocomplete="off"></label>
      <p class="m0 small muted">Formato: LIDER NOME - SUPERVISÃO NOME (com GÁS -, PREPARACAO -… na frente, se for o caso). Se ficar igual a outro grupo, os dois viram um só.</p>
      <label class="mchip"><input type="checkbox" id="rgTurno" ${g.turno ? 'checked' : ''}><span>Grupo de turno (D e N são dias trabalhados)</span></label>
      ${vazio ? '<label class="mchip"><input type="checkbox" id="rgApagar"><span>Apagar este grupo (está vazio)</span></label>' : ''}`, 'Salvar', async () => {
      let grupos; const apagar = vazio && $('rgApagar') && $('rgApagar').checked;
      if (apagar) grupos = doc.grupos.filter((_, i) => i !== +gi);
      else {
        const nome = $('rgNome').value.trim().toUpperCase().replace(/\s+/g, ' '); if (!nome) throw new Error('Informe o nome.');
        const igual = doc.grupos.findIndex((x, i) => i !== +gi && normNome(x.nome) === normNome(nome));
        if (igual >= 0) { // junta no grupo que já tem esse nome
          const ks = new Set(doc.grupos[igual].pessoas.map(p => p.k));
          grupos = doc.grupos.map((x, i) => (i === igual ? { ...x, pessoas: [...x.pessoas, ...g.pessoas.filter(p => !ks.has(p.k))].sort((a, b) => a.nome.localeCompare(b.nome)) } : x)).filter((_, i) => i !== +gi);
        } else grupos = unirGrupos(doc.grupos.map((x, i) => (i === +gi ? { ...x, nome, turno: $('rgTurno').checked } : x)), A().rh || []);
      }
      const juntou = doc.grupos.length - grupos.length;
      doc.grupos = grupos; U.grp = '*'; await DB.admSalvarGrupos(conj, comp, grupos);
      DB.log(`Frequência: grupo "${g.nome}" ${apagar ? 'apagado' : juntou ? 'juntado a outro' : 'renomeado'} (${SETS[conj].curto} ${periodoComp(comp)})`, 'rh');
      toast(apagar ? 'Grupo apagado' : juntou ? 'Grupo renomeado e juntado ao de mesmo nome' : 'Grupo renomeado'); render();
    });
  }
  function exportar() {
    const conj = U.conj, comp = U.comp, doc = A().comps[conj + '|' + comp]; if (!doc) return;
    const datas = diasDaCompetencia(comp); const cmap = colabPorId(conj);
    const linhas = [['Grupo', 'Nome', 'Matrícula', ...datas.map(d => ddmm(d)), ...CONTA.map(k => NOMES_COM_DECL[k])]];
    const GR = gruposDe(conj, comp, doc);
    for (const g of GR) for (const p of g.pessoas) { if (!naUnidade(p, cmap)) continue; const t = totais(conj, comp, doc, g, p, datas, cmap); linhas.push([g.nome, p.nome, p.mat || '', ...datas.map(dt => rotuloSit(codigo(conj, comp, doc, g, p, dt, cmap), dt)), ...CONTA.map(k => t[k] || '')]); }
    const jl = [['Grupo', 'Nome', 'Matrícula', 'Data', 'Situação', 'Motivo', 'Chegada', 'Minutos de atraso', 'Observação', 'Registrado por']];
    for (const g of GR) for (const p of g.pessoas) for (const dt of datas) { if (!naUnidade(p, cmap)) break; const c = codigo(conj, comp, doc, g, p, dt, cmap); if (c.auto || !JUS_CODS.includes(c.v)) continue; const j = jusDe(conj, doc, p, dt); const ok = j && j.cod === c.v; jl.push([g.nome, p.nome, p.mat || '', dataBR(dt), c.decl ? NOME_DECL : NOMES_CODIGO[c.v], ok ? j.mot : 'Sem justificativa', ok ? j.chegada || '' : '', ok ? j.min || '' : '', ok ? j.obs || '' : '', ok ? j.nomePor || '' : '']); }
    baixarExcel(`frequencia-${conj}${U.fUn ? '-' + semAcentoArq(U.fUn) : ''}-${comp}`, [{ nome: `${comUn(SETS[conj].curto)} ${periodoComp(comp).replace(/\//g, "-")}`, linhas }, { nome: 'Justificativas', linhas: jl }]).catch(e => toast('Não foi possível exportar: ' + e.message));
  }

  /* ---------- Férias ---------- */

  // Férias de uma pessoa (aberto pela ficha em RH › Colaboradores). pessoa = { nome, mat, setor } para férias novas.
  function formFerias(id, pessoa = null) {
    const f = id ? A().ferias.find(x => x.id === id) : null;
    const ed = pode();
    if (!ed && f) { sheet(title(f.nome), `${dBR(f.inicio)} a ${dBR(f.termino)}`, [{ t: 'Fechar', v: '' }], () => {}); return; }
    const ops = opcoesPessoa();
    const v = (k, d = '') => esc(f && f[k] != null ? f[k] : d);
    const pes = f || pessoa;
    // Situação: novas ficam pendentes de aprovação; as antigas sem situação contam como aprovadas.
    const stAtual = f ? (f.st || 'aprovada') : 'pendente';
    const hist = (f && Array.isArray(f.hist)) ? f.hist : [];
    const histTxt = hist.length ? `<details class="legdet"><summary>Histórico das alterações (${hist.length})</summary><ul class="fp-hist">${hist.slice().reverse().map(h => `<li><b>${esc(dBR(String(h.em || '').slice(0, 10)))}</b> ${esc(h.t || '')}${h.por ? ` <span class="muted">· ${esc(title(h.por))}</span>` : ''}</li>`).join('')}</ul></details>` : '';
    formSheet(f ? 'Férias de ' + title(f.nome) : 'Novas férias', f ? esc(f.setor || '') : pessoa ? `${esc(title(pessoa.nome))}${pessoa.mat ? ' · matrícula ' + esc(pessoa.mat) : ''}` : 'Escolha a pessoa e as datas', `
      ${pes ? '' : `<label class="sel"><span>Nome</span><input class="in" id="afNome" list="afLista" autocomplete="off" required></label><datalist id="afLista">${ops.map(o => `<option value="${esc(o.nome)}">${o.mat ? 'Matrícula ' + esc(o.mat) : ''}</option>`).join('')}</datalist>`}
      <div class="g2eq"><label class="sel"><span>Setor</span><input class="in" id="afSetor" value="${v('setor', (pessoa && pessoa.setor) || (U.conj === 'bateria' ? 'BATERIA' : U.conj === 'sinter' ? 'SINTER' : 'PATIO'))}"></label><label class="sel"><span>Horário</span><input class="in" id="afHor" value="${v('horario', 'ADM')}"></label></div>
      <div class="g2eq"><label class="sel"><span>Início</span><input class="in" type="date" id="afIni" value="${v('inicio')}"></label><label class="sel"><span>Dias</span><input class="in" type="number" min="5" max="30" id="afDias" value="${v('dias', 30)}"></label></div>
      <div class="g2eq"><label class="sel"><span>Retorno</span><input class="in" type="date" id="afRet" value="${v('retorno')}"></label><label class="sel"><span>Data limite</span><input class="in" type="date" id="afLim" value="${v('limite', (pessoa && pessoa.limite) || '')}"></label></div>
      <div class="g2eq"><label class="sel"><span>Mês planejado (sem data ainda)</span><input class="in" type="month" id="afMes" value="${v('mesPlanejado', (pessoa && pessoa.mes) || '')}"></label><label class="sel"><span>Aviso de férias entregue em</span><input class="in" type="date" id="afAviso" value="${v('avisoEm')}"></label></div>
      <label class="sel"><span>Substituto / observação</span><input class="in" id="afSub" value="${v('substituto')}"></label>
      <label class="sel"><span>Situação (quando tem data)</span><select class="in" id="afSt"><option value="pendente" ${stAtual === 'pendente' ? 'selected' : ''}>Pendente de aprovação</option><option value="aprovada" ${stAtual === 'aprovada' ? 'selected' : ''}>Aprovada</option></select></label>
      ${f && f.apNome && stAtual === 'aprovada' ? `<p class="muted small m0">Aprovada por ${esc(title(f.apNome))}${f.apEm ? ' em ' + dBR(String(f.apEm).slice(0, 10)) : ''}.</p>` : ''}
      <p class="muted small m0" id="afCalc"></p>
      ${histTxt}
      ${f ? '<button type="button" class="btn ghost danger sm" id="afDel">Excluir estas férias</button>' : ''}`, 'Salvar', async () => {
      const ini = $('afIni').value || null, dias = +$('afDias').value || 30;
      const termino = ini ? addDias(ini, dias - 1) : null;
      let nome = pes ? pes.nome : $('afNome').value.trim().toUpperCase(); let mat = pes ? String(pes.mat || '') : '';
      if (!pes) { if (normNome(nome).split(' ').length < 2) throw new Error('Informe o nome completo.'); const r = criarBusca(A().rh || [])(nome); if (r) { mat = String(r.item.mat || ''); nome = r.item.nome; } }
      const dados = { nome, mat, setor: $('afSetor').value.trim().toUpperCase(), horario: $('afHor').value.trim().toUpperCase(), inicio: ini, dias, termino, retorno: $('afRet').value || (termino ? addDias(termino, 1) : null), limite: $('afLim').value || null, substituto: $('afSub').value.trim(), mesPlanejado: ini ? ini.slice(0, 7) : $('afMes').value || null, avisoEm: ini ? $('afAviso').value || null : null };
      if (dados.avisoEm && ini && addDias(dados.avisoEm, 30) > ini) toast('Atenção: o aviso de férias deve ser entregue pelo menos 30 dias antes do início');
      if (!f) Object.assign(dados, { funcao: '', admissao: null });
      // Situação, quem aprovou e o histórico das alterações (29/12/2026).
      const st = ini ? ($('afSt').value === 'aprovada' ? 'aprovada' : 'pendente') : 'pendente';
      dados.st = st;
      const quemNome = ME() ? String(ME().nome || ME().login || '') : ''; const agora = new Date().toISOString();
      if (st === 'aprovada' && ini && (!f || f.st === 'pendente' || f.inicio !== ini || (+f.dias || 30) !== dias)) Object.assign(dados, { apNome: quemNome, apEm: agora });
      const mud = textoMudanca(f, dados);
      if (mud) dados.hist = comHistorico(f && f.hist, { em: agora, por: quemNome, t: mud });
      if (dados.limite && termino && termino > dados.limite) toast('Atenção: as férias terminam depois da data limite');
      await DB.feriasSalvar(f ? f.id : null, dados); DB.log(`Frequência: férias de ${title(nome)} ${ini ? `de ${ddmm(ini)} a ${ddmm(termino)}` : 'sem data'}`, 'rh'); toast('Férias salvas'); render();
    });
    const calc = () => { const i = $('afIni') && $('afIni').value, d = +($('afDias') && $('afDias').value) || 30; const out = $('afCalc'); if (!out) return; if (!i) { out.textContent = 'Sem início, fica como planejada no mês escolhido.'; return; } const t = addDias(i, d - 1); out.textContent = `Termina em ${dBR(t)}. Retorno sugerido: ${dBR(addDias(t, 1))}. Aviso de férias até ${dBR(addDias(i, -30))}.`; if ($('afRet') && !$('afRet').value) $('afRet').placeholder = addDias(t, 1); };
    ['afIni', 'afDias'].forEach(k => { const e = $(k); if (e) e.addEventListener('input', calc); }); calc();
    const del = $('afDel'); if (del) del.addEventListener('click', () => { if (del.dataset.ok !== '1') { del.dataset.ok = '1'; del.textContent = 'Excluir mesmo?'; return; } DB.feriasExcluir(f.id); document.getElementById('layer').innerHTML = ''; toast('Férias excluídas'); render(); });
  }

  function exportarFerias() {
    return baixarExcel('ferias', [{ nome: 'Férias', linhas: [['Matrícula', 'Nome', 'Setor', 'Função', 'Horário', 'Admissão', 'Data limite', 'Início', 'Dias', 'Término', 'Retorno', 'Substituto / observação'], ...A().ferias.slice().sort((x, y) => String(x.inicio || '9').localeCompare(String(y.inicio || '9')) || x.nome.localeCompare(y.nome)).map(f => [f.mat, f.nome, f.setor, f.funcao, f.horario, dataBR(f.admissao), dataBR(f.limite), dataBR(f.inicio), f.inicio ? f.dias : '', dataBR(f.termino), dataBR(f.retorno), f.substituto])] }]).catch(e => toast('Não foi possível exportar: ' + e.message));
  }

  /* ---------- Importar ---------- */
  function vImport() {
    const st = U.imp;
    if (!pode()) return '<div class="card"><div class="empty">Somente leitura: quem edita a Frequência importa planilhas.</div></div>';
    const adm = ME().papel === 'admin';
    let h = `<div class="${adm ? 'grid2' : ''}">${adm ? `<div class="card"><header><h2>Planilhas recebidas</h2><p>CONTROLE DE FREQUÊNCIA (Pátio e Bateria) e FÉRIAS GERAL, já no sistema</p></header><div class="body stackcol"><p class="m0 small">Lê as planilhas, liga cada pessoa ao cadastro do RH e às Atividades e mostra a conferência antes de gravar. Na presença do dia, só preenche o que ainda está vazio: nada do que os líderes já lançaram é trocado.</p><div class="row-gap"><button class="btn pri" data-a="impSeeds" ${st && st.busy ? 'disabled' : ''}>${st && st.busy ? 'Lendo…' : 'Ler as planilhas recebidas'}</button></div></div></div>` : ''}
      <div class="card"><header><h2>Importar arquivo</h2><p>Uma planilha nova de frequência ou de férias (Excel)</p></header><div class="body stackcol"><div class="seg setsw" role="tablist" aria-label="Frequência de">${SET_KEYS.map(k => [k, SETS[k].curto]).map(([k, t]) => `<button type="button" role="tab" data-a="impConj" data-v="${k}" aria-selected="${(U.impConj || 'patio') === k}">${t}</button>`).join('')}</div><p class="muted small m0">Frequência: escolha Pátio, Bateria ou Sinter. Férias: o sistema reconhece sozinho.</p><label class="btn">${I.file} Escolher arquivo<input type="file" id="aImpArq" accept=".xlsx,.xlsm,.xls" hidden></label></div></div></div>`;
    if (st && st.erro) h += `<div class="card"><div class="body"><p class="err m0">${esc(st.erro)}</p></div></div>`;
    if (st && st.prep) {
      const r = st.prep.resumo;
      h += `<div class="card"><header><h2>Conferência</h2><p>${esc(st.origem || '')}</p></header><div class="body stackcol">
        ${Object.entries(r.frequencia).map(([conj, x]) => `<div><b>Frequência ${SETS[conj].curto}</b>: ${x.competencias.map(nomeComp).join(', ')} · ${x.pessoas} pessoas · ${x.diasPresenca} dias na Escala do dia (só os vazios) · ${x.diasFolha} dias de quem está só na folha</div>`).join('')}
        ${r.ferias ? `<div><b>Férias</b>: ${r.ferias.total} períodos (${r.ferias.comData} com data marcada)</div><label class="mchip"><input type="checkbox" id="aImpSubst" ${st.subst ? 'checked' : ''}><span>Substituir as férias que já estão no sistema (${A().ferias.length})</span></label>` : ''}
        ${r.semRH.length ? `<details class="legdet"><summary>${r.semRH.length} nome(s) sem ficha no RH (entram na folha mesmo assim)</summary><p class="small m0">${r.semRH.map(x => esc(title(x.nome))).join(' · ')}</p></details>` : ''}
        <div class="row-gap"><button class="btn pri" data-a="impOk" ${st.busy ? 'disabled' : ''}>${st.busy ? 'Gravando…' : 'Gravar no sistema'}</button><button class="btn" data-a="impCancel">Cancelar</button></div></div></div>`;
    }
    if (st && st.feito) h += `<div class="card"><div class="body"><p class="m0"><b>Importação concluída.</b> ${esc(st.feito)}</p></div></div>`;
    return h;
  }
  async function impSeeds() {
    U.imp = { busy: true }; render();
    try {
      const [fp, fb, fe] = await Promise.all(['seed-freq-patio.json', 'seed-freq-bateria.json', 'seed-ferias.json'].map(n => DB.seed(n)));
      const prep = prepararImportacao({ freq: { patio: fp, bateria: fb }, ferias: fe, colabs: A().colabs, rh: A().rh });
      U.imp = { prep, origem: 'Planilhas recebidas: frequência do Pátio, frequência da Bateria e férias', subst: true };
    } catch (e) { U.imp = { erro: (e && e.message) || String(e) }; }
    render();
  }
  async function impArquivo(file) {
    U.imp = { busy: true }; render();
    try {
      const XLSX = await import('../vendor/xlsx.js');
      const wb = XLSX.read(new Uint8Array(await file.arrayBuffer()), { type: 'array', cellDates: true });
      const abas = abasDoXLSX(XLSX, wb);
      const ehFerias = abas.some(a => a.linhas.some(l => (l || []).some(v => typeof v === 'string' && /^matr[ií]cula$/i.test(v.trim()))));
      const conj = U.impConj || 'patio';
      const prep = ehFerias ? prepararImportacao({ ferias: lerFerias(abas), colabs: A().colabs, rh: A().rh }) : prepararImportacao({ freq: { [conj]: lerFrequencia(abas, conj) }, colabs: A().colabs, rh: A().rh });
      if (!prep.comps.length && !(prep.ferias && prep.ferias.length)) throw new Error('Não achei folha de frequência nem lista de férias nesse arquivo.');
      U.imp = { prep, origem: `${file.name} · ${ehFerias ? 'férias' : 'frequência ' + SETS[conj].curto}`, subst: false };
    } catch (e) { U.imp = { erro: 'Não foi possível ler o arquivo: ' + ((e && e.message) || e) }; }
    render();
  }
  async function impOk() {
    const st = U.imp; if (!st || !st.prep) return;
    st.subst = !!($('aImpSubst') && $('aImpSubst').checked);
    st.busy = true; render();
    try {
      const n = await DB.admImportar({ comps: st.prep.comps, presenca: st.prep.presenca, ferias: st.prep.ferias, substituirFerias: st.subst });
      DB.log(`Frequência: importou ${st.origem}`, 'rh');
      U.imp = { feito: `${st.prep.comps.length} folha(s) gravada(s), ${n} dia(s) de presença preenchidos${st.prep.ferias ? `, ${st.prep.ferias.length} férias` : ''}.` };
      if (st.prep.comps.length) { const ult = st.prep.comps[st.prep.comps.length - 1]; U.conj = ult.conj; }
    } catch (e) { U.imp = { ...st, busy: false, erro: (e && e.message) || String(e) }; }
    render();
  }


  /* ---------- Painel de frequência e resumo da semana (módulo Painel) ---------- */
  // Códigos de cada pessoa em cada data, pela mesma regra da folha (escala, férias, desligamento e lançamentos).
  // Uma semana pode cruzar duas folhas (16 a 15): cada data usa a folha da sua competência.
  // As mesmas pessoas da aba Frequência: a folha e quem está na Escala do dia fora dela (grupos PRESENÇA · área).
  // Sem folha aberta na competência, entram só as pessoas da Escala do dia.
  function levantar(conj, datas) {
    const cmap = colabPorId(conj); const pessoas = new Map(); let carregando = false;
    const naFolha = new Set(); // todos da folha deste conjunto (matrícula e nome), para filtrar as férias pelo conjunto
    const grs = new Map(); // grupos de cada competência (calculados uma vez)
    for (const dt of datas) {
      const comp = competenciaDe(dt); const doc = compDoc(conj, comp);
      if (doc === undefined) { carregando = true; continue; }
      if (!grs.has(comp)) grs.set(comp, gruposDe(conj, comp, doc));
      for (const g of grs.get(comp)) for (const p of g.pessoas || []) {
        if (p.mat) naFolha.add('m' + p.mat); naFolha.add('n' + normNome(p.nome));
        const key = p.ativ ? 'a' + p.ativ : p.mat ? 'm' + p.mat : 'n' + normNome(p.nome);
        let x = pessoas.get(key); if (!x) { const at = p.ativ ? cmap.get(p.ativ) : null; x = { nome: p.nome, mat: p.mat, ativ: p.ativ || '', grupo: g.nome, area: (at && at.area) || '', un: unidadeDaPessoa(p, cmap), c: {} }; pessoas.set(key, x); }
        x.c[dt] = codigo(conj, comp, doc, g, p, dt, cmap);
        const ju = jusDe(conj, doc, p, dt); if (ju) (x.j ||= {})[dt] = ju;
      }
    }
    return { carregando, pessoas: [...pessoas.values()], naFolha };
  }
  // Só as pessoas de uma área (pela área delas na Escala do dia). Quem está só na folha, sem ligação, fica de fora.
  // area: uma área, 'TODAS' ou uma lista de áreas (Indicadores: as do cadastro do "Vê").
  function daArea(lev, area) {
    if (!area || area === 'TODAS' || (Array.isArray(area) && !area.length)) return lev;
    const pessoas = lev.pessoas.filter(x => (Array.isArray(area) ? area.includes(x.area) : x.area === area)); const naFolha = new Set();
    for (const x of pessoas) { if (x.mat) naFolha.add('m' + x.mat); naFolha.add('n' + normNome(x.nome)); }
    return { ...lev, pessoas, naFolha };
  }
  // Só as pessoas de uma unidade (Coqueria, Sinter, Alto Forno); vazio = todas.
  function daUnidade(lev, un) {
    if (!un) return lev;
    const pessoas = lev.pessoas.filter(x => x.un === un); const naFolha = new Set();
    for (const x of pessoas) { if (x.mat) naFolha.add('m' + x.mat); naFolha.add('n' + normNome(x.nome)); }
    return { ...lev, pessoas, naFolha };
  }
  // Só as pessoas que passam no filtro (equipe e colaborador do painel da Frequência).
  function daPessoas(lev, fn) {
    const pessoas = lev.pessoas.filter(fn); if (pessoas.length === lev.pessoas.length) return lev;
    const naFolha = new Set();
    for (const x of pessoas) { if (x.mat) naFolha.add('m' + x.mat); naFolha.add('n' + normNome(x.nome)); }
    return { ...lev, pessoas, naFolha };
  }
  // Férias só de quem está na folha do conjunto escolhido (Pátio ou Bateria).
  const feriasDoConj = (lista, lev) => (lista || []).filter(f => (f.mat && lev.naFolha.has('m' + f.mat)) || lev.naFolha.has('n' + normNome(f.nome)));
  // Fora da conta de presença: desligado, folga (da escala ou lançada) e férias — férias e folga não são ausência.
  const NAOCONTA = c => !c || !c.v || c.v === 'DS' || c.v === 'F' || c.v === 'FE' || (c.auto && c.por === 'escala');
  function indicadores(lev, datas) {
    const ate = datas.filter(dt => dt <= TODAY);
    const t = { FT: 0, ATR: 0, SA: 0, AT: 0, AB: 0, SP: 0, HE: 0, FE: 0, AF: 0, TR: 0 }; const dia = ate.map(() => ({ p: 0, q: 0 })); const grupos = new Map();
    for (const x of lev.pessoas) {
      const g = grupos.get(x.grupo) || { nome: x.grupo, p: 0, q: 0, FT: 0, AT: 0, n: 0 }; g.n++; grupos.set(x.grupo, g);
      x.t = { FT: 0, ATR: 0, SA: 0, AT: 0, AB: 0, SP: 0, semJ: 0 };
      ate.forEach((dt, i) => {
        const c = x.c[dt]; if (!c) return;
        if (c.v in t) t[c.v]++; if (c.v in x.t) x.t[c.v]++; if (!c.auto && JUS_CODS.includes(c.v) && !((x.j || {})[dt] && x.j[dt].cod === c.v)) x.t.semJ++; if (c.v === 'FT') g.FT++; if (c.v === 'AT') g.AT++;
        if (NAOCONTA(c)) return; dia[i].q++; g.q++; if (presente(c.v)) { dia[i].p++; g.p++; }
      });
    }
    const P = dia.reduce((s, d) => s + d.p, 0), Q = dia.reduce((s, d) => s + d.q, 0);
    return { t, dia, ate, grupos: [...grupos.values()], pres: Q ? P / Q : 0, P, Q };
  }
  const pc = v => `${Math.round(v * 1000) / 10}`.replace('.', ',') + '%';
  const feriasProximas = lev => { const l = lev ? feriasDoConj(A().ferias, lev) : (A().ferias || []); const em30 = add(TODAY, 30), em7 = add(TODAY, 7);
    return { agora: l.filter(f => f.inicio && f.inicio <= TODAY && (f.termino || f.inicio) >= TODAY), saem: l.filter(f => f.inicio > TODAY && f.inicio <= em30).sort((a, b) => (a.inicio < b.inicio ? -1 : 1)), voltam: l.filter(f => f.retorno && f.retorno > TODAY && f.retorno <= em7) }; };
  function vPainelFreq() {
    const conj = conjOk(), comp = U.comp, datas = diasDaCompetencia(comp);
    const lev0 = daArea(levantar(conj, datas), areasOk()); const levU = daUnidade(lev0, U.fUn);
    if (levU.carregando && !levU.pessoas.length) return '<div class="card skel"><i></i><i></i><i></i></div>';
    if (lev0.pessoas.length && !levU.pessoas.length) return `<div class="card"><div class="empty"><b>Ninguém da unidade ${esc(U.fUn)} na folha de ${periodoComp(comp)} (${SETS[conj].curto}).</b></div></div>`;
    if (!levU.pessoas.length) return `<div class="card"><div class="empty"><b>A folha de ${periodoComp(comp)} (${SETS[conj].curto}) ainda não foi aberta.</b><br>Ela é aberta em RH › Frequência.</div></div>`;
    // Filtros do painel (29/12/2026): equipe (grupo da folha) e colaborador (nome ou matrícula). Valem para tudo abaixo.
    const gruposF = [...new Set(levU.pessoas.map(x => x.grupo).filter(Boolean))].sort((a, b) => String(a).localeCompare(String(b), 'pt-BR'));
    if (U.fpG && !gruposF.includes(U.fpG)) U.fpG = '';
    const qT = String(U.fpQ || '').trim(); const qMat = /^\d+$/.test(qT); const qF = qMat ? qT : normNome(qT);
    const lev = daPessoas(levU, x => (!U.fpG || x.grupo === U.fpG) && (!qF || (qMat ? String(x.mat || '') === qF : normNome(x.nome).includes(qF))));
    const filtrosP = `<div class="filters"><label class="sel"><span>Equipe</span><select class="in" id="aFpG"><option value="">Todas as equipes</option>${gruposF.map(g => `<option value="${esc(g)}" ${U.fpG === g ? 'selected' : ''}>${esc(title(g))}</option>`).join('')}</select></label><label class="sel grow"><span>Colaborador</span><input class="in" type="search" id="aFpQ" placeholder="Nome ou matrícula" value="${esc(U.fpQ || '')}"></label>${U.fpG || U.fpQ ? '<button type="button" class="btn" data-a="limparFp" style="align-self:flex-end">Limpar</button>' : ''}</div>`;
    if (!lev.pessoas.length) return filtrosP + '<div class="card"><div class="empty"><b>Ninguém com esse filtro.</b></div></div>';
    const k = indicadores(lev, datas); const fe = feriasProximas(lev);
    const hojeI = k.ate.indexOf(TODAY); const hj = hojeI >= 0 ? k.dia[hojeI] : null;
    // Pontos de atenção: presença baixa no período ou por grupo, atrasos e faltas repetidos e ocorrências sem justificativa.
    const aten = atencaoPainel(atencaoFreq({ pres: k.Q ? k.pres : null, grupos: k.grupos, pessoas: lev.pessoas, nomeGrupo: g => title(g) }), { podeIr: podeAbrir });
    const kp = (l, v, sub, cor) => `<div class="kpi"><span class="lbl">${cor ? `<i class="dot" style="background:${cor}"></i>` : ''}${l}</span><span class="v num">${v}</span><span class="s">${sub}</span></div>`;
    let h = filtrosP + aten + `<div class="kpis k8">
      ${kp('Presença no período', pc(k.pres), `${k.P} presenças de ${k.Q} dias previstos · até ${dBR(k.ate[k.ate.length - 1] || datas[0])}`, 'var(--st-real)')}
      ${kp('Presentes hoje', hj ? hj.p : '–', hj ? `de ${hj.q} escalados hoje` : 'hoje fora desta folha')}
      ${kp('Pessoas na folha', lev.pessoas.length, `${comUn(SETS[conj].curto)} · ${periodoComp(comp)}`)}
      ${kp('Faltas, atrasos e saídas', k.t.FT + k.t.ATR + k.t.SA, `${k.t.FT} faltas · ${k.t.ATR} atrasos · ${k.t.SA} saídas antecipadas`, 'var(--st-nreal)')}
      ${kp('Atestados', k.t.AT, `${k.t.AF} dias de afastamento`, 'var(--st-atr)')}
      ${kp('Abonos e suspensões', k.t.AB + k.t.SP, `${k.t.AB} abonos · ${k.t.SP} suspensões`)}
      ${kp('Horas extras', k.t.HE, 'dias com hora extra', 'var(--st-extra)')}
      ${kp('Em férias hoje', fe.agora.length, `${fe.saem.length} saem nos próximos 30 dias`)}
    </div>`;
    h += `<div class="grid2"><div class="card"><header><h2>Presença por dia</h2><p>Presentes ÷ escalados · ${periodoComp(comp)}</p></header><div class="body">
      <div class="cols cmes" role="img" aria-label="Presença por dia">${k.dia.map((d, i) => `<div class="col" title="${dBR(k.ate[i])}: ${d.p} de ${d.q} presentes">${d.q ? `<i style="height:${d.p / d.q * 100}%;background:${d.p / d.q >= .95 ? 'var(--st-real)' : d.p / d.q >= .85 ? 'var(--st-atr)' : 'var(--st-nreal)'}"></i>` : ''}</div>`).join('')}${datas.slice(k.ate.length).map(() => '<div class="col"></div>').join('')}</div>
      <div class="colx cmes">${datas.map((dt, i) => `<div class="${dt === TODAY ? 'today' : ''}">${i % 5 === 0 || dt === TODAY ? `<b>${dt.slice(8)}</b>` : ''}</div>`).join('')}</div>
      <div class="legend"><span><i style="background:var(--st-real)"></i>95% ou mais</span><span><i style="background:var(--st-atr)"></i>85 a 95%</span><span><i style="background:var(--st-nreal)"></i>abaixo de 85%</span></div></div></div>
      <div class="card"><header><h2>Presença por grupo</h2><p>Do menor para o maior</p></header><div class="body"><div class="bars">${k.grupos.filter(g => g.q).sort((a, b) => a.p / a.q - b.p / b.q).slice(0, 12).map(g => `<div class="barrow"><span class="n">${esc(title(g.nome))}<small>${g.n} pessoas${g.FT ? ` · ${g.FT} falta${g.FT > 1 ? 's' : ''}` : ''}${g.AT ? ` · ${g.AT} atestado${g.AT > 1 ? 's' : ''}` : ''}</small></span><div class="stack"><i style="width:${g.p / g.q * 100}%;background:var(--st-real)"></i></div><span class="p num">${pc(g.p / g.q)}</span></div>`).join('') || '<div class="empty">Sem dias previstos ainda.</div>'}</div></div></div></div>`;
    const peso = x => x.t.FT * 3 + x.t.ATR * 2 + x.t.SA * 2 + x.t.SP * 3 + x.t.AT; // falta e suspensão pesam mais; atraso repetido aparece
    const oc = lev.pessoas.filter(x => x.t.FT + x.t.ATR + x.t.SA + x.t.AT + x.t.SP > 0).sort((a, b) => peso(b) - peso(a) || a.nome.localeCompare(b.nome)).slice(0, 12);
    h += `<div class="grid2"><div class="card"><header><h2>Quem mais falta e atrasa</h2><p>Faltas, atrasos, atestados e suspensões no período · os que repetem aparecem primeiro</p></header><div class="tw"><table><thead><tr><th>Colaborador</th><th>Grupo</th><th class="r">Faltas</th><th class="r">Atrasos</th><th class="r">Saídas antecip.</th><th class="r">Atestados</th><th class="r">Suspensões</th><th class="r">Sem justificativa</th></tr></thead><tbody>${oc.map(x => `<tr><td><b>${esc(title(x.nome))}</b></td><td class="muted">${esc(title(x.grupo))}</td><td class="r num">${x.t.FT || ''}</td><td class="r num">${x.t.ATR ? `<b${x.t.ATR >= 3 ? ' style="color:var(--st-nreal)"' : ''}>${x.t.ATR}</b>` : ''}</td><td class="r num">${x.t.SA || ''}</td><td class="r num">${x.t.AT || ''}</td><td class="r num">${x.t.SP || ''}</td><td class="r num">${x.t.semJ ? `<span class="pill warn">${x.t.semJ}</span>` : ''}</td></tr>`).join('') || '<tr><td colspan="8" class="empty">Nenhuma ocorrência no período.</td></tr>'}</tbody></table></div></div>
      <div class="card"><header><h2>Férias</h2><p>Hoje e nos próximos dias · ${SETS[conj].curto}</p></header><div class="tw"><table><tbody>
        ${fe.saem.slice(0, 8).map(f => `<tr><td><b>${esc(title(f.nome))}</b><div class="muted small">${esc(f.setor || '')}</div></td><td>sai ${dBR(f.inicio)}</td><td class="r num">${f.dias || ''} dias</td></tr>`).join('')}
        ${fe.voltam.map(f => `<tr><td><b>${esc(title(f.nome))}</b><div class="muted small">${esc(f.setor || '')}</div></td><td>volta ${dBR(f.retorno)}</td><td></td></tr>`).join('')}
        ${!fe.saem.length && !fe.voltam.length ? `<tr><td class="empty">${fe.agora.length} em férias hoje · ninguém sai nos próximos 30 dias.</td></tr>` : ''}
      </tbody></table></div></div></div>`;
    return h;
  }
  // Resumo da semana (folha de impressão): presença, ocorrências e férias da semana.
  function resumoSemana(ini, conj, area) {
    const datas = Array.from({ length: 7 }, (_, i) => add(ini, i)); const lev = daArea(levantar(conj, datas), area);
    if (lev.carregando && !lev.pessoas.length) return null;
    const k = indicadores(lev, datas); const fe = feriasDoConj(A().ferias, lev);
    const DL7 = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
    const oc = lev.pessoas.map(x => ({ x, l: datas.filter(dt => dt <= TODAY && x.c[dt] && ['FT', 'ASO', 'ATR', 'SA', 'AT', 'AF', 'AB', 'SP', 'TR'].includes(x.c[dt].v)).map(dt => `${DL7[datas.indexOf(dt)]} ${(x.c[dt].decl ? NOME_DECL : NOMES_CODIGO[x.c[dt].v]).toLowerCase()}`) })).filter(o => o.l.length).sort((a, b) => b.l.length - a.l.length);
    const sai = fe.filter(f => f.inicio >= ini && f.inicio <= datas[6]), volta = fe.filter(f => f.retorno >= ini && f.retorno <= datas[6]);
    return {
      kpis: [[pc(k.pres), 'Presença na semana'], [lev.pessoas.length, 'Pessoas'], [k.t.FT, 'Faltas'], [k.t.ATR + k.t.SA, 'Atrasos e saídas'], [k.t.AT, 'Atestados'], [k.t.HE, 'Dias com hora extra']],
      corpo: `<h4>Presença por dia</h4><table><thead><tr><th></th>${datas.map((dt, i) => `<th class="r">${DL7[i]} ${ddmm(dt)}</th>`).join('')}</tr></thead><tbody><tr><td>Presentes / escalados</td>${datas.map(dt => { const i = k.ate.indexOf(dt); return `<td class="r">${i < 0 ? '' : `${k.dia[i].p}/${k.dia[i].q}`}</td>`; }).join('')}</tr><tr><td>Presença</td>${datas.map(dt => { const i = k.ate.indexOf(dt); return `<td class="r"><b>${i < 0 || !k.dia[i].q ? '' : pc(k.dia[i].p / k.dia[i].q)}</b></td>`; }).join('')}</tr></tbody></table>
        <h4>Por grupo</h4><table><thead><tr><th>Grupo</th><th class="r">Pessoas</th><th class="r">Presença</th><th class="r">Faltas</th><th class="r">Atestados</th></tr></thead><tbody>${k.grupos.sort((a, b) => (a.q ? a.p / a.q : 1) - (b.q ? b.p / b.q : 1)).map(g => `<tr><td>${esc(title(g.nome))}</td><td class="r">${g.n}</td><td class="r"><b>${g.q ? pc(g.p / g.q) : '—'}</b></td><td class="r">${g.FT || ''}</td><td class="r">${g.AT || ''}</td></tr>`).join('')}</tbody></table>
        <div class="rcols"><div><h4>Ocorrências da semana</h4>${oc.length ? `<table><tbody>${oc.slice(0, 15).map(o => `<tr><td>${esc(title(o.x.nome))}</td><td>${o.l.join(', ')}</td></tr>`).join('')}</tbody></table>${oc.length > 15 ? `<p class="muted small">e mais ${oc.length - 15} pessoas.</p>` : ''}` : '<p class="muted">Nenhuma falta, atestado ou afastamento.</p>'}</div>
        <div><h4>Férias na semana</h4>${sai.length || volta.length ? `<table><tbody>${sai.map(f => `<tr><td>${esc(title(f.nome))}</td><td>sai ${ddmm(f.inicio)}</td></tr>`).join('')}${volta.map(f => `<tr><td>${esc(title(f.nome))}</td><td>volta ${ddmm(f.retorno)}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">Ninguém sai ou volta de férias nesta semana.</p>'}</div></div>`
    };
  }

  // Resumo do mês (a folha de 16 a 15 inteira): presença por semana e por grupo, quem mais faltou e as férias.
  function resumoMes(comp, conj, area) {
    const datas = diasDaCompetencia(comp); const lev = daArea(levantar(conj, datas), area);
    if (lev.carregando && !lev.pessoas.length) return null;
    const k = indicadores(lev, datas); const fe = feriasDoConj(A().ferias, lev); const fim = datas[datas.length - 1];
    const semanas = []; datas.forEach(dt => { const dw = new Date(dt + 'T12:00:00').getDay(); if (!semanas.length || dw === 1) semanas.push([]); semanas[semanas.length - 1].push(dt); });
    const sem = semanas.map(l => { let p = 0, q = 0, FT = 0, AT = 0, ATR = 0; l.forEach(dt => { const i = k.ate.indexOf(dt); if (i >= 0) { p += k.dia[i].p; q += k.dia[i].q; } }); for (const x of lev.pessoas) l.forEach(dt => { const c = x.c[dt]; if (!c || dt > TODAY) return; if (c.v === 'FT') FT++; if (c.v === 'AT') AT++; if (c.v === 'ATR' || c.v === 'SA') ATR++; }); return { ini: l[0], fim: l[l.length - 1], p, q, FT, AT, ATR }; });
    const peso = x => x.t.FT * 3 + x.t.ATR * 2 + x.t.SA * 2 + x.t.SP * 3 + x.t.AT;
    const oc = lev.pessoas.filter(x => x.t.FT + x.t.ATR + x.t.SA + x.t.AT + x.t.SP > 0).sort((a, b) => peso(b) - peso(a) || a.nome.localeCompare(b.nome));
    const noMes = f => f.inicio && f.inicio <= fim && (f.termino || f.inicio) >= datas[0];
    const fer = fe.filter(noMes).sort((a, b) => (a.inicio < b.inicio ? -1 : 1));
    return {
      kpis: [[k.Q ? pc(k.pres) : '—', 'Presença no mês'], [lev.pessoas.length, 'Pessoas'], [k.t.FT, 'Faltas'], [k.t.ATR + k.t.SA, 'Atrasos e saídas'], [k.t.AT, 'Atestados'], [k.t.HE, 'Dias com hora extra']],
      corpo: `<h4>Presença por semana</h4><table><thead><tr><th>Semana</th><th class="r">Presentes / escalados</th><th class="r">Presença</th><th class="r">Faltas</th><th class="r">Atrasos e saídas</th><th class="r">Atestados</th></tr></thead><tbody>${sem.map(w => `<tr><td>${ddmm(w.ini)} a ${ddmm(w.fim)}</td><td class="r">${w.q ? `${w.p}/${w.q}` : '—'}</td><td class="r"><b>${w.q ? pc(w.p / w.q) : '—'}</b></td><td class="r">${w.FT || ''}</td><td class="r">${w.ATR || ''}</td><td class="r">${w.AT || ''}</td></tr>`).join('')}</tbody></table>
        <h4>Por grupo</h4><table><thead><tr><th>Grupo</th><th class="r">Pessoas</th><th class="r">Presença</th><th class="r">Faltas</th><th class="r">Atestados</th></tr></thead><tbody>${k.grupos.sort((a, b) => (a.q ? a.p / a.q : 1) - (b.q ? b.p / b.q : 1)).map(g => `<tr><td>${esc(title(g.nome))}</td><td class="r">${g.n}</td><td class="r"><b>${g.q ? pc(g.p / g.q) : '—'}</b></td><td class="r">${g.FT || ''}</td><td class="r">${g.AT || ''}</td></tr>`).join('')}</tbody></table>
        <h4>Faltas, atrasos e atestados por pessoa</h4>${oc.length ? `<table><thead><tr><th>Colaborador</th><th class="r">Faltas</th><th class="r">Atrasos</th><th class="r">Saídas antecip.</th><th class="r">Atestados</th><th class="r">Suspensões</th><th class="r">Sem justificativa</th></tr></thead><tbody>${oc.slice(0, 25).map(x => `<tr><td>${esc(title(x.nome))}<div class="muted small">${esc(title(x.grupo || ''))}</div></td><td class="r">${x.t.FT || ''}</td><td class="r">${x.t.ATR || ''}</td><td class="r">${x.t.SA || ''}</td><td class="r">${x.t.AT || ''}</td><td class="r">${x.t.SP || ''}</td><td class="r">${x.t.semJ || ''}</td></tr>`).join('')}</tbody></table>${oc.length > 25 ? `<p class="muted small">e mais ${oc.length - 25} pessoas.</p>` : ''}` : '<p class="muted">Nenhuma falta, atraso, atestado ou suspensão.</p>'}
        <h4>Férias no mês</h4>${fer.length ? `<table><tbody>${fer.slice(0, 25).map(f => `<tr><td>${esc(title(f.nome))}</td><td>${ddmm(f.inicio)} a ${f.termino ? ddmm(f.termino) : '—'}</td><td class="r">${f.dias ? f.dias + ' dias' : ''}</td></tr>`).join('')}</tbody></table>${fer.length > 25 ? `<p class="muted small">e mais ${fer.length - 25}.</p>` : ''}` : '<p class="muted">Ninguém de férias neste mês.</p>'}`
    };
  }
  // Resumo de um dia: presença por grupo, quem faltou ou está fora e quem fez hora extra.
  // Com uma área escolhida, vêm também os nomes: presentes, ausências e hora extra do dia.
  function resumoDia(dt, conj, area) {
    const lev0 = levantar(conj, [dt]); if (lev0.carregando && !lev0.pessoas.length) return null;
    const lev = daArea(lev0, area); const umaArea = area && area !== 'TODAS';
    const k = indicadores(lev, [dt]); const fe = feriasDoConj(A().ferias, lev);
    const cod = x => x.c[dt] && x.c[dt].v;
    const oc = lev.pessoas.filter(x => ['FT', 'ASO', 'ATR', 'SA', 'AT', 'AF', 'AB', 'SP', 'TR'].includes(cod(x))).sort((a, b) => cod(a).localeCompare(cod(b)) || a.nome.localeCompare(b.nome));
    const he = lev.pessoas.filter(x => cod(x) === 'HE').sort((a, b) => a.nome.localeCompare(b.nome));
    const sai = fe.filter(f => f.inicio === dt), volta = fe.filter(f => f.retorno === dt);
    const fut = dt > TODAY;
    const ferTxt = `<h4>Férias</h4>${sai.length || volta.length ? `<table><tbody>${sai.map(f => `<tr><td>${esc(title(f.nome))}</td><td>sai hoje</td></tr>`).join('')}${volta.map(f => `<tr><td>${esc(title(f.nome))}</td><td>volta hoje</td></tr>`).join('')}</tbody></table>` : `<p class="muted">${k.t.FE} pessoa(s) em férias · ninguém sai ou volta neste dia.</p>`}`;
    return {
      kpis: [[fut || !k.Q ? '—' : pc(k.pres), 'Escala do dia'], [fut ? '—' : `${k.P}/${k.Q}`, 'Presentes / escalados'], [k.t.FT, 'Faltas'], [k.t.ATR + k.t.SA, 'Atrasos e saídas'], [k.t.AT, 'Atestados'], [k.t.HE, 'Hora extra']],
      corpo: `${fut ? '<p class="muted">Dia ainda não chegou: aparecem só férias e lançamentos já feitos.</p>' : ''}<h4>Presença por grupo</h4><table><thead><tr><th>Grupo</th><th class="r">Pessoas</th><th class="r">Presentes / escalados</th><th class="r">Presença</th><th class="r">Faltas</th><th class="r">Atestados</th></tr></thead><tbody>${k.grupos.sort((a, b) => (a.q ? a.p / a.q : 1) - (b.q ? b.p / b.q : 1)).map(g => `<tr><td>${esc(title(g.nome))}</td><td class="r">${g.n}</td><td class="r">${g.q ? `${g.p}/${g.q}` : '—'}</td><td class="r"><b>${g.q ? pc(g.p / g.q) : '—'}</b></td><td class="r">${g.FT || ''}</td><td class="r">${g.AT || ''}</td></tr>`).join('')}</tbody></table>
        ${umaArea ? nomesDoDia(lev, dt, ferTxt) : `<div class="rcols"><div><h4>Ocorrências do dia</h4>${oc.length ? `<table><tbody>${oc.map(x => `<tr><td>${esc(title(x.nome))}<div class="muted small">${esc(title(x.grupo || ''))}</div></td><td>${esc(x.c[dt] && x.c[dt].decl ? NOME_DECL : NOMES_CODIGO[cod(x)] || cod(x))}${(x.j || {})[dt] && x.j[dt].cod === cod(x) ? `<div class="muted small">${esc(textoJus(x.j[dt]))}</div>` : JUS_CODS.includes(cod(x)) ? '<div class="muted small">sem justificativa</div>' : ''}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">Nenhuma falta, atraso, atestado ou afastamento.</p>'}</div>
        <div><h4>Hora extra</h4>${he.length ? `<table><tbody>${he.map(x => `<tr><td>${esc(title(x.nome))}</td><td class="muted small">${esc(title(x.grupo || ''))}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">Ninguém em hora extra.</p>'}
        ${ferTxt}</div></div>`}`
    };
  }

  // Listas com nome (resumo do dia de uma área): presentes, ausências (falta, atestado, afastado...) e hora extra.
  function nomesDoDia(lev, dt, ferTxt) {
    const cod = x => x.c[dt] && x.c[dt].v; const ord = (a, b) => a.nome.localeCompare(b.nome);
    const pres = lev.pessoas.filter(x => presente(cod(x))).sort(ord);
    const aus = lev.pessoas.filter(x => AUSENCIA.has(cod(x))).sort((a, b) => cod(a).localeCompare(cod(b)) || ord(a, b));
    const he = lev.pessoas.filter(x => cod(x) === 'HE').sort(ord);
    const fora = lev.pessoas.filter(x => ['F', 'FE'].includes(cod(x)) || (x.c[dt] && x.c[dt].auto && x.c[dt].por === 'escala')).length;
    const nota = x => { const c = cod(x); return c === 'HE' ? 'hora extra' : c === 'ATR' ? 'atrasado' : c === 'SA' ? 'saída antecipada' : ''; };
    const jus = x => (x.j || {})[dt] && x.j[dt].cod === cod(x) ? esc(textoJus(x.j[dt])) : JUS_CODS.includes(cod(x)) ? 'sem justificativa' : '';
    const tab = (cab, l) => `<table class="rnomes"><thead><tr><th class="r escn">Nº</th><th>Colaborador</th><th>${cab}</th></tr></thead><tbody>${l}</tbody></table>`;
    return `<h4>Presentes (${pres.length})</h4>${pres.length ? tab('Grupo', pres.map((x, i) => `<tr><td class="r">${i + 1}</td><td>${esc(title(x.nome))}${nota(x) ? ` <span class="muted small">· ${nota(x)}</span>` : ''}</td><td class="muted small">${esc(title(x.grupo || ''))}</td></tr>`).join('')) : '<p class="muted">Ninguém presente neste dia.</p>'}
      <div class="rcols"><div><h4>Ausências (${aus.length})</h4>${aus.length ? tab('Motivo', aus.map((x, i) => `<tr><td class="r">${i + 1}</td><td>${esc(title(x.nome))}</td><td>${esc(x.c[dt] && x.c[dt].decl ? NOME_DECL : NOMES_CODIGO[cod(x)] || cod(x))}${jus(x) ? `<div class="muted small">${jus(x)}</div>` : ''}</td></tr>`).join('')) : '<p class="muted">Nenhuma falta, atestado ou afastamento.</p>'}${fora ? `<p class="muted small">Fora da conta: ${fora} de folga ou férias.</p>` : ''}</div>
      <div><h4>Hora extra (${he.length})</h4>${he.length ? tab('Grupo', he.map((x, i) => `<tr><td class="r">${i + 1}</td><td>${esc(title(x.nome))}${x.c[dt].motivo ? `<div class="muted small">${esc(x.c[dt].motivo)}</div>` : ''}</td><td class="muted small">${esc(title(x.grupo || ''))}</td></tr>`).join('')) : '<p class="muted">Ninguém em hora extra.</p>'}${ferTxt}</div></div>`;
  }

  /* ---------- eventos ---------- */
  document.addEventListener('click', async e => {
    const t = e.target.closest('[data-a]'); if (!t || t.closest('#layer') || (UI.modulo !== 'rh' && UI.view !== 'fpainel')) return; // Indicadores › Pessoas usa os mesmos botões (conjunto, competência, limpar)
    const a = t.dataset.a, v = t.dataset.v;
    if (a === 'conj') { U.conj = v; U.fArea = U.fRota = ''; render(); }
    else if (a === 'comp') { U.comp = compMais(U.comp, +v); U.fSem = null; render(); }
    else if (a === 'fsem') { U.fSem = Math.max(0, (U.fSem || 0) + (+v)); render(); }
    else if (a === 'soGrupo') { U.grp = v; render(); }
    else if (a === 'limparQ') { U.q = ''; render(); }
    else if (a === 'limparFp') { U.fpG = U.fpQ = ''; render(); }
    else if (a === 'limparF') { U.fDia = U.fArea = U.fRota = U.fTurno = U.fCard = U.fUn = ''; render(); }
    else if (a === 'modo') { U.modo = v; U.fDia = ''; U.fSem = null; render(); }
    else if (a === 'fdia') { if (v) { U.fDia = v === TODAY ? '' : v; U.modo = 'dia'; if (v <= TODAY) U.efD = v; render(); } }
    else if (a === 'card') { U.fCard = U.fCard === v ? '' : v; render(); }
    else if (a === 'fechar') conferirFechamento();
    else if (a === 'grupo') { const s = new Set(U.abertos); if (s.has(v)) s.delete(v); else s.add(v); U.abertos = [...s]; render(); }
    else if (a === 'todos') { const doc = A().comps[U.conj + '|' + U.comp]; U.abertos = U.abertos.length || !doc ? [] : [...gruposDe(U.conj, U.comp, doc).map((_, i) => String(i)), 'fer']; render(); }
    else if (a === 'cel') lancar(t.dataset.g, t.dataset.p, t.dataset.dt);
    else if (a === 'pessoa') menuPessoa(t.dataset.g, t.dataset.p);
    else if (a === 'addPessoa') addPessoa(v);
    else if (a === 'renGrupo') renomearGrupo(v);
    else if (a === 'novoGrupo') {
      const doc = A().comps[U.conj + '|' + U.comp]; if (!doc) return;
      formSheet('Novo grupo', `${SETS[U.conj].curto} · ${periodoComp(U.comp)}`, '<label class="sel"><span>Nome do grupo</span><input class="in" id="agNome" required placeholder="Ex.: LIDER FULANO - SUPERVISÃO CICLANO"></label><label class="mchip"><input type="checkbox" id="agTurno"><span>Grupo de turno (D e N são dias trabalhados)</span></label>', 'Criar', async () => {
        const nome = $('agNome').value.trim().toUpperCase(); if (!nome) throw new Error('Informe o nome.');
        const grupos = [...doc.grupos, { nome, turno: $('agTurno').checked, pessoas: [] }]; doc.grupos = grupos; await DB.admSalvarGrupos(U.conj, U.comp, grupos); toast('Grupo criado'); render();
      });
    }
    else if (a === 'abrirComp') { if (await abrirFolha(U.conj, U.comp)) { toast(`Folha de ${periodoComp(U.comp)} aberta`); render(); } }
    else if (a === 'efDia') { if (v) { U.efD = v; render(); } }
    else if (a === 'efVal') { efAcaoRH(v, 'validado', '', 'Efetivo validado'); }
    else if (a === 'efVer') { U.efVer = !U.efVer; render(); }
    else if (a === 'efValTodas') {
      const conj = U.conj, dia = U.efD; const docs = DB.efDocs(conj); const q = quemEf();
      const l = quadroEf(U.fArea ? [U.fArea] : areasEfRH(conj), docs, dia, TODAY).filter(x => podeEf('validado', x.doc, q));
      if (!l.length) return;
      formSheet('Validar todas', `${dBR(dia)} · ${SETS[conj].curto}`, `<p class="m0">Validar o efetivo de <b>${l.length} áreas</b>: ${l.map(x => esc(AREA_S[x.area] || x.area)).join(', ')}.</p><p class="muted small m0">Confira a folha antes. Se precisar, dá para reabrir uma área depois.</p>`, 'Validar todas', async () => {
        for (const x of l) efAcao(conj, dia, x.area, 'validado');
        toast(`${l.length} áreas validadas`); render();
      });
    }
    else if (a === 'efDev') formSheet(`Devolver · ${AREA_S[v] || v}`, `${dBR(U.efD)} · ${SETS[U.conj].curto}`, '<label class="sel"><span>Motivo (o líder vê na Presença)</span><textarea class="in" id="efMot" rows="3" maxlength="300" required placeholder="Ex.: falta do João sem justificativa"></textarea></label>', 'Devolver', async () => { const m = $('efMot').value.trim(); if (!m) throw new Error('Escreva o motivo da devolução.'); efAcaoRH(v, 'devolvido', m, 'Efetivo devolvido ao líder'); });
    else if (a === 'efReab') formSheet(`Reabrir · ${AREA_S[v] || v}`, `${dBR(U.efD)} · ${SETS[U.conj].curto}`, '<p class="m0">O líder volta a poder mudar a presença deste dia e precisa enviar de novo.</p>', 'Reabrir', async () => { efAcaoRH(v, 'aberto', '', 'Dia reaberto'); });
    else if (a === 'exportar') exportar();
    else if (a === 'exportarFerias') exportarFerias();
    else if (a === 'ir') { UI.view = v; render(); scrollTo(0, 0); }
    else if (a === 'impSeeds') impSeeds();
    else if (a === 'impConj') { U.impConj = v; render(); }
    else if (a === 'impOk') impOk();
    else if (a === 'impCancel') { U.imp = null; render(); }
  });
  // Celular: arrastar a folha para o lado troca a semana
  { let x0 = null, y0 = null;
    document.addEventListener('touchstart', e => { const t = e.target.closest && e.target.closest('.freqtw.semana'); if (!t || UI.modulo !== 'rh') { x0 = null; return; } x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
    document.addEventListener('touchend', e => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; x0 = null; if (Math.abs(dx) < 70 || Math.abs(dy) > Math.abs(dx) * 0.6) return; const b = document.querySelector(`[data-a="fsem"][data-v="${dx < 0 ? 1 : -1}"]:not([disabled])`); if (b) b.click(); }, { passive: true });
  }
  document.addEventListener('input', e => {
    if (UI.modulo !== 'rh') return;
    if (e.target.id === 'aQ') { U.q = e.target.value; (X.agendar || render)(); }
  });
  document.addEventListener('change', e => {
    // Filtros do painel da Frequência (Indicadores › Pessoas): equipe e colaborador.
    if (e.target.id === 'aFpG') { U.fpG = e.target.value; render(); return; }
    if (e.target.id === 'aFpQ') { U.fpQ = e.target.value; render(); return; }
    if (e.target.id === 'aUn' && UI.modulo === 'indicadores') { U.fUn = e.target.value; render(); return; }
    if (UI.modulo !== 'rh') return;
    if (e.target.id === 'aGrp') { U.grp = e.target.value; U.abertos = []; render(); }
    if (e.target.id === 'aDia') { U.fDia = e.target.value; if (U.fDia && U.fDia <= TODAY) U.efD = U.fDia; render(); }
    if (e.target.id === 'aUn') { U.fUn = e.target.value; render(); }
    if (e.target.id === 'aArea') { U.fArea = e.target.value; U.fRota = ''; render(); }
    if (e.target.id === 'aRota') { U.fRota = e.target.value; render(); }
    if (e.target.id === 'aTurno') { U.fTurno = e.target.value; render(); }
    if (e.target.id === 'aImpArq' && e.target.files[0]) impArquivo(e.target.files[0]);
  });

  // Abre a folha da competência com os grupos da anterior (sem os desligados). Também usada pela Folha de ponto na virada.
  async function abrirFolha(conj, comp) {
    const ant = A().comps[conj + '|' + compMais(comp, -1)]; if (!ant || !pode()) return false;
    const datas = diasDaCompetencia(comp);
    const grupos = ant.grupos.map(g => ({ ...g, pessoas: g.pessoas.filter(p => !p.desligado).map(p => ({ ...p, notas: [] })) }));
    await DB.admSalvarComp(conj, comp, { ini: datas[0], fim: datas[datas.length - 1], grupos, d: {} }); return true;
  }
  // Situação da folha da Frequência de uma competência: 'lendo', 'ok', 'abrir' (dá para abrir com a anterior) ou 'sem'.
  const estadoFolha = (conj, comp) => { const d = compDoc(conj, comp); if (d === undefined) return 'lendo'; if (d) return 'ok'; return compDoc(conj, compMais(comp, -1)) ? 'abrir' : 'sem'; };
  // RH › Folha de ponto (telas/folha-ponto.js): o ponto do Senior conferido com a mesma conta da Frequência.
  const PT = criarFolhaPonto({ X, A, levantar, pode, TODAY, efAcao, quemEf, lancarPessoa, validarDireto, pontoDaPessoa, estadoFolha, abrirFolha });
  function renderView(view) {
    if (view === 'afreq') return vFreq();
    if (view === 'aponto') return PT.render();
    if (view === 'aimport') return vImport();
    return vFreq();
  }
  // A Conferência da Medição valida a diferença do ponto com as mesmas contas da Folha de ponto.
  const folhaPronta = (conj, dt) => !!compDoc(conj, competenciaDe(dt));
  return { render: renderView, validarDireto, validarAreasDia, lancarPessoa, folhaPronta, estadoFolha, abrirFolha, formFerias, exportarFerias, podeFerias: pode, topo, painel: vPainelFreq, resumoSemana, resumoDia, resumoMes, badge: () => 0 };
}
