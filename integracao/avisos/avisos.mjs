// Dikma Gestão — avisos no celular. Roda no GitHub Actions (workflow "Avisos no celular"), de hora em hora.
// Lê o Firestore com a chave de serviço, decide os avisos (planejar.mjs) e envia pelo Firebase Cloud Messaging.
// Cada aviso vai uma vez só: o que já foi enviado fica marcado em avisos_enviados/estado.
// Antes, aplica os feriados nas atividades (feriados.mjs): atividade programada em feriado sem operação não fica atrasada.
// Também refaz, uma vez por dia, os resumos que todos leem: adm/feriasAtivas (férias de 2 meses antes a 6 meses depois)
// e adm/desligados (demissão das fichas), para não ficarem velhos quando ninguém edita férias ou fichas.
// AVISOS_SO_TESTAR=1 mostra o que seria enviado, sem enviar nem marcar (os resumos também não são gravados).
import { copiarDoSite } from './lib-site.mjs';

process.env.TZ = process.env.TZ || 'America/Sao_Paulo';

// As contas do dia (hoje.js e outras) ficam em public/ (são as mesmas do site). Copia como .mjs para o Node, seguindo os imports
// (um arquivo novo importado por estes vem junto sozinho).
copiarDoSite(['cal', 'hoje', 'escala', 'pessoas', 'aprovacao', 'situacao', 'acessos', 'planilhas-adm', 'segcalc', 'feriados', 'treinos', 'efetivo-dia', 'processos', 'oms', 'oms-programacao', 'agenda', 'atestados', 'planoaplica', 'reconhecimento', 'ponto', 'medicao-visao', 'eqcalc']);
const { SETS, SET_KEYS, weekOf, add, today, addMonth } = await import('./lib/cal.mjs');
const { planejar } = await import('./planejar.mjs');
const { criarEscala, fatorRota, escalaDaFicha } = await import('./lib/escala.mjs');
const { situacaoDoDia, criarTurmaFicha, feriadosOperacao } = await import('./lib/situacao.mjs');
const { indiceFerias, indiceDesligados, indiceAdmissao, resumoFerias, resumoDesligados, ehAdminU } = await import('./lib/acessos.mjs');
const { tarefasParaAviso } = await import('./lib/processos.mjs');
const { semanaComPlano } = await import('./lib/planoaplica.mjs');
const { PROG_DIA, PROG_HORA } = await import('./lib/oms-programacao.mjs');

const soTestar = process.env.AVISOS_SO_TESTAR === '1' || process.argv.includes('--testar');
const sa = process.env.FIREBASE_SERVICE_ACCOUNT;
if (!sa) { console.error('::error::Falta o segredo FIREBASE_SERVICE_ACCOUNT.'); process.exit(1); }

const { initializeApp, cert } = await import('firebase-admin/app');
const { getFirestore, FieldValue, FieldPath } = await import('firebase-admin/firestore');
const { getMessaging } = await import('firebase-admin/messaging');
initializeApp({ credential: cert(JSON.parse(sa)) });
const db = getFirestore();
// Conta as leituras de cada rodada (aparece no fim do registro da execução); não muda nada do que é lido.
{ const { ligarMedidor } = await import('./medidor.mjs'); ligarMedidor(); }
// Áreas criadas pela tela (config/areas): entram nas listas de áreas (lib/cal.mjs) antes de qualquer conta.
{ const { aplicarAreasExtras } = await import('./lib/cal.mjs'); const a = await db.doc('config/areas').get(); if (a.exists) aplicarAreasExtras(a.data()); }

const porId = qs => Object.fromEntries(qs.docs.map(x => [x.id, x.data()]));
const hoje = today(), amanha = add(hoje, 1), mes = hoje.slice(0, 7);

// Excluídos (apagado: true) há mais que isto saem de vez do banco. Precisa ser bem maior que INC_DIAS de nucleo/data.js.
const APAGADO_DIAS = 45;

