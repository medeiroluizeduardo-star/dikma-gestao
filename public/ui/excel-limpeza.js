// Dikma Gestão — planilha de limpeza por unidade (.xlsx) com painel (dashboard) que filtra por área e rota.
// Mesmo padrão de marca das outras planilhas (ui/excel-relatorio.js: título, linha da marca, cabeçalho azul-marinho,
// linhas listradas, rodapé com página). Diferente delas, o painel é vivo: as caixas "Área" e "Rota" são listas de
// escolha e todos os números, tabelas e gráficos do painel são fórmulas (CONT.SES/COUNTIFS) sobre a aba Atividades,
// então mudam sozinhos no Excel. O arquivo já sai com os valores de "todas as áreas / todas as rotas" calculados.
// Sem tela: arquivosPlanilhaLimpeza(d) devolve os arquivos do zip (usado nos testes).
//
// d = { titulo, meta: [...], unidade, linhas (contas/limpeza-planilha.js › linhasAtividades), fotos (› linhasFotos),
//       areasConj: [nomes das áreas], de, ate, hoje }
import { Estilos, estilosPadrao, Aba, cabecalho, graficoXml, ancora, zipar, letra, xe, qAba, COR } from './excel-relatorio.js';
import { SIT_PLAN, TODAS_AREAS, TODAS_ROTAS, contar, listasPainel, serialExcel, diaDaSemana } from '../contas/limpeza-planilha.js';

const NC = 12; // colunas do painel (A a L)
const ALT_GRAF = 15;
const r1 = (c, r) => letra(c) + (r + 1);
const abs = (c, r) => `$${letra(c)}$${r + 1}`;
const VERDE = '1E8A4C', AMARELO = 'B7791F', VERMELHO = 'C53030';
const SIT_COR = { Realizada: VERDE, 'Não realizada': VERMELHO, Pendente: '8A94A6', Extra: '6B46C1' };

