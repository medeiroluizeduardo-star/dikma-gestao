// Indicadores › Visão geral › "Situação dos módulos" e o Relatório gerencial do mês (29/12/2026, item 10 do pedido geral).
// Junta numa tela só o que cada módulo tem de mais importante no mês (Segurança, Treinamentos e ASO, OMs e Medição),
// além dos 8 indicadores do contrato que a Visão geral já mostra. Tudo sai dos dados que o aparelho já tem em memória:
// nenhuma leitura a mais no banco (as OMs só entram quando já foram abertas, ou num toque em "Carregar").
// Sem tela: usado por telas/contrato.js e pelos testes (testes/situacao-modulos.test.mjs).
// A fila do que pede ação agora (aprovações, efetivo a validar, atestados...) fica na Administração › Central (outra tela).
import { painelSeg } from './segcalc.js';
import { numerosOms } from './oms-indicadores.js';
import { ST_FECH } from './medicao-fechamento.js';
import { IND_CONTRATO, naMeta, textoMeta, mesMais } from './contrato.js';
import { ordenarPontos } from './ind-atencao.js';

const pl = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const fin = v => v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v));
// Situação de uma porcentagem (as mesmas faixas da Execução e das OMs): 90% ou mais ok, 70% ou mais atenção, abaixo crítico.
const faixa = p => (!fin(p) ? 'neutro' : p >= 90 ? 'ok' : p >= 70 ? 'atencao' : 'critico');
const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
export const nomeMesSM = ym => `${MESES[+ym.slice(5, 7) - 1]}/${ym.slice(0, 4)}`;

// Registros de um conjunto (Pátio, Bateria) ou de vários; sem conjunto gravado, só entram quando a vista é a Coqueria toda.
const doConj = (l, ks, todos) => (l || []).filter(r => (r.conj ? ks.includes(r.conj) : todos));

/* ---------- cada bloco: { id, titulo, go, itens: [{ rot, v, fmt, s, det }], nota, carregar } ---------- */
// seg: { inter, anom, cartao } já carregados (null = sem acesso ou carregando).
/** @param {any} seg @param {any} [o] */
export function blocoSeguranca(seg, { ym, hoje, conjs = [], todos = true } = {}) {
  if (!seg) return null;
  const p = painelSeg({ inter: doConj(seg.inter, conjs, todos), anom: doConj(seg.anom, conjs, todos), cartao: doConj(seg.cartao, conjs, todos), mes: ym, hoje });
  return {
    id: 'seg', titulo: 'Segurança', go: 'sgpainel',
    itens: [
      { rot: 'Interações no mês', v: p.interMes, det: p.interMes ? `${p.comDesvio} com desvio` : 'Nenhuma registrada', s: p.interMes ? 'neutro' : 'atencao' },
      { rot: 'Anomalias em aberto hoje', v: p.abertasAgora, det: `${pl(p.vencidas, 'vencida', 'vencidas')} · ${p.semResp} sem responsável`, s: p.vencidas ? 'critico' : p.abertasAgora ? 'atencao' : 'ok' },
      { rot: 'Tratadas no prazo', v: p.prazo.pct, fmt: 'pct', det: p.prazo.concluidas ? `${p.prazo.noPrazo} de ${p.prazo.concluidas} concluídas no mês` : 'Nenhuma concluída com prazo no mês', s: faixa(p.prazo.pct) },
      { rot: 'Cartões Amarelos', v: p.cartaoMes, det: p.cartaoPendentes ? `${p.cartaoPendentes} falta${p.cartaoPendentes === 1 ? '' : 'm'} validar` : 'Todos validados', s: p.cartaoPendentes ? 'atencao' : 'neutro' }
    ],
    _p: p
  };
}

// treinos: painelTreinos(lista do escopo, hoje) ou null.
export function blocoTreinos(treinos) {
  if (!treinos || !treinos.total) return null;
  const t = treinos.total;
  if (!(t.ok + t.vence + t.vencido)) return null;
  return {
    id: 'trein', titulo: 'Treinamentos e ASO', go: 'sgpainel',
    itens: [
      { rot: 'Em dia', v: t.conformidade, fmt: 'pct', det: `${treinos.pessoas} colaborador${treinos.pessoas === 1 ? '' : 'es'} com controle`, s: faixa(t.conformidade) },
      { rot: 'Vencidos', v: t.vencido, det: t.vencido ? `${treinos.pessoasComPendencia} pessoa${treinos.pessoasComPendencia === 1 ? '' : 's'} com pendência` : 'Nenhum vencido', s: t.vencido ? 'critico' : 'ok' },
      { rot: 'Vencem em 30 dias', v: t.vence, det: 'Programar a reciclagem', s: t.vence ? 'atencao' : 'ok' }
    ],
    _t: t
  };
}

