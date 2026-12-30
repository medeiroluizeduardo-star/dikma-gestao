// Gestão › Escala do mês: em que rota cada pessoa vai trabalhar no mês, por área. Contas sem tela: as mesmas do site e dos testes.
// O plano fica em escmes/{conjunto}_{AAAA-MM} (firestore.rules › escmes):
//   { set, mes, st, ini, fim (período da escala, AAAA-MM-DD; o início cai no mês do documento),
//     rotas: { ÁREA: { idDaPessoa: 'ROTA NOVA' } }, antes: { ÁREA: { idDaPessoa: 'ROTA DE QUANDO FOI ENVIADA' } },
//     envNome, envEm (quem enviou), apTec, apTecNome, apTecEm (Técnico de Processo que aprovou),
//     apCoord, apCoordNome, apCoordEm (coordenador que aprovou), devNome, devEm, devMot (quem devolveu e por quê),
//     conf, confNome, confEm, aplNome, aplEm (do jeito antigo, até 2026-12-03), atualizadoNome }
// rotas guarda só quem muda de rota (o resto continua onde está no cadastro). st:
//   rascunho = sendo montado (supervisor, coordenador e gestor da Gestão montam; o supervisor só nas áreas dele)
//   enviado  = enviada para aprovação: falta o Técnico de Processo E o coordenador aprovarem (qualquer um devolve)
//   aprovado = os dois aprovaram: as mudanças aparecem em RH › Colaboradores como "ajustes da escala" e o RH
//              (Administrativo) ou o administrador fazem a troca de rota no cadastro, a partir do início do período.
//              Só aí vale para a Escala do dia (os líderes apontam a presença), a Programação e o Apontar.
//   confirmado / aplicado = do jeito antigo (o administrador confirmava e aplicava); confirmado conta como aprovado.

