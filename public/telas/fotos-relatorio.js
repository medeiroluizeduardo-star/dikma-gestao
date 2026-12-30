// Relatório fotográfico em PowerPoint: a montagem comum (Administração › Fotos e o botão de Indicadores › Atividades)
// e a janela do supervisor/coordenador/gestor, que gera só da(s) área(s) dele e só o PowerPoint (o .zip, a lixeira e o
// apagar continuam só com o administrador, em Administração › Fotos). Carregado sob demanda.
// As contas ficam em contas/fotos-arquivo.js e os slides em telas/fotos-pptx.js.
import { SETS, AREA_S } from '../contas/cal.js';
import * as FA from '../contas/fotos-arquivo.js';
import { DB, DEMO, TODAY, esc, title, $ } from '../nucleo/base.js';
import { ME, SK, isAdmin, perfil, setsDe } from '../nucleo/estado.js';
import { formSheet, toast } from '../ui/janelas.js';
import { areasDoCadastro } from '../contas/acessos.js';
import * as LP from '../contas/limpeza-planilha.js';
import { registrosMelhorias } from '../contas/melhorias.js';
import { registrosQZ } from '../contas/queda-zero.js';

const planoDe = k => new Map(Object.values((DB.dados(k) || {}).plano || {}).flat().map(p => [p.id, p]));
const nomeArea = a => AREA_S[a] || a;
const sufTipo = t => (t === 'qz' ? '-queda-zero' : t === 'om' ? '-oms' : t === 'ml' ? '-melhorias' : '');
// rota: '' (todas), um nome ou a lista das rotas marcadas
const sufFiltro = (area, rota) => { const rs = FA.listaRotas(rota); return [area, rs.length > 1 ? `${rs.length} rotas` : rs[0]].filter(Boolean).map(x => '-' + FA.limparNome(x, 30).replace(/ /g, '-').toLowerCase()).join(''); };

// Modelo do PowerPoint: o atual (um registro por página, telas/fotos-pptx-limpeza.js) ou o álbum (dois por página,
// telas/fotos-pptx-album.js, alternativa de 30/12/2026). Os dois recebem as mesmas opções.
const gerador = async (o, mod) => (o.modelo === 'album' ? (await import('./fotos-pptx-album.js')).gerarPptxAlbum : mod.gerarPptxLimpeza);
export const MODELOS_REL = [['atual', 'Atual: um registro por página'], ['album', 'Novo: álbum com dois registros por página']];
const sufModelo = o => (o.modelo === 'album' ? '-album' : '');

// Monta e baixa o .pptx. o = { k, de, ate, tipo, area, rota, fotos (do período, já lidas), fora (Set), dest (Set),
//   obs, responsavel, semanas (opcional, já lidas), progresso(feito, total, texto) }. Devolve { nome, blob, lim }.
export async function gerarArquivo(o) {
  const { tipo } = o;
  if (tipo === 'ativ') return gerarLimpeza(o);
  if (tipo === 'ml') return gerarMelhorias(o);
  if (tipo === 'qz') return gerarQZ(o);
  return gerarOM(o);
}

// Relatório fotográfico das OMs (08/12/2026): o mesmo modelo das atividades (telas/fotos-pptx-limpeza.js, modo 'om'),
// uma seção por área e um registro por OM com as fotos dela (contas/fotos-arquivo.js › registrosOM).
export async function gerarOM(o) {
  const { k, de, ate, area = '' } = o; const prog = o.progresso || (() => {});
  const areas = area ? [area] : null;
  const [mod, base] = await Promise.all([import('./fotos-pptx-limpeza.js'), import('./fotos-pptx.js')]);
  const regs = FA.registrosOM(FA.noRelatorio(FA.doTipo(o.fotos, 'om'), o.fora), { de, ate, areas, ordem: FA.ordemFotos });
  if (!regs.length) throw new Error('Nenhuma OM com foto no período e na área escolhidos.');
  prog(0, 0, 'Carregando a biblioteca do PowerPoint…');
  const [img] = await Promise.all([base.imagensModelo(), base.carregarBiblioteca()]);
  const lim = FA.limitarFotos(regs, FA.MAX_FOTOS_PPTX);
  const blob = await (await gerador(o, mod))({ modo: 'om', grupos: lim.grupos, fora: lim.fora, capa: FA.destaques(lim.grupos, o.dest, 3).map(x => x.f), nomeConj: SETS[k].nome, local: SETS[k].local, area: area ? nomeArea(area) : '', rota: '', de, ate,
    responsavel: String(o.responsavel || '').trim(), geradoEm: new Date(), img, carregarFoto: f => DB.abrirEvidencia(f.id, k), progresso: prog });
  const nome = `relatorio-fotos${sufTipo('om')}-${k}-${de}_a_${ate}${sufFiltro(area, '')}${sufModelo(o)}.pptx`;
  base.baixarBlob(blob, nome);
  DB.log(`Relatório fotográfico das OMs ${SETS[k].curto} ${FA.dBR(de)} a ${FA.dBR(ate)}${area ? ' · ' + nomeArea(area) : ''} (${regs.length} OMs, ${lim.total - lim.fora} fotos)`, isAdmin() ? 'administracao' : 'operacao');
  return { nome, blob, lim };
}

