// Camada de dados — Firebase (Auth + Firestore).
// Login por USUÁRIO e SENHA. Só o administrador cadastra pessoas.
// Por baixo, o Firebase Auth usa um e-mail interno gerado pelo sistema (ninguém precisa saber dele).
// Estrutura no Firestore:
//   config/bootstrap          { uid }                 quem criou o primeiro administrador (gravado só pela rotina do GitHub)
//   seeds/{nome}              { json, atualizadoEm }  dados das planilhas para importar (gravado na publicação; só administração lê)
//   config/sistema            { rotas[], tipos[], meses[] }
//   logins/{login}            { email, uid }          liga o usuário digitado à conta interna
//   usuarios/{uid}            { nome, login, papel, area, trocarSenha }
//   plano/{ÁREA}              { itens: [ {id, area, rota, local, ativ, tipo, dias:"1111100", ativo} ] }
//   colaboradores/{ÁREA}      { itens: [ {id, area, rota, nome, funcao, regime} ] }
//   situacao/{AAAA-MM}        { v: { "C001|2026-10-03": "F" }, sitK, trv: { "C001|2026-10-03": ÁREA } }  sitK = chave que mudou; trv = dia validado (travado)
//   efetivoDia/{AAAA-MM-DD}_{ÁREA}  { area, data, mes, st, por, nome, em, mot, hist[] }  envio da presença ao RH (contas/efetivo-dia.js)
//   semanas/{ÁREA|AAAA-MM-DD} { area, ini, mes, ids[], s: { "REC-001": "RRNPP__" }, m: { "REC-001|2": "motivo" },
//                             dx: { "REC-001|3": "AAAA-MM-DD" },   dx = pendência dispensada na Limpeza de dados (a célula fica "_")
//                             fe: { "REC-001|0": "Finados" } }     fe = feriado sem operação (a célula fica "_"; feriados.js)
//   historico/{auto}          { at, uid, nome, t, mod } (mod = módulo; os antigos não têm e só o administrador lê)
//   treinos/{id}              { mat, nome, setor, tipo, realizado, validade, obs }  treinamentos, NRs e ASO (RH e Segurança; contas/treinos.js)
//   gestao/config             { codigo, revisao, declaracao, tipos[] }      (módulo Gestão)
//   gcolab/{ÁREA}             { itens: [ {mat, nome, area, funcao, turma, lider, adm, dem, intAnt} ] }  fichas, uma por área
//                             (área das Atividades, OPERAÇÃO DE EQUIPAMENTOS ou GERAL). Cada um lê só as áreas dele.
//   gocorr/{id}               { area, data, mat, nome, tipo, desc, lider, recolhe, status, assinadoEm, assinaturaId, metodo, testemunha }
//   gassin/{id}               { area, mat, ocorrIds[], metodo: tela|papel|recusa, colab, resp, respNome, foto, testemunhas[], em }
//   eq/config, eq/cadastro    módulo Operação: turnos, causas, metas, pesos, feriados · operadores e frota
//   eqlanc/{id} eqpar/{id} eqinsp/{id}   lançamentos, paradas e inspeções (campo mes = AAAA-MM)
//   integracao/senior        { estado, modo, recebidoEm, total, registros[], erro, aplicadoEm }  (ponte com o Senior)
//   eqaval/{AAAA-MM}          { itens: { OPERADOR: {proat, s5, seg, faltas, atrasos, atest, obs} } }
//   ---- FOTOS DAS ATIVIDADES (contas em fotos.js; explicação completa em docs/fotos-atividades.md) ----
//   config/fotos              { obrig, min, max, situacoes: ['R','E'(,'N')], desde: 'AAAA-MM-DD', atualizadoEm, por }
//                             grava só o administrador (Administração › Fotos das atividades). Sem o documento vale o
//                             padrão de fotos.js (obrig true, min 1, max 3, R e E). desde = a partir de quando contam as
//                             realizadas "sem foto" (antes disso não se pedia foto: não é retroativo).
//   semanas/{id}.ft           { 'PID|k': n }  quantas fotos cada célula tem (sobe no MESMO lote que grava a foto); as telas
//                             mostram 📷n sem ler as fotos. ev = contagem do código antigo de evidências (somada a ft).
//   evidencias/{id}           documento leve, um por foto (a mesma foto pode valer para várias atividades do dia e rota):
//     refs[]       'ÁREA|AAAA-MM-DD|PID|k' (semana|pid|dia da semana) de cada atividade que a foto comprova (até 100)
//     semana, area, conj ('patio'|'bateria'), pid (o 1º de refs), k (0 = segunda), dia 'AAAA-MM-DD', mes 'AAAA-MM'
//     rota, local, ativ   descrição (com várias atividades: "N atividades: a; b; …") · sit  situação ao fotografar (R|N|E)
//     thumb        miniatura JPEG 240 px em texto data:… (até 40 mil caracteres; ~15 KB)
//     nome, tipo ('image/jpeg'), tamanho = bytes (tamanho do JPEG completo), w, h (pixels da foto completa)
//     sha          SHA-256 (hex) dos bytes do JPEG completo, calculado no aparelho ('' se o navegador não deixar)
//     por, porNome, at (hora do servidor)                                         ← gravados na criação, não mudam
//     exportadoEm, exportLote, lixeiraEm, removidaEm   null na criação; SÓ O ADMINISTRADOR altera (Parte 2: exportação
//                  em .zip, lixeira e remoção do arquivo). exportConf = conferência do SHA-256 na exportação ('ok' |
//                  'divergente' | 'sem-sha'). As telas escondem a foto na lixeira; a arquivada fora do banco (removidaEm:
//                  arquivo completo apagado) aparece só com a miniatura e o selo. A contagem ft da semana não diminui.
//     atualizadoEm, atualizadoPor   quando alguém altera depois
//     Quem altera: o autor só ajusta refs (até 24 h depois da foto, na área em que aponta); o administrador altera refs
//     e os campos de exportação/lixeira/remoção. Apagar: só o administrador.
//   evidenciasArquivo/{id}    { area, semana, dia, sha, por, dados }  mesmo id do leve; dados = JPEG completo em texto data:…
//                             (até 900 mil caracteres; alvo ~200 mil). Lido só ao abrir a foto grande ou exportar.
//   Gravação: semana (s, m, ft) + evidencias + evidenciasArquivo no MESMO writeBatch (apontarComFotos): sem sinal fica tudo
//   na fila do aparelho e sobe junto — nunca fica apontamento sem foto nem foto sem apontamento.
//   config/funcoes            { lista[] }   lista oficial das funções (cargos); Administração › Funções (contas/funcoes.js)
//   config/seguranca          { areas[{nome, conj}], tipos[], regimes[], desvios[] }   listas dos formulários da Segurança
//   segdds/{id}               DDS antigos (a função saiu do site em 2026-11; os dados ficam guardados no banco)
//   seginter/{id}             registro de interação { data, mes, area, conj, local, tipoAtiv, risco, desvios[], desvioOutro,
//                             desc, acao, resp, mat, fotos[ids], minis[], por, porNome, em }
//   seganom/{id}              registro de anomalia { data, hora, mes, area, conj, local, regime, desc, conseq, acao, causas,
//                             sugest, comunic, mat, fotos[], minis[], por, porNome, em, status, trat{resp, respUid, prazo,
//                             coment, fotoDepois, miniDepois, hist[]}, conclEm, insp (id da inspeção que gerou, se houver) }
//   seginsp/{id}              inspeção (Segurança › Inspeções) { tipo: s5|seg|area, data, mes, area, conj, local,
//                             itens[{t, r: ok|no|na, obs, anom}], nota (0–100 ou null), obs, por, porNome, em }
//   segcartao/{id}            Cartão Amarelo { data, mes, area, conj, faltou[], motivo, comoSeguro, comunic, mat, fotos[],
//                             minis[], por, porNome, em, status: pendente|validado, valid{tipo: lider|seg, nome, mat, uid, em} }
//   sesreg/{id}               SESMT (nucleo/data-ses.js, contas/sesmt.js) { tipo: sopsif|fps|cant|cam|trab|plano|dcp|cap, data, mes,
//                             area, conj, resp, respUid, prazo, status, itens[], obs[], etapas[], hist[], fotos[], minis[], ... }
//   sesacoes/{id}             planos de ação centralizados { origem{col,id,tipo,rotulo}, desc, resp, respUid, prazo, status,
//                             evid, conclEm, hist[], fotos[] }   config/sesmt = checklists (FPS/5S/NR-18/NR-24) e responsáveis
//   agenda/{id}               Gestão › Minha agenda { uid (dono), tipo: compromisso|tarefa|nota, titulo, texto, data, hora,
//                             feito, fixa, criadoEm, atualizadoEm, atualizadoPor }  só o dono lê e grava (contas/agenda.js)
//   escmes/{conj}_{AAAA-MM}   Gestão › Escala do mês { set, mes, st: rascunho|confirmado|aplicado, rotas{ÁREA:{pessoa:rota}},
//                             antes{ÁREA:{pessoa:rota}}, conf, confNome, confEm, aplNome, aplEm }  (contas/escala-mes.js)
//   segfotos/{id}             { reg, col, tipo: antes|depois, mini, dados, ordem, autor, por, conj, area, mes, em }  uma foto
//                             por documento (até ~700 KB); a lista usa só as miniaturas que ficam no registro
// Atividades Bateria e Sinter: as mesmas coleções com o prefixo b_ e s_ (b_config/sistema, b_plano, b_colaboradores, b_situacao,
//   b_semanas, b_evidencias, b_evidenciasArquivo). O conjunto ativo é escolhido com useSet('patio' | 'bateria' | 'sinter').
// Um documento por área+semana: cada tela lê poucos documentos (cabe no plano grátis).

import {
  initializeApp, getAuth, initializeAuth, inMemoryPersistence, GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult,
  onAuthStateChanged, signOut as fbSignOut, signInWithEmailAndPassword, createUserWithEmailAndPassword, updatePassword,
  reauthenticateWithCredential, EmailAuthProvider,
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
  doc, getDoc as getDocFB, setDoc, updateDoc, addDoc, onSnapshot as onSnapshotFB, collection, query, where, orderBy, limit, getDocs as getDocsFB,
  writeBatch, serverTimestamp, FieldPath, deleteField, arrayUnion, increment, disableNetwork, enableNetwork,
  getMessaging, getToken, deleteToken, mensagensSuportadas, initializeAppCheck, ReCaptchaEnterpriseProvider
} from '../vendor/firebase.js';
import { CHAVE_SITE } from './appcheck.js';
import { ouvirIncremental as ouvirInc } from './incremental.js';
import { SETS, SET_KEYS, ATIVOS, weeksOfMonth, novaSemana, seedParaBanco, setDaArea, today, addMonth, add, weekOf, monthOfWeek, aplicarAreasExtras } from '../contas/cal.js';
import { chaveFicha, veTodasFichas, areasFichaDe, FICHA_GERAL } from '../contas/pessoas.js';
import { temFreq, editaAdm, resumoFerias, marcasDe, ehAdminU, modsHistorico, MODS_HIST, temIndU, conjsInd, eqInd, soExecutante } from '../contas/acessos.js';
import { veTreinos } from '../contas/acessos.js';
import { mudancasFichas, mudancasFerias, mudancasDP } from '../contas/colab-rh.js';
import { juntarFalha, motivoFalha, lerGuardada } from '../contas/fila-envio.js';
import { competenciaDe, juntarFolha } from '../contas/planilhas-adm.js';
import { temSeg } from '../contas/segcalc.js';
import { mapaFeriados, aplicarNaSemana } from '../contas/feriados.js';
import { idEf, novoEf, travaEf, destravaEf } from '../contas/efetivo-dia.js';
import { marcaQuem, lerQuem, agoraLocal } from '../contas/janela-situacao.js';
import { comHistorico } from '../contas/aprovacao.js';
import { novoSeg, startSeg, pararSeg } from './data-seg.js';
import { novoSes, startSes, pararSes } from './data-ses.js';

export const isMock = false;
import { resumoPublico, idPublico, juntarHist } from '../contas/preuso.js';
import { marcarParte } from './medidor.js';
import { contarLeitura } from './leituras.js';
import { aparelhoParado, horaValida } from '../contas/pausa.js';

// Toda escuta do banco passa por aqui: o medidor de velocidade anota quanto tempo cada parte (coleção ou documento)
// levou para chegar na abertura e quantos documentos trouxe (menu › Velocidade deste aparelho › Dados por parte).
function nomeParte(r) {
  try {
    if (r.type === 'document') return r.parent.id === 'usuarios' ? 'usuarios' : `${r.parent.id}/${r.id}`;
    if (r.type === 'collection') return r.id;
    return (r._query && r._query.path && r._query.path.lastSegment()) || 'consulta';
  } catch (e) { return 'consulta'; }
}
function onSnapshot(ref, ...a) {
  const i = a.findIndex(x => typeof x === 'function');
  if (i >= 0) {
    const fn = a[i]; const nome = nomeParte(ref); let doServidor = false;
    let primeira = true;
    a[i] = s => {
      if (!doServidor) { doServidor = !(s && s.metadata && s.metadata.fromCache); marcarParte(nome, s && typeof s.size === 'number' ? s.size : 1, !doServidor); }
      // "primeira" = 1ª resposta DO SERVIDOR (a do cache do aparelho, que vem antes, não conta).
      if (contarSnap(nome, s, primeira)) primeira = false;
      return fn(s);
    };
  }
  return onSnapshotFB(ref, ...a);
}
// Medidor de leituras (nucleo/leituras.js): o que veio do servidor. A 1ª resposta do servidor traz a consulta inteira
// (consulta vazia conta 1, como o Google cobra); depois, só os documentos que mudaram. O que veio do cache do aparelho não conta.
// Correção de 28/12/2026: com a cópia do aparelho, a 1ª resposta do servidor só lista em docChanges o que mudou em
// relação à cópia, mas o Google cobra a consulta inteira (passados 30 min da última escuta). Antes o medidor contava só
// as mudanças e ficava muito abaixo do console (15 mil contra ~43 mil em 28/12). Agora a 1ª resposta conta s.size.
// Devolve true quando a resposta veio do servidor.
function contarSnap(nome, s, primeira) {
  try {
    if (!s || !s.metadata || s.metadata.fromCache) return false;
    if (typeof s.size !== 'number') { contarLeitura(nome, 1); return true; }
    contarLeitura(nome, primeira ? (s.size || 1) : s.docChanges().length);
  } catch (e) { /* medir nunca atrapalha a tela */ }
  return true;
}
function getDocs(q) { return getDocsFB(q).then(qs => { if (!qs.metadata.fromCache) contarLeitura(nomeParte(q), qs.size || 1); return qs; }); }
function getDoc(r) { return getDocFB(r).then(s => { if (!s.metadata.fromCache) contarLeitura(nomeParte(r), 1); return s; }); }

// Pausa por inatividade (14/12/2026): um aparelho esquecido com o sistema aberto continuava recebendo do banco tudo o que
// mudava (e relendo tudo quando a conexão voltava), gastando a cota grátis de leituras até de madrugada. Com o app
// escondido por 5 min ou sem ninguém mexer por 20 min, o aparelho desliga a conexão com o banco (as telas continuam
// mostrando o que já tinham); ao voltar a mexer, religa e as escutas se atualizam sozinhas. Gravações feitas nesse meio
// tempo ficam na fila do aparelho e sobem ao religar.
const PAUSA_ESCONDIDO = 5 * 60000, PAUSA_PARADO = 20 * 60000, PARADO_NOITE = 5 * 60000;
let pausado = false, travado = false, ultimoToque = Date.now(), tEscondido = 0;
export const emPausa = () => pausado;
// Pausa da noite (contas/pausa.js, config/pausa): no horário escolhido, todo aparelho menos o liberado fica travado
// (sem conexão com o banco e com o aviso na tela inteira); o liberado roda reduzido (pausa depois de 5 min parado).
const ID_AP = 'dikma-aparelho';
export function idAparelho() {
  try { let id = localStorage.getItem(ID_AP); if (!id) { id = 'ap' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); localStorage.setItem(ID_AP, id); } return id; } catch (e) { return ''; }
}
const horaAgora = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const PAUSA_LS = 'dikma-pausa-cfg';
const cfgPausa = () => { if (cache.pausaCfg) return cache.pausaCfg; try { return JSON.parse(localStorage.getItem(PAUSA_LS) || 'null'); } catch (e) { return null; } };
export const pausaCfg = () => cfgPausa();
function verTrava() {
  const cfg = cfgPausa();
  // o administrador nunca fica travado (é quem libera ou desliga a pausa)
  const deve = !!cfg && !(me && ehAdminU(me)) && aparelhoParado(cfg, horaAgora(), idAparelho());
  if (deve === travado) return;
  travado = deve; document.documentElement.classList.toggle('rede-travada', deve);
  if (deve && document.body) document.body.dataset.pausa = `${cfg.ini} às ${cfg.fim}`;
  if (deve) pausar(); else retomar();
}
function pausar() {
  if (pausado || !db) return;
  pausado = true; document.documentElement.classList.add('rede-pausada');
  disableNetwork(db).catch(() => { pausado = false; document.documentElement.classList.remove('rede-pausada'); });
}
function retomar() {
  ultimoToque = Date.now(); clearTimeout(tEscondido); tEscondido = 0;
  if (!pausado || !db || travado) return;
  pausado = false; document.documentElement.classList.remove('rede-pausada');
  enableNetwork(db).catch(() => {});
}
function ligarPausa() {
  if (typeof document === 'undefined') return;
  for (const ev of ['pointerdown', 'keydown', 'touchstart', 'wheel', 'scroll']) addEventListener(ev, retomar, { passive: true, capture: true });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') { verTrava(); retomar(); }
    else { clearTimeout(tEscondido); tEscondido = setTimeout(pausar, PAUSA_ESCONDIDO); }
  });
  setInterval(() => {
    verTrava();
    const cfg = cfgPausa(); const noite = !!cfg && aparelhoParado({ ...cfg, aparelho: '' }, horaAgora(), '');
    if (!pausado && document.visibilityState === 'visible' && Date.now() - ultimoToque > (noite ? PARADO_NOITE : PAUSA_PARADO)) pausar();
  }, 60000);
  verTrava();
}
// O administrador liga, desliga, muda o horário ou libera este aparelho (Administração › Painel do sistema).
export function salvarPausa(patch) {
  const c = { ...(cfgPausa() || {}), ...patch };
  if (!horaValida(c.ini) || !horaValida(c.fim)) throw new Error('Horário inválido');
  return track(setDoc(doc(db, 'config', 'pausa'), { on: !!c.on, ini: c.ini, fim: c.fim, aparelho: String(c.aparelho || ''), aparelhoNome: String(c.aparelhoNome || '').slice(0, 60), por: me.uid, em: serverTimestamp() }));
}

// Dados de cada conjunto de atividades (Pátio e Bateria). cache.config, cache.plano etc. apontam para o conjunto ativo.
const novoSet = () => ({ config: null, configLoaded: false, configErro: null, plano: {}, colabs: {}, sitByMonth: {}, sitExtra: {}, semanas: {}, aprov: {}, vfotos: {}, monthsLoaded: new Set() });
const porSet = f => Object.fromEntries(SET_KEYS.map(k => [k, f()]));
const S = Object.fromEntries(SET_KEYS.map(k => [k, novoSet()]));
let cur = 'patio';
export const useSet = k => { if (S[k]) cur = k; };
export const setAtual = () => cur;
export const dados = k => S[k];
const C = (n, k = cur) => SETS[k].pre + n;
export const cache = { treinos: [], tLoaded: false, log: [], usuarios: [], g: { loaded: false, config: null, colabs: [], ocorr: [] }, gAssin: {}, gVersao: 0, e: novoE(), eVersao: 0 };
for (const k of Object.keys(novoSet())) Object.defineProperty(cache, k, { get: () => S[cur][k], set: v => { S[cur][k] = v; }, enumerable: true });
cache.seg = novoSeg();
cache.ses = novoSes();
function novoE() { return { loaded: false, config: null, cad: { operadores: [], frota: [] }, lanc: [], par: [], insp: [], aval: {}, meses: new Set() }; }
// Que dados carregar: tirado do acesso por módulo (escopos com Operação ou Gestão, Fichas, RH) e, para quem tem os
// Indicadores, os conjuntos do escopo (só leitura; as regras liberam a leitura do que está por trás dos painéis).
export const temEquip = u => marcasDe(u).includes('equipamentos') || eqInd(u);
export const temSet = (u, k) => marcasDe(u).includes(SETS[k].mod) || conjsInd(u).includes(k);
// Frequência (RH) de cada conjunto: o RH lê os dois; os Indicadores, os do escopo.
const freqDe = (u, k) => temFreq(u) || conjsInd(u).includes(k);
export const temOperacao = u => temSet(u, 'patio');
export const temBateria = u => temSet(u, 'bateria');
export const temGestao = u => marcasDe(u).includes('gestao');

let fbApp = null;
let gestaoOn = false, eqOn = false, chaveAcesso = ''; const eMonthSubs = new Map();
let cfg, auth, db, me = null, cb = {}, userSub = null, dataSubs = [], monthSubs = new Map(), pending = 0, aux = null;

