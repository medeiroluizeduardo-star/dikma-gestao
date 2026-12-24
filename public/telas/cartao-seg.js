// SESMT e Segurança › Cartão de segurança (23/12/2026): caixa de entrada do que chega pelo cartão com QR (o colaborador
// registra sem login, ui/cartao-publico.js), o mural do "Eu vi você fazendo certo" e os cartões (gerar, imprimir em
// papel plastificado ou adesivo para o crachá, trocar o perdido e zerar a senha).
// Contas em contas/cartao-seg.js; banco em nucleo/data-seg.js (segcart, cartaopub, segpin, crachas).
import * as CS from '../contas/cartao-seg.js';
import { novoCodigo, linkCracha } from '../contas/preuso.js';
import { listasSeg, conjDaArea, trataTudoSeg, supConjs, registraSeg, normNomeSeg } from '../contas/segcalc.js';
import { SET_KEYS, SETS, today } from '../contas/cal.js';
import { desligadoDe } from '../calc/presenca.js';
import { vazio, carregando, abas, etiqueta, tabela, indicadores, botaoAcao, recolhido } from '../ui/padrao.js';
import { DB, esc, title } from '../nucleo/base.js';
import { ME, UI, isAdmin } from '../nucleo/estado.js';
import { acoes } from '../nucleo/acoes.js';
import { formSheet, toast } from '../ui/janelas.js';
import { render } from '../ui/shell.js';
import { verFotoGrande } from '../ui/fotos.js';
import { carregarModulo } from '../nucleo/modulos.js';
import { dBR } from '../contas/formato.js';

