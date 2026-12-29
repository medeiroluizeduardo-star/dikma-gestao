// Alerta de faltas em apuração (18/12/2026, pedido do Eduardo): quando o RH importa a folha de ponto do Senior
// (pontoLider/{conjunto}), cada líder vê no topo da tela quantas faltas da equipe o ponto mostrou e a Escala do dia ainda
// não explicou, como o alerta das OMs. As diferenças são as mesmas da Folha de ponto (o antigo quadro "O ponto diz diferente" saiu da Escala do dia em 29/12/2026; difsLider em
// contas/ponto.js, já no escopo de quem vê: as áreas que a pessoa lança e os dias ainda não validados pelo RH).
// O alerta NÃO decide nada: não marca falta, não desconta e não muda a escala; só aponta o que está em apuração.
// Sem tela: usado por ui/aviso-frequencia.js e pelos testes.

// Diferenças que são falta em apuração: o ponto deu falta (ou não tem registro) e a escala diz que a pessoa trabalhou.
export const TIPOS_FALTA = ['faltaPonto', 'semRegistro'];
export const ST_ALERTA = {
  nova: 'Nova', visualizada: 'Visualizada', apuracao: 'Em apuração', pendente: 'Pendente', regularizada: 'Regularizada'
};
export const HORAS_PENDENTE = 24; // depois disso, falta ainda sem resposta vira "Pendente"

// Identificação da folha: o dia e a hora em que o arquivo do Senior foi gerado (muda a cada importação nova).
export const idFolha = doc => (doc && doc.gerado ? `${doc.gerado} ${doc.hora || ''}`.trim() : '');

// difs: [{ c: { nome, area }, dt, dif: { tipo }, resp }] (difsLider, sem as já validadas pelo RH).
// op: { folha: doc pontoLider, visto: id da folha que a pessoa já abriu, agoraMs, dispMs (quando a folha entrou) }.
// Devolve null quando não há falta em apuração (Regularizada) ou
// { id, st, abertas, respondidas, total, ini, fim, areas, pessoas: [{ nome, dt, area }] }.
export function alertaFaltas(difs, op = {}) {
  const faltas = (difs || []).filter(x => x && x.dif && TIPOS_FALTA.includes(x.dif.tipo));
  if (!faltas.length) return null;
  const abertas = faltas.filter(x => !x.resp); const respondidas = faltas.length - abertas.length;
  const id = idFolha(op.folha);
  const horas = op.dispMs && op.agoraMs ? (op.agoraMs - op.dispMs) / 36e5 : 0;
  const st = !abertas.length ? 'apuracao' : op.visto !== id ? 'nova' : horas >= HORAS_PENDENTE ? 'pendente' : 'visualizada';
  const dts = faltas.map(x => x.dt).sort();
  const base = abertas.length ? abertas : faltas;
  return {
    id, st, abertas: abertas.length, respondidas, total: faltas.length, ini: dts[0], fim: dts[dts.length - 1],
    areas: [...new Set(base.map(x => (x.c && x.c.area) || '—'))].sort(),
    pessoas: base.slice().sort((a, b) => (a.dt < b.dt ? -1 : a.dt > b.dt ? 1 : 0)).map(x => ({ nome: (x.c && x.c.nome) || '', dt: x.dt, area: (x.c && x.c.area) || '' }))
  };
}
