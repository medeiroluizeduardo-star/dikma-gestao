// Consulta do pré-uso sem login (16/12/2026): quem é de fora da Dikma (técnico da Arcelor, inspetor) lê o QR do crachá
// ou da etiqueta do equipamento e vê, na tela de entrada, só o essencial do último checklist: situação, equipamento,
// hora, o primeiro nome do operador e as respostas item a item (16/12: Eduardo pediu as respostas também sem login).
// Sem fotos e sem lista: as fotos continuam só para quem tem login.
import * as PU from '../contas/preuso.js';
import { DB, esc, title } from '../nucleo/base.js';
import { UI } from '../nucleo/estado.js';
import { dBR } from '../contas/formato.js';

const VALE_MIN = 15; // o link lido vale para a consulta por 15 minutos (depois, só a tela de entrada)
let C = null; // { id, carregando, r, erro }

function alvo() {
  const l = UI.puLink; if (!l || !(l.c || l.e) || Date.now() - (l.t || 0) > VALE_MIN * 60e3) return null;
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
  const a = alvo(); if (!a) return '';
  if (!C || C.id !== a.id) {
    C = { id: a.id, carregando: true, r: null, erro: '' };
    Promise.resolve().then(() => DB.puPublico(a.id)).then(r => { C.r = r; }, () => { C.erro = 'Não foi possível consultar agora. Confira o sinal e abra o QR de novo.'; })
      .finally(() => { C.carregando = false; aoCarregar(); });
  }
  if (C.carregando) return '<div class="pu-pub" role="status"><p class="muted m0">Consultando o pré-uso…</p></div>';
  if (C.erro) return `<div class="pu-pub" role="alert"><p class="m0"><b>${esc(C.erro)}</b></p></div>`;
  const p = C.r; const st = PU.situacaoPublica(p, Date.now());
  const quem = a.c ? (p && p.op ? `Operador <b>${esc(title(p.op))}</b>` : 'Crachá do pré-uso') : `Equipamento <b class="mono">${esc(a.eq)}</b>`;
  const linha = (k, v) => `<div class="pu-pub-l"><span class="muted">${k}</span><span>${v}</span></div>`;
  const corpo = p && st !== 'pendente'
    ? linha('Equipamento', `<b class="mono">${esc(p.eq)}</b> ${esc(title(p.tipo || ''))}`) + (a.c ? '' : linha('Operador', esc(title(p.op || '')))) + linha('Checklist', `${dBR(p.data)} às ${esc(p.hora)}${p.turno ? ' · ' + esc(p.turno) : ''}`) + linha('Anomalias', p.nnc ? `${p.nnc} ite${p.nnc > 1 ? 'ns' : 'm'} não conforme${p.nnc > 1 ? 's' : ''}` : 'Nenhuma')
    : `<p class="m0">${a.c ? 'Sem checklist de pré-uso nesta jornada.' : 'Sem checklist deste equipamento nas últimas horas.'}</p>${p && p.data ? `<p class="muted small m0">Último: ${dBR(p.data)} às ${esc(p.hora)} · ${esc(PU.ST[p.st] || '')}</p>` : ''}`;
  return `<div class="pu-pub" role="status"><p class="muted small m0">Consulta do pré-uso (QR)</p>
    <div class="pu-banner pu-${st}"><b>${esc(PU.ST[st])}</b><span>${quem}</span></div>${corpo}
    ${p && st !== 'pendente' ? respostas(p) : ''}
    <p class="muted small m0">As fotos ficam para quem tem login.</p></div>`;
}
