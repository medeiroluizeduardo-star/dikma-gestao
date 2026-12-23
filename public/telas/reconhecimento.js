// Gestão › Reconhecimento: pontos de cada colaborador no mês da folha (16 a 15), com o pódio dos 3 primeiros, o extrato
// de cada pessoa (de onde veio cada ponto) e os destaques lançados pelo supervisor ou indicados pelo líder.
// Quem vê: administrador e Gestão (Gestor, Coordenador, Supervisor e Líder; supervisor e líder só as áreas deles).
// As contas ficam em contas/reconhecimento.js; os destaques, em reconh/{id} (nucleo/data.js › recWatch).
// O resto é lido do que o sistema já tem, do conjunto aberto (Pátio, Bateria ou Sinter): Escala do dia, semanas do
// Apontar (execução e melhorias), Segurança (se a pessoa tem acesso) e Fichas de acompanhamento (se tem as Fichas).
import { PONTOS, COMO_PONTUA, TIPOS_DESTAQUE, DESC_MAX, DESEMPATE, SELOS, competenciaDe, compMais, limitesComp, mesesDaComp, nomeComp, execPorRota, pontosPessoa, ranking, selo, resumoTopo, podioDe, iniciais, relatorioExcel, idFech, podeFecharComp, fechaFolha, congelar, descongelar, premiados, historicoPessoa, destaqueDoAno, conferirDestaque, confirmaDestaque, apagaQualquer,
  faltasDe, proximoSelo, distribSelos, origemPontos, porArea, porCargo, atencao, posicoesAnteriores, posNaArea, diasParaFechar,
  donosSeg, ocorrDaPessoa, REG_AUTO, REG_MAX, regulamentoPadrao, regulamentoDe, conferirRegulamento, editaRegulamento } from '../contas/reconhecimento.js';
import { CODIGOS } from '../contas/situacao.js';
import { evvValidos, partesEvv } from '../contas/cartao-seg.js';
import { melhoriasDoPeriodo } from '../contas/melhorias.js';
import { AREA_S, SETS, foraDaCoqueria } from '../contas/cal.js';
import { sitDia, desligadoDe } from '../calc/presenca.js';
import { diasDe } from '../calc/atividades.js';
import { etiqueta, tabela, vazio, carregando, recolhido, indicadores, variacao, dados, tendencia } from '../ui/padrao.js';
import { DB, TODAY, esc, title } from '../nucleo/base.js';
import { ME, UI, SK, AREAS, PL, COLABS, DATAV, isAdmin, perfil, myAreas, temFichas, salvarUI } from '../nucleo/estado.js';
import { acoes } from '../nucleo/acoes.js';
import { I } from '../ui/icones.js';
import { formSheet, toast } from '../ui/janelas.js';
import { render } from '../ui/shell.js';

