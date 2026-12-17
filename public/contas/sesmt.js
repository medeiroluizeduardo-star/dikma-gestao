// Dikma Gestão — SESMT e Segurança: as contas sem tela e sem banco das partes do SESMT (Anomalias SOPSIF, Plano de
// trabalho, Inspeção FPS, Inspeção de canteiro 5S/NR-18/NR-24, Plano de segurança, Caminhada segura e os Planos de ação
// centralizados). Usado por telas/sesmt.js, pelo banco (nucleo/data-ses.js e data-mock.js) e pelos testes
// (testes/sesmt.test.mjs). As regras do Firestore (bloco SESMT de firestore.rules) fazem as mesmas contas de permissão.
//
// Banco:
//   sesreg/{id}    um registro: tipo sopsif | fps | cant | cam | trab | plano (campos de cada tipo em CAMPOS_REG)
//   sesacoes/{id}  uma ação de qualquer origem: { origem: { tipo, id, rot }, item, desc, area, conj, resp, respUid,
//                  aberta, prazo, status, evid, fotos[], minis[], conclEm, hist[] }. O registro de origem guarda o id da
//                  ação (item da inspeção, desvio da caminhada) e a ação guarda o da origem: nada é criado duas vezes.
//   config/sesmt   { check: { fps, s5, nr18, nr24: [{ id, t, ref, ativo }] }, resps: [{ uid, nome }] }
//   segfotos       as fotos (as mesmas da Segurança), col = sesreg | sesacoes
// Nada é apagado de verdade: "Excluir" (só o administrador) marca apagado: true e o registro some das telas.
import { perfilDe } from './acessos.js';
import { supConjs } from './segcalc.js';

// ---------- tipos, situações e listas ----------
export const TIPOS_REG = { sopsif: 'Anomalia SOPSIF', fps: 'Inspeção FPS', cant: 'Inspeção de canteiro', cam: 'Caminhada segura', trab: 'Plano de trabalho', plano: 'Plano de segurança' };
// Origem de uma ação (as mesmas dos registros e a ação avulsa, aberta direto nos Planos de ação).
export const ORIGENS = { ...TIPOS_REG, avulsa: 'Ação avulsa' };
export const STATUS = ['aberta', 'andamento', 'concluida', 'cancelada'];
export const FINAL = ['concluida', 'cancelada'];
// Nome da situação em cada parte (a Plano de trabalho fala em programada e realizada).
const NOMES_ST = { aberta: 'Aberta', andamento: 'Em andamento', concluida: 'Concluída', cancelada: 'Cancelada' };
const NOMES_TRAB = { aberta: 'Programada', andamento: 'Em andamento', concluida: 'Realizada', cancelada: 'Cancelada' };
const NOMES_PLANO = { aberta: 'Planejado', andamento: 'Em andamento', concluida: 'Concluído', cancelada: 'Suspenso' };
export const nomeStatus = (st, tipo) => ((tipo === 'trab' ? NOMES_TRAB : tipo === 'plano' ? NOMES_PLANO : NOMES_ST)[st] || st || '');
export const FREQ = { '': 'Uma vez', semanal: 'Toda semana', quinzenal: 'A cada 15 dias', mensal: 'Todo mês' };
export const MAX_REPETE = 60;     // ocorrências criadas de uma vez numa atividade que se repete
export const MAX_FOTOS = 6;

