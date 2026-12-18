// Dikma Gestão — RELATÓRIOS E ARQUIVO DE FOTOS (Parte 2): contas sem tela, as mesmas no navegador e nos testes do Node.
// O que está aqui: a situação de cada foto (no banco, exportada, na lixeira, arquivada fora do banco), o que pode ir
// para a lixeira ou ser apagado de vez, os nomes de pastas e arquivos do .zip, o índice (indice.csv), a conferência do
// SHA-256, os lotes de gravação, a confirmação digitada, o espaço ocupado e o conteúdo do relatório em PowerPoint
// (indicadores, por rota, grupos de fotos e limite de fotos). A tela fica em telas/fotos-arquivo.js e o PowerPoint em
// telas/fotos-pptx.js. Explicação completa em docs/fotos-atividades.md (Parte 2).
import { add, weekOf, monthOfWeek, MESES_L } from './cal.js';
import { fotosDaCel, lerRef } from './fotos.js';
import { fotoValida } from './aprovacao.js';
import { LIXEIRA_DIAS, ms, STATUS, statusFoto, ordemFotos } from './foto-status.js';
export { LIXEIRA_DIAS, ms, STATUS, statusFoto, ordemFotos };

export const MAX_FOTOS_PPTX = 500;    // fotos por relatório em PowerPoint (~150 KB cada: ~75 MB; 500 a pedido do Eduardo, 30/11/2026, gerado só no computador)
export const MAX_FOTOS_ZIP = 600;     // fotos por arquivo .zip (~90 MB na memória do aparelho)
export const FOTOS_POR_SLIDE = 4;
export const OPS_POR_LOTE = 400;      // gravações por lote (o Firestore aceita 500)

// ---------- situação de uma foto ----------
// Datas podem chegar como Date, texto ISO, número (ms) ou Timestamp do Firestore.
export const diasNaLixeira = (f, agora) => (f && f.lixeiraEm ? Math.floor((ms(agora) - ms(f.lixeiraEm)) / 864e5) : null);

// As atividades que a foto comprova. Fotos do código antigo têm ref 'semana#PID|k' (uma só).
export function refsDe(f) {
  if (f && Array.isArray(f.refs) && f.refs.length) return f.refs;
  if (f && typeof f.ref === 'string' && f.ref.includes('#')) { const [sem, resto] = f.ref.split('#'); return [`${sem}|${resto}`]; }
  return [];
}
export function partesRef(ref) {
  const p = String(ref).split('|'); if (p.length < 4) return null;
  const k = +p.pop(); const pid = p.pop(); return { semana: p.join('|'), pid, k };
}

// Relatórios separados: as fotos da Queda zero ficam na mesma coleção das atividades, com a "atividade" QZ-…
// (telas/queda-zero.js › pidFotoQZ). tipo: 'ativ' (atividades) ou 'qz' (queda zero).
// As fotos das OMs (o líder anexa ao abrir a solicitação) ficam igual, com a "atividade" OM-<id da OM>.
const comPrefixo = (f, pre) => refsDe(f).some(r => { const p = partesRef(r); return !!p && String(p.pid).startsWith(pre); });
export const ehQZ = f => comPrefixo(f, 'QZ-');
export const ehOM = f => comPrefixo(f, 'OM-');
// Melhorias (Apontar › Melhorias, contas/melhorias.js): "atividade" ML-<ordem>.
export const ehML = f => comPrefixo(f, 'ML-');
export const tipoFoto = f => (ehQZ(f) ? 'qz' : ehOM(f) ? 'om' : ehML(f) ? 'ml' : 'ativ');
export const doTipo = (fotos, tipo = 'ativ') => (fotos || []).filter(f => tipoFoto(f) === tipo);
export const TIPOS_REL = Object.freeze({ ativ: 'Atividades', ml: 'Melhorias', qz: 'Queda zero', om: 'OMs' });

