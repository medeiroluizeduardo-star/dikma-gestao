// Indicadores › Atividades: a planilha (Excel) do período que está na tela, no padrão dos relatórios (ui/excel-relatorio.js).
// Sem tela: recebe as semanas do período e devolve o "rel" (Painel com números e gráficos + abas organizadas).
// As contas são as mesmas do painel (calc/atividades.js › stats): eficiência = realizadas ÷ programadas até hoje.
import { AREA_S, DAYS, add, ddmm, pd } from './cal.js';
import { motivoBase } from './justificativa.js';
import { partesFP } from './fora-prog.js';

const pctN = (a, b) => (b ? Math.round(a / b * 100) : null);
const diaSem = dt => DAYS[(pd(dt).getDay() + 6) % 7];
const nomeDia = dt => diaSem(dt).charAt(0) + diaSem(dt).slice(1).toLowerCase();
const vazioC = () => ({ prog: 0, R: 0, N: 0, A: 0, P: 0, E: 0, FP: 0, progHoje: 0, Rhoje: 0 });
const efic = x => pctN(x.Rhoje, x.progHoje);
const SEM_JUST = 'Sem justificativa';
const OUTRAS = 'Outras justificativas (escritas)';
// Cores das situações, as mesmas da tela (estilo.css: --st-real, --st-nreal, --st-atr).
export const COR_SIT = { R: '1E8A4C', N: 'D23B3B', A: 'B98200' };

