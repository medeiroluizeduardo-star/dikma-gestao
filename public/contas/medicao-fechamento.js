// Módulo Medição (sem tela): conferência (alertas), efetivo real e fechamento do mês com foto congelada.
// A medição é a base do faturamento ao cliente (ArcelorMittal): nada fecha com dia sem validação do RH ou com alerta
// sem resposta, e o mês fechado guarda os números de quando foi fechado (foto). Se algo mudar depois, a Conferência acusa.
// Documento do fechamento: medFech/{AAAA-MM} (firestore.rules) =
//   { st: aberto | conferido | fechado, ver (versão, sobe a cada fechamento), conf: { por, nome, em } (quem conferiu),
//     fech: { por, nome, em } (quem fechou), snap: { patio: foto, bateria: foto } (números do fechamento),
//     just: { idDoAlerta: { txt, por, nome, em } } (justificativa dos alertas amarelos),
//     ref: { patio: { prev, real, eq }, bateria: {...} } (números da planilha oficial, para comparar),
//     hist: [{ a: ação, nome, em, mot? }] (as últimas 100), atualizadoPor, atualizadoEm }
// Contas usadas pela tela (telas/medicao-modulo.js) e pelos testes (testes/medicao-fechamento.test.mjs).
import { FUNCOES, origemLinha, contratado, linhaDe, nomeVaga } from './medicao-contrato.js';

export const NIVEL = {
  critico: { nome: 'Corrigir antes de fechar', tom: 'critico', ordem: 0 },
  atencao: { nome: 'Conferir e justificar', tom: 'atencao', ordem: 1 },
  info: { nome: 'Para saber', tom: 'info', ordem: 2 }
};
export const ST_FECH = {
  aberto: { nome: 'Em conferência', tom: 'atencao' },
  conferido: { nome: 'Conferida, falta fechar', tom: 'info' },
  fechado: { nome: 'Fechada', tom: 'ok' }
};
export const HIST_MAX = 100;
const ST_EF_NOME = { pendente: 'não enviado', antigo: 'sem registro', enviado: 'enviado, falta o RH validar', devolvido: 'devolvido pelo RH', aberto: 'reaberto' };
const dBR = dt => `${dt.slice(8, 10)}/${dt.slice(5, 7)}`;
const lista = (xs, n = 8) => (xs.length <= n ? xs.join(', ') : `${xs.slice(0, n).join(', ')} e mais ${xs.length - n}`);
const r2 = x => Math.round((Number(x) || 0) * 100) / 100;
const semAc = s => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();

