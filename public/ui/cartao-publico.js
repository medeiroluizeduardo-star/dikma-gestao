// "Meu cartão de segurança" (23/12/2026): o colaborador lê o QR do próprio cartão (?pu=CÓDIGO) no celular dele, sem
// login, e registra Interação, Anomalia, Cartão Amarelo ou "Eu vi você fazendo certo". Tudo vai como rascunho para a
// caixa de entrada da Segurança, que confere. Contas em contas/cartao-seg.js; banco em nucleo/data-seg.js (cartao*).
// Aparece na tela de entrada, acima da consulta do pré-uso (ui/preuso-publico.js), só para o QR de um crachá.
import * as CS from '../contas/cartao-seg.js';
import { SEG_PADRAO } from '../contas/segcalc.js';
import { DB, esc } from '../nucleo/base.js';
import { UI, salvarUI } from '../nucleo/estado.js';
import { acoes } from '../nucleo/acoes.js';
import { carregarImg, jpeg } from './fotos.js';
import { lerQr, temCamera, codigoDoQr } from './ler-qr.js';

const VALE_MIN = 60; // o link lido vale por 1 hora nesta tela (depois, leia o QR de novo)
let P = null; // { cod, carregando, pub, erro, tk, aberto, tela, tipo, v, foto, ac, an, busy, msg, aviso }
let RENDER = () => {};
const vazioV = () => ({ local: '', desc: '', extra: '', desvio: '', cat: '', area: '' });
const val = id => { const e = /** @type {HTMLInputElement|null} */ (document.getElementById(id)); return e ? e.value : ''; };

function codigo() {
  const l = UI.puLink; if (!l || !l.c || Date.now() - (l.t || 0) > VALE_MIN * 60e3) return '';
  return CS.codigoOk(l.c) ? l.c : '';
}
const areasDo = conj => SEG_PADRAO.areas.filter(a => !conj || a.conj === conj).concat(conj ? SEG_PADRAO.areas.filter(a => a.conj !== conj) : []);
function agora() { const d = new Date(); const z = n => String(n).padStart(2, '0'); return { data: `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`, hora: `${z(d.getHours())}:${z(d.getMinutes())}` }; }

