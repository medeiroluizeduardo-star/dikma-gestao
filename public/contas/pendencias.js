// Dikma Gestão — Central de pendências (sem tela e sem banco). Junta, numa lista só, o que pede ação nos módulos:
// aprovações e apontamentos atrasados (Operação), efetivo e atestados a validar (RH), paradas sem liberação e OMs fora
// do prazo (Operação), anomalias, planos de ação e não conformidades do pré-uso (SESMT e Segurança), treinamentos e ASO
// vencidos, tarefas atrasadas da agenda e o cadastro a corrigir (Administração).
// Cada fonte recebe os dados que o aparelho JÁ tem (nenhuma leitura a mais no banco) e devolve itens no mesmo formato:
//   { id, mod, tipo, titulo, det, n, desde, prazo, atraso, prio, resp, set, ir }
//   n = quantidade · desde = data (AAAA-MM-DD) do mais antigo · prazo = data limite, quando há · atraso = dias de atraso
//   (0 = no prazo) · prio = 'alta' | 'media' | 'baixa' · resp = quem resolve (nome ou papel) · set = conjunto · ir = aba
// Usada pela Administração › Central de pendências (tudo, para o administrador), pela Central de avisos de cada pessoa
// (só o que é dela) e pelo Painel do sistema (contagem por módulo).
import { SETS, AREA_S, add } from './cal.js';
import { listarAprov } from './aprovacao.js';
import { listaAtrasadas, paradasAbertas } from './hoje.js';
import { aguardandoEf } from './efetivo-dia.js';
import { situacaoTreino, vigentes, ehNA } from './treinos.js';
import { foraDoPrazo as omForaDoPrazo, ABERTAS as OM_ABERTAS, inicioPrazo, PRIORIDADES } from './oms.js';
import { agrupar } from './agenda.js';

export const MODS_PEND = { operacao: 'Operação', gestao: 'Gestão', seguranca: 'SESMT e Segurança', rh: 'RH', medicao: 'Medição', administracao: 'Administração' };
export const PRIO_NOME = { alta: 'Alta', media: 'Média', baixa: 'Baixa' };
const PRIO_ORD = { alta: 0, media: 1, baixa: 2 };

// Dias entre duas datas AAAA-MM-DD (b - a); data inválida = 0.
export const diasEntre = (a, b) => (a && b ? Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5) || 0 : 0);
const menor = l => l.filter(Boolean).sort()[0] || '';
const plural = (n, s, p) => `${n} ${n === 1 ? s : p || s + 's'}`;
const nomeArea = a => AREA_S[a] || a || '';
// Prioridade pelo atraso (dias além do aceitável): 3 dias ou mais = alta; 1 ou 2 = média; no prazo = baixa.
export const prioPorAtraso = (atraso, forte = false) => (forte || atraso >= 3 ? 'alta' : atraso >= 1 ? 'media' : 'baixa');