// ---- Conferência: os alertas de um conjunto no mês ----
// Entradas (já calculadas pela tela):
//   areasDias: [{ dt, area, st }] status do Efetivo do dia de cada área com gente (st de contas/efetivo-dia.js)
//   difsRH:    [{ dt, area, nome, de, para }] o que o líder enviou × o que ficou na Frequência depois do RH
//   difsPonto: [{ dt, nome, escala, ponto, val, bate }] presença da Frequência × ponto do Senior (só quem tem matrícula e ponto
//              no dia); val = texto da validação do RH na Folha de ponto (validada sai do alerta); bate = já não difere (vale o ponto)
//   pessoas:   [{ nome, cargo, mat, turno }] quem entra na medição do conjunto · depara: config do contrato
//   equip:     [{ id, tipo, semHoras: [dt] }] equipamentos do contrato sem horas em dia útil
//   paradasSemCausa: [{ dt, eq }] · cfgSalvo: o contratado do conjunto já foi conferido e salvo
//   escMes: { st } da Escala do mês (null = não montada)
// Devolve [{ id, nivel, tipo, titulo, det, ir }]. O id não muda de um dia para o outro (a justificativa fica presa a ele).
export function alertasConj({ k, nome, areasDias = [], difsRH = [], difsPonto = [], pessoas = [], depara = {}, equip = [], paradasSemCausa = [], eqSemTipo = [], cfgSalvo = true, escMes, difsHE = [], admFds = [], heSem = [] }) {
  const out = []; const N = nome || k;
  // 1) Dias sem validação do RH (dias antigos, de antes do Efetivo do dia, ficam num alerta amarelo só)
  const porDia = new Map(); const antigos = new Set();
  for (const a of areasDias) {
    if (a.st === 'validado') continue;
    if (a.st === 'antigo') { antigos.add(a.dt); continue; }
    (porDia.get(a.dt) || porDia.set(a.dt, []).get(a.dt)).push(a);
  }
  for (const [dt, as] of [...porDia.entries()].sort()) {
    out.push({ id: `naoval|${k}|${dt}`, nivel: 'critico', tipo: 'Frequência', titulo: `${N} · ${dBR(dt)}: ${as.length} ${as.length === 1 ? 'área sem' : 'áreas sem'} validação do RH`,
      det: as.map(a => `${a.area} (${ST_EF_NOME[a.st] || a.st})`).join(' · '), ir: 'afreq' });
  }
  if (antigos.size) {
    const ds = [...antigos].sort();
    out.push({ id: `antigo|${k}|${ds[0].slice(0, 7)}`, nivel: 'atencao', tipo: 'Frequência', titulo: `${N}: ${ds.length} ${ds.length === 1 ? 'dia' : 'dias'} de antes do envio ao RH (sem registro de validação)`,
      det: `Dias ${lista(ds.map(dBR), 12)}. Confira a Frequência desses dias e justifique.`, ir: 'afreq' });
  }
  // 2) O RH mudou o que o líder enviou (só para saber: o que vale é o validado)
  const rh = new Map();
  for (const d of difsRH) { const ch = `${d.dt}|${d.area}`; (rh.get(ch) || rh.set(ch, []).get(ch)).push(d); }
  for (const [ch, ds] of [...rh.entries()].sort()) {
    const [dt, area] = ch.split('|');
    out.push({ id: `rh|${k}|${ch}`, nivel: 'info', tipo: 'Escala × Frequência', titulo: `${N} · ${dBR(dt)} · ${area}: o RH mudou ${ds.length} ${ds.length === 1 ? 'pessoa' : 'pessoas'} depois do envio do líder`,
      det: lista(ds.map(d => `${d.nome} (líder: ${d.de || 'vazio'} → RH: ${d.para || 'vazio'})`), 10), ir: 'afreq' });
  }
  // 3) Frequência × ponto do Senior, por dia
  const pt = new Map(); const vals = [];
  for (const d of difsPonto) { if (d.val) { vals.push(d); continue; } (pt.get(d.dt) || pt.set(d.dt, []).get(d.dt)).push(d); }
  for (const [dt, ds] of [...pt.entries()].sort()) {
    out.push({ id: `ponto|${k}|${dt}`, nivel: 'critico', tipo: 'Ponto', titulo: `${N} · ${dBR(dt)}: ${ds.length} ${ds.length === 1 ? 'diferença' : 'diferenças'} entre a Frequência e o ponto, a validar`,
      det: lista(ds.map(d => `${d.nome} (Frequência: ${d.escala || 'vazio'}, ponto: ${d.ponto || 'vazio'})`), 10) + '. Decida em cada uma: vale o ponto ou vale a escala (justificar não basta: a diferença precisa de decisão).', ir: 'aponto', aValidar: ds.length });
  }
  // 3b) As já validadas pelo RH (selo): só para saber, não pedem justificativa
  if (vals.length) {
    const ord = vals.slice().sort((a, b) => a.dt.localeCompare(b.dt) || String(a.nome).localeCompare(String(b.nome)));
    out.push({ id: `pontoval|${k}|${ord[0].dt.slice(0, 7)}`, nivel: 'info', tipo: 'Ponto validado', titulo: `${N}: ${vals.length} ${vals.length === 1 ? 'diferença do ponto validada' : 'diferenças do ponto validadas'} pelo RH`,
      det: lista(ord.map(d => `${d.nome} ${dBR(d.dt)} (${d.val.split(' · ')[0]}${d.bate ? ', escala ajustada' : ''})`), 12), ir: 'aponto', selo: true });
  }
  // 4) Cargo contado como Executante sem ninguém confirmar, e pessoa sem cargo
  const cg = new Map();
  for (const p of pessoas) {
    if (origemLinha(p.cargo, p.turno, depara) !== 'padrao') continue;
    const ch = `${semAc(p.cargo) || 'SEM CARGO'}|${p.turno ? 'T' : 'A'}`; (cg.get(ch) || cg.set(ch, []).get(ch)).push(p.nome);
  }
  for (const [ch, ns] of [...cg.entries()].sort()) {
    const [c, t] = ch.split('|');
    out.push({ id: `cargo|${k}|${ch}`, nivel: 'atencao', tipo: 'Cadastro', titulo: c === 'SEM CARGO' ? `${N}: ${ns.length} ${ns.length === 1 ? 'pessoa sem cargo' : 'pessoas sem cargo'} na ficha (contadas como Executante ${t === 'T' ? 'Turno' : 'Adm'})`
      : `${N}: cargo “${c}” (${t === 'T' ? 'turno' : 'ADM'}) contado como Executante sem confirmação`, det: lista(ns.sort(), 10), ir: c === 'SEM CARGO' ? 'rcolab' : 'cfg' });
  }
  // 5) Sem matrícula: não dá para conferir com o ponto
  const sm = pessoas.filter(p => !p.mat).map(p => p.nome).sort();
  if (sm.length) out.push({ id: `semmat|${k}`, nivel: 'atencao', tipo: 'Cadastro', titulo: `${N}: ${sm.length} ${sm.length === 1 ? 'pessoa sem matrícula' : 'pessoas sem matrícula'} (não dá para conferir com o ponto)`, det: lista(sm, 10), ir: 'rcolab' });
  // 6) Equipamentos do contrato sem horas em dia útil e paradas sem causa
  for (const e of equip) {
    if (!e.semHoras || !e.semHoras.length) continue;
    out.push({ id: `eqsem|${k}|${e.id}`, nivel: 'atencao', tipo: 'Equipamentos', titulo: e.nome ? `${N} · ${e.nome}: faltou equipamento lançado em ${e.semHoras.length} ${e.semHoras.length === 1 ? 'dia útil' : 'dias úteis'}` : `${N} · ${`${e.tipo || ''} ${e.id}`.trim()}: sem horas lançadas em ${e.semHoras.length} ${e.semHoras.length === 1 ? 'dia útil' : 'dias úteis'}`,
      det: `Dias ${lista(e.semHoras.map(dBR), 15)}. ${e.nome ? 'Nesses dias foram lançados menos equipamentos do que o contrato prevê: a vaga sem lançamento conta zero hora para o cliente.' : 'Sem lançamento, o dia conta zero hora para o cliente.'}`, ir: 'elanc' });
  }
  if (eqSemTipo.length) out.push({ id: `eqtipo|${k}`, nivel: 'atencao', tipo: 'Equipamentos', titulo: `${N}: ${eqSemTipo.length} ${eqSemTipo.length === 1 ? 'equipamento lançado com tipo' : 'equipamentos lançados com tipo'} que não entra na medição`,
    det: `${lista(eqSemTipo, 10)}. Confira o tipo no cadastro da frota (Média pressão, Alta pressão, Mini Pá, Retro ou Mini Retro).`, ir: 'elanc' });
  if (paradasSemCausa.length) out.push({ id: `parsem|${k}`, nivel: 'atencao', tipo: 'Equipamentos', titulo: `${N}: ${paradasSemCausa.length} ${paradasSemCausa.length === 1 ? 'parada sem causa' : 'paradas sem causa'} (descontam como quebra)`,
    det: lista(paradasSemCausa.map(p => `${p.eq} em ${dBR(p.dt)}`), 10), ir: 'elanc' });
  // 6b) Hora extra da escala × do ponto (a Medição soma a do ponto) e ADM trabalhando em fim de semana/feriado sem hora extra no ponto
  if (difsHE.length) {
    const so = difsHE.filter(d => d.escala && !d.ponto), sp = difsHE.filter(d => !d.escala && d.ponto);
    out.push({ id: `hedif|${k}`, nivel: 'atencao', tipo: 'Hora extra', titulo: `${N}: hora extra diferente entre a escala e o ponto em ${difsHE.length} ${difsHE.length === 1 ? 'pessoa-dia' : 'pessoas-dia'}`,
      det: [so.length ? `Na escala e não no ponto (não entra na medição): ${lista(so.map(d => `${d.nome} ${dBR(d.dt)}`), 10)}` : '', sp.length ? `No ponto e não na escala: ${lista(sp.map(d => `${d.nome} ${dBR(d.dt)} (${String(d.ponto).replace('.', ',')} h)`), 10)}` : ''].filter(Boolean).join('. ') + '.', ir: 'aponto' });
  }
  // 30/12/2026: só fatura hora extra a pedido da ArcelorMittal; a que está no ponto sem "a pedido de" fica fora até classificar.
  if (heSem.length) { const h = Math.round(heSem.reduce((t, d) => t + (d.h || 0), 0) * 100) / 100;
    out.push({ id: `hesem|${k}`, nivel: 'atencao', tipo: 'Hora extra', titulo: `${N}: ${String(h).replace('.', ',')} h de hora extra sem "a pedido de" (${heSem.length} ${heSem.length === 1 ? 'pessoa-dia' : 'pessoas-dia'}), fora do faturamento`,
      det: `${lista(heSem.map(d => `${d.nome} ${dBR(d.dt)}`), 10)}. Só entra na medição a hora extra a pedido da ArcelorMittal: marque o "a pedido de" na Escala do dia, Frequência ou RH › Horas extras.`, ir: 'afreq' }); }
  if (admFds.length) out.push({ id: `admfds|${k}`, nivel: 'info', tipo: 'Hora extra', titulo: `${N}: ${admFds.length} ${admFds.length === 1 ? 'dia de ADM trabalhado' : 'dias de ADM trabalhados'} em fim de semana ou feriado sem hora extra no ponto`,
    det: `${lista(admFds.map(d => `${d.nome} ${dBR(d.dt)}`), 10)}. O ADM não tem previsto nesses dias: sem hora extra no ponto, o trabalho não entra na medição.`, ir: 'aponto' });
  // 7) Contratado nunca conferido e Escala do mês
  if (!cfgSalvo) out.push({ id: `cfg|${k}`, nivel: 'atencao', tipo: 'Contrato', titulo: `${N}: o contratado ainda é o de novembro, nunca conferido`, det: 'Abra Configurar contrato, confira os números e salve.', ir: 'cfg' });
  if (escMes === null) out.push({ id: `escmes|${k}`, nivel: 'info', tipo: 'Escala do mês', titulo: `${N}: sem Escala do mês montada`, det: 'Sem ela, vale a lotação do cadastro.', ir: 'esmes' });
  else if (escMes && !['aprovado', 'confirmado', 'aplicado'].includes(escMes.st)) out.push({ id: `escmes|${k}`, nivel: 'atencao', tipo: 'Escala do mês', titulo: `${N}: Escala do mês ainda não aprovada`, det: 'Sem a aprovação, as mudanças de rota do mês não valem no cadastro.', ir: 'esmes' });
  return out;
}
// Ordena (vermelho, amarelo, azul) e separa o que impede o fechamento: vermelhos e amarelos sem justificativa.
export const ordenar = as => as.slice().sort((a, b) => NIVEL[a.nivel].ordem - NIVEL[b.nivel].ordem || a.id.localeCompare(b.id));
export function bloqueios(alertas, just = {}) {
  const criticos = alertas.filter(a => a.nivel === 'critico');
  const semJust = alertas.filter(a => a.nivel === 'atencao' && !(just[a.id] && just[a.id].txt));
  return { criticos, semJust, total: criticos.length + semJust.length };
}

