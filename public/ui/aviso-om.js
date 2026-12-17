// Alerta das OMs no topo de qualquer tela (contas/oms-avisos.js). Quem recebe (Técnico de Processo ou cliente) vê o
// serviço, quem mandou, a hora e a mensagem, com "Abrir a OM" e "Ciente". Os dois marcam o alerta como visto, e quem
// mandou vê isso na OM.
import { DB, esc } from '../nucleo/base.js';
import { AUTH, ME, UI } from '../nucleo/estado.js';
import { acoes } from '../nucleo/acoes.js';
import { irPara, veAba } from '../nucleo/navegacao.js';
import { SETS } from '../contas/cal.js';
import { caixasDe, pendentesPara, marcaVisto, DIAS_ALERTA } from '../contas/oms-avisos.js';
import { agoraLocal } from '../contas/janela-situacao.js';

const MAX = 3; // alertas mostrados de uma vez; o resto fica em "e mais N"
const hBR = s => (typeof s === 'string' && s.length >= 16 ? `${s.slice(8, 10)}/${s.slice(5, 7)} ${s.slice(11, 16)}` : '');
const conjNome = k => (SETS[k] && SETS[k].local) || k;

function pendentes() {
  if (AUTH.status !== 'ready' || !ME || !DB.omAvisosWatch) return [];
  const cx = caixasDe(ME); if (!cx.length) return [];
  DB.omAvisosWatch(cx, DIAS_ALERTA);
  return pendentesPara(DB.omAvisosLista().filter(a => cx.includes(a.para)), ME.uid);
}

// Janela que se sobrepõe à tela (15/12/2026, pedido do Eduardo: "mais expressivo, que chame a atenção"): o alerta novo
// aparece no meio da tela, com fundo escurecido, até a pessoa tocar em Abrir a OM, Ciente ou Ver depois. "Ver depois"
// guarda só nesta sessão: a faixa do topo continua até a pessoa dar Ciente.
const adiados = new Set();
function janela(l) {
  let el = document.getElementById('omavPop');
  const a = l.find(x => !adiados.has(x.id));
  if (!a) { if (el) el.remove(); return; }
  const tec = String(a.para).startsWith('tec:'); const resto = l.filter(x => !adiados.has(x.id)).length - 1;
  const html = `<div class="omav-pop-card" role="alertdialog" aria-modal="true" aria-labelledby="omavPopT" aria-describedby="omavPopM">
    <div class="omav-sino" aria-hidden="true">🔔</div>
    <p class="omav-pop-tipo">${tec ? 'Pedido de OM para o técnico' : 'OM para você atribuir'}</p>
    <h2 id="omavPopT">${esc(a.titulo || '')}</h2>
    <p class="omav-pop-de">${esc([conjNome(a.conj), a.deNome ? 'de ' + a.deNome : '', hBR(a.hEm)].filter(Boolean).join(' · '))}</p>
    <p class="omav-pop-msg" id="omavPopM">${a.msg ? '“' + esc(a.msg) + '”' : 'Sem mensagem.'}</p>
    <div class="omav-pop-b">${veAba('oms') ? `<button type="button" class="btn pri" data-act="omAvAbrir" data-id="${esc(a.id)}">Abrir a OM</button>` : ''}<button type="button" class="btn" data-act="omAvCiente" data-id="${esc(a.id)}">Ciente</button><button type="button" class="btn ghost" data-act="omAvDepois" data-id="${esc(a.id)}">Ver depois</button></div>
    ${resto > 0 ? `<p class="omav-pop-mais">e mais ${resto} alerta${resto > 1 ? 's' : ''} de OM</p>` : ''}</div>`;
  if (!el) {
    el = document.createElement('div'); el.id = 'omavPop'; el.className = 'omav-pop'; document.body.appendChild(el); el._id = '';
    if (navigator.vibrate) try { navigator.vibrate([200, 100, 200]); } catch (e) { /* sem vibração */ }
  }
  if (el._h !== html) { el.innerHTML = html; el._h = html; if (el._id !== a.id) { el._id = a.id; const b = el.querySelector('.btn.pri, .btn'); if (b) b.focus(); } }
}

export function avisoOm() {
  const l = pendentes(); janela(l); if (!l.length) return '';
  const cart = a => {
    const tec = String(a.para).startsWith('tec:');
    return `<div class="omav-it"><div class="omav-tx"><b>${tec ? 'Pedido de OM para o técnico' : 'OM para você atribuir'}: ${esc(a.titulo || '')}</b>
      <small>${esc([conjNome(a.conj), a.deNome ? 'de ' + a.deNome : '', hBR(a.hEm)].filter(Boolean).join(' · '))}</small>
      ${a.msg ? `<p>“${esc(a.msg)}”</p>` : ''}</div>
      <div class="omav-b">${veAba('oms') ? `<button type="button" class="btn sm pri" data-act="omAvAbrir" data-id="${esc(a.id)}">Abrir a OM</button>` : ''}<button type="button" class="btn sm ghost" data-act="omAvCiente" data-id="${esc(a.id)}">Ciente</button></div></div>`;
  };
  return `<div class="omav" role="status" aria-label="Alertas de OM">${l.slice(0, MAX).map(cart).join('')}${l.length > MAX ? `<p class="omav-mais">e mais ${l.length - MAX} alerta${l.length - MAX > 1 ? 's' : ''} de OM</p>` : ''}</div>`;
}

const achar = id => DB.omAvisosLista().find(a => a.id === id);
const visto = a => DB.omAvisoVisto(a.id, marcaVisto(ME.nome || ME.login || '', agoraLocal()));
acoes.omAvCiente = (el, d) => { const a = achar(d.id); if (a) visto(a); };
acoes.omAvDepois = (el, d) => { adiados.add(d.id); janela(pendentes()); };
// Esc fecha a janela como "Ver depois".
document.addEventListener('keydown', e => { const el = document.getElementById('omavPop'); if (e.key === 'Escape' && el && el._id) { adiados.add(el._id); janela(pendentes()); } });
acoes.omAvAbrir = (el, d) => {
  const a = achar(d.id); if (!a) return;
  visto(a);
  UI.esSet = a.conj; UI.omAbrirId = a.omId;
  irPara('oms');
};
