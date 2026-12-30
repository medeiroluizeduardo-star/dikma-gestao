// Modo demonstração (abra com ?demo): mesma interface do data.js, sem Firebase.
// Os dados ficam só neste navegador. Os apontamentos antes de hoje são exemplos.
import { SETS, SET_KEYS, setDaArea, MOTIVOS, ATIVOS, add, today, weekOf, monthOfWeek, addMonth, weeksOfMonth, novaSemana, seedParaBanco, aplicarAreasExtras } from '../contas/cal.js';
import { legadoDoAcesso, marcasDe, ehAdminU, modsHistorico, MODS_HIST, temIndU, conjsInd, eqInd } from '../contas/acessos.js';
import { prepararImportacao, juntarFolha } from '../contas/planilhas-adm.js';
import { codLider, matsPorNome, matDaPessoa, pontoParaMedicao } from '../contas/ponto.js';
import { marcaQuem, lerQuem, agoraLocal } from '../contas/janela-situacao.js';
import { comHistorico } from '../contas/aprovacao.js';
import { veRegSeg, fotosDoReg } from '../contas/segcalc.js';
import { idBusca as idBuscaCS, chaveBusca as chaveBuscaCS, sha256Hex } from '../contas/cartao-seg.js';
import { TIPOS_INSP, notaInsp } from '../contas/inspecoes.js';
import { veU as veSesU, CHECK_PADRAO, conformidade, origemDe, novaAcao, listaItens, PERGUNTAS_DCP } from '../contas/sesmt.js';
import { aplicarCampos } from '../contas/limpeza.js';
import { mudancasFichas, mudancasFerias, mudancasDP } from '../contas/colab-rh.js';
import { mapaFeriados, aplicarNaSemana } from '../contas/feriados.js';
import { incrementosFt, cfgFotos, metaFoto, refCel } from '../contas/fotos.js';
import { shaDe } from '../ui/fotos.js';
import { QZ_EQUIP, QZ_LOCAIS, QZ_MOTIVOS, calcQZ, qzDoDia, pidFotoQZ, textoQZ, fmtT } from '../contas/queda-zero.js';
import { idEf, novoEf } from '../contas/efetivo-dia.js';

export const isMock = true;
const novoSet = () => ({ config: null, configLoaded: false, plano: {}, colabs: {}, sitByMonth: {}, sitExtra: {}, semanas: {}, aprov: {}, vfotos: {}, monthsLoaded: new Set() });
const S = { patio: novoSet(), bateria: novoSet() };
let cur = 'patio';
export const useSet = k => { if (S[k]) cur = k; };
export const setAtual = () => cur;
export const dados = k => S[k];
export const cache = { log: [], usuarios: [], g: { loaded: false, config: null, colabs: [], ocorr: [] }, gAssin: {}, gVersao: 0, e: { loaded: false, config: null, cad: { operadores: [], frota: [] }, lanc: [], par: [], insp: [], aval: {}, meses: new Set() }, eVersao: 0 };
for (const k of Object.keys(novoSet())) Object.defineProperty(cache, k, { get: () => S[cur][k], set: v => { S[cur][k] = v; }, enumerable: true });
export const temSet = (u, k) => marcasDe(u).includes(SETS[k].mod) || conjsInd(u).includes(k);
export const temEquip = u => marcasDe(u).includes('equipamentos') || eqInd(u);
export const temGestao = u => marcasDe(u).includes('gestao');
const LS = 'coqueria-demo-v2';
// Demonstração: dados de exemplo com nomes e matrículas fictícios (pasta demo/). Os dados reais não ficam no site.
const seed_ = async nome => { const r = await fetch('demo/' + nome.replace(/^seed/, 'exemplo')); if (!r.ok) throw new Error('Dados de exemplo não encontrados: ' + nome); return r.json(); };
export const seed = seed_;
let cb = {}, me = null;

let versao = 0;
// Gravar tudo no aparelho a cada toque deixava o toque lento: junta as gravações (e grava antes de fechar a página).
let persistT = 0;
const persistLogo = () => { clearTimeout(persistT); persistT = setTimeout(persist, 500); };
addEventListener('pagehide', () => { if (persistT) { clearTimeout(persistT); persist(); } });
const changed = () => { versao++; persistLogo(); cb.onData && cb.onData(); };
function persist() {
  const sets = Object.fromEntries(SET_KEYS.map(k => [k, { config: S[k].config, plano: S[k].plano, colabs: S[k].colabs, sitByMonth: S[k].sitByMonth, sitExtra: S[k].sitExtra, aprov: S[k].aprov, vfotos: S[k].vfotos, semanas: Object.fromEntries(Object.entries(S[k].semanas).map(([i, v]) => [i, { ...v, d: undefined, ev: undefined, ft: undefined, _dias: undefined }])) }]));
  try { localStorage.setItem(LS, JSON.stringify({ v: 2, sets, fotosCfg: cache.fotosCfg, log: cache.log.slice(0, 40), usuarios: cache.usuarios, me: me && me.uid, g: { config: cache.g.config, colabs: cache.g.colabs, ocorr: cache.g.ocorr }, gAssin: Object.fromEntries(Object.entries(cache.gAssin).filter(([, a]) => a.metodo !== 'papel')), e: { config: cache.e.config, cad: cache.e.cad, lanc: cache.e.lanc, par: cache.e.par, insp: cache.e.insp, aval: cache.e.aval } })); } catch (e) { /* sem armazenamento */ }
}
const toLocal = (id, x) => ({ ...x, id, m: x.m || {}, ev: x.ev || {}, ft: x.ft || {}, fp: x.fp || {}, d: x.ids.map(p => x.s[p] || '_______') });
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function rnd(seed) { let t = seed + 0x6D2B79F5; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }

async function freshSet(k) {
  const seed = await seed_(SETS[k].seed);
  const x = seedParaBanco(seed, SETS[k].areas);
  const st = S[k] = novoSet();
  Object.assign(st, { config: x.config, configLoaded: true, plano: x.plano, colabs: x.colabs, sitByMonth: x.sit, semanas: {} });
  // demonstração: quem é de turno 4x4 recebe uma letra (A a D), para a folga automática da escala aparecer
  { let i = 0; for (const a of Object.keys(x.colabs)) x.colabs[a].forEach(c => { if (/4\s*X\s*4/i.test(c.regime || '') && !c.turma) c.turma = 'ABCD'[i++ % 4]; }); }
  const hoje = today(), cur0 = monthOfWeek(weekOf(hoje));
  const fer = feriadosMock(); let exFer = false;
  for (const m of [addMonth(cur0, -1), cur0, addMonth(cur0, 1), addMonth(cur0, 2)]) {
    for (const ini of weeksOfMonth(m)) for (const a of SETS[k].areas) {
      const w = novaSemana(a, ini, x.plano[a]);
      // feriado sem operação: sai da programação antes dos apontamentos de exemplo (feriados.js)
      aplicarNaSemana(w, fer);
      // exemplo: a primeira atividade marcada num feriado da última semana foi feita mesmo assim (continua realizada)
      if (a === SETS[k].areas[0] && !exFer) for (const key of Object.keys(w.fe || {})) { const [pid, d] = key.split('|'); if (add(ini, +d) < hoje && add(ini, +d) >= add(hoje, -7)) { const arr = [...w.s[pid]]; arr[+d] = 'R'; w.s[pid] = arr.join(''); delete w.fe[key]; exFer = true; break; } }
      for (const pid of w.ids) {
        const arr = [...w.s[pid]];
        for (let d = 0; d < 7; d++) {
          if (add(ini, d) >= hoje) continue;
          const r = rnd(hash(a + ini + pid + d));
          if (arr[d] === 'P') { if (r < .86) arr[d] = 'R'; else if (r < .93) { arr[d] = 'N'; w.m[pid + '|' + d] = MOTIVOS[Math.floor(r * 1000) % 6]; } }
          else if (d < 5 && r < .012 && !(w.fe && w.fe[pid + '|' + d])) arr[d] = 'E';
        }
        w.s[pid] = arr.join('');
      }
      // demonstração: alguns lançamentos de queda zero nos dias que já passaram (para o painel dos Indicadores)
      for (let d = 0; d < 7; d++) {
        if (add(ini, d) >= hoje) continue;
        const r = rnd(hash('qz' + a + ini + d)); if (r > .3) continue;
        const pick = (l, x) => l[Math.floor(rnd(hash(x + a + ini + d)) * l.length) % l.length];
        const c = calcQZ([{ e: pick(QZ_EQUIP, 'e').id, p: r < .15 ? 'coque' : 'carvao', q: 1 + Math.floor(r * 20) }]);
        w.qz = w.qz || {}; w.qz[`Z|${d}|demo${d}`] = { i: c.itens, t: c.t, l: pick(QZ_LOCAIS.slice(0, 12), 'l'), m: pick(QZ_MOTIVOS.slice(0, 8), 'm') };
      }
      st.semanas[a + '|' + ini] = toLocal(a + '|' + ini, w);
    }
    st.config.meses.push(m);
  }
}
async function fresh() {
  cache.log = [];
  for (const k of SET_KEYS) await freshSet(k);
  const sg = await seed_('seed-gestao.json');
  cache.g = { loaded: true, config: { codigo: sg.codigo, revisao: sg.revisao, declaracao: sg.declaracao, tipos: sg.tipos }, colabs: sg.colabs, ocorr: sg.ocorrencias.map((o, i) => ({ id: 'oc' + i, ...o, assinaturaId: null, metodo: null })) };
  // líder imediato de cada ficha: o da lista do RH de exemplo (como depois de Importar › Planilha EFETIVO)
  try { const ef = await seed_('seed-efetivo.json'); const lid = new Map(ef.linhas.filter(l => l[7]).map(l => [String(l[0]), String(l[7]).toUpperCase()])); cache.g.colabs = cache.g.colabs.map(c => (!c.lider && lid.has(String(c.mat)) ? { ...c, lider: lid.get(String(c.mat)) } : c)); } catch (e) { /* sem a lista de exemplo */ }
  cache.gAssin = {};
  await carregarE(null);
  const lideres = SET_KEYS.flatMap(k => Object.values(S[k].colabs).flat().filter(c => c.funcao === 'LÍDER' || c.funcao === 'SUPERVISOR').map(c => ({ ...c, set: k })));
  const slug = n => n.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(' ').filter(Boolean);
  const usados = new Set();
  const loginDe = n => { const p = slug(n); let l = p[0] + '.' + p[p.length - 1], i = 2; while (usados.has(l)) l = p[0] + '.' + p[p.length - 1] + i++; usados.add(l); return l; };
  cache.usuarios = [{ uid: 'admin', nome: 'Administrador (demonstração)', login: 'admin', senha: '123456', papel: 'admin', area: null, modulos: ['operacao', 'bateria', 'sinter', 'equipamentos', 'gestao'], ...ac({ operacao: 'gestor', gestao: 'gestor', seguranca: 'gestor', rh: 'administrativo', administracao: 'admin' }, ['patio', 'bateria', 'equipamentos']) },
    { uid: 'eq', nome: 'Supervisor de Equipamentos', login: 'operacao', senha: '123456', papel: 'supervisor', area: null, modulos: ['equipamentos'], ...ac({ operacao: 'supervisor', indicadores: 've' }, ['equipamentos']) },
    { uid: 'rh', nome: 'Analista de Gestão', login: 'gestao', senha: '123456', papel: 'supervisor', area: null, modulos: ['gestao'], ...ac({ gestao: 'supervisor' }, []) },
    ...lideres.map(c => liderGestao({ uid: c.id, nome: c.nome, login: loginDe(c.nome), senha: '123456', papel: c.funcao === 'LÍDER' ? 'lider' : 'supervisor', area: c.area, modulos: c.funcao === 'SUPERVISOR' ? [SETS[c.set].mod, 'gestao'] : [SETS[c.set].mod] })),
    { uid: 'gest', nome: 'Gestor (demonstração)', login: 'gestor', senha: '123456', papel: 'gestor', area: null, modulos: ['operacao', 'bateria', 'equipamentos', 'gestao', 'frequencia'], ...ac({ operacao: 'gestor', gestao: 'gestor', rh: 'administrativo', indicadores: 'gestor', administracao: 'modulo' }, ['patio', 'bateria', 'equipamentos']) },
    // Indicadores sem Operação nem RH: só vê os números do Pátio e dos Equipamentos.
    { uid: 'ind', nome: 'Consulta dos Indicadores', login: 'indicadores', senha: '123456', papel: 'leitor', area: null, modulos: ['seguranca'], ...ac({ indicadores: 've' }, ['patio', 'equipamentos']) },
    { uid: 'coord', nome: 'Coordenador (demonstração)', login: 'coordenador', senha: '123456', papel: 'coordenador', area: null, modulos: ['operacao', 'bateria'], ...ac({ operacao: 'coordenador', gestao: 'coordenador', indicadores: 've' }, ['patio', 'bateria']) },
    { uid: 'tec', nome: 'Técnico de Processo (demonstração)', login: 'tecnico', senha: '123456', papel: 'leitor', area: null, modulos: ['operacao', 'bateria'], ...ac({ operacao: 'tecnico', gestao: 'leitor' }, ['patio', 'bateria']) },
    { uid: 'sup2', nome: 'Supervisor de duas áreas', login: 'supervisor2', senha: '123456', papel: 'supervisor', area: 'RECEBIMENTO', area2: 'PREPARAÇÃO', modulos: ['operacao', 'bateria'], ...ac({ operacao: 'supervisor', gestao: 'supervisor', indicadores: 've' }, ['patio', 'bateria']) },
    { uid: 'sup4', nome: 'Supervisor de várias áreas', login: 'supervisor4', senha: '123456', papel: 'supervisor', area: 'RECEBIMENTO', area2: 'PREPARAÇÃO', areas: ['RECEBIMENTO', 'PREPARAÇÃO', 'BATERIA 1', 'BATERIA 2'], modulos: ['operacao', 'bateria', 'gestao'], ...ac({ operacao: 'supervisor', gestao: 'supervisor', indicadores: 've' }, ['patio', 'bateria']) },
    // Usuários do cliente (recebem as OMs enviadas pelo Técnico de Processo).
    { uid: 'cliPatio', nome: 'Usuário Pátio', login: 'cliente.patio', senha: '123456', papel: 'leitor', area: null, modulos: ['operacao'], ...ac({ operacao: 'leitor' }, ['patio']) },
    { uid: 'cliSin', nome: 'Usuário Sinter', login: 'cliente.sinter', senha: '123456', papel: 'leitor', area: null, modulos: ['sinter'], ...ac({ operacao: 'leitor' }, ['sinter']) },
    { uid: 'cliBat', nome: 'Usuário Bateria', login: 'cliente.bateria', senha: '123456', papel: 'leitor', area: null, modulos: ['bateria'], ...ac({ operacao: 'leitor' }, ['bateria']) },
    { uid: 'leitor', nome: 'Visitante', login: 'visitante', senha: '123456', papel: 'leitor', area: null, modulos: ['operacao', 'frequencia'], ...ac({ operacao: 'leitor', gestao: 'leitor', rh: 'leitor' }, ['patio']) },
    { uid: 'adm1', nome: 'Analista de Frequência', login: 'frequencia', senha: '123456', papel: 'supervisor', area: null, modulos: ['frequencia'], ...ac({ rh: 'administrativo', indicadores: 've' }, ['patio', 'bateria']) },
    { uid: 'admv', nome: 'Assistente Administrativo', login: 'administrativo', senha: '123456', papel: 'administrativo', area: null, modulos: ['operacao', 'gestao', 'frequencia'], ...ac({ operacao: 'leitor', gestao: 'administrativo', rh: 'administrativo' }, ['patio']) },
    ...usuariosSeguranca(), ...usuariosMistos(),
    { uid: 'novo', nome: 'Novo usuário', login: 'novo', senha: '123456', papel: 'leitor', area: null, modulos: ['operacao'], trocarSenha: true, ...ac({ operacao: 'leitor', gestao: 'leitor' }, ['patio']) },
    { uid: 'exec', nome: 'Executante (demonstração)', login: 'executante', senha: '123456', papel: 'leitor', area: 'RECEBIMENTO', modulos: ['operacao'], ...ac({ operacao: 'executante' }, ['patio']) },
    { uid: 'preuso', nome: 'Pré-uso Pátio (celular de campo)', login: 'preuso', senha: '123456', papel: 'leitor', area: null, modulos: ['equipamentos'], ...ac({ operacao: 'preuso' }, ['equipamentos']) },
    { uid: 'bloq', nome: 'Usuário bloqueado', login: 'bloqueado', senha: '123456', papel: 'bloqueado', area: null, ...ac({}, []) }];
}
// Acesso por módulo de cada usuário de demonstração (campos acesso e escopos).
const ac = (acesso, escopos) => ({ acesso, escopos });
// Segurança: um técnico que registra, um supervisor de área que trata as anomalias e uma consulta (somente leitura).
// Os campos antigos (papel, modulos, área) saem do acesso, como a tela de usuários grava.
function usuariosSeguranca() {
  const reg = { acesso: { seguranca: 'registra' }, escopos: [] };
  const tra = { acesso: { operacao: 'supervisor', gestao: 'supervisor', seguranca: 'trata' }, escopos: ['patio'] };
  const lei = { acesso: { seguranca: 'leitor' }, escopos: [] };
  const leg = (x, extras) => { const v = legadoDoAcesso(x.acesso, x.escopos, extras); return { papel: v.papel, modulos: v.modulos, acessos: v.acessos, area: v.area, area2: v.area2, areas: v.areas }; };
  return [{ uid: 'segr', nome: 'Técnico de Segurança', login: 'seguranca', senha: '123456', ...reg, ...leg(reg, {}) },
    { uid: 'segt', nome: 'Supervisor da Preparação (Segurança)', login: 'seguranca.trata', senha: '123456', ...tra, ...leg(tra, { fichas: true, area: 'PREPARAÇÃO' }) },
    { uid: 'segl', nome: 'Consulta da Segurança', login: 'seguranca.leitor', senha: '123456', ...lei, ...leg(lei, {}) }];
}

// Líderes: como os reais, Operação · Líder e Gestão · Líder (Programação, Folha do líder), sem as Fichas.
// Supervisores: Operação e Gestão · Supervisor, com as Fichas.
function liderGestao(u) {
  const k = setDaArea(u.area) || 'patio';
  const p = u.papel === 'lider' ? 'lider' : 'supervisor';
  return { ...u, acesso: { operacao: p, gestao: p, indicadores: 've' }, escopos: [k] };
}
// Perfis diferentes por módulo: aponta na Operação como líder e só consulta a Gestão; e uma Administração
// "Dos módulos" de quem é Gestor só na Gestão do Pátio.
function usuariosMistos() {
  const leg = (x, extras) => { const v = legadoDoAcesso(x.acesso, x.escopos, extras); return { papel: v.papel, modulos: v.modulos, acessos: v.acessos, area: v.area, area2: v.area2, areas: v.areas }; };
  const mis = { acesso: { operacao: 'lider', gestao: 'leitor' }, escopos: ['patio'] };
  const mod = { acesso: { gestao: 'gestor', rh: 'leitor', administracao: 'modulo' }, escopos: ['patio'] };
  return [{ uid: 'misto', nome: 'Líder (Gestão só leitura)', login: 'misto', senha: '123456', ...mis, ...leg(mis, { fichas: false, area: 'RECEBIMENTO' }) },
    { uid: 'gmod', nome: 'Gestor da Gestão do Pátio', login: 'gestor.patio', senha: '123456', ...mod, ...leg(mod, { fichas: true }) }];
}

