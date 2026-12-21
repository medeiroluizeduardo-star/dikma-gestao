// Gestão › Efetivo › Por função: quantas pessoas de cada função (executantes, líderes, operadores...) o conjunto tem, em
// ADM e turno, por área, quantas estão presentes hoje e a diferença para o contratado da Medição. As contas ficam em
// contas/efetivo-funcoes.js e usam a mesma regra da Medição (cargo da ficha + de-para de Configurar contrato).
import { detalharFuncoes, linhasExcel } from '../contas/efetivo-funcoes.js';
import { SETS, AREA_S, foraDaCoqueria } from '../contas/cal.js';
import { presente as presenteCod } from '../contas/situacao.js';
import { colabsDa, desligadoNoDia, sitDia, fichaDe, escala, regimeDe } from '../calc/presenca.js';
import { DB, TODAY, esc, title } from '../nucleo/base.js';
import { SK, areaScope, isAdmin, perfil } from '../nucleo/estado.js';
import { acoes } from '../nucleo/acoes.js';
import * as M from '../ui/movimento.js';
import { baixarExcel, dataBR } from '../ui/exportar.js';
import { toast } from '../ui/janelas.js';

// Conjuntos que entram na medição do contrato (Pátio = ICCP, Bateria = ICCC).
const COM_CONTRATO = ['patio', 'bateria'];
// Quem lê config/medicao (mesma regra do banco, firestore.rules › medLe).
const leCfg = () => isAdmin() || !!perfil('medicao') || ['gestor', 'coordenador', 'administrativo'].includes(perfil('gestao'));
const nd = v => (v == null ? '—' : (Math.round(v * 100) / 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 }));

// Contratado do conjunto: { cfg, ok, motivo } (ok = dá para comparar com o contratado).
function contrato(area) {
  if (!COM_CONTRATO.includes(SK)) return { cfg: null, ok: false, motivo: `${SETS[SK].curto} não entra na medição do contrato.` };
  if (!leCfg()) return { cfg: null, ok: false, motivo: 'O contratado aparece para quem tem acesso à Medição.' };
  if (DB.medCfgWatch) DB.medCfgWatch();
  const c = DB.cache.medCfg;
  if (c === undefined) return { cfg: null, ok: false, motivo: 'Carregando o contratado…' };
  if (c && c.erro) return { cfg: null, ok: false, motivo: 'Não foi possível ler o contratado da Medição.' };
  if (area !== 'TODAS') return { cfg: c[SK] || {}, ok: false, motivo: 'O contratado é do conjunto inteiro: escolha "Todas as áreas" para comparar.' };
  return { cfg: c[SK] || {}, ok: true, motivo: '' };
}
function pessoasHoje(area) {
  return colabsDa(area).filter(c => !foraDaCoqueria(c.area) || !COM_CONTRATO.includes(SK)).filter(c => !desligadoNoDia(c, TODAY)).map(c => {
    const f = fichaDe(c) || {}; const r = escala().regimes[regimeDe(c, TODAY)]; const v = sitDia(c, TODAY).v;
    return { nome: title(c.nome), cargo: f.funcao || c.funcao || '', turno: !!r && r.tipo === 'ciclo', area: c.area, presente: v !== 'HE' && presenteCod(v), ferias: v === 'FE' };
  });
}
function dados() {
  const area = areaScope(); const ct = contrato(area);
  const det = detalharFuncoes({ k: SK, ym: TODAY.slice(0, 7), cfgConj: ct.cfg, pessoas: pessoasHoje(area), comContrato: ct.ok });
  return { area, ct, det };
}

