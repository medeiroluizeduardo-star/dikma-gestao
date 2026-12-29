// Dikma Gestão — checklist de pré-uso dos equipamentos (SESMT e Segurança › Pré-uso desde 29/12/2026; antes ficava
// em Operação › Equipamentos). Contas sem tela e sem
// banco: as mesmas no site e nos testes (testes/preuso.test.mjs).
//
// Como funciona (pedido de 16/12/2026):
// - Um celular ou tablet de campo por área, com uma conta de perfil "Pré-uso" (Operação), que só abre esta tela.
// - O operador lê o QR do crachá (?pu=CÓDIGO) e o QR do equipamento (?pe=TAG), ou escolhe o equipamento na lista.
//   O código do crachá é secreto (não é a matrícula): ninguém faz o checklist em nome de outro digitando um número.
// - Checklist a cada início de turno, no modelo do formulário FO-RED-001 (rev. 06). Itens 1 a 14 são impeditivos:
//   um "N" (não conforme) neles reprova o equipamento ("não usar") e pede foto. Os outros "N" liberam com ressalva.
// - O supervisor dá o visto, trata a anomalia e, se for o caso, confirma a parada com um toque (a parada entra em
//   Equipamentos › Paradas e, por isso, na disponibilidade e na glosa da Medição: nada abre sozinho).
//
// Banco: preuso/{id}  { eq, tipo, modelo, op, cra, data, hora, turno, chave, horim, litros, r: { '1': 'C'|'N'|'X' },
//   nc: { '3': 'descrição' }, st: 'ok'|'ressalva'|'reprovado', nf, minis[], fn[] (item de cada foto), por, porNome, em,
//   obs (observação geral, 29/12), visto: { por, nome, em } | null, parada: { por, nome, em, causa } | null,
//   trat: { '3': { st: 'andamento'|'concluida', acao, resp, prazo, obs, por, nome, em, hist: [...] } }
//   (tratativa antiga, sem st, = concluída; ver ncSituacao).
//   preusoFoto/{id} { pid, ordem, n, dados, por, em } (a foto completa; a miniatura fica em minis[]).
//   crachas/{código} { nome, mat, ativo, por, porNome, em }: o código é o id (quem lê o QR só consegue ler aquele).

// Categorias dos itens (29/12/2026): o operador responde por grupo e a gestão vê onde o equipamento mais falha.
// Os números dos itens continuam os do papel.
export const CATEGORIAS = [
  { k: 'seg', nome: 'Segurança e proteção', itens: [1, 3, 4, 6] },
  { k: 'frei', nome: 'Freios e controle', itens: [8, 12] },
  { k: 'sinal', nome: 'Sinais, luzes e visibilidade', itens: [9, 10, 11, 13, 14] },
  { k: 'flu', nome: 'Fluidos e vazamentos', itens: [2, 15, 16, 17] },
  { k: 'est', nome: 'Rodagem e estrutura', itens: [7, 19, 20, 21] },
  { k: 'imp', nome: 'Mangueiras e implementos', itens: [5, 18, 22] }
];
const CAT_DO_ITEM = Object.fromEntries(CATEGORIAS.flatMap(c => c.itens.map(n => [n, c.k])));
export const nomeCategoria = k => (CATEGORIAS.find(c => c.k === k) || {}).nome || 'Outros';
// Itens do modelo agrupados por categoria, na ordem das categorias (grupos vazios saem).
export function porCategoria(modelo) {
  const its = (modelo || {}).itens || [];
  const g = CATEGORIAS.map(c => ({ k: c.k, nome: c.nome, itens: its.filter(i => i.cat === c.k) })).filter(c => c.itens.length);
  const sem = its.filter(i => !CAT_DO_ITEM[i.n]); if (sem.length) g.push({ k: 'out', nome: 'Outros', itens: sem });
  return g;
}