// ---- Efetivo real: quantas pessoas cada função tem de fato × o contratado ----
// pessoas: [{ nome, cargo, turno }] ativas no mês (sem desligadas antes do início) · grade: gradePessoas do mês (presenças).
// diasUteis / dias: quantos dias úteis e quantos dias corridos o mês tem até agora.
export function efetivoReal({ k, ym, cfgConj, pessoas, grade, diasUteis, dias }) {
  const dep = (cfgConj && cfgConj.depara) || {};
  const porId = new Map(FUNCOES.map(f => [f.id, { id: f.id, nome: f.nome, turnoLinha: !!f.turno, ...contratado(cfgConj, k, f.id, ym), qA: [], qT: [] }]));
  const fora = new Map();
  for (const p of pessoas || []) {
    const id = linhaPessoa(p, dep);
    if (!id) { (fora.get(p.cargo || 'Sem cargo') || fora.set(p.cargo || 'Sem cargo', []).get(p.cargo || 'Sem cargo')).push(p.nome); continue; }
    const l = porId.get(id); (p.turno ? l.qT : l.qA).push(p.nome);
  }
  const gl = new Map(((grade && grade.linhas) || []).map(l => [l.id, l]));
  const linhas = [...porId.values()].map(l => {
    const g = gl.get(l.id) || {}; const ds = Object.keys(g.prev || {});
    const util = ds.filter(d => (g.prev[d] || 0) > 0 || !l.adm).length;
    const somaA = ds.reduce((s, d) => s + (((g.presA || {})[d]) || 0), 0); const somaT = ds.reduce((s, d) => s + (((g.presT || {})[d]) || 0), 0);
    return { ...l, quadroA: l.qA.length, quadroT: l.qT.length, difA: l.qA.length - l.adm,
      mediaA: diasUteis ? r2(somaA / diasUteis) : 0, mediaT: dias ? r2(somaT / dias) : 0, util };
  }).filter(l => l.adm || l.turno || l.quadroA || l.quadroT);
  const tot = { adm: r2(linhas.reduce((s, l) => s + l.adm, 0)), turno: r2(linhas.reduce((s, l) => s + l.turno, 0)), quadroA: linhas.reduce((s, l) => s + l.quadroA, 0), quadroT: linhas.reduce((s, l) => s + l.quadroT, 0) };
  return { linhas, tot, fora: [...fora.entries()].map(([cargo, nomes]) => ({ cargo, nomes: nomes.sort() })) };
}
// Linha do contrato de uma pessoa do quadro (mesma regra da grade: de-para, depois o nome do cargo).
const linhaPessoa = (p, dep) => linhaDe(p.cargo, !!p.turno, dep);