// ---- Operação ----
// Apontamentos esperando aprovação, por área. Tolerância de 1 dia (o supervisor aprova no dia seguinte).
// d = { set, semanas, aprov, areas, hoje, noPlano, resp: area => texto }
export function pendAprovacao({ set, semanas, aprov, areas, hoje, noPlano, resp }) {
  if (!areas || !areas.length) return [];
  const l = listarAprov(semanas, aprov, areas, hoje, noPlano); const out = [];
  for (const [est, tit, quem] of [['pend', 'Apontamentos aguardando aprovação', 'aprova'], ['dev', 'Atividades devolvidas para o líder refazer', 'lider']]) {
    const por = new Map(); for (const x of l[est]) { const a = x.doc.area; if (!por.has(a)) por.set(a, []); por.get(a).push(x.dt); }
    for (const [area, dts] of por) {
      const desde = menor(dts); const atraso = Math.max(0, diasEntre(desde, hoje) - 1);
      out.push({ id: `apr-${est}|${set}|${area}`, mod: 'operacao', tipo: est === 'pend' ? 'aprovacao' : 'devolvida', titulo: tit, det: `${SETS[set] ? SETS[set].curto : set} · ${nomeArea(area)} · ${plural(dts.length, 'apontamento')}`, n: dts.length, desde, prazo: add(desde, 1), atraso, prio: prioPorAtraso(atraso), resp: resp ? resp(area, quem) : '', set, ir: est === 'pend' ? 'aprovar' : 'apontar' });
    }
  }
  return out;
}
// Atividades programadas de dias que já passaram e ainda sem apontar (janela de 60 dias), por área.
export function pendAtrasadas({ set, semanas, areas, hoje, resp }) {
  const por = new Map();
  for (const x of listaAtrasadas(semanas, { areas: areas && areas.length ? areas : null, hoje })) { const a = x.doc.area; if (!por.has(a)) por.set(a, []); por.get(a).push(x.dt); }
  return [...por].map(([area, dts]) => { const desde = menor(dts); const atraso = diasEntre(desde, hoje);
    return { id: `atr|${set}|${area}`, mod: 'operacao', tipo: 'atrasada', titulo: 'Atividades sem apontar', det: `${SETS[set] ? SETS[set].curto : set} · ${nomeArea(area)} · ${plural(dts.length, 'atividade')}`, n: dts.length, desde, prazo: desde, atraso, prio: prioPorAtraso(atraso), resp: resp ? resp(area, 'lider') : '', set, ir: 'pend' }; });
}
// Paradas de equipamento sem liberação há 2 horas ou mais (8 horas ou mais = alta).
export function pendParadas({ paradas, agora = new Date(), resp = '' }) {
  const l = paradasAbertas(paradas || [], agora).filter(p => p.horas >= 2); if (!l.length) return [];
  const maior = l[0].horas;
  return [{ id: 'paradas', mod: 'operacao', tipo: 'parada', titulo: 'Equipamentos parados sem liberação', det: l.slice(0, 4).map(p => `${p.eq} (${Math.floor(p.horas)} h)`).join(' · ') + (l.length > 4 ? ` · +${l.length - 4}` : ''), n: l.length, desde: menor(l.map(p => p.data)), prazo: '', atraso: Math.floor(maior / 24), prio: maior >= 8 ? 'alta' : 'media', resp, set: null, ir: 'elanc' }];
}
// OMs abertas com o cliente fora do prazo (pela prioridade) e OMs com data prevista vencida.
export function pendOms({ oms, cfg = null, agora, hoje, resp = '' }) {
  const ab = (oms || []).filter(o => o && OM_ABERTAS.includes(o.status)); const out = [];
  const fora = ab.filter(o => omForaDoPrazo(o, cfg, agora));
  if (fora.length) {
    const desde = menor(fora.map(o => String(inicioPrazo(o) || o.hSol || '').slice(0, 10)));
    out.push({ id: 'oms-prazo', mod: 'operacao', tipo: 'om', titulo: 'OMs fora do prazo com o cliente', det: fora.slice(0, 3).map(o => `${o.numero || o.titulo || 'OM'} (${PRIORIDADES[o.prio || 'media'] || ''})`).join(' · ') + (fora.length > 3 ? ` · +${fora.length - 3}` : ''), n: fora.length, desde, prazo: '', atraso: Math.max(1, diasEntre(desde, hoje)), prio: 'alta', resp, set: null, ir: 'oms' });
  }
  const atr = ab.filter(o => !fora.includes(o) && /^\d{4}-\d{2}-\d{2}$/.test(String(o.dPrev || '')) && o.dPrev < hoje);
  if (atr.length) { const desde = menor(atr.map(o => o.dPrev)); const atraso = diasEntre(desde, hoje);
    out.push({ id: 'oms-prev', mod: 'operacao', tipo: 'om', titulo: 'OMs com a data prevista vencida', det: plural(atr.length, 'OM'), n: atr.length, desde, prazo: desde, atraso, prio: prioPorAtraso(atraso), resp, set: null, ir: 'oms' }); }
  return out;
}

