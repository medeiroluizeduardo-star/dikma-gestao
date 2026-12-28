// Teste do arquivo do banco DE VERDADE (public/nucleo/data.js e as partes separadas: data-fotos.js, data-seg.js),
// no emulador do Firebase. O teste das telas usa o modo demonstração (data-mock.js) e a prévia também: este é o único
// teste que passa pelo código que conversa com o banco no site no ar.
// Como funciona:
//   - monta uma cópia da biblioteca do Firebase (a mesma de ferramentas/firebase/entrada.js, mesma versão) que liga
//     no emulador em vez do banco de verdade. O site não muda nada; só este teste usa a cópia;
//   - abre o data.js real num navegador (Chromium, sem janela), entra com uma conta de teste e chama as funções do
//     site (fotos, Segurança, RH, Gestão, Operação, sair);
//   - confere no emulador o que foi gravado. As regras de segurança (firestore.rules) valem o tempo todo.
// Roda no job "testar" da CI, dentro do emulador (npm test). No computador: ver testes/LEIA-ME.md.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { acessoDoLegado } from './legado.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const { build } = require('esbuild');

const aqui = path.dirname(fileURLToPath(import.meta.url));
const raiz = path.join(aqui, '..');
const pub = path.join(raiz, 'public');
const PROJETO = process.env.GCLOUD_PROJECT || 'demo-dikma';
const FS_HOST = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
const AUTH_HOST = process.env.FIREBASE_AUTH_EMULATOR_HOST || '127.0.0.1:9099';
const LOGIN = 'admin.teste', SENHA = 'senha-de-teste-123';
const SEMANA = 'RECEBIMENTO|2026-11-23';

let env, servidor, base, navegador, page, bundle, uid;
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json' };

// Cópia da biblioteca do Firebase que liga no emulador (as mesmas funções de ferramentas/firebase/entrada.js).
async function montarFirebase() {
  const [fh, fp] = FS_HOST.split(':');
  const r = await build({
    stdin: {
      contents: `export * from ${JSON.stringify(path.join(raiz, 'ferramentas/firebase/entrada.js'))};
import { getAuth as gA, initializeAuth as iA, connectAuthEmulator } from 'firebase/auth';
import { initializeFirestore as iF, connectFirestoreEmulator } from 'firebase/firestore';
const ligar = a => { if (!a.emulatorConfig) connectAuthEmulator(a, 'http://${AUTH_HOST}', { disableWarnings: true }); return a; };
export const getAuth = app => ligar(gA(app));
export const initializeAuth = (app, o) => ligar(iA(app, o));
export const initializeFirestore = (app, s) => { const d = iF(app, s); connectFirestoreEmulator(d, '${fh}', ${Number(fp)}); return d; };`,
      resolveDir: aqui, loader: 'js'
    },
    nodePaths: [path.join(aqui, 'node_modules')],
    bundle: true, format: 'esm', platform: 'browser', target: 'es2020', write: false, logLevel: 'silent'
  });
  return r.outputFiles[0].text;
}

// Conta de teste no emulador de login (Auth) e o cadastro dela no banco (administrador, acesso a tudo).
async function criarConta() {
  await fetch(`http://${AUTH_HOST}/emulator/v1/projects/${PROJETO}/accounts`, { method: 'DELETE' });
  const email = 'admin.teste.x@usuarios.dikma.app';
  const r = await (await fetch(`http://${AUTH_HOST}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=teste`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: SENHA, returnSecureToken: true })
  })).json();
  assert.ok(r.localId, 'não criou a conta de teste no emulador: ' + JSON.stringify(r));
  return { uid: r.localId, email };
}