const COMP_HOJE = competenciaDe(TODAY);
const U = () => (UI.rc ||= { comp: COMP_HOJE, area: '', cargo: '', q: '', ver: '', aba: 'painel' });
const meuP = () => (isAdmin() ? 'admin' : perfil('gestao'));
const nomeArea = a => AREA_S[a] || title(a || '');
const ddmm = d => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}` : '');
const pts = n => `${n > 0 ? '+' : ''}${n}`;
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
const MEDALHA = ['', '🥇', '🥈', '🥉'];

// Áreas que a pessoa acompanha: gestor, coordenador e administrador, todas; supervisor e líder, as dele.
const todas = () => ['admin', 'gestor', 'coordenador'].includes(meuP());
const minhasAreas = () => (todas() ? AREAS : myAreas('gestao'));
function pessoasVisiveis(ini) {
  const as = minhasAreas();
  return COLABS.filter(c => c && c.id && !foraDaCoqueria(c.area) && (todas() || as.includes(c.area)))
    .filter(c => { const d = desligadoDe(c); return !d || d >= ini; });
}

/* ---------- dados do mês da folha ---------- */
// null enquanto a Escala do dia / semanas dos 2 meses não chegaram.
function prontoMeses(comp) {
  const st = DB.dados(SK); if (!st) return false;
  const ms = mesesDaComp(comp);
  if (DB.watchMonthsDe) DB.watchMonthsDe(SK, ms);
  return DB.isMock || ms.every(m => st.monthsLoaded && st.monthsLoaded.has(m));
}
function destaques(comp) {
  if (DB.recWatch) DB.recWatch(comp, SK);
  return (DB.cache.rec || {})[comp + '|' + SK] || null;
}
// Segurança: só quem tem acesso (a escuta já existe para quem tem o módulo); null = sem acesso.
function segDoPeriodo(comp, ini, fim) {
  const s = DB.cache.seg; if (!s || !s.on) return null;
  if (DB.segWatch) DB.segWatch(mesesDaComp(comp));
  // Qualquer conjunto: o registro é da pessoa (matrícula ou nome), não do lugar onde foi feito.
  const dentro = r => r && r.data >= ini && r.data <= fim;
  const linha = (r, tipo) => ({ mat: r.mat != null ? String(r.mat) : '', resp: r.resp || '', comunic: r.comunic || '', porNome: r.porNome || '', orig: r.orig || '', dt: r.data, tipo, conj: r.conj || '', area: r.area || '' });
  return [
    ...(s.inter || []).filter(dentro).map(r => linha(r, 'Interação')),
    // anomalia que saiu de uma inspeção já conta pela inspeção
    ...(s.anom || []).filter(r => dentro(r) && !r.insp).map(r => linha(r, 'Anomalia')),
    ...(s.insp || []).filter(dentro).map(r => linha(r, 'Inspeção')),
    ...(s.cartao || []).filter(r => dentro(r) && r.status === 'validado').map(r => linha(r, 'Cartão Amarelo'))
  ];
}
// "Eu vi você fazendo certo" (Cartão de Segurança) confirmados no período, sem repetir a dupla: um registro para quem
// recebeu (rec) e outro para quem deu (deu), no formato que donosSeg entende (mat + resp). null = sem a Segurança.
function evvDoPeriodo(ini, fim) {
  const s = DB.cache.seg; if (!s || !s.on) return null;
  const l = evvValidos((s.cart || []).filter(r => r && r.data >= ini && r.data <= fim));
  const rec = [], deu = [];
  for (const r of l) { const { de, para } = partesEvv(r); rec.push({ mat: para.mat || '', resp: para.nome || '', dt: r.data, cat: r.cat || '', de: title(de.nome || '') }); if (de.nome) deu.push({ mat: de.mat || '', resp: de.nome, dt: r.data, para: title(para.nome || '') }); }
  return { rec, deu };
}
// Ocorrências das Fichas de acompanhamento; null = sem as Fichas.
function ocorrDoPeriodo(ini, fim) {
  if (!temFichas(ME) || !DB.cache.g || !DB.cache.g.loaded) return null;
  return (DB.cache.g.ocorr || []).filter(o => o && o.data >= ini && o.data <= fim);
}

// Folha fechada do mês: undefined enquanto carrega, null se aberta.
function fechDoc(comp) {
  if (DB.recFechWatch) DB.recFechWatch(SK);
  const c = (DB.cache.recF || {})[SK]; if (!c || !c.loaded) return undefined;
  return c.d[idFech(SK, comp)] || null;
}
const fechados = () => Object.values(((DB.cache.recF || {})[SK] || { d: {} }).d || {});
let FECHADA = false;
// Folha anterior fechada (para comparar): só as áreas que a pessoa acompanha.
function folhaAnterior(comp) {
  const f = fechados().find(x => x && x.comp === compMais(comp, -1)); if (!f) return null;
  const as = minhasAreas();
  return { ...f, rk: (f.rk || []).filter(x => todas() || as.includes(x.area)) };
}
const MEMO = { ch: null, rec: null, v: null };
function calcular(comp) {
  const { ini, fim } = limitesComp(comp); const ate = fim < TODAY ? fim : TODAY;
  const rec = destaques(comp); const fech = fechDoc(comp);
  if (!rec || fech === undefined) return null;
  if (fech) {
    const as = minhasAreas();
    const fn = new Map(COLABS.filter(c => c && c.id).map(c => [String(c.id), c.funcao || '']));
    const lista = (fech.rk || []).filter(x => todas() || as.includes(x.area)).map(x => descongelar({ ...x, func: x.func || fn.get(String(x.cid)) || '' }));
    return { ini, fim, ate: fim, lista: ranking(lista), dest: Object.values(rec.d || {}), fontes: { seg: true, fichas: true }, fech };
  }
  if (!prontoMeses(comp)) return null;
  const desde = maisD(ini, -6);
  const docs = Object.values(DB.cache.semanas || {}).filter(w => w && w.ini && w.ini <= ate && w.ini >= desde);
  const seg = segDoPeriodo(comp, ini, ate); const oc = ocorrDoPeriodo(ini, ate);
  const ch = [comp, SK, DATAV, DB.cache.seg && DB.cache.seg.v, DB.cache.gVersao, docs.length, COLABS.length, !!seg, !!oc].join('|');
  if (MEMO.ch === ch && MEMO.rec === rec.d) return MEMO.v;
  // execução por rota (área|rota) e melhorias por colaborador (campo "quem fez")
  const linhas = [];
  for (const w of docs) {
    const dias = diasDe(w);
    for (let i = 0; i < (w.ids || []).length; i++) {
      const p = PL.get(w.ids[i]); if (!p || !p.rota) continue;
      for (let k = 0; k < 7; k++) { const dt = dias[k]; if (dt < ini || dt > ate) continue; linhas.push({ area: w.area, rota: p.rota, dt, c: w.d[i][k] }); }
    }
  }
  const exec = execPorRota(linhas);
  const mlPor = new Map();
  for (const x of melhoriasDoPeriodo(docs, ini, ate)) for (const cid of (x.v && x.v.q) || []) { const l = mlPor.get(String(cid)) || []; l.push({ dt: x.dt, t: x.v.t }); mlPor.set(String(cid), l); }
  const dest = Object.values(rec.d || {});
  const dias = []; for (let d = ini; d <= ate; d = mais1(d)) dias.push(d);
  // donos dos registros da Segurança entre as pessoas do conjunto (nome abreviado só vale se for de uma pessoa só)
  const donos = seg ? donosSeg(seg, COLABS) : null;
  const ev = evvDoPeriodo(ini, ate); const evR = ev ? donosSeg(ev.rec, COLABS).por : null, evD = ev ? donosSeg(ev.deu, COLABS).por : null;
  const lista = pessoasVisiveis(ini).map(c => {
    const ds = dias.map(dt => { const v = sitDia(c, dt).v; return { dt, v, jus: v === 'FT' ? (DB.sitInfo(c.id + '|' + dt, SK) || {}).jus : null }; });
    const mat = c.mat != null && c.mat !== '' ? String(c.mat) : '';
    const r = pontosPessoa({
      dias: ds,
      exec: exec.get(c.area + '|' + (c.rota || '')) || null,
      melhorias: mlPor.get(String(c.id)) || [],
      seg: donos ? donos.por.get(String(c.id)) || [] : null,
      ocorr: oc ? ocorrDaPessoa(oc, c) : null,
      destaques: dest.filter(d => d.cid === String(c.id)),
      evv: ev ? { rec: evR.get(String(c.id)) || [], deu: evD.get(String(c.id)) || [] } : null
    });
    return { c, nome: title(c.nome || ''), area: c.area, rota: c.rota || '', func: c.funcao || '', mat, ...r };
  });
  const v = { ini, fim, ate, lista: ranking(lista), dest, fontes: { seg: !!seg, fichas: !!oc }, segSemDono: donos ? donos.semDono.filter(r => !r.conj || r.conj === SK) : [] };
  MEMO.ch = ch; MEMO.rec = rec.d; MEMO.v = v;
  return v;
}
const maisD = (d, n) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const mais1 = d => maisD(d, 1);

/* ---------- desenho ---------- */
const seloTag = t => { const x = selo(t); return x ? `<span class="rc-selo ${x.k}">${esc(x.t)}</span>` : ''; };
function cartoes(r) {
  const c = (rot, v, sub, cls = '') => `<div class="p-ind md-card ${cls}"><span class="p-ind-rot">${esc(rot)}</span><span class="p-ind-v">${v}</span><span class="p-ind-pe">${esc(sub)}</span></div>`;
  return `<div class="md-cards">${[
    c('Participantes', r.participantes, 'no ranking desta folha'),
    c('Média de pontos', r.media, 'por pessoa'),
    c('Com selo', r.comSelo, 'Ouro, Prata ou Bronze'),
    c('Destaques', r.destaques, r.aConfirmar ? `${r.aConfirmar} aguardando o supervisor` : 'confirmados', r.aConfirmar ? 'atencao' : '')
  ].join('')}</div>`;
}
// Pódio: 1º no centro e mais alto, 2º à esquerda, 3º à direita (no celular, um embaixo do outro, na ordem).
function podio(top) {
  if (!top.length) return '';
  const card = x => `<button type="button" class="rc-pod p${Math.min(x.pos, 3)}" data-act="rcVer" data-id="${esc(x.c.id)}"><span class="rc-av" aria-hidden="true">${esc(iniciais(x.nome))}<i>${MEDALHA[x.pos] || ''}</i></span><span class="rc-lug">${x.pos}º lugar</span><b>${esc(x.nome)}</b><small>${esc(nomeArea(x.area))}${x.rota ? ' · ' + esc(x.rota) : ''}</small><span class="rc-pts">${x.total} <small>pts</small></span>${seloTag(x.total)}</button>`;
  const ordem = top.length === 3 ? [top[1], top[0], top[2]] : top;
  return `<div class="rc-podio${top.length === 3 ? ' tres' : ''}">${ordem.map(card).join('')}</div>`;
}
/* ---------- Painel da folha ---------- */
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
function barras(itens, max) {
  const m = max || Math.max(1, ...itens.map(i => Math.abs(i.v)));
  return `<div class="rc-barras">${itens.map(i => `<div class="rc-bar-l"><span class="rc-bar-t">${esc(i.t)}${i.sub ? `<small>${esc(i.sub)}</small>` : ''}</span><span class="rc-bar"><i class="${i.cls || ''}" style="width:${Math.max(2, Math.round((Math.abs(i.v) / m) * 100))}%"></i></span><b class="rc-bar-v ${i.v < 0 ? 'neg' : ''}">${esc(i.txt != null ? i.txt : String(i.v))}</b></div>`).join('')}</div>`;
}
function statusFolha(D) {
  const u = U();
  if (D.fech) return `Folha fechada em ${ddmm(String(D.fech.fechEm || '').slice(0, 10))}: ranking congelado.`;
  const f = diasParaFechar(u.comp, TODAY);
  if (f == null) return `A folha terminou em ${ddmm(D.fim)} e ainda não foi fechada.`;
  return `Parcial até ${ddmm(D.ate)} · ${f === 0 ? 'último dia da folha' : `faltam ${f} dia${f > 1 ? 's' : ''} para terminar (${ddmm(D.fim)})`}.`;
}
function vPainel(D) {
  const u = U(); const rk = ranking(D.lista.map(x => ({ ...x })));
  let h = `<p class="ic-placar">${esc(nomeComp(u.comp))}. ${esc(statusFolha(D))}</p>`;
  if (!rk.length) return h + vazio('Ninguém para mostrar', 'Não há colaboradores nas áreas que você acompanha.');
  const ant = folhaAnterior(u.comp); const ra = ant ? ant.rk : null;
  const media = l => (l.length ? Math.round(l.reduce((s, x) => s + x.total, 0) / l.length) : 0);
  const comSelo = l => l.filter(x => selo(x.total)).length;
  const semF = l => pct(l.filter(x => !faltasDe(x)).length, l.length);
  const dest = D.dest.filter(d => todas() || minhasAreas().includes(d.area));
  const nOk = dest.filter(d => d.st === 'ok').length, nInd = dest.filter(d => d.st === 'indicado').length;
  h += indicadores([
    { rotulo: 'Média de pontos', valor: media(rk), unidade: ' pts', variacao: ra && ra.length ? variacao(media(rk), media(ra)) : '' },
    { rotulo: 'Com selo', valor: comSelo(rk), unidade: ` de ${rk.length}`, variacao: ra && ra.length ? variacao(comSelo(rk), comSelo(ra)) : '' },
    { rotulo: 'Sem nenhuma falta', valor: semF(rk), unidade: '%', variacao: ra && ra.length ? variacao(semF(rk), semF(ra), { unidade: ' p.p.' }) : '', situacao: semF(rk) >= 90 ? 'ok' : semF(rk) >= 75 ? 'atencao' : 'critico' },
    { rotulo: 'Destaques confirmados', valor: nOk, unidade: '', variacao: nInd ? etiqueta(`${nInd} a confirmar`, 'atencao') : '', situacao: nInd ? 'atencao' : '' }
  ]);
  h += `<p class="muted small">${ra && ra.length ? `Setas: comparação com a ${esc(nomeComp(ant.comp).replace(/ \(.*$/, '').replace(/^Folha/, 'folha'))} (fechada).` : 'A comparação com o mês anterior aparece quando a folha anterior estiver fechada.'}</p>`;
  // selos e origem dos pontos
  const ds = distribSelos(rk);
  const selosH = barras([['ouro', 'Ouro', '60 pontos ou mais'], ['prata', 'Prata', '40 a 59'], ['bronze', 'Bronze', '20 a 39'], ['sem', 'Sem selo', 'menos de 20']].map(([k, t, sub]) => ({ t, sub, v: ds[k], txt: `${ds[k]} · ${pct(ds[k], rk.length)}%`, cls: 'rc-c-' + k })), rk.length);
  const or = origemPontos(rk);
  const orH = or.length ? barras(or.map(o => ({ t: o.t, sub: `${o.n} pessoa${o.n > 1 ? 's' : ''}`, v: o.p, txt: pts(o.p), cls: o.p < 0 ? 'rc-c-neg' : '' }))) : '<p class="muted small">Nenhum ponto ainda.</p>';
  h += `<div class="rc-grid"><section class="card"><header><h2>Selos</h2><p>Quantas pessoas em cada faixa</p></header><div class="body">${selosH}</div></section>
    <section class="card"><header><h2>De onde vêm os pontos</h2><p>Soma de todos, por critério${D.fech ? ' (folha fechada: por grupo)' : ''}</p></header><div class="body">${orH}</div></section></div>`;
  // por área
  const pa = porArea(rk);
  h += `<h3 class="rc-tit">Resumo por área</h3>` + tabela([{ t: 'Área' }, { t: 'Pessoas', n: true }, { t: 'Média', n: true }, { t: 'Com selo', n: true }, { t: 'Sem falta', n: true }, { t: '1º da área' }],
    pa.map(a => [`<b>${esc(nomeArea(a.area))}</b>`, a.n, `<b class="mono">${a.media}</b>`, `${a.comSelo} <span class="muted small">${pct(a.comSelo, a.n)}%</span>`, `${pct(a.semFalta, a.n)}%`,
      a.top ? `<button type="button" class="rc-lnk" data-act="rcVer" data-id="${esc(a.top.c.id)}"><b>${esc(a.top.nome)}</b></button> <span class="muted small">${a.top.total} pts</span>` : '<span class="muted">—</span>']), { rotulo: 'Resumo por área' });
  // por cargo
  const pc = porCargo(rk);
  if (pc.length > 1) h += `<h3 class="rc-tit">Classificação por cargo</h3><p class="muted small m0">Toque no cargo para ver o ranking só dele.</p>` + tabela([{ t: 'Cargo' }, { t: 'Pessoas', n: true }, { t: 'Média', n: true }, { t: 'Com selo', n: true }, { t: 'Sem falta', n: true }, { t: '1º do cargo' }],
    pc.map(a => [`<button type="button" class="rc-lnk" data-act="rcCargoVer" data-v="${esc(a.cargo === 'Sem função' ? '-' : a.cargo)}"><b>${esc(a.cargo === 'Sem função' ? a.cargo : title(a.cargo))}</b></button>`, a.n, `<b class="mono">${a.media}</b>`, `${a.comSelo} <span class="muted small">${pct(a.comSelo, a.n)}%</span>`, `${pct(a.semFalta, a.n)}%`,
      a.top ? `<button type="button" class="rc-lnk" data-act="rcVer" data-id="${esc(a.top.c.id)}"><b>${esc(a.top.nome)}</b></button> <span class="muted small">${a.top.total} pts</span>` : '<span class="muted">—</span>']), { rotulo: 'Classificação por cargo' });
  // atenção
  const at = atencao(rk);
  h += `<h3 class="rc-tit">Precisa de conversa${at.length ? ` · ${at.length}` : ''}</h3>`;
  h += at.length ? `<p class="muted small m0">Falta sem justificativa, advertência ou saldo negativo nesta folha. Toque no nome para ver o extrato.</p>` + tabela([{ t: 'Colaborador' }, { t: 'Motivo' }, { t: 'Pontos', n: true }],
    at.slice(0, 20).map(({ x, mot }) => [`<button type="button" class="rc-lnk" data-act="rcVer" data-id="${esc(x.c.id)}"><b>${esc(x.nome)}</b></button><br><span class="muted small">${esc(nomeArea(x.area))}${x.rota ? ' · ' + esc(x.rota) : ''}</span>`, esc(mot), `<b class="rc-n ${x.total < 0 ? 'neg' : ''}">${x.total}</b>`]), { rotulo: 'Precisa de conversa' })
    + (at.length > 20 ? `<p class="muted small">E mais ${at.length - 20}. O Excel traz todos.</p>` : '')
    : `<p class="muted small">${D.fech ? 'Na folha fechada o detalhe das faltas não fica guardado.' : 'Ninguém com falta sem justificativa ou advertência nesta folha.'}</p>`;
  // próximos passos
  const passos = [];
  if (nInd && !FECHADA) passos.push(`<li>${nInd} destaque${nInd > 1 ? 's' : ''} indicado${nInd > 1 ? 's' : ''} pelo líder aguardando ${confirmaDestaque(meuP()) ? 'a sua confirmação' : 'o supervisor'}. <button type="button" class="rc-lnk" data-act="rcAba" data-v="destaques">Ver destaques</button></li>`);
  if (!D.fech && podeFecharComp(u.comp, TODAY)) passos.push(`<li>A folha terminou: ${fechaFolha(meuP()) ? 'confira e feche para liberar certificados e mural.' : 'o coordenador fecha para liberar certificados e mural.'}</li>`);
  if (!D.fech && !podeFecharComp(u.comp, TODAY)) { const quase = rk.filter(x => { const p = proximoSelo(x.total); return p && p.falta <= 10 && x.total > 0; }).length; if (quase) passos.push(`<li>${quase} pessoa${quase > 1 ? 's estão' : ' está'} a até 10 pontos do próximo selo.</li>`); }
  // registros da Segurança que não acharam ninguém do cadastro (nome ou matrícula diferente da ficha)
  const sd = D.segSemDono || [];
  if (sd.length) {
    h += `<h3 class="rc-tit">Registros da Segurança sem dono · ${sd.length}</h3><p class="muted small m0">Não pontuam porque o nome e a matrícula não batem com nenhuma ficha deste conjunto. Confira a matrícula (Dikma ou Arcelor) na ficha da pessoa.</p>`
      + tabela([{ t: 'Data' }, { t: 'Registro' }, { t: 'Nome no registro' }, { t: 'Matrícula' }],
        [...sd].sort((a, b) => String(b.dt).localeCompare(String(a.dt))).slice(0, 20).map(r => [ddmm(r.dt), esc(r.tipo), esc([...new Set([r.resp, r.comunic, r.porNome].filter(Boolean).map(title))].join(' · ') || '—'), esc(r.mat || '—')]), { rotulo: 'Registros da Segurança sem dono' })
      + (sd.length > 20 ? `<p class="muted small">E mais ${sd.length - 20}.</p>` : '');
  }
  if (passos.length) h += `<h3 class="rc-tit">Próximos passos</h3><ul class="rc-passos">${passos.join('')}</ul>`;
  return h;
}
function filtrar(lista) {
  const u = U(); const q = norm(u.q); const cg = u.cargo === '-' ? '' : u.cargo;
  return lista.filter(x => (!u.area || x.area === u.area) && (!u.cargo || (x.func || '') === cg) && (!q || norm(x.nome).includes(q) || norm(x.rota).includes(q)));
}
function vRanking(D) {
  const u = U();
  const q = norm(u.q);
  const as = [...new Set(D.lista.map(x => x.area))].sort();
  if (u.area && !as.includes(u.area)) u.area = '';
  const cgs = [...new Set(D.lista.map(x => x.func || ''))].sort((a, b) => (a || '~').localeCompare(b || '~', 'pt-BR'));
  if (u.cargo && !cgs.includes(u.cargo === '-' ? '' : u.cargo)) u.cargo = '';
  const l = filtrar(D.lista);
  const rk = ranking(l.map(x => ({ ...x })));
  const top = podioDe(rk);
  let h = `<p class="ic-placar">${esc(nomeComp(u.comp))}${u.comp === COMP_HOJE ? ` · parcial até ${ddmm(D.ate)}` : ''}. Toque no nome para ver o extrato.</p>`;
  h += cartoes(resumoTopo(rk, D.dest.filter(d => !u.area || d.area === u.area)));
  h += `<div class="md-barra">${as.length > 1 ? `<label class="sel"><span>Área</span><select class="in" id="rcArea"><option value="">Todas</option>${as.map(a => `<option value="${esc(a)}" ${a === u.area ? 'selected' : ''}>${esc(nomeArea(a))}</option>`).join('')}</select></label>` : ''}
    ${cgs.length > 1 ? `<label class="sel"><span>Cargo</span><select class="in" id="rcCargo"><option value="">Todos</option>${cgs.map(c => `<option value="${esc(c || '-')}" ${(c || '-') === u.cargo ? 'selected' : ''}>${esc(c ? title(c) : 'Sem função')}</option>`).join('')}</select></label>` : ''}
    <label class="sel md-busca"><span>Buscar</span><input class="in" id="rcQ" type="search" value="${esc(u.q || '')}" placeholder="Nome ou rota" autocomplete="off"></label>
    <button type="button" class="btn" data-act="rcExcel">${I.dl} Baixar Excel</button></div>`;
  if (!rk.length) return h + vazio('Ninguém para mostrar', 'Não há colaboradores nas áreas que você acompanha, ou a busca não achou ninguém.');
  h += top.length ? `<section class="rc-podio-box"><h3 class="rc-tit">Pódio${u.area ? ' · ' + esc(nomeArea(u.area)) : ''}${u.cargo ? ' · ' + esc(u.cargo === '-' ? 'Sem função' : title(u.cargo)) : ''}</h3>${podio(top)}<p class="muted small m0">${esc(DESEMPATE)}</p></section>` : '<p class="muted small">Ninguém pontuou ainda nesta folha.</p>';
  const ant = folhaAnterior(u.comp); const pa = ant ? posicoesAnteriores(ant) : null;
  const varPos = x => { if (!pa) return ''; const p = pa.get(String(x.c.id)); if (p == null) return '<span class="muted small">novo</span>'; const d = p - x.pos; return d === 0 ? '<span class="muted small">=</span>' : `<span class="p-ind-var ${d > 0 ? 'bom' : 'ruim'}">${d > 0 ? '▲' : '▼'} ${Math.abs(d)}</span>`; };
  const cols = [{ t: '#', n: true }, ...(pa ? [{ t: 'Mês ant.' }] : []), { t: 'Colaborador' }, { t: 'Assiduidade' }, { t: 'Produtividade e melhorias' }, { t: 'Destaques e ficha' }, { t: 'Pontos', n: true }];
  const soma = (x, ks) => x.itens.filter(i => ks.includes(i.k)).reduce((s, i) => s + i.p, 0);
  const cel = n => (n ? `<span class="rc-n ${n > 0 ? 'pos' : 'neg'}">${pts(n)}</span>` : '<span class="muted">—</span>');
  const ls = rk.map(x => [`<b>${x.pos}</b>`, ...(pa ? [varPos(x)] : []), `<button type="button" class="rc-lnk" data-act="rcVer" data-id="${esc(x.c.id)}"><b>${esc(x.nome)}</b></button> ${seloTag(x.total)}<br><span class="muted small">${esc(nomeArea(x.area))}${x.rota ? ' · ' + esc(x.rota) : ''}${x.func ? ' · ' + esc(title(x.func)) : ''}</span>`,
    cel(soma(x, ['semFalta', 'plena', 'falta'])), cel(soma(x, ['exec', 'melhoria', 'seg', 'evv', 'evvDeu'])), cel(soma(x, ['destaque', 'fichaRec', 'ficha'])), `<b class="mono">${x.total}</b>`]);
  h += tabela(cols, ls, { rotulo: 'Ranking' });
  if (pa) h += `<p class="muted small">Mês ant.: quantas posições subiu (▲) ou caiu (▼) em relação à ${esc(nomeComp(ant.comp).replace(/ \(.*$/, '').replace(/^Folha/, 'folha'))}.</p>`;
  h += `<p class="muted small">Selos: ${SELOS.map(([, t, m]) => `${t} a partir de ${m} pontos`).join(' · ')}.</p>`;
  const falta = [!D.fontes.seg && 'Segurança (sem acesso ao módulo)', !D.fontes.fichas && 'Fichas de acompanhamento (sem acesso)'].filter(Boolean);
  if (falta.length) h += `<p class="muted small">Não entram na sua conta: ${esc(falta.join(' e '))}. Quem tem esse acesso vê os pontos completos.</p>`;
  return h;
}
function vExtrato(D, cid) {
  const x = D.lista.find(p => String(p.c.id) === String(cid));
  if (!x) { U().ver = ''; return vRanking(D); }
  let h = `<div class="row-gap"><button type="button" class="btn sm ghost" data-act="rcVer" data-id="">‹ ${esc(({ painel: 'Painel', ranking: 'Ranking', destaques: 'Destaques', historico: 'Histórico e ano' })[U().aba] || 'Voltar')}</button>${podeLancar() ? `<button type="button" class="btn sm pri" data-act="rcNovo" data-id="${esc(x.c.id)}">${I.plus} ${confirmaDestaque(meuP()) ? 'Lançar destaque' : 'Indicar destaque'}</button>` : ''}</div>`;
  const pn = posNaArea(D.lista, x.c.id); const ps = proximoSelo(x.total); const sl = selo(x.total);
  const ant = folhaAnterior(U().comp); const pAnt = ant ? posicoesAnteriores(ant).get(String(x.c.id)) : null;
  const a = x.ass || { trab: 0, ftSem: [], ftJus: [], sp: [], outras: [] };
  const nomeCod = v => (CODIGOS[v] && CODIGOS[v].nome) || v;
  const outras = {}; for (const o of a.outras || []) outras[o.v] = (outras[o.v] || 0) + 1;
  h += `<section class="card"><header><h2>${esc(x.nome)} · ${x.total} pontos ${seloTag(x.total)}</h2><p>${esc(nomeComp(U().comp))}${D.fech ? ' · folha fechada' : ''}</p></header><div class="body">`;
  h += dados([
    ['Área e rota', esc(nomeArea(x.area)) + (x.rota ? ' · ' + esc(x.rota) : '')],
    ['Matrícula', esc(x.mat || '')],
    ['Cargo', x.func ? esc(title(x.func)) : ''],
    ['Lugar no conjunto', `<b>${x.pos}º</b> de ${D.lista.length}${pAnt != null ? ` <span class="muted small">(mês anterior: ${pAnt}º)</span>` : ''}`],
    ['Lugar na área', pn ? `<b>${pn.pos}º</b> de ${pn.de}` : ''],
    ...(x.func ? [['Lugar no cargo', (() => { const r = ranking(D.lista.filter(y => y.func === x.func).map(y => ({ ...y }))); const me = r.find(y => String(y.c.id) === String(x.c.id)); return me ? `<b>${me.pos}º</b> de ${r.length}` : ''; })()]] : []),
    ...(D.fech ? [['Faltas na folha', String(faltasDe(x))]] : [
      ['Dias trabalhados', String(a.trab)],
      // Faltas e outras ocorrências só aparecem quando há alguma (10/12/2026).
      ...(a.ftSem.length + a.ftJus.length + a.sp.length ? [['Faltas', [a.ftSem.length && `${a.ftSem.length} sem justificativa`, a.ftJus.length && `${a.ftJus.length} justificada${a.ftJus.length > 1 ? 's' : ''}`, a.sp.length && `${a.sp.length} suspensão`].filter(Boolean).join(' · ')]] : []),
      ...(Object.keys(outras).length ? [['Outras ocorrências', Object.entries(outras).map(([v, n]) => `${n} ${esc(nomeCod(v).toLowerCase())}`).join(' · ')]] : [])])
  ]);
  const base = sl ? (SELOS.find(([k]) => k === sl.k) || [0, 0, 0])[2] : 0;
  h += `<div class="rc-meta">${ps ? `<span><b>Faltam ${ps.falta} ponto${ps.falta > 1 ? 's' : ''} para o selo ${esc(ps.t)}</b> (${ps.min} pontos)</span><span class="rc-bar"><i class="rc-c-${ps.k}" style="width:${Math.max(2, Math.min(100, Math.round(((x.total - base) / Math.max(1, ps.min - base)) * 100)))}%"></i></span>` : `<span><b>Selo Ouro alcançado.</b> É a faixa mais alta do programa.</span>`}</div>`;
  h += x.itens.length ? `<h3 class="rc-tit">De onde vieram os pontos</h3>` + tabela([{ t: 'Critério' }, { t: 'Detalhe' }, { t: 'Pontos', n: true }], x.itens.map(i => [`<b>${esc(i.t)}</b>`, esc(i.det || ''), `<b class="rc-n ${i.p > 0 ? 'pos' : 'neg'}">${pts(i.p)}</b>`]), { rotulo: 'Extrato' }) // o total já está no título
    : vazio('Nenhum ponto ainda', a.trab < 5 ? `Trabalhou ${a.trab} dia(s) nesta folha: os bônus de assiduidade começam a contar com 5 dias trabalhados.` : 'Nada registrado que valha ponto nesta folha.');
  if (!D.fech) {
    const dias = [...a.ftSem.map(dt => [dt, 'Falta sem justificativa', `${PONTOS.falta} pontos`]), ...a.ftJus.map(dt => [dt, 'Falta justificada', 'tira o bônus de mês sem falta']), ...a.sp.map(dt => [dt, 'Suspensão', 'tira o bônus de mês sem falta']),
      ...(a.outras || []).map(o => [o.dt, nomeCod(o.v), o.v === 'AT' ? 'não tira ponto; só o bônus de presença plena' : 'tira só o bônus de presença plena'])].sort((p, q) => p[0].localeCompare(q[0]));
    if (dias.length) h += `<h3 class="rc-tit">Dias fora do normal na Escala</h3>` + tabela([{ t: 'Dia' }, { t: 'Situação' }, { t: 'Efeito nos pontos' }], dias.map(([dt, t, e]) => [esc(ddmm(dt)), `<b>${esc(t)}</b>`, `<span class="muted small">${esc(e)}</span>`]), { rotulo: 'Dias fora do normal' });
  }
  const hist = historicoPessoa(fechados(), x.c.id, 6);
  if (hist.length > 1) h += `<div class="rc-evol"><span class="muted small">Evolução dos pontos (folhas fechadas)</span>${tendencia([...hist].reverse().map(y => y.total))}</div>`;
  if (hist.length) h += `<h3 class="rc-tit">Últimas folhas fechadas</h3>${tabela([{ t: 'Folha' }, { t: 'Lugar' }, { t: 'Pontos', n: true }, { t: 'Selo' }], hist.map(y => [esc(nomeComp(y.comp).replace(/ \(.*$/, '')), `${y.pos}º de ${y.de}`, `<b class="mono">${y.total}</b>`, seloTag(y.total) || '—']), { rotulo: 'Histórico' })}`;
  if (D.fech) h += '<p class="muted small">Folha fechada: o extrato mostra os pontos por grupo, como ficaram no fechamento.</p>';
  const pend = D.dest.filter(d => d.cid === String(x.c.id) && d.st !== 'ok');
  if (pend.length) h += `<h3 class="rc-tit">Destaques que ainda não contam</h3>${pend.map(linhaDest).join('')}`;
  return h + '</div></section>';
}
const podeLancar = () => !FECHADA && ['admin', 'gestor', 'coordenador', 'supervisor', 'lider'].includes(meuP());
function linhaDest(d) {
  const P = meuP(); const meu = d.criadoPor === ME.uid;
  const sel = d.st === 'ok' ? etiqueta('Confirmado', 'ok') : d.st === 'recusado' ? etiqueta('Recusado', 'critico') : etiqueta('Aguardando o supervisor', 'atencao');
  const bts = FECHADA ? '' : [
    d.st === 'indicado' && confirmaDestaque(P) ? `<button type="button" class="btn sm pri" data-act="rcConf" data-id="${esc(d.id)}">${I.ok} Confirmar</button><button type="button" class="btn sm ghost" data-act="rcRecusar" data-id="${esc(d.id)}">Recusar</button>` : '',
    apagaQualquer(P) || (meu && d.st !== 'ok') ? `<button type="button" class="btn sm ghost danger" data-act="rcApagar" data-id="${esc(d.id)}">${I.lixo} Apagar</button>` : ''
  ].join('');
  return `<div class="rc-dest"><div><b>${esc(title(d.nome || ''))}</b> · ${esc(d.tipo)} ${sel}<br><span>${esc(d.desc)}</span><br><span class="muted small">${d.criadoNome ? 'por ' + esc(d.criadoNome.split(' ')[0]) : ''}${d.criadoEm ? ' · ' + esc(ddmm(d.criadoEm.slice(0, 10))) : ''}${d.st === 'ok' && d.confNome && d.confPor !== d.criadoPor ? ' · confirmado por ' + esc(d.confNome.split(' ')[0]) : ''}${d.st === 'recusado' && d.mot ? ' · motivo: ' + esc(d.mot) : ''}</span></div>${bts ? `<span class="md-bts">${bts}</span>` : ''}</div>`;
}
function vDestaques(D) {
  const as = minhasAreas();
  const l = D.dest.filter(d => todas() || as.includes(d.area)).sort((a, b) => (a.st === 'indicado' ? 0 : 1) - (b.st === 'indicado' ? 0 : 1) || String(b.criadoEm || '').localeCompare(String(a.criadoEm || '')));
  let h = `<p class="ic-placar">${esc(nomeComp(U().comp))}. ${confirmaDestaque(meuP()) ? 'O que você lança já conta. O que o líder indica conta depois que você confirmar.' : 'O que você indica conta depois que o supervisor confirmar.'}</p>`;
  if (podeLancar()) h += `<div class="row-gap"><button type="button" class="btn pri" data-act="rcNovo">${I.plus} ${confirmaDestaque(meuP()) ? 'Lançar destaque' : 'Indicar destaque'}</button></div>`;
  return h + (l.length ? l.map(linhaDest).join('') : vazio('Nenhum destaque nesta folha', 'Boa prática, elogio do cliente, atitude segura: registre aqui e a pessoa ganha ' + PONTOS.destaque + ' pontos.'));
}
// Faixa do fechamento: quem fecha vê o botão depois do dia 15; com a folha fechada, os certificados e o mural.
function faixaFech(D) {
  const u = U(); const P = meuP();
  if (D.fech) {
    const f = D.fech;
    return `<div class="rc-fech ok"><div><b>${I.ok} Folha fechada</b> em ${esc(ddmm(String(f.fechEm || '').slice(0, 10)))}${f.fechNome ? ' por ' + esc(f.fechNome.split(' ')[0]) : ''}. O ranking ficou congelado e os destaques não mudam mais.</div><span class="md-bts"><button type="button" class="btn sm pri" data-act="rcCert">${I.print} Certificados</button><button type="button" class="btn sm" data-act="rcMural">${I.print} Mural</button>${fechaFolha(P) ? '<button type="button" class="btn sm ghost" data-act="rcReabrir">Reabrir</button>' : ''}</span></div>`;
  }
  if (!podeFecharComp(u.comp, TODAY)) return '';
  if (!fechaFolha(P)) return `<div class="rc-fech"><div>Esta folha já terminou. O coordenador fecha o mês para congelar o ranking e liberar os certificados.</div></div>`;
  return `<div class="rc-fech"><div><b>A folha terminou em ${esc(ddmm(D.fim))}.</b> Confira os destaques e feche o mês: o ranking fica congelado e saem os certificados e o mural.</div><span class="md-bts"><button type="button" class="btn sm pri" data-act="rcFechar">${I.ok} Fechar a folha</button></span></div>`;
}
function vHistorico() {
  const u = U(); const fs = fechados().sort((a, b) => String(b.comp).localeCompare(String(a.comp)));
  const ano = u.comp.slice(0, 4); const da = destaqueDoAno(fs, ano);
  let h = `<p class="ic-placar">Folhas fechadas de ${esc(SETS[SK].curto)}. O Destaque do ano soma os pontos das folhas fechadas de ${esc(ano)} (${da.folhas.length} de 12).</p>`;
  const as = minhasAreas();
  const rkAno = ranking(da.rk.filter(x => todas() || as.includes(x.area)).map(x => ({ ...x, c: { id: x.cid } })));
  const top = rkAno.filter(x => x.pos <= 3 && x.total > 0).slice(0, 5);
  h += top.length ? `<section class="rc-podio-box"><h3 class="rc-tit">Destaque do ano ${esc(ano)}</h3>${podio(top)}<p class="muted small m0">Soma dos pontos nas folhas fechadas do ano. ${esc(DESEMPATE)}</p></section>`
    : vazio(`Nenhuma folha de ${ano} fechada ainda`, 'Quando o coordenador fechar a primeira folha do ano, o Destaque do ano começa a contar.');
  if (rkAno.length) h += recolhido(`Ranking do ano · ${rkAno.length} pessoas`, tabela([{ t: '#', n: true }, { t: 'Colaborador' }, { t: 'Folhas', n: true }, { t: '1º lugar', n: true }, { t: 'Pontos', n: true }], rkAno.slice(0, 50).map(x => [`<b>${x.pos}</b>`, `<b>${esc(x.nome)}</b><br><span class="muted small">${esc(nomeArea(x.area))}${x.rota ? ' · ' + esc(x.rota) : ''}</span>`, x.meses, x.primeiros || '—', `<b class="mono">${x.total}</b>`]), { rotulo: 'Ranking do ano' }));
  if (fs.length) {
    const nomeDe = (f, p) => { const x = ranking((f.rk || []).map(y => ({ ...y }))).find(y => y.pos === p && y.total > 0); return x ? `${esc(x.nome)} <span class="muted small">${x.total}</span>` : '—'; };
    h += `<h3 class="rc-tit">Folhas fechadas</h3>` + tabela([{ t: 'Folha' }, { t: '1º' }, { t: '2º' }, { t: '3º' }, { t: 'Pessoas', n: true }, { t: 'Fechada por' }],
      fs.slice(0, 12).map(f => [`<button type="button" class="rc-lnk" data-act="rcIrComp" data-v="${esc(f.comp)}"><b>${esc(nomeComp(f.comp).replace(/ \(.*$/, ''))}</b></button>`, nomeDe(f, 1), nomeDe(f, 2), nomeDe(f, 3), f.n || (f.rk || []).length, esc(((f.fechNome || '').split(' ')[0]) + (f.fechEm ? ' · ' + ddmm(String(f.fechEm).slice(0, 10)) : ''))]), { rotulo: 'Folhas fechadas' });
  }
  return h;
}
function regAtual() { if (DB.recCfgWatch) DB.recCfgWatch(); return (DB.cache.recCfg || { loaded: true, d: null }); }
function vRegulamento() {
  const c = regAtual(); if (!c.loaded) return carregando();
  const secs = regulamentoDe(c.d);
  const quem = c.d && c.d.regEm ? `Editado por ${esc(String(c.d.regNome || '').split(' ')[0] || 'alguém')} em ${esc(ddmm(String(c.d.regEm).slice(0, 10)))}.` : 'Texto padrão do sistema.';
  const pode = editaRegulamento(meuP());
  const html = secs.map(([t, l]) => `<section class="rc-reg"><h3 class="rc-tit">${esc(t)}${t === REG_AUTO ? ' ' + etiqueta('automático', 'info') : ''}</h3><ul>${l.map(x => `<li>${esc(x)}</li>`).join('')}</ul></section>`).join('');
  return `<div class="row-gap"><p class="ic-placar m0">Regras do Programa de Reconhecimento, iguais para todas as áreas. ${quem}</p><span class="md-bts">${pode ? `<button type="button" class="btn sm pri" data-act="rcRegEditar">${I.nota} Editar regulamento</button>` : ''}<button type="button" class="btn sm" data-act="rcRegImp">${I.print} Imprimir</button></span></div>`
    + (c.erro ? `<p class="err">Não foi possível ler o regulamento salvo (${esc(c.erro)}). Mostrando o texto padrão.</p>` : '')
    + `<section class="card"><div class="body">${html}</div></section>`
    + `<p class="muted small">"${esc(REG_AUTO)}" é montado sozinho com os pontos do sistema, para o texto nunca ficar diferente da conta.</p>`;
}
function vReconhecimento() {
  const u = U();
  if (!AREAS.length) return vazio('Sem conjunto', 'Escolha Pátio, Bateria ou Sinter no alto.');
  const D = calcular(u.comp);
  if (!D) return carregando();
  FECHADA = !!D.fech;
  const nInd = FECHADA ? 0 : D.dest.filter(d => d.st === 'indicado' && (todas() || minhasAreas().includes(d.area))).length;
  let h = `<div class="seg md-tipos rc-abas" role="tablist" aria-label="Parte">${[['painel', 'Painel'], ['ranking', 'Ranking'], ['destaques', `Destaques${nInd ? ` (${nInd} a confirmar)` : ''}`], ['historico', 'Histórico e ano'], ['regulamento', 'Regulamento']].map(([k, t]) => `<button type="button" role="tab" data-act="rcAba" data-v="${k}" aria-selected="${u.aba === k}">${t}</button>`).join('')}</div>`;
  const erro = (DB.cache.rec[u.comp + '|' + SK] || {}).erro;
  if (erro) h += `<p class="err">Não foi possível ler os destaques (${esc(erro)}). Os pontos automáticos aparecem; os destaques, não.</p>`;
  h += faixaFech(D);
  if (u.ver) h += vExtrato(D, u.ver);
  else if (u.aba === 'destaques') h += vDestaques(D);
  else if (u.aba === 'historico') h += vHistorico();
  else if (u.aba === 'regulamento') h += vRegulamento();
  else if (u.aba === 'ranking') h += vRanking(D);
  else h += vPainel(D);
  if (u.aba !== 'regulamento' && !u.ver) h += recolhido('Como pontua', tabela([{ t: 'Critério' }, { t: 'Pontos' }, { t: 'Como conta' }], COMO_PONTUA.map(([a, b, c]) => [`<b>${esc(a)}</b>`, `<span class="mono">${esc(b)}</span>`, esc(c)]), { rotulo: 'Como pontua' }));
  return h;
}

/* ---------- ações ---------- */
const achar = id => (calcular(U().comp) || { dest: [] }).dest.find(d => d.id === id);
const marcaConf = () => ({ confPor: ME.uid, confNome: ME.nome || ME.login || '', confEm: new Date().toISOString().slice(0, 16) });
const erroGravar = e => toast('Não foi possível gravar: ' + (e && e.code === 'permission-denied' ? 'sem permissão' : (e && e.message) || 'erro'));
acoes.rcAba = (t, d) => { const u = U(); u.aba = d.v; u.ver = ''; salvarUI(); render(); };
acoes.rcVer = (t, d) => { const u = U(); u.ver = d.id || ''; if (!u.ver && !['painel', 'ranking'].includes(u.aba)) u.aba = 'ranking'; render(); window.scrollTo(0, 0); };
acoes.rcNovo = (t, d) => {
  if (!podeLancar()) return;
  const u = U(); const D = calcular(u.comp); if (!D) return;
  const conf = confirmaDestaque(meuP());
  const pessoas = D.lista.map(x => x).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  formSheet(conf ? 'Lançar destaque' : 'Indicar destaque', `${esc(nomeComp(u.comp))} · vale ${PONTOS.destaque} pontos${conf ? '' : ' depois que o supervisor confirmar'}`,
    `<div class="p-form"><label class="sel"><span>Colaborador</span><select class="in" id="rcCid"><option value="">Escolha…</option>${pessoas.map(x => `<option value="${esc(x.c.id)}" ${String(x.c.id) === String(d.id || '') ? 'selected' : ''}>${esc(x.nome)} · ${esc(nomeArea(x.area))}</option>`).join('')}</select></label>
    <label class="sel"><span>Tipo</span><select class="in" id="rcTipo">${TIPOS_DESTAQUE.map(x => `<option>${esc(x)}</option>`).join('')}</select></label>
    <label class="sel"><span>O que a pessoa fez</span><textarea class="in ta" id="rcDesc" rows="3" maxlength="${DESC_MAX}" placeholder="Ex.: avisou o vazamento na correia e ajudou a isolar a área"></textarea></label></div>`,
    conf ? 'Lançar' : 'Indicar', async () => {
      const val = id => (document.getElementById(id) || {}).value || '';
      const r = conferirDestaque({ cid: val('rcCid'), tipo: val('rcTipo'), desc: val('rcDesc') }); if (r.erro) throw new Error(r.erro);
      const p = D.lista.find(x => String(x.c.id) === r.v.cid); if (!p) throw new Error('Colaborador não encontrado.');
      const id = DB.recNovoId();
      const dados = { ...r.v, comp: u.comp, conj: SK, area: p.area || '', mat: p.mat || '', nome: p.c.nome || '', st: conf ? 'ok' : 'indicado',
        criadoPor: ME.uid, criadoNome: ME.nome || ME.login || '', criadoEm: new Date().toISOString().slice(0, 16), ...(conf ? marcaConf() : {}) };
      await DB.recSalvar(id, dados).catch(e => { throw e; });
      DB.log(`Reconhecimento ${u.comp}: destaque ${conf ? 'lançado' : 'indicado'} para ${title(p.c.nome || '')} (${r.v.tipo})`, 'gestao');
      toast(conf ? `Destaque lançado: +${PONTOS.destaque} pontos` : 'Destaque indicado: aguarda o supervisor'); render();
    });
};
acoes.rcExcel = async () => {
  const u = U(); const D = calcular(u.comp); if (!D) { toast('Espere a folha terminar de carregar'); return; }
  const rk = ranking(filtrar(D.lista).map(x => ({ ...x })));
  const rel = relatorioExcel({ comp: u.comp, conjNome: SETS[SK].curto, area: u.area, rk, dest: D.dest.filter(d => (!u.area || d.area === u.area) && (todas() || minhasAreas().includes(d.area))), nomeArea });
  try {
    const { baixarRelatorioExcel } = await import('../ui/excel-relatorio.js');
    baixarRelatorioExcel(['Reconhecimento', ...rel.arquivo].join(' - ').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[\\/:*?"<>|]/g, '-').slice(0, 120), rel);
  } catch (e) { toast('Não foi possível gerar o Excel'); }
};
acoes.rcIrComp = (t, d) => { const u = U(); u.comp = d.v; u.aba = 'ranking'; u.ver = ''; render(); };
acoes.rcFechar = async (t, d) => {
  const u = U(); if (!fechaFolha(meuP()) || !podeFecharComp(u.comp, TODAY)) return;
  const D = calcular(u.comp); if (!D || D.fech) return;
  if (!todas()) { toast('Só quem vê todas as áreas fecha a folha'); return; }
  const nInd = D.dest.filter(x => x.st === 'indicado').length;
  if (UI.rcArmF !== u.comp) { UI.rcArmF = u.comp; toast(`${nInd ? nInd + ' destaque(s) ainda aguardando: não vão contar. ' : ''}Toque de novo em Fechar a folha para confirmar`); setTimeout(() => { if (UI.rcArmF === u.comp) UI.rcArmF = null; }, 5000); return; }
  UI.rcArmF = null;
  const cg = congelar(D.lista);
  DB.recFechar(SK, u.comp, { ...cg, fechPor: ME.uid, fechNome: ME.nome || ME.login || '', fechEm: new Date().toISOString().slice(0, 16) })
    .then(() => toast('Folha fechada: certificados e mural liberados'), erroGravar);
  DB.log(`Reconhecimento ${u.comp} (${SETS[SK].curto}): folha fechada com ${cg.n} pessoas`, 'gestao');
};
acoes.rcReabrir = () => {
  const u = U(); if (!fechaFolha(meuP())) return;
  if (UI.rcArmR !== u.comp) { UI.rcArmR = u.comp; toast('Reabrir volta a contar pela Escala de hoje. Toque de novo para confirmar'); setTimeout(() => { if (UI.rcArmR === u.comp) UI.rcArmR = null; }, 5000); return; }
  UI.rcArmR = null;
  DB.recReabrir(SK, u.comp).then(() => toast('Folha reaberta'), erroGravar);
  DB.log(`Reconhecimento ${u.comp} (${SETS[SK].curto}): folha reaberta`, 'gestao');
};
// Impressão (certificados e mural): monta a página em #rcImp e imprime (estilo.css › @media print › rc-imprimindo).
function imprimir(html) {
  let box = document.getElementById('rcImp');
  if (!box) { box = document.createElement('div'); box.id = 'rcImp'; document.body.appendChild(box); }
  box.innerHTML = html;
  document.body.classList.add('rc-imprimindo');
  const fim = () => { document.body.classList.remove('rc-imprimindo'); window.removeEventListener('afterprint', fim); };
  window.addEventListener('afterprint', fim);
  const imgs = [...box.querySelectorAll('img')].filter(i => !i.complete);
  if (!imgs.length) { window.print(); return; }
  let n = imgs.length; const um = () => { if (--n === 0) window.print(); };
  imgs.forEach(i => { i.addEventListener('load', um, { once: true }); i.addEventListener('error', um, { once: true }); });
}
acoes.rcRegImp = () => {
  imprimir(`<section class="rci-mural rci-reg"><header class="omi-top"><img src="img/dikma-logo.png" alt="Dikma"><div><h1>Regulamento · Programa de Reconhecimento</h1><p>${esc(SETS[SK].curto)} · Coqueria</p></div></header>${regulamentoDe(regAtual().d).map(([t, l]) => `<h3>${esc(t)}</h3><ul>${l.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`).join('')}<footer class="omi-pe">Impresso pelo Dikma Gestão</footer></section>`);
};
acoes.rcRegEditar = () => {
  if (!editaRegulamento(meuP())) return;
  const secs = regulamentoDe(regAtual().d).filter(([t]) => t !== REG_AUTO);
  const bloco = (t, l, i) => `<fieldset class="rc-reg-ed"><label class="sel"><span>Título da seção ${i + 1}</span><input class="in" data-rg-t maxlength="${REG_MAX.titulo}" value="${esc(t)}" autocomplete="off"></label>
    <label class="sel"><span>Regras (uma por linha)</span><textarea class="in ta" data-rg-l rows="${Math.min(8, Math.max(3, l.length + 1))}">${esc(l.join('\n'))}</textarea></label></fieldset>`;
  const extra = 2;
  formSheet('Editar regulamento', `"${esc(REG_AUTO)}" não aparece aqui: vem sozinho dos pontos. Para tirar uma seção, apague o título e o texto. Há ${extra} seções vazias no fim para acrescentar.`,
    `<div class="p-form">${secs.map(([t, l], i) => bloco(t, l, i)).join('')}${Array.from({ length: extra }, (_, j) => bloco('', [], secs.length + j)).join('')}
    <button type="button" class="btn sm ghost" data-act="rcRegPadrao">Voltar ao texto padrão</button></div>`, 'Salvar', async () => {
      const ts = [...document.querySelectorAll('[data-rg-t]')].map(x => x.value); const ls = [...document.querySelectorAll('[data-rg-l]')].map(x => x.value);
      const r = conferirRegulamento(ts.map((t, i) => ({ t, txt: ls[i] }))); if (r.erro) throw new Error(r.erro);
      await DB.recCfgSalvar({ reg: r.v, regNome: ME.nome || ME.login || '', regEm: new Date().toISOString().slice(0, 16) });
      DB.log('Reconhecimento: regulamento editado', 'gestao'); toast('Regulamento salvo'); render();
    });
};
acoes.rcRegPadrao = () => {
  if (!editaRegulamento(meuP())) return;
  if (UI.rcArmP !== 1) { UI.rcArmP = 1; toast('Toque de novo para voltar ao texto padrão (o que foi editado se perde)'); setTimeout(() => { UI.rcArmP = null; }, 5000); return; }
  UI.rcArmP = null;
  const ly = document.getElementById('layer'); if (ly) ly.innerHTML = '';
  DB.recCfgSalvar({ reg: regulamentoPadrao(), regNome: ME.nome || ME.login || '', regEm: new Date().toISOString().slice(0, 16) })
    .then(() => { toast('Regulamento voltou ao texto padrão'); render(); }, erroGravar);
  DB.log('Reconhecimento: regulamento voltou ao padrão', 'gestao');
};
acoes.rcCargoVer = (t, d) => { const u = U(); u.cargo = d.v || ''; u.aba = 'ranking'; u.ver = ''; render(); window.scrollTo(0, 0); };
const FRASE = 'pelo compromisso com a presença, a produtividade, a segurança e as boas práticas no dia a dia da Coqueria.';
acoes.rcCert = () => {
  const u = U(); const D = calcular(u.comp); if (!D || !D.fech) return;
  const ps = premiados(D.fech).filter(x => todas() || minhasAreas().includes(x.area));
  if (!ps.length) { toast('Ninguém pontuou nesta folha'); return; }
  const folha = nomeComp(u.comp).replace(/^Folha de /, '');
  imprimir(ps.map(x => `<section class="rci-cert"><div class="rci-borda"><img src="img/dikma-logo.png" alt="Dikma"><p class="rci-sup">Programa de Reconhecimento · ${esc(SETS[SK].curto)}</p><h1>Certificado de Reconhecimento</h1><p>A Dikma reconhece</p><h2>${esc(x.nome)}</h2><p class="rci-mot">${esc(x.motivo)} · ${x.total} pontos${selo(x.total) ? ' · selo ' + esc(selo(x.total).t) : ''}</p><p>${esc(nomeArea(x.area))}${x.rota ? ' · ' + esc(x.rota) : ''} · folha de ${esc(folha)}</p><p class="rci-frase">${esc(FRASE)}</p><div class="rci-ass"><div><span></span><small>Coordenação</small></div><div><span></span><small>Gestão do contrato</small></div></div></div></section>`).join(''));
};
acoes.rcMural = () => {
  const u = U(); const D = calcular(u.comp); if (!D || !D.fech) return;
  const rk = ranking(D.lista.map(x => ({ ...x }))); const top = podioDe(rk);
  const ps = premiados(D.fech).filter(x => x.motivo.includes('Destaque da área') && (todas() || minhasAreas().includes(x.area)));
  const dest = D.dest.filter(x => x.st === 'ok' && (todas() || minhasAreas().includes(x.area))).slice(0, 8);
  imprimir(`<section class="rci-mural"><header class="omi-top"><img src="img/dikma-logo.png" alt="Dikma"><div><h1>Reconhecimento · ${esc(SETS[SK].curto)}</h1><p>${esc(nomeComp(u.comp))}</p></div></header>
    <div class="rci-podio">${top.slice(0, 3).map(x => `<div class="p${Math.min(x.pos, 3)}"><span>${MEDALHA[x.pos] || ''}</span><b>${esc(x.nome)}</b><small>${esc(nomeArea(x.area))}${x.rota ? ' · ' + esc(x.rota) : ''}</small><i>${x.total} pontos</i></div>`).join('')}</div>
    ${ps.length ? `<h3>Destaques de cada área</h3><table class="omi-tab"><tbody>${ps.map(x => `<tr><th>${esc(nomeArea(x.area))}</th><td><b>${esc(x.nome)}</b> · ${x.total} pontos</td></tr>`).join('')}</tbody></table>` : ''}
    ${dest.length ? `<h3>Boas práticas do mês</h3><table class="omi-tab"><tbody>${dest.map(x => `<tr><th>${esc(title(x.nome || ''))}<br><small>${esc(x.tipo)}</small></th><td>${esc(x.desc)}</td></tr>`).join('')}</tbody></table>` : ''}
    <footer class="omi-pe">Parabéns a todos! · Impresso pelo Dikma Gestão</footer></section>`);
};
acoes.rcConf = (t, d) => {
  if (!confirmaDestaque(meuP())) return; const x = achar(d.id); if (!x) return;
  const { id, ...dados } = x;
  DB.recSalvar(id, { ...dados, st: 'ok', mot: '', ...marcaConf() }).then(() => toast('Destaque confirmado'), erroGravar);
  DB.log(`Reconhecimento ${x.comp}: destaque de ${title(x.nome || '')} confirmado`, 'gestao');
};
acoes.rcRecusar = (t, d) => {
  if (!confirmaDestaque(meuP())) return; const x = achar(d.id); if (!x) return;
  formSheet('Recusar destaque', `${esc(title(x.nome || ''))} · ${esc(x.tipo)}`, `<label class="sel"><span>Motivo (aparece para quem indicou)</span><input class="in" id="rcMot" maxlength="300" autocomplete="off"></label>`, 'Recusar', async () => {
    const mot = String((document.getElementById('rcMot') || {}).value || '').trim();
    if (mot.length < 3) throw new Error('Escreva o motivo.');
    const { id, ...dados } = x;
    await DB.recSalvar(id, { ...dados, st: 'recusado', mot: mot.slice(0, 300), ...marcaConf() });
    DB.log(`Reconhecimento ${x.comp}: destaque de ${title(x.nome || '')} recusado`, 'gestao'); toast('Destaque recusado'); render();
  });
};
acoes.rcApagar = (t, d) => {
  const x = achar(d.id); if (!x) return;
  if (UI.rcArm !== d.id) { UI.rcArm = d.id; toast('Toque de novo em Apagar para confirmar'); setTimeout(() => { if (UI.rcArm === d.id) UI.rcArm = null; }, 4000); return; }
  UI.rcArm = null;
  DB.recApagar(x.id, x.comp, x.conj).then(() => toast('Destaque apagado'), erroGravar);
  DB.log(`Reconhecimento ${x.comp}: destaque de ${title(x.nome || '')} apagado`, 'gestao');
};
document.addEventListener('change', e => {
  const t = e.target; if (!t) return;
  if (t.id === 'rcComp') { const u = U(); u.comp = t.value; u.ver = ''; render(); }
  else if (t.id === 'rcArea') { U().area = t.value; render(); }
  else if (t.id === 'rcCargo') { U().cargo = t.value; render(); }
});
document.addEventListener('input', e => {
  if (e.target && e.target.id === 'rcQ') {
    U().q = e.target.value; clearTimeout(window._rcq);
    window._rcq = setTimeout(() => { render(); const i = document.getElementById('rcQ'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 250);
  }
});

/* ---------- topo ---------- */
export function topo() {
  const u = U(); const ops = []; for (let i = 0; i < 7; i++) ops.push(compMais(COMP_HOJE, -i));
  return `<label class="sel"><span>Mês da folha</span><select class="in" id="rcComp">${ops.map(c => `<option value="${c}" ${c === u.comp ? 'selected' : ''}>${esc(nomeComp(c))}</option>`).join('')}</select></label>`;
}
export const renderView = () => vReconhecimento();