export const pendingWrites = () => pending;
const changed = () => cb.onData && cb.onData();
// Só o selo de sincronização muda aqui: o dado em si já chega pelo onSnapshot (sem redesenhar a tela inteira de novo).
const syncMudou = () => (cb.onSync ? cb.onSync() : changed());
// Fila de envios (contas/fila-envio.js): cada gravação entra ao salvar e sai quando o servidor confirma. Fica guardada
// no aparelho; o que sobrou de uma abertura anterior (app fechado sem sinal) aparece como "antigo" até o banco enviar.
const FILA_LS = 'dikma-fila-envio';
let fila = [], falhas = [], antigos = [];
try { antigos = lerGuardada(localStorage.getItem(FILA_LS)); } catch (e) { /* sem acesso ao armazenamento */ }
const guardarFila = () => { try { localStorage.setItem(FILA_LS, JSON.stringify([...antigos, ...fila].map(x => ({ t: x.t, aba: x.aba })))); } catch (e) { /* sem espaço: só não guarda */ } };
export const filaEnvio = () => ({ fila: [...antigos.map(x => ({ ...x, antigo: true })), ...fila], falhas: [...falhas] });
function entrar() { pending++; const it = { t: Date.now(), aba: (cb.aba && cb.aba()) || '' }; fila.push(it); guardarFila(); syncMudou(); return it; }
function sair(it, ok) {
  pending--; fila = fila.filter(x => x !== it);
  if (ok) antigos = []; // o banco envia na ordem: confirmou uma nova, as que sobraram de antes já foram
  guardarFila(); syncMudou();
}
const falhou = (it, e) => { falhas = juntarFalha(falhas, { t: Date.now(), aba: it.aba, msg: motivoFalha(e) }); };
function track(p) {
  const it = entrar();
  return p.then(v => { sair(it, true); return v; }, e => { sair(it); falhou(it, e); cb.onError && cb.onError(e); });
}

// ---------- login ----------
export const normLogin = s => String(s || '').trim().toLowerCase();
export const loginValido = s => /^[a-z0-9][a-z0-9._-]{2,29}$/.test(s);
const emailInterno = login => `${login}.${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}@usuarios.dikma.app`;
const erroAuth = e => {
  const c = (e && e.code) || '';
  if (['auth/invalid-credential', 'auth/wrong-password', 'auth/user-not-found', 'auth/invalid-email', 'login/nao-existe'].includes(c)) return 'Usuário ou senha incorretos.';
  if (c === 'auth/too-many-requests') return 'Muitas tentativas. Aguarde alguns minutos e tente de novo.';
  if (c === 'auth/network-request-failed') return 'Sem conexão com a internet.';
  if (c === 'auth/weak-password' || c === 'auth/password-does-not-meet-requirements') return 'A senha precisa ter pelo menos 8 caracteres.';
  if (c === 'auth/operation-not-allowed') return 'O login por senha não está ativado no Firebase (Authentication > Método de login > E-mail/senha).';
  if (c === 'auth/requires-recent-login') return 'Por segurança, saia e entre de novo antes de trocar a senha.';
  return (e && e.message) || 'Erro inesperado.';
};
export { erroAuth };

async function loadConfig() {
  // Abertura rápida: com a configuração já guardada neste aparelho, entra na hora e só confere a do servidor em segundo plano.
  try {
    const c = JSON.parse(localStorage.getItem('coqueria-fbcfg') || 'null');
    if (c && c.apiKey) {
      fetch('/__/firebase/init.json', { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).then(n => { if (n && n.apiKey) localStorage.setItem('coqueria-fbcfg', JSON.stringify(n)); }).catch(() => { /* sem sinal */ });
      return c;
    }
  } catch (e) { /* ignora */ }
  // No Firebase Hosting a configuração vem pronta deste endereço reservado.
  try {
    const r = await fetch('/__/firebase/init.json', { cache: 'no-store' });
    if (r.ok) { const c = await r.json(); try { localStorage.setItem('coqueria-fbcfg', JSON.stringify(c)); } catch (e) { /* ignora */ } return c; }
  } catch (e) { /* sem sinal ou fora do Firebase Hosting */ }
  try { const c = JSON.parse(localStorage.getItem('coqueria-fbcfg') || 'null'); if (c && c.apiKey) return c; } catch (e) { /* ignora */ }
  try { const m = await import('../firebase-config.js'); if (m.default && m.default.apiKey) return m.default; } catch (e) { /* sem arquivo local */ }
  return null;
}

// Sessão expira depois de 7 dias sem abrir o sistema (celular compartilhado ou perdido). O uso fica marcado neste aparelho.
const USO_LS = 'dikma-ultimo-uso', SEM_USO_MAX = 7 * 864e5;
let sessaoExpirou = false;
export function marcarUso() { try { const agora = Date.now(); if (agora - (+localStorage.getItem(USO_LS) || 0) > 6e5) localStorage.setItem(USO_LS, String(agora)); } catch (e) { /* sem armazenamento: não expira */ } }
function expirouSemUso() { try { const t = +localStorage.getItem(USO_LS) || 0; return !!t && Date.now() - t > SEM_USO_MAX; } catch (e) { return false; } }

export async function start(callbacks) {
  cb = callbacks;
  cfg = await loadConfig();
  if (!cfg) { cb.onAuth({ status: 'noConfig' }); return; }
  const app = fbApp = initializeApp(cfg);
  // App Check (nucleo/appcheck.js): só com chave e só no endereço oficial (no computador de teste e nas prévias dos PRs a chave não vale).
  if (CHAVE_SITE && /^dikma-operacao\.(web\.app|firebaseapp\.com)$/.test(location.hostname)) {
    try { initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(CHAVE_SITE), isTokenAutoRefreshEnabled: true }); } catch (e) { console.warn('App Check não ligou', e); }
  }
  auth = getAuth(app);
  // Cópia do aparelho de até 200 MB (o padrão, 40 MB, podia descartar Treinamentos e Férias, que vêm só do que mudou).
  db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager(), cacheSizeBytes: 200 * 1024 * 1024 }) });
  ligarPausa();
  getRedirectResult(auth).catch(e => cb.onError && cb.onError(e));
  // Sobrou fila da abertura anterior: o banco reenvia sozinho assim que tem sinal. Sai da lista quando uma gravação nova
  // é confirmada (o envio é em ordem) ou 1 minuto depois de ter sinal.
  if (antigos.length) {
    const limpar = () => { if (!antigos.length) return; antigos = []; guardarFila(); syncMudou(); };
    const agendar = () => { if (navigator.onLine) setTimeout(limpar, 60000); else addEventListener('online', agendar, { once: true }); };
    agendar();
  }
  onAuthStateChanged(auth, u => {
    stopAll();
    if (!u) { me = null; signedOutState(); return; }
    if (expirouSemUso()) { sessaoExpirou = true; try { localStorage.removeItem(USO_LS); } catch (e) { /* ignora */ } fbSignOut(auth); return; }
    marcarUso();
    cb.onAuth({ status: 'loading' });
    // O perfil é criado pelo administrador; aqui só acompanhamos.
    userSub = onSnapshot(doc(db, 'usuarios', u.uid), s => {
      if (!s.exists()) { me = null; stopData(); cb.onAuth({ status: 'noProfile', user: { email: u.email } }); return; }
      const first = !me;
      me = { uid: u.uid, email: u.email, ...s.data() };
      if (first) updateDoc(s.ref, { ultimoAcesso: serverTimestamp() }).catch(() => {});
      if (!ATIVOS.has(me.papel)) { stopData(); cb.onAuth({ status: 'blocked', user: me }); return; }
      if (me.trocarSenha) { stopData(); cb.onAuth({ status: 'mustChange', user: me }); return; }
      // Sem nenhum módulo (nem perfil em algum módulo) não entra.
      if (!temAlgumModulo(me)) { stopData(); cb.onAuth({ status: 'semAcesso', user: me }); return; }
      // O que é carregado depende do acesso (módulos, Pátio/Bateria, áreas). Se o administrador muda o acesso com o
      // sistema aberto, recomeça a leitura: antes ficava sem os dados do conjunto novo e mostrava "Primeiro acesso".
      const chave = JSON.stringify([me.acesso, me.escopos, me.modulos, me.papel, me.area, me.area2, me.areas]);
      if (dataSubs.length && chave !== chaveAcesso) stopData();
      chaveAcesso = chave;
      if (!dataSubs.length) startData();
      verTrava();
      cb.onAuth({ status: 'ready', user: me });
    }, e => cb.onAuth({ status: 'error', msg: e.message }));
  });
}

async function signedOutState() {
  let temAdmin = true;
  try { temAdmin = (await getDoc(doc(db, 'config', 'bootstrap'))).exists(); } catch (e) { /* sem sinal: mostra o login normal */ }
  cb.onAuth({ status: temAdmin ? 'signedOut' : 'firstAdmin', expirou: sessaoExpirou });
  sessaoExpirou = false;
}

export async function signIn(loginDigitado, senha) {
  const login = normLogin(loginDigitado);
  if (!login || !senha) throw { code: 'login/nao-existe' };
  const l = await getDoc(doc(db, 'logins', login));
  if (!l.exists()) throw { code: 'login/nao-existe' };
  await signInWithEmailAndPassword(auth, l.data().email, senha);
}
// Entrada de emergência do administrador antigo (abrir o sistema com ?google).
export async function signInGoogle() {
  const p = new GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' });
  try { await signInWithPopup(auth, p); }
  catch (e) { if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment', 'auth/cancelled-popup-request'].includes(e.code)) return signInWithRedirect(auth, p); if (e.code !== 'auth/popup-closed-by-user') throw e; }
}
export const signOut = () => fbSignOut(auth);

// O primeiro administrador (e a recuperação de um administrador) é criado pela rotina do GitHub
// "Administrador do sistema" (.github/workflows/administrador.yml). Pelo site não dá: as regras bloqueiam.

// Instância auxiliar: cria contas sem derrubar a sessão do administrador.
function authAux() {
  if (!aux) aux = initializeAuth(initializeApp(cfg, 'cadastro'), { persistence: inMemoryPersistence });
  return aux;
}
async function novaConta(login, senha) {
  const a = authAux();
  const email = emailInterno(login);
  const cred = await createUserWithEmailAndPassword(a, email, senha);
  const uid = cred.user.uid;
  await fbSignOut(a);
  return { email, uid };
}

export async function criarUsuario({ nome, login, senha, papel, area, area2, areas, modulos, acessos, acesso, escopos }) {
  login = normLogin(login);
  if (!loginValido(login)) throw new Error('Usuário inválido. Use de 3 a 30 letras minúsculas, números, ponto, hífen ou sublinhado.');
  if ((await getDoc(doc(db, 'logins', login))).exists()) throw new Error(`O usuário "${login}" já existe.`);
  const { email, uid } = await novaConta(login, senha);
  const b = writeBatch(db);
  b.set(doc(db, 'usuarios', uid), { nome, nomeUp: String(nome || '').toUpperCase(), login, papel, area: area || null, area2: area2 || null, areas: areas || [], modulos: modulos || ['operacao'], acessos: acessos || ['operacao'], ...(acesso ? { acesso, escopos: escopos || [] } : {}), trocarSenha: true, criadoEm: serverTimestamp(), criadoPor: me.uid });
  b.set(doc(db, 'logins', login), { email, uid });
  await b.commit();
}

// Sem servidor pago não dá para trocar a senha de outra conta diretamente.
// Então o sistema cria uma conta interna nova para o mesmo usuário e desativa a antiga.
export async function redefinirSenha(uidAntigo, senhaNova) {
  if (uidAntigo === me.uid) throw new Error('Para a sua própria senha, use "Alterar minha senha".');
  const antigo = (await getDoc(doc(db, 'usuarios', uidAntigo))).data();
  if (!antigo || !antigo.login) throw new Error('Este usuário não tem login cadastrado.');
  const { email, uid } = await novaConta(antigo.login, senhaNova);
  const b = writeBatch(db);
  b.set(doc(db, 'usuarios', uid), { ...antigo, trocarSenha: true, senhaRedefinidaEm: serverTimestamp() });
  b.delete(doc(db, 'usuarios', uidAntigo));
  b.set(doc(db, 'logins', antigo.login), { email, uid });
  await b.commit();
}

// Troca obrigatória no primeiro acesso (logo depois de entrar, então não pede a senha atual).
export async function definirNovaSenha(nova) {
  await updatePassword(auth.currentUser, nova);
  await updateDoc(doc(db, 'usuarios', auth.currentUser.uid), { trocarSenha: false });
}
export async function alterarSenha(atual, nova) {
  const u = auth.currentUser;
  await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email, atual));
  await updatePassword(u, nova);
}

// Coleções grandes que quase não mudam (Treinamentos, Férias e lançamentos de equipamento): só o que mudou vem do servidor (nucleo/incremental.js).
const ouvirIncremental = (col, fn, onErr, parte = '') => ouvirInc({ onSnapshot, collection, query, where }, db, col, `dikma-inc|${cfg && cfg.projectId}|${me && me.uid}|${col.col || col}${parte && '|' + parte}`, fn, onErr);
// Lançamentos de equipamento de um mês (são os mais numerosos da Operação): cópia do aparelho + só o que mudou.
// em (hora do lançamento) também serve de marca, porque os lançamentos antigos não têm atualizadoEm.
const ouvirLancMes = (m, fn, onErr) => ouvirIncremental({ col: 'eqlanc', filtro: ['mes', '==', m], marcas: ['atualizadoEm', 'em'] }, fn, onErr, m);
// Marca como apagado (os outros aparelhos ficam sabendo pelo atualizadoEm).
const marcaApagado = () => ({ apagado: true, atualizadoEm: serverTimestamp(), atualizadoPor: me.uid });

// Só o módulo aberto (economia de leituras, 28/12/2026): ao abrir, liga só os dados que o módulo aberto usa. Os grupos
// dos outros módulos da pessoa ficam guardados e entram quando ela abre um módulo que precisa deles (ligarModulo).
// Antes entravam todos 8 s depois, mesmo para quem nunca saía da Operação; e cada abertura do app depois de 30 min
// parado o banco cobra de novo tudo o que está ligado. Módulo fora da lista (Indicadores, Medição, Administração): tudo.
// O que cada módulo usa (conferido nas telas): Gestão › Reconhecimento lê a Segurança; RH › Horas e Folha de ponto, a
// presença (set); Segurança › Pré-uso, os Equipamentos.
const PRECISA = {
  operacao: ['set', 'log', 'gestao', 'equip', 'adm'],
  gestao: ['set', 'log', 'gestao', 'equip', 'adm', 'seg'],
  rh: ['set', 'adm', 'gestao', 'equip'],
  seguranca: ['set', 'seg', 'ses', 'gestao', 'adm', 'equip']
};
let adiados = [], modInicial = '';
function grupo(nome, fn) { const p = PRECISA[modInicial]; if (!p || p.includes(nome)) fn(); else adiados.push({ nome, fn }); }
function soltar(mod) {
  const p = PRECISA[mod];
  const ja = adiados.filter(x => !p || p.includes(x.nome));
  if (!ja.length) return;
  adiados = adiados.filter(x => !ja.includes(x)); ja.forEach(x => x.fn());
}
let treinosOn = false;
export function treinosWatch() {
  if (treinosOn || !me || !(veTreinos(me) || temIndU(me))) return;
  treinosOn = true;
  dataSubs.push(ouvirIncremental('treinos', (l, ok) => { cache.treinos = l; cache.tLoaded = ok; changed(); }, e => cb.onError && cb.onError(e)));
}
export function ligarModulo(mod) { if (adiados.length) soltar(mod); }

function startData() {
  const on = (q, fn) => dataSubs.push(onSnapshot(q, fn, e => cb.onError && cb.onError(e)));
  modInicial = (cb.modulo && cb.modulo()) || ''; adiados = [];
  // Executante (só fotos): não liga programação, pessoas, presença nem meses. A tela dele lê a semana e o plano da área
  // na hora (data-fotos.js › execDia). Assim, dezenas de liderados abrindo o sistema quase não gastam leituras.
  if (soExecutante(me)) {
    for (const k of SET_KEYS) { S[k].configLoaded = true; S[k].colabsLoaded = true; }
    on(doc(db, 'config', 'areas'), s => { cache.areasCfg = s.exists() ? s.data() : {}; aplicarAreasExtras(cache.areasCfg); changed(); });
    on(doc(db, 'config', 'fotos'), s => { cache.fotosCfg = s.exists() ? s.data() : null; cache.fotosCfgLoaded = true; changed(); });
    on(doc(db, 'config', 'pausa'), s => { const x = s.exists() ? s.data() : null; cache.pausaCfg = x ? { on: !!x.on, ini: x.ini, fim: x.fim, aparelho: x.aparelho || '', aparelhoNome: x.aparelhoNome || '' } : null; try { localStorage.setItem(PAUSA_LS, JSON.stringify(cache.pausaCfg)); } catch (e) { /* sem espaço */ } verTrava(); changed(); });
    changed(); return;
  }
  // Áreas criadas pela tela (+ Nova área): entram nas listas de áreas de todos os módulos (contas/cal.js).
  on(doc(db, 'config', 'areas'), s => { cache.areasCfg = s.exists() ? s.data() : {}; aplicarAreasExtras(cache.areasCfg); changed(); });
  // Todos: férias de agora e dos próximos meses (marca FE sozinho no Efetivo diário).
  on(doc(db, 'adm', 'feriasAtivas'), s => { cache.feriasAtivas = (s.exists() && s.data().itens) || []; changed(); });
  // Desligamentos (data de demissão das fichas), refeitos todo dia pela rotina do GitHub: DS automático para quem não lê as fichas.
  on(doc(db, 'adm', 'desligados'), s => { cache.desligados = (s.exists() && s.data().itens) || []; changed(); });
  if (ehAdminU(me)) on(doc(db, 'sistema', 'uso'), s => { cache.uso = s.exists() ? s.data({ serverTimestamps: 'estimate' }) : null; changed(); });
  // Saúde do sistema: resumo gravado pelo Alarme do backup (GitHub, 7h30 e 18h).
  if (ehAdminU(me)) on(doc(db, 'sistema', 'saude'), s => { cache.saude = s.exists() ? s.data({ serverTimestamps: 'estimate' }) : null; changed(); });
  // RH (Frequência e férias): férias, cadastro do RH e pessoas das Atividades; as folhas chegam por admWatch.
  if (temFreq(me) || conjsInd(me).length) grupo('adm', () => startAdm(on));
  // Administração: férias completas e a folha da competência (Conferência) chegam ao abrir o módulo (iniciarAdministracao).
  for (const k of SET_KEYS) {
    const st = S[k];
    if (!temSet(me, k)) { st.configLoaded = true; continue; }
    // Só conclui que a planilha não foi importada com a resposta do servidor: a cópia do aparelho vazia (primeira vez
    // no aparelho, ou sem conexão com o banco) mostrava "Primeiro acesso" por engano. Erro (ex.: sem permissão) fica
    // guardado para a tela explicar.
    dataSubs.push(onSnapshot(doc(db, C('config', k), 'sistema'), { includeMetadataChanges: true }, s => {
      if (!s.exists() && s.metadata.fromCache) return;
      st.config = s.exists() ? s.data() : null; st.configErro = null; st.configLoaded = true; changed();
    }, e => { st.configErro = e.code || e.message || 'erro'; st.configLoaded = true; changed(); cb.onError && cb.onError(e); }));
    on(collection(db, C('plano', k)), qs => { st.plano = {}; qs.forEach(d => { st.plano[d.id] = d.data().itens || []; }); changed(); });
    // acoes/ (plano de ação das causas): não é mais lido desde que a aba Causas e ações saiu (2026-11-26); os dados ficam no banco.
    on(collection(db, C('colaboradores', k)), qs => { st.colabs = {}; qs.forEach(d => { st.colabs[d.id] = d.data().itens || []; st.maiorId = Math.max(st.maiorId || 0, +d.data().maiorId || 0); }); st.colabsLoaded = !qs.metadata.fromCache || qs.size > 0; changed(); if (gestaoOn) conferirAreas(); });
  }
  // Últimos registros das Atividades (painel da Operação): só quem lê o histórico da Operação (administrador e Gestor).
  cache.log = [];
  if (modsHistorico(me).includes('operacao')) grupo('log', () => on(query(collection(db, 'historico'), where('mod', '==', 'operacao'), orderBy('at', 'desc'), limit(40)), qs => {
    cache.log = qs.docs.map(d => { const x = d.data({ serverTimestamps: 'estimate' }); return { ...x, at: x.at ? x.at.toDate() : new Date() }; });
    changed();
  }));
  if (temGestao(me)) grupo('gestao', startGestao);
  if (temEquip(me)) grupo('equip', startEquip);
  if (temSeg(me) || conjsInd(me).length) grupo('seg', startSeg);
  // SESMT e Segurança (registros do SESMT e planos de ação): quem tem o módulo; o responsável por uma ação a vê na tela.
  if (temSeg(me)) grupo('ses', startSes);
  // Treinamentos, NRs e ASO: RH e Segurança (contas/treinos.js) e os Indicadores (números do painel).
  // Indicadores do contrato (Visão geral e Histórico): metas, ICCC/ICCP do mês e o histórico dos meses (contas/contrato.js).
  cache.ind = { cfg: {}, loaded: false };
  if (temIndU(me)) grupo('ind', () => on(doc(db, 'config', 'indicadores'), s => { cache.ind = { cfg: s.exists() ? s.data() : {}, loaded: true }; changed(); }));
  // Só liga quando uma tela que usa abre (treinosWatch): antes, todo mundo com Indicadores relia ~3.900 registros ao
  // abrir o sistema, mesmo sem olhar a Segurança (medidor de leituras, 14/12/2026).
  treinosOn = false;
  // Avisos no celular: chave pública (config/avisos) e as preferências deste usuário (avisos/{uid}).
  // Escala de turno (fonte única: regimes, turmas e feriados) — Configurações › Escalas e turnos.
  on(doc(db, 'config', 'escalas'), s => { cache.escalas = s.exists() ? s.data() : null; cache.escalasLoaded = true; changed(); });
  // Lista oficial das funções (Administração › Funções): só o administrador lê e grava; os demais usam as funções em uso.
  cache.funcoes = { lista: [], loaded: !ehAdminU(me) };
  if (ehAdminU(me)) on(doc(db, 'config', 'funcoes'), s => { cache.funcoes = { lista: (s.exists() && s.data().lista) || [], loaded: true }; changed(); });
  // Abas por perfil (tela Perfis e permissões).
  on(doc(db, 'config', 'permissoes'), s => { cache.permissoes = s.exists() ? (s.data().abas || {}) : {}; changed(); });
  // Modo atualização (contas/manutencao.js): ligado, só quem ligou vê tudo; os demais, a Escala do dia e a Frequência.
  on(doc(db, 'config', 'manutencao'), s => { cache.manut = s.exists() ? s.data() : null; changed(); });
  // Pausa da noite (contas/pausa.js): guardada também no aparelho, para travar mesmo sem conexão.
  on(doc(db, 'config', 'pausa'), s => { const x = s.exists() ? s.data() : null; cache.pausaCfg = x ? { on: !!x.on, ini: x.ini, fim: x.fim, aparelho: x.aparelho || '', aparelhoNome: x.aparelhoNome || '' } : null; try { localStorage.setItem(PAUSA_LS, JSON.stringify(cache.pausaCfg)); } catch (e) { /* sem espaço */ } verTrava(); changed(); });
  on(doc(db, 'config', 'avisos'), s => { cache.avisosCfg = s.exists() ? s.data() : {}; changed(); });
  // Fotos das atividades: obrigatoriedade, mínimo, máximo e situações (Administração › Fotos das atividades).
  on(doc(db, 'config', 'fotos'), s => { cache.fotosCfg = s.exists() ? s.data() : null; cache.fotosCfgLoaded = true; changed(); });
  // Queda zero: locais e motivos cadastrados pelo pessoal (além das listas padrão de contas/queda-zero.js).
  on(doc(db, 'config', 'quedazero'), s => { cache.qzListas = s.exists() ? s.data() : {}; changed(); });
  if (ehAdminU(me)) on(doc(db, 'avisos_enviados', 'estado'), s => { const x = s.exists() ? s.data() : null; cache.avisosEstado = x ? { ...x, enviados: undefined, ultimaExecucao: x.ultimaExecucao && x.ultimaExecucao.toDate ? x.ultimaExecucao.toDate() : null } : null; changed(); });
  on(doc(db, 'avisos', me.uid), s => { cache.meusAvisos = s.exists() ? s.data() : null; changed(); });
  if (ehAdminU(me)) on(collection(db, 'usuarios'), qs => { cache.usuarios = qs.docs.map(d => ({ uid: d.id, ...d.data() })); changed(); });
  const keep = [...monthSubs.keys()]; monthSubs.clear();
  // já liga os meses de todos os conjuntos da pessoa: trocar de módulo ou abrir o Meu dia não espera o servidor
  for (const k of SET_KEYS) grupo('set', () => watchSet(k, keep.filter(x => x.startsWith(k + '|')).map(x => x.slice(k.length + 1))));
}
// Módulo Administração (só o administrador): a Conferência do cadastro olha também as férias completas e a folha da
// competência atual. Liga ao abrir o módulo, sem recarregar a página; quem tem o RH já tem as férias.
let admSisOn = false;
export function iniciarAdministracao() {
  if (admSisOn || !db || !me || !ehAdminU(me) || !dataSubs.length) return;
  admSisOn = true;
  const on = (q, fn) => dataSubs.push(onSnapshot(q, fn, e => cb.onError && cb.onError(e)));
  if (!admOn) {
    cache.adm = { loaded: false, ferias: [], fLoaded: false, comps: {}, sit: porSet(() => ({})), jus: porSet(() => ({})), colabs: porSet(() => []) , rh: [] };
    dataSubs.push(ouvirIncremental('ferias', (l, ok) => { cache.adm.ferias = l; cache.adm.fLoaded = ok; changed(); }, e => cb.onError && cb.onError(e)));
  }
  const comp = competenciaDe(today());
  for (const k of SET_KEYS) on(doc(db, 'freqcomp', k + '|' + comp), s => { cache.adm.comps[k + '|' + comp] = s.exists() ? s.data() : null; changed(); });
  on(query(collection(db, 'erros'), orderBy('quando', 'desc'), limit(100)), qs => { cache.erros = qs.docs.map(d => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) })); changed(); });
}
// Erros nos aparelhos (nucleo/erros.js). Sem login não grava (devolve false e tenta de novo depois).
// Não espera o banco responder: sem sinal, o registro fica guardado no aparelho e sobe quando voltar.
export function registrarErro(e) {
  if (!db || !me) return false;
  addDoc(collection(db, 'erros'), { quando: serverTimestamp(), uid: me.uid, msg: e.msg, onde: e.onde || '', tela: e.tela || '', versao: e.versao || '', aparelho: e.aparelho || '', vezes: e.vezes || 1 }).catch(() => {});
  return true;
}
export async function apagarErros(ids) {
  for (let i = 0; i < ids.length; i += 400) { const b = writeBatch(db); ids.slice(i, i + 400).forEach(id => b.delete(doc(db, 'erros', id))); await track(b.commit()); }
}
// Alguma coisa para abrir: perfil em algum módulo.
const temAlgumModulo = u => ehAdminU(u) || marcasDe(u).length > 0 || temSeg(u) || (temIndU(u) && (conjsInd(u).length > 0 || eqInd(u))) || !!(u.acesso && (u.acesso.seguranca || u.acesso.administracao));
function stopData() {
  adiados = [];
  dataSubs.forEach(f => f()); dataSubs = []; treinosOn = false; gestaoOn = false; eqOn = false; admSisOn = false;
  for (const fs of eMonthSubs.values()) fs.forEach(f => f()); eMonthSubs.clear();
  for (const fs of monthSubs.values()) fs.forEach(f => f());
  monthSubs.clear();
  for (const f of medSubs.values()) { try { f(); } catch (e) { /* já fechado */ } } medSubs.clear(); cache.med = {};
  agParar(); pararTelas();
  for (const f of recSubs.values()) { try { f(); } catch (e) { /* já fechado */ } } recSubs.clear(); cache.rec = {};
  for (const f of recFSubs.values()) { try { f(); } catch (e) { /* já fechado */ } } recFSubs.clear(); cache.recF = {};
  if (recCfgSub) { try { recCfgSub(); } catch (e) { /* já fechado */ } recCfgSub = null; } cache.recCfg = { loaded: false, d: null };
  for (const f of omSubs.values()) { try { f(); } catch (e) { /* já fechado */ } } omSubs.clear(); cache.oms = {};
  if (omsCfgSub) { try { omsCfgSub(); } catch (e) { /* já fechado */ } } omsCfgSub = null; cache.omsCfg = { loaded: false, d: null };
  for (const f of omRecSubs.values()) { try { f(); } catch (e) { /* já fechado */ } } omRecSubs.clear(); cache.omsRec = {};
  eqFreqSubs.clear(); heOpSubs.clear(); cache.heOp = {}; cache.eqFreq = { comps: {}, sit: porSet(() => ({})), v: 0 }; admOn = false;
  for (const f of admSubs.values()) { try { f(); } catch (e) { /* já fechado */ } } admSubs.clear();
  pararSeg(); pararSes();
  for (const k of SET_KEYS) S[k] = novoSet();
  Object.assign(cache, { treinos: [], tLoaded: false, log: [], usuarios: [], g: { loaded: false, config: null, colabs: [], ocorr: [] }, gAssin: {}, e: novoE() });
}
function stopAll() { if (userSub) { userSub(); userSub = null; } stopData(); }