// ---- Foto do fechamento e comparação ----
// x = dados de um conjunto no mês (telas/medicao-contrato.js › dadosConj). Guarda os totais e o realizado de cada
// função e de cada equipamento dia a dia (listas de números: o Firestore aceita lista dentro de mapa).
export function fotoConj(x) {
  const arr = o => x.dias.map(d => r2((o || {})[d]));
  const fun = {}; for (const l of x.pes.linhas) if (l.tot.prev || l.tot.real) fun[l.id] = arr(l.real);
  const eq = {}; for (const e of x.equ.lista) eq[e.id] = arr(e.real);
  return { ini: x.dias[0] || '', fim: x.dias[x.dias.length - 1] || '', prev: r2(x.pes.tot.sPrev), real: r2(x.pes.tot.sReal),
    eqPrev: r2(x.equ.tot.sPrev), eqReal: r2(x.equ.tot.sReal), heD: r2(x.he.diurnas.s), heN: r2(x.he.noturnas.s), fun, eq };
}
// Diferenças entre a foto do fechamento (a) e o cálculo de agora (b): lista de textos (vazia = iguais).
export function difFoto(a, b) {
  if (!a || !b) return [];
  const out = []; const nf = id => (FUNCOES.find(f => f.id === id) || {}).nome || id;
  const num = (rot, x, y) => { if (r2(x) !== r2(y)) out.push(`${rot}: era ${r2(x)}, agora ${r2(y)}`); };
  if (a.fim !== b.fim) out.push(`Período: era até ${a.fim ? dBR(a.fim) : '—'}, agora até ${b.fim ? dBR(b.fim) : '—'}`);
  num('Pessoas previstas', a.prev, b.prev); num('Pessoas realizadas', a.real, b.real);
  num('Horas de equipamento previstas', a.eqPrev, b.eqPrev); num('Horas de equipamento realizadas', a.eqReal, b.eqReal);
  num('Horas extras diurnas', a.heD, b.heD); num('Horas extras noturnas', a.heN, b.heN);
  const dias = (x, y) => { const n = Math.max((x || []).length, (y || []).length); const ds = []; for (let i = 0; i < n; i++) if (r2((x || [])[i]) !== r2((y || [])[i])) ds.push(String(i + 1).padStart(2, '0')); return ds; };
  for (const id of new Set([...Object.keys(a.fun || {}), ...Object.keys(b.fun || {})])) { const ds = dias((a.fun || {})[id], (b.fun || {})[id]); if (ds.length) out.push(`${nf(id)}: mudou nos dias ${lista(ds, 10)}`); }
  for (const id of new Set([...Object.keys(a.eq || {}), ...Object.keys(b.eq || {})])) { const ds = dias((a.eq || {})[id], (b.eq || {})[id]); if (ds.length) out.push(`Equipamento ${nomeVaga(id)}: mudou nos dias ${lista(ds, 10)}`); }
  return out;
}
// Comparação com a planilha oficial (números digitados): { prev, real, eq } × foto/cálculo. Devolve [{ rot, ofi, sis, dif }].
export function compararPlanilha(ref, foto) {
  if (!ref || !foto) return [];
  return [['Pessoas previstas (pessoa-dia)', 'prev', 'prev'], ['Pessoas realizadas (pessoa-dia)', 'real', 'real'], ['Horas de equipamento faturadas', 'eq', 'eqReal']]
    .filter(([, r]) => ref[r] !== undefined && ref[r] !== null && ref[r] !== '')
    .map(([rot, r, f]) => ({ rot, ofi: r2(ref[r]), sis: r2(foto[f]), dif: r2(r2(foto[f]) - r2(ref[r])) }));
}

