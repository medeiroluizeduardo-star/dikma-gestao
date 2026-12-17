// Pausa da noite (config/pausa, 14/12/2026): num horário escolhido pelo administrador (padrão 22h às 5h) o sistema para
// em todos os aparelhos, menos um liberado, para não gastar a cota grátis de leituras do banco. Contas sem tela.
// cfg: { on, ini: 'HH:MM', fim: 'HH:MM', aparelho: id do aparelho liberado, aparelhoNome }
export const PAUSA_PADRAO = { ini: '22:00', fim: '05:00' };
const HORA = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;
export const horaValida = h => HORA.test(String(h || ''));
const min = h => +h.slice(0, 2) * 60 + +h.slice(3, 5);
// agora: 'HH:MM'. Faixa que passa da meia-noite (22:00 a 05:00) vale das 22h até as 5h do dia seguinte.
export function dentroDaPausa(cfg, agora) {
  if (!cfg || !cfg.on || !horaValida(cfg.ini) || !horaValida(cfg.fim) || !horaValida(agora) || cfg.ini === cfg.fim) return false;
  const a = min(agora), i = min(cfg.ini), f = min(cfg.fim);
  return i < f ? a >= i && a < f : a >= i || a < f;
}
// Este aparelho para? Não para o aparelho liberado.
export const aparelhoParado = (cfg, agora, idAparelho) => dentroDaPausa(cfg, agora) && !(cfg.aparelho && cfg.aparelho === idAparelho);
export const textoPausa = cfg => `das ${(cfg && cfg.ini) || PAUSA_PADRAO.ini} às ${(cfg && cfg.fim) || PAUSA_PADRAO.fim}`;
