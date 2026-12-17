// Melhorias (contas sem tela): o líder registra, no Apontar › Melhorias, cada melhoria feita na área (sem programação
// fixa), com o local, o que foi feito e as fotos do antes e do depois. Daí sai o relatório fotográfico de melhorias
// (o mesmo modelo de PowerPoint do relatório de limpeza: telas/fotos-pptx-limpeza.js).
// Gravação: mapa ml da semana da área (semanas/{área|segunda}.ml[chave]), como a Queda zero (mapa qz):
//   chave 'M|k|ordem' (k = dia da semana 0..6) → { t: o que foi feito, l: local, r: rota (opcional), o: observação
//   (opcional), n: nome de quem registrou, f: quantas fotos, q: ids dos colaboradores que fizeram (opcional, até
//   ML_QUEM_MAX; vale ponto no Gestão › Reconhecimento) }.
// Fotos: as mesmas coleções das fotos das atividades (evidencias + evidenciasArquivo), com a "atividade" ML-<ordem> no
// lugar do PID (refs = 'semana|ML-<ordem>|k'), sem mexer na contagem ft das atividades; fase 'antes' ou 'depois'.

export const ML_MAX_FOTOS = 6;     // fotos por melhoria (antes + depois)
export const ML_TXT_MAX = 200;     // o que foi feito
export const ML_LOCAL_MAX = 80;
export const ML_OBS_MAX = 300;
export const ML_QUEM_MAX = 15;   // colaboradores em "Quem fez"
const DIAS_K = 7;

const limpo = s => String(s ?? '').replace(/\s+/g, ' ').trim();
const addDias = (ini, k) => { const d = new Date(ini + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + k); return d.toISOString().slice(0, 10); };
// Segunda-feira da semana de uma data AAAA-MM-DD.
export const segundaDe = dt => { const d = new Date(dt + 'T12:00:00Z'); return addDias(dt, -((d.getUTCDay() + 6) % 7)); };
// Dia da semana (0 = segunda … 6 = domingo).
export const diaK = dt => (new Date(dt + 'T12:00:00Z').getUTCDay() + 6) % 7;

// Chave de uma melhoria nova no dia k.
export const chaveNovaML = (k, agora = Date.now(), sorte = Math.random()) => `M|${k}|${agora.toString(36).padStart(9, '0')}${Math.floor(sorte * 1296).toString(36).padStart(2, '0')}`;
const partesChave = key => { const p = String(key || '').split('|'); return p[0] === 'M' && p.length >= 3 ? { k: +p[1], ord: p.slice(2).join('-') } : null; };
// "Atividade" das fotos de uma melhoria: ML-<ordem>.
export const pidFotoML = key => { const p = partesChave(key); return 'ML-' + (p ? p.ord : ''); };
export const ehPidML = pid => String(pid || '').startsWith('ML-');
export const fotosML = v => Math.max(0, Math.floor(Number(v && v.f) || 0));

// Confere e limpa o que foi digitado. Devolve { v (valor para gravar, sem f e n), erro }.
/** @param {{ t?: string, l?: string, r?: string, o?: string, q?: string[] }} [x] */
export function validarML({ t, l, r, o, q } = {}) {
  const v = { t: limpo(t), l: limpo(l), r: limpo(r), o: limpo(o) };
  if (v.t.length < 3) return { erro: 'Escreva o que foi feito (pelo menos 3 letras).' };
  if (v.t.length > ML_TXT_MAX) return { erro: `"O que foi feito" muito grande (até ${ML_TXT_MAX} letras).` };
  if (v.l.length < 2) return { erro: 'Escreva o local da melhoria.' };
  if (v.l.length > ML_LOCAL_MAX) return { erro: `Local muito grande (até ${ML_LOCAL_MAX} letras).` };
  if (v.o.length > ML_OBS_MAX) return { erro: `Observação muito grande (até ${ML_OBS_MAX} letras).` };
  const out = { t: v.t, l: v.l };
  if (v.r) out.r = v.r.slice(0, 80);
  if (v.o) out.o = v.o;
  const quem = [...new Set((Array.isArray(q) ? q : []).map(x => limpo(x)).filter(Boolean))];
  if (quem.length > ML_QUEM_MAX) return { erro: `Marque até ${ML_QUEM_MAX} pessoas em "Quem fez".` };
  if (quem.length) out.q = quem;
  return { v: out, erro: '' };
}