// ---------- o que cada ação pode fazer ----------
// Exportar: precisa da foto completa no banco (no banco ou já exportada; a lixeira e as arquivadas não).
export const podeExportar = f => ['banco', 'exportada'].includes(statusFoto(f));
// Lixeira: só a já exportada. A foto que não bateu o SHA-256 na exportação fica fora do lote (confira o arquivo);
// pode ir sozinha com a confirmação (comDivergente).
export const podeLixeira = (f, { comDivergente = false } = {}) => statusFoto(f) === 'exportada' && (comDivergente || f.exportConf !== 'divergente');
export const podeRestaurar = f => statusFoto(f) === 'lixeira';
// Apagar de vez: só a que está na lixeira; antes dos 7 dias, só marcando "incluir as recentes".
export const podeApagarDefinitivo = (f, agora, { incluirRecentes = false } = {}) => statusFoto(f) === 'lixeira' && (incluirRecentes || diasNaLixeira(f, agora) >= LIXEIRA_DIAS);
// Separa a lista em quem pode e quem não pode, com o motivo (para a tela explicar).
export function separar(fotos, acao, { agora = Date.now(), incluirRecentes = false, comDivergente = false } = {}) {
  const sim = [], nao = [];
  for (const f of fotos) {
    const s = statusFoto(f);
    let ok = false, motivo = '';
    if (acao === 'exportar') { ok = podeExportar(f); motivo = ok ? '' : s === 'lixeira' ? 'está na lixeira' : 'já saiu do banco'; }
    else if (acao === 'lixeira') { ok = podeLixeira(f, { comDivergente }); motivo = ok ? '' : s === 'banco' ? 'ainda não foi exportada' : s === 'exportada' ? 'SHA-256 divergente na exportação' : s === 'lixeira' ? 'já está na lixeira' : 'já saiu do banco'; }
    else if (acao === 'restaurar') { ok = podeRestaurar(f); motivo = ok ? '' : 'não está na lixeira'; }
    else if (acao === 'apagar') { ok = podeApagarDefinitivo(f, agora, { incluirRecentes }); motivo = ok ? '' : s !== 'lixeira' ? 'não está na lixeira' : `na lixeira há menos de ${LIXEIRA_DIAS} dias`; }
    (ok ? sim : nao).push(ok ? f : { f, motivo });
  }
  return { sim, nao };
}

// ---------- lotes e confirmação ----------
// Ações em lotes: marcar exportada, lixeira e restaurar = 1 gravação por foto (400 por lote); apagar de vez = 2
// gravações por foto (apaga o arquivo e marca o documento leve) e a regra lê o documento leve de cada foto: o Firestore
// aceita no máximo 20 documentos lidos pelas regras num lote, então são 15 fotos por lote.
export const LOTE = Object.freeze({ exportar: OPS_POR_LOTE, lixeira: OPS_POR_LOTE, restaurar: OPS_POR_LOTE, apagar: 15 });
export function emLotes(lista, acao = 'lixeira') {
  const n = LOTE[acao] || OPS_POR_LOTE; const out = [];
  for (let i = 0; i < lista.length; i += n) out.push(lista.slice(i, i + n));
  return out;
}
// Identificador do lote de exportação: EXP-AAAAMMDD-HHMM-xxxx (hora local).
export function idLote(agora = new Date(), sufixo = Math.random().toString(36).slice(2, 6)) {
  const d = new Date(ms(agora)); const p = n => String(n).padStart(2, '0');
  return `EXP-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}-${String(sufixo).replace(/[^a-z0-9]/gi, '').slice(0, 6).toLowerCase() || 'x'}`;
}
// Texto que o administrador digita para confirmar: a quantidade (lixeira) ou "APAGAR n" (apagar de vez).
export const textoConfirmacao = (acao, n) => (acao === 'apagar' ? `APAGAR ${n}` : String(n));
export const confirmacaoOk = (digitado, acao, n) => n > 0 && String(digitado || '').trim().replace(/\s+/g, ' ').toUpperCase() === textoConfirmacao(acao, n);

// ---------- conferência do SHA-256 ----------
// esperado = sha gravado pelo aparelho na hora da foto · calculado = sha dos bytes baixados agora.
export function conferirSha(esperado, calculado) {
  if (calculado == null) return 'sem-arquivo';
  if (!esperado) return 'sem-sha';
  return String(esperado).toLowerCase() === String(calculado).toLowerCase() ? 'ok' : 'divergente';
}
export const CONF_TXT = { ok: 'conferida', divergente: 'DIVERGENTE', 'sem-sha': 'sem SHA gravado (não conferida)', 'sem-arquivo': 'SEM ARQUIVO no banco (não exportada)' };

// ---------- espaço ----------
// No banco a foto fica em texto base64 (4/3 do arquivo) + a miniatura + os campos (~0,6 KB).
export const bytesArquivo = f => Math.ceil(((f && (f.bytes || f.tamanho)) || 0) * 4 / 3);
export const bytesLeve = f => String((f && f.thumb) || '').length + 600;
export function resumoEspaco(fotos, agora = Date.now()) {
  const por = Object.fromEntries(Object.keys(STATUS).map(s => [s, { n: 0, bytes: 0 }]));
  let total = 0, liberavel = 0, prontas = 0;
  for (const f of fotos) {
    const s = statusFoto(f); const b = (s === 'arquivada' ? 0 : bytesArquivo(f)) + bytesLeve(f);
    por[s].n++; por[s].bytes += b; total += b;
    if (s === 'lixeira') { liberavel += bytesArquivo(f); if (podeApagarDefinitivo(f, agora)) prontas++; }
  }
  return { n: fotos.length, bytes: total, por, liberavel, prontas };
}
export function fmtBytes(b) {
  const v = Number(b) || 0;
  if (v < 1024) return `${v} B`;
  if (v < 1024 * 1024) return `${Math.round(v / 1024)} KB`;
  const mb = v / 1024 / 1024; return `${(mb >= 100 ? Math.round(mb) : Math.round(mb * 10) / 10).toString().replace('.', ',')} MB`;
}

