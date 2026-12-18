// Dikma Gestão — SESMT e Segurança: as contas sem tela e sem banco das partes do SESMT (Anomalias SOPSIF, Plano de
// trabalho, Inspeção FPS, Inspeção de canteiro 5S/NR-18/NR-24, Plano de segurança, Caminhada segura e os Planos de ação
// centralizados). Usado por telas/sesmt.js, pelo banco (nucleo/data-ses.js e data-mock.js) e pelos testes
// (testes/sesmt.test.mjs). As regras do Firestore (bloco SESMT de firestore.rules) fazem as mesmas contas de permissão.
//
// Banco:
//   sesreg/{id}    um registro: tipo sopsif | fps | cant | cam | trab | plano | dcp | cap
//                  dcp: { ocorr, empresa, pergs[{ p, r, plano?, acao? }], pessoas[{ mat, nome, area }] }
//                  cap: { colab, mat, data (início na área), troca (data da troca), nota, obs } (resp = líder)
//   sesacoes/{id}  uma ação de qualquer origem: { origem: { tipo, id, rot }, item, desc, area, conj, resp, respUid,
//                  aberta, prazo, status, evid, fotos[], minis[], conclEm, hist[] }. O registro de origem guarda o id da
//                  ação (item da inspeção, desvio da caminhada) e a ação guarda o da origem: nada é criado duas vezes.
//   config/sesmt   { check: { fps, s5, nr18, nr24: [{ id, t, ref, ativo }] }, resps: [{ uid, nome }] }
//   segfotos       as fotos (as mesmas da Segurança), col = sesreg | sesacoes
// Nada é apagado de verdade: "Excluir" (só o administrador) marca apagado: true e o registro some das telas.
import { perfilDe } from './acessos.js';
import { supConjs } from './segcalc.js';
import { dataCelula } from './treinos.js';

// ---------- tipos, situações e listas ----------
export const TIPOS_REG = { sopsif: 'Anomalia SOPSIF', fps: 'Inspeção FPS', cant: 'Inspeção de canteiro', cam: 'Caminhada segura', trab: 'Plano de trabalho', plano: 'Plano de segurança', dcp: 'DCP', cap: 'Troca de capacete' };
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

