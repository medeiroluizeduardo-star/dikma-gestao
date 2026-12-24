// Consulta do pré-uso sem login (16/12/2026): quem é de fora da Dikma (técnico da Arcelor, inspetor) lê o QR do crachá
// ou da etiqueta do equipamento e vê, na tela de entrada, só o essencial do último checklist: situação, equipamento,
// hora, o primeiro nome do operador e as respostas item a item (16/12: Eduardo pediu as respostas também sem login).
// Sem fotos e sem lista: as fotos continuam só para quem tem login.
import * as PU from '../contas/preuso.js';
import { DB, esc, title } from '../nucleo/base.js';
import { UI } from '../nucleo/estado.js';
import { dBR } from '../contas/formato.js';
import { acoes } from '../nucleo/acoes.js';

const VALE_MIN = 15; // o link lido vale para a consulta por 15 minutos (depois, só a tela de entrada)
let C = null; // { id, carregando, r, erro }
let F = null; // checklist de quem é de fora: { id, aberto, busy, erro, feito }
let RENDER = () => {};

// Pelo cartão único (busca pelo nome) não mostra o pré-uso: só quem tem o crachá pessoal vê o último checklist.
function alvo() {
  const l = UI.puLink; if (!l || l.geral || !(l.c || l.e) || Date.now() - (l.t || 0) > VALE_MIN * 60e3) return null;
  if (l.c) return PU.codigoOk(l.c) ? { id: PU.idPublico('c', l.c), c: true } : null;
  return { id: PU.idPublico('e', l.e), c: false, eq: l.e };
}

// Respostas item a item (modelo FO-RED-001): não conformes primeiro aberto, com a descrição; o resto recolhido.
export function respostas(p) {
  const r = p.r || {}; if (!Object.keys(r).length) return '';
  const it = PU.MODELO_PADRAO.itens;
  const li = x => { const v = r[x.n] || r[String(x.n)] || ''; const d = (p.nc || {})[x.n] || (p.nc || {})[String(x.n)] || '';
    return `<li class="pu-pub-r${v === 'N' ? ' n' : ''}"><span>${x.n}. ${esc(x.nome)}${x.imp ? ' <small class="muted">(impeditivo)</small>' : ''}${d ? `<br><small>${esc(d)}</small>` : ''}</span><b>${esc(PU.RESPOSTAS[v] || '—')}</b></li>`; };
  const ncs = it.filter(x => (r[x.n] || r[String(x.n)]) === 'N');
  return `${ncs.length ? `<ul class="pu-pub-lista">${ncs.map(li).join('')}</ul>` : ''}
    <details class="pu-pub-det"><summary>Ver todas as respostas (${it.length} itens)</summary><ul class="pu-pub-lista">${it.map(li).join('')}</ul></details>`;
}

// Cartão para a tela de entrada ('' quando não veio de um QR do pré-uso). aoCarregar redesenha a tela.
export function consultaPublica(aoCarregar) {
  const a = alvo(); if (!a) return ''; RENDER = aoCarregar;
  if (!C || C.id !== a.id) {
    C = { id: a.id, carregando: true, r: null, erro: '' };
    Promise.resolve().then(() => DB.puPublico(a.id)).then(r => { C.r = r; }, () => { C.erro = 'Não foi possível consultar agora. Confira o sinal e abra o QR de novo.'; })
      .finally(() => { C.carregando = false; aoCarregar(); });
  }
  if (C.carregando) return '<div class="pu-pub" role="status"><p class="muted m0">Consultando o pré-uso…</p></div>';
  if (C.erro) return `<div class="pu-pub" role="alert"><p class="m0"><b>${esc(C.erro)}</b></p></div>`;
  const p = C.r; const st = PU.situacaoPublica(p, Date.now());
  // Crachá de quem nunca fez pré-uso (o mesmo cartão serve para a segurança, 23/12/2026): nada a mostrar aqui.
  if (a.c && !p) return '';
  const quem = a.c ? (p && p.op ? `Operador <b>${esc(title(p.op))}</b>` : 'Crachá do pré-uso') : `Equipamento <b class="mono">${esc(a.eq)}</b>`;
  const linha = (k, v) => `<div class="pu-pub-l"><span class="muted">${k}</span><span>${v}</span></div>`;
  const corpo = p && st !== 'pendente'
    ? linha('Equipamento', `<b class="mono">${esc(p.eq)}</b> ${esc(title(p.tipo || ''))}`) + (a.c ? '' : linha('Operador', esc(title(p.op || '')))) + linha('Checklist', `${dBR(p.data)} às ${esc(p.hora)}${p.turno ? ' · ' + esc(p.turno) : ''}`) + linha('Anomalias', p.nnc ? `${p.nnc} ite${p.nnc > 1 ? 'ns' : 'm'} não conforme${p.nnc > 1 ? 's' : ''}` : 'Nenhuma')
    : `<p class="m0">${a.c ? 'Sem checklist de pré-uso nesta jornada.' : 'Sem checklist deste equipamento nas últimas horas.'}</p>${p && p.data ? `<p class="muted small m0">Último: ${dBR(p.data)} às ${esc(p.hora)} · ${esc(PU.ST[p.st] || '')}</p>` : ''}`;
  return `<div class="pu-pub" role="status"><p class="muted small m0">Consulta do pré-uso (QR)</p>
    <div class="pu-banner pu-${st}"><b>${esc(PU.ST[st])}</b><span>${quem}</span></div>${corpo}
    ${p && st !== 'pendente' ? respostas(p) : ''}
    <p class="muted small m0">As fotos ficam para quem tem login.</p>${a.c ? '' : formExterno(a, p)}</div>`;
}

