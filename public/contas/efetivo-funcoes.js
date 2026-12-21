// Gestão › Efetivo › Por função (sem tela): quantas pessoas o conjunto tem em cada função do contrato, separadas em ADM e
// turno, por área, quantas estão presentes hoje e a diferença para o contratado. Usa a MESMA regra da Medição
// (contas/medicao-contrato.js › linhaDe: o de-para de Configurar contrato e depois o nome do cargo da ficha), então o que
// aparece aqui é o que a Medição conta: trocar a função na ficha muda os dois.
import { FUNCOES, contratado, linhaDe, origemLinha } from './medicao-contrato.js';

const r2 = x => Math.round((Number(x) || 0) * 100) / 100;

// pessoas: [{ nome, cargo, turno, area, presente, ferias }] (sem desligados). De férias (21/12/2026, pedido do Eduardo):
// aparece na função (ferias, na lista com ferias: true), mas fica FORA do quadro, dos presentes e da diferença para o contratado. · k: 'patio' | 'bateria' | ... · ym: 'AAAA-MM'
// cfgConj: config/medicao do conjunto (null = sem acesso ou ainda não lido: sem de-para, contratado do padrão)
// comContrato: false esconde o contratado (conjunto fora da medição, como a Sinter).
// Devolve { linhas, tot, fora, semRegra }:
//   linhas: [{ id, nome, turnoLinha, contA, postos, contT, cont, quadroA, quadroT, quadro, pres, dif, areas: { área: n }, pessoas: [...] }]
//     contA = contratado ADM (pessoas) · postos = contratado de turno (postos por dia) · contT = postos × 2 (pessoas no
//     revezamento, como a planilha da medição) · dif = quadro − contratado (negativo = falta gente).
//   fora: cargos que ficam fora da medição (Técnico de Processo, Almoxarife) · semRegra: cargos que nenhuma regra
//   reconhece e entram como Executante sem ninguém confirmar (corrigir na ficha ou em Configurar contrato).
export function detalharFuncoes({ k, ym, cfgConj = null, pessoas = [], comContrato = true }) {
  const dep = (cfgConj && cfgConj.depara) || {};
  const porId = new Map(FUNCOES.map(f => {
    const c = comContrato ? contratado(cfgConj, k, f.id, ym) : { adm: 0, turno: 0 };
    return [f.id, { id: f.id, nome: f.nome, turnoLinha: !!f.turno, contA: r2(c.adm), postos: r2(c.turno), contT: r2(c.turno * 2), quadroA: 0, quadroT: 0, pres: 0, ferias: 0, areas: {}, pessoas: [] }];
  }));
  const fora = new Map(); const semRegra = new Map();
  for (const p of pessoas) {
    const t = !!p.turno; const id = linhaDe(p.cargo, t, dep);
    const cargo = String(p.cargo || '').trim() || 'Sem cargo na ficha';
    if (!id) { (fora.get(cargo) || fora.set(cargo, []).get(cargo)).push(p.nome); continue; }
    if (origemLinha(p.cargo, t, dep) === 'padrao') (semRegra.get(cargo) || semRegra.set(cargo, []).get(cargo)).push(p.nome);
    const l = porId.get(id);
    if (p.ferias) { l.ferias++; l.pessoas.push({ nome: p.nome, cargo: p.cargo || '', turno: t, area: p.area || '', presente: false, ferias: true }); continue; }
    if (t) l.quadroT++; else l.quadroA++;
    if (p.presente) l.pres++;
    if (p.area) l.areas[p.area] = (l.areas[p.area] || 0) + 1;
    l.pessoas.push({ nome: p.nome, cargo: p.cargo || '', turno: t, area: p.area || '', presente: !!p.presente });
  }
  const linhas = [...porId.values()].map(l => {
    const cont = r2(l.contA + l.contT); const quadro = l.quadroA + l.quadroT;
    l.pessoas.sort((a, b) => (a.ferias ? 1 : 0) - (b.ferias ? 1 : 0) || a.nome.localeCompare(b.nome));
    return { ...l, cont, quadro, dif: comContrato ? r2(quadro - cont) : null };
  }).filter(l => l.quadro || l.cont || l.ferias);
  const soma = c => r2(linhas.reduce((s, l) => s + (l[c] || 0), 0));
  const tot = { contA: soma('contA'), contT: soma('contT'), cont: soma('cont'), quadroA: soma('quadroA'), quadroT: soma('quadroT'), quadro: soma('quadro'), pres: soma('pres'), ferias: soma('ferias') };
  tot.dif = comContrato ? r2(tot.quadro - tot.cont) : null;
  const lista = m => [...m.entries()].map(([cargo, nomes]) => ({ cargo, nomes: nomes.sort() })).sort((a, b) => b.nomes.length - a.nomes.length || a.cargo.localeCompare(b.cargo));
  return { linhas, tot, fora: lista(fora), semRegra: lista(semRegra) };
}

// Excel do detalhamento: linhas prontas (cabeçalho + uma por função + total).
export function linhasExcel(det, comContrato = true) {
  const cab = comContrato ? ['Função', 'Contratado ADM', 'Contratado turno (pessoas)', 'Contratado total', 'Quadro ADM', 'Quadro turno', 'Quadro total', 'De férias (fora do quadro)', 'Presentes hoje', 'Diferença'] : ['Função', 'Quadro ADM', 'Quadro turno', 'Quadro total', 'De férias (fora do quadro)', 'Presentes hoje'];
  const lin = (nome, x) => (comContrato ? [nome, x.contA, x.contT, x.cont, x.quadroA, x.quadroT, x.quadro, x.ferias, x.pres, x.dif] : [nome, x.quadroA, x.quadroT, x.quadro, x.ferias, x.pres]);
  return [cab, ...det.linhas.map(l => lin(l.nome, l)), lin('TOTAL', det.tot)];
}