export async function start(callbacks) {
  cb = callbacks;
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(LS) || 'null'); } catch (e) { /* ignora */ }
  if (saved && saved.v === 2 && saved.sets) {
    for (const k of SET_KEYS) { const x = saved.sets[k]; const st = S[k] = novoSet(); if (!x || !x.config) { await freshSet(k); continue; } Object.assign(st, { config: x.config, configLoaded: true, plano: x.plano, colabs: x.colabs, sitByMonth: x.sitByMonth, sitExtra: x.sitExtra || {}, aprov: x.aprov || {}, vfotos: x.vfotos || {}, semanas: Object.fromEntries(Object.entries(x.semanas).map(([i, v]) => [i, toLocal(i, v)])) }); }
    Object.assign(cache, { log: (saved.log || []).map(l => ({ ...l, at: new Date(l.at) })), usuarios: saved.usuarios });
    await carregarE(saved.e);
    if (saved.g && saved.g.config) { cache.g = { loaded: true, ...saved.g }; cache.gAssin = saved.gAssin || {}; } else { const sg = await seed_('seed-gestao.json'); cache.g = { loaded: true, config: { codigo: sg.codigo, revisao: sg.revisao, declaracao: sg.declaracao, tipos: sg.tipos }, colabs: sg.colabs, ocorr: sg.ocorrencias.map((o, i) => ({ id: 'oc' + i, ...o })) }; }
  } else { saved = null; await fresh(); }
  for (const k of SET_KEYS) S[k].config.meses.forEach(m => S[k].monthsLoaded.add(m));
  aplicarFeriadosMock();
  cache.fotosCfg = (saved && saved.fotosCfg) || cfgFotosDemo(); cache.fotosCfgLoaded = true;
  fotosDemo();
  await seniorExemplo();
  me = saved && 'me' in saved ? (cache.usuarios.find(u => u.uid === saved.me) || null) : cache.usuarios[0];
  if (me && !cache.usuarios.some(u => u.uid === 'admv')) cache.usuarios.push({ uid: 'admv', nome: 'Assistente Administrativo', login: 'administrativo', senha: '123456', papel: 'administrativo', area: null, modulos: ['operacao', 'gestao', 'frequencia'] });
  if (me && !cache.usuarios.some(u => u.uid === 'adm1')) cache.usuarios.push({ uid: 'adm1', nome: 'Analista de Frequência', login: 'frequencia', senha: '123456', papel: 'supervisor', area: null, modulos: ['frequencia'] });
  if (me) for (const u of [...usuariosSeguranca(), ...usuariosMistos()]) if (!cache.usuarios.some(x => x.uid === u.uid || x.login === u.login)) cache.usuarios.push(u);
  if (me) cache.usuarios = cache.usuarios.map(u => (u.papel === 'lider' && u.acesso && !u.acesso.gestao && !u.acesso.seguranca && u.uid !== 'misto' ? liderGestao(u) : u));
  if (me) me = cache.usuarios.find(u => u.uid === me.uid) || me;
  await iniciarAdm();
  iniciarSeg();
  emitAuth(); changed();
}
// Módulo Administração: na demonstração tudo já está em memória.
export function iniciarAdministracao() { /* nada a carregar */ }
export function ligarModulo() { /* na demonstração tudo já está no aparelho */ }
// Erros nos aparelhos: na demonstração ficam só na memória (um de exemplo para ver a tela).
cache.erros = [{ id: 'ex1', quando: new Date(Date.now() - 36e5), uid: 'gest', msg: 'TypeError: Cannot read properties of undefined (exemplo da demonstração)', onde: 'telas/apontar.js:120', tela: 'apontar', versao: 'demonstração', aparelho: 'Android 14 · Chrome/130 · 390x844', vezes: 2 }];
export function registrarErro(e) { if (!me) return false; cache.erros.unshift({ id: 'e' + Date.now(), quando: new Date(), uid: me.uid, ...e }); changed(); return true; }
export async function apagarErros(ids) { const t = new Set(ids); cache.erros = cache.erros.filter(e => !t.has(e.id)); changed(); }
function emitAuth() {
  if (!me) return cb.onAuth({ status: 'signedOut' });
  if (!ATIVOS.has(me.papel)) return cb.onAuth({ status: 'blocked', user: me });
  if (!(ehAdminU(me) || marcasDe(me).length || temIndU(me) || (me.acesso && (me.acesso.seguranca || me.acesso.administracao)))) return cb.onAuth({ status: 'semAcesso', user: me });
  if (me.trocarSenha) return cb.onAuth({ status: 'mustChange', user: me });
  cb.onAuth({ status: 'ready', user: me });
}
export async function mockSwitch(uid) { me = cache.usuarios.find(u => u.uid === uid) || me; persist(); await iniciarAdm(); emitAuth(); changed(); }
export async function mockReset() { try { localStorage.removeItem(LS); localStorage.removeItem(LSEF); localStorage.removeItem(LSA); localStorage.removeItem(LSS); localStorage.removeItem(LSE); } catch (e) { /* ignora */ } admPronto = false; EV.length = 0; SEG = null; SES = null; iniciarSeg(); await fresh(); for (const k of SET_KEYS) S[k].config.meses.forEach(m => S[k].monthsLoaded.add(m)); cache.fotosCfg = cfgFotosDemo(); fotosDemo(); me = cache.usuarios[0]; await iniciarAdm(); emitAuth(); changed(); }
export const pendingWrites = () => 0;
export const filaEnvio = () => ({ fila: [], falhas: [] });
export function watchMonths() { /* tudo já está em memória */ }
export function watchMonthsDe() { /* tudo já está em memória */ }
// Indicadores do contrato (config/indicadores): na demonstração, ICCC e ICCP já digitados nos últimos meses.
{ const m = today().slice(0, 7); const ant = addMonth(m, -1), ant2 = addMonth(m, -2);
  cache.ind = { cfg: { valores: { [ant2]: { iccc: 93.8, iccp: 96.1 }, [ant]: { iccc: 96.4, iccp: 94.7 }, [m]: { iccc: 97.2, iccp: 95.5 } } }, loaded: true }; }
// Gestão › Medição (medicao/{AAAA-MM}): na demonstração, em memória; o mês anterior já vem com parte lançada.
cache.med = {};
export function medCfgWatch() { if (!cache.medCfg) cache.medCfg = {}; }
export function medCfgGravar(k, val) { cache.medCfg = { ...(cache.medCfg || {}), [k]: val }; changed(); return Promise.resolve(); }
export function medWatch(ym) { if (!cache.med[ym]) cache.med[ym] = { d: {}, loaded: true }; }
export function medGravar(ym, campo, id, val) {
  const m = (cache.med[ym] ||= { d: {}, loaded: true }); const o = { ...(m.d[campo] || {}) };
  if (val == null) delete o[id]; else o[id] = val;
  cache.med[ym] = { d: { ...m.d, [campo]: o }, loaded: true }; changed(); return Promise.resolve();
}
// Medição › Fechamento (medFech/{AAAA-MM}): na demonstração, em memória (começa aberto).
cache.medFech = {};
export function medFechWatch(ym) { if (!cache.medFech[ym]) cache.medFech[ym] = { d: {}, loaded: true }; }
// Na demonstração, os meses anteriores vêm fechados com uma foto inventada (para a evolução do Painel).
export function medFechLer(yms) {
  yms.forEach((ym, i) => { if (cache.medFech[ym]) return; const f = (a, b) => ({ prev: a, real: Math.round(a * b * 10) / 10, eqPrev: 600, eqReal: Math.round(600 * (b - 0.02) * 10) / 10, heD: 0, heN: 0 });
    cache.medFech[ym] = { d: { st: 'fechado', ver: 1, snap: { patio: f(2200, [0.96, 0.93, 0.97, 0.95, 0.94, 0.98][i % 6]), bateria: f(1250, [0.94, 0.96, 0.92, 0.97, 0.95, 0.93][i % 6]) } }, loaded: true }; });
}
export function medFechGravar(ym, campos) { const m = (cache.medFech[ym] ||= { d: {}, loaded: true }); cache.medFech[ym] = { d: { ...m.d, ...campos }, loaded: true }; changed(); return Promise.resolve(); }
export function medFechItem(ym, campo, id, val) {
  const m = (cache.medFech[ym] ||= { d: {}, loaded: true }); const o = { ...(m.d[campo] || {}) };
  if (val == null) delete o[id]; else o[id] = val;
  cache.medFech[ym] = { d: { ...m.d, [campo]: o }, loaded: true }; changed(); return Promise.resolve();
}
// Medição › Prévia por período (medPrevia): na demonstração, em memória (começa vazio).
let mpvN = 0;
export function medPreviaWatch() { if (!cache.medPrevia) cache.medPrevia = { l: [], loaded: true }; }
export function medPreviaAdd(rec) { medPreviaWatch(); const id = 'pv' + (++mpvN); cache.medPrevia = { l: [{ id, ...rec }, ...cache.medPrevia.l], loaded: true }; changed(); return Promise.resolve(id); }
export function medPreviaSubst(id) { medPreviaWatch(); cache.medPrevia = { l: cache.medPrevia.l.map(p => (p.id === id ? { ...p, st: 'substituida' } : p)), loaded: true }; changed(); return Promise.resolve(); }
// Gestão › Reconhecimento (reconh/{id}): na demonstração, em memória (começa vazio).
cache.rec = {};
export function recWatch(comp, k) { const ch = comp + '|' + k; if (!cache.rec[ch]) cache.rec[ch] = { d: {}, loaded: true }; }
let recN = 0;
export const recNovoId = () => 'rc' + Date.now().toString(36) + (recN++);
export function recSalvar(id, dados) {
  const ch = dados.comp + '|' + dados.conj; const c = (cache.rec[ch] ||= { d: {}, loaded: true });
  c.d = { ...c.d, [id]: { ...(c.d[id] || {}), id, ...dados, atualizadoEm: new Date().toISOString(), atualizadoPor: me ? me.uid : '' } }; changed(); return Promise.resolve();
}
export function recApagar(id, comp, k) { const c = cache.rec[comp + '|' + k]; if (c) { c.d = { ...c.d }; delete c.d[id]; } changed(); return Promise.resolve(); }
// Folhas fechadas (reconhf): em memória, começa sem nenhuma.
cache.recF = {};
cache.recCfg = { loaded: true, d: null };
export function recCfgWatch() { cache.recCfg ||= { loaded: true, d: null }; }
export function recCfgSalvar(dados) { cache.recCfg = { loaded: true, d: { ...((cache.recCfg || {}).d || {}), ...dados } }; changed(); return Promise.resolve(); }
export function recFechWatch(k) { if (!cache.recF[k]) cache.recF[k] = { d: {}, loaded: true }; }
export function recFechar(k, comp, dados) { const id = k + '_' + comp; const c = (cache.recF[k] ||= { d: {}, loaded: true }); c.d = { ...c.d, [id]: { id, ...dados, comp, conj: k } }; changed(); return Promise.resolve(); }
export function recReabrir(k, comp) { const c = cache.recF[k]; if (c) { c.d = { ...c.d }; delete c.d[k + '_' + comp]; } changed(); return Promise.resolve(); }
// Gestão › Escala do mês (escmes/{conjunto}_{AAAA-MM}): na demonstração, em memória.
cache.escmes = {};
export function escMesWatch(k, mes) { const id = k + '_' + mes; if (!cache.escmes[id]) cache.escmes[id] = { d: null, loaded: true }; }
export function escMesSalvar(k, mes, dados) {
  cache.escmes[k + '_' + mes] = { d: { ...dados, set: k, mes, atualizadoNome: me ? me.nome : '', atualizadoEm: new Date().toISOString(), atualizadoPor: me ? me.uid : '' }, loaded: true };
  changed(); return Promise.resolve();
}
// Escalas aprovadas (RH › Colaboradores › ajustes da escala): as do mock em memória.
export function escMesAprovadasWatch() { cache.escmesAprov = { loaded: true, l: Object.entries(cache.escmes).map(([id, x]) => x.d && { id, ...x.d }).filter(x => x && (x.st === 'aprovado' || x.st === 'confirmado')) }; }
// Gestão › Minha agenda (agenda/{id}): na demonstração, em memória, com alguns itens do usuário que está entrando.
{ const h = today(); const d = n => add(h, n); const em = n => d(n) + 'T10:00:00.000Z';
  const it = (id, x) => ({ id, uid: '*', donoNome: 'Demonstração', texto: '', data: '', hora: '', rep: '', prio: 'normal', etq: '', passos: [], compL: [], feito: false, fixa: false, apagadoEm: '', criadoEm: em(-3), atualizadoEm: em(-3), ...x });
  cache.agenda = { loaded: true, d: Object.fromEntries([
    it('ag1', { tipo: 'compromisso', titulo: 'Reunião com o cliente sobre a medição', data: h, hora: '14:00', texto: 'Levar o comparativo de faltas e horas extras.', prio: 'alta', etq: 'Cliente' }),
    it('ag2', { tipo: 'tarefa', titulo: 'Conferir as justificativas da semana', data: d(-1), etq: 'Pátio' }),
    it('ag3', { tipo: 'tarefa', titulo: 'Enviar o relatório fotográfico', data: d(2), etq: 'Cliente', passos: [{ t: 'Separar as fotos', ok: true }, { t: 'Montar o PowerPoint', ok: false }, { t: 'Enviar por e-mail', ok: false }] }),
    it('ag4', { tipo: 'compromisso', titulo: 'DDS com a liderança do Pátio', data: d(-7), hora: '07:30', rep: 'semana', etq: 'Pátio' }),
    it('ag5', { tipo: 'tarefa', titulo: 'Revisar o plano de férias do próximo mês', prio: 'baixa' }),
    it('ag6', { tipo: 'tarefa', titulo: 'Pedir EPI novo para a equipe da Bateria', data: d(-4), feito: true, etq: 'Bateria' }),
    it('ag7', { tipo: 'nota', titulo: 'Ideias para a reunião de resultados', texto: 'Mostrar a evolução da queda zero.\nPerguntar sobre a parada da correia 3.', fixa: true }),
    it('ag8', { tipo: 'nota', titulo: 'Telefones úteis', texto: 'Portaria, manutenção e almoxarifado: ver na lista da sala.' }),
    it('ag9', { tipo: 'tarefa', titulo: 'Fechar a medição do mês', data: d(5), rep: 'mes', prio: 'alta' }),
    it('ag10', { tipo: 'tarefa', titulo: 'Rascunho que foi apagado', apagadoEm: em(-2) })
  ].map(o => [o.id, o])) };
  cache.agendaComp = { loaded: true, d: { agc1: it('agc1', { uid: 'outro', donoNome: 'Coordenação (exemplo)', tipo: 'nota', titulo: 'Pauta da reunião de sexta', texto: 'Resultados da semana, férias e OMs abertas.', compL: ['demo'] }) } }; }