// Relatório fotográfico das atividades de limpeza (modelo de 28/11/2026, telas/fotos-pptx-limpeza.js): só as fotos
// das atividades que o líder marcou como feitas (Realizada ou Extra), com o local, a data e o que foi feito.
async function gerarLimpeza(o) {
  const { k, de, ate, area = '', rota = '' } = o; const prog = o.progresso || (() => {});
  const areas = area ? [area] : null;
  const meses = FA.mesesDasSemanas(de, ate);
  const [semanas, vf, mod, base] = await Promise.all([o.semanas || DB.semanasPeriodo(k, meses), DB.valFotosPeriodo(k, meses), import('./fotos-pptx-limpeza.js'), import('./fotos-pptx.js')]);
  // só as fotos que o técnico de processo validou (as "não validadas" e as que ainda aguardam ficam de fora)
  const todas = FA.noRelatorio(FA.doTipo(o.fotos, 'ativ'), o.fora); const validas = FA.soValidadas(todas, vf);
  if (todas.length && !validas.length) throw new Error('Nenhuma foto validada pelo técnico de processo no período e na área escolhidos. Valide as fotos em Apontar › Fotos do local.');
  const rel = FA.montarRelatorio({ semanas, plano: planoDe(k), fotos: validas, de, ate, hoje: TODAY, rota, areas });
  const regs = FA.registrosFeitos(rel.grupos);
  if (!regs.length) throw new Error('Nenhuma foto validada de atividade marcada como feita (Realizada ou Extra) no período e na área escolhidos.');
  prog(0, 0, 'Carregando a biblioteca do PowerPoint…');
  const [img] = await Promise.all([base.imagensModelo(), base.carregarBiblioteca()]);
  const lim = FA.limitarFotos(regs, FA.MAX_FOTOS_PPTX);
  const blob = await (await gerador(o, mod))({ grupos: lim.grupos, fora: lim.fora, capa: FA.destaques(lim.grupos, o.dest, 3).map(x => x.f), nomeConj: SETS[k].nome, local: SETS[k].local, area: area ? nomeArea(area) : '', rota: FA.rotasTxt(rota), de, ate,
    responsavel: String(o.responsavel || '').trim(), geradoEm: new Date(), img, carregarFoto: f => DB.abrirEvidencia(f.id, k), progresso: prog });
  const nome = `relatorio-fotos-${k}-${de}_a_${ate}${sufFiltro(area, rota)}${sufModelo(o)}.pptx`;
  base.baixarBlob(blob, nome);
  const filtro = [area ? nomeArea(area) : '', FA.rotasTxt(rota)].filter(Boolean).join(' · ');
  DB.log(`Relatório fotográfico ${SETS[k].curto} ${FA.dBR(de)} a ${FA.dBR(ate)}${filtro ? ' · ' + filtro : ''} (${lim.total - lim.fora} fotos de atividades feitas)`, isAdmin() ? 'administracao' : 'operacao');
  return { nome, blob, lim };
}

