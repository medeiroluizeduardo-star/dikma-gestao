// Dikma Gestão — Folha de ponto (RH › Folha de ponto): ler o relatório "Apuração Colaborador" do Senior, traduzir as
// situações do ponto para os códigos do sistema (situacao.js) e comparar com a Escala do dia.
// Funções puras (sem banco e sem tela). A tela fica em telas/folha-ponto.js; o banco em nucleo/data.js › ponto*.
//
// O arquivo (HRAP001) vem do Senior todo dia, acumulado desde o começo do período. Linhas, já como listas de células:
//   [8557, 'NOME']                                   → início (ou continuação, depois da quebra de página) de uma pessoa
//   [117, 1, 24, '07:00 11:00 12:00 17:00']           → escala, turma, horário (9996 a 9999 = folga/DSR) e o previsto
//   ['03/11', 'Ter', '07:57 11:00 12:00 16:46', 1, 'Trabalhando', '008:03'] → um dia: batidas e a 1ª situação
//   [null, null, null, 197, 'Abonado pelo gestor', '000:57']               → outra situação do mesmo dia
//   ['Período:', '01/11/2026', 'a', '08/12/2026'] e 'HRAP001.APU  -  08/12/2026  -  10:07:06 ...' → período e geração
// Dia que não aparece para a pessoa = sem apuração (folga, DSR ou ainda não chegou).
// O dia em que o arquivo foi gerado vem incompleto (quem ainda está trabalhando aparece com "saída antecipada"):
// ele é guardado como "parcial" e só serve para ver quem ainda não bateu a entrada.

// Situações do Senior → código do sistema. t: 'trab' (trabalhou), 'he' (hora extra), 'atr', 'sa', 'ab' (abono),
// 'ft', 'at', 'af', 'fe', 'f' (folga), 'conf' (conferir: batida com problema), 'info' (só informação).
export const SENIOR = {
  1: ['Trabalhando', 'trab'], 51: ['Trabalho noturno', 'trab'], 355: ['Trabalho externo', 'trab'],
  351: ['Adicional noturno', 'info'], 353: ['Interjornada', 'info'],
  303: ['Horas extras 100%', 'he'], 306: ['Horas extras 60%', 'he'], 307: ['Horas extras 60% noturnas', 'he'], 308: ['Horas extras 120%', 'he'], 309: ['Horas extras 120% noturnas', 'he'],
  103: ['Atraso', 'atr'], 101: ['Saída antecipada', 'sa'], 102: ['Saída antecipada noturna', 'sa'],
  197: ['Abonado pelo gestor', 'ab'], 18: ['Abono judicial', 'ab'], 17: ['Doação de sangue', 'ab'], 20: ['Óbito familiar', 'ab'], 208: ['Licença casamento', 'ab'], 11: ['Licença paternidade', 'ab'],
  123: ['Falta', 'ft'],
  14: ['Atestado', 'at'], 64: ['Atestado noturno', 'at'], 68: ['Declaração de comparecimento médico', 'at'], 25: ['Atestado acompanhamento de menor', 'at'],
  3: ['Auxílio doença', 'af'], 53: ['Auxílio doença noturno', 'af'], 4: ['Acidente de trabalho', 'af'], 54: ['Acidente de trabalho noturno', 'af'], 6: ['Licença maternidade', 'af'], 22: ['Aposentadoria', 'af'], 125: ['Afastamento rescisão indireta', 'af'],
  2: ['Férias', 'fe'], 52: ['Férias noturnas', 'fe'],
  26: ['Folga', 'f'],
  999: ['Marcações inválidas', 'conf'], 319: ['Problema no relógio de ponto', 'conf'], 99: ['Outros', 'conf']
};
// Código que o Senior trouxer e não estiver na tabela: pelo nome.
export function tipoSenior(cod, nome = '') {
  if (SENIOR[cod]) return SENIOR[cod][1];
  const n = String(nome).toLowerCase();
  if (/hora.*extra/.test(n)) return 'he';
  if (/falta/.test(n)) return 'ft';
  if (/f[ée]rias/.test(n)) return 'fe';
  if (/atestado|declara/.test(n)) return 'at';
  if (/aux[ií]lio|acidente|afastamento|licen[çc]a mat|aposentad/.test(n)) return 'af';
  if (/atraso/.test(n)) return 'atr';
  if (/sa[ií]da antecipada/.test(n)) return 'sa';
  if (/abon|licen[çc]a|[óo]bito|doa[çc][ãa]o/.test(n)) return 'ab';
  if (/folga|dsr|compensad/.test(n)) return 'f';
  if (/trabalh/.test(n)) return 'trab';
  if (/adicional|interjornada/.test(n)) return 'info';
  return 'conf';
}
export const nomeSenior = (cod, nome = '') => (SENIOR[cod] ? SENIOR[cod][0] : String(nome || 'Código ' + cod).trim());