// ---- Passos do fechamento ----
// Quem faz: conferir = administrador ou perfil Gestor/Confere da Medição; fechar = administrador ou Gestor;
// reabrir o fechado = só o administrador, com motivo; voltar a conferida para conferência = quem confere.
export const confere = p => ['admin', 'gestor', 'confere'].includes(p);
export const fecha = p => ['admin', 'gestor'].includes(p);
// '' = pode; senão o motivo. ctx = { st, perfil, mesAcabou, bloq (bloqueios().total) }
export function podeAcao(acao, ctx) {
  const st = ctx.st || 'aberto';
  if (acao === 'conferir') {
    if (!confere(ctx.perfil)) return 'Só quem confere a medição (perfil Gestor ou Confere) marca como conferida.';
    if (st !== 'aberto') return 'A medição já foi conferida.';
    if (!ctx.mesAcabou) return 'O mês ainda não terminou.';
    if (ctx.bloq) return `Ainda ${ctx.bloq === 1 ? 'falta 1 pendência' : `faltam ${ctx.bloq} pendências`} na Conferência para resolver ou justificar.`;
    return '';
  }
  if (acao === 'fechar') {
    if (!fecha(ctx.perfil)) return 'Só o Gestor da Medição ou o administrador fecha.';
    if (st !== 'conferido') return st === 'fechado' ? 'A medição já está fechada.' : 'Primeiro alguém precisa conferir.';
    if (ctx.bloq) return `${ctx.bloq === 1 ? 'Apareceu 1 pendência' : `Apareceram ${ctx.bloq} pendências`} depois da conferência: resolva antes de fechar.`;
    return '';
  }
  if (acao === 'voltar') return st === 'conferido' && confere(ctx.perfil) ? '' : 'Não é possível voltar a conferência agora.';
  if (acao === 'reabrir') return st === 'fechado' && ctx.perfil === 'admin' ? '' : 'Só o administrador reabre uma medição fechada.';
  return 'Ação desconhecida.';
}
// Documento novo depois da ação (sem a hora do servidor). quem = { uid, nome } · emISO · extra = { snap (fechar), mot (reabrir) }
export function novoFech(doc, acao, quem, emISO, extra = {}) {
  const d = doc || {}; const nome = String(quem.nome || '').slice(0, 80); const marca = { por: quem.uid, nome, em: emISO };
  const mot = String(extra.mot || '').trim().slice(0, 300);
  if (acao === 'reabrir' && !mot) throw new Error('Escreva o motivo para reabrir.');
  const hist = [...(d.hist || []), { a: acao, nome, em: emISO, ...(mot ? { mot } : {}) }].slice(-HIST_MAX);
  if (acao === 'conferir') return { st: 'conferido', conf: marca, hist };
  if (acao === 'voltar') return { st: 'aberto', conf: null, hist };
  if (acao === 'fechar') { if (!extra.snap) throw new Error('Sem os números do mês para guardar.'); return { st: 'fechado', fech: marca, ver: (Number(d.ver) || 0) + 1, snap: extra.snap, hist }; }
  if (acao === 'reabrir') return { st: 'aberto', conf: null, hist };
  throw new Error('Ação desconhecida.');
}
// O passo em que o mês está (1 a 4) e o que falta, para o Painel.
export function passoAtual({ st, mesAcabou, naoValidados, bloq }) {
  if (st === 'fechado') return { n: 4, txt: 'Medição fechada. Os números ficaram guardados.' };
  if (st === 'conferido') return { n: 4, txt: 'Conferida. Falta o Gestor fechar.' };
  if (naoValidados) return { n: 1, txt: `Falta o RH validar a Frequência de ${naoValidados} ${naoValidados === 1 ? 'dia' : 'dias'}.` };
  if (bloq) return { n: 2, txt: `${bloq === 1 ? 'Falta 1 pendência' : `Faltam ${bloq} pendências`} na Conferência.` };
  if (!mesAcabou) return { n: 2, txt: 'Tudo em dia até ontem. O mês ainda não terminou.' };
  return { n: 3, txt: 'Pronta para conferir.' };
}

