// Dikma Gestão — RH › Folha de ponto: importar o ponto do Senior (relatório "Apuração Colaborador") e conferir com a
// Escala do dia. Contas em contas/ponto.js; banco em nucleo/data.js › pontoWatch, pontoPeriodo e pontoGravar.
// Parte do módulo RH (telas/administrativo.js): usa a mesma conta da Frequência (levantar) para saber o que a Escala do
// dia diz de cada pessoa, então "Corrigir" leva para a Frequência no dia e na pessoa.
// O arquivo é lido aqui no navegador; só o resumo de cada dia das matrículas que estão no sistema vai para o banco.
// O RH confere e valida aqui as diferenças, por área. Desde 29/12/2026 (pedido do Eduardo) o líder não vê mais o quadro
// "O ponto diz diferente" na Escala do dia; respostas antigas do líder ("a escala está certa") continuam aparecendo.
import { SETS, SET_KEYS, AREA_S, add, ddmm, diaSemCurto } from '../contas/cal.js';
import { competenciaDe, diasDaCompetencia } from '../contas/planilhas-adm.js';
import { lerApuracao, tirarAntesDaAdmissao, pontoParaBanco, pontoParaLider, pontoParaMedicao, matsPorNome, matDaPessoa, apelidosDoPonto, aplicarApelidos, mesmoNomeOutraMat, diferencasDoDia, numerosDoDia, resumoDia, resumoPessoaPonto, compararDia, horasTexto, nomeCod, TIPOS_DIF, EXPLICA, difHE, SIT_PONTO, extratoDia, linhasPeriodo, validacaoDe, semValidacao, textoValidacao, LADO_VAL, medDia, MOTIVOS_PONTO } from '../contas/ponto.js';
import { estadoEf, podeEf } from '../contas/efetivo-dia.js';
import { indiceAdmissao } from '../contas/acessos.js';
import { vazio, carregando, indicadores, tabela, etiqueta, passo, recolhido, botaoAcao } from '../ui/padrao.js';
import { caixaBusca, campoBusca } from '../ui/busca.js';
import { baixarExcel, dataBR } from '../ui/exportar.js';
import { acoes } from '../nucleo/acoes.js';

// Matrícula como texto, sem zeros à esquerda (a ficha e o Senior escrevem de jeitos diferentes).
export const normMat = m => { const s = String(m == null ? '' : m).trim(); return /^\d+$/.test(s) ? String(+s) : s; };