// ---- RH ----
// Efetivos do dia enviados pelos líderes esperando a validação do RH (um item por conjunto).
export function pendEfetivo({ set, ef, hoje, resp = 'RH · Administrativo' }) {
  const l = aguardandoEf(ef); if (!l.length) return [];
  const desde = menor(l.map(d => d.data)); const atraso = Math.max(0, diasEntre(desde, hoje) - 1);
  return [{ id: `ef|${set}`, mod: 'rh', tipo: 'efetivo', titulo: 'Efetivos do dia aguardando validação', det: `${SETS[set] ? SETS[set].curto : set} · ${plural(l.length, 'efetivo')}`, n: l.length, desde, prazo: add(desde, 1), atraso, prio: prioPorAtraso(atraso), resp, set, ir: 'afreq' }];
}
// Atestados e declarações a conferir pelo RH.
export function pendAtestados({ lista, hoje, resp = 'RH · Administrativo' }) {
  const l = (lista || []).filter(a => a && !a.apagado && (a.st || 'conferir') === 'conferir'); if (!l.length) return [];
  const desde = menor(l.map(a => a.diaLanc || a.ini)); const atraso = Math.max(0, diasEntre(desde, hoje) - 2);
  return [{ id: 'atest', mod: 'rh', tipo: 'atestado', titulo: 'Atestados e declarações a conferir', det: plural(l.length, 'documento'), n: l.length, desde, prazo: add(desde, 2), atraso, prio: prioPorAtraso(atraso), resp, set: null, ir: 'ratest' }];
}
// Atestados lançados por uma pessoa e recusados pelo RH (ela precisa corrigir). por = uid de quem lançou.
export function pendAtestadosMeus({ lista, por, hoje }) {
  const l = (lista || []).filter(a => a && !a.apagado && a.por === por && a.st === 'recusado'); if (!l.length) return [];
  const desde = menor(l.map(a => a.diaLanc || a.ini));
  return [{ id: 'atest-rec', mod: 'operacao', tipo: 'atestado', titulo: 'Atestados recusados pelo RH', det: plural(l.length, 'atestado') + ' para corrigir', n: l.length, desde, prazo: '', atraso: Math.max(0, diasEntre(desde, hoje)), prio: 'media', resp: 'Você', set: null, ir: 'esdia' }];
}

