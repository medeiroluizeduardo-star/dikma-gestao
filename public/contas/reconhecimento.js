// Gestão › Reconhecimento (contas sem tela): pontos de cada colaborador no mês da folha (competência 16 a 15), para o
// supervisor e o coordenador acompanharem de perto e a empresa premiar os 3 primeiros.
// Quase tudo vem do que o sistema já registra; só o "destaque" é lançado à mão:
//   Escala do dia ......... mês sem falta, presença plena e falta sem justificativa (atestado NÃO tira ponto)
//   Apontar ............... execução da rota no mês (vale para a equipe da rota) e melhorias ("quem fez")
//   Segurança ............. interação, anomalia ou inspeção registrada e Cartão Amarelo validado (matrícula ou nome)
//   Fichas de acompanhamento  tipo "Reconhecimento" soma; advertências e suspensão tiram
//   Destaques ............. boa prática, elogio etc. (reconh/{id}): o supervisor lança, o líder indica e o supervisor confirma
// Banco: reconh/{id} = { comp, conj, area, cid, mat, nome, tipo, desc, pts, st: indicado|ok|recusado, mot,
//   criadoPor, criadoNome, criadoEm, confPor, confNome, confEm, atualizadoEm, atualizadoPor } (firestore.rules › reconh).
import { diasDaCompetencia, competenciaDe } from './planilhas-adm.js';
import { PONTOS_EVV } from './cartao-seg.js';

export { diasDaCompetencia, competenciaDe };

// Pontos de cada critério (fixos nesta 1ª parte; a tela mostra a tabela em "Como pontua").
export const PONTOS = Object.freeze({
  semFalta: 20,        // nenhuma falta (justificada ou não) nem suspensão na competência
  plena: 10,           // e também sem atestado, afastamento, abono, atraso ou saída antecipada
  falta: -10,          // cada falta SEM justificativa
  exec90: 15,          // execução da rota ≥ 90%
  exec70: 5,           // execução da rota de 70 a 89%
  melhoria: 10, melhoriaMax: 3,
  seg: 5, segMax: Infinity,   // por registro da Segurança ou Cartão Amarelo validado, sem limite no mês (Eduardo, 11/12)
  fichaRec: 10, fichaRecMax: 2,
  advVerbal: -10, advEscrita: -20, suspensao: -30,
  destaque: 10
});
// Dias trabalhados mínimos para ganhar os bônus de assiduidade e de execução (quem passou o mês de férias ou
// afastado não ganha por estar fora).
export const MIN_DIAS = 5;
export const TIPOS_DESTAQUE = ['Boa prática', 'Elogio do cliente', 'Elogio da liderança', 'Atitude segura', 'Ajudou a equipe', 'Ideia de melhoria', 'Outro'];
export const DESC_MIN = 5, DESC_MAX = 300;

// A tabela "Como pontua".
export const COMO_PONTUA = [
  ['Mês sem falta', `+${PONTOS.semFalta}`, 'Nenhuma falta nem suspensão na Escala do dia (precisa ter trabalhado pelo menos ' + MIN_DIAS + ' dias)'],
  ['Presença plena', `+${PONTOS.plena}`, 'Além de sem falta: sem atestado, afastamento, abono, atraso ou saída antecipada'],
  ['Falta sem justificativa', `${PONTOS.falta} cada`, 'Atestado não tira ponto'],
  ['Execução da rota', `+${PONTOS.exec90} ou +${PONTOS.exec70}`, '90% ou mais das atividades feitas: +' + PONTOS.exec90 + '; de 70% a 89%: +' + PONTOS.exec70 + ' (vale para a equipe da rota)'],
  ['Melhoria', `+${PONTOS.melhoria} cada`, `Apontar › Melhorias, com a pessoa em "Quem fez" (até ${PONTOS.melhoriaMax} no mês)`],
  ['Segurança', `+${PONTOS.seg} cada`, `Interação, anomalia ou inspeção registrada, ou Cartão Amarelo validado (${Number.isFinite(PONTOS.segMax) ? `até ${PONTOS.segMax} no mês` : 'todos contam'})`],
  ['Eu vi você fazendo certo', `+${PONTOS_EVV.recebe} / +${PONTOS_EVV.deu}`, `Pelo Cartão de Segurança, confirmado pela Segurança: +${PONTOS_EVV.recebe} para quem foi visto (até ${PONTOS_EVV.recebeMax} no mês) e +${PONTOS_EVV.deu} para quem viu (até ${PONTOS_EVV.deuMax}); a mesma dupla conta uma vez por mês`],
  ['Reconhecimento na ficha', `+${PONTOS.fichaRec} cada`, `Ocorrência do tipo "Reconhecimento" nas Fichas de acompanhamento (até ${PONTOS.fichaRecMax})`],
  ['Advertência / suspensão', `${PONTOS.advVerbal} / ${PONTOS.advEscrita} / ${PONTOS.suspensao}`, 'Advertência verbal, escrita e suspensão nas Fichas de acompanhamento'],
  ['Destaque', `+${PONTOS.destaque} cada`, 'Boa prática, elogio, atitude segura… lançado pelo supervisor ou indicado pelo líder e confirmado']
];

const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
const pad = n => String(n).padStart(2, '0');
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const ddmm = d => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