export const MODELO_PADRAO = {
  id: 'FO-RED-001', rev: '06',
  nome: 'Caminhões média/alta pressão, hiper vácuo, caçamba, mini-pá, retroescavadeira e mini retro',
  obs: 'O checklist é feito com a chave no primeiro estágio.',
  itens: [
    { n: 1, nome: 'Sistema de segurança da máquina', met: 'Verificar bloqueio do cinto (barra de segurança) e bloqueio hidráulico da porta', acao: 'Defeito: comunicar a manutenção' },
    { n: 2, nome: 'Nível de óleo do motor e hidráulico, vazamentos no sistema hidráulico', met: 'Só com o motor frio; verificar visualmente a marca de nível', acao: 'Nível abaixo da marca: comunicar a manutenção' },
    { n: 3, nome: 'Extintor de incêndio', met: 'Verificar a validade, o lacre e a carga', acao: 'Substituir caso de irregularidade' },
    { n: 4, nome: 'Proteção das partes móveis', met: 'Inspeção visual', acao: 'Defeito: comunicar a manutenção' },
    { n: 5, nome: 'Mangueiras e pistola', met: 'Inspeção visual', acao: 'Defeito: comunicar a manutenção' },
    { n: 6, nome: 'Sinalização e isolamento (cones, calços, corrente, corda)', met: 'Verificar se estão no equipamento', acao: 'Comunicar reposição caso não tenha' },
    { n: 7, nome: 'Rodas e pneus', met: 'Verificar a condição visualmente', acao: 'Desgaste: comunicar a manutenção' },
    { n: 8, nome: 'Freios', met: 'Verificar se estão funcionando', acao: 'Defeito: comunicar a manutenção' },
    { n: 9, nome: 'Alarmes sonoros: ré, buzina, cinto, freio estacionário', met: 'Verificar integridade e se está acoplando', acao: 'Defeito: comunicar a manutenção' },
    { n: 10, nome: 'Câmera de ré', met: 'Verificar integridade e se a máquina possui a identificação', acao: 'Defeito: comunicar a manutenção' },
    { n: 11, nome: 'Luz do painel, interruptores e botões', met: 'Verificar se estão funcionando', acao: 'Defeito: comunicar a manutenção' },
    { n: 12, nome: 'Retardador de velocidade (freio motor, elétrico ou hidráulico)', met: 'Verificar se está funcionando', acao: 'Defeito: comunicar a manutenção' },
    { n: 13, nome: 'Espelhos retrovisores, para-brisa e limpador', met: 'Verificar visualmente as condições', acao: 'Defeito: comunicar a manutenção' },
    { n: 14, nome: 'Farol alto e baixo, setas, luz de ré, luz de freio, pisca-alerta', met: 'Verificar se está funcionando e a condição', acao: 'Defeito: comunicar a manutenção' },
    { n: 15, nome: 'Nível de óleo diesel', met: 'Verificar no painel', acao: 'Na reserva: solicitar abastecimento' },
    { n: 16, nome: 'Nível de água do radiador', met: 'Só com o motor frio; verificar visualmente a marca', acao: 'Abaixo do mínimo: comunicar a manutenção' },
    { n: 17, nome: 'Lubrificação', met: 'Inspeção visual', acao: 'Solicitar lubrificação conforme o plano do equipamento' },
    { n: 18, nome: 'Tubulações e mangotes', met: 'Verificar visualmente as condições', acao: 'Defeito: comunicar a manutenção' },
    { n: 19, nome: 'Pinos e buchas', met: 'Verificar durante o teste inicial se há folga', acao: 'Folga: comunicar a manutenção' },
    { n: 20, nome: 'Lataria', met: 'Verificar visualmente a condição', acao: 'Defeito: comunicar a manutenção' },
    { n: 21, nome: 'Horímetro, tacógrafo e hodômetro', met: 'Verificar se está funcionando', acao: 'Defeito: comunicar a manutenção' },
    { n: 22, nome: 'Enxada, concha, bico de pato e garfo', met: 'Verificar visualmente as condições', acao: 'Defeito: comunicar a manutenção' }
  ].map(i => ({ ...i, imp: i.n <= 14, cat: CAT_DO_ITEM[i.n] })),
  emergencia: [
    ['Problemas com a partida do equipamento', 'Não fazer chupeta, não mexer em caixas de fusíveis nem no chicote elétrico. Acionar o supervisor da operação e a equipe de manutenção.'],
    ['Problemas com a temperatura do motor ou com o nível do fluido de arrefecimento', 'Não completar a água do reservatório, mesmo com o equipamento desligado e frio. NUNCA retirar a tampa do radiador. Paralisar em local seguro, acionar o supervisor/líder e reportar à manutenção.'],
    ['Luz de alerta, sinal sonoro de falha ou códigos de falha', 'Paralisar a atividade, acionar o supervisor/líder e reportar à manutenção.'],
    ['Parada súbita ou falha no funcionamento normal', 'Verificar se o local não oferece risco ao operador, à operação ou ao trânsito. Sinalizar o local, acionar o supervisor/líder e reportar à manutenção, informando a urgência da remoção.'],
    ['Vazamento de óleo', 'Paralisar o equipamento, providenciar a contenção, acionar o supervisor/líder e reportar à manutenção.']
  ]
};
// Checklist do tipo do equipamento (17/12/2026): o FO-RED-001 vale para caminhões e máquinas, mas alguns itens só
// existem num grupo. Caminhões (média/alta pressão, hiper vácuo, caçamba): mangueiras e pistola (5), tubulações e
// mangotes (18). Máquinas (mini pá, retro, mini retro): pinos e buchas (19), enxada/concha/bico de pato/garfo (22).
// Tipo desconhecido: o formulário inteiro. Os números dos itens continuam os do papel.
const semAcentoU = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
export function grupoTipo(tipo) {
  const t = semAcentoU(tipo);
  if (/CAMINH|PRESS|VACUO|CACAMBA|HIPER/.test(t)) return 'caminhao';
  if (/MINI ?PA|CARREGADEIRA|RETRO|ESCAVADEIRA/.test(t)) return 'maquina';
  return '';
}
export const SO_GRUPO = { 5: 'caminhao', 18: 'caminhao', 19: 'maquina', 22: 'maquina' };
export const GRUPO_NOME = { caminhao: 'Caminhões (média/alta pressão, hiper vácuo, caçamba)', maquina: 'Máquinas (mini pá, retro, mini retro)' };
export function modeloDoTipo(tipo, modelo = MODELO_PADRAO) {
  const g = grupoTipo(tipo); if (!g) return modelo;
  return { ...modelo, grupo: g, itens: modelo.itens.filter(i => !SO_GRUPO[i.n] || SO_GRUPO[i.n] === g) };
}
export const RESPOSTAS = { C: 'Conforme', N: 'Não conforme', X: 'Não aplicável' };
export const ST = { ok: 'Liberado', ressalva: 'Liberado com ressalva', reprovado: 'Reprovado: não usar', pendente: 'Sem checklist' };
export const ST_COR = { ok: 'ok', ressalva: 'atencao', reprovado: 'critico', pendente: 'info' };
export const LIM = { fotos: 4, desc: 300, obs: 300, nome: 120 };
// Um checklist vale para a jornada: depois de JORNADA_H horas, o operador está "sem checklist" de novo.
export const JORNADA_H = 13;

