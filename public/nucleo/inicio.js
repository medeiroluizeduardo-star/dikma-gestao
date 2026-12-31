// Entrada: cria as partes, abre o link recebido (avisos, QR), liga o banco de dados e o service worker.
import { weekOf, monthOfWeek, setDaArea, SET_KEYS } from '../contas/cal.js';
import * as M from '../ui/movimento.js';
import * as VEL from './medidor.js';
import { DEMO, DB, CUR_WEEK, CUR_MONTH, $ } from './base.js';
import { AUTH, ME, mudouDados, definirAuth, UI, salvarUI, myArea, aplicarSet, moduloNovo } from './estado.js';
import { ensureModulo, telaInicial } from './navegacao.js';
import { toast } from '../ui/janelas.js';
import { render, schedule, syncPill } from '../ui/shell.js';
import { enviosSheet } from '../ui/envios.js';
import { criarModulos, precarregarModulos } from './modulos.js';
import { enviar as enviarErros } from './erros.js';

criarModulos();

// Links dos avisos no celular e dos QR Codes: ?m=<módulo>&v=<tela> (ex.: ?m=operacao&v=apontar).
// m pode ser um módulo de antes da divisão em 5 (operacao/bateria = Atividades, gestao = Pessoas no turno,
// paineis, equipamentos, frequencia, config, escala, adm): ensureModulo leva para o módulo onde a tela está agora,
// e bateria abre no conjunto Bateria. Tela que a pessoa não pode ver cai no início do módulo.
function abrirLink(busca) {
  const p = new URLSearchParams(busca); const m = p.get('m'), v = p.get('v');
  // Os avisos e QR Codes foram gerados antes da divisão: m vem no nome antigo.
  if (m) UI.modulo = moduloNovo(m, true);
  if (v) UI.view = v;
  // QR Code da rota: ?r=ÁREA|ROTA abre o Apontar de hoje já nessa rota
  const sem = p.get('s'); if (sem && /^\d{4}-\d{2}-\d{2}$/.test(sem)) { UI.ini = weekOf(sem); UI.mes = monthOfWeek(UI.ini); }
  // Aviso da programação das OMs (sexta): ?omsem=AAAA-MM-DD&conj=patio abre a semana em Operação › OMs.
  const oms = p.get('omsem'); if (oms && /^\d{4}-\d{2}-\d{2}$/.test(oms)) { UI.omLink = oms; const c = p.get('conj'); if (SET_KEYS.includes(c)) UI.esSet = c; }
  const r = p.get('r'); if (r && r.includes('|')) { const [a, rota] = r.split('|'); const k = setDaArea(a); if (k) UI.esSet = k; UI.modulo = 'operacao'; if (!v) UI.view = 'apontar'; UI.apArea = a; UI.aRotaPor = { ...(UI.aRotaPor || {}), [a]: rota }; UI.aRota = rota; UI.dia = null; UI.ini = CUR_WEEK; UI.mes = CUR_MONTH; if (UI.area !== 'TODAS' && UI.area !== a) UI.area = 'TODAS'; }
  // QR do pré-uso: ?pu=CÓDIGO (crachá do operador) ou ?pe=TAG (equipamento): checklist no celular de campo ou consulta.
  // Cartão de segurança único: ?cs=1 abre na tela de entrada a busca pela matrícula ou nome (ui/cartao-publico.js).
  if (p.get('cs')) { UI.csGeral = Date.now(); UI.puLink = null; salvarUI(); return true; }
  const pu = p.get('pu'), pe = p.get('pe');
  if (pu || pe) { UI.modulo = 'operacao'; UI.view = 'epreuso'; UI.puLink = { c: pu || '', e: pe || '', t: Date.now() }; UI.confirm = null; salvarUI(); return true; }
  if (m || v) { UI.confirm = null; salvarUI(); }
  return !!(m || v);
}
const veioPorLink = abrirLink(location.search);
if (veioPorLink) history.replaceState(null, '', location.pathname + (DEMO ? '?demo' : ''));
// Início por função (31/12/2026, navegacao.js › telaInicial): na primeira abertura do dia, cada função cai na tela dela.
// Quem abriu por um link (aviso, QR Code) vai para o link.
let inicioVisto = veioPorLink;
function inicioDoDia() {
  if (inicioVisto) return; inicioVisto = true;
  const d = new Date(); const hoje = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
  let ult = ''; try { ult = localStorage.getItem('dikma-inicio-dia') || ''; } catch (e) { /* sem armazenamento */ }
  if (ult === hoje) return;
  const t = telaInicial(); if (!t) return;
  try { localStorage.setItem('dikma-inicio-dia', hoje); } catch (e) { /* sem armazenamento */ }
  if (t.modulo) UI.modulo = t.modulo;
  UI.view = t.view; UI.confirm = null; ensureModulo(); aplicarSet(); salvarUI();
}
if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', e => {
  if (!e.data || e.data.tipo !== 'abrir' || AUTH.status !== 'ready') return;
  let busca = ''; try { busca = new URL(e.data.url).search; } catch (err) { /* link inválido: abre o início do módulo */ }
  if (!abrirLink(busca)) UI.view = '';
  ensureModulo(); aplicarSet(); render(); scrollTo(0, 0);
});
M.iniciarJanelas(); M.iniciarTopo();
DB.start({
  onAuth: a => { definirAuth(a); if (ME && a.status === 'ready') { inicioDoDia(); precarregarModulos(ME); enviarErros(); } if (ME && myArea()) UI.area = myArea(); render(); },
  modulo: () => UI.modulo, // o que ligar primeiro ao abrir (data.js › PRIO)
  onData: () => { VEL.marcarDados(); mudouDados(); if (AUTH.status === 'ready') schedule(true); },
  onSync: () => { const e = $('sync'); if (e && AUTH.status === 'ready') e.innerHTML = syncPill(); if (document.querySelector('#layer .envios')) enviosSheet(); },
  aba: () => UI.view, // a fila de envios (data.js) anota em que aba cada gravação foi feita
  onError: err => { console.error(err); toast(err.code === 'permission-denied' ? 'Sem permissão para essa alteração' : 'Erro: ' + (err.message || err)); }
});

// Versão nova publicada: o navegador baixa em segundo plano e o sistema troca sozinho.
// Logo ao abrir (até 15 s) recarrega direto; depois disso mostra a barra "Atualizar" para não interromper ninguém.
if ('serviceWorker' in navigator && !DEMO && location.protocol === 'https:') {
  const tinhaControle = !!navigator.serviceWorker.controller, t0 = Date.now(); let trocou = false;
  const ocupado = () => DB.pendingWrites() > 0 || !!$('layer').children.length || !!(document.activeElement && document.activeElement.matches('input:not([type=checkbox]):not([type=radio]),textarea'));
  const barra = () => {
    if (document.querySelector('.updbar')) return;
    const el = document.createElement('div'); el.className = 'updbar noprint'; el.setAttribute('role', 'status');
    el.innerHTML = '<span>Nova versão do sistema disponível</span><button class="btn pri sm" type="button">Atualizar agora</button>';
    el.querySelector('button').onclick = () => location.reload();
    document.body.appendChild(el);
  };
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!tinhaControle || trocou) return; trocou = true;
    if (Date.now() - t0 < 15000 && !ocupado()) location.reload(); else barra();
  });
  navigator.serviceWorker.register('sw.js').then(reg => {
    const ver = () => reg.update().catch(() => {});
    setInterval(ver, 20 * 60e3);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') ver(); });
  }).catch(() => {});
}