// Extrato do ponto (RH › Folha de ponto): as situações do Senior agrupadas como o RH acompanha.
export const SIT_PONTO = {
  trab: 'Trabalhando', he60: 'Hora extra 60%', he120: 'Hora extra 120%', inter: 'Interjornada', inval: 'Marcações inválidas',
  falta: 'Faltas', atest: 'Atestados', abono: 'Abonado', ferias: 'Férias', sa: 'Saída antecipada', atr: 'Atraso',
  decl: 'Declaração de comparecimento', outros: 'Outros'
};
export function catSenior(cod, nome = '') {
  const c = +cod;
  if ([1, 51, 355].includes(c)) return 'trab';
  if ([306, 307].includes(c)) return 'he60';
  if ([308, 309].includes(c)) return 'he120';
  if (c === 353) return 'inter';
  if (c === 999) return 'inval';
  if (c === 123) return 'falta';
  if (c === 68) return 'decl';
  if ([14, 64, 25].includes(c)) return 'atest';
  if (c === 197) return 'abono';
  if ([2, 52].includes(c)) return 'ferias';
  if ([101, 102].includes(c)) return 'sa';
  if (c === 103) return 'atr';
  if (SENIOR[c]) return 'outros';
  if (/declara/i.test(nome)) return 'decl';
  const t = tipoSenior(c, nome);
  return { trab: 'trab', ft: 'falta', at: 'atest', fe: 'ferias', sa: 'sa', atr: 'atr' }[t] || (/interjornada/i.test(nome) ? 'inter' : /inv[áa]lid/i.test(nome) ? 'inval' : 'outros');
}
// Hora extra noturna? (para separar diurnas e noturnas na Medição)
export const heNoturna = (cod, nome = '') => [307, 309].includes(+cod) || (!SENIOR[+cod] && /noturn/i.test(nome) && tipoSenior(cod, nome) === 'he');
// Situações de um dia do ponto ({ s }) → [{ cat, nome, min }] e o conjunto de categorias.
export function extratoDia(x) {
  const l = sitsDe(x && x.s).map(([cod, min, nome]) => ({ cat: catSenior(cod, nome), nome: nomeSenior(cod, nome), min: min || 0 }));
  return { l, cats: new Set(l.map(z => z.cat)) };
}

// '008:03' → 483 minutos
export const minutos = s => { const m = /^(\d+):(\d{2})$/.exec(String(s || '').trim()); return m ? +m[1] * 60 + +m[2] : 0; };
export const horasTexto = min => { const h = Math.floor(min / 60), m = min % 60; return `${h}h${m ? String(m).padStart(2, '0') : ''}`; };
const DATA_BR = /^(\d{2})\/(\d{2})\/(\d{4})$/;
const isoBR = s => { const m = DATA_BR.exec(String(s || '').trim()); return m ? `${m[3]}-${m[2]}-${m[1]}` : ''; };
const vazio = v => v == null || v === '';
const txt = v => (vazio(v) ? '' : String(v).trim());
const num = v => (typeof v === 'number' ? v : /^\d+$/.test(txt(v)) ? +txt(v) : NaN);