// Resumos do dia (uma vez por dia; antes de olhar se alguém ligou os avisos, para valer mesmo sem avisos)
let fichas = null;
{
  const fa = (await db.doc('adm/feriasAtivas').get()).data() || {};
  if (fa.dia !== hoje) {
    const lista = (await db.collection('ferias').get()).docs.map(x => x.data()).filter(x => !x.apagado);
    fichas = (await db.collection('gcolab').get()).docs.flatMap(x => x.data().itens || []);
    const fer = resumoFerias(lista, hoje), des = resumoDesligados(fichas);
    console.log(`Resumos do dia: ${fer.length} período(s) de férias, ${des.length} desligamento(s).`);
    if (!soTestar) {
      await db.doc('adm/feriasAtivas').set({ itens: fer, dia: hoje, atualizadoEm: FieldValue.serverTimestamp() }, { merge: true });
      await db.doc('adm/desligados').set({ itens: des, dia: hoje, atualizadoEm: FieldValue.serverTimestamp() });
      // Treinamentos, Férias e lançamentos de equipamento excluídos no sistema ficam marcados "apagado" (os aparelhos só recebem o que mudou e
      // precisam saber da exclusão); passados APAGADO_DIAS, apaga de vez. Lê só os marcados.
      const limite = Date.now() - APAGADO_DIAS * 864e5;
      for (const c of ['treinos', 'ferias', 'eqlanc']) {
        const velhos = (await db.collection(c).where('apagado', '==', true).get()).docs.filter(x => { const t = x.get('atualizadoEm'); return !t || t.toMillis() < limite; });
        for (let i = 0; i < velhos.length; i += 400) { const b = db.batch(); velhos.slice(i, i + 400).forEach(x => b.delete(x.ref)); await b.commit(); }
        if (velhos.length) console.log(`${c}: ${velhos.length} registro(s) excluído(s) há mais de ${APAGADO_DIAS} dias apagado(s) de vez.`);
      }
    }
  }
}

// Feriados nas atividades (Pátio e Bateria): em feriado sem operação, o que estava programado e não foi apontado sai
// da conta; feriado removido, volta (public/contas/feriados.js). Antes dos avisos, para não avisar de atividade em feriado.
// Lê todos os meses gerados só quando os feriados ou os meses mudaram, e uma vez por dia por garantia; só grava o que muda.
{
  const { planejarFeriados, gravarFeriados, fonteBanco, relatorio } = await import('./feriados.mjs');
  const ref = db.doc('avisos_enviados/feriados');
  const ant = (await ref.get()).data() || {};
  const { mapaFeriados, assinaturaFeriados } = await import('./lib/feriados.mjs');
  const fer0 = mapaFeriados((await db.doc('config/escalas').get()).data() || {}, (await db.doc('eq/config').get()).data() || null);
  const meses0 = [];
  for (const k of SET_KEYS) { const c = await db.doc(`${SETS[k].pre}config/sistema`).get(); meses0.push(((c.exists && c.data().meses) || []).slice().sort().join(',')); }
  const assin = assinaturaFeriados(fer0) + '#' + meses0.join('/');
  if (ant.dia !== hoje || ant.assinatura !== assin) {
    const r = await planejarFeriados(fonteBanco(db));
    relatorio(r).forEach(l => console.log(l));
    let gravadas = 0;
    if (!soTestar && r.total.semanas) gravadas = await gravarFeriados(db, FieldPath, FieldValue, r.planos);
    console.log(`Aplicar feriados: ${r.total.feriado} atividade(s) fora da conta · ${r.total.volta} de volta · ${soTestar ? 'só teste, nada gravado' : `${gravadas} semana(s) gravada(s)`} · ${r.leituras} leituras.`);
    if (!soTestar) await ref.set({ dia: hoje, assinatura: r.assinatura, ultimo: { feriado: r.total.feriado, volta: r.total.volta, semanas: gravadas }, em: FieldValue.serverTimestamp() });
  } else console.log('Aplicar feriados: nada mudou desde a última vez hoje.');
}

const avisos = porId(await db.collection('avisos').get());
const comToken = Object.keys(avisos).filter(uid => (avisos[uid].tokens || []).length);
if (!comToken.length) { await db.doc('avisos_enviados/estado').set({ ultimaExecucao: FieldValue.serverTimestamp(), ultimoResultado: { avisos: 0, entregues: 0, falhas: 0 }, aparelhos: 0, pessoas: 0 }, { merge: true }); console.log('::notice::Ninguém ligou os avisos ainda. Nada a enviar.'); process.exit(0); }

const usuarios = porId(await db.collection('usuarios').get());

// Paradas sem liberação (mês atual e anterior) e ocorrências pendentes
const paradas = [];
for (const m of [addMonth(mes, -1), mes]) (await db.collection('eqpar').where('mes', '==', m).get()).forEach(x => { const p = x.data(); if (!p.fim) paradas.push({ id: x.id, ...p }); });
const ocorr = (await db.collection('gocorr').where('status', '==', 'pendente').get()).docs.map(x => ({ id: x.id, ...x.data() }));

