// Dikma Gestão — Indicadores › Equipamentos: relatório do mês para o Excel (ui/excel-relatorio.js), sem tela.
// Tudo numa aba só (umaAba): cabeçalho com a marca, os números com meta e situação (comparados ao mês anterior),
// os gráficos e, embaixo, as tabelas: dia a dia, equipamentos, causas, operadores e a lista de paradas.
//
// relatorioEquip({ atual, anterior, metas, semaforo, nome, conjunto, gerado, quem })
//   atual/anterior: o que eqcalc.js › mes() devolve ({ k, pars, ops, rk }); semaforo: eqcalc.js › semaforo(atual.k)

const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const ddmm = d => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const nomeDia = d => DIAS[new Date(d + 'T12:00:00').getDay()];
const r1 = v => Math.round((v || 0) * 10) / 10;
const r2 = v => Math.round((v || 0) * 100) / 100;
const p1 = v => r1((v || 0) * 100); // fração → porcentagem com uma casa
const txtPc = v => `${p1(v).toLocaleString('pt-BR')}%`;
const txtH = v => `${r1(v).toLocaleString('pt-BR')} h`;
const titulo = s => String(s || '').toLowerCase().replace(/(^|\s)\S/g, x => x.toUpperCase());
// Situação pelo semáforo de eqcalc.js (1 na meta, 2 perto, 3 fora, 0 sem dados).
export const SIT_EQ = { 1: ['ok', 'Na meta'], 2: ['warn', 'Perto da meta'], 3: ['bad', 'Fora da meta'], 0: ['neu', 'Sem dados'] };