// linhas: lista de linhas (cada uma uma lista de células), como XLSX.utils.sheet_to_json(ws, { header: 1 }).
// Devolve { ini, fim, gerado: 'AAAA-MM-DD', hora: 'HH:MM', pessoas: Map(mat → { mat, nome, dias: { 'AAAA-MM-DD': { b, pv, s: [[cod, min]] } } }) }
export function lerApuracao(linhas) {
  const out = { ini: '', fim: '', gerado: '', hora: '', pessoas: new Map() };
  let p = null, dia = null, pv = '', cab = false; // cab: dentro do cabeçalho da página (a linha [1, 'EMPRESA'] não é pessoa)
  const anoDe = (dd, mm) => { // o arquivo só traz dd/mm: o ano vem do período (que pode cruzar a virada do ano)
    const fa = out.fim ? +out.fim.slice(0, 4) : new Date().getFullYear();
    const d = `${fa}-${mm}-${dd}`; return out.fim && d > out.fim ? `${fa - 1}-${mm}-${dd}` : d;
  };
  for (const l0 of linhas || []) {
    const l = Array.isArray(l0) ? l0 : []; const a = l[0], b = l[1], c = l[2], d = l[3], e = l[4], f = l[5];
    const ta = txt(a);
    if (/^HRAP\d+/i.test(ta)) { const m = /(\d{2}\/\d{2}\/\d{4})\s*-\s*(\d{2}:\d{2})/.exec(ta); if (m) { out.gerado = isoBR(m[1]); out.hora = m[2]; } continue; }
    if (/^per[ií]odo/i.test(ta)) { out.ini = isoBR(b) || out.ini; out.fim = isoBR(d) || out.fim; continue; }
    if (/^total colaborador/i.test(ta)) { p = null; dia = null; continue; }
    if (/^apura/i.test(ta)) { cab = true; dia = null; continue; }
    if (/^dia\s+marca/i.test(ta)) { cab = false; dia = null; continue; }
    if (cab || /^(pag\.|escala$|situa)/i.test(ta)) { dia = null; continue; }
    // pessoa: matrícula + nome (o nome não começa com número nem é hora)
    if (Number.isFinite(num(a)) && typeof b === 'string' && b.trim() && !/^\d/.test(b.trim()) && vazio(c) && vazio(d)) {
      const mat = String(num(a)); p = out.pessoas.get(mat);
      if (!p) { p = { mat, nome: b.trim(), dias: {} }; out.pessoas.set(mat, p); }
      dia = null; pv = ''; continue;
    }
    if (!p) continue;
    // escala, turma e horário: vale para os dias seguintes
    if (Number.isFinite(num(a)) && Number.isFinite(num(b)) && Number.isFinite(num(c))) { const h = num(c); pv = h >= 9990 ? 'folga' : txt(d); dia = null; continue; }
    const md = /^(\d{2})\/(\d{2})$/.exec(ta);
    if (md) { const dt = anoDe(md[1], md[2]); dia = p.dias[dt] = { b: txt(c), pv, s: [] }; }
    if (dia && Number.isFinite(num(d))) dia.s.push([num(d), minutos(f), ...(SENIOR[num(d)] ? [] : [txt(e)])]);
  }
  return out;
}

// O banco não guarda lista dentro de lista: as situações do dia vão como texto "cod:min;cod:min" (com ":nome" quando o
// código não está na tabela). sitsDe aceita as duas formas.
export const sitsTexto = l => (l || []).map(([c, m, n]) => `${c}:${m || 0}${n ? ':' + String(n).replace(/[;:]/g, ' ') : ''}`).join(';');
export function sitsDe(s) {
  if (Array.isArray(s)) return s;
  return String(s || '').split(';').filter(Boolean).map(x => { const [c, m, n] = x.split(':'); return n ? [+c, +m || 0, n] : [+c, +m || 0]; });
}

// O dia de uma pessoa no ponto → { cod, he (minutos), conf, sits: ['Trabalhando', ...] }.
// cod: P, HE (só hora extra, dia de folga trabalhado), ATR, SA, FT, AT, AF, FE, AB, F ou '' (sem situação).
export function resumoDia(x) {
  if (!x) return { cod: '', he: 0, conf: false, sits: [] };
  const tipos = new Set(); let he = 0; const sits = [];
  for (const [cod, min, nome] of sitsDe(x.s)) {
    const t = tipoSenior(cod, nome); tipos.add(t); if (t === 'he') he += min || 0;
    sits.push(nomeSenior(cod, nome));
  }
  const conf = tipos.has('conf');
  let cod = '';
  if (tipos.has('trab')) cod = tipos.has('atr') ? 'ATR' : tipos.has('sa') ? 'SA' : 'P';
  else if (tipos.has('he')) cod = 'HE';
  else if (tipos.has('ft')) cod = 'FT';
  else if (tipos.has('at')) cod = 'AT';
  else if (tipos.has('af')) cod = 'AF';
  else if (tipos.has('fe')) cod = 'FE';
  else if (tipos.has('ab')) cod = 'AB';
  else if (tipos.has('f')) cod = 'F';
  // com batida e sem situação (dia ainda aberto): veio
  if (!cod && /\d{2}:\d{2}/.test(x.b || '')) cod = 'P';
  return { cod, he, conf, sits };
}
// Primeira batida do dia (entrada)
export const entrada = x => { const m = /\d{2}:\d{2}/.exec((x && x.b) || ''); return m ? m[0] : ''; };

