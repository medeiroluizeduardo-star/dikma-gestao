// Dikma Gestão — mudança no Plano padrão vale também na Programação já gerada, de HOJE em diante.
// Sem tela e sem banco: quem chama lê as semanas da área e grava o que estas funções devolvem.
//
// Regras (o passado não muda: o que já aconteceu fica como foi apontado):
//   - dia desmarcado no plano (ou atividade tirada do plano): a célula ainda não apontada ('P') vira '_' (sem programação);
//   - dia marcado no plano: a célula vazia ('_') vira 'P', exceto feriado sem operação, pendência dispensada na Limpeza
//     ou atividade incluída fora da programação (marcas fe, dx, fp) — essas ficam como estão;
//   - células já apontadas (R, N, E) nunca mudam;
//   - atividade nova no plano entra nas semanas já geradas (de hoje em diante) com os dias marcados;
//   - mudança com data "vale a partir de" (item.de, item.antes): até a véspera vale o plano anterior, da data em diante
//     o novo (cal.js › diasEm). Sem data, vale de hoje.
import { add, diasEm } from './cal.js';

const linhaDe = (doc, pid) => (doc.s && doc.s[pid]) || '_______';
const temNaSemana = (doc, pid) => (doc.ids || []).includes(pid) || !!(doc.s && doc.s[pid] != null);

// docs: semanas da área no formato do banco ({ id, area, ini, ids, s, fe, dx, fp }).
// item: atividade do plano ({ id, dias: '1111100', ativo }). opc: { hoje: 'AAAA-MM-DD', fer: Map data → descrição }.
// Devolve uma alteração por semana que muda: { id, area, ini, pid, linha, novo, n } (novo = a atividade ainda não estava na semana).
/** @param {any[]} docs
 * @param {any} item
 * @param {{ hoje?: string, fer?: Map<string, string> }} [opc] */
export function planoNasSemanas(docs, item, { hoje, fer = new Map() } = {}) {
  const out = [];
  for (const doc of docs || []) {
    const tem = temNaSemana(doc, item.id);
    const atual = tem ? linhaDe(doc, item.id) : '_______';
    const nova = [...atual]; let n = 0;
    for (let k = 0; k < 7; k++) {
      const dt = add(doc.ini, k); if (dt < hoje) continue; // o passado fica como está
      const dia = diasEm(item, dt)[k];
      const key = item.id + '|' + k;
      const marca = (doc.fe && doc.fe[key]) || (doc.dx && doc.dx[key]) || (doc.fp && doc.fp[key]);
      if (dia === '0' && atual[k] === 'P' && !(doc.fp && doc.fp[key])) { nova[k] = '_'; n++; }
      else if (dia === '1' && atual[k] === '_' && !marca && !fer.has(dt)) { nova[k] = 'P'; n++; }
    }
    if (n) out.push({ id: doc.id, area: doc.area, ini: doc.ini, pid: item.id, linha: nova.join(''), novo: !tem, n });
  }
  return out;
}

// Texto curto do que mudou, para o aviso na tela.
export function resumoMudanca(muda) {
  const n = muda.reduce((s, x) => s + x.n, 0); const sem = new Set(muda.map(x => x.id)).size;
  return n ? `Semanas ajustadas ao plano: ${n} dia${n === 1 ? '' : 's'} em ${sem} semana${sem === 1 ? '' : 's'}, de hoje em diante` : '';
}

// O plano padrão vale NA HORA (sem esperar ninguém gravar a semana): ao desenhar as telas, cada semana que ainda tem
// dias de hoje em diante passa por aqui e fica igual ao plano nesses dias, com as mesmas regras de cima (o passado,
// o que já foi apontado, feriado, dispensa e "fora da programação" não mudam). Mexe no próprio doc (ids, s e, se
// existir, d) e devolve quantas linhas mudaram. Rodar de novo com o mesmo plano não muda nada.
// itens: atividades do plano da área do doc. Atividade nova no plano entra no fim de ids.
/** @param {any} doc
 * @param {any[]} itens
 * @param {{ hoje?: string, fer?: Map<string, string> }} [opc] */