// o = { semanas: [doc], plano: pid → { rota, local, ativ }, hoje, tipo: 'semana'|'mes', nome (ex.: 'Novembro 2026'),
//       area ('TODAS' ou a área), conjunto (nome do conjunto), semanasDoMes: [{ ini, nome }], fotos: { total, comFoto, semFoto, desde },
//       fotosDaCel: (doc, pid, k) → nº de fotos, anterior: eficiência do período anterior (ou null), meta: meta da eficiência, gerado }
export function relatorioAtividades(o) {
  const { semanas, plano, hoje, area } = o;
  const tot = vazioC(); const porArea = new Map(); const porRota = new Map(); const porDia = new Map(); const porSem = new Map();
  const causas = {}; const naoFeitas = []; const fora = []; const locais = new Map();
  const soma = (m, k, base) => { if (!m.has(k)) m.set(k, { ...vazioC(), ...base }); return m.get(k); };
  for (const doc of semanas) {
    for (let i = 0; i < doc.ids.length; i++) {
      const pid = doc.ids[i]; const p = plano(pid); if (!p) continue;
      const str = doc.d[i];
      for (let k = 0; k < 7; k++) {
        const c = str[k]; if (c === '_' || c == null) continue;
        const dt = add(doc.ini, k);
        const alvos = [tot, soma(porArea, doc.area, { area: doc.area }), soma(porRota, doc.area + '|' + p.rota, { area: doc.area, rota: p.rota }), soma(porDia, dt, { dt }), soma(porSem, doc.ini, { ini: doc.ini })];
        const linhaBase = () => [ddmm(dt) + '/' + dt.slice(0, 4), nomeDia(dt), AREA_S[doc.area] || doc.area, p.rota || '', p.local || '', p.ativ || ''];
        const fotos = () => (o.fotosDaCel ? o.fotosDaCel(doc, pid, k) || 0 : null);
        if (c === 'E') { alvos.forEach(x => { x.E++; }); fora.push([...linhaBase(), 'Extra (fora do plano)', '', '', '', fotos()]); continue; }
        const fpv = doc.fp && doc.fp[pid + '|' + k]; const fp = !!fpv;
        alvos.forEach(x => { x.prog++; if (dt <= hoje) x.progHoje++; if (fp) x.FP++; });
        if (fp) { const d = partesFP(fpv); fora.push([...linhaBase(), c === 'R' ? 'Incluída · realizada' : c === 'N' ? 'Incluída · não realizada' : 'Incluída · a fazer', d.motivo + (d.urg ? ' (urgente)' : ''), d.quem, d.obs, fotos()]); }
        let sit = '';
        if (c === 'R') alvos.forEach(x => { x.R++; if (dt <= hoje) x.Rhoje++; });
        else if (c === 'N') { alvos.forEach(x => { x.N++; }); sit = 'Não realizada'; }
        else if (dt < hoje) { alvos.forEach(x => { x.A++; }); sit = 'Atrasada'; } else alvos.forEach(x => { x.P++; });
        // Locais: previstas até hoje (feitas ÷ previstas), igual a "Locais que pedem atenção".
        if (dt <= hoje) {
          const local = String(p.local || '').trim() || 'Sem local';
          const l = soma(locais, `${doc.area}|${p.rota}|${local.toUpperCase()}`, { area: doc.area, rota: p.rota, local });
          l.prev = (l.prev || 0) + 1; if (c === 'R') l.feitas = (l.feitas || 0) + 1; else if (c === 'N') l.nao = (l.nao || 0) + 1; else l.pend = (l.pend || 0) + 1;
        }
        if (sit) {
          const m = c === 'N' ? String((doc.m && doc.m[pid + '|' + k]) || '').trim() : '';
          if (c === 'N') { const ca = m ? motivoBase(m) || OUTRAS : SEM_JUST; causas[ca] = (causas[ca] || 0) + 1; }
          naoFeitas.push([...linhaBase(), sit, c === 'N' ? m || SEM_JUST : 'Dia passou sem apontamento', fotos()]);
        }
      }
    }
  }
  const ehSem = o.tipo === 'semana'; const todas = area === 'TODAS';
  const nomeArea = todas ? 'Todas as áreas' : AREA_S[area] || area;
  const cNum = (t, fmt = 'int') => ({ t, fmt });
  const colsSit = [cNum('Programadas'), cNum('Realizadas'), cNum('Não realizadas'), cNum('Atrasadas'), cNum('Extras'), cNum('Eficiência até hoje', 'pct')];
  const valSit = x => [x.prog, x.R, x.N, x.A, x.E, efic(x)];
  const totSit = ['Total', ...valSit(tot)];
  const vazio = `Nenhuma programação ${ehSem ? 'nesta semana' : 'neste mês'}.`;
  const tabs = [];
  // Áreas e rotas
  const areasOrd = [...porArea.values()].sort((a, b) => (AREA_S[a.area] || a.area).localeCompare(AREA_S[b.area] || b.area));
  if (todas) tabs.push({ id: 'area', titulo: 'Resultado por área', sub: 'Eficiência = realizadas ÷ programadas até hoje', aba: 'Áreas e rotas', cols: [{ t: 'Área' }, ...colsSit], linhas: areasOrd.map(x => [AREA_S[x.area] || x.area, ...valSit(x)]), total: totSit, vazio });
  const rotasOrd = [...porRota.values()].filter(x => x.prog || x.E).sort((a, b) => (AREA_S[a.area] || '').localeCompare(AREA_S[b.area] || '') || String(a.rota).localeCompare(String(b.rota), 'pt-BR', { numeric: true }));
  tabs.push({ id: 'rota', titulo: 'Resultado por rota', sub: todas ? 'Todas as rotas do período, por área' : nomeArea, aba: 'Áreas e rotas', lista: true, filtro: true,
    cols: [{ t: 'Rota' }, { t: 'Área' }, ...colsSit], linhas: rotasOrd.map(x => [x.rota, AREA_S[x.area] || x.area, ...valSit(x)]), total: ['Total', '', ...valSit(tot)], vazio });
  // Evolução: semana a semana (no mês) e dia a dia
  if (!ehSem) {
    const nomes = new Map((o.semanasDoMes || []).map(s => [s.ini, s.nome]));
    const sems = [...porSem.values()].sort((a, b) => a.ini.localeCompare(b.ini));
    tabs.push({ id: 'sem', titulo: 'Semana a semana', sub: o.nome, aba: 'Evolução', cols: [{ t: 'Semana' }, ...colsSit],
      linhas: sems.map(x => [nomes.get(x.ini) || `${ddmm(x.ini)} a ${ddmm(add(x.ini, 6))}`, ...valSit(x)]), total: totSit, vazio });
  }
  const dias = [...porDia.values()].sort((a, b) => a.dt.localeCompare(b.dt));
  tabs.push({ id: 'dia', titulo: 'Dia a dia', sub: 'Eficiência do dia = realizadas ÷ programadas (só dias que já chegaram)', aba: 'Evolução',
    cols: [{ t: 'Dia' }, cNum('Programadas'), cNum('Realizadas'), cNum('Não realizadas'), cNum('Atrasadas'), cNum('A fazer'), cNum('Extras'), cNum('Eficiência', 'pct')],
    linhas: dias.map(x => [`${nomeDia(x.dt)} ${ddmm(x.dt)}`, x.prog, x.R, x.N, x.A, x.P, x.E, x.dt <= hoje ? pctN(x.R, x.prog) : null]),
    total: ['Total', tot.prog, tot.R, tot.N, tot.A, tot.P, tot.E, efic(tot)], vazio });
  // Situação e causas
  const sitAte = tot.Rhoje + tot.N + tot.A;
  tabs.push({ id: 'sit', titulo: 'Situação das atividades programadas até hoje', aba: 'Situação e causas', cols: [{ t: 'Situação' }, cNum('Atividades'), cNum('% do total', 'pct')],
    linhas: sitAte ? [['Realizadas', tot.Rhoje, pctN(tot.Rhoje, sitAte)], ['Não realizadas', tot.N, pctN(tot.N, sitAte)], ['Atrasadas (sem apontamento)', tot.A, pctN(tot.A, sitAte)]] : [],
    total: ['Total', sitAte, sitAte ? 100 : null], vazio });
  const cs = Object.entries(causas).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  tabs.push({ id: 'causa', titulo: 'Por que não foi feito', sub: 'Causas das não realizadas (justificativa do líder)', aba: 'Situação e causas', cols: [{ t: 'Causa' }, cNum('Não realizadas'), cNum('% das não realizadas', 'pct')],
    linhas: cs.map(([c, n]) => [c, n, pctN(n, tot.N)]), total: cs.length ? ['Total', tot.N, 100] : null, vazio: 'Nenhuma não realizada no período.' });
  // Locais
  const ls = [...locais.values()].map(x => ({ ...x, feitas: x.feitas || 0, nao: x.nao || 0, pend: x.pend || 0, pct: pctN(x.feitas || 0, x.prev) }))
    .sort((a, b) => a.pct - b.pct || b.prev - a.prev || a.local.localeCompare(b.local));
  tabs.push({ id: 'local', titulo: 'Execução por local / equipamento', sub: 'Execução = feitas ÷ previstas até hoje · menor execução primeiro', aba: 'Locais', lista: true,
    cols: [{ t: 'Local / equipamento' }, { t: 'Rota' }, { t: 'Área' }, cNum('Previstas'), cNum('Feitas'), cNum('Não feitas'), cNum('Atrasadas'), cNum('Execução', 'pct')],
    linhas: ls.map(x => [x.local, x.rota, AREA_S[x.area] || x.area, x.prev, x.feitas, x.nao, x.pend, x.pct]), vazio: 'Nada previsto até hoje no período.' });
  // Listas
  const colsLista = [{ t: 'Data' }, { t: 'Dia' }, { t: 'Área' }, { t: 'Rota' }, { t: 'Local' }, { t: 'Atividade' }];
  const ord = (a, b) => a[0].slice(6).localeCompare(b[0].slice(6)) || a[0].slice(3, 5).localeCompare(b[0].slice(3, 5)) || a[0].localeCompare(b[0]) || a[2].localeCompare(b[2]) || a[3].localeCompare(b[3], 'pt-BR', { numeric: true });
  tabs.push({ id: 'nf', titulo: 'Não realizadas e atrasadas', aba: 'Não realizadas', lista: true, cols: [...colsLista, { t: 'Situação' }, { t: 'Justificativa' }, cNum('Fotos')], linhas: naoFeitas.sort(ord), vazio: 'Nenhuma atividade não realizada ou atrasada no período.' });
  tabs.push({ id: 'fora', titulo: 'Fora da programação', aba: 'Fora da programação', lista: true, cols: [...colsLista, { t: 'Tipo' }, { t: 'Motivo' }, { t: 'Quem pediu' }, { t: 'O que fazer' }, cNum('Fotos')], linhas: fora.sort(ord), vazio: 'Nenhuma atividade fora da programação no período.' });

  const f = o.fotos || {}; const pf = f.total ? pctN(f.comFoto, f.total) : null;
  const ef = efic(tot);
  const detEf = [`${tot.Rhoje} realizadas de ${tot.progHoje} programadas até ${ddmm(hoje)}`, o.meta != null ? `meta ${o.meta}%` : '', o.anterior != null ? `${ehSem ? 'semana' : 'mês'} anterior: ${o.anterior}%` : ''].filter(Boolean).join(' · ');
  const kpis = [
    { rot: 'Eficiência até hoje', v: ef, fmt: 'pct', det: detEf },
    { rot: 'Programadas', v: tot.prog, det: ehSem ? 'na semana' : 'no mês' },
    { rot: 'Realizadas', v: tot.R, det: tot.prog ? `${pctN(tot.R, tot.prog)}% do período` : '' },
    { rot: 'Não realizadas', v: tot.N, det: tot.progHoje ? `${pctN(tot.N, tot.progHoje)}% das programadas até hoje` : '' },
    { rot: 'Atrasadas', v: tot.A, det: 'o dia passou sem apontamento' },
    { rot: 'Fora da programação', v: tot.FP + tot.E, det: `${tot.E} extras e ${tot.FP} incluídas pela supervisão` },
    { rot: 'Atividades com foto', v: pf, fmt: 'pct', det: f.total ? `${f.comFoto} de ${f.total} realizadas/extras${f.semFoto ? ` · ${f.semFoto} sem foto` : ''}` : 'nada no período' }
  ];
  const graficos = [
    { tipo: 'coluna', titulo: `Realizadas, não realizadas e atrasadas por dia · ${o.nome}`, tabela: 'dia', series: [2, 3, 4], cores: [COR_SIT.R, COR_SIT.N, COR_SIT.A], largo: true },
    todas ? { tipo: 'barra', titulo: 'Eficiência por área', tabela: 'area', series: [6] } : { tipo: 'barra', titulo: 'Eficiência por rota', tabela: 'rota', series: [7], max: 15 },
    { tipo: 'rosca', titulo: 'Situação até hoje', tabela: 'sit', series: [1], cores: [COR_SIT.R, COR_SIT.N, COR_SIT.A] },
    ...(ehSem ? [] : [{ tipo: 'coluna', titulo: 'Eficiência por semana', tabela: 'sem', series: [6] }]),
    { tipo: 'barra', titulo: 'Principais causas das não realizadas', tabela: 'causa', series: [1], max: 8, cores: [COR_SIT.N] }
  ];
  return {
    titulo: `Indicadores de atividades · ${o.nome}`,
    meta: [o.conjunto || '', `Área: ${nomeArea}`, `${ehSem ? 'Semana' : 'Mês'}: ${o.nome}`, o.gerado ? `Gerado em: ${o.gerado}` : ''].filter(Boolean),
    kpis, tabelas: tabs, graficos
  };
}