// Na demonstração, os itens de exemplo valem para quem estiver entrando (uid '*').
// Passagem de turno (demonstração): fica só na memória.
cache.passagem = {};
export function passagemWatch(conj, data, area) { const id = `${conj}_${data}_${area}`; if (!cache.passagem[id]) cache.passagem[id] = { r: [], loaded: true }; }
export function passagemAdd(conj, data, area, rec) { const id = `${conj}_${data}_${area}`; const r = [...((cache.passagem[id] || {}).r || []), rec].slice(-30); cache.passagem[id] = { r, loaded: true }; changed(); return Promise.resolve(); }
export function agendaWatch() { /* tudo já está em memória */ }
let agN = 0;
export const agendaNovoId = () => 'ag' + Date.now().toString(36) + (agN++);
export function agendaSalvar(id, dados, novo = false) {
  const agora = new Date().toISOString();
  const x = novo ? { ...dados, uid: me.uid, donoNome: me.nome, criadoEm: agora } : dados;
  cache.agenda.d[id] = { ...(cache.agenda.d[id] || {}), id, ...x, atualizadoEm: agora }; changed(); return Promise.resolve();
}
export function agendaApagar(id) { delete cache.agenda.d[id]; changed(); return Promise.resolve(); }
// Atestados (demonstração): em memória, com alguns exemplos criados na primeira abertura (pessoas de exemplo do Pátio).
cache.atest = { d: {}, loaded: false }; cache.atCfg = { loaded: true, d: null };
const atFotosMock = new Map(); let atN = 0;
export function atWatch() {
  if (cache.atest.loaded) return;
  const pes = Object.values(S.patio.colabs || {}).flat().slice(0, 6); const h = today(); const d = n => add(h, n);
  const ex = (i, x) => { const c = pes[i]; if (!c) return null; return { id: 'at' + i, conj: 'patio', area: c.area, cid: c.id, mat: c.mat || '', nome: c.nome, porNome: 'Líder (exemplo)', por: me ? me.uid : '*', em: Date.now() - 864e5, minis: [], nf: 0, obs: '', horas: null, ...x }; };
  const l = [
    ex(0, { tipo: 'Atestado médico', ini: d(-1), dias: 2, fim: d(0), emis: d(-1), diaLanc: d(-1), st: 'conferir' }),
    ex(1, { tipo: 'Atestado odontológico', ini: d(-6), dias: 1, fim: d(-6), emis: d(-6), diaLanc: d(-2), st: 'conferir' }),
    ex(2, { tipo: 'Declaração de comparecimento', ini: d(-3), dias: 1, fim: d(-3), emis: d(-3), diaLanc: d(-3), horas: 3, st: 'conferido', orig: true, confNome: 'RH (exemplo)', confEm: Date.now() - 2 * 864e5 }),
    ex(3, { tipo: 'Atestado médico', ini: d(-20), dias: 10, fim: d(-11), emis: d(-20), diaLanc: d(-20), st: 'conferido', orig: false, confNome: 'RH (exemplo)', confEm: Date.now() - 10 * 864e5 }),
    ex(3, { id: 'at3b', tipo: 'Atestado médico', ini: d(-8), dias: 7, fim: d(-2), emis: d(-8), diaLanc: d(-7), st: 'conferir' }),
    ex(4, { tipo: 'Acompanhamento de familiar', ini: d(-4), dias: 1, fim: d(-4), emis: d(-4), diaLanc: d(-4), st: 'recusado', motRec: 'Foto ilegível: mande outra foto do atestado.' })
  ].filter(Boolean);
  for (const a of l) {
    if (a.st !== 'recusado' && a.id !== 'at1') { const f = fotoExemplo('ATESTADO', '#7a8aa0', 640, 860, 0.7); const m = fotoExemplo('ATESTADO', '#7a8aa0', 180, 240, 0.6); a.minis = [m]; a.nf = 1; atFotosMock.set('af' + a.id, { id: 'af' + a.id, aid: a.id, ordem: 0, dados: f, por: a.por }); }
  }
  // Um atestado de exemplo com PDF (02/12): o arquivo vale como a 2ª "foto" (minis = 'pdf').
  const p = l.find(a => a.id === 'at3b'); if (p) { p.minis = [...p.minis, 'pdf']; p.nf = p.minis.length; atFotosMock.set('afpdf', { id: 'afpdf', aid: p.id, ordem: 1, arq: 'exemplo', parte: 0, partes: 1, dados: 'data:application/pdf;base64,JVBERi0xLjQKMSAwIG9iajw8L1R5cGUvQ2F0YWxvZy9QYWdlcyAyIDAgUj4+ZW5kb2JqCjIgMCBvYmo8PC9UeXBlL1BhZ2VzL0tpZHNbMyAwIFJdL0NvdW50IDE+PmVuZG9iagozIDAgb2JqPDwvVHlwZS9QYWdlL1BhcmVudCAyIDAgUi9NZWRpYUJveFswIDAgMzAwIDIwMF0vQ29udGVudHMgNCAwIFIvUmVzb3VyY2VzPDwvRm9udDw8L0YxIDUgMCBSPj4+Pj4+ZW5kb2JqCjQgMCBvYmo8PC9MZW5ndGggNTI+PnN0cmVhbQpCVCAvRjEgMjAgVGYgNDAgMTAwIFRkIChBVEVTVEFETyAtIEVYRU1QTE8pIFRqIEVUCmVuZHN0cmVhbSBlbmRvYmoKNSAwIG9iajw8L1R5cGUvRm9udC9TdWJ0eXBlL1R5cGUxL0Jhc2VGb250L0hlbHZldGljYT4+ZW5kb2JqCnRyYWlsZXI8PC9Sb290IDEgMCBSPj4KJSVFT0YK', por: p.por }); }
  cache.atest = { loaded: true, rh: true, d: Object.fromEntries(l.map(a => [a.id, a])) };
}
export const atNovoId = () => 'atn' + Date.now().toString(36) + (atN++);
export function atSalvar(id, dados, novo = false, fotos = []) {
  const x = novo ? { ...dados, por: me.uid, porNome: me.nome, em: Date.now(), st: 'conferir' } : dados;
  cache.atest.d[id] = { ...(cache.atest.d[id] || {}), id, ...x };
  for (const f of fotos) { const fid = 'af' + Date.now().toString(36) + (atN++); atFotosMock.set(fid, { id: fid, aid: id, ordem: f.ordem, dados: f.dados, ...(f.arq ? { arq: f.arq, parte: f.parte, partes: f.partes } : {}), por: me.uid }); }
  changed(); return Promise.resolve();
}
export async function atFotos(aid) { return [...atFotosMock.values()].filter(f => f.aid === aid).sort((a, b) => a.ordem - b.ordem); }
export async function atApagarFoto(aid, fid, patch) { for (const x of [].concat(fid || [])) atFotosMock.delete(x); cache.atest.d[aid] = { ...(cache.atest.d[aid] || {}), ...patch }; changed(); }
export async function atApagar(id, fotoIds = []) { for (const f of fotoIds) atFotosMock.delete(f); delete cache.atest.d[id]; changed(); }
// Pré-uso (demonstração): crachás dos 3 primeiros operadores e checklists de exemplo de hoje (um reprovado).
const puFotosMock = new Map(); let puN = 0;
function puExemplos() {
  if (cache.crachas) return;
  if (!cache.e || !cache.e.loaded) { cache.preuso ||= { loaded: false, d: {} }; return; }
  const ops = (cache.e.cad.operadores || []).slice(0, 3); const fr = cache.e.cad.frota || [];
  cache.crachas = { loaded: true, d: Object.fromEntries(ops.map((o, i) => { const id = 'demoabcdefg' + (i + 2); return [id, { id, nome: o.nome, mat: '', ativo: true, porNome: 'Supervisor (exemplo)' }]; })) };
  const h = today(); const tudo = v => Object.fromEntries(Array.from({ length: 22 }, (_, k) => [k + 1, v]));
  const ids = Object.keys(cache.crachas.d); const l = [];
  if (fr[0] && ops[0]) l.push({ id: 'pu1', eq: fr[0].id, tipo: fr[0].tipo, modelo: 'FO-RED-001', op: ops[0].nome, cra: ids[0], data: h, hora: '06:12', turno: 'Turno', chave: true, horim: 1520.5, litros: 40, r: { ...tudo('C'), 22: 'X' }, nc: {}, st: 'ok', nf: 0, minis: [], fn: [], porNome: 'Pré-uso Pátio (exemplo)', em: Date.now() - 3 * 36e5, visto: null, trat: {}, parada: null });
  if (fr[1] && ops[1]) { const m = fotoExemplo('PNEU', '#8a5a2b', 180, 240, 0.6); puFotosMock.set('pf1', { id: 'pf1', pid: 'pu2', ordem: 0, n: 7, dados: fotoExemplo('PNEU', '#8a5a2b', 640, 860, 0.7) }); l.push({ id: 'pu2', eq: fr[1].id, tipo: fr[1].tipo, modelo: 'FO-RED-001', op: ops[1].nome, cra: ids[1], data: h, hora: '06:25', turno: 'Turno', chave: true, horim: 980, litros: null, r: { ...tudo('C'), 7: 'N', 20: 'N' }, nc: { 7: 'Pneu dianteiro esquerdo com corte lateral', 20: 'Porta amassada' }, st: 'reprovado', nf: 1, minis: [m], fn: [7], porNome: 'Pré-uso Pátio (exemplo)', em: Date.now() - 2.5 * 36e5, visto: null, trat: {}, parada: null }); }
  if (fr[2] && ops[2]) l.push({ id: 'pu3', eq: fr[2].id, tipo: fr[2].tipo, modelo: 'FO-RED-001', op: ops[2].nome, cra: ids[2], data: h, hora: '07:40', turno: 'ADM', chave: true, horim: null, litros: null, r: { ...tudo('C'), 17: 'N' }, nc: { 17: 'Pede lubrificação' }, st: 'ressalva', nf: 0, minis: [], fn: [], porNome: 'Pré-uso Pátio (exemplo)', em: Date.now() - 1.5 * 36e5, visto: null, trat: {}, parada: null });
  // 29/12: um tratamento em andamento e um checklist de 3 dias atrás com não conformidade aberta (prazo vencido).
  const p3 = l.find(p => p.id === 'pu3'); if (p3) p3.trat = { 17: { st: 'andamento', acao: 'Lubrificar conforme o plano', resp: 'Manutenção', prazo: h, obs: '', por: 'demo', nome: 'Supervisor (exemplo)', em: Date.now() - 36e5, hist: [{ st: 'andamento', acao: 'Lubrificar conforme o plano', resp: 'Manutenção', prazo: h, obs: '', nome: 'Supervisor (exemplo)', em: Date.now() - 36e5 }] } };
  if (fr[1] && ops[1]) { const d3 = new Date(Date.now() - 3 * 864e5); const z = n => String(n).padStart(2, '0'); l.push({ id: 'pu4', eq: fr[1].id, tipo: fr[1].tipo, modelo: 'FO-RED-001', op: ops[1].nome, cra: ids[1], data: `${d3.getFullYear()}-${z(d3.getMonth() + 1)}-${z(d3.getDate())}`, hora: '06:05', turno: 'Turno', chave: true, horim: 950, litros: null, r: { ...tudo('C'), 15: 'N' }, nc: { 15: 'Diesel na reserva' }, obs: 'Barulho ao ligar', st: 'ressalva', nf: 0, minis: [], fn: [], porNome: 'Pré-uso Pátio (exemplo)', em: Date.now() - 3 * 864e5, visto: null, trat: {}, parada: null }); }
  cache.preuso = { loaded: true, d: Object.fromEntries(l.map(p => [p.id, p])) };
}
export function puWatch() { puExemplos(); }
export async function puUltimos(campo, valor, n = 5) { puExemplos(); return Object.values((cache.preuso || {}).d || {}).filter(p => p[campo] === valor).sort((a, b) => b.em - a.em).slice(0, n); }
export const puNovoId = () => 'pun' + Date.now().toString(36) + (puN++);
export function puSalvar(id, dados, fotos = []) {
  puExemplos(); cache.preuso.d[id] = { id, ...dados, por: me.uid, porNome: me.nome, em: Date.now(), visto: null, trat: {}, parada: null };
  for (const f of fotos) { const fid = 'pf' + Date.now().toString(36) + (puN++); puFotosMock.set(fid, { id: fid, pid: id, ordem: f.ordem, n: f.n, dados: f.dados }); }
  changed(); return Promise.resolve();
}
export function puAtualizar(id, campos) {
  const n = { ...(cache.preuso.d[id] || {}) }; for (const [k, v] of Object.entries(campos)) { if (k.startsWith('trat.')) n.trat = { ...(n.trat || {}), [k.slice(5)]: v }; else n[k] = v; }
  cache.preuso.d[id] = n; changed(); return Promise.resolve();
}
export function puApagar(id) { if (cache.preuso && cache.preuso.d) delete cache.preuso.d[id]; for (const [k, f] of puFotosMock) if (f.pid === id) puFotosMock.delete(k); changed(); return Promise.resolve(); }
export function puExtApagar(id) { const i = puExtMock.findIndex(p => p.id === id); if (i >= 0) puExtMock.splice(i, 1); changed(); return Promise.resolve(); }
export async function puFotos(pid) { return [...puFotosMock.values()].filter(f => f.pid === pid).sort((a, b) => a.ordem - b.ordem); }
// Consulta sem login (demonstração): o último checklist do crachá (c_) ou do equipamento (e_); sem exemplos carregados,
// o crachá de exemplo responde com um checklist liberado de hoje.
export async function puPublico(id) {
  puExemplos(); const l = Object.values((cache.preuso || {}).d || {}).sort((a, b) => b.em - a.em);
  const p = l.find(x => (id.startsWith('c_') ? 'c_' + x.cra : 'e_' + encodeURIComponent(x.eq)) === id);
  const resumo = x => ({ eq: x.eq, tipo: x.tipo || '', op: String(x.op || '').split(/\s+/)[0], data: x.data, hora: x.hora, turno: x.turno || '', st: x.st, nnc: Object.keys(x.nc || {}).length, r: x.r || {}, nc: x.nc || {} });
  if (p) return { ...resumo(p), hist: id.startsWith('c_') ? l.filter(x => 'c_' + x.cra === id).slice(0, 5).map(resumo) : undefined };
  if (id === 'c_demoabcdefg2') return { eq: 'PC-01', tipo: 'PÁ CARREGADEIRA', op: 'Operador', data: today(), hora: '06:12', turno: 'Turno', st: 'ok', nnc: 0 };
  return null;
}
// Checklist de quem é de fora (demonstração): guarda na memória da página.
const puExtMock = [];
export function puExterno(item) { puExtMock.unshift({ id: 'px' + Date.now().toString(36) + (puN++), ...item, em: Date.now() }); changed(); return Promise.resolve(); }
export async function puExternos() { return puExtMock.slice(); }
export function puExtVisto(id, visto) { const x = puExtMock.find(p => p.id === id); if (x) x.visto = visto; changed(); return Promise.resolve(); }
export async function crachaLer(cod) { puExemplos(); return ((cache.crachas || {}).d || {})[cod] || null; }
export function crachasWatch() { puExemplos(); }
export function crachaSalvar(cod, dados) { puExemplos(); cache.crachas ||= { loaded: true, d: {} }; cache.crachas.d[cod] = { ...(cache.crachas.d[cod] || {}), id: cod, ...dados }; changed(); return Promise.resolve(); }
export const atCfgSalvar = c => { cache.atCfg = { loaded: true, d: { ...(cache.atCfg.d || {}), ...c } }; changed(); return Promise.resolve(); };
// Folha de ponto (demonstração): o ponto de cada dia inventado a partir das pessoas de exemplo (a maioria trabalhando,
// algumas faltas, atestados e atrasos); o dia de hoje vem "parcial", como o arquivo das 10h.
cache.ponto = {};
const pontoMock = {};
function pontoInventado(dt) {
  const h = today(); if (dt > h) return null;
  const w = new Date(dt + 'T12:00:00').getDay(); const p = {}; let n = 0; let k = +dt.replace(/-/g, '') % 97;
  for (const c of [...(cache.adm.rh || []), ...SET_KEYS.flatMap(s => Object.values(S[s].colabs || {}).flat())]) {
    const mt = String(+c.mat || c.mat || ''); if (!mt || p[mt]) continue; k = (k * 31 + 7) % 101;
    const adm = /ADM/i.test(c.regime || 'ADM');
    if (adm && (w === 0 || w === 6)) continue;
    const s = k < 4 ? '123:540' : k < 6 ? '14:540' : k < 12 ? '1:500;103:40' : k < 15 ? '1:540;306:120' : '1:540';
    const b = s.startsWith('1:') ? (k < 12 ? '07:40 11:00 12:00 17:00' : '06:58 11:00 12:00 17:00') : '';
    p[mt] = dt === h ? { b: k < 8 ? '' : b.slice(0, 5), pv: '07:00 11:00 12:00 17:00', s: k < 8 ? '' : '1:180' } : { b, pv: '07:00 11:00 12:00 17:00', s }; n++;
  }
  return { p, n, todos: Object.keys(p).join(','), dia: dt, parcial: dt === h, arq: 'exemplo.XLS', gerado: h, hora: '10:00', porNome: 'RH (exemplo)', em: Date.now() };
}
export function pontoWatch(dt) { if (!dt || dt in cache.ponto) return; cache.ponto[dt] = pontoMock[dt] || pontoInventado(dt); }
export async function pontoPeriodo(ini, fim) { const out = {}; for (let d = ini; d <= fim; d = add(d, 1)) { pontoWatch(d); if (cache.ponto[d]) out[d] = cache.ponto[d]; } return out; }
export const admQuem = (conj, key) => lerQuem(((((S[conj] || {}).sitExtra || {})[key.split('|')[1].slice(0, 7)] || {}).qm || {})[key]);
export const ptResposta = (conj, key) => ((((S[conj] || {}).sitExtra || {})[key.split('|')[1].slice(0, 7)] || {}).pt || {})[key] || null;
cache.pontoLider = {};
const plMock = {};
export function pontoLiderWatch(conj) {
  if (!conj || conj in cache.pontoLider) return;
  if (plMock[conj]) { cache.pontoLider[conj] = plMock[conj]; return; }
  // demonstração: os 3 dias antes de hoje, com o código do dia e a entrada (mesma conta da Folha de ponto)
  const d = {}; const todos = new Set(); const pn = matsPorNome(cache.adm.rh); const mats = new Set(Object.values(S[conj].colabs || {}).flat().map(c => matDaPessoa(c, pn)).filter(Boolean));
  for (let i = 1; i <= 3; i++) {
    const dt = add(today(), -i); const x = pontoInventado(dt); if (!x) continue;
    const m = {}; for (const [mat, v] of Object.entries(x.p)) if (mats.has(mat)) { m[mat] = codLider(v); todos.add(mat); }
    d[dt] = m;
  }
  cache.pontoLider[conj] = { d, todos: [...todos].join(','), gerado: today(), hora: '10:00' };
}
cache.pontoMed = {};
// demonstração: a Medição lê o ponto inventado dos dias do mês (mesma conta da importação)
export function pontoMedWatch(ym) {
  if (!ym || cache.pontoMed[ym]) return;
  const dias = {}; const hj = today();
  for (let dt = ym + '-01'; dt.slice(0, 7) === ym && dt < hj; dt = add(dt, 1)) { const x = pontoMock[dt] || pontoInventado(dt); if (x) dias[dt] = x; }
  if (!Object.values(dias).some(x => x.n)) return; // fichas ainda carregando: tenta no próximo desenho
  cache.pontoMed[ym] = { d: pontoParaMedicao(dias)[ym] || {} };
}
export async function pontoGravar(dias, info, lider = {}, med = {}) {
  for (const [ym, d] of Object.entries(med)) cache.pontoMed[ym] = { d: { ...((cache.pontoMed[ym] || {}).d || {}), ...d } };
  for (const [k, x] of Object.entries(lider)) plMock[k] = cache.pontoLider[k] = { ...x, gerado: info.gerado, hora: info.hora }; for (const [dt, x] of Object.entries(dias)) { pontoMock[dt] = cache.ponto[dt] = { ...x, dia: dt, parcial: !!x.parcial, arq: info.arq, gerado: info.gerado, hora: info.hora, porNome: me ? me.nome : '', em: Date.now() }; } changed(); return Object.keys(dias).length; }
export async function uidDoLogin(login) { const u = cache.usuarios.find(x => x.login === normLogin(login)); return u ? u.uid : ''; }
// Administração › Processos e rotina: na demonstração, em memória, com a rotina valendo há 10 dias e algumas marcas.
{ const h = today(); const d = n => add(h, n);
  cache.proc = { loaded: true, rotLoaded: true, cfg: { desde: d(-10), itens: { P07: { dikma: 'Coordenação', arcelor: '' } } }, docs: {} };
  for (let i = 1; i <= 10; i++) { const x = d(-i); const w = new Date(x + 'T12:00:00Z').getUTCDay(); if (w === 0 || w === 6) continue;
    cache.proc.docs['P07_' + x] = { pid: 'P07', data: x, status: 'feita', passos: [true, true, true], obs: '', feitaEm: x + 'T15:00:00.000Z' };
    if (i % 2) cache.proc.docs['P04_' + x] = { pid: 'P04', data: x, status: 'feita', passos: [true, true], obs: '', feitaEm: x + 'T16:00:00.000Z' }; } }
export function procWatch() { /* tudo já está em memória */ }
export function procSalvarCfg(patch) {
  const c = cache.proc.cfg || {}; const itens = { ...(c.itens || {}) };
  for (const [id, v] of Object.entries(patch.itens || {})) { if (v == null) delete itens[id]; else itens[id] = v; }
  const x = { ...patch }; delete x.itens;
  cache.proc = { ...cache.proc, cfg: { ...c, ...x, itens } }; changed(); return Promise.resolve();
}
export function rotinaMarcar(id, dados) { cache.proc.docs = { ...cache.proc.docs, [id]: { ...(cache.proc.docs[id] || {}), ...dados } }; changed(); return Promise.resolve(); }
// Operação › OMs: na demonstração, em memória, uma OM em cada etapa do caminho.
{ const h = today(); const d = n => add(h, n); const hr = (n, hh) => d(n) + 'T' + hh;
  const p = (s, em, txt) => ({ s, em, por: 'demo', nome: 'Demonstração', ...(txt ? { txt } : {}) });
  const base = (id, x) => ({ id, conj: 'patio', tipo: 'corretiva', prio: 'media', solPor: 'demo', solNome: 'Líder (demonstração)', desc: '', ...x });
  cache.oms = { patio: { loaded: true, d: {
    om1: base('om1', { dPrev: d(0), area: 'RECEBIMENTO', equip: 'TC-03', local: 'Correia transportadora 3', titulo: 'Troca de rolete travado', prio: 'alta', status: 'solicitada', docs: { pt: 'pend', apr: 'ok', bloq: 'pend', isol: 'na', acomp: 'na' }, hSol: hr(0, '07:40'), hist: [p('solicitada', hr(0, '07:40'))] }),
    om2: base('om2', { dPrev: d(-1), area: 'PREPARAÇÃO', equip: 'BR-01', local: 'Britador', titulo: 'Vazamento de óleo no redutor', status: 'devolvida', motivo: 'Falta a foto e o ponto exato do vazamento', hSol: hr(-1, '14:10'), hist: [p('solicitada', hr(-1, '14:10')), p('devolvida', hr(-1, '15:00'), 'Falta a foto e o ponto exato do vazamento')] }),
    om3: base('om3', { dPrev: d(1), area: 'FINAL DO PÁTIO', local: 'Rampa de acesso', titulo: 'Recompor grade de proteção', tipo: 'seguranca', status: 'enviada', docs: { pt: 'ok', apr: 'ok', bloq: 'na', isol: 'pend', acomp: 'pend' }, numero: '4500123', cliente: 'Usuário Pátio', clienteUid: 'cliPatio', contato: 'Ramal 1234', hSol: hr(-2, '09:00'), hAprov: hr(-2, '09:30'), hEnvio: hr(-2, '10:00'), hist: [p('solicitada', hr(-2, '09:00')), p('aprovada', hr(-2, '09:30')), p('enviada', hr(-2, '10:00'), 'para Usuário Pátio · Ramal 1234 · OM 4500123')] }),
    om4: base('om4', { dPrev: d(-1), area: 'TRATAMENTO DE COQUE', equip: 'PN-02', local: 'Peneira 2', titulo: 'Troca de tela da peneira', tipo: 'preventiva', status: 'liberada', numero: '4500118', libNome: 'Usuário Pátio', libCli: true, hCiente: hr(-3, '09:10'), hSala: hr(-3, '09:25'), hEletr: hr(-3, '10:05'), docs: { pt: 'ok', apr: 'ok', bloq: 'ok', isol: 'ok', acomp: 'na' }, hSol: hr(-3, '08:00'), hAprov: hr(-3, '08:20'), hEnvio: hr(-3, '08:40'), hLib: hr(-1, '07:30'), hist: [p('solicitada', hr(-3, '08:00')), p('aprovada', hr(-3, '08:20')), p('enviada', hr(-3, '08:40')), p('liberada', hr(-1, '07:30'))] }),
    om6: base('om6', { area: 'RECEBIMENTO', equip: 'TC-02', local: 'Correia 2', titulo: 'Lubrificar mancais da correia', tipo: 'preventiva', prio: 'baixa', status: 'planejada', dPrev: h, hist: [p('planejada', hr(-3, '10:00'), 'prevista para hoje')] }),
    om7: base('om7', { area: 'PREPARAÇÃO', equip: 'MO-01', local: 'Moinho 1', titulo: 'Inspeção dos martelos do moinho', tipo: 'preventiva', status: 'planejada', dPrev: d(2), hist: [p('planejada', hr(-1, '16:00'))] }),
    om8: base('om8', { area: 'FINAL DO PÁTIO', local: 'Empilhadeira', titulo: 'Troca do cabo de aço da empilhadeira', prio: 'alta', status: 'planejada', dPrev: d(-1), hist: [p('planejada', hr(-4, '09:00'))] }),
    om9: base('om9', { area: 'TRATAMENTO DE COQUE', equip: 'TC-07', local: 'Correia 7', titulo: 'Troca de raspador da correia', tipo: 'preventiva', status: 'planejada', dPrev: d(5), hist: [p('planejada', hr(0, '06:30'))] }),
    om10: base('om10', { dPrev: d(0), area: 'RECEBIMENTO', equip: 'VB-04', local: 'Válvula do silo 4', titulo: 'Troca de válvula borboleta', status: 'recusada', numero: '4500130', cliente: 'Usuário Pátio', clienteUid: 'cliPatio', motivo: 'Falta a APR assinada e o silo está em carga hoje', hCanc: hr(0, '09:20'), cancNome: 'Usuário Pátio', cancCli: true, hSol: hr(-1, '15:00'), hAprov: hr(-1, '15:30'), hEnvio: hr(0, '07:10'), hist: [p('solicitada', hr(-1, '15:00')), { ...p('aprovada', hr(-1, '15:30')), obs: 'Levar a APR para o cliente assinar' }, p('enviada', hr(0, '07:10'), 'para Usuário Pátio · OM 4500130'), { ...p('recusada', hr(0, '09:20'), 'Falta a APR assinada e o silo está em carga hoje'), obs: 'Podemos liberar amanhã às 7h' }] }),
    om11: base('om11', { area: 'PREPARAÇÃO', equip: 'BR-01', local: 'Britador', titulo: 'Troca do motor do britador', prio: 'emergencia', status: 'planejada', dPrev: d(3), docs: { pt: 'ok', apr: 'pend', bloq: 'pend', isol: 'na', acomp: 'pend' }, hist: [p('planejada', hr(-1, '11:00'), 'prevista para ' + d(3))] }),
    om5: base('om5', { dPrev: d(-4), area: 'RECEBIMENTO', equip: 'TC-01', local: 'Correia 1', titulo: 'Alinhar correia', status: 'finalizada', numero: '4500101', cliente: 'Usuário Pátio', clienteUid: 'cliPatio', hSol: hr(-5, '07:00'), hAprov: hr(-5, '07:30'), hEnvio: hr(-5, '08:00'), hCiente: hr(-5, '08:15'), hSala: hr(-5, '08:30'), hEletr: hr(-4, '12:40'), hLib: hr(-4, '13:00'), hFim: hr(-4, '16:30'), hDesb: hr(-4, '17:00'), obsFim: 'Correia alinhada e testada', hist: [p('solicitada', hr(-5, '07:00')), p('finalizada', hr(-4, '16:30'))] })
  } }, bateria: { loaded: true, d: {} }, sinter: { loaded: true, d: {} } }; }
