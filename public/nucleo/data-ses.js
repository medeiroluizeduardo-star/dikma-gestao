// SESMT e Segurança no banco: registros (sesreg), planos de ação (sesacoes), checklists e responsáveis (config/sesmt) e
// as fotos (segfotos, as mesmas da Segurança). As contas e o formato estão em contas/sesmt.js; data.js reexporta as
// funções públicas daqui (as telas usam DB.sesSalvarReg etc.). startSes/pararSes/novoSes são só para data.js.
// Leitura: quem vê tudo (SESMT e consulta gerencial) usa a leitura incremental (nucleo/incremental.js: a cópia do
// aparelho e só o que mudou no servidor); os demais pedem só o que as regras deixam: os próprios registros, as ações
// em que são responsáveis e, o supervisor, os da área.
import { doc, setDoc, updateDoc, collection, query, where, writeBatch, serverTimestamp } from '../vendor/firebase.js';
import { veTudoU, criaU } from '../contas/sesmt.js';
import { supConjs } from '../contas/segcalc.js';
import { interno as I } from './data.js';

export function novoSes() { return { on: false, loaded: false, cfg: null, cfgLoaded: false, regs: [], acoes: [], erro: '', v: 0 }; }
let subs = []; const res = new Map(); let esperados = [];
const juntar = () => {
  const regs = {}, acoes = {};
  for (const [k, l] of res) { const alvo = k.startsWith('sesacoes') ? acoes : regs; for (const x of l) alvo[x.id] = x; }
  const c = I.cache.ses; c.regs = Object.values(regs).filter(x => !x.apagado); c.acoes = Object.values(acoes).filter(x => !x.apagado);
  c.loaded = esperados.every(k => res.has(k)); c.v++; I.changed();
};
const ms = t => (t && t.toMillis ? t.toMillis() : +t || 0);
const docDe = d => { const x = d.data({ serverTimestamps: 'estimate' }); return { id: d.id, ...x, em: ms(x.em) || Date.now() }; };
const erro = e => { I.cache.ses.erro = e.code || e.message || 'erro'; if (e.code !== 'permission-denied' && I.cb.onError) I.cb.onError(e); };

export function startSes() {
  if (I.cache.ses.on) return;
  I.cache.ses.on = true;
  subs.push(I.onSnapshot(doc(I.db, 'config', 'sesmt'), s => { I.cache.ses.cfg = s.exists() ? s.data() : null; I.cache.ses.cfgLoaded = true; I.cache.ses.v++; I.changed(); }, e => { I.cache.ses.cfgLoaded = true; erro(e); I.changed(); }));
  const me = I.me;
  for (const col of ['sesreg', 'sesacoes']) {
    if (veTudoU(me)) {
      const k = col + '|tudo'; esperados.push(k);
      subs.push(I.ouvirIncremental(col, (l, pronta) => { if (!pronta) return; res.set(k, l.map(x => ({ ...x, em: ms(x.em) || Date.now() }))); juntar(); }, e => { res.set(k, []); juntar(); erro(e); }));
      continue;
    }
    const filtros = [['respUid', me.uid]];
    if (criaU(me)) filtros.push(['por', me.uid]);
    for (const c of supConjs(me)) filtros.push(['conj', c]);
    filtros.forEach(([campo, v], i) => {
      const k = `${col}|${i}`; esperados.push(k);
      subs.push(I.onSnapshot(query(collection(I.db, col), where(campo, '==', v)), qs => { res.set(k, qs.docs.map(docDe)); juntar(); }, e => { res.set(k, []); juntar(); erro(e); }));
    });
  }
}
export function pararSes() { for (const f of subs) { try { f(); } catch (e) { /* já fechado */ } } subs = []; res.clear(); esperados = []; I.cache.ses = novoSes(); }