// Grupo de cada código, para comparar o ponto com a Escala do dia sem se prender a detalhe.
const GRUPO = { P: 'veio', HE: 'veio', ATR: 'veio', SA: 'veio', TR: 'veio', FT: 'falta', ASO: 'falta', AT: 'atestado', AF: 'afastado', FE: 'ferias', F: 'folga', DS: 'folga', '': 'folga', AB: 'abono', SP: 'suspensao' };
export const grupoCod = c => GRUPO[c || ''] || 'outro';
const NOME = { P: 'presente', HE: 'hora extra', ATR: 'atraso', SA: 'saída antecipada', TR: 'treinamento', FT: 'falta', ASO: 'ASO vencido', AT: 'atestado', AF: 'afastado', FE: 'férias', F: 'folga', DS: 'desligado', '': 'sem registro', AB: 'abono', SP: 'suspensão' };
export const nomeCod = c => NOME[c || ''] || String(c || '').toLowerCase();

// Compara um dia. ponto: resumoDia(...) ou null (sem apuração no dia); sis: { v, auto, por } (código da Frequência).
// parcial: dia em que o arquivo foi gerado (incompleto). Devolve null (bateu) ou { nivel: 'alta' | 'detalhe', tipo, texto }.
//   alta    = o ponto e a escala dizem coisas diferentes (falta × presente, atestado × falta...): o líder confere
//   detalhe = os dois dizem que veio, mas um tem atraso, saída antecipada ou hora extra e o outro não
export function compararDia(ponto, sis, { parcial = false } = {}) {
  if (sis && sis.por === 'admissao') return null; // antes da admissão não há o que comparar
  const pc = ponto ? ponto.cod : ''; const sv = (sis && sis.v) || '';
  const gp = grupoCod(pc), gs = grupoCod(sv);
  const t = `Ponto: ${nomeCod(pc)} · Escala: ${nomeCod(sv)}`;
  if (parcial) { // hoje: só quem a escala espera e ainda não bateu a entrada
    if (gs === 'veio' && !(ponto && (ponto.cod || /\d{2}:\d{2}/.test(ponto.b || '')))) return { nivel: 'alta', tipo: 'semEntrada', texto: 'Sem entrada no ponto até agora · Escala: ' + nomeCod(sv) };
    return null;
  }
  if (ponto && ponto.conf) return { nivel: 'alta', tipo: 'conferir', texto: 'Batida com problema no ponto (marcação inválida ou relógio) · Escala: ' + nomeCod(sv) };
  if (gp === gs) {
    if (gp === 'veio' && pc !== sv && !(pc === 'P' && sv === 'TR')) return { nivel: 'detalhe', tipo: 'detalhe', texto: t };
    return null;
  }
  // folga da escala e o ponto sem nada, abono ou folga: bate
  if (gs === 'folga' && (gp === 'folga' || gp === 'abono')) return null;
  // abono no ponto com presença na escala: detalhe (abono de minutos)
  if (gp === 'abono' && gs === 'veio') return { nivel: 'detalhe', tipo: 'detalhe', texto: t };
  // desligado na escala e nada no ponto: bate
  if (sv === 'DS' && gp === 'folga') return null;
  const tipo = gp === 'falta' && gs === 'veio' ? 'faltaPonto' : gp === 'veio' && (gs === 'falta' || gs === 'folga') ? 'veioPonto' : gp === 'folga' && gs === 'veio' ? 'semRegistro' : 'diferente';
  return { nivel: 'alta', tipo, texto: t };
}
export const TIPOS_DIF = {
  faltaPonto: 'Falta no ponto, presente na escala',
  veioPonto: 'Trabalhou pelo ponto, escala com falta ou folga',
  semRegistro: 'Escala diz que trabalha, ponto sem registro',
  conferir: 'Batida com problema',
  diferente: 'Situações diferentes',
  semEntrada: 'Sem entrada hoje',
  detalhe: 'Atraso, saída ou hora extra diferentes'
};