// ---------- período ----------
// Semana padrão: segunda a domingo da semana de `hoje` (desloc = -1 é a semana passada).
export function periodoSemana(hoje, desloc = 0) { const de = add(weekOf(hoje), 7 * desloc); return { de, ate: add(de, 6) }; }
export function mesesDoPeriodo(de, ate) {
  const out = []; let m = de.slice(0, 7); const fim = ate.slice(0, 7);
  while (m <= fim && out.length < 60) { out.push(m); const [a, b] = m.split('-').map(Number); m = b === 12 ? `${a + 1}-01` : `${a}-${String(b + 1).padStart(2, '0')}`; }
  return out;
}
// Segundas-feiras das semanas que cobrem o período e o mês (campo mes) de cada uma (as semanas são lidas por mês).
export function semanasDoPeriodo(de, ate) { const out = []; for (let s = weekOf(de); s <= ate && out.length < 60; s = add(s, 7)) out.push(s); return out; }
export const mesesDasSemanas = (de, ate) => [...new Set(semanasDoPeriodo(de, ate).map(monthOfWeek))];
export function validarPeriodo(de, ate) {
  const re = /^\d{4}-\d{2}-\d{2}$/;
  if (!re.test(de || '') || !re.test(ate || '')) return 'Escolha as datas de início e fim.';
  if (ate < de) return 'A data final é antes da inicial.';
  if (add(de, 92) < ate) return 'Escolha um período de até 3 meses.';
  return '';
}
export const dBR = s => (s ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : '');
export const ddmm = s => (s ? `${s.slice(8, 10)}/${s.slice(5, 7)}` : '');

// ---------- nomes no .zip ----------
// Sem acentos e sem os caracteres que o Windows não aceita; maiúsculas; até `max` caracteres.
export function limparNome(s, max = 60) {
  let t = String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().toUpperCase();
  if (t.length > max) t = t.slice(0, max).trim();
  t = t.replace(/[. ]+$/, '');
  return t || 'SEM NOME';
}
export const pastaPeriodo = (de, ate) => `${de}_a_${ate}`;
// Pasta da atividade: "ROTA - LOCAL - ATIVIDADE"; foto de várias atividades: "ROTA - VARIAS ATIVIDADES (n)".
export function pastaAtividade(f, itens = []) {
  const rota = limparNome(f.rota || (itens[0] && itens[0].rota) || 'SEM ROTA', 30);
  if (itens.length > 1) return `${rota} - VARIAS ATIVIDADES (${itens.length})`;
  const it = itens[0] || { local: f.local, ativ: f.ativ };
  return limparNome(`${rota} - ${limparNome(it.local || 'SEM LOCAL', 30)} - ${limparNome(it.ativ || 'SEM ATIVIDADE', 60)}`, 110);
}
export const nomeArquivo = f => `${f.dia}_${String(f.id).replace(/[^A-Za-z0-9_-]/g, '')}.jpg`;
export function caminhoZip(f, itens, de, ate) {
  return `${pastaPeriodo(de, ate)}/${limparNome(f.porNome || 'SEM COLABORADOR', 50)}/${pastaAtividade(f, itens)}/${nomeArquivo(f)}`;
}

