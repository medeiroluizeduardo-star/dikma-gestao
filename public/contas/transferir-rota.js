// Dikma Gestão — transferir uma rota inteira para outra área do mesmo conjunto (Administração › Plano padrão).
// Sem tela e sem banco: devolve as listas novas para gravar. Decisão do Eduardo (01/12/2026): vai a rota inteira, ou seja,
// a rota em config/sistema.rotas, as atividades do plano padrão (plano/{área}) e as pessoas da rota (colaboradores/{área}).
// A Programação de hoje em diante passa para a nova área (telas/plano-prog.js); o passado fica na área antiga, como foi
// apontado. Os códigos das atividades (ex.: REC-001) e das pessoas (C012) não mudam, para não perder o histórico.

/**
 * @param {{ rotas: any[], planoDe: any[], planoPara: any[], colabsDe: any[], colabsPara: any[], rota: string, de: string, para: string }} x
 */
export function transferirRota({ rotas = [], planoDe = [], planoPara = [], colabsDe = [], colabsPara = [], rota, de, para }) {
  const erro = e => ({ erro: e });
  if (!rota || !de || !para) return erro('Escolha a rota e a área de destino.');
  if (de === para) return erro('A rota já está nesta área.');
  if (rota === 'GESTÃO') return erro('A rota GESTÃO é de cada área e não muda de área.');
  const r = rotas.find(x => x.area === de && x.rota === rota);
  if (!r) return erro('Rota não encontrada nesta área.');
  if (rotas.some(x => x.area === para && x.rota === rota)) return erro(`A área de destino já tem uma rota ${rota}. Mude o nome de uma delas em Rotas e configurações antes de transferir.`);
  const ids = new Set(planoPara.map(p => p.id));
  const itens = planoDe.filter(p => p.rota === rota).map(p => ({ ...p, area: para }));
  const repetido = itens.find(p => ids.has(p.id));
  if (repetido) return erro(`A atividade ${repetido.id} já existe na área de destino.`);
  const pessoas = colabsDe.filter(c => c.rota === rota).map(c => ({ ...c, area: para }));
  // A rota sai da posição antiga e entra depois da última rota da área de destino (ou no fim).
  const semRota = rotas.filter(x => x !== r);
  let pos = -1; semRota.forEach((x, i) => { if (x.area === para) pos = i; });
  const novas = [...semRota]; novas.splice(pos >= 0 ? pos + 1 : novas.length, 0, { ...r, area: para });
  return {
    erro: '', rotas: novas, itens, pessoas,
    planoDe: planoDe.filter(p => p.rota !== rota), planoPara: [...planoPara, ...itens],
    colabsDe: colabsDe.filter(c => c.rota !== rota), colabsPara: [...colabsPara, ...pessoas]
  };
}
