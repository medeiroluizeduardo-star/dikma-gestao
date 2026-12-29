// Alerta "Apuração de frequência" no topo de qualquer tela (18/12/2026, pedido do Eduardo), como o alerta das OMs: quando
// o RH importa a folha de ponto e ela mostra faltas da equipe que a Escala do dia ainda não explicou, o líder vê a data,
// a folha, as áreas, quantas faltas, quem são e o botão ABRIR ESCALA. Contas em contas/ponto-alerta.js.
// Quem vê (desde 28/12/2026): só o administrador. Antes: o líder e o supervisor (as áreas deles), gestor e coordenador da Operação (todas) e o administrativo do RH e o
// administrador (acompanhamento geral), sempre no conjunto aberto. Só as diferenças que a pessoa pode tratar (dias ainda
// não validados pelo RH). Fica no topo até as faltas serem tratadas; não marca falta nem desconta nada.
// "Visualizada" fica guardada neste aparelho (abrir o alerta, tocar em Ciente ou abrir a Folha de ponto).
import { difsLider } from '../contas/ponto.js';
import { alertaFaltas, ST_ALERTA, idFolha } from '../contas/ponto-alerta.js';
import { AREA_S, SETS, ddmm } from '../contas/cal.js';
import { travadoEf } from '../contas/efetivo-dia.js';
import { DB, TODAY, esc, title } from '../nucleo/base.js';
import { AUTH, ME, COLABS, SK, UI, isAdmin } from '../nucleo/estado.js';
import { acoes } from '../nucleo/acoes.js';
import { irPara, veAba } from '../nucleo/navegacao.js';
import { sitDia, fichaDe } from '../calc/presenca.js';
import { render } from './shell.js';

const LS = 'dk-ptav';
const vistos = () => { try { return JSON.parse(localStorage.getItem(LS) || '{}') || {}; } catch (e) { return {}; } };
const marcarVisto = (k, id) => { if (!id) return; const v = vistos(); if (v[k] === id) return; v[k] = id; try { localStorage.setItem(LS, JSON.stringify(v)); } catch (e) { /* sem armazenamento */ } };
// 29/12/2026: o quadro "O ponto diz diferente" saiu da Escala do dia (pedido do Eduardo); quem confere as faltas é o RH na
// Folha de ponto. Por isso o alerta abre a Folha de ponto e some só dentro dela.
const VER_TELAS = ['aponto'];
const SEM_ALERTA = ['esdia']; // nada do ponto na Escala do dia (inclui a Chamada do turno, que é um modo dela)
const ALVO = () => (veAba('aponto') ? 'aponto' : 'afreq');
const BT = () => (ALVO() === 'aponto' ? 'Abrir folha de ponto' : 'Abrir frequência');

// Áreas em que a pessoa trata as faltas: null = todas; [] = nenhuma.
function escopo() {
  if (!ME) return [];
  // 28/12/2026 (pedido do Eduardo): o alerta aparece só para o administrador.
  return isAdmin() ? null : [];
}
const dispMs = doc => { const t = doc && doc.em; if (t && typeof t.toMillis === 'function') return t.toMillis(); if (doc && doc.gerado) return Date.parse(`${doc.gerado}T${doc.hora || '00:00'}:00`); return 0; };

function calcular() {
  if (AUTH.status !== 'ready' || !ME || !SK || !COLABS.length || !veAba('esdia') || !DB.pontoLiderWatch) return null;
  const areas = escopo(); if (areas && !areas.length) return null;
  DB.pontoLiderWatch(SK);
  const doc = (DB.cache.pontoLider || {})[SK]; if (!doc || !doc.d) return null;
  const pessoas = COLABS.filter(c => !areas || areas.includes(c.area)).map(c => (c.mat ? c : { ...c, mat: (fichaDe(c) || {}).mat || '' }));
  const resposta = ch => ((DB.sitExtraMes(ch.split('|')[1].slice(0, 7)) || {}).pt || {})[ch] || null;
  const difs = difsLider(pessoas, doc, { sitDe: (c, dt) => sitDia(c, dt), pode: (c, dt) => !travadoEf(DB.efDia(SK, dt, c.area)), resposta, hoje: TODAY }).filter(x => !(x.resp && x.resp.rh));
  if (UI.view === 'aponto') marcarVisto(SK, idFolha(doc));
  const a = alertaFaltas(difs, { folha: doc, visto: vistos()[SK], agoraMs: Date.now(), dispMs: dispMs(doc) });
  return a && { ...a, doc };
}