// Atividades (Pátio e Bateria): só o necessário para hoje e amanhã
const sets = {};
for (const k of SET_KEYS) {
  const C = n => SETS[k].pre + n;
  const cfg = await db.doc(`${C('config')}/sistema`).get(); if (!cfg.exists) continue;
  const plano = [], colabs = [], semanas = {}, sit = {}, jus = {}, cob = {};
  (await db.collection(C('plano')).get()).forEach(x => plano.push(...(x.data().itens || [])));
  (await db.collection(C('colaboradores')).get()).forEach(x => colabs.push(...(x.data().itens || [])));
  // segunda-feira: também a semana que passou (resumo semanal)
  const segunda = new Date(hoje + 'T12:00:00').getDay() === 1;
  // aprovação: também a semana anterior (apontamentos esperando aprovação e devolvidos ao líder)
  const aprov = {};
  for (const ini of new Set([weekOf(hoje), weekOf(amanha), add(weekOf(hoje), -7), ...(segunda ? [add(hoje, -7)] : [])])) for (const a of SETS[k].areas) {
    const s = await db.doc(`${C('semanas')}/${a}|${ini}`).get(); if (s.exists) semanas[s.id] = s.data();
    const ap = await db.doc(`${C('aprov')}/${a}|${ini}`).get(); if (ap.exists) aprov[ap.id] = ap.data().v || {};
  }
  for (const m of new Set([mes, amanha.slice(0, 7), ...(segunda ? [add(hoje, -7).slice(0, 7)] : [])])) { const s = await db.doc(`${C('situacao')}/${m}`).get(); if (s.exists) { Object.assign(sit, s.data().v || {}); Object.assign(jus, s.data().jus || {}); Object.assign(cob, s.data().cob || {}); } }
  // Efetivo do dia (efetivoDia/{data}_{área}): mês atual e anterior (envio que falta, devolvido, esperando o RH)
  const ef = {};
  for (const m of [addMonth(mes, -1), mes]) (await db.collection(C('efetivoDia')).where('mes', '==', m).get()).forEach(x => { ef[x.id] = x.data(); });
  // Plano padrão na hora (o mesmo do site): de hoje em diante a semana segue o plano, só na leitura (nada é gravado).
  for (const w of Object.values(semanas)) semanaComPlano(w, plano.filter(p => p.area === w.area), { hoje });
  sets[k] = { plano, colabs, semanas, sit, jus, cob, aprov, ef, rotas: cfg.data().rotas || [] };
}