// oms: lista das OMs do escopo (null = ainda não carregadas: o bloco oferece "Carregar").
/** @param {any} oms @param {any} [o] */
export function blocoOms(oms, { ym, hoje, cfg = null } = {}) {
  if (!oms) return { id: 'oms', titulo: 'Solicitações de OM', go: 'ompainel', itens: [], carregar: true, nota: 'As OMs ainda não foram abertas neste aparelho. Toque em Carregar para incluir.' };
  const n = numerosOms(oms, ym, hoje, cfg);
  if (!n.previstas && !n.liberadas && !n.envios) return { id: 'oms', titulo: 'Solicitações de OM', go: 'ompainel', itens: [], nota: 'Nenhuma OM prevista, enviada ou liberada no mês.' };
  return {
    id: 'oms', titulo: 'Solicitações de OM', go: 'ompainel',
    itens: [
      { rot: 'Aderência à programação', v: n.aderencia, fmt: 'pct', det: `${pl(n.finalizadas, "finalizada", "finalizadas")} de ${n.previstas} previstas até hoje`, s: faixa(n.aderencia) },
      { rot: 'Atrasadas', v: n.atrasadas, det: n.atrasadas ? 'Previstas que ainda não terminaram' : 'Nenhuma atrasada', s: n.atrasadas ? 'critico' : 'ok' },
      { rot: 'Liberadas no prazo do cliente', v: n.pctPrazo, fmt: 'pct', det: n.comPrazo ? `${n.noPrazo} de ${n.comPrazo} liberadas` : 'Nenhuma liberada com prazo no mês', s: faixa(n.pctPrazo) },
      { rot: 'Recusas e cancelamentos', v: n.doCliente, det: n.envios ? `${n.envios} envio${n.envios === 1 ? '' : 's'} ao cliente no mês` : 'Nenhum envio no mês', s: n.doCliente ? 'atencao' : 'neutro' }
    ],
    _n: n
  };
}

// med: { [AAAA-MM]: { st } } das medições que o aparelho já leu (Medição › Painel e fechamento) · ym: mês da tela.
// Mostra o mês anterior (o que já devia estar fechado) e o mês da tela.
/** @param {any} med @param {any} [o] */
export function blocoMedicao(med, { ym, hoje } = {}) {
  if (!med) return null;
  const mesHoje = hoje.slice(0, 7); const ant = ym < mesHoje ? ym : mesMais(mesHoje, -1);
  const lin = m => { const f = med[m]; if (!f) return null; const st = f.st || 'aberto'; const S = ST_FECH[st] || ST_FECH.aberto; return { rot: `Medição de ${nomeMesSM(m)}`, v: S.nome, fmt: 'txt', st, s: st === 'fechado' ? 'ok' : m < mesHoje ? (st === 'conferido' ? 'atencao' : 'critico') : 'info', det: st === 'fechado' ? 'Números guardados no fechamento' : m < mesHoje ? 'Mês já acabou: falta fechar' : 'Mês em andamento' }; };
  const itens = [lin(ant), ym !== ant ? lin(ym) : null].filter(Boolean);
  if (!itens.length) return null;
  return { id: 'med', titulo: 'Medição do contrato', go: 'mpainel', itens };
}

// Todos os blocos de uma vez (os que a pessoa não tem acesso chegam como null e ficam de fora).
/** @param {any} [o] */
export function situacaoModulos({ seg = null, treinos = null, oms, omsCfg = null, med = null, ym, hoje, conjs = [], todos = true, verSeg = true, verOms = true, verMed = true } = {}) {
  return [
    verSeg ? blocoSeguranca(seg, { ym, hoje, conjs, todos }) : null,
    verSeg ? blocoTreinos(treinos) : null,
    verOms && oms !== false ? blocoOms(oms, { ym, hoje, cfg: omsCfg }) : null,
    verMed ? blocoMedicao(med, { ym, hoje }) : null
  ].filter(Boolean);
}

