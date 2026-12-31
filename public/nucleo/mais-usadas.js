// Mais usadas (31/12/2026, item 6 do pedido de layout): cada aparelho conta as abas que a pessoa abre em cada módulo.
// Com isso o menu mostra no topo as telas que ela mais usa e guarda as outras em "Mais telas", e a barra de baixo do
// celular traz as 4 mais usadas. Fica só neste aparelho (nada vai ao banco, nenhuma leitura a mais).
// Para o menu não ficar mudando de lugar a cada toque, a lista das mais usadas é refeita uma vez por dia.
const CHAVE = 'dikma-mais-usadas';
const hojeISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const mesDe = dia => dia.slice(0, 7);
// Quantas aberturas no módulo bastam para valer o jeito da pessoa (antes disso fica a ordem padrão).
export const MINIMO = 12;

function ler() {
  let s = null; try { s = JSON.parse(localStorage.getItem(CHAVE) || 'null'); } catch (e) { s = null; }
  return s && typeof s === 'object' && s.c ? s : { mes: mesDe(hojeISO()), c: {}, dia: '', snap: {} };
}
const guardar = s => { try { localStorage.setItem(CHAVE, JSON.stringify(s)); } catch (e) { /* sem espaço ou modo privado: só não guarda */ } };

// Conta pura (testes/mais-usadas.test.mjs): soma 1 na aba; virou o mês, o que veio antes passa a valer a metade
// (o costume recente pesa mais que o antigo) e some o que ficou abaixo de 1.
export function somar(s, mod, id, dia) {
  const mes = mesDe(dia);
  const c = {};
  for (const [m, abas] of Object.entries(s.c || {})) {
    c[m] = {};
    for (const [a, n] of Object.entries(abas || {})) { const v = s.mes === mes ? n : Math.floor(n / 2); if (v >= 1) c[m][a] = v; }
  }
  (c[mod] || (c[mod] = {}))[id] = ((c[mod] || {})[id] || 0) + 1;
  return { ...s, mes, c };
}
// Ordem das abas de um módulo pelo uso (mais aberta primeiro); vazio se ainda não há aberturas que bastem.
export function ordem(contas = {}, minimo = MINIMO) {
  const l = Object.entries(contas).filter(([, n]) => n > 0);
  if (l.reduce((t, [, n]) => t + n, 0) < minimo) return [];
  return l.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([id]) => id);
}

export function contarUso(mod, id) {
  if (!mod || !id) return;
  guardar(somar(ler(), mod, id, hojeISO()));
}
// Mais usadas do módulo, na foto do dia (refeita na primeira consulta de cada dia).
export function maisUsadas(mod) {
  const s = ler(); const dia = hojeISO();
  if (s.dia !== dia) { s.dia = dia; s.snap = Object.fromEntries(Object.entries(s.c || {}).map(([m, abas]) => [m, ordem(abas)])); guardar(s); }
  return (s.snap || {})[mod] || [];
}
// Escolhe as principais: as mais usadas que estão na lista; sem costume ainda, as da ordem padrão.
// Devolve os ids na ordem da lista (o menu e a barra não trocam as abas de lugar entre si).
export function principais(lista = [], usadas = [], padrao = [], n = 6) {
  const tem = new Set(lista);
  const esc = (usadas.length ? usadas : padrao).filter(id => tem.has(id));
  for (const id of padrao) if (esc.length < n && tem.has(id) && !esc.includes(id)) esc.push(id);
  const ok = new Set(esc.slice(0, n));
  return lista.filter(id => ok.has(id));
}