before(async () => {
  const [h, p] = FS_HOST.split(':');
  env = await initializeTestEnvironment({ projectId: PROJETO, firestore: { rules: fs.readFileSync(path.join(raiz, 'firestore.rules'), 'utf8'), host: h, port: Number(p) } });
  await env.clearFirestore();
  const conta = await criarConta(); uid = conta.uid;
  await comoAdmin(async d => {
    await setDoc(doc(d, 'usuarios', uid), { nome: 'Admin Teste', login: LOGIN, papel: 'admin', area: null, ...acessoDoLegado({ papel: 'admin' }) });
    await setDoc(doc(d, 'logins', LOGIN), { uid, email: conta.email });
    await setDoc(doc(d, 'config', 'bootstrap'), { uid });
    await setDoc(doc(d, 'config', 'sistema'), { rotas: [] });
    await setDoc(doc(d, 'gcolab', 'RECEBIMENTO'), { itens: [{ mat: '123', nome: 'FULANO DE TESTE', area: 'RECEBIMENTO', funcao: 'AJUDANTE' }] });
    await setDoc(doc(d, 'semanas', SEMANA), { area: 'RECEBIMENTO', ini: '2026-11-23', mes: '2026-11', ids: ['REC-001'], s: { 'REC-001': '_______' }, m: {}, ft: {} });
  });
  bundle = await montarFirebase();
  servidor = http.createServer((req, res) => {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p === '/') { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end('<!doctype html><meta charset="utf-8"><title>banco</title>'); return; }
    if (p === '/__/firebase/init.json') { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ apiKey: 'teste', projectId: PROJETO, authDomain: PROJETO + '.firebaseapp.com', appId: '1:1:web:1' })); return; }
    if (p === '/vendor/firebase.js') { res.writeHead(200, { 'Content-Type': 'text/javascript' }); res.end(bundle); return; }
    const f = path.join(pub, path.normalize(p));
    if (!f.startsWith(pub) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': TIPOS[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    fs.createReadStream(f).pipe(res);
  });
  await new Promise(r => servidor.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${servidor.address().port}/`;
  navegador = await chromium.launch();
  const ctx = await navegador.newContext({ serviceWorkers: 'block' });
  page = await ctx.newPage();
  page.on('pageerror', e => erros.push('Erro de JavaScript: ' + e.message));
  await page.goto(base);
});
after(async () => { await navegador?.close(); await new Promise(r => (servidor ? servidor.close(r) : r())); await env?.cleanup(); });

const erros = [];
// Lê ou grava no emulador sem as regras (para preparar e conferir).
// (withSecurityRulesDisabled não devolve o resultado: guarda aqui)
const comoAdmin = async fn => { let r; await env.withSecurityRulesDisabled(async ctx => { r = await fn(ctx.firestore()); }); return r; };
const ler = (...p) => comoAdmin(async d => { const s = await getDoc(doc(d, ...p)); return s.exists() ? s.data() : null; });
// Roda uma função na página com o data.js carregado (DB) e espera as gravações do site chegarem ao emulador.
const noSite = (fn, arg) => page.evaluate(async ([f, a]) => {
  const DB = window.DB; const r = await (0, eval)('(' + f + ')')(DB, a);
  for (let i = 0; i < 200 && DB.pendingWrites(); i++) await new Promise(ok => setTimeout(ok, 25));
  return r;
}, [fn.toString(), arg]);
// Erros que o site mostrou (cb.onError) desde a última conferência.
const errosDoSite = () => page.evaluate(() => (window.__erros || []).splice(0));

test('entra com usuário e senha (data.js real no emulador)', async () => {
  const st = await page.evaluate(async ([login, senha]) => {
    window.__erros = [];
    window.DB = await import('/nucleo/data.js');
    await window.DB.start({ onAuth: s => { window.__st = s; }, onData() {}, onSync() {}, onError: e => window.__erros.push(String((e && (e.code || e.message)) || e)) });
    for (let i = 0; i < 200 && (!window.__st || window.__st.status === 'loading'); i++) await new Promise(ok => setTimeout(ok, 25));
    await window.DB.signIn(login, senha);
    for (let i = 0; i < 400 && (!window.__st || window.__st.status !== 'ready'); i++) await new Promise(ok => setTimeout(ok, 25));
    return window.__st && window.__st.status;
  }, [LOGIN, SENHA]);
  assert.equal(st, 'ready', 'não chegou à tela inicial depois de entrar');
  assert.deepEqual(erros, []);
});

test('fotos: apontar com foto, listar, abrir grande e apagar (data-fotos.js)', async () => {
  // a foto montada como a tela monta (contas/fotos.js › metaFoto), para as regras receberem o formato real
  const meta = await page.evaluate(async s => {
    const { metaFoto } = await import('/contas/fotos.js');
    const m = metaFoto({ semana: s, area: 'RECEBIMENTO', conj: 'patio', k: 1, dia: '2026-11-24', rota: 'ROTA 1', sit: 'R', itens: [{ pid: 'REC-001', local: 'Pátio', ativ: 'Varrer' }], img: { nome: 'f.jpg', bytes: 1000, w: 10, h: 10, sha: 'ab'.repeat(32), thumb: 'data:image/jpeg;base64,AAAA' } });
    delete m.por; delete m.porNome; return m;
  }, SEMANA);
  const [id] = await noSite((DB, m) => DB.apontarComFotos(m.semana, [{ pid: 'REC-001', k: 1, str: '_R_____', motivo: '' }], [{ meta: m, dados: 'data:image/jpeg;base64,COMPLETA' }]), meta);
  assert.deepEqual(await errosDoSite(), []);
  const sem = await ler('semanas', SEMANA);
  assert.equal(sem.s['REC-001'], '_R_____', 'o apontamento não foi gravado');
  assert.equal(sem.ft['REC-001|1'], 1, 'a contagem de fotos da célula não subiu');
  const leve = await ler('evidencias', id); const arq = await ler('evidenciasArquivo', id);
  assert.equal(leve.por, uid); assert.equal(leve.porNome, 'Admin Teste');
  assert.equal(arq.dados, 'data:image/jpeg;base64,COMPLETA');
  const lista = await noSite((DB, s) => DB.listarFotosCel(s, 'REC-001', 1).then(l => l.map(f => f.id)), SEMANA);
  assert.deepEqual(lista, [id], 'listarFotosCel não achou a foto');
  assert.equal(await noSite((DB, i) => DB.abrirEvidencia(i), id), 'data:image/jpeg;base64,COMPLETA');
  await noSite((DB, f) => DB.apagarFotoAtividade(f), { id, area: 'RECEBIMENTO', semana: SEMANA, refs: meta.refs });
  assert.equal(await ler('evidencias', id), null); assert.equal(await ler('evidenciasArquivo', id), null);
  assert.equal((await ler('semanas', SEMANA)).ft['REC-001|1'], 0, 'a contagem não voltou a zero');
  assert.deepEqual(await errosDoSite(), []);
});

test('Segurança: registrar interação com foto, abrir a foto e apagar (data-seg.js)', async () => {
  const dados = { data: '2026-11-24', mes: '2026-11', local: 'CORREIA C1', mat: '123', area: 'PÁTIO DE CARVÃO', conj: 'patio', tipoAtiv: 'ROTINA', risco: '', desvios: ['EPI'], desvioOutro: '', desc: 'd', acao: 'a', resp: 'Fulano' };
  const id = await noSite((DB, d) => DB.segNovo('seginter', d, [{ dados: 'data:image/jpeg;base64,GRANDE', mini: 'data:image/jpeg;base64,MINI' }]), dados);
  assert.deepEqual(await errosDoSite(), []);
  const r = await ler('seginter', id);
  assert.equal(r.por, uid); assert.equal(r.porNome, 'Admin Teste'); assert.equal(r.fotos.length, 1);
  const f = await ler('segfotos', r.fotos[0]);
  assert.equal(f.reg, id); assert.equal(f.dados, 'data:image/jpeg;base64,GRANDE');
  assert.equal(await noSite((DB, i) => DB.segFoto(i), r.fotos[0]), 'data:image/jpeg;base64,GRANDE');
  // a interação nova chega no cache da tela pela escuta do mês
  const noCache = await page.evaluate(async i => { for (let k = 0; k < 200; k++) { if (window.DB.cache.seg.inter.some(x => x.id === i)) return true; await new Promise(ok => setTimeout(ok, 25)); } return false; }, id);
  assert.ok(noCache, 'a interação gravada não apareceu no cache da Segurança');
  await noSite((DB, x) => DB.segExcluir('seginter', x), { id, fotos: r.fotos });
  assert.equal(await ler('seginter', id), null); assert.equal(await ler('segfotos', r.fotos[0]), null);
  assert.deepEqual(await errosDoSite(), []);
});

test('RH: folha de frequência, código do dia, férias e treinamento', async () => {
  await noSite(DB => DB.admSalvarComp('patio', '2026-11', { ini: '2026-10-21', fim: '2026-11-20', grupos: [{ nome: 'ADM', turno: 'ADM', pessoas: [{ k: 'p1', nome: 'FULANO DE TESTE', mat: '123' }] }], d: {} }));
  await noSite(DB => DB.admSetCodigo('patio', '2026-11', { k: 'p1' }, '2026-11-03', 'F'));
  assert.equal((await ler('freqcomp', 'patio|2026-11')).d.p1['2026-11-03'], 'F', 'o código do dia não foi gravado na folha');
  const fid = await noSite(DB => DB.feriasSalvar('', { mat: '123', nome: 'FULANO DE TESTE', inicio: '2026-12-01', dias: 30, termino: '2026-12-30', retorno: '2026-12-31' }));
  assert.equal((await ler('ferias', fid)).mat, '123');
  assert.ok(await ler('adm', 'feriasAtivas'), 'o resumo de férias da Operação não foi gravado');
  const tid = await noSite(DB => DB.treinoSalvar('', { mat: '123', nome: 'FULANO DE TESTE', setor: 'RECEBIMENTO', tipo: 'NR-35', realizado: '2026-01-10', validade: '2028-01-10', obs: '' }));
  assert.equal((await ler('treinos', tid)).tipo, 'NR-35');
  assert.deepEqual(await errosDoSite(), []);
});

test('Gestão: nova ocorrência vai para a área da ficha', async () => {
  const o = await noSite(DB => DB.gNovaOcorrencia({ mat: '123', nome: 'FULANO DE TESTE', data: '2026-11-24', tipo: 'Uso de celular', desc: 'Exemplo', lider: 'LÍDER', recolhe: '', status: 'pendente' }));
  assert.equal(o.area, 'RECEBIMENTO', 'a área não veio da ficha');
  const g = await ler('gocorr', o.id);
  assert.equal(g.area, 'RECEBIMENTO'); assert.equal(g.criadoPor, uid);
  // leitura só do que mudou (nucleo/incremental.js): a ocorrência nova já sai com a marca de atualização
  assert.ok(g.atualizadoEm, 'ocorrência nova sem atualizadoEm'); assert.equal(g.atualizadoPor, uid);
  // excluir apaga de vez e anota o id para os outros aparelhos tirarem da cópia
  await noSite((DB, id) => DB.gExcluirOcorrencia(id), o.id);
  assert.equal(await ler('gocorr', o.id), null, 'a ocorrência não foi apagada');
  const ap = await ler('gestao', 'ocorrApagadas');
  assert.ok(ap && ap.ids && ap.ids[o.id], 'o id excluído não foi anotado em gestao/ocorrApagadas');
  assert.deepEqual(await errosDoSite(), []);
});

test('Operação: lançamento de equipamento', async () => {
  const id = await noSite(DB => DB.eAdd('lanc', { data: '2026-11-24', op: 'FULANO DE TESTE', eq: 'PA-01', turno: 'A' }));
  const l = await ler('eqlanc', id);
  assert.equal(l.mes, '2026-11'); assert.equal(l.por, uid);
  assert.deepEqual(await errosDoSite(), []);
});

test('sair: volta para o login e esvazia os dados da tela', async () => {
  const r = await page.evaluate(async () => {
    await window.DB.signOut();
    for (let i = 0; i < 200 && window.__st.status !== 'signedOut'; i++) await new Promise(ok => setTimeout(ok, 25));
    return { st: window.__st.status, seg: window.DB.cache.seg.on, inter: window.DB.cache.seg.inter.length };
  });
  assert.deepEqual(r, { st: 'signedOut', seg: false, inter: 0 });
  assert.deepEqual(await errosDoSite(), []);
  assert.deepEqual(erros, []);
});
