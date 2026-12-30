// Período das telas de conferência do RH (30/12/2026, pedido do Eduardo): competência (16 a 15, o fechamento da folha)
// ou mês (1º ao último dia). A chave é 'AAAA-MM' nos dois casos: na competência é o mês em que ela termina
// (competência de dezembro = 16/11 a 15/12), no mês é o próprio mês. A folha de lançar da Frequência fica só na competência.
import { diasDaCompetencia } from './planilhas-adm.js';
import { monthLabel } from './cal.js';

const pad = n => String(n).padStart(2, '0');
const mais1 = d => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + 1); return `${x.getUTCFullYear()}-${pad(x.getUTCMonth() + 1)}-${pad(x.getUTCDate())}`; };
export const diasDoMes = ym => { const out = []; for (let d = ym + '-01'; d.slice(0, 7) === ym; d = mais1(d)) out.push(d); return out; };
// vis: 'comp' = competência; qualquer outro valor = mês
export const diasDoPeriodo = (ym, vis) => (vis === 'comp' ? diasDaCompetencia(ym) : diasDoMes(ym));
const ddmm = d => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
export const textoPeriodo = (ym, vis) => { if (vis !== 'comp') return monthLabel(ym); const ds = diasDaCompetencia(ym); return `competência ${ddmm(ds[0])} a ${ddmm(ds[ds.length - 1])}/${ym.slice(0, 4)}`; };
// Meses (AAAA-MM) que os dias do período tocam: a competência pega dois.
export const mesesDoPeriodo = (ym, vis) => [...new Set(diasDoPeriodo(ym, vis).map(d => d.slice(0, 7)))];
// Chave dos botões: data-act="<acao>" data-v="comp" | "mes"
export const chavePeriodo = (acao, vis, rotulo = 'Período') => `<div class="seg pt-vis" role="tablist" aria-label="${rotulo}"><button type="button" role="tab" data-act="${acao}" data-v="mes" aria-selected="${vis !== 'comp'}">Mês (1 a 31)</button><button type="button" role="tab" data-act="${acao}" data-v="comp" aria-selected="${vis === 'comp'}">Competência (16 a 15)</button></div>`;