// Melhorias do dia k de uma semana, da mais antiga para a mais nova: [{ key, v }].
export function melhoriasDoDia(doc, k) {
  const out = [];
  for (const [key, v] of Object.entries((doc && doc.ml) || {})) { const p = partesChave(key); if (v && p && p.k === k) out.push({ key, v, ord: p.ord }); }
  return out.sort((a, b) => (a.ord < b.ord ? -1 : a.ord > b.ord ? 1 : 0)).map(({ ord, ...x }) => x);
}
// Melhorias de uma faixa de datas (inclusive) nas semanas dadas (lista ou objeto id → doc), da mais nova para a mais
// antiga: [{ key, v, area, dt, k, wid }]. areas = lista ou null (todas).
export function melhoriasDoPeriodo(semanas, de, ate, areas = null) {
  const out = [];
  for (const w of Array.isArray(semanas) ? semanas : Object.values(semanas || {})) {
    if (!w || !w.ini || !w.ml || (areas && !areas.includes(w.area))) continue;
    for (let k = 0; k < DIAS_K; k++) {
      const dt = addDias(w.ini, k); if (dt < de || dt > ate) continue;
      for (const x of melhoriasDoDia(w, k)) out.push({ ...x, area: w.area, dt, k, wid: w.id });
    }
  }
  return out.sort((a, b) => (a.dt < b.dt ? 1 : a.dt > b.dt ? -1 : String(b.key).localeCompare(String(a.key))));
}
// Melhoria de uma foto (pela ref semana|ML-<ordem>|k): a chave no mapa ml da semana.
export function chaveDaFoto(f) {
  for (const r of (f && f.refs) || []) {
    const p = String(r).split('|'); if (p.length < 4) continue;
    const k = +p.pop(); const pid = p.pop();
    if (ehPidML(pid)) return { semana: p.join('|'), key: `M|${k}|${pid.slice(3)}`, k };
  }
  return null;
}
// Registros do relatório fotográfico (o formato de contas/fotos-arquivo.js › registrosFeitos, que o modelo de
// PowerPoint de limpeza usa): um registro por melhoria com foto. O texto vem da melhoria na semana (se foi corrigido
// depois da foto, sai o atual); sem a semana, o que ficou gravado na foto. A "rota" do registro é a área, para o
// relatório abrir uma seção por área. ordem: fotos do antes, sem marca e do depois, cada parte pela hora.
export function registrosMelhorias(fotos, semanas, { de = '', ate = '9999', areas = null, ordemFotos = null } = {}) {
  const docs = Array.isArray(semanas) ? Object.fromEntries(semanas.map(w => [w.id, w])) : semanas || {};
  const m = new Map();
  for (const f of fotos || []) {
    const c = chaveDaFoto(f); if (!c) continue;
    if (f.lixeiraEm && !f.removidaEm) continue;
    if ((f.dia || '') < de || (f.dia || '') > ate) continue;
    if (areas && !areas.includes(f.area)) continue;
    const id = c.semana + '#' + c.key;
    if (!m.has(id)) {
      const w = docs[c.semana]; const v = (w && w.ml && w.ml[c.key]) || null;
      const t = (v && v.t) || f.ativ || 'Melhoria'; const local = (v && v.l) || f.local || '';
      const rota = (v && v.r) || f.rota || '';
      m.set(id, { chave: id, dia: f.dia, area: f.area, rota: '', rotaReal: rota, local, titulo: t, obs: (v && v.o) || '', sit: 'R',
        itens: [{ pid: pidFotoML(c.key), rota, local, ativ: t, sit: 'R', semana: c.semana, k: c.k }],
        feitas: [{ pid: pidFotoML(c.key), rota, local, ativ: t, sit: 'R' }], colabs: [], fotos: [] });
    }
    const g = m.get(id); g.fotos.push(f);
    const nome = f.porNome || ''; if (nome && !g.colabs.includes(nome)) g.colabs.push(nome);
  }
  const lista = [...m.values()];
  if (ordemFotos) for (const g of lista) g.fotos.sort(ordemFotos);
  const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  return lista.sort((a, b) => cmp(String(a.area), String(b.area)) || cmp(a.dia, b.dia) || String(a.local).localeCompare(String(b.local), 'pt-BR'));
}
// Períodos do relatório a partir de hoje: esta semana, semana passada, este mês e mês passado.
export function periodosML(hoje) {
  const seg = segundaDe(hoje); const ym = hoje.slice(0, 7);
  const [a, m] = ym.split('-').map(Number); const ant = m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, '0')}`;
  const fimMes = y => { const [aa, mm] = y.split('-').map(Number); return new Date(Date.UTC(aa, mm, 0)).toISOString().slice(0, 10); };
  return [
    { id: 'sem', nome: 'Esta semana', de: seg, ate: addDias(seg, 6) },
    { id: 'ant', nome: 'Semana passada', de: addDias(seg, -7), ate: addDias(seg, -1) },
    { id: 'mes', nome: 'Este mês', de: ym + '-01', ate: fimMes(ym) },
    { id: 'mesant', nome: 'Mês passado', de: ant + '-01', ate: fimMes(ant) }
  ];
}