// Bloco para a tela de entrada ('' quando não veio do QR de um crachá).
const geralAberto = () => UI.csGeral && Date.now() - UI.csGeral < VALE_MIN * 60e3;
let G = null; // cartão único: { busy, msg, txt }
export function cartaoPublico(aoCarregar) {
  const cod = codigo(); RENDER = aoCarregar;
  if (!cod) { P = null; return geralAberto() ? telaGeral() : ''; }
  if (!P || P.cod !== cod) {
    P = { cod, carregando: true, pub: null, erro: '', tk: '', tela: '', tipo: '', v: vazioV(), foto: null, ac: '', an: '', busy: false, msg: '', aviso: '' };
    Promise.resolve().then(() => DB.cartaoPub(cod)).then(r => { P.pub = r; P.tela = r && r.s ? 'senha' : 'criar'; }, () => { P.erro = 'Não foi possível abrir o cartão agora. Confira o sinal e leia o QR de novo.'; })
      .finally(() => { P.carregando = false; aoCarregar(); });
  }
  const caixa = h => `<section class="cs-pub" aria-label="Meu cartão de segurança"><p class="cs-pub-tit"><span aria-hidden="true">🦺</span> Meu cartão de segurança</p>${h}</section>`;
  if (P.carregando) return caixa('<p class="muted m0" role="status">Abrindo o cartão…</p>');
  if (P.erro) return caixa(`<p class="m0" role="alert"><b>${esc(P.erro)}</b></p>`);
  if (!P.pub || P.pub.a === false) return caixa('<p class="m0" role="status">Este cartão ainda não foi liberado para a segurança, ou foi trocado por um novo. Fale com o técnico de segurança.</p>');
  const ola = `<p class="m0">Olá, <b>${esc(P.pub.n || 'colaborador')}</b>!</p>`;
  const erro = P.msg ? `<p class="err m0" role="alert">${esc(P.msg)}</p>` : '';
  if (P.tela === 'criar') return caixa(`${ola}<p class="muted small m0">Primeira vez com este cartão: crie uma senha de 6 números. Ela protege o seu cartão se alguém fotografar o QR. Não conte para ninguém.</p>
    <form class="stackform" id="fCsCriar" novalidate>
      ${camposNova()}
      ${erro}<button type="button" class="btn pri big" data-act="csCriar" ${P.busy ? 'disabled' : ''}>${P.busy ? 'Salvando…' : 'Criar senha'}</button></form>`);
  if (P.tela === 'senha') return caixa(`${ola}<form class="stackform" id="fCsSenha" novalidate>
      <label class="sel"><span>Sua senha do cartão</span><input class="in cs-pin" id="csPin" inputmode="numeric" maxlength="6" autocomplete="current-password" pattern="[0-9]*"></label>
      ${erro}<button type="button" class="btn pri big" data-act="csEntrar" ${P.busy ? 'disabled' : ''}>${P.busy ? 'Conferindo…' : 'Continuar'}</button>
      <p class="muted small m0">Esqueceu a senha ou perdeu o cartão? O técnico de segurança zera a senha ou faz um cartão novo.</p>
      <button type="button" class="btn ghost sm" data-act="csSair">Sair do cartão</button></form>`);
  if (P.tela === 'trocar') return caixa(`${ola}<p class="m0"><b>A senha do cartão agora tem 6 números.</b> Crie a sua senha nova (a de 4 números deixa de valer).</p>
    <form class="stackform" id="fCsTrocar" novalidate>${camposNova()}${erro}<button type="button" class="btn pri big" data-act="csTrocar" ${P.busy ? 'disabled' : ''}>${P.busy ? 'Salvando…' : 'Salvar a senha nova'}</button></form>`);
  if (P.tela === 'fim') return caixa(`<div class="cs-fim" role="status"><b>Enviado. Obrigado!</b><span>${P.tipo === 'evv' ? `O reconhecimento para ${esc(P.an || 'o colega')} vai para a conferência.` : 'O técnico de segurança ou o supervisor da área vai conferir.'}</span>
      ${P.tipo === 'cartao' ? '<span><b>Avise o seu líder agora</b>, se ainda não avisou.</span>' : ''}</div>
    <div class="row-gap"><button type="button" class="btn pri" data-act="csMenu">Registrar outro</button><button type="button" class="btn" data-act="csSair">Sair do cartão</button></div>`);
  if (P.tela === 'form') return caixa(form());
  if (P.tela === 'painel') return caixa(painel());
  // menu
  return caixa(`${ola}<p class="muted small m0">O que você quer registrar?</p>
    <div class="cs-menu">${Object.entries(CS.TIPOS).map(([k, t]) => `<button type="button" class="cs-bt cs-${k}" data-act="csTipo" data-tipo="${k}"><b>${esc(t)}</b><small>${esc(DICA[k])}</small></button>`).join('')}</div>
    <button type="button" class="cs-bt cs-painel" data-act="csPainel"><b>Meu painel</b><small>Meus registros, reconhecimentos e pontos</small></button>
    ${P.aviso ? `<p class="small m0" role="status">${esc(P.aviso)}</p>` : ''}
    <button type="button" class="btn ghost sm" data-act="csSair">Sair do cartão</button>`);
}
// Cartão único (QR geral): a pessoa digita a matrícula ou o nome completo; o banco devolve o código do cartão dela.
function telaGeral() {
  G ||= { busy: false, msg: '', txt: '' };
  return `<section class="cs-pub" aria-label="Cartão de segurança"><p class="cs-pub-tit"><span aria-hidden="true">🦺</span> Cartão de segurança</p>
    <form class="stackform" id="fCsGeral" novalidate><label class="sel"><span>Sua matrícula ou seu nome completo</span><input class="in" id="csQuem" maxlength="120" autocomplete="off" autocapitalize="characters" value="${esc(G.txt)}" placeholder="Ex.: 12345 ou MARIA DA SILVA SOUZA"></label>
    ${G.msg ? `<p class="err m0" role="alert">${esc(G.msg)}</p>` : ''}<button type="button" class="btn pri big" data-act="csAchar" ${G.busy ? 'disabled' : ''}>${G.busy ? 'Procurando…' : 'Continuar'}</button>
    <p class="muted small m0">Escreva o nome como está no cadastro da Dikma. Se não achar, use a matrícula ou fale com o técnico de segurança.</p>
    <button type="button" class="btn ghost sm" data-act="csFecharGeral">Fechar</button></form></section>`;
}
// Código do cartão pela matrícula ou nome: { cod } ou { erro }.
async function acharCartao(txt) {
  const k = CS.chaveBusca(txt); if (!k) return { erro: 'Digite a matrícula ou o nome completo (nome e sobrenome).' };
  let c; try { c = await DB.cartaoBusca(await CS.idBusca(k)); } catch (e) { return { erro: 'Não foi possível procurar agora. Confira o sinal e tente de novo.' }; }
  if (c === undefined) return { erro: k.startsWith('m:') ? 'Não achei esta matrícula. Confira ou fale com o técnico de segurança.' : 'Não achei este nome. Confira como está no cadastro ou use a matrícula.' };
  if (!c) return { erro: 'Há mais de uma pessoa com este nome. Use a matrícula.' };
  return { cod: c };
}
acoes.csAchar = async () => {
  if (!G || G.busy) return; G.txt = val('csQuem'); G.busy = true; G.msg = ''; RENDER();
  const r = await acharCartao(G.txt); G.busy = false;
  if (r.erro) { G.msg = r.erro; RENDER(); return; }
  G = null; UI.puLink = { c: r.cod, e: '', t: Date.now(), geral: true }; salvarUI(); RENDER();
};
acoes.csFecharGeral = () => { G = null; UI.csGeral = null; salvarUI(); RENDER(); };
const camposNova = () => `<label class="sel"><span>Senha nova (6 números)</span><input class="in cs-pin" id="csPin" inputmode="numeric" maxlength="6" autocomplete="new-password" pattern="[0-9]*"></label>
      <label class="sel"><span>Repita a senha</span><input class="in cs-pin" id="csPin2" inputmode="numeric" maxlength="6" autocomplete="new-password" pattern="[0-9]*"></label>`;