const toLocal = (id, x) => ({ id, ...x, m: x.m || {}, ev: x.ev || {}, ft: x.ft || {}, fp: x.fp || {}, d: x.ids.map(p => (x.s && x.s[p]) || '_______') });

// Meses em tempo real. O mês anterior, o atual e o próximo ficam sempre ligados (Meu dia, Painel, avisos);
// os outros que a pessoa abrir ficam ligados até 4 de cada vez (os mais antigos saem). Assim, voltar a uma
// tela já vista não recarrega nada.
// Também os meses que cobrem os últimos 60 dias: a conta de "atrasadas" usa essa janela fixa (hoje.js) no menu,
// em Pendências e no Meu dia.
const mesesBase = () => { const m = today().slice(0, 7); const out = []; for (let x = monthOfWeek(weekOf(add(today(), -60))); x <= m; x = addMonth(x, 1)) out.push(x); return [...new Set([...out, addMonth(m, -1), m, addMonth(m, 1)])]; };
const usoMes = new Map(); // "conjunto|mês" → último uso
export function watchMonths(meses) { watchSet(cur, meses); }
// Meses de um conjunto que não é o aberto (Indicadores › Visão geral soma Pátio e Bateria).
export function watchMonthsDe(k, meses) { if (S[k]) watchSet(k, meses); }
function watchSet(k, meses) {
  const st = S[k], key = m => k + '|' + m;
  if (me && (!temSet(me, k) || soExecutante(me))) return;
  const want = [...new Set([...mesesBase(), ...meses.filter(Boolean)])];
  if (!me || !ATIVOS.has(me.papel) || !db) { want.forEach(m => monthSubs.set(key(m), [])); return; }
  const agora = Date.now(); meses.filter(Boolean).forEach(m => usoMes.set(key(m), agora));
  for (const m of want) if (!monthSubs.has(key(m)) || !monthSubs.get(key(m)).length) {
    const a = onSnapshot(query(collection(db, C('semanas', k)), where('mes', '==', m)), qs => {
      qs.docChanges().forEach(c => { if (c.type === 'removed') delete st.semanas[c.doc.id]; else st.semanas[c.doc.id] = toLocal(c.doc.id, c.doc.data()); });
      st.monthsLoaded.add(m); changed();
    }, e => cb.onError && cb.onError(e));
    const b = onSnapshot(doc(db, C('situacao', k), m), s => { st.sitByMonth[m] = (s.exists() && s.data().v) || {}; st.sitExtra[m] = { cob: (s.exists() && s.data().cob) || {}, he: (s.exists() && s.data().he) || {}, hed: (s.exists() && s.data().hed) || {}, jus: (s.exists() && s.data().jus) || {}, ck: (s.exists() && s.data().ck) || {}, mov: (s.exists() && s.data().mov) || {}, pt: (s.exists() && s.data().pt) || {}, qm: (s.exists() && s.data().qm) || {} }; changed(); });
    // aprovação dos apontamentos pelo supervisor (aprov/{área|semana}: { area, mes, v: { 'pid|dia': { s, c, por, nome, em, mot } } })
    const c = onSnapshot(query(collection(db, C('aprov', k)), where('mes', '==', m)), qs => {
      qs.docChanges().forEach(x => { if (x.type === 'removed') { delete st.aprov[x.doc.id]; delete st.vfotos[x.doc.id]; } else { st.aprov[x.doc.id] = x.doc.data().v || {}; st.vfotos[x.doc.id] = x.doc.data().vf || {}; } });
      changed();
    }, () => {});
    // Efetivo do dia (efetivoDia/{data}_{área}): status do envio da presença de cada área (contas/efetivo-dia.js)
    const d = efOuvir(k, m);
    monthSubs.set(key(m), [a, b, c, d]);
  }
  // limita os meses extras (fora da base) a 4 por conjunto
  const base = new Set(mesesBase());
  const extras = [...monthSubs.keys()].filter(x => x.startsWith(k + '|') && !base.has(x.slice(k.length + 1))).sort((x, y) => (usoMes.get(y) || 0) - (usoMes.get(x) || 0));
  for (const mk of extras.slice(4)) {
    const m = mk.slice(k.length + 1); if (want.includes(m)) continue;
    (monthSubs.get(mk) || []).forEach(f => f()); monthSubs.delete(mk); st.monthsLoaded.delete(m); delete st.sitByMonth[m];
    for (const id of Object.keys(st.semanas)) if (st.semanas[id].mes === m) delete st.semanas[id];
  }
}

export const sit = key => { const m = key.split('|')[1].slice(0, 7); return (cache.sitByMonth[m] || {})[key]; };
// ---------- Efetivo do dia (status do envio por área e dia; contas/efetivo-dia.js) ----------
// efetivoDia/{AAAA-MM-DD}_{ÁREA} (b_efetivoDia na Bateria). Lido pela Operação (watchSet) e pelo RH (admWatch).
const EF = Object.fromEntries(SET_KEYS.map(k => [k, {}]));
// Cópia do aparelho + só o que mudou (nucleo/incremental.js): antes, cada abertura (e cada volta da pausa depois de
// 30 min) relia o mês inteiro de todas as áreas, 4 meses por conjunto, e era o que mais gastava a cota (30/12/2026).
// Toda gravação leva em = hora do servidor (regras efOk), então em serve de marca do que mudou.
function efOuvir(k, mes) {
  return ouvirIncremental({ col: C('efetivoDia', k), filtro: ['mes', '==', mes], marcas: ['em'], campo: 'em' }, l => {
    const ids = new Set(l.map(x => x.id));
    for (const id of Object.keys(EF[k])) if (EF[k][id].mes === mes && !ids.has(id)) delete EF[k][id];
    for (const { id, ...x } of l) EF[k][id] = x;
    changed();
  }, () => {}, mes);
}
export const efDia = (k, data, area) => EF[k][idEf(data, area)] || null;
export const efDocs = k => EF[k];
// Enviar, validar, devolver (com motivo) ou reabrir. Não espera o servidor: sem sinal, fica na fila do aparelho.
// env (só no envio): { idDaPessoa: código do dia } = o que o líder enviou, guardado para a Medição comparar com o que o RH
// deixou depois (Escala × Frequência). Nas outras ações, fica o env que já estava.
export function efGravar(k, data, area, acao, mot = '', ids = [], env = null) {
  const id = idEf(data, area);
  const x = novoEf(EF[k][id], data, area, acao, { uid: me.uid, nome: me.nome || me.login || '' }, new Date().toISOString(), mot);
  const envOk = acao === 'enviado' ? env : (EF[k][id] || {}).env; if (envOk && Object.keys(envOk).length) x.env = envOk;
  EF[k][id] = { ...x, em: new Date() }; changed();
  // Validar trava o dia no banco (trv na presença do mês) e reabrir destrava, na mesma gravação do status.
  // ids = as pessoas da área (as chaves 'PESSOA|DATA'); ver travaEf em contas/efetivo-dia.js.
  const ref = doc(db, C('efetivoDia', k), id), sref = doc(db, C('situacao', k), data.slice(0, 7));
  const gravar = trv => { const b = writeBatch(db); b.set(ref, { ...x, em: serverTimestamp() }); if (trv && Object.keys(trv).length) b.set(sref, { trv, ...marca() }, { merge: true }); return b.commit(); };
  if (acao === 'validado') return track(gravar(travaEf(ids, data, area)));
  if (acao === 'aberto') return track(getDoc(sref).then(s => (s.exists() ? (s.data().trv || {}) : {}), () => null)
    .then(t => gravar(Object.fromEntries(destravaEf(t, ids, data, area).map(c => [c, deleteField()])))));
  return track(gravar(null));
}
// Extras do dia: cob = quem cobre a ausência (id do substituto) · he = hora extra a pedido de quem (DIKMA | ARCELOR)
export const sitInfo = (key, k = cur) => { const m = key.split('|')[1].slice(0, 7); const x = ((S[k] || S[cur]).sitExtra || {})[m] || {}; return { cob: (x.cob || {})[key] || '', he: (x.he || {})[key] || '', hed: (x.hed || {})[key] || null, jus: (x.jus || {})[key] || null }; };
export const sitExtraMes = m => (S[cur].sitExtra || {})[m] || { cob: {}, he: {}, hed: {}, jus: {} };
// Mover de rota no dia (contas/mover-rota.js): mov = { 'id|data': { de, para, st, ... } }; movK diz qual chave mudou
// (as regras do banco conferem só ela).
export const movMes = (m, k = cur) => (((S[k] || S[cur]).sitExtra || {})[m] || {}).mov || {};
export function setMov(key, val, k = cur) {
  const m = key.split('|')[1].slice(0, 7); const x = (S[k].sitExtra[m] ||= { cob: {}, he: {}, hed: {}, jus: {}, ck: {}, mov: {} }); (x.mov ||= {})[key] = val; changed();
  return track(setDoc(doc(db, C('situacao', k), m), { mov: { [key]: val }, movK: key, ...marca() }, { merge: true }));
}


// ---------- gravações ----------
// changes: [{ pid, str, k, motivo }] — todos do mesmo documento de semana
export function setStatusMany(docId, changes) {
  const args = [];
  const finalStr = {};
  for (const c of changes) finalStr[c.pid] = c.str;
  for (const [pid, str] of Object.entries(finalStr)) args.push(new FieldPath('s', pid), str);
  for (const c of changes) args.push(new FieldPath('m', c.pid + '|' + c.k), c.motivo ? c.motivo : deleteField());
  args.push('atualizadoEm', serverTimestamp(), 'atualizadoPor', me.uid);
  return track(updateDoc(doc(db, C('semanas'), docId), ...args));
}
// Atividade fora da programação: o coordenador ou supervisor programa uma atividade num dia (s fica 'P') e marca fp;
// o líder aponta como qualquer outra. info = { por, nome, em } para incluir; null para tirar (volta a '_').
export function setForaProg(docId, pid, k, str, info) {
  return track(updateDoc(doc(db, C('semanas'), docId), new FieldPath('s', pid), str, new FieldPath('fp', pid + '|' + k), info || deleteField(), 'atualizadoEm', serverTimestamp(), 'atualizadoPor', me.uid));
}
// Aprovar ou devolver apontamentos (supervisor, coordenador, gestor, administrador). itens: { 'pid|dia': { s, c, mot? } }
export function setAprov(docId, area, mes, itens) {
  const v = {}; const em = new Date().toISOString();
  const ant = st0().aprov[docId] || {};
  for (const [k, x] of Object.entries(itens)) v[k] = comHistorico({ ...x, por: me.uid, nome: me.nome || me.login || '', em }, ant[k]);
  st0().aprov[docId] = { ...(st0().aprov[docId] || {}), ...v };
  return track(setDoc(doc(db, C('aprov'), docId), { area, mes, v }, { merge: true }));
}
// Validação das fotos pelo Técnico de Processo (separada da aprovação do supervisor): aprov/{id}.vf { 'pid|dia': { por, nome, em } }.
// chaves = ['pid|dia', ...]; desfazer = true tira a validação; extra = { s: 'R', mot } para "não validar" (recusar).
export function setValFotos(docId, area, mes, chaves, desfazer = false, extra = null) {
  const em = new Date().toISOString(); const vf = {}; const loc = (st0().vfotos[docId] = { ...(st0().vfotos[docId] || {}) });
  for (const k of chaves) { if (desfazer) { vf[k] = deleteField(); delete loc[k]; } else loc[k] = vf[k] = { ...(extra || {}), por: me.uid, nome: me.nome || me.login || '', em }; }
  return track(setDoc(doc(db, C('aprov'), docId), { area, mes, vf }, { merge: true }));
}
const st0 = () => S[cur];
// k = conjunto (Pátio ou Bateria); sem k, o conjunto aberto. Usado para lançar a hora extra de quem cobre em outro conjunto.
// qm = quem mudou e quando (contas/janela-situacao.js › marcaQuem), na mesma gravação: aparece na janela da Escala do dia.
export function setSit(key, code, k = cur) {
  const m = key.split('|')[1].slice(0, 7); const qm = marcaQuem(me && (me.nome || me.login), agoraLocal(), code);
  const x = (S[k] && S[k].sitExtra[m]); if (x) (x.qm ||= {})[key] = qm;
  return track(setDoc(doc(db, C('situacao', k), m), { v: { [key]: code || deleteField() }, qm: { [key]: qm }, sitK: key, ...marca() }, { merge: true }));
}
export const sitQuem = (key, k = cur) => lerQuem((((S[k] || S[cur]).sitExtra || {})[key.split('|')[1].slice(0, 7)] || {}).qm?.[key]);
export function setSitExtra(campo, key, val, k = cur) {
  const m = key.split('|')[1].slice(0, 7);
  return track(setDoc(doc(db, C('situacao', k), m), { [campo]: { [key]: val || deleteField() }, sitK: key, ...marca() }, { merge: true }));
}
export const savePlano = (area, itens) => track(setDoc(doc(db, C('plano'), area), { itens }));
// k = conjunto (patio | bateria); o cadastro do Efetivo grava nos dois, seja qual for o módulo aberto.
// Número do colaborador (C012, B034): o maior já usado no conjunto fica guardado junto da lista (maiorId) e só cresce,
// para que um número liberado (pessoa excluída ou que mudou de conjunto) nunca seja dado a outra pessoa.
const numId = id => parseInt(String(id || '').replace(/\D/g, ''), 10) || 0;
export function maiorIdUsado(k) { const st = S[k]; let m = st.maiorId || 0; for (const l of Object.values(st.colabs || {})) for (const x of l) m = Math.max(m, numId(x.id)); return m; }
export function salvarColabsArea(area, itens, k = setDaArea(area) || cur) {
  const maiorId = Math.max(maiorIdUsado(k), ...itens.map(x => numId(x.id))); S[k].maiorId = maiorId;
  return track(setDoc(doc(db, C('colaboradores', k), area), { itens, maiorId, ...marca() }));
}
export const saveRotas = rotas => track(updateDoc(doc(db, C('config'), 'sistema'), { rotas }));
// Nova área (Administração › Rotas e configurações): grava em config/areas e cria as semanas vazias da área nos meses já
// gerados, da semana atual em diante (o plano padrão da área preenche depois, como nas outras áreas).
export async function criarArea(k, nome, curto) {
  await track(setDoc(doc(db, 'config', 'areas'), { [k]: arrayUnion(nome), nomes: { [nome]: curto }, atualizadoEm: serverTimestamp(), atualizadoPor: me.uid }, { merge: true }));
  aplicarAreasExtras({ ...(cache.areasCfg || {}), [k]: [...((cache.areasCfg || {})[k] || []), nome], nomes: { ...((cache.areasCfg || {}).nomes || {}), [nome]: curto } });
  const desde = weekOf(today()), mesAtual = today().slice(0, 7);
  for (const m of ((S[k].config && S[k].config.meses) || []).filter(x => x >= mesAtual)) await gerarMes(m, {}, desde, k);
}
export const saveConfig = patch => track(updateDoc(doc(db, C('config'), 'sistema'), patch));