// ---- Conferência lado a lado (escala × ponto), dia a dia ----
// A cor de cada dia do mês: 'rh' (alguma área sem validação do RH, bloqueia o fechamento), 'dif' (diferença com o ponto
// ainda sem decisão), 'ok' (tudo batido ou decidido) ou 'sem' (sem ponto importado do dia). n = quantas faltam no dia.
//   dias: ['AAAA-MM-DD'] (até ontem) · areasDias e difsPonto: os mesmos da conferência · temPonto(dt): há ponto do dia
export function corDosDias({ dias = [], areasDias = [], difsPonto = [], temPonto = null }) {
  const rh = new Map(), dif = new Map();
  for (const a of areasDias) if (a.st !== 'validado' && a.st !== 'antigo') rh.set(a.dt, (rh.get(a.dt) || 0) + 1);
  for (const d of difsPonto) if (!d.val) dif.set(d.dt, (dif.get(d.dt) || 0) + 1);
  return dias.map(dt => ({ dt, st: rh.has(dt) ? 'rh' : dif.has(dt) ? 'dif' : !temPonto || temPonto(dt) ? 'ok' : 'sem', n: rh.get(dt) || dif.get(dt) || 0, rh: rh.get(dt) || 0, dif: dif.get(dt) || 0 }));
}
// O dia que abre: o escolhido (se ainda está no mês) ou o primeiro com pendência; sem nenhuma, o último dia.
export function diaInicial(cores, escolhido) {
  if (escolhido && cores.some(c => c.dt === escolhido)) return escolhido;
  const p = cores.find(c => c.st === 'rh' || c.st === 'dif'); return p ? p.dt : cores.length ? cores[cores.length - 1].dt : '';
}
// O próximo dia (depois de dt) com pendência; sem nenhum depois, volta ao primeiro do mês. '' quando não há.
export function proximoPendente(cores, dt) {
  const pend = cores.filter(c => c.st === 'rh' || c.st === 'dif');
  const x = pend.find(c => c.dt > dt) || pend.find(c => c.dt !== dt); return x ? x.dt : '';
}
// As linhas de um dia: as diferenças (sem decisão primeiro, depois as já validadas) e, com todos=true, também quem bateu.
//   difs: difsPonto do dia · todos: [{ id, nome, area, escala, ponto }] quem tem escala ou ponto no dia
export function linhasDoDia(difs, todos = [], { mostrarTodos = false } = {}) {
  const ord = (a, b) => String(a.nome).localeCompare(String(b.nome));
  const ab = difs.filter(d => !d.val).sort(ord), feitas = difs.filter(d => d.val).sort(ord);
  const out = [...ab.map(d => ({ ...d, est: 'dif' })), ...feitas.map(d => ({ ...d, est: 'val' }))];
  if (mostrarTodos) { const ja = new Set(difs.map(d => d.id || d.nome)); out.push(...todos.filter(t => !ja.has(t.id || t.nome)).sort(ord).map(t => ({ ...t, est: 'ok' }))); }
  return out;
}
// Os alertas que continuam como cartão em "Outros avisos": tudo menos os dias sem validação e o ponto (que viraram a grade).
export const alertaDaGrade = a => /^(naoval|ponto|pontoval)\|/.test(a.id);