export const ST_NOME = { rascunho: 'Rascunho', enviado: 'Aguardando aprovação', aprovado: 'Aprovada', confirmado: 'Confirmada', aplicado: 'Aplicada' };
export const idEscMes = (set, mes) => `${set}_${mes}`;
export const mesMais = (ym, n) => { const [a, m] = ym.split('-').map(Number); const d = new Date(Date.UTC(a, m - 1 + n, 1)); return d.toISOString().slice(0, 7); };
// Meses que dá para montar: o atual e o seguinte.
export const mesesEscolha = hoje => [hoje.slice(0, 7), mesMais(hoje.slice(0, 7), 1)];
// Último dia do mês (AAAA-MM-DD)
export const fimDoMes = ym => { const [a, m] = ym.split('-').map(Number); return `${ym}-${String(new Date(Date.UTC(a, m, 0)).getUTCDate()).padStart(2, '0')}`; };
const somaDias = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
export const MAX_DIAS = 62; // período de no máximo ~2 meses
// Período da escala: o gravado ou, sem ele (documentos antigos), o mês civil.
export function periodo(doc, mes) {
  const ini = (doc && doc.ini) || `${mes}-01`; const fim = (doc && doc.fim) || fimDoMes(mes);
  return { ini, fim };
}
// Confere o período escolhido: começa no mês da escala, termina depois do início e dura até MAX_DIAS dias. '' = ok.
export function erroPeriodo(ini, fim, mes) {
  const ok = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '');
  if (!ok(ini) || !ok(fim)) return 'Preencha o início e o fim.';
  if (ini.slice(0, 7) !== mes) return 'O início precisa cair no mês da escala.';
  if (fim < ini) return 'O fim precisa ser depois do início.';
  if (fim > somaDias(ini, MAX_DIAS - 1)) return `O período pode ter no máximo ${MAX_DIAS} dias.`;
  return '';
}
export const dataBR = d => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}` : '');
export const textoPeriodo = p => `${dataBR(p.ini)} a ${dataBR(p.fim)}/${p.fim.slice(0, 4)}`;

// Dias do mês (AAAA-MM-DD)
export function diasDoMes(ym) {
  const [a, m] = ym.split('-').map(Number); const n = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return Array.from({ length: n }, (_, i) => `${ym}-${String(i + 1).padStart(2, '0')}`);
}

// Rota planejada da pessoa: a do plano, se for uma rota que existe na área; senão, a do cadastro.
export function rotaPlanejada(c, planoArea, rotasArea) {
  const p = planoArea && planoArea[c.id];
  return p && p !== c.rota && rotasArea.includes(p) ? p : c.rota;
}

// Quadro da área: uma coluna por rota (na ordem do cadastro de rotas) com as pessoas planejadas nela.
// colabs = pessoas da área (colaboradores/{ÁREA}); rotas = [{ rota, ef }] da área; planoArea = { id: rota }.
// Cada coluna: { rota, ef, pessoas: [{ c, de }] (de = rota atual quando muda), tem, falta }.
// Pessoas com rota que não existe mais ficam em "Sem rota" (coluna com rota '').
export function quadro({ colabs = [], rotas = [], planoArea = {} }) {
  const nomes = rotas.map(r => r.rota);
  const cols = rotas.map(r => ({ rota: r.rota, ef: Number(r.ef) || 0, pessoas: [], tem: 0, falta: 0 }));
  const sem = { rota: '', ef: 0, pessoas: [], tem: 0, falta: 0 };
  for (const c of colabs) {
    const r = rotaPlanejada(c, planoArea, nomes);
    const col = cols.find(x => x.rota === r) || sem;
    col.pessoas.push({ c, de: r !== c.rota ? c.rota : '' });
  }
  const out = sem.pessoas.length ? [...cols, sem] : cols;
  for (const col of out) {
    col.pessoas.sort((a, b) => String(a.c.nome).localeCompare(String(b.c.nome)));
    col.tem = col.pessoas.length;
    col.falta = col.rota && col.rota !== 'GESTÃO' && col.ef ? Math.max(0, col.ef - col.tem) : 0;
  }
  return out;
}

// Quem muda de rota (só as entradas que valem: pessoa ainda na área, rota existente e diferente da atual).
export function mudancas(colabs, planoArea, rotasArea) {
  const out = [];
  for (const c of colabs) { const r = rotaPlanejada(c, planoArea, rotasArea); if (r !== c.rota) out.push({ id: c.id, nome: c.nome, de: c.rota, para: r }); }
  return out.sort((a, b) => String(a.nome).localeCompare(String(b.nome)));
}

// Move as pessoas (ids) para a rota no plano da área. Voltar para a rota do cadastro tira a pessoa do plano.
export function moverNoPlano(planoArea, colabs, ids, rota) {
  const n = { ...(planoArea || {}) };
  for (const id of ids) {
    const c = colabs.find(x => x.id === id); if (!c) continue;
    if (c.rota === rota) delete n[id]; else n[id] = rota;
  }
  return n;
}

// Plano limpo: só as entradas que ainda valem (pessoa na área, rota existente, diferente da atual), área por área.
export function limparPlano(rotasPlano, colabsDe, rotasDe) {
  const out = {};
  for (const [area, pa] of Object.entries(rotasPlano || {})) {
    const cs = colabsDe(area) || [], rs = rotasDe(area) || [];
    const n = {};
    for (const [id, r] of Object.entries(pa || {})) { const c = cs.find(x => x.id === id); if (c && r !== c.rota && rs.includes(r)) n[id] = r; }
    if (Object.keys(n).length) out[area] = n;
  }
  return out;
}

// Aplica o plano da área no cadastro: devolve a lista nova e quem mudou ({ id, nome, de, para }).
export function aplicarArea(itens, planoArea, rotasArea) {
  const mud = [];
  const novos = itens.map(c => {
    const r = rotaPlanejada(c, planoArea, rotasArea);
    if (r === c.rota) return c;
    mud.push({ id: c.id, nome: c.nome, de: c.rota, para: r });
    return { ...c, rota: r };
  });
  return { itens: novos, mud };
}

// Quem monta (rascunho), quem aprova e quem reabre.
// q = { admin, admAtiv (administra as Atividades do conjunto), perfilGestao, perfilOp, areas (do supervisor), escopo (tem o conjunto) }
const MONTA = ['supervisor', 'coordenador', 'gestor'];
export function podeConfirmar(q) { return !!q && (!!q.admin || !!q.admAtiv); } // reabre a aprovada e apaga
export function podeMontar(q, area) {
  if (!q) return false;
  if (podeConfirmar(q)) return true;
  if (!q.escopo || !MONTA.includes(q.perfilGestao)) return false;
  return q.perfilGestao !== 'supervisor' || (q.areas || []).includes(area);
}
// Aprovação: o Técnico de Processo (Operação) e o coordenador (Operação ou Gestão) do conjunto; o administrador pode
// aprovar no lugar de qualquer um dos dois.
export const podeAprovarTec = q => !!q && (!!q.admin || (!!q.escopo && q.perfilOp === 'tecnico'));
export const podeAprovarCoord = q => !!q && (!!q.admin || (!!q.escopo && (q.perfilOp === 'coordenador' || q.perfilGestao === 'coordenador')));
// O plano só muda no rascunho (ou depois do jeito antigo, aplicada). Enviada ou aprovada: trava para todos
// (para mudar, quem montou cancela o envio ou o administrador reabre).
export const editavel = doc => !doc || !doc.st || doc.st === 'rascunho' || doc.st === 'aplicado';
export const travada = doc => !editavel(doc);
// Aprovada (os dois aprovaram) ou confirmada do jeito antigo: vale para os ajustes do RH.
export const aprovada = doc => !!doc && (doc.st === 'aprovado' || doc.st === 'confirmado');
// Campos que saem quando volta para rascunho (aprovações e envio).
export const LIMPA_APROV = { apTec: undefined, apTecNome: undefined, apTecEm: undefined, apCoord: undefined, apCoordNome: undefined, apCoordEm: undefined, conf: undefined, confNome: undefined, confEm: undefined };
// Aprovar: devolve os campos a gravar. quem = 'tec' | 'coord'. Com as duas aprovações, a escala fica aprovada.
export function aprovar(doc, quem, eu, agora) {
  const x = quem === 'tec' ? { apTec: eu.uid, apTecNome: eu.nome, apTecEm: agora } : { apCoord: eu.uid, apCoordNome: eu.nome, apCoordEm: agora };
  const tem = { ...doc, ...x };
  return { ...x, st: tem.apTec && tem.apCoord ? 'aprovado' : 'enviado' };
}

// Ajustes que o RH precisa fazer no cadastro: em cada escala aprovada que ainda não terminou, quem está numa rota
// diferente da aprovada. docs = [{ set, mes, st, ini, fim, rotas }]; colabsDe(set, area) e rotasDe(set, area) dão o
// cadastro e as rotas de hoje. Quando o RH troca a rota (aqui ou na ficha), a pessoa sai da lista sozinha.
// Devolve [{ set, mes, area, id, mat, nome, de, para, ini, fim, pode (já começou) }], dos que começam antes primeiro.
export function ajustesPendentes(docs, colabsDe, rotasDe, hoje) {
  const out = [];
  for (const d of docs || []) {
    if (!aprovada(d) || !d.set || !d.mes) continue;
    const p = periodo(d, d.mes); if (p.fim < hoje) continue;
    for (const [area, pa] of Object.entries(d.rotas || {})) {
      const cs = colabsDe(d.set, area) || [], rs = rotasDe(d.set, area) || [];
      for (const [id, para] of Object.entries(pa || {})) {
        const c = cs.find(x => x.id === id);
        if (!c || c.rota === para || !rs.includes(para)) continue;
        out.push({ set: d.set, mes: d.mes, area, id, mat: c.mat || '', nome: c.nome, de: c.rota, para, ini: p.ini, fim: p.fim, pode: p.ini <= hoje });
      }
    }
  }
  return out.sort((a, b) => a.ini.localeCompare(b.ini) || String(a.nome).localeCompare(String(b.nome)));
}
// Situação de cada mudança do plano (para a lista da escala): pendente (falta o RH trocar) ou feita.
// antesArea = { id: rota de quando foi enviada }.
export function itensPlano(colabs, planoArea, rotasArea, antesArea = {}) {
  const out = [];
  for (const [id, para] of Object.entries(planoArea || {})) {
    const c = colabs.find(x => x.id === id); if (!c || !rotasArea.includes(para)) continue;
    const feito = c.rota === para;
    if (feito && !antesArea[id]) continue; // voltou para a rota de sempre: não é mudança
    out.push({ id, nome: c.nome, de: feito ? antesArea[id] : c.rota, para, feito });
  }
  return out.sort((a, b) => String(a.nome).localeCompare(String(b.nome)));
}

// Dias de férias da pessoa no mês (lista de AAAA-MM-DD) pelo índice de férias (feriasDe(c, dia) → período ou null).
export function feriasNoMes(c, ym, feriasDe) {
  return diasDoMes(ym).filter(d => !!feriasDe(c, d));
}
// "05 a 20/01" (um trecho) ou "12 dias" (vários trechos)
export function textoFerias(dias) {
  if (!dias.length) return '';
  const seguidos = dias.every((d, i) => i === 0 || Number(d.slice(8)) === Number(dias[i - 1].slice(8)) + 1);
  if (!seguidos) return `${dias.length} dias`;
  const ini = dias[0], fim = dias[dias.length - 1];
  return ini === fim ? `${ini.slice(8)}/${ini.slice(5, 7)}` : `${ini.slice(8)} a ${fim.slice(8)}/${fim.slice(5, 7)}`;
}

// ---- Movimentação entre áreas por período (17/12/2026) ----
// Na escala do mês, a pessoa pode ir para uma rota de OUTRA área do conjunto por um período (ex.: do Recebimento para o
// Final do Pátio de 10 a 20/12). Fica em escmes.movs = { idDaPessoa: { ao, de: 'ÁREA|ROTA', ap, para: 'ÁREA|ROTA',
// ini, fim, mot, nome } } e NÃO muda o cadastro. Com a escala aprovada (técnico + coordenador), vale sozinha em cada dia
// do período como uma movimentação aprovada da Escala do dia (mesmo formato de mover-rota.js, com esc: true): a Escala
// do dia, o Apontar e o Efetivo já mostram a pessoa no destino; terminado o período, ela volta à rota de origem.
export const MAX_MOVS = 60;
// Confere uma movimentação. '' = ok, senão a mensagem.
export function erroMov(m, per) {
  if (!m || !m.ap || !m.para || !m.ini || !m.fim) return 'Escolha o destino e o período.';
  if (m.ao === m.ap) return 'Para trocar de rota dentro da mesma área, use "Mover para…" no quadro.';
  if (m.fim < m.ini) return 'O fim precisa ser depois do início.';
  if (per && (m.ini < per.ini || m.fim > per.fim)) return 'A movimentação precisa ficar dentro do período da escala.';
  return '';
}
// Movimentações aprovadas que caem no mês ym, no formato do campo mov da presença: { 'id|AAAA-MM-DD': valor }.
// docs = documentos escmes do conjunto (o do mês e os anteriores, porque o período pode atravessar o mês).
export function movsDoMesEscala(docs, ym) {
  const out = {}; const ini0 = ym + '-01', fim0 = fimDoMes(ym);
  for (const d of docs || []) {
    if (!aprovada(d) || !d.movs) continue;
    for (const [id, m] of Object.entries(d.movs)) {
      if (!m || !m.ini || !m.fim || m.k) continue; // m.k = outro conjunto: não muda a presença (ver emprestimos)
      let dt = m.ini > ini0 ? m.ini : ini0; const fim = m.fim < fim0 ? m.fim : fim0;
      for (; dt <= fim; dt = somaDias(dt, 1)) out[id + '|' + dt] = { id, dt, de: m.de, para: m.para, ao: m.ao, ap: m.ap, st: 'aprovado', esc: true, mot: m.mot || 'Escala do mês', nome: 'Escala do mês', ok: d.apCoord || '', okNome: d.apCoordNome || '' };
    }
  }
  return out;
}

// Movimentação para OUTRO conjunto (17/12/2026, resposta P6 "entre conjuntos"): m.k = conjunto de destino. A pessoa
// continua na Escala do dia e na presença do conjunto de origem (o líder de lá lança); o custo (Medição) vai para o
// conjunto de destino nos dias do período. docs = { conjunto: [docs escmes] }; devolve [{ id, k0, k, ao, ap, ini, fim, mot, nome }].
export function emprestimos(docsPorConj) {
  const out = [];
  for (const [k0, docs] of Object.entries(docsPorConj || {})) for (const d of docs || []) {
    if (!d || !aprovada(d) || !d.movs) continue;
    for (const [id, m] of Object.entries(d.movs)) if (m && m.k && m.k !== k0 && m.ini && m.fim) out.push({ id, k0, k: m.k, ao: m.ao, ap: m.ap, ini: m.ini, fim: m.fim, mot: m.mot || '', nome: m.nome || '' });
  }
  return out;
}
// Em que conjunto a pessoa conta no dia (Medição): o do empréstimo aprovado, senão o de origem.
export const conjDoDia = (lista, k0, id, dt) => { const e = (lista || []).find(x => x.k0 === k0 && x.id === id && x.ini <= dt && dt <= x.fim); return e ? e.k : k0; };

// Rota de antes nos dias anteriores ao período (30/12/2026, pedido do Eduardo): depois que o RH faz o ajuste da Escala do
// mês, o cadastro passa a ter a rota nova; nos dias ANTES do início do período a pessoa continua aparecendo na rota de
// antes (guardada em antes{} quando a escala foi enviada). Só escalas aprovadas. Volta de trás para frente: da escala
// mais nova para a mais antiga com início depois do dia, desfazendo cada troca (ex.: A→B em jan e B→C em fev).
// docs = documentos escmes do conjunto; dt = dia (AAAA-MM-DD); cs = cadastro. Devolve Map(id → rota naquele dia), só de
// quem muda; sem troca feita no cadastro (rota diferente da planejada) nada muda.
export function rotasAntesDoPeriodo(docs, dt, cs) {
  const ds = (docs || []).filter(d => aprovada(d) && d.ini && d.ini > dt && d.rotas && d.antes).sort((a, b) => (a.ini < b.ini ? 1 : a.ini > b.ini ? -1 : 0));
  const out = new Map(); if (!ds.length) return out;
  for (const c of cs || []) {
    let r = c.rota || '';
    for (const d of ds) {
      const pl = (d.rotas[c.area] || {})[c.id], an = (d.antes[c.area] || {})[c.id];
      if (pl != null && an != null && pl === r && an !== pl) r = an;
    }
    if (r !== (c.rota || '')) out.set(c.id, r);
  }
  return out;
}