// Antes da admissão ninguém tem ponto: tira do arquivo lido os dias anteriores à data de admissão da ficha.
// admDe(mat) → 'AAAA-MM-DD' ou ''. Muda o lido e devolve quantos dias saíram.
export function tirarAntesDaAdmissao(lido, admDe) {
  let n = 0;
  for (const p of (lido && lido.pessoas && lido.pessoas.values()) || []) {
    const adm = admDe(p.mat); if (!adm) continue;
    for (const dt of Object.keys(p.dias || {})) if (dt < adm) { delete p.dias[dt]; n++; }
  }
  return n;
}
// Do arquivo lido para o banco: um documento por dia (ponto/{AAAA-MM-DD}), só com as matrículas que estão no sistema
// (o arquivo traz a Dikma inteira). ok: Set das matrículas aceitas. ate: último dia aceito (o dia da geração).
// desde: primeiro dia gravado. Devolve { dias: { dt: { p: { mat: { b, pv, s: 'cod:min;...' } }, n } }, ligadas, fora }.
export function pontoParaBanco(lido, ok, { desde = '', ate = '' } = {}) {
  const dias = {}; let ligadas = 0, fora = 0; const todos = [];
  for (const p of lido.pessoas.values()) {
    if (!ok.has(p.mat)) { fora++; continue; }
    ligadas++; todos.push(p.mat);
    for (const [dt, x] of Object.entries(p.dias)) {
      if ((desde && dt < desde) || (ate && dt > ate)) continue;
      const d = (dias[dt] ||= { p: {}, n: 0 });
      d.p[p.mat] = { b: x.b || '', pv: x.pv || '', s: sitsTexto(x.s) }; d.n++;
    }
  }
  // todas as matrículas do arquivo que bateram com o sistema (para achar quem está na escala e não aparece no ponto)
  const t = todos.join(','); for (const d of Object.values(dias)) d.todos = t;
  return { dias, ligadas, fora };
}

// Linhas da tabela de diferenças de um dia. pessoas: [{ mat, nome, grupo, area, conj, sis: { v, auto, por } }]
// (as pessoas da Frequência com matrícula). docDia: o documento ponto/{dt} (ou null). Quem não tem matrícula fica de fora.
export function diferencasDoDia(pessoas, docDia, { parcial = false } = {}) {
  const P = (docDia && docDia.p) || {}; const out = [];
  for (const x of pessoas) {
    if (!x.mat) continue;
    const pd = P[x.mat]; const r = pd ? { ...resumoDia(pd), b: pd.b } : null;
    if (!docDia) continue;
    const dif = compararDia(r, x.sis, { parcial });
    if (dif) out.push({ ...x, ponto: r, batidas: pd ? pd.b : '', entrada: entrada(pd), dif });
  }
  const ordem = { faltaPonto: 0, semEntrada: 0, veioPonto: 1, semRegistro: 2, conferir: 3, diferente: 4, detalhe: 9 };
  return out.sort((a, b) => (ordem[a.dif.tipo] - ordem[b.dif.tipo]) || String(a.nome).localeCompare(String(b.nome)));
}

// Números do dia pelo ponto (só quem está no sistema): veio, faltas, atestados, afastados, férias e horas extras.
export function numerosDoDia(docDia) {
  const t = { pessoas: 0, veio: 0, FT: 0, AT: 0, AF: 0, FE: 0, he: 0, conf: 0 };
  for (const x of Object.values((docDia && docDia.p) || {})) {
    const r = resumoDia(x); t.pessoas++; if (grupoCod(r.cod) === 'veio') t.veio++; if (r.cod in t) t[r.cod]++; t.he += r.he; if (r.conf) t.conf++;
  }
  return t;
}

// Resumo da competência por pessoa (para o fechamento): dias trabalhados, faltas, atestados, afastado, férias,
// abonos, horas extras (minutos), atrasos e quantas diferenças com a escala.
export function resumoPessoaPonto(docs, mat) {
  const t = { trab: 0, FT: 0, AT: 0, AF: 0, FE: 0, AB: 0, ATR: 0, SA: 0, he: 0, conf: 0 };
  for (const [, d] of Object.entries(docs || {})) {
    if (!d || d.parcial) continue;
    const x = (d.p || {})[mat]; if (!x) continue;
    const r = resumoDia(x);
    if (grupoCod(r.cod) === 'veio') t.trab++;
    for (const [cod] of sitsDe(x.s)) { const tp = tipoSenior(cod); if (tp === 'atr') t.ATR++; if (tp === 'sa') t.SA++; }
    if (['FT', 'AT', 'AF', 'FE', 'AB'].includes(r.cod)) t[r.cod]++;
    t.he += r.he; if (r.conf) t.conf++;
  }
  return t;
}