cache.omsCfg = { loaded: true, d: { clientes: { patio: { uid: 'cliPatio', nome: 'Usuário Pátio' } } } };
export function omsWatch() { /* tudo já está em memória */ }
export function omsClienteSalvar(conj, cliente) { cache.omsCfg = { loaded: true, d: { ...(cache.omsCfg.d || {}), clientes: { ...((cache.omsCfg.d || {}).clientes || {}), [conj]: cliente } } }; changed(); return Promise.resolve(); }
export function omsPrazosSalvar(prazos) { cache.omsCfg = { loaded: true, d: { ...(cache.omsCfg.d || {}), prazos } }; changed(); return Promise.resolve(); }
export function omApagar(id, conj) { const c = cache.oms[conj]; if (c) { c.d = { ...c.d }; delete c.d[id]; cache.oms = { ...cache.oms }; } changed(); return Promise.resolve(); }
export const omNovoId = () => 'om' + Date.now().toString(36);
export function omSalvar(id, conj, dados, novo = false) {
  const c = cache.oms[conj] || { d: {}, loaded: true };
  c.d = { ...c.d, [id]: { ...(c.d[id] || {}), id, ...dados, ...(novo ? { conj, solPor: me.uid, solNome: me.nome } : {}) } }; cache.oms = { ...cache.oms, [conj]: c }; changed(); return Promise.resolve();
}
// Alertas das OMs na tela: na demonstração, um do líder ao técnico (om1) e um do técnico ao cliente (om3).
const hAv = m => { const x = new Date(Date.now() - m * 60000); const z = n => String(n).padStart(2, '0'); return `${x.getFullYear()}-${z(x.getMonth() + 1)}-${z(x.getDate())}T${z(x.getHours())}:${z(x.getMinutes())}`; };
cache.omAvisos = { demo: {
  av1: { id: 'av1', conj: 'patio', omId: 'om1', titulo: 'Troca de rolete travado', para: 'tec:patio', msg: 'Rolete travado está aquecendo a correia; preciso do bloqueio ainda hoje.', de: 'lider1', deNome: 'Líder do Recebimento', em: new Date(Date.now() - 20 * 60000), hEm: hAv(20), vistos: {} },
  av2: { id: 'av2', conj: 'patio', omId: 'om3', titulo: 'Recompor grade de proteção', para: 'cliPatio', msg: 'APR e PT já assinadas, falta atribuir a OM.', de: 'tec', deNome: 'Técnico de Processo', em: new Date(Date.now() - 60 * 60000), hEm: hAv(60), vistos: {} }
} };
export function omAvisosWatch() { /* tudo já está em memória */ }
export const omAvisosLista = () => Object.values(cache.omAvisos || {}).flatMap(d => Object.values(d));
export function omAvisoCriar(x) { const id = 'av' + Date.now().toString(36); cache.omAvisos = { ...cache.omAvisos, demo: { ...cache.omAvisos.demo, [id]: { id, ...x, em: new Date(), vistos: {} } } }; changed(); return Promise.resolve(); }
export function omAvisoVisto(id, visto) { const d = cache.omAvisos.demo; if (d[id]) cache.omAvisos = { ...cache.omAvisos, demo: { ...d, [id]: { ...d[id], vistos: { ...(d[id].vistos || {}), [me.uid]: visto } } } }; changed(); return Promise.resolve(); }
export async function omAvisosDaOm(omId) { return Object.values(cache.omAvisos.demo).filter(a => a.omId === omId && a.de === me.uid); }
// Preventivas que se repetem: na demonstração, uma no Pátio (toda segunda e quinta).
cache.omsRec = { patio: { loaded: true, d: { rec1: { id: 'rec1', conj: 'patio', area: 'RECEBIMENTO', local: 'Correia 2', equip: 'TC-02', titulo: 'Lubrificar mancais da correia', prio: 'baixa', freq: 'semana', dias: [0, 3], dia: 0, inicio: today(), ativa: true, ate: '' } } }, bateria: { loaded: true, d: {} }, sinter: { loaded: true, d: {} } };
export function omsRecWatch() { /* tudo já está em memória */ }
export const omRecNovoId = () => 'rec' + Date.now().toString(36);
export function omRecSalvar(id, conj, dados) { const c = cache.omsRec[conj] || { d: {}, loaded: true }; c.d = { ...c.d, [id]: { ...(c.d[id] || {}), id, conj, ...dados } }; cache.omsRec = { ...cache.omsRec, [conj]: c }; changed(); return Promise.resolve(); }
export function omRecApagar(id, conj) { const c = cache.omsRec[conj]; if (c) { c.d = { ...c.d }; delete c.d[id]; cache.omsRec = { ...cache.omsRec }; } changed(); return Promise.resolve(); }
export async function omCriarPlanejadas(conj, lista) { let n = 0; for (const { id, dados } of lista) { const c = cache.oms[conj] || { d: {}, loaded: true }; if (c.d[id]) continue; c.d = { ...c.d, [id]: { id, ...dados, conj, solPor: me.uid, solNome: me.nome } }; cache.oms = { ...cache.oms, [conj]: c }; n++; } changed(); return n; }
export function indSalvar(patch) {
  const c = cache.ind.cfg || {}; const novo = { ...c };
  for (const [k, v] of Object.entries(patch)) novo[k] = v && typeof v === 'object' && !Array.isArray(v) ? { ...(c[k] || {}), ...v } : v;
  cache.ind = { cfg: { ...novo, por: me ? me.nome : '' }, loaded: true }; changed(); return Promise.resolve();
}
export const sit = key => { const m = key.split('|')[1].slice(0, 7); return (cache.sitByMonth[m] || {})[key]; };
export const normLogin = s => String(s || '').trim().toLowerCase();
export const loginValido = s => /^[a-z0-9][a-z0-9._-]{2,29}$/.test(s);
export const erroAuth = e => (e && e.message) || 'Erro inesperado.';
export async function signIn(login, senha) {
  const u = cache.usuarios.find(x => x.login === normLogin(login));
  if (!u || u.senha !== senha) throw new Error('Usuário ou senha incorretos.');
  me = u; persist(); await iniciarAdm(); emitAuth(); changed();
}
export async function signInGoogle() { throw new Error('Na demonstração use usuário e senha.'); }
export async function signOut() { me = null; persist(); cb.onAuth({ status: 'signedOut' }); }
export async function criarPrimeiroAdmin() { /* não usado na demonstração */ }
export async function criarUsuario({ nome, login, senha, papel, area, area2, areas, modulos, acessos, acesso, escopos }) {
  login = normLogin(login);
  if (!loginValido(login)) throw new Error('Usuário inválido. Use de 3 a 30 letras minúsculas, números, ponto, hífen ou sublinhado.');
  if (cache.usuarios.some(u => u.login === login)) throw new Error(`O usuário "${login}" já existe.`);
  if (String(senha).length < 8) throw new Error('A senha precisa ter pelo menos 8 caracteres.');
  cache.usuarios.push({ uid: 'u' + Date.now().toString(36), nome, login, senha, papel, area: area || null, area2: area2 || null, areas: areas || [], modulos: modulos || ['operacao'], acessos: acessos || ['operacao'], ...(acesso ? { acesso, escopos: escopos || [] } : {}), trocarSenha: true }); changed();
}
export async function redefinirSenha(uid, nova) {
  if (uid === me.uid) throw new Error('Para a sua própria senha, use "Alterar minha senha".');
  if (String(nova).length < 8) throw new Error('A senha precisa ter pelo menos 8 caracteres.');
  Object.assign(cache.usuarios.find(u => u.uid === uid), { senha: nova, trocarSenha: true }); changed();
}
export async function definirNovaSenha(nova) { if (String(nova).length < 8) throw new Error('A senha precisa ter pelo menos 8 caracteres.'); Object.assign(me, { senha: nova, trocarSenha: false }); persist(); emitAuth(); changed(); }
export async function alterarSenha(atual, nova) { if (me.senha !== atual) throw new Error('A senha atual não confere.'); if (String(nova).length < 8) throw new Error('A senha precisa ter pelo menos 8 caracteres.'); me.senha = nova; changed(); }

export async function setStatusMany(docId, changes) {
  const w = cache.semanas[docId];
  for (const c of changes) { w.s[c.pid] = c.str; const mk = c.pid + '|' + c.k; if (c.motivo) w.m[mk] = c.motivo; else delete w.m[mk]; }
  Object.assign(w, toLocal(docId, w)); changed();
}
export async function setForaProg(docId, pid, k, str, info) {
  const w = cache.semanas[docId]; w.s[pid] = str; w.fp = w.fp || {}; const key = pid + '|' + k; if (info) w.fp[key] = info; else delete w.fp[key];
  Object.assign(w, toLocal(docId, w)); changed();
}
export const sitInfo = (key, k = cur) => { const m = key.split('|')[1].slice(0, 7); const x = ((S[k] || S[cur]).sitExtra || {})[m] || {}; return { cob: (x.cob || {})[key] || '', he: (x.he || {})[key] || '', hed: (x.hed || {})[key] || null, jus: (x.jus || {})[key] || null }; };
export const sitExtraMes = m => (S[cur].sitExtra || {})[m] || { cob: {}, he: {}, hed: {}, jus: {} };
export const movMes = (m, k = cur) => (((S[k] || S[cur]).sitExtra || {})[m] || {}).mov || {};
export async function setMov(key, val, k = cur) { const m = key.split('|')[1].slice(0, 7); const x = (S[k].sitExtra[m] ||= { cob: {}, he: {} }); (x.mov ||= {})[key] = val; changed(); }
export async function setSitExtra(campo, key, val, k = cur) { const m = key.split('|')[1].slice(0, 7); const x = (S[k].sitExtra[m] ||= { cob: {}, he: {} }); const o = (x[campo] ||= {}); if (val) o[key] = val; else delete o[key]; changed(); }
export async function setAprov(docId, area, mes, itens) {
  const em = new Date().toISOString(); const a = (S[cur].aprov[docId] ||= {});
  for (const [k, x] of Object.entries(itens)) a[k] = comHistorico({ ...x, por: me.uid, nome: me.nome, em }, a[k]);
  changed();
}
export async function setValFotos(docId, area, mes, chaves, desfazer = false, extra = null) {
  const em = new Date().toISOString(); const a = (S[cur].vfotos[docId] ||= {});
  for (const k of chaves) { if (desfazer) delete a[k]; else a[k] = { ...(extra || {}), por: me.uid, nome: me.nome, em }; }
  changed();
}
// Efetivo do dia (contas/efetivo-dia.js): na demonstração fica só neste navegador. Exemplo: ontem, a 1ª área do Pátio
// enviou e espera o RH; anteontem, a 2ª foi validada.
const LSEF = 'coqueria-demo-ef';
const EF = (() => { try { const x = JSON.parse(localStorage.getItem(LSEF) || 'null'); if (x && x.patio) return x; } catch (e) { /* ignora */ } return null; })() || (() => {
  const e = { patio: {}, bateria: {}, sinter: {} }; const h = today(); const [a1, a2] = SETS.patio.areas; const iso = (d, hm) => `${d}T${hm}:00.000-03:00`;
  const d1 = add(h, -1), d2 = add(h, -2);
  e.patio[idEf(d1, a1)] = { area: a1, data: d1, mes: d1.slice(0, 7), st: 'enviado', por: 'demo', nome: 'Líder (exemplo)', mot: '', em: iso(d1, '08:10'), hist: [{ st: 'enviado', nome: 'Líder (exemplo)', em: iso(d1, '08:10') }] };
  e.patio[idEf(d2, a2)] = { area: a2, data: d2, mes: d2.slice(0, 7), st: 'validado', por: 'demo', nome: 'RH (exemplo)', mot: '', em: iso(d2, '10:30'), hist: [{ st: 'enviado', nome: 'Líder (exemplo)', em: iso(d2, '08:05') }, { st: 'validado', nome: 'RH (exemplo)', em: iso(d2, '10:30') }] };
  return e;
})();
for (const k of SET_KEYS) EF[k] ||= {};
export const efDia = (k, data, area) => EF[k][idEf(data, area)] || null;
export const efDocs = k => EF[k];
export async function efGravar(k, data, area, acao, mot = '', ids = [], env = null) {   // ids: a trava no banco (data.js); o demo só guarda o status
  const id = idEf(data, area); const envOk = acao === 'enviado' ? env : (EF[k][id] || {}).env;
  EF[k][id] = { ...novoEf(EF[k][id], data, area, acao, { uid: me.uid, nome: me.nome || me.login || '' }, new Date().toISOString(), mot), ...(envOk ? { env: envOk } : {}), em: new Date().toISOString() };
  try { localStorage.setItem(LSEF, JSON.stringify(EF)); } catch (e) { /* sem armazenamento */ }
  changed();
}
export async function setSit(key, code, k = cur) { const m = key.split('|')[1].slice(0, 7); const o = (S[k].sitByMonth[m] ||= {}); if (code) o[key] = code; else delete o[key]; const x = (S[k].sitExtra[m] ||= { cob: {}, he: {} }); (x.qm ||= {})[key] = marcaQuem(me && (me.nome || me.login), agoraLocal(), code); changed(); }
export const sitQuem = (key, k = cur) => lerQuem((((S[k] || S[cur]).sitExtra || {})[key.split('|')[1].slice(0, 7)] || {}).qm?.[key]);
export async function semanasDaArea(area, k = cur) { return Object.values(S[k].semanas).filter(w => w.area === area).map(w => ({ ...w, s: { ...w.s }, ids: [...w.ids] })); }
export async function gravarPlanoNasSemanas(muda, k = cur) {
  for (const x of muda) { const w = S[k].semanas[x.id]; if (!w) continue; w.s[x.pid] = x.linha; if (x.novo && !w.ids.includes(x.pid)) w.ids.push(x.pid); Object.assign(w, toLocal(x.id, w)); }
  changed();
}
export async function savePlano(area, itens) { cache.plano[area] = itens; changed(); }
// Número do colaborador: o maior já usado só cresce (o mesmo de data.js)
const numId = id => parseInt(String(id || '').replace(/\D/g, ''), 10) || 0;
export function maiorIdUsado(k) { const st = S[k]; let m = st.maiorId || 0; for (const l of Object.values(st.colabs || {})) for (const x of l) m = Math.max(m, numId(x.id)); return m; }
export async function salvarColabsArea(area, itens, k = setDaArea(area) || cur) { S[k].maiorId = Math.max(maiorIdUsado(k), ...itens.map(x => numId(x.id))); S[k].colabs[area] = itens; changed(); }
export async function saveRotas(rotas) { cache.config.rotas = rotas; changed(); }
// Avisos na demonstração: não há servidor de mensagens; mostra um aviso local para testar.
cache.avisosCfg = { vapid: 'demonstracao' }; cache.meusAvisos = null; cache.permissoes = {};
export async function salvarPermissoes(abas) { cache.permissoes = abas; changed(); }
cache.manut = null;
export async function salvarManutencao(on, msg) { cache.manut = { on: !!on, msg: String(msg || ''), por: (me && me.uid) || '', nome: (me && me.nome) || '' }; changed(); }
// Escala na demonstração: 3x3 com datas de exemplo (o 4x4 vem das turmas da Operação).
// Feriados de exemplo (sem operação): as atividades programadas nesses dias ficam fora da conta (feriados.js).
cache.escalas = { regimes: { '3x3': { turmas: { I: '2026-10-01', J: '2026-10-04' } } }, feriados: [
  { data: '2026-10-12', desc: 'Nossa Senhora Aparecida' }, { data: '2026-11-02', desc: 'Finados' }, { data: '2026-11-15', desc: 'Proclamação da República' },
  { data: '2026-11-20', desc: 'Dia da Consciência Negra' }, { data: '2026-12-25', desc: 'Natal' }, { data: '2027-01-01', desc: 'Confraternização Universal' }] };
cache.escalasLoaded = true;
cache.funcoes = { lista: ['EXECUTANTE', 'EXECUTANTE TURNO'], loaded: true };
export async function funcoesSalvar(lista) { cache.funcoes = { lista: [...lista], loaded: true }; changed(); }
function feriadosMock() { return mapaFeriados(cache.escalas, cache.e && cache.e.config); }
export async function feriadosAtuais() { return { fer: feriadosMock(), completo: true }; }
// A demonstração aplica a regra ao abrir (vale também para dados já guardados neste navegador).
function aplicarFeriadosMock() { const fer = feriadosMock(); for (const k of SET_KEYS) for (const w of Object.values(S[k].semanas)) aplicarNaSemana(w, fer); }
export async function salvarEscalas(cfg) { cache.escalas = JSON.parse(JSON.stringify(cfg)); changed(); }
export async function avisosSuportados() { return 'Notification' in window; }
export async function ativarAvisos(prefs) {
  if ('Notification' in window && Notification.permission !== 'granted') { try { await Notification.requestPermission(); } catch (e) { /* ignora */ } }
  cache.meusAvisos = { tokens: ['demo'], prefs }; changed();
}
export const avisoAtivoAqui = () => !!(cache.meusAvisos && cache.meusAvisos.tokens && cache.meusAvisos.tokens.length);
export async function desativarAvisos() { cache.meusAvisos = { ...(cache.meusAvisos || {}), tokens: [] }; changed(); }
export async function salvarPrefsAvisos(prefs) { cache.meusAvisos = { ...(cache.meusAvisos || { tokens: [] }), prefs }; changed(); }
export async function salvarHorasAvisos(horas) { cache.avisosCfg = { ...cache.avisosCfg, horas }; changed(); }
export async function salvarChaveAvisos(vapid) { cache.avisosCfg = { vapid }; changed(); }
export async function excluirUsuario(uid) { if (uid === me.uid) throw new Error('Você não pode apagar o seu próprio usuário.'); cache.usuarios = cache.usuarios.filter(u => u.uid !== uid); changed(); }
export async function setUsuario(uid, patch) { Object.assign(cache.usuarios.find(u => u.uid === uid), patch); if (uid === me.uid) emitAuth(); changed(); }
// O mesmo filtro das regras: o administrador vê tudo; o gestor, só os registros dos módulos dele.
// Uso das abas: na demonstração, números de exemplo (nada sobe do aparelho).
// Pausa da noite (config/pausa): na demonstração, em memória.
cache.pausaCfg = null;
export const idAparelho = () => 'ap-demo';
export const pausaCfg = () => cache.pausaCfg;
export function salvarPausa(patch) { cache.pausaCfg = { ini: '22:00', fim: '05:00', aparelho: '', aparelhoNome: '', ...(cache.pausaCfg || {}), ...patch }; changed(); return Promise.resolve(); }
export function treinosWatch() { /* tudo já está em memória */ }
export async function leiturasLer(dias) {
  const ex = { c: { 'esdia·semanas': 9120, 'esdia·situacao': 2300, 'mmconf·ponto': 31800, 'apontar·semanas': 4100, 'inicio·usuarios': 900, 'reconh·reconh': 640, 'apontar·evidencias': 380 }, u: { gest: 34100, adm: 9800, lid1: 4300, sup1: 2100 } };
  return Object.fromEntries(dias.map((d, i) => [d, i ? { c: Object.fromEntries(Object.entries(ex.c).map(([k, n]) => [k, Math.round(n * 1.3)])), u: ex.u } : ex]));
}
export async function usoLer(meses) {
  const ex = { a: { apontar: 412, esdia: 260, prog: 133, aprovar: 98, painel: 61, oms: 40, sganom: 35, afreq: 22, ivisao: 18, cfgeral: 9 }, p: { apontar: 18, esdia: 14, prog: 6, aprovar: 5, painel: 7, oms: 4, sganom: 6, afreq: 2, ivisao: 5, cfgeral: 1 } };
  return Object.fromEntries(meses.map((m, i) => [m, i ? { a: Object.fromEntries(Object.entries(ex.a).map(([k, n]) => [k, Math.round(n * 0.8)])), p: ex.p } : ex]));
}
export async function historicoLer(n = 500, p = {}) {
  const ms = modsHistorico(me); const dia = d => { const x = d instanceof Date ? d : new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
  return cache.log.filter(x => (ehAdminU(me) || ms.includes(x.mod)) && (!p.de || dia(x.at) >= p.de) && (!p.ate || dia(x.at) <= p.ate)).slice(0, n).map(x => ({ ...x, at: x.at instanceof Date ? x.at : new Date(x.at) }));
}
// LGPD: quem abriu a ficha de quem (no ?demo fica só na memória). Igual ao data.js: uma linha por usuário, pessoa, ficha e dia.
const acessosMock = new Map();
export function acessoFicha(mat, pessoa, ficha) {
  if (!me || !mat || !['rh', 'gestao', 'atestado'].includes(ficha)) return;
  const dia = today(), id = [me.uid, mat, ficha, dia].join('|');
  if (!acessosMock.has(id)) acessosMock.set(id, { id, at: new Date(), uid: me.uid, nome: me.nome || '', mat: String(mat), pessoa: String(pessoa || ''), ficha, dia });
}
export async function acessosFichaDe(mat) { return [...acessosMock.values()].filter(x => x.mat === String(mat)).sort((a, b) => b.at - a.at); }
// Dados pessoais (demonstração): só na memória, com números de exemplo (nada real).
const dpMock = new Map([['1001', { id: '1001', mat: '1001', cpf: '52998224725', end: 'Rua Exemplo, 100 - Centro', tel: '27 90000-0000', rotaOn: 'ROTA 01' }]]);
export async function dpLer(mat) { const d = dpMock.get(String(mat)); return d ? { ...d } : null; }
export async function dpLerTodos() { return [...dpMock.values()].map(d => ({ ...d })); }
export function dpSalvar(mat, d, antes) { if (antes !== undefined) fichaHistMock(null, null, 'RH › Dados pessoais', null, '', [{ mat: String(mat), pessoa: '', mud: mudancasDP(antes, d) }]); dpMock.set(String(mat), { id: String(mat), mat: String(mat), cpf: d.cpf || null, end: d.end || null, tel: d.tel || null, rotaOn: d.rotaOn || null }); return Promise.resolve(); }
export async function dpImportar(itens, arc) {
  for (const x of itens) dpSalvar(x.mat, x.dados);
  if (arc && arc.length) { const m = new Map(arc.map(a => [String(a.mat), a.para])); cache.g.colabs = (cache.g.colabs || []).map(c => (m.has(String(c.mat)) ? { ...c, matArc: m.get(String(c.mat)) } : c)); gch(); }
}
// LGPD › descarte por prazo (demonstração): as mesmas leituras e gravações de data.js, sobre o que está em memória.
export async function lgpdLer(limAcesso, limAt = '0000-00-00') {
  const sit = []; for (const k of SET_KEYS) for (const [m, v] of Object.entries(S[k].sitByMonth || {})) sit.push({ id: m, col: SETS[k].pre + 'situacao', v, jus: ((S[k].sitExtra || {})[m] || {}).jus || {} });
  const comps = Object.entries((cache.adm && cache.adm.comps) || {}).filter(([, c]) => c).map(([id, c]) => ({ id, ...c }));
  return JSON.parse(JSON.stringify({ sit, comps, aso: (cache.treinos || []).filter(t => t.tipo === 'ASO'), acessos: [...acessosMock.values()].filter(a => a.dia < limAcesso), dps: [...dpMock.values()], fichas: (cache.g && cache.g.colabs) || [],
    atest: Object.values(cache.atest.d || {}).filter(a => (a.fim || a.ini) < limAt), atFotos: [...atFotosMock.values()].map(f => ({ id: f.id, aid: f.aid })) }));
}
export async function lgpdGravar(ops) {
  for (const o of ops) {
    if (o.tipo === 'acesso') acessosMock.delete(o.id);
    else if (o.tipo === 'dp') dpMock.delete(o.id);
    else if (o.tipo === 'atfoto') atFotosMock.delete(o.id);
    else if (o.tipo === 'atlimpa') { if (cache.atest.d[o.id]) cache.atest.d[o.id] = { ...cache.atest.d[o.id], minis: [], nf: 0, obs: null, fotosApagadasEm: Date.now() }; }
    else if (o.tipo === 'aso') cache.treinos = cache.treinos.filter(t => t.id !== o.id);
    else if (o.tipo === 'obs') {
      const k = setDaCol(o.col);
      const alvo = o.col.endsWith('situacao') ? ((S[k].sitExtra || {})[o.id] || {}) : (cache.adm.comps[o.id] || {});
      let x = alvo; for (const p of o.caminho.slice(0, -1)) x = x && x[p]; if (x) delete x[o.caminho[o.caminho.length - 1]];
    }
  }
  changed();
}
export function log(t, mod) { cache.log.unshift({ id: 'h' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), at: new Date(), uid: me.uid, nome: me.nome, t, mod: MODS_HIST.includes(mod) ? mod : 'administracao' }); cache.log = cache.log.slice(0, 40); changed(); }
export async function gerarMes(ym, planoPorArea, aPartirDe) {
  let n = 0;
  for (const ini of weeksOfMonth(ym)) { if (aPartirDe && ini < aPartirDe) continue; for (const a of SETS[cur].areas) { const id = a + '|' + ini; if (cache.semanas[id]) continue; const w = novaSemana(a, ini, planoPorArea[a] || []); aplicarNaSemana(w, feriadosMock()); cache.semanas[id] = toLocal(id, w); n += w.ids.length; } }
  if (!cache.config.meses.includes(ym)) { cache.config.meses.push(ym); cache.config.meses.sort(); }
  cache.monthsLoaded.add(ym); changed(); return n;
}
// Nova área na demonstração: só na memória desta aba; cria as semanas vazias da área nos meses já gerados do conjunto aberto.
export async function criarArea(k, nome, curto) {
  const c = cache.areasCfg = cache.areasCfg || {};
  c[k] = [...(c[k] || []), nome]; c.nomes = { ...(c.nomes || {}), [nome]: curto }; aplicarAreasExtras(c);
  if (k === cur && cache.config) { const mesAtual = today().slice(0, 7); for (const m of (cache.config.meses || []).filter(x => x >= mesAtual)) await gerarMes(m, {}, weekOf(today())); }
  changed();
}
export async function importar() { /* a demonstração já começa com os dados da planilha */ }