// A situação do dia é a mesma conta do site (public/contas/situacao.js): lançado, demissão na ficha, férias, folga da escala
// (com os feriados "sem operação" da Operação e a turma pela ficha quando falta a letra).
const cfgEsc = (await db.doc('config/escalas').get()).data() || {};
const eqCfg = (await db.doc('eq/config').get()).data() || {};
const ESC = criarEscala(cfgEsc, eqCfg.turmas, feriadosOperacao(eqCfg));
if (!fichas) fichas = (await db.collection('gcolab').get()).docs.flatMap(x => x.data().itens || []);
const operadores = ((await db.doc('eq/cadastro').get()).data() || {}).operadores || [];
const turmaFicha = criarTurmaFicha(fichas, operadores);
const ferias = indiceFerias(((await db.doc('adm/feriasAtivas').get()).data() || {}).itens || []);
const desligadoEm = indiceDesligados(fichas);
const admitidoEm = indiceAdmissao(fichas); // antes da admissão a pessoa não tem escala nem ponto
// a ficha manda na letra e na escala (escala.js › escalaDaFicha): pela matrícula, senão pelo nome igual
const fichaK = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
// a ficha ativa vale mais; a de quem já saiu continua valendo para os dias antes da demissão (calc/presenca.js › fichaDe)
const fichaM = new Map(), fichaN = new Map();
for (const ativa of [false, true]) for (const f of fichas) { if (!f || !f.nome || ativa === !!(f.dem && f.dem <= hoje)) continue; if (f.mat) fichaM.set(String(f.mat), f); fichaN.set(fichaK(f.nome), f); }
const escalaFicha = (c, dt) => escalaDaFicha((c.mat && fichaM.get(String(c.mat))) || fichaN.get(fichaK(c.nome)) || null, dt, ESC.regimes);
const sitEscala = get => (c, dt) => { const s = situacaoDoDia(c, dt, { lancado: (x, d) => get(x.id + '|' + d), desligadoEm, admitidoEm, ferias, escala: ESC, turmaFicha, escalaFicha, turnoDesde: hoje }); return s.por === 'padrao' ? undefined : s.v; };
for (const k of Object.keys(sets)) { const S = sets[k]; S.sitDe = sitEscala(key => S.sit[key]); S.fator = cs => fatorRota(cs, ESC.regimes); }
// Folha de ponto (contas/ponto.js): as diferenças do ponto do Senior dos últimos dias × Escala do dia que o líder confere
// (pontoLider/{conjunto}, gravado pelo RH na importação) e se já foram respondidas (situacao.pt). Só para os avisos do
// líder (manhã) e do RH (tarde); o aviso leva só números. Dia de área já validada pelo RH fica de fora.
{ const { difsLider } = await import('./lib/ponto.mjs'); const hP = new Date().getHours();
  for (const k of Object.keys(sets)) {
    const S = sets[k]; S.pontoDifs = [];
    if (hP < 11 || hP >= 19) continue; // só nas horas dos avisos (líder 11h, RH 15h), para poupar leituras
    const pl = (await db.doc(`pontoLider/${k}`).get()).data();
    if (!pl || !pl.d || !pl.gerado || pl.gerado < add(hoje, -2)) continue;
    const C = n => SETS[k].pre + n; const sit = { ...S.sit }, pt = {};
    for (const m of new Set(Object.keys(pl.d).map(d => d.slice(0, 7)))) {
      const x = (await db.doc(`${C('situacao')}/${m}`).get()).data() || {};
      Object.assign(sit, x.v || {}); Object.assign(pt, x.pt || {});
    }
    const sitDe = sitEscala(key => sit[key]);
    const pessoas = S.colabs.map(c => (c.mat ? c : { ...c, mat: (fichaN.get(fichaK(c.nome)) || {}).mat || '' }));
    S.pontoDifs = difsLider(pessoas, pl, { sitDe: (c, dt) => ({ v: sitDe(c, dt) || 'P', auto: true }), pode: (c, dt) => !S.ef[`${dt}_${c.area}`] || S.ef[`${dt}_${c.area}`].st !== 'validado', resposta: ch => pt[ch] || null, hoje })
      .map(x => ({ area: x.c.area, dt: x.dt, resp: !!x.resp }));
  } }