export function relatorioEquip(o) {
  const { k, pars = [], ops = [], rk = [] } = o.atual; const A = o.anterior ? o.anterior.k : null;
  const M = o.metas || {}; const sm = o.semaforo || {};
  const sit = c => { const s = SIT_EQ[sm[c] || 0] || SIT_EQ[0]; return { sit: s[0], sitTxt: s[1] }; };
  const comA = (f, conv = x => x) => (A && A.aloc ? conv(f(A)) : null);

  /* ---------- números do topo ---------- */
  const kpis = [
    { rot: 'Disponibilidade física', v: p1(k.disp), fmt: 'pct1', meta: `≥ ${txtPc(M.disp)}`, ...sit('disp'), ant: comA(x => x.disp, p1), det: `${txtH(k.hParEq)} paradas por falha de equipamento em ${txtH(k.hprev)} previstas` },
    { rot: 'Efetividade', v: p1(k.efet), fmt: 'pct1', meta: `≥ ${txtPc(M.efet)}`, ...sit('efet'), ant: comA(x => x.efet, p1), det: `${k.aloc - k.fora - k.manut} de ${k.aloc} alocações sem fora de operação ou manutenção` },
    { rot: 'Aproveitamento da janela', v: p1(k.aprov), fmt: 'pct1', meta: `≥ ${txtPc(M.aprov)}`, ...sit('aprov'), ant: comA(x => x.aprov, p1), det: 'horas operadas ÷ horas previstas' },
    { rot: 'Horas operadas', v: r1(k.hoper), fmt: 'h', ant: comA(x => r1(x.hoper)), det: `${k.aloc} alocações em ${k.diasOperados} de ${k.diasUteis} dias úteis` },
    { rot: 'Paradas', v: k.nPar, ant: comA(x => x.nPar), det: `${k.parEq} por falha de equipamento · ${k.parOp} por causa do operador` },
    { rot: 'MTTR (tempo médio de reparo)', v: r2(k.mttr), fmt: 'h', meta: `≤ ${txtH(M.mttr)}`, ...sit('mttr'), ant: comA(x => r2(x.mttr)), det: 'horas paradas por falha ÷ número de falhas' },
    { rot: 'MTBF (tempo entre falhas)', v: r1(k.mtbf), fmt: 'h', meta: `≥ ${txtH(M.mtbf)}`, ...sit('mtbf'), ant: comA(x => r1(x.mtbf)), det: 'horas operadas ÷ número de falhas' },
    { rot: 'Paradas sem liberação', v: k.semLib, meta: `≤ ${M.semlib}`, ...sit('semlib'), ant: comA(x => x.semLib), det: 'paradas que ainda esperam liberação' },
    { rot: 'Paradas por causa do operador', v: k.parOp, meta: `≤ ${M.parop}`, ...sit('parop'), ant: comA(x => x.parOp), det: `${txtH(k.hParOp)} paradas` },
    { rot: 'Nota média da equipe', v: r1(k.notaMedia), fmt: 'num', meta: `≥ ${M.nota}`, ...sit('nota'), ant: comA(x => r1(x.notaMedia)), det: `${k.classificados} operadores classificados · ${k.pendentes} com avaliação pendente` },
    { rot: 'Horas extras', v: r1(k.heH), fmt: 'h', ant: comA(x => r1(x.heH)), det: `${k.alocHE} alocações em hora extra · ${k.cobert} coberturas` },
    { rot: 'Equipamentos usados', v: k.equipUsados, ant: comA(x => x.equipUsados), det: `${k.reincidentes} reincidente${k.reincidentes === 1 ? '' : 's'} no mês` },
    { rot: 'Operadores ativos', v: k.opsAtivos, ant: comA(x => x.opsAtivos), det: `${k.inspecoes} inspeções no mês` },
    { rot: 'Destaque do mês', v: k.destaque ? titulo(k.destaque.o.nome) : null, fmt: 'txt', det: k.destaque ? `${r1(k.destaque.nota).toLocaleString('pt-BR')} pontos · ${titulo(k.destaque.classe)}` : '' }
  ];

  /* ---------- tabelas ---------- */
  const N = (t, fmt = 'int') => ({ t, fmt });
  const tabs = [];
  // Dia a dia: só os dias com lançamento (o gráfico fica sem a fila de zeros)
  const dias = (k.porDia || []).filter(d => d.aloc || d.hpar); // só os dias com lançamento
  const sDias = f => dias.reduce((s, d) => s + (f(d) || 0), 0);
  tabs.push({ id: 'dia', titulo: 'Dia a dia', sub: 'Horas operadas e paradas das alocações de cada dia', cols: [{ t: 'Dia' }, N('Alocações'), N('Horas operadas', 'h'), N('Horas paradas', 'h'), N('Aproveitamento', 'pct1')],
    linhas: dias.map(d => [`${nomeDia(d.data)} ${ddmm(d.data)}`, d.aloc, r1(d.hoper), r1(d.hpar), d.hoper + d.hpar ? p1(d.hoper / (d.hoper + d.hpar)) : null]),
    total: ['Total', sDias(d => d.aloc), r1(sDias(d => d.hoper)), r1(sDias(d => d.hpar)), sDias(d => d.hoper + d.hpar) ? p1(sDias(d => d.hoper) / sDias(d => d.hoper + d.hpar)) : null],
    vazio: 'Nenhum lançamento no mês.' });
  // Equipamentos: do menos disponível para o mais
  const eqs = (k.equip || []).filter(e => e.aloc || e.npar).sort((a, b) => a.disp - b.disp || b.hpar - a.hpar || String(a.id).localeCompare(String(b.id), 'pt-BR', { numeric: true }));
  const sEq = f => eqs.reduce((s, e) => s + (f(e) || 0), 0);
  tabs.push({ id: 'equip', titulo: 'Disponibilidade por equipamento', sub: 'Disponibilidade = 1 − horas paradas por falha ÷ horas previstas · menor primeiro', lista: true,
    cols: [{ t: 'Equipamento' }, { t: 'Tipo' }, N('Alocações'), N('Horas previstas', 'h'), N('Falhas'), N('Horas paradas', 'h'), N('Disponibilidade', 'pct1'), { t: 'Reincidente' }, { t: 'Causa que mais repete' }],
    linhas: eqs.map(e => [e.id, titulo(e.tipo), e.aloc, r1(e.hprev), e.npar, r1(e.hpar), p1(e.disp), e.reincidente ? 'Sim' : '', e.causaRep ? `${titulo(e.causaRep)} (${e.maxRep}×)` : '']),
    total: ['Total', '', sEq(e => e.aloc), r1(sEq(e => e.hprev)), sEq(e => e.npar), r1(sEq(e => e.hpar)), p1(k.disp), `${k.reincidentes}`, ''], vazio: 'Nenhum equipamento lançado no mês.' });
  // Causas (Pareto)
  const par = k.pareto || [];
  tabs.push({ id: 'causa', titulo: 'Causas das paradas (Pareto)', sub: 'Horas paradas por causa · a maior primeiro', cols: [{ t: 'Causa' }, { t: 'Responsável' }, N('Paradas'), N('Horas paradas', 'h'), N('% das horas', 'pct1'), N('% acumulado', 'pct1')],
    linhas: par.map(c => [titulo(c.causa), titulo(c.resp), c.qtd, r1(c.horas), p1(c.pc), p1(c.ac)]),
    total: par.length ? ['Total', '', par.reduce((s, c) => s + c.qtd, 0), r1(par.reduce((s, c) => s + c.horas, 0)), 100, null] : null, vazio: 'Nenhuma parada no mês.' });
  // Operadores: classificação e produtividade juntas (os classificados primeiro, pela posição)
  const nd = v => (v == null ? null : r1(v));
  const fora = ops.filter(x => x.aloc > 0 && !x.ranked).sort((a, b) => b.aloc - a.aloc);
  tabs.push({ id: 'oper', titulo: 'Operadores: classificação e produtividade', sub: `Nota = produtividade + avaliação + inspeções · ${o.quem === 'SOMENTE FIXOS' ? 'somente fixos' : 'todos'} · notas de 0 a 5 em proatividade, segurança e 5S`,
    cols: [{ t: 'Operador' }, N('Posição'), N('Nota', 'num'), { t: 'Classe' }, N('Alocações'), N('Horas operadas', 'h'), N('Paradas por causa dele', 'h'), N('Cobertura da escala', 'pct'), N('Produtividade'), N('Proatividade', 'num'), N('Segurança', 'num'), N('5S', 'num'), N('Faltas'), N('Atestados')],
    linhas: [...rk, ...fora].map(x => [titulo(x.o.nome), x.pos || null, x.ranked ? r1(x.nota) : null, x.ranked ? titulo(x.classe) + (x.pend ? ' (avaliação pendente)' : '') : 'Não classificado', x.aloc, r1(x.hoper), r1(x.hparOp), Math.round((x.cobEsc || 0) * 100), Math.round(x.scProd || 0), nd(x.proatD), nd(x.segD), nd(x.s5D), x.faltas || 0, x.atest || 0]),
    vazio: 'Ninguém classificado no mês.' });
  // Lista das paradas
  const lista = [...pars].sort((a, b) => a.data.localeCompare(b.data) || String(a.ini || '').localeCompare(String(b.ini || '')) || String(a.eq).localeCompare(String(b.eq)));
  tabs.push({ id: 'par', titulo: 'Paradas do mês', sub: 'Todas as paradas lançadas · use o filtro do cabeçalho para escolher', lista: true, filtro: true,
    cols: [{ t: 'Data' }, { t: 'Equipamento' }, { t: 'Tipo' }, { t: 'Operador' }, { t: 'Causa' }, { t: 'Responsável' }, { t: 'Início' }, { t: 'Fim' }, N('Duração', 'h'), { t: 'Situação' }],
    linhas: lista.map(p => [`${ddmm(p.data)}/${p.data.slice(0, 4)}`, p.eq, titulo(p.tipo), titulo(p.op), titulo(p.causa || 'Sem causa'), titulo(p.resp), p.ini || '', p.fim || 'em aberto', r2(p.dur), titulo(p.situacao)]),
    vazio: 'Nenhuma parada no mês.' });

  const graficos = [
    { tipo: 'coluna', titulo: `Horas operadas e paradas por dia · ${o.nome}`, tabela: 'dia', series: [2, 3], cores: ['2F7D6D', 'D64545'], largo: true },
    { tipo: 'barra', titulo: 'Disponibilidade por equipamento (os menores)', tabela: 'equip', series: [6], max: 12, cores: ['272662'] },
    { tipo: 'barra', titulo: 'Causas das paradas (horas)', tabela: 'causa', series: [3], max: 8, cores: ['F05A26'] },
    ...(rk.length ? [{ tipo: 'barra', titulo: 'Nota dos operadores classificados', tabela: 'oper', series: [2], max: rk.length, cores: ['272662'], largo: true }] : [])
  ];
  return {
    titulo: `Indicadores de equipamentos · ${o.nome}`,
    meta: [o.conjunto || '', `Mês: ${o.nome}`, k.janela ? `Período: ${ddmm(k.janela[0])} a ${ddmm(k.janela[1])}` : '', `${k.diasOperados} de ${k.diasUteis} dias úteis com lançamento`, o.gerado ? `Gerado em: ${o.gerado}` : ''].filter(Boolean),
    umaAba: true, nomeAba: 'Indicadores', rotAnt: 'Mês anterior',
    kpis, tabelas: tabs, graficos
  };
}
