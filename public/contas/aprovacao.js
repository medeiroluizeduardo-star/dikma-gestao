// Dikma Gestão — aprovação dos apontamentos das Atividades.
// O líder aponta (realizada, não realizada, extra); o supervisor, o técnico de processo ou o administrador aprova ou
// devolve com o motivo. O que ainda espera aprovação já conta nos números, com o selo "aguardando".
// Guardado em aprov/{área|semana} (b_aprov na Bateria): { area, mes, v: { 'atividade|dia': { s: 'A'|'D', c, por, nome, em, mot, ant } } }
export const APROV_DESDE = '2026-10-15'; // apontamentos de antes desta data não entram na aprovação
// Aprovam ou devolvem (perfil da Operação): o supervisor, nas áreas dele, e o técnico de processo, em todas as áreas
// do conjunto (Pátio ou Bateria) que estão no escopo dele. O administrador aprova em todas as áreas.
// Gestor e coordenador acompanham sem aprovar.
export const APROVADORES = ['supervisor', 'tecnico'];
export const aprovaPapel = papel => APROVADORES.includes(papel);
export const aprovaTodas = papel => papel === 'tecnico'; // aprova em todas as áreas do conjunto (sem área fixa)
export const ACOMPANHA = ['admin', 'gestor', 'coordenador', 'supervisor', 'tecnico'];
export const acompanhaPapel = papel => ACOMPANHA.includes(papel);
// c = código da célula, dt = data, a = registro de aprovação (ou nada), hoje = AAAA-MM-DD
// devolve 'pend' (aguardando) · 'ok' (aprovada) · 'dev' (devolvida ao líder) · null (nada a aprovar)
// m = justificativa atual da não realizada: se o líder trocar depois de aprovada, volta a esperar aprovação.
export function estadoAprov(c, dt, a, hoje, m) {
  if (dt < APROV_DESDE || dt > hoje) return null;
  if (c === 'R' || c === 'N' || c === 'E') return a && a.s === 'A' && a.c === c && (c !== 'N' || a.m == null || m == null || a.m === m) ? 'ok' : 'pend';
  return a && a.s === 'D' && (c === 'P' || (c === '_' && a.ant === 'E')) ? 'dev' : null;
}
// Apontamentos que esperam aprovação ('pend') e os devolvidos ao líder ('dev') nas áreas, olhando as semanas carregadas
// de um conjunto (Pátio ou Bateria). A mesma lista no menu, na Aprovação, no Painel e no Meu dia.
// noPlano(pid) opcional: só conta atividade que ainda está no plano (a que saiu do plano não aparece na Aprovação).
// Devolve { pend: [{ doc, i, k, dt, pid }], dev: [...], ok: [...] } (ok = já aprovadas, para a lista Aprovados)
export function listarAprov(semanas, aprov, areas, hoje, noPlano) {
  const res = { pend: [], dev: [], ok: [] };
  for (const doc of Object.values(semanas || {})) {
    if (!areas.includes(doc.area)) continue;
    if (somaDias(doc.ini, 6) < APROV_DESDE || doc.ini > hoje) continue;
    const a = (aprov || {})[doc.id] || {}; const m = doc.m || {};
    for (let i = 0; i < doc.ids.length; i++) {
      const pid = doc.ids[i]; if (noPlano && !noPlano(pid)) continue;
      for (let k = 0; k < 7; k++) {
        const dt = somaDias(doc.ini, k); if (dt < APROV_DESDE || dt > hoje) continue;
        const e = estadoAprov(doc.d[i][k], dt, a[pid + '|' + k], hoje, m[pid + '|' + k]);
        if (e) res[e].push({ doc, i, k, dt, pid });
      }
    }
  }
  return res;
}
// Quantos apontamentos esperam aprovação (ou foram devolvidos, est = 'dev'): a contagem de listarAprov.
export function contarPendentes(semanas, aprov, areas, hoje, est = 'pend', noPlano) {
  return listarAprov(semanas, aprov, areas, hoje, noPlano)[est].length;
}
// Datas somadas pelo calendário local (as semanas guardam AAAA-MM-DD da segunda-feira)
const SOMA = new Map();
function somaDias(s, n) {
  const ch = s + '|' + n; let r = SOMA.get(ch); if (r) return r;
  const d = new Date(s + 'T12:00:00'); d.setDate(d.getDate() + n);
  r = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  if (SOMA.size > 5000) SOMA.clear(); SOMA.set(ch, r); return r;
}
// Agrupa a fila da Aprovação por dia (mais antigo primeiro) e, dentro do dia, por rota.
// itens: [{ dt, area, rota, c }] (c = R realizada · N não realizada · E extra; o resto do item vai junto em itens).
// Devolve [{ dt, n, rotas: [{ key: 'dia|área|rota', area, rota, n, R, N, E, itens }] }]
export function agruparAprov(itens) {
  const dias = new Map();
  for (const x of itens || []) {
    let d = dias.get(x.dt); if (!d) dias.set(x.dt, d = { dt: x.dt, n: 0, rotas: new Map() });
    const key = x.dt + '|' + x.area + '|' + x.rota;
    let r = d.rotas.get(key); if (!r) d.rotas.set(key, r = { key, area: x.area, rota: x.rota, n: 0, R: 0, N: 0, E: 0, itens: [] });
    d.n++; r.n++; if (x.c in r && x.c.length === 1) r[x.c]++; r.itens.push(x);
  }
  return [...dias.values()].sort((a, b) => (a.dt < b.dt ? -1 : a.dt > b.dt ? 1 : 0))
    .map(d => ({ dt: d.dt, n: d.n, rotas: [...d.rotas.values()].sort((a, b) => a.rota.localeCompare(b.rota, 'pt-BR') || a.area.localeCompare(b.area)) }));
}
// Fotos do local (Apontar por local e janela "Fotos do local"): duas validações separadas.
// 1) Atividades: o supervisor da área (ou quem aprova) aprova os apontamentos do local no dia. itens: [{ est, a }] com
//    est = estadoAprov ('ok' | 'pend' | 'dev' | null) e a = a aprovação gravada ({ nome, em, mot }).
// 2) Fotos: o Técnico de Processo valida as fotos (aprov/{id}.vf). vals: a validação gravada ({ nome, em }) ou null, uma
//    por atividade com foto.
// As duas devolvem null (nada a mostrar) ou { tom: 'ok' | 'neu' | 'bad', texto }.
// a hora gravada é UTC (ISO): mostra no horário de Brasília
const quando = em => { const d = em ? new Date(em) : null; if (!d || isNaN(d.getTime())) return ''; const t = d.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(',', ''); return ` em ${t}`; };
const ultima = xs => xs.slice().sort((p, q) => String((q || {}).em || '').localeCompare(String((p || {}).em || '')))[0] || {};
export function aprovacaoAtividadesLocal(itens) {
  const xs = (itens || []).filter(x => x && x.est); if (!xs.length) return null;
  const dev = xs.find(x => x.est === 'dev');
  if (dev) { const a = dev.a || {}; return { tom: 'bad', texto: `Reprovada${a.nome ? ` por ${a.nome}` : ''}${a.mot ? `: ${a.mot}` : ''}` }; }
  const pend = xs.filter(x => x.est === 'pend').length;
  if (pend === xs.length) return { tom: 'neu', texto: 'Aguardando a aprovação do supervisor' };
  if (pend) return { tom: 'neu', texto: `Aprovadas ${xs.length - pend} de ${xs.length} (faltam ${pend})` };
  const ult = ultima(xs.map(x => x.a));
  return { tom: 'ok', texto: `Aprovadas${ult.nome ? ` · ${ult.nome}` : ''}${quando(ult.em)}` };
}
// Validação gravada: { por, nome, em } = validada · { s: 'R', mot, ... } = não validada (recusada pelo técnico).
export const fotoValida = v => !!v && v.s !== 'R';
export function validacaoFotosLocal(vals) {
  const xs = vals || []; if (!xs.length) return null;
  const rec = xs.find(v => v && v.s === 'R');
  if (rec) return { tom: 'bad', texto: `Não validadas${rec.nome ? ` · ${rec.nome}` : ''}${quando(rec.em)}${rec.mot ? `: ${rec.mot}` : ''}` };
  const ok = xs.filter(Boolean);
  if (!ok.length) return { tom: 'neu', texto: 'Aguardando a validação do técnico de processo' };
  if (ok.length < xs.length) return { tom: 'neu', texto: `Validadas em parte: ${ok.length} de ${xs.length} atividades (faltam ${xs.length - ok.length})` };
  const ult = ultima(ok);
  return { tom: 'ok', texto: `Validadas${ult.nome ? ` · ${ult.nome}` : ''}${quando(ult.em)}` };
}