// ---- SESMT e Segurança ----
// Anomalias abertas: prazo do tratamento vencido (alta) e sem tratamento há mais de 2 dias (média). Por responsável.
export function pendAnomalias({ anom, hoje }) {
  const ab = (anom || []).filter(a => a && a.status !== 'concluida'); const out = [];
  const venc = ab.filter(a => a.trat && a.trat.prazo && a.trat.prazo < hoje);
  const por = new Map(); for (const a of venc) { const r = (a.trat && a.trat.resp) || 'Sem responsável'; if (!por.has(r)) por.set(r, []); por.get(r).push(a); }
  for (const [r, l] of por) { const prazo = menor(l.map(a => a.trat.prazo)); out.push({ id: `anom-v|${r}`, mod: 'seguranca', tipo: 'anomalia', titulo: 'Anomalias com o prazo de tratamento vencido', det: plural(l.length, 'anomalia'), n: l.length, desde: prazo, prazo, atraso: diasEntre(prazo, hoje), prio: 'alta', resp: r, set: null, ir: 'sganom' }); }
  const dia = a => { const d = new Date(+a.em || 0); return isNaN(+d) || !+a.em ? '' : d.toISOString().slice(0, 10); };
  const sem = ab.filter(a => a.status === 'aberta' && !(a.trat && a.trat.prazo) && dia(a) && diasEntre(dia(a), hoje) > 2);
  if (sem.length) { const desde = menor(sem.map(dia)); const atraso = diasEntre(desde, hoje) - 2; out.push({ id: 'anom-s', mod: 'seguranca', tipo: 'anomalia', titulo: 'Anomalias sem tratamento definido', det: plural(sem.length, 'anomalia') + ' abertas há mais de 2 dias', n: sem.length, desde, prazo: add(desde, 2), atraso, prio: prioPorAtraso(atraso), resp: 'SESMT (trata)', set: null, ir: 'sganom' }); }
  return out;
}
// Planos de ação do SESMT abertos com o prazo vencido, por responsável.
export function pendAcoesSesmt({ acoes, hoje }) {
  const venc = (acoes || []).filter(a => a && !['concluida', 'cancelada'].includes(a.status) && a.prazo && a.prazo < hoje);
  const por = new Map(); for (const a of venc) { const r = a.resp || 'Sem responsável'; if (!por.has(r)) por.set(r, []); por.get(r).push(a); }
  return [...por].map(([r, l]) => { const prazo = menor(l.map(a => a.prazo)); const atraso = diasEntre(prazo, hoje);
    return { id: `ses|${r}`, mod: 'seguranca', tipo: 'acao', titulo: 'Planos de ação vencidos', det: plural(l.length, 'ação', 'ações'), n: l.length, desde: menor(l.map(a => a.aberta)), prazo, atraso, prio: prioPorAtraso(atraso, atraso >= 1), resp: r, set: null, ir: 'sesacoes' }; });
}
// Não conformidades do checklist de pré-uso ainda abertas (lista já calculada por contas/preuso.js › naoConformidades).
// Item impeditivo ou prazo vencido = alta.
export function pendNcPreuso({ ncs, hoje, ir = 'segpreuso' }) {
  const ab = (ncs || []).filter(x => x && x.sit !== 'concluida'); if (!ab.length) return [];
  const atr = ab.filter(x => x.atrasada || (x.prazo && x.prazo < hoje)); const imp = ab.filter(x => x.imp);
  const prazo = menor(ab.map(x => x.prazo)); const atraso = prazo && prazo < hoje ? diasEntre(prazo, hoje) : 0;
  return [{ id: 'nc-preuso', mod: 'seguranca', tipo: 'nc', titulo: 'Não conformidades do pré-uso em aberto', det: [plural(ab.length, 'item', 'itens'), atr.length ? `${atr.length} com prazo vencido` : '', imp.length ? `${imp.length} impeditiva${imp.length > 1 ? 's' : ''}` : ''].filter(Boolean).join(' · '), n: ab.length, desde: menor(ab.map(x => x.p && x.p.data)), prazo, atraso, prio: atr.length || imp.length ? 'alta' : 'media', resp: [...new Set(ab.map(x => x.t && x.t.resp).filter(Boolean))].slice(0, 2).join(', ') || 'SESMT', set: null, ir }];
}
// Treinamentos, NRs e ASO vencidos (alta) e vencendo nos próximos 30 dias (baixa). Conta pessoas × treinamento.
export function pendTreinos({ lista, hoje, resp = 'SESMT e RH' }) {
  const vig = vigentes(lista || []); const venc = [], vence = [];
  for (const t of lista || []) { if (ehNA(t)) continue; const s = situacaoTreino(t, hoje, vig); if (s === 'vencido') venc.push(t.validade); else if (s === 'vence') vence.push(t.validade); }
  const out = [];
  if (venc.length) { const prazo = menor(venc); out.push({ id: 'trein-v', mod: 'seguranca', tipo: 'treino', titulo: 'Treinamentos e ASO vencidos', det: plural(venc.length, 'registro') + ' sem reciclagem', n: venc.length, desde: prazo, prazo, atraso: Math.max(1, diasEntre(prazo, hoje)), prio: 'alta', resp, set: null, ir: 'sgtrein' }); }
  if (vence.length) out.push({ id: 'trein-p', mod: 'seguranca', tipo: 'treino', titulo: 'Treinamentos e ASO vencendo em 30 dias', det: plural(vence.length, 'registro'), n: vence.length, desde: '', prazo: menor(vence), atraso: 0, prio: 'baixa', resp, set: null, ir: 'sgtrein' });
  return out;
}