// ---------- índice (indice.csv) ----------
// Separador ponto e vírgula (o Excel em português abre direto) e BOM (acentos certos). Uma linha por foto e
// atividade: a foto que vale para 5 atividades tem 5 linhas apontando para o mesmo arquivo.
export const CSV_CAB = ['id', 'data', 'area', 'rota', 'local', 'atividade', 'situacao', 'colaborador', 'sha256', 'arquivo', 'conferencia', 'lote', 'antes_depois'];
export const SIT_TXT = { R: 'Realizada', N: 'Não realizada', E: 'Extra', P: 'Programada', _: '' };
export function csvCampo(v) {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // evita fórmula ao abrir no Excel
  return /[";\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
export function linhasIndice(fotos, { itensDe, caminhoDe, confDe = _f => '', lote = '' }) {
  const out = [];
  for (const f of fotos) {
    const itens = itensDe(f); const arq = caminhoDe(f); const conf = confDe(f);
    const ls = itens.length ? itens : [{ rota: f.rota, local: f.local, ativ: f.ativ, sit: f.sit }];
    for (const it of ls) out.push([f.id, f.dia, f.area, it.rota || f.rota || '', it.local || '', it.ativ || '', SIT_TXT[it.sit || f.sit] || it.sit || f.sit || '', f.porNome || '', f.sha || '', arq, CONF_TXT[conf] || conf, lote, FASE_TXT[f.fase] || '']);
  }
  return out;
}
export const gerarCsv = (linhas, cab = CSV_CAB) => '﻿' + [cab, ...linhas].map(l => l.map(csvCampo).join(';')).join('\r\n') + '\r\n';
// Leitura simples do CSV gerado (para os testes e para conferir o arquivo).
export function lerCsv(txt) {
  const t = String(txt).replace(/^﻿/, ''); const linhas = []; let campo = '', linha = [], q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"' && t[i + 1] === '"') { campo += '"'; i++; } else if (c === '"') q = false; else campo += c; continue; }
    if (c === '"') q = true; else if (c === ';') { linha.push(campo); campo = ''; } else if (c === '\n') { linha.push(campo.replace(/\r$/, '')); linhas.push(linha); linha = []; campo = ''; } else campo += c;
  }
  if (campo || linha.length) { linha.push(campo); linhas.push(linha); }
  return linhas;
}

// ---------- relatório (PowerPoint) ----------
export const linhaDoc = (doc, i) => (doc.d ? doc.d[i] : ((doc.s && doc.s[doc.ids[i]]) || '_______'));
const pctDe = (a, b) => (b ? Math.round(a / b * 100) : null);
// Atividades de uma foto (pela lista de refs e o plano): [{ pid, rota, local, ativ, tipo, sit, semana, k }].
export function itensDaFoto(f, { plano, semanas }) {
  const out = [];
  for (const r of refsDe(f)) {
    const x = partesRef(r); if (!x) continue;
    const p = (plano && plano.get(x.pid)) || {}; const doc = semanas && semanas[x.semana];
    const i = doc ? doc.ids.indexOf(x.pid) : -1; const sit = i >= 0 ? linhaDoc(doc, i)[x.k] : f.sit;
    // sem a atividade no plano (ex.: foto da Queda zero, "atividade" QZ-…): usa o texto gravado na foto
    const daFoto = !plano || !plano.get(x.pid) ? refsDe(f).length === 1 : false;
    out.push({ pid: x.pid, rota: p.rota || f.rota || '', local: p.local || (daFoto ? f.local || '' : ''), ativ: p.ativ || (daFoto ? f.ativ || '' : ''), tipo: p.tipo || '', sit: sit && sit !== '_' ? sit : f.sit || '', semana: x.semana, k: x.k });
  }
  return out;
}
// semanas: { id: doc } · plano: Map pid → { rota, local, ativ, tipo } · fotos: documentos leves do período
// Conta os dias do período até hoje: programadas (P, R, N), realizadas, não realizadas, pendentes, extras,
// % de cumprimento (R / programadas) e % com foto (realizadas e extras com pelo menos uma foto, pela contagem ft da
// semana; as fotos arquivadas fora do banco continuam contando).
// Rota escolhida: '' (todas), um nome ou uma lista de nomes (várias rotas da área). Devolve a lista sem vazios.
export const listaRotas = rota => [...new Set((Array.isArray(rota) ? rota : [rota]).map(x => String(x || '').trim()).filter(Boolean))];
// Texto curto das rotas escolhidas (capa, nome do arquivo, histórico): até 3 nomes, depois "N rotas".
export const rotasTxt = rota => { const l = listaRotas(rota); return l.length > 3 ? `${l.length} rotas` : l.join(', '); };
export function montarRelatorio({ semanas, plano, fotos, de, ate, hoje, rota = '', areas = null }) {
  const fim = ate < hoje ? ate : hoje;
  const rs = listaRotas(rota); const naRota = r => !rs.length || rs.includes(r);
  const novo = () => ({ prog: 0, R: 0, N: 0, P: 0, E: 0, exigem: 0, comFoto: 0 });
  const ind = novo(); const porRota = new Map(); const naoReal = []; const semFoto = [];
  for (const doc of Object.values(semanas || {})) {
    if (areas && !areas.includes(doc.area)) continue;
    if (add(doc.ini, 6) < de || doc.ini > fim) continue;
    for (let k = 0; k < 7; k++) {
      const dt = add(doc.ini, k); if (dt < de || dt > fim) continue;
      for (let i = 0; i < doc.ids.length; i++) {
        const c = linhaDoc(doc, i)[k]; if (!c || c === '_') continue;
        const pid = doc.ids[i]; const p = (plano && plano.get(pid)); if (!p) continue;
        if (!naRota(p.rota)) continue;
        const kr = doc.area + '|' + p.rota;
        if (!porRota.has(kr)) porRota.set(kr, { rota: p.rota, area: doc.area, ...novo() });
        const alvos = [ind, porRota.get(kr)];
        const temFoto = fotosDaCel(doc, pid, k) > 0;
        for (const a of alvos) {
          if (c === 'E') a.E++; else { a.prog++; if (c === 'R') a.R++; else if (c === 'N') a.N++; else a.P++; }
          if (c === 'R' || c === 'E') { a.exigem++; if (temFoto) a.comFoto++; }
        }
        if (c === 'N') naoReal.push({ dia: dt, area: doc.area, rota: p.rota, local: p.local || '', ativ: p.ativ || '', motivo: (doc.m && doc.m[pid + '|' + k]) || '' });
        if ((c === 'R' || c === 'E') && !temFoto) semFoto.push({ dia: dt, area: doc.area, rota: p.rota, local: p.local || '', ativ: p.ativ || '', sit: c });
      }
    }
  }
  const fechar = a => ({ ...a, cumpr: pctDe(a.R, a.prog), pctFoto: pctDe(a.comFoto, a.exigem) });
  // grupos de fotos: mesma(s) atividade(s) no mesmo dia (as fotos do "Marcar restantes" ficam juntas)
  const grupos = new Map();
  const ordena = (a, b) => (a.dia < b.dia ? -1 : a.dia > b.dia ? 1 : String(a.rota).localeCompare(String(b.rota)) || String(a.titulo).localeCompare(String(b.titulo)));
  for (const f of fotos || []) {
    const s = statusFoto(f); if (s === 'lixeira') continue;
    if (f.dia < de || f.dia > ate) continue;
    const itens = itensDaFoto(f, { plano, semanas });
    const r0 = (itens[0] && itens[0].rota) || f.rota || '';
    if (!naRota(r0)) continue;
    if (areas && !areas.includes(f.area)) continue;
    const chave = f.dia + '#' + itens.map(x => x.semana + '|' + x.pid).sort().join(',');
    if (!grupos.has(chave)) {
      const um = itens.length === 1 ? itens[0] : null;
      grupos.set(chave, { chave, dia: f.dia, area: f.area, rota: r0, itens, titulo: um ? um.ativ || f.ativ : `${itens.length} atividades`, local: um ? um.local : [...new Set(itens.map(x => x.local).filter(Boolean))].join('; '), sit: um ? um.sit : f.sit, colabs: [], fotos: [] });
    }
    const g = grupos.get(chave); g.fotos.push(f); if (f.porNome && !g.colabs.includes(f.porNome)) g.colabs.push(f.porNome);
  }
  const lista = [...grupos.values()].sort(ordena);
  for (const g of lista) g.fotos.sort(ordemFotos);
  return {
    de, ate, fim, rota: rotasTxt(rota), ind: fechar(ind),
    porRota: [...porRota.values()].map(fechar).sort((a, b) => String(a.area).localeCompare(String(b.area)) || String(a.rota).localeCompare(String(b.rota))),
    grupos: lista, naoReal: naoReal.sort((a, b) => (a.dia < b.dia ? -1 : a.dia > b.dia ? 1 : 0)), semFoto: semFoto.sort((a, b) => (a.dia < b.dia ? -1 : a.dia > b.dia ? 1 : 0)),
    nFotos: lista.reduce((s, g) => s + g.fotos.length, 0)
  };
}
// ---------- textos do relatório no modelo da Dikma ----------
// Semana do ano (ISO 8601: começa na segunda; a semana 1 tem a primeira quinta do ano).
export function semanaISO(s) {
  const d = new Date(Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)));
  const dia = (d.getUTCDay() + 6) % 7; d.setUTCDate(d.getUTCDate() - dia + 3);
  const ano = d.getUTCFullYear(); const q1 = new Date(Date.UTC(ano, 0, 4));
  return 1 + Math.round(((+d - +q1) / 864e5 - 3 + ((q1.getUTCDay() + 6) % 7)) / 7);
}
// "Semana: 47" ou "Semanas: 46 a 47".
export function textoSemanas(de, ate) { const a = semanaISO(de), b = semanaISO(ate); return a === b ? `Semana: ${a}` : `Semanas: ${a} a ${b}`; }
// "16 a 22 de novembro de 2026", "28 de outubro a 3 de novembro de 2026", "29 de dezembro de 2026 a 4 de janeiro de 2027".
export function periodoExtenso(de, ate) {
  const p = s => ({ d: +s.slice(8, 10), m: MESES_L[+s.slice(5, 7) - 1].toLowerCase(), a: s.slice(0, 4) });
  const x = p(de), y = p(ate);
  if (de === ate) return `${x.d} de ${x.m} de ${x.a}`;
  if (x.a !== y.a) return `${x.d} de ${x.m} de ${x.a} a ${y.d} de ${y.m} de ${y.a}`;
  if (x.m !== y.m) return `${x.d} de ${x.m} a ${y.d} de ${y.m} de ${y.a}`;
  return `${x.d} a ${y.d} de ${y.m} de ${y.a}`;
}
// Período de segunda a domingo (uma semana inteira)?
// Comparação com o período anterior (só atividades, só os percentuais: as quantidades não se comparam quando o
// período atual ainda não terminou). Período anterior = os mesmos dias logo antes de `de`.
export function periodoAnterior(de, ate) {
  const n = Math.round((new Date(ate + 'T12:00:00').getTime() - new Date(de + 'T12:00:00').getTime()) / 864e5) + 1;
  return { de: add(de, -n), ate: add(de, -1) };
}
// Diferença em pontos percentuais: '▲ 4 pts', '▼ 1 pt', '= igual'; sem um dos números, ''.
export function variacaoPts(atual, antes) {
  if (atual == null || antes == null) return '';
  const d = Math.round(atual - antes);
  const pts = n => `${n} ${n === 1 ? 'pt' : 'pts'}`;
  return d > 0 ? `▲ ${pts(d)}` : d < 0 ? `▼ ${pts(-d)}` : '= igual';
}
export const ehSemanaCheia = (de, ate) => add(de, 6) === ate && new Date(de + 'T12:00:00').getDay() === 1;
// Antes / Durante / Depois pela hora: as fotos do grupo estão em ordem de hora; com uma só, não há marcação.
export const marcaFoto = (i, n) => (n < 2 ? '' : i === 0 ? 'Antes' : i === n - 1 ? 'Depois' : 'Durante');
// Marca de uma foto no relatório: a escolhida no Apontar (campo fase); num grupo em que nenhuma foto foi marcada
// (fotos antigas), pela hora. Num grupo com marcação, a foto sem marcação fica sem marca.
const FASE_TXT = { antes: 'Antes', depois: 'Depois' };
export function marcaDaFoto(f, fotos) {
  if (FASE_TXT[f.fase]) return FASE_TXT[f.fase];
  if (fotos.some(x => FASE_TXT[x.fase])) return '';
  return marcaFoto(fotos.indexOf(f), fotos.length);
}
// Ordem das fotos de um grupo: as do antes, as sem marcação e as do depois; dentro de cada parte, pela hora.