// Grava um lote e espera o servidor (sem sinal a tela nem começa): a tela mostra o progresso e para no erro.
async function gravarLote(b) { const it = entrar(); try { await b.commit(); sair(it, true); } catch (e) { sair(it); falhou(it, e); throw e; } }
// Quem gravou e quando: o banco exige nas coleções principais (semanas, presença, cadastro, fichas; firestore.rules › marcaOk).
function marca() { return { atualizadoEm: serverTimestamp(), atualizadoPor: me.uid }; }
// Estado da conexão para as partes separadas deste arquivo (data-fotos.js). Lido na hora de cada chamada (getters).
export const interno = { get db() { return db; }, get me() { return me; }, get cur() { return cur; }, get cb() { return cb; }, get dataSubs() { return dataSubs; }, cache, changed, onSnapshot, getDocs, getDoc, C, track, gravarLote, marca, toLocal, ouvirIncremental };
export * from './data-fotos.js';
// Apaga o acesso: sem o cadastro e sem o login, a pessoa não entra mais.
// (A conta interna do Firebase Authentication fica órfã e pode ser apagada no console, se quiser.)
export async function excluirUsuario(uid) {
  if (uid === me.uid) throw new Error('Você não pode apagar o seu próprio usuário.');
  const u = (await getDoc(doc(db, 'usuarios', uid))).data();
  const b = writeBatch(db);
  b.delete(doc(db, 'usuarios', uid));
  if (u && u.login) { const l = await getDoc(doc(db, 'logins', u.login)); if (l.exists() && l.data().uid === uid) b.delete(l.ref); }
  await track(b.commit());
}
// ---------- avisos no celular ----------
const TOKEN_LS = 'dikma-aviso-token';
export async function avisosSuportados() {
  try { return 'Notification' in window && 'serviceWorker' in navigator && location.protocol === 'https:' && await mensagensSuportadas(); } catch (e) { return false; }
}
export async function ativarAvisos(prefs) {
  const vapid = cache.avisosCfg && cache.avisosCfg.vapid;
  if (!vapid) throw new Error('O administrador ainda não configurou os avisos (falta a chave Web Push).');
  if (!(await avisosSuportados())) throw new Error('Este navegador não recebe avisos. No iPhone, primeiro adicione o sistema à tela de início (Compartilhar › Adicionar à Tela de Início) e abra por lá.');
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('Os avisos foram bloqueados neste aparelho. Libere nas configurações do navegador (cadeado ao lado do endereço › Notificações).');
  const reg = await navigator.serviceWorker.register('sw.js');
  await navigator.serviceWorker.ready;
  const token = await getToken(getMessaging(fbApp), { vapidKey: vapid, serviceWorkerRegistration: reg });
  if (!token) throw new Error('Não foi possível ativar os avisos neste aparelho.');
  try { localStorage.setItem(TOKEN_LS, token); } catch (e) { /* ignora */ }
  await setDoc(doc(db, 'avisos', me.uid), { tokens: arrayUnion(token), prefs, atualizadoEm: serverTimestamp() }, { merge: true });
}
export const avisoAtivoAqui = () => { try { const t = localStorage.getItem(TOKEN_LS); return !!t && !!(cache.meusAvisos && (cache.meusAvisos.tokens || []).includes(t)); } catch (e) { return false; } };
export async function desativarAvisos() {
  let t = null; try { t = localStorage.getItem(TOKEN_LS); localStorage.removeItem(TOKEN_LS); } catch (e) { /* ignora */ }
  try { await deleteToken(getMessaging(fbApp)); } catch (e) { /* já estava sem token */ }
  const atual = (cache.meusAvisos && cache.meusAvisos.tokens) || [];
  await setDoc(doc(db, 'avisos', me.uid), { tokens: atual.filter(x => x !== t), atualizadoEm: serverTimestamp() }, { merge: true });
}
export const salvarPrefsAvisos = prefs => track(setDoc(doc(db, 'avisos', me.uid), { prefs, atualizadoEm: serverTimestamp() }, { merge: true }));
export const funcoesSalvar = lista => track(setDoc(doc(db, 'config', 'funcoes'), { lista, ...marca() }));
export const salvarEscalas = cfg => track(setDoc(doc(db, 'config', 'escalas'), { ...cfg, atualizadoEm: serverTimestamp(), por: me.nome || me.login || '' }));
// Indicadores do contrato: metas, valores de ICCC/ICCP e o histórico (Gestor dos Indicadores e administrador; firestore.rules).
export const indSalvar = patch => track(setDoc(doc(db, 'config', 'indicadores'), { ...patch, atualizadoEm: serverTimestamp(), por: me.nome || me.login || '' }, { merge: true }));
// Gestão › Medição (medicao/{AAAA-MM}: lançado, ocultos e registros digitados; contas/medicao.js). O mês é lido quando a
// tela abre; até 3 meses ficam ligados (os mais antigos saem). Grava quem edita a Medição (firestore.rules).
const medSubs = new Map(); cache.med = {};
export function medWatch(ym) {
  if (medSubs.has(ym)) return;
  if (medSubs.size >= 3) { const [k, f] = medSubs.entries().next().value; f(); medSubs.delete(k); delete cache.med[k]; }
  medSubs.set(ym, onSnapshot(doc(db, 'medicao', ym), s => { cache.med[ym] = { d: s.exists() ? s.data() : {}, loaded: true }; changed(); },
    e => { cache.med[ym] = { d: {}, loaded: true, erro: e.code || e.message || 'erro' }; changed(); }));
}
// config/medicao: contratado por função, de-para de cargos e equipamentos do contrato, por conjunto (contas/medicao-contrato.js).
let medCfgSub = null;
export function medCfgWatch() {
  if (!me || medCfgSub) return;
  medCfgSub = onSnapshot(doc(db, 'config', 'medicao'), s => { cache.medCfg = s.exists() ? s.data() : {}; changed(); },
    e => { cache.medCfg = { erro: e.code || 'erro' }; medCfgSub = parada; aposErro(e, () => { if (medCfgSub === parada) medCfgSub = null; }); changed(); });
}
export const medCfgGravar = (k, val) => track(setDoc(doc(db, 'config', 'medicao'), { [k]: val, ...marca() }, { mergeFields: [k, 'atualizadoEm', 'atualizadoPor'] }));
// campo: l (lançado) · oc (oculto) · man (digitado); val = null apaga.
// Medição › Fechamento (medFech/{AAAA-MM}; contas/medicao-fechamento.js): status, foto do fechamento, justificativas e números
// da planilha oficial. medFechGravar troca os campos inteiros (a foto nova não se mistura com a antiga); medFechItem grava
// um item de um mapa (justificativa de um alerta, números da planilha de um conjunto).
const mfSubs = new Map(); cache.medFech = {};
export function medFechWatch(ym) {
  if (!me || mfSubs.has(ym)) return;
  mfSubs.set(ym, onSnapshot(doc(db, 'medFech', ym), s => { cache.medFech[ym] = { d: s.exists() ? s.data() : {}, loaded: true }; changed(); },
    e => { cache.medFech[ym] = { d: {}, loaded: true, erro: e.code || e.message || 'erro' }; mfSubs.set(ym, parada); aposErro(e, () => { if (mfSubs.get(ym) === parada) mfSubs.delete(ym); }); changed(); }));
}
// Meses anteriores (evolução no Painel): uma leitura só de cada mês, sem escuta; o mês com escuta aberta já está no cache.
const mfLidos = new Set();
export function medFechLer(yms) {
  if (!me) return;
  for (const ym of yms) {
    if (mfLidos.has(ym) || mfSubs.has(ym)) continue; mfLidos.add(ym);
    getDoc(doc(db, 'medFech', ym)).then(s => { if (!mfSubs.has(ym)) { cache.medFech[ym] = { d: s.exists() ? s.data() : {}, loaded: true }; changed(); } },
      e => { if (!mfSubs.has(ym)) { cache.medFech[ym] = { d: {}, loaded: true, erro: e.code || 'erro' }; changed(); } });
  }
}
export const medFechGravar = (ym, campos) => track(setDoc(doc(db, 'medFech', ym), { ...campos, ...marca() }, { mergeFields: [...Object.keys(campos), 'atualizadoEm', 'atualizadoPor'] }));
export const medFechItem = (ym, campo, id, val) => track(setDoc(doc(db, 'medFech', ym), { [campo]: { [id]: val == null ? deleteField() : val }, ...marca() }, { merge: true }));
// Medição › Prévia por período (medPrevia/{id}; contas/medicao-previa.js): as 40 mais novas, só leitura e criação. A
// prévia nunca muda depois de gerada; só passa a "substituida" quando sai uma versão mais nova do mesmo período.
let mpvSub = null;
export function medPreviaWatch() {
  if (!me || mpvSub) return;
  mpvSub = onSnapshot(query(collection(db, 'medPrevia'), orderBy('em', 'desc'), limit(40)), qs => { cache.medPrevia = { l: qs.docs.map(d => ({ id: d.id, ...d.data() })), loaded: true }; changed(); },
    e => { cache.medPrevia = { l: [], loaded: true, erro: e.code || 'erro' }; mpvSub = parada; aposErro(e, () => { if (mpvSub === parada) mpvSub = null; }); changed(); });
}
export const medPreviaAdd = rec => track(addDoc(collection(db, 'medPrevia'), { ...rec, ...marca() }).then(r => r.id));
export const medPreviaSubst = id => track(updateDoc(doc(db, 'medPrevia', id), { st: 'substituida', ...marca() }));
export const medGravar = (ym, campo, id, val) => track(setDoc(doc(db, 'medicao', ym), { [campo]: { [id]: val == null ? deleteField() : val }, ...marca() }, { merge: true }));
// Escuta que falhou NÃO reabre no próximo desenho: cada tentativa recusada pelas regras conta 1 leitura na cota grátis e a
// tela redesenha até 4 vezes por segundo (achado de 24/11: telas sem permissão, como Causas e ações sem a Gestão, gastavam
// milhares de leituras por hora). Sem permissão: fica assim até sair e entrar (stopData › pararTelas reabre); outro erro: tenta de novo depois de 1 minuto.
const ESPERA_ERRO = 60000;
const parada = () => {};
function aposErro(e, liberar) { if (!e || e.code !== 'permission-denied') setTimeout(liberar, ESPERA_ERRO); }
// Passagem de turno (passagem/{conj}_{AAAA-MM-DD}_{ÁREA}; telas/meu-turno.js): recados do líder ao próximo turno.
// Uma escuta por documento aberto (hoje e ontem da área): 1 leitura cada ao abrir, e só o que mudar depois.
const passSubs = new Map(); cache.passagem = {};
export function passagemWatch(conj, data, area) {
  const id = `${conj}_${data}_${area}`; if (!me || passSubs.has(id)) return;
  passSubs.set(id, onSnapshot(doc(db, 'passagem', id), s => { cache.passagem[id] = { r: (s.exists() && s.data().r) || [], loaded: true }; changed(); },
    e => { cache.passagem[id] = { r: [], loaded: true, erro: e.code || 'erro' }; passSubs.set(id, parada); aposErro(e, () => { if (passSubs.get(id) === parada) passSubs.delete(id); }); changed(); }));
}
export function passagemAdd(conj, data, area, rec) {
  const id = `${conj}_${data}_${area}`;
  const atual = (cache.passagem[id] && cache.passagem[id].r) || [];
  const r = [...atual, rec].slice(-30);
  cache.passagem[id] = { r, loaded: true }; changed();
  return track(setDoc(doc(db, 'passagem', id), { conj, area, data, r, por: me.uid, em: serverTimestamp() }));
}
// Gestão › Minha agenda (agenda/{id}, campo uid = dono; contas/agenda.js). Lê os itens da própria pessoa e as anotações
// compartilhadas com ela (comp contém o uid dela), quando a tela abre; as regras do banco recusam o resto.
let agSub = null, agCompSub = null, agUid = ''; cache.agenda = { d: {}, loaded: false }; cache.agendaComp = { d: {}, loaded: false };
function agParar() {
  for (const f of [agSub, agCompSub]) if (f) { try { f(); } catch (e) { /* já fechado */ } }
  agSub = null; agCompSub = null; agUid = ''; cache.agenda = { d: {}, loaded: false }; cache.agendaComp = { d: {}, loaded: false };
}
export function agendaWatch() {
  if (!me) return;
  if (agSub && agUid === me.uid) return;
  agParar(); agUid = me.uid;
  const ler = qs => { const d = {}; qs.forEach(x => { d[x.id] = { id: x.id, ...x.data({ serverTimestamps: 'estimate' }) }; }); return d; };
  agSub = onSnapshot(query(collection(db, 'agenda'), where('uid', '==', me.uid)), qs => { cache.agenda = { d: ler(qs), loaded: true }; changed(); },
    e => { cache.agenda = { d: {}, loaded: true, erro: e.code || e.message || 'erro' }; agSub = parada; aposErro(e, () => { if (agSub === parada) agSub = null; }); changed(); });
  agCompSub = onSnapshot(query(collection(db, 'agenda'), where('comp', 'array-contains', me.uid)), qs => { cache.agendaComp = { d: ler(qs), loaded: true }; changed(); },
    () => { cache.agendaComp = { d: {}, loaded: true }; changed(); });
}
export const agendaNovoId = () => doc(collection(db, 'agenda')).id;
// novo = true na criação (grava o dono e quando foi criado); depois, só os campos mandados.
export function agendaSalvar(id, dados, novo = false) {
  const x = novo ? { ...dados, uid: me.uid, donoNome: me.nome || me.login || '', criadoEm: new Date().toISOString(), ...marca() } : { ...dados, ...marca() };
  cache.agenda.d[id] = { ...(cache.agenda.d[id] || {}), id, ...x, atualizadoEm: new Date().toISOString() }; changed();
  return track(setDoc(doc(db, 'agenda', id), x, { merge: true }));
}
export function agendaApagar(id) { delete cache.agenda.d[id]; changed(); const b = writeBatch(db); b.delete(doc(db, 'agenda', id)); return track(b.commit()); }
// Gestão › Escala do mês (escmes/{conjunto}_{AAAA-MM}; contas/escala-mes.js). Escuta só o mês aberto na tela.
cache.escmes = {};
const emSubs = new Map();
export function escMesWatch(k, mes) {
  if (!me) return;
  const id = k + '_' + mes, ch = me.uid + '|' + id;
  if (emSubs.has(ch)) return;
  emSubs.set(ch, onSnapshot(doc(db, 'escmes', id), s => { cache.escmes[id] = { d: s.exists() ? s.data({ serverTimestamps: 'estimate' }) : null, loaded: true }; changed(); },
    e => { cache.escmes[id] = { d: null, loaded: true, erro: e.code || e.message || 'erro' }; emSubs.set(ch, parada); aposErro(e, () => { if (emSubs.get(ch) === parada) emSubs.delete(ch); }); changed(); }));
}
// Grava o documento inteiro (sem juntar com o anterior: quem voltou para a rota do cadastro sai do plano).
export function escMesSalvar(k, mes, dados) {
  const id = k + '_' + mes;
  const x = { ...dados, set: k, mes, atualizadoNome: me.nome || me.login || '' };
  cache.escmes[id] = { d: { ...x, atualizadoEm: new Date().toISOString(), atualizadoPor: me.uid }, loaded: true }; changed();
  return track(setDoc(doc(db, 'escmes', id), { ...x, ...marca() }));
}
// Gestão › Reconhecimento (reconh/{id}; contas/reconhecimento.js): destaques da competência e do conjunto abertos na
// tela (até 4 ficam ligados). Lê quem tem a Gestão no conjunto; grava o supervisor/coordenador/gestor (confirmado) e o
// líder (indicado); firestore.rules › reconh.
cache.rec = {};
const recSubs = new Map();
export function recWatch(comp, k) {
  if (!me) return;
  const ch = comp + '|' + k; if (recSubs.has(ch)) return;
  if (recSubs.size >= 4) { const [c0, f] = recSubs.entries().next().value; try { f(); } catch (e) { /* já fechado */ } recSubs.delete(c0); delete cache.rec[c0]; }
  recSubs.set(ch, onSnapshot(query(collection(db, 'reconh'), where('comp', '==', comp), where('conj', '==', k)), qs => { cache.rec[ch] = { d: Object.fromEntries(qs.docs.map(d => [d.id, { id: d.id, ...d.data() }])), loaded: true }; changed(); },
    e => { cache.rec[ch] = { d: {}, loaded: true, erro: e.code || e.message || 'erro' }; recSubs.set(ch, parada); aposErro(e, () => { if (recSubs.get(ch) === parada) recSubs.delete(ch); }); changed(); }));
}
export const recNovoId = () => doc(collection(db, 'reconh')).id;
export function recSalvar(id, dados) {
  const ch = dados.comp + '|' + dados.conj; const c = (cache.rec[ch] ||= { d: {}, loaded: true });
  c.d = { ...c.d, [id]: { ...(c.d[id] || {}), id, ...dados } }; changed();
  return track(setDoc(doc(db, 'reconh', id), { ...dados, ...marca() }, { merge: true }));
}
export function recApagar(id, comp, k) { const c = cache.rec[comp + '|' + k]; if (c) { c.d = { ...c.d }; delete c.d[id]; } changed(); const b = writeBatch(db); b.delete(doc(db, 'reconh', id)); return track(b.commit()); }
// Folhas fechadas do Reconhecimento (reconhf/{conjunto}_{competência}): todas as do conjunto aberto (uma por mês).
cache.recF = {};
const recFSubs = new Map();
export function recFechWatch(k) {
  if (!me || recFSubs.has(k)) return;
  recFSubs.set(k, onSnapshot(query(collection(db, 'reconhf'), where('conj', '==', k)), qs => { cache.recF[k] = { d: Object.fromEntries(qs.docs.map(d => [d.id, { id: d.id, ...d.data() }])), loaded: true }; changed(); },
    e => { cache.recF[k] = { d: {}, loaded: true, erro: e.code || e.message || 'erro' }; recFSubs.set(k, parada); aposErro(e, () => { if (recFSubs.get(k) === parada) recFSubs.delete(k); }); changed(); }));
}
export function recFechar(k, comp, dados) {
  const id = k + '_' + comp; const c = (cache.recF[k] ||= { d: {}, loaded: true });
  c.d = { ...c.d, [id]: { id, ...dados, comp, conj: k } }; changed();
  return track(setDoc(doc(db, 'reconhf', id), { ...dados, comp, conj: k, ...marca() }));
}
// Regulamento editável (config/reconhecimento): todos da Gestão leem; coordenador, gestor e administrador gravam.
let recCfgSub = null; cache.recCfg = { loaded: false, d: null };
export function recCfgWatch() {
  if (!me || recCfgSub) return;
  recCfgSub = onSnapshot(doc(db, 'config', 'reconhecimento'), s => { cache.recCfg = { loaded: true, d: s.exists() ? s.data() : null }; changed(); },
    e => { cache.recCfg = { loaded: true, d: null, erro: e.code || e.message || 'erro' }; recCfgSub = parada; aposErro(e, () => { if (recCfgSub === parada) recCfgSub = null; }); changed(); });
}
export function recCfgSalvar(dados) {
  cache.recCfg = { loaded: true, d: { ...(cache.recCfg.d || {}), ...dados } }; changed();
  return track(setDoc(doc(db, 'config', 'reconhecimento'), { ...dados, ...marca() }));
}
export function recReabrir(k, comp) { const id = k + '_' + comp; const c = cache.recF[k]; if (c) { c.d = { ...c.d }; delete c.d[id]; } changed(); const b = writeBatch(db); b.delete(doc(db, 'reconhf', id)); return track(b.commit()); }
// Escalas do mês aprovadas (todas as do banco; RH › Colaboradores mostra os ajustes pendentes). Lê o RH · Administrativo
// e o administrador (firestore.rules › escmes). cache.escmesAprov = { loaded, l: [docs], erro }.
cache.escmesAprov = { loaded: false, l: [] };
let emAprSub = null;
export function escMesAprovadasWatch() {
  if (!me || emAprSub) return;
  emAprSub = onSnapshot(query(collection(db, 'escmes'), where('st', 'in', ['aprovado', 'confirmado'])), qs => {
    cache.escmesAprov = { loaded: true, l: qs.docs.map(x => ({ id: x.id, ...x.data({ serverTimestamps: 'estimate' }) })) }; changed();
  }, e => { cache.escmesAprov = { loaded: true, l: [], erro: e.code || e.message || 'erro' }; emAprSub = parada; aposErro(e, () => { if (emAprSub === parada) emAprSub = null; }); changed(); });
}
// ---------- Atestados (contas/atestados.js; firestore.rules › atestados) ----------
// atestados/{id} (sem a foto completa; as miniaturas ficam em minis[]) e atestadosFoto/{id} (uma foto por documento).
// O RH · Administrativo e o administrador escutam os dos últimos 13 meses; os outros, só os que eles mesmos lançaram
// (o banco não deixa ler os dos outros). config/atestados = prazo de entrega e alerta do INSS (RH e administrador gravam).
let atSub = null, atModo = '', atCfgSub = null;
cache.atest = { d: {}, loaded: false }; cache.atCfg = { loaded: false, d: null };
const tsMs = t => (t && t.toMillis ? t.toMillis() : t instanceof Date ? t.getTime() : typeof t === 'number' ? t : t ? Date.parse(t) || 0 : 0);
const deAt = x => { const d = x.data({ serverTimestamps: 'estimate' }); return { id: x.id, ...d, em: tsMs(d.em), confEm: tsMs(d.confEm), fotosApagadasEm: tsMs(d.fotosApagadasEm) }; };
export function atWatch(rh) {
  if (!me) return;
  if (!atCfgSub) atCfgSub = onSnapshot(doc(db, 'config', 'atestados'), s => { cache.atCfg = { loaded: true, d: s.exists() ? s.data() : null }; changed(); },
    e => { cache.atCfg = { loaded: true, d: null }; atCfgSub = parada; aposErro(e, () => { if (atCfgSub === parada) atCfgSub = null; }); changed(); });
  const modo = (rh ? 'rh|' : 'eu|') + me.uid;
  if (atSub && atModo === modo) return;
  if (atSub && atSub !== parada) { try { atSub(); } catch (e) { /* já fechado */ } }
  atModo = modo; cache.atest = { d: {}, loaded: false };
  const q = rh ? query(collection(db, 'atestados'), where('ini', '>=', addMonth(today().slice(0, 7), -13) + '-01')) : query(collection(db, 'atestados'), where('por', '==', me.uid));
  atSub = onSnapshot(q, qs => { const d = {}; qs.forEach(x => { d[x.id] = deAt(x); }); cache.atest = { d, loaded: true, rh: !!rh }; changed(); },
    e => { cache.atest = { d: {}, loaded: true, erro: e.code || e.message || 'erro' }; atSub = parada; aposErro(e, () => { if (atSub === parada) atSub = null; }); changed(); });
}
export const atNovoId = () => doc(collection(db, 'atestados')).id;
// ---- Pré-uso dos equipamentos (contas/preuso.js, telas/preuso.js): checklists dos últimos dias, fotos e crachás ----
let puSub = null, puDe = '', craSub = null;
const dePu = x => { const d = x.data({ serverTimestamps: 'estimate' }); return { id: x.id, ...d, em: tsMs(d.em) }; };
export function puWatch(de) {
  if (!me || (puSub && puDe === de)) return;
  if (puSub && puSub !== parada) { try { puSub(); } catch (e) { /* já fechado */ } }
  puDe = de; cache.preuso = { d: {}, loaded: false };
  puSub = onSnapshot(query(collection(db, 'preuso'), where('data', '>=', de)), qs => { const d = {}; qs.forEach(x => { d[x.id] = dePu(x); }); cache.preuso = { d, loaded: true }; changed(); },
    e => { cache.preuso = { d: {}, loaded: true, erro: e.code || e.message || 'erro' }; puSub = parada; aposErro(e, () => { if (puSub === parada) puSub = null; }); changed(); });
}
// Um checklist só (consulta pelo QR, sem ligar a escuta da lista): os últimos do crachá ou do equipamento.
export async function puUltimos(campo, valor, n = 5) {
  const qs = await getDocs(query(collection(db, 'preuso'), where(campo, '==', valor), orderBy('em', 'desc'), limit(n)));
  return qs.docs.map(dePu);
}
export const puNovoId = () => doc(collection(db, 'preuso')).id;
// Grava o checklist e as fotos num lote só (sem sinal, sobe tudo junto quando a conexão voltar). fotos = [{ dados, ordem, n }].
export function puSalvar(id, dados, fotos = []) {
  const x = { ...dados, por: me.uid, porNome: me.nome || me.login || '', em: serverTimestamp(), visto: null, trat: {}, parada: null, ...marca() };
  if (cache.preuso) { cache.preuso.d[id] = { id, ...x, em: Date.now() }; changed(); }
  const b = writeBatch(db); b.set(doc(db, 'preuso', id), x);
  for (const f of fotos) b.set(doc(collection(db, 'preusoFoto')), { pid: id, por: me.uid, ordem: f.ordem, n: f.n, dados: f.dados, em: serverTimestamp() });
  // Resumo para a consulta sem login (quem é de fora da Dikma): o último checklist do crachá e do equipamento.
  const pub = { ...resumoPublico(dados), por: me.uid, em: serverTimestamp() };
  b.set(doc(db, 'preusoPub', idPublico('e', dados.eq)), pub);
  const fim = track(b.commit());
  // Resumo do crachá com os últimos checklists (juntarHist): lê o que já existe (do servidor ou da cópia do aparelho, sem
  // sinal) e grava por cima. Sem nada para ler, começa a lista de novo.
  if (dados.cra) {
    const ref = doc(db, 'preusoPub', idPublico('c', dados.cra));
    getDocFB(ref).then(x => (x.exists() ? x.data() : null), () => null)
      .then(ant => track(setDoc(ref, { ...pub, hist: juntarHist(ant, resumoPublico(dados)) })));
  }
  return fim;
}
// Checklist de quem é de fora da Dikma, sem login (preusoExt): só cria. A equipe do pré-uso lê os últimos e dá o visto.
export function puExterno(item) { return addDoc(collection(db, 'preusoExt'), { ...item, em: serverTimestamp() }); }
export async function puExternos(n = 50) {
  const qs = await getDocs(query(collection(db, 'preusoExt'), orderBy('em', 'desc'), limit(n)));
  return qs.docs.map(dePu);
}
export const puExtVisto = (id, visto) => updateDoc(doc(db, 'preusoExt', id), { visto });
// Consulta sem login: lê só aquele resumo (null se não houver).
export async function puPublico(id) { const s = await getDoc(doc(db, 'preusoPub', id)); return s.exists() ? s.data() : null; }
// Visto do supervisor, tratativa de um item ou parada confirmada (campos = { visto } | { 'trat.N': {...} } | { parada }).
export function puAtualizar(id, campos) {
  const atual = cache.preuso && cache.preuso.d[id];
  if (atual) { const n = { ...atual }; for (const [k, v] of Object.entries(campos)) { if (k.startsWith('trat.')) n.trat = { ...(n.trat || {}), [k.slice(5)]: v }; else n[k] = v; } cache.preuso.d[id] = n; changed(); }
  return track(updateDoc(doc(db, 'preuso', id), { ...campos, ...marca() }));
}
// Apagar um checklist (só o administrador, firestore.rules): o checklist e as fotos dele, num lote só.
export async function puApagar(id) {
  const fs = await getDocs(query(collection(db, 'preusoFoto'), where('pid', '==', id)));
  const b = writeBatch(db); b.delete(doc(db, 'preuso', id)); fs.docs.forEach(x => b.delete(x.ref));
  await gravarLote(b);
  if (cache.preuso && cache.preuso.d) { delete cache.preuso.d[id]; changed(); }
}
export async function puExtApagar(id) { const b = writeBatch(db); b.delete(doc(db, 'preusoExt', id)); await gravarLote(b); }
export async function puFotos(pid) {
  const qs = await getDocs(query(collection(db, 'preusoFoto'), where('pid', '==', pid)));
  return qs.docs.map(x => ({ id: x.id, ...x.data() })).sort((a, b) => (a.ordem || 0) - (b.ordem || 0));
}
// Crachás: quem lê o QR lê só aquele código; a lista inteira é do supervisor para cima e do administrador.
export async function crachaLer(cod) { const s = await getDoc(doc(db, 'crachas', cod)); return s.exists() ? { id: s.id, ...s.data() } : null; }
export function crachasWatch() {
  if (!me || craSub) return;
  cache.crachas = { d: {}, loaded: false };
  craSub = onSnapshot(collection(db, 'crachas'), qs => { const d = {}; qs.forEach(x => { d[x.id] = { id: x.id, ...x.data() }; }); cache.crachas = { d, loaded: true }; changed(); },
    e => { cache.crachas = { d: {}, loaded: true, erro: e.code || e.message || 'erro' }; craSub = parada; aposErro(e, () => { if (craSub === parada) craSub = null; }); changed(); });
}
export function crachaSalvar(cod, dados, novo) {
  const x = novo ? { ...dados, por: me.uid, porNome: me.nome || me.login || '', em: serverTimestamp(), ...marca() } : { ...dados, ...marca() };
  if (cache.crachas) { cache.crachas.d[cod] = { ...(cache.crachas.d[cod] || {}), id: cod, ...x }; changed(); }
  return track(novo ? setDoc(doc(db, 'crachas', cod), x) : updateDoc(doc(db, 'crachas', cod), x));
}

