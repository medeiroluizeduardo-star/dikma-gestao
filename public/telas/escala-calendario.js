// Gestão › Efetivo e escala › Calendário do mês (29/12/2026): o efetivo completo e a escala de cada pessoa no mês,
// dia a dia, na mesma área em que ficam a Escala do mês (rotas), o Dimensionamento, o Balanço e o Por função.
// Uma linha por pessoa (agrupadas por rota, a equipe), um quadrinho por dia: D/N (turno de dia ou de noite), A
// (administrativo), F (folga da escala), FE (férias), AT/AF (atestado, afastamento), FT (falta), TR, HE...
// Tudo vem da mesma conta da Escala do dia (calc/presenca.js › sitDia): a ficha do colaborador manda na turma, na
// escala, na admissão, nas férias e no desligamento, então qualquer mudança no cadastro aparece aqui sozinha.
// Embaixo de cada área: quantos trabalham × quantos as rotas precisam em cada dia (Dimensionamento), com o dia em
// falta em vermelho. Toque no nome para ver os dados da pessoa e o resumo do mês.
import { AREA_S, AUSENTE, add, ddmm, monthLabel, pd } from '../contas/cal.js';
import { esc, title, framed } from '../nucleo/base.js';
import { COLABS, UI, areaScope, modsDe, ME } from '../nucleo/estado.js';
import { sitDia, turmaDe, regimeNome, periodoDe, escalaRota, fichaDe, SIT_NOME, escala } from '../calc/presenca.js';
import { rotasDa } from '../calc/atividades.js';
import { fatorRota } from '../contas/escala.js';
import { acoes } from '../nucleo/acoes.js';
import { indicadores, vazio } from '../ui/padrao.js';
import { formSheet, toast } from '../ui/janelas.js';
import { render, isMobile } from '../ui/shell.js';
import { baixarExcel } from '../ui/exportar.js';
import { I } from '../ui/icones.js';

const S = () => (UI.ecal ||= { rota: '', tur: '', q: '', so: '' });
const DSEM = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const semAc = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
const mesDe = () => (UI.mes && /^\d{4}-\d{2}$/.test(UI.mes) ? UI.mes : new Date().toISOString().slice(0, 7));
const diasDo = m => { const n = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0)).getUTCDate(); const l = []; for (let i = 1; i <= n; i++) l.push(`${m}-${String(i).padStart(2, '0')}`); return l; };
const segunda = dt => { const d = pd(dt); return add(dt, -((d.getDay() + 6) % 7)); };

// O quadrinho do dia: { t: texto curto, c: classe da cor, n: nome por extenso }
const CLS = { F: 'cf', FE: 'cfe', AT: 'cat', AF: 'cat', ASO: 'cft', FT: 'cft', TR: 'ctr', ATR: 'cat', SA: 'cat', HE: 'che', DS: 'cds' };
export function celulaDia(c, dt) {
  const s = sitDia(c, dt);
  if (s.v === 'DS') return { t: '', c: 'cds', n: s.naoAdmitido ? 'Antes da admissão' : 'Desligado', fora: true };
  if (s.v === 'F') return { t: 'F', c: 'cf', n: 'Folga da escala', fora: true };
  if (s.v === 'FE') return { t: 'FE', c: 'cfe', n: 'Férias', fora: true, aus: 'FE' };
  if (s.v === 'P' || s.v === 'ATR' || s.v === 'SA') {
    const per = periodoDe(c, dt);
    const base = per === 'D' ? { t: 'D', c: 'cd', n: 'Turno de dia' } : per === 'N' ? { t: 'N', c: 'cn', n: 'Turno de noite' } : { t: 'A', c: 'ca', n: 'Administrativo' };
    return s.v === 'P' ? base : { ...base, c: base.c + ' par', n: `${base.n} · ${SIT_NOME[s.v] || s.v}` };
  }
  if (s.v === 'HE') return { t: 'HE', c: 'che', n: 'Hora extra' };
  const aus = AUSENTE.has(s.v);
  return { t: s.decl ? 'DC' : s.v, c: CLS[s.v] || (aus ? 'cat' : 'ca'), n: s.decl ? 'Declaração' : (SIT_NOME[s.v] || s.v), fora: aus, aus: aus ? s.v : '' };
}