// Competência anterior / seguinte ('AAAA-MM').
export function compMais(comp, n) { const [a, m] = comp.split('-').map(Number); const t = a * 12 + (m - 1) + n; return `${Math.floor(t / 12)}-${pad((t % 12) + 1)}`; }
// Início e fim (16 do mês anterior a 15).
export function limitesComp(comp) { const d = diasDaCompetencia(comp); return { ini: d[0], fim: d[d.length - 1] }; }
// Os 2 meses do calendário que a competência toca (para ler a Escala do dia e as semanas).
export const mesesDaComp = comp => [compMais(comp, -1), comp];
export function nomeComp(comp) {
  const { ini, fim } = limitesComp(comp);
  return `Folha de ${MESES[+comp.slice(5, 7) - 1]}/${comp.slice(0, 4)} (${ddmm(ini)} a ${ddmm(fim)})`;
}

// Assiduidade pela Escala do dia. dias = [{ dt, v (código do dia: P, F, FE, FT, AT…), jus (justificativa do dia ou null) }].
const TRABALHOU = new Set(['P', 'HE', 'ATR', 'SA']);
const QUEBRA_PLENA = new Set(['AT', 'AF', 'AB', 'ATR', 'SA']);
const semJus = j => !j || !j.mot || j.mot === 'Sem justificativa';
export function assiduidade(dias) {
  const r = { trab: 0, ftSem: [], ftJus: [], sp: [], outras: [] };
  for (const d of dias || []) {
    if (TRABALHOU.has(d.v)) r.trab++;
    if (d.v === 'FT') (semJus(d.jus) ? r.ftSem : r.ftJus).push(d.dt);
    else if (d.v === 'SP') r.sp.push(d.dt);
    if (QUEBRA_PLENA.has(d.v)) r.outras.push({ dt: d.dt, v: d.v });
  }
  return r;
}

// Execução de cada rota no período: células programadas (sem extras e sem as dispensadas/feriados, que são '_') e
// feitas ('R'). linhas = [{ area, rota, dt, c }] já filtradas pelo período e até hoje. Devolve Map 'ÁREA|ROTA' → { prog, feitas, pct }.
export function execPorRota(linhas) {
  const m = new Map();
  for (const x of linhas || []) {
    if (!x || x.c === '_' || x.c === 'E' || !x.rota) continue;
    const k = x.area + '|' + x.rota; const o = m.get(k) || { prog: 0, feitas: 0, pct: null };
    o.prog++; if (x.c === 'R') o.feitas++; m.set(k, o);
  }
  for (const o of m.values()) o.pct = o.prog ? Math.round((o.feitas / o.prog) * 100) : null;
  return m;
}

// Tipo de ocorrência da ficha → pontos (null = não conta).
export function pontosOcorrencia(tipo) {
  const t = norm(tipo);
  if (t === 'RECONHECIMENTO' || t.startsWith('RECONHECIMENTO')) return PONTOS.fichaRec;
  if (t.includes('SUSPENS')) return PONTOS.suspensao;
  if (t.includes('ADVERTENCIA') && t.includes('ESCRITA')) return PONTOS.advEscrita;
  if (t.includes('ADVERTENCIA')) return PONTOS.advVerbal;
  return null;
}

// Pontos de uma pessoa. Fontes que a pessoa que vê não tem (sem acesso) chegam como null e não contam.
// Itens em ordem de data e, quando passa do limite do mês, a conta escrita antes da lista:
// "5 melhorias, valem no máximo 3 no mês: 3 × 5 = +15. " (sem limite atingido, só a lista).
const porData = l => [...l].sort((a, b) => String(a.dt).localeCompare(String(b.dt)));
const comTeto = (tot, n, p, um, varios) => (tot > n ? `${tot} ${tot > 1 ? varios : um}, valem no máximo ${n} no mês: ${n} × ${p} = +${n * p}. ` : '');
// o = { dias, exec ({ prog, feitas, pct } | null), melhorias ([{ dt, t }] | null), seg ([{ dt, tipo }] | null),
//       ocorr ([{ data, tipo }] | null), destaques ([{ tipo, desc, pts, st, criadoNome }]),
//       evv ({ rec: [{ dt, cat, de }], deu: [{ dt, para }] } | null: "Eu vi você fazendo certo" confirmados e válidos) }
// Devolve { total, itens: [{ k, t, p, det }], ass }.
export function pontosPessoa(o) {
  const P = PONTOS; const itens = []; const add = (k, t, p, det = '') => { if (p) itens.push({ k, t, p, det }); };
  const ass = assiduidade(o.dias);
  const elegivel = ass.trab >= MIN_DIAS;
  if (elegivel && !ass.ftSem.length && !ass.ftJus.length && !ass.sp.length) {
    add('semFalta', 'Mês sem falta', P.semFalta, `${ass.trab} dias trabalhados`);
    if (!ass.outras.length) add('plena', 'Presença plena', P.plena, 'sem atestado, atraso ou saída antecipada');
  }
  if (ass.ftSem.length) add('falta', `Falta sem justificativa (${ass.ftSem.length})`, P.falta * ass.ftSem.length, ass.ftSem.map(ddmm).join(', '));
  if (o.exec && o.exec.pct != null && ass.trab >= MIN_DIAS) {
    const p = o.exec.pct >= 90 ? P.exec90 : o.exec.pct >= 70 ? P.exec70 : 0;
    add('exec', `Execução da rota: ${o.exec.pct}%`, p, `${o.exec.feitas} de ${o.exec.prog} atividades feitas`);
  }
  if (o.melhorias && o.melhorias.length) {
    const n = Math.min(o.melhorias.length, P.melhoriaMax);
    add('melhoria', `Melhorias (${o.melhorias.length})`, P.melhoria * n, comTeto(o.melhorias.length, n, P.melhoria, 'melhoria', 'melhorias') + porData(o.melhorias).map(x => `${ddmm(x.dt)} ${x.t}`).join(' · '));
  }
  if (o.seg && o.seg.length) {
    const n = Math.min(o.seg.length, P.segMax);
    add('seg', `Segurança (${o.seg.length})`, P.seg * n, comTeto(o.seg.length, n, P.seg, 'registro', 'registros') + porData(o.seg).map(x => `${ddmm(x.dt)} ${x.tipo}`).join(' · '));
  }
  if (o.evv) {
    const P2 = PONTOS_EVV; const rec = porData(o.evv.rec || []), deu = porData(o.evv.deu || []);
    const nr = Math.min(rec.length, P2.recebeMax), nd = Math.min(deu.length, P2.deuMax);
    if (nr) add('evv', `Eu vi você: reconhecido (${rec.length})`, P2.recebe * nr, comTeto(rec.length, nr, P2.recebe, 'vez', 'vezes') + rec.map(x => `${ddmm(x.dt)} ${x.cat}${x.de ? ' (por ' + x.de + ')' : ''}`).join(' · '));
    if (nd) add('evvDeu', `Eu vi você: reconheceu colegas (${deu.length})`, P2.deu * nd, comTeto(deu.length, nd, P2.deu, 'vez', 'vezes') + deu.map(x => `${ddmm(x.dt)} ${x.para || ''}`).join(' · '));
  }
  if (o.ocorr && o.ocorr.length) {
    let rec = 0;
    for (const x of [...o.ocorr].sort((a, b) => String(a.data).localeCompare(String(b.data)))) {
      const p = pontosOcorrencia(x.tipo); if (p == null) continue;
      if (p > 0) { if (rec >= P.fichaRecMax) continue; rec++; }
      add(p > 0 ? 'fichaRec' : 'ficha', `Ficha: ${x.tipo}`, p, `${x.data ? ddmm(x.data) : ''}${x.desc ? ' · ' + x.desc : ''}`);
    }
  }
  for (const d of o.destaques || []) if (d.st === 'ok') add('destaque', `Destaque: ${d.tipo}`, Number(d.pts) || P.destaque, `${d.desc || ''}${d.criadoNome ? ' · por ' + d.criadoNome : ''}`);
  return { total: itens.reduce((s, x) => s + x.p, 0), itens, ass };
}