// ---------- Para o líder (Escala do dia): só o código do dia e a entrada, sem as outras batidas ----------
// 'FT|' · 'P|07:57' · 'P|07:57|c' (c = batida com problema)
export function codLider(x) { const r = resumoDia(x); return `${r.cod}|${entrada(x)}${r.conf ? '|c' : ''}`; }
export function deLider(s) { const [cod = '', e = '', c = ''] = String(s || '').split('|'); return { cod, e, conf: c === 'c' }; }
// Um documento por conjunto com os dias fechados do arquivo (de desde até o dia antes da geração).
// matsDe: { conj: Set(matrículas das pessoas da Escala daquele conjunto) }.
export function pontoParaLider(lido, matsDe, { desde = '', ate = '' } = {}) {
  const out = {};
  for (const [k, mats] of Object.entries(matsDe)) {
    const d = {}; const todos = [];
    for (const p of lido.pessoas.values()) {
      if (!mats.has(p.mat)) continue; todos.push(p.mat);
      for (const [dt, x] of Object.entries(p.dias)) {
        if ((desde && dt < desde) || (ate && dt >= ate)) continue;
        (d[dt] ||= {})[p.mat] = codLider(x);
      }
    }
    if (todos.length) out[k] = { d, todos: todos.join(',') };
  }
  return out;
}
// Diferenças que o líder confere. pessoas: [{ id, mat, nome, area }] (as da Escala do conjunto); docLider: pontoLider/{conj};
// sitDe(c, dt) → { v, auto }; pode(c, dt) → o líder mexe nesse dia (área dele e dia não validado); resposta(chave) → a
// resposta já dada (situacao.pt). Quem não está no arquivo fica de fora (o RH vê na Folha de ponto).
// Devolve [{ c, dt, chave, ponto, dif, resp }], do dia mais recente para o mais antigo.
/**
 * @param {any[]} pessoas
 * @param {any} docLider
 * @param {{ sitDe: (c: any, dt: string) => any, pode?: (c: any, dt: string) => boolean, resposta?: (chave: string) => any, hoje?: string }} [op]
 */
export function difsLider(pessoas, docLider, op) {
  const { sitDe, pode = () => true, resposta = () => null, hoje = '' } = op || /** @type {any} */ ({});
  if (!docLider || !docLider.d) return [];
  const noArq = new Set(String(docLider.todos || '').split(',').filter(Boolean));
  const out = [];
  for (const dt of Object.keys(docLider.d).sort().reverse()) {
    if (hoje && dt >= hoje) continue;
    const dia = docLider.d[dt] || {};
    for (const c of pessoas) {
      const mat = String(c.mat == null ? '' : c.mat).trim(); const m = /^\d+$/.test(mat) ? String(+mat) : mat;
      if (!m || !noArq.has(m) || !pode(c, dt)) continue;
      const ponto = dia[m] ? deLider(dia[m]) : null;
      const dif = compararDia(ponto ? { cod: ponto.cod, conf: ponto.conf, he: 0, sits: [] } : null, sitDe(c, dt));
      if (!dif || dif.nivel !== 'alta') continue;
      const chave = c.id + '|' + dt;
      out.push({ c, dt, chave, ponto, dif, resp: resposta(chave) });
    }
  }
  return out;
}
export const MOTIVOS_PONTO = ['Esqueceu de bater o ponto', 'Relógio de ponto com problema', 'Trabalhou em outro local', 'Troca de turno combinada', 'Outro'];
// Matrícula de uma pessoa das Atividades: a dela ou, sem ela, a da ficha do RH com o mesmo nome.
export const nomeChave = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
export function matsPorNome(fichas) { const m = new Map(); for (const f of fichas || []) if (f && f.mat && f.nome) m.set(nomeChave(f.nome), String(f.mat)); return m; }
export function matDaPessoa(c, porNome) { const s = String((c && c.mat) || (porNome && porNome.get(nomeChave(c && c.nome))) || '').trim(); return /^\d+$/.test(s) ? String(+s) : s; }
// Matrícula do ponto (Senior) diferente da do sistema: o RH liga na importação e a ficha guarda matPonto.
// Devolve Map(matrícula do ponto → matrícula do sistema).
const soMat = m => { const s = String(m == null ? '' : m).replace(/\.0$/, '').trim(); return /^\d+$/.test(s) ? String(+s) : s; };
export function apelidosDoPonto(fichas) {
  const m = new Map();
  for (const f of fichas || []) { const a = soMat(f && f.matPonto), s = soMat(f && f.mat); if (a && s && a !== s) m.set(a, s); }
  return m;
}
// Troca, no arquivo lido, a matrícula do ponto pela do sistema (lido.pessoas é refeito). Se a matrícula do sistema
// também aparece no arquivo, não troca (não junta duas pessoas). Devolve [{ nome, mat, matPonto }] dos trocados.
export function aplicarApelidos(lido, apelidos) {
  const feitos = []; if (!apelidos || !apelidos.size) return feitos;
  const novo = new Map();
  for (const [k, p] of lido.pessoas) {
    const s = apelidos.get(k);
    if (s && !lido.pessoas.has(s)) { novo.set(s, { ...p, mat: s }); feitos.push({ nome: p.nome, mat: s, matPonto: k }); } else novo.set(k, p);
  }
  lido.pessoas = novo; return feitos;
}
// Mesmo nome, outra matrícula: gente do arquivo cuja matrícula não é de ninguém do sistema com aquele nome, e que tem
// UMA pessoa do sistema com o mesmo nome e matrícula que não aparece no arquivo. sis: [{ mat, nome }] (fichas e Escala).
// Devolve [{ nome, matPonto, mat }]; homônimo (duas pessoas do sistema com o nome) fica de fora.
export function mesmoNomeOutraMat(lido, sis) {
  const porNome = new Map();
  for (const x of sis || []) {
    const mat = soMat(x && x.mat), k = nomeChave(x && x.nome); if (!mat || !k) continue;
    const s = porNome.get(k) || new Set(); s.add(mat); porNome.set(k, s);
  }
  const out = [];
  for (const p of lido.pessoas.values()) {
    const mats = porNome.get(nomeChave(p.nome)); if (!mats || mats.has(p.mat)) continue;
    const l = [...mats].filter(m => !lido.pessoas.has(m));
    if (l.length === 1 && mats.size === 1) out.push({ nome: p.nome, matPonto: p.mat, mat: l[0] });
  }
  return out.sort((a, b) => a.nome.localeCompare(b.nome));
}