const DICA = { inter: 'Conversei com alguém sobre um risco', anom: 'Vi algo errado ou perigoso', cartao: 'Parei uma atividade insegura', evv: 'Vi um colega trabalhando com segurança' };

function form() {
  const t = P.tipo, v = P.v; const conj = P.pub.conj || '';
  const txt = (id, rot, max, ph = '', obr = true) => `<label class="sel"><span>${esc(rot)}${obr ? '' : ' (se quiser)'}</span><textarea class="in" id="${id}" data-cp="${id.slice(2).toLowerCase()}" rows="3" maxlength="${max}" placeholder="${esc(ph)}">${esc(v[id.slice(2).toLowerCase()] || '')}</textarea></label>`;
  const areaSel = `<label class="sel"><span>Área</span><select class="in" id="csArea" data-cp="area">${areasDo(conj).map(a => `<option ${(v.area || areasDo(conj)[0].nome) === a.nome ? 'selected' : ''}>${esc(a.nome)}</option>`).join('')}</select></label>`;
  const local = `<label class="sel"><span>Local</span><input class="in" id="csLocal" data-cp="local" maxlength="${CS.LIM.local}" value="${esc(v.local)}" placeholder="Ex.: correia, peneira, topo da bateria"></label>`;
  const foto = `<div class="cs-foto">${P.foto ? `<img src="${P.foto.mini}" alt="Foto escolhida"><button type="button" class="btn ghost sm" data-act="csTirarFoto">Tirar a foto</button>` : `<label class="btn sm" for="csFotoIn">📷 Foto (se quiser)</label><input type="file" id="csFotoIn" accept="image/*" capture="environment" hidden>`}</div>`;
  let corpo = '';
  if (t === 'inter') corpo = areaSel + local + txt('csDesc', 'O que você observou e conversou?', CS.LIM.desc, 'Ex.: colega sem óculos na limpeza da correia; conversamos e ele colocou')
    + `<fieldset class="cs-sn"><legend>Teve desvio ou risco?</legend>${['Sim', 'Não'].map(x => `<label><input type="radio" name="csDesvio" data-cp="desvio" value="${x}" ${v.desvio === x ? 'checked' : ''}> ${x}</label>`).join('')}</fieldset>` + foto;
  if (t === 'anom') corpo = areaSel + local + txt('csDesc', 'O que você viu?', CS.LIM.desc, 'Ex.: guarda-corpo solto perto da peneira 2') + txt('csExtra', 'O que pode acontecer?', CS.LIM.extra, 'Ex.: alguém cair', false) + foto;
  if (t === 'cartao') corpo = `<div class="cs-alerta" role="alert"><b>Avise o seu líder agora.</b> Este registro não substitui a conversa: o sistema não manda aviso na hora.</div>`
    + areaSel + local + txt('csDesc', 'Por que você parou a atividade?', CS.LIM.desc) + txt('csExtra', 'Como poderia ser feita com segurança?', CS.LIM.extra, '', false) + foto;
  if (t === 'evv') {
    const colega = P.ac ? `<div class="pu-escolhido"><b>${esc(P.an || 'Colega')}</b><button type="button" class="btn ghost sm" data-act="csTrocarColega">Trocar</button></div>`
      : `<label class="sel"><span>Matrícula ou nome completo do colega que você viu fazendo certo</span><input class="in" id="csCodColega" maxlength="120" autocomplete="off" spellcheck="false"></label>
        <div class="row-gap"><button type="button" class="btn pri sm" data-act="csCodColega">Procurar</button>${temCamera() ? '<button type="button" class="btn sm" data-act="csLerColega">Ler o QR do cartão pessoal dele</button>' : ''}</div>`;
    corpo = colega + `<fieldset class="cs-cats"><legend>O que ele(a) fez certo?</legend>${CS.CAT_EVV.map(c => `<label><input type="radio" name="csCat" data-cp="cat" value="${esc(c)}" ${v.cat === c ? 'checked' : ''}> ${esc(c)}</label>`).join('')}</fieldset>`
      + txt('csDesc', 'Conte em poucas palavras', CS.LIM.desc, 'Ex.: isolou a área antes de lavar o piso, sem ninguém pedir');
  }
  return `<form class="stackform cs-form" id="fCsReg" novalidate><div class="row-between"><h3 class="m0">${esc(CS.TIPOS[t])}</h3><button type="button" class="btn ghost sm" data-act="csMenu">Voltar</button></div>
    ${corpo}${P.msg ? `<p class="err m0" role="alert">${esc(P.msg)}</p>` : ''}
    <button type="button" class="btn pri big" data-act="csEnviar" ${P.busy ? 'disabled' : ''}>${P.busy ? 'Enviando…' : 'Enviar'}</button></form>`;
}