// ---------- DCP (Divulgação com Participação) ----------
// O formulário da empresa: a ocorrência divulgada (de outra empresa ou área), quem divulgou, as 5 perguntas discutidas com
// a equipe e a lista de participantes. As perguntas são as do formulário em papel (DCP PAG 1); a resposta que pedir
// providência pode virar ação (plano), como o item não conforme das inspeções.
export const PERGUNTAS_DCP = [
  'Existe em nossas atividades situação/risco semelhante ao da ocorrência? Quais?',
  'Temos controle sobre o risco da atividade semelhante a da ocorrência? Quais?',
  'As ações tomadas no caso se aplicam a nossa realidade?',
  'Será necessário incluir/criar/revisar algum procedimento? Qual?',
  'Será necessário incluir/criar/implantar algum dispositivo, epi, epc ou outro método de controle?'
];
export const MAX_PESSOAS = 80;
// Troca de capacete: o colaborador novo na área usa o capacete de integração até o líder liberar a troca. Dias na área
// até a troca (ou até hoje, se ainda não trocou).
export const diasCapacete = (r, hoje) => (r && r.data ? Math.max(0, Math.round((Date.parse((r.troca || hoje) + 'T12:00:00Z') - Date.parse(r.data + 'T12:00:00Z')) / 864e5)) : null);
// Lista onde ficam os itens que podem gerar ação: inspeção (itens), caminhada (obs, só os desvios), DCP (pergs).
export const listaItens = tipo => (tipo === 'cam' ? 'obs' : tipo === 'dcp' ? 'pergs' : 'itens');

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
  if (['fps', 'cant', 'cam', 'dcp'].includes(r.tipo)) return agora - (+r.em || 0) < PRAZO_H * 36e5;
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
  if (!dataOk(x.data)) f.push(x.tipo === 'trab' ? 'Preencha a data programada.' : x.tipo === 'plano' ? 'Preencha a data de início.' : x.tipo === 'cap' ? 'Preencha a data de início na área.' : 'Preencha a data.');
  else if (['fps', 'cant', 'cam', 'dcp', 'cap'].includes(x.tipo) && hoje && x.data > hoje) f.push('A data não pode ser no futuro.');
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
  if (x.tipo === 'dcp') {
    if (!limpa(x.ocorr, 200)) f.push('Preencha a ocorrência divulgada.');
    if (!limpa(x.resp, 120)) f.push('Escolha o supervisor ou líder que divulgou.');
    const ps = Array.isArray(x.pessoas) ? x.pessoas : [];
    if (!ps.some(p => limpa(p.nome, 120))) f.push('Inclua pelo menos um participante.');
    if (ps.length > MAX_PESSOAS) f.push(`No máximo ${MAX_PESSOAS} participantes.`);
    (x.pergs || []).forEach((p, k) => faltaPlano(p.plano, `Pergunta ${k + 1}`, f));
  }
  if (x.tipo === 'cap') {
    if (!limpa(x.colab, 120)) f.push('Preencha o colaborador.');
    if (x.troca && !dataOk(x.troca)) f.push('A data de troca não é válida.');
    else if (x.troca && dataOk(x.data) && x.troca < x.data) f.push('A data de troca não pode ser antes do início na área.');
    else if (x.troca && hoje && x.troca > hoje) f.push('A data de troca não pode ser no futuro.');
    if (x.nota !== '' && x.nota != null && !(Number.isFinite(+x.nota) && +x.nota >= 0 && +x.nota <= 1000)) f.push('A nota precisa ser um número de 0 a 1000.');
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
  const lista = reg.tipo === 'cam' ? (reg.obs || []).filter(o => o.tipo === 'desvio') : ['fps', 'cant'].includes(reg.tipo) ? naoConformes(reg.itens) : reg.tipo === 'dcp' ? reg.pergs || [] : [];
  const todos = reg[listaItens(reg.tipo)] || [];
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
  if (r.tipo === 'dcp') return `DCP: ${r.ocorr || ''} · ${br(r.data)}`;
  if (r.tipo === 'cap') return `Troca de capacete: ${r.colab || ''}`;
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
    if (q && !norm([x.num, x.desc, x.ativ, x.nome, x.ocorr, x.empresa, x.colab, x.mat, x.area, x.resp, x.local, x.origem && x.origem.rot, codigo(x.id)].filter(Boolean).join(' ')).includes(q)) return false;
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
export function painel(regs, acoes, f, hoje, inter = []) {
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
  const dcp = R('dcp'); const caps = filtrar(regs.filter(r => r.tipo === 'cap'), { ...f, de: '', ate: '', status: '' });
  const capAb = caps.filter(c => !c.troca), capTr = caps.filter(c => c.troca && (!f.de || c.troca >= f.de) && (!f.ate || c.troca <= f.ate));
  const mediaDias = l => { const v = l.map(c => diasCapacete(c, hoje)).filter(n => n != null); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null; };
  // Interações e DCP por supervisor/líder (a aba CONTROLE INTERAÇÕES da planilha): interações registradas na Segurança
  // (quem comunicou: resp ou porNome) e DCP divulgados (resp), com a data do último.
  const lid = new Map(); const put = (nome, campo, d) => { const n = limpa(nome, 120); if (!n) return; const k = norm(n); const x = lid.get(k) || { nome: n, inter: 0, dcp: 0, ult: '' }; x[campo]++; if (d > x.ult) x.ult = d; lid.set(k, x); };
  for (const r of dcp) put(r.resp, 'dcp', r.data);
  for (const i of inter || []) { if (!i || i.apagado) continue; if ((f.de && i.data < f.de) || (f.ate && i.data > f.ate) || (f.area && i.area !== f.area)) continue; put(i.resp || i.porNome, 'inter', i.data || ''); }
  const porLider = [...lid.values()].filter(x => !f.resp || norm(x.nome) === norm(f.resp)).sort((a, b) => (b.inter + b.dcp) - (a.inter + a.dcp) || a.nome.localeCompare(b.nome, 'pt-BR'));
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
    dcp: { total: dcp.length, participantes: dcp.reduce((s, r) => s + (r.pessoas || []).filter(p => p && p.nome).length, 0), acoes: ac.filter(a => a.origem && a.origem.tipo === 'dcp').length },
    cap: { aguardando: capAb.length, trocados: capTr.length, diasAguardando: mediaDias(capAb), diasAteTroca: mediaDias(capTr) },
    porLider, porArea, porMes, prioridades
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

// ---------- importar das planilhas da Segurança (as mesmas do papel) ----------
// abas: [{ nome, linhas: [[célula]] }] (planilhas-adm.js › abasDoXLSX). Nada é gravado aqui: a tela mostra o resumo e
// grava só depois de confirmar. Os nomes ficam só no banco (a planilha não vai para o site nem para o repositório).
const celTxt = v => String(v ?? '').replace(/\s+/g, ' ').trim();
const chaveCel = v => norm(celTxt(v)).replace(/[^a-z0-9 ]/g, '').trim();
// DCP preenchido (DCP PAG 1 e DCP PAG 2): Ocorrência, Data, Empresa, Supervisor/Líder, Área, as 5 perguntas com o que foi
// escrito embaixo de cada uma e a lista de participantes (Registro, Nome, Área). Devolve { dcp, avisos } ou null.
export function lerDCP(abas) {
  const cel = []; for (const a of abas || []) (a.linhas || []).forEach((l, r) => (l || []).forEach((v, c) => { if (celTxt(v) || v instanceof Date || typeof v === 'number') cel.push({ a: a.nome, r, c, v }); }));
  const achar = re => cel.find(x => re.test(chaveCel(x.v)));
  const titulo = achar(/\bdiv[a-z]*gacao com participacao/);
  if (!titulo) return null;
  // "Rótulo: valor" na mesma célula ou o valor na próxima célula preenchida da mesma linha.
  const depois = (re, max = 200) => {
    const x = achar(re); if (!x) return '';
    const t = celTxt(x.v); const i = t.indexOf(':');
    if (i >= 0 && celTxt(t.slice(i + 1))) return celTxt(t.slice(i + 1)).slice(0, max);
    const prox = cel.filter(y => y.a === x.a && y.r === x.r && y.c > x.c).sort((p, q) => p.c - q.c)[0];
    return prox ? (prox.v instanceof Date || typeof prox.v === 'number' ? prox.v : celTxt(prox.v).slice(0, max)) : '';
  };
  const dv = depois(/^data\b/);
  const d = { ocorr: celTxt(depois(/^ocorrencia/)), data: dataCelula(dv) || '', empresa: celTxt(depois(/^empresa/)), resp: celTxt(depois(/^supervisor|^lider/)), areaTxt: celTxt(depois(/^area\b/)), pergs: [], pessoas: [] };
  // Perguntas: "1 - ..." até "5 - ..."; a resposta é o texto entre uma pergunta e a próxima (mesma aba).
  const ps = cel.filter(x => /^\d{1,2}\s*[-–.)]\s*\S/.test(celTxt(x.v)) && celTxt(x.v).length > 15).sort((p, q) => (p.a === q.a ? p.r - q.r : 0));
  ps.forEach((p, k) => {
    const fim = ps[k + 1] && ps[k + 1].a === p.a ? ps[k + 1].r : Infinity;
    const resp = cel.filter(y => y.a === p.a && y.r > p.r && y.r < fim && !/^participantes|^ordem|^registro/.test(chaveCel(y.v))).sort((a, b) => a.r - b.r || a.c - b.c).map(y => celTxt(y.v)).filter(Boolean);
    d.pergs.push({ p: celTxt(celTxt(p.v).replace(/^\d{1,2}\s*[-–.)]\s*/, '')).slice(0, 300), r: resp.join(' ').slice(0, 2000) });
  });
  if (!d.pergs.length) d.pergs = PERGUNTAS_DCP.map(p => ({ p, r: '' }));
  // Participantes: cabeçalho com Nome (e Registro/Área) e as linhas embaixo.
  for (const a of abas || []) {
    const ls = a.linhas || [];
    const h = ls.findIndex(l => (l || []).some(v => chaveCel(v) === 'nome') && (l || []).some(v => ['registro', 'matricula', 'area'].includes(chaveCel(v))));
    if (h < 0) continue;
    const k = ls[h].map(chaveCel); const cn = k.indexOf('nome'), cm = k.findIndex(x => ['registro', 'matricula'].includes(x)), ca = k.indexOf('area');
    for (const l of ls.slice(h + 1)) { const nome = celTxt((l || [])[cn]).toUpperCase(); if (!nome) continue; d.pessoas.push({ mat: cm < 0 ? '' : celTxt(l[cm]).replace(/\.0$/, '').slice(0, 30), nome: nome.slice(0, 120), area: ca < 0 ? '' : celTxt(l[ca]).toUpperCase().slice(0, 60) }); }
    if (!d.data) { const dd = (ls[h - 2] || []).concat(ls[h - 1] || []).map(dataCelula).find(Boolean); if (dd) d.data = dd; }
    break;
  }
  const avisos = [];
  if (!d.pessoas.length) avisos.push('A lista de participantes está em branco: inclua os nomes antes de salvar.');
  if (!d.pergs.some(p => p.r)) avisos.push('As respostas das perguntas estão em branco.');
  return { dcp: d, avisos };
}
// Aba TROCA DE CAPACETE: COLABORADOR | DATA DE INICIO NA ÁREA | LÍDER | ÁREA | DATA DE TROCA | OBSERVAÇÃO | NOTA.
// O RANKING não é lido (é calculado pela nota). Devolve { itens, erros, aba } ou null se a planilha não tiver a aba.
export function lerCapacete(abas) {
  for (const a of abas || []) {
    const ls = a.linhas || [];
    const h = ls.findIndex(l => { const k = (l || []).map(chaveCel); return k.some(x => x.startsWith('colaborador')) && k.some(x => x.startsWith('data de troca')); });
    if (h < 0) continue;
    const k = ls[h].map(chaveCel); const col = n => k.findIndex(x => x.startsWith(n));
    const c = { nome: col('colaborador'), ini: col('data de inicio'), lider: k.findIndex(x => x === 'lider' || x.startsWith('lider')), area: k.findIndex(x => x === 'area'), troca: col('data de troca'), obs: col('observ'), nota: col('nota'), mat: k.findIndex(x => ['matricula', 'registro', 'mat'].includes(x)) };
    const itens = [], erros = [];
    for (let r = h + 1; r < ls.length; r++) {
      const l = ls[r] || []; const v = i => (i < 0 ? null : l[i]);
      const colab = celTxt(v(c.nome)).toUpperCase(); if (!colab) continue;
      const data = dataCelula(v(c.ini)); const troca = dataCelula(v(c.troca)) || '';
      if (!data) { erros.push(`linha ${r + 1}: falta a data de início na área`); continue; }
      const nota = v(c.nota) == null || v(c.nota) === '' ? '' : Number(v(c.nota));
      itens.push({ colab: colab.slice(0, 120), mat: celTxt(v(c.mat)).replace(/\.0$/, '').slice(0, 30), data, troca, resp: celTxt(v(c.lider)).toUpperCase().slice(0, 120), areaTxt: celTxt(v(c.area)).toUpperCase(), obs: celTxt(v(c.obs)).slice(0, 2000), nota: Number.isFinite(nota) ? nota : '' });
    }
    return { itens, erros, aba: a.nome };
  }
  return null;
}
// Mesma troca de capacete já cadastrada: mesmo colaborador e mesma data de início na área.
export const chaveCapacete = r => `${norm(r.colab).replace(/[^a-z0-9]/g, '')}|${r.data}`;
// Classificação pela nota (maior primeiro), como a coluna RANKING da planilha.
export function rankingCapacete(lista) {
  const l = (lista || []).filter(r => r && r.nota !== '' && r.nota != null && Number.isFinite(+r.nota)).sort((a, b) => +b.nota - +a.nota);
  const m = new Map(); l.forEach((r, i) => m.set(r.id || chaveCapacete(r), i > 0 && +l[i - 1].nota === +r.nota ? m.get(l[i - 1].id || chaveCapacete(l[i - 1])) : i + 1));
  return m;
}
