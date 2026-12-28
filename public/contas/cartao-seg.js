// Dikma Gestão — Cartão de Segurança com QR (pedido de 23/12/2026). Contas sem tela e sem banco: as mesmas no site e
// nos testes (testes/cartao-seg.test.mjs).
//
// Como funciona:
// - Cada colaborador tem UM cartão: o mesmo crachá com QR do Pré-uso (crachas/{código}), agora para todos. O código é
//   secreto (12 letras, não é a matrícula). O QR leva ao site com ?pu=CÓDIGO.
// - Sem login (no celular da própria pessoa) o QR abre "Meu cartão de segurança": na 1ª vez a pessoa cria uma senha de
//   6 números (até 28/12/2026 eram 4); depois registra Interação, Anomalia, Cartão Amarelo ou "Eu vi você fazendo certo" (lendo o QR do cartão
//   do colega, para não precisar de lista de nomes aberta).
// - Nada entra direto nos números oficiais: tudo vira um rascunho na caixa de entrada (SESMT e Segurança › Cartão de
//   segurança). O técnico de segurança ou o supervisor da área confere: a interação, a anomalia e o Cartão Amarelo viram
//   registros oficiais (com orig = 'cartao'); o "Eu vi você" é confirmado ali mesmo. Ou recusa, com o motivo.
// - Pontos no Reconhecimento (Gestão): os registros oficiais contam como os outros da Segurança (+5 para o dono do
//   cartão, não para quem conferiu); o "Eu vi você" confirmado vale +5 para quem foi visto e +2 para quem viu, até 10
//   vezes no mês cada (Eduardo, 23/12). A mesma dupla conta uma vez por mês e ninguém reconhece a si mesmo.
//
// Banco:
//   cartaopub/{código}  { n (primeiro nome), conj, s (senha criada), a (cartão ativo) }  lido sem login, só pelo código
//   segpin/{código}     { h, em }  h = SHA-256 de "código:senha"; ninguém lê (as regras do banco comparam)
//   segcart/{id}        rascunho: { cod, ph, n, tipo, conj, data, mes, hora, area, local, desc, extra, desvio, cat, ac, an,
//                       mini, nf, st: 'pendente', por: '', em } ou, lançado com login: { tipo: 'evv', alvo: { nome, mat },
//                       por, porNome, ... }. Ao conferir: st 'ok' | 'recusado', mot, ref { col, id }, dono, alvo, conf; o ph sai.
//   segcartfoto/{id}    { conj, dados, em }  a foto do rascunho (uma), com o mesmo id do rascunho

export const TIPOS = Object.freeze({ inter: 'Interação', anom: 'Anomalia', cartao: 'Cartão Amarelo', evv: 'Eu vi você fazendo certo' });
export const COL_DO_TIPO = Object.freeze({ inter: 'seginter', anom: 'seganom', cartao: 'segcartao' });
// O que dá para reconhecer no "Eu vi você fazendo certo".
export const CAT_EVV = Object.freeze(['Usou o EPI certo', 'Fez o bloqueio ou o isolamento', 'Parou uma atividade insegura', 'Organização e 5S', 'Ajudou um colega com segurança', 'Seguiu o procedimento', 'Outro']);
export const LIM = Object.freeze({ area: 60, local: 120, desc: 1000, extra: 1000, cat: 60, nome: 30, mini: 40000, foto: 400000 });
export const PONTOS_EVV = Object.freeze({ recebe: 5, recebeMax: 10, deu: 2, deuMax: 10 });
export const ST = Object.freeze({ pendente: 'Aguardando conferência', ok: 'Confirmado', recusado: 'Recusado' });

const limpa = (s, n) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n);
const texto = (s, n) => String(s == null ? '' : s).replace(/\r/g, '').trim().slice(0, n);
export const codigoOk = c => typeof c === 'string' && /^[a-z2-9]{12}$/.test(c);
export const primeiroNome = n => (String(n || '').trim().split(/\s+/)[0] || '').slice(0, LIM.nome);