// Relatório fotográfico de MELHORIAS (Apontar › Melhorias, contas/melhorias.js): o mesmo modelo do relatório de limpeza
// (telas/fotos-pptx-limpeza.js, modo 'melhorias'), uma seção por área e um registro por melhoria com as fotos do antes
// e do depois. o.fotos = fotos das melhorias do período (já lidas); o.semanas (opcional) traz o texto atual de cada uma.
export async function gerarMelhorias(o) {
  const { k, de, ate, area = '' } = o; const prog = o.progresso || (() => {});
  const areas = o.areas || (area ? [area] : null);
  const [semanas, mod, base] = await Promise.all([o.semanas || DB.semanasPeriodo(k, FA.mesesDasSemanas(de, ate)), import('./fotos-pptx-limpeza.js'), import('./fotos-pptx.js')]);
  const regs = registrosMelhorias(FA.noRelatorio(FA.doTipo(o.fotos, 'ml'), o.fora), semanas, { de, ate, areas, ordemFotos: FA.ordemFotos });
  if (!regs.length) throw new Error('Nenhuma melhoria com foto no período e na área escolhidos.');
  prog(0, 0, 'Carregando a biblioteca do PowerPoint…');
  const [img] = await Promise.all([base.imagensModelo(), base.carregarBiblioteca()]);
  const lim = FA.limitarFotos(regs, FA.MAX_FOTOS_PPTX);
  const blob = await (await gerador(o, mod))({ modo: 'melhorias', grupos: lim.grupos, fora: lim.fora, capa: FA.destaques(lim.grupos, o.dest, 3).map(x => x.f), nomeConj: SETS[k].nome, local: SETS[k].local, area: area ? nomeArea(area) : '', rota: '', de, ate,
    responsavel: String(o.responsavel || '').trim(), geradoEm: new Date(), img, carregarFoto: f => DB.abrirEvidencia(f.id, k), progresso: prog });
  const nome = `relatorio-fotos-melhorias-${k}-${de}_a_${ate}${sufFiltro(area, '')}${sufModelo(o)}.pptx`;
  base.baixarBlob(blob, nome);
  DB.log(`Relatório fotográfico de melhorias ${SETS[k].curto} ${FA.dBR(de)} a ${FA.dBR(ate)}${area ? ' · ' + nomeArea(area) : ''} (${regs.length} melhorias, ${lim.total - lim.fora} fotos)`, isAdmin() ? 'administracao' : 'operacao');
  return { nome, blob, lim };
}

// Relatório fotográfico da QUEDA ZERO (07/12/2026): o mesmo modelo do relatório de atividades (telas/fotos-pptx-limpeza.js,
// modo 'qz'), uma seção por área e um registro por lançamento com foto (contas/queda-zero.js › registrosQZ), com o
// local, o motivo, as toneladas e os equipamentos; a Queda da semana de cada área abre a seção com o selo ★.
export async function gerarQZ(o) {
  const { k, de, ate, area = '', rota = '' } = o; const prog = o.progresso || (() => {});
  const areas = area ? [area] : null;
  const [semanas, mod, base] = await Promise.all([o.semanas || DB.semanasPeriodo(k, FA.mesesDasSemanas(de, ate)), import('./fotos-pptx-limpeza.js'), import('./fotos-pptx.js')]);
  const regs = registrosQZ(FA.noRelatorio(FA.doTipo(o.fotos, 'qz'), o.fora), semanas, { de, ate, areas, rotas: FA.listaRotas(rota), ordemFotos: FA.ordemFotos });
  if (!regs.length) throw new Error('Nenhuma queda zero com foto no período e na área escolhidos.');
  prog(0, 0, 'Carregando a biblioteca do PowerPoint…');
  const [img] = await Promise.all([base.imagensModelo(), base.carregarBiblioteca()]);
  const lim = FA.limitarFotos(regs, FA.MAX_FOTOS_PPTX);
  // capa: as fotos das Quedas da semana primeiro (a última foto, o "depois"), depois as estrelas marcadas na lista
  const capa = [...lim.grupos.filter(g => g.semana).map(g => g.fotos[g.fotos.length - 1]), ...FA.destaques(lim.grupos, o.dest, 3).map(x => x.f)].filter((f, i, l) => f && l.indexOf(f) === i).slice(0, 3);
  const blob = await (await gerador(o, mod))({ modo: 'qz', grupos: lim.grupos, fora: lim.fora, capa, nomeConj: SETS[k].nome, local: SETS[k].local, area: area ? nomeArea(area) : '', rota: FA.rotasTxt(rota), de, ate,
    responsavel: String(o.responsavel || '').trim(), geradoEm: new Date(), img, carregarFoto: f => DB.abrirEvidencia(f.id, k), progresso: prog });
  const nome = `relatorio-fotos-queda-zero-${k}-${de}_a_${ate}${sufFiltro(area, rota)}${sufModelo(o)}.pptx`;
  base.baixarBlob(blob, nome);
  const filtro = [area ? nomeArea(area) : '', FA.rotasTxt(rota)].filter(Boolean).join(' · ');
  DB.log(`Relatório fotográfico da queda zero ${SETS[k].curto} ${FA.dBR(de)} a ${FA.dBR(ate)}${filtro ? ' · ' + filtro : ''} (${regs.length} quedas, ${lim.total - lim.fora} fotos)`, isAdmin() ? 'administracao' : 'operacao');
  return { nome, blob, lim };
}

