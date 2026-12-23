// Jornada do ADM por período. Cada mudança vale a partir da data dela; os dias anteriores ficam com a conta antiga
// (meses já medidos não mudam). Antes da primeira mudança valem os horários da configuração (Administração › Escalas
// e turnos › Horários do turno) e, na Medição, 9 h por equipamento no dia útil.
// 16/12/2026 (fim da escala 6x1, Eduardo): seg a qui 07h às 16h30, sexta 07h às 16h, almoço de 1 h, só o ADM (turno
// não muda). A Arcelor passa a pagar o equipamento pela jornada: 8,5 h de seg a qui e 8 h na sexta.
export const HORAS_EQ_ANTES = 9;
export const JORNADAS_ADM = [
  { desde: '2026-12-16', fim: '16:30', fimSex: '16:00', hEq: 8.5, hEqSex: 8 }
];
const sexta = dt => { const [y, m, d] = dt.split('-').map(Number); return new Date(y, m - 1, d).getDay() === 5; };
// Jornada do ADM que vale no dia (null = antes da primeira mudança: vale a configuração).
export function jornadaAdm(dt, lista = JORNADAS_ADM) {
  let j = null; for (const x of lista) if (dt && x.desde <= dt && (!j || x.desde >= j.desde)) j = x;
  return j;
}
// Fim do dia do ADM pela jornada (null = usar a configuração).
export const fimAdm = (dt, lista = JORNADAS_ADM) => { const j = jornadaAdm(dt, lista); return j ? (sexta(dt) ? j.fimSex : j.fim) : null; };
// Horas de um equipamento do contrato no dia útil (Medição).
export const horasEqDia = (dt, lista = JORNADAS_ADM) => { const j = jornadaAdm(dt, lista); return j ? (sexta(dt) ? j.hEqSex : j.hEq) : HORAS_EQ_ANTES; };
// Texto curto para as telas: "9 h por dia útil até 15/12/2026; desde 16/12/2026, 8,5 h de seg a qui e 8 h na sexta".
const br = s => `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}`;
const nh = h => String(h).replace('.', ',') + ' h';
const ontem = s => { const [y, m, d] = s.split('-').map(Number); const x = new Date(y, m - 1, d - 1); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
export function textoHorasEq(lista = JORNADAS_ADM) {
  const ord = [...lista].sort((a, b) => a.desde.localeCompare(b.desde));
  if (!ord.length) return `${nh(HORAS_EQ_ANTES)} por dia útil`;
  return [`${nh(HORAS_EQ_ANTES)} por dia útil até ${br(ontem(ord[0].desde))}`, ...ord.map(j => `desde ${br(j.desde)}, ${nh(j.hEq)} de seg a qui e ${nh(j.hEqSex)} na sexta`)].join('; ');
}
export function textoJornada(lista = JORNADAS_ADM) {
  return [...lista].sort((a, b) => a.desde.localeCompare(b.desde)).map(j => `Desde ${br(j.desde)}: ADM até ${j.fim} de seg a qui e até ${j.fimSex} na sexta`).join('; ');
}
