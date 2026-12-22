// Calendário operacional e constantes compartilhadas.
// Regra da planilha: a semana (seg–dom) pertence ao mês da sua quinta-feira.

// Conjuntos de atividades: cada um é um módulo com as próprias áreas, plano, semanas e efetivo diário.
// pre = prefixo das coleções no Firestore (o Pátio usa os nomes originais).
export const SETS = {
  patio: { mod: 'operacao', nome: 'Atividades Pátio', curto: 'Pátio', local: 'Pátio de Carvão', pre: '', seed: 'seed.json', idp: 'C', areas: ['RECEBIMENTO', 'FINAL DO PÁTIO', 'PREPARAÇÃO', 'TRATAMENTO DE COQUE'], gerais: ['COQUERIA GERAL', 'COQUERIA PÁTIO'] },
  bateria: { mod: 'bateria', nome: 'Atividades Bateria', curto: 'Bateria', local: 'Bateria', pre: 'b_', seed: 'seed-bateria.json', idp: 'B', areas: ['BATERIA 1', 'BATERIA 2', 'TRILHO', 'CDQ'], gerais: ['COQUERIA BATERIA'] },
  // Sinter (27/11/2026): conjunto próprio, igual à Bateria, com o prefixo s_. As áreas com rota entram em areas quando
  // forem definidas; até lá todos ficam na área geral SINTER (Escala do dia, Frequência e Efetivo do dia da Sinter).
  sinter: { mod: 'sinter', nome: 'Atividades Sinter', curto: 'Sinter', local: 'Sinter', pre: 's_', seed: 'seed-sinter.json', idp: 'S', areas: [], gerais: ['SINTER'] }
};
export const SET_KEYS = Object.keys(SETS);
export const AREAS = SETS.patio.areas;
export const AREAS_ATIV = SET_KEYS.flatMap(k => SETS[k].areas);
// Áreas de atuação sem rota de atividades (coordenação, técnicos, apoio): a pessoa entra na Escala do dia do
// conjunto, mas a área não tem plano, apontamento nem indicador de atividades. Ficam em colaboradores/{ÁREA} como as outras.
export const AREAS_GERAIS = SET_KEYS.flatMap(k => SETS[k].gerais);
export const ehAreaGeral = a => AREAS_GERAIS.includes(a);
// Áreas que não são da Coqueria (Sinter): saem da Medição e dos números do contrato da Coqueria (ICCC/ICCP, Visão geral).
export const AREAS_FORA_COQUERIA = ['SINTER'];
export const foraDaCoqueria = a => AREAS_FORA_COQUERIA.includes(a);
// Todas as áreas onde ficam pessoas do conjunto (atividades + gerais).
export const areasDoSet = k => [...SETS[k].areas, ...SETS[k].gerais];
export const setDaArea = a => SET_KEYS.find(k => areasDoSet(k).includes(a)) || null;
export const AREA_S = { 'COQUERIA GERAL': 'Coqueria Geral', 'COQUERIA PÁTIO': 'Coqueria Pátio', 'COQUERIA BATERIA': 'Coqueria Bateria', 'SINTER': 'Sinter', 'RECEBIMENTO': 'Recebimento', 'FINAL DO PÁTIO': 'Final do Pátio', 'PREPARAÇÃO': 'Preparação', 'TRATAMENTO DE COQUE': 'Tratamento de Coque', 'BATERIA 1': 'Bateria 1', 'BATERIA 2': 'Bateria 2', 'TRILHO': 'Trilho', 'CDQ': 'CDQ' };

// Áreas novas criadas pela tela (Administração › Rotas e configurações › + Nova área), gravadas em config/areas:
// { patio: ['NOME', ...], bateria: [...], sinter: [...], nomes: { 'NOME': 'Nome curto' } }. Entram no fim das áreas do
// conjunto, nas mesmas listas (as telas leem SETS[k].areas, AREAS_ATIV e AREA_S), sem trocar as referências.
const AREAS_FIXAS = Object.fromEntries(SET_KEYS.map(k => [k, [...SETS[k].areas]]));
export const nomeAreaPadrao = n => String(n || '').toLowerCase().replace(/(^|\s)(\S)/g, (m, a, b) => a + b.toUpperCase()).replace(/\b(De|Do|Da|Dos|Das|E)\b/g, x => x.toLowerCase());
export const limparNomeArea = n => String(n || '').replace(/[|/\\.#$[\]]/g, ' ').replace(/\s+/g, ' ').trim().toUpperCase();
export function aplicarAreasExtras(cfg) {
  const c = cfg || {}; const nomes = c.nomes || {}; let mudou = false;
  for (const k of SET_KEYS) {
    const fixas = AREAS_FIXAS[k];
    const extras = (Array.isArray(c[k]) ? c[k] : []).map(limparNomeArea).filter(a => a && !fixas.includes(a) && !AREAS_GERAIS.includes(a));
    const nova = [...new Set([...fixas, ...extras])];
    if (nova.join('|') !== SETS[k].areas.join('|')) { SETS[k].areas.splice(0, SETS[k].areas.length, ...nova); mudou = true; }
    for (const a of extras) if (!AREA_S[a] || AREA_S[a] !== (nomes[a] || nomeAreaPadrao(a))) { AREA_S[a] = nomes[a] || nomeAreaPadrao(a); mudou = true; }
  }
  const ativ = SET_KEYS.flatMap(k => SETS[k].areas);
  if (ativ.join('|') !== AREAS_ATIV.join('|')) AREAS_ATIV.splice(0, AREAS_ATIV.length, ...ativ);
  return mudou;
}
// Todas as áreas que já existem (com rota e gerais), para não criar nome repetido.
export const todasAsAreas = () => [...AREAS_ATIV, ...AREAS_GERAIS];
export const DAYS = ['SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB', 'DOM'];
export const DL = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];
export const MESES_L = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
export const MOTIVOS = ['Efetivo insuficiente', 'Equipamento indisponível', 'Área não liberada pela operação', 'Chuva / condição climática', 'Prioridade operacional', 'Falta de material / EPI', 'Outro'];
// Códigos de situação: a tabela única fica em situacao.js; estes nomes continuam valendo para quem já usa.
export { SITS, AUSENTE, AUSENCIA } from './situacao.js';
export const PAPEIS = [['admin', 'Administrador'], ['gestor', 'Gestor'], ['coordenador', 'Coordenador'], ['supervisor', 'Supervisor'], ['tecnico', 'Técnico de Processo'], ['lider', 'Líder'], ['administrativo', 'Administrativo'], ['leitor', 'Somente leitura'], ['bloqueado', 'Bloqueado']];
export const ATIVOS = new Set(['admin', 'gestor', 'coordenador', 'supervisor', 'lider', 'administrativo', 'leitor']);

export const pad = n => String(n).padStart(2, '0');
export const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const pd = s => (s.length === 10 ? new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) : (([y, m, d]) => new Date(y, m - 1, d))(s.split('-').map(Number)));
// add() é chamada milhares de vezes por tela (semanas, escalas, prazos): guarda as contas já feitas.
const ADD = new Map();
export const add = (s, n) => {
  const k = s + '|' + n; let r = ADD.get(k); if (r !== undefined) return r;
  const d = pd(s); d.setDate(d.getDate() + n); r = iso(d);
  if (ADD.size > 50000) ADD.clear(); ADD.set(k, r); return r;
};
export const ddmm = s => s.slice(8, 10) + '/' + s.slice(5, 7);
export const today = () => iso(new Date());

