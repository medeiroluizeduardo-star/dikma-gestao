// Indicadores › "Pontos de atenção" (29/12/2026): os desvios, pendências e pontos críticos de cada aba, achados sozinhos
// a partir dos números que a tela já calculou (nenhuma leitura a mais no banco). Sem tela: usado pelas abas dos
// Indicadores (telas/*.js) e pelos testes (testes/ind-atencao.test.mjs).
// Cada ponto: { s: 'critico' | 'atencao' | 'info', t: 'o que aconteceu', d: 'detalhe (opcional)', go: 'aba para abrir (opcional)' }.
import { IND_CONTRATO, metaDe, naMeta, textoMeta, fmtNum } from './contrato.js';

const PESO = { critico: 0, atencao: 1, info: 2 };
const fin = v => v !== null && v !== '' && v !== undefined && Number.isFinite(Number(v));
const pl = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const n1 = v => (Math.round(Number(v) * 10) / 10).toLocaleString('pt-BR');
// Junta nomes: "A, B e mais 3".
export const listaCurta = (nomes, max = 3) => (nomes.length <= max ? nomes.join(', ') : `${nomes.slice(0, max).join(', ')} e mais ${nomes.length - max}`);
// Críticos primeiro, depois atenção e informação (na ordem em que foram achados dentro de cada nível).
export const ordenarPontos = l => l.map((p, i) => ({ p, i })).sort((a, b) => (PESO[a.p.s] ?? 3) - (PESO[b.p.s] ?? 3) || a.i - b.i).map(x => x.p);
// Resumo do topo: "2 críticos · 1 de atenção".
export function contarPontos(l) {
  const c = l.filter(p => p.s === 'critico').length, a = l.filter(p => p.s === 'atencao').length;
  return { criticos: c, atencao: a, info: l.length - c - a };
}

// Tendência ruim: os últimos 3 valores andando para o lado errado 2 vezes seguidas (dir 1 = maior é melhor).
export function piorandoSeguido(vals, dir) {
  const v = vals.filter(fin).map(Number).slice(-3);
  if (v.length < 3) return false;
  return dir > 0 ? v[2] < v[1] && v[1] < v[0] : v[2] > v[1] && v[1] > v[0];
}

/* ---------- Visão geral: os 8 indicadores do contrato ---------- */
// vals: { k: valor do mês } · series: { k: [valores dos meses, o mais antigo primeiro, o último é o mês da tela] }
// passado: o mês já acabou (ICCC/ICCP sem valor viram pendência) · editaMetas: quem pode informar.
/** @param {any} [o] */
export function atencaoContrato({ vals = {}, series = {}, cfg = {}, passado = false, editaMetas = false } = {}) {
  const out = [];
  for (const i of IND_CONTRATO) {
    const v = vals[i.k]; const meta = metaDe(cfg, i.k); const ok = naMeta(cfg, i.k, v);
    const uni = i.u === '%' ? ' p.p.' : i.u === 'h' ? ' h' : '';
    if (ok === false) {
      const d = Math.abs(Number(v) - meta);
      out.push({ s: 'critico', t: `${i.nome} fora da meta: ${fmtNum(v)}${i.u === '%' ? '%' : ' ' + i.u}`, d: i.u === 'quedas' && meta === 0 ? 'Meta: nenhuma queda no mês' : `Meta ${textoMeta(cfg, i.k)} · ${n1(d)}${uni || (d === 1 ? ' queda' : ' quedas')} além do limite`, go: i.aba });
    } else if (ok === true && meta && i.u !== 'quedas') {
      // Perto do limite: a menos de 10% da meta (só para quem já está dentro).
      const folga = i.dir < 0 ? (meta - Number(v)) / meta : (Number(v) - meta) / meta;
      if (folga < 0.1 && folga >= 0) out.push({ s: 'atencao', t: `${i.nome} perto do limite: ${fmtNum(v)}${i.u === '%' ? '%' : ' ' + i.u}`, d: `Meta ${textoMeta(cfg, i.k)}`, go: i.aba });
    }
    if (piorandoSeguido(series[i.k] || [], i.dir)) out.push({ s: 'atencao', t: `${i.nome} piorando há 2 meses seguidos`, d: (series[i.k] || []).filter(fin).slice(-3).map(fmtNum).join(' → '), go: i.aba });
    if (i.fonte === 'm' && passado && !fin(v)) out.push({ s: 'info', t: `${i.nome} do mês ainda sem valor`, d: editaMetas ? 'Feche a Medição do mês ou informe em Metas e valores.' : 'Aguardando o fechamento da Medição ou o Gestor dos Indicadores.' });
  }
  return ordenarPontos(out);
}

