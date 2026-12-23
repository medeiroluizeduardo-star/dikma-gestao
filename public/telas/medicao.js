// Medição: o que é comum às abas do módulo (mês, conjunto, quem edita) e a aba Grade do contrato (gmed). As outras
// abas (Painel e fechamento, Conferência) ficam em telas/medicao-modulo.js; a grade em telas/medicao-contrato.js.
import { CONJ_NOME } from '../contas/medicao.js';
import { mesMais } from '../contas/contrato.js';
import { MESES_L, today } from '../contas/cal.js';
import { vazio } from '../ui/padrao.js';
import { DB, esc } from '../nucleo/base.js';
import { ME, UI, isAdmin, podeItem, setsDe, temEquipEm, perfil } from '../nucleo/estado.js';
import { temMedU } from '../contas/acessos.js';
import { acoes } from '../nucleo/acoes.js';
import { render } from '../ui/shell.js';
import { criarMedContrato } from './medicao-contrato.js';
import * as MM from './medicao-modulo.js';

const TODAY = today();
const MES_HOJE = TODAY.slice(0, 7);
const U = () => (UI.md ||= { mes: MES_HOJE, vista: 'coq' });
const nomeMes = ym => `${MESES_L[+ym.slice(5, 7) - 1]}/${ym.slice(0, 4)}`;

export const veMedicao = () => isAdmin() || !!perfil('medicao');
export const editaMedicao = () => isAdmin() || (['gestor', 'confere'].includes(perfil('medicao')) && podeItem('i_medicao', 'medicao'));
// Pátio e Bateria que a pessoa lê (pela Operação ou pela Gestão) e Equipamentos de qualquer um dos dois.
export const conjs = () => setsDe(ME).filter(k => k === 'patio' || k === 'bateria');
// Equipamentos na Medição: quem tem a Medição lê as horas e as paradas (as regras liberam), mesmo sem o escopo Equipamentos.
export const temEq = () => temEquipEm(ME, 'gestao') || temEquipEm(ME, 'operacao') || temMedU(ME);
function vista() {
  const cs = conjs(); const u = U();
  if (cs.length < 2) u.vista = cs[0] || 'coq';
  else if (u.vista !== 'coq' && !cs.includes(u.vista)) u.vista = 'coq';
  return u.vista;
}
const conjsDaVista = v => (v === 'coq' ? conjs() : [v]);

/* ---------- dados do mês ---------- */
// Ajustes do mês (gordura e descontos) em medicao/{AAAA-MM}.
function docMes(ym) { if (DB.medWatch) DB.medWatch(ym); return (DB.cache.med || {})[ym] || null; }

// A grade do contrato (era "Grade do contrato" ao lado de "Faltas e horas extras" e "Registros do mês"; as duas
// listas antigas saíram em 15/12/2026: a Conferência e a grade fazem o mesmo trabalho).
function vMedicao() {
  if (!conjs().length) return vazio('Sem conjunto no seu acesso', 'A Medição usa a Frequência e a Escala do dia de Pátio e Bateria. Peça ao administrador para incluir o conjunto no seu acesso.');
  return MC().render();
}

/* ---------- ações ---------- */
const marca = () => ({ por: ME.uid, nome: ME.nome || ME.login || '', em: new Date().toISOString().slice(0, 16) });
let mc = null;
export const MC = () => (mc ||= criarMedContrato({ U, conjs, vista, docMes, editaMedicao, nomeMes, marca, temEq, fech: () => MM.fechDoMes(U().mes), extras: x => MM.extrasGrade(x) }));
acoes.mdVista = (t, d) => { U().vista = d.v; render(); };
document.addEventListener('change', e => { if (e.target && e.target.id === 'mdMes') { U().mes = e.target.value; render(); } });

/* ---------- topo ---------- */
export function topo() {
  const u = U(); const cs = conjs(); const v = vista();
  const ops = []; for (let i = 0; i < 13; i++) ops.push(mesMais(MES_HOJE, -i));
  const sw = cs.length > 1 ? `<div class="seg setsw ic-sw" role="tablist" aria-label="Conjunto">${[['coq', 'Coqueria'], ...cs.map(k => [k, CONJ_NOME[k]])].map(([k, t]) => `<button type="button" role="tab" data-act="mdVista" data-v="${k}" aria-selected="${v === k}">${esc(t)}</button>`).join('')}</div>` : '';
  const mes = `<label class="sel"><span>Mês</span><select class="in" id="mdMes">${ops.map(m => `<option value="${m}" ${m === u.mes ? 'selected' : ''}>${esc(nomeMes(m))}</option>`).join('')}</select></label>`;
  return sw + mes;
}
// Subtítulo de cada aba do módulo Medição (ui/shell.js).
export const SUB_MED = {
  mpainel: 'Como está o mês, o que falta e o fechamento: conferir, fechar e guardar os números',
  mconf: 'Escala de um lado, ponto do outro: escolha o dia e decida o que vale',
  gmed: 'O mês no modelo do cliente: pessoas por função, efetivo real, equipamentos e horas extras',
};
export const renderView = v => (v === 'gmed' || !MM.TELAS[v] ? vMedicao() : MM.TELAS[v]());
export { U, vista, conjsDaVista, docMes, nomeMes, marca, MES_HOJE };
