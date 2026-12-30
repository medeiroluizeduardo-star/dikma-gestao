// Dikma Gestão — painel (dashboard) automático das planilhas exportadas pelos botões "Exportar"/"Excel".
// Conta sem tela: lê as abas da planilha e devolve, sobre o assunto dela, os números do topo, os quadros de resumo
// e os gráficos da aba Painel (ui/excel-relatorio.js › relDeListas monta o arquivo).
//
// abas: [{ nome, linhas: [[cabeçalho...], [valores...], ...] }] (o que as telas mandam para baixarExcel)
// devolve { kpis: [{ rot, v, fmt, det }], tabelas: [{ id, titulo, sub, cols, linhas, painel: true }], graficos: [...] }
//
// Como lê cada lista (uma aba pode ter várias, separadas por linha em branco):
// - coluna de número → soma (ou média, se for % ou índice); coluna de data → registros por dia (ou por mês);
// - coluna de texto com poucos valores repetidos (situação, área, função, tipo...) → quantidade por valor;
// - coluna de nome/matrícula → pessoas diferentes; observação, detalhe, motivo escrito... ficam de fora.
// - lista já resumida (uma linha por item e números: "Por função", quadros dos Indicadores) → ranking direto;
// - grade por dia (função × dias, como a Medição) → ranking pelo Total e evolução das linhas PREVISTO/REALIZADO.

const MAX_KPIS = 8, MAX_TABS = 8, MAX_GRAF = 6, TOP = 10;
const norm = s => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const vazio = v => v == null || v === '' || (typeof v === 'number' && !Number.isFinite(v));
const ehNum = v => typeof v === 'number' && Number.isFinite(v);
const redondo = v => Math.round(v * 100) / 100;

// Cabeçalhos que não viram quadro (identificam a pessoa ou são texto livre).
const IDENT = /^(nome|colaborador|pessoa|funcionari|matr|cpf|rg\b|telefone|celular|e-?mail|endere|observ|obs\b|detalhe|descri|o que|texto|coment|substitut|batidas|link|foto|motivo do|justificativa escrita|local\b|id\b|codigo|cod\b|om\b|n[º°]|no\.|numero)/;
const PESSOA = /^(nome|colaborador|pessoa|funcionari)/;
const MATRICULA = /^matr/;
// Números que não se somam (códigos, matrícula, ano, versão).
const NUM_FORA = /(matr|cpf|codigo|^id$|^ano$|^n[º°]|^no\.|^numero|telefone|versao|^dia$|^mes$|semana|^cod|^om\b|ordem|^#)/;
// Números que se tiram pela média (porcentagem, índice, nota, disponibilidade).
const MEDIA = /(%|percent|indice|disponib|media|nota|taxa|cadastro \(%\)|aderencia|cumprimento)/;
// Colunas de texto preferidas para os quadros (na ordem).
const PREF = [/situa|status|validac|aprova/, /tipo|categoria|classifica|natureza|ocorr/, /^area|setor|local de|unidade|conjunto|patio|bateria/, /rota/, /funca|cargo/, /turma|turno|escala|regime|horario/, /motivo|causa/, /lider|supervisor|responsav|quem/, /modulo|origem/];
const SOMA_PREF = /(hora|^total|valor|quant|qtd|dias|toneladas|\(h\))/;
const prefDe = h => { const n = norm(h); const i = PREF.findIndex(r => r.test(n)); return i < 0 ? PREF.length : i; };
// Linhas de total no fim das grades (Medição, resumos): entram como totais, não como itens.
const TOTAL = /^(total|subtotal|soma|previsto|realizado|qtde|quantidade total|geral)\b/;

// Data do valor (DD/MM/AAAA, AAAA-MM-DD ou Date) → 'AAAA-MM-DD'; senão null.
export function dataDe(v) {
  if (v instanceof Date && !isNaN(v.getTime())) return `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, '0')}-${String(v.getDate()).padStart(2, '0')}`;
  const s = String(v == null ? '' : v).trim();
  let m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/); if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  return null;
}
const br = d => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const brAno = d => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const mesTxt = ym => `${MESES[Number(ym.slice(5, 7)) - 1]}/${ym.slice(2, 4)}`;
const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : 0);
const fmtNum = vs => (vs.every(Number.isInteger) ? 'int' : 'num');
const minus = s => { const t = String(s || '').trim(); return t ? t.charAt(0).toLowerCase() + t.slice(1) : t; };
const ehSigla = s => /^[A-ZÁÉÍÓÚÇ0-9]{2,}\b/.test(String(s || ''));
const por = h => `Por ${ehSigla(h) ? h : minus(h)}`;