// Pontos de atenção dos módulos, no mesmo formato dos Indicadores (contas/ind-atencao.js), para o quadro do topo.
export function atencaoModulos(blocos = []) {
  const out = []; const b = id => blocos.find(x => x.id === id);
  const s = b('seg');
  if (s && s._p) {
    const p = s._p;
    if (p.vencidas) out.push({ s: 'critico', t: `${pl(p.vencidas, 'anomalia com prazo vencido', 'anomalias com prazo vencido')}`, d: 'Segurança · cobrar o responsável pelo tratamento', go: 'sgpainel' });
    if (p.semResp) out.push({ s: 'atencao', t: `${pl(p.semResp, 'anomalia em aberto sem responsável', 'anomalias em aberto sem responsável')}`, d: 'Segurança · definir quem trata e o prazo', go: 'sgpainel' });
    if (fin(p.prazo.pct) && p.prazo.pct < 70) out.push({ s: 'atencao', t: `Só ${p.prazo.pct}% das anomalias tratadas no prazo`, d: `${p.prazo.noPrazo} de ${p.prazo.concluidas} concluídas no mês`, go: 'sgpainel' });
  }
  const t = b('trein');
  if (t && t._t) {
    if (t._t.vencido) out.push({ s: 'critico', t: `${pl(t._t.vencido, 'treinamento ou ASO vencido', 'treinamentos ou ASO vencidos')}`, d: 'Treinamentos e ASO · a pessoa não deveria estar na área', go: 'sgpainel' });
    if (t._t.vence) out.push({ s: 'info', t: `${pl(t._t.vence, 'treinamento ou ASO vence', 'treinamentos ou ASO vencem')} em 30 dias`, d: 'Treinamentos e ASO · programar a reciclagem', go: 'sgpainel' });
  }
  const o = b('oms');
  if (o && o._n) {
    const n = o._n;
    if (n.atrasadas) out.push({ s: n.atrasadas >= 5 ? 'critico' : 'atencao', t: `${pl(n.atrasadas, 'OM atrasada', 'OMs atrasadas')}`, d: 'OMs · previstas que ainda não terminaram', go: 'ompainel' });
    if (fin(n.aderencia) && n.previstas >= 3 && n.aderencia < 70) out.push({ s: 'atencao', t: `Aderência das OMs em ${n.aderencia}%`, d: `${pl(n.finalizadas, "finalizada", "finalizadas")} de ${n.previstas} previstas`, go: 'ompainel' });
  }
  const m = b('med');
  if (m) for (const i of m.itens) if (i.s === 'critico' || i.s === 'atencao') out.push({ s: i.s, t: `${i.rot}: ${String(i.v).toLowerCase()}`, d: 'Medição · o mês já acabou e a medição ainda não foi fechada', go: 'mpainel' });
  return ordenarPontos(out);
}