/* ---------- Atividades: planejado x realizado ---------- */
// ef/efAnt: eficiência até hoje (%) no período e no anterior · meta: meta de eficiência · A: atrasadas · rotas: [{ rota, ef, A, prog }]
// fotos: { total, semFoto } · pend: apontamentos aguardando aprovação · dev: devolvidos · causas: [[causa, n]] · naoReal: total de não realizadas
/** @param {any} [o] */
export function atencaoAtividades({ ef, efAnt = null, meta = 90, prog = 0, A = 0, rotas = [], fotos = null, pend = 0, dev = 0, causas = [], naoReal = 0 } = {}) {
  const out = [];
  if (!prog) return out;
  if (fin(ef) && ef < meta) out.push({ s: 'critico', t: `Eficiência de ${ef}% abaixo da meta de ${meta}%`, d: `Faltam ${meta - ef} pontos para a meta` });
  if (fin(ef) && fin(efAnt) && efAnt - ef >= 5) out.push({ s: 'atencao', t: `Eficiência caiu ${efAnt - ef} pontos`, d: `Era ${efAnt}% no período anterior` });
  if (A) out.push({ s: A >= 10 ? 'critico' : 'atencao', t: `${pl(A, 'atividade atrasada', 'atividades atrasadas')}`, d: 'O dia passou e ninguém apontou', go: 'apontar' });
  const baixas = rotas.filter(r => r.prog && fin(r.ef) && r.ef < 70).sort((a, b) => a.ef - b.ef);
  if (baixas.length) out.push({ s: 'atencao', t: `${pl(baixas.length, 'rota abaixo de 70%', 'rotas abaixo de 70%')} de eficiência`, d: listaCurta(baixas.map(r => `${r.rota} (${r.ef}%)`)) });
  if (fotos && fotos.total && fotos.semFoto) {
    const p = Math.round((fotos.total - fotos.semFoto) / fotos.total * 100);
    if (p < 95) out.push({ s: p < 80 ? 'critico' : 'atencao', t: `${pl(fotos.semFoto, 'atividade feita sem foto', 'atividades feitas sem foto')}`, d: `${p}% das realizadas têm foto` });
  }
  if (dev) out.push({ s: 'atencao', t: `${pl(dev, 'apontamento devolvido', 'apontamentos devolvidos')} ao líder`, d: 'Esperando a correção do líder', go: 'apontar', apper: 'aprov' });
  if (pend) out.push({ s: 'info', t: `${pl(pend, 'apontamento aguardando', 'apontamentos aguardando')} aprovação`, d: 'Já contam nos números, com o selo "aguardando"', go: 'apontar', apper: 'aprov' });
  const top = [...causas].sort((a, b) => b[1] - a[1])[0];
  if (top && naoReal && top[1] / naoReal >= 0.3 && naoReal >= 3) out.push({ s: 'info', t: `Principal causa de não realizar: ${top[0]}`, d: `${Math.round(top[1] / naoReal * 100)}% das não realizadas` });
  return ordenarPontos(out);
}