// Divide a aba em listas: cada lista começa num cabeçalho (só textos) e vai até a próxima linha em branco.
export function listasDaAba(linhas) {
  const out = []; let atual = null;
  for (const l0 of linhas || []) {
    const l = Array.isArray(l0) ? l0 : [];
    const cheio = l.filter(v => !vazio(v));
    if (!cheio.length) { atual = null; continue; }
    if (!atual) {
      // Cabeçalho: pelo menos 2 títulos, todos texto. Linha solta (título, aviso) é pulada.
      if (cheio.length >= 2 && cheio.every(v => typeof v === 'string')) { atual = { cab: l.map(v => String(v == null ? '' : v).trim()), dados: [] }; out.push(atual); }
      continue;
    }
    atual.dados.push(l);
  }
  return out.filter(x => x.dados.length);
}

// Tipo de cada coluna da lista.
function colunas(cab, dados) {
  return cab.map((h, c) => {
    const vs = dados.map(l => l[c]).filter(v => !vazio(v)); const n = norm(h);
    const base = { c, h: h || `Coluna ${c + 1}`, n, vs };
    if (!vs.length || !h) return { ...base, tipo: 'vazia' };
    const nNum = vs.filter(ehNum).length;
    if (nNum / vs.length >= 0.8) return { ...base, tipo: NUM_FORA.test(n) ? 'cod' : 'num', media: MEDIA.test(n) || h.includes('%'), nums: vs.filter(ehNum) };
    const datas = vs.map(dataDe).filter(Boolean);
    if (datas.length / vs.length >= 0.8) return { ...base, tipo: 'data', datas };
    const txt = vs.map(v => String(v).trim()); const dist = new Set(txt.map(norm)).size;
    const longo = txt.reduce((s, t) => s + t.length, 0) / txt.length > 40 || txt.filter(t => /^\d{1,2}[:h]\d{2}/.test(t)).length / txt.length >= 0.8; // texto livre ou horário
    if (IDENT.test(n) || longo || (dist > 25 && dist / txt.length > 0.5)) return { ...base, tipo: 'ident', dist, pessoa: PESSOA.test(n), mat: MATRICULA.test(n) };
    return { ...base, tipo: dist >= 2 ? 'cat' : 'fixo', dist };
  });
}

// Conta quantos registros (e a soma de um número) por valor da coluna; os TOP maiores e "Outros".
function contar(dados, c, soma) {
  const m = new Map();
  for (const l of dados) {
    const v = vazio(l[c]) ? '(em branco)' : String(l[c]).trim(); const k = norm(v);
    if (!m.has(k)) m.set(k, { nome: v, n: 0, s: 0 });
    const x = m.get(k); x.n++; if (soma && ehNum(l[soma.c])) x.s += l[soma.c];
  }
  const l = [...m.values()].sort((a, b) => b.n - a.n || a.nome.localeCompare(b.nome, 'pt-BR'));
  if (l.length > TOP + 1) { const resto = l.splice(TOP); l.push({ nome: `Outros (${resto.length})`, n: resto.reduce((s, x) => s + x.n, 0), s: resto.reduce((s, x) => s + x.s, 0) }); }
  return l;
}