// Fotos das atividades na demonstração: ficam só na memória desta aba (as de exemplo são refeitas ao abrir).
// A configuração padrão já vem ligada (foto obrigatória em Realizada e Extra, 1 a 3 fotos), valendo de 5 dias atrás.
const EV = [];
export async function saveConfig(patch) { Object.assign(cache.config, patch); changed(); }
const cfgFotosDemo = () => ({ ...cfgFotos(null), desde: add(today(), -5) });
export async function salvarCfgFotos(c) { cache.fotosCfg = { obrig: c.obrig, min: c.min, max: c.max, maxQZ: c.maxQZ, maxOM: c.maxOM, situacoes: [...c.situacoes], desde: c.desde, atualizadoEm: new Date().toISOString(), por: me.nome }; changed(); }
// Fotos de exemplo: parte das realizadas dos últimos 5 dias. Numa parte das rotas uma foto vale para a rota toda
// (como o "Marcar restantes"); noutra, cada atividade tem a própria; o resto fica sem foto (aparece no indicador).
// Só os dados leves são criados aqui; a imagem é desenhada (canvas) quando alguém abre.
function fotosDemo() {
  for (let i = EV.length - 1; i >= 0; i--) if (EV[i].demo) EV.splice(i, 1);
  const hoje = today(); const ini = add(hoje, -5);
  for (const k of SET_KEYS) {
    const plano = new Map(Object.values(S[k].plano || {}).flat().map(p => [p.id, p]));
    for (const w of Object.values(S[k].semanas)) {
      w.ft = {}; const d = w.d || w.ids.map(p => w.s[p] || '_______');
      if (add(w.ini, 6) < ini || w.ini >= hoje) continue;
      for (let dk = 0; dk < 7; dk++) {
        const dia = add(w.ini, dk); if (dia < ini || dia >= hoje) continue;
        const porRota = new Map();
        w.ids.forEach((pid, i) => { const c = d[i][dk]; const p = plano.get(pid); if (!p || !(c === 'R' || c === 'E')) return; if (!porRota.has(p.rota)) porRota.set(p.rota, []); porRota.get(p.rota).push({ pid, ativ: p.ativ, local: p.local, c }); });
        for (const [rota, itens] of porRota) {
          const r = rnd(hash(w.id + rota + dk + 'foto'));
          const base = { semana: w.id, area: w.area, conj: k, rota, dia, k: dk };
          const nova = (its, n) => { const m = metaFoto({ ...base, sit: its[0].c, itens: its, img: { bytes: 118000 + Math.round(rnd(hash(its[0].pid + dia + n)) * 40000), w: 1280, h: 960, sha: '', nome: `foto-${n + 1}.jpg`, thumb: '' }, por: 'demo', porNome: `Líder ${w.area.toLowerCase().replace(/(^|\s)(\S)/g, (x, a, b) => a + b.toUpperCase())} (exemplo)` }); EV.push({ ...m, fase: n % 2 ? 'depois' : 'antes', id: 'evd' + EV.length.toString(36), demo: true, at: new Date(dia + 'T' + String(8 + (EV.length % 9)).padStart(2, '0') + ':' + String(EV.length % 60).padStart(2, '0') + ':00') }); for (const [key, v] of Object.entries(incrementosFt(m.refs, 1))) w.ft[key] = (w.ft[key] || 0) + v; };
          if (r < 0.4) nova(itens, 0);
          else if (r < 0.8) itens.forEach((it, j) => { if (rnd(hash(it.pid + dia)) < 0.8) { nova([it], 0); if (j % 5 === 0) nova([it], 1); } });
        }
      }
    }
  }
  // Relatórios e arquivo de fotos (Parte 2): para a demonstração mostrar todas as situações, as fotos do dia mais
  // antigo com foto já foram exportadas (lote de exemplo); de cada conjunto, 2 estão na lixeira e 1 foi arquivada fora do banco.
  // Uma foto de ontem tem o SHA-256 "errado" de propósito, para mostrar o aviso de foto divergente na exportação.
  const agora = Date.now(); const D = 864e5;
  for (const k of SET_KEYS) {
    const doConj = EV.filter(e => e.demo && e.conj === k);
    const dia0 = doConj.reduce((m, e) => (e.dia < m ? e.dia : m), hoje); const antigas = doConj.filter(e => e.dia === dia0);
    antigas.forEach((e, j) => {
      Object.assign(e, { exportadoEm: new Date(agora - 4 * D), exportLote: 'EXP-DEMO-1', exportConf: 'ok' });
      if (j < 2) e.lixeiraEm = new Date(agora - (j ? 2 : 1) * D);
      else if (j === 2) Object.assign(e, { lixeiraEm: new Date(agora - 3 * D), removidaEm: new Date(agora - D) });
    });
    const ontem = doConj.find(e => e.dia === add(hoje, -1)); if (ontem) ontem.sha = 'f'.repeat(64);
  }
  melhoriasDemo(hoje);
  quedaZeroDemo(hoje);
}
// Queda zero com foto (relatório fotográfico das quedas): os lançamentos dos últimos 14 dias ganham a foto do antes e a
// do depois, como se o líder tivesse fotografado o material caído e o local limpo.
function quedaZeroDemo(hoje) {
  for (const k of SET_KEYS) for (const w of Object.values((S[k] && S[k].semanas) || {})) {
    if (!w.qz || add(w.ini, 6) < add(hoje, -14) || w.ini > hoje) continue;
    for (let dk = 0; dk < 7; dk++) {
      const dia = add(w.ini, dk); if (dia < add(hoje, -14) || dia >= hoje) continue;
      for (const { key, v } of qzDoDia(w, dk)) {
        const porNome = `Líder ${w.area.toLowerCase().replace(/(^|\s)(\S)/g, (x, a, b) => a + b.toUpperCase())} (exemplo)`;
        v.f = 2;
        ['antes', 'depois'].forEach((fase, i) => {
          const m = metaFoto({ semana: w.id, area: w.area, conj: k, rota: v.r || '', dia, k: dk, sit: '', itens: [{ pid: pidFotoQZ(key), ativ: `Queda zero: ${fmtT(v.t)} (${textoQZ(v)})${v.m ? ' · ' + v.m : ''}`, local: v.l || '' }], img: { bytes: 125000, w: 1280, h: 960, sha: '', nome: `queda-${fase}.jpg`, thumb: '', fase }, por: 'demo', porNome });
          EV.push({ ...m, id: 'evq' + EV.length.toString(36), demo: true, at: new Date(dia + 'T' + (i ? '14' : '08') + ':' + String((dk * 13 + i * 7) % 60).padStart(2, '0') + ':00') });
        });
      }
    }
  }
}
// Melhorias de exemplo (Apontar › Melhorias): em cada área, duas nos últimos dias, cada uma
// com a foto do antes e a do depois.
const ML_DEMO = [['Pintura do guarda-corpo e da faixa de pedestre', 'Escada da torre 3'], ['Organização do almoxarifado de ferramentas', 'Almoxarifado do pátio'],
  ['Troca das placas de sinalização danificadas', 'Acesso à correia C5601'], ['Limpeza e pintura da canaleta de drenagem', 'Canaleta do recebimento']];
function melhoriasDemo(hoje) {
  let n = 0;
  for (const k of SET_KEYS) for (const area of SETS[k].areas) for (let j = 0; j < 2; j++) {
    const dia = add(hoje, -(1 + ((n + j) % 4))); const w = S[k] && S[k].semanas[area + '|' + weekOf(dia)]; if (!w) continue;
    const dk = Math.round((new Date(dia + 'T12:00:00') - new Date(w.ini + 'T12:00:00')) / 864e5);
    const [t, l] = ML_DEMO[(n++) % ML_DEMO.length]; const key = `M|${dk}|demo${n}`;
    const porNome = `Líder ${area.toLowerCase().replace(/(^|\s)(\S)/g, (x, a, b) => a + b.toUpperCase())} (exemplo)`;
    w.ml = w.ml || {}; w.ml[key] = { t, l, n: porNome, f: 2 };
    ['antes', 'depois'].forEach((fase, i) => {
      const m = metaFoto({ semana: w.id, area, conj: k, rota: '', dia, k: dk, sit: '', itens: [{ pid: 'ML-demo' + n, ativ: `Melhoria: ${t}`, local: l }], img: { bytes: 125000, w: 1280, h: 960, sha: '', nome: `melhoria-${fase}.jpg`, thumb: '', fase }, por: 'demo', porNome });
      EV.push({ ...m, id: 'evm' + EV.length.toString(36), demo: true, at: new Date(dia + 'T' + (i ? '15' : '09') + ':' + String(n * 7 % 60).padStart(2, '0') + ':00') });
    });
  }
}
// Imagem da foto de exemplo: um quadro colorido com a atividade, a rota e o dia.
const corDemo = s => `hsl(${hash(s) % 360} 45% 42%)`;
function desenharDemo(e, lado) {
  const cv = document.createElement('canvas'); cv.width = lado; cv.height = Math.round(lado * 0.75);
  const g = cv.getContext('2d'); const gr = g.createLinearGradient(0, 0, cv.width, cv.height);
  gr.addColorStop(0, corDemo(e.rota + e.dia)); gr.addColorStop(1, corDemo(e.ativ)); g.fillStyle = gr; g.fillRect(0, 0, cv.width, cv.height);
  g.fillStyle = 'rgba(255,255,255,.9)'; const f = Math.round(lado / 18); g.font = `700 ${f}px system-ui,sans-serif`; g.textBaseline = 'top';
  const linhas = ['FOTO DE EXEMPLO', e.rota, e.dia.split('-').reverse().join('/'), String(e.ativ).slice(0, 48)];
  linhas.forEach((t, i) => { g.font = `${i ? 500 : 700} ${i ? Math.round(f * 0.7) : f}px system-ui,sans-serif`; g.fillText(t, f * 0.6, f * 0.6 + i * f * 1.2); });
  return cv.toDataURL('image/jpeg', lado > 400 ? 0.7 : 0.6);
}
const semDados = ({ dados, demo, ...m }) => m;
// A cópia leve lê o sha da foto de exemplo na hora (ele é calculado quando a foto é desenhada pela primeira vez, como
// se o celular tivesse calculado ao tirar a foto): assim a exportação confere o SHA-256 também na demonstração.
const leve = e => { if (!e.thumb) e.thumb = desenharDemo(e, 240); const c = semDados(e); if (e.demo) Object.defineProperty(c, 'sha', { get: () => e.sha, enumerable: true }); return c; };
export async function listarFotosCel(semana, pid, k) {
  const ref = refCel(semana, pid, k);
  return EV.filter(e => (e.refs || []).includes(ref) && (!e.lixeiraEm || e.removidaEm)).map(leve).sort((a, b) => a.at - b.at);
}
export async function listarEvidenciasSemanas(ids) { return EV.filter(e => ids.includes(e.semana)).map(leve); }
// Foto completa: desenhada na primeira vez (a de exemplo ganha o SHA-256 como se o aparelho tivesse calculado).
export async function abrirEvidencia(id) {
  const e = EV.find(x => x.id === id); if (!e || e.removidaEm) return null;
  if (!e.dados) e.dados = desenharDemo(e, 1280);
  if (!e.sha) e.sha = await shaDe(e.dados);
  return e.dados;
}
// Relatórios e arquivo de fotos (Parte 2), como no data.js.
const conjDe = e => e.conj || setDaArea(e.area) || 'patio';
export async function listarEvidenciasPeriodo(conj, de, ate) { return EV.filter(e => conjDe(e) === conj && e.dia >= de && e.dia <= ate).map(leve); }
export async function listarEvidenciasLixeira(conj) { return EV.filter(e => conjDe(e) === conj && e.lixeiraEm && !e.removidaEm).map(leve); }
// Validação das fotos (aprov/{id}.vf) dos meses: { docId: { 'pid|dia': {...} } }
export async function valFotosPeriodo(conj, _meses) { return S[conj].vfotos || {}; }
export async function semanasPeriodo(conj, meses) { return Object.fromEntries(Object.entries(S[conj].semanas).filter(([, w]) => meses.includes(w.mes))); }
const pausa = () => new Promise(r => setTimeout(r, 30));
const acharEv = id => { const e = EV.find(x => x.id === id); if (!e) throw new Error('Foto não encontrada: ' + id); return e; };
export async function marcarExportadas(conj, itens, lote) { await pausa(); for (const x of itens) Object.assign(acharEv(x.id), { exportadoEm: new Date(), exportLote: lote, exportConf: x.conf }); changed(); }
export async function moverLixeira(conj, ids) { await pausa(); for (const id of ids) { const e = acharEv(id); if (!e.exportadoEm) throw new Error('Só foto exportada vai para a lixeira'); e.lixeiraEm = new Date(); } changed(); }
export async function restaurarLixeira(conj, ids) { await pausa(); for (const id of ids) { const e = acharEv(id); if (e.removidaEm) throw new Error('Foto já apagada'); e.lixeiraEm = null; } changed(); }
export async function apagarDefinitivo(conj, ids) { await pausa(); for (const id of ids) { const e = acharEv(id); if (!e.lixeiraEm) throw new Error('Só foto da lixeira é apagada'); delete e.dados; e.removidaEm = new Date(); } changed(); }
export function apontarComFotos(docId, changes, fotos) {
  const k = setDaArea((fotos[0] && fotos[0].meta.area) || '') || cur; const w = S[k].semanas[docId];
  for (const c of changes) { w.s[c.pid] = c.str; const mk = c.pid + '|' + c.k; if (c.motivo) w.m[mk] = c.motivo; else delete w.m[mk]; }
  w.ft = w.ft || {}; const ids = [];
  for (const f of fotos) {
    const id = 'ev' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    EV.push({ ...f.meta, id, por: me.uid, porNome: me.nome, at: new Date(), dados: f.dados }); ids.push(id);
    for (const [key, n] of Object.entries(incrementosFt(f.meta.refs, 1))) w.ft[key] = (w.ft[key] || 0) + n;
  }
  Object.assign(w, toLocal(docId, w)); changed();
  return ids;
}
export async function salvarItemQZ(tipo, nome) { cache.qzListas = cache.qzListas || {}; const l = cache.qzListas[tipo] = cache.qzListas[tipo] || []; if (!l.includes(nome)) l.push(nome); changed(); }
export function salvarQuedaZero(docId, area, key, v, fotos = []) {
  const w = S[setDaArea(area || '') || cur].semanas[docId]; if (!w) return;
  w.qz = w.qz || {}; if (v) w.qz[key] = v; else delete w.qz[key];
  for (const f of fotos) EV.push({ ...f.meta, id: 'ev' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), por: me.uid, porNome: me.nome, at: new Date(), dados: f.dados });
  Object.assign(w, toLocal(docId, w)); changed();
}
export async function apagarFotosQZ(docId, area, key, fotos, apagarLanc = false) {
  await pausa(); const w = S[setDaArea(area || '') || cur].semanas[docId];
  for (const f of fotos) { const i = EV.findIndex(x => x.id === f.id); if (i >= 0) EV.splice(i, 1); }
  if (w && w.qz && w.qz[key]) { if (apagarLanc) delete w.qz[key]; else w.qz[key].f = Math.max(0, (w.qz[key].f || 0) - fotos.length); Object.assign(w, toLocal(docId, w)); }
  changed();
}
// Melhorias (como no data.js).
export function salvarMelhoria(docId, area, key, v, fotos = []) {
  const w = S[setDaArea(area || '') || cur].semanas[docId]; if (!w) return;
  w.ml = w.ml || {}; if (v) w.ml[key] = v; else delete w.ml[key];
  for (const f of fotos) EV.push({ ...f.meta, id: 'ev' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), por: me.uid, porNome: me.nome, at: new Date(), dados: f.dados });
  Object.assign(w, toLocal(docId, w)); changed();
}
export async function apagarFotosML(docId, area, key, fotos, apagarReg = false) {
  await pausa(); const w = S[setDaArea(area || '') || cur].semanas[docId];
  for (const f of fotos) { const i = EV.findIndex(x => x.id === f.id); if (i >= 0) EV.splice(i, 1); }
  if (w && w.ml && w.ml[key]) { if (apagarReg) delete w.ml[key]; else w.ml[key].f = Math.max(0, (w.ml[key].f || 0) - fotos.length); Object.assign(w, toLocal(docId, w)); }
  changed();
}
// Fotos das OMs (como no data.js).
export async function listarFotosOM(conj, omId) { return EV.filter(e => e.pid === 'OM-' + omId && (!e.lixeiraEm || e.removidaEm)).map(leve).sort((a, b) => a.at - b.at); }
export async function salvarFotosOM(conj, fotos) { await pausa(); for (const f of fotos) EV.push({ ...f.meta, id: 'ev' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), por: me.uid, porNome: me.nome, at: new Date(), dados: f.dados }); changed(); }
export async function apagarFotoOM(conj, f) { await pausa(); const i = EV.findIndex(x => x.id === f.id); if (i >= 0) EV.splice(i, 1); changed(); }
// Executante (telas/exec-fotos.js): a semana e o plano da área e as fotos que ele mandou no dia.
export async function execDia(conj, area, ini) { const st = S[conj]; const w = st && st.semanas[area + '|' + ini]; return { sem: w ? { ...w, d: [...w.d], ft: { ...(w.ft || {}) } } : null, plano: (st && st.plano[area]) || [] }; }
export async function execMinhasFotos(conj, dia) { return EV.filter(e => e.por === me.uid && e.dia === dia).map(e => ({ ...e })); }
export async function apagarFotoAtividade(f) {
  await pausa(); const i = EV.findIndex(x => x.id === f.id); if (i < 0) throw new Error('Foto não encontrada');
  const e = EV[i]; EV.splice(i, 1);
  const k = conjDe(e); const w = S[k] && S[k].semanas[e.semana];
  if (w && w.ft) { for (const [key, n] of Object.entries(incrementosFt(e.refs || [], 1))) w.ft[key] = Math.max(0, (w.ft[key] || 0) - n); Object.assign(w, toLocal(e.semana, w)); }
  changed();
}
// Para os testes da tela (Playwright) conferirem o que foi gravado: tamanhos da foto e da miniatura.
export const _fotosGravadas = () => EV.filter(e => !e.demo).map(e => ({ id: e.id, refs: e.refs, bytes: e.bytes, w: e.w, h: e.h, sha: e.sha, thumbCar: (e.thumb || '').length, dadosCar: (e.dados || '').length, dia: e.dia, rota: e.rota, sit: e.sit }));
export async function ajustarRefsFoto(id, refs) { const e = EV.find(x => x.id === id); if (e) { e.refs = [...refs]; changed(); } }