// ---- Um número só para o que falta no mês (Painel, Conferência e Fechamento falam a mesma coisa) ----
// rh: dias (de cada conjunto) com alguma área sem validação do RH (um toque valida o dia inteiro) · difs: diferenças escala × ponto sem
// decisão (o dia justificado por quem confere não conta) · outros: os demais avisos que impedem o fechamento.
//   areasDias: [{ k, dt, area, st }] · difsPonto: [{ k, dt, val }] · alertas: os do mês · just: justificativas gravadas
export function pendencias({ areasDias = [], difsPonto = [], alertas = [], just = {} }) {
  const temJust = id => !!(just[id] && just[id].txt);
  const rh = new Set(areasDias.filter(a => a.st !== 'validado' && a.st !== 'antigo').map(a => `${a.k || ''}|${a.dt}`));
  // desde 18/12/2026 a diferença com o ponto só sai com decisão (vale o ponto ou vale a escala), não com justificativa
  const difs = difsPonto.filter(d => !d.val).length;
  const outros = alertas.filter(a => !alertaDaGrade(a) && (a.nivel === 'critico' || (a.nivel === 'atencao' && !temJust(a.id)))).length;
  return { rh: rh.size, difs, outros, total: rh.size + difs + outros };
}
// O texto do que falta: "3 dias sem validação do RH · 12 diferenças com o ponto · 2 avisos".
export function textoPendencias(p) {
  return [p.rh ? `${p.rh} ${p.rh === 1 ? 'dia' : 'dias'} sem validação do RH` : '', p.difs ? `${p.difs} ${p.difs === 1 ? 'diferença' : 'diferenças'} com o ponto` : '',
    p.outros ? `${p.outros} ${p.outros === 1 ? 'aviso' : 'avisos'}` : ''].filter(Boolean).join(' · ');
}