const limpa = s => String(s ?? '').replace(/\s+/g, ' ').trim();
const num = v => { const t = String(v ?? '').trim().replace(',', '.'); if (!t) return null; const n = Number(t); return Number.isFinite(n) ? n : NaN; };

// Resultado das respostas: reprovado (N em impeditivo), ressalva (N em outro) ou ok.
export function avaliar(r, modelo = MODELO_PADRAO) {
  const ncs = modelo.itens.filter(i => (r || {})[i.n] === 'N');
  const imp = ncs.filter(i => i.imp);
  return { st: imp.length ? 'reprovado' : ncs.length ? 'ressalva' : 'ok', ncs: ncs.map(i => i.n), imp: imp.map(i => i.n) };
}

// Confere o checklist antes de gravar. x = { r, nc, fn (itens com foto), chave, horim, litros, turno, obs }.
// Devolve { ok, erro, item, faltam[] }.
export function conferirChecklist(x, modelo = MODELO_PADRAO) {
  const r = x.r || {}; const faltam = modelo.itens.filter(i => !['C', 'N', 'X'].includes(r[i.n])).map(i => i.n);
  if (!x.chave) return { ok: false, erro: 'Confirme que a chave está no primeiro estágio.', faltam };
  if (!['ADM', 'Turno'].includes(x.turno)) return { ok: false, erro: 'Escolha o horário: ADM ou Turno.', faltam };
  if (faltam.length) return { ok: false, erro: `Responda todos os itens (falta${faltam.length > 1 ? 'm' : ''}: ${faltam.join(', ')}).`, faltam };
  const horim = num(x.horim), litros = num(x.litros);
  if (Number.isNaN(horim) || (horim != null && (horim < 0 || horim > 999999))) return { ok: false, erro: 'Horímetro inválido: use só números (ex.: 1520,5).', faltam };
  if (Number.isNaN(litros) || (litros != null && (litros < 0 || litros > 2000))) return { ok: false, erro: 'Litros de combustível inválidos (0 a 2000).', faltam };
  const av = avaliar(r, modelo); const nc = {};
  for (const n of av.ncs) {
    const d = limpa((x.nc || {})[n]).slice(0, LIM.desc);
    if (d.length < 3) return { ok: false, erro: `Descreva o problema do item ${n}.`, faltam: [n] };
    nc[n] = d;
  }
  const comFoto = new Set((x.fn || []).map(Number));
  const semFoto = av.imp.filter(n => !comFoto.has(n));
  if (semFoto.length) return { ok: false, erro: `Item impeditivo não conforme pede foto (item ${semFoto.join(', ')}).`, faltam: semFoto };
  const rr = {}; for (const i of modelo.itens) rr[i.n] = r[i.n];
  const obs = limpa(x.obs).slice(0, LIM.obs);
  return { ok: true, faltam: [], item: { modelo: modelo.id, r: rr, nc, ...(obs ? { obs } : {}), st: av.st, chave: true, turno: x.turno, horim: horim == null ? null : Math.round(horim * 10) / 10, litros: litros == null ? null : Math.round(litros * 10) / 10 } };
}