// O que fazer em cada tipo de diferença (explicação da tela e do card do líder).
export const EXPLICA = {
  faltaPonto: 'O ponto não tem batida, mas a escala diz que a pessoa veio. Se faltou, corrija a escala para falta; se veio e esqueceu de bater, o líder diz que a escala está certa.',
  veioPonto: 'O ponto tem batida, mas a escala marca falta ou folga. Se trabalhou, corrija a escala (presente ou hora extra).',
  semRegistro: 'A escala diz que a pessoa trabalha, mas o ponto não tem nada no dia (nem falta). Confira se ela veio e se a matrícula da ficha está certa.',
  conferir: 'O ponto marcou batida inválida ou problema no relógio. Confira com a pessoa e com o líder.',
  diferente: 'O ponto e a escala dizem coisas diferentes (ex.: atestado × falta). Ajuste a escala para o que for o certo.',
  semEntrada: 'Hoje: a escala espera a pessoa, mas ela ainda não bateu a entrada até a hora do arquivo.',
  detalhe: 'Os dois dizem que a pessoa veio, mas um tem atraso, saída antecipada ou hora extra e o outro não.'
};
// Hora extra do dia: o que o ponto mostra (minutos) × o que está na escala. Devolve null (bate) ou o texto da diferença.
// heSis: true quando a escala tem hora extra no dia (código HE ou hora extra lançada na Operação). Tolerância de 30 min.
export function difHE(minPonto, heSis) {
  if (minPonto >= 30 && !heSis) return `Ponto com ${horasTexto(minPonto)} de hora extra; escala sem hora extra`;
  if (heSis && minPonto < 30) return 'Escala com hora extra; ponto sem hora extra';
  return null;
}