// Escala do dia de uma pessoa: declaração (AT com documento de declaração) aparece como declaração
const nomeSis = sis => (sis && sis.decl ? 'declaração' : nomeCod(sis && sis.v));
export function criarFolhaPonto({ X, A, levantar, pode, TODAY, efAcao, quemEf, lancarPessoa, validarDireto, pontoDaPessoa, estadoFolha = () => 'ok', abrirFolha = async () => false }) {
  const { DB, esc, title, I, toast, render, UI } = X;
  const U = () => (UI.pt ||= { dia: add(TODAY, -1), conj: '', imp: null, q: '', tipo: '', pend: false, pessoa: null, pcomp: '' });
  const dBR = s => (s ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : '—');
  const DIA_S = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  const DIA_C = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  const semana = dt => DIA_S[new Date(dt + 'T12:00:00').getDay()];
  const conjs = () => (U().conj ? [U().conj] : SET_KEYS);
  const conjN = k => (SETS[k] ? SETS[k].curto : '');
  const areaN = x => AREA_S[x.area] || x.area || title(x.grupo || '');
  const semAc = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
  // Período da tela (30/12/2026, pedido do Eduardo): competência (16 a 15, o fechamento do RH) ou mês (1º ao último dia).
  // A chave é 'AAAA-MM' nos dois casos: na competência é o mês em que ela termina, no mês é o próprio mês.
  const mensal = () => U().vis === 'mes';
  const diasDoMes = ym => { const out = []; for (let d = ym + '-01'; d.slice(0, 7) === ym; d = add(d, 1)) out.push(d); return out; };
  const chaveDe = dt => (mensal() ? dt.slice(0, 7) : competenciaDe(dt));
  const diasDe = ch => (mensal() ? diasDoMes(ch) : diasDaCompetencia(ch));
  const nomePer = () => (mensal() ? 'Mês' : 'Competência');
  const MES_N = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const textoPer = ch => { if (mensal()) return `${MES_N[+ch.slice(5) - 1].replace(/^./, c => c.toUpperCase())}/${ch.slice(0, 4)}`; const ds = diasDaCompetencia(ch); return `${ddmm(ds[0])} a ${ddmm(ds[ds.length - 1])}/${ch.slice(0, 4)}`; };
  const chaveVis = () => `<div class="seg pt-vis" role="tablist" aria-label="Período"><button type="button" role="tab" data-act="ptVis" data-v="comp" aria-selected="${!mensal()}">Competência (16 a 15)</button><button type="button" role="tab" data-act="ptVis" data-v="mes" aria-selected="${mensal()}">Mês (1 a 31)</button></div>`;

  // Pessoas da Frequência (todas as que têm matrícula) com o que a Escala do dia diz em cada data.
  function pessoasDe(datas, todosConj = false) {
    let carr = false; const vistos = new Map();
    for (const k of todosConj ? SET_KEYS : conjs()) {
      const lev = levantar(k, datas); if (lev.carregando) carr = true;
      for (const x of lev.pessoas) {
        const mat = normMat(x.mat); const ch = mat || 'n|' + x.nome;
        if (vistos.has(ch)) continue;
        vistos.set(ch, { mat, ativ: x.ativ, nome: x.nome, grupo: x.grupo, area: x.area, conj: k, c: x.c });
      }
    }
    return { carr, pessoas: [...vistos.values()] };
  }
  // Fichas e pessoas da Escala (os três conjuntos) com matrícula, para achar quem tem outra matrícula no ponto.
  function pessoasDoSistema() {
    const a = A(); const pn = matsPorNome(a.rh); const out = [];
    for (const f of a.rh || []) if (f && f.mat) out.push({ mat: normMat(f.mat), nome: f.nome });
    for (const k of SET_KEYS) for (const c of (a.colabs || {})[k] || []) { const m = matDaPessoa(c, pn); if (m) out.push({ mat: m, nome: c.nome }); }
    return out;
  }
  // Matrículas aceitas na importação: as das fichas do RH e as das pessoas das Atividades.
  function matsDoSistema() {
    const s = new Set(); const a = A(); const pn = matsPorNome(a.rh);
    for (const f of a.rh || []) if (f && f.mat) s.add(normMat(f.mat));
    for (const k of SET_KEYS) for (const c of (a.colabs || {})[k] || []) { const m = matDaPessoa(c, pn); if (m) s.add(m); }
    return s;
  }
  const resp = (x, dt = U().dia) => (x.ativ && DB.ptResposta ? DB.ptResposta(x.conj, x.ativ + '|' + dt) : null);
  // Resposta do líder ("a escala está certa") e validação do RH (rh: vale o ponto / vale a escala) ficam juntas em situacao.pt
  const liderOk = r => !!r && r.ok === 'escala';
  const valDe = (x, dt) => validacaoDe(resp(x, dt));
  // Diferença que o RH precisa validar: alta, de dia fechado e de quem está nas Atividades (a validação mora na Escala do dia)
  const validavel = x => x.dif.nivel === 'alta' && x.dif.tipo !== 'semEntrada' && !!x.ativ;
  const aValidar = x => validavel(x) && !valDe(x);

  /* ---------- importar ---------- */
  async function lerArquivo(file) {
    U().imp = { busy: true }; render();
    try {
      const XLSX = await import('../vendor/xlsx.js');
      const wb = XLSX.read(new Uint8Array(await file.arrayBuffer()), { type: 'array' });
      const linhas = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: null });
      const lido = lerApuracao(linhas);
      // matrícula do ponto ligada pelo RH a outra ficha (matPonto): o ponto entra na matrícula do sistema
      const apelidos = aplicarApelidos(lido, apelidosDoPonto(A().rh));
      // ninguém tem ponto antes da admissão: os dias anteriores à data da ficha saem antes de tudo
      const admI = indiceAdmissao(A().rh || []); const antesAdm = tirarAntesDaAdmissao(lido, mat => admI({ mat }));
      if (!lido.pessoas.size || !lido.fim) throw new Error('não achei o relatório "Apuração Colaborador" do Senior nesse arquivo.');
      const gerado = lido.gerado || lido.fim;
      // Grava a competência de 7 dias atrás em diante (o ponto muda depois: abonos e atestados entram dias depois).
      const ini0 = diasDaCompetencia(competenciaDe(add(gerado, -7)))[0] || lido.ini;
      const desde = lido.ini > ini0 ? lido.ini : ini0;
      const ok = matsDoSistema();
      const r = pontoParaBanco(lido, ok, { desde, ate: gerado });
      if (r.dias[gerado]) r.dias[gerado].parcial = true;
      // Para o líder: os 7 dias fechados antes da geração, por conjunto, só das pessoas da Escala daquele conjunto.
      const pn = matsPorNome(A().rh); const matsDe = Object.fromEntries(SET_KEYS.map(k => [k, new Set(((A().colabs || {})[k] || []).map(c => matDaPessoa(c, pn)).filter(Boolean))]));
      const lider = pontoParaLider(lido, matsDe, { desde: add(gerado, -7), ate: gerado });
      const ds = Object.keys(r.dias).sort();
      const trocas = mesmoNomeOutraMat(lido, pessoasDoSistema());
      U().imp = { prep: r, lider, file, apelidos, trocas, arq: file.name, gerado, hora: lido.hora, ini: ds[0], fim: ds[ds.length - 1], total: lido.pessoas.size, ndias: ds.length, antesAdm };
    } catch (e) { U().imp = { erro: 'Não foi possível ler o arquivo: ' + ((e && e.message) || e) }; }
    render();
  }
  async function gravar() {
    const st = U().imp; if (!st || !st.prep || st.busy) return;
    st.busy = true; render();
    try {
      const n = await DB.pontoGravar(st.prep.dias, { arq: st.arq, gerado: st.gerado, hora: st.hora }, st.lider || {}, pontoParaMedicao(st.prep.dias));
      DB.log(`Folha de ponto: importou ${st.arq} (${n} dias, ${st.prep.ligadas} pessoas)`, 'rh');
      U().imp = { feito: `${n} dia(s) gravados, de ${ddmm(st.ini)} a ${ddmm(st.fim)}, com ${st.prep.ligadas} pessoas do sistema. Confira e valide as diferenças abaixo; a Medição já recebe as faltas e horas extras do ponto.` };
      if (st.gerado) U().dia = add(st.gerado, -1);
    } catch (e) { st.busy = false; st.erro = (e && e.message) || String(e); }
    render();
  }
  function cardImportar() {
    const st = U().imp;
    // Já importado hoje: o cartão fica recolhido numa linha.
    const ultimo = Object.values(DB.cache.pontoLider || {}).find(x => x && x.gerado) || null;
    const hojeOk = !!ultimo && ultimo.gerado === TODAY;
    const corpo = `<p class="m0 small">Toda manhã, baixe no Senior o relatório <b>Apuração Colaborador</b> e escolha o arquivo aqui. Ele é lido no seu computador e vai para o sistema só o ponto de quem tem ficha. Importar de novo atualiza os dias (abonos e atestados que entraram depois).</p>
      <label class="btn${st && st.busy ? ' disabled' : ''}">${I.file || ''} Escolher arquivo<input type="file" id="ptArq" accept=".xls,.xlsx" hidden${st && st.busy ? ' disabled' : ''}></label>`;
    let h = hojeOk && !st ? recolhido(`Importar o ponto · o de hoje já foi importado (arquivo das ${esc(ultimo.hora || '—')})`, `<div class="stackcol">${corpo}</div>`)
      : `<div class="card"><header><h2>Importar o ponto</h2><p>${hojeOk ? `O de hoje já foi importado (arquivo das ${esc(ultimo.hora || '—')})` : 'O ponto de hoje ainda não foi importado'}</p></header><div class="body stackcol">${corpo}</div></div>`;
    if (!st) return h;
    if (st.busy && !st.prep) h += `<div class="card"><div class="body">${carregando()}</div></div>`;
    if (st.erro) h += `<div class="card"><div class="body"><p class="err m0">${esc(st.erro)}</p></div></div>`;
    if (st.prep) {
      h += `<div class="card"><header><h2>Conferência antes de gravar</h2><p>${esc(st.arq)}</p></header><div class="body stackcol">
        <div>Gerado em <b>${dBR(st.gerado)}${st.hora ? ' às ' + esc(st.hora) : ''}</b> · ${st.total} pessoas no arquivo</div>
        <div><b>${st.prep.ligadas}</b> pessoas ligadas pela matrícula · ${st.prep.fora} de outras unidades ou sem ficha ficam de fora</div>
        ${cardTrocas(st)}
        ${st.ndias ? `<div><b>${st.ndias}</b> dia(s): de ${ddmm(st.ini)} a ${ddmm(st.fim)} (o dia ${ddmm(st.gerado)} entra como parcial: só mostra quem ainda não bateu a entrada)</div>` : ''}
        ${st.antesAdm ? `<div class="muted">${st.antesAdm} dia(s) de ponto antes da data de admissão ficaram de fora</div>` : ''}
        ${st.prep.ligadas && st.ndias ? '' : '<p class="err m0">Nenhuma matrícula do arquivo bateu com as fichas nos dias da competência. Confira se é o relatório certo.</p>'}
        <div class="row-gap"><button class="btn pri" data-act="ptGravar" ${st.busy || !st.prep.ligadas || !st.ndias ? 'disabled' : ''}>${st.busy ? 'Gravando…' : 'Gravar no sistema'}</button><button class="btn" data-act="ptCancelar">Cancelar</button></div></div></div>`;
    }
    if (st.feito) h += `<div class="card"><div class="body"><p class="m0"><b>Ponto importado.</b> ${esc(st.feito)}</p></div></div>`;
    return h;
  }

  // Mesmo nome com outra matrícula no ponto: o RH confere e liga o ponto à ficha (a ficha guarda matPonto).
  const fichaDaMat = m => (A().rh || []).find(f => f && normMat(f.mat) === normMat(m)) || null;
  function cardTrocas(st) {
    const tr = st.trocas || [], ap = st.apelidos || [];
    if (!tr.length && !ap.length) return '';
    const bt = (act, x, txt, pri) => `<button type="button" class="btn sm${pri ? ' pri' : ''}" data-act="${act}" data-mat="${esc(x.mat)}" data-mp="${esc(x.matPonto)}" ${st.busy ? 'disabled' : ''}>${txt}</button>`;
    const liT = x => `<li class="row-gap"><span><b>${esc(title(x.nome))}</b> <span class="muted small">no sistema ${esc(x.mat)} · no ponto ${esc(x.matPonto)}</span></span>${fichaDaMat(x.mat) ? bt('ptLigar', x, `Ligar o ponto ${esc(x.matPonto)} a esta ficha`, true) : '<span class="muted small">sem ficha com a matrícula ' + esc(x.mat) + ': confira em RH › Colaboradores</span>'}</li>`;
    const liA = x => `<li class="row-gap"><span><b>${esc(title(x.nome))}</b> <span class="muted small">ficha ${esc(x.mat)} · recebe o ponto da matrícula ${esc(x.matPonto)}</span></span>${fichaDaMat(x.mat) ? bt('ptDesligar', x, 'Desfazer a ligação') : ''}</li>`;
    return `<div class="cf-rh pt-trocas stackcol">
      ${tr.length ? `<p class="m0"><b>${tr.length} ${tr.length === 1 ? 'pessoa está' : 'pessoas estão'} no ponto com outra matrícula.</b> O nome bate com alguém do sistema, mas a matrícula não. Sem ligar, o ponto ${tr.length === 1 ? 'dela' : 'delas'} fica de fora e a Folha de ponto mostra "sem registro". Confira se é a mesma pessoa e ligue:</p><ul class="m0 stackcol">${tr.map(liT).join('')}</ul>` : ''}
      ${ap.length ? `<p class="m0 small"><b>${ap.length} ${ap.length === 1 ? 'pessoa ligada' : 'pessoas ligadas'} por matrícula do ponto diferente</b> (já entram no sistema):</p><ul class="m0 small stackcol">${ap.map(liA).join('')}</ul>` : ''}</div>`;
  }
  async function ligarPonto(mat, matPonto, ligar) {
    const st = U().imp; const f = fichaDaMat(mat); if (!st || !st.file || !f || st.busy) return;
    const { matPonto: _velha, ...resto } = f; void _velha;
    st.busy = true; render();
    try {
      Promise.resolve(DB.rhSalvarFicha(ligar ? { ...resto, matPonto: String(matPonto) } : resto, undefined, { ori: 'RH › Folha de ponto' })).catch(e => toast('A ficha não foi gravada: ' + ((e && e.message) || e)));
      DB.log(`Folha de ponto: ${ligar ? 'ligou' : 'desfez a ligação d'}o ponto da matrícula ${matPonto} ${ligar ? 'à' : 'com a'} ficha ${mat}`, 'rh');
      await lerArquivo(st.file); // relê o arquivo já com a ligação nova (a ficha muda na hora, o servidor recebe em seguida)
      toast(ligar ? `Ponto ${matPonto} ligado à ficha ${mat}. Confira e grave.` : 'Ligação desfeita.');
    } catch (e) { const s2 = U().imp; if (s2) { s2.busy = false; s2.erro = (e && e.message) || String(e); } render(); }
  }

  /* ---------- 1. passo a passo do dia e explicação ---------- */
  function passos(docDia, altas, areas) {
    const conf = altas.filter(x => x.dif.tipo !== 'semEntrada');
    const vl = conf.filter(validavel); const nv = vl.filter(x => valDe(x)).length;
    const valid = areas.filter(a => a.ef && a.ef.st === 'validado').length;
    const fechado = !!docDia && !docDia.parcial;
    const p = (n, t, d, ok) => `<li class="ptpasso${ok ? ' ok' : ''}"><b class="num" aria-hidden="true">${ok ? '✓' : n}</b><div><b>${t}</b><span class="muted small">${d}</span></div></li>`;
    return `<ol class="ptpassos" aria-label="Passo a passo do dia ${dBR(U().dia)}">
      ${p(1, 'RH importa o ponto', docDia ? `feito · arquivo de ${dBR(docDia.gerado)}${docDia.hora ? ' ' + esc(docDia.hora) : ''}` : 'falta importar o arquivo do Senior', !!docDia)}
      ${p(2, 'RH valida cada diferença', fechado ? (vl.length ? `${nv} de ${vl.length} validada(s): vale o ponto ou vale a escala` : 'nada a validar') : 'depois da importação', fechado && nv === vl.length)}
      ${p(3, 'RH valida as áreas', fechado ? (areas.length ? `${valid} de ${areas.length} área(s) validada(s)` : 'nenhuma área com diferença') : 'depois das diferenças', fechado && valid === areas.length)}
    </ol>`;
  }
  const legenda = () => recolhido('Como funciona e o que fazer em cada diferença', `<div class="stackcol small">
    <p class="m0">1) O RH importa o arquivo do Senior toda manhã e o sistema compara o ponto de cada pessoa com a Escala do dia. 2) O RH valida cada diferença: <b>vale o ponto</b> (a escala muda para o que o ponto diz) ou <b>vale a escala</b> (com o motivo). A Medição usa essa validação na conferência. 3) Com tudo validado, o RH valida a área aqui ou na Frequência. Dia validado fica travado.</p>
    ${Object.entries(TIPOS_DIF).map(([k, t]) => `<p class="m0"><b>${esc(t)}:</b> ${esc(EXPLICA[k] || '')}</p>`).join('')}</div>`);

  /* ---------- o dia ---------- */
  const tom = t => (t === 'detalhe' ? 'info' : t === 'semRegistro' || t === 'diferente' ? 'atencao' : 'critico');
  const nomeBt = x => `${x.mat ? `<button type="button" class="btn ghost link" data-act="ptPessoa" data-mat="${esc(x.mat)}" title="Ver o mês desta pessoa"><b>${esc(title(x.nome))}</b></button>` : `<b>${esc(title(x.nome))}</b>`}<br><span class="muted small">${esc(x.mat)} · ${esc(conjN(x.conj))} · ${esc(areaN(x))}</span>`;
  // Validar (abre a janela com "Vale o ponto / Vale a escala") e Corrigir (a mesma janela, sem validar)
  const dadosX = x => `data-conj="${esc(x.conj)}" data-nome="${esc(x.nome)}" data-ativ="${esc(x.ativ || '')}" data-mat="${esc(x.mat || '')}" data-tipo="${esc(x.dif.tipo)}"`;
  // Validar todas de uma vez: só as que o líder já respondeu ("a escala está certa")
  function validarTodas(l) {
    const r = l.filter(x => liderOk(resp(x)));
    if (!r.length) return '';
    const np = pontoDaPessoa ? r.filter(x => pontoDaPessoa(x, U().dia)).length : 0;
    return `<div class="ptval-todas"><span class="small"><b>${r.length}</b> diferença${r.length === 1 ? '' : 's'} já respondida${r.length === 1 ? '' : 's'} pelo líder e ainda sem validar</span>
      <div class="row-gap"><button type="button" class="btn sm pri" data-act="ptValTodas" data-v="escala">Validar todas pela escala (${r.length})</button>${np ? `<button type="button" class="btn sm" data-act="ptValTodas" data-v="ponto">Todas pelo ponto (${np})</button>` : ''}</div></div>`;
  }
  // 6. busca e filtros
  function filtrar(l) {
    const u = U(); const q = semAc(u.q).trim();
    return l.filter(x => (!q || semAc(x.nome).includes(q) || String(x.mat).includes(q)) && (!u.tipo || x.dif.tipo === u.tipo)
      && (!u.pend || aValidar(x)));
  }
  // Filtro: as diferenças com a escala ou o extrato do ponto (todas as pessoas, por situação do Senior).
  function filtros(l, cont) {
    const u = U(); const tipos = [...new Set(l.map(x => x.dif.tipo))];
    const op = (v, t) => `<option value="${esc(v)}" ${u.tipo === v ? 'selected' : ''}>${esc(t)}</option>`;
    return `<div class="row-gap ptfil">${caixaBusca('ptQ', u.q, 'Buscar nome ou matrícula')}
      <select class="in" id="ptTipo" aria-label="Filtro"><optgroup label="Diferenças com a Escala do dia">${op('', `Todas as diferenças (${l.filter(x => x.dif.nivel === 'alta').length})`)}${tipos.map(t => op(t, TIPOS_DIF[t] || t)).join('')}</optgroup>
      <optgroup label="Extrato do ponto (todos os colaboradores)">${op('x:todos', `Todos (${cont.todos || 0})`)}${Object.entries(SIT_PONTO).map(([k, t]) => op('x:' + k, `${t} (${cont[k] || 0})`)).join('')}</optgroup></select>
      ${u.tipo.startsWith('x:') ? '' : `<label class="row-gap small"><input type="checkbox" id="ptPend" ${u.pend ? 'checked' : ''}> Só as que faltam validar</label>`}</div>`;
  }
  // Dias da competência coloridos (o mesmo jeito da Medição › Conferência): amarelo = diferenças a validar (com a
  // quantidade), verde = tudo batido ou validado, traço = sem ponto do dia. Conta pelo resumo do mês (pontoMed), um
  // documento por mês; o dia aberto usa o ponto completo.
  function coresComp(dt) {
    const todos = diasDe(chaveDe(dt)); const dias = todos.filter(d => d < TODAY);
    const meds = {};
    for (const ym of new Set(dias.map(d => d.slice(0, 7)))) { if (DB.pontoMedWatch) DB.pontoMedWatch(ym); const pm = (DB.cache.pontoMed || {})[ym]; meds[ym] = (pm && pm.d) || null; }
    const { carr, pessoas } = pessoasDe(dias);
    const cores = dias.map(d => {
      const s = meds[d.slice(0, 7)] && meds[d.slice(0, 7)][d]; if (!s || carr) return { dt: d, st: 'sem', n: 0 };
      const m = medDia(s); let n = 0;
      for (const x of pessoas) { if (!x.mat || !x.ativ) continue; const p = m.get(x.mat); const dif = compararDia(p ? { cod: p.cod } : null, x.c[d]); if (dif && dif.nivel === 'alta' && !valDe(x, d)) n++; }
      return { dt: d, st: n ? 'dif' : 'ok', n };
    });
    return { todos, cores };
  }
  function tiraDias({ todos, cores }, dt) {
    const cor = new Map(cores.map(c => [c.dt, c]));
    const ws = d => `<i class="cf-ws${/^(sáb|dom)$/.test(diaSemCurto(d)) ? ' fds' : ''}">${diaSemCurto(d)}</i>`;
    const chip = d => {
      if (d === TODAY) return `<button type="button" class="cf-d hoje" data-act="ptIrDia" data-v="${d}" aria-pressed="${d === dt}" aria-label="Hoje">${ws(d)}${+d.slice(8)}<small>hoje</small></button>`;
      const c = cor.get(d); if (!c) return `<span class="cf-d fut" aria-hidden="true">${ws(d)}${+d.slice(8)}</span>`;
      return `<button type="button" class="cf-d ${c.st}" data-act="ptIrDia" data-v="${d}" aria-pressed="${d === dt}" aria-label="${diaSemCurto(d)} ${ddmm(d)}: ${c.st === 'dif' ? `${c.n} a validar` : c.st === 'sem' ? 'sem ponto' : 'bate'}">${ws(d)}${+d.slice(8)}<small>${c.st === 'dif' ? c.n : c.st === 'sem' ? '—' : 'ok'}</small></button>`;
    };
    const n = cores.filter(c => c.st === 'dif').length;
    // Pular de competência (16 a 15) ou de mês num toque; a próxima só quando já tem dia fechado
    const proxIni = add(todos[todos.length - 1], 1); const np = nomePer().toLowerCase(); const fem = !mensal();
    const navC = `<span class="row-gap pt-comp"><button type="button" class="btn sm ghost" data-act="ptComp" data-v="-1" aria-label="${fem ? 'Competência anterior' : 'Mês anterior'}">‹ Anterior</button>${proxIni < TODAY ? `<button type="button" class="btn sm ghost" data-act="ptComp" data-v="1" aria-label="${fem ? 'Próxima competência' : 'Próximo mês'}">${fem ? 'Próxima' : 'Próximo'} ›</button>` : ''}</span>`;
    // Folha da Frequência desta competência ainda não aberta: sem ela não dá para validar nem corrigir os dias
    // (conjunto sem folha nenhuma, nem a anterior, não usa a Frequência por folha: fica de fora). No mês, os dias até
    // o dia aberto podem cair em duas competências: confere a do dia aberto.
    const comp = competenciaDe(dt);
    const faltam = conjs().filter(k => estadoFolha(k, comp) === 'abrir'); const podeAbrir = faltam.length && pode();
    const avisoF = faltam.length ? `<div class="cf-rh pt-folha"><p class="small m0"><b>A folha da Frequência desta competência ainda não foi aberta</b> (${faltam.map(conjN).join(' e ')}). Sem ela, não dá para validar nem corrigir os dias dela${np === 'mês' ? ` (${ddmm(diasDaCompetencia(comp)[0])} a ${ddmm(diasDaCompetencia(comp).slice(-1)[0])})` : ''}.${podeAbrir ? '' : ' Peça ao RH Administrativo para abrir em RH › Frequência.'}</p>${podeAbrir ? `<button type="button" class="btn sm pri" data-act="ptAbrirFolha" data-v="${comp}">Abrir a folha agora</button>` : ''}</div>` : '';
    return `<div class="card cf-mes"><div class="body"><div class="row-gap cf-mes-tit"><b>${mensal() ? `Mês ${esc(textoPer(dt.slice(0, 7)))}` : `Competência ${ddmm(todos[0])} a ${ddmm(todos[todos.length - 1])}`}</b>${navC}${n ? etiqueta(`${n} ${n === 1 ? 'dia' : 'dias'} com diferença a validar`, 'atencao') : cores.length ? etiqueta('Tudo validado até ontem', 'ok') : ''}</div>
      ${avisoF}<div class="cf-dias">${todos.map(chip).join('')}</div><span class="muted small">Verde bate · amarelo tem diferença a validar · traço sem ponto</span></div></div>`;
  }
  function navDias({ cores }, dt) {
    const pend = cores.filter(c => c.st === 'dif'); const prox = pend.find(c => c.dt > dt) || pend.find(c => c.dt !== dt);
    return `<div class="row-gap cf-nav"><span class="sp"></span><button type="button" class="btn sm" data-act="ptDia" data-v="-1">‹ Dia anterior</button>${dt < TODAY ? '<button type="button" class="btn sm" data-act="ptDia" data-v="1">Próximo dia ›</button>' : ''}${prox ? `<button type="button" class="btn sm pri" data-act="ptIrDia" data-v="${prox.dt}">Próximo dia com diferença ›</button>` : ''}</div>`;
  }
  // Escala × ponto lado a lado (o mesmo desenho da Medição › Conferência): no meio, vale a escala ou vale o ponto.
  function gradePt(l, dt) {
    const cod = c => `<span class="cf-cod">${esc(c || '—')}</span>`;
    const linha = x => {
      const v = valDe(x, dt); const est = v || x.resolvida ? 'val' : 'dif'; const r = resp(x, dt);
      const sis = x.sis || {}; const lid = !x.ativ || x.dif.nivel !== 'alta' || x.dif.tipo === 'semEntrada' ? '' : liderOk(r) ? `Líder: a escala está certa · ${r.mot || ''}` : '';
      const subE = [conjN(x.conj), areaN(x), nomeSis(sis) + (sis.auto ? ' (automático)' : '')].filter(Boolean).join(' · ');
      const d = dadosX(x);
      let meio;
      if (v) meio = `${etiqueta('✓ ' + (v.lado === 'ponto' ? 'Vale o ponto' : v.lado === 'escala' ? 'Vale a escala' : 'Validado pelo RH'), 'ok')}<small class="muted">${esc(textoValidacao(v).split(' · ').slice(1).join(' · '))}</small><button type="button" class="btn ghost link small" data-act="ptDesval" data-conj="${esc(x.conj)}" data-ativ="${esc(x.ativ)}" data-nome="${esc(x.nome)}">Desfazer</button>`;
      else if (aValidar(x)) meio = `<button type="button" class="btn sm cf-ve" data-act="ptVale" data-lado="escala" ${d}>◀ Vale a escala</button><button type="button" class="btn sm cf-vp" data-act="ptVale" data-lado="ponto" ${d}>Vale o ponto ▶</button><button type="button" class="btn ghost link small" data-act="ptCorrigir" ${d}>Corrigir</button>`;
      else meio = `${x.ativ ? '' : '<small class="muted">Só na folha: corrija na Frequência</small>'}<button type="button" class="btn sm" data-act="ptCorrigir" ${d}>Corrigir</button>`;
      const pt = x.ponto; const ptTxt = pt ? (pt.sits && pt.sits.length ? pt.sits.join(', ') : nomeCod(pt.cod)) : 'sem registro no ponto';
      return `<div class="cf-lin ${est}"><div class="cf-esc"><div class="cf-l1">${x.mat ? `<button type="button" class="cf-nome" data-act="ptPessoa" data-mat="${esc(x.mat)}">${esc(title(x.nome))}</button>` : `<b class="cf-nome">${esc(title(x.nome))}</b>`}${cod(sis.v)}</div><small class="muted">${esc(subE)}</small>${lid ? `<small class="${liderOk(r) ? '' : 'muted '}cf-lid">${esc(lid)}</small>` : ''}</div>
        <div class="cf-meio">${meio}</div><div class="cf-pto"><div class="cf-l1">${cod(pt && pt.cod)}${x.batidas ? `<small class="muted">${esc(x.batidas)}</small>` : ''}</div><small class="muted">${esc(ptTxt)} · ${esc(TIPOS_DIF[x.dif.tipo] || '')}</small></div></div>`;
    };
    return `<div class="cf-grade"><div class="cf-cab"><div class="cf-esc">Escala <small>(líder → Frequência)</small></div><div class="cf-meio">O que vale?</div><div class="cf-pto">Ponto Senior</div></div>${l.map(linha).join('')}</div>`;
  }
  // Extrato do dia: cada pessoa com o ponto do dia, as situações (com as horas) e o que a escala diz.
  function extratoLista(dt, docDia, ps, difs) {
    const P = docDia.p || {}; const dif = new Map(difs.map(x => [x.mat, x.dif])); const out = []; const cont = { todos: 0 };
    for (const x of ps) {
      const pd = x.mat ? P[x.mat] : null; if (!pd) continue;
      const ex = extratoDia(pd); cont.todos++; for (const c of ex.cats) cont[c] = (cont[c] || 0) + 1;
      out.push({ ...x, pd, ex, dif: dif.get(x.mat) || null });
    }
    return { out: out.sort((a, b) => String(a.nome).localeCompare(String(b.nome))), cont };
  }
  function tabExtrato(l) {
    const sit = z => z.ex.l.map(y => `${esc(y.nome)}${y.min ? ` <span class="muted">${horasTexto(y.min)}</span>` : ''}`).join('<br>') || '<span class="muted">sem situação</span>';
    return tabela([{ t: 'Pessoa' }, { t: 'Situações do ponto' }, { t: 'Batidas' }, { t: 'Escala do dia' }],
      l.map(z => [nomeBt(z), sit(z), `<span class="mono small">${esc(z.pd.b || '—')}</span>`, esc(nomeSis(z.sis)) + (z.dif ? '<br>' + etiqueta(TIPOS_DIF[z.dif.tipo] || z.dif.tipo, tom(z.dif.tipo)) : '')]), { rotulo: 'Extrato do ponto do dia' });
  }
  // 2. quadro por área: diferenças, validação do RH e o Efetivo do dia, com Validar
  function areasDoDia(dt, ps, altas) {
    const m = new Map();
    for (const x of altas) {
      if (!x.area) continue; const k = x.conj + '|' + x.area;
      const a = m.get(k) || { conj: x.conj, area: x.area, n: 0, aval: 0 }; m.set(k, a);
      a.n++; if (aValidar(x)) a.aval++;
    }
    return [...m.values()].map(a => ({ ...a, ef: ((DB.efDocs && DB.efDocs(a.conj)) || {})[`${dt}_${a.area}`] || null }))
      .sort((a, b) => b.aval - a.aval || (AREA_S[a.area] || a.area).localeCompare(AREA_S[b.area] || b.area));
  }
  function quadroAreas(dt, areas, parcial) {
    if (!areas.length || parcial) return '';
    const q = quemEf ? quemEf() : {};
    const ls = areas.map(a => { const e = estadoEf(a.ef, dt, TODAY) || { nome: '—', tom: 'neutro' };
      return [`<b>${esc(AREA_S[a.area] || a.area)}</b><br><span class="muted small">${esc(conjN(a.conj))}</span>`, String(a.n), a.aval ? etiqueta(`${a.aval} a validar`, 'atencao') : etiqueta('todas validadas', 'ok'), etiqueta(e.nome, e.tom)]; });
    return `<div class="card"><header><h2>Por área</h2><p>Valide a área quando todas as diferenças estiverem validadas (o botão fica em destaque). É a mesma validação da Frequência e trava o dia.</p></header><div class="body">${tabela([{ t: 'Área' }, { t: 'Diferenças', n: true }, { t: 'RH' }, { t: 'Efetivo do dia' }], ls, {
      rotulo: 'Diferenças por área', acoes: (r, i) => { const a = areas[i]; return podeEf('validado', a.ef, q) ? `<button type="button" class="btn sm${a.aval ? '' : ' pri'}" data-act="ptValidar" data-conj="${esc(a.conj)}" data-area="${esc(a.area)}">Validar</button>` : ''; } })}</div></div>`;
  }
  // 5. quem está na escala e não aparece no arquivo do ponto (matrícula errada ou faltando na ficha)
  function naoBatem(docDia, pessoas) {
    if (!docDia || !docDia.todos) return '';
    const noArq = new Set(String(docDia.todos).split(',').filter(Boolean));
    const sem = pessoas.filter(x => !x.mat), fora = pessoas.filter(x => x.mat && !noArq.has(x.mat));
    if (!sem.length && !fora.length) return '';
    const li = x => `<li>${esc(title(x.nome))} <span class="muted small">${x.mat ? esc(x.mat) + ' · ' : ''}${esc(conjN(x.conj))} · ${esc(areaN(x))}</span></li>`;
    return recolhido(`Matrículas que não batem com o ponto (${sem.length + fora.length})`, `<div class="stackcol small">
      ${fora.length ? `<p class="m0"><b>${fora.length} com matrícula que não aparece no arquivo do Senior.</b> Confira a matrícula na ficha (RH › Colaboradores) ou se a pessoa saiu.</p><ul class="m0">${fora.map(li).join('')}</ul>` : ''}
      ${sem.length ? `<p class="m0"><b>${sem.length} sem matrícula na ficha.</b> Sem a matrícula o ponto não chega a elas.</p><ul class="m0">${sem.map(li).join('')}</ul>` : ''}</div>`);
  }
  // Faltas do dia: todas as faltas, atestados e afastamentos do ponto e da Escala do dia (as que batem também).
  const FALTA = ['FT', 'ASO', 'AT', 'AF', 'AB'];
  function quadroFaltas(dt, docDia, ps) {
    if (!docDia || docDia.parcial) return '';
    const P = docDia.p || {}; const l = [];
    for (const x of ps) {
      if (!x.mat) continue; const pd = P[x.mat]; const r = pd ? resumoDia(pd) : null; const sis = x.c[dt];
      const fp = !!r && FALTA.includes(r.cod), fe = !!sis && FALTA.includes(sis.v);
      if (fp || fe) l.push({ x, r, sis, bate: fp && fe });
    }
    if (!l.length) return '';
    l.sort((a, b) => (+a.bate - +b.bate) || String(a.x.nome).localeCompare(String(b.x.nome)));
    const nb = l.filter(z => z.bate).length;
    return `<div class="card"><header><h2>Faltas do dia · ${l.length}</h2><p>${nb} bate${nb === 1 ? '' : 'm'} com a Escala do dia${l.length - nb ? `, ${l.length - nb} diferente${l.length - nb === 1 ? '' : 's'}` : ''}. Elas também vão para a Gestão › Medição.</p></header><div class="body">
      ${tabela([{ t: 'Pessoa' }, { t: 'Ponto' }, { t: 'Escala do dia' }, { t: '' }], l.map(z => [nomeBt(z.x), z.r ? esc(z.r.sits.join(', ') || nomeCod(z.r.cod)) : '<span class="muted">sem registro</span>', esc(nomeSis(z.sis)), z.bate ? etiqueta('bate', 'ok') : etiqueta('diferente', 'atencao')]), { rotulo: 'Faltas do dia' })}</div></div>`;
  }
  // 8. horas extras do dia: ponto × escala
  const heSis = sis => !!sis && (sis.v === 'HE' || sis.por === 'operacao');
  function quadroHE(dt, docDia, ps) {
    if (!docDia || docDia.parcial) return '';
    const P = docDia.p || {}; const l = [];
    for (const x of ps) {
      if (!x.mat) continue; const pd = P[x.mat]; const min = pd ? resumoDia(pd).he : 0; const sis = x.c[dt];
      if (!min && !heSis(sis)) continue;
      l.push({ x, min, sis, dif: difHE(min, heSis(sis)) });
    }
    if (!l.length) return '';
    l.sort((a, b) => (+!!b.dif - +!!a.dif) || b.min - a.min);
    const nd = l.filter(z => z.dif).length;
    return recolhido(`Horas extras do dia: ponto × escala (${l.length} pessoa${l.length === 1 ? '' : 's'}${nd ? `, ${nd} diferente${nd === 1 ? '' : 's'}` : ''})`,
      tabela([{ t: 'Pessoa' }, { t: 'Ponto', n: true }, { t: 'Escala' }, { t: '' }], l.map(z => [nomeBt(z.x), z.min ? horasTexto(z.min) : '—',
        heSis(z.sis) ? (z.sis.por === 'operacao' ? 'hora extra (Operação)' : 'hora extra') : esc(nomeSis(z.sis)), z.dif ? etiqueta(z.dif, 'atencao') : etiqueta('bate', 'ok')]), { rotulo: 'Horas extras do dia' }));
  }

  function vDia() {
    const u = U(); const dt = u.dia; DB.pontoWatch(dt);
    const docDia = DB.cache.ponto[dt];
    const cc = coresComp(dt);
    const nav = `<div class="row-gap"><b>${esc(semana(dt).replace(/^./, c => c.toUpperCase()))}, ${dBR(dt)}</b>
      <div class="seg setsw" role="tablist" aria-label="Conjunto"><button type="button" role="tab" data-act="ptConj" data-v="" aria-selected="${!u.conj}">Todos</button>${SET_KEYS.map(k => `<button type="button" role="tab" data-act="ptConj" data-v="${k}" aria-selected="${u.conj === k}">${SETS[k].curto}</button>`).join('')}</div>
      ${chaveVis()}${botaoAcao(mensal() ? 'Excel do mês' : 'Excel da competência', 'data-act="expPonto"')}</div>${tiraDias(cc, dt)}`;
    const nada = { docDia: null, altas: [], areas: [] };
    if (docDia === undefined) return { ...nada, h: nav + carregando() };
    if (docDia && docDia.erro) return { ...nada, h: nav + vazio('Não foi possível ler o ponto', `O servidor recusou a leitura (${docDia.erro}).`) };
    if (!docDia) return { ...nada, h: nav + vazio('Ponto deste dia ainda não importado', dt >= TODAY ? 'O ponto de hoje entra com o arquivo da manhã.' : 'Importe o arquivo do Senior que cobre este dia (acima).') };
    const { carr, pessoas } = pessoasDe([dt]);
    if (carr && !pessoas.length) return { ...nada, docDia, h: nav + carregando() };
    const ps = pessoas.map(x => ({ ...x, sis: x.c[dt] }));
    const difs = diferencasDoDia(ps, docDia, { parcial: !!docDia.parcial });
    const altas = difs.filter(x => x.dif.nivel === 'alta'), det = difs.filter(x => x.dif.nivel === 'detalhe');
    // Validadas "vale o ponto": a escala mudou e a diferença sumiu, mas a linha continua (com o tipo guardado na validação)
    if (!docDia.parcial) { const tem = new Set(difs.map(x => x.ativ).filter(Boolean));
      for (const x of ps) { if (!x.ativ || tem.has(x.ativ)) continue; const v = valDe(x, dt); if (!v) continue;
        const pd = (docDia.p || {})[x.mat]; altas.push({ ...x, ponto: pd ? { ...resumoDia(pd), b: pd.b } : null, batidas: pd ? pd.b : '', dif: { nivel: 'alta', tipo: v.tipo && TIPOS_DIF[v.tipo] ? v.tipo : 'diferente' }, resolvida: true }); } }
    const areas = areasDoDia(dt, ps, altas);
    const mats = new Set(ps.map(x => x.mat).filter(Boolean));
    const n = numerosDoDia({ p: Object.fromEntries(Object.entries(docDia.p || {}).filter(([m]) => mats.has(m))) });
    const aval = altas.filter(aValidar);
    const quem = `<p class="muted small m0">Importado por ${esc(docDia.porNome || '—')}${docDia.gerado ? ` · arquivo gerado em ${dBR(docDia.gerado)}${docDia.hora ? ' às ' + esc(docDia.hora) : ''}` : ''}${docDia.parcial ? ' · <b>dia parcial</b>: só quem ainda não bateu a entrada' : ''}</p>`;
    const inds = indicadores([
      { rotulo: docDia.parcial ? 'Sem entrada até agora' : 'Diferenças', valor: String(altas.length), situacao: altas.length ? 'critico' : 'ok' },
      { rotulo: 'A validar pelo RH', valor: String(aval.length), situacao: aval.length ? 'atencao' : 'ok' },
      { rotulo: 'Faltas no ponto', valor: String(n.FT), situacao: n.FT ? 'atencao' : 'ok' }
    ]);
    const ext = extratoLista(dt, docDia, ps, difs);
    const modoX = U().tipo.startsWith('x:');
    const fa = modoX ? [] : filtrar(altas), fd = modoX ? [] : filtrar(det);
    const qx = semAc(U().q).trim(); const cx = U().tipo.slice(2);
    const fx = modoX ? ext.out.filter(z => (cx === 'todos' || z.ex.cats.has(cx)) && (!qx || semAc(z.nome).includes(qx) || String(z.mat).includes(qx))) : [];
    const tab = l => gradePt(l, dt);
    const h = `${nav}${quem}${inds}${quadroAreas(dt, areas, docDia.parcial)}
      <div class="card"><header><h2>${modoX ? `Extrato do ponto · ${esc(cx === 'todos' ? 'todos' : SIT_PONTO[cx] || '')} (${fx.length})` : docDia.parcial ? 'Ainda sem entrada no ponto' : 'Ponto × Escala do dia'}</h2><p>${modoX ? 'Todos os colaboradores com ponto no dia, com as situações do Senior e as horas. Toque no nome para ver o mês.' : altas.length ? 'Escala de um lado, ponto do outro: no meio, escolha o que vale. Corrigir muda a situação sem validar. Toque no nome para ver o mês.' : 'Tudo bate neste dia. Use o filtro para ver o extrato do ponto.'}</p></header>
      <div class="body stackcol">${ext.cont.todos || altas.length || det.length ? filtros(altas.concat(det), ext.cont) : ''}${modoX || docDia.parcial ? '' : validarTodas(aval)}${modoX ? (fx.length ? tabExtrato(fx) : vazio('Ninguém com essa situação no dia')) : fa.length ? tab(fa) : altas.length ? vazio('Nenhuma diferença com esse filtro') : vazio('Nenhuma diferença', 'O ponto e a Escala do dia dizem a mesma coisa para todos.')}</div></div>
      ${fd.length ? recolhido(`Detalhes: atraso, saída antecipada ou hora extra diferentes (${fd.length})`, tab(fd)) : ''}
      ${quadroFaltas(dt, docDia, ps)}${quadroHE(dt, docDia, ps)}${naoBatem(docDia, pessoas)}${navDias(cc, dt)}`;
    return { h, docDia, altas, areas };
  }

  /* ---------- busca do colaborador: o ponto dele em qualquer competência, sem depender do dia aberto ---------- */
  // Todas as pessoas com matrícula na Frequência (os três conjuntos), para a busca pelo nome ou matrícula.
  function opcoesPessoas() {
    const { pessoas } = pessoasDe([U().dia], true);
    return pessoas.filter(p => p.mat).sort((a, b) => String(a.nome).localeCompare(String(b.nome)))
      .map(p => ({ v: p.mat, t: title(p.nome), d: `${p.mat} · ${conjN(p.conj)} · ${areaN(p)}` }));
  }
  const abrirPessoa = mat => { const u = U(); if (!mat) return; const ae = /** @type {HTMLElement} */ (document.activeElement); if (ae && ae.blur) ae.blur(); u.pessoa = mat; u.pcomp ||= chaveDe(u.dia); render(); scrollTo(0, 0); };
  const buscaPessoa = (valor = '') => campoBusca('ptPessoaQ', valor, opcoesPessoas, { placeholder: 'Digite o nome ou a matrícula', aoEscolher: v => { if (v && v !== U().pessoa) abrirPessoa(v); } });
  const cardBuscaPessoa = () => `<div class="card"><header><h2>Ponto de um colaborador</h2><p>Busque pelo nome ou pela matrícula para ver todos os registros de ponto da pessoa na competência (16 a 15) ou no mês, dia a dia, sem depender do dia aberto.</p></header>
    <div class="body">${buscaPessoa()}<div class="row-gap">${botaoAcao('Ver por período (todas as pessoas)', 'data-act="ptPer"')}</div></div></div>`;

  /* ---------- Por período: uma linha por pessoa e dia, com filtros de área, pessoa e datas (17/12/2026) ---------- */
  let PER = null; // { ch, docs, erro }
  function vPeriodo() {
    const u = U(); const f = u.per; const ate = f.ate > add(TODAY, -1) ? add(TODAY, -1) : f.ate;
    const dias = []; for (let d = f.de; d <= ate && dias.length < 62; d = add(d, 1)) dias.push(d);
    const ch = f.de + '|' + ate;
    if (!PER || PER.ch !== ch) { PER = { ch, docs: null }; DB.pontoPeriodo(f.de, ate).then(x => { if (PER.ch === ch) PER.docs = x || {}; }, e => { if (PER.ch === ch) { PER.docs = {}; PER.erro = (e && e.code) || 'erro'; } }).finally(render); }
    const { carr, pessoas } = pessoasDe(dias, true);
    const areas = [...new Set(pessoas.map(p => p.area).filter(Boolean))].sort();
    const topo = `<div class="card"><header class="row-gap"><h2>Ponto por período</h2>${botaoAcao('Voltar ao dia', 'data-act="ptPerSair"')}</header><div class="body lbar">
      <label class="sel"><span>De</span><input class="in" type="date" id="ptPerDe" value="${esc(f.de)}" max="${add(TODAY, -1)}"></label>
      <label class="sel"><span>Até</span><input class="in" type="date" id="ptPerAte" value="${esc(ate)}" max="${add(TODAY, -1)}"></label>
      <label class="sel"><span>Área</span><select class="in" id="ptPerArea"><option value="">Todas</option>${areas.map(a => `<option value="${esc(a)}" ${a === f.area ? 'selected' : ''}>${esc(AREA_S[a] || title(a))}</option>`).join('')}</select></label>
      <label class="sel"><span>Pessoa</span><input class="in" id="ptPerQ" value="${esc(f.q || '')}" placeholder="Nome ou matrícula"></label>
      <label class="sel"><span>Mostrar</span><select class="in" id="ptPerSo"><option value="">Todos os dias</option><option value="he" ${f.so === 'he' ? 'selected' : ''}>Só com hora extra</option><option value="ft" ${f.so === 'ft' ? 'selected' : ''}>Só faltas</option><option value="dif" ${f.so === 'dif' ? 'selected' : ''}>Ponto diferente da escala</option></select></label>
      ${botaoAcao('Excel do período', 'data-act="ptPerExcel"')}</div><p class="muted small" style="padding:0 16px 12px">Até 62 dias. Dados do ponto do Senior importado; a escala é a do dia no sistema. Quem mudou e quando: veja a validação na coluna Validação e o histórico da ficha.</p></div>`;
    if (!PER.docs || carr) return topo + carregando();
    if (PER.erro) return topo + vazio('Não foi possível ler o ponto', `O servidor recusou a leitura (${PER.erro}).`);
    const l = filtrarPer(linhasPeriodo({ dias, pessoas, docs: PER.docs }), f);
    const nHE = l.reduce((t, x) => t + x.he, 0), nFT = l.filter(x => x.falta).length;
    const inds = indicadores([{ rotulo: 'Linhas (pessoa-dia)', valor: String(l.length) }, { rotulo: 'Pessoas', valor: String(new Set(l.map(x => x.mat)).size) }, { rotulo: 'Faltas no ponto', valor: String(nFT), situacao: nFT ? 'atencao' : 'ok' }, { rotulo: 'Horas extras (ponto)', valor: horasTexto(nHE) }]);
    const LIM = 400;
    const tab = l.length ? tabela([{ t: 'Data' }, { t: 'Pessoa' }, { t: 'Batidas' }, { t: 'Situação do ponto' }, { t: 'HE', n: true }, { t: 'Escala do dia' }, { t: 'Validação' }], l.slice(0, LIM).map(x => {
      const v = valDe(x.p, x.d);
      return [`${diaSemCurto(x.d)} ${ddmm(x.d)}`, nomeBt(x.p), `<span class="mono small">${esc(x.b)}</span>`, esc(x.sits || nomeCod(x.cod)) + (x.falta ? ' ' + etiqueta('falta', 'atencao') : ''), x.he ? horasTexto(x.he) : '', esc(x.esc), v ? `<span class="small">${esc(textoValidacao(v))}</span>` : '<span class="muted">—</span>'];
    }), { rotulo: 'Ponto por período' }) + (l.length > LIM ? `<p class="muted small">Mostrando ${LIM} de ${l.length}. Use os filtros ou o Excel para ver tudo.</p>` : '') : vazio('Nada neste período com esses filtros');
    return topo + inds + `<div class="card"><div class="tw">${tab}</div></div>`;
  }
  function filtrarPer(l, f) {
    const q = semAc(f.q || '').trim();
    return l.filter(x => (!f.area || x.area === f.area) && (!q || semAc(x.nome).includes(q) || String(x.mat).includes(q))
      && (!f.so || (f.so === 'he' ? x.he > 0 : f.so === 'ft' ? x.falta : f.so === 'dif' ? !!x.esc && !!x.cod && x.esc !== nomeCod(x.cod) : true)));
  }
  acoes.ptPer = () => { const u = U(); const ds = diasDe(chaveDe(u.dia)); u.per = { de: ds[0], ate: add(TODAY, -1) < ds[ds.length - 1] ? add(TODAY, -1) : ds[ds.length - 1], area: '', q: '', so: '' }; render(); scrollTo(0, 0); };
  acoes.ptPerSair = () => { U().per = null; render(); };
  acoes.ptPerExcel = async () => {
    const f = U().per; if (!f || !PER || !PER.docs) return;
    const ate = f.ate > add(TODAY, -1) ? add(TODAY, -1) : f.ate; const dias = []; for (let d = f.de; d <= ate && dias.length < 62; d = add(d, 1)) dias.push(d);
    const l = filtrarPer(linhasPeriodo({ dias, pessoas: pessoasDe(dias, true).pessoas, docs: PER.docs }), f);
    await baixarExcel(`ponto-${f.de}-a-${ate}`, [{ nome: 'Ponto por período', linhas: [['Data', 'Matrícula', 'Nome', 'Conjunto', 'Área', 'Batidas', 'Situação do ponto', 'Falta', 'Horas extras (h)', 'Escala do dia', 'Validação'],
      ...l.map(x => { const v = valDe(x.p, x.d); return [dataBR(x.d), x.mat, title(x.nome), conjN(x.conj), AREA_S[x.area] || x.area, x.b, x.sits || nomeCod(x.cod), x.falta ? 'sim' : '', Math.round(x.he / 6) / 10, x.esc, v ? textoValidacao(v) : '']; })] }]);
  };

  /* ---------- 7. o mês da pessoa (competência 16 a 15) ---------- */
  // Dias da competência escolhida na tela da pessoa (anda sozinha, ‹ ›), até ontem.
  const diasPessoa = comp => diasDe(comp).filter(d => d < TODAY);
  const compTexto = textoPer;
  const sitHoras = pd => { const e = extratoDia(pd); return e.l.map(y => `${esc(y.nome)}${y.min ? ` <span class="muted">${horasTexto(y.min)}</span>` : ''}`).join('<br>'); };
  function vPessoa(mat) {
    const u = U(); const comp = u.pcomp ||= chaveDe(u.dia); const ds = diasPessoa(comp);
    const compSeg = chaveDe(add(diasDe(comp).slice(-1)[0], 1)), compAnt = chaveDe(add(diasDe(comp)[0], -1));
    const navC = passo({ texto: `${nomePer()} ${compTexto(comp)}`, ant: `data-act="ptPComp" data-v="${compAnt}"`, prox: `data-act="ptPComp" data-v="${compSeg}"`, proxOff: diasDe(compSeg)[0] >= TODAY, rotAnt: mensal() ? 'Mês anterior' : 'Competência anterior', rotProx: mensal() ? 'Próximo mês' : 'Próxima competência' });
    const volta = `<div class="row-gap"><button type="button" class="btn" data-act="ptVoltar">‹ Voltar ao dia</button>${navC}${chaveVis()}${botaoAcao('Excel do colaborador', `data-act="expPessoa" data-mat="${esc(mat)}"`)}</div>
      <div class="ptbusca-p">${buscaPessoa(mat)}</div>`;
    if (!ds.length) return volta + vazio(mensal() ? 'O mês ainda não tem dias fechados' : 'A competência ainda não tem dias fechados');
    u.lidas ||= {}; const lk = (mensal() ? 'm' : 'c') + comp;
    if (!u.lidas[lk]) { u.lidas[lk] = 'lendo'; DB.pontoPeriodo(ds[0], ds[ds.length - 1]).then(() => { u.lidas[lk] = 'ok'; render(); }, () => { u.lidas[lk] = 'erro'; render(); }); }
    if (u.lidas[lk] === 'lendo') return volta + carregando();
    const { carr, pessoas } = pessoasDe(ds, true);
    const x = pessoas.find(p => p.mat === mat);
    if (!x) return volta + (carr ? carregando() : vazio('Pessoa não encontrada na Frequência'));
    const docs = Object.fromEntries(ds.map(d => [d, DB.cache.ponto[d]]).filter(([, v]) => v && !v.erro));
    const t = resumoPessoaPonto(docs, mat); let nd = 0;
    const ls = ds.map(d => {
      const doc = docs[d]; const pd = doc && doc.p ? doc.p[mat] : null; const r = pd ? resumoDia(pd) : null; const sis = x.c[d];
      const df = doc && !doc.parcial ? compararDia(r, sis) : null; if (df && df.nivel === 'alta') nd++;
      const rl0 = resp(x, d); const rl = df && df.nivel === 'alta' && liderOk(rl0) ? rl0 : null; const vd = validacaoDe(rl0);
      return [`<b>${ddmm(d)}</b> <span class="muted small">${DIA_C[new Date(d + 'T12:00:00').getDay()]}</span>`,
        !doc ? '<span class="muted">não importado</span>' : r ? (sitHoras(pd) || esc(r.sits.join(', ') || nomeCod(r.cod))) : '<span class="muted">sem registro</span>',
        pd && pd.b ? `<span class="mono small">${esc(pd.b)}</span>` : '<span class="muted">—</span>',
        esc(nomeSis(sis)),
        df ? etiqueta(TIPOS_DIF[df.tipo] || df.tipo, tom(df.tipo)) + (rl ? `<br><span class="small">Líder: escala certa · ${esc(rl.mot || '')}</span>` : '') + (vd ? `<br>${etiqueta(LADO_VAL[vd.lado], 'ok')}` : df && df.nivel === 'alta' && x.ativ ? `<br>${etiqueta('A validar', 'atencao')}` : '') : vd ? etiqueta(LADO_VAL[vd.lado], 'ok') : doc ? etiqueta('bate', 'ok') : ''];
    });
    return `${volta}<div class="card"><header><h2>${esc(title(x.nome))}</h2><p>${esc(x.mat)} · ${esc(conjN(x.conj))} · ${esc(areaN(x))} · ${mensal() ? 'mês' : 'competência'} de ${ddmm(ds[0])} a ${ddmm(ds[ds.length - 1])}${ds.length < diasDe(comp).length ? ' (até ontem)' : ''}</p></header><div class="body stackcol">
      ${indicadores([{ rotulo: 'Dias trabalhados (ponto)', valor: String(t.trab), situacao: 'neutro' }, { rotulo: 'Faltas (ponto)', valor: String(t.FT), situacao: t.FT ? 'atencao' : 'ok' }, { rotulo: 'Horas extras (ponto)', valor: horasTexto(t.he), situacao: 'neutro' }, { rotulo: 'Dias com diferença', valor: String(nd), situacao: nd ? 'critico' : 'ok' }])}
      ${tabela([{ t: 'Dia' }, { t: 'Situações do ponto' }, { t: 'Batidas' }, { t: 'Escala do dia' }, { t: 'Diferença' }], ls, { rotulo: 'Mês da pessoa: ponto e Escala do dia' })}</div></div>`;
  }

  /* ---------- Excel do fechamento (competência 16 a 15) ---------- */
  async function exportar() {
    const comp = chaveDe(U().dia); const ds = diasDe(comp).filter(d => d < TODAY);
    if (!ds.length) { toast(mensal() ? 'O mês ainda não tem dias fechados.' : 'A competência ainda não tem dias fechados.'); return; }
    toast(mensal() ? 'Lendo o ponto do mês…' : 'Lendo o ponto da competência…');
    const docs = await DB.pontoPeriodo(ds[0], ds[ds.length - 1]);
    const { carr, pessoas } = pessoasDe(ds);
    if (carr) { toast('A Frequência ainda está carregando. Tente de novo em alguns segundos.'); return; }
    const dif = [['Data', 'Matrícula', 'Nome', 'Conjunto', 'Grupo', 'Ponto', 'Batidas', 'Escala do dia', 'Diferença', 'Resposta do líder', 'Validação do RH']];
    const por = [['Matrícula', 'Nome', 'Conjunto', 'Grupo', 'Dias trabalhados (ponto)', 'Faltas (ponto)', 'Faltas (escala)', 'Atestados (ponto)', 'Atestados (escala)', 'Afastado (ponto)', 'Férias (ponto)', 'Abonos (ponto)', 'Atrasos (ponto)', 'Saídas antecipadas (ponto)', 'Horas extras (ponto, h)', 'Dias com hora extra (escala)', 'Diferenças']];
    for (const x of pessoas.filter(p => p.mat).sort((a, b) => String(a.nome).localeCompare(String(b.nome)))) {
      let nd = 0, ftE = 0, atE = 0, heE = 0;
      for (const d of ds) {
        const sis = x.c[d]; if (sis && sis.v === 'FT') ftE++; if (sis && sis.v === 'AT') atE++; if (heSis(sis)) heE++;
        const doc = docs[d]; if (!doc || doc.parcial) continue;
        const pd = (doc.p || {})[x.mat]; const r = pd ? resumoDia(pd) : null;
        const df = compararDia(r, sis);
        const r0 = resp(x, d); const vd = validacaoDe(r0);
        if ((df && df.nivel === 'alta') || vd) {
          nd++; const rl = liderOk(r0) ? r0 : null;
          dif.push([dataBR(d), x.mat, title(x.nome), conjN(x.conj), title(x.grupo || ''), r ? (r.sits.join(', ') || nomeCod(r.cod)) : 'sem registro', pd ? pd.b : '', nomeSis(sis), df ? TIPOS_DIF[df.tipo] || df.tipo : (TIPOS_DIF[vd.tipo] || 'diferença') + ' (escala ajustada)', rl ? `Escala certa: ${rl.mot}${rl.obs ? ' · ' + rl.obs : ''}` : '', vd ? textoValidacao(vd) : x.ativ ? 'A validar' : '']);
        }
      }
      const t = resumoPessoaPonto(docs, x.mat);
      por.push([x.mat, title(x.nome), conjN(x.conj), title(x.grupo || ''), t.trab, t.FT, ftE, t.AT, atE, t.AF, t.FE, t.AB, t.ATR, t.SA, Math.round(t.he / 6) / 10, heE, nd]);
    }
    // Extrato: cada pessoa e dia com ponto, situação por situação, com as horas.
    const ext = [['Data', 'Matrícula', 'Nome', 'Conjunto', 'Grupo', 'Batidas', 'Situação do ponto', 'Categoria', 'Horas', 'Escala do dia']];
    for (const d of ds) { const doc = docs[d]; if (!doc || doc.parcial) continue;
      for (const x of pessoas.filter(p => p.mat).sort((a, b) => String(a.nome).localeCompare(String(b.nome)))) {
        const pd = (doc.p || {})[x.mat]; if (!pd) continue; const e = extratoDia(pd);
        for (const y of e.l.length ? e.l : [{ nome: 'sem situação', cat: '', min: 0 }]) ext.push([dataBR(d), x.mat, title(x.nome), conjN(x.conj), title(x.grupo || ''), pd.b || '', y.nome, SIT_PONTO[y.cat] || '', Math.round(y.min / 6) / 10, nomeCod(x.c[d] && x.c[d].v)]);
      } }
    const semDia = ds.filter(d => !docs[d]).map(ddmm);
    await baixarExcel(`folha-de-ponto-${mensal() ? 'mes-' : ''}${comp}`, [{ nome: 'Por pessoa', linhas: por }, { nome: 'Diferenças', linhas: dif }, { nome: 'Extrato', linhas: ext }]);
    if (semDia.length) toast(`Dias sem ponto importado: ${semDia.join(', ')}`);
  }

  // Excel só do colaborador na competência aberta na tela dele: um dia por linha, com situações, horas e a escala.
  async function exportarPessoa(mat) {
    const comp = U().pcomp || chaveDe(U().dia); const ds = diasPessoa(comp); if (!ds.length) return;
    const docs = await DB.pontoPeriodo(ds[0], ds[ds.length - 1]);
    const x = pessoasDe(ds, true).pessoas.find(p => p.mat === mat); if (!x) { toast('Pessoa não encontrada na Frequência.'); return; }
    const l = [['Data', 'Dia', 'Batidas', 'Situações do ponto (horas)', 'Horas extras (h)', 'Escala do dia', 'Diferença', 'Validação do RH']];
    for (const d of ds) {
      const doc = docs[d]; const pd = doc && doc.p ? doc.p[mat] : null; const r = pd ? resumoDia(pd) : null; const sis = x.c[d];
      const df = doc && !doc.parcial ? compararDia(r, sis) : null; const vd = validacaoDe(resp(x, d));
      l.push([dataBR(d), DIA_C[new Date(d + 'T12:00:00').getDay()], pd ? pd.b || '' : '', !doc ? 'não importado' : pd ? extratoDia(pd).l.map(y => y.nome + (y.min ? ' ' + horasTexto(y.min) : '')).join('; ') || 'sem situação' : 'sem registro',
        r && r.he ? Math.round(r.he / 6) / 10 : '', nomeSis(sis), df ? TIPOS_DIF[df.tipo] || df.tipo : doc ? 'bate' : '', vd ? textoValidacao(vd) : '']);
    }
    await baixarExcel(`ponto-${mat}-${mensal() ? 'mes-' : ''}${comp}`, [{ nome: 'Ponto do colaborador', linhas: [[`${title(x.nome)} · matrícula ${mat} · ${conjN(x.conj)} · ${mensal() ? 'mês' : 'competência'} ${compTexto(comp)}`], [], ...l] }]);
  }

  acoes.ptDia = (t, d) => { const u = U(); const n = add(u.dia, +d.v); if (n > TODAY) return; u.dia = n; render(); };
  acoes.ptConj = (t, d) => { U().conj = d.v || ''; render(); };
  acoes.ptGravar = () => gravar();
  acoes.ptCancelar = () => { U().imp = null; render(); };
  acoes.ptLigar = (t, d) => ligarPonto(d.mat, d.mp, true);
  acoes.ptDesligar = (t, d) => ligarPonto(d.mat, d.mp, false);
  acoes.expPonto = () => exportar().catch(e => toast('Não foi possível gerar o Excel: ' + ((e && e.message) || e)));
  acoes.ptPessoa = (t, d) => { U().pcomp = chaveDe(U().dia); abrirPessoa(d.mat); };
  // Trocar entre competência (16 a 15) e mês (1 a 31): a tela da pessoa vai para o período do dia aberto.
  acoes.ptVis = (t, d) => { const u = U(); const v = d.v === 'mes' ? 'mes' : ''; if ((u.vis || '') === v) return; u.vis = v; if (u.pessoa) u.pcomp = chaveDe(u.dia); render(); };
  acoes.ptVoltar = () => { U().pessoa = null; U().pcomp = ''; render(); };
  acoes.ptPComp = (t, d) => { if (d.v && diasDe(d.v)[0] < TODAY) { U().pcomp = d.v; render(); } };
  acoes.expPessoa = (t, d) => exportarPessoa(d.mat).catch(e => toast('Não foi possível gerar o Excel: ' + ((e && e.message) || e)));
  acoes.ptValidar = (t, d) => { if (efAcao) efAcao(d.conj, U().dia, d.area, 'validado', '', 'Área validada'); };
  // Validar / Corrigir: a janela da situação (a mesma da Escala do dia). Sem a pessoa na Frequência, vai para a Frequência.
  const pessoaD = d => ({ ativ: d.ativ || '', mat: d.mat || '', nome: d.nome || '' });
  // Competência (ou mês) anterior: o último dia dela · próxima: o último dia já fechado dela (até ontem)
  acoes.ptComp = (t, d) => {
    const u = U(); const ds = diasDe(chaveDe(u.dia));
    if (+d.v < 0) { u.dia = add(ds[0], -1); render(); return; }
    const prox = diasDe(chaveDe(add(ds[ds.length - 1], 1))).filter(x => x < TODAY); if (!prox.length) return;
    u.dia = prox[prox.length - 1]; render();
  };
  acoes.ptAbrirFolha = async (t, d) => {
    const ks = conjs().filter(k => estadoFolha(k, d.v) === 'abrir'); if (!ks.length) return;
    try { let n = 0; for (const k of ks) if (await abrirFolha(k, d.v)) n++; toast(n ? `Folha aberta (${ks.map(conjN).join(' e ')}), com os grupos da competência anterior` : 'Não foi possível abrir a folha'); }
    catch (e) { toast('Não foi possível abrir a folha: ' + ((e && e.message) || e)); }
    render();
  };
  acoes.ptIrDia = (t, d) => { if (!d.v || d.v > TODAY) return; U().dia = d.v; render(); };
  // Vale a escala / vale o ponto direto na linha. A escala usa o motivo do líder (se ele respondeu) ou pede um.
  // Sem dar direto (atestado no ponto, batida com problema), abre a janela da situação.
  acoes.ptVale = (t, d) => {
    const dt = U().dia; const x = pessoaD(d); const r = resp({ ...x, conj: d.conj }, dt);
    const fazer = async (mot = '', obs = '') => {
      const ok = validarDireto ? await validarDireto(d.conj, dt, x, d.lado, { tipo: d.tipo, mot, obs }) : false;
      if (!ok) { if (lancarPessoa) lancarPessoa(d.conj, dt, x, { tipo: d.tipo }); return; }
      DB.log(`Folha de ponto: ${title(d.nome)} ${ddmm(dt)} · ${LADO_VAL[d.lado].toLowerCase()}${mot ? ' · ' + mot : ''}`, 'rh');
      toast(`${title(d.nome).split(' ')[0]}: ${d.lado === 'ponto' ? 'vale o ponto' : 'vale a escala'}`); render();
    };
    if (d.lado !== 'escala') return void fazer();
    if (liderOk(r)) return void fazer(r.mot, r.obs);
    X.sheet('Vale a escala', `${esc(title(d.nome))} · ${ddmm(dt)}<br>Por que o ponto está diferente?`, MOTIVOS_PONTO.map(t0 => ({ t: t0 })), o => fazer(o.t));
  };
  acoes.ptVal = (t, d) => { if (lancarPessoa) lancarPessoa(d.conj, U().dia, pessoaD(d), { tipo: d.tipo }); };
  acoes.ptDesval = (t, d) => {
    const ch = d.ativ + '|' + U().dia; const r = DB.ptResposta(d.conj, ch); if (!r || !r.rh) return;
    DB.setSitExtra('pt', ch, semValidacao(r), d.conj).then(() => { DB.log(`Folha de ponto: ${title(d.nome)} ${ddmm(U().dia)} · validação desfeita`, 'rh'); toast('Validação desfeita', { desfazer: () => { DB.setSitExtra('pt', ch, { ...(DB.ptResposta(d.conj, ch) || {}), rh: r.rh }, d.conj).then(render); } }); render(); });
  };
  acoes.ptValTodas = (t, d) => {
    const lado = d.v === 'ponto' ? 'ponto' : 'escala'; const dt = U().dia;
    const { pessoas } = pessoasDe([dt]); const docDia = DB.cache.ponto[dt]; if (!docDia || docDia.parcial || !validarDireto) return;
    const l = diferencasDoDia(pessoas.map(x => ({ ...x, sis: x.c[dt] })), docDia).filter(x => aValidar(x) && liderOk(resp(x)) && (lado === 'escala' || (pontoDaPessoa && pontoDaPessoa(x, dt))));
    if (!l.length) return;
    X.sheet(lado === 'escala' ? `Validar ${l.length} pela escala?` : `Validar ${l.length} pelo ponto?`, lado === 'escala' ? 'Vale a escala, com o motivo que o líder deu. Dá para desfazer uma a uma.' : 'A escala de cada uma muda para o que o ponto diz. Dá para desfazer uma a uma.', [
      { t: 'Sim, validar todas', d: `${l.length} pessoa${l.length === 1 ? '' : 's'} em ${dBR(dt)}`, v: 1, ic: `<span class="opt-ic">${I.ok || '✓'}</span>` }
    ], async () => {
      let n = 0; for (const x of l) { const r = resp(x); if (await validarDireto(x.conj, dt, x, lado, { tipo: x.dif.tipo, mot: lado === 'escala' ? r.mot : '', obs: lado === 'escala' ? r.obs : '' })) n++; }
      DB.log(`Folha de ponto: ${n} diferença(s) de ${ddmm(dt)} validadas ${lado === 'escala' ? 'pela escala' : 'pelo ponto'}`, 'rh');
      toast(`${n} validada${n === 1 ? '' : 's'} ${lado === 'escala' ? 'pela escala' : 'pelo ponto'}`); render();
    });
  };
  // Corrigir: a janela da situação; sem a pessoa na Frequência (ou sem a janela), abre a Frequência no dia com a busca pelo nome.
  acoes.ptCorrigir = (t, d) => { if (lancarPessoa && lancarPessoa(d.conj, U().dia, pessoaD(d))) return; const a = UI.a; if (a) { a.conj = d.conj; a.comp = competenciaDe(U().dia); a.fDia = U().dia; a.q = d.nome; } UI.view = 'afreq'; render(); scrollTo(0, 0); };
  document.addEventListener('change', e => {
    const el = /** @type {HTMLInputElement} */ (e.target); const id = el && el.id;
    if (id === 'ptArq' && el.files && el.files[0]) { lerArquivo(el.files[0]); el.value = ''; }
    if (id === 'ptTipo') { U().tipo = el.value; render(); }
    if (id === 'ptPend') { U().pend = el.checked; render(); }
    if (U().per && ['ptPerDe', 'ptPerAte', 'ptPerArea', 'ptPerQ', 'ptPerSo'].includes(id)) {
      const f = U().per; const k = { ptPerDe: 'de', ptPerAte: 'ate', ptPerArea: 'area', ptPerQ: 'q', ptPerSo: 'so' }[id]; f[k] = el.value;
      if (f.ate < f.de) f.ate = f.de; if (f.de && add(f.de, 61) < f.ate) f.ate = add(f.de, 61); render();
    }
  });
  document.addEventListener('input', e => { const el = /** @type {HTMLInputElement} */ (e.target); if (el && el.id === 'ptQ') { U().q = el.value; (X.agendar || render)(); } });

  function renderView() {
    if (!pode()) return vazio('Só o RH · Administrativo e o administrador', 'O ponto tem os horários de cada pessoa (dado pessoal).');
    if (DB.pontoLiderWatch) for (const k of SET_KEYS) DB.pontoLiderWatch(k);
    if (U().pessoa) return `<div class="stackcol">${vPessoa(U().pessoa)}</div>`;
    if (U().per) return `<div class="stackcol">${vPeriodo()}</div>`;
    const d = vDia();
    return `<div class="stackcol">${cardBuscaPessoa()}${passos(d.docDia, d.altas, d.areas)}${legenda()}${cardImportar()}${d.h}</div>`;
  }
  return { render: renderView };
}