// Grava o atestado e as fotos novas num lote só (sem sinal, sobe tudo junto). fotos = [{ dados, ordem }]; as partes
// de um PDF levam também { arq, parte, partes } (contas/atestados.js › partirPdf).
export function atSalvar(id, dados, novo = false, fotos = []) {
  const x = novo ? { ...dados, por: me.uid, porNome: me.nome || me.login || '', em: serverTimestamp(), st: 'conferir', ...marca() } : { ...dados, ...marca() };
  cache.atest.d[id] = { ...(cache.atest.d[id] || {}), id, ...x, em: novo ? Date.now() : (cache.atest.d[id] || {}).em }; changed();
  const b = writeBatch(db); b.set(doc(db, 'atestados', id), x, { merge: true });
  for (const f of fotos) b.set(doc(collection(db, 'atestadosFoto')), { aid: id, por: me.uid, conj: dados.conj || (cache.atest.d[id] || {}).conj, area: dados.area || (cache.atest.d[id] || {}).area, ordem: f.ordem, dados: f.dados, ...(f.arq ? { arq: f.arq, parte: f.parte, partes: f.partes } : {}), em: serverTimestamp() });
  return track(b.commit());
}
// Fotos completas de um atestado (só ao abrir). Quem não é do RH só lê as que ele mesmo pôs.
export async function atFotos(aid, rh) {
  const conds = [where('aid', '==', aid)]; if (!rh) conds.push(where('por', '==', me.uid));
  const qs = await getDocs(query(collection(db, 'atestadosFoto'), ...conds));
  return qs.docs.map(x => ({ id: x.id, ...x.data() })).sort((a, b) => (a.ordem || 0) - (b.ordem || 0));
}
// Apaga uma foto ou um PDF (os documentos dele e a miniatura do atestado, no mesmo lote). fid = id ou lista de ids.
export function atApagarFoto(aid, fid, patch) {
  cache.atest.d[aid] = { ...(cache.atest.d[aid] || {}), ...patch }; changed();
  const b = writeBatch(db); for (const x of [].concat(fid || [])) b.delete(doc(db, 'atestadosFoto', x)); b.set(doc(db, 'atestados', aid), { ...patch, ...marca() }, { merge: true }); return gravarLote(b);
}
export function atApagar(id, fotoIds = []) {
  delete cache.atest.d[id]; changed();
  const b = writeBatch(db); for (const f of fotoIds) b.delete(doc(db, 'atestadosFoto', f)); b.delete(doc(db, 'atestados', id)); return gravarLote(b);
}
export const atCfgSalvar = c => { cache.atCfg = { loaded: true, d: { ...(cache.atCfg.d || {}), ...c } }; changed(); return track(setDoc(doc(db, 'config', 'atestados'), { ...c, ...marca() }, { merge: true })); };

// ---------- Folha de ponto (contas/ponto.js; telas/folha-ponto.js; firestore.rules › ponto) ----------
// ponto/{AAAA-MM-DD}: o ponto do Senior de um dia, só das matrículas que estão no sistema ({ p: { mat: { b, pv, s } }, n,
// dia, parcial, arq, gerado, hora, por, porNome, em }). Batida é dado pessoal: só o RH · Administrativo e o administrador.
// O dia aberto na tela é escutado (um documento); o fechamento do mês lê a competência uma vez (até 31 documentos).
cache.ponto = {};
const pontoSubs = new Map();
export function pontoWatch(dt) {
  if (!me || !dt || pontoSubs.has(dt)) return;
  // no máximo 4 dias escutados ao mesmo tempo (o mais antigo é fechado)
  if (pontoSubs.size >= 4) { const [k, f] = pontoSubs.entries().next().value; if (f !== parada) { try { f(); } catch (e) { /* já fechado */ } } pontoSubs.delete(k); }
  pontoSubs.set(dt, onSnapshot(doc(db, 'ponto', dt), s => { cache.ponto[dt] = s.exists() ? s.data() : null; changed(); },
    e => { cache.ponto[dt] = { erro: e.code || 'erro', p: {} }; pontoSubs.set(dt, parada); aposErro(e, () => { if (pontoSubs.get(dt) === parada) pontoSubs.delete(dt); }); changed(); }));
}
export async function pontoPeriodo(ini, fim) {
  const qs = await getDocs(query(collection(db, 'ponto'), where('dia', '>=', ini), where('dia', '<=', fim)));
  const out = {}; qs.forEach(x => { out[x.id] = x.data(); cache.ponto[x.id] = x.data(); }); changed(); return out;
}
// Resposta do líder a uma diferença do ponto (situacao.pt['PESSOA|DATA']), lida pelo RH na Folha de ponto.
export const admQuem = (conj, key) => lerQuem(((((cache.adm.qm || {})[conj] || {})[key.split('|')[1].slice(0, 7)]) || {})[key]);
export const ptResposta = (conj, key) => ((((cache.adm.pt || {})[conj] || {})[key.split('|')[1].slice(0, 7)]) || {})[key] || null;
// pontoLider/{conjunto}: o ponto dos últimos dias só com o código do dia e a entrada ({ d: { dt: { mat: 'FT|07:57' } },
// todos: matrículas do arquivo }), sem as outras batidas. Lido por quem lê a Escala do conjunto (o líder confere a equipe).
cache.pontoLider = {};
const plSubs = new Map();
export function pontoLiderWatch(conj) {
  if (!me || !conj || plSubs.has(conj)) return;
  plSubs.set(conj, onSnapshot(doc(db, 'pontoLider', conj), s => { cache.pontoLider[conj] = s.exists() ? s.data() : null; changed(); },
    e => { cache.pontoLider[conj] = null; plSubs.set(conj, parada); aposErro(e, () => { if (plSubs.get(conj) === parada) plSubs.delete(conj); }); changed(); }));
}
// dias: { dt: { p, n, parcial } } (contas/ponto.js › pontoParaBanco). Cada dia substitui o que estava gravado.
// lider: { conj: { d, todos } } (contas/ponto.js › pontoParaLider), gravado junto no último lote.
// pontoMed/{AAAA-MM}: { d: { dt: 'mat:COD[:minHE];...' } } (contas/ponto.js › pontoParaMedicao), lido pela Gestão › Medição.
cache.pontoMed = {};
const pmSubs = new Map();
export function pontoMedWatch(ym) {
  if (!me || !ym || pmSubs.has(ym)) return;
  if (pmSubs.size >= 3) { const [k, f] = pmSubs.entries().next().value; f(); pmSubs.delete(k); delete cache.pontoMed[k]; }
  pmSubs.set(ym, onSnapshot(doc(db, 'pontoMed', ym), s => { cache.pontoMed[ym] = s.exists() ? s.data() : { d: {} }; changed(); },
    e => { cache.pontoMed[ym] = { d: {}, erro: e.code || 'erro' }; pmSubs.set(ym, parada); aposErro(e, () => { if (pmSubs.get(ym) === parada) pmSubs.delete(ym); }); changed(); }));
}
export async function pontoGravar(dias, info, lider = {}, med = {}) {
  const ds = Object.keys(dias).sort(); let n = 0;
  for (let i = 0; i < ds.length; i += 200) {
    const b = writeBatch(db);
    for (const dt of ds.slice(i, i + 200)) {
      const x = { p: dias[dt].p, n: dias[dt].n, todos: dias[dt].todos || '', dia: dt, parcial: !!dias[dt].parcial, arq: String(info.arq || '').slice(0, 120), gerado: info.gerado || '', hora: info.hora || '', por: me.uid, porNome: me.nome || me.login || '', em: serverTimestamp() };
      b.set(doc(db, 'ponto', dt), x); cache.ponto[dt] = { ...x, em: Date.now() }; n++;
    }
    if (i + 200 >= ds.length) for (const [k, x] of Object.entries(lider)) b.set(doc(db, 'pontoLider', k), { d: x.d, todos: x.todos, gerado: info.gerado || '', hora: info.hora || '', por: me.uid, em: serverTimestamp() });
    if (i + 200 >= ds.length) for (const [ym, d] of Object.entries(med)) b.set(doc(db, 'pontoMed', ym), { d, gerado: info.gerado || '', por: me.uid, em: serverTimestamp() }, { merge: true });
    await gravarLote(b);
  }
  changed(); return n;
}
// Compartilhar anotação: o uid de quem tem este usuário (logins/{login} é aberto para leitura de um por vez).
export async function uidDoLogin(login) { const s = await getDoc(doc(db, 'logins', normLogin(login))); return s.exists() ? s.data().uid || '' : ''; }
// Administração › Processos e rotina (contas/processos.js): processos/config (os processos e desde quando a rotina conta) e
// rotina/{pid}_{data} (o que foi marcado). Só o administrador lê e grava; lidos quando a tela abre.
let procSub = null, rotSub = null; cache.proc = { cfg: null, docs: {}, loaded: false, rotLoaded: false };
// Ao sair, ao trocar de pessoa ou quando o acesso muda: fecha as escutas abertas pelas telas (Medição, Folha de ponto, Escala
// do mês, Atestados, Processos) e esquece o que elas leram. Antes, uma escuta recusada (ex.: a sessão expirou e a tela
// ficou aberta) continuava "parada" depois de entrar de novo e a tela mostrava "permission-denied" até recarregar a página;
// e os dados de uma pessoa (ponto, atestados) ficavam na memória quando outra entrava no mesmo aparelho.
function pararTelas() {
  const fechar = f => { if (f && f !== parada) { try { f(); } catch (e) { /* já fechado */ } } };
  passSubs.forEach(fechar); passSubs.clear(); cache.passagem = {};
  fechar(medCfgSub); medCfgSub = null; delete cache.medCfg;
  for (const m of [mfSubs, pmSubs, pontoSubs, plSubs, emSubs]) { m.forEach(fechar); m.clear(); } mfLidos.clear();
  Object.assign(cache, { medFech: {}, pontoMed: {}, ponto: {}, pontoLider: {}, escmes: {}, escmesAprov: { loaded: false, l: [] } });
  fechar(emAprSub); emAprSub = null;
  fechar(mpvSub); mpvSub = null; delete cache.medPrevia;
  fechar(atCfgSub); atCfgSub = null; fechar(atSub); atSub = null; atModo = '';
  fechar(puSub); puSub = null; puDe = ''; fechar(craSub); craSub = null; delete cache.preuso; delete cache.crachas;
  cache.atest = { d: {}, loaded: false }; cache.atCfg = { loaded: false, d: null };
  fechar(procSub); procSub = null; fechar(rotSub); rotSub = null;
  omAvSubs.forEach(fechar); omAvSubs.clear(); cache.omAvisos = {};
  cache.proc = { cfg: null, docs: {}, loaded: false, rotLoaded: false };
}
export function procWatch(desde) {
  if (procSub) return;
  procSub = onSnapshot(doc(db, 'processos', 'config'), s => { cache.proc = { ...cache.proc, cfg: s.exists() ? s.data() : null, loaded: true }; changed(); },
    e => { cache.proc = { ...cache.proc, loaded: true, erro: e.code || e.message || 'erro' }; procSub = parada; aposErro(e, () => { if (procSub === parada) procSub = null; }); changed(); });
  rotSub = onSnapshot(query(collection(db, 'rotina'), where('data', '>=', desde)), qs => { const d = {}; qs.forEach(x => { d[x.id] = x.data(); }); cache.proc = { ...cache.proc, docs: d, rotLoaded: true }; changed(); },
    e => { cache.proc = { ...cache.proc, rotLoaded: true, erro: e.code || e.message || 'erro' }; rotSub = parada; changed(); });
}
// patch: { itens: { P01: {...} }, desde, dono, donoNome } (itens[id] = null apaga um processo novo).
export function procSalvarCfg(patch) {
  const c = cache.proc.cfg || {}; const itens = { ...(c.itens || {}) };
  const x = { ...marca() };
  for (const [k, v] of Object.entries(patch)) if (k !== 'itens') x[k] = v;
  if (patch.itens) { x.itens = {}; for (const [id, v] of Object.entries(patch.itens)) { if (v == null) { delete itens[id]; x.itens[id] = deleteField(); } else { itens[id] = v; x.itens[id] = v; } } }
  cache.proc = { ...cache.proc, cfg: { ...c, ...x, itens } }; changed();
  return track(setDoc(doc(db, 'processos', 'config'), x, { merge: true }));
}
export function rotinaMarcar(id, dados) {
  cache.proc.docs = { ...cache.proc.docs, [id]: { ...(cache.proc.docs[id] || {}), ...dados } }; changed();
  return track(setDoc(doc(db, 'rotina', id), { ...dados, ...marca() }));
}
// Operação › OMs (contas/oms.js): oms/{id}, uma escuta por conjunto (Pátio, Bateria), aberta quando a tela abre.
// Quem tem a Operação no conjunto lê; quem abre, o Técnico de Processo e o administrador gravam (firestore.rules).
const omSubs = new Map(); cache.oms = {};
let omsCfgSub = null; cache.omsCfg = { loaded: false, d: null };
export function omsWatch(conj) {
  if (!omsCfgSub) omsCfgSub = onSnapshot(doc(db, 'config', 'oms'), s => { cache.omsCfg = { loaded: true, d: s.exists() ? s.data() : null }; changed(); },
    e => { cache.omsCfg = { loaded: true, d: null }; omsCfgSub = parada; aposErro(e, () => { if (omsCfgSub === parada) omsCfgSub = null; }); changed(); });
  if (omSubs.has(conj)) return;
  omSubs.set(conj, onSnapshot(query(collection(db, 'oms'), where('conj', '==', conj)), qs => { const d = {}; qs.forEach(x => { d[x.id] = { id: x.id, ...x.data() }; }); cache.oms = { ...cache.oms, [conj]: { d, loaded: true } }; changed(); },
    e => { cache.oms = { ...cache.oms, [conj]: { d: {}, loaded: true, erro: e.code || e.message || 'erro' } }; omSubs.set(conj, parada); aposErro(e, () => { if (omSubs.get(conj) === parada) omSubs.delete(conj); }); changed(); }));
}
export const omNovoId = () => doc(collection(db, 'oms')).id;
export function omSalvar(id, conj, dados, novo = false) {
  const x = novo ? { ...dados, conj, solPor: me.uid, solNome: me.nome || me.login || '', criadoEm: new Date().toISOString(), ...marca() } : { ...dados, ...marca() };
  const c = cache.oms[conj] || { d: {}, loaded: true };
  cache.oms = { ...cache.oms, [conj]: { ...c, d: { ...c.d, [id]: { ...(c.d[id] || {}), id, ...x } } } }; changed();
  return track(setDoc(doc(db, 'oms', id), x, { merge: true }));
}
// Cliente de cada conjunto (contas/oms.js › clienteDe): só o administrador escolhe.
export function omsClienteSalvar(conj, cliente) {
  const c = { ...((cache.omsCfg.d || {}).clientes || {}), [conj]: cliente };
  cache.omsCfg = { loaded: true, d: { ...(cache.omsCfg.d || {}), clientes: c } }; changed();
  return track(setDoc(doc(db, 'config', 'oms'), { clientes: c, atualizadoEm: serverTimestamp(), atualizadoPor: me.uid }, { merge: true }));
}
// Prazos de resposta do cliente por prioridade (contas/oms.js › prazosDe): só o administrador muda.
export function omsPrazosSalvar(prazos) {
  cache.omsCfg = { loaded: true, d: { ...(cache.omsCfg.d || {}), prazos } }; changed();
  return track(setDoc(doc(db, 'config', 'oms'), { prazos, atualizadoEm: serverTimestamp(), atualizadoPor: me.uid }, { merge: true }));
}
export function omApagar(id, conj) {
  const c = cache.oms[conj] || { d: {}, loaded: true }; const d = { ...c.d }; delete d[id];
  cache.oms = { ...cache.oms, [conj]: { ...c, d } }; changed();
  const b = writeBatch(db); b.delete(doc(db, 'oms', id)); return track(b.commit());
}
// Preventivas que se repetem (contas/oms-recorrentes.js): omsrec/{id}, uma escuta por conjunto, aberta pela tela das OMs.
const omRecSubs = new Map(); cache.omsRec = {};
export function omsRecWatch(conj) {
  if (omRecSubs.has(conj)) return;
  omRecSubs.set(conj, onSnapshot(query(collection(db, 'omsrec'), where('conj', '==', conj)), qs => { const d = {}; qs.forEach(x => { d[x.id] = { id: x.id, ...x.data() }; }); cache.omsRec = { ...cache.omsRec, [conj]: { d, loaded: true } }; changed(); },
    e => { cache.omsRec = { ...cache.omsRec, [conj]: { d: {}, loaded: true, erro: e.code || e.message || 'erro' } }; omRecSubs.set(conj, parada); aposErro(e, () => { if (omRecSubs.get(conj) === parada) omRecSubs.delete(conj); }); changed(); }));
}
export const omRecNovoId = () => doc(collection(db, 'omsrec')).id;
// Alertas das OMs na tela (contas/oms-avisos.js): omaviso/{id}. Cada pessoa escuta as caixas dela (o próprio uid e, se for
// Técnico de Processo ou administrador, 'tec:<conjunto>'), só dos últimos dias; a escuta abre na primeira tela desenhada.
const omAvSubs = new Map(); cache.omAvisos = {};
export function omAvisosWatch(caixas, dias = 7) {
  for (const cx of caixas) {
    if (omAvSubs.has(cx)) continue;
    const desde = new Date(Date.now() - dias * 864e5);
    omAvSubs.set(cx, onSnapshot(query(collection(db, 'omaviso'), where('para', '==', cx), where('em', '>=', desde)), qs => { const d = {}; qs.forEach(x => { d[x.id] = { id: x.id, ...x.data() }; }); cache.omAvisos = { ...cache.omAvisos, [cx]: d }; changed(); },
      e => { cache.omAvisos = { ...cache.omAvisos, [cx]: {} }; omAvSubs.set(cx, parada); aposErro(e, () => { if (omAvSubs.get(cx) === parada) omAvSubs.delete(cx); }); changed(); }));
  }
}
export const omAvisosLista = () => Object.values(cache.omAvisos || {}).flatMap(d => Object.values(d));
export function omAvisoCriar(x) { return track(setDoc(doc(collection(db, 'omaviso')), { ...x, em: serverTimestamp() })); }
export function omAvisoVisto(id, visto) {
  for (const [cx, d] of Object.entries(cache.omAvisos)) if (d[id]) cache.omAvisos = { ...cache.omAvisos, [cx]: { ...d, [id]: { ...d[id], vistos: { ...(d[id].vistos || {}), [me.uid]: visto } } } };
  changed();
  return track(setDoc(doc(db, 'omaviso', id), { vistos: { [me.uid]: visto } }, { merge: true }));
}
// Os alertas que esta pessoa mandou numa OM (para ver se já foram vistos): lidos quando a OM abre.
export async function omAvisosDaOm(omId) {
  const qs = await getDocs(query(collection(db, 'omaviso'), where('omId', '==', omId), where('de', '==', me.uid)));
  const l = []; qs.forEach(x => l.push({ id: x.id, ...x.data() })); return l;
}
export function omRecSalvar(id, conj, dados, novo = false) {
  const x = { ...dados, conj, ...(novo ? { criadoPor: me.uid, criadoNome: me.nome || me.login || '' } : {}), ...marca() };
  const c = cache.omsRec[conj] || { d: {}, loaded: true };
  cache.omsRec = { ...cache.omsRec, [conj]: { ...c, d: { ...c.d, [id]: { ...(c.d[id] || {}), id, ...x } } } }; changed();
  return track(setDoc(doc(db, 'omsrec', id), x, { merge: true }));
}
export function omRecApagar(id, conj) {
  const c = cache.omsRec[conj] || { d: {}, loaded: true }; const d = { ...c.d }; delete d[id];
  cache.omsRec = { ...cache.omsRec, [conj]: { ...c, d } }; changed();
  const b = writeBatch(db); b.delete(doc(db, 'omsrec', id)); return track(b.commit());
}
// OMs planejadas criadas pelas preventivas que se repetem: id fixo, só cria (sem merge). Se outra pessoa já criou ao
// mesmo tempo, a gravação é recusada pelas regras e fica como está, sem aviso de erro. Devolve quantas criou.
export async function omCriarPlanejadas(conj, lista) {
  let n = 0;
  for (const { id, dados } of lista) {
    const x = { ...dados, conj, solPor: me.uid, solNome: me.nome || me.login || '', criadoEm: new Date().toISOString(), ...marca() };
    try { await setDoc(doc(db, 'oms', id), x); n++; } catch (e) { /* já existe ou sem permissão: segue */ }
  }
  return n;
}
export const salvarPermissoes = abas => track(setDoc(doc(db, 'config', 'permissoes'), { abas, atualizadoEm: serverTimestamp(), por: me.nome || me.login || '' }));
// Liga ou desliga o modo atualização; quem liga fica com acesso completo (por = uid).
export const salvarManutencao = (on, msg) => track(setDoc(doc(db, 'config', 'manutencao'), { on: !!on, msg: String(msg || '').slice(0, 400), por: me.uid, nome: me.nome || me.login || '', em: serverTimestamp() }));
// Horários dos avisos do Efetivo do dia (contas/efetivo-dia.js, HORAS_EF): o administrador muda em Avisos no celular.
export const salvarHorasAvisos = horas => track(setDoc(doc(db, 'config', 'avisos'), { horas }, { merge: true }));
export const salvarChaveAvisos = vapid => track(setDoc(doc(db, 'config', 'avisos'), { vapid: String(vapid || '').trim() }, { merge: true }));