// ---------- checklists (Administração › Checklists do SESMT) ----------
// FPS começa vazio de propósito: os critérios oficiais da empresa são cadastrados pelo administrador (nada inventado).
// 5S, NR-18 e NR-24 começam com os tópicos pedidos; o administrador detalha, troca e liga a cada requisito interno (ref).
export const CATS = { fps: 'FPS', s5: '5S', nr18: 'NR-18', nr24: 'NR-24' };
export const CATS_CANTEIRO = ['s5', 'nr18', 'nr24'];
const TOPICOS = {
  fps: [],
  s5: ['Organização', 'Limpeza', 'Descarte', 'Identificação', 'Conservação'],
  nr18: ['Condições de segurança do canteiro', 'Organização', 'Acessos e circulação', 'Proteções coletivas', 'Instalações e equipamentos aplicáveis'],
  nr24: ['Instalações sanitárias', 'Higiene', 'Áreas de vivência', 'Locais para refeições', 'Condições de conforto e conservação']
};
export const CHECK_PADRAO = Object.fromEntries(Object.entries(TOPICOS).map(([k, l]) => [k, l.map((t, i) => ({ id: `${k}${i + 1}`, t, ref: '', ativo: true }))]));
export const MAX_ITENS = 80;
const limpa = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
// Checklist em uso de uma categoria: o gravado (mesmo vazio, se o administrador gravou) ou o padrão.
export function checklist(cfg, cat) {
  const c = cfg && cfg.check && Array.isArray(cfg.check[cat]) ? cfg.check[cat] : CHECK_PADRAO[cat] || [];
  return c.filter(i => i && limpa(i.t, 300)).map(i => ({ id: String(i.id || ''), t: limpa(i.t, 300), ref: limpa(i.ref, 200), ativo: i.ativo !== false }));
}
// Itens em branco de uma inspeção nova (só os ativos; a inspeção guarda o texto do item do dia em que foi feita).
export const itensInsp = (cfg, cat) => checklist(cfg, cat).filter(i => i.ativo).map(i => ({ id: i.id, t: i.t, ref: i.ref, r: '', obs: '' }));
// Novo id de item: o maior número da categoria + 1 (os ids não se repetem, mesmo depois de tirar itens).
export function novoIdItem(lista, cat) {
  const n = (lista || []).map(i => +(String(i.id || '').replace(cat, '')) || 0);
  return `${cat}${Math.max(0, ...n) + 1}`;
}

// ---------- quem faz o quê ----------
// Perfil do módulo SESMT e Segurança (acesso.seguranca): registra, trata, gestor, leitor; e o supervisor da área.
//   SESMT (trata, gestor, administrador): cria, edita e acompanha tudo; reabre o que já foi concluído.
//   registra: cria registros e edita os próprios enquanto não concluídos; vê os seus e as ações dele.
//   leitor (consulta gerencial): vê tudo, sem gravar.
//   supervisor da área (Operação · Supervisor): vê os registros e ações da área e executa as ações da área.
//   Qualquer pessoa com acesso ao sistema que for responsável por uma ação vê e executa essa ação.
//   Excluir (marcar como apagado): só o administrador. Checklists: administrador e Gestor da Segurança.
const P = u => perfilDe(u, 'seguranca');
export const sesmtU = u => ['admin', 'trata', 'gestor'].includes(P(u));
export const criaU = u => ['admin', 'registra', 'trata', 'gestor'].includes(P(u));
export const veTudoU = u => ['admin', 'trata', 'gestor', 'leitor'].includes(P(u));
export const adminU = u => P(u) === 'admin';
export const configuraU = u => ['admin', 'gestor'].includes(P(u));
const meu = (u, r) => !!u && !!r && r.por === u.uid;
const respDe = (u, r) => !!u && !!r && !!r.respUid && r.respUid === u.uid;
// Vê o registro ou a ação.
export const veU = (u, r) => !!u && !!r && (veTudoU(u) || supConjs(u).includes(r.conj) || (criaU(u) && meu(u, r)) || respDe(u, r));
// Edita tudo (campos do registro): o SESMT sempre; o autor enquanto não concluído (inspeção e caminhada: 24 h).
export const PRAZO_H = 24;
export function editaU(u, r, agora = Date.now()) {
  if (!u || !r) return false;
  if (sesmtU(u)) return true;
  if (!criaU(u) || !meu(u, r)) return false;
  if (['fps', 'cant', 'cam'].includes(r.tipo)) return agora - (+r.em || 0) < PRAZO_H * 36e5;
  return !FINAL.includes(r.status);
}
// Executa a ação (situação, evidência, fotos): o SESMT, o autor, o responsável e o supervisor da área. Concluída ou
// cancelada só o SESMT reabre.
export const executaU = (u, a) => !!u && !!a && (sesmtU(u) || (!FINAL.includes(a.status) && ((criaU(u) && meu(u, a)) || respDe(u, a) || supConjs(u).includes(a.conj))));