// ---------- Gestão (demonstração) ----------
const gch = () => { cache.gVersao++; changed(); };
const gid = () => 'g' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
export async function gImportar() { /* a demonstração já começa com a planilha */ }
export async function gSeniorAplicado() { if (cache.g.senior) { cache.g.senior.aplicadoEm = new Date(); cache.g.senior.aplicadoPor = me.nome; } changed(); }
// Demonstração da ponte com o Senior: simula uma leitura feita hoje às 06:00, com algumas mudanças.
async function seniorExemplo() {
  try {
    const s = await seed_('seed-efetivo.json');
    const registros = s.linhas.map(l => ({ mat: l[0], nome: l[1], funcao: l[2], area: l[3], rota: l[4], regime: l[5], turma: l[6], lider: l[7], adm: l[8] }));
    registros[0] = { ...registros[0], funcao: 'EXECUTOR II' };
    registros.push({ mat: '9001', nome: 'COLABORADOR NOVO DO SENIOR', funcao: 'AJUDANTE', area: 'Coqueria - Bateria', rota: 'Coqueria - Bateria 2', regime: 'Adm', turma: 'ADM', adm: new Date().toISOString().slice(0, 10) });
    const d = new Date(); d.setHours(6, 0, 0, 0);
    cache.g.senior = { estado: 'ok', modo: 'demonstração', total: registros.length, registros, recebidoEm: d, aplicadoEm: null, avisos: [] };
  } catch (e) { cache.g.senior = null; }
}
export async function gImportarOcorrencias(lista) { cache.g.ocorr = [...cache.g.ocorr, ...lista.map(o => ({ assinadoEm: null, testemunha: '', ...o, id: gid(), metodo: o.status === 'pendente' ? null : 'importado', assinaturaId: null }))]; gch(); }
// Histórico das fichas (linha do tempo): o mesmo cálculo do banco (contas/colab-rh.js › mudancasFichas), em memória.
const fhMock = [];
function fichaHistMock(antes, depois, ori, extra, just, pronta) {
  const l = pronta || mudancasFichas(antes, depois);
  for (const [m, mud] of Object.entries(extra || {})) { if (!mud || !mud.length) continue; const x = l.find(y => y.mat === String(m)); if (x) x.mud = [...x.mud, ...mud.filter(a => !x.mud.some(b => b.c === a.c))]; else l.push({ mat: String(m), pessoa: '', mud }); }
  for (const x of l) if (x.mat && x.mud.length) fhMock.push({ id: 'fh' + fhMock.length, at: new Date(), uid: me ? me.uid : '', nome: me ? me.nome : '', mat: String(x.mat), pessoa: x.pessoa, ori: ori || '', mud: x.mud, ...(just ? { just } : {}) });
}
// Exemplos para o ?demo: a 1ª ficha aberta ganha algumas alterações antigas (troca de função, de líder e de rota).
function fhExemplos(mat) {
  if (fhMock.some(x => x.ex)) return;
  const d = n => { const x = new Date(); x.setDate(x.getDate() - n); x.setHours(9, 12, 0, 0); return x; };
  fhMock.push({ id: 'fhx1', ex: true, at: d(40), nome: 'Administrador Demo', mat, ori: 'RH › Colaboradores', mud: [{ c: 'funcao', de: 'AJUDANTE', para: 'EXECUTANTE' }] });
  fhMock.push({ id: 'fhx2', ex: true, at: d(21), nome: 'Assistente RH Demo', mat, ori: 'Troca de líder', mud: [{ c: 'lider', de: 'LÍDER ANTIGO', para: 'LÍDER NOVO' }] });
  fhMock.push({ id: 'fhx3', ex: true, at: d(6), nome: 'Administrador Demo', mat, ori: 'Gestão › Efetivo', mud: [{ c: 'rota', de: 'ROTA 1', para: 'ROTA 2' }, { c: 'regime', de: 'ADMINISTRATIVO', para: 'TURNO' }] });
}
export async function fichaHistDe(mat) {
  fhExemplos(String(mat)); // a 1ª ficha aberta na demonstração ganha os exemplos
  return fhMock.filter(x => x.mat === String(mat)).sort((a, b) => b.at - a.at);
}
export async function gSalvarColabs(itens, op = {}) { fichaHistMock(op.antes || cache.g.colabs, itens, op.ori || 'Gestão › Efetivo', op.extra, op.just); cache.g.colabs = itens; gch(); }
export async function rhSalvarFicha(n, _a, op = {}) { const l = (cache.g.colabs || []).slice(); const o = l.find(c => String(c.mat) === String(n.mat)); fichaHistMock(o ? [o] : [], [n], op.ori || 'RH › Colaboradores', op.extra, op.just); const i = l.findIndex(c => String(c.mat) === String(n.mat)); if (i >= 0) l[i] = n; else l.push(n); cache.g.colabs = l.sort((x, y) => String(x.nome).localeCompare(String(y.nome))); gch(); }
// RH › Colaboradores (RH · Administrativo, formulário completo): na demonstração tudo já está na memória.
export async function rhSalvarVarias(itens, op = {}) { const m = new Map(itens.map(c => [String(c.mat), c])); const an = (cache.g.colabs || []).filter(c => m.has(String(c.mat))); fichaHistMock(an, an.map(c => m.get(String(c.mat))), op.ori || 'RH › Colaboradores', op.extra, op.just); cache.g.colabs = (cache.g.colabs || []).map(c => m.get(String(c.mat)) || c); gch(); }
export async function rhExcluirFicha(mat) { const o = (cache.g.colabs || []).find(c => String(c.mat) === String(mat)); if (o) fichaHistMock([o], [], 'RH › Colaboradores'); cache.g.colabs = (cache.g.colabs || []).filter(c => String(c.mat) !== String(mat)); gch(); }
export const rhCompletoPronto = () => !!cache.adm.rhLoaded;
export async function gSalvarConfig(patch) { cache.g.config = { ...cache.g.config, ...patch }; gch(); }
export async function gAtualizarOcorrencia(id, patch) { cache.g.ocorr = cache.g.ocorr.map(o => (o.id === id ? { ...o, ...patch } : o)); gch(); }
export function gNovaOcorrencia(o) { const x = { id: gid(), ...o, assinadoEm: null, assinaturaId: null, metodo: null, testemunha: '' }; cache.g.ocorr = [...cache.g.ocorr, x]; gch(); return x; }
export async function gExcluirOcorrencias(ids) { const s = new Set(ids); cache.g.ocorr = cache.g.ocorr.filter(o => !s.has(o.id)); gch(); }
export function gExcluirOcorrencia(id) { cache.g.ocorr = cache.g.ocorr.filter(o => o.id !== id); gch(); }
export function gAssinar(a) {
  const id = gid(); cache.gAssin[id] = { ...a, por: me.uid, porNome: me.nome };
  cache.g.ocorr = cache.g.ocorr.map(o => (a.ocorrIds.includes(o.id) ? { ...o, status: a.metodo === 'recusa' ? 'recusada' : 'assinada', assinadoEm: a.metodo === 'recusa' ? null : a.em, assinaturaId: id, metodo: a.metodo, testemunha: (a.testemunhas || []).join(' e ') } : o));
  gch(); return id;
}
export async function gAbrirAssinatura(id) { return cache.gAssin[id] || null; }
export function gCarregarAssin() { /* já está em memória */ }

// ---------- Operação / equipamentos (demonstração) ----------
async function carregarE(salvo) {
  let e = salvo;
  if (!e || !e.config) {
    const s = await seed_('seed-equip.json'); let n = 0;
    const id = () => 'e' + (n++).toString(36);
    e = { config: s.config, cad: { operadores: s.operadores, frota: s.frota }, lanc: s.lanc.map(x => ({ id: id(), ...x, mes: x.data.slice(0, 7) })), par: s.paradas.map(x => ({ id: id(), ...x, mes: x.data.slice(0, 7) })), insp: [], aval: s.aval || {} };
  }
  e.cad = { ...e.cad, operadores: (e.cad.operadores || []).filter(o => !/^SITUA[ÇC][ÃA]O:/i.test(o.nome || '')) };
  // Demonstração: cada equipamento trabalha sempre no mesmo local (área das Atividades), para a frota por área ter o que mostrar.
  { const h = t => [...t].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7); for (const l of e.lanc) if (!l.setor) { const as = SETS[/BATERIA/i.test(l.area || '') ? 'bateria' : 'patio'].areas; l.setor = as[h(l.eq) % as.length]; } }
  // Demonstração: os 3 primeiros equipamentos com revisão a cada 250, 120 e 60 h, desde o começo dos lançamentos.
  { const d0 = e.lanc.map(l => l.data).sort()[0] || ''; e.cad = { ...e.cad, frota: (e.cad.frota || []).map((f, i) => (i < 3 ? { ...f, rev: { cada: [250, 120, 60][i], em: d0 } } : f)) }; }
  cache.e = { loaded: true, ...e, meses: new Set([...e.lanc.map(x => x.mes), new Date().toISOString().slice(0, 7)]) };
}
const ech = () => { cache.eVersao++; changed(); };
const ECOL = { lanc: 'lanc', par: 'par', insp: 'insp' };
export function eWatch(ms) { ms.forEach(m => m && cache.e.meses.add(m)); }
export function eAdd(t, o) { const id = 'e' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); cache.e[ECOL[t]] = [...cache.e[ECOL[t]], { id, ...o, mes: o.data.slice(0, 7), por: me && me.uid }]; ech(); return id; }
export function eUpd(t, id, p) { cache.e[ECOL[t]] = cache.e[ECOL[t]].map(x => (x.id === id ? { ...x, ...p, mes: (p.data || x.data).slice(0, 7) } : x)); ech(); }
export function eDel(t, id) { cache.e[ECOL[t]] = cache.e[ECOL[t]].filter(x => x.id !== id); ech(); }
export async function eSalvarConfig(p) { cache.e.config = { ...cache.e.config, ...p }; ech(); }
export async function eSalvarCad(p) { cache.e.cad = { ...cache.e.cad, ...p }; ech(); }
export async function eSalvarAval(mes, op, v) { const a = cache.e.aval[mes] || (cache.e.aval[mes] = {}); a[op] = { ...(a[op] || {}), ...v }; ech(); }
export async function eCarregarTudo() { return { lanc: cache.e.lanc, par: cache.e.par, insp: cache.e.insp }; }
export async function eImportar() { /* a demonstração já começa com a planilha */ }

// ---------- Administrativo (demonstração): folhas e férias de exemplo, ligadas às Atividades da demonstração ----------
const LSA = 'coqueria-demo-adm-v1';
cache.adm = { loaded: false, ferias: [], fLoaded: false, comps: {}, sit: { patio: {}, bateria: {}, sinter: {} }, colabs: { patio: [], bateria: [], sinter: [] }, rh: [] };
cache.feriasAtivas = []; cache.desligados = []; cache.uso = null;
// Saúde do sistema (exemplo): cópia de hoje, ensaio do dia 1º e uma cópia do mês esperando ser guardada no Drive.
{ const ha = h => new Date(Date.now() - h * 36e5).toISOString();
  cache.saude = { em: new Date(Date.now() - 2 * 36e5), problemas: [], avisos: [], backup: { ultima: ha(9), nome: 'copia-diaria-demonstracao', bytes: 3.2 * 1048576, problemas: [] },
    ensaio: { ultima: ha(24 * 21), ok: true, id: 1 }, mensal: { ultima: ha(24 * 21), ok: true, id: 2, pendentes: 1 }, cota: { lida: false, dias: [], motivo: 'plano grátis' } }; }
let admPronto = false;
const sitProxy = k => new Proxy({}, { get: (_, m) => S[k].sitByMonth[m] || {} });
const jusProxy = k => new Proxy({}, { get: (_, m) => ((S[k].sitExtra || {})[m] || {}).jus || {} });
function admPersist() { try { localStorage.setItem(LSA, JSON.stringify({ ferias: cache.adm.ferias, comps: cache.adm.comps, regras: cache.adm.regras || {} })); } catch (e) { /* sem espaço */ } }
const admCh = () => { cache.feriasAtivas = cache.adm.ferias.filter(f => f.inicio && f.termino).map(f => ({ mat: f.mat, nome: f.nome, inicio: f.inicio, termino: f.termino })); admPersist(); changed(); };
async function iniciarAdm() {
  for (const k of SET_KEYS) cache.adm.colabs[k] = Object.values(S[k].colabs).flat();
  cache.adm.sit = Object.fromEntries(SET_KEYS.map(k => [k, sitProxy(k)]));
  cache.adm.jus = Object.fromEntries(SET_KEYS.map(k => [k, jusProxy(k)]));
  // o cadastro do RH é a mesma lista das fichas (gcolab) da demonstração
  if (!Object.getOwnPropertyDescriptor(cache.adm, 'rh').get) Object.defineProperty(cache.adm, 'rh', { get: () => cache.g.colabs || [], set: () => {}, enumerable: true });
  cache.adm.rhLoaded = true;
  if (admPronto) return;
  admPronto = true;
  let salvo = null; try { salvo = JSON.parse(localStorage.getItem(LSA) || 'null'); } catch (e) { /* ignora */ }
  if (salvo && salvo.comps) Object.assign(cache.adm, { ferias: salvo.ferias || [], comps: salvo.comps, regras: salvo.regras || {} });
  else {
    try {
      const [fp, fb, fe] = await Promise.all(['seed-freq-patio.json', 'seed-freq-bateria.json', 'seed-ferias.json'].map(seed_));
      const prep = prepararImportacao({ freq: { patio: fp, bateria: fb }, ferias: fe, colabs: cache.adm.colabs, rh: cache.adm.rh });
      for (const c of prep.comps) cache.adm.comps[c.conj + '|' + c.competencia] = c;
      // presença de quem está nas Atividades: só preenche os dias vazios da demonstração
      for (const k of SET_KEYS) for (const [key, cod] of Object.entries(prep.presenca[k])) { const m = key.split('|')[1].slice(0, 7); const o = (S[k].sitByMonth[m] ||= {}); if (!o[key]) o[key] = cod; }
      cache.adm.ferias = prep.ferias.map((f, i) => ({ id: 'fe' + i, ...f }));
    } catch (e) { admPronto = false; console.warn('Demonstração sem dados do Administrativo', e); } // tenta de novo na próxima entrada
  }
  cache.adm.loaded = cache.adm.fLoaded = true;
  cache.feriasAtivas = cache.adm.ferias.filter(f => f.inicio && f.termino).map(f => ({ mat: f.mat, nome: f.nome, inicio: f.inicio, termino: f.termino }));
}
export function admWatch(conj, comp) { const k = conj + '|' + comp; if (!(k in cache.adm.comps)) cache.adm.comps[k] = null; }
export async function admSetCodigo(conj, comp, p, data, cod) {
  if (p.ativ) { const m = data.slice(0, 7); const o = (S[conj].sitByMonth[m] ||= {}); const key = p.ativ + '|' + data; if (cod) o[key] = cod; else delete o[key]; const x = (S[conj].sitExtra[m] ||= { cob: {}, he: {} }); (x.qm ||= {})[key] = marcaQuem(me && (me.nome || me.login), agoraLocal(), cod); return changed(); }
  const doc = cache.adm.comps[conj + '|' + comp]; const d = (doc.d[p.k] ||= {}); if (cod) d[data] = cod; else delete d[data]; admCh();
}
export async function admSetJus(conj, comp, p, data, val) {
  if (p.ativ) { const m = data.slice(0, 7); const x = (S[conj].sitExtra[m] ||= { cob: {}, he: {} }); const o = (x.jus ||= {}); const key = p.ativ + '|' + data; if (val) o[key] = val; else delete o[key]; return changed(); }
  const doc = cache.adm.comps[conj + '|' + comp]; const j = ((doc.jus ||= {})[p.k] ||= {}); if (val) j[data] = val; else delete j[data]; admCh();
}
export async function admSalvarComp(conj, comp, dados) { cache.adm.comps[conj + '|' + comp] = { ...(cache.adm.comps[conj + '|' + comp] || {}), ...dados, conj, competencia: comp }; admCh(); }
export async function admSalvarGrupos(conj, comp, grupos) { cache.adm.comps[conj + '|' + comp].grupos = grupos; admCh(); }
export async function feriasRegrasSalvar(r) { cache.adm.regras = { ...(cache.adm.regras || {}), ...r }; admCh(); }
export async function feriasSalvar(id, dados) { const nid = id || 'fe' + Date.now().toString(36); const i = cache.adm.ferias.findIndex(f => f.id === nid); { const a = i >= 0 ? cache.adm.ferias[i] : null, d = { ...(a || {}), ...dados }; fichaHistMock(null, null, 'Férias', null, '', [{ mat: d.mat, pessoa: d.nome, mud: mudancasFerias(a, d) }]); } if (i >= 0) cache.adm.ferias[i] = { ...cache.adm.ferias[i], ...dados }; else cache.adm.ferias.push({ id: nid, ...dados }); cache.adm.ferias = [...cache.adm.ferias]; admCh(); return nid; }
// Treinamentos de exemplo (Segurança): pessoas fictícias, com validades espalhadas em volta de hoje.
cache.treinos = []; cache.tLoaded = false;
function treinosExemplo() {
  if (cache.tLoaded) return; const hoje = today();
  let ps = ((cache.g && cache.g.colabs) || []).filter(c => c.nome).slice(0, 14);
  if (!ps.length) ps = ['ANA SOUZA', 'BRUNO LIMA', 'CARLA DIAS', 'DIEGO REIS', 'EDSON ROCHA', 'FABIO NUNES', 'GABRIEL MOTA', 'HELENA CRUZ', 'IGOR PAIVA', 'JULIA PRADO', 'KAIO MELO', 'LUCAS VAZ', 'MARCOS LIMA', 'NINA ROCHA'].map((nome, i) => ({ nome, mat: String(5000 + i), area: i % 2 ? 'BATERIA' : 'PÁTIO' }));
  const desl = [-40, -5, 6, 18, 25, 60, 120, 200, 300, 15, -12, 90, 400, 33];
  // Os treinamentos da planilha de controle da empresa: alguns feitos, alguns 'não se aplica', um pendente.
  const tipos = ['NR 35 TRABALHO EM ALTURA', 'NR 33 ESPAÇO CONFINADO', 'BENZENO (PPEOB)', 'PINE', 'GASES SIDERÚRGICOS', 'ASO'], meses = [24, 12, 24, 24, 36, 12];
  cache.treinos = ps.flatMap((c, i) => {
    const conj = i % 2 ? 'bateria' : 'patio', ars = conj === 'bateria' ? ['BATERIA 1', 'BATERIA 2', 'TRILHO', 'CDQ'] : ['RECEBIMENTO', 'FINAL DO PÁTIO', 'PREPARAÇÃO', 'TRATAMENTO DE COQUE'];
    const p = { mat: c.mat || '', nome: c.nome, conj, area: ars[(i >> 1) % 4], turno: i % 3 ? 'Adm' : 'Turno', funcao: i % 4 ? 'AJUDANTE' : 'OPERADOR DE PROCESSOS', admissao: add(hoje, -400 - i * 90) };
    const naTipos = tipos.filter((_, j) => (i + j) % 7 === 5);
    return (naTipos.length ? [{ id: 'trna' + i, ...p, tipo: 'NÃO SE APLICA', naTipos, realizado: null, validade: null, obs: '' }] : []).concat(tipos.flatMap((tipo, j) => {
      const id = 'tr' + i + '_' + j, k = (i + j) % 7;
      if (k === 6 || k === 5) return [];
      if (i === 3 && j === 2) return [{ id, ...p, tipo, realizado: null, validade: null, obs: 'INAPTO' }];
      const venc = add(hoje, desl[(i + j) % 14]);
      return [{ id, ...p, tipo, realizado: add(venc, -meses[j] * 30), validade: venc, obs: '' }];
    }));
  });
  cache.tLoaded = true;
}
export async function treinoSalvar(id, dados) { treinosExemplo(); const nid = id || 'tr' + Date.now().toString(36); const i = cache.treinos.findIndex(t => t.id === nid); if (i >= 0) cache.treinos[i] = { ...cache.treinos[i], ...dados }; else cache.treinos.push({ id: nid, ...dados }); changed(); return nid; }
export function treinoExcluir(id) { cache.treinos = cache.treinos.filter(t => t.id !== id); changed(); }
export async function treinosImportar(itens) {
  treinosExemplo();
  itens.forEach((t, i) => { const { id, ...d } = t; const j = id ? cache.treinos.findIndex(x => x.id === id) : -1; if (j >= 0) cache.treinos[j] = { ...cache.treinos[j], ...d }; else cache.treinos.push({ id: 'ti' + Date.now().toString(36) + i, ...d }); });
  changed();
}
export function treinosCarregar() { treinosExemplo(); }
export function feriasExcluir(id) { const a = cache.adm.ferias.find(f => f.id === id); if (a) fichaHistMock(null, null, 'Férias', null, '', [{ mat: a.mat, pessoa: a.nome, mud: mudancasFerias(a, null) }]); cache.adm.ferias = cache.adm.ferias.filter(f => f.id !== id); admCh(); }
export async function admImportar({ comps, presenca, ferias, substituirFerias }) {
  for (const { un, ...c } of comps) { const id = c.conj + '|' + c.competencia; cache.adm.comps[id] = un ? juntarFolha(cache.adm.comps[id] || null, c, un, cache.adm.rh || []) : c; }
  let n = 0;
  for (const k of Object.keys(presenca || {})) for (const [key, cod] of Object.entries(presenca[k])) { const m = key.split('|')[1].slice(0, 7); const o = (S[k].sitByMonth[m] ||= {}); if (!o[key]) { o[key] = cod; n++; } }
  if (ferias) cache.adm.ferias = [...(substituirFerias ? [] : cache.adm.ferias), ...ferias.map((f, i) => ({ id: 'fi' + Date.now().toString(36) + i, ...f }))];
  admCh(); return n;
}

// Equipe e frota (Operação) lê a mesma folha e a mesma presença do dia
Object.defineProperty(cache, 'eqFreq', { get: () => ({ comps: cache.adm.comps, sit: { patio: S.patio.sitByMonth, bateria: S.bateria.sitByMonth }, v: versao }), enumerable: false });
export function eqFreqWatch() { /* tudo já está em memória */ }
// Hora extra lançada na Operação: na demonstração vem dos lançamentos que já estão em memória.
export function heOpWatch(ym) {
  cache.heOp = cache.heOp || {};
  const l = (cache.e.lanc || []).filter(x => x.data && x.data.slice(0, 7) === ym && ['HORA EXTRA', 'HE NOTURNA'].includes(x.status) && x.op)
    .map(x => ({ data: x.data, op: x.op, eq: x.eq || '', status: x.status, he: +x.he || 0, ini: x.ini || '', fim: x.fim || '' }));
  const sig = l.length + '|' + l.map(x => x.data + x.op).join(); if (cache.heOp[ym] && cache.heOp[ym]._sig === sig) return;
  l._sig = sig; cache.heOp[ym] = l; cache.heOpV = (cache.heOpV || 0) + 1;
}