export const setUsuario = (uid, patch) => track(updateDoc(doc(db, 'usuarios', uid), patch.nome ? { ...patch, nomeUp: String(patch.nome).toUpperCase() } : patch));
// Histórico de alterações (lido só quando a tela abre). O administrador lê tudo (também os antigos, sem módulo); o
// gestor de um módulo lê só os registros do módulo (uma leitura por módulo, juntadas por hora).
const deHist = d => { const x = d.data({ serverTimestamps: 'estimate' }); return { id: d.id, ...x, at: x.at && x.at.toDate ? x.at.toDate() : new Date() }; };
// Uso das abas (nucleo/uso.js): soma a fila do aparelho no mês, numa gravação só. Só números por aba (firestore.rules › uso).
export function usoGravar(mes, a, p) {
  const soma = o => Object.fromEntries(Object.entries(o || {}).map(([k, n]) => [k, increment(n)]));
  return setDoc(doc(db, 'uso', mes), { a: soma(a), p: soma(p), em: serverTimestamp() }, { merge: true });
}
// Medidor de leituras (nucleo/leituras.js): soma do aparelho no dia, por "aba·parte" (c) e por pessoa (u, pelo uid).
export function leiturasGravar(dia, c, t) {
  const soma = o => Object.fromEntries(Object.entries(o || {}).map(([k, n]) => [k, increment(n)]));
  return setDoc(doc(db, 'leituras', dia), { c: soma(c), u: { [me.uid]: increment(t) }, em: serverTimestamp() }, { merge: true });
}
// Administração › Uso das abas: os dias pedidos, uma vez (sem ficar ouvindo).
export async function leiturasLer(dias) {
  const out = {};
  for (const d of dias) { const s = await getDoc(doc(db, 'leituras', d)); out[d] = s.exists() ? s.data() : null; }
  return out;
}
// Administração › Uso das abas: lê os meses pedidos uma vez (sem ficar ouvindo).
export async function usoLer(meses) {
  const out = {};
  for (const m of meses) { const s = await getDoc(doc(db, 'uso', m)); out[m] = s.exists() ? s.data() : null; }
  return out;
}
// p = { de, ate } (AAAA-MM-DD, opcionais): só o período pedido (Registro de alterações › Período). Sem período, as últimas n.
export async function historicoLer(n = 500, p = {}) {
  const per = [];
  if (p.de) per.push(where('at', '>=', new Date(p.de + 'T00:00:00')));
  if (p.ate) { const d = new Date(p.ate + 'T00:00:00'); d.setDate(d.getDate() + 1); per.push(where('at', '<', d)); }
  if (ehAdminU(me)) return (await getDocs(query(collection(db, 'historico'), ...per, orderBy('at', 'desc'), limit(n)))).docs.map(deHist);
  const l = [];
  for (const m of modsHistorico(me)) (await getDocs(query(collection(db, 'historico'), where('mod', '==', m), ...per, orderBy('at', 'desc'), limit(n)))).forEach(d => l.push(deHist(d)));
  return l.sort((a, b) => b.at - a.at).slice(0, n);
}
// Grava uma linha no histórico. mod = módulo da alteração (quem vê: contas/acessos.js › modsHistorico). O banco confere
// quem gravou (uid e nome do cadastro) e a hora do servidor (firestore.rules › historico).
export function log(t, mod) {
  if (!me) return;
  addDoc(collection(db, 'historico'), { at: serverTimestamp(), uid: me.uid, nome: me.nome || '', t: String(t || '').slice(0, 1000), mod: MODS_HIST.includes(mod) ? mod : 'administracao' }).catch(() => {});
}

// LGPD: quem abriu a ficha de quem. acessosFicha/{uid|mat|ficha|dia} { at, uid, nome, mat, pessoa, ficha, dia }: uma linha
// por usuário, pessoa, ficha e dia (a 2ª abertura no dia não grava). ficha = 'rh' (RH › Colaboradores) | 'gestao' (ficha
// de acompanhamento). Só o administrador lê; ninguém altera; apagar só o administrador (firestore.rules › acessosFicha).
const acessosVistos = new Set();
export function acessoFicha(mat, pessoa, ficha) {
  if (!me || !mat || String(mat).includes('/') || !['rh', 'gestao', 'atestado'].includes(ficha)) return;
  const dia = today(), id = [me.uid, mat, ficha, dia].join('|');
  if (acessosVistos.has(id)) return; acessosVistos.add(id);
  setDoc(doc(db, 'acessosFicha', id), { at: serverTimestamp(), uid: me.uid, nome: me.nome || '', mat: String(mat), pessoa: String(pessoa || '').slice(0, 120), ficha, dia }).catch(() => {});
}
export async function acessosFichaDe(mat) {
  const qs = await getDocs(query(collection(db, 'acessosFicha'), where('mat', '==', String(mat)), limit(500)));
  return qs.docs.map(deHist).sort((a, b) => b.at - a.at);
}

// Histórico das fichas (linha do tempo de RH › Colaboradores, 29/12/2026): fichahist/{id}
// { at, uid, nome, mat, pessoa, ori, mud: [{ c, de, para }] }. Cada gravação do cadastro (gcolab) compara antes e depois
// (contas/colab-rh.js › mudancasFichas) e guarda uma linha por pessoa que mudou. extra = { mat: [{ c, de, para }] }:
// o que muda fora da ficha no mesmo salvar (rota, regime, escala, que ficam nas Atividades e Equipamentos).
// Ninguém altera; lê quem vê as fichas e o RH; apagar só o administrador (firestore.rules › fichahist).
// Não espera o servidor nem trava a gravação da ficha.
function fichaHist(antes, depois, ori, extra, just) {
  if (!db || !me) return;
  try {
    const l = mudancasFichas(antes, depois);
    for (const [m, mud] of Object.entries(extra || {})) {
      if (!mud || !mud.length) continue;
      const x = l.find(y => y.mat === String(m));
      if (x) x.mud = [...x.mud, ...mud.filter(a => !x.mud.some(b => b.c === a.c))].slice(0, 40);
      else { const c = (depois || []).find(y => String(y.mat) === String(m)); l.push({ mat: String(m), pessoa: (c && c.nome) || '', mud: mud.slice(0, 40) }); }
    }
    gravarHist(l, ori, just);
  } catch { /* o histórico nunca impede salvar a ficha */ }
}
// l = [{ mat, pessoa, mud }] · just = motivo escrito por quem alterou (opcional)
function gravarHist(l, ori, just) {
  const j = String(just || '').trim().slice(0, 300);
  for (let i = 0; i < l.length; i += 400) {
    const b = writeBatch(db);
    for (const x of l.slice(i, i + 400)) {
      if (!x.mat || !x.mud || !x.mud.length) continue;
      b.set(doc(collection(db, 'fichahist')), { at: serverTimestamp(), uid: me.uid, nome: me.nome || '', mat: String(x.mat).slice(0, 20), pessoa: String(x.pessoa || '').slice(0, 120), ori: String(ori || '').slice(0, 40), mud: x.mud.slice(0, 40).map(m => ({ c: String(m.c).slice(0, 40), de: String(m.de || '').slice(0, 200), para: String(m.para || '').slice(0, 200) })), ...(j ? { just: j } : {}) });
    }
    b.commit().catch(() => {});
  }
}
// Férias e dados pessoais também entram na linha do tempo (dados pessoais: só quais campos mudaram).
function feriasHist(antes, depois) {
  if (!db || !me) return;
  try { const f = depois || antes || {}; const mud = mudancasFerias(antes, depois); if (f.mat && mud.length) gravarHist([{ mat: f.mat, pessoa: f.nome, mud }], 'Férias'); } catch { /* idem */ }
}
export async function fichaHistDe(mat) {
  const qs = await getDocs(query(collection(db, 'fichahist'), where('mat', '==', String(mat)), limit(500)));
  return qs.docs.map(deHist).sort((a, b) => b.at - a.at);
}

// Dados pessoais (CPF, endereço, telefone, rota de ônibus): dpessoais/{matrícula Dikma}, fora da ficha (gcolab), que é
// lida por mais gente. Lê o administrador e o RH · Administrativo (e o RH · Somente leitura, se ligado em Perfis);
// grava o administrador e o RH · Administrativo (firestore.rules › dpessoais). Lidos só quando a aba abre (no aparelho, só no cache do banco, como o resto).
export async function dpLer(mat) {
  const s = await getDoc(doc(db, 'dpessoais', String(mat)));
  return s.exists() ? { id: s.id, ...s.data() } : null;
}
export async function dpLerTodos() {
  const qs = await getDocs(collection(db, 'dpessoais'));
  return qs.docs.map(d => ({ id: d.id, ...d.data() }));
}
const dpDoc = (mat, d) => { const o = { mat: String(mat), ...marca() }; for (const k of ['cpf', 'end', 'tel', 'rotaOn']) o[k] = d[k] || null; return o; };
export function dpSalvar(mat, d, antes) { try { if (antes !== undefined && db && me) { const mud = mudancasDP(antes, d); if (mud.length) gravarHist([{ mat, pessoa: '', mud }], 'RH › Dados pessoais'); } } catch { /* idem */ } return track(setDoc(doc(db, 'dpessoais', String(mat)), dpDoc(mat, d))); }
// Importação: itens = [{ mat, dados }] · arc = [{ mat, para }] (matrícula Arcelor na ficha, no documento da área dela).
export async function dpImportar(itens, arc) {
  const ops = itens.map(x => ['dp', x]);
  if (arc && arc.length && !Object.keys(fichasRH).length) throw new Error('O cadastro do RH ainda não carregou. Espere um pouco e tente de novo.');
  if (arc && arc.length) {
    const m = new Map(arc.map(a => [String(a.mat), a.para]));
    for (const a of Object.keys(fichasRH)) {
      if (a.startsWith('_')) continue;
      const l = fichasRH[a] || []; if (!l.some(c => m.has(String(c.mat)))) continue;
      const n = l.map(c => (m.has(String(c.mat)) ? { ...c, matArc: m.get(String(c.mat)) } : c));
      fichaHist(l, n, 'Importação (matrícula Arcelor)');
      fichasRH[a] = n; ops.push(['g', a, n]);
    }
    cache.adm.rh = Object.values(fichasRH).flat(); changed();
  }
  for (let i = 0; i < ops.length; i += 400) {
    const b = writeBatch(db);
    for (const o of ops.slice(i, i + 400)) {
      if (o[0] === 'dp') b.set(doc(db, 'dpessoais', String(o[1].mat)), dpDoc(o[1].mat, o[1].dados));
      else b.set(doc(db, 'gcolab', o[1]), { itens: o[2], ...marca() });
    }
    pending++; syncMudou();
    try { await b.commit(); } finally { pending--; syncMudou(); }
  }
}

// LGPD › descarte por prazo (Administração › LGPD; contas/lgpd.js diz o que passou do prazo). Lê a presença (Pátio e
// Bateria), as folhas da Frequência, os ASO, os acessos às fichas com mais de 1 ano e o cadastro (demissão).
export async function lgpdLer(limAcesso, limAt = '0000-00-00') {
  const [sp, sb, ss, comps, aso, acessos, fichas] = await Promise.all([limpezaLer('situacao'), limpezaLer('b_situacao'), limpezaLer('s_situacao'), limpezaLer('freqcomp'),
    limpezaLer('treinos', [['tipo', '==', 'ASO']]), limpezaLer('acessosFicha', [['dia', '<', limAcesso]]), limpezaLer('gcolab')]);
  const dps = await limpezaLer('dpessoais');
  const atest = await limpezaLer('atestados', [['fim', '<', limAt]]);
  const atFotosIds = atest.length ? (await limpezaLer('atestadosFoto')).filter(f => atest.some(a => a.id === f.aid)).map(f => ({ id: f.id, aid: f.aid })) : [];
  return { dps, atest, atFotos: atFotosIds, sit: [...sp.map(d => ({ ...d, col: 'situacao' })), ...sb.map(d => ({ ...d, col: 'b_situacao' })), ...ss.map(d => ({ ...d, col: 's_situacao' }))], comps, aso, acessos, fichas: fichas.flatMap(d => d.itens || []) };
}
// ops: { tipo: 'obs', col, id, caminho[] } apaga a observação · { tipo: 'aso', id } apaga o ASO (marca de apagado do
// incremental, sem as datas nem a observação) · { tipo: 'acesso', id } apaga a linha do registro de acesso.
export async function lgpdGravar(ops) {
  const b = writeBatch(db);
  for (const o of ops) {
    if (o.tipo === 'obs') b.update(doc(db, o.col, o.id), new FieldPath(...o.caminho), deleteField(), 'atualizadoEm', serverTimestamp(), 'atualizadoPor', me.uid);
    else if (o.tipo === 'aso') b.set(doc(db, 'treinos', o.id), { ...marcaApagado(), realizado: null, validade: null, obs: null }, { merge: true });
    else if (o.tipo === 'acesso') b.delete(doc(db, 'acessosFicha', o.id));
    else if (o.tipo === 'dp') b.delete(doc(db, 'dpessoais', o.id));
    else if (o.tipo === 'atfoto') b.delete(doc(db, 'atestadosFoto', o.id));
    else if (o.tipo === 'atlimpa') b.set(doc(db, 'atestados', o.id), { minis: [], nf: 0, obs: null, fotosApagadasEm: serverTimestamp(), ...marca() }, { merge: true });
  }
  pending++; syncMudou();
  try { await b.commit(); } finally { pending--; syncMudou(); }
  const sai = new Set(ops.filter(o => o.tipo === 'aso').map(o => o.id));
  if (sai.size) { cache.treinos = cache.treinos.filter(t => !sai.has(t.id)); changed(); }
}

// Feriados sem operação lidos do servidor: Escalas e turnos (config/escalas) e os da Operação (eq/config).
// completo = false quando não deu para ler os da Operação (aí quem aplica não desfaz nada; feriados.js).
export async function feriadosAtuais() {
  let esc = cache.escalas || {}, eq = (cache.e && cache.e.config) || null, completo = true;
  try { const s = await getDoc(doc(db, 'config', 'escalas')); esc = s.exists() ? s.data() : {}; } catch (e) { completo = false; }
  try { const s = await getDoc(doc(db, 'eq', 'config')); eq = s.exists() ? s.data() : null; } catch (e) { completo = !!eq && completo; }
  return { fer: mapaFeriados(esc, eq), completo };
}
// Plano padrão → Programação já gerada (planoaplica.js): lê as semanas da área e grava as linhas que mudam.
export async function semanasDaArea(area, k = cur) {
  const qs = await getDocs(query(collection(db, C('semanas', k)), where('area', '==', area)));
  return qs.docs.map(d => ({ id: d.id, ...d.data() }));
}
export async function gravarPlanoNasSemanas(muda, k = cur) {
  for (let i = 0; i < muda.length; i += 400) {
    const b = writeBatch(db);
    for (const x of muda.slice(i, i + 400)) b.update(doc(db, C('semanas', k), x.id), new FieldPath('s', x.pid), x.linha, ...(x.novo ? ['ids', arrayUnion(x.pid)] : []), 'atualizadoEm', serverTimestamp(), 'atualizadoPor', me.uid);
    await track(b.commit());
  }
}
export async function gerarMes(ym, planoPorArea, aPartirDe, k = cur) {
  const exist = await getDocs(query(collection(db, C('semanas', k)), where('mes', '==', ym)));
  const have = new Set(exist.docs.map(d => d.id));
  // feriado sem operação já sai sem programação, com a marca (feriados.js)
  const { fer } = await feriadosAtuais().catch(() => ({ fer: new Map() }));
  const b = writeBatch(db); let n = 0;
  for (const ini of weeksOfMonth(ym)) {
    if (aPartirDe && ini < aPartirDe) continue;
    for (const area of SETS[k].areas) {
      const id = area + '|' + ini; if (have.has(id)) continue;
      const w = novaSemana(area, ini, planoPorArea[area] || []); aplicarNaSemana(w, fer);
      b.set(doc(db, C('semanas', k), id), { ...w, criadoEm: serverTimestamp(), ...marca() }); n += w.ids.length;
    }
  }
  b.update(doc(db, C('config', k), 'sistema'), { meses: arrayUnion(ym) });
  await b.commit();
  return n;
}