// Ranking: maior total primeiro. Desempate (nesta ordem): menos faltas (com ou sem justificativa e suspensões), mais
// destaques confirmados, mais melhorias. Só fica com a mesma posição quem empata em tudo isso; o nome só ordena a lista.
// lista = [{ nome, total, ass?, itens? }] → com pos (1, 2, 3…) e empate repete.
const nFaltas = x => (x.ass ? x.ass.ftSem.length + x.ass.ftJus.length + x.ass.sp.length : 0);
const nItens = (x, k) => (x.itens || []).filter(i => i.k === k).length;
const nMelh = x => { const i = (x.itens || []).find(y => y.k === 'melhoria'); return i ? Math.round(i.p / PONTOS.melhoria) : 0; };
// Folha fechada: o desempate vem gravado (dmp = [faltas, destaques, melhorias]).
const chaveDesempate = x => (x.dmp ? [-x.total, x.dmp[0], -x.dmp[1], -x.dmp[2]] : [-x.total, nFaltas(x), -nItens(x, 'destaque'), -nMelh(x)]);
export function ranking(lista) {
  const cmp = (a, b) => { const ka = chaveDesempate(a), kb = chaveDesempate(b); for (let i = 0; i < ka.length; i++) if (ka[i] !== kb[i]) return ka[i] - kb[i]; return 0; };
  const l = [...(lista || [])].sort((a, b) => cmp(a, b) || String(a.nome).localeCompare(String(b.nome), 'pt-BR'));
  let pos = 0, ant = null;
  l.forEach((x, i) => { if (!ant || cmp(ant, x) !== 0) pos = i + 1; ant = x; x.pos = pos; });
  return l;
}
export const DESEMPATE = 'Empate: fica na frente quem teve menos faltas, depois mais destaques, depois mais melhorias.';

// Selos para todos (não só o pódio).
export const SELOS = [['ouro', 'Ouro', 60], ['prata', 'Prata', 40], ['bronze', 'Bronze', 20]];
export function selo(total) { const s = SELOS.find(([, , min]) => total >= min); return s ? { k: s[0], t: s[1] } : null; }

// Os 4 números do topo.
export function resumoTopo(lista, dest) {
  const n = (lista || []).length; const soma = (lista || []).reduce((a, x) => a + x.total, 0);
  const d = dest || [];
  return { participantes: n, media: n ? Math.round(soma / n) : 0, comSelo: (lista || []).filter(x => selo(x.total)).length,
    destaques: d.filter(x => x.st === 'ok').length, aConfirmar: d.filter(x => x.st === 'indicado').length };
}

// Pódio: os 3 primeiros com ponto (com empate total, pode vir mais de um na mesma posição; no máximo 5).
export const podioDe = rk => rk.filter(x => x.pos <= 3 && x.total > 0).slice(0, 5);
const iniciaisDe = n => String(n || '').trim().split(/\s+/).filter(p => p.length > 2 || /^[A-ZÀ-Ú]/.test(p)).map(p => p[0]).filter(Boolean);
export const iniciais = n => { const l = iniciaisDe(n); return ((l[0] || '') + (l.length > 1 ? l[l.length - 1] : '')).toUpperCase(); };