// Senha de 6 números (desde 28/12/2026; quem tem a antiga de 4 troca no próximo uso). Recusa as fáceis de adivinhar.
export const DIGITOS = 6;
const FACEIS = new Set(['012345', '123456', '234567', '345678', '456789', '987654', '876543', '765432', '654321', '543210', '123123', '112233', '121212', '102030', '123321', '147258', '159753', '696969', '101010', '202020']);
// '' quando serve; senão, a mensagem. p2 = a repetição (na criação).
export function conferirSenha(p, p2) {
  const s = String(p == null ? '' : p).trim();
  if (!/^\d{6}$/.test(s)) return 'A senha tem 6 números.';
  if (/^(\d)\1{5}$/.test(s) || FACEIS.has(s) || /^(\d\d)\1\1$/.test(s) || /^(\d{3})\1$/.test(s)) return 'Essa senha é fácil de adivinhar. Escolha outra.';
  if (p2 !== undefined && String(p2).trim() !== s) return 'As duas senhas não são iguais.';
  return '';
}
// Tentativas de senha por cartão: no máximo LIM_TENT por dia, uma a cada ESPERA_TENT segundos (o banco confere).
export const LIM_TENT = 20, ESPERA_TENT = 10;
// Próxima contagem do dia: t = { n, dia } lido de segtent (ou null); dia = número do dia (UTC).
export const proxTent = (t, dia) => (t && t.dia === dia ? (t.n || 0) + 1 : 1);
export const diaUTC = (ms = Date.now()) => Math.floor(ms / 86400000);
// Segredo da sessão do cartão: fica só no celular; o banco guarda o resumo (SHA-256).
export function novoSegredo() { const b = new Uint8Array(20); globalThis.crypto.getRandomValues(b); return [...b].map(x => x.toString(16).padStart(2, '0')).join(''); }
export async function sha256Hex(t) { const b = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(t))); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
// SHA-256 de "código:senha" em hexadecimal (o banco guarda só isso; a senha não sai do aparelho).
export async function hashSenha(cod, pin) {
  const b = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${cod}:${String(pin).trim()}`));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}

// Documento público do cartão (cartaopub): só o primeiro nome e o conjunto.
export const publicoDe = ({ nome, conj }) => ({ n: primeiroNome(nome), conj: ['patio', 'bateria', 'sinter'].includes(conj) ? conj : '', s: false, a: true });

// Confere o rascunho que vem do celular (sem login). x = { cod, tipo, area, local, desc, extra, desvio, cat, ac, an, n,
// mini, nf }; agora = { data, hora }. Devolve { ok, erro, item } (item sem ph, em e conj: quem grava põe).
export function conferirRascunho(x, agora) {
  const tipo = x && x.tipo;
  if (!TIPOS[tipo]) return { ok: false, erro: 'Escolha o que vai registrar.' };
  if (!codigoOk(x.cod)) return { ok: false, erro: 'Cartão inválido. Leia o QR de novo.' };
  const desc = texto(x.desc, LIM.desc), extra = texto(x.extra, LIM.extra);
  const item = { cod: x.cod, tipo, n: primeiroNome(x.n), data: agora.data, mes: agora.data.slice(0, 7), hora: agora.hora, area: limpa(x.area, LIM.area).toUpperCase(), local: limpa(x.local, LIM.local).toUpperCase(), desc, extra, st: 'pendente', nf: x.nf ? 1 : 0 };
  if (x.mini) item.mini = String(x.mini);
  if (item.mini && item.mini.length > LIM.mini) return { ok: false, erro: 'A foto ficou grande demais. Tire outra.' };
  if (tipo === 'evv') {
    if (!codigoOk(x.ac)) return { ok: false, erro: 'Leia o QR do cartão do colega.' };
    if (x.ac === x.cod) return { ok: false, erro: 'Esse é o seu próprio cartão. Leia o cartão do colega.' };
    if (!CAT_EVV.includes(x.cat)) return { ok: false, erro: 'Escolha o que o colega fez certo.' };
    if (desc.length < 5) return { ok: false, erro: 'Conte em poucas palavras o que você viu.' };
    item.ac = x.ac; item.an = primeiroNome(x.an); item.cat = x.cat;
    return { ok: true, erro: '', item };
  }
  if (!item.area) return { ok: false, erro: 'Escolha a área.' };
  if (!item.local) return { ok: false, erro: 'Escreva o local.' };
  if (desc.length < 5) return { ok: false, erro: tipo === 'cartao' ? 'Conte por que você parou a atividade.' : 'Conte o que você viu.' };
  if (tipo === 'inter') item.desvio = !!x.desvio;
  return { ok: true, erro: '', item };
}

// Valores para abrir o formulário oficial já preenchido (telas/seguranca.js › abrirForm) a partir do rascunho.
// dono = { nome, mat } do cartão (do cadastro). As perguntas que o colaborador não responde ficam para quem confere.
export function preencherOficial(r, dono) {
  const nome = (dono && dono.nome) || r.n || '', mat = (dono && dono.mat) || '';
  const base = { data: r.data, area: r.area || '', local: r.local || '', mat };
  if (r.tipo === 'inter') return { ...base, resp: nome, desc: r.desc || '', risco: '', desvios: [], acao: '' };
  if (r.tipo === 'anom') return { ...base, hora: r.hora || '', comunic: nome, desc: r.desc || '', conseq: r.extra || '', acao: '', causas: '', sugest: '' };
  if (r.tipo === 'cartao') return { data: r.data, area: r.area || '', comunic: String(nome).toUpperCase(), mat, motivo: r.desc || '', comoSeguro: r.extra || '', faltou: [] };
  return base;
}

// Ordem da caixa de entrada: Cartão Amarelo primeiro, depois o mais antigo (quem esperou mais).
export const ordemEntrada = (a, b) => (a.tipo === 'cartao' ? 0 : 1) - (b.tipo === 'cartao' ? 0 : 1) || (+a.em || 0) - (+b.em || 0);

// Quem é quem num "Eu vi você" confirmado: { de: { nome, mat }, para: { nome, mat } } (de = dono do cartão que leu, ou
// quem lançou com login).
export const partesEvv = r => ({ de: r.dono || { nome: r.porNome || r.n || '', mat: '' }, para: r.alvo || { nome: r.an || '', mat: '' } });
const chave = p => (p && (String(p.mat || '').replace(/\D/g, '').replace(/^0+/, '') || String(p.nome || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim())) || '';

// "Eu vi você" que valem pontos no período: só confirmados, ninguém a si mesmo e a mesma dupla uma vez só (o primeiro).
// Devolve a lista filtrada, em ordem de data.
export function evvValidos(lista) {
  const vistos = new Set(); const out = [];
  for (const r of [...(lista || [])].filter(r => r && r.tipo === 'evv' && r.st === 'ok').sort((a, b) => String(a.data).localeCompare(String(b.data)) || (+a.em || 0) - (+b.em || 0))) {
    const { de, para } = partesEvv(r); const kd = chave(de), kp = chave(para);
    if (!kp || kd === kp) continue;
    const par = kd + '>' + kp; if (vistos.has(par)) continue; vistos.add(par); out.push(r);
  }
  return out;
}
// Pontos de uma pessoa: rec = [{ dt, cat, de }] (recebidos), deu = [{ dt, para }] (que ela deu). Limites do mês.
export function pontosEvv(rec, deu) {
  const P = PONTOS_EVV; const nr = Math.min((rec || []).length, P.recebeMax), nd = Math.min((deu || []).length, P.deuMax);
  return { recebe: nr * P.recebe, deu: nd * P.deu, nr, nd, totR: (rec || []).length, totD: (deu || []).length };
}

// Situação do cartão de cada colaborador (aba Cartões): crachás ativos (crachas) × documento público (cartaopub).
// colabs = [{ id, nome, mat, conj }]; crachas = { código: { nome, mat, cid, ativo } }; pub = { código: { s, a } }.
// Devolve [{ c, cod, st: 'sem'|'liberar'|'ativo', senha }].
export function situacaoCartoes(colabs, crachas, pub) {
  const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
  const ativos = Object.entries(crachas || {}).filter(([, c]) => c && c.ativo !== false);
  const porCid = new Map(), porNome = new Map();
  for (const [cod, c] of ativos) { if (c.cid) porCid.set(String(c.cid), cod); porNome.set(norm(c.nome), cod); }
  return (colabs || []).map(c => {
    const cod = porCid.get(String(c.id)) || porNome.get(norm(c.nome)) || '';
    const p = cod ? (pub || {})[cod] : null;
    return { c, cod, st: !cod ? 'sem' : !p || p.a === false ? 'liberar' : 'ativo', senha: !!(p && p.s) };
  });
}

// ---------- Meu painel pelo cartão (entrega 2) ----------
// O painel de cada cartão (cartaopainel/{código}) guarda só o resultado da conferência, em itens curtos, e é lido sem
// login com a senha certa (segabre, 15 minutos). Quem confere grava o item no painel do dono (e do colega, no "Eu vi você").
export const PAINEL_MAX = 50; // itens guardados por cartão (os mais novos)
export const PAINEL_MIN = 15; // minutos que a senha deixa o painel aberto
// Item do painel: { i: id do rascunho, t: tipo, r: 'fez'|'deu'|'recebeu', d: data, a: área, st: 'ok'|'recusado', m: motivo,
// c: categoria do "Eu vi você", de: primeiro nome do colega (quem viu ou quem foi visto) }.
export function itemPainel(r, papel = 'fez', colega = '') {
  const x = { i: String(r.id || ''), t: r.tipo, r: papel, d: String(r.data || ''), st: r.st === 'recusado' ? 'recusado' : 'ok' };
  if (r.area && papel === 'fez') x.a = String(r.area).slice(0, LIM.area);
  if (r.st === 'recusado' && r.mot) x.m = String(r.mot).slice(0, 300);
  if (r.tipo === 'evv') { if (r.cat) x.c = String(r.cat).slice(0, LIM.cat); if (colega) x.de = primeiroNome(colega); }
  return x;
}
// Junta o item novo (mesmo rascunho e papel substitui), mais novo primeiro, no máximo PAINEL_MAX.
export function juntarPainel(lista, item) {
  const out = (lista || []).filter(x => x && !(x.i === item.i && x.r === item.r));
  out.push(item);
  return out.sort((a, b) => String(b.d).localeCompare(String(a.d))).slice(0, PAINEL_MAX);
}
// Resumo do mês (AAAA-MM) para o painel: registros confirmados, recusados, "Eu vi você" recebidos e dados, e os pontos
// que o cartão rendeu (mesmas regras do Reconhecimento; a conta oficial é a da folha no Reconhecimento).
export function resumoPainel(lista, mes) {
  const doMes = (lista || []).filter(x => x && String(x.d).slice(0, 7) === mes);
  const reg = doMes.filter(x => x.t !== 'evv' && x.r === 'fez' && x.st === 'ok').length;
  const rec = doMes.filter(x => x.t === 'evv' && x.r === 'recebeu' && x.st === 'ok').length;
  const deu = doMes.filter(x => x.t === 'evv' && (x.r === 'deu' || x.r === 'fez') && x.st === 'ok').length;
  const recus = doMes.filter(x => x.st === 'recusado').length;
  const p = pontosEvv(Array(rec).fill(0), Array(deu).fill(0));
  return { reg, rec, deu, recus, pontos: reg * 5 + p.recebe + p.deu };
}

// ---------- Cartão único (24/12/2026) ----------
// Um QR só para todos (?cs=1). O colaborador digita a matrícula ou o nome completo e o banco devolve o código do cartão
// dele (cartaoidx/{id}). O id é o SHA-256 da chave, e o banco não deixa listar: não existe lista de nomes aberta, só
// responde quem digita a matrícula ou o nome exatos. Nome repetido no cadastro não vale (pede a matrícula).
export const linkUnico = base => `${base}?cs=1`;
const semAcento = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
// 'm:123' (matrícula, sem zeros à esquerda) ou 'n:NOME COMPLETO' (sem acento, maiúsculas, só letras); '' se não serve.
export function chaveBusca(txt) {
  const t = String(txt || '').trim();
  if (/^[\d.\-\s]+$/.test(t)) { const m = t.replace(/\D/g, '').replace(/^0+/, ''); return m.length >= 2 ? 'm:' + m : ''; }
  const n = semAcento(t).toUpperCase().replace(/[^A-Z ]/g, ' ').replace(/\s+/g, ' ').trim();
  return n.split(' ').length >= 2 && n.length >= 5 ? 'n:' + n : '';
}
export async function idBusca(chave) {
  const b = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode('dikma-cartao|' + chave));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}
// Entradas da busca para os cartões ativos: sit = situacaoCartoes(...) com c.mats = [matrículas]. Nome repetido entre
// pessoas diferentes vira c: '' (a tela pede a matrícula). Devolve [{ chave, c }].
export function entradasBusca(sit) {
  const m = new Map();
  const por = (k, cod) => { if (!k) return; const v = m.get(k); m.set(k, v === undefined || v === cod ? cod : ''); };
  for (const x of sit || []) {
    if (!x || x.st !== 'ativo' || !x.cod) continue;
    for (const mt of x.c.mats || [x.c.mat]) por(/\d/.test(String(mt || '')) ? chaveBusca(String(mt).replace(/\D/g, '')) : '', x.cod);
    por(chaveBusca(x.c.nome), x.cod);
  }
  return [...m].map(([chave, c]) => ({ chave, c }));
}