export function arquivosPlanilhaLimpeza(d) {
  const E = Estilos(); const S = estilosPadrao(E);
  const X = {
    cabNum: E.xf({ fonte: { sz: 10, b: 1, cor: 'FFFFFF' }, fundo: COR.escuro, borda: { l: 'thin', r: 'thin', t: 'thin', b: 'thin', c: COR.escuro }, h: 'center', quebra: 1 }),
    filtroRot: E.xf({ fonte: { sz: 11, b: 1, cor: 'FFFFFF' }, fundo: COR.escuro, borda: { l: 'thin', r: 'thin', t: 'thin', b: 'thin', c: COR.escuro }, h: 'center' }),
    filtro: E.xf({ fonte: { sz: 12, b: 1, cor: COR.escuro }, fundo: 'FFF4EE', borda: { l: 'medium', r: 'medium', t: 'medium', b: 'medium', c: COR.marca }, h: 'center' }),
    dica: E.xf({ fonte: { sz: 9, i: 1, cor: COR.cinza } }),
    cardRot: E.xf({ fonte: { sz: 9, b: 1, cor: 'FFFFFF' }, fundo: COR.escuro, h: 'center' }),
    cardVal: f => E.xf({ fonte: { sz: 22, b: 1, cor: COR.escuro }, fundo: 'F6F7F9', fmt: f, h: 'center' }),
    cardDet: E.xf({ fonte: { sz: 9, cor: COR.cinza }, fundo: 'F6F7F9', h: 'center', borda: { b: 'medium', c: COR.marca } }),
    data: z => E.xf({ fonte: { sz: 10, cor: '333333' }, fundo: z ? COR.zebra : null, borda: { l: 'thin', r: 'thin', t: 'thin', b: 'thin', c: COR.linha }, fmt: 'data', h: 'center' }),
    centro: z => E.xf({ fonte: { sz: 10, cor: '333333' }, fundo: z ? COR.zebra : null, borda: { l: 'thin', r: 'thin', t: 'thin', b: 'thin', c: COR.linha }, h: 'center' })
  };
  const L = d.linhas || []; const F = d.fotos || [];
  const lp = listasPainel(L, { areasConj: d.areasConj || [], de: d.de, ate: d.ate, hoje: d.hoje });
  const rel = { titulo: d.titulo, meta: d.meta };

  // ---------- aba Atividades (a base do painel) ----------
  const A = Aba('Atividades');
  const colA = [['Data', 11, 'data'], ['Dia', 6, 'c'], ['Semana', 8, 'int'], ['Área', 18], ['Rota', 16], ['Local', 28], ['Atividade', 44], ['Tipo', 14], ['Situação', 14, 'c'], ['Motivo (não realizada)', 28], ['Detalhe do motivo', 34], ['Fotos', 7, 'int'], ['Com foto', 9, 'c']];
  A.larguras = colA.map(c => c[1]);
  let ra = cabecalho(A, S, rel, colA.length);
  const cabA = ra; colA.forEach(([t, , f], i) => A.put(i, ra, t, f === 'c' || f === 'data' ? S.cabC : S.cab(f))); A.alturas[ra] = 24; ra++;
  const iniA = ra;
  L.forEach((l, j) => {
    const z = j % 2 === 1; const sit = SIT_PLAN[l.sit];
    const v = [serialExcel(l.dia), diaDaSemana(l.dia), l.semana, l.area, l.rota, l.local, l.ativ, l.tipo, sit, l.motivo, l.detalhe && l.detalhe !== l.motivo ? l.detalhe : '', l.fotos, l.sit === 'R' || l.sit === 'E' ? (l.fotos > 0 ? 'Sim' : 'Não') : '—'];
    v.forEach((x, i) => A.put(i, ra, x === '' ? null : x, colA[i][2] === 'data' ? X.data(z) : colA[i][2] === 'c' ? X.centro(z) : S.cel(colA[i][2] || 'txt', z)));
    ra++;
  });
  if (!L.length) { A.juntar(0, ra, colA.length - 1, 'Nenhuma atividade programada ou extra no período.', S.cel('txt', false)); ra++; }
  const fimA = Math.max(iniA, ra - 1);
  A.congela = cabA + 1; if (L.length) A.filtro = `${r1(0, cabA)}:${r1(colA.length - 1, fimA)}`;
  // cores da situação (verde, vermelho, cinza, roxo)
  A.condicional = L.length ? Object.entries(SIT_COR).map(([t, c]) => ({ ref: `${r1(8, iniA)}:${r1(8, fimA)}`, f: `$I${iniA + 1}="${t}"`, cor: c })) : [];
  const col = c => `Atividades!${abs(c, iniA)}:${abs(c, fimA)}`;
  const AR = { dia: col(0), area: col(3), rota: col(4), sit: col(8), motivo: col(9), comFoto: col(12) };

  // ---------- aba Fotos ----------
  const Fo = Aba('Fotos');
  const colF = [['Data', 11, 'data'], ['Hora', 7, 'c'], ['Área', 18], ['Rota', 16], ['Local', 28], ['Atividades feitas (cronograma)', 56], ['Colaborador', 26], ['Antes / Depois', 12, 'c']];
  Fo.larguras = colF.map(c => c[1]);
  let rf = cabecalho(Fo, S, rel, colF.length);
  const cabF = rf; colF.forEach(([t, , f], i) => Fo.put(i, rf, t, f === 'c' || f === 'data' ? S.cabC : S.cab(f))); Fo.alturas[rf] = 24; rf++;
  const iniF = rf;
  F.forEach((x, j) => {
    const z = j % 2 === 1; const v = [serialExcel(x.dia), x.hora, x.area, x.rota, x.local, x.atividades, x.colab, x.marca];
    v.forEach((y, i) => Fo.put(i, rf, y === '' ? null : y, colF[i][2] === 'data' ? X.data(z) : colF[i][2] === 'c' ? X.centro(z) : S.cel('txt', z)));
    rf++;
  });
  if (!F.length) { Fo.juntar(0, rf, colF.length - 1, 'Nenhuma foto de atividade no período.', S.cel('txt', false)); rf++; }
  const fimF = Math.max(iniF, rf - 1);
  Fo.congela = cabF + 1; if (F.length) Fo.filtro = `${r1(0, cabF)}:${r1(colF.length - 1, fimF)}`;
  const FR = { area: `Fotos!${abs(2, iniF)}:${abs(2, fimF)}`, rota: `Fotos!${abs(3, iniF)}:${abs(3, fimF)}` };

  // ---------- aba Listas (escondida): opções das caixas de filtro e o critério de cada uma ----------
  const Li = Aba('Listas'); Li.oculta = true; Li.larguras = [30, 30, 4, 30];
  const opArea = [TODAS_AREAS, ...lp.areas], opRota = [TODAS_ROTAS, ...lp.nomesRota];
  opArea.forEach((t, i) => Li.put(0, i, t)); opRota.forEach((t, i) => Li.put(1, i, t));

  // ---------- aba Painel ----------
  const P = Aba('Painel'); P.larguras = Array(NC).fill(12.5); P.cor = COR.marca;
  let r = cabecalho(P, S, rel, NC);
  P.put(0, r, 'Filtros do painel', S.secao); P.alturas[r] = 20; r++;
  const rFiltro = r;
  P.juntar(0, r, 1, 'Área', X.filtroRot); P.juntar(2, r, 5, TODAS_AREAS, X.filtro);
  P.juntar(6, r, 7, 'Rota', X.filtroRot); P.juntar(8, r, 11, TODAS_ROTAS, X.filtro); P.alturas[r] = 26; r++;
  P.juntar(0, r, NC - 1, 'Clique na caixa laranja e escolha a área e a rota: os números, as tabelas e os gráficos abaixo mudam juntos. As listas completas estão nas abas Atividades e Fotos (com filtro).', X.dica); P.alturas[r] = 16; r += 2;
  const celArea = `Painel!${abs(2, rFiltro)}`, celRota = `Painel!${abs(8, rFiltro)}`;
  // critério de cada filtro: "*" (qualquer texto) quando é "Todas"
  Li.put(3, 0, { f: `IF(${celArea}="${TODAS_AREAS}","*",${celArea})`, v: '*' });
  Li.put(3, 1, { f: `IF(${celRota}="${TODAS_ROTAS}","*",${celRota})`, v: '*' });
  const cA = 'Listas!$D$1', cR = 'Listas!$D$2';
  const filtros = `${AR.area},${cA},${AR.rota},${cR}`;
  const cont = (extra) => `COUNTIFS(${filtros}${extra ? ',' + extra : ''})`;
  const sitIs = t => `${AR.sit},"${t}"`;
  const tot = contar(L, {}, F);
  const pctF = (num, den) => `IF((${den})=0,"",(${num})/(${den}))`;

  // cartões: 8 números em 2 linhas de 4
  P.put(0, r, 'Indicadores', S.secao); P.alturas[r] = 20; r++;
  const fR = cont(sitIs('Realizada')), fN = cont(sitIs('Não realizada')), fP = cont(sitIs('Pendente')), fE = cont(sitIs('Extra'));
  const fProg = `(${fR}+${fN}+${fP})`;
  const fComFoto = `(${cont(`${sitIs('Realizada')},${AR.comFoto},"Sim"`)}+${cont(`${sitIs('Extra')},${AR.comFoto},"Sim"`)})`;
  const cards = [
    ['PROGRAMADAS', { f: fProg, v: tot.prog }, 'int', 'atividades no cronograma'],
    ['REALIZADAS', { f: fR, v: tot.R }, 'int', 'marcadas pelo líder'],
    ['NÃO REALIZADAS', { f: fN, v: tot.N }, 'int', 'com motivo informado'],
    ['PENDENTES', { f: fP, v: tot.P }, 'int', 'sem marcação do líder'],
    ['% CUMPRIMENTO', { f: pctF(fR, fProg), v: tot.cumpr == null ? '' : tot.cumpr }, 'pct', 'realizadas ÷ programadas'],
    ['EXTRAS', { f: fE, v: tot.E }, 'int', 'fora do cronograma'],
    ['% FEITAS COM FOTO', { f: pctF(fComFoto, `${fR}+${fE}`), v: tot.pctFoto == null ? '' : tot.pctFoto }, 'pct', 'realizadas e extras com foto'],
    ['FOTOS REGISTRADAS', { f: `COUNTIFS(${FR.area},${cA},${FR.rota},${cR})`, v: tot.fotos }, 'int', 'na aba Fotos']
  ];
  const pctCel = [];
  cards.forEach(([rot, val, fmt, det], i) => {
    const rr = r + Math.floor(i / 4) * 4; const c = (i % 4) * 3;
    P.juntar(c, rr, c + 2, rot, X.cardRot); P.alturas[rr] = 18;
    P.juntar(c, rr + 1, c + 2, val, X.cardVal(fmt)); P.alturas[rr + 1] = 36;
    P.juntar(c, rr + 2, c + 2, det, X.cardDet); P.alturas[rr + 2] = 16;
    if (fmt === 'pct') pctCel.push(r1(c, rr + 1));
  });
  r += 8;

  // ---------- tabelas do painel (fórmulas), embaixo dos gráficos ----------
  // Os gráficos ficam logo depois dos cartões; as tabelas que eles usam vêm depois (a posição é calculada antes).
  const nGrafLinhas = 3; // 3 faixas de gráficos
  const iniGraf = r + 1;
  r = iniGraf + nGrafLinhas * (ALT_GRAF + 1) + 1;
  const tabelas = {};
  // linhas: quantidade de linhas; linha(j, rr) devolve os valores da linha j, que fica na linha rr do painel
  const tabela = (id, titulo, sub, cols, n, linha) => {
    P.put(0, r, titulo, S.secao); P.alturas[r] = 20; r++;
    if (sub) { P.put(0, r, sub, S.sub); r++; }
    // cada coluna ocupa `span` colunas do painel (mescladas)
    const spans = cols.map(c => c.span || 1); const x0 = []; let x = 0; for (const s of spans) { x0.push(x); x += s; }
    const cab = r; cols.forEach((c, i) => P.juntar(x0[i], r, x0[i] + spans[i] - 1, c.t, c.fmt && c.fmt !== 'txt' ? X.cabNum : S.cab('txt'))); P.alturas[r] = 30; r++;
    const ini = r; const linhas = [];
    for (let j = 0; j < n; j++) { const l = linha(j, r); linhas.push(l); cols.forEach((c, i) => P.juntar(x0[i], r, x0[i] + spans[i] - 1, l[i], S.cel(c.fmt || 'txt', j % 2 === 1))); r++; }
    if (!n) { P.juntar(0, r, x - 1, 'Nada no período.', S.cel('txt', false)); r++; }
    const fim = Math.max(ini, r - 1); r += 2;
    return (tabelas[id] = { cab, ini, fim, n, x0, cols, linhas });
  };
  // contas de uma linha com um critério a mais (a área, a rota, o dia ou o motivo da linha)
  const porCrit = (crit, vals) => {
    const R = cont(`${crit},${sitIs('Realizada')}`), N = cont(`${crit},${sitIs('Não realizada')}`), Pp = cont(`${crit},${sitIs('Pendente')}`), Ex = cont(`${crit},${sitIs('Extra')}`);
    const prog = `(${R}+${N}+${Pp})`; const cf = `(${cont(`${crit},${sitIs('Realizada')},${AR.comFoto},"Sim"`)}+${cont(`${crit},${sitIs('Extra')},${AR.comFoto},"Sim"`)})`;
    return [{ f: prog, v: vals.prog }, { f: R, v: vals.R }, { f: N, v: vals.N }, { f: Pp, v: vals.P }, { f: Ex, v: vals.E },
      { f: pctF(R, prog), v: vals.cumpr == null ? '' : vals.cumpr }, { f: pctF(cf, `${R}+${Ex}`), v: vals.pctFoto == null ? '' : vals.pctFoto }];
  };
  const colsNum = [{ t: 'Programadas', fmt: 'int' }, { t: 'Realizadas', fmt: 'int' }, { t: 'Não realizadas', fmt: 'int' }, { t: 'Pendentes', fmt: 'int' }, { t: 'Extras', fmt: 'int' }, { t: '% Cumprimento', fmt: 'pct' }, { t: '% Com foto', fmt: 'pct' }];
  const sitLin = [['Realizada', fR, tot.R], ['Não realizada', fN, tot.N], ['Pendente', fP, tot.P], ['Extra', fE, tot.E]];
  const tSit = tabela('sit', 'Situação das atividades', 'Programadas e extras do período, pelo filtro escolhido', [{ t: 'Situação', span: 3 }, { t: 'Quantidade', fmt: 'int', span: 2 }],
    4, j => [sitLin[j][0], { f: sitLin[j][1], v: sitLin[j][2] }]);
  const tArea = tabela('area', 'Por área', 'Cada área da unidade (a rota escolhida vale para todas)', [{ t: 'Área', span: 3 }, ...colsNum],
    lp.areas.length, (j, rr) => [lp.areas[j], ...porCrit(`${AR.area},Painel!${abs(0, rr)}`, contar(L, { area: lp.areas[j] }))]);
  // rota: o nome se repete entre áreas (ROTA 1 do Recebimento e da Preparação), então a linha mostra "Rota · Área" e a
  // fórmula leva os dois nomes escritos (aspas dobradas dentro do texto)
  const lit = t => `"${String(t).replace(/"/g, '""')}"`;
  const tRota = tabela('rota', 'Por rota', 'Cada rota com a sua área (a rota fora do filtro fica zerada)', [{ t: 'Rota · área', span: 5 }, ...colsNum],
    lp.rotas.length, j => { const x = lp.rotas[j]; return [`${x.rota} · ${x.area}`, ...porCrit(`${AR.rota},${lit(x.rota)},${AR.area},${lit(x.area)}`, contar(L, { area: x.area, rota: x.rota }))]; });
  const tDia = tabela('dia', 'Por dia', 'Do primeiro dia do período até hoje', [{ t: 'Dia', span: 2 }, ...colsNum],
    lp.dias.length, j => { const dd = lp.dias[j]; return [`${diaDaSemana(dd)} ${dd.slice(8, 10)}/${dd.slice(5, 7)}`, ...porCrit(`${AR.dia},${serialExcel(dd)}`, contar(L.filter(x => x.dia === dd)))]; });
  const tMot = tabela('mot', 'Não realizadas por motivo', 'Motivo escolhido pelo líder no Apontar', [{ t: 'Motivo', span: 5 }, { t: 'Quantidade', fmt: 'int', span: 2 }],
    lp.motivos.length, (j, rr) => [lp.motivos[j], { f: cont(`${AR.motivo},Painel!${abs(0, rr)},${sitIs('Não realizada')}`), v: L.filter(x => x.sit === 'N' && x.motivo === lp.motivos[j]).length }]);
  // cores de semáforo nas porcentagens: verde a partir de 90%, amarelo de 70% a 89%, vermelho abaixo de 70%
  const semaforo = ref => {
    const c0 = ref.split(':')[0].replace(/\$/g, '');
    return [[`AND(ISNUMBER(${c0}),${c0}>=0.9)`, VERDE], [`AND(ISNUMBER(${c0}),${c0}>=0.7,${c0}<0.9)`, AMARELO], [`AND(ISNUMBER(${c0}),${c0}<0.7)`, VERMELHO]].map(([f, cor]) => ({ ref, f, cor }));
  };
  P.condicional = [...pctCel.flatMap(semaforo)];
  for (const t of [tArea, tRota, tDia]) if (t.n) { const ci = t.cols.length - 2; P.condicional.push(...semaforo(`${r1(t.x0[ci], t.ini)}:${r1(t.x0[ci + 1], t.fim)}`)); }

  // ---------- gráficos (fórmulas como fonte: mudam com o filtro) ----------
  const valsCol = (t, i) => t.linhas.map(l => { const v = l[i]; const n = v && typeof v === 'object' ? v.v : v; return typeof n === 'number' ? n : null; });
  const serie = (t, i, nome) => ({ nome, fNome: `Painel!${abs(t.x0[i], t.cab)}`, f: `Painel!${abs(t.x0[i], t.ini)}:${abs(t.x0[i], t.fim)}`, fmt: t.cols[i].fmt, v: valsCol(t, i) });
  const cat = (t, i = 0, rot) => ({ f: `Painel!${abs(t.x0[i], t.ini)}:${abs(t.x0[i], t.fim)}`, v: t.linhas.map((l, j) => (rot ? rot(l, j) : String(l[i]))) });
  const graf = []; let gr = iniGraf;
  const pos = (lado, larga) => ({ c1: larga ? 0 : lado * 6, o1: lado && !larga ? 76200 : 0, r1: gr, c2: larga ? NC : lado * 6 + 6, o2: 0, r2: gr + ALT_GRAF });
  const add = (g, dd, p) => { if (dd.cat.v.length) graf.push({ xml: graficoXml(g, dd), ...p }); };
  add({ tipo: 'rosca', titulo: 'Situação das atividades', cores: [VERDE, VERMELHO, '8A94A6', '6B46C1'] }, { cat: cat(tSit), series: [serie(tSit, 1, 'Quantidade')] }, pos(0));
  add({ tipo: 'coluna', titulo: '% de cumprimento por área' }, { cat: cat(tArea), series: [serie(tArea, 6, '% Cumprimento')] }, pos(1));
  gr += ALT_GRAF + 1;
  add({ tipo: 'coluna', titulo: 'Programadas x realizadas por dia' }, { cat: cat(tDia), series: [serie(tDia, 1, 'Programadas'), serie(tDia, 2, 'Realizadas')] }, pos(0, true));
  gr += ALT_GRAF + 1;
  add({ tipo: 'barra', titulo: '% de cumprimento por rota' }, { cat: cat(tRota), series: [serie(tRota, 6, '% Cumprimento')] }, pos(0));
  add({ tipo: 'barra', titulo: 'Não realizadas por motivo', cores: [VERMELHO] }, { cat: cat(tMot), series: [serie(tMot, 1, 'Quantidade')] }, pos(1));
  P.put(0, iniGraf - 1, 'Gráficos', S.secao); P.alturas[iniGraf - 1] = 20;
  P.validacoes = [{ ref: r1(2, rFiltro), lista: `Listas!$A$1:$A$${opArea.length}` }, { ref: r1(8, rFiltro), lista: `Listas!$B$1:$B$${opRota.length}` }];
  P.quebras = [iniGraf - 1, iniGraf + 2 * (ALT_GRAF + 1) - 1, r0Tabelas(iniGraf) - 1];

  const abas = [P, A, Fo, Li]; P.primeira = true;
  // ---------- estilos de formatação condicional (dxf) ----------
  const cores = [...new Set(abas.flatMap(x => (x.condicional || []).map(c => c.cor)))];
  const dxf = c => `<dxf><font><b/><color rgb="FF${c}"/></font></dxf>`;
  const estilos = E.xml().replace('</styleSheet>', `<dxfs count="${cores.length}">${cores.map(dxf).join('')}</dxfs></styleSheet>`);
  // ---------- arquivos ----------
  const f = {};
  const ct = ['<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>', '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>', '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>', '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>'];
  abas.forEach((x, i) => {
    f[`xl/worksheets/sheet${i + 1}.xml`] = abaXml(x, rel, i === 0 && graf.length, cores);
    ct.push(`<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`);
  });
  if (graf.length) {
    f['xl/worksheets/_rels/sheet1.xml.rels'] = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing1.xml"/></Relationships>`;
    f['xl/drawings/drawing1.xml'] = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">${graf.map(ancora).join('')}</xdr:wsDr>`;
    f['xl/drawings/_rels/drawing1.xml.rels'] = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${graf.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart" Target="../charts/chart${i + 1}.xml"/>`).join('')}</Relationships>`;
    ct.push('<Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>');
    graf.forEach((g, i) => { f[`xl/charts/chart${i + 1}.xml`] = g.xml; ct.push(`<Override PartName="/xl/charts/chart${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>`); });
  }
  const abs2 = ref => ref.split(':').map(x => x.replace(/^([A-Z]+)(\d+)$/, '$$$1$$$2')).join(':');
  const nomesDef = abas.map((x, i) => (x.filtro ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">${xe(`${qAba(x.nome)}!${abs2(x.filtro)}`)}</definedName>` : '')).join('')
    + abas.map((x, i) => (x.titulos ? `<definedName name="_xlnm.Print_Titles" localSheetId="${i}">${xe(`${qAba(x.nome)}!$${x.titulos}:$${x.titulos}`)}</definedName>` : '')).join('');
  f['[Content_Types].xml'] = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">${ct.join('')}</Types>`;
  f['_rels/.rels'] = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`;
  f['docProps/core.xml'] = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${xe(d.titulo)}</dc:title><dc:creator>Dikma Gestão</dc:creator></cp:coreProperties>`;
  f['xl/workbook.xml'] = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView activeTab="0"/></bookViews><sheets>${abas.map((x, i) => `<sheet name="${xe(x.nome)}" sheetId="${i + 1}"${x.oculta ? ' state="hidden"' : ''} r:id="rId${i + 1}"/>`).join('')}</sheets>${nomesDef ? `<definedNames>${nomesDef}</definedNames>` : ''}<calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`;
  f['xl/_rels/workbook.xml.rels'] = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${abas.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${abas.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;
  f['xl/styles.xml'] = estilos;
  return f;

  // primeira linha das tabelas (para a quebra de página antes delas)
  function r0Tabelas(ig) { return ig + nGrafLinhas * (ALT_GRAF + 1); }
}

// Uma aba: como em ui/excel-relatorio.js, mais a formatação condicional, as listas de escolha e a cor da guia.
function abaXml(A, rel, temDesenho, cores) {
  const cols = A.larguras.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('');
  const pane = A.congela ? `<pane ySplit="${A.congela}" topLeftCell="A${A.congela + 1}" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A${A.congela + 1}" sqref="A${A.congela + 1}"/>` : '';
  const cond = (A.condicional || []).map((c, i) => `<conditionalFormatting sqref="${c.ref}"><cfRule type="expression" dxfId="${cores.indexOf(c.cor)}" priority="${i + 1}"><formula>${xe(c.f)}</formula></cfRule></conditionalFormatting>`).join('');
  const val = (A.validacoes || []).length ? `<dataValidations count="${A.validacoes.length}">${A.validacoes.map(v => `<dataValidation type="list" allowBlank="0" showInputMessage="1" showErrorMessage="1" errorTitle="Escolha da lista" error="Escolha uma opção da lista." promptTitle="Filtro" prompt="Escolha uma opção da lista" sqref="${v.ref}"><formula1>${xe(v.lista)}</formula1></dataValidation>`).join('')}</dataValidations>` : '';
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetPr>${A.cor ? `<tabColor rgb="FF${A.cor}"/>` : ''}<pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView showGridLines="0" workbookViewId="0"${A.primeira ? ' tabSelected="1"' : ''}>${pane}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/>${cols ? `<cols>${cols}</cols>` : ''}<sheetData>${A.xmlDados()}</sheetData>${A.filtro ? `<autoFilter ref="${A.filtro}"/>` : ''}${A.mescla.length ? `<mergeCells count="${A.mescla.length}">${A.mescla.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : ''}${cond}${val}<printOptions horizontalCentered="1"/><pageMargins left="0.4" right="0.4" top="0.5" bottom="0.6" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/><headerFooter><oddFooter>${xe(`&L&8Dikma Gestão · ${rel.titulo}&R&8Página &P de &N`)}</oddFooter></headerFooter>${(A.quebras || []).length ? `<rowBreaks count="${A.quebras.length}" manualBreakCount="${A.quebras.length}">${A.quebras.map(q => `<brk id="${q}" max="16383" man="1"/>`).join('')}</rowBreaks>` : ''}${temDesenho ? '<drawing r:id="rId1"/>' : ''}</worksheet>`;
}

export const montarPlanilhaLimpeza = d => zipar(arquivosPlanilhaLimpeza(d));

export function baixarPlanilhaLimpeza(arquivo, d) {
  const blob = new Blob([montarPlanilhaLimpeza(d)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = arquivo.endsWith('.xlsx') ? arquivo : arquivo + '.xlsx';
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return blob;
}