const ir = (tela, extra = {}) => { Object.assign(P, { tela, msg: '' }, extra); RENDER(); };
// Cada tentativa de senha conta no banco (até 20 por dia, uma a cada 10 s). Aqui a tela espera os 10 s sozinha.
const ULT = new Map(); // última tentativa por cartão (vale também depois de sair e entrar de novo)
const espera = () => new Promise(r => setTimeout(r, Math.max(0, (ULT.get(P.cod) || 0) + (CS.ESPERA_TENT + 0.5) * 1e3 - Date.now())));
const MSG_LIMITE = `Você chegou ao limite de ${CS.LIM_TENT} tentativas de hoje. Tente amanhã ou peça ao técnico de segurança para zerar a senha.`;
const msgErro = err => (err && err.code === 'limite' ? MSG_LIMITE : err && err.code === 'permission-denied' ? 'Espere alguns segundos e tente de novo.' : 'Não foi possível conferir agora. Confira o sinal e tente de novo.');
// Entra com o resumo h: novo segredo da sessão (tk) e a tentativa. true = senha certa.
async function entrar(h) {
  await espera(); const tk = CS.novoSegredo();
  try { return (await DB.cartaoEntrar(P.cod, h, await CS.sha256Hex(tk))) ? (P.tk = tk, P.aberto = Date.now(), true) : false; }
  finally { ULT.set(P.cod, Date.now()); }
}
acoes.csCriar = async () => {
  if (!P || P.busy) return; const a = val('csPin'), b = val('csPin2');
  const e = CS.conferirSenha(a, b); if (e) return ir('criar', { msg: e });
  P.busy = true; RENDER();
  try {
    const h = await CS.hashSenha(P.cod, a); const tk = CS.novoSegredo();
    await DB.cartaoCriarSenha(P.cod, h, await CS.sha256Hex(tk)); P.tk = tk; P.aberto = Date.now(); ULT.set(P.cod, P.aberto); P.busy = false;
    ir('menu', { aviso: 'Senha criada. Guarde: ela vale para os próximos registros.' });
  } catch (err) { P.busy = false; ir(err && err.code === 'permission-denied' ? 'senha' : 'criar', { msg: err && err.code === 'permission-denied' ? 'Este cartão já tem senha. Se não foi você que criou, fale com o técnico de segurança para zerar.' : msgErro(err) }); }
};
acoes.csEntrar = async () => {
  if (!P || P.busy) return; const a = val('csPin').trim(); if (!/^(\d{4}|\d{6})$/.test(a)) return ir('senha', { msg: 'A senha tem 6 números.' });
  P.busy = true; RENDER(); let ok = false;
  try { ok = await entrar(await CS.hashSenha(P.cod, a)); }
  catch (err) { P.busy = false; return ir('senha', { msg: msgErro(err) }); }
  P.busy = false;
  if (!ok) return ir('senha', { msg: `Senha errada. Confira e tente de novo (até ${CS.LIM_TENT} tentativas por dia).` });
  if (a.length === 4) return ir('trocar'); // senha antiga: troca agora para 6 números
  const depois = P.voltar; P.voltar = '';
  if (depois === 'painel') return abrirPainel();
  ir(depois && P.tipo ? 'form' : 'menu');
};
// Troca obrigatória da senha antiga (4 números) por uma de 6.
acoes.csTrocar = async () => {
  if (!P || P.busy) return; const a = val('csPin'), b = val('csPin2');
  const e = CS.conferirSenha(a, b); if (e) return ir('trocar', { msg: e });
  P.busy = true; RENDER();
  try {
    const h = await CS.hashSenha(P.cod, a); await DB.cartaoTrocarSenha(P.cod, h, P.tk);
    const ok = await entrar(h); P.busy = false;
    if (!ok) return ir('senha', { msg: 'Senha trocada. Digite a nova senha para continuar.' });
    const depois = P.voltar; P.voltar = '';
    if (depois === 'painel') return abrirPainel();
    ir(depois && P.tipo ? 'form' : 'menu', { aviso: 'Senha nova salva. A partir de agora use os 6 números.' });
  } catch (err) { P.busy = false; P.tk = ''; ir('senha', { msg: err && err.code === 'permission-denied' ? 'A sessão venceu. Digite a senha antiga de novo.' : msgErro(err) }); }
};
// Meu painel: o que já foi conferido do meu cartão (lido com a senha; vale PAINEL_MIN minutos).
async function abrirPainel() {
  if (!P.tk || Date.now() - (P.aberto || 0) > (CS.PAINEL_MIN - 1) * 60e3) { P.tk = ''; return ir('senha', { voltar: 'painel', msg: '' }); }
  ir('painel', { painel: null, perr: '' });
  try { P.painel = await DB.cartaoPainel(P.cod); } catch (err) { P.perr = err && err.code === 'permission-denied' ? 'A senha venceu. Digite de novo.' : 'Não foi possível abrir o painel agora. Confira o sinal.'; if (err && err.code === 'permission-denied') { P.tk = ''; return ir('senha', { voltar: 'painel', msg: P.perr }); } }
  RENDER();
}
acoes.csPainel = () => { if (P) abrirPainel(); };
const MES_N = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const ddmm = d => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}` : '');
function painel() {
  const vol = '<div class="row-gap"><button type="button" class="btn pri" data-act="csMenu">Voltar</button><button type="button" class="btn" data-act="csSair">Sair do cartão</button></div>';
  if (P.perr) return `<p class="err m0" role="alert">${esc(P.perr)}</p>${vol}`;
  if (!P.painel) return '<p class="muted m0" role="status">Abrindo o seu painel…</p>';
  const mes = agora().data.slice(0, 7); const r = CS.resumoPainel(P.painel, mes);
  const n = (v, t) => `<div class="cs-pn"><b>${v}</b><span>${esc(t)}</span></div>`;
  const linha = x => {
    const o = x.t === 'evv' ? (x.r === 'recebeu' ? `<b>${esc(x.de || 'Um colega')}</b> viu você fazendo certo` : `Você reconheceu <b>${esc(x.de || 'um colega')}</b>`) : `<b>${esc(CS.TIPOS[x.t] || x.t)}</b>${x.a ? ` · ${esc(x.a)}` : ''}`;
    const st = x.st === 'ok' ? '<span class="cs-st ok">Confirmado</span>' : '<span class="cs-st rec">Recusado</span>';
    return `<li><span class="muted small">${ddmm(x.d)}</span><div class="minw"><p class="m0">${o}</p>${x.c ? `<p class="small muted m0">${esc(x.c)}</p>` : ''}${x.m ? `<p class="small m0">Motivo: ${esc(x.m)}</p>` : ''}</div>${st}</li>`;
  };
  return `<div class="row-between"><h3 class="m0">Meu painel</h3><button type="button" class="btn ghost sm" data-act="csMenu">Voltar</button></div>
    <p class="muted small m0">Em ${MES_N[+mes.slice(5) - 1]}</p>
    <div class="cs-pns">${n(r.reg, 'registros confirmados')}${n(r.rec, '"Eu vi você" recebidos')}${n(r.deu, 'colegas que você reconheceu')}${n(r.pontos, 'pontos de segurança')}</div>
    <p class="muted small m0">Os pontos são do que veio pelo cartão. A conta oficial é a do Reconhecimento, na folha do mês. Um registro aparece aqui depois que o técnico ou o supervisor confere.</p>
    ${P.painel.length ? `<ul class="cs-pl">${P.painel.slice(0, 20).map(linha).join('')}</ul>` : '<p class="m0">Ainda não há registros conferidos neste cartão.</p>'}
    ${vol}`;
}
acoes.csTipo = (t, d) => { if (!P) return; ir('form', { tipo: d.tipo, v: vazioV(), foto: null, ac: '', an: '' }); scrollTo(0, 0); };
acoes.csMenu = () => { if (P) ir('menu', { tipo: '', aviso: '' }); };
acoes.csSair = () => { const geral = UI.puLink && UI.puLink.geral; P = null; UI.puLink = null; if (geral) UI.csGeral = Date.now(); salvarUI(); RENDER(); };
acoes.csTirarFoto = () => { if (P) { P.foto = null; RENDER(); } };
acoes.csTrocarColega = () => { if (P) { P.ac = ''; P.an = ''; RENDER(); } };
async function usarColega(cod) {
  if (!CS.codigoOk(cod)) return ir('form', { msg: 'Este QR não é de um cartão da Dikma.' });
  if (cod === P.cod) return ir('form', { msg: 'Esse é o seu próprio cartão. Leia o cartão do colega.' });
  let pub; try { pub = await DB.cartaoPub(cod); } catch (e) { return ir('form', { msg: 'Não foi possível ler agora. Confira o sinal.' }); }
  if (!pub || pub.a === false) return ir('form', { msg: 'Esse cartão não está ativo. Peça ao colega um cartão novo ao técnico de segurança.' });
  ir('form', { ac: cod, an: pub.n || 'Colega' });
}
acoes.csLerColega = () => lerQr(txt => usarColega(codigoDoQr(txt)));
acoes.csCodColega = async () => {
  const t = val('csCodColega').trim(); if (CS.codigoOk(t.toLowerCase())) return usarColega(t.toLowerCase());
  const r = await acharCartao(t); if (r.erro) return ir('form', { msg: r.erro.replace('Sua', 'A') }); usarColega(r.cod);
};
acoes.csEnviar = async () => {
  if (!P || P.busy) return;
  if (!P.tk || Date.now() - (P.aberto || 0) > (CS.PAINEL_MIN - 1) * 60e3) { P.tk = ''; return ir('senha', { voltar: 'form' }); }
  const v = P.v; const c = CS.conferirRascunho({ cod: P.cod, tipo: P.tipo, n: P.pub.n, area: P.tipo === 'evv' ? '' : (v.area || areasDo(P.pub.conj || '')[0].nome), local: v.local, desc: v.desc, extra: v.extra, desvio: v.desvio === 'Sim', cat: v.cat, ac: P.ac, an: P.an, mini: P.foto && P.foto.mini, nf: P.foto ? 1 : 0 }, agora());
  if (!c.ok) return ir('form', { msg: c.erro });
  P.busy = true; RENDER();
  try { await DB.cartaoEnviar({ ...c.item, tk: P.tk, conj: P.pub.conj || '' }, P.foto ? P.foto.dados : ''); P.busy = false; ir('fim'); scrollTo(0, 0); }
  catch (err) {
    P.busy = false;
    if (err && err.code === 'permission-denied') { P.tk = ''; return ir('senha', { voltar: 'form', msg: 'A sessão do cartão venceu (15 minutos) ou o cartão foi trocado. Digite a senha de novo (o que você escreveu continua aqui).' }); }
    ir('form', { msg: 'Não foi possível enviar agora. Confira o sinal e tente de novo (o que você escreveu continua aqui).' });
  }
};
// O que a pessoa digita fica guardado (P.v) para não perder ao redesenhar.
document.addEventListener('input', e => { const t = /** @type {any} */ (e.target); if (P && t && t.dataset && t.dataset.cp) P.v[t.dataset.cp] = t.value; });
document.addEventListener('change', async e => {
  const t = /** @type {any} */ (e.target); if (!P || !t) return;
  if (t.dataset && t.dataset.cp) { P.v[t.dataset.cp] = t.value; return; }
  if (t.id !== 'csFotoIn') return;
  const f = (t.files || [])[0]; t.value = ''; if (!f) return;
  try {
    const im = await carregarImg(f); let lado = 1280, q = 0.6, dados = jpeg(im, lado, q);
    while (dados.length > CS.LIM.foto && lado > 480) { lado = Math.round(lado * 0.8); dados = jpeg(im, lado, q); }
    P.foto = { dados, mini: jpeg(im, 240, 0.6) }; RENDER();
  } catch (err) { P.msg = 'Não foi possível usar esta foto.'; RENDER(); }
});