// ---------- botão de Indicadores › Atividades ----------
// Quem pode: administrador, ou supervisor/coordenador/gestor da Operação com acesso ao conjunto (Pátio/Bateria).
// O banco já deixa essas pessoas lerem as fotos e a programação (firestore.rules › lePB).
const PAPEIS_REL = ['supervisor', 'coordenador', 'gestor'];
export const podeRelArea = (k = SK) => !!ME && (isAdmin() || (PAPEIS_REL.includes(perfil('operacao')) && setsDe(ME, 'operacao').includes(k)));
// Áreas que a pessoa pode escolher: todas do conjunto (admin, coordenador, gestor) ou só as do cadastro (supervisor).
export function areasRelArea(k = SK) {
  const todas = SETS[k] ? SETS[k].areas : [];
  if (isAdmin() || perfil('operacao') !== 'supervisor') return todas;
  return areasDoCadastro(ME, true).filter(a => todas.includes(a));
}
const rotasDe = (k, area) => { const pl = (DB.dados(k) || {}).plano || {}; return [...new Set((pl[area] || []).map(p => p.rota).filter(Boolean))].sort((a, b) => a.localeCompare(b)); };

// Rotas da área para marcar (várias de uma vez); sem área escolhida, vale todas.
const chipsRotas = (k, area, marcadas = []) => {
  const l = area ? rotasDe(k, area) : [];
  if (!l.length) return `<small class="muted">${area ? 'Esta área não tem rotas cadastradas: entram todas as fotos dela.' : 'Escolha uma área para marcar as rotas.'}</small>`;
  return l.map(r => `<label class="mchip"><input type="checkbox" value="${esc(r)}" ${marcadas.includes(r) ? 'checked' : ''}><span>${esc(r)}</span></label>`).join('');
};
let ultimo = null; // última escolha (só na memória)
// opc (opcional): { tipo ('qz' no botão da Queda zero), area (a área aberta na tela) } já escolhidos na janela.
export function abrirRelatorioArea(opc = {}) {
  const k = SK;
  if (!podeRelArea(k)) return toast('Sem acesso ao relatório fotográfico desta área');
  const areas = areasRelArea(k); if (!areas.length) return toast('Nenhuma área no seu cadastro');
  const sem = FA.periodoSemana(TODAY, 0), ant = FA.periodoSemana(TODAY, -1);
  const u = { ...(ultimo || { per: 'ant', area: areas.length === 1 ? areas[0] : '', rotas: [], tipo: 'ativ', resp: title(ME.nome || ME.login || ''), obs: '' }) };
  if (opc.tipo && FA.TIPOS_REL[opc.tipo]) u.tipo = opc.tipo;
  if (opc.area && areas.includes(opc.area) && opc.area !== u.area) { u.area = opc.area; u.rotas = []; }
  const opts = (l, v) => l.map(([val, t]) => `<option value="${esc(val)}" ${val === v ? 'selected' : ''}>${esc(t)}</option>`).join('');
  const areaOpts = [...(areas.length > 1 && areas.length === SETS[k].areas.length ? [['', 'Todas as áreas']] : []), ...areas.map(a => [a, nomeArea(a)])];
  formSheet('Relatório fotográfico', `${esc(SETS[k].nome)} · PowerPoint no modelo da Dikma. Não muda nada no banco.`, `
    <label class="sel"><span>Relatório de</span><select class="in" id="rfTipo">${opts(Object.entries(FA.TIPOS_REL), u.tipo)}</select></label>
    <label class="sel"><span>Modelo</span><select class="in" id="rfModelo">${opts(MODELOS_REL, u.modelo || 'atual')}</select></label>
    <label class="sel"><span>Período</span><select class="in" id="rfPer">${opts([['sem', `Esta semana (${FA.ddmm(sem.de)} a ${FA.ddmm(sem.ate)})`], ['ant', `Semana passada (${FA.ddmm(ant.de)} a ${FA.ddmm(ant.ate)})`]], u.per)}</select></label>
    <label class="sel"><span>Área</span><select class="in" id="rfArea">${opts(areaOpts, u.area)}</select></label>
    <div class="sel" role="group" aria-labelledby="rfRotasT"><span id="rfRotasT">Rotas (marque uma ou várias; nenhuma = todas)</span><div class="mchips" id="rfRotas">${chipsRotas(k, u.area, u.rotas)}</div></div>
    <p class="small muted m0" id="rfAjuda"></p>
    <label class="sel" id="rfObsL"><span>Observações do período (opcional)</span><textarea class="in" id="rfObs" rows="3" maxlength="${FA.MAX_OBS}">${esc(u.obs)}</textarea></label>
    <label class="sel"><span>Responsável na capa</span><input class="in" id="rfResp" maxlength="60" value="${esc(u.resp)}"></label>
    <p class="small muted m0" id="rfMsg" role="status"></p>`, 'Gerar relatório (.pptx)', async () => {
    if (!navigator.onLine && !DEMO) throw new Error('Sem sinal: o relatório precisa ler as fotos do servidor.');
    const esc2 = { per: $('rfPer').value, area: $('rfArea').value, rotas: [...document.querySelectorAll('#rfRotas input:checked')].map(x => x.value), tipo: $('rfTipo').value, resp: $('rfResp').value, obs: $('rfObs').value, modelo: $('rfModelo').value };
    if (esc2.area && !areas.includes(esc2.area)) throw new Error('Área fora do seu acesso.');
    if (!esc2.area && areaOpts[0][0] !== '') throw new Error('Escolha a área.');
    ultimo = esc2;
    const p = esc2.per === 'sem' ? sem : ant; const msg = $('rfMsg');
    const progresso = (f, t, txt) => { if (msg) msg.textContent = txt || (t ? `${f} de ${t}` : ''); };
    progresso(0, 0, 'Lendo as fotos do período…');
    const fotos = (await DB.listarEvidenciasPeriodo(k, p.de, p.ate)).filter(f => (!esc2.area || f.area === esc2.area) && (!esc2.rotas.length || esc2.rotas.includes(f.rota || '')));
    if (!FA.doTipo(fotos, esc2.tipo).length) throw new Error('Nenhuma foto desse tipo no período e na área escolhidos.');
    const r = await gerarArquivo({ k, de: p.de, ate: p.ate, tipo: esc2.tipo, area: esc2.area, rota: esc2.rotas, fotos, obs: esc2.obs, responsavel: esc2.resp, modelo: esc2.modelo, progresso });
    toast(`Relatório baixado: ${r.lim.total - r.lim.fora} fotos${r.lim.fora ? ` (${r.lim.fora} de fora pelo limite; marque menos rotas)` : ''}`);
  });
  // Atividades: só as fotos (sem observações); Queda zero e OMs: com o campo de observações
  const st = $('rfTipo'), ol = $('rfObsL'), aj = $('rfAjuda');
  const ajustar = () => {
    const ativ = !st || st.value === 'ativ';
    if (ol) ol.hidden = ativ;
    if (ol) ol.hidden = ativ || st.value === 'ml' || st.value === 'qz';
    if (aj) aj.textContent = ativ ? 'Só as fotos validadas pelo técnico de processo, das atividades que o líder marcou como feitas (Realizada ou Extra), com o local, a data e o que foi feito. Separado por rota.'
      : st.value === 'ml' ? 'As melhorias que os líderes registraram no Apontar › Melhorias, com as fotos do antes e do depois. Separado por área.'
      : st.value === 'qz' ? 'As quedas lançadas na Queda zero que têm foto, com o local, o motivo, as toneladas e os equipamentos. Separado por área; a Queda da semana de cada área vem primeiro, com o selo ★.' : '';
  };
  if (st) st.addEventListener('change', ajustar); ajustar();
  // trocar a área recarrega as rotas dela (desmarcadas = todas)
  const sa = $('rfArea'), sr = $('rfRotas');
  if (sa && sr) sa.addEventListener('change', () => { sr.innerHTML = chipsRotas(k, sa.value, []); });
}