// Momento do checklist em ms (data 'AAAA-MM-DD' + hora 'HH:MM', hora local).
export const momento = p => { const [y, m, d] = String(p.data || '').split('-').map(Number); const [h, mi] = String(p.hora || '00:00').split(':').map(Number); return new Date(y, (m || 1) - 1, d || 1, h || 0, mi || 0).getTime(); };
const recentes = l => (l || []).filter(p => p && !p.apagado).sort((a, b) => momento(b) - momento(a));
// O último checklist do crachá (ou do nome) ainda dentro da jornada (agora em ms). null = pendente.
export function doOperador(lista, chave, agora) {
  const k = String(chave || ''); const nome = limpa(k).toUpperCase();
  const p = recentes(lista).find(x => x.cra === k || (nome && limpa(x.op).toUpperCase() === nome));
  return p && agora - momento(p) <= JORNADA_H * 3600e3 ? p : null;
}
export const doEquipamento = (lista, eq, agora) => { const p = recentes(lista).find(x => x.eq === eq); return p && agora - momento(p) <= JORNADA_H * 3600e3 ? p : null; };
// Situação para a consulta: ok, ressalva, reprovado ou pendente (sem checklist na jornada).
export const situacao = p => (p ? p.st || 'ok' : 'pendente');

// Acompanhamento das não conformidades (29/12/2026): cada item N do checklist é uma ocorrência que passa por
// aberta → em tratamento (ação, responsável e prazo) → concluída. A tratativa antiga (sem st) conta como concluída.
export const NC_SIT = { aberta: 'Aberta', andamento: 'Em tratamento', concluida: 'Concluída' };
export const NC_COR = { aberta: 'critico', andamento: 'atencao', concluida: 'ok' };
export const ncSituacao = t => (!t ? 'aberta' : t.st === 'andamento' ? 'andamento' : 'concluida');
// Prazo sugerido: impeditivo no dia seguinte (o equipamento está parado); o resto em 7 dias.
export const PRAZO_DIAS = { imp: 1, outro: 7 };
const DIA = 864e5;
const isoDia = ms => { const d = new Date(ms); const z = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; };
export function prazoSugerido(p, n, modelo = MODELO_PADRAO) {
  const it = modelo.itens.find(i => i.n === +n); return isoDia(momento(p) + (it && it.imp ? PRAZO_DIAS.imp : PRAZO_DIAS.outro) * DIA);
}
// Todas as não conformidades da lista, uma linha por item N: { p, n, desc, imp, cat, sit, t, dias (aberta há),
// prazo, atrasada }. Ordem: abertas e atrasadas primeiro, impeditivas antes, mais velhas antes.
export function naoConformidades(lista, agora, modelo = MODELO_PADRAO) {
  const hoje = isoDia(agora); const out = [];
  for (const p of recentes(lista)) for (const k of Object.keys(p.nc || {})) {
    const n = +k; const it = /** @type {any} */ (modelo.itens.find(i => i.n === n) || {}); const t = (p.trat || {})[k] || null; const sit = ncSituacao(t);
    const prazo = (t && t.prazo) || prazoSugerido(p, n, modelo);
    out.push({ p, n, desc: p.nc[k], imp: !!it.imp, cat: it.cat || 'out', nome: it.nome || `Item ${n}`, sit, t, prazo,
      dias: Math.max(0, Math.floor((agora - momento(p)) / DIA)), atrasada: sit !== 'concluida' && prazo < hoje });
  }
  const o = { aberta: 0, andamento: 1, concluida: 2 };
  return out.sort((a, b) => o[a.sit] - o[b.sit] || (+b.atrasada - +a.atrasada) || (+b.imp - +a.imp) || momento(a.p) - momento(b.p));
}
// Contagem para os números do topo.
export function resumoNc(l) {
  const r = { aberta: 0, andamento: 0, concluida: 0, atrasadas: 0, impAbertas: 0 };
  for (const x of l) { r[x.sit]++; if (x.atrasada) r.atrasadas++; if (x.imp && x.sit !== 'concluida') r.impAbertas++; }
  return r;
}
// Nova tratativa de um item: guarda o passo anterior em hist (o que foi feito, por quem e quando).
// x = { st, acao, resp, prazo, obs }; quem = { por, nome, em }.
export function novaTratativa(ant, x, quem) {
  const st = x.st === 'concluida' ? 'concluida' : 'andamento';
  const acao = limpa(x.acao).slice(0, LIM.obs), resp = limpa(x.resp).slice(0, 80), obs = limpa(x.obs).slice(0, LIM.obs);
  const prazo = /^\d{4}-\d{2}-\d{2}$/.test(String(x.prazo || '')) ? x.prazo : '';
  if (st === 'andamento' && acao.length < 3) return { ok: false, erro: 'Descreva a ação que vai ser feita.' };
  if (st === 'andamento' && !prazo) return { ok: false, erro: 'Informe o prazo.' };
  if (st === 'concluida' && acao.length < 3 && obs.length < 3) return { ok: false, erro: 'Diga o que foi feito para concluir.' };
  const passo = { st, acao, resp, prazo, obs, nome: quem.nome || '', em: quem.em };
  const hist = [...((ant && ant.hist) || (ant ? [{ st: ncSituacao(ant), acao: ant.acao || '', resp: ant.resp || '', prazo: ant.prazo || '', obs: ant.obs || '', nome: ant.nome || '', em: ant.em || 0 }] : [])), passo].slice(-20);
  return { ok: true, t: { ...passo, por: quem.por, hist } };
}
// Anomalias abertas: itens N ainda não concluídos (abertos ou em tratamento), das mais novas para as mais velhas.
export function anomaliasAbertas(lista) {
  const out = [];
  for (const p of recentes(lista)) for (const n of Object.keys(p.nc || {})) if (ncSituacao((p.trat || {})[n]) !== 'concluida') out.push({ p, n: +n, desc: p.nc[n] });
  return out;
}
// Equipamentos com irregularidades (29/12): por equipamento, no período da lista: checklists, % sem anomalia,
// reprovados, não conformidades abertas, o item que mais falha e o último checklist. Os piores primeiro.
export function porEquipamento(lista, frota = []) {
  const m = new Map(); const tipo = new Map((frota || []).map(f => [f.id, f.tipo || '']));
  for (const f of frota || []) m.set(f.id, { eq: f.id, tipo: f.tipo || '', n: 0, ok: 0, reprov: 0, ress: 0, abertas: 0, imp: 0, itens: {}, ult: null });
  for (const p of recentes(lista)) {
    const x = m.get(p.eq) || { eq: p.eq, tipo: p.tipo || tipo.get(p.eq) || '', n: 0, ok: 0, reprov: 0, ress: 0, abertas: 0, imp: 0, itens: {}, ult: null }; m.set(p.eq, x);
    x.n++; if (!x.ult) x.ult = p;
    if (p.st === 'ok') x.ok++; else if (p.st === 'reprovado') x.reprov++; else x.ress++;
    for (const k of Object.keys(p.nc || {})) {
      x.itens[k] = (x.itens[k] || 0) + 1;
      if (ncSituacao((p.trat || {})[k]) !== 'concluida') { x.abertas++; if (+k <= 14) x.imp++; }
    }
  }
  return [...m.values()].map(x => {
    const top = Object.entries(x.itens).sort((a, b) => b[1] - a[1])[0];
    const crit = x.imp > 0 || (x.ult && x.ult.st === 'reprovado') ? 'critico' : x.abertas > 0 || x.reprov > 0 ? 'atencao' : x.n ? 'ok' : 'pendente';
    return { ...x, conf: x.n ? Math.round(x.ok / x.n * 100) : null, top: top ? { n: +top[0], vezes: top[1] } : null, crit };
  }).sort((a, b) => ({ critico: 0, atencao: 1, ok: 2, pendente: 3 })[a.crit] - ({ critico: 0, atencao: 1, ok: 2, pendente: 3 })[b.crit] || b.abertas - a.abertas || b.reprov - a.reprov || a.eq.localeCompare(b.eq));
}
// Não conformidades por categoria (para ver onde a frota mais falha).
export function ncPorCategoria(lista) {
  const c = Object.fromEntries(CATEGORIAS.map(x => [x.k, 0]));
  for (const p of recentes(lista)) for (const k of Object.keys(p.nc || {})) { const ck = CAT_DO_ITEM[+k]; if (ck) c[ck]++; }
  return CATEGORIAS.map(x => ({ k: x.k, nome: x.nome, n: c[x.k] }));
}
// Quadro do dia: o último checklist de cada equipamento da frota no dia (data 'AAAA-MM-DD').
export function quadroDoDia(lista, frota, data) {
  const doDia = recentes(lista).filter(p => p.data === data);
  const porEq = new Map(); for (const p of doDia) if (!porEq.has(p.eq)) porEq.set(p.eq, p);
  const linhas = (frota || []).map(f => ({ eq: f.id, tipo: f.tipo || '', p: porEq.get(f.id) || null }));
  for (const [eq, p] of porEq) if (!linhas.some(l => l.eq === eq)) linhas.push({ eq, tipo: p.tipo || '', p });
  const ordem = { reprovado: 0, ressalva: 1, ok: 2, pendente: 3 };
  linhas.sort((a, b) => ordem[situacao(a.p)] - ordem[situacao(b.p)] || a.eq.localeCompare(b.eq));
  const n = { ok: 0, ressalva: 0, reprovado: 0, pendente: 0 }; for (const l of linhas) n[situacao(l.p)]++;
  return { linhas, n, feitos: doDia.length };
}
// Histórico filtrado: f = { eq, op, de, ate, st }.
export function historico(lista, f = {}) {
  const op = limpa(f.op).toUpperCase();
  return recentes(lista).filter(p => (!f.eq || p.eq === f.eq) && (!op || limpa(p.op).toUpperCase().includes(op)) && (!f.de || p.data >= f.de) && (!f.ate || p.data <= f.ate) && (!f.st || p.st === f.st));
}