// ---- Decidir em lote: as diferenças sem decisão, agrupadas pelo par (o que diz a escala, o que diz o ponto) ----
// difs: [{ k, id, mat, nome, dt, escala, ponto, tipo, val }] · Devolve [{ ch, escala, ponto, itens, pessoas }], o maior grupo primeiro.
export function gruposDif(difs) {
  const m = new Map();
  for (const d of difs) {
    if (d.val) continue;
    const ch = `${d.escala || ''}>${d.ponto || ''}`;
    const g = m.get(ch) || m.set(ch, { ch, escala: d.escala || '', ponto: d.ponto || '', itens: [] }).get(ch); g.itens.push(d);
  }
  return [...m.values()].map(g => ({ ...g, itens: g.itens.slice().sort((a, b) => a.dt.localeCompare(b.dt) || String(a.nome).localeCompare(String(b.nome))), pessoas: new Set(g.itens.map(d => `${d.k}|${d.id || d.nome}`)).size }))
    .sort((a, b) => b.itens.length - a.itens.length || a.ch.localeCompare(b.ch));
}
// Dias prontos para o RH validar: alguma área sem validação, nenhuma diferença com o ponto e o ponto do dia já importado.
// cores: corDosDias(...) · temPonto(dt) · Devolve as datas.
export const diasProntos = (cores, temPonto) => cores.filter(c => c.rh && !c.dif && temPonto(c.dt)).map(c => c.dt);

// ---- Conferir dia a dia (medFech.dias = { 'conjunto|AAAA-MM-DD': { por, nome, em } }) ----
// Os dias marcados de uma vista (um conjunto ou a Coqueria inteira): o dia conta quando todos os conjuntos dela estão marcados.
export function diasDaVista(dias = {}, ks = []) {
  const out = {}; const datas = new Set(Object.keys(dias || {}).map(c => c.split('|')[1]).filter(Boolean));
  for (const dt of datas) if (ks.length && ks.every(k => dias[k + '|' + dt])) out[dt] = dias[ks[0] + '|' + dt];
  return out;
}
// Quem confere marca cada dia sem pendência logo que ele fecha (D+1); no fim do mês falta só o último dia e fechar.
// Um dia marcado que volta a ter pendência (o RH reabriu, chegou ponto novo...) deixa de contar até ser conferido de novo.
//   cores: corDosDias(...) · dias: diasDaVista(medFech.dias, conjuntos) · Devolve { total, conf, aConferir: [datas 'ok' sem marca], perdeu: [datas marcadas com pendência] }
export function diasConferidos(cores, dias = {}) {
  const marcado = c => !!(dias && dias[c.dt]);
  return { total: cores.length, conf: cores.filter(c => marcado(c) && c.st === 'ok').length,
    aConferir: cores.filter(c => c.st === 'ok' && !marcado(c)).map(c => c.dt), perdeu: cores.filter(c => marcado(c) && (c.st === 'rh' || c.st === 'dif')).map(c => c.dt) };
}