// Limite de fotos do relatório: em rodízio entre as atividades (a 1ª foto de cada uma, depois a 2ª…), para o
// relatório cobrir o período todo. Com mais atividades que o limite, entram atividades espalhadas pelo período
// (uma foto cada). Devolve os grupos com as fotos que entram e quantas ficaram de fora.
export function limitarFotos(grupos, max = MAX_FOTOS_PPTX) {
  const total = grupos.reduce((s, g) => s + g.fotos.length, 0);
  if (total <= max) return { grupos, fora: 0, total };
  const pega = grupos.map(() => 0); let usadas = 0;
  if (grupos.length > max) { for (let j = 0; j < max; j++) pega[Math.floor(j * grupos.length / max)] = 1; usadas = max; }
  let mexeu = true;
  while (usadas < max && mexeu) { mexeu = false; for (let i = 0; i < grupos.length && usadas < max; i++) if (pega[i] < grupos[i].fotos.length) { pega[i]++; usadas++; mexeu = true; } }
  const out = grupos.map((g, i) => ({ ...g, fotos: g.fotos.slice(0, pega[i]), foraAqui: g.fotos.length - pega[i] })).filter(g => g.fotos.length);
  return { grupos: out, fora: total - usadas, total };
}
// Slides de fotos (até n por slide): a atividade com 4 fotos ou mais fica em slides só dela; as atividades com poucas
// fotos do mesmo dia e rota dividem o slide (sem partir a atividade), cada foto com a legenda da sua atividade.
// Devolve [{ grupos: [g], fotos: [{ f, g }] }] na ordem dos grupos.
export function paginasFotos(grupos, n = FOTOS_POR_SLIDE) {
  const out = []; let aberta = null;
  for (const g of grupos) {
    if (g.fotos.length >= n) {
      aberta = null;
      for (let i = 0; i < g.fotos.length; i += n) out.push({ grupos: [g], fotos: g.fotos.slice(i, i + n).map(f => ({ f, g })), parte: [i / n + 1, Math.ceil(g.fotos.length / n)] });
      continue;
    }
    const cabe = aberta && aberta.dia === g.dia && aberta.rota === g.rota && aberta.area === g.area && aberta.fotos.length + g.fotos.length <= n;
    if (!cabe) { aberta = { dia: g.dia, rota: g.rota, area: g.area, grupos: [], fotos: [] }; out.push(aberta); }
    aberta.grupos.push(g); for (const f of g.fotos) aberta.fotos.push({ f, g });
  }
  return out.map(({ grupos: gs, fotos, parte }) => ({ grupos: gs, fotos, parte: parte || null }));
}
// Páginas de até n itens (slides de fotos e de tabelas).
export function paginar(lista, n) { const out = []; for (let i = 0; i < lista.length; i += n) out.push(lista.slice(i, i + n)); return out; }
// Posição das fotos no slide: 1 grande, 2 lado a lado, 3 e 4 em grade 2 × 2. Caixa disponível (polegadas).
export function gradeFotos(n, caixa = { x: 0.5, y: 1.75, w: 12.33, h: 5.1 }, leg = 0.32, gap = 0.2) {
  const cols = n <= 1 ? 1 : 2; const rows = n <= 2 ? 1 : 2;
  const w = (caixa.w - gap * (cols - 1)) / cols; const h = (caixa.h - gap * (rows - 1)) / rows;
  const out = [];
  for (let i = 0; i < n; i++) { const c = i % cols, r = Math.floor(i / cols); out.push({ x: caixa.x + c * (w + gap), y: caixa.y + r * (h + gap), w, h: h - leg, leg }); }
  return out;
}
// Escolha das fotos do relatório (feita na tela, guardada só no aparelho): `fora` = ids tirados do relatório,
// `dest` = ids de destaque. Os destaques vão num slide próprio, até MAX_DESTAQUES, na ordem do relatório.
export const MAX_DESTAQUES = 4;
// Observações do período (texto livre do responsável): sem espaços sobrando, 3 ou mais linhas em branco seguidas
// viram uma, até MAX_OBS caracteres. Vazio = sem slide.
export const MAX_OBS = 1500;
export function limparObs(t) {
  return String(t || '').replace(/\r/g, '').split('\n').map(l => l.trim()).join('\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, MAX_OBS);
}
// Só as fotos validadas pelo técnico de processo (aprov/{id}.vf): vale a foto que tem ao menos uma atividade validada.
// vf = { docId da semana: { 'pid|dia': validação } }. Não validada (recusada) ou ainda sem validação fica de fora.
export function soValidadas(fotos, vf) {
  return (fotos || []).filter(f => (f.refs || []).some(r => { const x = lerRef(r); return !!x && fotoValida(((vf || {})[x.semana] || {})[x.pid + '|' + x.k]); }));
}
export function noRelatorio(fotos, fora) { return fora && fora.size ? (fotos || []).filter(f => !fora.has(f.id)) : fotos || []; }
export function destaques(grupos, dest, max = MAX_DESTAQUES) {
  const out = []; if (!dest || !dest.size) return out;
  for (const g of grupos || []) for (const f of g.fotos) if (dest.has(f.id) && out.length < max) out.push({ f, g });
  return out;
}
// Slide com exatamente 2 fotos deitadas (ou sem tamanho, que conta como 4:3): fotos grandes lado a lado e os dados
// numa faixa embaixo, em vez do cartão à direita (que deixaria as fotos pequenas).
export function fotosEmFaixa(fotos) { return (fotos || []).length === 2 && fotos.every(f => (f.w || 4) >= (f.h || 3)); }
// Encaixa a foto (largura × altura em pixels) na caixa sem deformar, centralizada.
export function encaixar(pw, ph, cx) {
  const r = pw > 0 && ph > 0 ? pw / ph : 4 / 3; let w = cx.w, h = w / r;
  if (h > cx.h) { h = cx.h; w = h * r; }
  return { x: cx.x + (cx.w - w) / 2, y: cx.y + (cx.h - h) / 2, w, h };
}

// ---------- painel (dashboard) dos últimos slides do relatório ----------
// Cor de um percentual: verde a partir de 90%, amarelo de 70% a 89%, vermelho abaixo de 70%; sem número, nenhuma.
export const FAIXA_OK = 90, FAIXA_ATENCAO = 70;
export const semaforo = p => (p == null ? '' : p >= FAIXA_OK ? 'ok' : p >= FAIXA_ATENCAO ? 'atencao' : 'critico');
// Registros fotográficos por dia do período (até o último dia contado). Mais de 35 dias: por semana (segunda).
// grupos: os grupos do relatório (todos, antes do limite de fotos). Devolve [{ rot: '17/11' ou 'Sem. 47', n }].
export function fotosPorPeriodo(grupos, de, ate) {
  const n = new Map();
  for (const g of grupos || []) n.set(g.dia, (n.get(g.dia) || 0) + g.fotos.length);
  const dias = []; for (let d = de; d <= ate && dias.length < 400; d = add(d, 1)) dias.push(d);
  if (dias.length <= 35) return dias.map(d => ({ rot: ddmm(d), n: n.get(d) || 0 }));
  const sem = new Map();
  for (const d of dias) { const s = weekOf(d); sem.set(s, (sem.get(s) || 0) + (n.get(d) || 0)); }
  return [...sem].map(([s, v]) => ({ rot: `Sem. ${semanaISO(s)}`, n: v }));
}
// Contagem por um campo, do maior para o menor; além de "max" linhas, o resto vira "Outros".
// lista: itens; chave(item) → texto (vazio conta como "Sem informação"); peso(item) → quanto soma (padrão 1).
export function contarPor(lista, chave, max = 6, peso = _x => 1) {
  const m = new Map();
  for (const x of lista || []) { const k = String(chave(x) || '').trim() || 'Sem informação'; m.set(k, (m.get(k) || 0) + peso(x)); }
  const tudo = [...m].map(([rot, n]) => ({ rot, n })).sort((a, b) => b.n - a.n || a.rot.localeCompare(b.rot));
  if (tudo.length <= max) return tudo;
  const resto = tudo.slice(max - 1).reduce((s, x) => s + x.n, 0);
  return [...tudo.slice(0, max - 1), { rot: `Outros (${tudo.length - max + 1})`, n: resto }];
}
// Números dos registros (Queda zero e OMs, e a capa): fotos, ocorrências (grupos), dias com foto, locais e pessoas.
export function resumoRegistros(grupos) {
  const gs = grupos || []; const set = f => new Set(gs.flatMap(f).filter(Boolean)).size;
  return { fotos: gs.reduce((s, g) => s + g.fotos.length, 0), ocorrencias: gs.length, dias: set(g => [g.dia]),
    locais: set(g => [g.local || g.rota]), pessoas: set(g => g.colabs || []) };
}

// ---------- relatório fotográfico de limpeza (só as fotos das atividades feitas) ----------
// Pedido de 28/11/2026: no relatório de atividades entram só as fotos, com o local, a data e a descrição do que foi
// feito segundo o cronograma da rota. Vale o que o líder marcou no Apontar: Realizada (R) ou Extra (E). A atividade
// marcada como Não realizada (ou ainda sem marcação) não aparece, nem a foto que só vale para ela.
export const ehFeita = s => s === 'R' || s === 'E';
// grupos: FA.montarRelatorio(...).grupos. Devolve os grupos com `feitas` (as atividades feitas que a foto comprova),
// em ordem de área, rota, dia e local (o relatório é separado por rota).
export function registrosFeitos(grupos) {
  const out = [];
  for (const g of grupos || []) {
    const itens = g.itens && g.itens.length ? g.itens : [{ rota: g.rota, local: g.local, ativ: g.titulo, sit: g.sit }];
    const feitas = itens.filter(x => ehFeita(x.sit));
    if (!feitas.length) continue;
    const locais = [...new Set(feitas.map(x => x.local).filter(Boolean))];
    out.push({ ...g, feitas, local: locais.join(' · ') || g.local || '', titulo: feitas.length === 1 ? feitas[0].ativ || g.titulo : `${feitas.length} atividades` });
  }
  const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  return out.sort((a, b) => cmp(String(a.area), String(b.area)) || String(a.rota).localeCompare(String(b.rota), 'pt-BR', { numeric: true }) || cmp(a.dia, b.dia) || String(a.local).localeCompare(String(b.local)));
}
// Rotas do relatório, na ordem: [{ area, rota, grupos, fotos, locais }].
export function rotasDosRegistros(grupos) {
  const m = new Map();
  for (const g of grupos || []) {
    const k = g.area + '|' + g.rota;
    if (!m.has(k)) m.set(k, { area: g.area, rota: g.rota, grupos: [], fotos: 0, locais: [] });
    const r = m.get(k); r.grupos.push(g); r.fotos += g.fotos.length;
    for (const l of String(g.local || '').split(' · ')) if (l && !r.locais.includes(l)) r.locais.push(l);
  }
  return [...m.values()];
}
// Slides de fotos: um registro (local + dia + atividades) por slide; com mais de n fotos, continua no slide seguinte.
export function paginasRegistros(grupos, n = FOTOS_POR_SLIDE) {
  const out = [];
  for (const g of grupos || []) {
    const partes = Math.max(1, Math.ceil(g.fotos.length / n));
    for (let i = 0; i < partes; i++) out.push({ g, fotos: g.fotos.slice(i * n, (i + 1) * n), parte: partes > 1 ? [i + 1, partes] : null });
  }
  return out;
}

// Relatório fotográfico das OMs no modelo novo (o mesmo das atividades, telas/fotos-pptx-limpeza.js, modo 'om'):
// um registro por OM (as fotos da OM juntas, na ordem antes → depois), com o serviço e o equipamento/local.
// fotos: fotos das OMs no período (doTipo(…, 'om')) · areas: lista ou null (todas) · ordem: ordemFotos (opcional).
export function registrosOM(fotos, { de = '', ate = '9999', areas = null, ordem = null } = {}) {
  const m = new Map();
  for (const f of fotos || []) {
    if (!f || (f.lixeiraEm && !f.removidaEm)) continue;
    const dia = f.dia || ''; if (dia < de || dia > ate) continue;
    if (areas && !areas.includes(f.area)) continue;
    const id = f.pid || ((f.refs || [])[0] || '').split('|').slice(-2, -1)[0] || f.id;
    if (!m.has(id)) {
      const titulo = String(f.ativ || '').replace(/^OM:\s*/, '') || 'OM';
      m.set(id, { chave: id, dia, area: f.area, rota: '', local: f.local || '', titulo, obs: '', sit: 'R',
        feitas: [{ ativ: titulo, sit: 'R' }, ...(f.local ? [{ ativ: `Local: ${f.local}`, sit: 'R' }] : [])],
        itens: [{ pid: id, rota: '', local: f.local || '', ativ: titulo, sit: 'R' }], colabs: [], fotos: [] });
    }
    const g = m.get(id); g.fotos.push(f); if (dia < g.dia) g.dia = dia;
    const nome = f.porNome || ''; if (nome && !g.colabs.includes(nome)) g.colabs.push(nome);
  }
  const out = [...m.values()];
  if (ordem) for (const g of out) g.fotos.sort(ordem);
  const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  return out.sort((a, b) => cmp(String(a.area), String(b.area)) || cmp(a.dia, b.dia) || String(a.titulo).localeCompare(String(b.titulo), 'pt-BR'));
}