// Código secreto do crachá: 12 letras/números minúsculos (sem 0/o/1/l para não confundir se alguém digitar).
const ALFA = 'abcdefghijkmnpqrstuvwxyz23456789';
export function novoCodigo(rnd) {
  const b = new Uint8Array(12);
  if (rnd) for (let i = 0; i < 12; i++) b[i] = rnd(i); else globalThis.crypto.getRandomValues(b);
  return [...b].map(x => ALFA[x % ALFA.length]).join('');
}
export const codigoOk = c => typeof c === 'string' && /^[a-z2-9]{12}$/.test(c);
// Links dos QR: o do crachá abre o checklist (celular de campo) ou a consulta (quem faz a interação).
export const linkCracha = (base, cod) => `${base}?pu=${cod}`;
export const linkEq = (base, eq) => `${base}?pe=${encodeURIComponent(eq)}`;
// Horário pela escala do operador (4x4 = Turno; o resto, ADM).
// Consulta sem login (16/12): quem é de fora da Dikma lê o QR do crachá ou do equipamento e vê só o essencial
// (situação, equipamento, hora, o primeiro nome e as respostas com a descrição das anomalias; sem fotos). Um documento por crachá e por equipamento,
// regravado a cada checklist (preusoPub/c_CÓDIGO e preusoPub/e_TAG).
export const idPublico = (tipo, v) => (tipo === 'c' ? 'c_' + String(v || '') : 'e_' + encodeURIComponent(String(v || '')).slice(0, 60));
export const primeiroNome = n => (String(n || '').trim().split(/\s+/)[0] || '').slice(0, 30);
export const resumoPublico = d => ({ eq: String(d.eq || '').slice(0, 30), tipo: String(d.tipo || '').slice(0, 40), op: primeiroNome(d.op), data: d.data, hora: d.hora, turno: d.turno || '', st: d.st, nnc: Object.keys(d.nc || {}).length, r: { ...(d.r || {}) }, nc: Object.fromEntries(Object.entries(d.nc || {}).map(([n, t]) => [n, String(t || '').slice(0, LIM.desc)])) });
// Histórico do crachá (16/12): o resumo do crachá guarda os últimos PUB_HIST checklists (o mais novo primeiro), para o
// operador ver os dele no celular de campo sem que a conta do celular leia os checklists de todos.
export const PUB_HIST = 5;
const CAMPOS_PUB = ['eq', 'tipo', 'op', 'data', 'hora', 'turno', 'st', 'nnc', 'r', 'nc'];
export function juntarHist(ant, novo) {
  const h = !ant ? [] : Array.isArray(ant.hist) ? ant.hist : ant.data ? [Object.fromEntries(CAMPOS_PUB.filter(k => k in ant).map(k => [k, ant[k]]))] : [];
  return [novo, ...h].slice(0, PUB_HIST);
}
export const situacaoPublica = (p, agora) => (p && p.data && agora - momento(p) <= JORNADA_H * 3600e3 ? p.st || 'ok' : 'pendente');
export const turnoDe = op => (op && op.escala === '4x4' ? 'Turno' : 'ADM');