// Relatório em Excel (ui/excel-relatorio.js): painel com números e gráfico, ranking, extrato e destaques.
// o = { comp, conjNome, area ('' = todas), rk (ranking já filtrado), dest, agora }
const GRUPO = { semFalta: 'ass', plena: 'ass', falta: 'ass', exec: 'prod', melhoria: 'prod', seg: 'prod', destaque: 'dest', fichaRec: 'dest', ficha: 'dest' };
const somaGrupo = (x, g) => (x.itens || []).filter(i => GRUPO[i.k] === g).reduce((s, i) => s + i.p, 0);
export function relatorioExcel({ comp, conjNome = '', area = '', rk = [], dest = [], agora = new Date(), nomeArea = a => a }) {
  const r = resumoTopo(rk, dest); const top = podioDe(rk);
  const quando = agora.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
  return {
    titulo: 'Programa de Reconhecimento',
    meta: ['ArcelorMittal · Coqueria' + (conjNome ? ' · ' + conjNome : ''), nomeComp(comp), area ? 'Área: ' + nomeArea(area) : 'Todas as áreas', `Gerado em ${quando}`],
    arquivo: [conjNome, comp, area ? nomeArea(area) : ''].filter(Boolean),
    kpis: [
      { rot: 'Participantes', v: r.participantes, fmt: 'int', det: 'Colaboradores no ranking' },
      { rot: 'Média de pontos', v: r.media, fmt: 'int', det: 'Pontos por pessoa na folha' },
      { rot: 'Com selo', v: r.comSelo, fmt: 'int', det: 'Ouro (60+), Prata (40+) ou Bronze (20+)' },
      { rot: 'Destaques confirmados', v: r.destaques, fmt: 'int', det: r.aConfirmar ? `${r.aConfirmar} aguardando o supervisor` : 'Nenhum aguardando' },
      ...top.slice(0, 3).map(x => ({ rot: `${x.pos}º lugar`, v: x.nome, fmt: 'txt', det: `${x.total} pontos · ${nomeArea(x.area)}${x.rota ? ' · ' + x.rota : ''}` }))
    ],
    tabelas: [
      { id: 'top', titulo: 'Os 10 primeiros', aba: 'Top 10', cols: [{ t: 'Colaborador' }, { t: 'Pontos', fmt: 'int' }], linhas: rk.slice(0, 10).map(x => [x.nome, x.total]) },
      { id: 'rk', titulo: 'Ranking', aba: 'Ranking', lista: true, filtro: true,
        cols: [{ t: 'Posição', fmt: 'int' }, { t: 'Colaborador' }, { t: 'Matrícula' }, { t: 'Cargo' }, { t: 'Área' }, { t: 'Rota' }, { t: 'Selo' }, { t: 'Assiduidade', fmt: 'int' }, { t: 'Produtividade e melhorias', fmt: 'int' }, { t: 'Destaques e ficha', fmt: 'int' }, { t: 'Total', fmt: 'int' }],
        linhas: rk.map(x => [x.pos, x.nome, x.mat || '', x.func || '', nomeArea(x.area), x.rota || '', (selo(x.total) || { t: '' }).t, somaGrupo(x, 'ass'), somaGrupo(x, 'prod'), somaGrupo(x, 'dest'), x.total]) },
      { id: 'ex', titulo: 'Extrato', aba: 'Extrato', lista: true, filtro: true,
        cols: [{ t: 'Colaborador' }, { t: 'Área' }, { t: 'Critério' }, { t: 'Detalhe' }, { t: 'Pontos', fmt: 'int' }],
        linhas: rk.flatMap(x => (x.itens || []).map(i => [x.nome, nomeArea(x.area), i.t, i.det || '', i.p])) },
      { id: 'ar', titulo: 'Resumo por área', aba: 'Por área', lista: true,
        cols: [{ t: 'Área' }, { t: 'Pessoas', fmt: 'int' }, { t: 'Média de pontos', fmt: 'int' }, { t: 'Com selo', fmt: 'int' }, { t: 'Sem falta', fmt: 'int' }, { t: '1º da área' }, { t: 'Pontos do 1º', fmt: 'int' }],
        linhas: porArea(rk).map(a => [nomeArea(a.area), a.n, a.media, a.comSelo, a.semFalta, a.top ? a.top.nome : '', a.top ? a.top.total : 0]) },
      { id: 'cg', titulo: 'Classificação por cargo', aba: 'Por cargo', lista: true,
        cols: [{ t: 'Cargo' }, { t: 'Pessoas', fmt: 'int' }, { t: 'Média de pontos', fmt: 'int' }, { t: 'Com selo', fmt: 'int' }, { t: 'Sem falta', fmt: 'int' }, { t: '1º do cargo' }, { t: 'Pontos do 1º', fmt: 'int' }],
        linhas: porCargo(rk).map(a => [a.cargo, a.n, a.media, a.comSelo, a.semFalta, a.top ? a.top.nome : '', a.top ? a.top.total : 0]) },
      { id: 'at', titulo: 'Precisa de conversa', aba: 'Atenção', lista: true, filtro: true,
        cols: [{ t: 'Colaborador' }, { t: 'Área' }, { t: 'Rota' }, { t: 'Motivo' }, { t: 'Pontos', fmt: 'int' }],
        linhas: atencao(rk).map(({ x, mot }) => [x.nome, nomeArea(x.area), x.rota || '', mot, x.total]) },
      { id: 'dt', titulo: 'Destaques', aba: 'Destaques', lista: true, filtro: true,
        cols: [{ t: 'Colaborador' }, { t: 'Área' }, { t: 'Tipo' }, { t: 'O que fez' }, { t: 'Situação' }, { t: 'Lançado por' }, { t: 'Pontos', fmt: 'int' }],
        linhas: dest.map(d => [d.nome || '', nomeArea(d.area), d.tipo, d.desc, d.st === 'ok' ? 'Confirmado' : d.st === 'recusado' ? 'Recusado' : 'Aguardando', d.criadoNome || '', d.st === 'ok' ? Number(d.pts) || 0 : 0]) }
    ],
    graficos: rk.length ? [{ tipo: 'barra', titulo: 'Os 10 primeiros', tabela: 'top', series: [1], largo: true }] : []
  };
}