// ---- Gestão e Administração ----
// Tarefas e compromissos atrasados da agenda da pessoa (Minha agenda).
export function pendAgenda({ itens, hoje }) {
  const l = (agrupar((itens || []).filter(it => it && !it.apagadoEm && it.tipo !== 'nota' && !it.feito), hoje).atrasada) || []; if (!l.length) return [];
  const desde = menor(l.map(it => it.data)); const atraso = diasEntre(desde, hoje);
  return [{ id: 'agenda', mod: 'gestao', tipo: 'agenda', titulo: 'Tarefas atrasadas na sua agenda', det: l.slice(0, 3).map(it => it.titulo).filter(Boolean).join(' · ') + (l.length > 3 ? ` · +${l.length - 3}` : ''), n: l.length, desde, prazo: desde, atraso, prio: l.some(it => it.prio === 'alta') ? 'alta' : prioPorAtraso(atraso), resp: 'Você', set: null, ir: 'gagenda' }];
}
// Itens da Conferência do cadastro (Administração): grav = 'bad' (corrigir) | 'warn' (conferir); 'neu' fica de fora.
export function pendCadastro({ itens }) {
  return (itens || []).filter(i => i && (i.grav === 'bad' || i.grav === 'warn')).map((i, k) => ({ id: `cad|${k}|${i.t}`, mod: 'administracao', tipo: 'cadastro', titulo: i.t, det: i.nomes && i.nomes.length ? plural(i.nomes.length, 'registro') : i.d || '', n: (i.nomes && i.nomes.length) || 1, desde: '', prazo: '', atraso: 0, prio: i.grav === 'bad' ? 'media' : 'baixa', resp: 'Administrador', set: null, ir: 'cfconf' }));
}

// ---- Junta, ordena, filtra e resume ----
export function ordenar(l) {
  return [...l].sort((a, b) => PRIO_ORD[a.prio] - PRIO_ORD[b.prio] || (b.atraso || 0) - (a.atraso || 0) || (b.n || 0) - (a.n || 0) || String(a.titulo).localeCompare(String(b.titulo), 'pt-BR'));
}
// f = { mod, prio, resp, q, atrasadas (só com atraso) }
export function filtrar(l, f = {}) {
  const q = String(f.q || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  return l.filter(x => (!f.mod || x.mod === f.mod) && (!f.prio || x.prio === f.prio) && (!f.resp || x.resp === f.resp) && (!f.atrasadas || x.atraso > 0)
    && (!q || `${x.titulo} ${x.det} ${x.resp}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().includes(q)));
}
// Números do topo: itens, registros (soma de n), atrasados e alta prioridade.
export function resumo(l) {
  return { itens: l.length, registros: l.reduce((s, x) => s + (x.n || 0), 0), atrasados: l.filter(x => x.atraso > 0).length, alta: l.filter(x => x.prio === 'alta').length, modulos: new Set(l.map(x => x.mod)).size };
}
// Contagem por módulo (itens e alta prioridade), na ordem de MODS_PEND.
export function contarPorModulo(l) {
  return Object.keys(MODS_PEND).map(mod => { const d = l.filter(x => x.mod === mod); return { mod, nome: MODS_PEND[mod], itens: d.length, registros: d.reduce((s, x) => s + (x.n || 0), 0), alta: d.filter(x => x.prio === 'alta').length }; }).filter(x => x.itens);
}
export const responsaveis = l => [...new Set(l.map(x => x.resp).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
// Linhas para o Excel.
export const linhasExcel = l => [['Prioridade', 'Módulo', 'Pendência', 'Detalhe', 'Quantidade', 'Desde', 'Prazo', 'Dias de atraso', 'Responsável'],
  ...l.map(x => [PRIO_NOME[x.prio] || x.prio, MODS_PEND[x.mod] || x.mod, x.titulo, x.det, x.n, x.desde ? `${x.desde.slice(8)}/${x.desde.slice(5, 7)}/${x.desde.slice(0, 4)}` : '', x.prazo ? `${x.prazo.slice(8)}/${x.prazo.slice(5, 7)}/${x.prazo.slice(0, 4)}` : '', x.atraso || 0, x.resp || ''])];