// Cota do banco (aviso 16): soma do que os aparelhos já mandaram hoje para leituras/{hoje}. 1 leitura por rodada, e só se
// algum administrador tem aviso ligado neste aparelho.
let cota = null;
if (comToken.some(uid => ehAdminU(usuarios[uid]))) { const l = (await db.doc(`leituras/${hoje}`).get()).data(); if (l && l.c) cota = { total: Object.values(l.c).reduce((n, v) => n + (Number(v) || 0), 0) }; }
const estadoRef = db.doc('avisos_enviados/estado');
const enviados = ((await estadoRef.get()).data() || {}).enviados || {};
// Processos e rotina (Administração): só nas horas dos avisos (7h e 16h), em dia útil, para quem cuida da rotina
// (processos/config.dono) ou, sem dono, para os administradores. Lê os processos e o que foi marcado nos últimos 31 dias.
const painel = {};
{
  const h = new Date().getHours(), dow = new Date().getDay();
  const quem = comToken.filter(uid => ehAdminU(usuarios[uid]) && (!enviados[`pnl-m|${uid}|${hoje}`] || (h >= 16 && !enviados[`pnl-t|${uid}|${hoje}`])));
  if (dow > 0 && dow < 6 && h >= 7 && quem.length) {
    const cfg = (await db.doc('processos/config').get()).data() || null;
    if (cfg && cfg.desde) {
      const docs = {}; (await db.collection('rotina').where('data', '>=', add(hoje, -31)).get()).forEach(x => { docs[x.id] = x.data(); });
      const tasks = tarefasParaAviso(cfg, docs, hoje);
      for (const uid of quem) if (!cfg.dono || cfg.dono === uid) painel[uid] = { tasks };
    }
  }
}
// Segurança: anomalias em aberto (aberta ou em tratamento), para a anomalia nova e os prazos do tratamento.
const segAnom = [];
for (const st of ['aberta', 'tratamento']) (await db.collection('seganom').where('status', '==', st).get()).forEach(x => { const a = x.data(); segAnom.push({ ...a, id: x.id, em: a.em && a.em.toMillis ? a.em.toMillis() : +a.em || 0 }); });
// RH: treinamentos, NRs e ASO (só as datas e o tipo entram na conta; o aviso leva só números).
// O aviso de treinos só sai na segunda, a partir das 7h, uma vez (planejar.mjs, item 10). A coleção tem ~2 mil documentos:
// lida a toda hora, ela sozinha gastava ~30 mil leituras por dia da cota grátis (21/12/2026). Agora só é lida na rodada que
// pode mandar o aviso (segunda, 7h ou depois, e ainda sem aviso de treinos marcado hoje).
const treinos = [];
{
  const ag = new Date();
  const jaFoi = Object.keys(enviados).some(k => k.startsWith('trein|') && k.endsWith(`|${hoje}`));
  if (ag.getDay() === 1 && ag.getHours() >= 7 && !jaFoi) {
    (await db.collection('treinos').get()).forEach(x => { const t = { id: x.id, ...x.data() }; if (!t.apagado) treinos.push(t); });
  }
}
// Administração › Documentos e OMs: só na segunda, das 7h em diante (o aviso leva só números).
// Operação › Solicitações de OM em andamento (aviso de nova, devolvida e liberada).
const oms = []; for (const st of ['solicitada', 'enviada', 'recusada', 'devolvida', 'liberada']) (await db.collection('oms').where('status', '==', st).get()).forEach(x => oms.push({ id: x.id, ...x.data() }));
// Canceladas pelo cliente (só estas: as canceladas pelo Dikma não geram aviso).
(await db.collection('oms').where('status', '==', 'cancelada').where('cancCli', '==', true).get()).forEach(x => oms.push({ id: x.id, ...x.data() }));
// Sexta, das 14h em diante: as OMs com data prevista na próxima semana (aviso da programação da semana).
const omsProx = [];
{ const ag = new Date(); const hj = today();
  if (ag.getDay() === PROG_DIA && ag.getHours() >= PROG_HORA) { const ini = add(weekOf(hj), 7); (await db.collection('oms').where('dPrev', '>=', ini).where('dPrev', '<=', add(ini, 6)).get()).forEach(x => omsProx.push({ id: x.id, ...x.data() })); } }
// Resumo das OMs das 7h (uma vez por dia por pessoa, das 7h às 12h): além das em andamento, as planejadas, as aprovadas
// esperando envio e as finalizadas da última semana (para lembrar o desbloqueio).
const oms7 = [];
{ const ag = new Date(); const hj = today();
  if (ag.getHours() >= 7 && ag.getHours() < 13) {
    oms7.push(...oms);
    for (const st of ['planejada', 'aprovada']) (await db.collection('oms').where('status', '==', st).get()).forEach(x => oms7.push({ id: x.id, ...x.data() }));
    (await db.collection('oms').where('hFim', '>=', add(hj, -7)).get()).forEach(x => { const o = x.data(); if (o.status === 'finalizada') oms7.push({ id: x.id, ...o }); });
  } }
// Gestão › Minha agenda: só de quem tem aparelho com aviso e a preferência ligada. Lê os itens com data de 60 dias atrás
// até amanhã e os que se repetem (o compromisso repetido usa a próxima data). Título e hora vão só para o dono.
const agenda = [];
{ const quem = new Set(comToken.filter(uid => (avisos[uid].prefs || {}).agenda !== false));
  if (quem.size) {
    const vistos = new Set(); const pega = x => { const it = x.data(); if (!vistos.has(x.id) && quem.has(it.uid)) { vistos.add(x.id); agenda.push({ id: x.id, ...it }); } };
    (await db.collection('agenda').where('data', '>=', add(hoje, -60)).where('data', '<=', add(hoje, 1)).get()).forEach(pega);
    (await db.collection('agenda').where('rep', 'in', ['dia', 'util', 'semana', 'mes']).get()).forEach(pega);
  } }