/* ---------- Equipamentos ---------- */
// k: números do mês (eqcalc.mes) · sm: semáforo (1 na meta, 2 perto, 3 fora) · M: metas · eqs: [{ id, disp, reincidente }]
const NOME_EQ = { disp: 'Disponibilidade física', efet: 'Efetividade', aprov: 'Aproveitamento da janela', mttr: 'MTTR (tempo médio de reparo)', mtbf: 'MTBF (horas entre falhas)', semlib: 'Paradas sem liberação', parop: 'Paradas do operador', nota: 'Nota média da equipe' };
/** @param {any} [o] */
export function atencaoEquip({ k = {}, sm = {}, M = {}, eqs = [] } = {}) {
  const out = [];
  if (!k.aloc && !k.nPar) return out;
  const fora = Object.keys(NOME_EQ).filter(x => sm[x] === 3), perto = Object.keys(NOME_EQ).filter(x => sm[x] === 2);
  if (fora.length) out.push({ s: 'critico', t: `${pl(fora.length, 'indicador fora da meta', 'indicadores fora da meta')}`, d: listaCurta(fora.map(x => NOME_EQ[x]), 4) });
  if (perto.length) out.push({ s: 'atencao', t: `${pl(perto.length, 'indicador perto do limite', 'indicadores perto do limite')}`, d: listaCurta(perto.map(x => NOME_EQ[x]), 4) });
  const baixo = eqs.filter(e => fin(e.disp) && fin(M.disp) && e.disp < M.disp).sort((a, b) => a.disp - b.disp);
  if (baixo.length) out.push({ s: 'atencao', t: `${pl(baixo.length, 'equipamento abaixo', 'equipamentos abaixo')} da meta de disponibilidade`, d: listaCurta(baixo.map(e => `${e.id} (${n1(e.disp * 100)}%)`)) });
  const rein = eqs.filter(e => e.reincidente);
  if (rein.length) out.push({ s: 'critico', t: `${pl(rein.length, 'equipamento com falha repetida', 'equipamentos com falha repetida')}`, d: listaCurta(rein.map(e => e.id)), go: 'elanc' });
  if (k.semLib) out.push({ s: 'atencao', t: `${pl(k.semLib, 'parada sem liberação', 'paradas sem liberação')}`, d: 'Falta informar a hora em que o equipamento voltou', go: 'elanc' });
  if (k.pendentes) out.push({ s: 'info', t: `${pl(k.pendentes, 'avaliação pendente', 'avaliações pendentes')} da equipe`, d: 'Operadores sem nota no mês', go: 'eaval' });
  return ordenarPontos(out);
}

/* ---------- Queda zero ---------- */
// r: resumo do mês (resumoQZ) · ant: resumo do mês anterior (null se não lido) · meta: meta de quedas (0)
/** @param {any} [o] */
export function atencaoQZ({ r = {}, ant = null, meta = 0 } = {}) {
  const out = [];
  if (!r.n) return out;
  if (r.n > meta) out.push({ s: 'critico', t: `${pl(r.n, 'queda lançada', 'quedas lançadas')} no mês`, d: `Meta: ${meta === 0 ? 'nenhuma queda' : `até ${meta}`}` });
  if (ant && ant.total > 0 && r.total > ant.total * 1.1) out.push({ s: 'atencao', t: `Material recolhido subiu ${Math.round((r.total / ant.total - 1) * 100)}% em relação ao mês anterior`, d: '' });
  const NI = 'Não informado';
  const loc = (r.porLocal || []).filter(x => x[0] !== NI && (x[2] || 0) >= 3).sort((a, b) => b[2] - a[2]).slice(0, 3);
  if (loc.length) out.push({ s: 'atencao', t: `${pl(loc.length, 'local com queda repetida', 'locais com queda repetida')} (3 vezes ou mais)`, d: listaCurta(loc.map(x => `${x[0]} (${x[2]}×)`)) });
  const mot = (r.porMotivo || []).filter(x => x[0] !== NI).sort((a, b) => b[2] - a[2])[0];
  if (mot && r.n >= 3 && (mot[2] || 0) / r.n >= 0.4) out.push({ s: 'info', t: `Principal motivo: ${mot[0]}`, d: `${Math.round(mot[2] / r.n * 100)}% dos lançamentos` });
  return ordenarPontos(out);
}