// ---------- Segurança (demonstração) ----------
// Registros de exemplo com os nomes fictícios da demonstração e fotos desenhadas na hora (cor lisa com texto).
// Cada pessoa vê só o que as regras deixariam ver (veRegSeg), como no banco de verdade.
const LSS = 'coqueria-demo-seg-v1';
let SEG = null, segVer = 0, segMemo = { k: '', v: null };
function segPersist() {
  try { localStorage.setItem(LSS, JSON.stringify(SEG)); }
  catch (e) { try { localStorage.setItem(LSS, JSON.stringify({ ...SEG, fotos: Object.fromEntries(Object.entries(SEG.fotos).map(([k, f]) => [k, { ...f, dados: f.mini }])) })); } catch (e2) { /* sem espaço: fica só nesta aba */ } }
}
const segCh = () => { segVer++; segPersist(); changed(); };
function fotoExemplo(txt, cor, w, h, q) {
  try {
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d');
    g.fillStyle = cor; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,.9)'; g.font = `700 ${Math.round(h / 9)}px system-ui,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('FOTO DE EXEMPLO', w / 2, h / 2 - h / 12); g.font = `600 ${Math.round(h / 13)}px system-ui,sans-serif`; g.fillText(txt, w / 2, h / 2 + h / 10);
    return cv.toDataURL('image/jpeg', q);
  } catch (e) { return ''; }
}
function segExemplo() {
  const hoje = today();
  const dia = n => add(hoje, -n); const ms = (d, h = 9) => new Date(`${d}T${String(h).padStart(2, '0')}:20:00`).getTime();
  const fotos = {}; let nf = 0;
  const CORES = ['#5b6b7a', '#7a5b3a', '#3a6b5b', '#6b3a5b', '#4a4a8a'];
  const nova = (reg, col, autor, area, conj, m, txt, tipo = 'antes') => { const id = 'sf' + (nf++); const cor = CORES[nf % CORES.length]; fotos[id] = { reg, col, tipo, mini: fotoExemplo(txt, cor, 160, 120, 0.6), dados: fotoExemplo(txt, cor, 640, 480, 0.7), ordem: 0, autor, por: autor, conj, area, mes: m }; return id; };
  const TEC = { por: 'segr', porNome: 'Técnico de Segurança', resp: 'TÉCNICO DE SEGURANÇA', mat: '90001' };
  const SUP = { por: 'segt', porNome: 'Supervisor da Preparação (Segurança)', resp: 'SUPERVISOR DA PREPARAÇÃO', mat: '90002' };
  const PAT = { area: 'PÁTIO DE CARVÃO', conj: 'patio' }, BAT = { area: 'BATERIA', conj: 'bateria' };
  const inter = [
    [1, PAT, TEC, 'CORREIA C5613A', 'ROTINA', '', ['EPI'], 'Colaborador sem protetor auricular perto da correia.', 'Orientado e protetor entregue na hora.'],
    [2, BAT, TEC, 'TOPO DA BATERIA 1', 'ROTINA', 'Queda de mesmo nível', ['ARRUMAÇÃO E LIMPEZA', 'ISOLAMENTO DE ÁREA'], 'Mangueira solta no caminho e área sem isolamento.', 'Mangueira recolhida e área isolada com fita.'],
    [3, PAT, SUP, 'PREPARAÇÃO - PENEIRAS', 'PARADA', 'Prensamento de mãos', ['FERRAMENTAS MANUAIS'], 'Ferramenta improvisada para destravar a peneira.', 'Troca pela ferramenta certa.'],
    [5, PAT, TEC, 'RECEBIMENTO - MOEGA', 'ROTINA', '', [], 'Interação sobre uso correto do cinto na escada.', ''],
    [6, BAT, SUP, 'CDQ', 'PARADA', 'Gás', ['GÁS', 'ESPAÇO CONFINADO'], 'Entrada sem medição de gás registrada.', 'Atividade parada até a medição.'],
    [9, BAT, TEC, 'TRILHO', 'ROTINA', 'Atropelamento', ['SEGURANÇA EM TRILHOS', 'CELULAR'], 'Pedestre usando celular ao cruzar o trilho.', 'Conversa sobre a regra de ouro.'],
    [33, PAT, TEC, 'FINAL DO PÁTIO', 'ROTINA', '', ['EPI', 'OUTROS'], 'Óculos riscado em uso.', 'Óculos trocado.', 'ÓCULOS DANIFICADO'],
    [40, BAT, SUP, 'BATERIA 2', 'ROTINA', '', ['ADORNOS'], 'Colaborador com anel na área de máquinas.', 'Anel retirado.']
  ].map(([n, A, P, local, tipoAtiv, risco, desvios, desc, acao, outro], i) => { const id = 'si' + i; const data = dia(n); return { id, data, mes: data.slice(0, 7), ...A, local, tipoAtiv, risco, desvios, desvioOutro: outro || '', desc, acao, resp: P.resp, mat: P.mat, fotos: [nova(id, 'seginter', P.por, A.area, A.conj, data.slice(0, 7), 'Interação ' + (i + 1))], minis: [], por: P.por, porNome: P.porNome, em: ms(data, 8 + i % 6) }; });
  const h = (d, n, t) => ({ em: new Date(ms(d, 10 + n)).toISOString(), por: 'segt', nome: 'Supervisor da Preparação (Segurança)', t });
  const anom = [
    [1, PAT, TEC, 'aberta', null, 'CORREIA C5613A', 'Proteção da polia de retorno solta.', 'Prensamento de membros.', 'Área isolada.', 'Fixação vibrou com o uso.', 'Incluir a proteção na inspeção semanal.'],
    [5, PAT, TEC, 'tratamento', { resp: 'Supervisor da Preparação (Segurança)', respUid: 'segt', prazo: dia(1), coment: 'Pedido de compra do guarda-corpo aberto.' }, 'PREPARAÇÃO - PASSARELA', 'Guarda-corpo da passarela com corrosão.', 'Queda de altura.', 'Passarela interditada.', 'Corrosão por umidade.', 'Trocar o trecho e pintar.'],
    [3, BAT, SUP, 'tratamento', { resp: 'Técnico de Segurança', respUid: 'segr', prazo: add(hoje, 1), coment: 'Manutenção programada.' }, 'BATERIA 1 - PORTA 12', 'Vazamento de gás pela porta do forno.', 'Intoxicação.', 'Área sinalizada.', 'Vedação gasta.', 'Trocar a vedação na próxima parada.'],
    [20, PAT, TEC, 'concluida', { resp: 'Supervisor da Preparação (Segurança)', respUid: 'segt', prazo: dia(15), coment: 'Extintor recarregado e lacrado.' }, 'RECEBIMENTO', 'Extintor vencido no posto.', 'Sem combate a princípio de incêndio.', 'Extintor reserva colocado.', 'Falta de controle de validade.', 'Controle mensal dos extintores.', 18],
    [4, BAT, SUP, 'concluida', { resp: 'Técnico de Segurança', respUid: 'segr', prazo: dia(1), coment: 'Sinalização refeita.' }, 'TRILHO', 'Sinalização do cruzamento apagada.', 'Atropelamento.', 'Cones colocados.', 'Desgaste da pintura.', 'Repintar a cada 6 meses.', 2],
    [0, BAT, SUP, 'aberta', null, 'CDQ', 'Detector de gás sem bateria.', 'Exposição a gás sem alarme.', 'Detector reserva entregue.', 'Sem rotina de troca.', 'Checklist de pré-uso do detector.']
  ].map(([n, A, P, status, trat, local, desc, conseq, acao, causas, sugest, concl], i) => {
    const id = 'sa' + i; const data = dia(n); const m = data.slice(0, 7);
    const a = { id, data, hora: `${String(7 + i).padStart(2, '0')}:30`, mes: m, ...A, local, regime: i % 2 ? 'TURNO' : 'ADM', desc, conseq, acao, causas, sugest, comunic: P.resp, mat: P.mat, fotos: [nova(id, 'seganom', P.por, A.area, A.conj, m, 'Anomalia ' + (i + 1))], minis: [], por: P.por, porNome: P.porNome, em: ms(data, 7 + i), status };
    if (trat) { a.trat = { ...trat, hist: [h(data, 1, 'Responsável: ' + trat.resp), h(data, 2, 'Situação: Aberta → Em tratamento')] }; }
    if (status === 'concluida') { const fd = nova(id, 'seganom', P.por, A.area, A.conj, m, 'Depois ' + (i + 1), 'depois'); const cd = dia(concl); a.trat.fotoDepois = fd; a.trat.miniDepois = fotos[fd].mini; a.conclEm = new Date(ms(cd, 15)).toISOString(); a.trat.hist.push({ ...h(cd, 5, 'Situação: Em tratamento → Concluída') }); }
    return a;
  });
  for (const r of [...inter, ...anom]) r.minis = r.fotos.map(f => fotos[f].mini);
  return { cfg: null, inter, anom, fotos };
}
// Cartões Amarelos de exemplo (sem fotos): dois esperando validação e um validado pelo líder imediato.
function cartoesExemplo() {
  const hoje = today(); const dia = n => add(hoje, -n); const ms = (d, h = 9) => new Date(`${d}T${String(h).padStart(2, '0')}:40:00`).getTime();
  const PAT = { area: 'PÁTIO DE CARVÃO', conj: 'patio' }, BAT = { area: 'BATERIA', conj: 'bateria' };
  return [
    [0, PAT, ['O AMBIENTE ESTÁ SEGURO?'], 'Correia rodando sem a proteção da polia durante a limpeza.', 'Parar e bloquear a correia antes de limpar, com a proteção no lugar.', 'COLABORADOR DE EXEMPLO 1', '10101', null],
    [2, BAT, ['OS RECURSOS ESTÃO SUFICIENTES E ADEQUADOS?'], 'Sem detector de gás para entrar no porão da bateria.', 'Pegar o detector reserva no almoxarifado e medir antes de entrar.', 'COLABORADOR DE EXEMPLO 2', '10102', null],
    [6, PAT, ['ME SINTO EM CONDIÇÕES PARA A TAREFA?', 'O AMBIENTE ESTÁ SEGURO?'], 'Tarefa em altura sem o treinamento NR-35 em dia.', 'Fazer com quem tem o NR-35 válido e cinto de segurança.', 'COLABORADOR DE EXEMPLO 3', '10103', { tipo: 'lider', nome: 'SUPERVISOR DA PREPARAÇÃO', mat: '90002', uid: 'segt' }]
  ].map(([n, A, faltou, motivo, comoSeguro, comunic, mat, valid], i) => {
    const data = dia(n); const c = { id: 'sc' + i, data, mes: data.slice(0, 7), ...A, faltou, motivo, comoSeguro, comunic, mat, fotos: [], minis: [], por: 'segr', porNome: 'Técnico de Segurança', em: ms(data, 8 + i), status: valid ? 'validado' : 'pendente' };
    if (valid) c.valid = { ...valid, em: new Date(ms(data, 11)).toISOString() };
    return c;
  });
}
// Inspeções de exemplo: algumas no mês, uma com item Não OK que virou a anomalia de exemplo do guarda-corpo.
function inspExemplo() {
  const hoje = today(); const dia = n => add(hoje, -n); const ms = (d, h = 9) => new Date(`${d}T${String(h).padStart(2, '0')}:10:00`).getTime();
  const TEC = { por: 'segr', porNome: 'Técnico de Segurança' };
  const PAT = { area: 'PÁTIO DE CARVÃO', conj: 'patio' }, BAT = { area: 'BATERIA', conj: 'bateria' };
  const it = (tipo, rs, obs = {}) => TIPOS_INSP[tipo].itens.map((t, k) => ({ t, r: rs[k], obs: obs[k] || '' }));
  const l = [
    [1, 's5', PAT, 'PREPARAÇÃO - PENEIRAS', ['ok', 'ok', 'no', 'ok', 'ok'], { 2: 'Dreno da peneira 2 com acúmulo de material' }],
    [2, 'seg', BAT, 'TOPO DA BATERIA 1', ['ok', 'ok', 'ok', 'ok', 'na'], {}],
    [4, 'area', PAT, 'CORREIA C5613A', ['no', 'ok', 'ok', 'ok', 'ok'], { 0: 'Material acumulado embaixo da correia' }],
    [8, 's5', BAT, 'CDQ', ['ok', 'ok', 'ok', 'ok', 'ok'], {}]
  ];
  return l.map(([n, tipo, A, local, rs, obs], i) => { const data = dia(n); const itens = it(tipo, rs, obs); return { id: 'sp' + i, tipo, data, mes: data.slice(0, 7), ...A, local, itens, nota: notaInsp(itens), obs: '', ...TEC, em: ms(data, 8 + i) }; });
}
// O que a pessoa lê da Segurança: o que a Segurança dá a ela e, nos Indicadores, os registros dos conjuntos do escopo.
// Cartão de Segurança (demonstração): 3 cartões de exemplo (nomes fictícios) e rascunhos esperando conferência.
const CARTOES_DEMO = { demoabcdefg2: { n: 'Carlos', conj: 'patio' }, demoabcdefg3: { n: 'Rafael', conj: 'patio' }, demoabcdefg4: { n: 'Marcos', conj: 'bateria' } };
function cartExemplo() {
  const h = today(); const ont = add(h, -1); const ms = (d, hh) => new Date(`${d}T${hh}:00`).getTime();
  return [
    { id: 'sk1', cod: 'demoabcdefg2', n: 'Carlos', tipo: 'cartao', conj: 'patio', data: h, mes: h.slice(0, 7), hora: '08:10', area: 'PÁTIO DE CARVÃO', local: 'CORREIA C5613A', desc: 'Parei a limpeza da correia porque o bloqueio não estava feito.', extra: 'Pedir o bloqueio ao eletricista antes de começar.', st: 'pendente', nf: 0, por: '', em: ms(h, '08:10') },
    { id: 'sk2', cod: 'demoabcdefg3', n: 'Rafael', tipo: 'anom', conj: 'patio', data: ont, mes: ont.slice(0, 7), hora: '14:30', area: 'PÁTIO DE CARVÃO', local: 'PREPARAÇÃO - PENEIRAS', desc: 'Guarda-corpo solto perto da peneira 2.', extra: 'Alguém pode cair.', st: 'pendente', nf: 0, por: '', em: ms(ont, '14:30') },
    { id: 'sk3', cod: 'demoabcdefg2', n: 'Carlos', tipo: 'evv', conj: 'patio', data: ont, mes: ont.slice(0, 7), hora: '10:05', area: '', local: '', desc: 'Isolou a área antes de lavar o piso, sem ninguém pedir.', extra: '', cat: 'Fez o bloqueio ou o isolamento', ac: 'demoabcdefg3', an: 'Rafael', st: 'pendente', nf: 0, por: '', em: ms(ont, '10:05') }
  ];
}
const LSC = 'coqueria-demo-cartao-v1';
function cartaoDemo() {
  let x; try { x = JSON.parse(localStorage.getItem(LSC) || 'null'); } catch (e) { x = null; }
  if (!x || !x.pub) x = { pub: Object.fromEntries(Object.entries(CARTOES_DEMO).map(([k, v]) => [k, { ...v, s: false, a: true }])), pin: {} };
  return x;
}
const cartaoGuardar = x => { try { localStorage.setItem(LSC, JSON.stringify(x)); } catch (e) { /* sem espaço */ } };
const segcartFotos = new Map();
// Busca do cartão único: no modo demonstração, matrículas 1001 a 1003 e os nomes completos abaixo.
const BUSCA_DEMO = { demoabcdefg2: ['1001', 'CARLOS LIMA BATISTA'], demoabcdefg3: ['1002', 'RAFAEL NUNES ANDRADE'], demoabcdefg4: ['1003', 'MARCOS ALVES DUARTE'] };
export async function cartaoBusca(id) {
  const x = cartaoDemo(); if (x.idx && id in x.idx) return x.idx[id];
  for (const [cod, ks] of Object.entries(BUSCA_DEMO)) for (const k of ks) if (await idBuscaCS(chaveBuscaCS(k)) === id) return cod;
  return undefined;
}
export async function cartaoIndice(lista) { const x = cartaoDemo(); x.idx ||= {}; for (const e of lista) x.idx[e.id] = e.c; cartaoGuardar(x); }
export async function cartaoPub(cod) { return cartaoDemo().pub[cod] || null; }
// Tentativas como no banco (segtent/segabre): até 20 por dia, uma a cada 10 s; a sessão vale 15 min com a senha certa.
const negado = () => Object.assign(new Error('negado'), { code: 'permission-denied' });
function tentarDemo(x, cod, h, sh) {
  x.tent ||= {}; x.abre ||= {}; const t = x.tent[cod]; const dia = Math.floor(Date.now() / 86400000); const agora = Date.now();
  const n = t && t.dia === dia ? t.n + 1 : 1; if (n > 20) throw Object.assign(new Error('limite'), { code: 'limite' });
  if (t && agora - t.em < 10e3) throw negado();
  x.tent[cod] = { n, dia, em: agora }; x.abre[cod] = { ph: h, sh, em: agora };
}
const abertoDemo = (x, cod) => { const a = (x.abre || {})[cod]; return !!(a && x.pin[cod] && a.ph === x.pin[cod] && Date.now() - a.em < 15 * 60e3); };
export async function cartaoCriarSenha(cod, h, sh) {
  const x = cartaoDemo(); const p = x.pub[cod];
  if (!p || p.a === false || x.pin[cod]) throw negado();
  tentarDemo(x, cod, h, sh); x.pin[cod] = h; p.s = true; cartaoGuardar(x);
}
export async function cartaoEntrar(cod, h, sh) { const x = cartaoDemo(); tentarDemo(x, cod, h, sh); cartaoGuardar(x); return abertoDemo(x, cod); }
export async function cartaoTrocarSenha(cod, h, tk) {
  const x = cartaoDemo(); if (!abertoDemo(x, cod) || await sha256Hex(tk) !== x.abre[cod].sh || h === x.pin[cod]) throw negado();
  x.pin[cod] = h; cartaoGuardar(x);
}
export async function cartaoPainel(cod) { const x = cartaoDemo(); if (!abertoDemo(x, cod)) throw negado(); return (x.painel || {})[cod] || painelExemplo(cod); }
export async function cartaoPainelAdd(cod, item, juntar) { if (!cod) return; const x = cartaoDemo(); x.painel ||= {}; x.painel[cod] = juntar(x.painel[cod] || painelExemplo(cod), item); cartaoGuardar(x); }
// Painel de exemplo do Carlos (modo demonstração).
function painelExemplo(cod) {
  if (cod !== 'demoabcdefg2') return [];
  const h = new Date().toISOString().slice(0, 10), m = h.slice(0, 8);
  return [{ i: 'ex1', t: 'inter', r: 'fez', d: m + '02', a: 'PÁTIO DE CARVÃO', st: 'ok' }, { i: 'ex2', t: 'evv', r: 'recebeu', d: m + '03', st: 'ok', c: 'Usou o EPI certo', de: 'Rafael' },
    { i: 'ex3', t: 'anom', r: 'fez', d: m + '04', a: 'PREPARAÇÃO', st: 'recusado', m: 'Registro repetido (já estava na anomalia de ontem)' }, { i: 'ex4', t: 'evv', r: 'deu', d: m + '05', st: 'ok', c: 'Organização e 5S', de: 'Marcos' }];
}
// As mesmas conferências das regras do banco: cartão ativo, senha certa e o cartão do colega ativo.
export async function cartaoEnviar(item, foto) {
  const x = cartaoDemo(); const p = x.pub[item.cod];
  const ok = p && p.a !== false && abertoDemo(x, item.cod) && item.tk && await sha256Hex(item.tk) === x.abre[item.cod].sh && !('ph' in item) && item.conj === (p.conj || '') && (item.tipo !== 'evv' || (x.pub[item.ac] && x.pub[item.ac].a !== false && item.ac !== item.cod));
  if (!ok) throw Object.assign(new Error('negado'), { code: 'permission-denied' });
  iniciarSeg(); const id = segId('sk'); const resto = item;
  SEG.cart.push({ ...resto, id, nf: foto ? 1 : 0, por: '', em: Date.now() }); if (foto) segcartFotos.set(id, foto);
  segCh(); return id;
}
export function segCartNovo(item) { iniciarSeg(); const id = segId('sk'); SEG.cart.push({ ...item, id, por: me.uid, porNome: me.nome || me.login || '', em: Date.now() }); segCh(); return id; }
export async function segCartConferir(id, campos) { const i = SEG.cart.findIndex(x => x.id === id); if (i >= 0) { const { ph, ...r } = SEG.cart[i]; SEG.cart[i] = { ...r, ...campos, conf: { uid: me.uid, nome: me.nome || me.login || '', em: new Date().toISOString() } }; } segCh(); }
export async function segCartFoto(id) { return segcartFotos.get(id) || null; }
export function cartaoPubWatch() { const x = cartaoDemo(); cache.cartaopub = { loaded: true, d: x.pub }; }
export function cartaoGerar(cod, dados, pub, antigos = []) {
  puExemplos(); cache.crachas ||= { loaded: true, d: {} }; const x = cartaoDemo();
  for (const v of antigos) { if (cache.crachas.d[v]) cache.crachas.d[v].ativo = false; if (x.pub[v]) x.pub[v].a = false; }
  cache.crachas.d[cod] = { id: cod, ...dados, ativo: true }; x.pub[cod] = { ...pub }; cartaoGuardar(x); cache.cartaopub = { loaded: true, d: x.pub }; changed(); return Promise.resolve();
}
export function cartaoLiberar(cod, dados, pub) {
  const x = cartaoDemo(); if (cache.crachas && cache.crachas.d[cod]) Object.assign(cache.crachas.d[cod], dados);
  x.pub[cod] = { ...(x.pub[cod] || {}), ...pub }; cartaoGuardar(x); cache.cartaopub = { loaded: true, d: x.pub }; changed(); return Promise.resolve();
}
export function cartaoZerarSenha(cod) { const x = cartaoDemo(); delete x.pin[cod]; if (x.tent) delete x.tent[cod]; if (x.abre) delete x.abre[cod]; if (x.pub[cod]) x.pub[cod].s = false; cartaoGuardar(x); cache.cartaopub = { loaded: true, d: x.pub }; changed(); return Promise.resolve(); }
const veSegMock = r => veRegSeg(me, r) || conjsInd(me).includes(r.conj);
function iniciarSeg() {
  if (SEG) return;
  try { SEG = JSON.parse(localStorage.getItem(LSS) || 'null'); } catch (e) { SEG = null; }
  if (!SEG || !Array.isArray(SEG.inter)) { SEG = segExemplo(); segPersist(); }
  if (!Array.isArray(SEG.cartao)) { SEG.cartao = cartoesExemplo(); segPersist(); }
  if (!Array.isArray(SEG.insp)) { SEG.insp = inspExemplo(); segPersist(); }
  if (!Array.isArray(SEG.cart)) { SEG.cart = cartExemplo(); segPersist(); }
  segVer++;
}
Object.defineProperty(cache, 'seg', {
  get: () => {
    if (!SEG) return { on: false, loaded: false, cfg: null, cfgLoaded: false, inter: [], anom: [], cartao: [], insp: [], cart: [], meses: new Set(), v: 0 };
    const k = segVer + '|' + (me ? me.uid : '');
    if (segMemo.k !== k) segMemo = { k, v: { on: true, loaded: true, cfg: SEG.cfg, cfgLoaded: true, inter: SEG.inter.filter(veSegMock), anom: SEG.anom.filter(veSegMock), cartao: SEG.cartao.filter(veSegMock), insp: SEG.insp.filter(veSegMock), cart: (SEG.cart || []).filter(veSegMock), meses: new Set(), v: segVer } };
    return segMemo.v;
  },
  enumerable: false
});
const segId = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const segChave = col => ({ seginter: 'inter', seganom: 'anom', segcartao: 'cartao', seginsp: 'insp' }[col]);
export function segWatch() { /* tudo já está em memória */ }
export function segNovo(col, dados, fotos) {
  const id = segId({ seginter: 'si', seganom: 'sa', segcartao: 'sc' }[col]); const ids = fotos.map(() => segId('sf'));
  fotos.forEach((f, i) => { SEG.fotos[ids[i]] = { reg: id, col, tipo: 'antes', mini: f.mini, dados: f.dados, ordem: i, autor: me.uid, por: me.uid, conj: dados.conj || '', area: dados.area, mes: dados.mes }; });
  SEG[segChave(col)].push({ ...dados, id, fotos: ids, minis: fotos.map(f => f.mini), por: me.uid, porNome: me.nome || me.login || '', em: Date.now() });
  segCh(); return id;
}
export async function segEditar(col, id, patch) { const l = SEG[segChave(col)]; const i = l.findIndex(x => x.id === id); if (i >= 0) l[i] = { ...l[i], ...patch }; segCh(); }
export function segTratar(a, patch, foto) {
  const p = { ...patch };
  if (foto) { const fid = segId('sf'); SEG.fotos[fid] = { reg: a.id, col: 'seganom', tipo: 'depois', mini: foto.mini, dados: foto.dados, ordem: 0, autor: a.por, por: me.uid, conj: a.conj || '', area: a.area, mes: a.mes }; p.trat = { ...p.trat, fotoDepois: fid, miniDepois: foto.mini }; }
  const i = SEG.anom.findIndex(x => x.id === a.id); if (i >= 0) SEG.anom[i] = { ...SEG.anom[i], ...p, atualizadoPor: me.uid };
  segCh();
}
// Inspeção e as anomalias dos itens "Não OK" novos (o mesmo lote de data.js).
export function segInspSalvar(id, dados, anoms = []) {
  const iid = id || segId('sp'); const itens = dados.itens.map(i => ({ ...i })); const quem = { por: me.uid, porNome: me.nome || me.login || '' };
  for (const a of anoms) { const aid = segId('sa'); itens[a.i].anom = aid; SEG.anom.push({ ...a.dados, id: aid, insp: iid, fotos: [], minis: [], ...quem, em: Date.now() }); }
  const i = SEG.insp.findIndex(x => x.id === iid);
  if (i >= 0) SEG.insp[i] = { ...SEG.insp[i], ...dados, itens }; else SEG.insp.push({ ...dados, itens, id: iid, ...quem, em: Date.now() });
  segCh(); return iid;
}
export async function segValidar(c, patch) { const i = SEG.cartao.findIndex(x => x.id === c.id); if (i >= 0) SEG.cartao[i] = { ...SEG.cartao[i], ...patch, atualizadoPor: me.uid }; segCh(); }
export async function segFoto(id) { const f = (SEG && SEG.fotos[id]) || (SES && SES.fotos && SES.fotos[id]); return f ? f.dados : null; }
export async function segSalvarCfg(cfg) { SEG.cfg = { ...cfg }; segCh(); }
// Apagar um registro e as fotos dele (a tela só oferece ao administrador).
export async function segExcluir(col, r) {
  const k = segChave(col); SEG[k] = SEG[k].filter(x => x.id !== r.id);
  for (const f of fotosDoReg(r)) delete SEG.fotos[f];
  segCh();
}