const U = () => (UI.cs ||= { aba: 'entrada', mes: today().slice(0, 7), q: '', conj: '', imp: null });
const podeGerir = () => isAdmin() || trataTudoSeg(ME);
const podeConferir = r => isAdmin() || trataTudoSeg(ME) || supConjs(ME).includes(r.conj);
const podeLancar = () => isAdmin() || registraSeg(ME) || supConjs(ME).length > 0;
const ddmm = d => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}` : '');
const ETQ = { inter: 'info', anom: 'atencao', cartao: 'critico', evv: 'ok' };

// Dono de cada cartão (nome completo e matrícula do crachá): lido um por um, só quando aparece na caixa de entrada.
const DONOS = new Map();
function dono(cod) {
  if (!cod) return null;
  if (!DONOS.has(cod)) { DONOS.set(cod, undefined); Promise.resolve().then(() => DB.crachaLer(cod)).then(c => { DONOS.set(cod, c ? { nome: c.nome || '', mat: String(c.mat || ''), cid: c.cid || '' } : null); render(); }, () => DONOS.set(cod, null)); }
  return DONOS.get(cod) || null;
}
const nomeDono = r => { const d = dono(r.cod); return d && d.nome ? title(d.nome) : r.n || (r.porNome ? title(r.porNome) : '—'); };

export function renderView() {
  const u = U(); const s = DB.cache.seg;
  const ls = [['entrada', 'Caixa de entrada'], ['evv', 'Eu vi você'], ...(podeGerir() ? [['cartoes', 'Cartões']] : [])];
  if (!ls.some(([k]) => k === u.aba)) u.aba = 'entrada';
  if (u.imp && u.aba === 'cartoes') return vImprimir();
  if (u.mural && u.aba === 'evv' && s && s.loaded) return vMural(s);
  const topo = abas(ls, u.aba, 'cs-aba', 'Cartão de segurança');
  if (!s || !s.on || !s.loaded) return topo + carregando();
  return topo + (u.aba === 'evv' ? vEvv(s) : u.aba === 'cartoes' ? vCartoes() : vEntrada(s));
}

/* ---------- caixa de entrada ---------- */
function vEntrada(s) {
  const todos = (s.cart || []).filter(r => r.por === '' || r.tipo === 'evv');
  const pend = todos.filter(r => r.st === 'pendente').sort(CS.ordemEntrada);
  const feitos = todos.filter(r => r.st !== 'pendente' && r.mes === today().slice(0, 7)).sort((a, b) => (+b.em || 0) - (+a.em || 0));
  const n = t => pend.filter(r => r.tipo === t).length;
  let h = indicadores([
    { rotulo: 'Esperando conferência', valor: pend.length, situacao: pend.length ? 'atencao' : 'ok' },
    { rotulo: 'Cartões Amarelos', valor: n('cartao'), situacao: n('cartao') ? 'critico' : 'neutro' },
    { rotulo: 'Anomalias e interações', valor: n('anom') + n('inter') },
    { rotulo: 'Eu vi você', valor: n('evv') }
  ]);
  h += '<p class="muted small">O que os colaboradores mandam pelo cartão com QR chega aqui. Confira: a interação, a anomalia e o Cartão Amarelo viram registros oficiais (você completa o que faltar); o "Eu vi você" vale pontos no Reconhecimento depois de confirmado.</p>';
  h += pend.length ? `<div class="cs-lista">${pend.map(cartaoRasc).join('')}</div>` : vazio('Nada esperando conferência', 'Quando alguém registrar pelo cartão, aparece aqui.');
  if (feitos.length) h += recolhido(`Conferidos neste mês (${feitos.length})`, tabela([{ t: 'Data' }, { t: 'Tipo' }, { t: 'Cartão de' }, { t: 'Situação' }, { t: 'Por' }],
    feitos.map(r => [ddmm(r.data), esc(CS.TIPOS[r.tipo] || ''), esc(nomeDono(r)), r.st === 'ok' ? etiqueta('Confirmado', 'ok') : etiqueta('Recusado', 'neutro') + (r.mot ? ` <small class="muted">${esc(r.mot)}</small>` : ''), esc(title((r.conf && r.conf.nome) || ''))]), { rotulo: 'Conferidos' }));
  return h;
}
function cartaoRasc(r) {
  const quem = r.tipo === 'evv' ? `<b>${esc(nomeDono(r))}</b> viu <b>${esc(r.alvo ? title(r.alvo.nome) : r.an || 'um colega')}</b> fazendo certo` : `Cartão de <b>${esc(nomeDono(r))}</b>`;
  const linhas = [r.cat ? `<p class="m0"><b>${esc(r.cat)}</b></p>` : '', r.area || r.local ? `<p class="muted small m0">${esc([r.area, r.local].filter(Boolean).join(' · '))}</p>` : '',
    `<p class="m0">${esc(r.desc || '')}</p>`, r.extra ? `<p class="small m0"><span class="muted">${r.tipo === 'cartao' ? 'Como fazer com segurança' : 'O que pode acontecer'}:</span> ${esc(r.extra)}</p>` : '',
    r.tipo === 'inter' ? `<p class="small m0"><span class="muted">Teve desvio ou risco:</span> ${r.desvio ? 'Sim' : 'Não'}</p>` : ''].join('');
  const foto = r.mini ? `<button type="button" class="cs-mini" data-act="csFoto" data-id="${esc(r.id)}" aria-label="Ver a foto"><img src="${r.mini}" alt=""></button>` : '';
  const bts = !podeConferir(r) ? '<p class="muted small m0">Quem confere: técnico de segurança ou o supervisor da área.</p>'
    : `<div class="row-gap">${r.tipo === 'evv' ? `<button type="button" class="btn pri sm" data-act="csConfirmar" data-id="${esc(r.id)}">Confirmar</button>` : `<button type="button" class="btn pri sm" data-act="csRegistrar" data-id="${esc(r.id)}">Conferir e registrar</button>`}<button type="button" class="btn sm" data-act="csRecusar" data-id="${esc(r.id)}">Recusar</button></div>`;
  return `<article class="card cs-rasc cs-${r.tipo}"><div class="body stackcol"><div class="row-between">${etiqueta(CS.TIPOS[r.tipo] || r.tipo, ETQ[r.tipo])}<span class="muted small">${dBR(r.data)}${r.hora ? ' · ' + esc(r.hora) : ''}</span></div>
    <p class="m0">${quem}</p><div class="cs-rasc-c"><div class="minw">${linhas}</div>${foto}</div>${bts}</div></article>`;
}
// Resultado da conferência no painel do cartão (o dono vê sem login, com a senha); no "Eu vi você" confirmado, também no
// painel de quem foi visto (cartão lido, ou o crachá ativo com o mesmo nome, quando a lista de crachás está aberta).
function codDoNome(nome) {
  const n = normNomeSeg(nome || ''); const cr = DB.cache.crachas; if (!n || !cr || !cr.d) return '';
  const e = Object.entries(cr.d).find(([, c]) => c && c.ativo !== false && normNomeSeg(c.nome || '') === n); return e ? e[0] : '';
}
function noPainel(r, campos) {
  const x = { ...r, ...campos }; const evv = r.tipo === 'evv';
  if (r.cod) DB.cartaoPainelAdd(r.cod, CS.itemPainel(x, evv ? 'deu' : 'fez', evv ? (r.an || (x.alvo && x.alvo.nome)) : ''), CS.juntarPainel);
  const alvo = evv && x.st === 'ok' ? (r.ac || codDoNome(x.alvo && x.alvo.nome)) : '';
  if (alvo) DB.cartaoPainelAdd(alvo, CS.itemPainel(x, 'recebeu', r.n || (x.dono && x.dono.nome) || r.porNome || ''), CS.juntarPainel);
}
const acharR = id => ((DB.cache.seg && DB.cache.seg.cart) || []).find(x => x.id === id);
acoes.csFoto = (t, d) => { const r = acharR(d.id); verFotoGrande(() => DB.segCartFoto(d.id), r && r.mini, 'Foto do cartão'); };
acoes.csRecusar = (t, d) => {
  const r = acharR(d.id); if (!r) return;
  formSheet('Recusar o registro', `${esc(CS.TIPOS[r.tipo])} · cartão de ${esc(nomeDono(r))}`, '<label class="sel"><span>Motivo (a pessoa verá depois)</span><input class="in" id="csMot" maxlength="300" placeholder="Ex.: registro repetido, sem informação suficiente"></label>', 'Recusar', async () => {
    const mot = String(/** @type {HTMLInputElement} */ (document.getElementById('csMot')).value || '').trim();
    if (mot.length < 3) throw new Error('Escreva o motivo.');
    DB.segCartConferir(r.id, { st: 'recusado', mot }); noPainel(r, { st: 'recusado', mot }); toast('Registro recusado');
  });
};
acoes.csConfirmar = async (t, d) => {
  const r = acharR(d.id); if (!r) return;
  let alvo = r.alvo || null; const de = dono(r.cod);
  if (!alvo && r.ac) { try { const c = await DB.crachaLer(r.ac); if (c) alvo = { nome: c.nome || '', mat: String(c.mat || '') }; } catch (e) { /* fica o primeiro nome */ } }
  const campos = { st: 'ok', dono: de ? { nome: de.nome, mat: de.mat } : { nome: r.n || '', mat: '' }, alvo: alvo || { nome: r.an || '', mat: '' } };
  DB.segCartConferir(r.id, campos); noPainel(r, campos);
  toast('"Eu vi você" confirmado · vale no Reconhecimento');
};
acoes.csRegistrar = async (t, d) => {
  const r = acharR(d.id); if (!r) return;
  const de = dono(r.cod) || (r.cod ? await DB.crachaLer(r.cod).catch(() => null) : null);
  const fotos = [];
  if (r.nf) { try { const dados = await DB.segCartFoto(r.id); if (dados) fotos.push({ dados, mini: r.mini || dados }); } catch (e) { toast('Não foi possível trazer a foto; siga sem ela ou tire outra'); } }
  await carregarModulo('SG');
  acoes.sgDoCartao(null, { tipo: r.tipo, pre: { v: CS.preencherOficial(r, de ? { nome: title(de.nome), mat: String(de.mat || '') } : null), fotos,
    aoEnviar: (id, col) => { const campos = { st: 'ok', ref: { col, id }, dono: de ? { nome: de.nome, mat: String(de.mat || '') } : { nome: r.n || '', mat: '' } }; DB.segCartConferir(r.id, campos); noPainel(r, campos); } } });
};

/* ---------- Eu vi você ---------- */
function vEvv(s) {
  const u = U();
  const meses = [...new Set([today().slice(0, 7), ...(s.cart || []).map(r => r.mes).filter(Boolean)])].sort().reverse().slice(0, 6);
  const lista = (s.cart || []).filter(r => r.tipo === 'evv' && r.st === 'ok' && r.mes === u.mes);
  const validos = new Set(CS.evvValidos(lista).map(r => r.id));
  const conta = f => { const m = new Map(); for (const r of lista) { if (!validos.has(r.id)) continue; const k = title(f(CS.partesEvv(r)).nome || '—'); m.set(k, (m.get(k) || 0) + 1); } return [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])); };
  const rec = conta(p => p.para), deu = conta(p => p.de);
  let h = `<div class="row-between noprint"><label class="sel"><span>Mês</span><select class="in" id="csMes">${meses.map(m => `<option value="${m}" ${m === u.mes ? 'selected' : ''}>${m.slice(5)}/${m.slice(0, 4)}</option>`).join('')}</select></label>${podeLancar() ? botaoAcao('+ Eu vi você', 'data-act="csEvvNovo"') : ''}</div>`;
  h += indicadores([{ rotulo: 'Reconhecimentos confirmados', valor: lista.length, situacao: lista.length ? 'ok' : 'neutro' }, { rotulo: 'Pessoas reconhecidas', valor: rec.length }, { rotulo: 'Pessoas que reconheceram', valor: deu.length }]);
  h += `<p class="muted small">Vale no Reconhecimento: +${CS.PONTOS_EVV.recebe} para quem foi visto (até ${CS.PONTOS_EVV.recebeMax} vezes no mês) e +${CS.PONTOS_EVV.deu} para quem viu (até ${CS.PONTOS_EVV.deuMax} vezes). A mesma dupla conta uma vez por mês.</p>`;
  if (!lista.length) return h + vazio('Nenhum "Eu vi você" confirmado neste mês', 'Os colaboradores registram pelo cartão (lendo o QR do colega) e vocês confirmam na caixa de entrada.');
  h += '<div class="row-gap noprint"><button type="button" class="btn" data-act="csMural">Imprimir o mural do mês</button></div>';
  const top = (t, l) => `<div class="card"><header><h3>${t}</h3></header><div class="body"><ol class="cs-top">${l.slice(0, 10).map(([n, q]) => `<li><span>${esc(n)}</span><b>${q}</b></li>`).join('')}</ol></div></div>`;
  h += `<div class="grid2">${top('Mais reconhecidos', rec)}${top('Quem mais reconheceu', deu)}</div>`;
  h += tabela([{ t: 'Data' }, { t: 'Quem viu' }, { t: 'Quem fez certo' }, { t: 'O quê' }, { t: 'Conta?' }], [...lista].sort((a, b) => String(b.data).localeCompare(String(a.data))).map(r => { const p = CS.partesEvv(r);
    return [ddmm(r.data), esc(title(p.de.nome || '')), `<b>${esc(title(p.para.nome || ''))}</b>`, `${esc(r.cat || '')}<br><small class="muted">${esc(r.desc || '')}</small>`, validos.has(r.id) ? etiqueta('Sim', 'ok') : etiqueta('Repetido', 'neutro')]; }), { rotulo: 'Eu vi você do mês' });
  return h;
}
// Mural do mês para o quadro de avisos: só o primeiro nome, o que fez certo e quem viu (sem matrícula).
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
function vMural(s) {
  const u = U(); const lista = CS.evvValidos((s.cart || []).filter(r => r.tipo === 'evv' && r.st === 'ok' && r.mes === u.mes));
  const pn = n => title(CS.primeiroNome(n)); const sobre = n => { const p = String(n || '').trim().split(/\s+/); return p.length > 1 ? title(p[0] + ' ' + p[p.length - 1]) : title(p[0] || ''); };
  const m = new Map(); for (const r of lista) { const k = sobre(CS.partesEvv(r).para.nome); m.set(k, (m.get(k) || 0) + 1); }
  const top = [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 3);
  const mes = `${MESES[+u.mes.slice(5) - 1]} de ${u.mes.slice(0, 4)}`;
  return `<div class="row-between noprint"><button class="btn" data-act="csMuralVoltar">← Voltar</button><span class="muted small">${lista.length} reconhecimento(s)</span><button class="btn pri" data-act="print">Imprimir</button></div>
    <div class="cs-mural"><header><img src="img/dikma-logo.png" alt="Dikma" width="110" height="36"><div><h2 class="m0">Eu vi você fazendo certo</h2><p class="m0">${esc(mes)}</p></div></header>
    ${top.length ? `<div class="cs-mural-top">${top.map(([n, q], i) => `<div class="cs-mural-d"><span>${['🥇', '🥈', '🥉'][i]}</span><b>${esc(n)}</b><small>${q} reconhecimento${q > 1 ? 's' : ''}</small></div>`).join('')}</div>` : ''}
    ${lista.length ? `<ul class="cs-mural-l">${lista.map(r => { const p = CS.partesEvv(r); return `<li><b>${esc(sobre(p.para.nome))}</b> · ${esc(r.cat || '')}${r.desc ? `<br><span>“${esc(String(r.desc).slice(0, 160))}”</span>` : ''}<small>visto por ${esc(pn(p.de.nome))} em ${ddmm(r.data)}</small></li>`; }).join('')}</ul>` : '<p>Nenhum reconhecimento confirmado neste mês.</p>'}
    <footer>Viu um colega trabalhando com segurança? Leia o QR do cartão dele com o seu cartão de segurança.</footer></div>`;
}
acoes.csMural = () => { U().mural = true; render(); scrollTo(0, 0); };
acoes.csMuralVoltar = () => { U().mural = false; render(); };
function fichas() {
  const m = new Map();
  for (const c of [...((DB.cache.adm && DB.cache.adm.rh) || []), ...((DB.cache.g && DB.cache.g.colabs) || []), ...colabsTodos()]) {
    if (!c || !c.nome || c.dem) continue; const k = normNomeSeg(c.nome); if (!m.has(k)) m.set(k, { nome: title(c.nome), mat: String(c.matArc || c.mat || '') });
  }
  return [...m.values()].sort((a, b) => a.nome.localeCompare(b.nome));
}
acoes.csEvvNovo = () => {
  if (podeGerir()) DB.crachasWatch(); // para achar o cartão de quem foi visto (painel dele)
  const L = listasSeg(DB.cache.seg && DB.cache.seg.cfg); const fs = fichas();
  formSheet('Eu vi você fazendo certo', 'Reconheça um colega que você viu trabalhando com segurança', `
    <label class="sel"><span>Colega</span><input class="in" id="csEvvNome" list="csEvvL" maxlength="120" autocomplete="off" placeholder="Digite o nome"></label><datalist id="csEvvL">${fs.map(f => `<option value="${esc(f.nome)}">`).join('')}</datalist>
    <label class="sel"><span>O que ele(a) fez certo?</span><select class="in" id="csEvvCat">${CS.CAT_EVV.map(c => `<option>${esc(c)}</option>`).join('')}</select></label>
    <label class="sel"><span>Conte em poucas palavras</span><textarea class="in" id="csEvvDesc" rows="3" maxlength="${CS.LIM.desc}"></textarea></label>
    <label class="sel"><span>Área</span><select class="in" id="csEvvArea">${L.areas.map(a => `<option>${esc(a.nome)}</option>`).join('')}</select></label>`, 'Salvar', async () => {
    const g = id => String(/** @type {HTMLInputElement} */ (document.getElementById(id)).value || '').trim();
    const nome = g('csEvvNome'), desc = g('csEvvDesc'), area = g('csEvvArea'), cat = g('csEvvCat');
    if (nome.length < 3) throw new Error('Escreva o nome do colega.');
    if (desc.length < 5) throw new Error('Conte em poucas palavras o que você viu.');
    const f = fs.find(x => normNomeSeg(x.nome) === normNomeSeg(nome));
    if (ME && normNomeSeg(ME.nome) === normNomeSeg(nome)) throw new Error('Ninguém reconhece a si mesmo.');
    const conj = conjDaArea(DB.cache.seg && DB.cache.seg.cfg, area); const h = today();
    const ok = isAdmin() || trataTudoSeg(ME) || supConjs(ME).includes(conj);
    const item = { tipo: 'evv', conj, data: h, mes: h.slice(0, 7), area, desc, cat, alvo: { nome: (f ? f.nome : nome).toUpperCase(), mat: f ? f.mat : '' }, st: ok ? 'ok' : 'pendente' };
    const id = DB.segCartNovo(item); if (ok) noPainel({ ...item, id, porNome: (ME && ME.nome) || '' }, {});
    toast(ok ? 'Reconhecimento salvo' : 'Reconhecimento salvo · vai para a conferência');
  });
};

/* ---------- cartões ---------- */
// Pessoas de todos os conjuntos que esta pessoa lê (cadastro das Atividades), sem os desligados.
function colabsTodos() {
  const m = new Map();
  for (const k of SET_KEYS) { const d = DB.dados(k); for (const c of Object.values((d && d.colabs) || {}).flat()) if (c && c.id != null && c.nome && !desligadoDe(c) && !m.has(String(c.id))) m.set(String(c.id), { id: String(c.id), nome: c.nome, mat: String(c.matArc || c.mat || ''), mats: [c.mat, c.matArc].filter(Boolean).map(String), area: c.area || '', conj: k }); }
  return [...m.values()].sort((a, b) => String(a.nome).localeCompare(String(b.nome)));
}
function situacao() {
  DB.crachasWatch(); DB.cartaoPubWatch();
  const cr = DB.cache.crachas, pb = DB.cache.cartaopub;
  if (!cr || !cr.loaded || !pb || !pb.loaded) return null;
  return CS.situacaoCartoes(colabsTodos(), cr.d, pb.d);
}
function vCartoes() {
  const u = U(); const sit = situacao(); if (!sit) return carregando();
  if (!sit.length) return vazio('Nenhum colaborador para mostrar', 'Os cartões são feitos a partir do cadastro das Atividades (Pátio, Bateria e Sinter). Peça ao administrador o acesso de leitura a esses conjuntos.');
  const q = normNomeSeg(u.q);
  const vis = sit.filter(x => (!u.conj || x.c.conj === u.conj) && (!q || normNomeSeg(x.c.nome).includes(q)));
  const falta = sit.filter(x => x.st !== 'ativo'); const ativos = sit.filter(x => x.st === 'ativo');
  let h = indicadores([{ rotulo: 'Com cartão', valor: ativos.length, situacao: 'ok' }, { rotulo: 'Sem cartão', valor: falta.length, situacao: falta.length ? 'atencao' : 'ok' }, { rotulo: 'Já criaram a senha', valor: ativos.filter(x => x.senha).length }]);
  h += `<div class="card cs-unico noprint"><div class="body stackcol"><h3 class="m0">Cartão único (um QR para todos)</h3>
    <p class="muted small m0">O colaborador lê o QR, digita a matrícula ou o nome completo e usa a senha dele. Ninguém vê a lista de nomes. Depois de gerar cartões novos, a busca é atualizada sozinha.</p>
    <div class="row-gap"><button type="button" class="btn pri" data-act="csImp" data-fmt="unico">Imprimir o cartão único</button><button type="button" class="btn" data-act="csBusca">Atualizar a busca por matrícula e nome</button></div></div></div>`;
  h += `<div class="row-gap noprint">${falta.length ? botaoAcao(`Gerar os ${falta.length} cartões que faltam`, 'data-act="csGerarTodos"') : ''}${ativos.length ? `<button type="button" class="btn" data-act="csImp" data-fmt="cartao">Imprimir cartões (papel plastificado)</button><button type="button" class="btn" data-act="csImp" data-fmt="adesivo">Imprimir adesivos (verso do crachá)</button>` : ''}</div>
    <p class="muted small">Cada pessoa precisa ter o cartão gerado aqui (mesmo usando o cartão único): é ele que guarda a senha e o painel. O cartão pessoal impresso é opcional e também vale para o Pré-uso dos equipamentos. A impressão usa os filtros abaixo. Perdeu o cartão? "Novo cartão" desliga o antigo na hora. Esqueceu a senha? "Zerar senha" e a pessoa cria outra no próximo uso.</p>
    <div class="row-gap noprint"><label class="sel"><span>Conjunto</span><select class="in" id="csConj"><option value="">Todos</option>${SET_KEYS.map(k => `<option value="${k}" ${u.conj === k ? 'selected' : ''}>${esc(SETS[k].curto)}</option>`).join('')}</select></label>
    <label class="sel"><span>Buscar</span><input class="in" id="csQ" value="${esc(u.q)}" placeholder="Nome"></label></div>`;
  h += tabela([{ t: 'Colaborador' }, { t: 'Área' }, { t: 'Cartão' }, { t: 'Senha' }, { t: '' }], vis.map(x => [esc(title(x.c.nome)), esc(title(x.c.area || '')),
    x.st === 'ativo' ? etiqueta('Ativo', 'ok') : x.st === 'liberar' ? etiqueta('Só no Pré-uso', 'info') : etiqueta('Sem cartão', 'atencao'),
    x.st === 'ativo' ? (x.senha ? etiqueta('Criada', 'ok') : etiqueta('Ainda não', 'neutro')) : '',
    `<div class="row-gap">${x.st === 'ativo' ? `<button type="button" class="btn sm" data-act="csNovo" data-cid="${esc(x.c.id)}">Perdeu: novo cartão</button>${x.senha ? `<button type="button" class="btn sm" data-act="csZerar" data-cod="${esc(x.cod)}">Zerar senha</button>` : ''}` : `<button type="button" class="btn sm" data-act="csNovo" data-cid="${esc(x.c.id)}">${x.st === 'liberar' ? 'Liberar' : 'Gerar cartão'}</button>`}</div>`]), { rotulo: 'Cartões dos colaboradores' });
  return h;
}
function gerarPara(x) {
  const c = x.c; const dados = { nome: c.nome, mat: c.mat || '', cid: c.id, conj: c.conj };
  if (x.st === 'liberar') return DB.cartaoLiberar(x.cod, { cid: c.id, conj: c.conj, mat: c.mat || '' }, { n: CS.primeiroNome(c.nome), conj: c.conj, a: true });
  const antigos = x.cod ? [x.cod] : [];
  return DB.cartaoGerar(novoCodigo(), dados, CS.publicoDe(c), antigos);
}
acoes.csGerarTodos = async () => {
  const sit = situacao() || []; const falta = sit.filter(x => x.st !== 'ativo');
  toast(`${falta.length} cartão(ões) gerado(s)`);
  await Promise.all(falta.map(x => gerarPara(x).catch(() => toast('Não foi possível gerar alguns cartões'))));
  atualizarBusca();
};
// Busca do cartão único (matrícula e nome → código). so = só os itens deste código (cartão novo de uma pessoa).
async function atualizarBusca(so = '') {
  const sit = situacao(); if (!sit) return 0;
  const ents = CS.entradasBusca(sit).filter(e => !so || e.c === so);
  const lista = await Promise.all(ents.map(async e => ({ id: await CS.idBusca(e.chave), c: e.c })));
  await DB.cartaoIndice(lista); return lista.length;
}
acoes.csBusca = () => { atualizarBusca().then(n => toast(`Busca atualizada (${n} matrículas e nomes)`), () => toast('Não foi possível atualizar a busca')); };
acoes.csNovo = (t, d) => {
  const x = (situacao() || []).find(y => y.c.id === d.cid); if (!x) return;
  const ir = () => gerarPara(x).then(() => { const y = (situacao() || []).find(z => z.c.id === d.cid); if (y && y.cod) atualizarBusca(y.cod).catch(() => {}); }).then(() => toast(x.st === 'ativo' ? 'Cartão novo gerado; o antigo não vale mais' : 'Cartão pronto'), () => toast('Não foi possível gerar o cartão'));
  if (x.st !== 'ativo') { ir(); return; }
  formSheet('Cartão novo', `${esc(title(x.c.nome))}: o cartão antigo deixa de valer na hora (o QR dele não abre mais nada).`, '', 'Gerar cartão novo', async () => { ir(); });
};
acoes.csZerar = (t, d) => { DB.cartaoZerarSenha(d.cod).then(() => toast('Senha zerada: a pessoa cria outra no próximo uso'), () => toast('Não foi possível zerar a senha')); };
acoes.csImp = (t, d) => { U().imp = d.fmt; render(); scrollTo(0, 0); };
acoes.csImpVoltar = () => { U().imp = null; render(); };

let QR = null; const QR_SVG = new Map();
const svg = url => { let t = QR_SVG.get(url); if (!t) { const q = QR(0, 'M'); q.addData(url); q.make(); t = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); QR_SVG.set(url, t); } return t; };
function vImprimir() {
  const u = U(); const sit = situacao(); if (!sit) return carregando();
  if (!QR) { import('../vendor/qrcode.js').then(m => { QR = m.default || m.qrcode; render(); }).catch(() => toast('Não foi possível carregar o gerador de QR Code')); return carregando(); }
  const q = normNomeSeg(u.q); const base = location.origin + location.pathname;
  const lista = sit.filter(x => x.st === 'ativo' && (!u.conj || x.c.conj === u.conj) && (!q || normNomeSeg(x.c.nome).includes(q)));
  if (u.imp === 'unico') {
    const um = `<div class="cs-imp"><div class="cs-imp-t"><img src="img/dikma-logo.png" alt="Dikma" width="70" height="23"><b>CARTÃO DE SEGURANÇA</b><span class="cs-imp-n">Leia o QR com a câmera</span>
      <small class="cs-imp-i">Digite a sua matrícula ou o nome completo e a sua senha. Registre interação, anomalia, Cartão Amarelo e "Eu vi você fazendo certo", e veja o seu painel.</small></div><div class="cs-imp-q"><div class="qrsvg">${svg(CS.linkUnico(base))}</div></div></div>`;
    return `<div class="row-between noprint"><button class="btn" data-act="csImpVoltar">← Voltar</button><span class="muted small">Cartão único: 8 por folha</span><button class="btn pri" data-act="print">Imprimir</button></div>
      <div class="cs-imps">${Array(8).fill(um).join('')}</div>`;
  }
  const ad = u.imp === 'adesivo';
  const um = x => ad
    ? `<div class="cs-ad"><div class="qrsvg">${svg(linkCracha(base, x.cod))}</div><div class="cs-ad-t"><b>Cartão de Segurança</b><span>${esc(title(CS.primeiroNome(x.c.nome)))}</span><small class="mono">${esc(x.cod)}</small></div></div>`
    : `<div class="cs-imp"><div class="cs-imp-t"><img src="img/dikma-logo.png" alt="Dikma" width="70" height="23"><b>CARTÃO DE SEGURANÇA</b><span class="cs-imp-n">${esc(title(x.c.nome))}</span><small>${esc(title(x.c.area || ''))}</small>
        <small class="cs-imp-i">Leia o QR com a câmera do celular: interação, anomalia, Cartão Amarelo e "Eu vi você fazendo certo". Também vale para o pré-uso.</small></div><div class="cs-imp-q"><div class="qrsvg">${svg(linkCracha(base, x.cod))}</div><small class="mono">${esc(x.cod)}</small></div></div>`;
  return `<div class="row-between noprint"><button class="btn" data-act="csImpVoltar">← Voltar</button><span class="muted small">${lista.length} ${ad ? 'adesivo(s)' : 'cartão(ões)'}</span><button class="btn pri" data-act="print">Imprimir</button></div>
    <div class="${ad ? 'cs-ads' : 'cs-imps'}">${lista.map(um).join('')}</div>`;
}

document.addEventListener('click', e => {
  if (UI.view !== 'sgcart') return; const t = /** @type {any} */ (e.target);
  const ab = t.closest('[data-cs-aba]'); if (ab) { U().aba = ab.dataset.csAba; U().imp = null; U().mural = false; render(); }
});
document.addEventListener('change', e => {
  if (UI.view !== 'sgcart') return; const t = /** @type {any} */ (e.target);
  if (t.id === 'csMes') { U().mes = t.value; render(); }
  if (t.id === 'csConj') { U().conj = t.value; render(); }
});
document.addEventListener('input', e => {
  if (UI.view !== 'sgcart') return; const t = /** @type {any} */ (e.target);
  if (t.id === 'csQ') { U().q = t.value; clearTimeout(/** @type {any} */ (window)._csq); /** @type {any} */ (window)._csq = setTimeout(() => { render(); const el = /** @type {HTMLInputElement|null} */ (document.getElementById('csQ')); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }, 300); }
});