// ---------- datas e situações ----------
export const vencida = (x, hoje) => !!x && !FINAL.includes(x.status) && !!x.prazo && x.prazo < hoje;
// Situação da atividade do Plano de trabalho: realizada, cancelada, atrasada (passou do prazo, ou da data programada
// quando não tem prazo), em andamento ou pendente.
export function situacaoTrab(t, hoje) {
  if (!t) return 'pendente';
  if (t.status === 'concluida') return 'realizada';
  if (t.status === 'cancelada') return 'cancelada';
  const lim = t.prazo || t.data;
  if (lim && lim < hoje) return 'atrasada';
  return t.status === 'andamento' ? 'andamento' : 'pendente';
}
export const NOMES_SIT_TRAB = { realizada: 'Realizada', cancelada: 'Cancelada', atrasada: 'Atrasada', andamento: 'Em andamento', pendente: 'Pendente' };
const isoDe = d => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
const somaDias = (s, n) => { const d = new Date(s + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return isoDe(d); };
// Mesmo dia no mês seguinte (31 → último dia do mês quando ele não tem 31).
function somaMes(s, n, diaBase) {
  const [y, m] = s.split('-').map(Number); const t = new Date(Date.UTC(y, m - 1 + n, 1));
  const ult = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
  t.setUTCDate(Math.min(diaBase, ult)); return isoDe(t);
}
// Datas de uma atividade que se repete: da data programada até "até", no máximo MAX_REPETE.
export function datasRepeticao(data, freq, ate) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data || '')) return [];
  if (!freq || !FREQ[freq] || !ate || ate < data) return [data];
  const out = []; const base = +data.slice(8, 10);
  for (let i = 0, d = data; d <= ate && out.length < MAX_REPETE; i++) {
    out.push(d);
    d = freq === 'semanal' ? somaDias(data, 7 * (i + 1)) : freq === 'quinzenal' ? somaDias(data, 14 * (i + 1)) : somaMes(data, i + 1, base);
  }
  return out;
}
// Semana (segunda a domingo) e mês de uma data, para a programação semanal e mensal.
export function semanaDe(s) { const d = new Date(s + 'T12:00:00Z'); const w = (d.getUTCDay() + 6) % 7; return [somaDias(s, -w), somaDias(s, 6 - w)]; }
export const mesDe = s => { const ini = s.slice(0, 7) + '-01'; return [ini, somaDias(somaMes(ini, 1, 1), -1)]; };
// Calendário do mês: semanas (segunda a domingo) com os dias e os itens de cada dia. dataDe(x) = dia do item.
export function calendarioMes(ym, itens, dataDe) {
  const ini = ym + '-01'; const [a] = semanaDe(ini); const fim = mesDe(ini)[1]; const [, z] = semanaDe(fim);
  const porDia = new Map(); for (const x of itens || []) { const d = dataDe(x); if (!d) continue; if (!porDia.has(d)) porDia.set(d, []); porDia.get(d).push(x); }
  const sem = []; for (let d = a; d <= z;) { const s = []; for (let k = 0; k < 7; k++, d = somaDias(d, 1)) s.push({ d, fora: d.slice(0, 7) !== ym, itens: porDia.get(d) || [] }); sem.push(s); }
  return sem;
}

// ---------- inspeções (FPS e canteiro) ----------
// Conformidade: itens conformes ÷ itens avaliados (conforme + não conforme), em %, com uma casa. N/A não conta.
// O resultado mostra só o que foi marcado no checklist interno; não atesta conformidade legal.
export const RESULT = [['c', 'Conforme'], ['nc', 'Não conforme'], ['na', 'Não se aplica']];
export function conformidade(itens) {
  const l = Array.isArray(itens) ? itens : [];
  const c = l.filter(i => i && i.r === 'c').length, nc = l.filter(i => i && i.r === 'nc').length;
  return c + nc ? Math.round(c / (c + nc) * 1000) / 10 : null;
}
export const naoConformes = itens => (Array.isArray(itens) ? itens : []).filter(i => i && i.r === 'nc');
export const faixa = p => (p == null ? 'neutro' : p >= 90 ? 'ok' : p >= 75 ? 'atencao' : 'critico');