const quem = () => ({ por: I.me.uid, porNome: I.me.nome || I.me.login || '' });
const marca = () => ({ atualizadoEm: serverTimestamp(), atualizadoPor: I.me.uid });
// Fotos novas no mesmo lote: [{ dados, mini }] → ids em segfotos. tipo 'antes' = do autor do registro; 'depois' = de
// quem acompanha (evidência). autor/resp vêm do registro (as regras conferem).
function fotosNoLote(b, col, reg, alvo, fotos, tipo) {
  return fotos.map((f, i) => {
    const id = doc(collection(I.db, 'segfotos')).id;
    b.set(doc(I.db, 'segfotos', id), { reg: alvo.id, col, tipo, mini: f.mini, dados: f.dados, ordem: i, autor: reg.por || I.me.uid, por: I.me.uid, resp: reg.respUid || '', conj: reg.conj || '', area: reg.area || '', mes: String(reg.data || reg.aberta || '').slice(0, 7), em: serverTimestamp() });
    return id;
  });
}
// Salva um registro: atual = o registro como está (null = novo); dados = os campos que mudam (no novo, todos). Fotos
// novas e, no mesmo lote, as ações geradas por ele (acoesNovas = contas/sesmt.js › acoesAGerar, com a posição i do
// item/desvio): o item guarda o id da ação e a ação, o do registro. Sem sinal, tudo fica na fila do aparelho e sobe
// quando a conexão voltar. Devolve o id.
export function sesSalvarReg(atual, dados, fotos = [], acoesNovas = []) {
  const r = atual ? doc(I.db, 'sesreg', atual.id) : doc(collection(I.db, 'sesreg'));
  const b = writeBatch(I.db); const x = { ...dados };
  if (x.data) x.mes = x.data.slice(0, 7);
  const tipo = x.tipo || (atual && atual.tipo); const lista = tipo === 'cam' ? 'obs' : 'itens';
  if (acoesNovas.length) x[lista] = (x[lista] || (atual && atual[lista]) || []).map(o => ({ ...o }));
  for (const a of acoesNovas) {
    const ar = doc(collection(I.db, 'sesacoes'));
    x[lista][a.i].acao = ar.id;
    b.set(ar, { ...a.dados, origem: { ...a.dados.origem, id: r.id }, ...quem(), em: serverTimestamp(), ...marca() });
  }
  const reg = atual ? { ...atual, ...x } : { ...x, ...quem() };
  const fids = fotosNoLote(b, 'sesreg', reg, r, fotos, atual && atual.por !== I.me.uid ? 'depois' : 'antes');
  if (fids.length) { x.fotos = [...((atual && atual.fotos) || []), ...fids]; x.minis = [...((atual && atual.minis) || []), ...fotos.map(f => f.mini)]; }
  if (atual) b.update(r, { ...x, ...marca() });
  else b.set(r, { fotos: [], minis: [], hist: [], ...x, ...quem(), em: serverTimestamp(), ...marca() });
  I.track(b.commit());
  return r.id;
}
// Várias ocorrências de uma atividade que se repete (Plano de trabalho), num lote só.
export function sesSalvarSerie(lista) {
  const b = writeBatch(I.db); const ids = [];
  for (const dados of lista) { const r = doc(collection(I.db, 'sesreg')); ids.push(r.id); b.set(r, { ...dados, mes: dados.data.slice(0, 7), ...quem(), em: serverTimestamp(), ...marca() }); }
  I.track(b.commit());
  return ids;
}
// Ação: atual = como está (null = nova); dados = os campos que mudam. fotos = evidências novas [{ dados, mini }].
export function sesSalvarAcao(atual, dados, fotos = []) {
  const r = atual ? doc(I.db, 'sesacoes', atual.id) : doc(collection(I.db, 'sesacoes'));
  const b = writeBatch(I.db); const x = { ...dados };
  const reg = atual ? { ...atual, ...x } : { ...x, ...quem() };
  const fids = fotosNoLote(b, 'sesacoes', reg, r, fotos, atual ? 'depois' : 'antes');
  if (fids.length) { x.fotos = [...((atual && atual.fotos) || []), ...fids]; x.minis = [...((atual && atual.minis) || []), ...fotos.map(f => f.mini)]; }
  if (atual) b.update(r, { ...x, ...marca() });
  else b.set(r, { fotos: [], minis: [], hist: [], ...x, ...quem(), em: serverTimestamp(), ...marca() });
  I.track(b.commit());
  return r.id;
}
// Excluir = marcar como apagado (só o administrador; as regras conferem). Os outros aparelhos ficam sabendo pelo
// atualizadoEm; o registro continua no banco e na cópia de segurança.
export const sesApagar = (col, id) => I.track(updateDoc(doc(I.db, col, id), { apagado: true, ...marca() }));
export const sesSalvarCfg = cfg => I.track(setDoc(doc(I.db, 'config', 'sesmt'), { ...cfg, atualizadoEm: serverTimestamp(), atualizadoPor: I.me.uid }, { merge: true }));