// ---------- Para a Medição (Gestão › Medição): pontoMed/{AAAA-MM} = { d: { dt: 'mat:COD[:minHE];...' } } ----------
// Só os dias fechados (o parcial fica de fora); cada pessoa com o código do dia e os minutos de hora extra (total e noturna).
export function pontoParaMedicao(dias) {
  const out = {};
  for (const [dt, x] of Object.entries(dias || {})) {
    if (!x || x.parcial) continue;
    const l = [];
    for (const [mat, p] of Object.entries(x.p || {})) {
      const r = resumoDia(p); if (!r.cod && !r.he) continue;
      const not = sitsDe(p.s).reduce((n, [cod, min, nome]) => n + (tipoSenior(cod, nome) === 'he' && heNoturna(cod, nome) ? min || 0 : 0), 0);
      l.push(`${mat}:${r.cod}${r.he ? ':' + r.he + (not ? ':' + not : '') : ''}`);
    }
    (out[dt.slice(0, 7)] ||= {})[dt] = l.join(';');
  }
  return out;
}
// 'mat:COD:minHE:minHEnoturna;...' → Map(mat → { cod, he, heN })
export function medDia(s) {
  const m = new Map();
  for (const t of String(s || '').split(';')) { if (!t) continue; const [mat, cod = '', he = '0', heN = '0'] = t.split(':'); m.set(mat, { cod, he: +he || 0, heN: +heN || 0 }); }
  return m;
}

// Validação do RH, dia a dia (RH › Folha de ponto): vale o ponto, vale a escala ou vale o que o RH marcou.
// Fica junto da resposta do líder: situacao.pt['PESSOA|DATA'].rh = { lado, cod, tipo, mot, obs, por, nome, em }.
//   cod  = o código da escala depois da validação · tipo = a diferença que havia (TIPOS_DIF), para a linha continuar na lista
export const LADO_VAL = { ponto: 'Validado pelo ponto', escala: 'Validado pela escala', rh: 'Validado pelo RH' };
export const validacaoDe = resp => (resp && resp.rh && LADO_VAL[resp.rh.lado] ? resp.rh : null);
// pc = o código do ponto do Senior no momento da decisão (para saber se uma importação nova mudou o ponto depois).
export function novaValidacao(resp, { lado, cod = '', tipo = '', mot = '', obs = '', pc = '' }, quem = {}) {
  if (!LADO_VAL[lado]) throw new Error('Validação desconhecida: ' + lado);
  const rh = { lado, cod: cod || '', ...(pc ? { pc: String(pc).slice(0, 6) } : {}), tipo: tipo || '', mot: String(mot || '').slice(0, 80), obs: String(obs || '').replace(/\s+/g, ' ').trim().slice(0, 150), por: quem.uid || '', nome: String(quem.nome || '').slice(0, 80), em: quem.em || '' };
  return { ...(resp || {}), rh };
}
// O ponto mudou depois da decisão (uma importação nova trouxe outro código). Decisões antigas, sem pc, não sabem.
export const pontoMudou = (rh, cod) => !!rh && !!rh.pc && !!cod && rh.pc !== cod;
// Tira a validação e mantém a resposta do líder (sem resposta do líder, a chave sai: null)
export function semValidacao(resp) { if (!resp) return null; const { rh, ...resto } = resp; void rh; return Object.keys(resto).length ? resto : null; }
// "Validado pela escala · Esqueceu de bater o ponto · Ana 09/12 10:12"
export function textoValidacao(rh) {
  if (!rh || !LADO_VAL[rh.lado]) return '';
  const quando = rh.em ? `${rh.em.slice(8, 10)}/${rh.em.slice(5, 7)} ${rh.em.slice(11, 16)}` : '';
  return [LADO_VAL[rh.lado], rh.mot, [rh.nome, quando].filter(Boolean).join(' ')].filter(Boolean).join(' · ');
}

// RH › Folha de ponto › "Por período" (17/12/2026): uma linha por pessoa e dia, com batidas, situações do Senior,
// hora extra, falta e a escala do dia. pessoas = [{ mat, nome, area, conj, c: { dia: { v } } }]; docs = { dia: doc do ponto }.
export function linhasPeriodo({ dias, pessoas, docs }) {
  const out = [];
  for (const d of dias) {
    const doc = docs && docs[d]; if (!doc || doc.parcial) continue;
    for (const p of pessoas) {
      if (!p.mat) continue; const pd = (doc.p || {})[p.mat]; if (!pd) continue;
      const r = resumoDia(pd); const e = extratoDia(pd);
      out.push({ d, mat: p.mat, nome: p.nome, area: p.area || '', conj: p.conj || '', b: pd.b || '', sits: e.l.map(y => y.nome + (y.min ? ' ' + horasTexto(y.min) : '')).join('; '),
        he: r.he || 0, falta: r.cod === 'FT', cod: r.cod || '', esc: nomeCod(p.c && p.c[d] && p.c[d].v), p });
    }
  }
  return out.sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : String(a.nome).localeCompare(String(b.nome))));
}
