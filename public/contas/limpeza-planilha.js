// Dikma Gestão — PLANILHA DE LIMPEZA POR UNIDADE (Indicadores › Atividades › Relatório fotográfico › Planilha Excel).
// Contas sem tela, as mesmas no navegador e nos testes do Node. A montagem do .xlsx fica em ui/excel-limpeza.js.
// O que está aqui: uma linha por atividade e dia do período (programada ou extra) com a situação marcada pelo líder,
// o motivo da não realização e a quantidade de fotos; uma linha por foto; e as contas do painel (as mesmas que as
// fórmulas da planilha fazem, para o arquivo já abrir com os números certos e para os testes).
import { add, weekOf, AREA_S } from './cal.js';
import { fotosDaCel } from './fotos.js';
import { motivoBase } from './justificativa.js';
import { linhaDoc, itensDaFoto, statusFoto, marcaDaFoto, ordemFotos, semanaISO, ehFeita, ms, doTipo } from './fotos-arquivo.js';

export const SIT_PLAN = Object.freeze({ R: 'Realizada', N: 'Não realizada', P: 'Pendente', E: 'Extra' });
export const TODAS_AREAS = 'Todas as áreas', TODAS_ROTAS = 'Todas as rotas';
export const SEM_ROTA = 'Sem rota';
const DIAS = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'];
export const diaDaSemana = d => DIAS[new Date(d + 'T12:00:00').getDay()];
export const nomeArea = a => AREA_S[a] || String(a || '');
const hora = v => { const t = ms(v); if (!t) return ''; const d = new Date(t); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const cmpRota = (a, b) => String(a).localeCompare(String(b), 'pt-BR', { numeric: true });

// Atividades do período (até hoje): [{ dia, semana, area, rota, local, ativ, tipo, sit, motivo, detalhe, fotos }].
// semanas: { id: doc } · plano: Map pid → { rota, local, ativ, tipo } · areas: só estas áreas (null = todas).
// A célula sem marcação de um dia que já passou (ou de hoje) é "Pendente".
export function linhasAtividades({ semanas, plano, de, ate, hoje, areas = null }) {
  const fim = ate < hoje ? ate : hoje; const out = [];
  for (const doc of Object.values(semanas || {})) {
    if (areas && !areas.includes(doc.area)) continue;
    if (add(doc.ini, 6) < de || doc.ini > fim) continue;
    for (let k = 0; k < 7; k++) {
      const dia = add(doc.ini, k); if (dia < de || dia > fim) continue;
      for (let i = 0; i < doc.ids.length; i++) {
        const c = linhaDoc(doc, i)[k]; if (!SIT_PLAN[c]) continue;
        const pid = doc.ids[i]; const p = plano && plano.get(pid); if (!p) continue;
        const m = c === 'N' ? String((doc.m && doc.m[pid + '|' + k]) || '').trim() : '';
        out.push({ dia, semana: semanaISO(dia), area: nomeArea(doc.area), rota: p.rota || SEM_ROTA, local: p.local || '', ativ: p.ativ || '', tipo: p.tipo || '', sit: c,
          motivo: c === 'N' ? motivoBase(m) || (m ? 'Outro' : 'Sem motivo informado') : '', detalhe: m, fotos: fotosDaCel(doc, pid, k) });
      }
    }
  }
  return out.sort((a, b) => cmp(a.dia, b.dia) || cmp(a.area, b.area) || cmpRota(a.rota, b.rota) || cmp(a.local, b.local) || cmp(a.ativ, b.ativ));
}

// Fotos das atividades do período (sem as da lixeira, sem Queda zero e OMs): uma linha por foto, com as atividades
// feitas que ela comprova. [{ dia, hora, area, rota, local, atividades, colab, marca }]
export function linhasFotos(fotos, { plano, semanas, de, ate, areas = null }) {
  const lista = doTipo(fotos, 'ativ').filter(f => statusFoto(f) !== 'lixeira' && f.dia >= de && f.dia <= ate && (!areas || areas.includes(f.area)));
  const porCel = new Map();
  for (const f of lista) { const k = f.dia + '#' + (f.refs || []).join(','); if (!porCel.has(k)) porCel.set(k, []); porCel.get(k).push(f); }
  const out = [];
  for (const f of lista) {
    const itens = itensDaFoto(f, { plano, semanas }); const feitas = itens.filter(x => ehFeita(x.sit));
    const usar = feitas.length ? feitas : itens;
    const grupo = (porCel.get(f.dia + '#' + (f.refs || []).join(',')) || [f]).slice().sort(ordemFotos);
    out.push({ dia: f.dia, hora: hora(f.at), area: nomeArea(f.area), rota: (usar[0] && usar[0].rota) || f.rota || SEM_ROTA,
      local: [...new Set(usar.map(x => x.local).filter(Boolean))].join(' · ') || f.local || '',
      atividades: usar.map(x => x.ativ).filter(Boolean).join('; ') || f.ativ || '', feita: feitas.length > 0,
      colab: f.porNome || '', marca: marcaDaFoto(f, grupo) });
  }
  return out.sort((a, b) => cmp(a.dia, b.dia) || cmp(a.hora, b.hora) || cmp(a.area, b.area) || cmpRota(a.rota, b.rota));
}

// Contas do painel para um filtro (área e rota com os nomes da planilha; vazio = todas).
// prog = programadas (R + N + P) · cumpr = R / prog · pctFoto = feitas (R + E) com foto / feitas.
export function contar(linhas, { area = '', rota = '' } = {}, fotos = null) {
  const c = { prog: 0, R: 0, N: 0, P: 0, E: 0, feitas: 0, comFoto: 0 };
  for (const l of linhas || []) {
    if ((area && l.area !== area) || (rota && l.rota !== rota)) continue;
    c[l.sit]++; if (l.sit !== 'E') c.prog++;
    if (ehFeita(l.sit)) { c.feitas++; if (l.fotos > 0) c.comFoto++; }
  }
  c.cumpr = c.prog ? c.R / c.prog : null;
  c.pctFoto = c.feitas ? c.comFoto / c.feitas : null;
  if (fotos) c.fotos = fotos.filter(f => (!area || f.area === area) && (!rota || f.rota === rota)).length;
  return c;
}

// Listas do painel: áreas (na ordem do conjunto), rotas (área + rota), dias do período, motivos.
// areasConj: os nomes das áreas do conjunto (para aparecerem mesmo sem atividade no período).
export function listasPainel(linhas, { areasConj = [], de, ate, hoje }) {
  const areas = [...new Set([...areasConj.map(nomeArea), ...linhas.map(l => l.area)])];
  const rotasPar = new Map();
  for (const l of linhas) { const k = l.area + '|' + l.rota; if (!rotasPar.has(k)) rotasPar.set(k, { area: l.area, rota: l.rota }); }
  const rotas = [...rotasPar.values()].sort((a, b) => areas.indexOf(a.area) - areas.indexOf(b.area) || cmpRota(a.rota, b.rota));
  const nomesRota = [...new Set(rotas.map(r => r.rota))].sort(cmpRota);
  const fim = ate < hoje ? ate : hoje; const dias = [];
  for (let d = de; d <= fim && dias.length < 100; d = add(d, 1)) dias.push(d);
  const motivos = [...new Set(linhas.filter(l => l.sit === 'N').map(l => l.motivo))].sort((a, b) => cmp(a === 'Sem motivo informado' ? 1 : 0, b === 'Sem motivo informado' ? 1 : 0) || cmp(a, b));
  return { areas, rotas, nomesRota, dias, motivos };
}

// Períodos que a janela oferece: semana atual, semana passada, mês atual e mês passado (o mês vai até hoje).
export function periodosPlanilha(hoje) {
  const semIni = weekOf(hoje); const mesIni = hoje.slice(0, 8) + '01';
  const mesAntIni = add(mesIni, -1).slice(0, 8) + '01';
  return [
    { id: 'sem', nome: 'Esta semana', de: semIni, ate: add(semIni, 6) },
    { id: 'ant', nome: 'Semana passada', de: add(semIni, -7), ate: add(semIni, -1) },
    { id: 'mes', nome: 'Este mês', de: mesIni, ate: add(add(mesIni, 31).slice(0, 8) + '01', -1) },
    { id: 'mant', nome: 'Mês passado', de: mesAntIni, ate: add(mesIni, -1) }
  ];
}
// Data no número de série do Excel (dias desde 30/12/1899).
export const serialExcel = d => Math.round((Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) - Date.UTC(1899, 11, 30)) / 864e5);