// ---------- planilha de limpeza (Excel com painel) ----------
// Mesmo botão/área do relatório fotográfico (Indicadores › Atividades). Uma unidade por vez (Pátio, Bateria, Sinter;
// o Alto Forno aparece quando tiver atividades no sistema), com todas as áreas e rotas dela; o supervisor vê só as
// áreas do cadastro dele. Não grava nada: lê a programação, as marcações e as fotos (documentos leves) do período.
export const UNIDADES_PLANILHA = [...Object.keys(SETS).map(k => ({ id: k, nome: SETS[k].local })), { id: 'altoforno', nome: 'Alto Forno', semAtividades: true }];
const conjsPlanilha = () => Object.keys(SETS).filter(k => podeRelArea(k));
let ultimaPl = null;
export function abrirPlanilhaLimpeza() {
  const ks = conjsPlanilha(); if (!ks.length) return toast('Sem acesso à planilha de limpeza');
  const pers = LP.periodosPlanilha(TODAY);
  const u = ultimaPl || { k: ks.includes(SK) ? SK : ks[0], per: 'mes' };
  const unOpts = UNIDADES_PLANILHA.map(x => {
    const ok = ks.includes(x.id) && !x.semAtividades;
    return `<option value="${esc(x.id)}" ${x.id === u.k ? 'selected' : ''} ${ok ? '' : 'disabled'}>${esc(x.nome)}${x.semAtividades ? ' (ainda sem atividades no sistema)' : !ks.includes(x.id) ? ' (sem acesso)' : ''}</option>`;
  }).join('');
  const perOpts = pers.map(p => `<option value="${p.id}" ${p.id === u.per ? 'selected' : ''}>${esc(p.nome)} (${FA.ddmm(p.de)} a ${FA.ddmm(p.ate)})</option>`).join('');
  formSheet('Planilha de limpeza', 'Excel no padrão da Dikma, com painel que filtra por área e rota. Não muda nada no banco.', `
    <label class="sel"><span>Unidade</span><select class="in" id="plUn">${unOpts}</select></label>
    <label class="sel"><span>Período</span><select class="in" id="plPer">${perOpts}</select></label>
    <p class="small muted m0">Abas: <b>Painel</b> (números, gráficos e tabelas por área, rota, dia e motivo; escolha a área e a rota nas caixas laranjas), <b>Atividades</b> (cada atividade programada ou extra do período com a situação marcada pelo líder) e <b>Fotos</b>.</p>
    <p class="small muted m0" id="plMsg" role="status"></p>`, 'Gerar planilha (.xlsx)', async () => {
    if (!navigator.onLine && !DEMO) throw new Error('Sem sinal: a planilha precisa ler os dados do servidor.');
    const k = $('plUn').value; const per = pers.find(p => p.id === $('plPer').value) || pers[0];
    if (!ks.includes(k)) throw new Error('Unidade fora do seu acesso.');
    ultimaPl = { k, per: per.id };
    const areas = areasRelArea(k);
    if (!areas.length) throw new Error(SETS[k].areas.length ? 'Nenhuma área desta unidade no seu cadastro.' : `${SETS[k].local}: ainda sem áreas com rotas de limpeza no sistema.`);
    const msg = $('plMsg'); const aviso = t => { if (msg) msg.textContent = t; };
    aviso('Lendo a programação e as marcações do período…');
    const de = per.de, ate = per.ate;
    const [semanas, fotos] = await Promise.all([DB.semanasPeriodo(k, FA.mesesDasSemanas(de, ate)), DB.listarEvidenciasPeriodo(k, de, ate)]);
    const plano = planoDe(k);
    const linhas = LP.linhasAtividades({ semanas, plano, de, ate, hoje: TODAY, areas });
    if (!linhas.length) throw new Error('Nenhuma atividade programada ou extra nesse período.');
    const fl = LP.linhasFotos(fotos, { plano, semanas, de, ate, areas });
    aviso('Montando a planilha…');
    const { baixarPlanilhaLimpeza } = await import('../ui/excel-limpeza.js');
    const quando = new Date().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
    const soAreas = areas.length < SETS[k].areas.length ? ` · ${areas.map(nomeArea).join(', ')}` : '';
    baixarPlanilhaLimpeza(`planilha-limpeza-${k}-${de}_a_${ate}.xlsx`, {
      titulo: `Planilha de limpeza · ${SETS[k].local}`, meta: ['ArcelorMittal · Coqueria', `Período: ${FA.dBR(de)} a ${FA.dBR(ate)}${ate > TODAY ? ` (contado até ${FA.dBR(TODAY)})` : ''}${soAreas}`, `Gerado em ${quando} por ${title(ME.nome || ME.login || '')}`],
      linhas, fotos: fl, areasConj: areas, de, ate, hoje: TODAY
    });
    DB.log(`Planilha de limpeza ${SETS[k].curto} ${FA.dBR(de)} a ${FA.dBR(ate)} (${linhas.length} atividades, ${fl.length} fotos)`, isAdmin() ? 'administracao' : 'operacao');
    toast(`Planilha baixada: ${linhas.length} atividades e ${fl.length} fotos`);
  });
}