// ---------- SESMT e Segurança (demonstração) ----------
// Registros e ações de exemplo (nomes fictícios), guardados só neste navegador. Cada pessoa vê o que as regras
// deixariam ver (contas/sesmt.js › veU). Os registros "apagados" (só o administrador) ficam marcados, como no banco.
const LSE = 'coqueria-demo-sesmt-v2';
let SES = null, sesVer = 0, sesMemo = { k: '', v: null };
const sesPersist = () => { try { localStorage.setItem(LSE, JSON.stringify(SES)); } catch (e) { /* sem espaço: fica só nesta aba */ } };
const sesCh = () => { sesVer++; sesPersist(); changed(); };
function sesExemplo() {
  const hoje = today(); const dia = n => add(hoje, n); const ms = (d, h = 9) => new Date(`${d}T${String(h).padStart(2, '0')}:00:00`).getTime();
  const TEC = { por: 'segr', porNome: 'Técnico de Segurança' }, ADM = { por: 'admin', porNome: 'Administrador (demonstração)' };
  const PAT = { area: 'PÁTIO DE CARVÃO', conj: 'patio' }, BAT = { area: 'BATERIA', conj: 'bateria' };
  const h = (d, t) => [{ em: new Date(ms(d, 10)).toISOString(), por: 'segr', nome: 'Técnico de Segurança', t }];
  const base = (id, tipo, data, A, extra) => ({ id, tipo, data, mes: data.slice(0, 7), ...A, fotos: [], minis: [], obs: '', hist: h(data, 'Registro criado'), ...TEC, em: ms(data, 8), ...extra });
  const itens = (cat, rs, nc = {}) => CHECK_PADRAO[cat].map((i, k) => ({ id: i.id, t: i.t, ref: i.ref, r: rs[k], obs: nc[k] || '' }));
  const regs = [
    base('sr1', 'sopsif', dia(-12), PAT, { num: '2026-0412', desc: 'Guarda-corpo solto na passarela da correia C5613A.', resp: 'Supervisor da Preparação (Segurança)', respUid: 'segt', plano: 'Fixar o guarda-corpo e incluir na inspeção semanal.', prazo: dia(-2), status: 'andamento', conclEm: '' }),
    base('sr2', 'sopsif', dia(-20), BAT, { num: '2026-0398', desc: 'Iluminação deficiente na escada de acesso ao topo da Bateria 1.', resp: 'Técnico de Segurança', respUid: 'segr', plano: 'Trocar as luminárias da escada.', prazo: dia(-8), status: 'concluida', conclEm: dia(-9) }),
    base('sr3', 'sopsif', dia(-3), PAT, { num: '2026-0430', desc: 'Piso escorregadio no recebimento após a chuva.', resp: 'Supervisor da Preparação (Segurança)', respUid: 'segt', plano: 'Aplicar faixa antiderrapante.', prazo: dia(10), status: 'aberta', conclEm: '' }),
    base('sr4', 'cant', dia(-5), PAT, { cat: 's5', local: 'Almoxarifado do pátio', resp: 'Técnico de Segurança', respUid: 'segr', itens: itens('s5', ['c', 'c', 'nc', 'c', 'c'], { 2: 'Sucata misturada com material de uso' }), status: 'concluida' }),
    base('sr5', 'cant', dia(-9), BAT, { cat: 'nr24', local: 'Vestiário da Bateria', resp: 'Técnico de Segurança', respUid: 'segr', itens: itens('nr24', ['c', 'nc', 'c', 'c', 'na'], { 1: 'Falta sabonete e papel nos lavatórios' }), status: 'concluida' }),
    base('sr6', 'cant', dia(-15), PAT, { cat: 'nr18', local: 'Frente de obra da moega', resp: 'Técnico de Segurança', respUid: 'segr', itens: itens('nr18', ['c', 'c', 'c', 'c', 'c']), status: 'concluida' }),
    base('sr7', 'cam', dia(-2), PAT, { hora: '09:30', local: 'Correias e transferências', resp: 'Técnico de Segurança', respUid: 'segr', partic: 'Supervisor da Preparação, líder do turno A', recom: 'Reforçar o DDS sobre bloqueio de energias.', status: 'concluida',
      obs: [{ tipo: 'boa', t: 'Bloqueio com cadeado e etiqueta na limpeza da correia.', rec: '' }, { tipo: 'desvio', t: 'Colaborador sem óculos na transferência TC-03.', rec: 'Orientar e conferir o estoque de óculos.' }] }),
    base('sr8', 'trab', dia(-7), PAT, { ativ: 'Inspeção de extintores', desc: 'Conferir validade, lacre e acesso dos extintores do pátio.', resp: 'Técnico de Segurança', respUid: 'segr', prazo: dia(-7), freq: 'semanal', status: 'concluida', conclEm: dia(-7) }),
    base('sr9', 'trab', dia(0), PAT, { ativ: 'Inspeção de extintores', desc: 'Conferir validade, lacre e acesso dos extintores do pátio.', resp: 'Técnico de Segurança', respUid: 'segr', prazo: dia(0), freq: 'semanal', status: 'aberta', conclEm: '' }),
    base('sr10', 'trab', dia(-4), BAT, { ativ: 'DDS com o turno B', desc: 'Tema: trabalho em altura.', resp: 'Técnico de Segurança', respUid: 'segr', prazo: dia(-3), freq: '', status: 'aberta', conclEm: '' }),
    base('sr11', 'trab', dia(6), BAT, { ativ: 'Auditoria de permissões de trabalho', desc: '', resp: 'Técnico de Segurança', respUid: 'segr', prazo: dia(8), freq: 'mensal', status: 'aberta', conclEm: '' }),
    { ...base('sr12', 'plano', dia(-30), PAT, { nome: 'Zero queda de altura nas passarelas', obj: 'Eliminar os pontos de queda nas passarelas do pátio.', desc: 'Levantamento, correção e padrão de inspeção.', resp: 'Supervisor da Preparação (Segurança)', respUid: 'segt', prazo: dia(30), inds: 'Pontos de queda corrigidos', metas: '100% dos pontos corrigidos até o prazo', status: 'andamento',
      etapas: [{ t: 'Levantar os pontos de risco', resp: 'Técnico de Segurança', prazo: dia(-20), feita: true }, { t: 'Corrigir guarda-corpos', resp: 'Manutenção', prazo: dia(-1), feita: false }, { t: 'Criar a inspeção semanal', resp: 'Técnico de Segurança', prazo: dia(15), feita: false }] }), ...ADM },
    base('sr13', 'dcp', dia(-5), BAT, { ocorr: 'Queda de material em área de terceiros', empresa: 'Empresa de exemplo', resp: 'Supervisor da Preparação (Segurança)', respUid: 'segt', status: 'concluida',
      pergs: PERGUNTAS_DCP.map((p, k) => ({ p, r: ['Sim, na limpeza embaixo das correias.', 'Sim: isolamento da área e bloqueio.', 'Sim, em parte.', 'Revisar o procedimento de limpeza embaixo de correias.', 'Não.'][k] })),
      pessoas: [{ mat: '90011', nome: 'COLABORADOR EXEMPLO UM', area: 'BATERIA' }, { mat: '90012', nome: 'COLABORADOR EXEMPLO DOIS', area: 'BATERIA' }, { mat: '', nome: 'COLABORADOR EXEMPLO TRÊS', area: 'BATERIA' }] }),
    base('sr14', 'cap', dia(-40), PAT, { colab: 'COLABORADOR NOVO UM', mat: '90021', resp: 'LÍDER DE EXEMPLO', troca: '', nota: '', status: 'aberta', obs: '' }),
    base('sr15', 'cap', dia(-95), PAT, { colab: 'COLABORADOR NOVO DOIS', mat: '90022', resp: 'LÍDER DE EXEMPLO', troca: dia(-6), nota: 140, status: 'concluida', obs: 'Trocado pelo técnico.' }),
    base('sr16', 'cap', dia(-80), BAT, { colab: 'COLABORADOR NOVO TRÊS', mat: '', resp: 'LÍDER DE EXEMPLO', troca: dia(-2), nota: 128, status: 'concluida', obs: '' })
  ];
  const ac = (id, reg, item, desc, resp, respUid, prazo, status, extra = {}) => ({ id, ...novaAcao({ origem: reg ? origemDe(reg) : undefined, item, desc, area: reg ? reg.area : PAT.area, conj: reg ? reg.conj : 'patio', resp, respUid, prazo }, reg ? reg.data : dia(-6)), status, ...TEC, em: ms(reg ? reg.data : dia(-6), 11), hist: h(reg ? reg.data : dia(-6), 'Ação aberta'), ...extra });
  const R = id => regs.find(r => r.id === id);
  const acoes = [
    ac('sa1', R('sr1'), -1, 'Fixar o guarda-corpo com novos parafusos.', 'Supervisor da Preparação (Segurança)', 'segt', dia(-2), 'andamento'),
    ac('sa2', R('sr1'), -1, 'Incluir o guarda-corpo na inspeção semanal.', 'Técnico de Segurança', 'segr', dia(5), 'aberta'),
    ac('sa3', R('sr4'), 2, 'Separar a sucata e identificar a baia de descarte.', 'Supervisor da Preparação (Segurança)', 'segt', dia(2), 'aberta'),
    ac('sa4', R('sr5'), 1, 'Repor sabonete e papel e criar o controle diário.', 'Técnico de Segurança', 'segr', dia(-4), 'concluida', { evid: 'Reposto e controle afixado na porta.', conclEm: dia(-5) }),
    ac('sa5', R('sr7'), 1, 'Conferir o estoque de óculos no posto da TC-03.', 'Supervisor da Preparação (Segurança)', 'segt', dia(-1), 'aberta'),
    ac('sa6', null, -1, 'Revisar a sinalização de emergência do pátio.', 'Técnico de Segurança', 'segr', dia(12), 'aberta')
  ];
  R('sr4').itens[2].acao = 'sa3'; R('sr4').itens[2].plano = { desc: 'Separar a sucata e identificar a baia de descarte.', resp: 'Supervisor da Preparação (Segurança)', respUid: 'segt', prazo: dia(2) };
  R('sr5').itens[1].acao = 'sa4'; R('sr7').obs[1].acao = 'sa5';
  return { cfg: null, regs, acoes, fotos: {} };
}
function iniciarSes() {
  if (SES) return;
  try { SES = JSON.parse(localStorage.getItem(LSE) || 'null'); } catch (e) { SES = null; }
  if (!SES || !Array.isArray(SES.regs)) { SES = sesExemplo(); sesPersist(); }
  sesVer++;
}
Object.defineProperty(cache, 'ses', {
  get: () => {
    if (!me) return { on: false, loaded: false, cfg: null, cfgLoaded: false, regs: [], acoes: [], v: 0 };
    iniciarSes();
    const k = sesVer + '|' + me.uid;
    if (sesMemo.k !== k) sesMemo = { k, v: { on: true, loaded: true, cfg: SES.cfg, cfgLoaded: true, regs: SES.regs.filter(r => !r.apagado && veSesU(me, r)), acoes: SES.acoes.filter(a => !a.apagado && veSesU(me, a)), v: sesVer } };
    return sesMemo.v;
  },
  enumerable: false
});
const sesQuem = () => ({ por: me.uid, porNome: me.nome || me.login || '' });
function sesFotos(col, reg, fotos) { return fotos.map((f, i) => { const id = segId('sf'); (SES.fotos ||= {})[id] = { reg: reg.id, col, tipo: 'antes', mini: f.mini, dados: f.dados, ordem: i, autor: reg.por, por: me.uid, conj: reg.conj || '', area: reg.area, mes: '' }; return id; }); }
export function sesSalvarReg(atual, dados, fotos = [], acoesNovas = []) {
  iniciarSes(); const id = atual ? atual.id : segId('sr'); const x = { ...dados };
  if (x.data) x.mes = x.data.slice(0, 7);
  const tipo = x.tipo || atual.tipo; const lista = listaItens(tipo);
  if (acoesNovas.length) x[lista] = (x[lista] || atual[lista] || []).map(o => ({ ...o }));
  for (const a of acoesNovas) { const aid = segId('sa'); x[lista][a.i].acao = aid; SES.acoes.push({ ...a.dados, origem: { ...a.dados.origem, id }, id: aid, ...sesQuem(), em: Date.now() }); }
  const reg = atual ? { ...atual, ...x } : { ...x, id, ...sesQuem() };
  const fids = sesFotos('sesreg', reg, fotos);
  if (fids.length) { x.fotos = [...((atual && atual.fotos) || []), ...fids]; x.minis = [...((atual && atual.minis) || []), ...fotos.map(f => f.mini)]; }
  const i = SES.regs.findIndex(r => r.id === id);
  if (i >= 0) SES.regs[i] = { ...SES.regs[i], ...x, atualizadoPor: me.uid }; else SES.regs.push({ fotos: [], minis: [], hist: [], ...x, id, ...sesQuem(), em: Date.now() });
  sesCh(); return id;
}
export function sesSalvarSerie(lista) { iniciarSes(); const ids = lista.map(d => { const id = segId('sr'); SES.regs.push({ ...d, mes: d.data.slice(0, 7), id, ...sesQuem(), em: Date.now() }); return id; }); sesCh(); return ids; }
export function sesSalvarAcao(atual, dados, fotos = []) {
  iniciarSes(); const id = atual ? atual.id : segId('sa'); const x = { ...dados };
  const reg = atual ? { ...atual, ...x } : { ...x, id, ...sesQuem() };
  const fids = sesFotos('sesacoes', reg, fotos);
  if (fids.length) { x.fotos = [...((atual && atual.fotos) || []), ...fids]; x.minis = [...((atual && atual.minis) || []), ...fotos.map(f => f.mini)]; }
  const i = SES.acoes.findIndex(a => a.id === id);
  if (i >= 0) SES.acoes[i] = { ...SES.acoes[i], ...x, atualizadoPor: me.uid }; else SES.acoes.push({ fotos: [], minis: [], hist: [], ...x, id, ...sesQuem(), em: Date.now() });
  sesCh(); return id;
}
export async function sesApagar(col, id) { iniciarSes(); const l = col === 'sesacoes' ? SES.acoes : SES.regs; const x = l.find(r => r.id === id); if (x) x.apagado = true; sesCh(); }
export async function sesSalvarCfg(cfg) { iniciarSes(); SES.cfg = { ...(SES.cfg || {}), ...cfg }; sesCh(); }

// ---------- Limpeza de dados (demonstração): as mesmas consultas e gravações de data.js, sobre o que está em memória ----------
function setDaCol(col) { return col.startsWith('b_') ? 'bateria' : col.startsWith('s_') ? 'sinter' : 'patio'; }
const semPre = col => col.replace(/^[bs]_/, '');
const copia = x => JSON.parse(JSON.stringify(x));
// Documentos da coleção no formato do banco, com o id.
function docsMock(col) {
  const k = setDaCol(col), c = semPre(col);
  if (c === 'semanas') return Object.values(S[k].semanas).map(({ d, _dias, ...x }) => ({ ...x, id: x.id }));
  if (c === 'aprov') return Object.entries(S[k].aprov).map(([id, v]) => ({ id, area: id.split('|')[0], mes: monthOfWeek(id.split('|')[1]), v }));
  if (c === 'config') return S[k].config ? [{ id: 'sistema', ...S[k].config }] : [];
  if (col === 'eqlanc') return cache.e.lanc; if (col === 'eqpar') return cache.e.par; if (col === 'eqinsp') return cache.e.insp;
  if (segChave(col)) return SEG[segChave(col)];
  if (col === 'segfotos') return Object.entries(SEG.fotos).map(([id, f]) => ({ id, ...f }));
  if (col === 'historico') { cache.log.forEach((l, i) => { if (!l.id) l.id = 'h' + i + Date.now().toString(36); }); return cache.log; }
  return [];
}
const valorCmp = v => (v instanceof Date ? v.getTime() : typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v) ? Date.parse(v) : v);
const OPS = { '==': (a, b) => a === b, '<': (a, b) => a < b, '<=': (a, b) => a <= b, '>': (a, b) => a > b, '>=': (a, b) => a >= b };
export async function limpezaLer(col, conds = []) {
  return copia(docsMock(col).filter(x => conds.every(([c, o, v]) => x[c] != null && OPS[o](valorCmp(x[c]), valorCmp(v)))));
}
export async function limpezaLerIds(col, ids) { const s = new Set(ids); return copia(docsMock(col).filter(x => s.has(x.id))); }
export async function limpezaGravar(ops) {
  let seg = false, eq = false;
  for (const o of ops) {
    const k = setDaCol(o.col), c = semPre(o.col);
    if (c === 'semanas') { if (o.tipo === 'apagar') delete S[k].semanas[o.id]; else { const w = S[k].semanas[o.id]; if (w) Object.assign(w, toLocal(o.id, aplicarCampos(w, o.campos))); } }
    else if (c === 'aprov') delete S[k].aprov[o.id];
    else if (c === 'config') { if (o.tipo === 'alterar') aplicarCampos(S[k].config, o.campos); }
    else if (['eqlanc', 'eqpar', 'eqinsp'].includes(o.col)) { const f = { eqlanc: 'lanc', eqpar: 'par', eqinsp: 'insp' }[o.col]; cache.e[f] = cache.e[f].filter(x => x.id !== o.id); eq = true; }
    else if (segChave(o.col)) { const f = segChave(o.col); SEG[f] = SEG[f].filter(x => x.id !== o.id); seg = true; }
    else if (o.col === 'segfotos') { delete SEG.fotos[o.id]; seg = true; }
    else if (o.col === 'historico') cache.log = cache.log.filter(x => x.id !== o.id);
  }
  if (eq) cache.eVersao++;
  if (seg) segCh(); else changed();
}
