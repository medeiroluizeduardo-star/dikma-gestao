// Medição › Prévia por período (18/12/2026, pedido do Eduardo): consolida um período (semana, quinzena, mês ou datas
// escolhidas) a partir das mesmas contas da Medição do contrato (contas/medicao-contrato.js), para conferir com o cliente
// antes do fechamento. NÃO fecha o mês, não trava nada e não muda a medição oficial: só lê a grade de cada mês e soma os
// dias do período. Cada prévia gerada fica registrada (medPrevia/{id}) com código, período, quem gerou e a situação:
// Prévia (a primeira do período), Atualizada (gerada de novo) e Substituída (existe uma mais nova do mesmo período).
// Sem tela: usado por telas/medicao-previa.js e pelos testes.

export const TIPOS_PREVIA = { sem: 'Semanal', qui: 'Quinzenal', mes: 'Mensal', per: 'Personalizado' };
export const ST_PREVIA = { previa: 'Prévia', atualizada: 'Atualizada', substituida: 'Substituída' };
export const MAX_DIAS_PREVIA = 62;
const r2 = v => Math.round((Number(v) || 0) * 100) / 100;
const addDia = (dt, n) => { const d = new Date(dt + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const fimDoMes = dt => new Date(Date.UTC(+dt.slice(0, 4), +dt.slice(5, 7), 0)).toISOString().slice(0, 10);
const DATA = /^\d{4}-\d{2}-\d{2}$/;

// Data final sugerida para o tipo: semana = 7 dias, quinzena = 15 dias, mês = até o fim do mês da data inicial.
export function fimPadrao(tipo, ini) {
  if (!DATA.test(String(ini || ''))) return '';
  if (tipo === 'sem') return addDia(ini, 6);
  if (tipo === 'qui') return addDia(ini, 14);
  if (tipo === 'mes') return fimDoMes(ini);
  return ini;
}
// Início sugerido ao escolher o tipo: semana = a segunda-feira da semana de ontem; quinzena = dia 1 ou 16; mês = dia 1.
export function iniPadrao(tipo, ontem) {
  if (!DATA.test(String(ontem || ''))) return '';
  if (tipo === 'sem') { const w = new Date(ontem + 'T12:00:00Z').getUTCDay(); return addDia(ontem, -((w + 6) % 7)); }
  if (tipo === 'qui') return ontem.slice(0, 8) + (+ontem.slice(8, 10) >= 16 ? '16' : '01');
  if (tipo === 'mes') return ontem.slice(0, 8) + '01';
  return ontem;
}
// Meses (AAAA-MM) que o período toca, em ordem.
export function mesesDoPeriodo(ini, fim) {
  const out = []; if (!DATA.test(ini) || !DATA.test(fim) || fim < ini) return out;
  for (let m = ini.slice(0, 7); m <= fim.slice(0, 7);) { out.push(m); const y = +m.slice(0, 4), mm = +m.slice(5, 7); m = mm === 12 ? `${y + 1}-01` : `${y}-${String(mm + 1).padStart(2, '0')}`; }
  return out;
}
// Erro do período em texto ('' = ok). Só dias já fechados (até ontem), no máximo MAX_DIAS_PREVIA dias.
export function erroPeriodo(ini, fim, hoje) {
  if (!DATA.test(String(ini || '')) || !DATA.test(String(fim || ''))) return 'Escolha a data inicial e a data final.';
  if (fim < ini) return 'A data final é antes da inicial.';
  if (hoje && ini >= hoje) return 'O período precisa começar antes de hoje (a medição conta só os dias já terminados).';
  const n = Math.round((Date.parse(fim + 'T12:00:00Z') - Date.parse(ini + 'T12:00:00Z')) / 864e5) + 1;
  if (n > MAX_DIAS_PREVIA) return `Período muito longo: no máximo ${MAX_DIAS_PREVIA} dias.`;
  return '';
}

// Consolida um conjunto no período. xs = a conta da Medição do contrato (dadosConj) de cada mês do período, do mesmo
// conjunto. Soma só os dias entre ini e fim; os números de cada dia são exatamente os da grade do mês.
// Devolve { k, ini, fim, dias, funcoes, pes, equ, he, porDia, pend }.
export function consolidarPrevia(k, xs, ini, fim) {
  const noP = dt => dt >= ini && dt <= fim;
  const dias = [...new Set((xs || []).flatMap(x => (x && x.dias) || []).filter(noP))].sort();
  const fun = new Map(); const porDia = []; const pend = { prov: [], areas: 0, difs: 0, eq: 0, itens: [] };
  let eqP = 0, eqR = 0, eqG = 0, heD = 0, heN = 0;
  for (const x of xs || []) {
    if (!x) continue;
    const ds = x.dias.filter(noP); if (!ds.length) continue;
    for (const l of x.pes.linhas) {
      const f = fun.get(l.id) || { id: l.id, nome: l.nome, cont: r2((l.adm || 0) + (l.turno || 0)), prev: 0, real: 0 };
      for (const dt of ds) { f.prev += l.prev[dt] || 0; f.real += l.real[dt] || 0; }
      f.cont = r2((l.adm || 0) + (l.turno || 0)); fun.set(l.id, f);
    }
    for (const dt of ds) {
      const eP = (x.equ.tot.prev || {})[dt] || 0, eR = (x.equ.tot.real || {})[dt] || 0, eG = (x.equ.tot.gl || {})[dt] || 0;
      eqP += eP; eqR += eR; eqG += eG;
      heD += (x.he.diurnas.tot || {})[dt] || 0; heN += (x.he.noturnas.tot || {})[dt] || 0;
      porDia.push({ dt, prev: r2(x.pes.tot.prev[dt]), real: r2(x.pes.tot.real[dt]), eqPrev: r2(eP), eqReal: r2(eR) });
      const v = (x.val || {})[dt]; if (v && v.ok < v.tot) pend.prov.push(dt);
    }
    // Pendências e divergências do período (as mesmas da Conferência): áreas-dia sem validação do RH, diferenças
    // Frequência × ponto ainda sem decisão e equipamentos sem lançamento em dia útil.
    for (const a of x.areasDias || []) if (noP(a.dt) && a.st !== 'validado') { pend.areas++; pend.itens.push({ dt: a.dt, tipo: 'Área sem validação do RH', txt: a.area }); }
    for (const d of x.difsPonto || []) if (noP(d.dt) && !d.bate && !d.val) { pend.difs++; pend.itens.push({ dt: d.dt, tipo: 'Escala × ponto sem decisão', txt: `${d.nome} · escala ${d.escala || '—'} · ponto ${d.ponto || '—'}` }); }
    for (const e of x.eqAlerta || []) { const s = (e.semHoras || []).filter(noP); if (s.length) { pend.eq += s.length; pend.itens.push({ dt: s[0], tipo: 'Equipamento sem lançamento', txt: `${e.nome || e.tipo || e.id} · ${s.length} dia${s.length > 1 ? 's' : ''}` }); } }
  }
  const funcoes = [...fun.values()].map(f => ({ ...f, prev: r2(f.prev), real: r2(f.real), falta: r2(f.real - f.prev), pct: f.prev > 0 ? Math.round(f.real / f.prev * 1000) / 10 : null }))
    .filter(f => f.prev || f.real);
  const sP = r2(funcoes.reduce((s, f) => s + f.prev, 0)), sR = r2(funcoes.reduce((s, f) => s + f.real, 0));
  pend.itens.sort((a, b) => (a.dt < b.dt ? -1 : a.dt > b.dt ? 1 : 0));
  return {
    k, ini, fim, dias, funcoes, porDia,
    pes: { prev: sP, real: sR, falta: r2(sR - sP), idx: sP > 0 ? Math.round(sR / sP * 1000) / 10 : null },
    equ: { prev: r2(eqP), real: r2(eqR), gl: r2(eqG), pct: eqP > 0 ? Math.round(eqR / eqP * 1000) / 10 : null },
    he: { d: r2(heD), n: r2(heN) },
    pend: { prov: pend.prov, areas: pend.areas, difs: pend.difs, eq: pend.eq, total: pend.areas + pend.difs + pend.eq, itens: pend.itens.slice(0, 60), mais: Math.max(0, pend.itens.length - 60) }
  };
}

// Código da prévia: PV-<conjunto>-<AAMMDD>-<HHMM> (C = Coqueria, os dois; P = Pátio; B = Bateria) e a hora local em que foi gerada.
export function codigoPrevia(k, agora) {
  const s = String(agora || ''); const l = { coq: 'C', patio: 'P', bateria: 'B' }[k] || 'X';
  return `PV-${l}-${s.slice(2, 4)}${s.slice(5, 7)}${s.slice(8, 10)}-${s.slice(11, 13)}${s.slice(14, 16)}`;
}
// Situação da nova prévia e as anteriores do mesmo conjunto e período que passam a "Substituída".
// lista = prévias já gravadas [{ id, k, ini, fim, st, ver }].
export function novaVersao(lista, k, ini, fim) {
  const mesmas = (lista || []).filter(p => p && p.k === k && p.ini === ini && p.fim === fim);
  const ver = mesmas.reduce((m, p) => Math.max(m, Number(p.ver) || 1), 0) + 1;
  return { st: mesmas.length ? 'atualizada' : 'previa', ver, substituir: mesmas.filter(p => p.st !== 'substituida').map(p => p.id) };
}