// ---------- o que falta para salvar (mensagens para a tela) ----------
const dataOk = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '');
const plano = p => !!p && (limpa(p.desc, 10) || limpa(p.resp, 10) || p.prazo);
function faltaPlano(p, rot, f) {
  if (!plano(p)) return;
  if (!limpa(p.desc, 2000)) f.push(`${rot}: descreva a ação.`);
  if (!limpa(p.resp, 120)) f.push(`${rot}: escolha o responsável.`);
  if (!dataOk(p.prazo)) f.push(`${rot}: preencha o prazo.`);
}
export function faltaReg(r, hoje) {
  const f = []; const x = r || {};
  if (!TIPOS_REG[x.tipo]) return ['Tipo de registro desconhecido.'];
  if (!dataOk(x.data)) f.push(x.tipo === 'trab' ? 'Preencha a data programada.' : x.tipo === 'plano' ? 'Preencha a data de início.' : 'Preencha a data.');
  else if (['fps', 'cant', 'cam'].includes(x.tipo) && hoje && x.data > hoje) f.push('A data não pode ser no futuro.');
  if (!limpa(x.area, 60)) f.push('Escolha a área.');
  if (x.tipo === 'sopsif') {
    if (!limpa(x.num, 40)) f.push('Preencha o número da anomalia no SOPSIF.');
    if (!limpa(x.desc, 3000)) f.push('Descreva a anomalia.');
    if (!limpa(x.resp, 120)) f.push('Escolha o responsável pelo tratamento.');
  }
  if (x.tipo === 'trab' && !limpa(x.ativ, 200)) f.push('Preencha a atividade.');
  if (x.tipo === 'trab' && !limpa(x.resp, 120)) f.push('Escolha o responsável.');
  if (x.tipo === 'plano') {
    if (!limpa(x.nome, 200)) f.push('Preencha o nome do plano.');
    if (!limpa(x.obj, 2000)) f.push('Preencha o objetivo.');
    if (!limpa(x.resp, 120)) f.push('Escolha o responsável pela execução.');
    if (!dataOk(x.prazo)) f.push('Preencha o prazo final.');
    else if (dataOk(x.data) && x.prazo < x.data) f.push('O prazo final não pode ser antes do início.');
    (x.etapas || []).forEach((e, i) => { if (!limpa(e.t, 300)) f.push(`Etapa ${i + 1}: escreva o que fazer.`); });
  }
  if (x.prazo && dataOk(x.data) && dataOk(x.prazo) && x.prazo < x.data && x.tipo !== 'plano') f.push('O prazo não pode ser antes da data.');
  if (x.status === 'concluida' && ['sopsif', 'trab'].includes(x.tipo) && !dataOk(x.conclEm)) f.push(x.tipo === 'trab' ? 'Preencha a data de realização.' : 'Preencha a data de conclusão.');
  if (['fps', 'cant'].includes(x.tipo)) {
    if (x.tipo === 'cant' && !CATS_CANTEIRO.includes(x.cat)) f.push('Escolha a categoria (5S, NR-18 ou NR-24).');
    if (!limpa(x.resp, 120)) f.push('Escolha o responsável pela inspeção.');
    const l = Array.isArray(x.itens) ? x.itens : [];
    if (!l.length) f.push(x.tipo === 'fps' ? 'O checklist da Inspeção FPS ainda não tem itens. O administrador cadastra os critérios em Administração › Checklists do SESMT.' : 'O checklist desta categoria não tem itens.');
    const sem = l.filter(i => !['c', 'nc', 'na'].includes(i.r)).length;
    if (sem) f.push(sem === 1 ? 'Falta avaliar 1 item.' : `Faltam avaliar ${sem} itens.`);
    l.forEach((i, k) => { if (i.r === 'nc' && !limpa(i.obs, 300)) f.push(`Item ${k + 1}: descreva a não conformidade.`); if (i.r === 'nc') faltaPlano(i.plano, `Item ${k + 1}`, f); });
  }
  if (x.tipo === 'cam') {
    if (!/^\d{2}:\d{2}$/.test(x.hora || '')) f.push('Preencha o horário.');
    if (!limpa(x.resp, 120)) f.push('Escolha o responsável pela caminhada.');
    const l = Array.isArray(x.obs) ? x.obs : [];
    if (!l.length) f.push('Registre pelo menos uma observação (boa prática ou desvio).');
    l.forEach((o, k) => { if (!limpa(o.t, 1000)) f.push(`Observação ${k + 1}: descreva o que viu.`); if (o.tipo === 'desvio') faltaPlano(o.plano, `Desvio ${k + 1}`, f); });
  }
  return f;
}
export function faltaAcao(a) {
  const f = []; const x = a || {};
  if (!limpa(x.desc, 2000)) f.push('Descreva a ação.');
  if (!limpa(x.area, 60)) f.push('Escolha a área.');
  if (!limpa(x.resp, 120)) f.push('Escolha o responsável.');
  if (!dataOk(x.prazo)) f.push('Preencha o prazo.');
  if (x.status === 'concluida' && !limpa(x.evid, 2000) && !(x.fotos || []).length && !x.novaFoto) f.push('Para concluir, descreva a evidência ou anexe uma foto.');
  return f;
}

