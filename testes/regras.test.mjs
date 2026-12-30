// Testes das regras de segurança do Firestore (firestore.rules), no emulador do Firebase.
// Rodam sozinhos no GitHub antes de cada publicação. Se algum falhar, nada é publicado.
// Cada teste diz, em português, o que é garantido. Para rodar no computador: veja testes/LEIA-ME.md.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { acessoDoLegado } from './legado.mjs';
import { ouvirIncremental } from '../public/nucleo/incremental.js';
import { doc, getDoc, getDocs, setDoc as setDoc0, updateDoc as updateDoc0, deleteDoc, collection, query, where, orderBy, limit, serverTimestamp, writeBatch as writeBatch0, onSnapshot, Timestamp, deleteField, increment, arrayUnion, FieldPath } from 'firebase/firestore';

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
let env;

const USUARIOS = {
  admin: { papel: 'admin' },
  gestorP: { papel: 'gestor', modulos: ['operacao'] },
  gestorG: { papel: 'gestor', modulos: ['gestao'] },
  coord: { papel: 'coordenador', modulos: ['operacao', 'bateria'] },
  sup: { papel: 'supervisor', area: 'RECEBIMENTO', area2: 'BATERIA 1', modulos: ['operacao', 'bateria'] },
  liderRec: { papel: 'lider', area: 'RECEBIMENTO', modulos: ['operacao'] },
  liderPrep: { papel: 'lider', area: 'PREPARAÇÃO', modulos: ['operacao'] },
  liderG: { papel: 'lider', area: 'RECEBIMENTO', modulos: ['gestao'], nome: 'Líder Gestão' },
  liderGP: { papel: 'lider', area: 'PREPARAÇÃO', modulos: ['gestao'], nome: 'Líder Preparação' },
  supG: { papel: 'supervisor', area: 'RECEBIMENTO', area2: 'BATERIA 1', modulos: ['gestao'], nome: 'Supervisor G' },
  liderGEq: { papel: 'lider', area: null, modulos: ['gestao', 'equipamentos'], nome: 'Líder Operação' },
  coordG: { papel: 'coordenador', modulos: ['gestao'] },
  leitorG: { papel: 'leitor', modulos: ['gestao'] },
  liderEq: { papel: 'lider', modulos: ['equipamentos'] },
  bloq: { papel: 'bloqueado', modulos: ['operacao', 'bateria', 'equipamentos', 'gestao'] },
  admAn: { papel: 'supervisor', modulos: [], acessos: ['administrativo'] },
  admLeitor: { papel: 'leitor', acessos: ['administrativo'] },
  gestorSoAdm: { papel: 'gestor', modulos: ['operacao', 'gestao'], acessos: ['administrativo'] },
  liderAmbos: { papel: 'lider', area: 'RECEBIMENTO', modulos: ['operacao'], acessos: ['operacao', 'administrativo'] },
  freqSo: { papel: 'supervisor', modulos: ['frequencia'] },
  freqLeitor: { papel: 'leitor', modulos: ['operacao', 'frequencia'] },
  admv: { papel: 'administrativo', modulos: ['operacao', 'gestao'], nome: 'Assistente Adm' },
  admvSo: { papel: 'administrativo', modulos: [] },
  // Já com o acesso por módulo (fase 1): os campos antigos gravados junto (legadoDoAcesso) continuam valendo.
  liderNovo: { papel: 'lider', area: 'RECEBIMENTO', modulos: ['operacao', 'gestao'], acesso: { operacao: 'lider', gestao: 'lider' }, escopos: ['patio'], nome: 'Líder Novo' },
  segReg: { papel: 'leitor', modulos: ['seguranca'], acesso: { seguranca: 'registra' }, escopos: [] },
  // Sinter (3º conjunto, prefixo s_): líder da área SINTER e o usuário do cliente (só leitura), os dois só com o escopo Sinter.
  liderSin: { papel: 'lider', area: 'SINTER', modulos: ['sinter'], acesso: { operacao: 'lider' }, escopos: ['sinter'], nome: 'Líder Sinter' },
  cliSin: { papel: 'leitor', modulos: ['sinter'], acesso: { operacao: 'leitor' }, escopos: ['sinter'], nome: 'Usuário Sinter' },
  // Fase 2: o perfil de cada módulo vale nas regras. Os campos antigos (papel, modulos) vão como a tela grava
  // (legadoDoAcesso: papel = o mais alto), para provar que as regras olham o acesso, não o papel único.
  opLiderGeLeitor: { papel: 'lider', area: 'RECEBIMENTO', modulos: ['operacao'], acesso: { operacao: 'lider', gestao: 'leitor' }, escopos: ['patio'], nome: 'Misto' },
  opLiderGeSup: { papel: 'supervisor', area: 'RECEBIMENTO', area2: 'PREPARAÇÃO', modulos: ['operacao', 'gestao'], acesso: { operacao: 'lider', gestao: 'supervisor' }, escopos: ['patio'], nome: 'Misto Sup' },
  rhSo: { papel: 'administrativo', modulos: ['frequencia'], acesso: { rh: 'administrativo' }, escopos: [] },
  rhLeitorNovo: { papel: 'leitor', modulos: ['frequencia'], acesso: { rh: 'leitor' }, escopos: [] },
  admModulo: { papel: 'gestor', modulos: ['operacao', 'gestao'], acesso: { gestao: 'gestor', administracao: 'modulo' }, escopos: ['patio'] },
  admModSemGestor: { papel: 'gestor', area: 'RECEBIMENTO', modulos: ['operacao', 'gestao'], acesso: { gestao: 'supervisor', administracao: 'modulo' }, escopos: ['patio'] },
  eqGeLeitor: { papel: 'leitor', modulos: ['equipamentos'], acesso: { gestao: 'leitor' }, escopos: ['equipamentos'] },
  eqGeSup: { papel: 'supervisor', modulos: ['equipamentos'], acesso: { gestao: 'supervisor' }, escopos: ['equipamentos'] },
  eqOpLider: { papel: 'lider', modulos: ['equipamentos'], acesso: { operacao: 'lider' }, escopos: ['equipamentos'] },
  eqOpLider2: { papel: 'lider', modulos: ['equipamentos'], acesso: { operacao: 'lider' }, escopos: ['equipamentos'] },
  eqOpSup: { papel: 'supervisor', modulos: ['equipamentos'], acesso: { operacao: 'supervisor' }, escopos: ['equipamentos'] },
  puCampo: { papel: 'leitor', modulos: ['equipamentos'], acesso: { operacao: 'preuso' }, escopos: ['equipamentos'], nome: 'Pré-uso Pátio' },
  // Fase 3 (Segurança): perfis da Segurança e supervisores de área (Operação · Supervisor) sem perfil na Segurança.
  segReg2: { papel: 'leitor', modulos: ['seguranca'], acesso: { seguranca: 'registra' }, escopos: [] },
  segTrata: { papel: 'leitor', modulos: ['seguranca'], acesso: { seguranca: 'trata' }, escopos: [] },
  segGestor: { papel: 'leitor', modulos: ['seguranca'], acesso: { seguranca: 'gestor' }, escopos: [] },
  // Histórico de alterações: Gestor de um módulo só.
  opGestorSo: { papel: 'gestor', modulos: ['operacao'], acesso: { operacao: 'gestor' }, escopos: ['patio'] },
  geGestorSo: { papel: 'gestor', modulos: ['gestao'], acesso: { gestao: 'gestor' }, escopos: [] },
  segLeitor: { papel: 'leitor', modulos: ['seguranca'], acesso: { seguranca: 'leitor' }, escopos: [] },
  supPatio: { papel: 'supervisor', area: 'PREPARAÇÃO', area2: null, modulos: ['operacao', 'gestao'], acesso: { operacao: 'supervisor', gestao: 'supervisor' }, escopos: ['patio'] },
  supBat: { papel: 'supervisor', area: 'BATERIA 1', modulos: ['bateria'], acesso: { operacao: 'supervisor' }, escopos: ['bateria'] },
  tecPatio: { papel: 'leitor', modulos: ['operacao'], acesso: { operacao: 'tecnico' }, escopos: ['patio'] },
  tecBat: { papel: 'leitor', modulos: ['bateria'], acesso: { operacao: 'tecnico' }, escopos: ['bateria'] },
  // Apresentação semanal ao cliente: coordenador da Operação no Pátio (aprova ou devolve o que o técnico enviou).
  coordPatio: { papel: 'leitor', modulos: ['operacao'], acesso: { operacao: 'coordenador' }, escopos: ['patio'] },
  // Cliente das OMs do Pátio (Usuário Pátio): Operação só leitura no conjunto.
  cliPatio: { papel: 'leitor', modulos: ['operacao'], acesso: { operacao: 'leitor' }, escopos: ['patio'] },
  // Supervisor com várias áreas (lista areas; area e area2 guardam as duas primeiras, como a tela grava).
  supVarias: { papel: 'supervisor', area: 'RECEBIMENTO', area2: 'PREPARAÇÃO', areas: ['RECEBIMENTO', 'PREPARAÇÃO', 'BATERIA 1'], modulos: ['operacao', 'bateria', 'gestao'], acesso: { operacao: 'supervisor', gestao: 'supervisor' }, escopos: ['patio', 'bateria'] },
  liderComLista: { papel: 'lider', area: 'RECEBIMENTO', areas: ['RECEBIMENTO', 'PREPARAÇÃO'], modulos: ['operacao', 'gestao'], acesso: { operacao: 'lider', gestao: 'lider' }, escopos: ['patio'] },
  supSemArea: { papel: 'supervisor', area: 'BATERIA 1', modulos: ['operacao'], acesso: { operacao: 'supervisor' }, escopos: ['patio'] },
  admModSeg: { papel: 'gestor', modulos: ['seguranca'], acesso: { seguranca: 'gestor', administracao: 'modulo' }, escopos: [] },
  // Indicadores (6º módulo): só leitura dos conjuntos do escopo, sem Operação, Gestão, Segurança ou RH.
  indPatio: { papel: 'leitor', modulos: ['seguranca'], acesso: { indicadores: 've' }, escopos: ['patio'] },
  indEq: { papel: 'leitor', modulos: ['seguranca'], acesso: { indicadores: 'gestor' }, escopos: ['equipamentos'] },
  indSemEscopo: { papel: 'leitor', modulos: ['seguranca'], acesso: { indicadores: 'gestor' }, escopos: [] },
  // Gestão › Medição: Coordenador e Administrativo da Gestão.
  geCoord: { papel: 'coordenador', modulos: ['gestao'], acesso: { gestao: 'coordenador' }, escopos: ['patio'] },
  geAdmv: { papel: 'administrativo', modulos: ['gestao'], acesso: { gestao: 'administrativo' }, escopos: ['patio'] },
  geCoordP: { papel: 'coordenador', modulos: ['gestao'], acesso: { gestao: 'coordenador' }, escopos: ['patio'], nome: 'Coord Pátio' },
  bloqNovo: { papel: 'bloqueado', modulos: ['operacao', 'gestao'], acesso: { operacao: 'gestor', gestao: 'gestor', rh: 'administrativo', administracao: 'admin' }, escopos: ['patio', 'bateria', 'equipamentos'] },
  // Módulo Medição (7º): Gestor fecha, Confere confere e justifica, leitura só vê.
  medGestor: { papel: 'gestor', modulos: ['operacao', 'bateria'], acesso: { medicao: 'gestor', gestao: 'leitor' }, escopos: ['patio', 'bateria'], nome: 'Gestor Medição' },
  medConf: { papel: 'leitor', modulos: ['operacao', 'bateria'], acesso: { medicao: 'confere', operacao: 'tecnico' }, escopos: ['patio', 'bateria'], nome: 'Confere Medição' },
  medLeitor: { papel: 'leitor', modulos: ['operacao'], acesso: { medicao: 'leitor', operacao: 'leitor' }, escopos: ['patio'], nome: 'Leitor Medição' },
  // Executante (30/12/2026): o liderado que só manda as fotos das atividades da área dele (telas/exec-fotos.js).
  exec: { papel: 'leitor', area: 'RECEBIMENTO', modulos: ['operacao'], acesso: { operacao: 'executante' }, escopos: ['patio'], nome: 'Executante' },
  // Cadastro só no modelo antigo (sem o campo acesso): não vale mais nada. Os demais usuários escritos acima no
  // modelo antigo ganham o acesso por módulo como a conversão gravou nos cadastros reais (testes/legado.mjs).
  soAntigo: { papel: 'gestor', area: 'RECEBIMENTO', modulos: ['operacao', 'bateria', 'equipamentos', 'gestao', 'frequencia'], semConverter: true },
  soAntigoAdmin: { papel: 'admin', semConverter: true }
};
for (const [k, u] of Object.entries(USUARIOS)) {
  if (u.semConverter) { const { semConverter, ...x } = u; USUARIOS[k] = x; continue; }
  if (!u.acesso) { const r = acessoDoLegado(u); USUARIOS[k] = { ...u, acesso: r.acesso, escopos: r.escopos }; }
}
// Lançamento, parada e inspeção de equipamento válidos, em nome de quem grava (por) com a hora do servidor (em).
const LANC = por => ({ data: '2026-10-20', mes: '2026-10', eq: 'CB-01', tipo: 'CARREGADEIRA', op: 'OPERADOR TESTE', area: 'PÁTIO', setor: null, status: 'EM OPERAÇÃO', ini: '07:00', fim: null, he: 0, heOrigem: '', sub: '', obs: '', por, em: serverTimestamp(), atualizadoEm: serverTimestamp() });
const AT = { atualizadoEm: serverTimestamp() }; // toda alteração de lançamento leva a hora do servidor (leitura incremental)
const PAR = por => ({ data: '2026-10-20', mes: '2026-10', eq: 'CB-01', op: 'OPERADOR TESTE', ini: '09:00', fim: null, causa: 'MECÂNICA', desc: 'VAZAMENTO', os: '123', por, em: serverTimestamp() });
const INSP = por => ({ data: '2026-10-20', mes: '2026-10', eq: 'CB-01', op: 'OPERADOR TESTE', itens: { a1: 'C', s1: 'NC' }, p5s: 1, pseg: 0, inspetor: 'INSPETOR', obs: '', por, em: serverTimestamp() });
const SEM = 'RECEBIMENTO|2026-10-05', SEM_PREP = 'PREPARAÇÃO|2026-10-05', SEM_CHEIA = 'RECEBIMENTO|2026-10-12', SEM_B1 = 'BATERIA 1|2026-10-05';

// db('liderRec') = banco visto por essa pessoa; db(null) = sem login; db('semPerfil') = conta sem cadastro no sistema
const UID = new WeakMap();   // banco de cada usuário → uid (para a marca de quem gravou)
const db = uid => { if (!uid) return env.unauthenticatedContext().firestore(); const f = env.authenticatedContext(uid).firestore(); UID.set(f, uid); if (f._delegate) UID.set(f._delegate, uid); return f; };
// Quem gravou e quando: o site (nucleo/data.js › marca) manda atualizadoPor e atualizadoEm em toda gravação das coleções
// principais. Estas versões de setDoc, updateDoc e writeBatch fazem o mesmo, como o site; o teste "quem gravou e
// quando" usa as originais (setDoc0, updateDoc0) para provar que sem a marca, ou com outra pessoa, o banco recusa.
const COM_MARCA = /^(([bs]_)?(semanas|situacao|colaboradores)|gcolab|gocorr)$/;
const marcaDe = ref => { const uid = UID.get(ref.firestore); return uid && COM_MARCA.test(ref.parent.id) ? { atualizadoPor: uid, atualizadoEm: serverTimestamp() } : null; };
// Presença (situacao): o site diz em sitK a chave que mudou (nucleo/data.js › setSit); estas versões fazem o mesmo.
const MAPAS_SIT = ['v', 'cob', 'he', 'hed', 'jus', 'ck', 'pt', 'qm'];
const comSitK = (ref, data) => { if (!/^(b_)?situacao$/.test(ref.parent.id) || 'sitK' in data) return data;
  const ks = MAPAS_SIT.flatMap(f => (data[f] && typeof data[f] === 'object' ? Object.keys(data[f]) : [])); return ks.length === 1 ? { ...data, sitK: ks[0] } : data; };
const comMarca = (ref, data0, criar) => { const data = comSitK(ref, data0); const m = marcaDe(ref); if (!m) return data; return { ...data, ...m, ...(criar && ref.parent.id === 'gocorr' && !('criadoEm' in data) ? { criadoEm: serverTimestamp() } : {}) }; };
const argsUpd = (ref, args) => { const m = marcaDe(ref); if (!m) return args; return typeof args[0] === 'string' || args[0] instanceof FieldPath ? [...args, 'atualizadoPor', m.atualizadoPor, 'atualizadoEm', m.atualizadoEm] : [{ ...args[0], ...m }]; };
const setDoc = (ref, data, opt) => (opt ? setDoc0(ref, comMarca(ref, data, true), opt) : setDoc0(ref, comMarca(ref, data, true)));
const updateDoc = (ref, ...args) => updateDoc0(ref, ...argsUpd(ref, args));
const writeBatch = f => { const b = writeBatch0(f); const set = b.set.bind(b), upd = b.update.bind(b);
  b.set = (ref, data, opt) => (opt ? set(ref, comMarca(ref, data, true), opt) : set(ref, comMarca(ref, data, true)));
  b.update = (ref, ...args) => upd(ref, ...argsUpd(ref, args)); return b; };

before(async () => {
  const host = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
  const [h, p] = host.split(':');
  env = await initializeTestEnvironment({
    projectId: process.env.GCLOUD_PROJECT || 'demo-dikma',
    firestore: { rules: fs.readFileSync(path.join(raiz, 'firestore.rules'), 'utf8'), host: h, port: Number(p) }
  });
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async ctx => {
    const d = ctx.firestore();
    for (const [uid, u] of Object.entries(USUARIOS)) { const x = { nome: uid, login: uid.toLowerCase(), area: null, ...u }; await setDoc(doc(d, 'usuarios', uid), { ...x, nomeUp: x.nome.toUpperCase() }); }
    for (const a of ['RECEBIMENTO', 'PREPARAÇÃO', 'BATERIA 1', 'OPERAÇÃO DE EQUIPAMENTOS', 'GERAL']) await setDoc(doc(d, 'gcolab', a), { itens: [{ mat: a.slice(0, 3), nome: 'Pessoa ' + a }] });
    const oc = (id, area, extra = {}) => setDoc(doc(d, 'gocorr', id), { area, status: 'pendente', desc: 'Atestado', criadoPor: 'admin', recolhe: '', ...extra });
    await oc('rec1', 'RECEBIMENTO'); await oc('pre1', 'PREPARAÇÃO'); await oc('b1', 'BATERIA 1'); await oc('op1', 'OPERAÇÃO DE EQUIPAMENTOS'); await oc('ger1', 'GERAL');
    await oc('pre2', 'PREPARAÇÃO', { criadoPor: 'liderG' }); await oc('pre3', 'PREPARAÇÃO', { recolhe: 'LÍDER GESTÃO' });
    await setDoc(doc(d, 'gassin', 'arec'), { area: 'RECEBIMENTO', por: 'admin', metodo: 'tela' });
    await setDoc(doc(d, 'gassin', 'apre'), { area: 'PREPARAÇÃO', por: 'admin', metodo: 'tela' });
    await setDoc(doc(d, 'logins', 'admin'), { uid: 'admin', email: 'admin.x@usuarios.dikma.app' });
    for (const s of ['seed', 'seed-bateria', 'seed-equip', 'seed-gestao', 'seed-efetivo']) await setDoc(doc(d, 'seeds', s), { json: '{}' });
    await setDoc(doc(d, 'config', 'sistema'), { rotas: [] });
    await setDoc(doc(d, 'config', 'escalas'), { regimes: [] });
    await setDoc(doc(d, 'config', 'permissoes'), {});
    await setDoc(doc(d, 'colaboradores', 'RECEBIMENTO'), { itens: [] });
    await setDoc(doc(d, 'semanas', SEM), { area: 'RECEBIMENTO', s: {}, ev: {} });
    await setDoc(doc(d, 'semanas', SEM_PREP), { area: 'PREPARAÇÃO', s: {}, ev: {} });
    await setDoc(doc(d, 'semanas', SEM_CHEIA), { area: 'RECEBIMENTO', s: {}, ev: { 'REC-001|2': 6 } });
    await setDoc(doc(d, 'b_semanas', SEM_B1), { area: 'BATERIA 1', s: {}, ev: {} });
    await setDoc(doc(d, 's_colaboradores', 'SINTER'), { itens: [] });
    await setDoc(doc(d, 's_config', 'sistema'), { rotas: [] });
    await setDoc(doc(d, 'gestao', 'colaboradores'), { itens: [] });
    for (const id of ['o1', 'o2']) await setDoc(doc(d, 'gocorr', id), { area: 'RECEBIMENTO', status: 'pendente', desc: 'Atestado', criadoPor: 'liderG' });
    for (const id of ['a1', 'a2']) await setDoc(doc(d, 'gassin', id), { area: 'RECEBIMENTO', por: 'liderG', metodo: 'tela' });
    await setDoc(doc(d, 'eq', 'cadastro'), { operadores: [] });
    await setDoc(doc(d, 'eqlanc', 'l1'), { mes: '2026-10' });
    await setDoc(doc(d, 'integracao', 'senior'), { registros: [] });
    await setDoc(doc(d, 'avisos', 'liderRec'), { tokens: [] });
    await setDoc(doc(d, 'historico', 'h1'), { t: 'x' });
    await semearSeguranca(d);
  });
});
after(async () => { if (env) await env.cleanup(); });

// ---------------- administrador e cadastro ----------------
test('cadastro só no modelo antigo (sem o campo acesso) não abre nenhum módulo, nem com papel admin', async () => {
  for (const uid of ['soAntigo', 'soAntigoAdmin']) {
    const d = db(uid);
    await assertSucceeds(getDoc(doc(d, 'usuarios', uid)), 'lê o próprio cadastro');
    await assertFails(getDoc(doc(d, 'semanas', SEM)));
    await assertFails(getDoc(doc(d, 'b_semanas', SEM_B1)));
    await assertFails(getDoc(doc(d, 'gestao', 'colaboradores')));
    await assertFails(getDoc(doc(d, 'eq', 'cadastro')));
    await assertFails(getDoc(doc(d, 'config', 'sistema')));
    await assertFails(updateDoc(doc(d, 'semanas', SEM), { s: { x: 1 } }));
    await assertFails(getDoc(doc(d, 'usuarios', 'liderRec')));
    await assertFails(getDoc(doc(d, 'seeds', 'seed')));
  }
});
test('sem administrador marcado, ninguém cria o config/bootstrap pelo site (nem sem cadastro, nem o próprio admin)', async () => {
  await assertSucceeds(getDoc(doc(db(null), 'config', 'bootstrap')));
  await assertFails(setDoc(doc(db('semPerfil'), 'config', 'bootstrap'), { uid: 'semPerfil' }));
  await assertFails(setDoc(doc(db('admin'), 'config', 'bootstrap'), { uid: 'admin' }));
});
test('conta sem cadastro não consegue se cadastrar como administrador nem criar login', async () => {
  await assertFails(setDoc(doc(db('semPerfil'), 'usuarios', 'semPerfil'), { papel: 'admin', nome: 'x', login: 'x' }));
  await assertFails(setDoc(doc(db('semPerfil'), 'logins', 'invasor'), { uid: 'semPerfil', email: 'a@b.c' }));
});
test('ninguém muda o próprio perfil, área ou módulos; só o último acesso e a troca de senha', async () => {
  const d = db('liderRec');
  await assertFails(updateDoc(doc(d, 'usuarios', 'liderRec'), { papel: 'admin' }));
  await assertFails(updateDoc(doc(d, 'usuarios', 'liderRec'), { area: 'PREPARAÇÃO' }));
  await assertFails(updateDoc(doc(d, 'usuarios', 'liderRec'), { modulos: ['operacao', 'gestao'] }));
  await assertFails(updateDoc(doc(d, 'usuarios', 'liderRec'), { abas: { gestao: ['x'] } }));
  await assertSucceeds(updateDoc(doc(d, 'usuarios', 'liderRec'), { ultimoAcesso: serverTimestamp() }));
  await assertSucceeds(updateDoc(doc(d, 'usuarios', 'liderRec'), { trocarSenha: false }));
});
test('só o administrador cadastra usuários, vê o cadastro dos outros e muda as permissões', async () => {
  await assertFails(getDoc(doc(db('liderRec'), 'usuarios', 'admin')));
  await assertFails(getDoc(doc(db('gestorP'), 'usuarios', 'liderRec')));
  await assertSucceeds(getDoc(doc(db('liderRec'), 'usuarios', 'liderRec')));
  await assertSucceeds(getDoc(doc(db('admin'), 'usuarios', 'liderRec')));
  await assertFails(setDoc(doc(db('gestorP'), 'usuarios', 'novo1'), { papel: 'lider', nome: 'x', login: 'x' }));
  await assertSucceeds(setDoc(doc(db('admin'), 'usuarios', 'novo1'), { papel: 'lider', nome: 'x', login: 'x' }));
  await assertFails(setDoc(doc(db('gestorP'), 'config', 'permissoes'), { x: 1 }));
  await assertSucceeds(setDoc(doc(db('admin'), 'config', 'permissoes'), { x: 1 }));
  await assertFails(getDocs(collection(db('liderRec'), 'logins')));
  // Modo atualização: todos leem o comunicado; só o administrador liga e desliga.
  await assertSucceeds(setDoc(doc(db('admin'), 'config', 'manutencao'), { on: true, msg: 'x', por: 'admin' }));
  await assertSucceeds(getDoc(doc(db('liderRec'), 'config', 'manutencao')));
  await assertFails(setDoc(doc(db('gestorP'), 'config', 'manutencao'), { on: false }));
  await assertFails(setDoc(doc(db('liderRec'), 'config', 'manutencao'), { on: false }));
});

// ---------------- dados de importação (planilhas originais) ----------------
test('dados de importação: ninguém de fora lê; cada administração lê só a do seu módulo; ninguém grava pelo site', async () => {
  for (const s of ['seed', 'seed-bateria', 'seed-equip', 'seed-gestao', 'seed-efetivo']) {
    for (const quem of [null, 'semPerfil', 'bloq', 'liderRec', 'liderG', 'leitorG', 'sup', 'coord', 'liderEq']) await assertFails(getDoc(doc(db(quem), 'seeds', s)));
    await assertSucceeds(getDoc(doc(db('admin'), 'seeds', s)));
  }
  await assertSucceeds(getDoc(doc(db('gestorG'), 'seeds', 'seed-gestao')));
  await assertSucceeds(getDoc(doc(db('gestorG'), 'seeds', 'seed-efetivo')));
  await assertFails(getDoc(doc(db('gestorG'), 'seeds', 'seed-equip')));
  await assertFails(getDoc(doc(db('gestorG'), 'seeds', 'seed')));
  await assertSucceeds(getDoc(doc(db('gestorP'), 'seeds', 'seed')));
  await assertFails(getDoc(doc(db('gestorP'), 'seeds', 'seed-efetivo')));
  await assertFails(setDoc(doc(db('admin'), 'seeds', 'seed'), { json: '{"x":1}' }));
  await assertFails(getDocs(collection(db('admin'), 'seeds')));
});

// ---------------- quem está de fora ----------------
test('sem login, sem cadastro ou bloqueado: não lê nenhum dado do sistema', async () => {
  const alvos = [['config', 'sistema'], ['config', 'escalas'], ['colaboradores', 'RECEBIMENTO'], ['semanas', SEM], ['b_semanas', SEM_B1],
    ['gestao', 'colaboradores'], ['gocorr', 'o1'], ['gassin', 'a1'], ['eq', 'cadastro'], ['eqlanc', 'l1'], ['historico', 'h1'],
    ['usuarios', 'liderRec'], ['integracao', 'senior'], ['avisos', 'liderRec']];
  for (const quem of [null, 'semPerfil', 'bloq']) for (const [c, id] of alvos) await assertFails(getDoc(doc(db(quem), c, id)));
});

// ---------------- separação por módulo ----------------
test('quem não tem o Efetivo não lê fichas, ocorrências nem assinaturas', async () => {
  for (const quem of ['liderRec', 'gestorP', 'coord', 'sup', 'liderEq']) {
    await assertFails(getDoc(doc(db(quem), 'gocorr', 'o1')));
    await assertFails(getDoc(doc(db(quem), 'gassin', 'a1')));
    await assertFails(getDoc(doc(db(quem), 'gestao', 'colaboradores')));
  }
});
test('cada módulo só é lido por quem tem o módulo', async () => {
  await assertFails(getDoc(doc(db('liderEq'), 'colaboradores', 'RECEBIMENTO')));
  await assertFails(getDoc(doc(db('liderG'), 'eq', 'cadastro')));
  await assertFails(getDoc(doc(db('liderRec'), 'b_semanas', SEM_B1)));
  await assertFails(getDoc(doc(db('liderRec'), 'eqlanc', 'l1')));
  await assertSucceeds(getDoc(doc(db('liderEq'), 'eqlanc', 'l1')));
  await assertSucceeds(getDoc(doc(db('freqLeitor'), 'eqlanc', 'l1')), 'a Frequência lê os lançamentos (hora extra da Operação entra na folha)');
  await assertFails(setDoc(doc(db('freqLeitor'), 'eqlanc', 'l2'), { mes: '2026-10' }), 'a Frequência só lê');
  await assertSucceeds(getDoc(doc(db('sup'), 'b_semanas', SEM_B1)));
});

// ---------------- Efetivo: ocorrências e assinaturas ----------------
test('Efetivo: líder registra ocorrência em nome próprio e só muda a situação da assinatura', async () => {
  const d = db('liderG');
  await assertSucceeds(getDoc(doc(d, 'gocorr', 'o1')));
  await assertSucceeds(setDoc(doc(d, 'gocorr', 'nova1'), { area: 'RECEBIMENTO', criadoPor: 'liderG', status: 'pendente', desc: 'x' }));
  await assertFails(setDoc(doc(d, 'gocorr', 'nova2'), { area: 'RECEBIMENTO', criadoPor: 'outro', status: 'pendente', desc: 'x' }));
  await assertFails(setDoc(doc(d, 'gocorr', 'nova4'), { area: 'PREPARAÇÃO', criadoPor: 'liderG', status: 'pendente', desc: 'x' }));
  await assertFails(setDoc(doc(d, 'gocorr', 'nova5'), { criadoPor: 'liderG', status: 'pendente', desc: 'x' }));
  await assertSucceeds(updateDoc(doc(d, 'gocorr', 'o1'), { status: 'assinada' }));
  await assertFails(updateDoc(doc(d, 'gocorr', 'o1'), { desc: 'texto trocado' }));
  await assertFails(deleteDoc(doc(d, 'gocorr', 'o1')));
  await assertSucceeds(deleteDoc(doc(db('gestorG'), 'gocorr', 'o2')));
});
test('Efetivo: somente leitura consulta e não registra nada', async () => {
  const d = db('leitorG');
  await assertSucceeds(getDoc(doc(d, 'gocorr', 'o1')));
  await assertFails(setDoc(doc(d, 'gocorr', 'nova3'), { area: 'RECEBIMENTO', criadoPor: 'leitorG', status: 'pendente' }));
  await assertFails(setDoc(doc(d, 'gassin', 'nova3'), { area: 'RECEBIMENTO', por: 'leitorG' }));
});
test('Efetivo: assinatura gravada não muda; só o administrador apaga', async () => {
  await assertFails(updateDoc(doc(db('admin'), 'gassin', 'a1'), { metodo: 'papel' }));
  await assertSucceeds(updateDoc(doc(db('admin'), 'gassin', 'a1'), { area: 'RECEBIMENTO' }));
  await assertFails(updateDoc(doc(db('liderG'), 'gassin', 'a1'), { area: 'PREPARAÇÃO' }));
  await assertFails(updateDoc(doc(db('liderG'), 'gassin', 'a1'), { metodo: 'papel' }));
  await assertFails(deleteDoc(doc(db('liderG'), 'gassin', 'a1')));
  await assertFails(deleteDoc(doc(db('gestorG'), 'gassin', 'a1')));
  await assertSucceeds(deleteDoc(doc(db('admin'), 'gassin', 'a2')));
});

// ---------------- Atividades: áreas ----------------
test('Atividades: líder aponta só na própria área e não muda a área da semana', async () => {
  await assertSucceeds(updateDoc(doc(db('liderRec'), 'semanas', SEM), { s: { 'REC-001': 'R______' } }));
  await assertFails(updateDoc(doc(db('liderRec'), 'semanas', SEM_PREP), { s: { 'PRE-001': 'R______' } }));
  await assertFails(updateDoc(doc(db('liderRec'), 'semanas', SEM), { area: 'PREPARAÇÃO' }));
  await assertFails(setDoc(doc(db('liderRec'), 'semanas', 'RECEBIMENTO|2026-10-19'), { area: 'RECEBIMENTO', s: {} }));
  await assertSucceeds(updateDoc(doc(db('coord'), 'semanas', SEM_PREP), { s: { 'PRE-001': 'R______' } }));
  await assertSucceeds(updateDoc(doc(db('sup'), 'b_semanas', SEM_B1), { s: { 'B1-001': 'R______' } }));
});
test('Queda zero: quem aponta na área grava e apaga; outra área e quem só lê não', async () => {
  const v = { i: [{ e: 'pa', p: 'coque', q: 3 }], t: 0.024 };
  await assertSucceeds(updateDoc(doc(db('liderRec'), 'semanas', SEM), { 'qz.REC-001|2': v }));
  await assertSucceeds(updateDoc(doc(db('liderRec'), 'semanas', SEM), { 'qz.REC-001|2': deleteField() }));
  await assertFails(updateDoc(doc(db('liderRec'), 'semanas', SEM_PREP), { 'qz.PRE-001|2': v }));
  await assertFails(updateDoc(doc(db('leitorG'), 'semanas', SEM), { 'qz.REC-001|2': v }));
  await assertSucceeds(updateDoc(doc(db('sup'), 'b_semanas', SEM_B1), { 'qz.B1-001|2': v }));
});
test('Atividades: fora da programação pelo coordenador, pelo supervisor e pelo líder da área', async () => {
  const fp = (pid, k) => ({ [`fp.${pid}|${k}`]: { por: 'x', nome: 'X', em: '2026-10-21' } });
  // líder inclui na área dele (desde 01/12/2026), não na dos outros
  await assertSucceeds(updateDoc(doc(db('liderRec'), 'semanas', SEM), { 's.REC-001': 'P______', ...fp('REC-001', 0) }));
  await assertFails(updateDoc(doc(db('liderRec'), 'semanas', SEM_PREP), { 's.PRE-001': 'P______', ...fp('PRE-001', 0) }));
  await assertSucceeds(updateDoc(doc(db('coord'), 'semanas', SEM_PREP), { 's.PRE-001': 'P______', ...fp('PRE-001', 0) }));
  await assertSucceeds(updateDoc(doc(db('sup'), 'semanas', SEM), { 's.REC-002': 'P______', ...fp('REC-002', 0) }));
  await assertFails(updateDoc(doc(db('sup'), 'semanas', SEM_PREP), { 's.PRE-002': 'P______', ...fp('PRE-002', 0) }));
  await assertSucceeds(updateDoc(doc(db('sup'), 'b_semanas', SEM_B1), { 's.B1-002': 'P______', ...fp('B1-002', 0) }));
  await assertFails(updateDoc(doc(db('leitorG'), 'semanas', SEM), { 's.REC-003': 'P______', ...fp('REC-003', 0) }));
});
// ---------------- Fotos das atividades (evidencias + evidenciasArquivo, no mesmo lote do apontamento) ----------------
const SHA = 'ab'.repeat(32);
const fotoMeta = (extra = {}) => ({
  refs: [`${SEM}|REC-001|2`, `${SEM}|REC-002|2`], semana: SEM, area: 'RECEBIMENTO', conj: 'patio', pid: 'REC-001', k: 2, dia: '2026-10-07', mes: '2026-10',
  rota: 'ROTA 1', sit: 'R', local: 'Pátio', ativ: '2 atividades: a; b', nome: 'foto.jpg', tipo: 'image/jpeg', tamanho: 120000, bytes: 120000, w: 1280, h: 960,
  sha: SHA, thumb: 'data:image/jpeg;base64,' + 'A'.repeat(2000), por: 'liderRec', porNome: 'Líder', at: serverTimestamp(),
  exportadoEm: null, exportLote: null, lixeiraEm: null, removidaEm: null, ...extra
});
const fotoArq = (extra = {}) => ({ area: 'RECEBIMENTO', semana: SEM, dia: '2026-10-07', sha: SHA, por: 'liderRec', dados: 'data:image/jpeg;base64,' + 'A'.repeat(5000), ...extra });
// Grava como o aparelho grava: semana (s e ft) + leve + arquivo num lote só.
function gravarFoto(uid, id, { meta = fotoMeta(), arq = fotoArq(), pre = '', sem = SEM, pid = 'REC-001' } = {}) {
  const d = db(uid); const b = writeBatch(d);
  b.update(doc(d, pre + 'semanas', sem), { [`s.${pid}`]: '__R____', [`ft.${pid}|2`]: increment(1), atualizadoPor: uid });
  if (meta) b.set(doc(d, pre + 'evidencias', id), meta);
  if (arq) b.set(doc(d, pre + 'evidenciasArquivo', id), arq);
  return b.commit();
}
test('Executante: manda foto de hoje na área dele sem apontar; não lê pessoas, presença nem a foto dos outros', async () => {
  const hoje = new Date().toISOString().slice(0, 10); const m = { dia: hoje, mes: hoje.slice(0, 7), por: 'exec', porNome: 'Executante', sit: '' };
  const foto = (id, extra = {}, sem = SEM, area = 'RECEBIMENTO', pid = 'REC-001') => { const d = db('exec'); const b = writeBatch(d);
    b.update(doc(d, 'semanas', sem), { [`ft.${pid}|2`]: increment(1), atualizadoPor: 'exec' });
    b.set(doc(d, 'evidencias', id), fotoMeta({ ...m, area, semana: sem, refs: [`${sem}|${pid}|2`], pid, ...extra }));
    b.set(doc(d, 'evidenciasArquivo', id), fotoArq({ area, semana: sem, dia: extra.dia || hoje, por: 'exec' })); return b.commit(); };
  await assertSucceeds(foto('x1'), 'foto de hoje na área dele');
  await assertFails(foto('x2', { dia: '2026-10-07', mes: '2026-10' }), 'foto de dia antigo não');
  await assertFails(foto('x3', {}, SEM_PREP, 'PREPARAÇÃO', 'PRE-001'), 'outra área não');
  await assertFails(updateDoc(doc(db('exec'), 'semanas', SEM), { 's.REC-001': 'R______' }), 'não marca feito/não feito');
  await assertFails(updateDoc(doc(db('exec'), 'semanas', SEM), { 'm.REC-001|0': 'Chuva' }), 'não justifica');
  await assertFails(setDoc(doc(db('exec'), 'aprov', SEM), { area: 'RECEBIMENTO', mes: '2026-10', v: { 'REC-001|2': { s: 'A', c: 'R' } } }, { merge: true }), 'não aprova');
  await assertSucceeds(getDoc(doc(db('exec'), 'semanas', SEM)), 'lê a semana da área dele');
  await assertFails(getDoc(doc(db('exec'), 'semanas', SEM_PREP)), 'não lê a semana de outra área');
  await assertSucceeds(getDoc(doc(db('exec'), 'plano', 'RECEBIMENTO')), 'lê o plano da área dele');
  await assertFails(getDoc(doc(db('exec'), 'plano', 'PREPARAÇÃO')));
  await assertFails(getDocs(collection(db('exec'), 'colaboradores')), 'não lê as pessoas');
  await assertFails(getDoc(doc(db('exec'), 'situacao', '2026-10')), 'não lê a presença');
  await assertFails(getDoc(doc(db('exec'), 'aprov', SEM)), 'não lê a aprovação');
  await assertSucceeds(getDocs(query(collection(db('exec'), 'evidencias'), where('area', '==', 'RECEBIMENTO'), where('por', '==', 'exec'), where('dia', '==', hoje))), 'vê as fotos que mandou');
  await assertFails(getDocs(query(collection(db('exec'), 'evidencias'), where('area', '==', 'RECEBIMENTO'))), 'não lista as fotos dos outros');
  await assertSucceeds(gravarFoto('liderRec', 'xl'));
  await assertFails(getDoc(doc(db('exec'), 'evidencias', 'xl')), 'não vê a foto do líder');
  await assertSucceeds(getDoc(doc(db('liderRec'), 'evidencias', 'x1')), 'o líder vê a foto do executante');
  // apaga a dele (com a contagem da semana); a do líder, não
  const apagar = (uid, id) => { const d = db(uid); const b = writeBatch(d); b.delete(doc(d, 'evidencias', id)); b.delete(doc(d, 'evidenciasArquivo', id)); b.update(doc(d, 'semanas', SEM), { 'ft.REC-001|2': increment(-1), atualizadoPor: uid }); return b.commit(); };
  await assertFails(apagar('exec', 'xl'), 'não apaga a foto do líder');
  await assertSucceeds(foto('x4'));
  await assertSucceeds(apagar('exec', 'x1'), 'apaga a foto que mandou');
  await assertSucceeds(apagar('liderRec', 'x4'), 'o líder apaga a foto do executante');
});
test('Fotos: o líder grava o apontamento com a foto na área dele (um lote só) e todos que leem as semanas veem', async () => {
  await assertSucceeds(gravarFoto('liderRec', 'f1'));
  await assertSucceeds(getDoc(doc(db('liderRec'), 'evidencias', 'f1')));
  await assertSucceeds(getDoc(doc(db('freqLeitor'), 'evidenciasArquivo', 'f1')));
  await assertSucceeds(getDocs(query(collection(db('liderPrep'), 'evidencias'), where('refs', 'array-contains', `${SEM}|REC-001|2`))));
  await assertFails(getDoc(doc(db('segReg'), 'evidencias', 'f1')));
  // juntar foto depois (só a contagem ft e as fotos, sem mudar a situação)
  const d = db('liderRec'); const b = writeBatch(d);
  b.update(doc(d, 'semanas', SEM), { 'ft.REC-001|2': increment(1) });
  b.set(doc(d, 'evidencias', 'f1b'), fotoMeta({ refs: [`${SEM}|REC-001|2`] })); b.set(doc(d, 'evidenciasArquivo', 'f1b'), fotoArq());
  await assertSucceeds(b.commit());
});
test('Queda zero com fotos: o líder grava o lançamento e as fotos num lote só (sem ft) e apaga foto e lançamento', async () => {
  const key = 'Z|2|0000abcde00'; const pid = 'QZ-0000abcde00';
  const v = { i: [{ e: 'pa', p: 'coque', q: 3 }], t: 0.024, f: 1 };
  const d = db('liderRec'); const b = writeBatch(d);
  b.update(doc(d, 'semanas', SEM), { [`qz.${key}`]: v, atualizadoPor: 'liderRec' });
  b.set(doc(d, 'evidencias', 'qzf1'), fotoMeta({ refs: [`${SEM}|${pid}|2`], pid, sit: '', ativ: 'Queda zero: 0,024 t' }));
  b.set(doc(d, 'evidenciasArquivo', 'qzf1'), fotoArq());
  await assertSucceeds(b.commit());
  await assertSucceeds(getDocs(query(collection(db('sup'), 'evidencias'), where('refs', 'array-contains', `${SEM}|${pid}|2`))));
  // quem não aponta na área (líder de outra área) não apaga foto; o líder apaga a foto e o lançamento juntos
  const apagar = uid => { const x = db(uid); const c = writeBatch(x); c.delete(doc(x, 'evidencias', 'qzf1')); c.delete(doc(x, 'evidenciasArquivo', 'qzf1')); c.update(doc(x, 'semanas', SEM), { [`qz.${key}`]: deleteField(), atualizadoPor: uid }); return c.commit(); };
  await assertFails(apagar('liderPrep'));
  await assertFails(apagar('freqLeitor'));
  await assertSucceeds(apagar('liderRec'));
});
test('Melhorias: o líder grava a melhoria e as fotos do antes e do depois num lote só e apaga; outra área e quem só lê não', async () => {
  const key = 'M|2|0000abcde00'; const pid = 'ML-0000abcde00';
  const v = { t: 'Pintura do guarda-corpo', l: 'Escada da torre 3', n: 'Líder', f: 2 };
  const d = db('liderRec'); const b = writeBatch(d);
  b.update(doc(d, 'semanas', SEM), { [`ml.${key}`]: v, atualizadoPor: 'liderRec' });
  b.set(doc(d, 'evidencias', 'mlf1'), fotoMeta({ refs: [`${SEM}|${pid}|2`], pid, sit: '', ativ: 'Melhoria: Pintura do guarda-corpo', fase: 'antes' }));
  b.set(doc(d, 'evidenciasArquivo', 'mlf1'), fotoArq());
  b.set(doc(d, 'evidencias', 'mlf2'), fotoMeta({ refs: [`${SEM}|${pid}|2`], pid, sit: '', ativ: 'Melhoria: Pintura do guarda-corpo', fase: 'depois' }));
  b.set(doc(d, 'evidenciasArquivo', 'mlf2'), fotoArq());
  await assertSucceeds(b.commit());
  await assertFails(updateDoc(doc(db('liderRec'), 'semanas', SEM_PREP), { [`ml.${key}`]: v }));
  await assertFails(updateDoc(doc(db('leitorG'), 'semanas', SEM), { [`ml.${key}`]: v }));
  await assertSucceeds(updateDoc(doc(db('sup'), 'b_semanas', SEM_B1), { [`ml.${key}`]: v }));
  const apagar = uid => { const x = db(uid); const c = writeBatch(x); for (const id of ['mlf1', 'mlf2']) { c.delete(doc(x, 'evidencias', id)); c.delete(doc(x, 'evidenciasArquivo', id)); } c.update(doc(x, 'semanas', SEM), { [`ml.${key}`]: deleteField(), atualizadoPor: uid }); return c.commit(); };
  await assertFails(apagar('liderPrep'));
  await assertSucceeds(apagar('liderRec'));
});
test('Fotos: a foto pode levar a marca Antes ou Depois (fase) e nenhuma outra', async () => {
  await assertSucceeds(gravarFoto('liderRec', 'fz1', { meta: fotoMeta({ fase: 'antes' }), arq: fotoArq() }));
  await assertSucceeds(gravarFoto('liderRec', 'fz2', { meta: fotoMeta({ fase: 'depois' }), arq: fotoArq() }));
  await assertFails(gravarFoto('liderRec', 'fz3', { meta: fotoMeta({ fase: 'durante' }), arq: fotoArq() }));
});
test('Fotos: ninguém grava foto em outra área, em nome de outro, nem com a área diferente da semana', async () => {
  await assertFails(gravarFoto('liderPrep', 'f2', { meta: fotoMeta({ por: 'liderPrep' }), arq: fotoArq({ por: 'liderPrep' }) }));
  await assertFails(gravarFoto('liderRec', 'f3', { meta: fotoMeta({ por: 'outro' }), arq: fotoArq({ por: 'outro' }) }));
  await assertFails(gravarFoto('liderRec', 'f4', { meta: fotoMeta({ area: 'PREPARAÇÃO', semana: SEM_PREP }), arq: fotoArq({ area: 'PREPARAÇÃO', semana: SEM_PREP }), sem: SEM_PREP, pid: 'PRE-001' }));
  // área RECEBIMENTO declarada, mas a semana é da Preparação
  await assertFails(setDoc(doc(db('liderRec'), 'evidencias', 'f5'), fotoMeta({ semana: SEM_PREP })));
  await assertFails(gravarFoto('liderRec', 'f6', { pre: 'b_', sem: SEM_B1, pid: 'B1-001' }));
});
test('Fotos: quem só lê (leitor) e quem não aponta não gravam foto', async () => {
  for (const u of ['freqLeitor', 'leitorG', 'segReg', 'admLeitor']) await assertFails(gravarFoto(u, 'fl-' + u, { meta: fotoMeta({ por: u }), arq: fotoArq({ por: u }) }), u);
  for (const u of ['freqLeitor', 'leitorG']) await assertFails(setDoc(doc(db(u), 'evidencias', 'fl2-' + u), fotoMeta({ por: u })), u);
});
test('Fotos: campos obrigatórios, tamanhos e campos de exportação vazios na criação', async () => {
  const sem = ({ sha, ...m }) => m;
  await assertFails(gravarFoto('liderRec', 'g1', { meta: sem(fotoMeta()) }));
  await assertFails(gravarFoto('liderRec', 'g2', { meta: fotoMeta({ thumb: 'x'.repeat(40001) }) }));
  await assertSucceeds(gravarFoto('liderRec', 'g3', { meta: fotoMeta({ thumb: 'x'.repeat(39000) }) }));
  await assertFails(gravarFoto('liderRec', 'g4', { arq: fotoArq({ dados: 'x'.repeat(900001) }) }));
  await assertFails(gravarFoto('liderRec', 'g5', { meta: fotoMeta({ exportadoEm: '2026-10-08' }) }));
  await assertFails(gravarFoto('liderRec', 'g6', { meta: fotoMeta({ lixeiraEm: '2026-10-08' }) }));
  await assertFails(gravarFoto('liderRec', 'g7', { meta: fotoMeta({ refs: [] }) }));
  await assertFails(gravarFoto('liderRec', 'g8', { meta: fotoMeta({ mes: '2026-11' }) }));
  await assertFails(gravarFoto('liderRec', 'g9', { meta: fotoMeta({ outroCampo: 1 }) }));
  await assertFails(gravarFoto('liderRec', 'g10', { meta: fotoMeta({ sha: 'nao-e-hash' }) }));
  // arquivo sem o documento leve (foto solta) e leve sem o arquivo
  await assertFails(gravarFoto('liderRec', 'g11', { meta: null }));
  await assertSucceeds(gravarFoto('liderRec', 'g12', { arq: null })); // leve sozinho passa; o aparelho sempre grava os dois juntos
});
test('Fotos: o autor só ajusta refs (24 h); exportação, lixeira e remoção só o administrador; apagar só o administrador', async () => {
  await assertSucceeds(gravarFoto('liderRec', 'h1'));
  await assertSucceeds(updateDoc(doc(db('liderRec'), 'evidencias', 'h1'), { refs: [`${SEM}|REC-001|2`], atualizadoEm: serverTimestamp(), atualizadoPor: 'liderRec' }));
  await assertFails(updateDoc(doc(db('liderRec'), 'evidencias', 'h1'), { refs: [] }));
  for (const campo of ['exportadoEm', 'exportLote', 'lixeiraEm', 'removidaEm']) {
    for (const u of ['liderRec', 'sup', 'coord', 'gestorP', 'admModulo']) await assertFails(updateDoc(doc(db(u), 'evidencias', 'h1'), { [campo]: 'x' }), `${u} ${campo}`);
    await assertSucceeds(updateDoc(doc(db('admin'), 'evidencias', 'h1'), { [campo]: campo === 'exportLote' ? 'lote-1' : serverTimestamp() }));
  }
  await assertFails(updateDoc(doc(db('liderRec'), 'evidencias', 'h1'), { thumb: 'y' }));
  await assertFails(updateDoc(doc(db('admin'), 'evidencias', 'h1'), { thumb: 'y' }));
  await assertFails(updateDoc(doc(db('liderRec'), 'evidenciasArquivo', 'h1'), { dados: 'y' }));
  // depois de 24 h o autor não ajusta mais
  await env.withSecurityRulesDisabled(async ctx => { await setDoc(doc(ctx.firestore(), 'evidencias', 'h2'), { ...fotoMeta(), at: Timestamp.fromMillis(Date.now() - 3 * 864e5) }); });
  await assertFails(updateDoc(doc(db('liderRec'), 'evidencias', 'h2'), { refs: [`${SEM}|REC-001|2`] }));
  // h1 já foi exportada (laço acima): quem aponta não apaga mais; os outros perfis nunca apagam
  for (const u of ['liderRec', 'sup', 'gestorP', 'admModulo']) { await assertFails(deleteDoc(doc(db(u), 'evidencias', 'h1')), u); await assertFails(deleteDoc(doc(db(u), 'evidenciasArquivo', 'h1')), u); }
  await assertSucceeds(deleteDoc(doc(db('admin'), 'evidenciasArquivo', 'h1')));
  await assertSucceeds(deleteDoc(doc(db('admin'), 'evidencias', 'h1')));
});
test('Fotos: quem aponta na área apaga a foto ainda não exportada (leve + completa + ft num lote só); outros perfis não', async () => {
  await assertSucceeds(gravarFoto('liderRec', 'ap1'));
  const apagar = (uid, id, { arq = true, leve = true } = {}) => { const d = db(uid); const b = writeBatch(d); if (leve) b.delete(doc(d, 'evidencias', id)); if (arq) b.delete(doc(d, 'evidenciasArquivo', id)); b.update(doc(d, 'semanas', SEM), { 'ft.REC-001|2': increment(-1), 'ft.REC-002|2': increment(-1), atualizadoPor: uid }); return b.commit(); };
  // líder de outra área, administrador de módulo e leitor não apagam
  for (const u of ['liderPrep', 'admModulo', 'freqLeitor']) await assertFails(apagar(u, 'ap1'), u);
  // a foto completa sozinha (sem o leve) ninguém além do administrador apaga
  await assertFails(apagar('liderRec', 'ap1', { leve: false }));
  await assertFails(apagar('sup', 'ap1', { leve: false }));
  await assertSucceeds(apagar('liderRec', 'ap1'));
  // supervisor, coordenador e gestor da Operação também apagam a foto não exportada da área
  for (const u of ['sup', 'coord', 'gestorP']) { await assertSucceeds(gravarFoto('liderRec', `ap-${u}`)); await assertSucceeds(apagar(u, `ap-${u}`), u); }
  // o administrador apaga qualquer uma, também a já exportada
  await assertSucceeds(gravarFoto('liderRec', 'ap2'));
  await env.withSecurityRulesDisabled(async ctx => { await updateDoc(doc(ctx.firestore(), 'evidencias', 'ap2'), { exportadoEm: Timestamp.now(), exportLote: 'L' }); });
  for (const u of ['liderRec', 'sup', 'coord', 'gestorP']) await assertFails(apagar(u, 'ap2'), u);
  await assertSucceeds(apagar('admin', 'ap2'));
});
test('Fotos na Bateria (b_): o supervisor grava na área dele; o líder do Pátio não', async () => {
  const meta = fotoMeta({ refs: [`${SEM_B1}|B1-001|2`], semana: SEM_B1, area: 'BATERIA 1', conj: 'bateria', pid: 'B1-001', por: 'sup' });
  const arq = fotoArq({ area: 'BATERIA 1', semana: SEM_B1, por: 'sup' });
  await assertSucceeds(gravarFoto('sup', 'b1', { pre: 'b_', sem: SEM_B1, pid: 'B1-001', meta, arq }));
  await assertFails(gravarFoto('liderRec', 'b2', { pre: 'b_', sem: SEM_B1, pid: 'B1-001', meta: { ...meta, por: 'liderRec' }, arq: { ...arq, por: 'liderRec' } }));
  await assertFails(updateDoc(doc(db('sup'), 'b_evidencias', 'b1'), { exportadoEm: serverTimestamp() }));
  await assertSucceeds(updateDoc(doc(db('admin'), 'b_evidencias', 'b1'), { exportadoEm: serverTimestamp(), exportLote: 'lote-1' }));
});
// ---- Parte 2: Relatórios e arquivo de fotos (exportar, lixeira, apagar de vez; só o administrador) ----
const marcarExp = (uid, id, extra = {}, pre = '') => updateDoc(doc(db(uid), pre + 'evidencias', id), { exportadoEm: serverTimestamp(), exportLote: 'EXP-20261110-1015-ab12', exportConf: 'ok', atualizadoEm: serverTimestamp(), atualizadoPor: uid, ...extra });
// Apagar de vez como a tela faz: apaga a foto completa e marca removidaEm no documento leve, no mesmo lote.
function apagarDeVez(uid, ids, pre = '') {
  const d = db(uid); const b = writeBatch(d);
  for (const id of ids) { b.delete(doc(d, pre + 'evidenciasArquivo', id)); b.update(doc(d, pre + 'evidencias', id), { removidaEm: serverTimestamp(), atualizadoEm: serverTimestamp(), atualizadoPor: uid }); }
  return b.commit();
}
test('Fotos (Parte 2): só o administrador marca a exportação, com lote e conferência do SHA-256 válidos', async () => {
  await assertSucceeds(gravarFoto('liderRec', 'p1'));
  for (const u of ['liderRec', 'sup', 'coord', 'gestorP', 'admModulo']) await assertFails(marcarExp(u, 'p1'), u);
  await assertFails(marcarExp('admin', 'p1', { exportLote: 'x'.repeat(61) }));
  await assertFails(marcarExp('admin', 'p1', { exportConf: 'talvez' }));
  await assertFails(marcarExp('admin', 'p1', { exportadoEm: '2026-11-10' }));
  await assertFails(marcarExp('admin', 'p1', { thumb: 'outra' }));
  await assertSucceeds(marcarExp('admin', 'p1', { exportConf: 'divergente' }));
  await assertSucceeds(marcarExp('admin', 'p1'));
  // ninguém cria foto já marcada como exportada (nem com a conferência preenchida)
  await assertFails(gravarFoto('liderRec', 'p1x', { meta: fotoMeta({ exportConf: 'ok' }) }));
});
test('Fotos (Parte 2): lixeira só da foto já exportada; restaurar volta; só o administrador', async () => {
  await assertSucceeds(gravarFoto('liderRec', 'p2'));
  const lix = (uid, v) => updateDoc(doc(db(uid), 'evidencias', 'p2'), { lixeiraEm: v, atualizadoEm: serverTimestamp(), atualizadoPor: uid });
  await assertFails(lix('admin', serverTimestamp()), 'antes de exportar');
  await assertSucceeds(marcarExp('admin', 'p2'));
  for (const u of ['liderRec', 'gestorP', 'admModulo']) await assertFails(lix(u, serverTimestamp()), u);
  await assertFails(lix('admin', 'ontem'), 'lixeiraEm precisa ser hora');
  await assertSucceeds(lix('admin', serverTimestamp()));
  await assertSucceeds(lix('admin', null)); // restaurar
  await assertSucceeds(lix('admin', serverTimestamp()));
  // tirar a marca de exportada com a foto na lixeira não pode
  await assertFails(updateDoc(doc(db('admin'), 'evidencias', 'p2'), { exportadoEm: null }));
});
test('Fotos (Parte 2): apagar de vez só da lixeira, no mesmo lote que marca removidaEm; o documento leve fica e não volta', async () => {
  for (const id of ['p3', 'p4', 'p5']) await assertSucceeds(gravarFoto('liderRec', id));
  // a foto completa não sai sozinha, nem de foto que não foi exportada ou não está na lixeira
  await assertFails(deleteDoc(doc(db('admin'), 'evidenciasArquivo', 'p3')), 'sozinha');
  await assertFails(apagarDeVez('admin', ['p3']), 'não exportada');
  await assertSucceeds(marcarExp('admin', 'p3'));
  await assertFails(apagarDeVez('admin', ['p3']), 'exportada mas fora da lixeira');
  await assertFails(deleteDoc(doc(db('admin'), 'evidenciasArquivo', 'p3')), 'exportada, sozinha');
  for (const id of ['p3', 'p4']) { if (id !== 'p3') await assertSucceeds(marcarExp('admin', id)); await assertSucceeds(updateDoc(doc(db('admin'), 'evidencias', id), { lixeiraEm: serverTimestamp() })); }
  for (const u of ['liderRec', 'gestorP', 'coord', 'admModulo']) await assertFails(apagarDeVez(u, ['p3']), u);
  await assertSucceeds(apagarDeVez('admin', ['p3', 'p4']));
  const leve = await getDoc(doc(db('liderRec'), 'evidencias', 'p3'));
  assert.ok(leve.exists() && leve.data().thumb && leve.data().removidaEm, 'o documento leve fica com a miniatura e removidaEm');
  assert.equal((await getDoc(doc(db('liderRec'), 'evidenciasArquivo', 'p3'))).exists(), false, 'a foto completa saiu');
  // depois de removida, não volta: nem restaurar, nem tirar removidaEm, nem mudar a exportação
  await assertFails(updateDoc(doc(db('admin'), 'evidencias', 'p3'), { lixeiraEm: null }));
  await assertFails(updateDoc(doc(db('admin'), 'evidencias', 'p3'), { removidaEm: null }));
  await assertFails(updateDoc(doc(db('admin'), 'evidencias', 'p3'), { exportadoEm: null, exportLote: null }));
  // removidaEm sem a foto estar na lixeira não pode (p5 só exportada)
  await assertSucceeds(marcarExp('admin', 'p5'));
  await assertFails(updateDoc(doc(db('admin'), 'evidencias', 'p5'), { removidaEm: serverTimestamp() }));
  // o apontamento (semana) não muda: a contagem ft continua
  const sem = await getDoc(doc(db('liderRec'), 'semanas', SEM));
  assert.ok(sem.data().ft['REC-001|2'] >= 1, 'ft da célula continua');
  // apagar o documento leve junto com a foto completa (limpeza total): só o administrador
  await assertFails(deleteDoc(doc(db('gestorP'), 'evidencias', 'p5')));
  const d = db('admin'); const b = writeBatch(d); b.delete(doc(d, 'evidencias', 'p5')); b.delete(doc(d, 'evidenciasArquivo', 'p5'));
  await assertSucceeds(b.commit());
});
test('Fotos (Parte 2) na Bateria (b_) e fotos antigas (só ref): o administrador exporta e arquiva', async () => {
  const meta = fotoMeta({ refs: [`${SEM_B1}|B1-001|2`], semana: SEM_B1, area: 'BATERIA 1', conj: 'bateria', pid: 'B1-001', por: 'sup' });
  const arq = fotoArq({ area: 'BATERIA 1', semana: SEM_B1, por: 'sup' });
  await assertSucceeds(gravarFoto('sup', 'pb1', { pre: 'b_', sem: SEM_B1, pid: 'B1-001', meta, arq }));
  await assertFails(apagarDeVez('admin', ['pb1'], 'b_'));
  await assertSucceeds(marcarExp('admin', 'pb1', {}, 'b_'));
  await assertFails(updateDoc(doc(db('sup'), 'b_evidencias', 'pb1'), { lixeiraEm: serverTimestamp() }));
  await assertSucceeds(updateDoc(doc(db('admin'), 'b_evidencias', 'pb1'), { lixeiraEm: serverTimestamp() }));
  await assertFails(apagarDeVez('sup', ['pb1'], 'b_'));
  await assertSucceeds(apagarDeVez('admin', ['pb1'], 'b_'));
  // foto do código antigo: só o campo ref (sem refs)
  await env.withSecurityRulesDisabled(async ctx => {
    const f = ctx.firestore(); const { refs, ...velha } = fotoMeta();
    await setDoc(doc(f, 'evidencias', 'pv1'), { ...velha, ref: `${SEM}#REC-001|2` });
    await setDoc(doc(f, 'evidenciasArquivo', 'pv1'), fotoArq());
  });
  await assertSucceeds(marcarExp('admin', 'pv1'));
  await assertSucceeds(updateDoc(doc(db('admin'), 'evidencias', 'pv1'), { lixeiraEm: serverTimestamp() }));
  await assertSucceeds(apagarDeVez('admin', ['pv1']));
});
test('Queda zero: locais e motivos novos, quem aponta cadastra e todos leem', async () => {
  const add = (u, x) => setDoc(doc(db(u), 'config', 'quedazero'), { locais: arrayUnion('C9999'), atualizadoEm: serverTimestamp(), por: 'x', ...x }, { merge: true });
  await assertSucceeds(add('liderRec'));
  await assertSucceeds(add('sup', { motivos: arrayUnion('Vazamento') }));
  await assertSucceeds(getDoc(doc(db('leitorG'), 'config', 'quedazero')));
  await assertFails(add('leitorG'));
  await assertFails(add(null));
  await assertFails(add('liderRec', { outro: 1 }));
});
test('Áreas novas (config/areas): todos que entram leem; só o administrador cria, dentro dos campos', async () => {
  const add = (u, x = {}) => setDoc(doc(db(u), 'config', 'areas'), { sinter: arrayUnion('SINTER 1'), nomes: { 'SINTER 1': 'Sinter 1' }, atualizadoEm: serverTimestamp(), atualizadoPor: 'x', ...x }, { merge: true });
  await assertSucceeds(add('admin'));
  await assertSucceeds(getDoc(doc(db('liderRec'), 'config', 'areas')));
  await assertFails(getDoc(doc(db(null), 'config', 'areas')));
  for (const u of ['gestorP', 'coord', 'sup', 'liderRec', 'admModulo']) await assertFails(add(u), u);
  await assertFails(add('admin', { outro: 1 }));
  await assertFails(add('admin', { sinter: 'SINTER 2' }));
  await assertFails(deleteDoc(doc(db('admin'), 'config', 'areas')));
});
test('Fotos: config/fotos todos leem; só o administrador grava, dentro dos limites', async () => {
  const cfg = (x = {}) => ({ obrig: true, min: 1, max: 3, situacoes: ['R', 'E'], desde: '2026-11-09', atualizadoEm: serverTimestamp(), por: 'Admin', ...x });
  await assertSucceeds(setDoc(doc(db('admin'), 'config', 'fotos'), cfg()));
  await assertSucceeds(getDoc(doc(db('liderRec'), 'config', 'fotos')));
  for (const u of ['gestorP', 'coord', 'sup', 'liderRec', 'admModulo']) await assertFails(setDoc(doc(db(u), 'config', 'fotos'), cfg()), u);
  await assertFails(setDoc(doc(db('admin'), 'config', 'fotos'), cfg({ max: 11 })));
  await assertFails(setDoc(doc(db('admin'), 'config', 'fotos'), cfg({ min: 0 })));
  await assertFails(setDoc(doc(db('admin'), 'config', 'fotos'), cfg({ min: 4, max: 3 })));
  await assertFails(setDoc(doc(db('admin'), 'config', 'fotos'), cfg({ situacoes: ['X'] })));
  await assertSucceeds(setDoc(doc(db('admin'), 'config', 'fotos'), cfg({ obrig: false, min: 0, situacoes: [] })));
  // Máximo por tela (Queda zero e OMs): de 1 a 10, números inteiros.
  await assertSucceeds(setDoc(doc(db('admin'), 'config', 'fotos'), cfg({ max: 10, maxQZ: 2, maxOM: 2 })));
  for (const x of [{ maxQZ: 0 }, { maxQZ: 11 }, { maxOM: 0 }, { maxOM: 11 }, { maxQZ: '2' }, { maxOM: 1.5 }]) await assertFails(setDoc(doc(db('admin'), 'config', 'fotos'), cfg(x)), JSON.stringify(x));
});

// ---------------- histórico, integração e avisos ----------------
test('histórico: cada um registra só em nome próprio (nome do cadastro, hora do servidor, com o módulo), ninguém altera e só o administrador apaga', async () => {
  const h = (uid, x = {}) => ({ at: serverTimestamp(), uid, nome: uid, t: 'y', mod: 'operacao', ...x });
  await assertSucceeds(setDoc(doc(db('liderRec'), 'historico', 'h2'), h('liderRec')));
  await assertFails(setDoc(doc(db('liderRec'), 'historico', 'h3'), h('liderRec', { uid: 'admin' })), 'em nome de outra pessoa');
  await assertFails(setDoc(doc(db('liderRec'), 'historico', 'h3'), h('liderRec', { nome: 'Outro Nome' })), 'com outro nome');
  await assertFails(setDoc(doc(db('liderRec'), 'historico', 'h3'), h('liderRec', { at: Timestamp.fromMillis(Date.now() - 864e5) })), 'com a hora do aparelho');
  await assertFails(setDoc(doc(db('liderRec'), 'historico', 'h3'), { at: serverTimestamp(), uid: 'liderRec', nome: 'liderRec', t: 'y' }), 'sem o módulo');
  await assertFails(setDoc(doc(db('liderRec'), 'historico', 'h3'), h('liderRec', { mod: 'outro' })), 'módulo que não existe');
  await assertFails(setDoc(doc(db('liderRec'), 'historico', 'h3'), h('liderRec', { t: 'x'.repeat(1001) })), 'texto longo demais');
  await assertFails(setDoc(doc(db('bloq'), 'historico', 'h3'), h('bloq')), 'bloqueado');
  await assertFails(updateDoc(doc(db('admin'), 'historico', 'h1'), { t: 'z' }));
  for (const u of ['liderRec', 'gestorP', 'gestorG', 'coord', 'sup', 'admModulo', 'segGestor']) await assertFails(deleteDoc(doc(db(u), 'historico', 'h1')), u);
  await assertSucceeds(deleteDoc(doc(db('admin'), 'historico', 'h1')));
});
test('Histórico das fichas (fichahist): grava quem grava as fichas, em nome próprio; ninguém altera; leem as fichas e o RH; só o administrador apaga', async () => {
  const h = (uid, x = {}) => ({ at: serverTimestamp(), uid, nome: (USUARIOS[uid] && USUARIOS[uid].nome) || uid, mat: '3844', pessoa: 'FULANO', ori: 'RH › Colaboradores', mud: [{ c: 'funcao', de: 'AJUDANTE', para: 'EXECUTANTE' }], ...x });
  await assertSucceeds(setDoc(doc(db('admin'), 'fichahist', 'f1'), h('admin')));
  await assertSucceeds(setDoc(doc(db('rhSo'), 'fichahist', 'f2'), h('rhSo', { just: 'promoção' })));
  await assertFails(setDoc(doc(db('rhSo'), 'fichahist', 'f4'), h('rhSo', { just: 'x'.repeat(301) })), 'motivo longo demais');
  await assertFails(setDoc(doc(db('liderRec'), 'fichahist', 'f3'), h('liderRec')), 'líder não grava fichas');
  await assertFails(setDoc(doc(db('rhLeitorNovo'), 'fichahist', 'f3'), h('rhLeitorNovo')), 'RH só leitura');
  await assertFails(setDoc(doc(db('rhSo'), 'fichahist', 'f3'), h('admin')), 'em nome de outra pessoa');
  await assertFails(setDoc(doc(db('rhSo'), 'fichahist', 'f3'), h('rhSo', { nome: 'Outro' })), 'com outro nome');
  await assertFails(setDoc(doc(db('rhSo'), 'fichahist', 'f3'), h('rhSo', { at: Timestamp.fromMillis(Date.now() - 864e5) })), 'com a hora do aparelho');
  await assertFails(setDoc(doc(db('rhSo'), 'fichahist', 'f3'), h('rhSo', { mud: [] })), 'sem mudança');
  await assertFails(setDoc(doc(db('rhSo'), 'fichahist', 'f3'), { ...(h('rhSo')), extra: 1 }), 'campo a mais');
  await assertFails(updateDoc(doc(db('admin'), 'fichahist', 'f1'), { pessoa: 'X' }), 'ninguém altera');
  await assertSucceeds(getDoc(doc(db('rhSo'), 'fichahist', 'f1')));
  await assertSucceeds(getDoc(doc(db('gestorG'), 'fichahist', 'f1')));
  await assertFails(getDoc(doc(db('liderRec'), 'fichahist', 'f1')), 'líder da Operação não lê');
  await assertFails(deleteDoc(doc(db('rhSo'), 'fichahist', 'f1')), 'RH não apaga');
  await assertSucceeds(deleteDoc(doc(db('admin'), 'fichahist', 'f1')));
});
test('LGPD (acessosFicha): cada um registra só o próprio acesso à ficha, ninguém altera; leem o administrador e o RH · Administrativo; só o administrador apaga', async () => {
  const a = (uid, x = {}) => ({ at: serverTimestamp(), uid, nome: uid, mat: '3844', pessoa: 'FULANO', ficha: 'rh', dia: '2026-11-22', ...x });
  const id = (uid, x = {}) => { const v = a(uid, x); return `${v.uid}|${v.mat}|${v.ficha}|${v.dia}`; };
  await assertSucceeds(setDoc(doc(db('liderRec'), 'acessosFicha', id('liderRec')), a('liderRec')));
  await assertSucceeds(setDoc(doc(db('gestorG'), 'acessosFicha', id('gestorG', { ficha: 'gestao' })), a('gestorG', { ficha: 'gestao' })));
  await assertFails(setDoc(doc(db('liderRec'), 'acessosFicha', id('liderRec')), a('liderRec', { pessoa: 'OUTRO' })), 'alterar a linha do dia');
  await assertFails(setDoc(doc(db('liderRec'), 'acessosFicha', id('admin')), a('admin')), 'em nome de outra pessoa');
  await assertFails(setDoc(doc(db('liderRec'), 'acessosFicha', 'outro-id'), a('liderRec', { dia: '2026-11-21' })), 'id que não bate');
  await assertFails(setDoc(doc(db('liderRec'), 'acessosFicha', id('liderRec', { dia: '2026-11-20' })), a('liderRec', { dia: '2026-11-20', nome: 'Outro Nome' })), 'com outro nome');
  await assertFails(setDoc(doc(db('liderRec'), 'acessosFicha', id('liderRec', { ficha: 'x' })), a('liderRec', { ficha: 'x' })), 'ficha que não existe');
  await assertFails(setDoc(doc(db('liderRec'), 'acessosFicha', id('liderRec', { dia: '2026-11-19' })), a('liderRec', { dia: '2026-11-19', at: Timestamp.fromMillis(Date.now() - 864e5) })), 'com a hora do aparelho');
  await assertFails(setDoc(doc(db('liderRec'), 'acessosFicha', id('liderRec', { dia: '2026-11-18' })), { ...a('liderRec', { dia: '2026-11-18' }), extra: 1 }), 'campo a mais');
  await assertFails(setDoc(doc(db('bloq'), 'acessosFicha', id('bloq')), a('bloq')), 'bloqueado');
  for (const u of ['liderRec', 'gestorG', 'coord', 'admModulo']) {
    await assertFails(getDoc(doc(db(u), 'acessosFicha', id('liderRec'))), 'ler: ' + u);
    await assertFails(deleteDoc(doc(db(u), 'acessosFicha', id('liderRec'))), 'apagar: ' + u);
  }
  await assertSucceeds(getDoc(doc(db('admin'), 'acessosFicha', id('liderRec'))));
  await assertSucceeds(deleteDoc(doc(db('admin'), 'acessosFicha', id('liderRec'))));
});
test('Dados pessoais (dpessoais): só administrador e RH · Administrativo leem e gravam; RH · Somente leitura só com o item ligado', async () => {
  await env.withSecurityRulesDisabled(async ctx => { await setDoc0(doc(ctx.firestore(), 'config', 'permissoes'), {}); });
  const dp = (uid, x = {}) => ({ mat: '3844', cpf: '52998224725', end: 'RUA TESTE 1', tel: '27 90000-0000', rotaOn: 'ROTA 01', atualizadoPor: uid, atualizadoEm: serverTimestamp(), ...x });
  await assertSucceeds(setDoc0(doc(db('rhSo'), 'dpessoais', '3844'), dp('rhSo')));
  await assertSucceeds(setDoc0(doc(db('admin'), 'dpessoais', '3844'), dp('admin', { tel: null })));
  await assertFails(setDoc0(doc(db('rhSo'), 'dpessoais', '3844'), dp('rhSo', { cpf: '529.982.247-25' })), 'CPF fora do formato');
  await assertFails(setDoc0(doc(db('rhSo'), 'dpessoais', '3844'), dp('rhSo', { mat: '999' })), 'matrícula diferente do id');
  await assertFails(setDoc0(doc(db('rhSo'), 'dpessoais', '3844'), { ...dp('rhSo'), extra: 1 }), 'campo a mais');
  await assertFails(setDoc0(doc(db('rhSo'), 'dpessoais', '3844'), dp('admin')), 'em nome de outra pessoa');
  await assertFails(setDoc0(doc(db('rhSo'), 'dpessoais', '3844'), dp('rhSo', { end: 'x'.repeat(301) })), 'endereço longo demais');
  for (const u of ['rhLeitorNovo', 'liderRec', 'gestorG', 'coord', 'sup', 'admModulo', 'leitorG', 'bloq']) {
    await assertFails(getDoc(doc(db(u), 'dpessoais', '3844')), 'ler: ' + u);
    await assertFails(setDoc0(doc(db(u), 'dpessoais', '3844'), dp(u)), 'gravar: ' + u);
  }
  await assertSucceeds(getDoc(doc(db('rhSo'), 'dpessoais', '3844')));
  await assertSucceeds(getDoc(doc(db('admin'), 'dpessoais', '3844')));
  // Perfis: ligar para o Somente leitura do RH; desligar do Administrativo
  await env.withSecurityRulesDisabled(async ctx => { await setDoc0(doc(ctx.firestore(), 'config', 'permissoes'), { 'rh|leitor': { i_dpessoais: true }, 'rh|administrativo': { i_dpessoais: false } }); });
  await assertSucceeds(getDoc(doc(db('rhLeitorNovo'), 'dpessoais', '3844')));
  await assertFails(setDoc0(doc(db('rhLeitorNovo'), 'dpessoais', '3844'), dp('rhLeitorNovo')), 'leitor não grava');
  await assertFails(getDoc(doc(db('rhSo'), 'dpessoais', '3844')), 'administrativo desligado em Perfis');
  await assertSucceeds(getDoc(doc(db('admin'), 'dpessoais', '3844')));
  await assertFails(deleteDoc(doc(db('rhSo'), 'dpessoais', '3844')), 'só o administrador apaga');
  await assertSucceeds(deleteDoc(doc(db('admin'), 'dpessoais', '3844')));
  await env.withSecurityRulesDisabled(async ctx => { await setDoc0(doc(ctx.firestore(), 'config', 'permissoes'), {}); });
});
test('LGPD › descarte por prazo: o administrador apaga a observação do atestado (presença e folha) e o ASO antigo; outros não', async () => {
  await env.withSecurityRulesDisabled(async ctx => {
    const f = ctx.firestore();
    await setDoc0(doc(f, 'situacao', '2025-01'), { v: { 'C001|2025-01-10': 'AT' }, jus: { 'C001|2025-01-10': { cod: 'AT', mot: 'Atestado médico', obs: '3 dias' } }, trv: { 'C001|2025-01-10': 'RECEBIMENTO' } });
    await setDoc0(doc(f, 'freqcomp', 'patio|2025-01'), { conj: 'patio', competencia: '2025-01', grupos: [], d: { k1: { '2025-01-05': 'AF' } }, jus: { k1: { '2025-01-05': { cod: 'AF', obs: 'INSS' } } } });
    await setDoc0(doc(f, 'treinos', 'aso-velho'), { nome: 'PESSOA TESTE', mat: '10', tipo: 'ASO', realizado: '2022-01-01', validade: '2023-01-01', obs: 'x' });
  });
  const obsSit = d => updateDoc0(doc(d, 'situacao', '2025-01'), new FieldPath('jus', 'C001|2025-01-10', 'obs'), deleteField(), 'atualizadoEm', serverTimestamp(), 'atualizadoPor', UID.get(d));
  const obsFolha = d => updateDoc0(doc(d, 'freqcomp', 'patio|2025-01'), new FieldPath('jus', 'k1', '2025-01-05', 'obs'), deleteField(), 'atualizadoEm', serverTimestamp(), 'atualizadoPor', UID.get(d));
  const aso = d => setDoc0(doc(d, 'treinos', 'aso-velho'), { apagado: true, atualizadoEm: serverTimestamp(), atualizadoPor: UID.get(d), realizado: null, validade: null, obs: null }, { merge: true });
  for (const u of ['liderRec', 'coord']) { await assertFails(obsFolha(db(u)), 'folha: ' + u); await assertFails(aso(db(u)), 'ASO: ' + u); }
  await assertFails(obsSit(db('liderRec')), 'presença travada: líder');
  await assertSucceeds(obsSit(db('admin')));
  await assertSucceeds(obsFolha(db('admin')));
  await assertSucceeds(aso(db('admin')));
  await env.withSecurityRulesDisabled(async ctx => {
    const f = ctx.firestore();
    const s = (await getDoc(doc(f, 'situacao', '2025-01'))).data();
    assert.equal(s.v['C001|2025-01-10'], 'AT', 'o código fica'); assert.equal(s.jus['C001|2025-01-10'].obs, undefined); assert.equal(s.jus['C001|2025-01-10'].mot, 'Atestado médico');
    const t = (await getDoc(doc(f, 'treinos', 'aso-velho'))).data();
    assert.equal(t.apagado, true); assert.equal(t.realizado, null);
  });
});
test('histórico: só o administrador (tudo, também os antigos sem módulo) e o gestor de cada módulo (só o do módulo dele) leem', async () => {
  await env.withSecurityRulesDisabled(async ctx => {
    const d = ctx.firestore(); const at = Timestamp.now();
    for (const m of ['operacao', 'gestao', 'seguranca', 'rh', 'administracao']) await setDoc0(doc(d, 'historico', 'hm_' + m), { at, uid: 'admin', nome: 'admin', t: 'x', mod: m });
    await setDoc0(doc(d, 'historico', 'hm_antigo'), { at, uid: 'admin', nome: 'admin', t: 'ocorrência para Fulano' });
  });
  const le = (uid, id) => getDoc(doc(db(uid), 'historico', id));
  const lista = (uid, m) => getDocs(m ? query(collection(db(uid), 'historico'), where('mod', '==', m), orderBy('at', 'desc'), limit(40)) : query(collection(db(uid), 'historico'), orderBy('at', 'desc'), limit(40)));
  for (const id of ['hm_operacao', 'hm_gestao', 'hm_seguranca', 'hm_rh', 'hm_administracao', 'hm_antigo']) await assertSucceeds(le('admin', id), id);
  await assertSucceeds(lista('admin'));
  // gestor de cada módulo: só o do módulo (no RH, o Administrativo); a Administração e os antigos, não
  const casos = [['opGestorSo', 'operacao'], ['geGestorSo', 'gestao'], ['segGestor', 'seguranca'], ['rhSo', 'rh']];
  for (const [uid, m] of casos) {
    await assertSucceeds(le(uid, 'hm_' + m), uid + ' lê ' + m);
    await assertSucceeds(lista(uid, m), uid + ' lista ' + m);
    for (const o of ['operacao', 'gestao', 'seguranca', 'rh', 'administracao', 'antigo'].filter(x => x !== m)) await assertFails(le(uid, 'hm_' + o), uid + ' não lê ' + o);
    await assertFails(lista(uid), uid + ' não lista tudo');
  }
  // quem não é gestor do módulo não lê nada (antes, todo usuário ativo lia o histórico)
  for (const uid of ['liderRec', 'sup', 'coord', 'segLeitor', 'segReg', 'rhLeitorNovo', 'leitorG', 'admModulo', 'bloq']) {
    for (const m of ['operacao', 'seguranca', 'rh', 'administracao', 'antigo']) await assertFails(le(uid, 'hm_' + m), uid + ' ' + m);
    await assertFails(lista(uid, 'operacao'), uid + ' lista operacao');
  }
  await assertFails(lista('admModulo', 'administracao'), 'Administração Dos módulos não lê a Administração');
});
test('quem gravou e quando: semanas, presença, cadastro, fichas e ocorrências só aceitam a gravação com a marca de quem está logado e a hora do servidor', async () => {
  const M = (uid, x = {}) => ({ atualizadoPor: uid, atualizadoEm: serverTimestamp(), ...x });
  const ontem = Timestamp.fromMillis(Date.now() - 864e5);
  const d = db('liderRec');
  // semanas: com a marca passa; sem, com outra pessoa ou com a hora do aparelho, não
  await assertSucceeds(updateDoc0(doc(d, 'semanas', SEM), M('liderRec', { 's.REC-009': 'R______' })));
  await assertFails(updateDoc0(doc(d, 'semanas', SEM), { 's.REC-009': 'N______' }), 'semana sem a marca');
  await assertFails(updateDoc0(doc(d, 'semanas', SEM), M('sup', { 's.REC-009': 'N______' })), 'semana em nome de outra pessoa');
  await assertFails(updateDoc0(doc(d, 'semanas', SEM), M('liderRec', { 's.REC-009': 'N______', atualizadoEm: ontem })), 'semana com a hora do aparelho');
  // presença do dia
  await assertSucceeds(setDoc0(doc(d, 'situacao', '2026-10'), M('liderRec', { v: { 'C001|2026-10-10': 'FT' }, sitK: 'C001|2026-10-10' }), { merge: true }));
  await assertFails(setDoc0(doc(d, 'situacao', '2026-10'), { v: { 'C001|2026-10-11': 'FT' } }, { merge: true }), 'presença sem a marca');
  await assertFails(setDoc0(doc(d, 'situacao', '2026-10'), M('admin', { v: { 'C001|2026-10-11': 'FT' } }), { merge: true }), 'presença em nome de outra pessoa');
  // cadastro das Atividades e fichas (administração)
  await assertSucceeds(setDoc0(doc(db('admin'), 'colaboradores', 'RECEBIMENTO'), M('admin', { itens: [] })));
  await assertFails(setDoc0(doc(db('admin'), 'colaboradores', 'RECEBIMENTO'), { itens: [] }), 'cadastro sem a marca');
  await assertSucceeds(setDoc0(doc(db('gestorG'), 'gcolab', 'GERAL'), M('gestorG', { itens: [] })));
  await assertFails(setDoc0(doc(db('gestorG'), 'gcolab', 'GERAL'), M('admin', { itens: [] })), 'fichas em nome de outra pessoa');
  // ocorrências: cria com criadoPor e criadoEm do servidor; altera com a marca
  const g = db('liderG');
  const oc = x => ({ area: 'RECEBIMENTO', status: 'pendente', desc: 'x', criadoPor: 'liderG', criadoEm: serverTimestamp(), ...x });
  await assertSucceeds(setDoc0(doc(g, 'gocorr', 'qm1'), oc()));
  await assertFails(setDoc0(doc(g, 'gocorr', 'qm2'), oc({ criadoEm: ontem })), 'ocorrência com a hora do aparelho');
  await assertSucceeds(updateDoc0(doc(g, 'gocorr', 'qm1'), M('liderG', { recolhe: 'LÍDER GESTÃO' })));
  await assertFails(updateDoc0(doc(g, 'gocorr', 'qm1'), { recolhe: '' }), 'ocorrência alterada sem a marca');
  // Bateria (b_) igual
  await assertFails(updateDoc0(doc(db('sup'), 'b_semanas', SEM_B1), { 's.B1-009': 'R______' }), 'Bateria sem a marca');
  await assertSucceeds(updateDoc0(doc(db('sup'), 'b_semanas', SEM_B1), M('sup', { 's.B1-009': 'R______' })));  await env.withSecurityRulesDisabled(async ctx => { await deleteDoc(doc(ctx.firestore(), 'gocorr', 'qm1')); });
});
test('integração com o Senior: só o administrador lê', async () => {
  await assertFails(getDoc(doc(db('gestorG'), 'integracao', 'senior')));
  await assertSucceeds(getDoc(doc(db('admin'), 'integracao', 'senior')));
});
test('avisos no celular: cada um vê só os próprios aparelhos', async () => {
  await assertSucceeds(getDoc(doc(db('liderRec'), 'avisos', 'liderRec')));
  await assertFails(getDoc(doc(db('liderPrep'), 'avisos', 'liderRec')));
  await assertFails(setDoc(doc(db('liderPrep'), 'avisos', 'liderRec'), { tokens: ['x'] }));
});
test('escalas: todos os ativos leem; só administrador e gestor alteram', async () => {
  await assertSucceeds(getDoc(doc(db('leitorG'), 'config', 'escalas')));
  await assertFails(setDoc(doc(db('liderRec'), 'config', 'escalas'), { x: 1 }));
  await assertFails(setDoc(doc(db('coord'), 'config', 'escalas'), { x: 1 }));
  await assertSucceeds(setDoc(doc(db('gestorP'), 'config', 'escalas'), { x: 1 }));
});

test('funções: só o administrador lê e grava a lista oficial', async () => {
  await assertSucceeds(setDoc(doc(db('admin'), 'config', 'funcoes'), { lista: ['EXECUTANTE', 'EXECUTANTE TURNO'] }));
  await assertSucceeds(getDoc(doc(db('admin'), 'config', 'funcoes')));
  await assertFails(getDoc(doc(db('gestorG'), 'config', 'funcoes')));
  await assertFails(setDoc(doc(db('gestorG'), 'config', 'funcoes'), { lista: [] }));
  await assertFails(setDoc(doc(db('rhSo'), 'config', 'funcoes'), { lista: [] }));
  await assertFails(setDoc(doc(db('admin'), 'config', 'funcoes'), { lista: 'EXECUTANTE' }));
});

// ---------------- Efetivo por área ----------------
const ids = async (q) => (await getDocs(q)).docs.map(d => d.id).sort();
test('fichas por área: líder lê só a lista da área dele; supervisor as duas; quem tem a Operação lê os operadores', async () => {
  await assertSucceeds(getDoc(doc(db('liderG'), 'gcolab', 'RECEBIMENTO')));
  for (const a of ['PREPARAÇÃO', 'BATERIA 1', 'OPERAÇÃO DE EQUIPAMENTOS', 'GERAL']) await assertFails(getDoc(doc(db('liderG'), 'gcolab', a)));
  await assertSucceeds(getDoc(doc(db('supG'), 'gcolab', 'BATERIA 1')));
  await assertFails(getDoc(doc(db('supG'), 'gcolab', 'PREPARAÇÃO')));
  await assertSucceeds(getDoc(doc(db('liderGEq'), 'gcolab', 'OPERAÇÃO DE EQUIPAMENTOS')));
  await assertFails(getDoc(doc(db('liderGEq'), 'gcolab', 'RECEBIMENTO')));
  await assertFails(getDocs(collection(db('liderG'), 'gcolab')));
  await assertFails(getDoc(doc(db('liderRec'), 'gcolab', 'RECEBIMENTO')));
});
test('fichas por área: administrador, gestor, coordenador e somente leitura (com o Efetivo) leem todas; só a administração grava', async () => {
  for (const quem of ['admin', 'gestorG', 'coordG', 'leitorG']) await assertSucceeds(getDocs(collection(db(quem), 'gcolab')));
  await assertFails(getDocs(collection(db('gestorP'), 'gcolab')));
  await assertFails(setDoc(doc(db('liderG'), 'gcolab', 'RECEBIMENTO'), { itens: [] }));
  await assertFails(setDoc(doc(db('coordG'), 'gcolab', 'RECEBIMENTO'), { itens: [] }));
  await assertSucceeds(setDoc(doc(db('gestorG'), 'gcolab', 'RECEBIMENTO'), { itens: [{ mat: 'REC', nome: 'Pessoa RECEBIMENTO' }] }));
  await assertFails(getDoc(doc(db('liderG'), 'gestao', 'colaboradores')));
  await assertSucceeds(getDoc(doc(db('liderG'), 'gestao', 'config')));
});
test('ocorrências por área: líder lê a área dele, as que registrou e as que vai recolher; nada além', async () => {
  const d = db('liderG');
  await assertSucceeds(getDoc(doc(d, 'gocorr', 'rec1')));
  await assertSucceeds(getDoc(doc(d, 'gocorr', 'pre2')));
  await assertSucceeds(getDoc(doc(d, 'gocorr', 'pre3')));
  for (const id of ['pre1', 'b1', 'op1', 'ger1']) await assertFails(getDoc(doc(d, 'gocorr', id)));
  await assertFails(getDocs(collection(d, 'gocorr')));
  assert.deepEqual(await ids(query(collection(d, 'gocorr'), where('area', '==', 'RECEBIMENTO'))), ['nova1', 'o1', 'rec1']); // nova1: criada no teste do Efetivo acima
  await assertFails(getDocs(query(collection(d, 'gocorr'), where('area', '==', 'PREPARAÇÃO'))));
  assert.deepEqual(await ids(query(collection(d, 'gocorr'), where('criadoPor', '==', 'liderG'))), ['nova1', 'o1', 'pre2']); // o2 foi apagada no teste do Efetivo acima
  assert.deepEqual(await ids(query(collection(d, 'gocorr'), where('recolhe', '==', 'LÍDER GESTÃO'))), ['pre3']);
  await assertFails(getDocs(query(collection(d, 'gocorr'), where('recolhe', '==', 'OUTRA PESSOA'))));
});
test('ocorrências por área: supervisor lê as duas áreas; operação de equipamentos lê os operadores; quem vê tudo lê tudo', async () => {
  await assertSucceeds(getDocs(query(collection(db('supG'), 'gocorr'), where('area', '==', 'BATERIA 1'))));
  await assertFails(getDoc(doc(db('supG'), 'gocorr', 'pre1')));
  await assertSucceeds(getDoc(doc(db('liderGEq'), 'gocorr', 'op1')));
  await assertFails(getDoc(doc(db('liderGEq'), 'gocorr', 'rec1')));
  for (const quem of ['admin', 'gestorG', 'coordG', 'leitorG']) await assertSucceeds(getDocs(collection(db(quem), 'gocorr')));
});
test('ocorrências por área: líder não assina nem muda ocorrência de outra área', async () => {
  await assertFails(updateDoc(doc(db('liderG'), 'gocorr', 'pre1'), { status: 'assinada' }));
  await assertSucceeds(updateDoc(doc(db('liderG'), 'gocorr', 'pre3'), { status: 'assinada' }));
  await assertFails(updateDoc(doc(db('liderG'), 'gocorr', 'rec1'), { area: 'PREPARAÇÃO' }));
  await assertSucceeds(updateDoc(doc(db('admin'), 'gocorr', 'rec1'), { area: 'RECEBIMENTO' }));
});
test('assinaturas por área: líder lê as da área dele e as que ele colheu', async () => {
  await assertSucceeds(getDoc(doc(db('liderG'), 'gassin', 'arec')));
  await assertSucceeds(getDoc(doc(db('liderG'), 'gassin', 'a1')));
  await assertFails(getDoc(doc(db('liderG'), 'gassin', 'apre')));
  await assertSucceeds(getDoc(doc(db('leitorG'), 'gassin', 'apre')));
  await assertSucceeds(setDoc(doc(db('liderG'), 'gassin', 'nova9'), { area: 'RECEBIMENTO', por: 'liderG', metodo: 'tela' }));
  await assertFails(setDoc(doc(db('liderG'), 'gassin', 'nova10'), { por: 'liderG', metodo: 'tela' }));
});
test('avisos: só o administrador acompanha o resultado da rotina', async () => {
  await env.withSecurityRulesDisabled(async ctx => { await setDoc(doc(ctx.firestore(), 'avisos_enviados', 'estado'), { enviados: {} }); });
  await assertSucceeds(getDoc(doc(db('admin'), 'avisos_enviados', 'estado')));
  await assertFails(getDoc(doc(db('gestorG'), 'avisos_enviados', 'estado')));
  await assertFails(setDoc(doc(db('admin'), 'avisos_enviados', 'estado'), { enviados: {} }));
});

// ---------------- acessos: Operação, Administrativo e Administração do sistema ----------------
const prepAdm = () => env.withSecurityRulesDisabled(async ctx => {
  const d = ctx.firestore();
  await setDoc(doc(d, 'freqcomp', 'patio|2026-10'), { conj: 'patio', competencia: '2026-10', grupos: [], d: {} });
  await setDoc(doc(d, 'ferias', 'f1'), { nome: 'PESSOA TESTE', inicio: '2026-10-01', termino: '2026-10-30' });
  await setDoc(doc(d, 'adm', 'feriasAtivas'), { itens: [] });
  await setDoc(doc(d, 'sistema', 'uso'), { colecoes: {} });
  await setDoc(doc(d, 'situacao', '2026-10'), { v: {} });
  await setDoc(doc(d, 'b_situacao', '2026-10'), { v: {} });
  for (const n of ['seed-freq-patio', 'seed-ferias']) await setDoc(doc(d, 'seeds', n), { json: '{}' });
});
test('acesso: quem não tem o campo acessos continua só na Operação (usuários antigos não mudam)', async () => {
  await prepAdm();
  await assertSucceeds(getDoc(doc(db('liderRec'), 'semanas', SEM)));
  await assertFails(getDoc(doc(db('liderRec'), 'freqcomp', 'patio|2026-10')));
  await assertFails(getDocs(collection(db('liderRec'), 'ferias')));
  await assertSucceeds(getDoc(doc(db('liderRec'), 'adm', 'feriasAtivas')));
});
test('módulo Frequência e férias sozinho (ou o antigo acesso Administrativo sem módulos) não lê as semanas nem grava o plano', async () => {
  for (const quem of ['admAn', 'freqSo']) {
    await assertFails(getDoc(doc(db(quem), 'semanas', SEM)));
    // desde 2026-12-02 o RH · Administrativo lê as rotas e os operadores (formulário completo de RH › Colaboradores)
    await assertSucceeds(getDoc(doc(db(quem), 'config', 'sistema')));
    await assertFails(getDocs(collection(db(quem), 'gocorr')));
    await assertSucceeds(getDoc(doc(db(quem), 'eq', 'cadastro')));
    await assertFails(setDoc(doc(db(quem), 'plano', 'RECEBIMENTO'), { itens: [] }));
  }
});
test('acesso Administrativo: lê e grava folha e férias; lê pessoas e presença; grava presença do dia', async () => {
  const d = db('admAn');
  await assertSucceeds(getDoc(doc(d, 'freqcomp', 'patio|2026-10')));
  await assertSucceeds(updateDoc(doc(d, 'freqcomp', 'patio|2026-10'), { grupos: [{ nome: 'G', pessoas: [] }] }));
  await assertSucceeds(getDocs(collection(d, 'ferias')));
  await assertSucceeds(setDoc(doc(d, 'ferias', 'f2'), { nome: 'OUTRA', inicio: null }));
  await assertSucceeds(setDoc(doc(d, 'ferias', 'f2'), { nome: 'OUTRA', inicio: '2026-12-01', avisoEm: '2026-10-30', mesPlanejado: '2026-12' }, { merge: true }));
  await assertFails(setDoc(doc(d, 'ferias', 'f2'), { avisoEm: '30/10/2026' }, { merge: true }));
  // status, quem aprovou e histórico das alterações (29/12/2026)
  await assertSucceeds(setDoc(doc(d, 'ferias', 'f2'), { st: 'pendente', hist: [{ em: '2026-12-29', por: 'RH', t: 'Programou' }] }, { merge: true }));
  await assertSucceeds(setDoc(doc(d, 'ferias', 'f2'), { st: 'aprovada', apNome: 'RH', apEm: '2026-12-29T10:00:00Z' }, { merge: true }));
  await assertFails(setDoc(doc(d, 'ferias', 'f2'), { st: 'qualquer' }, { merge: true }));
  await assertFails(setDoc(doc(d, 'ferias', 'f2'), { hist: 'texto' }, { merge: true }));
  await assertSucceeds(setDoc(doc(d, 'adm', 'feriasAtivas'), { itens: [] }));
  await assertSucceeds(setDoc(doc(d, 'adm', 'feriasRegras'), { maxTurma: 3 }));
  await assertSucceeds(getDoc(doc(d, 'colaboradores', 'RECEBIMENTO')));
  await assertSucceeds(getDoc(doc(d, 'gcolab', 'RECEBIMENTO')));
  await assertSucceeds(getDoc(doc(d, 'situacao', '2026-10')));
  await assertSucceeds(setDoc(doc(d, 'situacao', '2026-10'), { v: { 'C001|2026-10-02': 'AT' } }, { merge: true }));
  await assertSucceeds(setDoc(doc(d, 'b_situacao', '2026-10'), { v: { 'B001|2026-10-02': 'FT' } }, { merge: true }));
  // desde 2026-12-02: área de atuação e rota pelo formulário completo de RH › Colaboradores
  await assertSucceeds(setDoc(doc(d, 'colaboradores', 'RECEBIMENTO'), { itens: [] }));
  // RH › Colaboradores: o Administrativo grava o cadastro (com a marca de quem gravou), mas não apaga a ficha
  await assertSucceeds(setDoc(doc(d, 'gcolab', 'RECEBIMENTO'), { itens: [{ mat: 'REC', nome: 'Pessoa RECEBIMENTO', matArc: 'A123' }] }));
  await assertSucceeds(setDoc(doc(d, 'gcolab', 'GERAL'), { itens: [{ mat: 'GER', nome: 'Pessoa GERAL' }, { mat: '999', nome: 'NOVA' }] }));
  await assertFails(setDoc0(doc(d, 'gcolab', 'GERAL'), { itens: [] }), 'cadastro sem a marca de quem gravou');
  await assertFails(setDoc(doc(d, 'gcolab', 'GERAL'), { itens: [], outro: 1 }), 'campo fora do formato');
  await assertFails(deleteDoc(doc(d, 'gcolab', 'GERAL')));
});
test('acesso Administrativo somente leitura: consulta e não altera', async () => {
  const d = db('admLeitor');
  await assertSucceeds(getDoc(doc(d, 'freqcomp', 'patio|2026-10')));
  await assertSucceeds(getDocs(collection(d, 'ferias')));
  await assertFails(setDoc(doc(d, 'ferias', 'f3'), { nome: 'X' }));
  await assertFails(updateDoc(doc(d, 'freqcomp', 'patio|2026-10'), { grupos: [] }));
  await assertFails(setDoc(doc(d, 'situacao', '2026-10'), { v: { 'C001|2026-10-03': 'FT' } }, { merge: true }));
  await assertFails(setDoc(doc(d, 'adm', 'feriasAtivas'), { itens: [] }));
  await assertFails(setDoc(doc(d, 'gcolab', 'GERAL'), { itens: [] }), 'somente leitura não grava o cadastro');
});
test('treinamentos, NRs e ASO: saíram do RH; o RH não lê nem grava; o administrador grava; quem não tem a Segurança não vê', async () => {
  await env.withSecurityRulesDisabled(async ctx => { await setDoc(doc(ctx.firestore(), 'treinos', 't1'), { nome: 'PESSOA TESTE', tipo: 'ASO', validade: '2026-12-01' }); });
  const a = db('admAn');
  await assertFails(getDocs(collection(a, 'treinos')), 'RH Administrativo não lê mais');
  await assertFails(setDoc(doc(a, 'treinos', 't2'), { nome: 'OUTRA', tipo: 'NR-35', validade: '2027-01-01' }), 'RH Administrativo não grava mais');
  await assertFails(getDocs(collection(db('admLeitor'), 'treinos')));
  await assertSucceeds(setDoc(doc(db('admin'), 'treinos', 't2'), { nome: 'OUTRA', tipo: 'NR-35', validade: '2027-01-01' }));
  await assertFails(setDoc(doc(db('admin'), 'treinos', 't3'), { nome: 'SEM TIPO' }));
  await assertSucceeds(setDoc(doc(db('admin'), 'treinos', 't4'), { nome: 'OUTRA', tipo: 'NÃO SE APLICA', naTipos: ['CAL', 'ARL'], conj: 'patio', area: 'RECEBIMENTO' }), 'os "não se aplica" da pessoa num registro só');
  await assertSucceeds(deleteDoc(doc(db('admin'), 'treinos', 't2')));
  await assertFails(getDocs(collection(db('liderRec'), 'treinos')));
});
test('treinamentos: o técnico de segurança (registra) lê, grava e importa; o leitor da Segurança só lê', async () => {
  await env.withSecurityRulesDisabled(async ctx => { await setDoc(doc(ctx.firestore(), 'treinos', 's1'), { nome: 'PESSOA TESTE', tipo: 'NR-33', validade: '2026-12-01' }); });
  const t = db('segReg');
  await assertSucceeds(getDocs(collection(t, 'treinos')));
  const b = writeBatch(t);
  b.set(doc(t, 'treinos', 's2'), { nome: 'UM', tipo: 'NR-35', validade: '2027-01-01' });
  b.set(doc(t, 'treinos', 's3'), { nome: 'DOIS', tipo: 'ASO', validade: '2027-02-01' });
  await assertSucceeds(b.commit());
  await assertFails(setDoc(doc(t, 'treinos', 's4'), { tipo: 'ASO' }));
  await assertSucceeds(deleteDoc(doc(t, 'treinos', 's3')));
  await assertSucceeds(setDoc(doc(db('segGestor'), 'treinos', 's5'), { nome: 'TRES', tipo: 'NR-10' }));
  await assertSucceeds(getDocs(collection(db('segLeitor'), 'treinos')));
  await assertFails(setDoc(doc(db('segLeitor'), 'treinos', 's6'), { nome: 'X', tipo: 'ASO' }));
  await assertFails(deleteDoc(doc(db('segLeitor'), 'treinos', 's1')));
});
test('treinamentos e férias: excluir marca "apagado" (os aparelhos leem só o que mudou); só quem edita marca', async () => {
  await env.withSecurityRulesDisabled(async ctx => {
    await setDoc(doc(ctx.firestore(), 'treinos', 'ap1'), { nome: 'PESSOA TESTE', tipo: 'NR-33', validade: '2026-12-01' });
    await setDoc(doc(ctx.firestore(), 'ferias', 'fap1'), { nome: 'PESSOA TESTE', inicio: '2026-10-01', termino: '2026-10-30' });
  });
  const marca = u => ({ apagado: true, atualizadoEm: serverTimestamp(), atualizadoPor: u });
  await assertFails(setDoc(doc(db('segLeitor'), 'treinos', 'ap1'), marca('segLeitor'), { merge: true }));
  await assertFails(setDoc(doc(db('segReg'), 'treinos', 'ap1'), { apagado: 'sim' }, { merge: true }), 'apagado só sim/não');
  await assertSucceeds(setDoc(doc(db('segReg'), 'treinos', 'ap1'), marca('segReg'), { merge: true }));
  await assertSucceeds(getDocs(query(collection(db('segLeitor'), 'treinos'), where('atualizadoEm', '>', Timestamp.fromMillis(0)))), 'consulta do que mudou');
  await assertFails(setDoc(doc(db('liderRec'), 'ferias', 'fap1'), marca('liderRec'), { merge: true }));
  await assertFails(setDoc(doc(db('admAn'), 'ferias', 'fap1'), { apagado: 1 }, { merge: true }), 'apagado só sim/não');
  await assertSucceeds(setDoc(doc(db('admAn'), 'ferias', 'fap1'), marca('admAn'), { merge: true }));
  await assertSucceeds(getDocs(query(collection(db('admAn'), 'ferias'), where('atualizadoEm', '>', Timestamp.fromMillis(0)))));
});
test('treinamentos: o aparelho lê tudo uma vez e depois só o que mudou (exclusão marcada some da lista)', async () => {
  await env.withSecurityRulesDisabled(async ctx => {
    const f = ctx.firestore();
    for (const id of ['i1', 'i2', 'i3']) await setDoc(doc(f, 'treinos', id), { nome: 'PESSOA ' + id, tipo: 'ASO', validade: '2027-01-01', atualizadoEm: Timestamp.fromMillis(Date.parse('2026-11-01')) });
  });
  const usadas = [];
  const fb = { onSnapshot, collection, query, where: (...a) => { usadas.push(a); return where(...a); } };
  const marcas = new Map(), guarda = { ler: k => marcas.get(k) || 0, gravar: (k, v) => marcas.set(k, v) };
  const esperar = (pred, ms = 8000) => new Promise((ok, falha) => { const t0 = Date.now(); const v = () => (pred() ? ok() : Date.now() - t0 > ms ? falha(new Error('tempo esgotado')) : setTimeout(v, 50)); v(); });
  const leitor = db('segLeitor');
  // 1ª vez: sem marca, lê tudo e guarda a marca
  let l1 = null; const p1 = ouvirIncremental(fb, leitor, 'treinos', 'k', (l, ok) => { if (ok) l1 = l; }, e => { throw e; }, guarda);
  await esperar(() => l1 && l1.some(x => x.id === 'i3') && marcas.get('k'));
  assert.equal(usadas.length, 0, 'primeira vez sem filtro');
  p1();
  // 2ª vez: com marca e cópia no aparelho, pede só o que mudou depois do mais novo da cópia
  let l2 = null; const p2 = ouvirIncremental(fb, leitor, 'treinos', 'k', (l, ok) => { if (ok) l2 = l; }, e => { throw e; }, guarda);
  await esperar(() => l2 && ['i1', 'i2', 'i3'].every(id => l2.some(x => x.id === id)));
  assert.equal(usadas.length, 1); assert.equal(usadas[0][0], 'atualizadoEm'); assert.equal(usadas[0][1], '>');
  // outra pessoa muda um e exclui (marca apagado) outro: o aparelho recebe
  const t = db('segReg');
  await setDoc(doc(t, 'treinos', 'i1'), { validade: '2028-01-01', atualizadoEm: serverTimestamp() }, { merge: true });
  await setDoc(doc(t, 'treinos', 'i2'), { apagado: true, atualizadoEm: serverTimestamp(), atualizadoPor: 'segReg' }, { merge: true });
  await esperar(() => !l2.some(x => x.id === 'i2') && l2.find(x => x.id === 'i1').validade === '2028-01-01');
  assert.ok(l2.some(x => x.id === 'i3'), 'o resto continua');
  p2();
});
test('acesso: líder com Operação e Administrativo entra nos dois', async () => {
  await assertSucceeds(getDoc(doc(db('liderAmbos'), 'semanas', SEM)));
  await assertSucceeds(getDocs(collection(db('liderAmbos'), 'ferias')));
});
test('acesso por módulo: ninguém muda o próprio acesso nem os escopos; só o administrador grava', async () => {
  await assertFails(updateDoc(doc(db('liderNovo'), 'usuarios', 'liderNovo'), { acesso: { operacao: 'gestor', gestao: 'gestor', administracao: 'admin' } }));
  await assertFails(updateDoc(doc(db('liderNovo'), 'usuarios', 'liderNovo'), { escopos: ['patio', 'bateria', 'equipamentos'] }));
  await assertFails(updateDoc(doc(db('liderRec'), 'usuarios', 'liderRec'), { acesso: { operacao: 'gestor' }, escopos: ['patio', 'bateria'] }));
  await assertFails(updateDoc(doc(db('segReg'), 'usuarios', 'segReg'), { acesso: { seguranca: 'gestor' } }));
  await assertFails(updateDoc(doc(db('liderNovo'), 'usuarios', 'liderNovo'), { acesso: { operacao: 'lider' }, ultimoAcesso: serverTimestamp() }), 'nem junto com o último acesso');
  await assertSucceeds(updateDoc(doc(db('liderNovo'), 'usuarios', 'liderNovo'), { ultimoAcesso: serverTimestamp() }));
  await assertFails(updateDoc(doc(db('gestorP'), 'usuarios', 'liderRec'), { acesso: { operacao: 'lider' } }), 'gestor não grava usuários');
  await assertSucceeds(updateDoc(doc(db('admin'), 'usuarios', 'segReg'), { acesso: { seguranca: 'registra', operacao: 'leitor' }, escopos: ['patio'] }));
  await assertSucceeds(updateDoc(doc(db('admin'), 'usuarios', 'segReg'), { acesso: { seguranca: 'registra' }, escopos: [] }));
  await assertSucceeds(setDoc(doc(db('admin'), 'usuarios', 'novo2'), { papel: 'lider', nome: 'x', login: 'x', modulos: ['operacao'], acesso: { operacao: 'lider' }, escopos: ['patio'] }));
});
test('acesso por módulo: quem já foi convertido (mesmo perfil nos módulos) continua com as mesmas permissões de antes', async () => {
  await assertSucceeds(getDoc(doc(db('liderNovo'), 'semanas', SEM)));
  await assertSucceeds(updateDoc(doc(db('liderNovo'), 'semanas', SEM), { s: { 'REC-001': 'R______' } }));
  await assertFails(updateDoc(doc(db('liderNovo'), 'semanas', SEM_PREP), { s: { 'PRE-001': 'R______' } }), 'fora da área dele');
  await assertSucceeds(getDoc(doc(db('liderNovo'), 'gcolab', 'RECEBIMENTO')));
  await assertFails(getDoc(doc(db('liderNovo'), 'b_semanas', SEM_B1)), 'sem o escopo Bateria');
  // Só Segurança (fase 3): não abre nada do que existe hoje.
  for (const [c, id] of [['semanas', SEM], ['b_semanas', SEM_B1], ['gcolab', 'RECEBIMENTO'], ['config', 'sistema'], ['eq', 'cadastro'], ['gestao', 'colaboradores']]) await assertFails(getDoc(doc(db('segReg'), c, id)), `Segurança não lê ${c}`);
  await assertFails(getDocs(collection(db('segReg'), 'ferias')));
  await assertSucceeds(getDoc(doc(db('segReg'), 'usuarios', 'segReg')));
});
test('acesso: ninguém muda os próprios acessos; só o administrador', async () => {
  await assertFails(updateDoc(doc(db('liderRec'), 'usuarios', 'liderRec'), { acessos: ['operacao', 'administrativo'] }));
  await assertFails(updateDoc(doc(db('admAn'), 'usuarios', 'admAn'), { acessos: ['operacao', 'administrativo'], papel: 'admin' }));
  await assertSucceeds(updateDoc(doc(db('admin'), 'usuarios', 'liderRec'), { acessos: ['operacao'] }));
});
test('Administração do sistema: uso do plano e planilhas de importação só para o administrador; ninguém grava o uso pelo site', async () => {
  await assertSucceeds(getDoc(doc(db('admin'), 'sistema', 'uso')));
  await assertFails(getDoc(doc(db('gestorP'), 'sistema', 'uso')));
  await assertFails(getDoc(doc(db('admAn'), 'sistema', 'uso')));
  await assertFails(setDoc(doc(db('admin'), 'sistema', 'uso'), { colecoes: {} }));
  await assertSucceeds(getDoc(doc(db('admin'), 'seeds', 'seed-ferias')));
  await assertFails(getDoc(doc(db('admAn'), 'seeds', 'seed-ferias')));
  await assertFails(getDoc(doc(db('gestorG'), 'seeds', 'seed-freq-patio')));
});
test('bloqueado não entra no Administrativo', async () => {
  await env.withSecurityRulesDisabled(async ctx => { await setDoc(doc(ctx.firestore(), 'usuarios', 'bloqAdm'), { nome: 'b', nomeUp: 'B', papel: 'bloqueado', acessos: ['administrativo'] }); });
  await assertFails(getDocs(collection(db('bloqAdm'), 'ferias')));
  await assertFails(getDoc(doc(db('bloqAdm'), 'freqcomp', 'patio|2026-10')));
});

test('Operação de equipamentos lê a folha e a presença do dia (Equipe e frota sincronizada), mas não grava', async () => {
  await prepAdm();
  await assertSucceeds(getDoc(doc(db('liderEq'), 'freqcomp', 'patio|2026-10')));
  await assertSucceeds(getDoc(doc(db('liderEq'), 'situacao', '2026-10')));
  await assertSucceeds(getDoc(doc(db('liderEq'), 'b_situacao', '2026-10')));
  await assertFails(updateDoc(doc(db('liderEq'), 'freqcomp', 'patio|2026-10'), { grupos: [] }));
  await assertFails(setDoc(doc(db('liderEq'), 'situacao', '2026-10'), { v: { 'C001|2026-10-02': 'FT' } }, { merge: true }));
  await assertFails(getDocs(collection(db('liderEq'), 'ferias')));
  await assertFails(getDoc(doc(db('liderG'), 'freqcomp', 'patio|2026-10')), 'quem só tem o Efetivo não lê a folha');
});

test('módulo Frequência e férias (dentro da Operação): lê e grava folha e férias; somente leitura só consulta', async () => {
  await prepAdm();
  await assertSucceeds(getDoc(doc(db('freqSo'), 'freqcomp', 'patio|2026-10')));
  await assertSucceeds(setDoc(doc(db('freqSo'), 'ferias', 'f9'), { nome: 'X Y', inicio: null }));
  await assertSucceeds(setDoc(doc(db('freqSo'), 'situacao', '2026-10'), { v: { 'C001|2026-10-05': 'AT' } }, { merge: true }));
  await assertSucceeds(getDocs(collection(db('freqLeitor'), 'ferias')));
  await assertFails(setDoc(doc(db('freqLeitor'), 'ferias', 'f10'), { nome: 'X Y' }));
  await assertSucceeds(getDoc(doc(db('gestorSoAdm'), 'semanas', SEM)), 'quem tinha o acesso Administrativo e módulos da Operação entra na Operação');
});

// ---------------- aprovação dos apontamentos ----------------
test('aprovação: o supervisor aprova ou devolve nas áreas dele e o administrador é a reserva; líder, coordenador e gestor não aprovam', async () => {
  const ap = (area, v = { 'REC-001|1': { s: 'A', c: 'R' } }) => ({ area, mes: '2026-10', v });
  await assertSucceeds(setDoc(doc(db('sup'), 'aprov', SEM), ap('RECEBIMENTO'), { merge: true }));
  await assertSucceeds(setDoc(doc(db('sup'), 'aprov', SEM), ap('RECEBIMENTO', { 'REC-002|1': { s: 'D', c: 'P', mot: 'Não foi feita' } }), { merge: true }));
  await assertFails(setDoc(doc(db('sup'), 'aprov', SEM_PREP), ap('PREPARAÇÃO')));
  await assertFails(setDoc(doc(db('sup'), 'aprov', SEM), ap('PREPARAÇÃO'), { merge: true }), 'não troca a área de um registro');
  await assertFails(setDoc(doc(db('coord'), 'aprov', SEM_PREP), ap('PREPARAÇÃO')), 'coordenador não aprova');
  await assertFails(setDoc(doc(db('gestorP'), 'aprov', SEM_PREP), ap('PREPARAÇÃO'), { merge: true }), 'gestor não aprova');
  await assertSucceeds(setDoc(doc(db('admin'), 'aprov', SEM_PREP), ap('PREPARAÇÃO'), { merge: true }), 'administrador aprova em qualquer área');
  await assertSucceeds(setDoc(doc(db('admin'), 'aprov', SEM), ap('RECEBIMENTO'), { merge: true }), 'administrador aprova também em área que tem supervisor');
  await assertFails(setDoc(doc(db('liderRec'), 'aprov', SEM), ap('RECEBIMENTO'), { merge: true }), 'o líder não aprova o próprio apontamento');
  await assertFails(setDoc(doc(db('freqLeitor'), 'aprov', SEM), ap('RECEBIMENTO'), { merge: true }));
  await assertFails(setDoc(doc(db('admv'), 'aprov', SEM), ap('RECEBIMENTO'), { merge: true }), 'o Administrativo não aprova apontamento');
  await assertSucceeds(getDoc(doc(db('liderRec'), 'aprov', SEM)), 'o líder vê o que foi aprovado ou devolvido');
  await assertFails(getDoc(doc(db('liderEq'), 'aprov', SEM)), 'quem não tem as Atividades não lê');
  await assertSucceeds(setDoc(doc(db('sup'), 'b_aprov', SEM_B1), { area: 'BATERIA 1', mes: '2026-10', v: { 'B1-001|1': { s: 'A', c: 'R' } } }));
  await assertFails(setDoc(doc(db('liderRec'), 'b_aprov', SEM_B1), { area: 'BATERIA 1', mes: '2026-10', v: {} }, { merge: true }));
  await assertFails(deleteDoc(doc(db('sup'), 'aprov', SEM)));
});

test('validação das fotos (vf): só o Técnico de Processo ou o administrador; o supervisor segue aprovando as atividades', async () => {
  const vf = { 'REC-001|3': { por: 'x', nome: 'X', em: '2026-10-05T10:00:00.000Z' } };
  await assertFails(setDoc(doc(db('sup'), 'aprov', SEM), { area: 'RECEBIMENTO', mes: '2026-10', vf }, { merge: true }), 'supervisor não valida fotos');
  await assertFails(setDoc(doc(db('sup'), 'aprov', 'RECEBIMENTO|2026-10-19'), { area: 'RECEBIMENTO', mes: '2026-10', v: {}, vf }), 'nem criando o registro');
  await assertSucceeds(setDoc(doc(db('tecPatio'), 'aprov', SEM), { area: 'RECEBIMENTO', mes: '2026-10', vf }, { merge: true }), 'técnico valida as fotos');
  await assertSucceeds(setDoc(doc(db('sup'), 'aprov', SEM), { area: 'RECEBIMENTO', mes: '2026-10', v: { 'REC-001|3': { s: 'A', c: 'R' } } }, { merge: true }), 'supervisor aprova sem mexer nas fotos');
  await assertFails(setDoc(doc(db('sup'), 'aprov', SEM), { area: 'RECEBIMENTO', mes: '2026-10', vf: { 'REC-001|3': deleteField() } }, { merge: true }), 'supervisor não desfaz a validação das fotos');
  await assertSucceeds(setDoc(doc(db('admin'), 'aprov', SEM), { area: 'RECEBIMENTO', mes: '2026-10', vf: { 'REC-002|3': vf['REC-001|3'] } }, { merge: true }), 'administrador valida');
  await assertSucceeds(setDoc(doc(db('tecPatio'), 'aprov', SEM), { area: 'RECEBIMENTO', mes: '2026-10', vf: { 'REC-002|3': deleteField() } }, { merge: true }), 'técnico desfaz');
});

test('aprovação: o Técnico de Processo aprova e devolve em todas as áreas do escopo dele, sem apontar', async () => {
  const ap = (area, v = { 'REC-001|2': { s: 'A', c: 'R' } }) => ({ area, mes: '2026-10', v });
  const t = db('tecPatio');
  await assertSucceeds(getDoc(doc(t, 'semanas', SEM)), 'lê as Atividades do Pátio');
  await assertSucceeds(setDoc(doc(t, 'aprov', SEM), ap('RECEBIMENTO'), { merge: true }));
  await assertSucceeds(setDoc(doc(t, 'aprov', SEM_PREP), ap('PREPARAÇÃO'), { merge: true }), 'qualquer área do Pátio');
  await assertSucceeds(setDoc(doc(t, 'aprov', SEM), ap('RECEBIMENTO', { 'REC-002|2': { s: 'D', c: 'P', mot: 'Não foi feita' } }), { merge: true }), 'devolve');
  await assertSucceeds(updateDoc(doc(t, 'semanas', SEM), { 's.REC-002': 'PPP____', 'm.REC-002|2': deleteField(), atualizadoPor: 'tecPatio' }), 'ao devolver, a célula volta a pendente');
  await assertFails(updateDoc(doc(t, 'semanas', SEM), { ev: { 'REC-002|2': 1 } }), 'não mexe em outros campos da semana');
  await assertFails(updateDoc(doc(t, 'semanas', SEM), { fp: {} }), 'não inclui fora da programação');
  await assertFails(setDoc(doc(t, 'aprov', SEM), ap('PREPARAÇÃO'), { merge: true }), 'não troca a área de um registro');
  await assertFails(setDoc(doc(t, 'b_aprov', SEM_B1), { area: 'BATERIA 1', mes: '2026-10', v: {} }, { merge: true }), 'sem o escopo Bateria não aprova a Bateria');
  await assertFails(deleteDoc(doc(t, 'aprov', SEM)), 'não apaga aprovação');
  await assertSucceeds(setDoc(doc(db('tecBat'), 'b_aprov', SEM_B1), { area: 'BATERIA 1', mes: '2026-10', v: { 'B1-001|2': { s: 'A', c: 'R' } } }, { merge: true }));
  await assertFails(setDoc(doc(db('tecBat'), 'aprov', SEM), ap('RECEBIMENTO'), { merge: true }), 'sem o escopo Pátio não aprova o Pátio');
});

// ---------------- perfil Administrativo ----------------
test('perfil Administrativo: vê as Atividades sem apontar; edita Frequência e férias; não entra na Administração do sistema', async () => {
  await prepAdm();
  const d = db('admv');
  await assertSucceeds(getDoc(doc(d, 'semanas', SEM)));
  await assertFails(updateDoc(doc(d, 'semanas', SEM), { s: { 'REC-001': 'R______' } }));
  await assertSucceeds(updateDoc(doc(d, 'freqcomp', 'patio|2026-10'), { grupos: [{ nome: 'G', pessoas: [] }] }));
  await assertSucceeds(setDoc(doc(d, 'ferias', 'fa1'), { nome: 'PESSOA X', inicio: null }));
  await assertSucceeds(setDoc(doc(db('admvSo'), 'ferias', 'fa2'), { nome: 'PESSOA Y', inicio: null }), 'o perfil já traz Frequência e férias, mesmo sem marcar');
  await assertFails(getDoc(doc(d, 'sistema', 'uso')));
  await assertFails(getDoc(doc(d, 'seeds', 'seed-ferias')));
  await assertFails(setDoc(doc(d, 'config', 'sistema'), { rotas: [] }));
  await assertFails(updateDoc(doc(d, 'usuarios', 'admv'), { papel: 'admin' }));
});
test('perfil Administrativo: fichas de todas as áreas, registra ocorrência e colhe assinatura; grava o cadastro pelo RH, sem apagar', async () => {
  const d = db('admv');
  await assertSucceeds(getDocs(collection(d, 'gcolab')));
  await assertSucceeds(getDocs(collection(d, 'gocorr')));
  await assertSucceeds(setDoc(doc(d, 'gocorr', 'adm-oc1'), { area: 'PREPARAÇÃO', status: 'pendente', desc: 'Atestado', criadoPor: 'admv', recolhe: '' }));
  await assertFails(setDoc(doc(d, 'gocorr', 'adm-oc2'), { area: 'PREPARAÇÃO', status: 'pendente', desc: 'Atestado', criadoPor: 'outro' }));
  await assertSucceeds(updateDoc(doc(d, 'gocorr', 'pre1'), { recolhe: 'ASSISTENTE ADM' }));
  await assertSucceeds(setDoc(doc(d, 'gassin', 'adm-as1'), { area: 'BATERIA 1', por: 'admv', metodo: 'tela' }));
  // tem o RH · Administrativo: grava o cadastro (RH › Colaboradores), mas não apaga a ficha
  await assertSucceeds(setDoc(doc(d, 'gcolab', 'RECEBIMENTO'), { itens: [{ mat: 'REC', nome: 'Pessoa RECEBIMENTO' }] }));
  await assertFails(deleteDoc(doc(d, 'gcolab', 'RECEBIMENTO')));
  await assertFails(deleteDoc(doc(d, 'gocorr', 'rec1')));
  await assertFails(setDoc(doc(db('admvSo'), 'gocorr', 'adm-oc3'), { area: 'PREPARAÇÃO', status: 'pendente', desc: 'Atestado', criadoPor: 'admvSo' }), 'sem o Efetivo marcado não registra ocorrência');
});

test('Coleções de telas que saíram (ações, tratativas, apresentação, DDS, Meu painel): só o administrador lê e apaga; ninguém grava', async () => {
  await env.withSecurityRulesDisabled(async ctx => {
    const f = ctx.firestore();
    for (const c of ['acoes', 'b_acoes', 's_acoes', 'tratativas', 'apres', 'b_apres', 's_apres', 'apub', 'aresp', 'segdds']) await setDoc0(doc(f, c, 'x1'), { area: 'RECEBIMENTO', por: 'sup' });
    await setDoc0(doc(f, 'painel', 'liderRec', 'tasks', 't1'), { title: 'Medição' });
  });
  for (const c of ['acoes', 'b_acoes', 's_acoes', 'tratativas', 'apres', 'b_apres', 's_apres', 'apub', 'aresp', 'segdds']) {
    await assertSucceeds(getDoc(doc(db('admin'), c, 'x1')), c + ': o administrador lê');
    await assertFails(getDoc(doc(db('sup'), c, 'x1')), c + ': ninguém mais lê');
    await assertFails(getDoc(doc(db(null), c, 'x1')), c + ': sem login não lê');
    await assertFails(setDoc(doc(db('sup'), c, 'x2'), { area: 'RECEBIMENTO', por: 'sup' }), c + ': ninguém grava');
    await assertFails(setDoc(doc(db('admin'), c, 'x2'), { area: 'RECEBIMENTO', por: 'admin' }), c + ': nem o administrador grava');
    await assertSucceeds(deleteDoc(doc(db('admin'), c, 'x1')), c + ': o administrador apaga');
  }
  await assertFails(getDoc(doc(db('liderRec'), 'painel', 'liderRec', 'tasks', 't1')), 'Meu painel: nem a própria pessoa lê mais');
  await assertSucceeds(getDoc(doc(db('admin'), 'painel', 'liderRec', 'tasks', 't1')));
  await assertFails(setDoc(doc(db('admin'), 'painel', 'liderRec', 'tasks', 't2'), { title: 'x' }));
});


// ---------------- fase 2: o perfil de cada módulo vale nas regras ----------------
test('perfil por módulo: líder na Operação aponta e lança a presença; como leitor na Gestão não grava o plano nem cria ações', async () => {
  const d = db('opLiderGeLeitor');
  await assertSucceeds(getDoc(doc(d, 'semanas', SEM)));
  await assertSucceeds(updateDoc(doc(d, 'semanas', SEM), { s: { 'REC-001': 'R______' } }));
  await assertFails(updateDoc(doc(d, 'semanas', SEM_PREP), { s: { 'PRE-001': 'R______' } }), 'fora da área');
  await assertSucceeds(setDoc(doc(d, 'situacao', '2026-10'), { v: { 'C001|2026-10-09': 'FT' } }, { merge: true }));
  await assertFails(setDoc(doc(d, 'plano', 'RECEBIMENTO'), { itens: [] }), 'leitor na Gestão não grava o plano');
  await assertFails(setDoc(doc(d, 'aprov', SEM), { area: 'RECEBIMENTO', mes: '2026-10', v: {} }, { merge: true }), 'líder não aprova');
  await assertFails(getDoc(doc(d, 'gcolab', 'RECEBIMENTO')), 'Gestão sem as Fichas');
  await assertFails(getDoc(doc(d, 'b_semanas', SEM_B1)), 'sem o escopo Bateria');
});
test('perfil por módulo: o papel antigo (o mais alto) não vale mais quando há acesso por módulo', async () => {
  const d = db('opLiderGeSup'); // papel antigo supervisor, mas Operação · Líder
  await assertFails(setDoc(doc(d, 'aprov', SEM), { area: 'RECEBIMENTO', mes: '2026-10', v: {} }, { merge: true }), 'aprovar é da Operação · Supervisor');
  await assertSucceeds(updateDoc(doc(d, 'semanas', SEM), { s: { 'REC-002': 'R______' } }));
  await assertFails(updateDoc(doc(d, 'semanas', SEM_PREP), { s: { 'PRE-002': 'R______' } }), 'a 2ª área é só do supervisor; na Operação é líder');
  await assertFails(setDoc(doc(db('admModSemGestor'), 'plano', 'RECEBIMENTO'), { itens: [] }), 'Dos módulos sem ser Gestor da Gestão');
  await assertFails(getDoc(doc(db('admModSemGestor'), 'seeds', 'seed')));
});
test('só RH: lê e grava a frequência e as férias; não lê as semanas nem o plano', async () => {
  const d = db('rhSo');
  await assertSucceeds(getDoc(doc(d, 'freqcomp', 'patio|2026-10')));
  await assertSucceeds(updateDoc(doc(d, 'freqcomp', 'patio|2026-10'), { grupos: [] }));
  await assertSucceeds(setDoc(doc(d, 'ferias', 'rh1'), { nome: 'X', inicio: '2026-11-01', termino: '2026-11-30' }));
  await assertSucceeds(setDoc(doc(d, 'situacao', '2026-10'), { v: { 'C001|2026-10-10': 'AT' } }, { merge: true }), 'a Frequência grava a presença de quem está nas Atividades');
  await assertSucceeds(getDoc(doc(d, 'eqlanc', 'l1')), 'hora extra da Operação na folha');
  for (const [c, id] of [['semanas', SEM], ['plano', 'RECEBIMENTO'], ['gestao', 'colaboradores']]) await assertFails(getDoc(doc(d, c, id)), `RH não lê ${c}`);
  await assertSucceeds(getDocs(collection(db('rhLeitorNovo'), 'ferias')));
  await assertFails(setDoc(doc(db('rhLeitorNovo'), 'ferias', 'rh2'), { nome: 'Y' }), 'RH somente leitura não grava');
  await assertFails(setDoc(doc(db('rhLeitorNovo'), 'situacao', '2026-10'), { v: { 'C001|2026-10-11': 'AT' } }, { merge: true }));
});
// RH › Colaboradores, formulário completo (2026-12-02): o RH · Administrativo muda área de atuação, rota, regime e
// Equipamentos como o administrador. Lê as rotas (config/sistema) e grava as pessoas das Atividades e os operadores.
test('RH · Administrativo: formulário completo de Colaboradores (rotas, Atividades e operadores); somente leitura não', async () => {
  const d = db('rhSo');
  for (const [c, id] of [['config', 'sistema'], ['s_config', 'sistema'], ['eq', 'cadastro'], ['eq', 'config']]) await assertSucceeds(getDoc(doc(d, c, id)), `RH lê ${c}/${id}`);
  await assertSucceeds(setDoc(doc(d, 'colaboradores', 'RECEBIMENTO'), { itens: [{ id: 'C001', nome: 'X', area: 'RECEBIMENTO', rota: 'R1' }], maiorId: 1 }));
  await assertSucceeds(setDoc(doc(d, 'colaboradores', 'RECEBIMENTO'), { itens: [] }), 'volta como estava');
  await assertSucceeds(setDoc(doc(d, 'b_colaboradores', 'BATERIA 1'), { itens: [], maiorId: 0 }));
  await assertSucceeds(setDoc(doc(d, 's_colaboradores', 'SINTER'), { itens: [], maiorId: 0 }));
  await assertSucceeds(setDoc(doc(d, 'eq', 'cadastro'), { operadores: [{ nome: 'X', mat: '1' }] }, { merge: true }), 'só os operadores');
  await assertSucceeds(setDoc(doc(d, 'eq', 'cadastro'), { operadores: [] }, { merge: true }), 'volta como estava');
  await assertFails(setDoc(doc(d, 'eq', 'cadastro'), { frota: [] }, { merge: true }), 'a frota não é do RH');
  await assertFails(setDoc(doc(d, 'eq', 'config'), { turnos: {} }, { merge: true }), 'a configuração dos Equipamentos não é do RH');
  await assertFails(updateDoc(doc(d, 'config', 'sistema'), { rotas: [] }), 'as rotas continuam com a administração');
  await assertFails(setDoc(doc(d, 'plano', 'RECEBIMENTO'), { itens: [] }));
  await assertSucceeds(setDoc(doc(d, 'gcolab', 'GERAL'), { itens: [{ mat: 'GER', nome: 'Pessoa GERAL' }] }), 'muda a ficha de área (sai de um documento)');
  await assertSucceeds(setDoc(doc(d, 'gcolab', 'RECEBIMENTO'), { itens: [{ mat: 'REC', nome: 'Pessoa RECEBIMENTO' }] }), '...e entra no outro');
  // horas extras (horas por dia e limite) e "Quem abriu" (2026-12-02)
  await assertSucceeds(updateDoc(doc(d, 'config', 'sistema'), { he: { ciclo: 12, adm: 8, limite: 0 } }));
  await assertSucceeds(updateDoc(doc(d, 's_config', 'sistema'), { he: { ciclo: 12, adm: 8, limite: 0 } }));
  await assertFails(updateDoc(doc(d, 'config', 'sistema'), { he: { ciclo: 12 }, rotas: [{ area: 'X', rota: 'Y' }] }), 'junto com as rotas, não');
  await assertSucceeds(getDocs(query(collection(d, 'acessosFicha'), where('mat', '==', 'REC'))));
  await assertFails(deleteDoc(doc(d, 'acessosFicha', 'x1')), 'apagar o registro continua só com o administrador');
  const l = db('rhLeitorNovo');
  await assertFails(getDoc(doc(l, 'config', 'sistema')), 'RH somente leitura não lê as rotas');
  await assertFails(updateDoc(doc(l, 'config', 'sistema'), { he: { ciclo: 10 } }));
  await assertFails(getDocs(query(collection(l, 'acessosFicha'), where('mat', '==', 'REC'))));
  await assertFails(setDoc(doc(l, 'colaboradores', 'RECEBIMENTO'), { itens: [], maiorId: 0 }));
  await assertFails(setDoc(doc(l, 'eq', 'cadastro'), { operadores: [] }, { merge: true }));
  await assertFails(setDoc(doc(l, 'gcolab', 'GERAL'), { itens: [] }));
});
test('Administração Dos módulos: Gestor da Gestão cuida do plano, das rotas e das escalas do escopo; usuários e perfis não', async () => {
  const d = db('admModulo');
  await assertSucceeds(setDoc(doc(d, 'plano', 'RECEBIMENTO'), { itens: [] }));
  await assertSucceeds(updateDoc(doc(d, 'config', 'sistema'), { rotas: [] }));
  await assertSucceeds(updateDoc(doc(d, 'config', 'escalas'), { regimes: [] }));
  await assertSucceeds(getDoc(doc(d, 'seeds', 'seed')));
  await assertFails(setDoc(doc(d, 'b_plano', 'BATERIA 1'), { itens: [] }), 'sem o escopo Bateria');
  await assertFails(setDoc(doc(d, 'situacao', '2026-10'), { v: { 'C001|2026-10-12': 'FT' } }, { merge: true }), 'sem a Operação não lança a presença');
  await assertFails(setDoc(doc(d, 'aprov', SEM), { area: 'RECEBIMENTO', mes: '2026-10', v: {} }, { merge: true }), 'nem aprova');
  await assertFails(setDoc(doc(d, 'usuarios', 'novo3'), { papel: 'lider', nome: 'x', login: 'x' }));
  await assertFails(setDoc(doc(d, 'config', 'permissoes'), { x: 2 }));
});
test('Equipamentos por módulo: a Operação lança; a Gestão lê e só lança a Avaliação mensal', async () => {
  await assertSucceeds(setDoc(doc(db('eqOpLider'), 'eqlanc', 'mx1'), LANC('eqOpLider')));
  await assertSucceeds(getDoc(doc(db('eqGeLeitor'), 'eqlanc', 'l1')));
  await assertSucceeds(getDoc(doc(db('eqGeLeitor'), 'eq', 'cadastro')));
  await assertFails(setDoc(doc(db('eqGeLeitor'), 'eqlanc', 'mx2'), LANC('eqGeLeitor')));
  await assertFails(setDoc(doc(db('eqGeLeitor'), 'eqaval', '2026-10'), { itens: { OP: { s5: 1 } } }));
  await assertSucceeds(setDoc(doc(db('eqGeSup'), 'eqaval', '2026-10'), { itens: { OP: { s5: 1 } } }, { merge: true }));
  await assertFails(setDoc(doc(db('eqGeSup'), 'eqaval', '2026-11'), { x: 1 }), 'avaliação só com itens');
  await assertFails(setDoc(doc(db('eqGeSup'), 'eqlanc', 'mx3'), LANC('eqGeSup')), 'a Gestão não lança na Operação');
  await assertFails(getDoc(doc(db('eqGeSup'), 'semanas', SEM)), 'escopo só Equipamentos');
});
// Equipamentos (S5): quem lançou, o supervisor para cima e o administrador alteram e apagam; os outros líderes só mudam
// o status e fecham horário/troca no lançamento e liberam/substituem a parada. por e em não mudam depois.
test('Equipamentos: lançamento, parada e inspeção de outra pessoa: o líder só faz o que a operação do dia pede', async () => {
  const L1 = db('eqOpLider'), L2 = db('eqOpLider2'), S = db('eqOpSup');
  await assertSucceeds(setDoc(doc(L1, 'eqlanc', 'aut1'), LANC('eqOpLider')));
  await assertSucceeds(setDoc(doc(L1, 'eqpar', 'aut1'), PAR('eqOpLider')));
  await assertSucceeds(setDoc(doc(L1, 'eqinsp', 'aut1'), INSP('eqOpLider')));
  // o autor altera e apaga o que é dele
  await assertSucceeds(updateDoc(doc(L1, 'eqlanc', 'aut1'), { op: 'OUTRO OPERADOR', he: 2, heOrigem: 'DIKMA', ...AT }));
  // outro líder: status, fim e troca no lançamento; fim, substituição na parada
  await assertSucceeds(updateDoc(doc(L2, 'eqlanc', 'aut1'), { status: 'FALTA', ...AT }), 'outro líder muda o status');
  await assertSucceeds(updateDoc(doc(L2, 'eqlanc', 'aut1'), { fim: '14:00', trocaPara: 'CB-02', ...AT }), 'outro líder fecha a troca');
  await assertSucceeds(updateDoc(doc(L2, 'eqpar', 'aut1'), { fim: '11:30' }), 'outro líder libera a parada');
  await assertSucceeds(updateDoc(doc(L2, 'eqpar', 'aut1'), { subst: 'CB-02', lancSub: 'x1' }), 'outro líder substitui');
  await assertFails(updateDoc(doc(L2, 'eqlanc', 'aut1'), { op: 'TERCEIRO', ...AT }), 'outro líder não troca o operador');
  await assertFails(updateDoc(doc(L2, 'eqlanc', 'aut1'), { he: 5, ...AT }), 'outro líder não lança hora extra no registro dos outros');
  await assertFails(updateDoc(doc(L2, 'eqlanc', 'aut1'), { data: '2026-10-21', mes: '2026-10', ...AT }), 'nem a data');
  await assertFails(updateDoc(doc(L2, 'eqpar', 'aut1'), { causa: 'OUTRA' }), 'nem a causa da parada');
  await assertFails(updateDoc(doc(L2, 'eqinsp', 'aut1'), { obs: 'mudou' }), 'nem a inspeção');
  for (const c of ['eqlanc', 'eqpar', 'eqinsp']) await assertFails(deleteDoc(doc(L2, c, 'aut1')), `outro líder não apaga ${c}`);
  // ninguém muda o autor nem a hora do lançamento
  await assertFails(updateDoc(doc(L1, 'eqlanc', 'aut1'), { por: 'eqOpLider2', ...AT }), 'o autor não passa o registro para outro');
  await assertFails(updateDoc(doc(S, 'eqlanc', 'aut1'), { em: serverTimestamp(), ...AT }), 'nem o supervisor muda a hora do lançamento');
  // supervisor e administrador alteram e apagam de qualquer pessoa
  await assertSucceeds(updateDoc(doc(S, 'eqlanc', 'aut1'), { op: 'CORRIGIDO', obs: 'acerto', ...AT }));
  await assertSucceeds(updateDoc(doc(S, 'eqinsp', 'aut1'), { obs: 'acerto' }));
  await assertSucceeds(deleteDoc(doc(S, 'eqinsp', 'aut1')));
  await assertSucceeds(deleteDoc(doc(db('admin'), 'eqpar', 'aut1')));
  // excluir no sistema marca apagado (os outros aparelhos ficam sabendo): só quem pode apagar
  await assertFails(updateDoc(doc(L2, 'eqlanc', 'aut1'), { apagado: true, ...AT }), 'outro líder não marca como apagado');
  await assertFails(updateDoc(doc(L1, 'eqlanc', 'aut1'), { obs: 'sem marca' }), 'alteração sem a hora do servidor');
  await assertFails(updateDoc(doc(L1, 'eqlanc', 'aut1'), { obs: 'hora do aparelho', atualizadoEm: Timestamp.now() }), 'com hora do aparelho');
  await assertFails(updateDoc(doc(L1, 'eqlanc', 'aut1'), { apagado: 'sim', ...AT }), 'apagado só sim ou não');
  await assertSucceeds(updateDoc(doc(L1, 'eqlanc', 'aut1'), { apagado: true, ...AT }), 'o autor marca o dele como apagado');
  await assertSucceeds(deleteDoc(doc(L1, 'eqlanc', 'aut1')), 'o autor apaga o dele');
  const { atualizadoEm: _a, ...semMarca } = LANC('eqOpLider');
  await assertFails(setDoc(doc(L1, 'eqlanc', 'aut5'), semMarca), 'lançamento novo sem atualizadoEm');
  // criar só em nome próprio e com a hora do servidor
  await assertFails(setDoc(doc(L1, 'eqlanc', 'aut2'), LANC('eqOpLider2')), 'em nome de outra pessoa');
  await assertFails(setDoc(doc(L1, 'eqlanc', 'aut3'), { ...LANC('eqOpLider'), em: Timestamp.now() }), 'com hora do aparelho');
  const { por: _p, ...semAutor } = LANC('eqOpLider');
  await assertFails(setDoc(doc(L1, 'eqlanc', 'aut4'), semAutor), 'sem autor');
});
test('Equipamentos: formato e tamanho dos lançamentos, paradas e inspeções', async () => {
  const L1 = db('eqOpLider');
  const ruins = [
    ['eqlanc', { data: undefined }, 'sem data'], ['eqlanc', { data: '20/10/2026', mes: '2026-10' }, 'data fora do formato'],
    ['eqlanc', { mes: '2026-11' }, 'mês diferente da data'], ['eqlanc', { eq: '' }, 'sem equipamento'], ['eqlanc', { eq: 'X'.repeat(31) }, 'equipamento grande demais'],
    ['eqlanc', { obs: 'x'.repeat(501) }, 'observação grande demais'], ['eqlanc', { he: 30 }, 'hora extra acima de 24 h'], ['eqlanc', { he: '2' }, 'hora extra em texto'],
    ['eqlanc', { ini: '7h' }, 'hora fora do formato'], ['eqlanc', { op: ['A'] }, 'operador que não é texto'],
    ['eqpar', { desc: 'x'.repeat(501) }, 'descrição da parada grande demais'], ['eqpar', { fim: 'amanhã' }, 'liberação fora do formato'],
    ['eqinsp', { itens: 'tudo ok' }, 'itens que não são lista de itens'], ['eqinsp', { p5s: 200 }, 'nota fora da faixa']
  ];
  const base = { eqlanc: LANC, eqpar: PAR, eqinsp: INSP };
  let i = 0;
  const sem = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
  for (const [c, extra, msg] of ruins) await assertFails(setDoc(doc(L1, c, 'ruim' + i++), sem({ ...base[c]('eqOpLider'), ...extra })), msg);
  const lixo = { ...LANC('eqOpLider') }; for (let k = 0; k < 40; k++) lixo['c' + k] = k;
  await assertFails(setDoc(doc(L1, 'eqlanc', 'ruimMuitos'), lixo), 'campos demais');
  await assertSucceeds(setDoc(doc(L1, 'eqlanc', 'bom1'), LANC('eqOpLider')));
  await assertFails(updateDoc(doc(L1, 'eqlanc', 'bom1'), { obs: 'x'.repeat(600), ...AT }), 'alteração também confere o tamanho');
  await assertSucceeds(updateDoc(doc(L1, 'eqlanc', 'bom1'), { fim: null, ini: '7:05', ...AT }));
  // registro antigo (de antes dos limites) continua podendo ser alterado nos outros campos
  await env.withSecurityRulesDisabled(async ctx => { await setDoc(doc(ctx.firestore(), 'eqlanc', 'antigo1'), { ...LANC('eqOpLider'), em: Timestamp.now(), obs: 'x'.repeat(900) }); });
  await assertSucceeds(updateDoc(doc(L1, 'eqlanc', 'antigo1'), { status: 'FALTA', ...AT }));
});
test('Presença, cadastro, folha, férias e treinamentos: só os campos e tamanhos esperados', async () => {
  const lider = db('liderRec'), adm = db('admAn'), sg = db('segReg');
  // presença do mês: v, cob, he, hed, jus, ck (mapas)
  await assertSucceeds(setDoc(doc(lider, 'situacao', '2026-10'), { jus: { 'C001|2026-10-02': 'Atestado' } }, { merge: true }));
  await assertFails(setDoc(doc(lider, 'situacao', '2026-10'), { lixo: 'x' }, { merge: true }), 'campo que não existe na presença');
  await assertFails(setDoc(doc(lider, 'situacao', '2026-10'), { v: 'FT' }, { merge: true }), 'presença que não é mapa');
  // cadastro das Atividades e fichas
  await assertSucceeds(setDoc(doc(db('admin'), 'colaboradores', 'PREPARAÇÃO'), { itens: [{ id: 'C900', nome: 'X' }], maiorId: 900 }));
  await assertFails(setDoc(doc(db('admin'), 'colaboradores', 'PREPARAÇÃO'), { itens: 'X', maiorId: 900 }), 'lista que não é lista');
  await assertFails(setDoc(doc(db('admin'), 'colaboradores', 'PREPARAÇÃO'), { itens: [], extra: 1 }), 'campo a mais no cadastro');
  await assertFails(setDoc(doc(db('admin'), 'gcolab', 'GERAL'), { itens: [], extra: 1 }), 'campo a mais nas fichas');
  await assertSucceeds(setDoc(doc(db('admin'), 'gcolab', 'GERAL'), { itens: [{ mat: 'GER', nome: 'Pessoa GERAL' }] }));
  // folha de frequência: id = conj|competência
  await assertSucceeds(setDoc(doc(adm, 'freqcomp', 'bateria|2026-11'), { conj: 'bateria', competencia: '2026-11', ini: '2026-10-16', fim: '2026-11-15', grupos: [], d: {} }));
  await assertFails(setDoc(doc(adm, 'freqcomp', 'bateria|2026-12'), { conj: 'patio', competencia: '2026-12', grupos: [], d: {} }), 'id diferente do conjunto');
  await assertFails(setDoc(doc(adm, 'freqcomp', 'patio|2026-13x'), { conj: 'patio', competencia: '2026-13x', grupos: [] }), 'competência fora do formato');
  await assertFails(updateDoc(doc(adm, 'freqcomp', 'bateria|2026-11'), { conj: 'patio' }), 'não muda o conjunto');
  await assertFails(updateDoc(doc(adm, 'freqcomp', 'bateria|2026-11'), { grupos: 'G' }), 'grupos que não é lista');
  await assertSucceeds(updateDoc(doc(adm, 'freqcomp', 'bateria|2026-11'), new FieldPath('d', 'B001', '2026-10-20'), 'FT', 'atualizadoEm', serverTimestamp()));
  // férias
  await assertSucceeds(setDoc(doc(adm, 'ferias', 'fv1'), { nome: 'PESSOA', mat: 1234, inicio: '2026-12-01', dias: 30, termino: '2026-12-30' }));
  await assertFails(setDoc(doc(adm, 'ferias', 'fv2'), { nome: '', inicio: '2026-12-01' }), 'férias sem nome');
  await assertFails(setDoc(doc(adm, 'ferias', 'fv3'), { nome: 'PESSOA', inicio: '01/12/2026' }), 'data fora do formato');
  await assertFails(updateDoc(doc(adm, 'ferias', 'fv1'), { dias: 500 }), 'dias demais');
  // treinamentos
  await assertSucceeds(setDoc(doc(sg, 'treinos', 'tv1'), { nome: 'PESSOA', tipo: 'NR-35', realizado: '2026-01-10', validade: '2028-01-10', na: false }));
  await assertFails(setDoc(doc(sg, 'treinos', 'tv2'), { nome: 'PESSOA', tipo: 'NR-35', validade: 'nunca' }), 'validade fora do formato');
  await assertFails(setDoc(doc(sg, 'treinos', 'tv3'), { nome: 'PESSOA', tipo: '' }), 'sem tipo');
  await assertFails(updateDoc(doc(sg, 'treinos', 'tv1'), { obs: 'x'.repeat(501) }), 'observação grande demais');
});
test('bloqueado com acesso por módulo guardado: não lê nem grava nada', async () => {
  for (const [c, id] of [['semanas', SEM], ['config', 'sistema'], ['eq', 'cadastro'], ['gcolab', 'RECEBIMENTO'], ['freqcomp', 'patio|2026-10'], ['usuarios', 'liderRec']]) await assertFails(getDoc(doc(db('bloqNovo'), c, id)));
  await assertFails(setDoc(doc(db('bloqNovo'), 'plano', 'RECEBIMENTO'), { itens: [] }));
  await assertFails(setDoc(doc(db('bloqNovo'), 'usuarios', 'novo4'), { papel: 'admin', nome: 'x', login: 'x' }));
});

// ---------------- Segurança (fase 3): interações, anomalias e fotos ----------------
// Registros de exemplo (gravados sem regras): i = interação, a = anomalia. segReg é o autor do Pátio; segReg2, da Bateria.
const SEG_BASE = { data: '2026-11-02', mes: '2026-11', local: 'CORREIA C1', mat: '123', fotos: [], minis: [], porNome: 'X' };
const INTER_X = { tipoAtiv: 'ROTINA', risco: '', desvios: ['EPI'], desvioOutro: '', desc: 'd', acao: 'a', resp: 'Fulano' };
const ANOM_X = { hora: '08:30', regime: 'ADM', desc: 'd', conseq: 'c', acao: 'a', causas: 'c', sugest: 's', comunic: 'Fulano', status: 'aberta' };
const CARTAO_X = { data: '2026-11-02', mes: '2026-11', faltou: ['O AMBIENTE ESTÁ SEGURO?'], motivo: 'm', comoSeguro: 'c', comunic: 'FULANO', mat: '123', fotos: [], minis: [], porNome: 'X', status: 'pendente' };
const PAT = { area: 'PÁTIO DE CARVÃO', conj: 'patio' }, BAT = { area: 'BATERIA', conj: 'bateria' };
async function semearSeguranca(d) {
  const agora = Timestamp.now(), velho = Timestamp.fromMillis(Date.now() - 2 * 864e5);
  await setDoc(doc(d, 'seginter', 'i1'), { ...SEG_BASE, ...INTER_X, ...PAT, por: 'segReg', em: agora });
  await setDoc(doc(d, 'seginter', 'i2'), { ...SEG_BASE, ...INTER_X, ...BAT, por: 'segReg2', em: agora });
  await setDoc(doc(d, 'seginter', 'i3'), { ...SEG_BASE, ...INTER_X, ...PAT, por: 'segReg', em: velho });
  await setDoc(doc(d, 'seganom', 'a1'), { ...SEG_BASE, ...ANOM_X, ...PAT, por: 'segReg', em: agora });
  await setDoc(doc(d, 'seganom', 'a2'), { ...SEG_BASE, ...ANOM_X, ...BAT, por: 'segReg2', em: agora });
  await setDoc(doc(d, 'seganom', 'a3'), { ...SEG_BASE, ...ANOM_X, ...PAT, por: 'segReg', em: velho });
  await setDoc(doc(d, 'seganom', 'a4'), { ...SEG_BASE, ...ANOM_X, ...PAT, por: 'segReg', em: agora, status: 'tratamento', trat: { resp: 'Fulano', respUid: '', prazo: '2026-11-10', coment: '', fotoDepois: '', miniDepois: '', hist: [] }, conclEm: '' });
  await setDoc(doc(d, 'segcartao', 'c1'), { ...CARTAO_X, ...PAT, por: 'segReg', em: agora });
  await setDoc(doc(d, 'segcartao', 'c2'), { ...CARTAO_X, ...BAT, por: 'segReg2', em: agora });
  await setDoc(doc(d, 'segcartao', 'c3'), { ...CARTAO_X, ...PAT, por: 'segReg', em: velho });
  await setDoc(doc(d, 'segfotos', 'f1'), { reg: 'a1', col: 'seganom', tipo: 'antes', autor: 'segReg', por: 'segReg', conj: 'patio', area: 'PÁTIO DE CARVÃO', mes: '2026-11', mini: 'm', dados: 'd', ordem: 0 });
  await setDoc(doc(d, 'segfotos', 'f2'), { reg: 'a2', col: 'seganom', tipo: 'antes', autor: 'segReg2', por: 'segReg2', conj: 'bateria', area: 'BATERIA', mes: '2026-11', mini: 'm', dados: 'd', ordem: 0 });
}
const novaInter = (por, extra = {}) => ({ ...SEG_BASE, ...INTER_X, ...PAT, por, em: serverTimestamp(), ...extra });
const novaAnom = (por, extra = {}) => ({ ...SEG_BASE, ...ANOM_X, ...PAT, por, em: serverTimestamp(), ...extra });
const acomp = (uid, status, t = {}) => ({ status, trat: { resp: 'Fulano', respUid: uid, prazo: '2026-11-10', coment: 'em andamento', fotoDepois: '', miniDepois: '', hist: [{ em: '2026-11-03T10:00:00.000Z', por: uid, nome: 'X', t: 'Situação' }], ...t }, conclEm: status === 'concluida' ? '2026-11-03T10:00:00.000Z' : '', atualizadoEm: serverTimestamp(), atualizadoPor: uid });
const qSeg = (uid, col, ...f) => getDocs(query(collection(db(uid), col), where('mes', '==', '2026-11'), ...f));

test('Segurança: só registra quem tem registra, trata ou gestor, em nome próprio e com as perguntas obrigatórias', async () => {
  await assertSucceeds(setDoc(doc(db('segReg'), 'seginter', 'n1'), novaInter('segReg')));
  await assertSucceeds(setDoc(doc(db('segTrata'), 'seganom', 'n2'), novaAnom('segTrata')));
  await assertSucceeds(setDoc(doc(db('segGestor'), 'seginter', 'n3'), novaInter('segGestor', BAT)));
  await assertSucceeds(setDoc(doc(db('admin'), 'seganom', 'n4'), novaAnom('admin')));
  await assertFails(setDoc(doc(db('segReg'), 'seginter', 'n5'), novaInter('segReg2')), 'não registra em nome de outra pessoa');
  await assertFails(setDoc(doc(db('segLeitor'), 'seginter', 'n6'), novaInter('segLeitor')), 'somente leitura não registra');
  await assertFails(setDoc(doc(db('supPatio'), 'seganom', 'n7'), novaAnom('supPatio')), 'supervisor da área sem perfil na Segurança não registra');
  await assertFails(setDoc(doc(db('liderRec'), 'seginter', 'n8'), novaInter('liderRec')), 'sem a Segurança');
  await assertFails(setDoc(doc(db('bloqNovo'), 'seginter', 'n9'), novaInter('bloqNovo')));
  await assertFails(setDoc(doc(db('segReg'), 'seginter', 'n10'), novaInter('segReg', { resp: '' })), 'RESPONSÁVEL é obrigatório');
  await assertFails(setDoc(doc(db('segReg'), 'seginter', 'n11'), novaInter('segReg', { mat: '' })), 'MATRÍCULA é obrigatória');
  await assertFails(setDoc(doc(db('segReg'), 'seganom', 'n12'), novaAnom('segReg', { causas: '' })), 'POSSÍVEIS CAUSAS é obrigatória');
  await assertFails(setDoc(doc(db('segReg'), 'seganom', 'n13'), novaAnom('segReg', { hora: '' })), 'HORA é obrigatória');
  await assertFails(setDoc(doc(db('segReg'), 'seginter', 'n14'), novaInter('segReg', { desc: 'x'.repeat(3001) })), 'texto longo demais');
  await assertFails(setDoc(doc(db('segReg'), 'seginter', 'n15'), novaInter('segReg', { mes: '2026-10' })), 'mês diferente da data');
  await assertFails(setDoc(doc(db('segReg'), 'seganom', 'n16'), novaAnom('segReg', { status: 'concluida' })), 'anomalia nasce aberta');
  await assertFails(setDoc(doc(db('segReg'), 'seganom', 'n17'), novaAnom('segReg', { trat: { resp: 'eu' } })), 'quem registra não define o tratamento');
  await assertFails(setDoc(doc(db('segReg'), 'seginter', 'n18'), novaInter('segReg', { extra: 1 })), 'só os campos do formulário');
});
test('Segurança: registro com fotos num lote só; a foto segue o registro e tem limite de tamanho', async () => {
  const d = db('segReg'); const b = writeBatch(d);
  b.set(doc(d, 'seganom', 'nf1'), novaAnom('segReg', { fotos: ['ff1'], minis: ['m'] }));
  b.set(doc(d, 'segfotos', 'ff1'), { reg: 'nf1', col: 'seganom', tipo: 'antes', autor: 'segReg', por: 'segReg', conj: 'patio', area: 'PÁTIO DE CARVÃO', mes: '2026-11', mini: 'm', dados: 'd', ordem: 0, em: serverTimestamp() });
  await assertSucceeds(b.commit());
  const foto = (reg, extra = {}) => ({ reg, col: 'seganom', tipo: 'antes', autor: 'segReg', por: 'segReg', conj: 'patio', area: 'PÁTIO DE CARVÃO', mes: '2026-11', mini: 'm', dados: 'd', ordem: 1, ...extra });
  await assertSucceeds(setDoc(doc(d, 'segfotos', 'ff2'), foto('a1')));
  await assertFails(setDoc(doc(d, 'segfotos', 'ff3'), foto('a2', { conj: 'bateria' })), 'não põe foto no registro de outra pessoa');
  await assertFails(setDoc(doc(d, 'segfotos', 'ff4'), foto('a1', { dados: 'x'.repeat(700001) })), 'foto grande demais');
  await assertFails(setDoc(doc(d, 'segfotos', 'ff5'), foto('a1', { conj: 'bateria' })), 'conjunto diferente do registro');
  await assertFails(setDoc(doc(db('segLeitor'), 'segfotos', 'ff6'), foto('a1', { autor: 'segLeitor', por: 'segLeitor' })));
  await assertFails(updateDoc(doc(d, 'segfotos', 'ff2'), { dados: 'y' }), 'foto não muda');
  await assertFails(deleteDoc(doc(d, 'segfotos', 'ff2')), 'só o administrador apaga');
});
test('Segurança: quem só registra lê só os próprios registros e fotos; trata, gestor e leitura leem tudo', async () => {
  await assertSucceeds(getDoc(doc(db('segReg'), 'seginter', 'i1')));
  await assertFails(getDoc(doc(db('segReg'), 'seginter', 'i2')), 'registro de outra pessoa');
  await assertSucceeds(getDoc(doc(db('segReg'), 'seganom', 'a1')));
  await assertFails(getDoc(doc(db('segReg'), 'seganom', 'a2')));
  await assertSucceeds(qSeg('segReg', 'seganom', where('por', '==', 'segReg')));
  await assertSucceeds(getDocs(query(collection(db('segReg'), 'seganom'), where('status', '==', 'aberta'), where('por', '==', 'segReg'))));
  await assertFails(qSeg('segReg', 'seganom'), 'sem o filtro dos próprios, a lista é negada');
  await assertSucceeds(getDoc(doc(db('segReg'), 'segfotos', 'f1')));
  await assertFails(getDoc(doc(db('segReg'), 'segfotos', 'f2')));
  for (const u of ['segTrata', 'segGestor', 'segLeitor', 'admin']) {
    await assertSucceeds(qSeg(u, 'seginter'), u); await assertSucceeds(qSeg(u, 'seganom'), u);
    await assertSucceeds(getDoc(doc(db(u), 'segfotos', 'f2')), u);
  }
  for (const u of ['liderRec', 'coord', 'gestorP', 'admv', 'bloqNovo', 'rhSo']) await assertFails(getDoc(doc(db(u), 'seganom', 'a1')), u);
});
test('Segurança: o supervisor da área lê e trata as anomalias da área dele; as de outra área, não', async () => {
  await assertSucceeds(getDoc(doc(db('supPatio'), 'seganom', 'a1')));
  await assertSucceeds(getDoc(doc(db('supPatio'), 'seginter', 'i1')));
  await assertSucceeds(getDoc(doc(db('supPatio'), 'segfotos', 'f1')));
  await assertFails(getDoc(doc(db('supPatio'), 'seganom', 'a2')), 'Bateria não é a área dele');
  await assertSucceeds(qSeg('supPatio', 'seganom', where('conj', '==', 'patio')));
  await assertFails(qSeg('supPatio', 'seganom', where('conj', '==', 'bateria')));
  await assertSucceeds(getDoc(doc(db('supBat'), 'seganom', 'a2')));
  await assertFails(getDoc(doc(db('supBat'), 'seganom', 'a1')));
  await assertFails(getDoc(doc(db('supSemArea'), 'seganom', 'a1')), 'escopo Pátio, mas a área dele é da Bateria');
  await assertSucceeds(getDoc(doc(db('sup'), 'seganom', 'a2')), 'cadastro antigo: supervisor da Bateria 1 também');
  await assertSucceeds(updateDoc(doc(db('supPatio'), 'seganom', 'a1'), acomp('supPatio', 'aberta')), 'assume (define o responsável) sem mudar a situação');
  await assertFails(updateDoc(doc(db('supPatio'), 'seganom', 'a2'), acomp('supPatio', 'tratamento')), 'não trata a de outra área');
  await assertFails(updateDoc(doc(db('supPatio'), 'seganom', 'a1'), { desc: 'mudou' }), 'não muda o que foi registrado');
  const dbB = db('supBat'); // a mesma instância para o lote e as referências
  const b = writeBatch(dbB);
  b.set(doc(dbB, 'segfotos', 'fd1'), { reg: 'a2', col: 'seganom', tipo: 'depois', autor: 'segReg2', por: 'supBat', conj: 'bateria', area: 'BATERIA', mes: '2026-11', mini: 'm', dados: 'd', ordem: 0 });
  b.update(doc(dbB, 'seganom', 'a2'), acomp('supBat', 'concluida', { fotoDepois: 'fd1', miniDepois: 'm' }));
  await assertSucceeds(b.commit());
});
test('Várias áreas: o supervisor vale em todas as da lista (3ª área inclusive); o líder só na area', async () => {
  const fp = (pid, k) => ({ [`fp.${pid}|${k}`]: { por: 'x', nome: 'X', em: '2026-10-21' } });
  await assertSucceeds(updateDoc(doc(db('supVarias'), 'b_semanas', SEM_B1), { 's.B1-003': 'P______', ...fp('B1-003', 0) }), '3ª área (Bateria 1)');
  await assertSucceeds(updateDoc(doc(db('supVarias'), 'semanas', SEM_PREP), { 's.PRE-003': 'P______', ...fp('PRE-003', 0) }));
  await assertSucceeds(getDoc(doc(db('supVarias'), 'gcolab', 'BATERIA 1')), 'fichas da 3ª área');
  await assertFails(getDoc(doc(db('supVarias'), 'gcolab', 'OPERAÇÃO DE EQUIPAMENTOS')));
  await assertSucceeds(getDoc(doc(db('supVarias'), 'seganom', 'a2')), 'anomalia da Bateria pela 3ª área');
  await assertFails(getDoc(doc(db('liderComLista'), 'gcolab', 'PREPARAÇÃO')), 'líder: a lista não vale');
});
test('Segurança: acompanhamento só por quem trata, só nos campos do tratamento e concluir pede a foto do depois', async () => {
  await assertSucceeds(updateDoc(doc(db('segTrata'), 'seganom', 'a4'), acomp('segTrata', 'tratamento')));
  await assertFails(updateDoc(doc(db('segTrata'), 'seganom', 'a4'), acomp('segTrata', 'concluida')), 'sem a foto do depois');
  await assertSucceeds(updateDoc(doc(db('segGestor'), 'seganom', 'a4'), acomp('segGestor', 'concluida', { fotoDepois: 'fx', miniDepois: 'm' })));
  await assertFails(updateDoc(doc(db('segTrata'), 'seganom', 'a4'), { ...acomp('segTrata', 'tratamento'), local: 'OUTRO' }), 'não muda o registro');
  await assertFails(updateDoc(doc(db('segTrata'), 'seganom', 'a4'), acomp('segTrata', 'perdida')), 'situação inválida');
  for (const u of ['segReg', 'segLeitor', 'liderRec']) await assertFails(updateDoc(doc(db(u), 'seganom', 'a1'), acomp(u, 'tratamento')), u);
  await assertFails(deleteDoc(doc(db('segTrata'), 'seganom', 'a1')), 'só o administrador apaga');
  await assertSucceeds(deleteDoc(doc(db('admin'), 'seginter', 'i3')));
});
test('Segurança: o autor corrige o próprio registro por 24 h e a anomalia só enquanto está aberta', async () => {
  await assertSucceeds(updateDoc(doc(db('segReg'), 'seganom', 'a1'), { desc: 'corrigida', atualizadoEm: serverTimestamp() }));
  await assertSucceeds(updateDoc(doc(db('segReg'), 'seginter', 'i1'), { resp: 'Outro Nome', atualizadoEm: serverTimestamp() }));
  await assertFails(updateDoc(doc(db('segReg'), 'seganom', 'a3'), { desc: 'tarde demais' }), 'passou de 24 horas');
  await assertFails(updateDoc(doc(db('segReg'), 'seganom', 'a4'), { desc: 'já está em tratamento' }));
  await assertFails(updateDoc(doc(db('segReg2'), 'seganom', 'a1'), { desc: 'não é meu' }));
  await assertFails(updateDoc(doc(db('segReg'), 'seganom', 'a1'), { por: 'segReg2' }), 'autor não muda');
  await assertFails(updateDoc(doc(db('segReg'), 'seganom', 'a1'), { status: 'concluida' }), 'quem registra não trata');
});
test('Segurança · Cartão Amarelo: registra quem registra; valida o líder (supervisor da área) ou a segurança; o autor corrige enquanto pendente', async () => {
  const novo = (por, extra = {}) => ({ ...CARTAO_X, ...PAT, por, em: serverTimestamp(), ...extra });
  const validar = (uid, tipo = 'seg', extra = {}) => ({ status: 'validado', valid: { tipo, nome: 'VALIDADOR', mat: '999', uid, em: '2026-11-03T10:00:00.000Z' }, atualizadoEm: serverTimestamp(), atualizadoPor: uid, ...extra });
  await assertSucceeds(setDoc(doc(db('segReg'), 'segcartao', 'nc1'), novo('segReg')));
  await assertSucceeds(setDoc(doc(db('segReg'), 'segcartao', 'nc1b'), novo('segReg', { faltou: [], fotos: [] })), 'sem marcar pergunta e sem foto');
  await assertFails(setDoc(doc(db('segReg'), 'segcartao', 'nc2'), novo('segReg2')), 'não registra em nome de outra pessoa');
  await assertFails(setDoc(doc(db('segLeitor'), 'segcartao', 'nc3'), novo('segLeitor')), 'somente leitura não registra');
  await assertFails(setDoc(doc(db('liderRec'), 'segcartao', 'nc4'), novo('liderRec')), 'sem a Segurança');
  await assertFails(setDoc(doc(db('segReg'), 'segcartao', 'nc5'), novo('segReg', { motivo: '' })), 'motivo obrigatório');
  await assertFails(setDoc(doc(db('segReg'), 'segcartao', 'nc6'), novo('segReg', { comoSeguro: '' })), 'como fazer com segurança obrigatório');
  await assertFails(setDoc(doc(db('segReg'), 'segcartao', 'nc7'), novo('segReg', { status: 'validado' })), 'nasce pendente');
  await assertFails(setDoc(doc(db('segReg'), 'segcartao', 'nc8'), novo('segReg', { valid: { tipo: 'seg' } })), 'quem registra não valida junto');
  await assertFails(setDoc(doc(db('segReg'), 'segcartao', 'nc9'), novo('segReg', { extra: 1 })), 'só os campos do cartão');
  // leitura: autor, quem vê tudo e o supervisor da área
  await assertSucceeds(getDoc(doc(db('segReg'), 'segcartao', 'c1')));
  await assertFails(getDoc(doc(db('segReg'), 'segcartao', 'c2')), 'cartão de outra pessoa');
  await assertSucceeds(getDocs(query(collection(db('segReg'), 'segcartao'), where('status', '==', 'pendente'), where('por', '==', 'segReg'))));
  await assertSucceeds(getDocs(query(collection(db('segLeitor'), 'segcartao'), where('status', '==', 'pendente'))));
  await assertSucceeds(getDoc(doc(db('supPatio'), 'segcartao', 'c1')));
  await assertFails(getDoc(doc(db('supPatio'), 'segcartao', 'c2')), 'Bateria não é a área dele');
  // validação
  await assertSucceeds(updateDoc(doc(db('supPatio'), 'segcartao', 'c1'), validar('supPatio', 'lider')), 'líder imediato valida o da área');
  await assertFails(updateDoc(doc(db('supPatio'), 'segcartao', 'c2'), validar('supPatio', 'lider')), 'não valida o de outra área');
  await assertSucceeds(updateDoc(doc(db('segTrata'), 'segcartao', 'c2'), validar('segTrata')), 'segurança do trabalho valida');
  await assertFails(updateDoc(doc(db('segTrata'), 'segcartao', 'c3'), validar('segTrata', 'seg', { motivo: 'mudou' })), 'não muda o que foi registrado');
  await assertFails(updateDoc(doc(db('segTrata'), 'segcartao', 'c3'), validar('segTrata', 'seg', { valid: { tipo: 'seg', nome: '', mat: '1', uid: 'segTrata', em: '' } })), 'validação pede o nome');
  await assertFails(updateDoc(doc(db('segTrata'), 'segcartao', 'c3'), validar('segTrata', 'chefe')), 'tipo de validação inválido');
  for (const u of ['segReg', 'segLeitor', 'liderRec']) await assertFails(updateDoc(doc(db(u), 'segcartao', 'c3'), validar(u)), u);
  // correção do autor: 24 h e só pendente
  await assertSucceeds(updateDoc(doc(db('segReg'), 'segcartao', 'nc1'), { motivo: 'corrigido', atualizadoEm: serverTimestamp() }));
  await assertFails(updateDoc(doc(db('segReg'), 'segcartao', 'c3'), { motivo: 'tarde demais' }), 'passou de 24 horas');
  await assertFails(updateDoc(doc(db('segReg'), 'segcartao', 'c1'), { motivo: 'já validado' }), 'depois de validado não corrige');
  await assertFails(updateDoc(doc(db('segReg'), 'segcartao', 'nc1'), { status: 'validado' }), 'o autor não valida o próprio');
  // fotos e exclusão
  const dR = db('segReg'); const b = writeBatch(dR);
  b.set(doc(dR, 'segcartao', 'ncf'), novo('segReg', { fotos: ['fc1'], minis: ['m'] }));
  b.set(doc(dR, 'segfotos', 'fc1'), { reg: 'ncf', col: 'segcartao', tipo: 'antes', autor: 'segReg', por: 'segReg', conj: 'patio', area: 'PÁTIO DE CARVÃO', mes: '2026-11', mini: 'm', dados: 'd', ordem: 0, em: serverTimestamp() });
  await assertSucceeds(b.commit());
  await assertFails(deleteDoc(doc(db('segTrata'), 'segcartao', 'c3')), 'só o administrador apaga');
  await assertSucceeds(deleteDoc(doc(db('admin'), 'segcartao', 'c3')));
});
test('Segurança · Inspeções: registra quem registra, com os itens; Não OK vira anomalia no mesmo lote; o autor corrige por 24 h', async () => {
  const ITENS = [{ t: 'EPIs corretos', r: 'ok', obs: '' }, { t: 'Área isolada', r: 'no', obs: 'Sem fita' }];
  const nova = (por, extra = {}) => ({ tipo: 'seg', data: '2026-11-02', mes: '2026-11', ...PAT, local: 'CORREIA C1', itens: ITENS, nota: 50, obs: '', por, porNome: 'X', em: serverTimestamp(), ...extra });
  await assertSucceeds(setDoc(doc(db('segReg'), 'seginsp', 'p1'), nova('segReg')));
  await assertSucceeds(setDoc(doc(db('segTrata'), 'seginsp', 'p2'), nova('segTrata', { nota: null, tipo: 's5' })));
  await assertFails(setDoc(doc(db('segReg'), 'seginsp', 'p3'), nova('segReg2')), 'não registra em nome de outra pessoa');
  await assertFails(setDoc(doc(db('segLeitor'), 'seginsp', 'p4'), nova('segLeitor')), 'somente leitura não registra');
  await assertFails(setDoc(doc(db('supPatio'), 'seginsp', 'p5'), nova('supPatio')), 'supervisor sem perfil na Segurança não registra');
  await assertFails(setDoc(doc(db('segReg'), 'seginsp', 'p6'), nova('segReg', { tipo: 'outra' })), 'tipo inválido');
  await assertFails(setDoc(doc(db('segReg'), 'seginsp', 'p7'), nova('segReg', { itens: [] })), 'sem itens');
  await assertFails(setDoc(doc(db('segReg'), 'seginsp', 'p8'), nova('segReg', { nota: 120 })), 'nota de 0 a 100');
  await assertFails(setDoc(doc(db('segReg'), 'seginsp', 'p9'), nova('segReg', { local: '' })), 'local obrigatório');
  await assertFails(setDoc(doc(db('segReg'), 'seginsp', 'p10'), nova('segReg', { extra: 1 })), 'só os campos da inspeção');
  // inspeção e a anomalia do item Não OK no mesmo lote, ligadas pelos ids
  const dR = db('segReg'); const b = writeBatch(dR);
  b.set(doc(dR, 'seganom', 'pa1'), novaAnom('segReg', { insp: 'p11' }));
  b.set(doc(dR, 'seginsp', 'p11'), nova('segReg', { itens: [ITENS[0], { ...ITENS[1], anom: 'pa1' }] }));
  await assertSucceeds(b.commit());
  await assertFails(setDoc(doc(db('segReg'), 'seganom', 'pa2'), novaAnom('segReg', { insp: 'x'.repeat(41) })), 'id da inspeção curto');
  // leitura: o autor, quem vê tudo e o supervisor da área; não o outro autor
  await assertSucceeds(getDoc(doc(db('segReg'), 'seginsp', 'p1')));
  await assertSucceeds(getDoc(doc(db('segLeitor'), 'seginsp', 'p1')));
  await assertSucceeds(getDoc(doc(db('supPatio'), 'seginsp', 'p1')));
  await assertFails(getDoc(doc(db('segReg2'), 'seginsp', 'p1')), 'inspeção de outra pessoa');
  await assertSucceeds(getDocs(query(collection(db('segReg'), 'seginsp'), where('mes', '==', '2026-11'), where('por', '==', 'segReg'))));
  // correção do autor (por 24 h) e só nos campos da inspeção
  await assertSucceeds(updateDoc(doc(db('segReg'), 'seginsp', 'p1'), { local: 'CORREIA C2', atualizadoEm: serverTimestamp() }));
  await assertFails(updateDoc(doc(db('segReg2'), 'seginsp', 'p1'), { local: 'NÃO É MEU' }));
  await assertFails(updateDoc(doc(db('segReg'), 'seginsp', 'p1'), { por: 'segReg2' }), 'autor não muda');
  await env.withSecurityRulesDisabled(async ctx => { await setDoc(doc(ctx.firestore(), 'seginsp', 'pv'), { ...nova('segReg'), em: Timestamp.fromMillis(Date.now() - 2 * 864e5) }); });
  await assertFails(updateDoc(doc(db('segReg'), 'seginsp', 'pv'), { local: 'TARDE' }), 'passou de 24 horas');
  await assertFails(deleteDoc(doc(db('segTrata'), 'seginsp', 'p1')), 'só o administrador apaga');
  await assertSucceeds(deleteDoc(doc(db('admin'), 'seginsp', 'p1')));
});
test('Segurança: listas dos formulários — todos os ativos leem; administrador e o gestor da Segurança (Dos módulos) alteram', async () => {
  for (const u of ['segReg', 'supPatio', 'liderRec']) await assertSucceeds(getDoc(doc(db(u), 'config', 'seguranca')), u);
  await assertSucceeds(setDoc(doc(db('admin'), 'config', 'seguranca'), { tipos: ['ROTINA'] }));
  await assertSucceeds(setDoc(doc(db('admModSeg'), 'config', 'seguranca'), { tipos: ['ROTINA', 'PARADA'] }));
  for (const u of ['segGestor', 'segTrata', 'admModulo']) await assertFails(setDoc(doc(db(u), 'config', 'seguranca'), { tipos: [] }), u);
});

// ---------------- Limpeza de dados (Administração, só o administrador) ----------------
test('Limpeza de dados: o administrador apaga semanas, aprovações, Segurança, equipamentos e histórico e tira o mês da lista', async () => {
  await env.withSecurityRulesDisabled(async ctx => {
    const d = ctx.firestore();
    for (const a of ['RECEBIMENTO', 'PREPARAÇÃO']) { await setDoc(doc(d, 'semanas', a + '|2026-01-05'), { area: a, mes: '2026-01', ini: '2026-01-05', ids: ['X1'], s: { X1: 'PPRN___' }, ev: {} }); await setDoc(doc(d, 'aprov', a + '|2026-01-05'), { area: a, mes: '2026-01', v: {} }); }
    await setDoc(doc(d, 'b_semanas', 'BATERIA 1|2026-01-05'), { area: 'BATERIA 1', mes: '2026-01', s: {}, ev: {} });
    await setDoc(doc(d, 'b_aprov', 'BATERIA 1|2026-01-05'), { area: 'BATERIA 1', mes: '2026-01', v: {} });
    await setDoc(doc(d, 'b_config', 'sistema'), { rotas: [], meses: ['2026-01', '2026-11'] });
    await setDoc(doc(d, 'config', 'sistema'), { rotas: [], meses: ['2026-01', '2026-11'] }, { merge: true });
    for (const c of ['eqlanc', 'eqpar', 'eqinsp']) for (const id of ['lp1', 'lp2']) await setDoc(doc(d, c, id), { mes: '2026-01', data: '2026-01-10', por: 'eqOpLider' });
    for (const id of ['lh1', 'lh2']) await setDoc(doc(d, 'historico', id), { t: 'antigo' });
    await setDoc(doc(d, 'seginter', 'lpi'), { ...SEG_BASE, ...INTER_X, ...PAT, mes: '2026-01', data: '2026-01-10', por: 'segReg', em: Timestamp.now() });
    await setDoc(doc(d, 'seganom', 'lpa'), { ...SEG_BASE, ...ANOM_X, ...PAT, mes: '2026-01', data: '2026-01-10', por: 'segReg', em: Timestamp.now(), fotos: ['lpf'] });
    await setDoc(doc(d, 'segfotos', 'lpf'), { reg: 'lpa', col: 'seganom', tipo: 'antes', autor: 'segReg', por: 'segReg', conj: 'patio', area: 'PÁTIO DE CARVÃO', mes: '2026-01', mini: 'm', dados: 'd', ordem: 0 });
  });
  // ninguém além do administrador apaga semanas, aprovações, registros da Segurança e fotos
  const quem = ['gestorP', 'admModulo', 'coord', 'sup', 'liderRec', 'gestorG', 'segGestor', 'segTrata', 'supPatio', 'admv'];
  for (const u of quem) {
    await assertFails(deleteDoc(doc(db(u), 'semanas', 'RECEBIMENTO|2026-01-05')), `${u} não apaga semana`);
    await assertFails(deleteDoc(doc(db(u), 'aprov', 'RECEBIMENTO|2026-01-05')), `${u} não apaga aprovação`);
    await assertFails(deleteDoc(doc(db(u), 'b_semanas', 'BATERIA 1|2026-01-05')), `${u} não apaga semana da Bateria`);
    await assertFails(deleteDoc(doc(db(u), 'b_aprov', 'BATERIA 1|2026-01-05')), `${u} não apaga aprovação da Bateria`);
    await assertFails(deleteDoc(doc(db(u), 'seganom', 'lpa')), `${u} não apaga anomalia`);
    await assertFails(deleteDoc(doc(db(u), 'seginter', 'lpi')), `${u} não apaga interação`);
    await assertFails(deleteDoc(doc(db(u), 'segfotos', 'lpf')), `${u} não apaga foto`);
  }
  // equipamentos: sem o escopo Equipamentos ninguém apaga; quem lança na Operação continua apagando o lançamento (como antes)
  for (const u of ['gestorP', 'coord', 'sup', 'liderRec', 'admModulo', 'eqGeLeitor', 'eqGeSup']) for (const c of ['eqlanc', 'eqpar', 'eqinsp']) await assertFails(deleteDoc(doc(db(u), c, 'lp1')), `${u} ${c}`);
  await assertSucceeds(deleteDoc(doc(db('eqOpLider'), 'eqlanc', 'lp2')), 'quem lançou apaga o próprio lançamento');
  await assertFails(deleteDoc(doc(db('eqOpLider2'), 'eqpar', 'lp2')), 'outro líder não apaga');
  // líder não marca a dispensa (dx) nem mexe na lista de meses
  await assertFails(updateDoc(doc(db('liderRec'), 'semanas', 'RECEBIMENTO|2026-01-05'), { 's.X1': '__RN___', 'dx.X1|0': '2026-11-03' }), 'líder não dispensa');
  await assertFails(updateDoc(doc(db('sup'), 'semanas', 'RECEBIMENTO|2026-01-05'), { 'dx.X1|0': '2026-11-03' }), 'supervisor não dispensa');
  await assertFails(updateDoc(doc(db('liderRec'), 'config', 'sistema'), { meses: ['2026-11'] }));
  // administrador: dispensa (alteração da semana), apaga tudo num lote só e tira o mês da lista
  const a = db('admin');
  await assertSucceeds(updateDoc(doc(a, 'semanas', 'PREPARAÇÃO|2026-01-05'), { 's.X1': '__RN___', 'dx.X1|0': '2026-11-03', 'dx.X1|1': '2026-11-03' }));
  const b = writeBatch(a);
  b.delete(doc(a, 'semanas', 'RECEBIMENTO|2026-01-05')); b.delete(doc(a, 'aprov', 'RECEBIMENTO|2026-01-05'));
  b.delete(doc(a, 'b_semanas', 'BATERIA 1|2026-01-05')); b.delete(doc(a, 'b_aprov', 'BATERIA 1|2026-01-05'));
  for (const c of ['eqlanc', 'eqpar', 'eqinsp']) b.delete(doc(a, c, 'lp1'));
  b.delete(doc(a, 'segfotos', 'lpf')); b.delete(doc(a, 'seganom', 'lpa')); b.delete(doc(a, 'seginter', 'lpi'));
  b.delete(doc(a, 'historico', 'lh1'));
  b.update(doc(a, 'config', 'sistema'), { meses: ['2026-11'] }); b.update(doc(a, 'b_config', 'sistema'), { meses: ['2026-11'] });
  await assertSucceeds(b.commit());
  await assertSucceeds(getDocs(query(collection(a, 'historico'), where('at', '<', new Date('2026-06-01T00:00:00')))), 'lê o histórico antigo para a prévia');
});
test('Limpeza de dados: a Administração Dos módulos continua gerando meses, mas não apaga semanas', async () => {
  const d = db('admModulo');
  await assertSucceeds(setDoc(doc(d, 'semanas', 'RECEBIMENTO|2027-03-01'), { area: 'RECEBIMENTO', mes: '2027-03', ini: '2027-03-01', ids: [], s: {}, m: {} }));
  await assertFails(deleteDoc(doc(d, 'semanas', 'RECEBIMENTO|2027-03-01')));
  await assertSucceeds(deleteDoc(doc(db('admin'), 'semanas', 'RECEBIMENTO|2027-03-01')));
});

// ---------------- Feriados nas atividades (marca fe; public/contas/feriados.js) ----------------
test('Feriados: o administrador marca e desfaz a atividade em feriado (Pátio e Bateria); líder e supervisor não', async () => {
  await env.withSecurityRulesDisabled(async ctx => {
    const d = ctx.firestore();
    await setDoc(doc(d, 'semanas', 'RECEBIMENTO|2026-11-02'), { area: 'RECEBIMENTO', mes: '2026-11', ini: '2026-11-02', ids: ['X1'], s: { X1: 'PPPPP__' }, m: {}, ev: {} });
    await setDoc(doc(d, 'b_semanas', 'BATERIA 1|2026-11-02'), { area: 'BATERIA 1', mes: '2026-11', ini: '2026-11-02', ids: ['Y1'], s: { Y1: 'PPPPP__' }, m: {}, ev: {} });
  });
  await assertFails(updateDoc(doc(db('liderRec'), 'semanas', 'RECEBIMENTO|2026-11-02'), { 's.X1': '_PPPP__', 'fe.X1|0': 'Finados' }), 'líder não marca feriado');
  await assertFails(updateDoc(doc(db('sup'), 'semanas', 'RECEBIMENTO|2026-11-02'), { 'fe.X1|0': 'Finados' }), 'supervisor não marca feriado');
  const a = db('admin');
  for (const [c, id, pid] of [['semanas', 'RECEBIMENTO|2026-11-02', 'X1'], ['b_semanas', 'BATERIA 1|2026-11-02', 'Y1']]) {
    const b = writeBatch(a);
    b.update(doc(a, c, id), { [`s.${pid}`]: '_PPPP__', [`fe.${pid}|0`]: 'Finados' });
    await assertSucceeds(b.commit(), `${c}: marca`);
    await assertSucceeds(updateDoc(doc(a, c, id), { [`s.${pid}`]: 'PPPPP__', [`fe.${pid}|0`]: deleteField() }), `${c}: desfaz`);
  }
  // a Administração Dos módulos (gera os meses) cria a semana já marcada
  await assertSucceeds(setDoc(doc(db('admModulo'), 'semanas', 'RECEBIMENTO|2026-11-16'), { area: 'RECEBIMENTO', mes: '2026-11', ini: '2026-11-16', ids: ['X1'], s: { X1: 'PPPP___' }, fe: { 'X1|4': 'Consciência Negra' }, m: {} }));
});

test('Uso das abas: quem tem cadastro soma números por aba (sem nome); só o administrador lê e apaga', async () => {
  const u = (a = { apontar: 1 }, p = { apontar: 1 }) => ({ a: Object.fromEntries(Object.entries(a).map(([k, n]) => [k, increment(n)])), p: Object.fromEntries(Object.entries(p).map(([k, n]) => [k, increment(n)])), em: serverTimestamp() });
  await assertSucceeds(setDoc(doc(db('liderRec'), 'uso', '2026-12'), u(), { merge: true }), 'líder cria o mês');
  await assertSucceeds(setDoc(doc(db('leitorG'), 'uso', '2026-12'), u({ prog: 2 }, {}), { merge: true }), 'outro soma no mesmo mês');
  await assertFails(setDoc(doc(db('liderRec'), 'uso', '2026-12'), { ...u(), uid: 'liderRec' }, { merge: true }), 'campo a mais (nome ou uid)');
  await assertFails(setDoc(doc(db('liderRec'), 'uso', '2026-13'), u(), { merge: true }), 'mês inválido');
  await assertFails(setDoc(doc(db('liderRec'), 'uso', '2026-12'), { a: {}, p: {}, em: Timestamp.fromMillis(0) }, { merge: true }), 'data falsa');
  await assertFails(setDoc(doc(db(null), 'uso', '2026-12'), u(), { merge: true }), 'sem login');
  await assertFails(setDoc(doc(db('semPerfil'), 'uso', '2026-12'), u(), { merge: true }), 'conta sem cadastro');
  await assertFails(getDoc(doc(db('liderRec'), 'uso', '2026-12')), 'líder não lê');
  const s = await assertSucceeds(getDoc(doc(db('admin'), 'uso', '2026-12')), 'administrador lê');
  assert.equal(s.data().a.apontar, 1); assert.equal(s.data().a.prog, 2);
  await assertFails(deleteDoc(doc(db('liderRec'), 'uso', '2026-12')), 'líder não apaga');
  await assertSucceeds(deleteDoc(doc(db('admin'), 'uso', '2026-12')), 'administrador apaga');
});

test('Pausa da noite: todos leem; só o administrador liga, com horário válido', async () => {
  const p = (x = {}) => ({ on: true, ini: '22:00', fim: '05:00', aparelho: 'ap1', aparelhoNome: 'PC', por: 'admin', em: serverTimestamp(), ...x });
  await assertSucceeds(setDoc(doc(db('admin'), 'config', 'pausa'), p()), 'administrador liga');
  await assertSucceeds(getDoc(doc(db('liderRec'), 'config', 'pausa')), 'líder lê');
  await assertFails(setDoc(doc(db('liderRec'), 'config', 'pausa'), p({ on: false })), 'líder não desliga');
  await assertFails(setDoc(doc(db('admin'), 'config', 'pausa'), p({ ini: '25:00' })), 'horário inválido');
  await assertFails(setDoc(doc(db('admin'), 'config', 'pausa'), p({ extra: 1 })), 'campo a mais');
});

test('Medidor de leituras: cada um soma as leituras do dia e só a própria linha; só o administrador lê e apaga', async () => {
  const l = (uid, c = { 'esdia·semanas': 10 }, t = 10) => ({ c: Object.fromEntries(Object.entries(c).map(([k, n]) => [k, increment(n)])), u: { [uid]: increment(t) }, em: serverTimestamp() });
  await assertSucceeds(setDoc(doc(db('liderRec'), 'leituras', '2026-12-14'), l('liderRec'), { merge: true }), 'líder cria o dia');
  await assertSucceeds(setDoc(doc(db('leitorG'), 'leituras', '2026-12-14'), l('leitorG', { 'apontar·semanas': 3 }, 3), { merge: true }), 'outro soma no mesmo dia');
  await assertFails(setDoc(doc(db('leitorG'), 'leituras', '2026-12-14'), l('liderRec'), { merge: true }), 'não soma na linha de outra pessoa');
  await assertFails(setDoc(doc(db('liderRec'), 'leituras', '2026-12-14'), { ...l('liderRec'), nome: 'x' }, { merge: true }), 'campo a mais');
  await assertFails(setDoc(doc(db('liderRec'), 'leituras', '2026-12-32'), l('liderRec'), { merge: true }), 'dia inválido');
  await assertFails(setDoc(doc(db('liderRec'), 'leituras', '2026-12-14'), { ...l('liderRec'), em: Timestamp.fromMillis(0) }, { merge: true }), 'data falsa');
  await assertFails(setDoc(doc(db(null), 'leituras', '2026-12-14'), l('x'), { merge: true }), 'sem login');
  await assertFails(getDoc(doc(db('liderRec'), 'leituras', '2026-12-14')), 'líder não lê');
  const s = await assertSucceeds(getDoc(doc(db('admin'), 'leituras', '2026-12-14')), 'administrador lê');
  assert.equal(s.data().c['esdia·semanas'], 10); assert.equal(s.data().u.leitorG, 3);
  await assertFails(deleteDoc(doc(db('liderRec'), 'leituras', '2026-12-14')), 'líder não apaga');
  await assertSucceeds(deleteDoc(doc(db('admin'), 'leituras', '2026-12-14')), 'administrador apaga');
});

test('Erros nos aparelhos: quem tem cadastro grava o próprio erro (campos curtos); só o administrador lê e apaga', async () => {
  const e = (uid, extra = {}) => ({ quando: serverTimestamp(), uid, msg: 'TypeError: x is undefined', onde: 'telas/apontar.js:10', tela: 'apontar', versao: 'dikma-operacao-v96', aparelho: 'Android', vezes: 1, ...extra });
  await assertSucceeds(setDoc(doc(db('liderRec'), 'erros', 'e1'), e('liderRec')));
  await assertFails(setDoc(doc(db('liderRec'), 'erros', 'e2'), e('admin')), 'não grava em nome de outro');
  await assertFails(setDoc(doc(db('liderRec'), 'erros', 'e3'), e('liderRec', { msg: 'x'.repeat(301) })), 'mensagem longa demais');
  await assertFails(setDoc(doc(db('liderRec'), 'erros', 'e4'), e('liderRec', { senha: '123' })), 'campo a mais');
  await assertFails(setDoc(doc(db('liderRec'), 'erros', 'e5'), e('liderRec', { quando: Timestamp.fromMillis(0) })), 'data falsa');
  await assertFails(setDoc(doc(db(null), 'erros', 'e6'), { ...e('x') }), 'sem login');
  await assertFails(setDoc(doc(db('semPerfil'), 'erros', 'e7'), e('semPerfil')), 'conta sem cadastro');
  await assertFails(getDoc(doc(db('liderRec'), 'erros', 'e1')), 'líder não lê');
  await assertFails(updateDoc(doc(db('admin'), 'erros', 'e1'), { msg: 'outro' }), 'ninguém altera');
  await assertSucceeds(getDocs(collection(db('admin'), 'erros')));
  await assertSucceeds(deleteDoc(doc(db('admin'), 'erros', 'e1')));
});

test('Efetivo do dia: o líder envia a área dele; o RH valida ou devolve; validado, o RH ou o administrador reabre', async () => {
  const D = '2026-11-20';
  const ef = (uid, area, st, extra = {}) => ({ area, data: D, mes: '2026-11', st, por: uid, nome: uid, em: serverTimestamp(), mot: '', hist: [{ st, nome: uid, em: '2026-11-20T11:00:00.000Z' }], ...extra });
  const ref = (u, area, col = 'efetivoDia') => doc(db(u), col, `${D}_${area}`);
  await assertFails(setDoc(ref('liderRec', 'PREPARAÇÃO'), ef('liderRec', 'PREPARAÇÃO', 'enviado')), 'líder em outra área');
  await assertFails(setDoc(ref('liderRec', 'RECEBIMENTO'), ef('liderPrep', 'RECEBIMENTO', 'enviado')), 'em nome de outra pessoa');
  await assertFails(setDoc(ref('liderRec', 'RECEBIMENTO'), { ...ef('liderRec', 'RECEBIMENTO', 'enviado'), em: Timestamp.fromDate(new Date('2026-01-01')) }), 'hora do aparelho');
  await assertFails(setDoc(doc(db('liderRec'), 'efetivoDia', `${D}_PREPARAÇÃO`), ef('liderRec', 'RECEBIMENTO', 'enviado')), 'id de outra área');
  await assertFails(setDoc(ref('liderRec', 'RECEBIMENTO'), ef('liderRec', 'RECEBIMENTO', 'validado')), 'o líder não valida');
  await assertFails(setDoc(ref('rhSo', 'RECEBIMENTO'), ef('rhSo', 'RECEBIMENTO', 'validado')), 'o RH não valida o que não foi enviado');
  await assertSucceeds(setDoc(ref('liderRec', 'RECEBIMENTO'), ef('liderRec', 'RECEBIMENTO', 'enviado')));
  await assertSucceeds(setDoc(ref('liderRec', 'RECEBIMENTO'), ef('liderRec', 'RECEBIMENTO', 'enviado', { env: { C001: 'P', C002: 'FT' } })), 'envio com o que o líder enviou (env)');
  await assertFails(setDoc(ref('liderRec', 'RECEBIMENTO'), ef('liderRec', 'RECEBIMENTO', 'enviado', { env: 'P' })), 'env que não é mapa');
  await assertSucceeds(setDoc(ref('supVarias', 'PREPARAÇÃO'), ef('supVarias', 'PREPARAÇÃO', 'enviado')), 'supervisor numa das áreas dele');
  await assertSucceeds(getDoc(ref('rhSo', 'RECEBIMENTO')), 'o RH lê');
  await assertSucceeds(getDoc(ref('rhLeitorNovo', 'RECEBIMENTO')), 'RH somente leitura lê');
  await assertFails(getDoc(ref('segReg', 'RECEBIMENTO')), 'quem não lê a presença não lê');
  await assertFails(setDoc(ref('rhLeitorNovo', 'RECEBIMENTO'), ef('rhLeitorNovo', 'RECEBIMENTO', 'validado')), 'RH somente leitura não valida');
  await assertFails(setDoc(ref('rhSo', 'RECEBIMENTO'), ef('rhSo', 'RECEBIMENTO', 'devolvido')), 'devolver pede o motivo');
  await assertSucceeds(setDoc(ref('rhSo', 'PREPARAÇÃO'), ef('rhSo', 'PREPARAÇÃO', 'devolvido', { mot: 'Falta sem justificativa' })));
  await assertSucceeds(setDoc(ref('liderPrep', 'PREPARAÇÃO'), ef('liderPrep', 'PREPARAÇÃO', 'enviado')), 'reenviar depois de devolvido');
  await assertSucceeds(setDoc(ref('rhSo', 'RECEBIMENTO'), ef('rhSo', 'RECEBIMENTO', 'validado')));
  await assertFails(setDoc(ref('liderRec', 'RECEBIMENTO'), ef('liderRec', 'RECEBIMENTO', 'enviado')), 'validado não volta pelo líder');
  await assertFails(setDoc(ref('coord', 'RECEBIMENTO'), ef('coord', 'RECEBIMENTO', 'aberto')), 'o coordenador não reabre');
  await assertFails(setDoc(ref('liderRec', 'RECEBIMENTO'), ef('liderRec', 'RECEBIMENTO', 'aberto')), 'o líder não reabre');
  await assertFails(setDoc(ref('rhLeitorNovo', 'RECEBIMENTO'), ef('rhLeitorNovo', 'RECEBIMENTO', 'aberto')), 'RH somente leitura não reabre');
  await assertSucceeds(setDoc(ref('rhSo', 'RECEBIMENTO'), ef('rhSo', 'RECEBIMENTO', 'aberto')), 'o RH reabre');
  await assertSucceeds(setDoc(ref('liderRec', 'RECEBIMENTO'), ef('liderRec', 'RECEBIMENTO', 'enviado')), 'reaberto pelo RH: o líder envia de novo');
  await assertSucceeds(setDoc(ref('rhSo', 'RECEBIMENTO'), ef('rhSo', 'RECEBIMENTO', 'validado')));
  await assertSucceeds(setDoc(ref('admin', 'RECEBIMENTO'), ef('admin', 'RECEBIMENTO', 'aberto')), 'o administrador reabre');
  await assertSucceeds(setDoc(ref('liderRec', 'RECEBIMENTO'), ef('liderRec', 'RECEBIMENTO', 'enviado')), 'reaberto: o líder envia de novo');
  await assertFails(deleteDoc(ref('liderRec', 'RECEBIMENTO')));
  await assertFails(setDoc(ref('liderRec', 'BATERIA 1', 'b_efetivoDia'), ef('liderRec', 'BATERIA 1', 'enviado')), 'sem a Bateria');
  await assertSucceeds(setDoc(ref('supBat', 'BATERIA 1', 'b_efetivoDia'), ef('supBat', 'BATERIA 1', 'enviado')), 'Bateria');
});

test('Mover de rota no dia: o líder pede na área dele; o supervisor da área aprova; outra área só o administrador; trava com o dia validado', async () => {
  const D = '2026-11-21';
  const ref = u => doc(db(u), 'situacao', '2026-11');
  const mv = (u, k, v, extra = {}) => setDoc(ref(u), { mov: { [k]: v }, movK: k, ...extra }, { merge: true });
  const ped = (id, de, para, por, st = 'pendente', extra = {}) => ({ id, dt: D, de, para, ao: de.split('|')[0], ap: para.split('|')[0], st, por, nome: por, em: '2026-11-21T08:00:00.000Z', ...extra });
  const R1 = 'RECEBIMENTO|R1', R2 = 'RECEBIMENTO|R2', P1 = 'PREPARAÇÃO|P1';
  const k = id => id + '|' + D;
  await assertSucceeds(mv('liderRec', k('C1'), ped('C1', R1, R2, 'liderRec')), 'líder pede na área dele');
  await assertFails(mv('liderRec', k('C9'), ped('C9', R1, R2, 'liderRec', 'aprovado', { ok: 'liderRec' })), 'o líder não aprova');
  await assertFails(mv('liderPrep', k('C8'), ped('C8', R1, R2, 'liderPrep')), 'líder de outra área');
  await assertFails(mv('liderRec', k('C7'), ped('C7', R1, P1, 'liderRec')), 'para outra área o líder não pede');
  await assertFails(mv('liderRec', k('C6'), ped('C6', R1, R2, 'liderPrep')), 'em nome de outra pessoa');
  await assertFails(mv('liderRec', k('C6'), ped('C6', R1, R1, 'liderRec')), 'destino igual à origem');
  await assertFails(mv('liderRec', k('C6'), ped('C6', R1, R2, 'liderRec', 'pendente', { senha: 'x' })), 'campo a mais');
  await assertFails(mv('liderRec', 'C6|2026-11-22', ped('C6', R1, R2, 'liderRec')), 'chave diferente da pessoa e do dia');
  await assertFails(setDoc(ref('liderRec'), { mov: { [k('C5')]: ped('C5', R1, R2, 'liderRec') } }, { merge: true }), 'sem dizer a chave (movK)');
  await assertFails(setDoc(ref('liderRec'), { mov: { [k('C5')]: ped('C5', R1, R2, 'liderRec'), [k('C4')]: ped('C4', R1, R2, 'liderRec') }, movK: k('C5') }, { merge: true }), 'duas de uma vez');
  const aprov = ped('C1', R1, R2, 'liderRec', 'aprovado', { ok: 'supVarias', okNome: 'Sup', okEm: '2026-11-21T09:00:00.000Z' });
  await assertFails(mv('supPatio', k('C1'), { ...aprov, ok: 'supPatio' }), 'supervisor de outra área não aprova');
  await assertFails(mv('supVarias', k('C1'), { ...aprov, para: 'RECEBIMENTO|R3' }), 'ao aprovar não muda o pedido');
  await assertSucceeds(mv('supVarias', k('C1'), aprov), 'supervisor da área aprova');
  await assertFails(mv('liderRec', k('C1'), { ...aprov, st: 'cancelado', ok: 'liderRec' }), 'aprovada: o líder não cancela');
  await assertFails(mv('liderRec', k('C1'), ped('C1', R1, 'RECEBIMENTO|R3', 'liderRec')), 'aprovada: o líder não troca o destino');
  await assertSucceeds(mv('supVarias', k('C1'), { ...aprov, st: 'cancelado', ok: 'supVarias' }), 'o supervisor desfaz');
  await assertSucceeds(mv('supVarias', k('C2'), ped('C2', R1, R2, 'supVarias', 'aprovado', { ok: 'supVarias' })), 'o supervisor já move direto na área dele');
  // outra área: o supervisor pede, só o administrador aprova
  await assertSucceeds(mv('supVarias', k('C3'), ped('C3', R1, P1, 'supVarias')), 'supervisor pede para outra área');
  await assertFails(mv('supVarias', k('C3'), ped('C3', R1, P1, 'supVarias', 'aprovado', { ok: 'supVarias' })), 'outra área: o supervisor não aprova');
  await assertSucceeds(mv('admin', k('C3'), ped('C3', R1, P1, 'supVarias', 'aprovado', { ok: 'admin' })), 'o administrador aprova');
  // recusar pede o motivo
  await assertSucceeds(mv('liderRec', k('C4'), ped('C4', R1, R2, 'liderRec')));
  await assertFails(mv('supVarias', k('C4'), ped('C4', R1, R2, 'liderRec', 'recusado', { ok: 'supVarias' })), 'recusar sem motivo');
  await assertSucceeds(mv('supVarias', k('C4'), ped('C4', R1, R2, 'liderRec', 'recusado', { ok: 'supVarias', mot: 'Falta gente na R1' })));
  await assertSucceeds(mv('liderRec', k('C5'), ped('C5', R1, R2, 'liderRec')));
  await assertSucceeds(mv('liderRec', k('C5'), ped('C5', R1, R2, 'liderRec', 'cancelado', { ok: 'liderRec' })), 'quem pediu cancela o pendente');
  // outros campos da presença continuam livres para quem lança
  await assertSucceeds(setDoc(ref('liderRec'), { v: { [k('C1')]: 'FT' } }, { merge: true }));
  // dia validado pelo RH: nada muda
  await env.withSecurityRulesDisabled(async ctx => { await setDoc0(doc(ctx.firestore(), 'efetivoDia', `${D}_RECEBIMENTO`), { area: 'RECEBIMENTO', data: D, mes: '2026-11', st: 'validado' }); });
  await assertFails(mv('liderRec', k('C6'), ped('C6', R1, R2, 'liderRec')), 'dia validado');
  await assertFails(mv('admin', k('C3'), ped('C3', R1, P1, 'supVarias', 'cancelado', { ok: 'admin' })), 'dia validado na origem, nem o administrador');
  // mês ainda sem presença lançada: o documento nasce com o pedido
  await assertSucceeds(setDoc(doc(db('liderRec'), 'situacao', '2026-12'), { mov: { 'C1|2026-12-01': { ...ped('C1', R1, R2, 'liderRec'), dt: '2026-12-01' } }, movK: 'C1|2026-12-01' }, { merge: true }), 'mês novo');
  // Bateria: b_situacao com a mesma regra
  await assertSucceeds(setDoc(doc(db('supBat'), 'b_situacao', '2026-11'), { mov: { [k('B1')]: ped('B1', 'BATERIA 1|BT1', 'BATERIA 1|BT2', 'supBat', 'aprovado', { ok: 'supBat' }) }, movK: k('B1') }, { merge: true }), 'Bateria');
});

test('Quem mudou (qm): grava junto com o código do dia, só na mesma chave', async () => {
  const D = '2026-11-20', M = '2026-11'; const ref = doc(db('liderRec'), 'situacao', M);
  await assertSucceeds(setDoc(ref, { v: { ['Q1|' + D]: 'FT' }, qm: { ['Q1|' + D]: 'Líder|2026-11-20T07:30|FT' }, sitK: 'Q1|' + D }, { merge: true }), 'código e quem mudou juntos');
  await assertFails(setDoc(ref, { v: { ['Q1|' + D]: 'FT' }, qm: { ['Q2|' + D]: 'Líder|2026-11-20T07:31|FT' }, sitK: 'Q1|' + D }, { merge: true }), 'quem mudou em outra pessoa');
  await assertFails(setDoc(ref, { qm: { ['Q1|' + D]: 'x', ['Q3|' + D]: 'y' }, sitK: 'Q1|' + D }, { merge: true }), 'duas chaves de uma vez');
});

test('Dia validado travado no banco: com a chave em trv, a Operação não muda a pessoa naquele dia; o RH e o administrador mudam', async () => {
  const D = '2026-11-25', M = '2026-11';
  const ref = u => doc(db(u), 'situacao', M);
  const ef = (uid, st) => ({ area: 'RECEBIMENTO', data: D, mes: M, st, por: uid, nome: uid, em: serverTimestamp(), mot: '', hist: [] });
  await assertSucceeds(setDoc(ref('liderRec'), { v: { ['T1|' + D]: 'FT' } }, { merge: true }), 'antes de validar o líder lança');
  await assertFails(setDoc(ref('liderRec'), { trv: { ['T1|' + D]: 'RECEBIMENTO' } }, { merge: true }), 'o líder não trava');
  // o líder envia; o RH valida e trava no mesmo lote (como nucleo/data.js › efGravar)
  await assertSucceeds(setDoc(doc(db('liderRec'), 'efetivoDia', `${D}_RECEBIMENTO`), ef('liderRec', 'enviado')));
  const rh = db('rhSo'), b = writeBatch(rh);
  b.set(doc(rh, 'efetivoDia', `${D}_RECEBIMENTO`), ef('rhSo', 'validado'));
  b.set(doc(rh, 'situacao', M), { trv: { ['T1|' + D]: 'RECEBIMENTO', ['T2|' + D]: 'RECEBIMENTO', [`ck|${D}|RECEBIMENTO`]: 'RECEBIMENTO' } }, { merge: true });
  await assertSucceeds(b.commit(), 'o RH valida e trava');
  for (const f of ['v', 'cob', 'he', 'hed', 'jus', 'pt', 'qm']) await assertFails(setDoc(ref('liderRec'), { [f]: { ['T1|' + D]: 'X' } }, { merge: true }), 'travado: ' + f);
  await assertFails(setDoc(ref('coord'), { v: { ['T2|' + D]: 'FT' } }, { merge: true }), 'travado: nem o coordenador');
  await assertFails(setDoc(ref('liderRec'), { ck: { [`ck|${D}|RECEBIMENTO|D`]: 'x' } }, { merge: true }), 'travado: check-in da área');
  await assertFails(setDoc(ref('liderRec'), { v: { ['T1|' + D]: 'AT', ['T9|' + D]: 'FT' }, sitK: 'T9|' + D }, { merge: true }), 'duas chaves, dizendo só a livre');
  await assertFails(setDoc(ref('liderRec'), { v: { ['T1|' + D]: 'AT' }, sitK: 'T9|' + D }, { merge: true }), 'dizendo outra chave');
  await assertFails(setDoc0(ref('liderRec'), { v: { ['T1|' + D]: 'AT' }, sitK: '', atualizadoPor: 'liderRec', atualizadoEm: serverTimestamp() }, { merge: true }), 'sem dizer a chave');
  await assertFails(setDoc(ref('liderRec'), { trv: { ['T1|' + D]: deleteField() } }, { merge: true }), 'o líder não destrava');
  await assertFails(deleteDoc(ref('liderRec')), 'o líder não apaga o mês');
  await assertSucceeds(setDoc(ref('liderRec'), { v: { ['T3|' + D]: 'FT' } }, { merge: true }), 'pessoa fora da trava (entrou depois)');
  await assertSucceeds(setDoc(ref('liderRec'), { v: { ['T1|2026-11-26']: 'FT' } }, { merge: true }), 'outro dia');
  await assertSucceeds(setDoc(ref('liderRec'), { ck: { [`ck|${D}|PREPARAÇÃO|D`]: 'x' } }, { merge: true }), 'check-in de outra área');
  await assertSucceeds(setDoc(ref('rhSo'), { v: { ['T1|' + D]: 'AT' } }, { merge: true }), 'o RH corrige o dia validado');
  await assertSucceeds(setDoc(ref('admin'), { v: { ['T1|' + D]: 'FT' } }, { merge: true }), 'o administrador corrige');
  // o administrador reabre: destrava e o líder volta a lançar
  const ad = db('admin'), r = writeBatch(ad);
  r.set(doc(ad, 'efetivoDia', `${D}_RECEBIMENTO`), ef('admin', 'aberto'));
  r.set(doc(ad, 'situacao', M), { trv: { ['T1|' + D]: deleteField(), ['T2|' + D]: deleteField(), [`ck|${D}|RECEBIMENTO`]: deleteField() } }, { merge: true });
  await assertSucceeds(r.commit(), 'o administrador reabre e destrava');
  await assertSucceeds(setDoc(ref('liderRec'), { v: { ['T1|' + D]: 'P' } }, { merge: true }), 'reaberto: o líder lança');
  // Bateria: a mesma regra
  await env.withSecurityRulesDisabled(async ctx => { await setDoc0(doc(ctx.firestore(), 'b_situacao', M), { trv: { ['B7|' + D]: 'BATERIA 1' } }, { merge: true }); });
  await assertFails(setDoc(doc(db('supBat'), 'b_situacao', M), { v: { ['B7|' + D]: 'FT' } }, { merge: true }), 'Bateria travada');
  await assertSucceeds(setDoc(doc(db('supBat'), 'b_situacao', M), { v: { ['B8|' + D]: 'FT' } }, { merge: true }), 'Bateria livre');
});

test('Indicadores: lê (só lê) os dados por trás dos painéis nos conjuntos do escopo; nada de outro conjunto', async () => {
  await prepAdm();
  const u = 'indPatio';
  for (const [c, id] of [['config', 'sistema'], ['semanas', SEM], ['colaboradores', 'RECEBIMENTO'], ['situacao', '2026-10'], ['freqcomp', 'patio|2026-10'], ['gcolab', 'RECEBIMENTO'], ['seganom', 'a1'], ['seginter', 'i1']]) await assertSucceeds(getDoc(doc(db(u), c, id)), 'lê ' + c);
  await assertSucceeds(getDocs(collection(db(u), 'ferias')), 'férias');
  await assertSucceeds(getDocs(collection(db(u), 'treinos')), 'treinamentos');
  await assertSucceeds(getDocs(query(collection(db(u), 'semanas'), where('mes', '==', '2026-10'))), 'semanas do mês');
  await assertSucceeds(qSeg(u, 'seganom', where('conj', '==', 'patio')), 'anomalias do Pátio');
  // outro conjunto, Equipamentos (fora do escopo) e o que não é indicador
  await assertFails(getDoc(doc(db(u), 'b_semanas', SEM_B1)), 'Bateria fora do escopo');
  await assertFails(getDoc(doc(db(u), 'b_situacao', '2026-10')), 'presença da Bateria');
  await assertFails(getDoc(doc(db(u), 'freqcomp', 'bateria|2026-10')), 'folha da Bateria');
  await assertFails(getDoc(doc(db(u), 'seganom', 'a2')), 'anomalia da Bateria');
  await assertFails(qSeg(u, 'seganom', where('conj', '==', 'bateria')));
  await assertFails(getDoc(doc(db(u), 'eq', 'cadastro')), 'Equipamentos fora do escopo');
  await assertFails(getDoc(doc(db(u), 'gocorr', 'rec1')), 'ocorrências das fichas não');
  await assertFails(getDoc(doc(db(u), 'usuarios', 'admin')), 'usuários não');
  // nada de gravar
  await assertFails(setDoc(doc(db(u), 'situacao', '2026-10'), { v: { 'C001|2026-10-02': 'FT' } }, { merge: true }), 'não lança presença');
  await assertFails(updateDoc(doc(db(u), 'semanas', SEM), { s: { x: 1 } }), 'não aponta');
  await assertFails(updateDoc(doc(db(u), 'freqcomp', 'patio|2026-10'), { grupos: [] }), 'não mexe na folha');
  await assertFails(setDoc(doc(db(u), 'seganom', 'n9'), novaAnom(u)), 'não registra anomalia');
  await assertFails(setDoc(doc(db(u), 'treinos', 't9'), { tipo: 'NR 35', nome: 'X' }), 'não grava treinamento');
  await assertFails(setDoc(doc(db(u), 'ferias', 'f9'), { nome: 'X' }), 'não grava férias');
  // Equipamentos no escopo: lê os lançamentos e o cadastro; não lança
  await assertSucceeds(getDoc(doc(db('indEq'), 'eq', 'cadastro')));
  await assertSucceeds(getDoc(doc(db('indEq'), 'eqlanc', 'l1')));
  await assertFails(setDoc(doc(db('indEq'), 'eqlanc', 'n9'), LANC('indEq')), 'não lança equipamento');
  await assertFails(getDoc(doc(db('indEq'), 'semanas', SEM)), 'Pátio fora do escopo');
  // sem escopo: nenhum conjunto
  for (const [c, id] of [['config', 'sistema'], ['semanas', SEM], ['freqcomp', 'patio|2026-10'], ['seganom', 'a1'], ['eq', 'cadastro']]) await assertFails(getDoc(doc(db('indSemEscopo'), c, id)), 'sem escopo não lê ' + c);
  await assertFails(getDocs(collection(db('indSemEscopo'), 'ferias')), 'sem escopo não lê as férias');
});

test('Gestão › Medição (medicao/{mês}): Gestor e Coordenador da Gestão gravam; Administrativo só lê; os outros não', async () => {
  const ref = (u, m = '2026-11') => doc(db(u), 'medicao', m);
  const mk = u => ({ atualizadoPor: u, atualizadoEm: serverTimestamp() });
  const lanc = u => ({ l: { 'dk_patio_12_2026-11-03': { por: u, nome: 'Fulano', em: '2026-11-04T10:00' } }, ...mk(u) });
  await assertSucceeds(setDoc0(ref('geGestorSo'), lanc('geGestorSo'), { merge: true }), 'Gestor da Gestão marca lançado');
  await assertSucceeds(setDoc0(ref('geCoord'), { man: { m1: { tipo: 'ind', data: '2026-11-05', cat: 'ICCC', desc: 'Divergência', st: 'pendente' } }, ...mk('geCoord') }, { merge: true }), 'Coordenador digita uma correção');
  await assertSucceeds(setDoc0(ref('geCoord'), { l: { 'dk_patio_12_2026-11-03': deleteField() }, ...mk('geCoord') }, { merge: true }), 'Coordenador desmarca');
  await assertSucceeds(setDoc0(ref('admin'), { oc: { dk_par_9: { por: 'admin' } }, ...mk('admin') }, { merge: true }), 'administrador oculta');
  await assertSucceeds(getDoc(ref('geAdmv')), 'Administrativo da Gestão lê');
  await assertFails(setDoc0(ref('geAdmv'), lanc('geAdmv'), { merge: true }), 'Administrativo da Gestão não grava');
  await assertFails(getDoc(ref('supPatio')), 'Supervisor da Gestão não lê');
  await assertFails(getDoc(ref('rhSo')), 'RH sem a Gestão não lê');
  await assertFails(getDoc(ref('indEq')), 'Indicadores não lê');
  await assertFails(setDoc0(ref('geGestorSo'), { l: {} }, { merge: true }), 'sem a marca de quem gravou');
  await assertFails(setDoc0(ref('geGestorSo'), { l: {}, ...mk('geCoord') }, { merge: true }), 'com a marca de outra pessoa');
  await assertFails(setDoc0(ref('geGestorSo'), { outra: 1, ...mk('geGestorSo') }, { merge: true }), 'campo fora da lista');
  await assertFails(setDoc0(ref('geGestorSo', 'nov-2026'), lanc('geGestorSo'), { merge: true }), 'id que não é mês');
  await assertFails(deleteDoc(ref('geGestorSo')), 'Gestor não apaga o mês');
  await assertSucceeds(setDoc0(ref('geCoord'), { aj: { 'patio|execA|2026-11-03': { v: 1, mot: 'Gordura (reforço de outra área)', por: 'geCoord' } }, ...mk('geCoord') }, { merge: true }), 'Coordenador lança ajuste da medição do contrato');
  await assertFails(setDoc0(ref('geAdmv'), { aj: { 'patio|execA|2026-11-04': { v: -1 } }, ...mk('geAdmv') }, { merge: true }), 'Administrativo não lança ajuste');
});

test('Gestão › Medição do contrato (config/medicao): Gestor e Coordenador configuram; Administrativo só lê; os outros não', async () => {
  const ref = u => doc(db(u), 'config', 'medicao');
  const mk = u => ({ atualizadoPor: u, atualizadoEm: serverTimestamp() });
  const cfg = { fun: { execA: { adm: 74, turno: 0 } }, depara: { 'AUXILIAR|A': 'execA' }, eq: { MP01: { cont: 1, h: 9 } } };
  await assertSucceeds(setDoc0(ref('geGestorSo'), { patio: cfg, ...mk('geGestorSo') }, { mergeFields: ['patio', 'atualizadoEm', 'atualizadoPor'] }), 'Gestor da Gestão grava o contratado');
  await assertSucceeds(setDoc0(ref('geCoord'), { bateria: cfg, ...mk('geCoord') }, { merge: true }), 'Coordenador grava');
  await assertSucceeds(getDoc(ref('geAdmv')), 'Administrativo da Gestão lê');
  await assertFails(setDoc0(ref('geAdmv'), { patio: cfg, ...mk('geAdmv') }, { merge: true }), 'Administrativo não grava');
  await assertFails(getDoc(ref('supPatio')), 'Supervisor não lê');
  await assertFails(getDoc(ref('rhSo')), 'RH sem a Gestão não lê');
  await assertFails(setDoc0(ref('geGestorSo'), { sinter: cfg, ...mk('geGestorSo') }, { merge: true }), 'conjunto fora da lista');
  await assertFails(setDoc0(ref('geGestorSo'), { patio: 5, ...mk('geGestorSo') }, { merge: true }), 'conjunto que não é mapa');
  await assertFails(setDoc0(ref('geGestorSo'), { patio: cfg }, { merge: true }), 'sem a marca de quem gravou');
  await assertFails(setDoc0(doc(db('geGestorSo'), 'config', 'sistema'), { x: 1, ...mk('geGestorSo') }, { merge: true }), 'não mexe em outra configuração');
});


test('Medição › Fechamento (medFech/{mês}): Confere confere, só o Gestor fecha com a foto, fechado trava tudo e só o administrador reabre', async () => {
  const M = '2026-10';
  const ref = (u, m = M) => doc(db(u), 'medFech', m);
  const mk = u => ({ atualizadoPor: u, atualizadoEm: serverTimestamp() });
  const h = (a, u) => [{ a, nome: u, em: '2026-11-02T10:00:00Z' }];
  const snap = { patio: { prev: 100, real: 98, fun: { execA: [1, 2] }, eq: {} }, bateria: { prev: 50, real: 50, fun: {}, eq: {} } };
  await assertSucceeds(getDoc(ref('medLeitor')), 'leitura da Medição lê');
  await assertSucceeds(getDoc(ref('geAdmv')), 'Administrativo da Gestão (de antes) lê');
  await assertFails(getDoc(ref('rhSo')), 'RH sem a Medição não lê');
  await assertFails(getDoc(ref('liderRec')), 'líder não lê');
  await assertFails(setDoc0(ref('medLeitor'), { just: { 'ponto|patio|2026-10-03': { txt: 'ok' } }, ...mk('medLeitor') }, { merge: true }), 'leitura não justifica');
  await assertSucceeds(setDoc0(ref('medConf'), { just: { 'ponto|patio|2026-10-03': { txt: 'Conferido com o líder', nome: 'Confere' } }, ...mk('medConf') }, { merge: true }), 'Confere justifica');
  await assertSucceeds(setDoc0(ref('medConf'), { dias: { 'patio|2026-10-03': { por: 'medConf', nome: 'Confere', em: '2026-10-04T08:00:00Z' } }, ...mk('medConf') }, { merge: true }), 'Confere marca o dia conferido');
  await assertFails(setDoc0(ref('medLeitor'), { dias: { 'patio|2026-10-04': { por: 'medLeitor' } }, ...mk('medLeitor') }, { merge: true }), 'leitura não marca dia');
  await assertFails(setDoc0(ref('medConf'), { dias: 5, ...mk('medConf') }, { merge: true }), 'dias que não é mapa');
  await assertFails(setDoc0(ref('medConf'), { st: 'fechado', ver: 1, snap, ...mk('medConf') }, { merge: true }), 'não fecha sem conferir');
  await assertFails(setDoc0(ref('medConf'), { st: 'conferido', hist: h('conferir', 'medConf') }, { merge: true }), 'sem a marca de quem gravou');
  await assertFails(setDoc0(ref('medConf'), { st: 'conferido', outro: 1, ...mk('medConf') }, { merge: true }), 'campo fora da lista');
  await assertFails(setDoc0(ref('medConf', '2026-13'), { st: 'conferido', ...mk('medConf') }, { merge: true }), 'id que não é mês');
  await assertSucceeds(setDoc0(ref('medConf'), { st: 'conferido', conf: { por: 'medConf', nome: 'Confere' }, hist: h('conferir', 'medConf'), ...mk('medConf') }, { merge: true }), 'Confere marca conferida');
  await assertFails(setDoc0(ref('medConf'), { st: 'fechado', ver: 1, snap, ...mk('medConf') }, { merge: true }), 'Confere não fecha');
  await assertFails(setDoc0(ref('medGestor'), { st: 'fechado', ver: 1, ...mk('medGestor') }, { merge: true }), 'fechar sem a foto');
  await assertFails(setDoc0(ref('medGestor'), { st: 'fechado', ver: 3, snap, ...mk('medGestor') }, { merge: true }), 'versão pulando');
  await assertFails(setDoc0(ref('medConf'), { snap, ...mk('medConf') }, { merge: true }), 'foto não muda fora do fechamento');
  await assertSucceeds(setDoc0(ref('medGestor'), { st: 'fechado', ver: 1, snap, fech: { por: 'medGestor' }, ...mk('medGestor') }, { merge: true }), 'Gestor fecha com a foto');
  await assertFails(setDoc0(ref('medConf'), { just: { x: { txt: 'depois' } }, ...mk('medConf') }, { merge: true }), 'fechado: nem justificativa');
  await assertFails(setDoc0(ref('medConf'), { dias: { 'patio|2026-10-05': { por: 'medConf' } }, ...mk('medConf') }, { merge: true }), 'fechado: nem dia conferido');
  await assertFails(setDoc0(ref('medGestor'), { st: 'aberto', ...mk('medGestor') }, { merge: true }), 'Gestor não reabre');
  await assertFails(setDoc0(doc(db('medGestor'), 'medicao', M), { aj: { 'patio|execA|2026-10-03': { v: 1 } }, ...mk('medGestor') }, { merge: true }), 'mês fechado: ajuste travado');
  await assertFails(setDoc0(ref('admin'), { st: 'aberto', snap: {}, ...mk('admin') }, { merge: true }), 'reabrir não apaga a foto');
  await assertSucceeds(setDoc0(ref('admin'), { st: 'aberto', conf: null, hist: h('reabrir', 'admin'), ...mk('admin') }, { merge: true }), 'administrador reabre');
  await assertSucceeds(setDoc0(doc(db('medGestor'), 'medicao', M), { aj: { 'patio|execA|2026-10-03': { v: 1, mot: 'Gordura (reforço de outra área)' } }, ...mk('medGestor') }, { merge: true }), 'reaberto: ajuste volta a valer');
  await assertFails(deleteDoc(ref('admin')), 'ninguém apaga o fechamento');
});

test('Medição › Prévia por período (medPrevia): quem edita a Medição gera, leitura só lê, nada muda depois além de "substituída"', async () => {
  const mk = u => ({ atualizadoPor: u, atualizadoEm: serverTimestamp() });
  const rec = u => ({ cod: 'PV-P-261218-0930', k: 'patio', tipo: 'sem', ini: '2026-12-01', fim: '2026-12-07', st: 'previa', ver: 1, por: u, nome: 'Teste', em: '2026-12-18T09:30', res: { patio: { pes: { prev: 10, real: 9 } } }, ...mk(u) });
  const ref = (u, id = 'pv1') => doc(db(u), 'medPrevia', id);
  await assertSucceeds(setDoc0(ref('medConf'), rec('medConf')), 'Confere gera a prévia');
  await assertSucceeds(getDoc(ref('medLeitor')), 'leitura da Medição lê');
  await assertFails(getDoc(ref('liderRec')), 'líder não lê');
  await assertFails(setDoc0(ref('medLeitor', 'pv2'), rec('medLeitor')), 'leitura não gera');
  await assertFails(setDoc0(ref('medConf', 'pv3'), { ...rec('medConf'), por: 'outro' }), 'em nome de outra pessoa');
  await assertFails(setDoc0(ref('medConf', 'pv4'), { ...rec('medConf'), st: 'substituida' }), 'já nasce substituída');
  await assertFails(setDoc0(ref('medConf', 'pv5'), { ...rec('medConf'), ini: '2026-12-09' }), 'início depois do fim');
  await assertFails(setDoc0(ref('medConf', 'pv6'), { ...rec('medConf'), extra: 1 }), 'campo fora da lista');
  await assertFails(setDoc0(ref('medConf', 'pv7'), { ...rec('medConf'), atualizadoPor: 'x' }), 'sem a marca certa');
  await assertFails(updateDoc(ref('medGestor'), { res: {}, ...mk('medGestor') }), 'números não mudam depois');
  await assertFails(updateDoc(ref('medGestor'), { st: 'atualizada', ...mk('medGestor') }), 'só pode virar substituída');
  await assertSucceeds(updateDoc(ref('medGestor'), { st: 'substituida', ...mk('medGestor') }), 'Gestor marca como substituída');
  await assertFails(deleteDoc(ref('admin')), 'ninguém apaga');
});

test('Medição: Gestor e Confere do módulo gravam ajustes e o contrato (com a glosa); leitura só lê', async () => {
  const mk = u => ({ atualizadoPor: u, atualizadoEm: serverTimestamp() });
  await assertSucceeds(setDoc0(doc(db('medConf'), 'medicao', '2026-11'), { aj: { 'patio|execA|2026-11-03': { v: -1, mot: 'ASO vencido' } }, ...mk('medConf') }, { merge: true }), 'Confere lança ajuste');
  await assertFails(setDoc0(doc(db('medLeitor'), 'medicao', '2026-11'), { aj: { 'patio|execA|2026-11-04': { v: 1 } }, ...mk('medLeitor') }, { merge: true }), 'leitura não lança');
  await assertSucceeds(getDoc(doc(db('medLeitor'), 'config', 'medicao')), 'leitura lê o contrato');
  await assertSucceeds(setDoc0(doc(db('medGestor'), 'config', 'medicao'), { glosa: { 'PNEU FURADO': 1, 'ÁREA NÃO LIBERADA': 0 }, ...mk('medGestor') }, { mergeFields: ['glosa', 'atualizadoEm', 'atualizadoPor'] }), 'Gestor grava a glosa');
  await assertFails(setDoc0(doc(db('medGestor'), 'config', 'medicao'), { glosa: 5, ...mk('medGestor') }, { merge: true }), 'glosa que não é mapa');
  await assertSucceeds(getDoc(doc(db('medLeitor'), 'pontoMed', '2026-11')), 'leitura da Medição lê o resumo do ponto');
  await assertSucceeds(setDoc0(doc(db('medGestor'), 'historico', 'hmed1'), { at: serverTimestamp(), uid: 'medGestor', nome: 'Gestor Medição', t: 'Medição fechada', mod: 'medicao' }), 'grava o histórico da Medição');
});

test('Gestão › Minha agenda (agenda/{id}): cada pessoa lê e grava só os próprios itens; nem o administrador vê os dos outros', async () => {
  const ref = (u, id = 'ag1') => doc(db(u), 'agenda', id);
  const mk = u => ({ atualizadoPor: u, atualizadoEm: serverTimestamp() });
  const item = (u, x = {}) => ({ uid: u, tipo: 'compromisso', titulo: 'Reunião com o cliente', texto: 'Levar o comparativo', data: '2026-11-27', hora: '14:00', feito: false, fixa: false, criadoEm: '2026-11-26T10:00:00Z', ...mk(u), ...x });
  await assertSucceeds(setDoc0(ref('geAdmv'), item('geAdmv')), 'quem tem a Gestão cria na própria agenda');
  await assertSucceeds(getDoc(ref('geAdmv')), 'o dono lê');
  await assertSucceeds(getDocs(query(collection(db('geAdmv'), 'agenda'), where('uid', '==', 'geAdmv'))), 'o dono lista os itens dele');
  await assertSucceeds(setDoc0(ref('geAdmv'), { feito: true, ...mk('geAdmv') }, { merge: true }), 'o dono altera');
  await assertFails(getDoc(ref('admin')), 'o administrador não lê a agenda de outra pessoa');
  await assertFails(getDoc(ref('geGestorSo')), 'o gestor da Gestão não lê a agenda de outra pessoa');
  await assertFails(getDocs(collection(db('geGestorSo'), 'agenda')), 'ninguém lista a agenda de todos');
  await assertFails(getDocs(query(collection(db('geGestorSo'), 'agenda'), where('uid', '==', 'geAdmv'))), 'nem pedindo pelo uid de outra pessoa');
  await assertFails(setDoc0(ref('geGestorSo'), { titulo: 'Mudei', ...mk('geGestorSo') }, { merge: true }), 'outra pessoa não altera');
  await assertFails(setDoc0(ref('geAdmv'), { uid: 'geGestorSo', ...mk('geAdmv') }, { merge: true }), 'o dono não passa o item para outra pessoa');
  await assertFails(setDoc0(ref('geGestorSo', 'ag2'), item('geAdmv', mk('geGestorSo'))), 'não cria na agenda de outra pessoa');
  await assertFails(setDoc0(ref('rhSo', 'ag3'), item('rhSo')), 'sem a Gestão não cria');
  await assertFails(setDoc0(ref('geAdmv', 'ag4'), { ...item('geAdmv'), atualizadoPor: 'geGestorSo' }), 'sem a própria marca de quem gravou');
  await assertFails(setDoc0(ref('geAdmv', 'ag5'), item('geAdmv', { tipo: 'reuniao' })), 'tipo fora da lista');
  await assertFails(setDoc0(ref('geAdmv', 'ag6'), item('geAdmv', { titulo: '' })), 'sem título');
  await assertFails(setDoc0(ref('geAdmv', 'ag7'), item('geAdmv', { hora: '25:00' })), 'hora inválida');
  await assertFails(setDoc0(ref('geAdmv', 'ag8'), item('geAdmv', { outra: 1 })), 'campo fora da lista');
  await assertSucceeds(setDoc0(ref('admin', 'ag9'), item('admin', { tipo: 'nota', data: '', hora: '', fixa: true })), 'o administrador usa a própria agenda');
  await assertFails(deleteDoc(ref('admin')), 'o administrador não apaga a agenda de outra pessoa');
  await assertSucceeds(setDoc0(ref('geAdmv', 'ag10'), item('geAdmv', { tipo: 'tarefa', rep: 'semana', prio: 'alta', etq: 'Pátio', passos: [{ t: 'Separar', ok: true }], link: { m: 'operacao', v: 'oms', act: 'omAbrir', id: 'om1', col: 'patio', r: 'OM: troca' }, apagadoEm: '' })), 'tarefa com repetição, prioridade, etiqueta, passos e ligação');
  await assertFails(setDoc0(ref('geAdmv', 'ag11'), item('geAdmv', { rep: 'ano' })), 'repetição fora da lista');
  await assertFails(setDoc0(ref('geAdmv', 'ag12'), item('geAdmv', { link: { v: 'oms', outro: 'x' } })), 'ligação com campo fora da lista');
  // Anotação compartilhada só para leitura.
  await assertSucceeds(setDoc0(ref('geAdmv', 'nc1'), item('geAdmv', { tipo: 'nota', data: '', hora: '', comp: ['geGestorSo'], compL: ['gestor'] })), 'compartilha uma anotação');
  await assertSucceeds(getDoc(ref('geGestorSo', 'nc1')), 'quem recebeu lê');
  await assertSucceeds(getDocs(query(collection(db('geGestorSo'), 'agenda'), where('comp', 'array-contains', 'geGestorSo'))), 'quem recebeu lista as compartilhadas com ele');
  await assertFails(setDoc0(ref('geGestorSo', 'nc1'), { titulo: 'Mudei', ...mk('geGestorSo') }, { merge: true }), 'quem recebeu não altera');
  await assertFails(deleteDoc(ref('geGestorSo', 'nc1')), 'quem recebeu não apaga');
  await assertFails(getDoc(ref('coordG', 'nc1')), 'quem não recebeu não lê');
  await assertFails(setDoc0(ref('geAdmv', 'nc2'), item('geAdmv', { comp: ['geGestorSo'] })), 'só anotação pode ser compartilhada');
  await assertSucceeds(deleteDoc(ref('geAdmv')), 'o dono apaga');
});


test('Gestão › Escala do mês (escmes): supervisor monta só nas áreas dele, técnico e coordenador aprovam, administrador reabre', async () => {
  const ref = (u, id = 'patio_2027-01') => doc(db(u), 'escmes', id);
  const mk = u => ({ atualizadoPor: u, atualizadoEm: serverTimestamp() });
  const plano = (u, x = {}) => ({ set: 'patio', mes: '2027-01', st: 'rascunho', ini: '2027-01-01', fim: '2027-01-31', rotas: { 'RECEBIMENTO': { C001: 'ROTA 2' } }, atualizadoNome: 'x', ...mk(u), ...x });
  await assertSucceeds(setDoc0(ref('opLiderGeSup'), plano('opLiderGeSup')), 'supervisor da Gestão monta o rascunho na área dele');
  await assertSucceeds(getDoc(ref('liderNovo')), 'quem lê as Atividades do Pátio lê a escala do mês');
  await assertSucceeds(getDoc(ref('rhSo')), 'o RH · Administrativo lê (ajustes em RH › Colaboradores)');
  await assertFails(getDoc(ref('cliSin')), 'quem não tem o Pátio não lê');
  await assertFails(setDoc0(ref('opLiderGeSup'), plano('opLiderGeSup', { rotas: { 'RECEBIMENTO': { C001: 'ROTA 2' }, 'FINAL DO PÁTIO': { C009: 'ROTA 1' } } })), 'supervisor não mexe em área que não é dele');
  await assertSucceeds(setDoc0(ref('geCoordP'), plano('geCoordP', { rotas: { 'RECEBIMENTO': { C001: 'ROTA 2' }, 'FINAL DO PÁTIO': { C009: 'ROTA 1' } } })), 'coordenador da Gestão monta em qualquer área do conjunto');
  await assertFails(setDoc0(ref('liderNovo'), plano('liderNovo')), 'líder não monta');
  await assertFails(setDoc0(ref('geCoordP'), plano('geCoordP', { st: 'aprovado' })), 'quem monta não aprova direto');
  await assertFails(setDoc0(ref('geCoordP'), plano('geCoordP', { st: 'enviado', apCoord: 'geCoordP' })), 'não envia já aprovado');
  await assertFails(setDoc0(ref('geCoordP', 'bateria_2027-01'), plano('geCoordP', { set: 'bateria' })), 'sem o conjunto não monta');
  await assertFails(setDoc0(ref('geCoordP', 'patio_2027-02'), plano('geCoordP')), 'o nome do documento tem de ser conjunto_mês');
  await assertFails(setDoc0(ref('geCoordP'), plano('geCoordP', { outro: 1 })), 'campo fora da lista');
  await assertFails(setDoc0(ref('geCoordP'), plano('geCoordP', { ini: '2027-02-01', fim: '2027-02-28' })), 'o início fica no mês da escala');
  await assertFails(setDoc0(ref('geCoordP'), plano('geCoordP', { ini: '2027-01-16', fim: '2027-01-10' })), 'o fim depois do início');
  await assertFails(setDoc0(ref('geCoordP'), { ...plano('geCoordP'), atualizadoPor: 'admin' }), 'sem a própria marca');
  // período 16/01 a 15/02 e envio
  const env = u => plano(u, { st: 'enviado', ini: '2027-01-16', fim: '2027-02-15', envNome: 'Coord', envEm: '2027-01-02T10:00:00Z', rotas: { 'RECEBIMENTO': { C001: 'ROTA 2' }, 'FINAL DO PÁTIO': { C009: 'ROTA 1' } }, antes: { 'RECEBIMENTO': { C001: 'ROTA 1' }, 'FINAL DO PÁTIO': { C009: 'ROTA 2' } } });
  await assertSucceeds(setDoc0(ref('geCoordP'), env('geCoordP')), 'coordenador envia para aprovação com o período');
  await assertFails(setDoc0(ref('geCoordP'), { ...env('geCoordP'), rotas: { 'RECEBIMENTO': { C001: 'ROTA 3' } } }), 'enviada: quem monta não muda o plano (só cancela)');
  await assertFails(setDoc0(ref('tecPatio'), { ...env('tecPatio'), apCoord: 'tecPatio', apCoordNome: 'T', apCoordEm: 'x' }), 'técnico não aprova no lugar do coordenador');
  await assertFails(setDoc0(ref('tecPatio'), { ...env('tecPatio'), apTec: 'outro', apTecNome: 'T', apTecEm: 'x' }), 'técnico aprova só em nome dele');
  await assertFails(setDoc0(ref('tecPatio'), { ...env('tecPatio'), apTec: 'tecPatio', apTecNome: 'T', apTecEm: 'x', ini: '2027-01-17' }), 'quem aprova não muda o período');
  await assertFails(setDoc0(ref('tecPatio'), { ...env('tecPatio'), st: 'aprovado', apTec: 'tecPatio', apTecNome: 'T', apTecEm: 'x' }), 'aprovada só com as duas aprovações');
  await assertFails(setDoc0(ref('tecBat'), { ...env('tecBat'), apTec: 'tecBat', apTecNome: 'T', apTecEm: 'x' }), 'técnico de outro conjunto não aprova');
  await assertSucceeds(setDoc0(ref('tecPatio'), { ...env('tecPatio'), apTec: 'tecPatio', apTecNome: 'T', apTecEm: 'x' }), 'Técnico de Processo aprova');
  const ap1 = u => ({ ...env(u), apTec: 'tecPatio', apTecNome: 'T', apTecEm: 'x' });
  await assertFails(setDoc0(ref('opLiderGeSup'), { ...ap1('opLiderGeSup'), apCoord: 'opLiderGeSup', apCoordNome: 'S', apCoordEm: 'y', st: 'aprovado' }), 'supervisor não aprova como coordenador');
  await assertSucceeds(setDoc0(ref('geCoordP'), { ...ap1('geCoordP'), apCoord: 'geCoordP', apCoordNome: 'C', apCoordEm: 'y', st: 'aprovado' }), 'coordenador aprova: escala aprovada');
  await assertFails(setDoc0(ref('geCoordP'), plano('geCoordP')), 'aprovada: quem monta não mexe');
  await assertFails(setDoc0(ref('tecPatio'), { ...env('tecPatio'), st: 'rascunho', devMot: 'x', devNome: 'T', devEm: 'z' }), 'aprovada: o técnico não devolve mais');
  await assertSucceeds(setDoc0(ref('admModulo'), plano('admModulo')), 'quem administra as Atividades do Pátio reabre');
  await assertSucceeds(setDoc0(ref('geCoordP'), env('geCoordP')), 'envia de novo');
  await assertFails(setDoc0(ref('tecPatio'), { ...env('tecPatio'), st: 'rascunho' }), 'devolver pede o motivo');
  await assertSucceeds(setDoc0(ref('tecPatio'), { ...env('tecPatio'), st: 'rascunho', devMot: 'Falta gente na rota 2', devNome: 'T', devEm: 'z' }), 'técnico devolve com o motivo');
  await assertFails(deleteDoc(ref('geCoordP')), 'coordenador não apaga');
  await assertSucceeds(deleteDoc(ref('admin')), 'o administrador apaga');
  // movimentação para outra área por período (movs)
  const mv = { C001: { ao: 'RECEBIMENTO', de: 'RECEBIMENTO|ROTA 1', ap: 'FINAL DO PÁTIO', para: 'FINAL DO PÁTIO|ROTA 1', ini: '2027-01-10', fim: '2027-01-20', mot: 'reforço', nome: 'FULANO' } };
  await assertFails(setDoc0(ref('opLiderGeSup'), plano('opLiderGeSup', { movs: mv })), 'supervisor não movimenta para outra área');
  await assertSucceeds(setDoc0(ref('geCoordP'), plano('geCoordP', { movs: mv })), 'coordenador movimenta para outra área por período');
  await assertSucceeds(setDoc0(ref('geCoordP'), plano('geCoordP', { movs: mv, st: 'enviado', envNome: 'C', envEm: 'x' })), 'envia com a movimentação');
  await assertFails(setDoc0(ref('tecPatio'), plano('tecPatio', { movs: {}, st: 'enviado', envNome: 'C', envEm: 'x', apTec: 'tecPatio', apTecNome: 'T', apTecEm: 'x' })), 'quem aprova não tira a movimentação');
  await assertSucceeds(setDoc0(ref('tecPatio'), plano('tecPatio', { movs: mv, st: 'enviado', envNome: 'C', envEm: 'x', apTec: 'tecPatio', apTecNome: 'T', apTecEm: 'x' })), 'técnico aprova com a movimentação');
});
test('Gestão › Reconhecimento (reconh): supervisor lança, líder indica, supervisor confirma, coordenador apaga', async () => {
  const ref = (u, id = 'rc1') => doc(db(u), 'reconh', id);
  const mk = u => ({ atualizadoPor: u, atualizadoEm: serverTimestamp() });
  const dest = (u, x = {}) => ({ comp: '2027-01', conj: 'patio', area: 'RECEBIMENTO', cid: 'C001', mat: '123', nome: 'FULANO', tipo: 'Boa prática', desc: 'Ajudou a isolar a área', pts: 10, st: 'ok', criadoPor: u, criadoNome: u, criadoEm: '2027-01-05T10:00', ...mk(u), ...x });
  await assertSucceeds(setDoc0(ref('opLiderGeSup'), dest('opLiderGeSup')), 'supervisor da Gestão lança já confirmado');
  await assertSucceeds(getDoc(ref('liderNovo')), 'líder da Gestão no Pátio lê');
  await assertFails(getDoc(ref('cliSin')), 'sem a Gestão não lê');
  await assertSucceeds(getDocs(query(collection(db('geCoordP'), 'reconh'), where('comp', '==', '2027-01'), where('conj', '==', 'patio'))), 'a tela consulta mês + conjunto');
  await assertFails(setDoc0(ref('liderNovo', 'rc2'), dest('liderNovo')), 'líder não lança confirmado');
  await assertSucceeds(setDoc0(ref('liderNovo', 'rc2'), dest('liderNovo', { st: 'indicado' })), 'líder indica');
  await assertSucceeds(setDoc0(ref('liderNovo', 'rc2'), dest('liderNovo', { st: 'indicado', desc: 'Texto corrigido pelo líder' })), 'líder corrige o próprio indicado');
  await assertFails(setDoc0(ref('liderNovo', 'rc2'), dest('liderNovo', { st: 'ok' })), 'líder não confirma o próprio');
  await assertSucceeds(setDoc0(ref('opLiderGeSup', 'rc2'), dest('liderNovo', { st: 'ok', confPor: 'opLiderGeSup', confNome: 'S', confEm: 'x', ...mk('opLiderGeSup') })), 'supervisor confirma');
  await assertFails(setDoc0(ref('liderNovo', 'rc2'), dest('liderNovo', { st: 'indicado' })), 'confirmado: o líder não mexe mais');
  await assertFails(deleteDoc(ref('liderNovo', 'rc2')), 'confirmado: o líder não apaga');
  await assertFails(setDoc0(ref('opLiderGeSup', 'rc2'), dest('outro', { ...mk('opLiderGeSup') })), 'não troca o autor');
  await assertFails(setDoc0(ref('opLiderGeSup', 'rc3'), dest('opLiderGeSup', { conj: 'bateria' })), 'sem o conjunto não lança');
  await assertFails(setDoc0(ref('opLiderGeSup', 'rc3'), dest('opLiderGeSup', { desc: 'oi' })), 'descrição curta demais');
  await assertFails(setDoc0(ref('opLiderGeSup', 'rc3'), dest('opLiderGeSup', { pts: 500 })), 'pontos fora do limite');
  await assertFails(setDoc0(ref('opLiderGeSup', 'rc3'), dest('opLiderGeSup', { extra: 1 })), 'campo fora da lista');
  await assertFails(setDoc0(ref('opLiderGeSup', 'rc3'), { ...dest('opLiderGeSup'), atualizadoPor: 'admin' }), 'sem a própria marca');
  await assertFails(setDoc0(ref('cliPatio', 'rc3'), dest('cliPatio')), 'sem a Gestão não lança');
  await assertFails(deleteDoc(ref('opLiderGeSup', 'rc2')), 'supervisor não apaga o de outro');
  await assertSucceeds(deleteDoc(ref('geCoordP', 'rc2')), 'coordenador apaga');
  await assertSucceeds(deleteDoc(ref('admin')), 'o administrador apaga');
});
test('Gestão › Reconhecimento (reconhf): coordenador fecha a folha, que trava os destaques; reabrir destrava', async () => {
  const mk = u => ({ atualizadoPor: u, atualizadoEm: serverTimestamp() });
  const fech = (u, id = 'patio_2027-02') => doc(db(u), 'reconhf', id);
  const dados = (u, x = {}) => ({ comp: '2027-02', conj: 'patio', rk: [{ cid: 'C001', nome: 'FULANO', pos: 1, total: 40, g: [20, 10, 10] }], areas: { RECEBIMENTO: 'C001' }, n: 1, fechPor: u, fechNome: u, fechEm: '2027-02-16T08:00', ...mk(u), ...x });
  const dest = (u, x = {}) => ({ comp: '2027-02', conj: 'patio', area: 'RECEBIMENTO', cid: 'C001', mat: '123', nome: 'FULANO', tipo: 'Boa prática', desc: 'Ajudou a isolar a área', pts: 10, st: 'ok', criadoPor: u, criadoNome: u, criadoEm: '2027-02-05T10:00', ...mk(u), ...x });
  await assertSucceeds(setDoc0(doc(db('opLiderGeSup'), 'reconh', 'rf1'), dest('opLiderGeSup')), 'antes de fechar, o supervisor lança');
  await assertFails(setDoc0(fech('opLiderGeSup'), dados('opLiderGeSup')), 'supervisor não fecha a folha');
  await assertFails(setDoc0(fech('geCoordP', 'patio_2027-03'), dados('geCoordP')), 'o id tem de ser conjunto_mês');
  await assertFails(setDoc0(fech('geCoordP'), dados('geCoordP', { fechPor: 'admin' })), 'fecha só em nome próprio');
  await assertFails(setDoc0(fech('geCoordP'), dados('geCoordP', { extra: 1 })), 'campo fora da lista');
  await assertFails(setDoc0(doc(db('geCoordP'), 'reconhf', 'bateria_2027-02'), dados('geCoordP', { conj: 'bateria' })), 'sem o conjunto não fecha');
  await assertSucceeds(setDoc0(fech('geCoordP'), dados('geCoordP')), 'coordenador fecha');
  await assertFails(setDoc0(fech('geCoordP'), dados('geCoordP', { n: 2 })), 'folha fechada não muda (só reabrindo)');
  await assertSucceeds(getDocs(query(collection(db('liderNovo'), 'reconhf'), where('conj', '==', 'patio'))), 'quem é da Gestão no Pátio lê as folhas fechadas');
  await assertFails(getDoc(fech('cliSin')), 'sem a Gestão não lê');
  await assertFails(setDoc0(doc(db('opLiderGeSup'), 'reconh', 'rf2'), dest('opLiderGeSup')), 'folha fechada: não lança');
  await assertFails(setDoc0(doc(db('opLiderGeSup'), 'reconh', 'rf1'), dest('opLiderGeSup', { desc: 'Mudou depois de fechar' })), 'folha fechada: não muda');
  await assertFails(deleteDoc(doc(db('geCoordP'), 'reconh', 'rf1')), 'folha fechada: nem o coordenador apaga');
  await assertFails(deleteDoc(fech('opLiderGeSup')), 'supervisor não reabre');
  await assertSucceeds(deleteDoc(fech('geCoordP')), 'coordenador reabre');
  await assertSucceeds(setDoc0(doc(db('opLiderGeSup'), 'reconh', 'rf2'), dest('opLiderGeSup')), 'reaberta: volta a lançar');
});
test('Gestão › Reconhecimento (config/reconhecimento): coordenador edita o regulamento, a Gestão lê', async () => {
  const mk = u => ({ atualizadoPor: u, atualizadoEm: serverTimestamp() });
  const cfg = u => doc(db(u), 'config', 'reconhecimento');
  const reg = (u, x = {}) => ({ reg: [{ t: 'Objetivo', l: ['Valorizar quem faz a diferença'] }], regNome: u, regEm: '2027-01-05T10:00', ...mk(u), ...x });
  await assertFails(setDoc0(cfg('opLiderGeSup'), reg('opLiderGeSup')), 'supervisor não edita');
  await assertFails(setDoc0(cfg('geCoordP'), reg('geCoordP', { extra: 1 })), 'campo fora da lista');
  await assertFails(setDoc0(cfg('geCoordP'), reg('geCoordP', { reg: 'texto' })), 'reg é lista');
  await assertFails(setDoc0(cfg('geCoordP'), { ...reg('geCoordP'), atualizadoPor: 'admin' }), 'sem a própria marca');
  await assertSucceeds(setDoc0(cfg('geCoordP'), reg('geCoordP')), 'coordenador edita');
  await assertSucceeds(getDoc(cfg('liderNovo')), 'líder da Gestão lê');
  await assertFails(getDoc(cfg('cliSin')), 'sem a Gestão não lê');
  await assertSucceeds(setDoc0(cfg('admin'), reg('admin')), 'o administrador edita');
});
test('Administração › Processos e rotina (processos/config, rotina/{id}): só o administrador lê e grava', async () => {
  const mk = u => ({ atualizadoPor: u, atualizadoEm: serverTimestamp() });
  const cfg = u => doc(db(u), 'processos', 'config');
  const rot = (u, id = 'P07_2026-11-17') => doc(db(u), 'rotina', id);
  const marcaT = (u, x = {}) => ({ pid: 'P07', data: '2026-11-17', status: 'feita', passos: [true, true, false], obs: 'ok', feitaEm: '2026-11-17T15:00:00Z', ...mk(u), ...x });
  await assertSucceeds(setDoc0(cfg('admin'), { desde: '2026-11-17', dono: 'admin', donoNome: 'Admin', itens: { P07: { dikma: 'Coordenação' } }, ...mk('admin') }, { merge: true }), 'administrador grava os processos');
  await assertSucceeds(getDoc(cfg('admin')), 'administrador lê');
  await assertSucceeds(setDoc0(rot('admin'), marcaT('admin')), 'administrador marca a rotina');
  await assertSucceeds(getDoc(rot('admin')), 'administrador lê a rotina');
  for (const u of ['geGestorSo', 'opGestorSo', 'rhSo']) {
    await assertFails(getDoc(cfg(u)), `${u} não lê os processos`);
    await assertFails(getDoc(rot(u)), `${u} não lê a rotina`);
    await assertFails(setDoc0(rot(u, 'P08_2026-11-17'), marcaT(u, { pid: 'P08' })), `${u} não marca a rotina`);
  }
  await assertFails(setDoc0(rot('admin', 'P07_2026-11-18'), marcaT('admin')), 'id diferente do processo e do dia');
  await assertFails(setDoc0(rot('admin'), marcaT('admin', { status: 'talvez' })), 'situação fora da lista');
  await assertFails(setDoc0(rot('admin'), marcaT('admin', { outra: 1 })), 'campo fora da lista');
  await assertFails(setDoc0(rot('admin'), { ...marcaT('admin'), atualizadoPor: 'geGestorSo' }), 'sem a própria marca');
  await assertFails(setDoc0(cfg('admin'), { outra: 1, ...mk('admin') }, { merge: true }), 'campo fora da lista nos processos');
});

test('Operação › Solicitações de OM (oms/{id}): líder abre na área, técnico trata, líder finaliza a liberada', async () => {
  const mk = u => ({ atualizadoPor: u, atualizadoEm: serverTimestamp() });
  const ref = (u, id = 'om1') => doc(db(u), 'oms', id);
  const nova = (u, x = {}) => ({ conj: 'patio', area: 'PREPARAÇÃO', titulo: 'Troca de rolete', local: 'Correia 3', tipo: 'corretiva', prio: 'alta', status: 'solicitada', solPor: u, solNome: 'X', hSol: '2026-11-17T07:40', hist: [], ...mk(u), ...x });
  await assertSucceeds(setDoc0(ref('supPatio'), nova('supPatio')), 'supervisor abre na área dele');
  await assertFails(setDoc0(ref('supPatio', 'om2'), nova('supPatio', { area: 'BATERIA 1' })), 'fora da área');
  await assertFails(setDoc0(ref('supPatio', 'om2'), nova('supPatio', { status: 'aprovada' })), 'já aprovada');
  await assertFails(setDoc0(ref('supPatio', 'om2'), nova('supPatio', { solPor: 'admin' })), 'em nome de outra pessoa');
  await assertFails(setDoc0(ref('supPatio', 'om2'), nova('supPatio', { outra: 1 })), 'campo fora da lista');
  await assertSucceeds(getDoc(ref('supPatio')), 'quem tem a Operação no Pátio lê');
  await assertFails(getDoc(ref('rhSo')), 'sem a Operação não lê');
  await assertSucceeds(getDoc(ref('indPatio')), 'Indicadores no Pátio lê (Indicadores › OMs)');
  await assertFails(getDoc(ref('indEq')), 'Indicadores só com Equipamentos não lê');
  await assertFails(setDoc0(ref('supPatio'), { status: 'aprovada', ...mk('supPatio') }, { merge: true }), 'quem abriu não aprova');
  await assertSucceeds(setDoc0(ref('supPatio'), { titulo: 'Troca de rolete travado', ...mk('supPatio') }, { merge: true }), 'quem abriu corrige enquanto está com o técnico');
  await assertSucceeds(setDoc0(ref('opGestorSo'), { status: 'aprovada', hAprov: '2026-11-17T08:00', ...mk('opGestorSo') }, { merge: true }), 'gestor da Operação trata');
  await assertFails(setDoc0(ref('supPatio'), { titulo: 'Mudou depois de aprovada', ...mk('supPatio') }, { merge: true }), 'depois de aprovada, quem abriu não muda');
  await assertSucceeds(setDoc0(ref('admin'), { status: 'liberada', hLib: '2026-11-17T13:00', numero: '4500123', ...mk('admin') }, { merge: true }), 'administrador registra a liberação');
  await assertFails(setDoc0(ref('supPatio'), { status: 'finalizada', hFim: '2026-11-17T16:00', titulo: 'Outro título', ...mk('supPatio') }, { merge: true }), 'ao finalizar, só a hora e a observação');
  await assertSucceeds(setDoc0(ref('supPatio'), { status: 'finalizada', hFim: '2026-11-17T16:00', obsFim: 'ok', ...mk('supPatio') }, { merge: true }), 'líder/supervisor da área finaliza');
  await assertFails(setDoc0(ref('supPatio'), { titulo: 'Editado depois de finalizada', ...mk('supPatio') }, { merge: true }), 'quem abriu não edita depois de aprovada');
  await assertSucceeds(setDoc0(ref('opGestorSo'), { titulo: 'Troca de rolete (editada)', prio: 'baixa', hFim: '2026-11-17T15:30', hist: [{ s: 'editada', em: '2026-11-17T17:00', por: 'opGestorSo', nome: 'X', txt: 'mudou serviço' }], ...mk('opGestorSo') }, { merge: true }), 'quem trata edita a finalizada (dados e horas)');
  await assertFails(setDoc0(ref('opGestorSo'), { conj: 'bateria', ...mk('opGestorSo') }, { merge: true }), 'o conjunto não muda');
  await assertSucceeds(setDoc0(ref('opGestorSo'), { cliente: 'Usuário Pátio', clienteUid: 'leitor', contato: 'Ramal 1234', ...mk('opGestorSo') }, { merge: true }), 'quem trata informa o cliente');
  const cfg = u => doc(db(u), 'config', 'oms');
  await assertSucceeds(setDoc0(cfg('admin'), { clientes: { patio: { uid: 'leitor', nome: 'Usuário Pátio' } }, atualizadoPor: 'admin' }), 'administrador escolhe o cliente do conjunto');
  await assertFails(setDoc0(cfg('opGestorSo'), { clientes: { patio: { uid: 'x', nome: 'X' } } }), 'só o administrador escolhe o cliente');
  await assertFails(setDoc0(cfg('admin'), { clientes: { outro: { uid: 'x' } } }), 'só Pátio e Bateria');
  await assertSucceeds(getDoc(cfg('supPatio')), 'quem está ativo lê o cliente');
  await assertFails(setDoc0(ref('opGestorSo'), { cliente: 'x'.repeat(121), ...mk('opGestorSo') }, { merge: true }), 'cliente com limite de tamanho');
  await assertFails(deleteDoc(ref('supPatio')), 'quem abriu não apaga');
  await assertFails(deleteDoc(ref('tecBat')), 'técnico de outro conjunto não apaga');
  await assertSucceeds(deleteDoc(ref('opGestorSo')), 'quem trata no conjunto apaga');
  // OM planejada (data prevista): quem abre e quem trata cadastram; no dia, o líder da área transforma em solicitação.
  const plan = (u, x = {}) => nova(u, { status: 'planejada', hSol: '', dPrev: '2026-11-20', ...x });
  await assertSucceeds(setDoc0(ref('opGestorSo', 'pl1'), plan('opGestorSo')), 'quem trata planeja');
  await assertSucceeds(setDoc0(ref('supPatio', 'pl2'), plan('supPatio')), 'supervisor planeja na área dele');
  await assertFails(setDoc0(ref('supPatio', 'pl3'), plan('supPatio', { area: 'BATERIA 1' })), 'não planeja fora da área');
  await assertFails(setDoc0(ref('supPatio', 'pl3'), plan('supPatio', { dPrev: '2026-11-200' })), 'data prevista com limite');
  await assertSucceeds(setDoc0(ref('supPatio', 'pl2'), { dPrev: '2026-11-21', ...mk('supPatio') }, { merge: true }), 'quem cadastrou muda a data prevista');
  await assertFails(setDoc0(ref('supPatio', 'pl1'), { status: 'solicitada', hSol: '2026-11-20T07:00', titulo: 'Mudou o serviço', ...mk('supPatio') }, { merge: true }), 'o líder da área só pede, não muda o serviço');
  await assertSucceeds(setDoc0(ref('supPatio', 'pl1'), { status: 'solicitada', hSol: '2026-11-20T07:00', hist: [], ...mk('supPatio') }, { merge: true }), 'o líder da área transforma a planejada em solicitação');
  await assertFails(setDoc0(ref('supPatio', 'pl1'), { status: 'planejada', ...mk('supPatio') }, { merge: true }), 'solicitada não volta a planejada por quem não trata');
  // Parte 2: documentação (não obrigatória), o cliente com Ciente e Liberar, e os prazos do cliente.
  await assertSucceeds(setDoc0(ref('supPatio', 'c1'), nova('supPatio', { docs: { pt: 'ok', apr: 'pend', bloq: 'na' } })), 'documentação na abertura');
  await assertFails(setDoc0(ref('supPatio', 'c2'), nova('supPatio', { docs: { pt: 'sim' } })), 'documentação com valor fora da lista');
  await assertFails(setDoc0(ref('supPatio', 'c2'), nova('supPatio', { docs: { epi: 'ok' } })), 'item de documentação que não existe');
  await assertSucceeds(setDoc0(ref('opGestorSo', 'c1'), { status: 'enviada', clienteUid: 'cliPatio', cliente: 'Usuário Pátio', hEnvio: '2026-11-17T09:00', ...mk('opGestorSo') }, { merge: true }), 'quem trata envia ao cliente');
  await assertSucceeds(setDoc0(ref('supPatio', 'c1'), { docs: { pt: 'ok', apr: 'ok', bloq: 'na' }, ...mk('supPatio') }, { merge: true }), 'o líder da área marca a documentação com a OM já com o cliente');
  await assertFails(setDoc0(ref('supPatio', 'c1'), { docs: { pt: 'ok' }, titulo: 'Mudou o serviço', ...mk('supPatio') }, { merge: true }), 'junto com a documentação, nada mais');
  await assertFails(setDoc0(ref('cliPatio', 'c1'), { docs: { pt: 'pend' }, ...mk('cliPatio') }, { merge: true }), 'o cliente não mexe na documentação');
  await assertSucceeds(getDoc(ref('cliPatio', 'c1')), 'o cliente lê a OM');
  await assertSucceeds(setDoc0(ref('cliPatio', 'c1'), { hCiente: '2026-11-17T09:10', cienteNome: 'Usuário Pátio', hist: [{ s: 'ciente' }], ...mk('cliPatio') }, { merge: true }), 'o cliente toca em Ciente');
  await assertFails(setDoc0(ref('cliPatio', 'c1'), { hCiente: '2026-11-17T09:11', prio: 'baixa', ...mk('cliPatio') }, { merge: true }), 'no Ciente, só a hora e o nome');
  await assertFails(setDoc0(ref('cliPatio', 'c1'), { status: 'liberada', hLib: '2026-11-17T10:00', ...mk('cliPatio') }, { merge: true }), 'a liberação do cliente vai marcada libCli');
  await assertFails(setDoc0(ref('cliPatio', 'c1'), { status: 'finalizada', hFim: '2026-11-17T10:00', ...mk('cliPatio') }, { merge: true }), 'o cliente não finaliza');
  await assertFails(setDoc0(ref('cliPatio', 'c1'), { status: 'liberada', hLib: '2026-11-17T10:00', libCli: true, libNome: 'Usuário Pátio', numero: '4500200', hist: [], ...mk('cliPatio') }, { merge: true }), 'sem a hora do eletricista, não libera');
  await assertSucceeds(setDoc0(ref('cliPatio', 'c1'), { status: 'liberada', hLib: '2026-11-17T10:00', hEletr: '2026-11-17T09:55', libCli: true, libNome: 'Usuário Pátio', numero: '4500200', hist: [], ...mk('cliPatio') }, { merge: true }), 'o cliente libera');
  await assertFails(setDoc0(ref('cliPatio', 'c1'), { hLib: '2026-11-17T11:00', ...mk('cliPatio') }, { merge: true }), 'depois de liberada, o cliente não muda a hora');
  await assertSucceeds(setDoc0(ref('supPatio', 'c3'), nova('supPatio')), 'outra OM');
  await assertSucceeds(setDoc0(ref('opGestorSo', 'c3'), { status: 'enviada', clienteUid: 'admin', hEnvio: '2026-11-17T09:00', ...mk('opGestorSo') }, { merge: true }), 'enviada a outro cliente');
  await assertFails(setDoc0(ref('cliPatio', 'c3'), { status: 'liberada', hLib: '2026-11-17T10:00', libCli: true, ...mk('cliPatio') }, { merge: true }), 'só o cliente da OM libera');
  await assertSucceeds(setDoc0(ref('tecPatio', 'c3'), { status: 'liberada', hLib: '2026-11-17T10:00', libCli: false, libNome: 'Técnico', ...mk('tecPatio') }, { merge: true }), 'o técnico registra se o cliente liberou por fora');
  await assertSucceeds(setDoc0(cfg('admin'), { prazos: { emergencia: 2, alta: 12, media: 48, baixa: 0 }, atualizadoPor: 'admin' }, { merge: true }), 'administrador muda os prazos');
  await assertFails(setDoc0(cfg('admin'), { prazos: { alta: 1.5 } }, { merge: true }), 'prazo em horas inteiras');
  await assertFails(setDoc0(cfg('admin'), { prazos: { alta: 721 } }, { merge: true }), 'prazo até 720 h');
  await assertFails(setDoc0(cfg('admin'), { prazos: { urgente: 2 } }, { merge: true }), 'só as prioridades');
  await assertFails(setDoc0(cfg('tecPatio'), { prazos: { alta: 4 } }, { merge: true }), 'só o administrador muda os prazos');
});

test('OMs: o cliente recusa ou cancela com motivo; observações no histórico', async () => {
  const mk = u => ({ atualizadoPor: u, atualizadoEm: serverTimestamp() });
  const ref = (u, id) => doc(db(u), 'oms', id);
  const nova = (u, x = {}) => ({ conj: 'patio', area: 'PREPARAÇÃO', titulo: 'Troca de rolete', local: 'Correia 3', tipo: 'corretiva', prio: 'alta', status: 'solicitada', solPor: u, solNome: 'X', hSol: '2026-11-17T07:40', hist: [], ...mk(u), ...x });
  const env = { status: 'enviada', clienteUid: 'cliPatio', cliente: 'Usuário Pátio', hEnvio: '2026-11-17T09:00' };
  const h1 = [{ s: 'recusada', em: '2026-11-17T09:30', por: 'cliPatio', txt: 'Falta a APR', obs: 'Amanhã às 7h' }];
  for (const id of ['r1', 'r2', 'r3']) {
    await assertSucceeds(setDoc0(ref('supPatio', id), nova('supPatio')), 'abre ' + id);
    await assertSucceeds(setDoc0(ref('opGestorSo', id), { ...env, ...mk('opGestorSo') }, { merge: true }), 'envia ' + id);
  }
  // Observação avulsa: o cliente, o líder da área e quem trata escrevem no histórico sem mudar a situação.
  await assertSucceeds(setDoc0(ref('cliPatio', 'r1'), { hist: [{ s: 'observacao', em: '2026-11-17T09:10', obs: 'Só depois das 14h' }], ...mk('cliPatio') }, { merge: true }), 'cliente deixa observação');
  await assertSucceeds(setDoc0(ref('supPatio', 'r1'), { hist: [{ s: 'observacao', em: '2026-11-17T09:12', obs: 'Ok' }], ...mk('supPatio') }, { merge: true }), 'líder da área deixa observação');
  await assertFails(setDoc0(ref('cliPatio', 'r1'), { hist: [], titulo: 'Outro serviço', ...mk('cliPatio') }, { merge: true }), 'o cliente não muda o serviço');
  // Recusa pelo cliente.
  await assertFails(setDoc0(ref('cliPatio', 'r1'), { status: 'recusada', motivo: 'Não', hCanc: '2026-11-17T09:30', cancNome: 'U', cancCli: true, hist: h1, ...mk('cliPatio') }, { merge: true }), 'recusa sem motivo');
  await assertFails(setDoc0(ref('cliPatio', 'r1'), { status: 'recusada', motivo: 'Falta a APR', hCanc: '2026-11-17T09:30', cancNome: 'U', cancCli: false, hist: h1, ...mk('cliPatio') }, { merge: true }), 'recusa do cliente fica marcada como dele');
  await assertFails(setDoc0(ref('cliPatio', 'r1'), { status: 'recusada', motivo: 'Falta a APR', hCanc: '2026-11-17T09:30', cancCli: true, numero: '999', hist: h1, ...mk('cliPatio') }, { merge: true }), 'ao recusar, não muda outros campos');
  await assertSucceeds(setDoc0(ref('cliPatio', 'r1'), { status: 'recusada', motivo: 'Falta a APR', hCanc: '2026-11-17T09:30', cancNome: 'Usuário Pátio', cancCli: true, hist: h1, ...mk('cliPatio') }, { merge: true }), 'o cliente recusa');
  await assertFails(setDoc0(ref('cliPatio', 'r1'), { status: 'liberada', hLib: '2026-11-17T10:00', libCli: true, ...mk('cliPatio') }, { merge: true }), 'recusada: o cliente não libera sem o reenvio');
  await assertSucceeds(setDoc0(ref('supPatio', 'r1'), { docs: { pt: 'ok', apr: 'ok' }, ...mk('supPatio') }, { merge: true }), 'recusada: o líder da área ajusta a documentação');
  await assertSucceeds(setDoc0(ref('tecPatio', 'r1'), { status: 'enviada', motivo: '', hCanc: '', cancNome: '', cancCli: false, hCiente: '', cienteNome: '', hEnvio: '2026-11-17T11:00', ...mk('tecPatio') }, { merge: true }), 'o técnico reenvia');
  // Cancelamento pelo cliente: com a OM com ele e já liberada.
  await assertSucceeds(setDoc0(ref('cliPatio', 'r2'), { status: 'cancelada', motivo: 'Serviço não precisa mais', hCanc: '2026-11-17T09:40', cancNome: 'Usuário Pátio', cancCli: true, ...mk('cliPatio') }, { merge: true }), 'o cliente cancela a enviada');
  await assertFails(setDoc0(ref('cliPatio', 'r3'), { status: 'liberada', hLib: '2026-11-17T10:00', hEletr: '2026-11-17T09:50', libCli: true, libNome: 'Usuário Pátio', ...mk('cliPatio') }, { merge: true }), 'sem a OM atribuída, não libera');
  await assertSucceeds(setDoc0(ref('cliPatio', 'r3'), { hCiente: '2026-11-17T09:20', cienteNome: 'Usuário Pátio', numero: '4500210', ...mk('cliPatio') }, { merge: true }), 'OM atribuída');
  await assertSucceeds(setDoc0(ref('cliPatio', 'r3'), { status: 'liberada', hLib: '2026-11-17T10:00', hEletr: '2026-11-17T09:50', libCli: true, libNome: 'Usuário Pátio', ...mk('cliPatio') }, { merge: true }), 'libera');
  await assertSucceeds(setDoc0(ref('cliPatio', 'r3'), { hist: [{ s: 'observacao', em: '2026-11-17T10:05', obs: 'Área isolada' }], ...mk('cliPatio') }, { merge: true }), 'liberada: o cliente deixa observação');
  await assertFails(setDoc0(ref('cliPatio', 'r3'), { status: 'recusada', motivo: 'Mudou de ideia', hCanc: '2026-11-17T10:10', cancCli: true, ...mk('cliPatio') }, { merge: true }), 'liberada não se recusa (cancela)');
  await assertSucceeds(setDoc0(ref('cliPatio', 'r3'), { status: 'cancelada', motivo: 'Equipamento entrou em produção', hCanc: '2026-11-17T10:10', cancNome: 'Usuário Pátio', cancCli: true, ...mk('cliPatio') }, { merge: true }), 'o cliente cancela a liberada');
  await assertFails(setDoc0(ref('cliPatio', 'r2'), { status: 'enviada', ...mk('cliPatio') }, { merge: true }), 'cancelada: o cliente não reabre');
  // Quem abriu cancela, mas não em nome do cliente.
  await assertSucceeds(setDoc0(ref('supPatio', 'r4'), nova('supPatio')), 'abre r4');
  await assertFails(setDoc0(ref('supPatio', 'r4'), { status: 'cancelada', motivo: 'Aberta em dobro', cancCli: true, ...mk('supPatio') }, { merge: true }), 'quem abriu não marca como do cliente');
  await assertSucceeds(setDoc0(ref('supPatio', 'r4'), { status: 'cancelada', motivo: 'Aberta em dobro', hCanc: '2026-11-17T08:00', cancNome: 'X', cancCli: false, ...mk('supPatio') }, { merge: true }), 'quem abriu cancela');
});

test('OMs: preventivas que se repetem (omsrec/{id}) e a OM planejada criada com id fixo', async () => {
  const mk = u => ({ atualizadoPor: u, atualizadoEm: serverTimestamp() });
  const ref = (u, id = 'r1') => doc(db(u), 'omsrec', id);
  const rec = (u, x = {}) => ({ conj: 'patio', area: 'RECEBIMENTO', local: 'Correia 2', equip: 'TC-02', titulo: 'Lubrificar mancais', desc: '', prio: 'baixa', freq: 'semana', dias: [0, 3], dia: 0, inicio: '2026-11-24', ativa: true, ate: '', criadoPor: u, criadoNome: 'X', ...mk(u), ...x });
  await assertSucceeds(setDoc0(ref('opGestorSo'), rec('opGestorSo')), 'quem trata no conjunto cadastra');
  await assertFails(setDoc0(ref('supPatio', 'r2'), rec('supPatio')), 'líder/supervisor não cadastra');
  await assertFails(setDoc0(ref('opGestorSo', 'r2'), rec('opGestorSo', { conj: 'bateria' })), 'fora do conjunto dele');
  await assertFails(setDoc0(ref('opGestorSo', 'r2'), rec('opGestorSo', { freq: 'dia' })), 'frequência fora da lista');
  await assertFails(setDoc0(ref('opGestorSo', 'r2'), rec('opGestorSo', { outra: 1 })), 'campo fora da lista');
  await assertFails(setDoc0(ref('opGestorSo', 'r2'), { ...rec('opGestorSo'), atualizadoPor: 'admin' }), 'em nome de outra pessoa');
  await assertSucceeds(setDoc0(ref('opGestorSo'), { ate: '2026-12-15', ...mk('opGestorSo') }, { merge: true }), 'marca até onde já planejou');
  await assertFails(setDoc0(ref('opGestorSo'), { conj: 'bateria', ...mk('opGestorSo') }, { merge: true }), 'o conjunto não muda');
  await assertSucceeds(getDoc(ref('supPatio')), 'quem tem a Operação no Pátio lê');
  await assertFails(getDoc(ref('rhSo')), 'sem a Operação não lê');
  // A OM planejada da data, com o id fixo, criada pelas regras de oms/{id} (status planejada, em nome de quem trata).
  const om = doc(db('opGestorSo'), 'oms', 'Rr1_20261126');
  const nova = { conj: 'patio', area: 'RECEBIMENTO', local: 'Correia 2', equip: 'TC-02', titulo: 'Lubrificar mancais', desc: '', tipo: 'preventiva', prio: 'baixa', status: 'planejada', dPrev: '2026-11-26', hSol: '', docs: {}, solPor: 'opGestorSo', solNome: 'X', criadoEm: '2026-11-24T10:00:00.000Z', hist: [], ...mk('opGestorSo') };
  await assertSucceeds(setDoc0(om, nova), 'cria a planejada');
  await assertFails(setDoc0(doc(db('admin'), 'oms', 'Rr1_20261126'), { ...nova, solPor: 'admin', ...mk('admin') }), 'outra pessoa não cria de novo por cima');
  await assertFails(deleteDoc(ref('supPatio')), 'líder não apaga a preventiva');
  await assertSucceeds(deleteDoc(ref('opGestorSo')), 'quem trata apaga');
});

test('OMs: alerta na tela (omaviso): líder avisa o técnico, técnico avisa o cliente, cada um marca que viu', async () => {
  const ref = (u, id) => doc(db(u), 'omaviso', id);
  const av = (u, x = {}) => ({ conj: 'patio', omId: 'om1', titulo: 'Troca de rolete', para: 'tec:patio', msg: 'Preciso do bloqueio hoje', de: u, deNome: 'X', em: serverTimestamp(), hEm: '2026-12-15T07:40', ...x });
  await assertSucceeds(setDoc0(ref('supPatio', 'a1'), av('supPatio')), 'líder do Pátio avisa o técnico do Pátio');
  await assertFails(setDoc0(ref('supPatio', 'a2'), av('supPatio', { conj: 'bateria', para: 'tec:bateria' })), 'fora do conjunto dele');
  await assertFails(setDoc0(ref('supPatio', 'a2'), av('supPatio', { para: 'cliPatio' })), 'líder não avisa o cliente');
  await assertFails(setDoc0(ref('supPatio', 'a2'), av('supPatio', { de: 'tecPatio' })), 'em nome de outra pessoa');
  await assertFails(setDoc0(ref('supPatio', 'a2'), av('supPatio', { outro: 1 })), 'campo fora da lista');
  await assertFails(setDoc0(ref('supPatio', 'a2'), av('supPatio', { msg: 'x'.repeat(601) })), 'mensagem grande demais');
  await assertFails(setDoc0(ref('supPatio', 'a2'), av('supPatio', { vistos: { tecPatio: 'T|x' } })), 'não nasce como visto');
  await assertFails(setDoc0(ref('cliPatio', 'a2'), av('cliPatio')), 'somente leitura não avisa o técnico');
  await assertSucceeds(setDoc0(ref('tecPatio', 'a3'), av('tecPatio', { para: 'cliPatio' })), 'técnico avisa o cliente');
  await assertSucceeds(getDoc(ref('tecPatio', 'a1')), 'o técnico lê o alerta dele');
  await assertSucceeds(getDoc(ref('supPatio', 'a1')), 'quem mandou lê');
  await assertFails(getDoc(ref('cliPatio', 'a1')), 'o cliente não lê o alerta do técnico');
  await assertSucceeds(getDoc(ref('cliPatio', 'a3')), 'o cliente lê o alerta dele');
  await assertSucceeds(getDocs(query(collection(db('tecPatio'), 'omaviso'), where('para', '==', 'tec:patio'), where('em', '>=', new Date(Date.now() - 7 * 864e5)))), 'o técnico escuta a caixa dos técnicos do Pátio');
  await assertSucceeds(getDocs(query(collection(db('cliPatio'), 'omaviso'), where('para', '==', 'cliPatio'), where('em', '>=', new Date(Date.now() - 7 * 864e5)))), 'o cliente escuta a caixa dele');
  await assertFails(getDocs(query(collection(db('cliPatio'), 'omaviso'), where('para', '==', 'tec:patio'))), 'o cliente não escuta a caixa dos técnicos');
  await assertSucceeds(getDocs(query(collection(db('supPatio'), 'omaviso'), where('omId', '==', 'om1'), where('de', '==', 'supPatio'))), 'quem mandou vê os alertas dele na OM');
  await assertSucceeds(setDoc0(ref('tecPatio', 'a1'), { vistos: { tecPatio: 'Técnico|2026-12-15T07:45' } }, { merge: true }), 'o técnico marca que viu');
  await assertFails(setDoc0(ref('tecPatio', 'a1'), { vistos: { outro: 'X|2026-12-15T07:45' } }, { merge: true }), 'não marca em nome de outro');
  await assertFails(setDoc0(ref('tecPatio', 'a1'), { msg: 'mudei' }, { merge: true }), 'não muda a mensagem');
  await assertSucceeds(setDoc0(ref('cliPatio', 'a3'), { vistos: { cliPatio: 'Cliente|2026-12-15T08:00' } }, { merge: true }), 'o cliente marca que viu');
  await assertFails(setDoc0(ref('supPatio', 'a3'), { vistos: { supPatio: 'X|2026-12-15T08:00' } }, { merge: true }), 'quem não recebe não marca');
  await assertFails(deleteDoc(ref('tecPatio', 'a1')), 'quem recebe não apaga');
  await assertSucceeds(deleteDoc(ref('supPatio', 'a1')), 'quem mandou apaga');
});

test('OMs: processo do bloqueio (OM atribuída com número, horas da sala e do eletricista, desbloqueio)', async () => {
  const mk = u => ({ atualizadoPor: u, atualizadoEm: serverTimestamp() });
  const ref = (u, id) => doc(db(u), 'oms', id);
  const nova = (u, x = {}) => ({ conj: 'patio', area: 'PREPARAÇÃO', titulo: 'Troca de rolete', local: 'Correia 3', tipo: 'corretiva', prio: 'alta', status: 'solicitada', solPor: u, solNome: 'X', hSol: '2026-11-17T07:40', hist: [], ...mk(u), ...x });
  await assertSucceeds(setDoc0(ref('supPatio', 'b1'), nova('supPatio')), 'abre');
  await assertSucceeds(setDoc0(ref('tecPatio', 'b1'), { status: 'enviada', hAprov: '2026-11-17T08:00', hEnvio: '2026-11-17T08:00', clienteUid: 'cliPatio', cliente: 'Usuário Pátio', ...mk('tecPatio') }, { merge: true }), 'o técnico aprova e envia num toque');
  await assertSucceeds(setDoc0(ref('cliPatio', 'b1'), { hCiente: '2026-11-17T08:20', cienteNome: 'Usuário Pátio', numero: '4500300', ...mk('cliPatio') }, { merge: true }), 'o cliente marca OM atribuída com o número');
  await assertFails(setDoc0(ref('cliPatio', 'b1'), { hSala: '2026-11-17T08:30', ...mk('cliPatio') }, { merge: true }), 'as horas da sala vão junto com a liberação');
  await assertFails(setDoc0(ref('cliPatio', 'b1'), { status: 'liberada', hLib: '2026-11-17T09:30', libCli: true, hEletr: '2026-11-17T09:10 e mais texto', ...mk('cliPatio') }, { merge: true }), 'hora no tamanho certo');
  await assertSucceeds(setDoc0(ref('cliPatio', 'b1'), { status: 'liberada', hLib: '2026-11-17T09:30', libCli: true, libNome: 'Usuário Pátio', hSala: '2026-11-17T08:30', hEletr: '2026-11-17T09:10', ...mk('cliPatio') }, { merge: true }), 'o cliente libera com as horas da sala e do eletricista');
  await assertFails(setDoc0(ref('cliPatio', 'b1'), { hDesb: '2026-11-17T12:30', ...mk('cliPatio') }, { merge: true }), 'o cliente não marca o desbloqueio');
  await assertSucceeds(setDoc0(ref('supPatio', 'b1'), { status: 'finalizada', hFim: '2026-11-17T12:00', obsFim: '', ...mk('supPatio') }, { merge: true }), 'o líder finaliza sem o desbloqueio');
  await assertFails(setDoc0(ref('supPatio', 'b1'), { hDesb: '2026-11-17T12:30', hFim: '2026-11-17T11:00', ...mk('supPatio') }, { merge: true }), 'depois de finalizada, só a hora do desbloqueio');
  await assertSucceeds(setDoc0(ref('supPatio', 'b1'), { hDesb: '2026-11-17T12:30', hist: [{ s: 'desbloqueio', em: '2026-11-17T12:30' }], ...mk('supPatio') }, { merge: true }), 'o líder marca o desbloqueio depois');
  await assertFails(setDoc0(ref('supPatio', 'b1'), { hDesb: '2026-11-17T12:40', ...mk('supPatio') }, { merge: true }), 'desbloqueio marcado uma vez só');
  await assertSucceeds(setDoc0(ref('supPatio', 'b2'), nova('supPatio')), 'outra OM');
  await assertSucceeds(setDoc0(ref('tecPatio', 'b2'), { status: 'liberada', hLib: '2026-11-17T10:00', libCli: false, ...mk('tecPatio') }, { merge: true }), 'liberada');
  await assertSucceeds(setDoc0(ref('supPatio', 'b2'), { status: 'finalizada', hFim: '2026-11-17T12:00', hDesb: '2026-11-17T12:20', ...mk('supPatio') }, { merge: true }), 'o líder finaliza já com o desbloqueio');
});

test('Coleção antiga documentos (tela saiu em 17/11/2026): ninguém lê nem grava pelo sistema', async () => {
  await env.withSecurityRulesDisabled(async ctx => { await setDoc(doc(ctx.firestore(), 'documentos', 'velho1'), { tipo: 'POP', titulo: 'x' }); });
  for (const u of ['admin', 'geGestorSo', 'geCoord']) {
    await assertFails(getDoc(doc(db(u), 'documentos', 'velho1')), `${u} não lê`);
    await assertFails(setDoc(doc(db(u), 'documentos', 'novo1'), { tipo: 'POP' }), `${u} não grava`);
    await assertFails(deleteDoc(doc(db(u), 'documentos', 'velho1')), `${u} não apaga`);
  }
});

test('Indicadores do contrato (config/indicadores): quem tem Indicadores lê; só o Gestor dos Indicadores e o administrador gravam', async () => {
  const ref = u => doc(db(u), 'config', 'indicadores');
  const ok = { metas: { abs: 3, he: 200 }, valores: { '2026-10': { iccc: 96.5, iccp: null } }, hist: { 'patio|2026-10': { esc: 400, aus: 9, em: '2026-11-01' } }, atualizadoEm: serverTimestamp(), por: 'Gestor' };
  await assertSucceeds(setDoc0(ref('indEq'), ok, { merge: true }), 'Gestor dos Indicadores grava metas, valores e histórico');
  await assertSucceeds(setDoc0(ref('admin'), { valores: { '2026-11': { iccc: 97, iccp: 95 } }, atualizadoEm: serverTimestamp(), por: 'Admin' }, { merge: true }), 'administrador grava');
  await assertSucceeds(getDoc(ref('indPatio')), '"Vê" lê');
  await assertSucceeds(getDoc(ref('indSemEscopo')), 'Gestor sem escopo lê');
  await assertFails(setDoc0(ref('indPatio'), { metas: { abs: 5 } }, { merge: true }), '"Vê" não grava');
  await assertFails(getDoc(ref('liderRec')), 'quem não tem Indicadores não lê');
  await assertFails(setDoc0(ref('liderRec'), { metas: { abs: 5 } }, { merge: true }), 'quem não tem Indicadores não grava');
  await assertFails(setDoc0(ref('indEq'), { outra: 1 }, { merge: true }), 'campo fora da lista');
  await assertFails(setDoc0(ref('indEq'), { metas: { xyz: 1 } }, { merge: true }), 'meta que não existe');
  await assertFails(deleteDoc(ref('indEq')), 'Gestor não apaga');
});

test('Folha de ponto (ponto/{dia}): batidas só para o RH · Administrativo e o administrador', async () => {
  const ref = (u, id = '2026-12-07') => doc(db(u), 'ponto', id);
  const dia = (u, x = {}) => ({ p: { 1001: { b: '07:00 11:00 12:00 17:00', pv: '', s: '1:540' } }, n: 1, dia: '2026-12-07', parcial: false, arq: 'ponto.XLS', gerado: '2026-12-08', hora: '10:07', por: u, porNome: u, em: serverTimestamp(), ...x });
  await assertSucceeds(setDoc0(ref('rhSo'), dia('rhSo')), 'o RH · Administrativo grava o dia');
  await assertSucceeds(setDoc0(ref('admin', '2026-12-08'), dia('admin', { dia: '2026-12-08', parcial: true })), 'o administrador grava o dia parcial');
  await assertSucceeds(setDoc0(ref('rhSo', '2026-12-06'), dia('rhSo', { dia: '2026-12-06', todos: '1001,1002' })), 'com a lista de matrículas do arquivo');
  await assertFails(setDoc0(ref('rhSo', '2026-12-02'), dia('rhSo', { dia: '2026-12-02', todos: ['1001'] })), 'a lista é texto');
  await assertSucceeds(getDoc(ref('rhSo')), 'o RH lê');
  await assertSucceeds(getDocs(query(collection(db('rhSo'), 'ponto'), where('dia', '>=', '2026-11-16'), where('dia', '<=', '2026-12-15'))), 'o RH lê a competência');
  for (const u of ['supPatio', 'cliPatio', 'rhLeitorNovo', 'liderNovo', 'gestorP']) await assertFails(getDoc(ref(u)), `${u} não lê o ponto`);
  await assertFails(setDoc0(ref('liderNovo', '2026-12-06'), dia('liderNovo', { dia: '2026-12-06' })), 'o líder não grava');
  await assertFails(setDoc0(ref('rhSo', '2026-12-05'), dia('rhSo')), 'o dia do documento tem de ser o do id');
  await assertFails(setDoc0(ref('rhSo', 'xx'), dia('rhSo', { dia: 'xx' })), 'id que não é data');
  await assertFails(setDoc0(ref('rhSo', '2026-12-04'), dia('outro', { dia: '2026-12-04' })), 'não grava em nome de outra pessoa');
  await assertFails(setDoc0(ref('rhSo', '2026-12-03'), dia('rhSo', { dia: '2026-12-03', nome: 'X' })), 'campo fora da lista');
  await assertFails(deleteDoc(ref('liderNovo')), 'o líder não apaga');
  await assertSucceeds(deleteDoc(ref('rhSo', '2026-12-08')), 'o RH apaga');
  // Para o líder (pontoLider/{conjunto}): só o código e a entrada; lê quem lê a Escala do conjunto, grava o RH.
  const pl = (u, x = {}) => ({ d: { '2026-12-07': { 1001: 'FT|' } }, todos: '1001', gerado: '2026-12-08', hora: '10:07', por: u, em: serverTimestamp(), ...x });
  await assertSucceeds(setDoc0(doc(db('rhSo'), 'pontoLider', 'patio'), pl('rhSo')), 'o RH grava o ponto do líder');
  await assertFails(setDoc0(doc(db('rhSo'), 'pontoLider', 'outro'), pl('rhSo')), 'conjunto que não existe');
  await assertFails(setDoc0(doc(db('rhSo'), 'pontoLider', 'bateria'), pl('rhSo', { p: {} })), 'com as batidas, não');
  await assertFails(setDoc0(doc(db('liderRec'), 'pontoLider', 'patio'), pl('liderRec')), 'o líder não grava');
  await assertSucceeds(getDoc(doc(db('liderRec'), 'pontoLider', 'patio')), 'o líder do Pátio lê');
  await assertFails(getDoc(doc(db('cliPatio'), 'pontoLider', 'bateria')), 'quem não lê a Bateria não lê');
  // Para a Medição (pontoMed/{mês}): código do dia e minutos de HE; lê quem lê a Medição, grava o RH.
  const pm = (u, x = {}) => ({ d: { '2026-12-07': '1001:FT;1002:P:90' }, gerado: '2026-12-08', por: u, em: serverTimestamp(), ...x });
  await assertSucceeds(setDoc(doc(db('rhSo'), 'pontoMed', '2026-12'), pm('rhSo'), { merge: true }), 'o RH grava o ponto da Medição');
  await assertFails(setDoc(doc(db('rhSo'), 'pontoMed', 'xx'), pm('rhSo')), 'id que não é mês');
  await assertFails(setDoc(doc(db('rhSo'), 'pontoMed', '2026-11'), pm('rhSo', { p: {} })), 'campo fora da lista');
  await assertFails(setDoc(doc(db('geCoord'), 'pontoMed', '2026-11'), pm('geCoord')), 'a Gestão não grava');
  await assertSucceeds(getDoc(doc(db('geAdmv'), 'pontoMed', '2026-12')), 'quem lê a Medição lê');
  await assertFails(getDoc(doc(db('liderRec'), 'pontoMed', '2026-12')), 'o líder não lê');
  // A resposta do líder fica na presença do mês (pt), uma chave por vez, como o resto da Escala do dia.
  const resp = { ok: 'escala', mot: 'Esqueceu de bater o ponto', obs: '', por: 'liderRec', nome: 'liderRec', em: '2026-12-08T13:00:00Z' };
  await assertSucceeds(setDoc(doc(db('liderRec'), 'situacao', '2026-12'), { pt: { 'C001|2026-12-07': resp } }, { merge: true }), 'o líder responde');
  await assertFails(setDoc(doc(db('liderPrep'), 'situacao', '2026-12'), { pt: { 'C001|2026-12-07': { ...resp, mot: 'Outro' } }, sitK: 'C001|2026-12-06' }, { merge: true }), 'chave diferente da dita');
});

test('Atestados (atestados e atestadosFoto): dado de saúde; só o RH · Administrativo, o administrador e quem lançou leem', async () => {
  const ref = (u, id = 'at1') => doc(db(u), 'atestados', id);
  const mk = u => ({ atualizadoPor: u, atualizadoEm: serverTimestamp() });
  const novo = (u, x = {}) => ({ conj: 'patio', area: 'RECEBIMENTO', cid: 'C1', mat: '1001', nome: 'PESSOA TESTE', tipo: 'Atestado médico', ini: '2026-11-10', fim: '2026-11-12', dias: 3,
    horas: null, emis: '2026-11-10', obs: '', nf: 1, minis: ['data:image/jpeg;base64,AAAA'], st: 'conferir', por: u, porNome: u, em: serverTimestamp(), diaLanc: '2026-11-10', ...mk(u), ...x });
  const foto = (u, aid = 'at1', x = {}) => ({ aid, por: u, conj: 'patio', area: 'RECEBIMENTO', ordem: 0, dados: 'data:image/jpeg;base64,AAAA', em: serverTimestamp(), ...x });
  // Lançar: o líder da área, em nome próprio, "a conferir", com a foto no mesmo lote.
  { const f = db('liderNovo'); const b = writeBatch0(f); b.set(doc(f, 'atestados', 'at1'), novo('liderNovo')); b.set(doc(f, 'atestadosFoto', 'f1'), foto('liderNovo')); await assertSucceeds(b.commit(), 'o líder lança o atestado com a foto'); }
  await assertFails(setDoc0(ref('liderPrep', 'at2'), novo('liderPrep')), 'líder de outra área não lança na área do outro');
  await assertFails(setDoc0(ref('liderNovo', 'at3'), novo('liderNovo', { st: 'conferido' })), 'não nasce conferido');
  await assertFails(setDoc0(ref('liderNovo', 'at4'), novo('outro')), 'não lança em nome de outra pessoa');
  await assertFails(setDoc0(ref('liderNovo', 'at5'), novo('liderNovo', { tipo: 'Gripe' })), 'tipo fora da lista');
  await assertFails(setDoc0(ref('liderNovo', 'at6'), novo('liderNovo', { dias: 45 })), 'mais de 30 dias');
  await assertFails(setDoc0(ref('liderNovo', 'at7'), novo('liderNovo', { cid10: 'J11' })), 'campo fora da lista (ex.: CID)');
  await assertFails(setDoc0(ref('cliPatio', 'at8'), novo('cliPatio')), 'o cliente (somente leitura) não lança');
  // Ler: quem lançou, o RH · Administrativo e o administrador. Supervisor, cliente e RH · Somente leitura, não.
  await assertSucceeds(getDoc(ref('liderNovo')), 'quem lançou lê');
  await assertSucceeds(getDocs(query(collection(db('liderNovo'), 'atestados'), where('por', '==', 'liderNovo'))), 'quem lançou lista os dele');
  await assertSucceeds(getDoc(ref('rhSo')), 'o RH · Administrativo lê');
  await assertSucceeds(getDocs(query(collection(db('rhSo'), 'atestados'), where('ini', '>=', '2026-01-01'))), 'o RH lista todos');
  await assertSucceeds(getDoc(ref('admin')), 'o administrador lê');
  for (const u of ['supPatio', 'cliPatio', 'rhLeitorNovo', 'liderPrep', 'gestorP']) await assertFails(getDoc(ref(u)), `${u} não lê o atestado`);
  await assertFails(getDocs(collection(db('supPatio'), 'atestados')), 'ninguém de fora lista todos');
  // Foto: as mesmas pessoas.
  await assertSucceeds(getDoc(doc(db('liderNovo'), 'atestadosFoto', 'f1')), 'quem lançou vê a foto');
  await assertSucceeds(getDocs(query(collection(db('liderNovo'), 'atestadosFoto'), where('aid', '==', 'at1'), where('por', '==', 'liderNovo'))), 'quem lançou lista as fotos dele');
  await assertSucceeds(getDocs(query(collection(db('rhSo'), 'atestadosFoto'), where('aid', '==', 'at1'))), 'o RH vê as fotos');
  for (const u of ['supPatio', 'cliPatio', 'rhLeitorNovo']) await assertFails(getDoc(doc(db(u), 'atestadosFoto', 'f1')), `${u} não vê a foto`);
  await assertFails(setDoc0(doc(db('liderPrep'), 'atestadosFoto', 'f2'), foto('liderPrep')), 'outra pessoa não põe foto no atestado dos outros');
  await assertFails(setDoc0(doc(db('liderNovo'), 'atestadosFoto', 'f3'), foto('liderNovo', 'naoexiste')), 'foto sem atestado');
  await assertFails(setDoc0(doc(db('liderNovo'), 'atestadosFoto', 'f4'), foto('liderNovo', 'at1', { dados: 'data:image/png;base64,AAAA' })), 'só JPEG');
  // PDF (02/12): vai partido em documentos com o mesmo arq; parte < partes, até 8 partes.
  const pdf = (x = {}) => foto('liderNovo', 'at1', { ordem: 1, dados: 'data:application/pdf;base64,JVBERi0=', arq: 'p1', parte: 0, partes: 2, ...x });
  { const f = db('liderNovo'); const b = writeBatch0(f); b.set(doc(f, 'atestadosFoto', 'p1a'), pdf()); b.set(doc(f, 'atestadosFoto', 'p1b'), pdf({ parte: 1 })); await assertSucceeds(b.commit(), 'o líder junta o PDF (2 partes)'); }
  await assertFails(setDoc0(doc(db('liderNovo'), 'atestadosFoto', 'p2'), (({ arq, ...x }) => x)(pdf())), 'PDF sem arq');
  await assertFails(setDoc0(doc(db('liderNovo'), 'atestadosFoto', 'p3'), pdf({ parte: 2 })), 'parte fora do total');
  await assertFails(setDoc0(doc(db('liderNovo'), 'atestadosFoto', 'p4'), pdf({ partes: 9, parte: 0 })), 'mais de 8 partes');
  await assertFails(setDoc0(doc(db('liderNovo'), 'atestadosFoto', 'p5'), pdf({ dados: 'data:application/zip;base64,AAAA' })), 'outro tipo de arquivo');
  for (const u of ['supPatio', 'cliPatio']) await assertFails(getDoc(doc(db(u), 'atestadosFoto', 'p1a')), `${u} não vê o PDF`);
  await assertSucceeds(getDoc(doc(db('rhSo'), 'atestadosFoto', 'p1a')), 'o RH vê o PDF');
  await assertFails(updateDoc0(doc(db('rhSo'), 'atestadosFoto', 'f1'), { ordem: 1 }), 'ninguém altera a foto');
  // Quem lançou muda enquanto o RH não conferiu, mas não confere.
  await assertSucceeds(setDoc0(ref('liderNovo'), { dias: 2, fim: '2026-11-11', ...mk('liderNovo') }, { merge: true }), 'quem lançou corrige os dias');
  await assertFails(setDoc0(ref('liderNovo'), { st: 'conferido', ...mk('liderNovo') }, { merge: true }), 'quem lançou não confere');
  await assertFails(setDoc0(ref('liderNovo'), { nome: 'OUTRA', ...mk('liderNovo') }, { merge: true }), 'quem lançou não troca a pessoa');
  await assertFails(setDoc0(ref('supPatio'), { obs: 'x', ...mk('supPatio') }, { merge: true }), 'outra pessoa não altera');
  // O RH confere, recusa e marca o original.
  await assertFails(setDoc0(ref('rhLeitorNovo'), { st: 'conferido', ...mk('rhLeitorNovo') }, { merge: true }), 'RH · Somente leitura não confere');
  await assertSucceeds(setDoc0(ref('rhSo'), { st: 'recusado', motRec: 'Foto ilegível', confPor: 'rhSo', confNome: 'RH', confEm: '2026-11-11T10:00:00Z', ...mk('rhSo') }, { merge: true }), 'o RH recusa');
  await assertSucceeds(setDoc0(ref('liderNovo'), { st: 'conferir', motRec: '', nf: 1, ...mk('liderNovo') }, { merge: true }), 'quem lançou corrige e reenvia o recusado');
  await assertFails(setDoc0(ref('rhSo'), { st: 'conferido', confPor: 'outro', ...mk('rhSo') }, { merge: true }), 'confere só em nome próprio');
  await assertSucceeds(setDoc0(ref('rhSo'), { st: 'conferido', orig: true, confPor: 'rhSo', confNome: 'RH', confEm: '2026-11-11T10:00:00Z', ...mk('rhSo') }, { merge: true }), 'o RH confere e marca o original');
  await assertFails(setDoc0(ref('liderNovo'), { obs: 'mudei', ...mk('liderNovo') }, { merge: true }), 'depois de conferido, quem lançou não muda');
  await assertFails(deleteDoc(doc(db('liderNovo'), 'atestadosFoto', 'f1')), 'depois de conferido, quem lançou não apaga a foto');
  await assertFails(deleteDoc(ref('liderNovo')), 'depois de conferido, quem lançou não apaga');
  await assertFails(setDoc0(ref('rhSo'), { por: 'rhSo', ...mk('rhSo') }, { merge: true }), 'ninguém troca quem lançou');
  // Apagar: quem lançou (antes de conferido), o RH e o administrador.
  await assertSucceeds(setDoc0(ref('liderNovo', 'at9'), novo('liderNovo')), 'lança outro');
  await assertFails(deleteDoc(ref('supPatio', 'at9')), 'o supervisor não apaga');
  await assertSucceeds(deleteDoc(ref('liderNovo', 'at9')), 'quem lançou apaga o que ainda não foi conferido');
  await assertSucceeds(deleteDoc(doc(db('rhSo'), 'atestadosFoto', 'f1')), 'o RH apaga a foto');
  await assertSucceeds(deleteDoc(ref('admin')), 'o administrador apaga');
  // Regras (prazo e INSS): todos leem; o RH · Administrativo e o administrador gravam.
  await assertSucceeds(setDoc0(doc(db('rhSo'), 'config', 'atestados'), { prazoH: 72, inssDias: 15, inssJanela: 60, ...mk('rhSo') }), 'o RH grava as regras');
  await assertFails(setDoc0(doc(db('rhSo'), 'config', 'atestados'), { prazoH: 1, ...mk('rhSo') }), 'prazo fora do limite');
  await assertFails(setDoc0(doc(db('liderNovo'), 'config', 'atestados'), { prazoH: 72, ...mk('liderNovo') }), 'o líder não grava as regras');
  await assertSucceeds(getDoc(doc(db('liderNovo'), 'config', 'atestados')), 'todos leem as regras');
  // Quem abriu a foto fica no mesmo registro das fichas.
  await assertSucceeds(setDoc0(doc(db('rhSo'), 'acessosFicha', 'rhSo|1001|atestado|2026-11-26'), { at: serverTimestamp(), uid: 'rhSo', nome: 'rhSo', mat: '1001', pessoa: 'PESSOA TESTE', ficha: 'atestado', dia: '2026-11-26' }), 'registra quem abriu a foto');
});

// ---------------- Sinter (3º conjunto) ----------------
test('Sinter: quem tem só o escopo Sinter lê e lança a Sinter e não vê o Pátio nem a Bateria', async () => {
  const M = (uid, x = {}) => ({ atualizadoPor: uid, atualizadoEm: serverTimestamp(), ...x });
  for (const quem of ['liderSin', 'cliSin']) {
    await assertSucceeds(getDoc(doc(db(quem), 's_colaboradores', 'SINTER')), `${quem} lê as pessoas da Sinter`);
    await assertSucceeds(getDoc(doc(db(quem), 's_config', 'sistema')));
    await assertFails(getDoc(doc(db(quem), 'colaboradores', 'RECEBIMENTO')), `${quem} não lê o Pátio`);
    await assertFails(getDoc(doc(db(quem), 'b_semanas', SEM_B1)), `${quem} não lê a Bateria`);
  }
  await assertSucceeds(setDoc0(doc(db('liderSin'), 's_situacao', '2026-12'), M('liderSin', { v: { 'S001|2026-12-01': 'FT' }, sitK: 'S001|2026-12-01' }), { merge: true }), 'o líder da Sinter lança a presença');
  await assertFails(setDoc0(doc(db('cliSin'), 's_situacao', '2026-12'), M('cliSin', { v: { 'S001|2026-12-02': 'FT' }, sitK: 'S001|2026-12-02' }), { merge: true }), 'o cliente só lê');
  await assertFails(setDoc0(doc(db('liderRec'), 's_situacao', '2026-12'), M('liderRec', { v: { 'S001|2026-12-03': 'FT' }, sitK: 'S001|2026-12-03' }), { merge: true }), 'o líder do Pátio não lança na Sinter');
  await assertFails(getDoc(doc(db('liderRec'), 's_colaboradores', 'SINTER')), 'o líder do Pátio não lê a Sinter');
  await assertSucceeds(getDoc(doc(db('admin'), 's_colaboradores', 'SINTER')));
});


// ---------------- SESMT e Segurança (sesreg, sesacoes, config/sesmt) ----------------
const SES_MARCA = uid => ({ atualizadoPor: uid, atualizadoEm: serverTimestamp() });
const sesReg = (por, extra = {}) => ({ tipo: 'sopsif', data: '2026-12-10', mes: '2026-12', area: 'PÁTIO DE CARVÃO', conj: 'patio', num: '2026-01', desc: 'Guarda-corpo solto', resp: 'Fulano', respUid: '', plano: '', prazo: '2026-12-20', status: 'aberta', conclEm: '', fotos: [], minis: [], hist: [], por, porNome: 'X', em: serverTimestamp(), ...SES_MARCA(por), ...extra });
const sesAcao = (por, extra = {}) => ({ origem: { tipo: 'avulsa', id: '', rot: '' }, item: -1, desc: 'Fixar', area: 'PÁTIO DE CARVÃO', conj: 'patio', resp: 'Seg Reg 2', respUid: 'segReg2', aberta: '2026-12-10', prazo: '2026-12-20', status: 'aberta', evid: '', conclEm: '', fotos: [], minis: [], hist: [], por, porNome: 'X', em: serverTimestamp(), ...SES_MARCA(por), ...extra });
test('SESMT: quem registra cria em nome próprio; somente leitura, supervisor sem perfil e outra pessoa não', async () => {
  await assertSucceeds(setDoc(doc(db('segReg'), 'sesreg', 'r1'), sesReg('segReg')));
  await assertSucceeds(setDoc(doc(db('segTrata'), 'sesreg', 'r2'), sesReg('segTrata', { conj: 'bateria', area: 'BATERIA' })));
  await assertFails(setDoc(doc(db('segReg'), 'sesreg', 'r3'), sesReg('segReg2')), 'em nome de outro');
  await assertFails(setDoc(doc(db('segLeitor'), 'sesreg', 'r4'), sesReg('segLeitor')), 'leitor não registra');
  await assertFails(setDoc(doc(db('supPatio'), 'sesreg', 'r5'), sesReg('supPatio')), 'supervisor sem perfil não registra');
  await assertFails(setDoc(doc(db('segReg'), 'sesreg', 'r6'), sesReg('segReg', { tipo: 'outro' })), 'tipo inválido');
  await assertFails(setDoc(doc(db('segReg'), 'sesreg', 'r7'), sesReg('segReg', { mes: '2026-11' })), 'mês da data');
  await assertFails(setDoc(doc(db('segReg'), 'sesreg', 'r8'), sesReg('segReg', { qualquer: 1 })), 'só os campos conhecidos');
  await assertFails(setDoc(doc(db('segReg'), 'sesreg', 'r9'), sesReg('segReg', { apagado: true })), 'não nasce apagado');
  await assertFails(setDoc(doc(db('segReg'), 'sesreg', 'r10'), { ...sesReg('segReg'), atualizadoPor: 'outro' }), 'marca de quem gravou');
  await assertFails(setDoc(doc(db('segReg'), 'sesreg', 'r11'), sesReg('segReg', { tipo: 'cant', cat: 'xx' })), 'categoria do canteiro');
});
test('SESMT: leitura pelo perfil (tudo, os próprios, a área do supervisor, a ação de quem é responsável)', async () => {
  await env.withSecurityRulesDisabled(async ctx => {
    const d = ctx.firestore(); const t = Timestamp.now();
    await setDoc0(doc(d, 'sesreg', 'L1'), { ...sesReg('segReg'), em: t, atualizadoEm: t });
    await setDoc0(doc(d, 'sesreg', 'L2'), { ...sesReg('segTrata', { conj: 'bateria', area: 'BATERIA' }), em: t, atualizadoEm: t });
    await setDoc0(doc(d, 'sesacoes', 'LA1'), { ...sesAcao('segTrata'), em: t, atualizadoEm: t });
  });
  await assertSucceeds(getDocs(collection(db('segLeitor'), 'sesreg')));
  await assertSucceeds(getDocs(query(collection(db('segTrata'), 'sesreg'), where('atualizadoEm', '>', Timestamp.fromMillis(0)))));
  await assertFails(getDocs(collection(db('segReg'), 'sesreg')), 'quem só registra não lê tudo');
  await assertSucceeds(getDocs(query(collection(db('segReg'), 'sesreg'), where('por', '==', 'segReg'))));
  await assertSucceeds(getDocs(query(collection(db('supPatio'), 'sesreg'), where('conj', '==', 'patio'))));
  await assertFails(getDocs(query(collection(db('supPatio'), 'sesreg'), where('conj', '==', 'bateria'))), 'outra área');
  await assertSucceeds(getDocs(query(collection(db('segReg2'), 'sesacoes'), where('respUid', '==', 'segReg2'))));
  await assertSucceeds(getDoc(doc(db('segReg2'), 'sesacoes', 'LA1')));
  await assertFails(getDoc(doc(db('liderRec'), 'sesacoes', 'LA1')), 'quem não é responsável nem da Segurança');
  await assertFails(getDocs(collection(db('liderRec'), 'sesreg')));
});
test('SESMT: o autor edita enquanto não concluído (inspeção e caminhada por 24 h); o SESMT edita e reabre; ninguém apaga', async () => {
  await assertSucceeds(setDoc(doc(db('segReg'), 'sesreg', 'E1'), sesReg('segReg')));
  await assertSucceeds(updateDoc(doc(db('segReg'), 'sesreg', 'E1'), { desc: 'Corrigido', ...SES_MARCA('segReg') }));
  await assertFails(updateDoc(doc(db('segReg'), 'sesreg', 'E1'), { desc: 'Sem marca' }), 'sem a marca de quem gravou');
  await assertFails(updateDoc(doc(db('segReg2'), 'sesreg', 'E1'), { desc: 'De outro', ...SES_MARCA('segReg2') }), 'outro registra não edita');
  await assertFails(updateDoc(doc(db('segLeitor'), 'sesreg', 'E1'), { desc: 'Leitor', ...SES_MARCA('segLeitor') }));
  await assertSucceeds(updateDoc(doc(db('segReg'), 'sesreg', 'E1'), { status: 'concluida', conclEm: '2026-12-11', ...SES_MARCA('segReg') }));
  await assertFails(updateDoc(doc(db('segReg'), 'sesreg', 'E1'), { status: 'aberta', ...SES_MARCA('segReg') }), 'concluído: o autor não altera');
  await assertSucceeds(updateDoc(doc(db('segTrata'), 'sesreg', 'E1'), { status: 'andamento', ...SES_MARCA('segTrata') }), 'o SESMT reabre');
  await assertFails(updateDoc(doc(db('segTrata'), 'sesreg', 'E1'), { por: 'segTrata', ...SES_MARCA('segTrata') }), 'o autor não muda');
  await assertFails(updateDoc(doc(db('segTrata'), 'sesreg', 'E1'), { apagado: true, ...SES_MARCA('segTrata') }), 'só o administrador exclui');
  await assertSucceeds(updateDoc(doc(db('admin'), 'sesreg', 'E1'), { apagado: true, ...SES_MARCA('admin') }));
  await assertFails(deleteDoc(doc(db('admin'), 'sesreg', 'E1')), 'nada se apaga de vez pelo site');
  const velho = Timestamp.fromMillis(Date.now() - 2 * 864e5);
  await env.withSecurityRulesDisabled(async ctx => { await setDoc0(doc(ctx.firestore(), 'sesreg', 'E2'), { ...sesReg('segReg', { tipo: 'cam', hora: '09:00', obs: [], status: 'concluida' }), em: velho, atualizadoEm: velho }); });
  await assertFails(updateDoc(doc(db('segReg'), 'sesreg', 'E2'), { local: 'X', ...SES_MARCA('segReg') }), 'caminhada: o autor só nas primeiras 24 h');
  await assertSucceeds(updateDoc(doc(db('segTrata'), 'sesreg', 'E2'), { local: 'X', ...SES_MARCA('segTrata') }));
});
test('SESMT: inspeção com a ação do item não conforme no mesmo lote; a ação guarda a origem, que não muda', async () => {
  const dR = db('segReg'); const b = writeBatch(dR);
  b.set(doc(dR, 'sesacoes', 'IA1'), sesAcao('segReg', { origem: { tipo: 'cant', id: 'I1', rot: 'Inspeção 5S' }, item: 1 }));
  b.set(doc(dR, 'sesreg', 'I1'), sesReg('segReg', { tipo: 'cant', cat: 's5', status: 'concluida', itens: [{ id: 's51', t: 'Organização', ref: '', r: 'c', obs: '' }, { id: 's52', t: 'Limpeza', ref: '', r: 'nc', obs: 'Sujo', acao: 'IA1' }], pct: 50, obs: '' }));
  await assertSucceeds(b.commit());
  await assertFails(updateDoc(doc(db('segTrata'), 'sesacoes', 'IA1'), { origem: { tipo: 'avulsa', id: '', rot: '' }, ...SES_MARCA('segTrata') }), 'a origem não muda');
  await assertFails(setDoc(doc(db('segReg'), 'sesacoes', 'IA2'), sesAcao('segReg', { prazo: '' })), 'prazo obrigatório');
  await assertFails(setDoc(doc(db('segReg'), 'sesacoes', 'IA3'), sesAcao('segReg', { origem: { tipo: 'x' } })), 'origem conhecida');
});
test('SESMT: o responsável e o supervisor da área executam a ação (situação, evidência, fotos), sem mudar o resto; reabrir é do SESMT', async () => {
  await assertSucceeds(setDoc(doc(db('segTrata'), 'sesacoes', 'X1'), sesAcao('segTrata')));
  await assertSucceeds(updateDoc(doc(db('segReg2'), 'sesacoes', 'X1'), { status: 'andamento', hist: [{ t: 'andamento' }], ...SES_MARCA('segReg2') }));
  await assertFails(updateDoc(doc(db('segReg2'), 'sesacoes', 'X1'), { prazo: '2027-01-30', ...SES_MARCA('segReg2') }), 'o responsável não muda o prazo');
  await assertFails(updateDoc(doc(db('segReg'), 'sesacoes', 'X1'), { status: 'andamento', ...SES_MARCA('segReg') }), 'quem não é responsável nem autor');
  await assertSucceeds(updateDoc(doc(db('supPatio'), 'sesacoes', 'X1'), { evid: 'Feito pelo supervisor', ...SES_MARCA('supPatio') }));
  // evidência com foto, no mesmo lote, pelo responsável
  const d2 = db('segReg2'); const b = writeBatch(d2);
  b.set(doc(d2, 'segfotos', 'XF1'), { reg: 'X1', col: 'sesacoes', tipo: 'depois', autor: 'segTrata', por: 'segReg2', resp: 'segReg2', conj: 'patio', area: 'PÁTIO DE CARVÃO', mes: '2026-12', mini: 'm', dados: 'd', ordem: 0, em: serverTimestamp() });
  b.update(doc(d2, 'sesacoes', 'X1'), { status: 'concluida', conclEm: '2026-12-12', evid: 'Fixado', fotos: ['XF1'], minis: ['m'], ...SES_MARCA('segReg2') });
  await assertSucceeds(b.commit());
  await assertSucceeds(getDoc(doc(db('segReg2'), 'segfotos', 'XF1')), 'o responsável vê a foto da evidência');
  await assertFails(updateDoc(doc(db('segReg2'), 'sesacoes', 'X1'), { status: 'andamento', ...SES_MARCA('segReg2') }), 'concluída: só o SESMT reabre');
  await assertSucceeds(updateDoc(doc(db('segTrata'), 'sesacoes', 'X1'), { status: 'andamento', conclEm: '', ...SES_MARCA('segTrata') }));
  await assertFails(setDoc(doc(db('segReg2'), 'segfotos', 'XF2'), { reg: 'L2', col: 'sesreg', tipo: 'depois', autor: 'segTrata', por: 'segReg2', conj: 'bateria', area: 'BATERIA', mes: '2026-12', mini: 'm', dados: 'd', ordem: 0, em: serverTimestamp() }), 'foto de acompanhamento no registro: só o SESMT');
});
test('SESMT: checklists e responsáveis (config/sesmt) só pelo administrador e pelo Gestor da Segurança', async () => {
  await assertSucceeds(setDoc(doc(db('admin'), 'config', 'sesmt'), { check: { fps: [] } }));
  await assertSucceeds(setDoc(doc(db('segGestor'), 'config', 'sesmt'), { check: { fps: [{ id: 'fps1', t: 'Critério', ref: '', ativo: true }] } }, { merge: true }));
  await assertFails(setDoc(doc(db('segTrata'), 'config', 'sesmt'), { check: {} }), 'trata não muda os checklists');
  await assertSucceeds(getDoc(doc(db('segReg'), 'config', 'sesmt')));
});

test('Pré-uso (preuso, preusoFoto, crachas): celular de campo grava; Operação e Segurança leem; só visto, tratativa e parada mudam', async () => {
  const mk = u => ({ atualizadoPor: u, atualizadoEm: serverTimestamp() });
  const r = Object.fromEntries(Array.from({ length: 22 }, (_, k) => [String(k + 1), 'C']));
  const novo = (u, x = {}) => ({ eq: 'MP-01', tipo: 'MÉDIA PRESSÃO', modelo: 'FO-RED-001', op: 'OPERADOR TESTE', cra: 'abcdefghjkmn', data: '2026-12-16', hora: '06:10', turno: 'Turno', chave: true, horim: 10, litros: null,
    r: { ...r, 8: 'N' }, nc: { 8: 'freio fraco' }, st: 'reprovado', nf: 1, minis: ['data:image/jpeg;base64,AAAA'], fn: [8], por: u, porNome: u, em: serverTimestamp(), visto: null, trat: {}, parada: null, ...mk(u), ...x });
  const ref = (u, id = 'p1') => doc(db(u), 'preuso', id);
  { const f = db('puCampo'); const b = writeBatch0(f); b.set(doc(f, 'preuso', 'p1'), novo('puCampo')); b.set(doc(f, 'preusoFoto', 'pf1'), { pid: 'p1', por: 'puCampo', ordem: 0, n: 8, dados: 'data:image/jpeg;base64,AAAA', em: serverTimestamp() }); await assertSucceeds(b.commit(), 'o celular de campo grava o checklist com a foto'); }
  await assertFails(setDoc0(ref('puCampo', 'p2'), novo('outro')), 'não grava em nome de outra conta');
  await assertFails(setDoc0(ref('puCampo', 'p3'), novo('puCampo', { visto: { por: 'puCampo' } })), 'não nasce com visto');
  await assertFails(setDoc0(ref('puCampo', 'p4'), novo('puCampo', { st: 'liberado' })), 'situação fora da lista');
  await assertFails(setDoc0(ref('puCampo', 'p5'), novo('puCampo', { chave: false })), 'sem confirmar a chave');
  await assertFails(setDoc0(ref('segReg', 'p6'), novo('segReg')), 'a Segurança não faz o checklist');
  // 29/12: observação geral do operador (até 300 letras).
  await assertSucceeds(setDoc0(ref('puCampo', 'p7'), novo('puCampo', { obs: 'barulho no motor' })), 'o checklist leva a observação geral');
  await assertFails(setDoc0(ref('puCampo', 'p8'), novo('puCampo', { obs: 'x'.repeat(301) })), 'observação com mais de 300 letras');
  // Ler: Operação (inclusive o campo) e Segurança; quem não tem nenhum dos dois, não.
  for (const u of ['eqOpSup', 'segReg', 'segLeitor', 'admin']) await assertSucceeds(getDoc(ref(u)), `${u} lê o pré-uso`);
  // 16/12: a conta do celular de campo não lê os checklists nem as fotos (o operador vê os dele pelo resumo do crachá).
  await assertFails(getDoc(ref('puCampo')), 'o celular de campo não lê o checklist');
  await assertFails(getDocs(query(collection(db('puCampo'), 'preuso'), where('cra', '==', 'abcdefghjkmn'))), 'o celular de campo não lista os checklists');
  await assertFails(getDoc(doc(db('puCampo'), 'preusoFoto', 'pf1')), 'o celular de campo não vê as fotos');
  await assertSucceeds(getDocs(query(collection(db('segLeitor'), 'preuso'), where('data', '>=', '2026-12-01'))), 'a Segurança lista');
  await assertFails(getDoc(ref('rhLeitorNovo')), 'quem só tem o RH não lê');
  await assertSucceeds(getDoc(doc(db('segTrata'), 'preusoFoto', 'pf1')), 'a Segurança vê a foto');
  // Depois de gravado: respostas não mudam; visto e tratativa sim; parada só do supervisor para cima de Equipamentos.
  await assertFails(updateDoc0(ref('eqOpSup'), { st: 'ok', ...mk('eqOpSup') }), 'ninguém muda a situação');
  await assertFails(updateDoc0(ref('puCampo'), { visto: { por: 'puCampo' }, ...mk('puCampo') }), 'o celular de campo não dá o visto');
  await assertSucceeds(updateDoc0(ref('eqOpLider'), { visto: { por: 'eqOpLider', nome: 'L', em: 1 }, ...mk('eqOpLider') }), 'o líder dá o visto');
  await assertSucceeds(updateDoc0(ref('segTrata'), { 'trat.8': { por: 'segTrata', nome: 'S', em: 1, obs: '' }, ...mk('segTrata') }), 'a Segurança (trata) marca o item tratado');
  await assertSucceeds(updateDoc0(ref('segTrata'), { 'trat.8': { st: 'andamento', acao: 'trocar', resp: 'Manutenção', prazo: '2026-12-17', obs: '', por: 'segTrata', nome: 'S', em: 2, hist: [{ st: 'andamento', em: 2 }] }, ...mk('segTrata') }), 'o tratamento com ação, prazo e histórico (29/12)');
  await assertFails(updateDoc0(ref('segReg'), { 'trat.8': { st: 'concluida', por: 'segReg' }, ...mk('segReg') }), 'a Segurança (registra) não trata');
  await assertFails(updateDoc0(ref('segTrata'), { parada: { por: 'segTrata' }, ...mk('segTrata') }), 'a Segurança não confirma a parada');
  await assertFails(updateDoc0(ref('eqOpLider'), { parada: { por: 'eqOpLider' }, ...mk('eqOpLider') }), 'o líder não confirma a parada');
  await assertSucceeds(updateDoc0(ref('eqOpSup'), { parada: { por: 'eqOpSup', nome: 'S', em: 1, causa: 'MECÂNICA' }, ...mk('eqOpSup') }), 'o supervisor de Equipamentos confirma a parada');
  await assertFails(deleteDoc(ref('eqOpSup')), 'só o administrador apaga');
  // Crachás: o código é o id; qualquer ativo lê um; a lista e a gravação são do supervisor de Equipamentos para cima.
  const cra = u => doc(db(u), 'crachas', 'abcdefghjkmn');
  await assertSucceeds(setDoc0(cra('eqOpSup'), { nome: 'OPERADOR TESTE', mat: '', ativo: true, por: 'eqOpSup', porNome: 'S', em: serverTimestamp(), ...mk('eqOpSup') }), 'o supervisor gera o crachá');
  await assertFails(setDoc0(doc(db('puCampo'), 'crachas', 'zzzzzzzzzzzz'), { nome: 'X', mat: '', ativo: true }), 'o celular de campo não cria crachá');
  await assertFails(setDoc0(doc(db('eqOpLider'), 'crachas', 'zzzzzzzzzzzz'), { nome: 'X', mat: '', ativo: true }), 'o líder não cria crachá');
  for (const u of ['puCampo', 'segReg', 'eqOpLider']) await assertSucceeds(getDoc(cra(u)), `${u} lê o crachá pelo código`);
  await assertFails(getDocs(collection(db('puCampo'), 'crachas')), 'o celular de campo não lista os crachás');
  await assertSucceeds(getDocs(collection(db('eqOpSup'), 'crachas')), 'o supervisor lista os crachás');
  // Consulta sem login (preusoPub): o celular de campo grava o resumo; qualquer um lê pelo id; ninguém lista.
  const pub = (u, x = {}) => ({ eq: 'MP-01', tipo: 'MÉDIA PRESSÃO', op: 'OPERADOR', data: '2026-12-16', hora: '06:10', turno: 'Turno', st: 'reprovado', nnc: 1, por: u, em: serverTimestamp(), ...x });
  await assertSucceeds(setDoc0(doc(db('puCampo'), 'preusoPub', 'c_abcdefghjkmn'), pub('puCampo')), 'o celular de campo grava o resumo do crachá');
  await assertSucceeds(setDoc0(doc(db('puCampo'), 'preusoPub', 'e_MP-01'), pub('puCampo')), 'e o do equipamento');
  await assertSucceeds(setDoc0(doc(db('puCampo'), 'preusoPub', 'c_abcdefghjkmn'), pub('puCampo', { r: { 1: 'C', 8: 'N' }, nc: { 8: 'freio fraco' } })), 'o resumo leva as respostas (16/12)');
  await assertSucceeds(setDoc0(doc(db('puCampo'), 'preusoPub', 'c_abcdefghjkmn'), pub('puCampo', { hist: [{ eq: 'MP-01', st: 'ok' }, { eq: 'MP-02', st: 'reprovado' }] })), 'o resumo do crachá leva os últimos checklists');
  await assertFails(setDoc0(doc(db('puCampo'), 'preusoPub', 'c_abcdefghjkmn'), pub('puCampo', { hist: [1, 2, 3, 4, 5, 6] })), 'no máximo 5 no histórico do crachá');
  await assertSucceeds(getDoc(doc(db('puCampo'), 'preusoPub', 'c_abcdefghjkmn')), 'o celular de campo lê o resumo do crachá lido');
  await assertFails(setDoc0(doc(db('puCampo'), 'preusoPub', 'c_abcdefghjkmn'), pub('puCampo', { minis: ['data:image/jpeg;base64,AAAA'] })), 'o resumo não leva fotos');
  await assertFails(setDoc0(doc(db('puCampo'), 'preusoPub', 'c_abcdefghjkmn'), pub('puCampo', { op: 'NOME COMPLETO DO OPERADOR COM SOBRENOMES' })), 'só o primeiro nome');
  await assertFails(setDoc0(doc(db('puCampo'), 'preusoPub', 'x_qualquer'), pub('puCampo')), 'id fora do padrão');
  await assertFails(setDoc0(doc(db('segReg'), 'preusoPub', 'e_MP-01'), pub('segReg')), 'a Segurança não grava o resumo');
  await assertFails(setDoc0(doc(db(null), 'preusoPub', 'e_MP-01'), pub('x')), 'sem login não grava');
  await assertSucceeds(getDoc(doc(db(null), 'preusoPub', 'c_abcdefghjkmn')), 'sem login lê o resumo pelo QR');
  await assertFails(getDocs(collection(db(null), 'preusoPub')), 'sem login não lista');
  await assertFails(getDocs(collection(db('eqOpSup'), 'preusoPub')), 'ninguém lista os resumos');
  await assertFails(getDoc(doc(db(null), 'preuso', 'p1')), 'sem login não lê o checklist completo');
  // Checklist de quem é de fora, sem login (preusoExt, 17/12): só cria, campos limitados; a equipe lê e dá o visto.
  const ext = (x = {}) => ({ eq: 'MP-01', tipo: 'MINI PÁ', nome: 'VISITANTE TESTE', empresa: 'EMPRESA X', doc: '', turno: 'ADM', r: { 1: 'C', 8: 'N' }, nc: { 8: 'freio fraco' }, st: 'ressalva', nnc: 1, orig: 'externo', em: serverTimestamp(), ...x });
  await assertSucceeds(setDoc(doc(db(null), 'preusoExt', 'x1'), ext()), 'sem login cria o checklist externo');
  await assertFails(setDoc(doc(db(null), 'preusoExt', 'x2'), ext({ orig: 'interno' })), 'tem de ser marcado como externo');
  await assertFails(setDoc(doc(db(null), 'preusoExt', 'x3'), ext({ por: 'alguem' })), 'sem campo fora da lista');
  await assertFails(setDoc(doc(db(null), 'preusoExt', 'x4'), ext({ nome: 'AB' })), 'nome com pelo menos 3 letras');
  await assertFails(setDoc(doc(db(null), 'preusoExt', 'x5'), ext({ st: 'liberado' })), 'situação só ok/ressalva/reprovado');
  await assertFails(getDoc(doc(db(null), 'preusoExt', 'x1')), 'sem login não lê de volta');
  await assertFails(getDocs(collection(db(null), 'preusoExt')), 'sem login não lista');
  await assertFails(setDoc(doc(db(null), 'preusoExt', 'x1'), ext({ st: 'ok' })), 'sem login não muda o que já foi enviado');
  await assertSucceeds(getDocs(collection(db('eqOpLider'), 'preusoExt')), 'a equipe do pré-uso lista');
  await assertFails(getDocs(collection(db('puCampo'), 'preusoExt')), 'o celular de campo não lista');
  await assertSucceeds(updateDoc(doc(db('eqOpLider'), 'preusoExt', 'x1'), { visto: { por: 'eqOpLider', nome: 'L', em: 1 } }), 'o líder dá o visto');
  await assertFails(updateDoc(doc(db('eqOpLider'), 'preusoExt', 'x1'), { st: 'ok' }), 'ninguém muda as respostas');
});
test('SESMT: DCP com participantes e a ação da providência no mesmo lote; troca de capacete', async () => {
  const dR = db('segReg'); const b = writeBatch(dR);
  b.set(doc(dR, 'sesacoes', 'DA1'), sesAcao('segReg', { origem: { tipo: 'dcp', id: 'D1', rot: 'DCP: Queda' }, item: 3 }));
  b.set(doc(dR, 'sesreg', 'D1'), sesReg('segReg', { tipo: 'dcp', status: 'concluida', ocorr: 'Queda de material', empresa: 'Empresa X', pergs: [{ p: 'Pergunta', r: 'Resposta', acao: 'DA1' }], pessoas: [{ mat: '1', nome: 'PESSOA UM', area: 'PÁTIO DE CARVÃO' }] }));
  await assertSucceeds(b.commit());
  await assertFails(setDoc(doc(db('segReg'), 'sesreg', 'D2'), sesReg('segReg', { tipo: 'dcp', ocorr: '', pergs: [], pessoas: [] })), 'DCP sem ocorrência');
  await assertFails(setDoc(doc(db('segReg'), 'sesreg', 'D3'), sesReg('segReg', { tipo: 'dcp', ocorr: 'X', pessoas: Array.from({ length: 81 }, () => ({ nome: 'A' })) })), 'no máximo 80 participantes');
  await assertSucceeds(updateDoc(doc(db('segReg'), 'sesreg', 'D1'), { empresa: 'Empresa Y', ...SES_MARCA('segReg') }), 'o autor corrige o DCP no mesmo dia');
  await assertSucceeds(setDoc(doc(db('segReg'), 'sesreg', 'C1'), sesReg('segReg', { tipo: 'cap', status: 'aberta', colab: 'PESSOA NOVA', mat: '', troca: '', nota: '' })));
  await assertSucceeds(updateDoc(doc(db('segReg'), 'sesreg', 'C1'), { troca: '2026-12-15', nota: 140, status: 'concluida', ...SES_MARCA('segReg') }), 'o autor registra a troca');
  await assertFails(setDoc(doc(db('segReg'), 'sesreg', 'C2'), sesReg('segReg', { tipo: 'cap', colab: '', troca: '' })), 'sem colaborador');
  await assertFails(setDoc(doc(db('segReg'), 'sesreg', 'C3'), sesReg('segReg', { tipo: 'cap', colab: 'A', nota: 'dez' })), 'nota é número');
});
// Cartão de segurança: tentativa de senha (segabre) com o resumo do segredo da sessão (sh = SHA-256 de tk).
const shaHex = t => crypto.createHash('sha256').update(t).digest('hex');
const DIA = () => Math.floor(Date.now() / 86400000);
const TK = 'k'.repeat(40), TK2 = 'z'.repeat(40);
// Tentativa = lote com a contagem (segtent) e o resumo digitado (segabre).
const tentar = (cod, ph, { tk = TK, n = 1, dia = DIA() } = {}) => { const f = db(null); const b = writeBatch0(f); b.set(doc(f, 'segtent', cod), { n, dia, em: serverTimestamp() }); b.set(doc(f, 'segabre', cod), { ph, sh: shaHex(tk), em: serverTimestamp() }); return b.commit(); };
const abrirJa = (cod, ph, { tk = TK, n = 1, dia = DIA(), em = new Date() } = {}) => env.withSecurityRulesDisabled(async ctx => { const d = ctx.firestore(); await setDoc0(doc(d, 'segtent', cod), { n, dia, em }); await setDoc0(doc(d, 'segabre', cod), { ph, sh: shaHex(tk), em }); });

test('Cartão de Segurança (cartaopub, segpin, segcart, segcartfoto): senha sem login, rascunho só com a senha certa, conferência da Segurança', async () => {
  const A = 'abcdefghjk23', B = 'mnpqrstuvw45', X = 'zzzzzzzzzz22';
  const H = 'a'.repeat(64), H2 = 'b'.repeat(64);
  await env.withSecurityRulesDisabled(async ctx => {
    const d = ctx.firestore();
    await setDoc0(doc(d, 'cartaopub', A), { n: 'Ana', conj: 'patio', s: false, a: true });
    await setDoc0(doc(d, 'cartaopub', B), { n: 'Bruno', conj: 'patio', s: false, a: true });
    await setDoc0(doc(d, 'cartaopub', X), { n: 'Velho', conj: 'patio', s: false, a: false });
    await setDoc0(doc(d, 'crachas', A), { nome: 'ANA LIMA', mat: '10', ativo: true });
  });
  // documento público: lê pelo código, ninguém lista sem ser da gestão; só a gestão cria
  await assertSucceeds(getDoc(doc(db(null), 'cartaopub', A)), 'sem login lê o cartão pelo código');
  await assertFails(getDocs(collection(db(null), 'cartaopub')), 'sem login não lista os cartões');
  await assertSucceeds(getDocs(collection(db('segTrata'), 'cartaopub')), 'quem trata a Segurança lista');
  await assertFails(setDoc0(doc(db(null), 'cartaopub', 'cccccccccc22'), { n: 'X', conj: 'patio', s: false, a: true }), 'sem login não cria cartão');
  await assertFails(setDoc0(doc(db('segReg'), 'cartaopub', 'cccccccccc22'), { n: 'X', conj: 'patio', s: false, a: true }), 'quem só registra não cria cartão');
  await assertSucceeds(setDoc0(doc(db('segTrata'), 'cartaopub', 'cccccccccc22'), { n: 'Caio', conj: 'patio', s: false, a: true }), 'quem trata a Segurança cria');
  await assertFails(setDoc0(doc(db('segTrata'), 'cartaopub', 'cccccccccc22'), { n: 'Caio', conj: 'patio', s: true, a: true }), 'a gestão não marca senha criada');
  await assertSucceeds(setDoc0(doc(db('segTrata'), 'crachas', 'cccccccccc22'), { nome: 'CAIO MELO', mat: '30', cid: '7', conj: 'patio', ativo: true }), 'quem trata a Segurança gera o crachá');
  // senha: cria no mesmo lote em que marca s; não dá para trocar nem ler
  const criar = (cod, h) => { const f = db(null); const b = writeBatch0(f); b.set(doc(f, 'segpin', cod), { h, em: serverTimestamp() }); b.update(doc(f, 'cartaopub', cod), { s: true }); return b.commit(); };
  await assertFails(setDoc0(doc(db(null), 'segpin', A), { h: H, em: serverTimestamp() }), 'a senha sozinha (sem marcar o cartão) não vale');
  await assertFails(updateDoc0(doc(db(null), 'cartaopub', A), { s: true }), 'marcar senha criada sem criar a senha não vale');
  await assertFails(criar(X, H), 'cartão desligado não cria senha');
  await assertSucceeds(criar(A, H), 'sem login cria a senha na 1ª vez');
  await assertSucceeds(criar(B, H2), 'o colega também');
  await assertFails(criar(A, H2), 'ninguém cria outra senha por cima');
  await assertFails(getDoc(doc(db(null), 'segpin', A)), 'ninguém lê a senha (sem login)');
  await assertFails(getDoc(doc(db('admin'), 'segpin', A)), 'nem o administrador');
  // rascunho sem login: só com o cartão aberto pela senha certa e o segredo da sessão
  await assertSucceeds(tentar(A, H), 'a tentativa com a senha certa abre o cartão');
  const rasc = (x = {}) => ({ cod: A, tk: TK, n: 'Ana', tipo: 'anom', conj: 'patio', data: '2026-12-23', mes: '2026-12', hora: '09:00', area: 'PÁTIO DE CARVÃO', local: 'CORREIA', desc: 'guarda-corpo solto', extra: '', st: 'pendente', nf: 0, por: '', em: serverTimestamp(), ...x });
  await assertSucceeds(setDoc0(doc(db(null), 'segcart', 'r1'), rasc()), 'com a senha certa cria o rascunho');
  await assertFails(setDoc0(doc(db(null), 'segcart', 'r2'), rasc({ tk: TK2 })), 'sem o segredo da sessão não grava');
  await assertFails(setDoc0(doc(db(null), 'segcart', 'r2b'), rasc({ ph: H })), 'o rascunho não leva o resumo da senha');
  await abrirJa(A, H2); await assertFails(setDoc0(doc(db(null), 'segcart', 'r2c'), rasc()), 'tentativa com a senha errada não abre');
  await abrirJa(A, H);
  await assertFails(setDoc0(doc(db(null), 'segcart', 'r3'), rasc({ conj: 'bateria' })), 'o conjunto é o do cartão');
  await assertFails(setDoc0(doc(db(null), 'segcart', 'r4'), rasc({ st: 'ok' })), 'entra sempre esperando conferência');
  await assertFails(setDoc0(doc(db(null), 'segcart', 'r5'), rasc({ cod: X })), 'cartão desligado não grava');
  await assertFails(setDoc0(doc(db(null), 'segcart', 'r6'), rasc({ resp: 'outro' })), 'sem campo fora da lista');
  await assertSucceeds(setDoc0(doc(db(null), 'segcart', 'r7'), rasc({ tipo: 'evv', area: '', local: '', ac: B, an: 'Bruno', cat: 'Usou o EPI certo', desc: 'usou o protetor' })), '"Eu vi você" com o cartão do colega');
  await assertFails(setDoc0(doc(db(null), 'segcart', 'r8'), rasc({ tipo: 'evv', ac: A, cat: 'Usou o EPI certo' })), 'ninguém reconhece o próprio cartão');
  await assertFails(setDoc0(doc(db(null), 'segcart', 'r9'), rasc({ tipo: 'evv', ac: X, cat: 'Usou o EPI certo' })), 'nem um cartão desligado');
  // foto no mesmo lote
  const comFoto = (id, nf) => { const f = db(null); const b = writeBatch0(f); b.set(doc(f, 'segcart', id), rasc({ nf })); b.set(doc(f, 'segcartfoto', id), { conj: 'patio', dados: 'data:image/jpeg;base64,AAAA', em: serverTimestamp() }); return b.commit(); };
  await assertSucceeds(comFoto('f1', 1), 'rascunho com a foto no mesmo lote');
  await assertFails(comFoto('f2', 0), 'a foto só vai com o rascunho marcado com foto');
  await assertFails(setDoc0(doc(db(null), 'segcartfoto', 'r1'), { conj: 'patio', dados: 'data:image/jpeg;base64,AAAA', em: serverTimestamp() }), 'não põe foto em rascunho que já existe');
  await assertFails(getDoc(doc(db(null), 'segcartfoto', 'f1')), 'sem login não lê a foto');
  await assertSucceeds(getDoc(doc(db('segTrata'), 'segcartfoto', 'f1')), 'quem trata lê a foto');
  // leitura e conferência
  await assertFails(getDoc(doc(db(null), 'segcart', 'r1')), 'sem login não lê de volta');
  await assertSucceeds(getDocs(query(collection(db('segTrata'), 'segcart'), where('st', '==', 'pendente'))), 'quem trata lê a caixa de entrada');
  await assertSucceeds(getDocs(query(collection(db('supPatio'), 'segcart'), where('st', '==', 'pendente'), where('conj', '==', 'patio'))), 'o supervisor da área lê a do conjunto dele');
  await assertFails(getDocs(query(collection(db('segReg'), 'segcart'), where('st', '==', 'pendente'))), 'quem só registra não lê a caixa de entrada inteira');
  const conf = uid => ({ uid, nome: 'X', em: '2026-12-23T10:00:00.000Z' });
  await assertFails(updateDoc0(doc(db('segReg'), 'segcart', 'r1'), { st: 'ok', ph: deleteField(), conf: conf('segReg') }), 'quem só registra não confere');
  await assertSucceeds(updateDoc0(doc(db('supPatio'), 'segcart', 'r1'), { st: 'ok', ph: deleteField(), ref: { col: 'seganom', id: 'x' }, dono: { nome: 'ANA LIMA', mat: '10' }, conf: conf('supPatio') }), 'o supervisor da área confere');
  await assertFails(updateDoc0(doc(db('segTrata'), 'segcart', 'r1'), { st: 'recusado', mot: 'x', conf: conf('segTrata') }), 'conferido não muda mais');
  await assertSucceeds(updateDoc0(doc(db('segTrata'), 'segcart', 'r7'), { st: 'recusado', mot: 'repetido', ph: deleteField(), conf: conf('segTrata') }), 'quem trata recusa com o motivo');
  // registro oficial que veio do cartão: o supervisor da área grava, marcado com orig
  await assertSucceeds(setDoc(doc(db('supPatio'), 'seganom', 'oc1'), novaAnom('supPatio', { data: '2026-12-23', mes: '2026-12', orig: 'cartao' })), 'o supervisor da área grava a anomalia do cartão');
  await assertFails(setDoc(doc(db('supPatio'), 'seganom', 'oc2'), novaAnom('supPatio', { data: '2026-12-23', mes: '2026-12' })), 'sem vir do cartão, o supervisor sem perfil não registra');
  await assertFails(setDoc(doc(db('supPatio'), 'seganom', 'oc3'), novaAnom('supPatio', { data: '2026-12-23', mes: '2026-12', orig: 'outro' })), 'orig só "cartao"');
  await assertSucceeds(setDoc(doc(db('segReg'), 'seginter', 'oc4'), novaInter('segReg', { data: '2026-12-23', mes: '2026-12', orig: 'cartao' })), 'quem registra também grava com orig');
  // "Eu vi você" com login
  const evv = (por, x = {}) => ({ tipo: 'evv', conj: 'patio', data: '2026-12-23', mes: '2026-12', area: 'PÁTIO DE CARVÃO', desc: 'isolou a área', cat: 'Fez o bloqueio ou o isolamento', alvo: { nome: 'BRUNO REIS', mat: '20' }, st: 'pendente', por, porNome: 'X', em: serverTimestamp(), ...x });
  await assertSucceeds(setDoc0(doc(db('segReg'), 'segcart', 'e1'), evv('segReg')), 'quem registra lança "Eu vi você" para conferir');
  await assertFails(setDoc0(doc(db('segReg'), 'segcart', 'e2'), evv('segReg', { st: 'ok' })), 'quem só registra não lança já confirmado');
  await assertSucceeds(setDoc0(doc(db('segTrata'), 'segcart', 'e3'), evv('segTrata', { st: 'ok' })), 'quem trata lança já confirmado');
  await assertFails(setDoc0(doc(db('liderRec'), 'segcart', 'e4'), evv('liderRec')), 'sem a Segurança e sem ser supervisor da área, não lança');
  // zerar a senha
  const zerar = uid => { const f = db(uid); const b = writeBatch0(f); b.delete(doc(f, 'segpin', A)); b.set(doc(f, 'cartaopub', A), { s: false }, { merge: true }); return b.commit(); };
  await assertFails(zerar('segReg'), 'quem só registra não zera a senha');
  await assertSucceeds(zerar('segTrata'), 'quem trata a Segurança zera a senha');
  await assertSucceeds(criar(A, H2), 'e a pessoa cria outra');
});

test('Painel do cartão (segabre, cartaopainel): tentativas contadas, abre com a senha certa por 15 minutos; grava quem confere; troca para 6 números', async () => {
  const A = 'pqrstuvwxy23', B = 'pqrstuvwxy45', H = 'c'.repeat(64), H6 = '6'.repeat(64);
  await env.withSecurityRulesDisabled(async ctx => {
    const d = ctx.firestore();
    await setDoc0(doc(d, 'cartaopub', A), { n: 'Ana', conj: 'patio', s: true, a: true });
    await setDoc0(doc(d, 'segpin', A), { h: H, em: new Date() });
    await setDoc0(doc(d, 'cartaopub', B), { n: 'Bia', conj: 'bateria', s: false, a: true });
    await setDoc0(doc(d, 'cartaopainel', B), { it: [], em: new Date() });
  });
  const it = [{ i: 'r1', t: 'inter', r: 'fez', d: '2026-12-23', st: 'ok' }];
  await assertFails(setDoc0(doc(db(null), 'cartaopainel', A), { it, em: serverTimestamp() }), 'sem login não grava o painel');
  await assertFails(setDoc0(doc(db('segReg'), 'cartaopainel', A), { it, em: serverTimestamp() }), 'quem só registra não grava o painel');
  await assertSucceeds(setDoc0(doc(db('supPatio'), 'cartaopainel', A), { it, em: serverTimestamp() }), 'o supervisor do conjunto do cartão grava');
  await assertFails(setDoc0(doc(db('supPatio'), 'cartaopainel', B), { it, em: serverTimestamp() }), 'mas não o de outro conjunto');
  await assertSucceeds(setDoc0(doc(db('segTrata'), 'cartaopainel', B), { it, em: serverTimestamp() }), 'quem trata a Segurança grava qualquer um');
  await assertFails(setDoc0(doc(db('segTrata'), 'cartaopainel', A), { it: Array(51).fill(it[0]), em: serverTimestamp() }), 'no máximo 50 itens');
  await assertFails(getDoc(doc(db(null), 'cartaopainel', A)), 'sem a senha, ninguém de fora lê o painel');
  // tentativas: a errada também conta
  await assertFails(tentar(A, H, { n: 2 }), 'a primeira tentativa é a número 1');
  await assertFails(setDoc0(doc(db(null), 'segabre', A), { ph: H, sh: shaHex(TK), em: serverTimestamp() }), 'sem contar a tentativa não vale');
  await assertSucceeds(tentar(A, 'd'.repeat(64)), 'a tentativa errada grava (e conta)');
  await assertFails(getDoc(doc(db(null), 'cartaopainel', A)), 'mas não abre o painel');
  await assertSucceeds(getDoc(doc(db(null), 'segtent', A)), 'a contagem é lida por todos');
  await assertFails(tentar(A, H, { n: 2 }), 'outra tentativa antes de 10 segundos não vale');
  await abrirJa(A, 'd'.repeat(64), { em: new Date(Date.now() - 11e3) });
  await assertFails(tentar(A, H, { n: 1 }), 'no mesmo dia a contagem sobe');
  await assertSucceeds(tentar(A, H, { n: 2 }), 'senha certa, 10 s depois, abre');
  await assertSucceeds(getDoc(doc(db(null), 'cartaopainel', A)), 'e aí lê o painel daquele cartão');
  await assertFails(getDoc(doc(db(null), 'cartaopainel', B)), 'só o daquele cartão');
  await assertFails(getDoc(doc(db(null), 'segabre', A)), 'ninguém lê a tentativa');
  await abrirJa(A, 'd'.repeat(64), { em: new Date(Date.now() - 11e3), n: 20 });
  await assertFails(tentar(A, H, { n: 21 }), 'no máximo 20 tentativas por dia');
  await abrirJa(A, 'd'.repeat(64), { em: new Date(Date.now() - 11e3), n: 20, dia: DIA() - 1 });
  await assertSucceeds(tentar(A, H, { n: 1 }), 'no dia seguinte a contagem recomeça');
  // troca da senha (4 → 6 números): só com o cartão aberto e o segredo da sessão
  await assertFails(updateDoc0(doc(db(null), 'segpin', A), { h: H6, em: serverTimestamp(), tk: TK2 }), 'sem o segredo da sessão não troca');
  await assertSucceeds(updateDoc0(doc(db(null), 'segpin', A), { h: H6, em: serverTimestamp(), tk: TK }), 'com a sessão aberta troca a senha');
  await assertFails(getDoc(doc(db(null), 'cartaopainel', A)), 'depois da troca, a sessão antiga fecha');
  await abrirJa(A, H);
  await assertFails(updateDoc0(doc(db(null), 'segpin', A), { h: H, em: serverTimestamp(), tk: TK }), 'com a senha antiga não troca de novo');
  // criar a senha: no mesmo lote, a primeira tentativa
  { const f = db(null); const b = writeBatch0(f); b.set(doc(f, 'segpin', B), { h: H, em: serverTimestamp() }); b.update(doc(f, 'cartaopub', B), { s: true }); b.set(doc(f, 'segtent', B), { n: 1, dia: DIA(), em: serverTimestamp() }); b.set(doc(f, 'segabre', B), { ph: H, sh: shaHex(TK), em: serverTimestamp() });
    await assertSucceeds(b.commit(), 'ao criar a senha, o painel já abre no mesmo lote'); }
  await assertSucceeds(getDoc(doc(db(null), 'cartaopainel', B)), 'e lê o painel');
  // sessão antiga (mais de 15 minutos) não vale
  await abrirJa(A, H6, { em: new Date(Date.now() - 16 * 60e3) });
  await assertFails(getDoc(doc(db(null), 'cartaopainel', A)), 'depois de 15 minutos fecha');
  // senha zerada: a sessão cai junto
  await env.withSecurityRulesDisabled(async ctx => { await setDoc0(doc(ctx.firestore(), 'segabre', A), { ph: H6, sh: shaHex(TK), em: new Date() }); await deleteDoc(doc(ctx.firestore(), 'segpin', A)); });
  await assertFails(getDoc(doc(db(null), 'cartaopainel', A)), 'senha zerada fecha o painel');
  await assertSucceeds(getDoc(doc(db('segTrata'), 'cartaopainel', A)), 'quem trata a Segurança lê');
});

test('Cartão único (cartaoidx): lê pela chave exata, ninguém lista; grava quem gere os cartões', async () => {
  const id = 'e'.repeat(64);
  await assertFails(setDoc0(doc(db(null), 'cartaoidx', id), { c: 'abcdefghjk23' }), 'sem login não grava a busca');
  await assertFails(setDoc0(doc(db('segReg'), 'cartaoidx', id), { c: 'abcdefghjk23' }), 'quem só registra não grava');
  await assertSucceeds(setDoc0(doc(db('segTrata'), 'cartaoidx', id), { c: 'abcdefghjk23' }), 'quem trata a Segurança grava');
  await assertSucceeds(setDoc0(doc(db('segTrata'), 'cartaoidx', 'f'.repeat(64)), { c: '' }), 'nome repetido fica vazio');
  await assertFails(setDoc0(doc(db('segTrata'), 'cartaoidx', 'nome-aberto'), { c: 'abcdefghjk23' }), 'o id é sempre o hash (nada de nome aberto)');
  await assertFails(setDoc0(doc(db('segTrata'), 'cartaoidx', 'a'.repeat(64)), { c: 'abcdefghjk23', nome: 'ANA' }), 'só o código, sem nome');
  await assertSucceeds(getDoc(doc(db(null), 'cartaoidx', id)), 'sem login lê pela chave');
  await assertFails(getDocs(collection(db(null), 'cartaoidx')), 'ninguém lista (sem login)');
  await assertFails(getDocs(collection(db('admin'), 'cartaoidx')), 'nem o administrador');
});

test('Passagem de turno: quem aponta na área deixa recado; quem lê o conjunto lê; ninguém grava em nome de outro', async () => {
  const D = '2026-12-28';
  const pass = (uid, area, conj = 'patio', extra = {}) => ({ conj, area, data: D, r: [{ t: 'Correia parada', n: uid, h: '17:50', p: 'D' }], por: uid, em: serverTimestamp(), ...extra });
  const ref = (u, area, conj = 'patio') => doc(db(u), 'passagem', `${conj}_${D}_${area}`);
  await assertSucceeds(setDoc(ref('liderRec', 'RECEBIMENTO'), pass('liderRec', 'RECEBIMENTO')), 'líder na área dele');
  await assertSucceeds(getDoc(ref('liderPrep', 'RECEBIMENTO')), 'outro líder do Pátio lê');
  await assertSucceeds(getDoc(ref('liderRec', 'PREPARAÇÃO')), 'lê documento que ainda não existe');
  await assertFails(setDoc(ref('liderRec', 'PREPARAÇÃO'), pass('liderRec', 'PREPARAÇÃO')), 'líder em outra área');
  await assertFails(setDoc(ref('liderRec', 'RECEBIMENTO'), pass('liderPrep', 'RECEBIMENTO')), 'em nome de outra pessoa');
  await assertFails(setDoc(doc(db('liderRec'), 'passagem', `patio_${D}_PREPARAÇÃO`), pass('liderRec', 'RECEBIMENTO')), 'id de outra área');
  await assertFails(setDoc(ref('liderRec', 'RECEBIMENTO'), pass('liderRec', 'RECEBIMENTO', 'patio', { extra: 1 })), 'campo a mais');
  await assertFails(setDoc(ref('liderRec', 'RECEBIMENTO'), pass('liderRec', 'RECEBIMENTO', 'patio', { r: Array.from({ length: 31 }, () => ({ t: 'x' })) })), 'mais de 30 recados');
  await assertFails(setDoc(ref('liderRec', 'BATERIA 1', 'bateria'), pass('liderRec', 'BATERIA 1', 'bateria')), 'sem a Bateria');
  await assertSucceeds(setDoc(ref('supBat', 'BATERIA 1', 'bateria'), pass('supBat', 'BATERIA 1', 'bateria')), 'supervisor da Bateria');
  await assertFails(getDoc(ref('liderRec', 'BATERIA 1', 'bateria')), 'quem não lê a Bateria não lê');
  await assertFails(deleteDoc(ref('liderRec', 'RECEBIMENTO')), 'só o administrador apaga');
});
