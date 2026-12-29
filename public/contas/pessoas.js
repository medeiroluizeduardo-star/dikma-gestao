// Dikma Gestão — cadastro único de pessoas.
// O Efetivo (fichas) é o cadastro mestre (tem a matrícula). A área de atuação e a função
// definidas lá são gravadas também no Atividades Pátio (colaboradores/{ÁREA}), no Atividades Bateria
// (b_colaboradores/{ÁREA}) e na Operação (eq/cadastro.operadores). A ligação é pela matrícula e,
// na falta dela, pelo nome.
import { SETS, SET_KEYS, AREAS_ATIV, AREAS_GERAIS, ehAreaGeral, areasDoSet, setDaArea, AREA_S, today } from './cal.js';
import { anotarTroca, letra } from './escala.js';
import { perfilDe, temFichasU, escoposDe, areasDoCadastro } from './acessos.js';

export const AREA_GERAL = 'COQUERIA';
export const AREA_OP = 'OPERAÇÃO DE EQUIPAMENTOS';
export const REGIMES = ['ADMINISTRATIVO', 'TURNO 4X4'];
export const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
export const ehAreaAtiv = a => AREAS_ATIV.includes(a);

// ---- Fichas por área (Efetivo) ----
// A lista de colaboradores fica dividida em gcolab/{ÁREA}: uma área das Atividades, Operação de equipamentos
// ou GERAL (sem área de atuação: Coqueria sem rota, Alto Forno, Sinter, Sede…). Ocorrências e assinaturas
// guardam a mesma área. Quem vê o quê é garantido pelas regras do Firestore; estas funções só espelham a regra.
export const FICHA_GERAL = 'GERAL';
export const chaveFicha = a => (AREAS_ATIV.includes(a) || a === AREA_OP ? a : FICHA_GERAL);
// Fichas são da Gestão: vale o perfil da Gestão (com as Fichas de acompanhamento).
// Administrador, gestor, coordenador, administrativo e somente leitura veem as fichas de todas as áreas.
export const veTodasFichas = u => !!u && temFichasU(u) && ['admin', 'gestor', 'coordenador', 'administrativo', 'leitor'].includes(perfilDe(u, 'gestao'));
// Supervisor: as áreas dele · líder: a área dele · quem tem o escopo Equipamentos: também os operadores.
export const areasFichaDe = u => {
  if (!u || !temFichasU(u)) return [];
  const l = areasDoCadastro(u, perfilDe(u, 'gestao') === 'supervisor').filter(a => AREAS_ATIV.includes(a));
  if (escoposDe(u).includes('equipamentos')) l.push(AREA_OP);
  return [...new Set(l)];
};