// Confere o destaque digitado. Devolve { v (para gravar), erro }.
/** @param {{ cid?: string | number, tipo?: string, desc?: string }} [x] */
export function conferirDestaque({ cid, tipo, desc } = {}) {
  const d = String(desc || '').replace(/\s+/g, ' ').trim();
  if (!cid) return { erro: 'Escolha o colaborador.' };
  if (!TIPOS_DESTAQUE.includes(tipo)) return { erro: 'Escolha o tipo do destaque.' };
  if (d.length < DESC_MIN) return { erro: `Conte o que a pessoa fez (pelo menos ${DESC_MIN} letras).` };
  if (d.length > DESC_MAX) return { erro: `Texto muito grande (até ${DESC_MAX} letras).` };
  return { v: { cid: String(cid), tipo, desc: d, pts: PONTOS.destaque }, erro: '' };
}

// Quem faz o quê (perfil da pessoa na Gestão; admin = administrador do sistema).
export const veReconhecimento = p => ['admin', 'gestor', 'coordenador', 'supervisor', 'lider'].includes(p);
export const confirmaDestaque = p => ['admin', 'gestor', 'coordenador', 'supervisor'].includes(p);
export const apagaQualquer = p => ['admin', 'gestor', 'coordenador'].includes(p);

/* ---------- Fechamento do mês (reconhf/{conjunto}_{competência}) ---------- */
// O coordenador (ou gestor/administrador) fecha a folha depois do dia 15: o ranking fica congelado (não muda mais se
// alguém mexer na Escala depois), os destaques travam e saem os certificados e o mural.
// Documento: { comp, conj, rk: [linha congelada], areas: { ÁREA: cid do 1º da área }, n, fechPor, fechNome, fechEm }.
export const idFech = (k, comp) => `${k}_${comp}`;
export const FECH_MAX = 600;
// A folha só fecha depois que terminou (dia 16 em diante).
export const podeFecharComp = (comp, hoje) => limitesComp(comp).fim < hoje;
export const fechaFolha = p => ['admin', 'gestor', 'coordenador'].includes(p);
// Linha congelada de cada pessoa (só o necessário para o ranking, o extrato resumido, o histórico e os certificados).
export function congelar(rk) {
  const l = (rk || []).slice(0, FECH_MAX).map(x => ({
    cid: String(x.c ? x.c.id : x.cid), nome: x.nome || '', mat: x.mat || '', area: x.area || '', rota: x.rota || '', func: x.func || '', pos: x.pos, total: x.total,
    g: [somaGrupo(x, 'ass'), somaGrupo(x, 'prod'), somaGrupo(x, 'dest')],
    dmp: x.dmp || [nFaltas(x), nItens(x, 'destaque'), nMelh(x)]
  }));
  const areas = {};
  for (const a of [...new Set(l.map(x => x.area))]) { const top = ranking(l.filter(x => x.area === a).map(x => ({ ...x }))).find(x => x.total > 0); if (top) areas[a] = top.cid; }
  return { rk: l, areas, n: l.length };
}
// Linha congelada → o mesmo formato da folha aberta (a tela e o Excel usam igual).
export const GRUPOS_FECH = [['semFalta', 'Assiduidade'], ['exec', 'Produtividade e melhorias'], ['destaque', 'Destaques e ficha']];
export function descongelar(x) {
  return { ...x, c: { id: x.cid }, itens: GRUPOS_FECH.map(([k, t], i) => ({ k, t, p: (x.g || [])[i] || 0, det: 'folha fechada' })).filter(i => i.p), ass: { trab: MIN_DIAS, ftSem: [], ftJus: [], sp: [], outras: [] } };
}
// Quem recebe certificado: os 3 primeiros do conjunto e o 1º de cada área (sem repetir).
export function premiados(f) {
  if (!f) return [];
  const rk = ranking((f.rk || []).map(x => ({ ...x })));
  const out = []; const ja = new Set();
  for (const x of rk.filter(y => y.pos <= 3 && y.total > 0)) { out.push({ ...x, motivo: `${x.pos}º lugar` }); ja.add(x.cid); }
  for (const [a, cid] of Object.entries(f.areas || {}).sort()) {
    const x = rk.find(y => y.cid === cid); if (!x) continue;
    if (ja.has(cid)) { const o = out.find(y => y.cid === cid); o.motivo += ' · Destaque da área'; continue; }
    out.push({ ...x, motivo: 'Destaque da área' }); ja.add(cid);
  }
  return out;
}
// Histórico da pessoa nas folhas fechadas (mais nova primeiro, até n).
export function historicoPessoa(fechados, cid, n = 6) {
  return (fechados || []).filter(Boolean).sort((a, b) => String(b.comp).localeCompare(String(a.comp))).map(f => {
    const x = (f.rk || []).find(y => y.cid === String(cid));
    return x ? { comp: f.comp, pos: x.pos, total: x.total, de: (f.rk || []).length } : null;
  }).filter(Boolean).slice(0, n);
}
// Destaque do ano: soma dos pontos nas folhas fechadas do ano (competências AAAA-01 a AAAA-12).
export function destaqueDoAno(fechados, ano) {
  const fs = (fechados || []).filter(f => f && String(f.comp).startsWith(ano + '-'));
  const m = new Map();
  for (const f of fs) for (const x of f.rk || []) {
    const o = m.get(x.cid) || { cid: x.cid, nome: x.nome, area: x.area, rota: x.rota, total: 0, meses: 0, primeiros: 0, dmp: [0, 0, 0] };
    o.total += x.total; o.meses++; if (x.pos === 1) o.primeiros++; o.nome = x.nome; o.area = x.area; o.rota = x.rota;
    if (x.dmp) o.dmp = o.dmp.map((v, i) => v + (x.dmp[i] || 0));
    m.set(x.cid, o);
  }
  return { folhas: fs.map(f => f.comp).sort(), rk: ranking([...m.values()]) };
}

