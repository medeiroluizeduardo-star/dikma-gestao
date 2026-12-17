// Seções que abrem e fecham (<details class="card dobra" data-dobra="chave"${abre('chave')}><summary><h2>…</h2><p>…</p></summary>…</details>).
// No celular começam fechadas (tela mais curta); no computador, abertas. O que a pessoa abriu ou fechou fica guardado
// enquanto a página está aberta, para a seção não mudar sozinha quando a tela redesenha.
const ESTADO = {};
const celular = () => matchMedia('(max-width:860px)').matches;
export const abre = (chave, noCelular = false) => ((ESTADO[chave] ?? (celular() ? noCelular : true)) ? ' open' : '');
document.addEventListener('toggle', e => { const d = e.target; if (d && d.dataset && d.dataset.dobra) ESTADO[d.dataset.dobra] = d.open; }, true);
// Filtros recolhidos no celular: um botão "Filtros (n)" que abre os campos; no computador, os campos ficam à vista.
// n = quantos filtros estão em uso (abre sozinho quando há algum, para a pessoa ver o que está filtrando).
export const filtrosRecolhidos = (chave, html, n = 0) => !celular() ? html
  : `<details class="legdet p-filtros" data-dobra="f:${chave}"${abre('f:' + chave, n > 0)}><summary>Filtros${n ? ` (${n})` : ''}</summary><div class="filters">${html}</div></details>`;
