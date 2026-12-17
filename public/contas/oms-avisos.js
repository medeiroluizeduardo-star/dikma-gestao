// Operação › OMs: alerta na tela (15/12/2026). Quem pede a OM avisa o Técnico de Processo, e o técnico avisa o cliente
// quando envia a OM para ele atribuir, com uma mensagem opcional. O alerta aparece no topo de qualquer tela do sistema
// de quem recebe, até a pessoa tocar em "Ciente" ou abrir a OM. Quem mandou vê na OM se já foi visto, e por quem.
// Banco: omaviso/{id} {conj, omId, titulo, para, msg, de, deNome, em, hEm, vistos{uid: 'Nome|AAAA-MM-DDTHH:MM'}}.
// para = 'tec:<conjunto>' (Técnicos de Processo do conjunto e o administrador) ou o uid do cliente.
// Contas sem tela: usadas pela tela (telas/oms.js, ui/aviso-om.js) e pelos testes (testes/oms-avisos.test.mjs).
import { perfilDe, ehAdminU, escoposDe } from './acessos.js';

export const CONJS_OM = ['patio', 'bateria', 'sinter'];
export const MSG_MAX = 600;
export const DIAS_ALERTA = 7; // alertas mais antigos que isso não aparecem mais no topo
export const paraTec = conj => 'tec:' + conj;

// Quem recebe o alerta "para o técnico" deste conjunto: o Técnico de Processo da Operação no conjunto e o administrador.
export const recebeTecU = (u, conj) => !!u && u.papel !== 'bloqueado' && (ehAdminU(u) || (perfilDe(u, 'operacao') === 'tecnico' && escoposDe(u).includes(conj)));
// As caixas que esta pessoa escuta: a dela (o cliente recebe pelo uid) e a dos técnicos de cada conjunto em que ela é técnica.
export function caixasDe(u) {
  if (!u || !u.uid || u.papel === 'bloqueado') return [];
  return [u.uid, ...CONJS_OM.filter(k => recebeTecU(u, k)).map(paraTec)];
}

const limpa = (s, n) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n);
// O alerta que vai para o banco. alvo = 'tec' ou { uid } do cliente. em e vistos ficam por conta do banco e de quem vê.
export function montarAlerta(om, alvo, msg, quem, hEm) {
  if (!om || !om.id || !CONJS_OM.includes(om.conj)) throw new Error('OM sem conjunto');
  const para = alvo === 'tec' ? paraTec(om.conj) : alvo && alvo.uid ? String(alvo.uid) : '';
  if (!para) throw new Error('Sem destinatário para o alerta');
  return { conj: om.conj, omId: String(om.id), titulo: limpa(om.titulo, 200) || 'OM', para, msg: limpa(msg, MSG_MAX), de: quem.uid, deNome: limpa(quem.nome, 150), hEm: String(hEm || '').slice(0, 16) };
}

// Visto: 'Nome|AAAA-MM-DDTHH:MM'.
export const marcaVisto = (nome, h) => `${limpa(nome, 150)}|${String(h || '').slice(0, 16)}`;
export const vistoPor = (a, uid) => !!(a && a.vistos && a.vistos[uid]);
export function vistos(a) {
  return Object.entries((a && a.vistos) || {}).map(([uid, v]) => { const [nome, h] = String(v || '').split('|'); return { uid, nome: nome || '', h: h || '' }; })
    .sort((x, y) => x.h.localeCompare(y.h));
}
// O que aparece no topo para esta pessoa: alertas dos últimos dias que ela ainda não viu e que não foi ela que mandou,
// mais novos primeiro. agoraMs = Date.now() (o campo em vem do banco como data).
const ms = em => (em && typeof em.toMillis === 'function' ? em.toMillis() : em instanceof Date ? em.getTime() : typeof em === 'number' ? em : 0);
export function pendentesPara(lista, uid, agoraMs = Date.now()) {
  const limite = agoraMs - DIAS_ALERTA * 864e5;
  return (lista || []).filter(a => a && a.de !== uid && !vistoPor(a, uid) && (!a.em || ms(a.em) >= limite))
    .sort((a, b) => String(b.hEm || '').localeCompare(String(a.hEm || '')));
}
// Uma linha para quem mandou: "Visto por Fulano 15/12 10:15" ou "Ainda não visto".
export function situacaoAlerta(a, horaBR = h => h) {
  const v = vistos(a);
  return v.length ? 'Visto por ' + v.map(x => `${x.nome}${x.h ? ' ' + horaBR(x.h) : ''}`).join(', ') : 'Ainda não visto';
}