// ---- Checklist preenchido por quem é de fora da Dikma, sem login (17/12/2026) ----
// Só no QR do equipamento. Grava em preusoExt (só cria; não lê de volta). Sem fotos.
function formExterno(a, p) {
  if (!F || F.id !== a.id) F = { id: a.id, aberto: false, busy: false, erro: '', feito: null };
  if (F.feito) return `<div class="pu-banner pu-${F.feito.st}" role="status"><b>Checklist enviado: ${esc(PU.ST[F.feito.st])}</b><span>Obrigado. A equipe da Dikma recebe agora.${F.feito.st === 'reprovado' ? ' Não use o equipamento.' : ''}</span></div>`;
  if (!F.aberto) return `<button type="button" class="btn pri" data-act="puExtAbrir">Sou de fora da Dikma: preencher o checklist</button>`;
  const M = PU.modeloDoTipo(p && p.tipo);
  const itens = M.itens.map(i => `<fieldset class="pu-ext-it" data-n="${i.n}"><legend>${i.n}. ${esc(i.nome)}${i.imp ? ' <small class="muted">(impeditivo)</small>' : ''}</legend>
    <p class="muted small m0">${esc(i.met)}</p>
    <div class="pu-ext-op">${Object.entries(PU.RESPOSTAS).map(([v, t]) => `<label><input type="radio" name="pux${i.n}" value="${v}"> ${esc(t)}</label>`).join('')}</div>
    <input class="in" data-puxnc="${i.n}" maxlength="${PU.LIM.desc}" placeholder="Se não conforme: o que está errado?"></fieldset>`).join('');
  return `<form class="stackform pu-ext" id="fPuExt" novalidate><h3 class="m0">Checklist de pré-uso · ${esc(a.eq)}</h3>
    <p class="muted small m0">Para quem é de fora da Dikma. Vai direto para a equipe do equipamento. Sem fotos.</p>
    <label class="sel"><span>Seu nome</span><input class="in" id="puxNome" maxlength="${PU.LIM_EXT.nome}" autocomplete="name" required></label>
    <label class="sel"><span>Empresa</span><input class="in" id="puxEmp" maxlength="${PU.LIM_EXT.empresa}" required></label>
    <label class="sel"><span>Documento ou matrícula (opcional)</span><input class="in" id="puxDoc" maxlength="${PU.LIM_EXT.doc}"></label>
    <label class="sel"><span>Horário</span><select class="in" id="puxTurno"><option value="ADM">ADM</option><option value="Turno">Turno</option></select></label>
    ${itens}
    ${F.erro ? `<p class="err m0" role="alert">${esc(F.erro)}</p>` : ''}
    <button type="button" class="btn pri big" data-act="puExtEnviar" ${F.busy ? 'disabled' : ''}>${F.busy ? 'Enviando…' : 'Enviar checklist'}</button></form>`;
}
const val = id => { const e = /** @type {HTMLInputElement|null} */ (document.getElementById(id)); return e ? e.value : ''; };
acoes.puExtAbrir = () => { if (F) { F.aberto = true; F.erro = ''; } RENDER(); };
acoes.puExtEnviar = async () => {
  const a = alvo(); if (!a || !F || F.busy) return;
  const r = {}, nc = {};
  document.querySelectorAll('#fPuExt .pu-ext-it').forEach(el => {
    const n = /** @type {HTMLElement} */ (el).dataset.n; const m = /** @type {HTMLInputElement|null} */ (el.querySelector('input[type=radio]:checked'));
    if (m) r[n] = m.value; const d = /** @type {HTMLInputElement|null} */ (el.querySelector('[data-puxnc]')); if (d && d.value.trim()) nc[n] = d.value;
  });
  const p = C && C.r; const M = PU.modeloDoTipo(p && p.tipo);
  const c = PU.conferirExterno({ eq: a.eq, tipo: (p && p.tipo) || '', nome: val('puxNome'), empresa: val('puxEmp'), doc: val('puxDoc'), turno: val('puxTurno'), r, nc }, M);
  const erroEl = document.querySelector('#fPuExt .err');
  if (!c.ok) { F.erro = c.erro; if (erroEl) erroEl.textContent = c.erro; else { const e = document.createElement('p'); e.className = 'err m0'; e.setAttribute('role', 'alert'); e.textContent = c.erro; document.querySelector('[data-act="puExtEnviar"]')?.before(e); } return; }
  F.busy = true; const bt = /** @type {HTMLButtonElement|null} */ (document.querySelector('[data-act="puExtEnviar"]')); if (bt) { bt.disabled = true; bt.textContent = 'Enviando…'; }
  try { await DB.puExterno(c.item); F.feito = { st: c.item.st }; } catch (e) { F.erro = 'Não foi possível enviar agora. Confira o sinal e tente de novo.'; }
  F.busy = false; RENDER();
};