// Histórico das decisões (Apontar › Aprovação › Histórico): cada aprovação, reprovação e validação de fotos gravada,
// com quem decidiu e quando, a mais nova primeiro. A decisão atual fica em v; as anteriores da mesma atividade no dia
// ficam em h (até HIST_MAX, data.js › setAprov). vfotos = validação das fotos ({ docId: { 'pid|dia': { s?, nome, em, mot } } }).
// Devolve [{ doc, pid, k, dt, tipo: 'A' | 'D' | 'VF' | 'VR', c, nome, em, mot }]
export const HIST_MAX = 5;
export function historicoAprov(semanas, aprov, vfotos, areas) {
  const out = [];
  for (const doc of Object.values(semanas || {})) {
    if (!areas.includes(doc.area)) continue;
    // a gravação junta os campos (merge): o motivo antigo pode ficar na aprovação; só vale na reprovação e na foto não validada
    const add = (key, x, tipo) => { if (!x || !x.em) return; const j = key.lastIndexOf('|'); const pid = key.slice(0, j); const k = +key.slice(j + 1); const rep = tipo === 'D' || tipo === 'VR'; out.push({ doc, pid, k, dt: somaDias(doc.ini, k), tipo, c: (tipo === 'D' ? x.ant : x.c) || '', nome: x.nome || '', em: x.em, mot: rep ? x.mot || '' : '' }); };
    for (const [key, x] of Object.entries((aprov || {})[doc.id] || {})) {
      if (!x) continue;
      add(key, x, x.s === 'D' ? 'D' : 'A');
      for (const y of Array.isArray(x.h) ? x.h : []) add(key, y, y && y.s === 'D' ? 'D' : 'A');
    }
    for (const [key, x] of Object.entries((vfotos || {})[doc.id] || {})) add(key, x, x && x.s === 'R' ? 'VR' : 'VF');
  }
  return out.sort((a, b) => String(b.em).localeCompare(String(a.em)));
}
// Junta a decisão nova com as anteriores (h) para guardar o histórico no mesmo registro.
export function comHistorico(novo, anterior) {
  if (!anterior || !anterior.em) return novo;
  const { h, ...ant } = anterior;
  const lista = [...(Array.isArray(h) ? h : []), ant].slice(-HIST_MAX);
  return { ...novo, h: lista };
}