/* ---------- Avisos no celular (integracao/avisos/planejar.mjs) ---------- */
// dest = destaques (reconh) das 2 últimas competências; fechados = ids 'conj_comp' já fechados.
// Devolve { indicados: [{ conj, area, n }], fechar: [{ conj, comp }] } — fechar só do dia 16 ao 25 (a folha que acabou).
export function avisosReconhecimento({ dest = [], fechados = new Set(), hoje, conjs = ['patio', 'bateria', 'sinter'] }) {
  const m = new Map();
  for (const d of dest) if (d && d.st === 'indicado' && !fechados.has(idFech(d.conj, d.comp))) { const k = d.conj + '|' + d.area; m.set(k, (m.get(k) || 0) + 1); }
  const indicados = [...m].map(([k, n]) => { const [conj, area] = k.split('|'); return { conj, area, n }; });
  const dia = +hoje.slice(8, 10); const fechar = [];
  if (dia >= 16 && dia <= 25) { const comp = competenciaDe(hoje); const ant = compMais(comp, -1); for (const k of conjs) if (!fechados.has(idFech(k, ant))) fechar.push({ conj: k, comp: ant }); }
  return { indicados, fechar };
}

/* ---------- Painel da folha (aba Painel) e extrato detalhado ---------- */
// Faltas da pessoa (com e sem justificativa + suspensões); na folha fechada vem gravado em dmp[0].
export const faltasDe = x => (x && x.dmp ? x.dmp[0] || 0 : nFaltas(x || {}));
// Quanto falta para o próximo selo: { k, t, min, falta } ou null (já é Ouro).
export function proximoSelo(total) {
  const t = Number(total) || 0;
  const s = [...SELOS].reverse().find(([, , min]) => t < Number(min));
  return s ? { k: String(s[0]), t: String(s[1]), min: Number(s[2]), falta: Number(s[2]) - t } : null;
}
// Quantos de cada selo (e sem selo).
export function distribSelos(rk) {
  const o = { ouro: 0, prata: 0, bronze: 0, sem: 0 };
  for (const x of rk || []) { const s = selo(x.total); o[s ? s.k : 'sem']++; }
  return o;
}
// De onde vêm os pontos (somados de todos): por critério, positivos e negativos separados.
export const ORIGEM = [['semFalta', 'Mês sem falta'], ['plena', 'Presença plena'], ['exec', 'Execução da rota'], ['melhoria', 'Melhorias'], ['seg', 'Segurança'],
  ['evv', 'Eu vi você (reconhecido)'], ['evvDeu', 'Eu vi você (reconheceu)'], ['destaque', 'Destaques'], ['fichaRec', 'Reconhecimento na ficha'], ['falta', 'Faltas sem justificativa'], ['ficha', 'Advertências e suspensões']];
