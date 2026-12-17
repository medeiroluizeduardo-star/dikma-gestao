// Chamada do turno (Escala do dia do líder): quem o líder já marcou hoje e quem ainda falta marcar.
// Sem tela e sem banco: a tela (telas/chamada.js) passa o que leu da presença do dia.
//   cod     = código lançado à mão no dia ('' quando não há lançamento: vale o automático da escala)
//   ck      = marca "Veio" gravada para a pessoa (sitExtra.ck['PESSOA|DATA'])
//   grupoOk = o turno inteiro foi confirmado ("Os outros vieram", sitExtra.ck['ck|DATA|ÁREA|PERÍODO'])
// Qualquer lançamento à mão conta como marcado (falta, atraso, atestado, hora extra...). Sem lançamento, só a marca
// "Veio" da pessoa ou a confirmação do turno contam.

const TIPO = { P: 'veio', ATR: 'atrasou', FT: 'faltou', AT: 'atestado', HE: 'he' };

export function estadoChamada({ cod = '', ck = '', grupoOk = '' } = {}) {
  if (cod) return { marcado: true, tipo: TIPO[cod] || 'outro', cod };
  if (ck || grupoOk) return { marcado: true, tipo: 'veio', cod: 'P' };
  return { marcado: false, tipo: '', cod: '' };
}

// Quantos foram marcados e quantos faltam numa lista de estados.
export function resumoChamada(estados) {
  const total = estados.length; const marcados = estados.filter(e => e.marcado).length;
  return { total, marcados, faltam: total - marcados };
}

// Só libera o envio ao RH quando todos do dia foram marcados.
export const podeEnviarChamada = r => !!r && r.total > 0 && r.faltam === 0;

// Valor gravado na marca "Veio": quem marcou e a hora (HH:MM).
export const marcaVeio = (uid, hora) => `${String(uid || '')}|${String(hora || '').slice(0, 5)}`;