const ST_TOM = { nova: 'critico', visualizada: 'atencao', pendente: 'critico', apuracao: 'info' };
const dois = n => String(n).padStart(2, '0');
export function avisoFrequencia() {
  if (SEM_ALERTA.includes(UI.view)) return '';
  if (VER_TELAS.includes(UI.view)) { calcular(); return ''; }
  const a = calcular(); if (!a) return '';
  const local = (SETS[SK] && SETS[SK].local) || SK;
  const per = a.ini === a.fim ? ddmm(a.ini) : `${ddmm(a.ini)} a ${ddmm(a.fim)}`;
  const quando = a.doc.gerado ? `${ddmm(a.doc.gerado)}${a.doc.hora ? ' ' + a.doc.hora : ''}` : '';
  if (a.st === 'apuracao') {
    return `<div class="omav ptav ptav-info" role="status" aria-label="Apuração de frequência"><div class="omav-it"><div class="omav-tx"><b>Apuração de frequência · ${esc(local)} <span class="ptav-st info">${ST_ALERTA.apuracao}</span></b>
      <small>${a.respondidas} falta${a.respondidas === 1 ? '' : 's'} do ponto (${esc(per)}) já respondida${a.respondidas === 1 ? '' : 's'} pela liderança; o RH confere e valida.</small></div>
      <div class="omav-b"><button type="button" class="btn sm" data-act="ptavAbrir">${BT()}</button></div></div></div>`;
  }
  // 28/12/2026: depois de visto, o alerta vira uma linha só (sem a lista de nomes), para não tomar o topo de todas as telas.
  if (a.st === 'visualizada') {
    return `<div class="omav ptav ptav-curto" role="status" aria-label="Apuração de frequência"><div class="omav-it"><div class="omav-tx"><b>Apuração de frequência <span class="ptav-st atencao">${ST_ALERTA.visualizada}</span></b>
      <small><strong>${a.abertas} falta${a.abertas === 1 ? '' : 's'} em apuração</strong>${a.respondidas ? ` · ${a.respondidas} já respondida${a.respondidas === 1 ? '' : 's'}` : ''} · ${esc(local)} · dias ${esc(per)}${quando ? ` · folha de ${esc(quando)}` : ''}</small></div>
      <div class="omav-b"><button type="button" class="btn sm" data-act="ptavAbrir">${BT()}</button></div></div></div>`;
  }
  const nomes = a.pessoas.slice(0, 6).map(p => `${esc(title(p.nome))} <span class="muted">(${esc(ddmm(p.dt))} · ${esc(AREA_S[p.area] || p.area)})</span>`).join(', ');
  const resto = a.pessoas.length > 6 ? ` e mais ${a.pessoas.length - 6}` : '';
  return `<div class="omav ptav" role="status" aria-label="Apuração de frequência"><div class="omav-it"><div class="omav-tx">
    <b>APURAÇÃO DE FREQUÊNCIA · ${esc(ddmm(TODAY))}/${esc(TODAY.slice(0, 4))} <span class="ptav-st ${ST_TOM[a.st] || 'info'}">${ST_ALERTA[a.st]}</span></b>
    <small>Folha de ponto do Senior gerada em ${esc(quando)} · ${esc(local)} · ${esc(a.areas.map(x => AREA_S[x] || x).join(', '))} · dias ${esc(per)}</small>
    <p>A folha de ponto foi disponibilizada para conferência. Existe${a.abertas === 1 ? '' : 'm'} <strong>${dois(a.abertas)} falta${a.abertas === 1 ? '' : 's'} em apuração</strong> ${a.respondidas ? ` (e ${a.respondidas} já respondida${a.respondidas === 1 ? '' : 's'})` : ''}. Confira e valide na Folha de ponto.</p>
    <p class="ptav-nomes">${nomes}${resto}</p></div>
    <div class="omav-b"><button type="button" class="btn sm pri" data-act="ptavAbrir">${BT().toUpperCase()}</button>${a.st === 'nova' ? '<button type="button" class="btn sm ghost" data-act="ptavCiente">Ciente</button>' : ''}</div></div></div>`;
}

const folhaAtual = () => idFolha((DB.cache.pontoLider || {})[SK]);
acoes.ptavCiente = () => { marcarVisto(SK, folhaAtual()); render(); };
acoes.ptavAbrir = () => { marcarVisto(SK, folhaAtual()); irPara(ALVO()); };