// ---------- ações geradas a partir de outro registro (sem duplicar) ----------
// O item da inspeção (ou o desvio da caminhada) com plano preenchido e ainda sem ação vira UMA ação; o que já tem ação
// (campo acao com o id) não gera outra, mesmo salvando de novo.
// Devolve [{ i (posição), dados (ação nova) }]. reg = o registro já com id; hoje = data de abertura.
export function acoesAGerar(reg, hoje) {
  const lista = reg.tipo === 'cam' ? (reg.obs || []).filter(o => o.tipo === 'desvio') : ['fps', 'cant'].includes(reg.tipo) ? naoConformes(reg.itens) : [];
  const todos = reg.tipo === 'cam' ? reg.obs || [] : reg.itens || [];
  const out = [];
  for (const x of lista) {
    if (x.acao || !plano(x.plano)) continue;
    const i = todos.indexOf(x);
    out.push({ i, dados: novaAcao({ origem: origemDe(reg), item: i, desc: x.plano.desc, area: reg.area, conj: reg.conj || '', resp: x.plano.resp, respUid: x.plano.respUid || '', prazo: x.plano.prazo }, hoje) });
  }
  return out;
}
export const origemDe = reg => ({ tipo: reg.tipo, id: reg.id || '', rot: limpa(rotuloReg(reg), 200) });
export function rotuloReg(r) {
  if (!r) return '';
  if (r.tipo === 'sopsif') return `SOPSIF nº ${r.num || '—'} · ${r.area || ''}`;
  if (r.tipo === 'fps') return `Inspeção FPS · ${r.area || ''} · ${br(r.data)}`;
  if (r.tipo === 'cant') return `Inspeção ${CATS[r.cat] || ''} · ${r.area || ''} · ${br(r.data)}`;
  if (r.tipo === 'cam') return `Caminhada segura · ${r.area || ''} · ${br(r.data)}`;
  if (r.tipo === 'plano') return `Plano: ${r.nome || ''}`;
  if (r.tipo === 'trab') return `Atividade: ${r.ativ || ''} · ${br(r.data)}`;
  return TIPOS_REG[r.tipo] || '';
}
export const br = s => (s && /^\d{4}-\d{2}-\d{2}/.test(s) ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : s || '');
export function novaAcao(x, hoje) {
  return {
    origem: x.origem || { tipo: 'avulsa', id: '', rot: '' }, item: Number.isInteger(x.item) ? x.item : -1,
    desc: limpa(x.desc, 2000), area: limpa(x.area, 60), conj: x.conj || '', resp: limpa(x.resp, 120), respUid: x.respUid || '',
    aberta: hoje, prazo: x.prazo || '', status: 'aberta', evid: '', conclEm: '', fotos: [], minis: [], hist: []
  };
}
// Código curto de identificação (as 6 primeiras letras do id, em maiúsculas).
export const codigo = id => (id ? String(id).slice(0, 6).toUpperCase() : '');