const avisosCfg = (await db.doc('config/avisos').get()).data() || {};
const omsCfg = (await db.doc('config/oms').get()).data() || null;
// Atestados (contas/atestados.js): os dos últimos 75 dias (a conferir, sem foto, recusados e a soma do INSS). Só números nos avisos.
const atestados = []; let atCfg = null;
{ (await db.collection('atestados').where('ini', '>=', add(hoje, -75)).get()).forEach(x => atestados.push({ id: x.id, ...x.data() }));
  atCfg = (await db.doc('config/atestados').get()).data() || null; }
// Gestão › Reconhecimento: destaques indicados das 2 últimas folhas e quais folhas já foram fechadas.
const reconh = { dest: [], fechados: [] };
{ const { competenciaDe, compMais } = await import('./lib/reconhecimento.mjs');
  const c = competenciaDe(hoje); const comps = [compMais(c, -1), c];
  (await db.collection('reconh').where('comp', 'in', comps).get()).forEach(x => reconh.dest.push({ id: x.id, ...x.data() }));
  (await db.collection('reconhf').where('comp', 'in', comps).get()).forEach(x => reconh.fechados.push(x.id)); }
// Medição › Equipamentos: lançamentos do último dia útil (para o aviso das vagas do contrato sem lançamento), de manhã.
let eqOntem = null;
{ const h = new Date().getHours();
  if (h >= 7 && h < 12) {
    let dt = add(hoje, -1); const util = x => { const w = new Date(x + 'T12:00:00').getDay(); return w !== 0 && w !== 6 && !ESC.feriados.has(x); };
    for (let i = 0; i < 7 && !util(dt); i++) dt = add(dt, -1);
    const cfgMed = (await db.doc('config/medicao').get()).data() || {};
    const frota = ((await db.doc('eq/cadastro').get()).data() || {}).frota || [];
    const lanc = (await db.collection('eqlanc').where('data', '==', dt).get()).docs.map(x => x.data()).filter(x => !x.apagado);
    const { STATUS_HE } = await import('./lib/eqcalc.mjs');
    eqOntem = { dt, cfg: cfgMed, frota, lanc, statusHE: STATUS_HE };
  } }
const { msgs, marcar } = planejar({ eqOntem, avisosCfg, usuarios, avisos, paradas, ocorr, sets, enviados, painel, seg: { anom: segAnom }, treinos, oms, omsProx, oms7, omsCfg, agenda, atestados, atCfg, reconh, cota, agora: new Date() });
console.log(`${msgs.length} aviso(s) para enviar · ${marcar.length} marca(s) nova(s).`);
// Repositório público: a página da execução é aberta a todos, então sem nome de pessoa nem texto do aviso.
{ const porTitulo = {}; msgs.forEach(m => { porTitulo[m.titulo] = (porTitulo[m.titulo] || 0) + 1; }); Object.entries(porTitulo).forEach(([t, n]) => console.log(`→ ${n}× ${t}`)); }
if (soTestar) { console.log('::notice::Só teste: nada foi enviado.'); process.exit(0); }

// Envia e limpa aparelhos que não existem mais
const fcm = getMessaging(); let ok = 0, falhas = 0;
for (const m of msgs) {
  const tokens = avisos[m.uid].tokens || [];
  const r = await fcm.sendEachForMulticast({ tokens, data: { titulo: m.titulo, corpo: m.corpo, tag: m.tag, url: m.url }, webpush: { headers: { Urgency: 'high', TTL: '21600' } } });
  const mortos = [];
  r.responses.forEach((x, i) => { if (x.success) ok++; else { falhas++; const c = x.error && x.error.code; if (['messaging/registration-token-not-registered', 'messaging/invalid-registration-token', 'messaging/invalid-argument'].includes(c)) mortos.push(tokens[i]); } });
  if (mortos.length) await db.doc(`avisos/${m.uid}`).update({ tokens: FieldValue.arrayRemove(...mortos) });
}
// Marca o que foi enviado e esquece marcas com mais de 15 dias
const limite = add(hoje, -15); const novo = {};
for (const [k, v] of Object.entries(enviados)) if (typeof v === 'string' && v >= limite) novo[k] = v;
marcar.forEach(k => { novo[k] = hoje; });
await estadoRef.set({ enviados: novo, ultimaExecucao: FieldValue.serverTimestamp(), ultimoResultado: { avisos: msgs.length, entregues: ok, falhas }, aparelhos: comToken.reduce((n, uid) => n + avisos[uid].tokens.length, 0), pessoas: comToken.length });
console.log(`::notice::Avisos entregues: ${ok}${falhas ? ` · falhas: ${falhas}` : ''}.`);