/* ---------- Relatório gerencial (papel e Excel, no modelo dos resumos: ui/excel-relatorio.js) ---------- */
const SIT_KPI = { true: ['ok', 'Dentro da meta'], false: ['bad', 'Fora da meta'] };
const NIVEL = { critico: 'Crítico', atencao: 'Atenção', info: 'Informação' };
const unidade = i => (i.u === '%' ? 'pct1' : 'num');
const r1 = v => (fin(v) ? Math.round(Number(v) * 10) / 10 : null);
// o = { ym, vista (nome: 'Coqueria (Pátio + Bateria)'), vals (indicadores do mês), serie: { k: [{ ym, v }] } (6 meses, o último = ym),
//       cfg (metas), detalhe(i) (texto de onde veio), pontos (Visão geral + módulos), blocos (situacaoModulos), agora, hoje }
// partes: quais quadros entram ('ind', 'aten', 'mod', 'tend'; padrão: todos) · de: 1º mês do período (a evolução vai de 'de' a ym).
export const PARTES_REL = [['ind', 'Indicadores do contrato'], ['aten', 'Pontos de atenção'], ['mod', 'Situação dos módulos'], ['tend', 'Evolução mês a mês']];
/** @param {any} o */
export function relatorioGerencial(o) {
  const { ym, vista = '', vals = {}, serie = {}, cfg = {}, detalhe = () => '', pontos = [], blocos = [], agora = '', hoje = '' } = o;
  const partes = new Set(o.partes && o.partes.length ? o.partes : PARTES_REL.map(x => x[0])); const de = o.de && o.de < ym ? o.de : ym;
  const ant = mesMais(ym, -1);
  const valAnt = k => { const s = serie[k] || []; const x = s.find(p => p.ym === ant); return x ? x.v : null; };
  const kpis = !partes.has('ind') ? [] : IND_CONTRATO.map(i => {
    const v = r1(vals[i.k]); const ok = naMeta(cfg, i.k, v); const st = SIT_KPI[String(ok)];
    return { rot: i.nome, v, fmt: unidade(i), meta: textoMeta(cfg, i.k), sit: st ? st[0] : '', sitTxt: st ? st[1] : '', ant: r1(valAnt(i.k)), det: detalhe(i) };
  });
  const comValor = kpis.filter(k => k.v != null), dentro = comValor.filter(k => k.sit === 'ok').length;
  const tabs = [];
  // Os 8 indicadores (no papel; no Excel já estão no painel).
  if (partes.has('ind')) tabs.push({ id: 'ind', titulo: 'Indicadores do contrato', sub: comValor.length ? `${dentro} de ${comValor.length} dentro da meta em ${nomeMesSM(ym)}` : `Sem números em ${nomeMesSM(ym)} ainda`, excel: false,
    cols: [{ t: 'Indicador' }, { t: 'Valor', fmt: 'txt' }, { t: 'Meta' }, { t: 'Situação' }, { t: 'Mês anterior', fmt: 'txt' }],
    linhas: kpis.map((k, j) => { const i = IND_CONTRATO[j]; const f = x => (x == null ? '—' : `${x.toLocaleString('pt-BR')}${i.u === '%' ? '%' : i.u === 'h' ? ' h' : ''}`); return [k.rot, f(k.v), k.meta, k.sitTxt || 'Sem dado', f(k.ant)]; }) });
  if (partes.has('aten')) tabs.push({ id: 'aten', titulo: 'Pontos de atenção', sub: pontos.length ? `${pontos.filter(p => p.s === 'critico').length} críticos · ${pontos.filter(p => p.s === 'atencao').length} de atenção` : 'Nada fora do esperado no mês',
    cols: [{ t: 'Nível' }, { t: 'O que aconteceu' }, { t: 'Detalhe' }], linhas: pontos.map(p => [NIVEL[p.s] || '', p.t, p.d || '']), vazio: 'Nada fora do esperado no mês.' });
  const linhasMod = blocos.flatMap(b => (b.itens.length ? b.itens.map(i => [b.titulo, i.rot, i.fmt === 'pct' && fin(i.v) ? `${i.v}%` : i.v == null ? '—' : String(i.v), i.det || '']) : [[b.titulo, '—', '—', b.nota || '']]));
  if (partes.has('mod')) tabs.push({ id: 'mod', titulo: 'Situação dos módulos', sub: `Números de ${nomeMesSM(ym)}; "em aberto", "vencidos" e "atrasadas" contam a situação de hoje`,
    cols: [{ t: 'Módulo' }, { t: 'Indicador' }, { t: 'Valor', fmt: 'txt' }, { t: 'Detalhe' }], linhas: linhasMod, vazio: 'Sem acesso aos outros módulos.' });
  const meses = [...new Set(Object.values(serie).flatMap(l => (l || []).map(p => p.ym)))].sort().filter(m => m >= de && m <= ym);
  if (partes.has('tend') && meses.length) {
    tabs.push({ id: 'tend', titulo: de < ym ? `Evolução de ${nomeMesSM(de)} a ${nomeMesSM(ym)}` : 'Evolução dos últimos meses', sub: 'Mês a mês, para ver a tendência',
      cols: [{ t: 'Indicador' }, { t: 'Meta' }, ...meses.map(m => ({ t: `${MESES[+m.slice(5, 7) - 1].slice(0, 3)}/${m.slice(2, 4)}`, fmt: 'num' }))],
      linhas: IND_CONTRATO.map(i => [i.nome, textoMeta(cfg, i.k), ...meses.map(m => { const x = (serie[i.k] || []).find(p => p.ym === m); return x ? r1(x.v) : null; })]) });
  }
  const per = de < ym ? `${nomeMesSM(de)} a ${nomeMesSM(ym)}` : nomeMesSM(ym);
  return {
    titulo: `Relatório gerencial · ${per}`, papel: `RELATÓRIO GERENCIAL · ${per.toUpperCase()}`,
    arquivo: [vista.replace(/\s*\(.*\)/, ''), de < ym ? `${de} a ${ym}` : ym],
    meta: [`Vista: ${vista}`, `Período: ${per}${ym === hoje.slice(0, 7) ? ' (até hoje)' : ''}`, ...(de < ym && partes.has('ind') ? [`Números e atenção de ${nomeMesSM(ym)}`] : []), `Gerado em: ${agora}`],
    rotAnt: 'Mês anterior', kpis, tabelas: tabs, graficos: []
  };
}