export function semanaComPlano(doc, itens, { hoje, fer = new Map() } = {}) {
  if (!doc || !doc.ini || !hoje || add(doc.ini, 6) < hoje) return 0;
  let n = 0;
  doc.s = doc.s || {}; doc.ids = doc.ids || [];
  for (const item of itens || []) {
    if (!item || !item.id) continue;
    const [x] = planoNasSemanas([doc], item, { hoje, fer });
    if (x) { doc.s[item.id] = x.linha; n++; }
    // a linha já está em s (gravada por quem apontou) mas a atividade ainda não está em ids: entra para aparecer
    if (!doc.ids.includes(item.id) && doc.s[item.id] && doc.s[item.id] !== '_______') { doc.ids = [...doc.ids, item.id]; n++; }
  }
  if (n && Array.isArray(doc.d)) doc.d = doc.ids.map(p => doc.s[p] || '_______');
  return n;
}

// Mudança no plano com data "vale a partir de" (Plano padrão › Mudanças valem a partir de). antigo: a atividade como
// estava (null se é nova); novo: como fica. Data vazia ou até hoje: vale na hora e some a data antiga. Data futura:
// guarda a data e os dias que valem hoje (antes), que seguem até a véspera. Uma mudança agendada por atividade: outra
// mudança troca a data, e o "antes" continua sendo o que vale hoje. Sem campos undefined (o banco não aceita).
/** @param {any} antigo @param {any} novo @param {string} [de] @param {string} [hoje] */
export function comData(antigo, novo, de, hoje) {
  const { de: _d, antes: _a, ...r } = novo;
  if (!de || !hoje || de <= hoje) return r;
  return { ...r, de, antes: antigo ? diasEm(antigo, hoje) : '0000000' };
}
// Mudança agendada (data no futuro)?
export const agendada = (item, hoje) => !!(item && item.de && item.de > hoje);
// Cancelar a mudança agendada: a atividade volta a ser como é hoje (nova que ainda não começou sai do plano).
/** @param {any} item */
export function cancelarAgendada(item) {
  const { de: _d, antes, ...r } = item;
  const d = String(antes || '0000000');
  if (r.guardado && r.guardado === d) delete r.guardado; // era uma limpeza agendada: volta como estava, sem nada guardado
  return d.includes('1') ? { ...r, dias: d, ativo: true } : { ...r, ativo: false };
}

// Limpar e restaurar a programação (Plano padrão, 07/12): Limpar tira todos os dias das atividades da área (ou só da
// rota escolhida); elas ficam no plano, sem dias, e guardam os dias de antes em `guardado`. Restaurar devolve esses dias.
// As duas usam a data "vale a partir de" (comData). Atividade excluída (ativo: false) não entra.
const naRota = (p, rota) => p.ativo !== false && (!rota || p.rota === rota);
/** @param {any[]} itens @param {{ rota?: string, de?: string, hoje?: string }} opc */
export function limparPlano(itens, { rota = '', de, hoje } = {}) {
  let n = 0;
  const out = (itens || []).map(p => {
    if (!naRota(p, rota) || !String(p.dias || '').includes('1')) return p;
    n++; return comData(p, { ...p, dias: '0000000', guardado: p.guardado || p.dias }, de, hoje);
  });
  return { itens: out, n };
}
/** @param {any[]} itens @param {{ rota?: string, de?: string, hoje?: string }} opc */
export function restaurarPlano(itens, { rota = '', de, hoje } = {}) {
  let n = 0;
  const out = (itens || []).map(p => {
    if (!naRota(p, rota) || !p.guardado) return p;
    const { guardado, ...r } = p; n++;
    return comData(p, { ...r, dias: guardado }, de, hoje);
  });
  return { itens: out, n };
}