/* ---------- OMs ---------- */
// a: números do mês (painelOms().atual) · pendDocs: OMs dos próximos 7 dias com documentação pendente
/** @param {any} [o] */
export function atencaoOMs({ a = {}, pendDocs = 0 } = {}) {
  const out = [];
  if (a.atrasadas) out.push({ s: 'critico', t: `${pl(a.atrasadas, 'OM atrasada', 'OMs atrasadas')}`, d: 'Data prevista passou sem finalizar', go: 'oms' });
  if (fin(a.aderencia) && a.aderencia < 90) out.push({ s: a.aderencia < 70 ? 'critico' : 'atencao', t: `Aderência à programação em ${a.aderencia}%`, d: `${a.finalizadas || 0} de ${a.previstas || 0} previstas finalizadas` });
  if (fin(a.pctPrazo) && a.pctPrazo < 90) out.push({ s: 'atencao', t: `Só ${a.pctPrazo}% liberadas no prazo do cliente`, d: `${a.noPrazo || 0} de ${a.comPrazo || 0} liberadas` });
  if (pendDocs) out.push({ s: 'atencao', t: `${pl(pendDocs, 'OM dos próximos 7 dias', 'OMs dos próximos 7 dias')} com documentação pendente`, d: 'PT, APR, bloqueio…', go: 'oms' });
  if (a.doCliente) out.push({ s: 'info', t: `${pl(a.doCliente, 'recusa ou cancelamento', 'recusas e cancelamentos')} do cliente`, d: 'Veja os motivos no fim da página' });
  return ordenarPontos(out);
}

/* ---------- Segurança ---------- */
// p: painelSeg() do mês
/** @param {any} [o] */
export function atencaoSeg({ p = {} } = {}) {
  const out = [];
  if (p.vencidas) out.push({ s: 'critico', t: `${pl(p.vencidas, 'anomalia com prazo vencido', 'anomalias com prazo vencido')}`, d: 'Tratar ou reprogramar o prazo', go: 'sganom' });
  if (p.semResp) out.push({ s: 'atencao', t: `${pl(p.semResp, 'anomalia sem responsável', 'anomalias sem responsável')}`, d: 'Defina quem vai tratar', go: 'sganom' });
  if (p.prazo && fin(p.prazo.pct) && p.prazo.pct < 90) out.push({ s: p.prazo.pct < 70 ? 'critico' : 'atencao', t: `Só ${p.prazo.pct}% das anomalias tratadas no prazo`, d: `${p.prazo.noPrazo} de ${p.prazo.concluidas} concluídas` });
  const rep = (p.repetidos || []).slice(0, 3);
  if (rep.length) out.push({ s: 'atencao', t: `${pl((p.repetidos || []).length, 'desvio se repetindo', 'desvios se repetindo')} na mesma área`, d: listaCurta(rep.map(r => `${r.desvio} (${r.vezes}×)`)) });
  if (p.cartaoPendentes) out.push({ s: 'info', t: `${pl(p.cartaoPendentes, 'Cartão Amarelo aguardando', 'Cartões Amarelos aguardando')} validação`, d: '', go: 'sgcartao' });
  return ordenarPontos(out);
}

/* ---------- Frequência ---------- */
// pres: presença do período (0 a 1) · grupos: [{ nome, p, q }] · pessoas: [{ t: { ATR, FT, semJ } }]
/** @param {any} [o] */
export function atencaoFreq({ pres = null, grupos = [], pessoas = [], nomeGrupo = x => x } = {}) {
  const out = [];
  if (fin(pres) && pres > 0 && pres < 0.9) out.push({ s: 'critico', t: `Presença de ${n1(pres * 100)}% no período`, d: 'Abaixo de 90%' });
  const baixos = grupos.filter(g => g.q >= 5 && g.p / g.q < 0.85).sort((a, b) => a.p / a.q - b.p / b.q);
  if (baixos.length) out.push({ s: 'critico', t: `${pl(baixos.length, 'grupo com presença abaixo de 85%', 'grupos com presença abaixo de 85%')}`, d: listaCurta(baixos.map(g => `${nomeGrupo(g.nome)} (${n1(g.p / g.q * 100)}%)`)) });
  const atr = pessoas.filter(x => (x.t.ATR || 0) + (x.t.SA || 0) >= 3).length;
  if (atr) out.push({ s: 'atencao', t: `${pl(atr, 'pessoa com 3 ou mais atrasos', 'pessoas com 3 ou mais atrasos')} ou saídas antecipadas`, d: 'Veja a lista "Quem mais falta e atrasa"' });
  const ft = pessoas.filter(x => (x.t.FT || 0) >= 2).length;
  if (ft) out.push({ s: 'atencao', t: `${pl(ft, 'pessoa com 2 ou mais faltas', 'pessoas com 2 ou mais faltas')}`, d: '' });
  const semJ = pessoas.reduce((s, x) => s + (x.t.semJ || 0), 0);
  if (semJ) out.push({ s: 'atencao', t: `${pl(semJ, 'ocorrência sem justificativa', 'ocorrências sem justificativa')}`, d: 'Justificar em RH › Frequência', go: 'afreq' });
  return ordenarPontos(out);
}

