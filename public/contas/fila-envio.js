// Fila de envios (toque no selo "Sincronizado / Sem sinal" do topo): o que foi salvo no aparelho e ainda não chegou ao
// servidor, e as últimas gravações que o servidor recusou. Contas sem tela (usadas pelo site e pelos testes).
// Item da fila: { t: quando salvou (ms), aba: id da aba onde salvou, antigo: true se ficou de uma abertura anterior }.

export const MAX_FALHAS = 10;

// Agrupa a fila por aba: [{ aba, n, desde, antigo }], da mais antiga para a mais nova.
export function resumoFila(itens) {
  const g = new Map();
  for (const x of itens || []) {
    const k = x.aba || '';
    const a = g.get(k) || { aba: k, n: 0, desde: Infinity, antigo: false };
    a.n++; a.desde = Math.min(a.desde, +x.t || 0); a.antigo = a.antigo || !!x.antigo;
    g.set(k, a);
  }
  return [...g.values()].sort((a, b) => a.desde - b.desde);
}

// Guarda a falha no começo da lista (no máximo MAX_FALHAS). Não muda a lista recebida.
export const juntarFalha = (lista, f) => [f, ...(lista || [])].slice(0, MAX_FALHAS);

// Texto simples para o motivo da recusa do servidor.
export function motivoFalha(err) {
  const c = String((err && err.code) || '').replace(/^firestore\//, '');
  if (c === 'permission-denied') return 'Sem permissão para essa alteração';
  if (c === 'resource-exhausted') return 'Limite diário do banco atingido; tente amanhã';
  if (c === 'aborted' || c === 'failed-precondition') return 'Outra pessoa mudou o mesmo dado ao mesmo tempo; tente de novo';
  if (c === 'unauthenticated') return 'A sessão terminou; entre de novo';
  if (c === 'not-found') return 'O registro não existe mais';
  return 'Erro ao gravar' + (err && err.message ? ': ' + String(err.message).slice(0, 120) : '');
}

// "agora", "há 5 min", "há 2 h", "há 3 dias".
export function haQuanto(t, agora = Date.now()) {
  const m = Math.floor(Math.max(0, agora - t) / 60000);
  if (m < 1) return 'agora';
  if (m < 60) return `há ${m} min`;
  const h = Math.floor(m / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.floor(h / 24);
  return `há ${d} ${d === 1 ? 'dia' : 'dias'}`;
}

// Lê a fila guardada no aparelho (texto JSON) com segurança: só itens válidos, no máximo 500.
export function lerGuardada(txt) {
  let l; try { l = JSON.parse(txt || '[]'); } catch (e) { return []; }
  return Array.isArray(l) ? l.filter(x => x && Number.isFinite(+x.t)).slice(0, 500).map(x => ({ t: +x.t, aba: String(x.aba || '').slice(0, 20) })) : [];
}
