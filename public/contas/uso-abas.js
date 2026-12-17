// Uso das abas (Administração › Visão geral › Uso das abas): quantas vezes cada aba foi aberta no mês e por quantas pessoas.
// Sem nome de ninguém: o banco guarda só números por aba (uso/{AAAA-MM}: { a: { aba: aberturas }, p: { aba: pessoas } }).
// "Pessoas" conta a primeira abertura da aba no mês em cada aparelho de cada usuário (a mesma pessoa em dois aparelhos conta 2).
// Contas sem tela (usadas pelo site e pelos testes).

export const ID_ABA = /^[a-z][a-z0-9]{1,19}$/;
export const ID_MES = /^20\d{2}-(0[1-9]|1[0-2])$/;

// Fila do aparelho: { mes, a: { aba: n }, p: { aba: 1 } }. vistas: Set de 'uid|mes|aba' já contadas como pessoa neste aparelho.
// Devolve a fila nova (não muda a recebida). Aba de id estranho é ignorada.
export function contarAbertura(fila, { aba, uid, mes, vistas }) {
  if (!ID_ABA.test(String(aba || '')) || !ID_MES.test(String(mes || '')) || !uid) return fila;
  const f = fila && fila.mes === mes ? { mes, a: { ...fila.a }, p: { ...fila.p } } : { mes, a: {}, p: {} };
  f.a[aba] = (f.a[aba] || 0) + 1;
  const k = `${uid}|${mes}|${aba}`;
  if (vistas && !vistas.has(k)) { vistas.add(k); f.p[aba] = (f.p[aba] || 0) + 1; }
  return f;
}
export const filaVazia = f => !f || !Object.keys(f.a || {}).length;

// Linhas do relatório: todas as abas do menu (as que nunca abriram também), com o mês atual e o anterior.
// abas: [{ id, nome, mod }]; atual/anterior: documentos uso/{mes} (ou null).
export function linhasUso(abas, atual, anterior) {
  const n = (d, c, id) => Math.max(0, Math.round(Number(((d || {})[c] || {})[id]) || 0));
  return abas.map(v => ({ id: v.id, nome: v.nome, mod: v.mod, aberturas: n(atual, 'a', v.id), pessoas: n(atual, 'p', v.id), antes: n(anterior, 'a', v.id), pessoasAntes: n(anterior, 'p', v.id) }))
    .map(l => ({ ...l, semUso: !l.aberturas && !l.antes }))
    .sort((x, y) => (y.aberturas + y.antes) - (x.aberturas + x.antes) || x.nome.localeCompare(y.nome, 'pt-BR'));
}

// Usuários ativos sem entrar há mais de `dias` (ultimoAcesso: Timestamp, Date ou texto). Sem registro conta como "nunca".
export function semAcesso(usuarios, agora = Date.now(), dias = 30) {
  const ms = x => (x && typeof x.toMillis === 'function' ? x.toMillis() : x instanceof Date ? x.getTime() : x ? Date.parse(x) || 0 : 0);
  return (usuarios || []).filter(u => u && u.papel !== 'bloqueado')
    .map(u => ({ uid: u.uid, nome: u.nome || u.login || '—', ult: ms(u.ultimoAcesso) }))
    .filter(u => !u.ult || agora - u.ult > dias * 864e5)
    .sort((a, b) => a.ult - b.ult || a.nome.localeCompare(b.nome, 'pt-BR'));
}