// Necessário × disponível das rotas da área em cada dia (o mesmo do Dimensionamento). Semana sem programação gerada
// usa a da semana atual no mesmo dia da semana (como o "onde vai faltar gente" dos próximos 30 dias).
function necDoMes(area, dias) {
  const out = new Map(dias.map(d => [d, { disp: 0, nec: 0, prog: false }]));
  const hoje = new Date().toISOString().slice(0, 10); const ini0 = segunda(hoje);
  for (const r of rotasDa(area)) {
    if (r.rota === 'GESTÃO' || !(r.carga > 0)) continue;
    const base = escalaRota(r, ini0); const fator = fatorRota(base.cs, escala().regimes);
    for (let ini = segunda(dias[0]); ini <= dias[dias.length - 1]; ini = add(ini, 7)) {
      const e = escalaRota(r, ini);
      e.days.forEach((d, k) => {
        const dt = add(ini, k); const o = out.get(dt); if (!o) return;
        const prog = d.prog > 0 ? d.prog : base.days[k].prog;
        const nec = d.prog > 0 ? d.nec : Math.ceil(r.ef * prog / r.carga * fator);
        if (prog > 0) { o.nec += nec; o.prog = true; }
        o.disp += d.disp;
      });
    }
  }
  return out;
}

const turmaTxt = t => (t ? 'Turma ' + t : 'Adm.');
let ULT = { linhas: [], dias: [], mes: '' };