export function origemPontos(rk) {
  const m = new Map(ORIGEM.map(([k, t]) => [k, { k, t, p: 0, n: 0 }]));
  for (const x of rk || []) for (const i of x.itens || []) { const o = m.get(i.k); if (o) { o.p += i.p; o.n++; } }
  return [...m.values()].filter(o => o.p);
}
// Resumo por área: pessoas, média, com selo, sem falta (quem ganhou "Mês sem falta") e o 1º da área.
export const porArea = rk => porGrupo(rk, 'area');
// Classificação por cargo (função da ficha): mesmo resumo, com o 1º de cada cargo.
export const porCargo = rk => porGrupo(rk, 'func').map(({ area, ...o }) => ({ ...o, cargo: area || 'Sem função' }));
function porGrupo(rk, campo) {
  const g = new Map();
  for (const x of rk || []) { const k = x[campo] || ''; const l = g.get(k) || []; l.push(x); g.set(k, l); }
  return [...g].map(([area, l]) => {
    const r = ranking(l.map(x => ({ ...x }))); const top = r.find(x => x.total > 0) || null;
    const soma = l.reduce((s, x) => s + x.total, 0);
    return { area, n: l.length, media: Math.round(soma / l.length), comSelo: l.filter(x => selo(x.total)).length,
      semFalta: l.filter(x => !faltasDe(x)).length, top };
  }).sort((a, b) => b.media - a.media || String(a.area).localeCompare(String(b.area)));
}
// Quem precisa de conversa do supervisor: falta sem justificativa, advertência/suspensão ou saldo negativo.
export function atencao(rk) {
  const out = [];
  for (const x of rk || []) {
    const mot = [];
    const fs = x.ass ? x.ass.ftSem.length : 0; if (fs) mot.push(`${fs} falta${fs > 1 ? 's' : ''} sem justificativa`);
    const adv = (x.itens || []).filter(i => i.k === 'ficha'); if (adv.length) mot.push(adv.map(i => i.t.replace(/^Ficha: /, '')).join(', '));
    if (x.total < 0) mot.push('saldo negativo');
    if (mot.length) out.push({ x, mot: mot.join(' · ') });
  }
  return out.sort((a, b) => a.x.total - b.x.total);
}
// Posição de cada pessoa na folha anterior (fechada): Map cid → pos.
export function posicoesAnteriores(fAnt) {
  const m = new Map(); if (!fAnt) return m;
  for (const x of ranking((fAnt.rk || []).map(y => ({ ...y })))) m.set(String(x.cid), x.pos);
  return m;
}
// Lugar da pessoa dentro da área dela.
export function posNaArea(rk, cid) {
  const x = (rk || []).find(y => String(y.c ? y.c.id : y.cid) === String(cid)); if (!x) return null;
  const r = ranking((rk || []).filter(y => y.area === x.area).map(y => ({ ...y })));
  const me = r.find(y => String(y.c ? y.c.id : y.cid) === String(cid));
  return { pos: me.pos, de: r.length };
}
// Dias que faltam para a folha terminar (0 no último dia; null se já terminou).
export function diasParaFechar(comp, hoje) {
  const { fim } = limitesComp(comp); if (hoje > fim) return null;
  return Math.round((Date.parse(fim + 'T12:00:00Z') - Date.parse(hoje + 'T12:00:00Z')) / 864e5);
}

// Regulamento do programa (aba Regulamento e impressão). Sai das mesmas contas da tela.
export const REGULAMENTO = [
  ['Objetivo', ['Reconhecer quem faz a diferença na Coqueria: presença, produtividade, segurança e boas práticas.', 'Dar ao supervisor e ao coordenador um acompanhamento de perto, mês a mês, de cada colaborador.']],
  ['Quem participa', ['Todos os colaboradores ativos das áreas do conjunto (Pátio, Bateria ou Sinter).', `Os bônus de assiduidade e de execução só valem para quem trabalhou pelo menos ${MIN_DIAS} dias na folha (quem passou o mês de férias ou afastado não ganha nem perde).`]],
  ['Período', ['Mês da folha: do dia 16 de um mês ao dia 15 do seguinte.', 'Até o dia 15 o ranking é parcial e muda a cada lançamento.']],
  ['Como pontua', COMO_PONTUA.map(([a, b, c]) => `${a}: ${b} pontos. ${c}.`)],
  ['Atestado', ['Atestado médico não tira ponto. Só deixa de ganhar o bônus de presença plena.']],
  ['Destaques', ['O supervisor, o coordenador e o gestor lançam o destaque, que já conta.', 'O líder indica; conta depois que o supervisor confirmar. O supervisor pode recusar com o motivo.', 'Cada destaque precisa dizer o que a pessoa fez.']],
  ['Selos', SELOS.map(([, t, m]) => `${t}: a partir de ${m} pontos na folha.`)],
  ['Desempate', [DESEMPATE]],
  ['Fechamento e premiação', ['A partir do dia 16, o coordenador fecha a folha: o ranking fica congelado e os destaques não mudam mais.', 'Recebem certificado os 3 primeiros do conjunto e o 1º de cada área. O mural com o pódio fica disponível para imprimir.', 'O Destaque do ano soma os pontos das folhas fechadas do ano.']],
  ['Dúvidas e revisão', ['O colaborador pode pedir ao supervisor o extrato dos pontos dele.', 'Erro na Escala do dia ou no Apontar: corrigir na tela de origem antes do fechamento; depois, só reabrindo a folha.']]
];

// Regulamento editável (config/reconhecimento › reg). "Como pontua" não se edita: sai sempre dos pontos do sistema,
// para o texto nunca ficar diferente da conta.
export const REG_AUTO = 'Como pontua';
export const REG_MAX = { secoes: 20, linhas: 30, titulo: 80, linha: 400 };
export const regulamentoPadrao = () => REGULAMENTO.filter(([t]) => t !== REG_AUTO).map(([t, l]) => ({ t, l: [...l] }));
// Seções para mostrar: as gravadas (ou o padrão) com "Como pontua" depois de "Período" (ou na 4ª posição).
export function regulamentoDe(cfg) {
  const gr = cfg && Array.isArray(cfg.reg) && cfg.reg.length ? cfg.reg : regulamentoPadrao();
  const l = gr.filter(x => x && x.t).map(x => [String(x.t), (Array.isArray(x.l) ? x.l : []).map(String)]);
  const auto = REGULAMENTO.find(([t]) => t === REG_AUTO);
  const i = l.findIndex(([t]) => norm(t) === 'PERIODO');
  l.splice(i >= 0 ? i + 1 : Math.min(3, l.length), 0, auto);
  return l;
}
// Confere o que foi digitado: [{ t, txt (uma regra por linha) }] → { v: [{ t, l }], erro }. Seção sem título sai.
export function conferirRegulamento(secoes) {
  const v = [];
  for (const x of secoes || []) {
    const t = String((x && x.t) || '').replace(/\s+/g, ' ').trim();
    const l = String((x && x.txt) || '').split(/\n+/).map(y => y.replace(/^[-•*]\s*/, '').replace(/\s+/g, ' ').trim()).filter(Boolean);
    if (!t) { if (l.length) return { erro: 'Toda seção com texto precisa de título.' }; continue; }
    if (norm(t) === norm(REG_AUTO)) return { erro: `"${REG_AUTO}" já vem dos pontos do sistema; use outro título.` };
    if (t.length > REG_MAX.titulo) return { erro: `Título muito grande: "${t.slice(0, 30)}…" (até ${REG_MAX.titulo} letras).` };
    if (!l.length) return { erro: `A seção "${t}" está sem texto.` };
    if (l.length > REG_MAX.linhas) return { erro: `A seção "${t}" tem regras demais (até ${REG_MAX.linhas}).` };
    const g = l.find(y => y.length > REG_MAX.linha); if (g) return { erro: `Regra muito grande em "${t}" (até ${REG_MAX.linha} letras).` };
    v.push({ t, l });
  }
  if (!v.length) return { erro: 'O regulamento precisa de pelo menos uma seção.' };
  if (v.length > REG_MAX.secoes) return { erro: `Seções demais (até ${REG_MAX.secoes}).` };
  return { v, erro: '' };
}
export const editaRegulamento = p => ['admin', 'gestor', 'coordenador'].includes(p);

