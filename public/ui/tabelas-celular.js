// Tabelas viram cartões no celular (31/12/2026, item 5 do pedido de layout). Depois de cada desenho (ui/shell.js ›
// afterRender), a tabela da tela que NÃO cabe na largura do celular passa a mostrar cada linha como um cartão: o
// principal (a primeira coluna como título e as duas seguintes) fica à vista e o resto abre ao tocar ("Ver mais").
// Grade muito larga (dias do mês, mais de MAX_COLUNAS colunas) continua rolando de lado, com a primeira coluna fixa.
// Nada muda no computador nem nas tabelas que já cabem. Uma tela pode recusar com a classe "nocard" na tabela.
// O estilo está em ui/oc.css (#view table.tcart).
import { UI } from '../nucleo/estado.js';

const MAX_COLUNAS = 10, A_VISTA = 3;
const celular = () => matchMedia('(max-width:640px)').matches;
const ABERTAS = new Set(); // linhas abertas (por tela, tabela e linha): continuam abertas quando a tela redesenha
const INTERATIVO = 'a,button,input,select,textarea,label,summary,[data-act],[data-go],[contenteditable]';

// Rótulo de cada coluna, contando as colunas que ocupam mais de uma casa.
function rotulos(t) {
  const hr = t.tHead && t.tHead.rows.length === 1 ? t.tHead.rows[0] : null; if (!hr) return null;
  const l = [];
  for (const c of hr.cells) { if (c.colSpan > 1) return null; l.push((c.textContent || '').replace(/\s+/g, ' ').trim()); }
  return l;
}
function linha(tr, rot, chave) {
  const cs = [...tr.cells];
  // Linha de grupo (uma casa só atravessando a tabela): vira um título entre os cartões.
  if (cs.length === 1 && cs[0].colSpan >= rot.length - 1) { tr.classList.add('tc-grupo'); return; }
  let col = 0;
  cs.forEach((c, i) => {
    c.setAttribute('data-rot', rot[col] || '');
    if (i === 0) c.classList.add('tc-t');
    col += c.colSpan || 1;
  });
  // Linha que já abre alguma coisa ao tocar fica inteira à vista (o toque continua sendo dela).
  if (cs.length <= A_VISTA + 1 || tr.matches('[data-act],[data-go]')) return;
  cs.slice(A_VISTA).forEach(c => c.classList.add('tc-x'));
  tr.classList.add('tc-mais'); tr.dataset.tc = chave;
  if (ABERTAS.has(chave)) tr.classList.add('aberto');
  tr.setAttribute('aria-expanded', ABERTAS.has(chave) ? 'true' : 'false');
}
// Uma tabela: cabe → nada; muito larga → primeira coluna fixa; senão → cartões.
function ajustar(t, n) {
  if (t.dataset.tcOk || t.closest('.nocard,.paper,#layer') || t.classList.contains('nocard')) return;
  const pai = t.parentElement; if (!pai || !t.offsetWidth) return; // escondida (dentro de algo fechado): vê ao abrir
  if (t.offsetWidth <= pai.clientWidth + 2) return;
  t.dataset.tcOk = '1';
  const rot = rotulos(t);
  if (!rot || rot.length > MAX_COLUNAS || t.querySelector('tbody input:not([type=checkbox]),tbody select,tbody textarea')) { t.classList.add('tc-fixa'); return; }
  t.classList.add('tcart');
  let i = 0;
  for (const sec of [...t.tBodies, ...(t.tFoot ? [t.tFoot] : [])]) for (const tr of sec.rows) linha(tr, rot, `${UI.view}|${n}|${i++}`);
}
export function cartoesNaTela(raiz = document.getElementById('view')) {
  if (!raiz || !celular()) return;
  raiz.querySelectorAll('table').forEach((t, n) => ajustar(t, n));
}

// Toque no cartão: abre ou fecha o resto (menos quando o toque é num botão, campo ou link dentro dele).
document.addEventListener('click', e => {
  const tr = e.target.closest && e.target.closest('#view table.tcart tr.tc-mais'); if (!tr) return;
  const alvo = e.target.closest(INTERATIVO); if (alvo && tr.contains(alvo)) return;
  const k = tr.dataset.tc; const abre = !tr.classList.contains('aberto');
  tr.classList.toggle('aberto', abre); tr.setAttribute('aria-expanded', abre ? 'true' : 'false');
  if (abre) ABERTAS.add(k); else ABERTAS.delete(k);
});
// Parte recolhida que abre (detalhes): as tabelas dela só agora têm largura.
document.addEventListener('toggle', e => { if (e.target.open && e.target.closest && e.target.closest('#view')) cartoesNaTela(); }, true);