// Dados das planilhas originais (pasta dados-importacao do repositório). Não ficam no site: a publicação
// grava cada arquivo em seeds/{nome} e só a administração do módulo consegue ler (regras do Firestore).
export async function seed(nome) {
  const id = String(nome).replace(/\.json$/, '');
  const d = await getDoc(doc(db, 'seeds', id));
  if (!d.exists()) throw new Error(`Os dados de importação (${id}) ainda não foram enviados ao banco. Restaure a cópia de segurança ou envie de novo as planilhas (integracao/admin/enviar-dados.mjs).`);
  return JSON.parse(d.data().json);
}

export async function importar(seed, meses, aPartirDe) {
  const k = cur, areas = SETS[k].areas;
  const x = seedParaBanco(seed, areas);
  const b = writeBatch(db);
  b.set(doc(db, C('config', k), 'sistema'), { ...x.config, importadoEm: serverTimestamp() });
  for (const a of areas) { b.set(doc(db, C('plano', k), a), { itens: x.plano[a] }); b.set(doc(db, C('colaboradores', k), a), { itens: x.colabs[a], ...marca() }); }
  for (const [m, v] of Object.entries(x.sit)) b.set(doc(db, C('situacao', k), m), { v, ...marca() });
  await b.commit();
  for (const m of meses) await gerarMes(m, x.plano, aPartirDe, k);
}

// ---------- Acesso Administrativo (Frequência e Férias) ----------
// freqcomp/{conj|AAAA-MM}: { conj, competencia, ini, fim, grupos: [{ nome, turno, pessoas: [{ k, nome, mat, turma, obs, ativ }] }], d: { k: { data: código } } }
//   ativ = id da pessoa nas Atividades (C012, B034): a presença dela fica em situacao (a mesma do Efetivo diário).
// ferias/{id}: { mat, nome, setor, funcao, horario, admissao, limite, inicio, dias, termino, retorno, substituto }
// adm/feriasAtivas: { itens: [{ mat, nome, inicio, termino }] } resumo para a Operação.
cache.adm = { loaded: false, ferias: [], fLoaded: false, comps: {}, sit: porSet(() => ({})), jus: porSet(() => ({})), colabs: porSet(() => []) , rh: [], rhLoaded: false };
const admSubs = new Map();
function startAdm(on) {
  rhc = editaAdm(me) ? { cfg: {}, col: {}, eq: false } : null;
  cache.adm = { loaded: false, ferias: [], fLoaded: false, comps: {}, sit: porSet(() => ({})), jus: porSet(() => ({})), colabs: porSet(() => []) , rh: [], rhLoaded: false };
  fichasRH = {};
  for (const f of admSubs.values()) { try { f(); } catch (e) { /* já fechado */ } } admSubs.clear();
  dataSubs.push(ouvirIncremental('ferias', (l, ok) => { cache.adm.ferias = l; cache.adm.fLoaded = ok; cache.adm.loaded = ok; changed(); }, e => cb.onError && cb.onError(e)));
  // adm/feriasRegras: { maxTurma } (RH › Férias: máximo da mesma área e turma de férias ao mesmo tempo)
  on(doc(db, 'adm', 'feriasRegras'), s => { cache.adm.regras = (s.exists() && s.data()) || {}; changed(); });
  on(collection(db, 'gcolab'), qs => { fichasRH = Object.fromEntries(qs.docs.map(d => [d.id, d.data().itens || []])); cache.adm.rh = Object.values(fichasRH).flat(); cache.adm.rhLoaded = true; changed(); });
  for (const k of SET_KEYS) if (freqDe(me, k)) on(collection(db, C('colaboradores', k)), qs => {
    cache.adm.colabs[k] = qs.docs.flatMap(d => d.data().itens || []);
    if (rhc && !temSet(me, k)) { const st = S[k]; st.colabs = {}; qs.forEach(d => { st.colabs[d.id] = d.data().itens || []; st.maiorId = Math.max(st.maiorId || 0, +d.data().maiorId || 0); }); if (!qs.metadata.fromCache || qs.size > 0) rhc.col[k] = true; }
    changed();
  });
  if (rhc) startRhCompleto();
  admOn = true;
}
// RH · Administrativo (e o administrador): o formulário completo de RH › Colaboradores (área de atuação, rota, regime
// e Equipamentos, os mesmos do administrador) precisa das rotas e das pessoas de cada conjunto e do cadastro dos
// operadores, mesmo sem a Operação. O que a pessoa já lê pela Operação ou Gestão vem de lá; o resto vem daqui
// (firestore.rules: config/sistema, eq/config e eq/cadastro liberam a leitura ao RH · Administrativo).
let rhc = null;
function startRhCompleto() {
  const err = e => cb.onError && cb.onError(e);
  for (const k of SET_KEYS) {
    if (temSet(me, k)) continue;
    dataSubs.push(onSnapshot(doc(db, C('config', k), 'sistema'), { includeMetadataChanges: true }, s => {
      if (!s.exists() && s.metadata.fromCache) return;
      S[k].config = s.exists() ? s.data() : null; rhc.cfg[k] = true; changed();
    }, e => { rhc.cfg[k] = true; err(e); changed(); }));
  }
  if (!temEquip(me)) {
    const ok = { c: false, d: false }; const g = () => { rhc.eq = ok.c && ok.d; cache.eVersao++; changed(); };
    dataSubs.push(onSnapshot(doc(db, 'eq', 'config'), s => { cache.e.config = s.exists() ? s.data() : null; ok.c = true; g(); }, e => { ok.c = true; g(); err(e); }));
    dataSubs.push(onSnapshot(doc(db, 'eq', 'cadastro'), s => { const d = s.exists() ? s.data() : {}; cache.e.cad = { operadores: (d.operadores || []).filter(o => !/^SITUA[ÇC][ÃA]O:/i.test(o.nome || '')), frota: d.frota || [] }; ok.d = true; g(); }, e => { ok.d = true; g(); err(e); }));
  }
}
// Tudo o que o formulário completo usa já chegou (cadastro do RH, rotas e pessoas de cada conjunto, operadores).
export function rhCompletoPronto() {
  if (!rhc || !cache.adm.rhLoaded) return false;
  const sets = SET_KEYS.every(k => (temSet(me, k) ? S[k].configLoaded && (!S[k].config || S[k].colabsLoaded) : rhc.cfg[k] && rhc.col[k]));
  return sets && (temEquip(me) ? !!cache.e.loaded : rhc.eq);
}
let admOn = false;
// Cadastro dos colaboradores como o RH recebe (gcolab, um documento por área): { ÁREA: itens[] }.
let fichasRH = {};
// RH › Colaboradores (RH · Administrativo): grava UM colaborador no documento da área em que ele já está (novo: GERAL).
// Só os dados do cadastro; área de atuação, rota e função, que mudam também Atividades e Equipamentos, ficam com o
// administrador (Gestão › formulário completo, gSalvarColabs). Não espera o servidor: sem sinal, fica na fila.
// area (opcional, formulário completo): a área de atuação escolhida; a ficha passa para o documento dela (chaveFicha).
// As ocorrências e assinaturas da pessoa acompanham na próxima conferência do administrador (conferirAreas).
export function rhSalvarFicha(n, area, op = {}) {
  const mat = String(n.mat);
  const de = Object.keys(fichasRH).find(k => !k.startsWith('_') && (fichasRH[k] || []).some(c => String(c.mat) === mat)) || null;
  const antes = de ? (fichasRH[de] || []).find(c => String(c.mat) === mat) : null;
  fichaHist(antes ? [antes] : [], [n], op.ori || 'RH › Colaboradores', op.extra, op.just);
  const a = area ? chaveFicha(area) : (de || FICHA_GERAL);
  const t = [];
  if (de && de !== a) { fichasRH[de] = fichasRH[de].filter(c => String(c.mat) !== mat); t.push(track(setDoc(doc(db, 'gcolab', de), { itens: fichasRH[de], ...marca() }))); }
  const l = (fichasRH[a] || []).slice(); const i = l.findIndex(c => String(c.mat) === mat);
  if (i >= 0) l[i] = n; else l.push(n);
  fichasRH[a] = l; cache.adm.rh = Object.values(fichasRH).flat(); changed();
  t.push(track(setDoc(doc(db, 'gcolab', a), { itens: l, ...marca() })));
  return Promise.all(t);
}
// Exclui uma ficha do cadastro (RH › Colaboradores › Excluir): grava o documento da área sem a pessoa.
export function rhExcluirFicha(mat) {
  const m = String(mat); const t = [];
  const antes = Object.values(fichasRH).flat().find(c => c && String(c.mat) === m);
  if (antes) fichaHist([antes], [], 'RH › Colaboradores');
  for (const a of Object.keys(fichasRH)) {
    if (a.startsWith('_') || !fichasRH[a].some(c => String(c.mat) === m)) continue;
    fichasRH[a] = fichasRH[a].filter(c => String(c.mat) !== m);
    t.push(track(setDoc(doc(db, 'gcolab', a), { itens: fichasRH[a], ...marca() })));
  }
  cache.adm.rh = Object.values(fichasRH).flat(); changed();
  return Promise.all(t);
}
// Várias fichas de uma vez (RH › Colaboradores › Líderes): cada uma continua no documento em que está; só grava os
// documentos que mudaram. Não cria nem tira ninguém.
export function rhSalvarVarias(itens, op = {}) {
  const novo = new Map(itens.map(c => [String(c.mat), c]));
  const t = [];
  const antes = Object.entries(fichasRH).filter(([a]) => !a.startsWith('_')).flatMap(([, l]) => l).filter(c => novo.has(String(c.mat)));
  fichaHist(antes, antes.map(c => novo.get(String(c.mat))), op.ori || 'RH › Colaboradores', op.extra, op.just);
  for (const a of Object.keys(fichasRH)) {
    if (a.startsWith('_')) continue;
    const l = fichasRH[a].map(c => novo.get(String(c.mat)) || c);
    if (JSON.stringify(l) === JSON.stringify(fichasRH[a])) continue;
    fichasRH[a] = l; t.push(track(setDoc(doc(db, 'gcolab', a), { itens: l, ...marca() })));
  }
  cache.adm.rh = Object.values(fichasRH).flat(); changed();
  return Promise.all(t);
}
// Liga uma competência (folha) e os meses de presença que ela cobre.
export function admWatch(conj, comp) {
  if (!db || !me || !admOn || !freqDe(me, conj)) return;
  const id = conj + '|' + comp;
  if (!admSubs.has(id)) admSubs.set(id, onSnapshot(doc(db, 'freqcomp', id), s => { cache.adm.comps[id] = s.exists() ? s.data() : null; changed(); }, e => cb.onError && cb.onError(e)));
  const [a, m] = comp.split('-').map(Number); const ant = `${m === 1 ? a - 1 : a}-${String(m === 1 ? 12 : m - 1).padStart(2, '0')}`;
  for (const mes of [ant, comp]) {
    const k = 's|' + conj + '|' + mes; if (admSubs.has(k)) continue;
    if (!admSubs.has('e' + k)) admSubs.set('e' + k, efOuvir(conj, mes));
    admSubs.set(k, onSnapshot(doc(db, C('situacao', conj), mes), s => { cache.adm.sit[conj][mes] = (s.exists() && s.data().v) || {}; (cache.adm.jus[conj] ||= {})[mes] = (s.exists() && s.data().jus) || {}; ((cache.adm.pt ||= {})[conj] ||= {})[mes] = (s.exists() && s.data().pt) || {}; ((cache.adm.qm ||= {})[conj] ||= {})[mes] = (s.exists() && s.data().qm) || {}; changed(); }, e => cb.onError && cb.onError(e)));
  }
}
// Grava o código de uma pessoa num dia. Quem está nas Atividades grava na presença do dia (situacao) — a mesma do Efetivo diário.
export function admSetCodigo(conj, comp, p, data, cod) {
  if (p.ativ) return track(setDoc(doc(db, C('situacao', conj), data.slice(0, 7)), { v: { [p.ativ + '|' + data]: cod || deleteField() }, qm: { [p.ativ + '|' + data]: marcaQuem(me && (me.nome || me.login), agoraLocal(), cod) }, sitK: p.ativ + '|' + data, ...marca() }, { merge: true }));
  return track(updateDoc(doc(db, 'freqcomp', conj + '|' + comp), new FieldPath('d', p.k, data), cod || deleteField(), 'atualizadoEm', serverTimestamp()));
}
// Justificativa na Frequência: quem está nas Atividades grava junto da presença (situacao); os demais, na folha.
export function admSetJus(conj, comp, p, data, val) {
  if (p.ativ) return track(setDoc(doc(db, C('situacao', conj), data.slice(0, 7)), { jus: { [p.ativ + '|' + data]: val || deleteField() }, sitK: p.ativ + '|' + data, ...marca() }, { merge: true }));
  return track(updateDoc(doc(db, 'freqcomp', conj + '|' + comp), new FieldPath('jus', p.k, data), val || deleteField(), 'atualizadoEm', serverTimestamp()));
}
export const admSalvarComp = (conj, comp, dados) => track(setDoc(doc(db, 'freqcomp', conj + '|' + comp), { ...dados, conj, competencia: comp, atualizadoEm: serverTimestamp(), atualizadoPor: me.uid }, { merge: true }));
export const admSalvarGrupos = (conj, comp, grupos) => track(updateDoc(doc(db, 'freqcomp', conj + '|' + comp), { grupos, atualizadoEm: serverTimestamp(), atualizadoPor: me.uid }));
// Férias: grava e refaz o resumo que a Operação lê.
// (a mesma conta da rotina diária do GitHub, que também refaz o resumo todo dia: resumoFerias em acessos.js)
function gravarResumoFerias() { return track(setDoc(doc(db, 'adm', 'feriasAtivas'), { itens: resumoFerias(cache.adm.ferias, today()), atualizadoEm: serverTimestamp() }, { merge: true })); }
export async function feriasSalvar(id, dados) {
  const ref = id ? doc(db, 'ferias', id) : doc(collection(db, 'ferias'));
  const x = { ...dados, atualizadoEm: serverTimestamp(), atualizadoPor: me.uid };
  const i = cache.adm.ferias.findIndex(f => f.id === ref.id);
  feriasHist(i >= 0 ? cache.adm.ferias[i] : null, { ...(i >= 0 ? cache.adm.ferias[i] : {}), ...dados });
  if (i >= 0) cache.adm.ferias[i] = { ...cache.adm.ferias[i], ...dados }; else cache.adm.ferias.push({ id: ref.id, ...dados });
  track(setDoc(ref, x, { merge: true })); gravarResumoFerias();
  return ref.id;
}
export function feriasRegrasSalvar(r) { cache.adm.regras = { ...(cache.adm.regras || {}), ...r }; return track(setDoc(doc(db, 'adm', 'feriasRegras'), { ...r, atualizadoEm: serverTimestamp(), atualizadoPor: me.uid }, { merge: true })); }
export function feriasExcluir(id) { const ant = cache.adm.ferias.find(f => f.id === id); if (ant) feriasHist(ant, null); cache.adm.ferias = cache.adm.ferias.filter(f => f.id !== id); track(setDoc(doc(db, 'ferias', id), marcaApagado(), { merge: true })); gravarResumoFerias(); }
// Treinamentos, NRs e ASO (RH): um documento por treinamento feito. A conta da situação fica em contas/treinos.js.
export function treinoSalvar(id, dados) {
  const ref = id ? doc(db, 'treinos', id) : doc(collection(db, 'treinos'));
  const i = cache.treinos.findIndex(t => t.id === ref.id);
  if (i >= 0) cache.treinos[i] = { ...cache.treinos[i], ...dados }; else cache.treinos.push({ id: ref.id, ...dados });
  track(setDoc(ref, { ...dados, atualizadoEm: serverTimestamp(), atualizadoPor: me.uid }, { merge: true }));
  return ref.id;
}
export function treinoExcluir(id) { cache.treinos = cache.treinos.filter(t => t.id !== id); track(setDoc(doc(db, 'treinos', id), marcaApagado(), { merge: true })); }
// Importar treinamentos de uma planilha: lotes de até 400; espera o servidor confirmar cada lote.
// Item com id: atualiza o registro que já existe (o "não se aplica" da pessoa, que é um registro só).
export async function treinosImportar(itens) {
  for (let i = 0; i < itens.length; i += 400) {
    const b = writeBatch(db);
    for (const { id, ...t } of itens.slice(i, i + 400)) b.set(id ? doc(db, 'treinos', id) : doc(collection(db, 'treinos')), { ...t, importadoEm: serverTimestamp(), atualizadoEm: serverTimestamp(), atualizadoPor: me.uid }, { merge: true });
    await track(b.commit());
  }
}
// Importação das planilhas (administrador): folhas de frequência, presença de quem está nas Atividades e férias.
// presenca: { patio: { 'C012|2026-10-03': 'AT' }, bateria: {...} } — só grava os dias que ainda estão vazios no banco.
export async function admImportar({ comps, presenca, ferias, substituirFerias }) {
  // c.un (ex.: 'Sinter'): a planilha é de uma unidade dentro da folha do conjunto; junta à folha que já existe, sem apagar.
  for (const c0 of comps) {
    const { un, ...c } = c0; const ref = doc(db, 'freqcomp', c.conj + '|' + c.competencia);
    const dados = un ? juntarFolha((await getDoc(ref)).data() || null, c, un, cache.adm.rh || []) : c;
    const b = writeBatch(db); b.set(ref, { ...dados, importadoEm: serverTimestamp(), atualizadoEm: serverTimestamp(), atualizadoPor: me.uid }); await track(b.commit());
  }
  let n = 0;
  for (const k of Object.keys(presenca || {})) {
    const porMes = {};
    for (const [key, cod] of Object.entries(presenca[k])) { const m = key.split('|')[1].slice(0, 7); (porMes[m] ||= {})[key] = cod; }
    for (const [m, v] of Object.entries(porMes)) {
      const atual = (await getDoc(doc(db, C('situacao', k), m))).data();
      const ja = (atual && atual.v) || {};
      const novo = Object.fromEntries(Object.entries(v).filter(([key]) => !ja[key]));
      if (!Object.keys(novo).length) continue;
      n += Object.keys(novo).length;
      await track(setDoc(doc(db, C('situacao', k), m), { v: novo, ...marca() }, { merge: true }));
    }
  }
  if (ferias) {
    if (substituirFerias) for (let i = 0; i < cache.adm.ferias.length; i += 400) { const b = writeBatch(db); cache.adm.ferias.slice(i, i + 400).forEach(f => b.set(doc(db, 'ferias', f.id), marcaApagado(), { merge: true })); await track(b.commit()); }
    const novas = [];
    for (let i = 0; i < ferias.length; i += 400) {
      const b = writeBatch(db);
      for (const f of ferias.slice(i, i + 400)) { const r = doc(collection(db, 'ferias')); b.set(r, { ...f, importadoEm: serverTimestamp(), atualizadoEm: serverTimestamp() }); novas.push({ id: r.id, ...f }); }
      await track(b.commit());
    }
    cache.adm.ferias = substituirFerias ? novas : [...cache.adm.ferias, ...novas];
    await gravarResumoFerias();
  }
  return n;
}