export function vCalendario() {
  const u = S(); const mes = mesDe(); const dias = diasDo(mes); const area = areaScope();
  const hoje = new Date().toISOString().slice(0, 10);
  const doMes = COLABS.filter(c => (area === 'TODAS' || c.area === area));
  // Quem está na empresa em algum dia do mês (admissão e desligamento pela ficha).
  const ativos = doMes.filter(c => dias.some(d => sitDia(c, d).v !== 'DS'));
  const rotas = [...new Set(ativos.map(c => c.rota || 'Sem rota'))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  if (u.rota && !rotas.includes(u.rota)) u.rota = '';
  const turmas = [...new Set(ativos.map(c => turmaDe(c, dias[0]) || ''))].sort();
  if (u.tur && !turmas.includes(u.tur === '-' ? '' : u.tur)) u.tur = '';
  const q = semAc(u.q).trim(); const qn = String(u.q || '').replace(/\D/g, '');
  const linhas = ativos.filter(c => (!u.rota || (c.rota || 'Sem rota') === u.rota) && (!u.tur || (turmaDe(c, dias[0]) || '-') === u.tur)
    && (!q || semAc(c.nome).includes(q) || (qn && String(c.mat || '').includes(qn))))
    .map(c => ({ c, cel: dias.map(d => celulaDia(c, d)) }))
    .filter(l => !u.so || (u.so === 'fe' ? l.cel.some(x => x.aus === 'FE') : l.cel.some(x => x.aus && x.aus !== 'FE')))
    .sort((a, b) => String(a.c.area).localeCompare(String(b.c.area)) || String(a.c.rota || '').localeCompare(String(b.c.rota || '')) || String(a.c.nome).localeCompare(String(b.c.nome)));
  ULT = { linhas, dias, mes };

  // Números do mês (de todos os filtrados)
  const trab = dias.map((d, k) => linhas.filter(l => !l.cel[k].fora).length);
  const passou = dias.filter(d => d <= hoje).length;
  const nFer = linhas.filter(l => l.cel.some(x => x.aus === 'FE')).length;
  const nAus = linhas.filter(l => l.cel.some(x => x.aus && x.aus !== 'FE')).length;
  const areas = area === 'TODAS' ? [...new Set(linhas.map(l => l.c.area))] : [area];
  const necPorArea = new Map(areas.map(a => [a, necDoMes(a, dias)]));
  const semFiltro = !u.rota && !u.tur && !q && !u.so;
  let piorDia = null;
  if (semFiltro) for (const d of dias) { let disp = 0, nec = 0; for (const a of areas) { const o = necPorArea.get(a).get(d); disp += o.disp; nec += o.nec; } if (nec && (!piorDia || disp - nec < piorDia.dif)) piorDia = { d, dif: disp - nec, disp, nec }; }
  const media = Math.round(trab.reduce((n, x) => n + x, 0) / (dias.length || 1));
  const topo = indicadores([
    { rotulo: 'Efetivo no mês', valor: String(linhas.length), variacao: `<span class="p-ind-var neutro">${media} trabalham por dia, em média</span>` },
    { rotulo: 'Com férias no mês', valor: String(nFer) },
    { rotulo: 'Com afastamento, atestado ou falta', valor: String(nAus), situacao: nAus ? 'atencao' : 'ok' },
    semFiltro && piorDia ? { rotulo: 'Dia mais apertado', valor: `${ddmm(piorDia.d)} · ${piorDia.disp}/${piorDia.nec}`, situacao: piorDia.dif < 0 ? 'critico' : 'ok' } : null].filter(Boolean));

  const filtros = `<div class="card"><div class="body"><div class="p-form co-filtros ecal-f">
    <label class="p-campo co-busca"><span>Colaborador</span><input type="search" id="ecalQ" placeholder="Nome ou matrícula" value="${esc(u.q)}"></label>
    <label class="p-campo"><span>Rota (equipe)</span><select id="ecalRota"><option value="">Todas</option>${rotas.map(r => `<option value="${esc(r)}" ${u.rota === r ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select></label>
    <label class="p-campo"><span>Turma</span><select id="ecalTur"><option value="">Todas</option>${turmas.map(t => `<option value="${esc(t || '-')}" ${u.tur === (t || '-') ? 'selected' : ''}>${esc(turmaTxt(t))}</option>`).join('')}</select></label>
    <label class="p-campo"><span>Mostrar</span><select id="ecalSo"><option value="">Todos</option><option value="fe" ${u.so === 'fe' ? 'selected' : ''}>Só quem tem férias</option><option value="aus" ${u.so === 'aus' ? 'selected' : ''}>Só com afastamento, atestado ou falta</option></select></label>
    ${!framed ? `<button type="button" class="btn sm ghost" data-act="ecalXls">${I.dl} Excel</button>` : ''}</div>
</div></div>`;
  const legenda = `<div class="ecal-leg" aria-label="O que quer dizer cada letra"><span><i class="ecal-c cd">D</i>Turno de dia</span><span><i class="ecal-c cn">N</i>Turno de noite</span><span><i class="ecal-c ca">A</i>Administrativo</span><span><i class="ecal-c cf">F</i>Folga</span><span><i class="ecal-c cfe">FE</i>Férias</span><span><i class="ecal-c cat">AT</i>Atestado ou afastamento</span><span><i class="ecal-c cft">FT</i>Falta</span><span><i class="ecal-c che">HE</i>Hora extra</span><span><i class="ecal-c ca par">A</i>Atraso ou saída antes</span></div>`;
  if (!linhas.length) return topo + filtros + vazio('Ninguém com esses filtros', 'Troque a área, a rota, a turma ou apague a busca.');

  const wd = d => pd(d).getDay();
  // Classes de cada coluna do dia: fim de semana, hoje e o começo da semana (segunda, com um respiro à esquerda).
  const colCls = d => `${[0, 6].includes(wd(d)) ? ' fds' : ''}${d === hoje ? ' hoje' : ''}${wd(d) === 1 && d !== dias[0] ? ' sem1' : ''}`;
  // Cabeçalho dos dias, repetido no começo de cada área (fica perto das linhas na rolagem).
  const cab = rot => `<div class="ecal-l ecal-cab" aria-hidden="true"><span class="ecal-n">${esc(rot)}</span>${dias.map(d => `<span class="ecal-d${colCls(d)}"><b>${+d.slice(8)}</b><small>${DSEM[wd(d)]}</small></span>`).join('')}</div>`;
  const qtd = (n, um, varios) => `<span class="ecal-qt">${n} ${n === 1 ? um : varios}</span>`;
  const LIM = isMobile() ? 150 : 400; let n = 0;
  let corpo = '', grp = '';
  for (const a of areas) {
    const ls = linhas.filter(l => l.c.area === a); if (!ls.length) continue;
    corpo += `<div class="ecal-area"><b>${esc(AREA_S[a] || a)}</b>${qtd(ls.length, 'pessoa', 'pessoas')}</div>${cab(monthLabel(mes))}`; grp = '';
    for (const l of ls) {
      if (n++ >= LIM) break;
      const r = l.c.rota || 'Sem rota';
      if (r !== grp) { grp = r; corpo += `<div class="ecal-rota"><span>${esc(r)}</span>${qtd(ls.filter(x => (x.c.rota || 'Sem rota') === r).length, 'pessoa', 'pessoas')}</div>`; }
      const t = turmaDe(l.c, dias[0]);
      const info = [t ? 'Turma ' + t : 'Administrativo', l.c.funcao ? title(l.c.funcao) : ''].filter(Boolean).join(' · ');
      corpo += `<div class="ecal-l"><span class="ecal-n" title="${esc(title(l.c.nome))} · ${esc(info)}"><button type="button" class="btn ghost link" data-act="ecalPessoa" data-id="${esc(l.c.id)}">${esc(title(l.c.nome))}</button><small>${esc(info)}</small></span>${l.cel.map((x, k) => `<span class="ecal-c ${x.c}${colCls(dias[k])}" title="${esc(title(l.c.nome))} · ${ddmm(dias[k])} · ${esc(x.n)}">${esc(x.t)}</span>`).join('')}</div>`;
    }
    // Disponibilidade da área no dia (sem filtros: o quadro inteiro)
    if (semFiltro) {
      const nm = necPorArea.get(a);
      const tem = dias.some(d => nm.get(d).prog);
      corpo += `<div class="ecal-l ecal-tot"><span class="ecal-n">Trabalham no dia</span>${dias.map((d, k) => `<span class="ecal-d${colCls(d)}">${ls.filter(l => !l.cel[k].fora).length}</span>`).join('')}</div>`;
      if (tem) corpo += `<div class="ecal-l ecal-tot"><span class="ecal-n">Disponíveis / necessário<small>nas rotas da área</small></span>${dias.map(d => { const o = nm.get(d); return `<span class="ecal-d${colCls(d)}${o.prog && o.disp < o.nec ? ' falta' : ''}" title="${ddmm(d)}: ${o.disp} disponíveis nas rotas, ${o.nec} necessários">${o.prog ? `${o.disp}<small>${o.nec}</small>` : ''}</span>`; }).join('')}</div>`;
    }
  }
  const mais = n > LIM ? `<p class="muted small">Mostrando ${LIM} pessoas. Use a rota, a turma ou a busca para ver as outras.</p>` : '';
  const leg2 = semFiltro ? '<p class="muted small m0">Embaixo de cada área: quantos trabalham no dia e, nas rotas, disponíveis em cima e necessários embaixo (vermelho = falta gente). Dias futuros seguem a escala da ficha e as férias marcadas.</p>' : '<p class="muted small m0">Com filtro, as linhas de disponível × necessário da área ficam escondidas (elas contam a área inteira).</p>';
  return `${topo}${filtros}<div class="card"><header><h2>Escala de ${esc(monthLabel(mes))}</h2><p>${linhas.length} ${linhas.length === 1 ? 'pessoa' : 'pessoas'} · toque no nome para ver os dados</p></header><div class="body ecal-corpo">${legenda}<div class="ecal-rol"><div class="ecal" style="--nd:${dias.length}">${corpo}</div></div>${mais}${leg2}</div></div>`;
}

// Dados da pessoa e o resumo do mês (dias de trabalho, folgas, férias e ausências).
acoes.ecalPessoa = (t, d) => {
  const l = ULT.linhas.find(x => x.c.id === d.id); if (!l) return;
  const c = l.c; const f = fichaDe(c) || {};
  const cont = {}; l.cel.forEach(x => { const k = x.fora ? (x.aus || x.t || 'Fora') : 'Trabalho'; cont[k] = (cont[k] || 0) + 1; });
  const nomeK = { Trabalho: 'Dias de trabalho', F: 'Folgas', FE: 'Férias' };
  const lin = (r, v) => (v ? `<div class="ecal-pr"><span>${esc(r)}</span><b>${v}</b></div>` : '');
  const dBR = s => (s ? `${String(s).slice(8, 10)}/${String(s).slice(5, 7)}/${String(s).slice(0, 4)}` : '');
  const rhOk = !!c.mat && modsDe(ME).includes('rh');
  const corpo = `${lin('Matrícula Dikma', esc(c.mat || ''))}${lin('Função', esc(title(c.funcao || f.funcao || '')))}${lin('Área', esc(AREA_S[c.area] || c.area || ''))}${lin('Rota (equipe)', esc(c.rota || ''))}
    ${lin('Escala', esc(regimeNome(c, ULT.dias[0])))}${lin('Turma', esc(turmaDe(c, ULT.dias[0]) || 'Administrativo'))}${lin('Admissão', dBR(f.adm))}${f.dem ? lin('Desligamento', dBR(f.dem)) : ''}
    <h4 class="p-t3">${esc(monthLabel(ULT.mes))}</h4>${Object.entries(cont).sort((a, b) => b[1] - a[1]).map(([k, v]) => lin(nomeK[k] || SIT_NOME[k] || k, String(v))).join('')}
    <p class="muted small m0">A turma, a escala, a admissão e as férias vêm da ficha (RH › Colaboradores): mudou lá, muda aqui.</p>`;
  if (rhOk) formSheet(title(c.nome), 'Dados do colaborador', corpo, 'Abrir a ficha', async () => { setTimeout(() => acoes.irCadastro(null, { mat: c.mat }), 0); }, { cancelarTxt: 'Fechar' });
  else formSheet(title(c.nome), 'Dados do colaborador', corpo, 'Fechar', async () => {}, { cancelarTxt: 'Voltar' });
};
acoes.ecalXls = () => {
  const { linhas, dias, mes } = ULT;
  const cab = ['Matrícula', 'Nome', 'Área', 'Rota', 'Turma', 'Função', ...dias.map(d => d.slice(8, 10) + '/' + d.slice(5, 7))];
  const ls = linhas.map(l => [l.c.mat || '', title(l.c.nome), AREA_S[l.c.area] || l.c.area, l.c.rota || '', turmaDe(l.c, dias[0]) || 'ADM', title(l.c.funcao || ''), ...l.cel.map(x => x.t)]);
  baixarExcel(`escala-${mes}`, [{ nome: monthLabel(mes).replace(/\//g, '-'), linhas: [cab, ...ls] }]).then(() => toast('Planilha baixada')).catch(e => toast('Não foi possível exportar: ' + e.message));
};
const repinta = (id, fn) => { const pos = /** @type {HTMLInputElement} */ (document.getElementById(id)); fn(); render(); const n = /** @type {HTMLInputElement} */ (document.getElementById(id)); if (n && pos && id === 'ecalQ') { n.focus(); const p = n.value.length; n.setSelectionRange(p, p); } };
let tQ = 0;
document.addEventListener('input', e => { const t = /** @type {HTMLInputElement} */ (e.target); if (!t || t.id !== 'ecalQ') return; S().q = t.value; clearTimeout(tQ); tQ = setTimeout(() => repinta('ecalQ', () => {}), 250); });
document.addEventListener('change', e => {
  const t = /** @type {HTMLSelectElement} */ (e.target); if (!t) return;
  if (t.id === 'ecalRota') { S().rota = t.value; render(); }
  if (t.id === 'ecalTur') { S().tur = t.value; render(); }
  if (t.id === 'ecalSo') { S().so = t.value; render(); }
});