export function weeksOfMonth(ym) {
  if (!ym) return [];
  const [y, m] = ym.split('-').map(Number);
  const dow = (new Date(y, m - 1, 1).getDay() + 6) % 7;
  let mon = iso(new Date(y, m - 1, 1 - dow));
  if (add(mon, 3).slice(0, 7) < ym) mon = add(mon, 7);
  const out = [];
  while (add(mon, 3).slice(0, 7) === ym) { out.push(mon); mon = add(mon, 7); }
  return out;
}
// Dia da semana curto, em minúsculas (faixa de dias do Ponto e da Conferência): 'seg', 'ter'... 'sáb', 'dom'.
export const diaSemCurto = s => ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'][pd(s).getDay()];
export const weekOf = s => { const d = pd(s); return add(s, -((d.getDay() + 6) % 7)); };
export const monthOfWeek = ini => add(ini, 3).slice(0, 7);
export const weekLabel = ini => { const n = weeksOfMonth(monthOfWeek(ini)).indexOf(ini) + 1; return `S${n} · ${ddmm(ini)} a ${ddmm(add(ini, 6))}`; };
export const monthLabel = ym => `${MESES_L[+ym.slice(5, 7) - 1]} ${ym.slice(0, 4)}`;
export const addMonth = (ym, n) => { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };

// Monta o documento de uma semana a partir do plano padrão da área.
// Plano padrão com data "vale a partir de" (item.de): antes da data vale o plano anterior (item.antes, os dias que
// estavam no plano quando a mudança foi feita; '0000000' numa atividade nova). Sem data, vale o plano atual.
// Atividade tirada do plano (ativo: false) não tem dias da data em diante.
/** @param {any} item @param {string} dt */
export function diasEm(item, dt) {
  if (item && item.de && dt < item.de) return String(item.antes || '0000000').padEnd(7, '0');
  return item && item.ativo === false ? '0000000' : String((item && item.dias) || '0000000').padEnd(7, '0');
}
// Os 7 dias da semana (que começa em ini), cada um pelo plano que vale naquele dia.
export const diasNaSemana = (item, ini) => [0, 1, 2, 3, 4, 5, 6].map(k => diasEm(item, add(ini, k))[k]).join('');

export function novaSemana(area, ini, itens) {
  const acts = itens.filter(p => p.ativo !== false || (p.de && ini < p.de && diasNaSemana(p, ini).includes('1')));
  const s = {};
  for (const p of acts) s[p.id] = [...diasNaSemana(p, ini)].map(c => (c === '1' ? 'P' : '_')).join('');
  return { area, ini, mes: monthOfWeek(ini), ids: acts.map(p => p.id), s, m: {} };
}

// Converte o seed (extraído da planilha) para a estrutura do banco.
export function seedParaBanco(seed, areas = AREAS) {
  const plano = {}, colabs = {}, sit = {};
  for (const a of areas) { plano[a] = []; colabs[a] = []; }
  for (const p of seed.plano) plano[p[1]].push({ id: p[0], area: p[1], rota: p[2], local: p[3], ativ: p[4], tipo: p[5], dias: p[6], ativo: true });
  for (const c of seed.colabs) (colabs[c.area] ||= []).push(c);
  for (const [k, v] of Object.entries(seed.sit)) { const m = k.split('|')[1].slice(0, 7); (sit[m] ||= {})[k] = v; }
  const config = { rotas: seed.rotas.map(r => ({ area: r[0], rota: r[1], ef: r[2], carga: r[3] })), tipos: seed.tipos, meses: [] };
  return { config, plano, colabs, sit };
}