export function criarPessoas(DB) {
  const st = k => DB.dados(k) || { colabs: {} }; // conjunto ainda sem dados (ex.: Sinter recém-criada)
  const temSetDados = k => !!st(k).config;
  const temOp = () => !!(DB.cache.e && DB.cache.e.config);
  const ativ = () => SET_KEYS.flatMap(k => areasDoSet(k).flatMap(a => (st(k).colabs[a] || []).map(x => ({ set: k, x }))));
  const ops = () => (temOp() && DB.cache.e.cad && DB.cache.e.cad.operadores) || [];
  const efetivo = () => (DB.cache.g && DB.cache.g.colabs) || [];
  const casa = (x, c) => !!x && !!c && ((x.mat && c.mat && String(x.mat) === String(c.mat)) || (!!x.nome && norm(x.nome) === norm(c.nome)));
  const rotasDe = area => { const k = setDaArea(area); return k ? ((st(k).config && st(k).config.rotas) || []).filter(r => r.area === area).map(r => r.rota) : []; };

  // Onde a pessoa está no conjunto: "Pátio · Recebimento · Rota 1" ou só "Coqueria Pátio" (área sem rota).
  const txtAtiv = y => (ehAreaGeral(y.x.area) ? AREA_S[y.x.area] : `${SETS[y.set].curto} · ${AREA_S[y.x.area] || y.x.area} · ${y.x.rota}`);
  // ativ = { set, x } onde x é o item em colaboradores/{ÁREA} do conjunto
  // outros = a mesma pessoa repetida em outra lista (ex.: Coqueria Geral no Pátio e uma rota na Bateria). Ninguém deveria
  // estar em dois lugares; a repetição aparece na ficha e some quando a ficha é salva (aplicar).
  // Na repetição vale a matrícula quando as duas têm (homônimo com outra matrícula não é a mesma pessoa).
  const mesma = (x, c) => (x.mat && c.mat ? String(x.mat) === String(c.mat) : casa(x, c));
  function vinculo(c) {
    const a = ativ().find(y => casa(y.x, c)) || null;
    const outros = a ? ativ().filter(y => y !== a && y.x.id !== a.x.id && mesma(y.x, c)) : [];
    return { ativ: a, outros, patio: a ? a.x : null, op: ops().find(x => casa(x, c)) || null };
  }

  // Onde a pessoa está hoje, lido dos próprios módulos.
  function lotacao(c) {
    const v = vinculo(c);
    const area = v.ativ ? v.ativ.x.area : v.op ? AREA_OP : (c.area && c.area !== AREA_GERAL ? c.area : AREA_GERAL);
    const partes = [];
    if (v.ativ) partes.push(txtAtiv(v.ativ));
    for (const y of v.outros) partes.push(txtAtiv(y));
    if (v.op) partes.push('Equipamentos');
    return { ...v, area, txt: partes.join(' + ') || areaNome(area) };
  }
  // Lotação de muitas pessoas de uma vez (índices por matrícula e nome; usado nas listas do Efetivo).
  function lotacoes(lista) {
    const A = ativ(), O = ops(); const am = new Map(), an = new Map(), om = new Map(), on = new Map();
    for (const y of A) { if (y.x.mat) am.set(String(y.x.mat), y); an.set(norm(y.x.nome), y); }
    for (const o of O) { if (o.mat) om.set(String(o.mat), o); on.set(norm(o.nome), o); }
    const out = new Map();
    for (const c of lista) {
      const nn = norm(c.nome); const a = am.get(String(c.mat)) || an.get(nn) || null; const op = om.get(String(c.mat)) || on.get(nn) || null;
      const area = a ? a.x.area : op ? AREA_OP : (c.area && c.area !== AREA_GERAL ? c.area : AREA_GERAL);
      const partes = []; if (a) partes.push(txtAtiv(a)); if (op) partes.push('Equipamentos');
      out.set(String(c.mat), { ativ: a, patio: a ? a.x : null, op, area, txt: partes.join(' + ') || areaNome(area) });
    }
    return out;
  }
  function areaNome(a) {
    if (a === AREA_OP) return 'Equipamentos';
    if (!a || a === AREA_GERAL) return 'Sem área de atuação';
    if (ehAreaGeral(a)) return AREA_S[a];
    const k = setDaArea(a); return k ? `${SETS[k].curto} · ${AREA_S[a] || a}` : a;
  }
  const geraisComDados = () => AREAS_GERAIS.filter(a => temSetDados(setDaArea(a)));
  const areasAtuacao = () => [...geraisComDados(), ...SET_KEYS.filter(temSetDados).flatMap(k => SETS[k].areas), ...(temOp() ? [AREA_OP] : []), AREA_GERAL];
  // Grupos para o <select> de área de atuação
  const gruposArea = () => [...(geraisComDados().length ? [['Sem rota de atividades', geraisComDados()]] : []), ...SET_KEYS.filter(temSetDados).map(k => [SETS[k].nome, SETS[k].areas]), ...(temOp() ? [['Equipamentos', [AREA_OP]]] : []), ['Outros', [AREA_GERAL]]];

  function funcoes() {
    const s = new Set();
    ativ().forEach(y => y.x.funcao && s.add(y.x.funcao));
    ((temOp() && DB.cache.e.config.funcoes) || []).forEach(f => s.add(f));
    efetivo().forEach(x => x.funcao && s.add(x.funcao));
    ((DB.cache.funcoes && DB.cache.funcoes.lista) || []).forEach(f => s.add(f)); // lista oficial (Administração › Funções)
    return [...s].sort((a, b) => a.localeCompare(b));
  }

  // Número novo: depois do maior já usado no conjunto, mesmo que essa pessoa tenha saído (DB.maiorIdUsado guarda o maior
  // de sempre). Assim um número liberado nunca vai para outra pessoa, que herdaria faltas, coberturas e horas extras dela.
  function proximoId(k) {
    let m = DB.maiorIdUsado ? DB.maiorIdUsado(k) : 0;
    for (const a of areasDoSet(k)) for (const x of st(k).colabs[a] || []) { const n = parseInt(String(x.id).replace(/\D/g, ''), 10); if (n > m) m = n; }
    st(k).maiorId = Math.max(st(k).maiorId || 0, m + 1); // reserva o número já na memória (vários cadastros seguidos)
    return SETS[k].idp + String(m + 1).padStart(3, '0');
  }

  // Aplica a mudança nos dados locais e marca o que precisa ser gravado (sem gravar).
  // antes: colaborador como estava (para achar os vínculos); c: como ficou.
  // o: { area, rota, regime, op: bool, escala, turma, desde }
  // Troca de regime/escala/turma vale a partir de o.desde (padrão: hoje): o que valia antes fica em escHist (escala.js).
  function aplicar(antes, c, o, sujo) {
    const v = vinculo(antes || c); const desde = o.desde || today();
    const kNovo = setDaArea(o.area);
    if (v.ativ || kNovo) {
      const mesmoSet = v.ativ && v.ativ.set === kNovo;
      const base = mesmoSet ? v.ativ.x : { id: kNovo ? proximoId(kNovo) : null, regime: (v.ativ && v.ativ.x.regime) || 'ADMINISTRATIVO', funcao: v.ativ && v.ativ.x.funcao };
      const novo = kNovo && temSetDados(kNovo) ? { ...base, mat: c.mat, nome: c.nome, funcao: c.funcao || base.funcao || '', area: o.area, rota: o.rota || (mesmoSet && v.ativ.x.area === o.area ? v.ativ.x.rota : rotasDe(o.area)[0]) || o.area, regime: o.regime || base.regime || 'ADMINISTRATIVO' } : null;
      if (novo && v.ativ) { // turma que vale: a das Atividades ou, sem ela, a da ficha
        const efT = (x, f) => letra(x && x.turma) || letra(f && f.turma);
        const h = anotarTroca({ ...v.ativ.x, turma: efT(v.ativ.x, antes || c) }, { ...novo, turma: efT(novo, c) }, ['regime', 'turma'], desde);
        if (h.length) novo.escHist = h; else delete novo.escHist;
      }
      // tira o cadastro atual e as repetições (a pessoa fica só na área escolhida)
      for (const y of v.ativ ? [v.ativ, ...v.outros] : []) {
        const k = y.set, a = y.x.area;
        st(k).colabs[a] = (st(k).colabs[a] || []).filter(x => x.id !== y.x.id); sujo.add(k + '|' + a);
      }
      if (novo) {
        const l = (st(kNovo).colabs[o.area] || []).concat([novo]).sort((x, y) => x.nome.localeCompare(y.nome));
        st(kNovo).colabs[o.area] = l; sujo.add(kNovo + '|' + o.area);
      }
    }
    if (temOp()) {
      const quer = o.op || o.area === AREA_OP;
      const lista = ops().slice();
      if (quer) {
        const novo = { ...(v.op || { nome: c.nome, fixo: true, situacao: 'TRABALHANDO', de: null, ate: null }), mat: c.mat, funcao: c.funcao || (v.op && v.op.funcao) || '', escala: o.escala || (v.op && v.op.escala) || 'ADM', turma: (o.escala || (v.op && v.op.escala)) === '4x4' ? (o.turma || (v.op && v.op.turma) || '') : '' };
        if (v.op) { const h = anotarTroca(v.op, novo, ['escala', 'turma'], desde); if (h.length) novo.escHist = h; else delete novo.escHist; }
        const i = lista.findIndex(x => x === v.op); if (i >= 0) lista[i] = novo; else lista.push(novo);
        DB.cache.e.cad = { ...DB.cache.e.cad, operadores: lista.sort((x, y) => x.nome.localeCompare(y.nome)) }; sujo.add('op');
      } else if (v.op) { DB.cache.e.cad = { ...DB.cache.e.cad, operadores: lista.filter(x => x !== v.op) }; sujo.add('op'); }
    }
  }
  // Grava uma vez cada documento alterado. Não espera o servidor: sem sinal, fica na fila.
  function gravar(sujo) {
    const t = [];
    for (const s of sujo) {
      if (s === 'op') { t.push(DB.eSalvarCad({ operadores: DB.cache.e.cad.operadores })); continue; }
      const [k, a] = s.split('|'); t.push(DB.salvarColabsArea(a, st(k).colabs[a] || [], k));
    }
    return Promise.all(t);
  }
  function sincronizar(antes, c, o) { const sujo = new Set(); aplicar(antes, c, o, sujo); return gravar(sujo); }
  // Vários de uma vez (importação): [{ antes, c, o }]
  function sincronizarVarios(lista) { const sujo = new Set(); for (const x of lista) aplicar(x.antes, x.c, x.o, sujo); return gravar(sujo); }

  // Situação atual da pessoa nos módulos, no formato que sincronizar() recebe.
  function opcoesAtuais(c) {
    const L = lotacao(c);
    return { area: L.area, rota: L.ativ ? L.ativ.x.rota : '', regime: L.ativ ? L.ativ.x.regime : 'ADMINISTRATIVO', op: !!L.op, escala: L.op ? L.op.escala : 'ADM', turma: L.op ? L.op.turma : '' };
  }

  // Mudança de função feita fora do Efetivo (ex.: tela de operador): leva para os outros módulos.
  function syncFuncao(pessoa, funcao) {
    const t = [];
    const g = efetivo(); const i = g.findIndex(x => casa(x, pessoa));
    if (i >= 0 && g[i].funcao !== funcao) { const n = g.slice(); n[i] = { ...g[i], funcao }; t.push(DB.gSalvarColabs(n, { ori: 'Equipamentos (operador)' })); }
    const ref = i >= 0 ? g[i] : pessoa;
    for (const k of SET_KEYS) for (const a of areasDoSet(k)) {
      const l = st(k).colabs[a] || []; const j = l.findIndex(x => casa(x, ref) || casa(x, pessoa));
      if (j >= 0 && l[j].funcao !== funcao) { const n = l.slice(); n[j] = { ...l[j], funcao }; st(k).colabs[a] = n; t.push(DB.salvarColabsArea(a, n, k)); }
    }
    return Promise.all(t);
  }

  // Pessoas que estão nos módulos de atividades ou na Operação e ainda não têm ficha no Efetivo.
  function semFicha() {
    const g = efetivo(); const out = [];
    for (const y of ativ()) if (!g.some(c => casa(y.x, c))) out.push({ nome: y.x.nome, funcao: y.x.funcao, area: y.x.area, rota: y.x.rota, regime: y.x.regime, onde: txtAtiv(y) });
    for (const o of ops()) if (!g.some(c => casa(o, c)) && !out.some(p => norm(p.nome) === norm(o.nome))) out.push({ nome: o.nome, funcao: o.funcao, area: AREA_OP, op: true, escala: o.escala, turma: o.turma, onde: 'Equipamentos' });
    return out.sort((a, b) => a.nome.localeCompare(b.nome));
  }

  // Pessoas da Escala do dia (Atividades) de todos os conjuntos carregados: [{ nome, mat, … }]
  const naEscala = () => ativ().map(y => y.x);
  return { vinculo, naEscala, lotacao, lotacoes, areaNome, areasAtuacao, gruposArea, funcoes, rotasDe, sincronizar, sincronizarVarios, opcoesAtuais, syncFuncao, semFicha, temOp, casa, temSetDados };
}