// Checklist preenchido por quem é de fora da Dikma, sem login (17/12/2026, resposta P1 do plano: "Sim"). Vai para a
// coleção preusoExt (só cria; quem tem login no pré-uso lê). Sem fotos: o impeditivo não conforme fica com o aviso
// "sem foto (externo)" para a equipe conferir. x = { eq, tipo, nome, empresa, doc, turno, r, nc }.
export const LIM_EXT = { nome: 60, empresa: 60, doc: 20 };
export function conferirExterno(x, modelo = MODELO_PADRAO) {
  const nome = limpa(x.nome).slice(0, LIM_EXT.nome), empresa = limpa(x.empresa).slice(0, LIM_EXT.empresa), docu = limpa(x.doc).slice(0, LIM_EXT.doc);
  const eq = limpa(x.eq).toUpperCase().slice(0, 30);
  if (!eq) return { ok: false, erro: 'Equipamento não identificado: leia o QR do equipamento de novo.' };
  if (nome.length < 3) return { ok: false, erro: 'Informe o seu nome.' };
  if (empresa.length < 2) return { ok: false, erro: 'Informe a sua empresa.' };
  const r = x.r || {}; const faltam = modelo.itens.filter(i => !['C', 'N', 'X'].includes(r[i.n])).map(i => i.n);
  if (faltam.length) return { ok: false, erro: `Responda todos os itens (falta${faltam.length > 1 ? 'm' : ''}: ${faltam.join(', ')}).`, faltam };
  const av = avaliar(r, modelo); const nc = {};
  for (const n of av.ncs) {
    const d = limpa((x.nc || {})[n]).slice(0, LIM.desc);
    if (d.length < 3) return { ok: false, erro: `Descreva o problema do item ${n}.`, faltam: [n] };
    nc[n] = d;
  }
  const rr = {}; for (const i of modelo.itens) rr[i.n] = r[i.n];
  return { ok: true, item: { eq, tipo: limpa(x.tipo).slice(0, 40), nome, empresa, doc: docu, turno: ['ADM', 'Turno'].includes(x.turno) ? x.turno : '', r: rr, nc, st: av.st, nnc: av.ncs.length, orig: 'externo' } };
}