export function vEsFun() {
  const { area, ct, det } = dados(); const t = det.tot; const com = ct.ok;
  const band = M.faixa([
    { r: 'Pessoas no quadro', v: t.quadro, s: `${t.quadroA} ADM · ${t.quadroT} turno` },
    com && { r: 'Contratado', v: nd(t.cont), s: `${nd(t.contA)} ADM · ${nd(t.contT)} turno` },
    com && { r: 'Diferença', v: `${t.dif > 0 ? '+' : ''}${nd(t.dif)}`, tom: t.dif < 0 ? 'bad' : t.dif > 0 ? 'ok' : '', s: t.dif < 0 ? 'faltam pessoas' : t.dif > 0 ? 'acima do contratado' : 'igual ao contratado' },
    { r: 'Presentes hoje', v: t.pres, s: dataBR(TODAY).slice(0, 5) },
    t.ferias && { r: 'De férias', v: t.ferias, s: 'fora do quadro e da conta do contrato' },
    { r: 'Funções', v: det.linhas.filter(l => l.quadro).length, s: area === 'TODAS' ? SETS[SK].curto : AREA_S[area] || area }
  ], 'compacta');
  // Organograma (21/12/2026, pedido do Eduardo): os níveis da equipe de cima para baixo, cada caixa com o quadro, o
  // contratado e a diferença; tocar na caixa abre as pessoas. Funções sem ninguém e sem contrato não aparecem.
  const porId = new Map(det.linhas.map(l => [l.id, l]));
  const caixa = l => {
    const tom = l.dif == null ? '' : l.dif < 0 ? 'bad' : l.dif > 0 ? 'ok' : 'igual';
    const reg = [l.quadroA && `${l.quadroA} ADM`, l.quadroT && `${l.quadroT} turno`].filter(Boolean).join(' · ');
    const gente = l.pessoas.length ? `<div class="org-gente">${l.pessoas.map(p => `<div><b>${esc(p.nome)}</b><small>${esc(AREA_S[p.area] || p.area)} · ${p.turno ? 'turno' : 'ADM'}${p.ferias ? ' · <em class="semt">de férias (fora do quadro)</em>' : p.presente ? '' : ' · <em class="semt">fora hoje</em>'}</small></div>`).join('')}</div>` : '<p class="muted small m0">Ninguém no quadro.</p>';
    return `<details class="org-cx ${tom}"><summary><span class="org-fun">${esc(l.nome)}</span><span class="org-num"><b class="num">${l.quadro}</b>${com ? `<small>/ ${nd(l.cont)}</small>` : ''}</span>${com ? `<span class="org-dif">${l.dif === 0 ? 'completo' : `${l.dif > 0 ? '+' : ''}${nd(Math.abs(l.dif))} ${l.dif < 0 ? 'faltando' : 'acima'}`}</span>` : ''}<span class="org-sub">${reg || 'ninguém no quadro'}${l.quadro ? ` · ${l.pres} hoje` : ''}</span>${l.ferias ? `<span class="org-fer">+ ${l.ferias} de férias</span>` : ''}</summary>${gente}</details>`;
  };
  const NIVEIS = [['Coordenação', ['coord']], ['Supervisão e segurança', ['sup', 'tst']], ['Liderança', ['liderA', 'liderT']], ['Executantes, operadores e artífices', ['execA', 'execT', 'opA', 'opT', 'artif']], ['Operadores de equipamentos', ['motMP', 'motAP', 'retro', 'miniesc', 'minipa', 'jat']]];
  const niveis = NIVEIS.map(([nome, ids]) => [nome, ids.map(id => porId.get(id)).filter(Boolean)]).filter(([, ls]) => ls.length);
  const nomeConj = area === 'TODAS' ? SETS[SK].curto : AREA_S[area] || area;
  const topo = `<div class="org-topo"><span class="org-fun">${esc(nomeConj)}</span><span class="org-num"><b class="num">${t.quadro}</b>${com ? `<small>/ ${nd(t.cont)} contratadas</small>` : '<small>pessoas</small>'}</span>${t.ferias ? `<span class="org-sub">+ ${t.ferias} de férias, fora da conta</span>` : ''}${com ? `<span class="org-dif ${t.dif < 0 ? 'bad' : t.dif > 0 ? 'ok' : ''}">${t.dif === 0 ? 'quadro completo' : `${t.dif > 0 ? '+' : ''}${nd(Math.abs(t.dif))} ${t.dif < 0 ? 'faltando' : 'acima do contrato'}`}</span>` : ''}</div>`;
  const org = det.linhas.length ? `<div class="org">${topo}${niveis.map(([nome, ls]) => `<div class="org-niv"><p class="org-rot">${esc(nome)}</p><div class="org-lin">${ls.map(caixa).join('')}</div></div>`).join('')}</div>` : '<div class="empty">Ninguém no quadro desta área.</div>';
  const aviso = ct.motivo ? `<p class="muted small m0">${esc(ct.motivo)}</p>` : '';
  const quadro = `<div class="card"><header><h2>Organograma · ${esc(nomeConj)}</h2><p>${com ? 'Pessoas no quadro / contratadas em cada função' : 'Pessoas no quadro em cada função'} · toque numa caixa para ver quem é</p></header>
    <div class="body pt0">${aviso}<details class="calc"><summary>Como é calculado</summary><p>Quadro = pessoas da lista (sem desligados), na função do contrato pelo cargo da ficha (ou pelo de-para de Medição › Configurar contrato). Turno = quem está em escala de revezamento hoje; ADM = os demais. Quem está de férias hoje aparece na caixa da função ("+ N de férias"), mas não entra no quadro nem na conta com o contratado.</p><p>Contratado = o da Medição no mês. No turno o contrato é em postos por dia; aqui vira pessoas (postos × 2, como a planilha da medição). Vermelho = falta gente; verde = acima do contrato.</p><p>A Medição usa esta mesma conta: para mudar a função de alguém, troque o cargo na ficha (RH › Colaboradores) e a Medição acompanha.</p></details>
    ${org}<div class="org-acts"><button class="btn" data-act="expEsfun">Baixar Excel</button></div></div>`;
  const alerta = (lst, tit, txt) => (lst.length ? `<div class="card"><header><h2>${tit}</h2><p>${txt}</p></header><div class="body">${lst.map(x => `<p class="small"><b>${esc(x.cargo)}</b> (${x.nomes.length}): ${x.nomes.map(esc).join(', ')}</p>`).join('')}</div></div>` : '');
  return band + quadro
    + alerta(det.semRegra, 'Cargos contados como Executante sem confirmação', 'O cargo da ficha não foi reconhecido. Corrija o cargo na ficha ou escolha a função em Medição › Configurar contrato.')
    + alerta(det.fora, 'Fora da medição', 'Cargos que o contrato não mede (Técnico de Processo, Almoxarife).');
}

acoes.expEsfun = () => {
  const { area, ct, det } = dados();
  const linhas = linhasExcel(det, ct.ok);
  const pes = [['Nome', 'Cargo na ficha', 'Função do contrato', 'Área', 'Regime', 'Hoje'], ...det.linhas.flatMap(l => l.pessoas.map(p => [p.nome, p.cargo, l.nome, AREA_S[p.area] || p.area, p.turno ? 'Turno' : 'ADM', p.ferias ? 'De férias (fora do quadro)' : p.presente ? 'Presente' : 'Fora']))];
  const nome = (area === 'TODAS' ? SETS[SK].curto : AREA_S[area] || area).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, '-');
  baixarExcel(`efetivo-por-funcao-${nome}-${TODAY}`, [{ nome: 'Por função', linhas }, { nome: 'Pessoas', linhas: pes }]).catch(e => toast('Não foi possível exportar: ' + e.message));
};