// ---------- histórico ----------
export const histItem = (u, t, em = new Date().toISOString()) => ({ em, por: (u && u.uid) || '', nome: limpa((u && (u.nome || u.login)) || '', 120), t: limpa(t, 300) });
// O que mudou entre a versão antiga e a nova (frases curtas para o histórico). rot = { campo: 'Nome' }.
export function mudancas(antes, depois, rot, tipo) {
  const out = [];
  for (const [k, n] of Object.entries(rot)) {
    const a = antes ? antes[k] : undefined, d = depois[k];
    if (JSON.stringify(a ?? '') === JSON.stringify(d ?? '')) continue;
    if (k === 'status') out.push(`Situação: ${nomeStatus(a, tipo) || '—'} → ${nomeStatus(d, tipo)}`);
    else if (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)) out.push(`${n}: ${br(d)}`);
    else if (typeof d === 'string' && d.length <= 60) out.push(`${n}: ${d || '—'}`);
    else out.push(`${n} atualizado`);
  }
  return out;
}
export const MAX_HIST = 300;
export const juntarHist = (h, novos) => [...(h || []), ...novos].slice(-MAX_HIST);

// ---------- Plano de segurança ----------
export const pctPlano = p => { const e = (p && p.etapas) || []; return e.length ? Math.round(e.filter(x => x.feita).length / e.length * 100) : (p && p.status === 'concluida' ? 100 : 0); };
export const etapaVencida = (e, hoje) => !!e && !e.feita && !!e.prazo && e.prazo < hoje;

// ---------- filtros ----------
// f = { de, ate, area, resp, status, cat, q, tipo }. dataDe(x) = data usada no período.
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
export function filtrar(lista, f, dataDe = x => x.data) {
  const q = norm(f.q).trim();
  return (lista || []).filter(x => {
    if (!x || x.apagado) return false;
    const d = dataDe(x) || '';
    if (f.de && d < f.de) return false;
    if (f.ate && d > f.ate) return false;
    if (f.area && x.area !== f.area) return false;
    if (f.resp && norm(x.resp) !== norm(f.resp)) return false;
    if (f.cat && (x.cat || x.tipo) !== f.cat && !(x.origem && x.origem.tipo === f.cat)) return false;
    if (f.status && !casaStatus(x, f.status, f.hoje)) return false;
    if (q && !norm([x.num, x.desc, x.ativ, x.nome, x.area, x.resp, x.local, x.origem && x.origem.rot, codigo(x.id)].filter(Boolean).join(' ')).includes(q)) return false;
    return true;
  });
}
// Filtro de situação: as gravadas e as calculadas (vencida, atrasada, pendente = em aberto).
function casaStatus(x, st, hoje) {
  if (st === 'vencida' || st === 'atrasada') return x.tipo === 'trab' ? situacaoTrab(x, hoje) === 'atrasada' : vencida(x, hoje);
  if (st === 'abertas') return !FINAL.includes(x.status);
  return x.status === st;
}