export function painelAuto(abas) {
  const kpis = [], tabelas = [], graficos = []; let nt = 0;
  const lista = (abas || []).slice(0, 8).flatMap(a => listasDaAba(a.linhas).slice(0, 3).map(x => ({ ...x, aba: String(a.nome || '') })));
  if (!lista.length) return { kpis, tabelas, graficos };
  const varias = lista.length > 1;
  const sub = x => (varias ? `Aba ${x.aba}` : '');
  const addTab = (x, t, g) => {
    if (tabelas.length >= MAX_TABS || !t.linhas.length) return;
    const id = 'pa' + nt++; tabelas.push({ id, painel: true, sub: sub(x), ...t });
    if (g && graficos.length < MAX_GRAF) graficos.push({ tabela: id, titulo: varias ? `${t.titulo} · ${x.aba}` : t.titulo, ...g });
  };
  // Nome do número com a aba, quando a planilha tem várias (sem repetir: "Pessoas", não "Pessoas · Pessoas").
  const comAba = (base, x) => (varias && norm(base) !== norm(x.aba) ? `${base} · ${x.aba}` : base).slice(0, 60);
  const addKpi = k => { if (kpis.length < MAX_KPIS && k.v != null && !kpis.some(o => o.rot === k.rot)) kpis.push(k); };

  for (const x of lista) {
    const cols = colunas(x.cab, x.dados);
    const ci = (f, arr = cols) => arr.find(f);
    // 1) Folha "Resumo" dos Indicadores (Indicador | Valor | Detalhe): já são os números do topo.
    if (norm(x.cab[0]) === 'indicador') {
      const cv = x.cab.findIndex(h => norm(h) === 'valor'); const cd = x.cab.findIndex(h => /detalhe/.test(norm(h)));
      for (const l of x.dados) if (cv >= 0 && !vazio(l[0])) addKpi({ rot: String(l[0]), v: ehNum(l[cv]) ? l[cv] : String(l[cv] == null ? '' : l[cv]) || null, fmt: ehNum(l[cv]) ? fmtNum([l[cv]]) : 'txt', det: cd >= 0 ? String(l[cd] || '') : '' });
      continue;
    }
    const totais = x.dados.filter(l => typeof l[0] === 'string' && TOTAL.test(norm(l[0])));
    const dados = x.dados.filter(l => !totais.includes(l));
    if (!dados.length) continue;
    const nums = cols.filter(c => c.tipo === 'num');
    const c0 = cols[0];
    // 2) Grade por dia (Função × dias, Medição): muitas colunas de número.
    if (nums.length >= 6) {
      const ct = ci(c => c.tipo === 'num' && /^total|^soma/.test(c.n)) || nums[nums.length - 1];
      const tot = dados.reduce((s, l) => s + (ehNum(l[ct.c]) ? l[ct.c] : 0), 0);
      addKpi({ rot: `${ct.h} · ${x.aba}`.slice(0, 60), v: redondo(tot), fmt: fmtNum([redondo(tot)]), det: `Soma das ${dados.length} linhas` });
      for (const l of totais.slice(0, 3)) if (ehNum(l[ct.c])) addKpi({ rot: `${String(l[0]).trim()} · ${x.aba}`.slice(0, 60), v: redondo(l[ct.c]), fmt: fmtNum([redondo(l[ct.c])]), det: 'Linha de total da grade' });
      const rk = dados.filter(l => !vazio(l[0]) && ehNum(l[ct.c])).sort((a, b) => b[ct.c] - a[ct.c]).slice(0, 12);
      addTab(x, { titulo: `${c0.h || 'Item'}: ${minus(ct.h)}`, cols: [{ t: c0.h || 'Item' }, { t: ct.h, fmt: fmtNum(rk.map(l => l[ct.c])) }], linhas: rk.map(l => [String(l[0]), redondo(l[ct.c])]) }, { tipo: 'barra' , series: [1] });
      // Colunas de dia (01/12, 02/12...): evolução das linhas de total.
      const dias = cols.filter(c => c.tipo === 'num' && /^\d{2}\/\d{2}/.test(c.h));
      const tl = totais.filter(l => dias.some(d => ehNum(l[d.c]))).slice(0, 3);
      if (dias.length >= 5 && tl.length) {
        addTab(x, { titulo: 'Evolução por dia', cols: [{ t: 'Dia' }, ...tl.map(l => ({ t: String(l[0]).trim().slice(0, 30), fmt: 'num' }))], linhas: dias.map(d => [d.h.slice(0, 5), ...tl.map(l => (ehNum(l[d.c]) ? redondo(l[d.c]) : null))]) }, { tipo: 'linha', series: tl.map((_, i) => i + 1), largo: true });
      }
      continue;
    }
    const cats = cols.filter(c => c.tipo === 'cat').sort((a, b) => prefDe(a.h) - prefDe(b.h));
    const datas = cols.filter(c => c.tipo === 'data');
    const pes = ci(c => c.tipo === 'ident' && c.pessoa) || ci(c => c.tipo === 'ident' && c.mat);
    // Números que se somam, sem os que dão zero; horas, quantidade e valor vêm primeiro.
    const somas = nums.filter(c => !c.media && c.nums.some(v => v !== 0)).sort((a, b) => (SOMA_PREF.test(b.n) ? 1 : 0) - (SOMA_PREF.test(a.n) ? 1 : 0));
    // 3) Lista já resumida: um item por linha (primeira coluna texto, sem repetir) e números ao lado.
    const itens = c0 && typeof dados[0][0] === 'string' && new Set(dados.map(l => norm(l[0]))).size === dados.length;
    if (itens && nums.length && !datas.length && !pes && dados.length <= 40 && !cats.some(c => c.c !== 0)) {
      const cn = somas[0] || nums[0];
      if (!cn.media) addKpi({ rot: comAba(`${cn.h} (total)`, x), v: redondo(cn.nums.reduce((s, v) => s + v, 0)), fmt: fmtNum(cn.nums), det: `${dados.length} itens em ${c0.h ? minus(c0.h) : 'lista'}` });
      const ns = [cn, ...nums.filter(c => c !== cn)].slice(0, 3);
      const rk = dados.filter(l => !vazio(l[0])).sort((a, b) => (ehNum(b[cn.c]) ? b[cn.c] : -1e15) - (ehNum(a[cn.c]) ? a[cn.c] : -1e15)).slice(0, 15);
      const dois = ns.length >= 2 && !ns[1].media && !cn.media;
      addTab(x, { titulo: dois ? `${cn.h} e ${minus(ns[1].h)} por ${minus(c0.h || 'item')}` : `${cn.h} por ${minus(c0.h || 'item')}`, cols: [{ t: c0.h || 'Item' }, ...ns.map(c => ({ t: c.h, fmt: c.media ? 'num' : fmtNum(c.nums) }))], linhas: rk.map(l => [String(l[0]), ...ns.map(c => (ehNum(l[c.c]) ? redondo(l[c.c]) : null))]) },
        dois ? { tipo: 'barra', series: [1, 2] } : { tipo: rk.length <= 6 && !cn.media && rk.every(l => ehNum(l[cn.c]) && l[cn.c] >= 0) ? 'rosca' : 'barra', series: [1] });
      continue;
    }
    // 4) Lista de registros: quantos, quem, quando, quanto e por quê.
    const ds = datas.length ? datas[0].datas.slice().sort() : [];
    addKpi({ rot: varias ? comAba('Registros', x) : 'Registros na planilha', v: dados.length, fmt: 'int', det: ds.length ? `${datas[0].h}: de ${brAno(ds[0])} a ${brAno(ds[ds.length - 1])}` : `Linhas da aba ${x.aba}` });
    if (pes) addKpi({ rot: comAba('Pessoas', x), v: new Set(pes.vs.map(norm)).size, fmt: 'int', det: `Diferentes na coluna ${pes.h}` });
    for (const c of [...somas, ...nums.filter(c => c.media)].slice(0, 3)) {
      const v = c.media ? c.nums.reduce((s, y) => s + y, 0) / c.nums.length : c.nums.reduce((s, y) => s + y, 0);
      addKpi({ rot: comAba(`${c.h}${c.media ? ' (média)' : ' (total)'}`, x), v: c.media ? Math.round(v * 10) / 10 : redondo(v), fmt: c.media ? 'num' : fmtNum(c.nums), det: c.media ? `Média de ${c.nums.length} registros` : `Soma de ${c.nums.length} registros` });
    }
    const soma = somas[0];
    cats.slice(0, 4).forEach((c, i) => {
      const l = contar(dados, c.c, soma);
      if (i === 0 && l.length) addKpi({ rot: `${c.h}: ${l[0].nome}`.slice(0, 60), v: l[0].n, fmt: 'int', det: `${String(pct(l[0].n, dados.length)).replace('.', ',')}% dos registros (o mais comum)` });
      const tcols = [{ t: c.h }, { t: 'Registros', fmt: 'int' }, { t: '% do total', fmt: 'pct1' }, ...(soma ? [{ t: soma.h, fmt: fmtNum(soma.nums) }] : [])];
      addTab(x, { titulo: por(c.h), cols: tcols, linhas: l.map(y => [y.nome, y.n, pct(y.n, dados.length), ...(soma ? [redondo(y.s)] : [])]) },
        { tipo: i === 0 && l.length <= 6 ? 'rosca' : 'barra', series: [1] });
    });
    if (ds.length) {
      const dias = [...new Set(ds)];
      const porMes = dias.length > 45 || (Date.parse(dias[dias.length - 1]) - Date.parse(dias[0])) / 864e5 > 62; const chave = d => (porMes ? d.slice(0, 7) : d);
      const m = new Map();
      dados.forEach(l => { const d = dataDe(l[datas[0].c]); if (!d) return; const k = chave(d); if (!m.has(k)) m.set(k, { n: 0, s: 0 }); const y = m.get(k); y.n++; if (soma && ehNum(l[soma.c])) y.s += l[soma.c]; });
      const ks = [...m.keys()].sort();
      if (ks.length >= 2) {
        addTab(x, { titulo: porMes ? 'Registros por mês' : 'Registros por dia', cols: [{ t: porMes ? 'Mês' : 'Dia' }, { t: 'Registros', fmt: 'int' }, ...(soma ? [{ t: soma.h, fmt: fmtNum(soma.nums) }] : [])], linhas: ks.map(k => [porMes ? mesTxt(k) : br(k), m.get(k).n, ...(soma ? [redondo(m.get(k).s)] : [])]) },
          { tipo: ks.length > 20 ? 'linha' : 'coluna', series: [1], largo: true });
      }
    }
    // Sem coluna de grupo nem data, mas com números por pessoa: quem tem mais.
    if (!cats.length && !ds.length && soma && (pes || (c0 && c0.tipo === 'ident'))) {
      const cp = pes || c0; const m = new Map();
      dados.forEach(l => { if (!ehNum(l[soma.c]) || vazio(l[cp.c])) return; const k = String(l[cp.c]).trim(); m.set(k, (m.get(k) || 0) + l[soma.c]); });
      const rk = [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12);
      addTab(x, { titulo: `${soma.h}: os maiores`, cols: [{ t: cp.h }, { t: soma.h, fmt: fmtNum(soma.nums) }], linhas: rk.map(([k, v]) => [k, redondo(v)]) }, { tipo: 'barra', series: [1] });
    }
  }
  // Gráficos largos (evolução) por último, para os de pizza/barra ficarem lado a lado.
  graficos.sort((a, b) => (a.largo ? 1 : 0) - (b.largo ? 1 : 0));
  return { kpis, tabelas, graficos };
}