/* ---------- Fichas de acompanhamento ---------- */
// velhas: aguardando assinatura há mais de 7 dias · aguard: todas aguardando · recusas: no período · integInc: ativos com
// integração incompleta · urgentes: alertas com prazo de até 3 dias (fim da experiência, integração) · disc: advertências e suspensões
/** @param {any} [o] */
export function atencaoFichas({ velhas = 0, aguard = 0, recusas = 0, integInc = 0, urgentes = 0, disc = 0 } = {}) {
  const out = [];
  if (urgentes) out.push({ s: 'critico', t: `${pl(urgentes, 'alerta com prazo', 'alertas com prazo')} de até 3 dias`, d: 'Fim da experiência ou integração vencendo · veja "Alertas"' });
  if (velhas) out.push({ s: 'critico', t: `${pl(velhas, 'ficha aguardando assinatura', 'fichas aguardando assinatura')} há mais de 7 dias`, d: `${aguard} aguardando no total`, go: 'gcolab' });
  else if (aguard) out.push({ s: 'atencao', t: `${pl(aguard, 'ficha aguardando assinatura', 'fichas aguardando assinatura')}`, d: 'Nenhuma há mais de 7 dias', go: 'gcolab' });
  if (recusas) out.push({ s: 'atencao', t: `${pl(recusas, 'recusa de assinatura', 'recusas de assinatura')} no período`, d: 'Registrar testemunhas na ficha', go: 'gcolab' });
  if (integInc) out.push({ s: 'atencao', t: `${pl(integInc, 'ativo com integração incompleta', 'ativos com integração incompleta')}`, d: 'Folha 1 da ficha', go: 'gcolab' });
  if (disc) out.push({ s: 'info', t: `${pl(disc, 'advertência ou suspensão', 'advertências e suspensões')} no período`, d: '' });
  return ordenarPontos(out);
}

/* ---------- Análises de equipamentos (evolução mês a mês) ---------- */
// rows: [{ m, k }] do mais antigo ao mais novo · M: metas · nAlertas: lançamentos com problema de consistência
/** @param {any} [o] */
export function atencaoEqAnal({ rows = [], M = {}, nAlertas = 0 } = {}) {
  const out = [];
  if (nAlertas) out.push({ s: nAlertas >= 10 ? 'critico' : 'atencao', t: `${pl(nAlertas, 'lançamento com problema', 'lançamentos com problema')} de consistência`, d: 'Corrija na lista "Alertas para corrigir"; eles distorcem os números', go: 'elanc' });
  const comAloc = rows.filter(r => r.k && r.k.aloc);
  const serie = f => comAloc.map(r => f(r.k));
  if (piorandoSeguido(serie(k => k.disp), 1)) out.push({ s: 'atencao', t: 'Disponibilidade caindo há 2 meses seguidos', d: serie(k => k.disp).slice(-3).map(v => n1(v * 100) + '%').join(' → ') });
  if (piorandoSeguido(serie(k => k.efet), 1)) out.push({ s: 'atencao', t: 'Efetividade caindo há 2 meses seguidos', d: serie(k => k.efet).slice(-3).map(v => n1(v * 100) + '%').join(' → ') });
  if (piorandoSeguido(serie(k => (k.parEq ? k.mttr : null)), -1)) out.push({ s: 'atencao', t: 'Tempo médio de reparo (MTTR) subindo há 2 meses seguidos', d: '' });
  const ult = comAloc[comAloc.length - 1];
  if (ult && fin(M.disp)) {
    const fora = comAloc.slice(-6).filter(r => r.k.disp < M.disp).length;
    if (fora >= 3) out.push({ s: 'critico', t: `Disponibilidade abaixo da meta em ${fora} dos últimos ${Math.min(6, comAloc.length)} meses`, d: `Meta ≥ ${n1(M.disp * 100)}%` });
  }
  return ordenarPontos(out);
}