// ---------- módulo Gestão (fichas de acompanhamento) ----------
// Fichas por área: quem vê todas as áreas acompanha a coleção gcolab inteira; os demais, só os documentos das áreas deles.
// Ocorrências: todas as áreas = coleção inteira; os demais = uma consulta por área + as que registrou + as que vai recolher.
let fichasPorArea = {};           // gcolab: { ÁREA: itens[] } como está no banco
let ocorrFontes = {};             // consulta → { id: ocorrência }
let chaveArea = () => null;       // área de atuação de uma ficha (definida pelo app; null = ainda não dá para saber)
export const definirChaveArea = fn => { chaveArea = fn; };
const montarFichas = () => { cache.g.colabs = Object.keys(fichasPorArea).sort().flatMap(a => fichasPorArea[a]).sort((x, y) => String(x.nome).localeCompare(String(y.nome))); };
const montarOcorr = () => { const m = {}; for (const f of Object.values(ocorrFontes)) Object.assign(m, f); cache.g.ocorr = Object.values(m); };
// Área em que a ficha está guardada hoje (pela matrícula).
export function areaDaFicha(mat) {
  for (const [a, l] of Object.entries(fichasPorArea)) if (!a.startsWith('_') && l.some(c => String(c.mat) === String(mat))) return a;
  return FICHA_GERAL;
}
function startGestao() {
  gestaoOn = true;
  fichasPorArea = {}; ocorrFontes = {}; antigaFichas = null;
  const todas = veTodasFichas(me);
  const areas = todas ? [] : areasFichaDe(me);
  const espera = new Set(['c', 'l', ...(todas ? ['o'] : ['oc', 'or', ...areas.map(a => 'o:' + a)]), ...areas.map(a => 'l:' + a)]);
  if (!todas) espera.delete('l');
  const pronto = k => { espera.delete(k); };
  const g = () => { cache.g.loaded = espera.size === 0; cache.gVersao++; changed(); };
  const on = (q, fn, k) => dataSubs.push(onSnapshot(q, fn, e => { if (k) pronto(k); g(); cb.onError && cb.onError(e); }));
  on(doc(db, 'gestao', 'config'), s => { cache.g.config = s.exists() ? s.data() : null; pronto('c'); g(); }, 'c');
  if (todas) {
    on(collection(db, 'gcolab'), qs => { fichasPorArea = Object.fromEntries(qs.docs.map(d => [d.id, d.data().itens || []])); usarAntigaSeVazio(); montarFichas(); pronto('l'); g(); conferirAreas(); }, 'l');
    // Antes da divisão por área a lista ficava num documento só. Enquanto gcolab estiver vazio, usa o antigo.
    on(doc(db, 'gestao', 'colaboradores'), s => { antigaFichas = s.exists() ? (s.data().itens || []) : null; usarAntigaSeVazio(); montarFichas(); g(); conferirAreas(); });
    // Ocorrências (economia de leituras, 28/12/2026): cópia do aparelho + só o que mudou (nucleo/incremental.js), em vez
    // da coleção inteira a cada abertura. Excluir continua apagando de vez (a rotina dos Avisos e as outras leem a
    // coleção como sempre): os ids excluídos ficam também em gestao/ocorrApagadas, para os outros aparelhos tirarem da cópia.
    let ocLista = [], ocOk = false;
    const ocMontar = () => { const fora = ocorrApagadas; ocorrFontes = { todas: Object.fromEntries(ocLista.filter(o => !fora[o.id]).map(o => [o.id, o])) }; montarOcorr(); if (ocOk) pronto('o'); g(); };
    dataSubs.push(ouvirIncremental('gocorr', (l, ok) => { ocLista = l; ocOk = ok; ocMontar(); }, e => { pronto('o'); g(); cb.onError && cb.onError(e); }));
    on(doc(db, 'gestao', 'ocorrApagadas'), s => { ocorrApagadas = (s.exists() && s.data().ids) || {}; ocMontar(); });
  } else {
    for (const a of areas) on(doc(db, 'gcolab', a), s => { fichasPorArea[a] = s.exists() ? (s.data().itens || []) : []; montarFichas(); pronto('l:' + a); g(); }, 'l:' + a);
    const fonte = (k, q) => on(q, qs => { ocorrFontes[k] = Object.fromEntries(qs.docs.map(d => [d.id, { id: d.id, ...d.data() }])); montarOcorr(); pronto(k); g(); }, k);
    for (const a of areas) fonte('o:' + a, query(collection(db, 'gocorr'), where('area', '==', a)));
    fonte('oc', query(collection(db, 'gocorr'), where('criadoPor', '==', me.uid)));
    fonte('or', query(collection(db, 'gocorr'), where('recolhe', '==', me.nomeUp || String(me.nome || '').toUpperCase())));
  }
  g();
  // Ponte com o Senior: o que a rotina do GitHub trouxe (só o administrador vê).
  if (ehAdminU(me)) on(doc(db, 'integracao', 'senior'), s => { const x = s.exists() ? s.data({ serverTimestamps: 'estimate' }) : null; cache.g.senior = x ? { ...x, recebidoEm: x.recebidoEm && x.recebidoEm.toDate ? x.recebidoEm.toDate() : null, tentativaEm: x.tentativaEm && x.tentativaEm.toDate ? x.tentativaEm.toDate() : null, aplicadoEm: x.aplicadoEm && x.aplicadoEm.toDate ? x.aplicadoEm.toDate() : null } : null; changed(); });
}
// gestao/ocorrApagadas: { ids: { id: 'AAAA-MM-DD' } } das ocorrências excluídas (para a cópia do aparelho; nucleo/incremental.js).
let ocorrApagadas = {};
let antigaFichas = null;
function usarAntigaSeVazio() {
  if (antigaFichas && antigaFichas.length && !Object.keys(fichasPorArea).some(a => !a.startsWith('_'))) fichasPorArea = { _antiga: antigaFichas };
}
// Administrador: quando alguém muda de área nos módulos (ou a lista ainda está no documento antigo),
// reorganiza as fichas por área e leva junto as ocorrências e assinaturas da pessoa. Só quando já dá para saber a área.
let conferindo = null;
function conferirAreas() {
  if (!me || !ehAdminU(me) || conferindo) return;
  conferindo = setTimeout(async () => {
    conferindo = null;
    const itens = cache.g.colabs || []; if (!itens.length) return;
    const antiga = !!fichasPorArea._antiga;
    const errado = itens.some(c => { const k = chaveArea(c); return k && k !== areaDaFicha(c.mat); })
      // a ficha mudou de área pelo RH › Colaboradores (RH · Administrativo): as ocorrências vão junto agora
      || (() => { const mats = new Set(itens.map(c => String(c.mat))); return (cache.g.ocorr || []).some(o => o.mat != null && mats.has(String(o.mat)) && o.area !== areaDaFicha(o.mat)); })();
    if (!antiga && !errado) return;
    if (itens.some(c => chaveArea(c) == null)) return; // dados dos módulos ainda chegando
    try { await gSalvarColabs(itens); if (antiga) { const b = writeBatch(db); b.delete(doc(db, 'gestao', 'colaboradores')); await b.commit(); } } catch (e) { cb.onError && cb.onError(e); }
  }, 4000);
}
export const gSeniorAplicado = () => track(updateDoc(doc(db, 'integracao', 'senior'), { aplicadoEm: serverTimestamp(), aplicadoPor: me.nome || me.login || '' }));
const gch = () => { cache.gVersao++; changed(); };
export async function gImportar(seed) {
  const b = writeBatch(db);
  b.set(doc(db, 'gestao', 'config'), { codigo: seed.codigo, revisao: seed.revisao, declaracao: seed.declaracao, tipos: seed.tipos, importadoEm: serverTimestamp() });
  await b.commit();
  await gSalvarColabs(seed.colabs);
  await gImportarOcorrencias(seed.ocorrencias.map(o => ({ ...o, metodo: o.status === 'assinada' ? 'importado' : null })));
}
// Importação: grava várias ocorrências de uma vez (lotes de 400 por gravação).
export async function gImportarOcorrencias(lista) {
  for (let i = 0; i < lista.length; i += 400) {
    const b = writeBatch(db);
    for (const o of lista.slice(i, i + 400)) b.set(doc(collection(db, 'gocorr')), { assinadoEm: null, testemunha: '', ...o, area: areaDaFicha(o.mat), metodo: o.status === 'pendente' ? null : 'importado', assinaturaId: null, criadoPor: me.uid, criadoEm: serverTimestamp(), ...marca() });
    await track(b.commit());
  }
}
// Grava a lista de fichas dividida por área (só administração do Efetivo). Quem mudou de área leva junto
// as ocorrências e as assinaturas. Sem como saber a área agora (chaveArea = null), a ficha fica onde está.
export function gSalvarColabs(itens, op = {}) {
  const antesH = op.antes || cache.g.colabs; if (antesH) fichaHist(antesH, itens, op.ori || 'Gestão › Efetivo', op.extra, op.just);
  const grupos = {};
  for (const c of itens) { const k = chaveArea(c) || (Object.keys(fichasPorArea).some(a => !a.startsWith('_')) ? areaDaFicha(c.mat) : chaveFicha(c.area)); (grupos[k] ||= []).push(c); }
  const ops = [];
  const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  for (const a of new Set([...Object.keys(grupos), ...Object.keys(fichasPorArea)])) {
    if (a.startsWith('_')) continue;
    const novo = grupos[a] || [];
    if (!igual(novo, fichasPorArea[a] || [])) ops.push(['set', doc(db, 'gcolab', a), { itens: novo, ...marca() }]);
  }
  const areaNova = new Map(); for (const [a, l] of Object.entries(grupos)) for (const c of l) areaNova.set(String(c.mat), a);
  const mudou = new Set();
  for (const o of cache.g.ocorr || []) { const a = areaNova.get(String(o.mat)); if (a && o.area !== a) { ops.push(['upd', doc(db, 'gocorr', o.id), { area: a, ...marca() }]); mudou.add(String(o.mat)); } }
  fichasPorArea = grupos; cache.g.colabs = itens;
  // Não espera o servidor: sem sinal, as gravações ficam na fila e sobem quando a conexão voltar.
  const t = [];
  for (let i = 0; i < ops.length; i += 400) {
    const b = writeBatch(db);
    for (const [k, ref, v] of ops.slice(i, i + 400)) (k === 'set' ? b.set(ref, v) : b.update(ref, v));
    t.push(track(b.commit()));
  }
  // assinaturas das pessoas que mudaram de área (precisa de sinal; se faltar, o administrador refaz na próxima conferência)
  for (const m of mudou) {
    t.push(getDocs(query(collection(db, 'gassin'), where('mat', '==', m))).then(qs => {
      const a = areaNova.get(m); const b = writeBatch(db); let n = 0;
      qs.forEach(d => { if (d.data().area !== a) { b.update(d.ref, { area: a }); n++; } });
      return n ? track(b.commit()) : null;
    }).catch(() => {}));
  }
  return Promise.all(t);
}
export const gSalvarConfig = patch => track(setDoc(doc(db, 'gestao', 'config'), patch, { merge: true }));
export function gNovaOcorrencia(o) {
  const r = doc(collection(db, 'gocorr'));
  const x = { ...o, area: areaDaFicha(o.mat) };
  track(setDoc(r, { ...x, assinadoEm: null, assinaturaId: null, metodo: null, testemunha: '', criadoPor: me.uid, criadoEm: serverTimestamp(), ...marca() }));
  return { id: r.id, ...x };
}
export const gAtualizarOcorrencia = (id, patch) => track(updateDoc(doc(db, 'gocorr', id), { ...patch, ...marca() }));
// Excluir: apaga de vez e anota o id em gestao/ocorrApagadas (os outros aparelhos tiram da cópia; nucleo/incremental.js).
// Anotações com mais de 45 dias saem (a cópia do aparelho é relida inteira a cada INC_DIAS = 20 dias).
const apagadasCom = ids => {
  const lim = add(today(), -45), hoje = today(), d = {};
  for (const [id, dt] of Object.entries(ocorrApagadas)) if (dt >= lim) d[id] = dt;
  for (const id of ids) d[id] = hoje;
  ocorrApagadas = d; return { ids: d, ...marca() };
};
export async function gExcluirOcorrencias(ids) {
  for (let i = 0; i < ids.length; i += 400) {
    const parte = ids.slice(i, i + 400), b = writeBatch(db);
    parte.forEach(id => b.delete(doc(db, 'gocorr', id)));
    b.set(doc(db, 'gestao', 'ocorrApagadas'), apagadasCom(parte));
    await track(b.commit());
  }
}
export function gExcluirOcorrencia(id) { const b = writeBatch(db); b.delete(doc(db, 'gocorr', id)); b.set(doc(db, 'gestao', 'ocorrApagadas'), apagadasCom([id])); return track(b.commit()); }
export function gAssinar(a) {
  const r = doc(collection(db, 'gassin'));
  const b = writeBatch(db);
  const oc = (cache.g.ocorr || []).find(o => a.ocorrIds.includes(o.id));
  const reg = { ...a, area: (oc && oc.area) || areaDaFicha(a.mat), por: me.uid, porNome: me.nome || me.login || '' };
  b.set(r, { ...reg, criadoEm: serverTimestamp() });
  for (const id of a.ocorrIds) b.update(doc(db, 'gocorr', id), { status: a.metodo === 'recusa' ? 'recusada' : 'assinada', assinadoEm: a.metodo === 'recusa' ? null : a.em, assinaturaId: r.id, metodo: a.metodo, testemunha: (a.testemunhas || []).join(' e '), ...marca() });
  cache.gAssin[r.id] = reg;
  track(b.commit());
  return r.id;
}
export async function gAbrirAssinatura(id) {
  if (cache.gAssin[id]) return cache.gAssin[id];
  const s = await getDoc(doc(db, 'gassin', id)); if (!s.exists()) return null;
  cache.gAssin[id] = s.data(); return cache.gAssin[id];
}
const carregando = new Set();
export function gCarregarAssin(id) {
  if (!id || cache.gAssin[id] || carregando.has(id)) return; carregando.add(id);
  getDoc(doc(db, 'gassin', id)).then(s => { if (s.exists()) { cache.gAssin[id] = s.data(); gch(); } }).catch(() => {}).finally(() => carregando.delete(id));
}

// ---------- módulo Operação (controle de equipamentos) ----------
const EQCOL = { lanc: 'eqlanc', par: 'eqpar', insp: 'eqinsp' };
function startEquip() {
  eqOn = true;
  const ok = { c: false, d: false };
  const g = () => { cache.e.loaded = ok.c && ok.d; cache.eVersao++; changed(); };
  const on = (q, fn) => dataSubs.push(onSnapshot(q, fn, e => cb.onError && cb.onError(e)));
  on(doc(db, 'eq', 'config'), s => { cache.e.config = s.exists() ? s.data() : null; ok.c = true; g(); });
  on(doc(db, 'eq', 'cadastro'), s => { const d = s.exists() ? s.data() : {}; cache.e.cad = { operadores: (d.operadores || []).filter(o => !/^SITUA[ÇC][ÃA]O:/i.test(o.nome || '')), frota: d.frota || [] }; ok.d = true; g(); });
  { const m = today().slice(0, 7); eWatch([addMonth(m, -1), m]); } // paradas e lançamentos já chegam antes de abrir a tela
}
// Mantém em tempo real só os meses que a tela usa (economiza leituras do plano grátis).
export function eWatch(meses) {
  if (!db || !eqOn) return;
  for (const m of new Set(meses.filter(Boolean))) {
    if (eMonthSubs.has(m)) continue;
    const st = { l: false, p: false, i: false, a: false };
    const done = () => { if (st.l && st.p && st.i && st.a) cache.e.meses.add(m); cache.eVersao++; changed(); };
    const err = e => cb.onError && cb.onError(e);
    const sub = (col, key, f) => onSnapshot(query(collection(db, col), where('mes', '==', m)), qs => {
      cache.e[key] = cache.e[key].filter(x => x.mes !== m).concat(qs.docs.map(d => ({ id: d.id, ...d.data() }))); st[f] = true; done();
    }, err);
    const lanc = ouvirLancMes(m, (l, ok) => { cache.e.lanc = cache.e.lanc.filter(x => x.mes !== m).concat(l); if (ok) st.l = true; done(); }, err);
    eMonthSubs.set(m, [lanc, sub('eqpar', 'par', 'p'), sub('eqinsp', 'insp', 'i'),
      onSnapshot(doc(db, 'eqaval', m), s => { cache.e.aval[m] = (s.exists() && s.data().itens) || {}; st.a = true; done(); }, err)]);
  }
}
// Equipe e frota em sincronia com a Frequência e o Efetivo diário: a folha (freqcomp) das competências que cobrem o mês
// e a presença do dia (situacao/b_situacao) do mês. Só leitura; quem lança é o Efetivo diário ou o Administrativo.
cache.eqFreq = { comps: {}, sit: porSet(() => ({})), v: 0 };
const eqFreqSubs = new Set();
// Hora extra lançada na Operação (status HORA EXTRA / HE NOTURNA dos lançamentos de equipamento), por mês.
// Lida também por quem tem a Frequência ou as Atividades: entra na folha e no Banco de horas extras.
const heOpSubs = new Set();
export function heOpWatch(ym) {
  if (!db || !me || !ym || heOpSubs.has(ym)) return; heOpSubs.add(ym);
  cache.heOp = cache.heOp || {};
  dataSubs.push(ouvirLancMes(ym, lista => {
    cache.heOp[ym] = lista.filter(l => ['HORA EXTRA', 'HE NOTURNA'].includes(l.status) && l.op && l.data)
      .map(l => ({ data: l.data, op: l.op, eq: l.eq || '', status: l.status, he: +l.he || 0, ini: l.ini || '', fim: l.fim || '' }));
    cache.heOpV = (cache.heOpV || 0) + 1; changed();
  }, () => { cache.heOp[ym] = []; })); // sem permissão: nada da Operação
}
export function eqFreqWatch(ym) {
  if (!db || !me || !eqOn || !ym) return;
  const [a, m] = ym.split('-').map(Number); const prox = m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, '0')}`;
  const err = () => {}; // sem permissão ou sem folha: a Equipe usa a situação do cadastro
  const ch = () => { cache.eqFreq.v++; cache.eVersao++; changed(); };
  for (const k of SET_KEYS) {
    for (const comp of [ym, prox]) {
      const id = k + '|' + comp; if (eqFreqSubs.has('c' + id)) continue; eqFreqSubs.add('c' + id);
      dataSubs.push(onSnapshot(doc(db, 'freqcomp', id), s => { cache.eqFreq.comps[id] = s.exists() ? s.data() : null; ch(); }, err));
    }
    const sid = 's' + k + '|' + ym; if (eqFreqSubs.has(sid)) continue; eqFreqSubs.add(sid);
    dataSubs.push(onSnapshot(doc(db, C('situacao', k), ym), s => { cache.eqFreq.sit[k][ym] = (s.exists() && s.data().v) || {}; ch(); }, err));
  }
}
// Lançamentos levam atualizadoEm (os aparelhos só recebem o que mudou) e excluir vira "apagado: true", para os outros
// aparelhos saberem; a rotina dos avisos apaga de vez depois de 45 dias.
const marcaLanc = tipo => (tipo === 'lanc' ? { atualizadoEm: serverTimestamp() } : {});
export function eAdd(tipo, o) { const r = doc(collection(db, EQCOL[tipo])); track(setDoc(r, { ...o, mes: o.data.slice(0, 7), por: me.uid, em: serverTimestamp(), ...marcaLanc(tipo) })); return r.id; }
export function eUpd(tipo, id, patch) { const p = { ...patch, ...marcaLanc(tipo) }; if (p.data) p.mes = p.data.slice(0, 7); return track(updateDoc(doc(db, EQCOL[tipo], id), p)); }
export function eDel(tipo, id) {
  if (tipo === 'lanc') return track(updateDoc(doc(db, 'eqlanc', id), { apagado: true, ...marcaLanc(tipo) }));
  const b = writeBatch(db); b.delete(doc(db, EQCOL[tipo], id)); return track(b.commit());
}
export const eSalvarConfig = patch => track(setDoc(doc(db, 'eq', 'config'), patch, { merge: true }));
export const eSalvarCad = patch => track(setDoc(doc(db, 'eq', 'cadastro'), patch, { merge: true }));
export const eSalvarAval = (mes, op, vals) => track(setDoc(doc(db, 'eqaval', mes), { itens: { [op]: vals } }, { merge: true }));
export async function eCarregarTudo() {
  const ler = async c => (await getDocs(collection(db, c))).docs.map(d => ({ id: d.id, ...d.data() })).filter(x => !x.apagado);
  const [lanc, par, insp] = await Promise.all([ler('eqlanc'), ler('eqpar'), ler('eqinsp')]);
  return { lanc, par, insp };
}
export async function eImportar(seed) {
  const b0 = writeBatch(db);
  b0.set(doc(db, 'eq', 'config'), { ...seed.config, importadoEm: serverTimestamp() });
  b0.set(doc(db, 'eq', 'cadastro'), { operadores: seed.operadores, frota: seed.frota });
  for (const [m, itens] of Object.entries(seed.aval || {})) b0.set(doc(db, 'eqaval', m), { itens });
  await b0.commit();
  const todos = [...seed.lanc.map(x => ['eqlanc', x]), ...seed.paradas.map(x => ['eqpar', x])];
  for (let i = 0; i < todos.length; i += 400) {
    const b = writeBatch(db);
    for (const [c, x] of todos.slice(i, i + 400)) b.set(doc(collection(db, c)), { ...x, mes: x.data.slice(0, 7), por: me.uid, em: serverTimestamp() });
    await b.commit();
  }
}

// Módulo Segurança: em data-seg.js (reexportado aqui).
export { segEditar, segExcluir, segFoto, segInspSalvar, segNovo, segSalvarCfg, segTratar, segValidar, segWatch, cartaoPub, cartaoBusca, cartaoIndice, cartaoCriarSenha, cartaoEntrar, cartaoTrocarSenha, cartaoPainel, cartaoPainelAdd, cartaoEnviar, segCartNovo, segCartConferir, segCartFoto, cartaoPubWatch, cartaoGerar, cartaoLiberar, cartaoZerarSenha } from './data-seg.js';
// SESMT e Segurança: em data-ses.js (reexportado aqui).
export { sesSalvarReg, sesSalvarSerie, sesSalvarAcao, sesApagar, sesSalvarCfg } from './data-ses.js';

// ---------- Limpeza de dados (Administração › Limpeza de dados, só o administrador) ----------
// A tela lê do servidor o que vai sair (para a prévia e a cópia de segurança) e grava em lotes de até 400.
// Datas do banco (Timestamp) viram texto ISO na cópia.
const cru = v => (v && typeof v.toDate === 'function' ? v.toDate().toISOString() : Array.isArray(v) ? v.map(cru) : v && typeof v === 'object' && !(v instanceof FieldPath) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, cru(x)])) : v);
// conds: [[campo, operador, valor]] (ex.: [['mes', '==', '2026-08']] ou [['at', '<', new Date(...)]])
export async function limpezaLer(col, conds = []) {
  const qs = await getDocs(query(collection(db, col), ...conds.map(([c, o, v]) => where(c, o, v))));
  return qs.docs.map(d => ({ id: d.id, ...cru(d.data()) }));
}
export async function limpezaLerIds(col, ids) {
  const out = [];
  for (let i = 0; i < ids.length; i += 20) {
    const l = await Promise.all(ids.slice(i, i + 20).map(id => getDoc(doc(db, col, id))));
    for (const s of l) if (s.exists()) out.push({ id: s.id, ...cru(s.data()) });
  }
  return out;
}
// Um lote: { tipo: 'apagar' | 'alterar', col, id, campos: [[caminho[], valor]] } (valor null apaga o campo).
// Espera o servidor confirmar (sem sinal, a tela nem começa): um erro no meio para a limpeza e mostra o que faltou.
export async function limpezaGravar(ops) {
  const b = writeBatch(db);
  for (const o of ops) {
    const r = doc(db, o.col, o.id);
    if (o.tipo === 'apagar') b.delete(r);
    else { const a = []; for (const [p, v] of o.campos) a.push(new FieldPath(...p), v === null ? deleteField() : v); if (/(^|_)semanas$/.test(o.col)) a.push('atualizadoEm', serverTimestamp(), 'atualizadoPor', me.uid); b.update(r, ...a); }
  }
  pending++; syncMudou();
  try { await b.commit(); } finally { pending--; syncMudou(); }
}