// ---------- painel do SESMT ----------
// regs e acoes já filtrados pela pessoa (o que ela vê); f = filtros do painel (período, área, responsável, categoria, situação).
export function painel(regs, acoes, f, hoje) {
  const R = tipo => filtrar(regs.filter(r => r.tipo === tipo), { ...f, status: '' });
  const sop = R('sopsif'), trab = R('trab'), insp = [...R('fps'), ...R('cant')], cam = R('cam'), planos = filtrar(regs.filter(r => r.tipo === 'plano'), { ...f, de: '', ate: '', status: '' });
  const ac = filtrar(acoes, { ...f, status: f.status || '' }, a => a.aberta);
  const media = l => { const v = l.map(x => conformidade(x.itens)).filter(n => n != null); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length * 10) / 10 : null; };
  const pct = (a, b) => (b ? Math.round(a / b * 1000) / 10 : null);
  const acFeitas = ac.filter(a => a.status === 'concluida').length, acValidas = ac.filter(a => a.status !== 'cancelada').length;
  const trabValidas = trab.filter(t => t.status !== 'cancelada');
  const realizadas = trabValidas.filter(t => t.status === 'concluida').length;
  const porCat = {};
  for (const k of Object.keys(CATS)) { const l = insp.filter(x => (x.tipo === 'fps' ? 'fps' : x.cat) === k); porCat[k] = { n: l.length, media: media(l) }; }
  // Por área: conformidade média, ações em aberto e vencidas (para comparar as áreas).
  const areas = [...new Set([...insp, ...ac, ...sop, ...cam].map(x => x.area).filter(Boolean))].sort();
  const porArea = areas.map(a => {
    const i = insp.filter(x => x.area === a), aa = ac.filter(x => x.area === a);
    return { area: a, insp: i.length, conf: media(i), abertas: aa.filter(x => !FINAL.includes(x.status)).length, vencidas: aa.filter(x => vencida(x, hoje)).length, desvios: cam.filter(x => x.area === a).reduce((s, x) => s + (x.obs || []).filter(o => o.tipo === 'desvio').length, 0) };
  });
  // Por mês (até 12, do período): inspeções e conformidade média, para comparar períodos.
  const meses = [...new Set(insp.map(x => x.data.slice(0, 7)))].sort().slice(-12);
  const porMes = meses.map(m => { const l = insp.filter(x => x.data.startsWith(m)); return { mes: m, n: l.length, conf: media(l) }; });
  const prioridades = [
    ...ac.filter(a => vencida(a, hoje)).map(a => ({ tipo: 'acao', x: a, dias: dias(a.prazo, hoje) })),
    ...trab.filter(t => situacaoTrab(t, hoje) === 'atrasada').map(t => ({ tipo: 'trab', x: t, dias: dias(t.prazo || t.data, hoje) })),
    ...sop.filter(s => vencida(s, hoje)).map(s => ({ tipo: 'sopsif', x: s, dias: dias(s.prazo, hoje) }))
  ].sort((a, b) => b.dias - a.dias);
  return {
    sopsif: { total: sop.length, abertas: sop.filter(s => !FINAL.includes(s.status)).length, concluidas: sop.filter(s => s.status === 'concluida').length, vencidas: sop.filter(s => vencida(s, hoje)).length },
    acoes: { total: ac.length, pendentes: ac.filter(a => !FINAL.includes(a.status)).length, vencidas: ac.filter(a => vencida(a, hoje)).length, concluidas: acFeitas, pct: pct(acFeitas, acValidas) },
    trab: { programadas: trabValidas.length, realizadas, atrasadas: trab.filter(t => situacaoTrab(t, hoje) === 'atrasada').length, pct: pct(realizadas, trabValidas.length) },
    insp: { total: insp.length, conf: media(insp), porCat },
    cam: { total: cam.length, desvios: cam.reduce((s, x) => s + (x.obs || []).filter(o => o.tipo === 'desvio').length, 0), boas: cam.reduce((s, x) => s + (x.obs || []).filter(o => o.tipo === 'boa').length, 0) },
    planos: { andamento: planos.filter(p => !FINAL.includes(p.status)).length, concluidos: planos.filter(p => p.status === 'concluida').length, vencidos: planos.filter(p => vencida(p, hoje)).length },
    porArea, porMes, prioridades
  };
}
const dias = (d, hoje) => (d ? Math.round((Date.parse(hoje + 'T12:00:00Z') - Date.parse(d + 'T12:00:00Z')) / 864e5) : 0);
export const diasAtraso = dias;
// Responsáveis conhecidos (para a busca): os da lista do sistema (config/sesmt.resps) e os já usados nos registros.
export function responsaveis(cfg, regs, acoes) {
  const m = new Map(); const put = (nome, uid) => { const n = limpa(nome, 120); if (!n) return; const k = norm(n); const x = m.get(k) || { nome: n, uid: '' }; if (uid && !x.uid) x.uid = uid; m.set(k, x); };
  for (const r of (cfg && cfg.resps) || []) put(r.nome, r.uid);
  for (const r of [...(regs || []), ...(acoes || [])]) put(r.resp, r.respUid);
  return [...m.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}
// Lista de responsáveis com acesso ao sistema (gravada em config/sesmt pelo administrador): quem tem o módulo SESMT e
// Segurança ou é supervisor de área, sem os bloqueados.
export const respsDoSistema = usuarios => (usuarios || []).filter(u => u && u.papel !== 'bloqueado' && (P(u) || supConjs(u).length)).map(u => ({ uid: u.uid, nome: limpa(u.nome || u.login, 120) })).filter(x => x.nome).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
