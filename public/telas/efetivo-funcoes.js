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
const sinal = v => (v == null ? '<span class="muted">—</span>' : `<b class="${v < 0 ? 'bad' : v > 0 ? 'ok' : ''}">${v > 0 ? '+' : ''}${nd(v)}</b>`);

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
    return { nome: title(c.nome), cargo: f.funcao || c.funcao || '', turno: !!r && r.tipo === 'ciclo', area: c.area, presente: v !== 'HE' && presenteCod(v) };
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
    { r: 'Funções', v: det.linhas.filter(l => l.quadro).length, s: area === 'TODAS' ? SETS[SK].curto : AREA_S[area] || area }
  ], 'compacta');
  const cab = `<th>Função</th>${com ? '<th class="r">Contratado</th>' : ''}<th class="r">ADM</th><th class="r">Turno</th><th class="r">Quadro</th><th class="r">Presentes hoje</th>${com ? '<th class="r">Diferença</th>' : ''}`;
  const lin = (nome, x, l) => `<tr><td class="tc-t">${nome}</td>${com ? `<td class="r num" data-l="Contratado" title="${l && l.postos ? `${nd(l.contA)} ADM + ${nd(l.postos)} postos de turno × 2` : ''}">${nd(x.cont)}</td>` : ''}<td class="r num" data-l="ADM">${x.quadroA}</td><td class="r num" data-l="Turno">${x.quadroT}</td><td class="r num" data-l="Quadro"><b>${x.quadro}</b></td><td class="r num" data-l="Presentes hoje">${x.pres}</td>${com ? `<td class="r num" data-l="Diferença">${sinal(x.dif)}</td>` : ''}</tr>`;
  const tabela = det.linhas.length ? `<div class="tw"><table class="tcard"><thead><tr>${cab}</tr></thead><tbody>${det.linhas.map(l => lin(esc(l.nome), l, l)).join('')}${lin('<b>Total</b>', t)}</tbody></table></div>` : '<div class="body"><div class="empty">Ninguém no quadro desta área.</div></div>';
  const aviso = ct.motivo ? `<p class="muted small m0">${esc(ct.motivo)}</p>` : '';
  const quadro = `<div class="card"><header><h2>Quantitativo por função · ${esc(area === 'TODAS' ? SETS[SK].curto : AREA_S[area] || area)}</h2><p>Quadro de hoje pela função da ficha, como a Medição conta</p></header>
    <div class="body pt0 pb0">${aviso}<details class="calc"><summary>Como é calculado</summary><p>Quadro = pessoas da lista (sem desligados), na função do contrato pelo cargo da ficha (ou pelo de-para de Medição › Configurar contrato). Turno = quem está em escala de revezamento hoje; ADM = os demais.</p><p>Contratado = o da Medição no mês. No turno o contrato é em postos por dia; aqui vira pessoas (postos × 2, como a planilha da medição). Diferença negativa = falta gente.</p><p>A Medição usa esta mesma conta: para mudar a função de alguém, troque o cargo na ficha (RH › Colaboradores) e a Medição acompanha.</p></details></div>
    ${tabela}<div class="body"><button class="btn" data-act="expEsfun">Baixar Excel</button></div></div>`;
  const nomes = det.linhas.filter(l => l.quadro).map(l => {
    const porArea = Object.entries(l.areas).sort((a, b) => b[1] - a[1]).map(([a, n]) => `${esc(AREA_S[a] || a)} ${n}`).join(' · ');
    return `<details class="p-recolhe"><summary><b>${esc(l.nome)}</b> · ${l.quadro} pessoa${l.quadro === 1 ? '' : 's'}${porArea ? ` <span class="muted small">(${porArea})</span>` : ''}</summary><div class="aus-l">${l.pessoas.map(p => `<div class="aus-it"><span class="minw"><b>${esc(p.nome)}</b><small>${esc(p.cargo || 'sem cargo na ficha')} · ${esc(AREA_S[p.area] || p.area)}</small></span><span class="pill ${p.turno ? 'ext' : 'neu'}">${p.turno ? 'Turno' : 'ADM'}</span>${p.presente ? '' : '<span class="pill warn">Fora hoje</span>'}</div>`).join('')}</div></details>`;
  }).join('');
  const alerta = (lst, tit, txt) => (lst.length ? `<div class="card"><header><h2>${tit}</h2><p>${txt}</p></header><div class="body">${lst.map(x => `<p class="small"><b>${esc(x.cargo)}</b> (${x.nomes.length}): ${x.nomes.map(esc).join(', ')}</p>`).join('')}</div></div>` : '');
  return band + quadro
    + alerta(det.semRegra, 'Cargos contados como Executante sem confirmação', 'O cargo da ficha não foi reconhecido. Corrija o cargo na ficha ou escolha a função em Medição › Configurar contrato.')
    + `<div class="card"><header><h2>Quem está em cada função</h2><p>Toque na função para ver as pessoas e a área</p></header><div class="body">${nomes || '<div class="empty">Ninguém.</div>'}</div></div>`
    + alerta(det.fora, 'Fora da medição', 'Cargos que o contrato não mede (Técnico de Processo, Almoxarife).');
}

acoes.expEsfun = () => {
  const { area, ct, det } = dados();
  const linhas = linhasExcel(det, ct.ok);
  const pes = [['Nome', 'Cargo na ficha', 'Função do contrato', 'Área', 'Regime', 'Presente hoje'], ...det.linhas.flatMap(l => l.pessoas.map(p => [p.nome, p.cargo, l.nome, AREA_S[p.area] || p.area, p.turno ? 'Turno' : 'ADM', p.presente ? 'Sim' : 'Não']))];
  const nome = (area === 'TODAS' ? SETS[SK].curto : AREA_S[area] || area).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, '-');
  baixarExcel(`efetivo-por-funcao-${nome}-${TODAY}`, [{ nome: 'Por função', linhas }, { nome: 'Pessoas', linhas: pes }]).catch(e => toast('Não foi possível exportar: ' + e.message));
};