// Registros da Segurança (interações, anomalias, inspeções e Cartões Amarelos validados) e de quem são.
// Um registro é de uma pessoa por qualquer um destes: a matrícula digitada (Dikma ou Arcelor, sem zeros à esquerda),
// o nome do responsável, de quem comunicou ou de quem registrou. O nome vale inteiro ou abreviado, como fica
// no usuário do sistema ("Joao Silva" = "JOAO DA COSTA SILVA"): mesmo primeiro nome, 2 palavras ou mais, na ordem.
// Abreviado só conta quando bate com uma pessoa só. regs = [{ mat, resp, comunic, porNome, dt, tipo }].
const soDig = s => String(s == null ? '' : s).replace(/\D/g, '').replace(/^0+/, '');
const LIGA = new Set(['DE', 'DA', 'DO', 'DAS', 'DOS', 'E']);
const partes = s => norm(s).replace(/[^A-Z ]/g, ' ').split(/\s+/).filter(p => p && !LIGA.has(p));
export function mesmoNome(a, b) {
  const x = partes(a), y = partes(b); if (!x.length || !y.length) return false;
  if (x.join(' ') === y.join(' ')) return true;
  const [cu, lo] = x.length <= y.length ? [x, y] : [y, x];
  if (cu.length < 2 || cu[0] !== lo[0]) return false;
  let j = 0; for (const p of lo) if (j < cu.length && p === cu[j]) j++;
  return j === cu.length;
}
// → { por: Map(id da pessoa → registros), semDono: registros que não acharam ninguém }. Cada registro conta uma vez por pessoa.
export function donosSeg(regs, colabs) {
  const cs = (colabs || []).filter(c => c && c.id != null && c.id !== '');
  const porMat = new Map(), exato = new Map();
  for (const c of cs) {
    for (const m of new Set([c.mat, c.matArc].map(soDig).filter(Boolean))) porMat.set(m, [...(porMat.get(m) || []), c]);
    const k = partes(c.nome).join(' '); if (k) exato.set(k, [...(exato.get(k) || []), c]);
  }
  const memo = new Map();
  const peloNome = nome => {
    const k = partes(nome).join(' '); if (!k) return null;
    if (!memo.has(k)) { const l = exato.get(k) || cs.filter(c => mesmoNome(c.nome, nome)); memo.set(k, l.length === 1 ? l[0] : null); }
    return memo.get(k);
  };
  const por = new Map(), semDono = [];
  for (const r of regs || []) {
    if (!r) continue;
    const ids = new Set();
    const m = soDig(r.mat); const lm = m ? porMat.get(m) || [] : [];
    if (lm.length === 1) ids.add(String(lm[0].id));
    else if (lm.length > 1) { const n = lm.filter(c => [r.resp, r.comunic, r.porNome].some(x => x && mesmoNome(x, c.nome))); for (const c of (n.length ? n : lm)) ids.add(String(c.id)); }
    // Registro que veio do Cartão de Segurança: o ponto é do dono do cartão, não de quem conferiu (porNome).
    for (const x of [r.resp, r.comunic, r.orig === 'cartao' ? '' : r.porNome]) { const c = peloNome(x); if (c) ids.add(String(c.id)); }
    if (!ids.size) { semDono.push(r); continue; }
    for (const id of ids) { const l = por.get(id) || []; l.push(r); por.set(id, l); }
  }
  return { por, semDono };
}
export function segDaPessoa(regs, c) {
  if (!c) return [];
  return donosSeg(regs, [{ ...c, id: c.id == null || c.id === '' ? '_' : c.id }]).por.get(String(c.id == null || c.id === '' ? '_' : c.id)) || [];
}
// Ocorrência da ficha é da pessoa: matrícula (Dikma ou Arcelor) ou, sem matrícula, o nome.
export function ocorrDaPessoa(oc, c) {
  if (!c) return [];
  const mats = new Set([c.mat, c.matArc].map(soDig).filter(Boolean)); const n = norm(c.nome);
  return (oc || []).filter(o => o && (o.mat != null && o.mat !== '' ? mats.has(soDig(o.mat)) : n && norm(o.nome) === n));
}
