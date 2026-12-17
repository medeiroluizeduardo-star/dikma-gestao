// Melhorias (Apontar › Melhorias): o líder registra cada melhoria feita na área, sem programação fixa, com o local, o
// que foi feito e as fotos do antes e do depois; daí sai o relatório fotográfico de melhorias em PowerPoint (o mesmo
// modelo do relatório de limpeza, telas/fotos-relatorio.js › gerarMelhorias). Contas em contas/melhorias.js; a
// gravação, em data.js › salvarMelhoria (mapa ml da semana da área, como a Queda zero).
import { AREA_S, DAYS, ddmm, setDaArea, monthLabel, SETS } from '../contas/cal.js';
import { DB, DEMO, TODAY, esc, title, $ } from '../nucleo/base.js';
import { UI, AREAS, ME, SK, COLABS, canEdit, myArea, myAreas, isAdmin, perfil } from '../nucleo/estado.js';
import { acoes } from '../nucleo/acoes.js';
import { I } from '../ui/icones.js';
import { formSheet, toast } from '../ui/janelas.js';
import { render } from '../ui/shell.js';
import { docsFor, rotasDa, diasDe } from '../calc/atividades.js';
import { metaFoto } from '../contas/fotos.js';
import { statusFoto } from '../contas/foto-status.js';
import { reduzirFotoAtividade, verFotoGrande, botaoColar, fotosColadas, eventoColado } from '../ui/fotos.js';
import { campoBusca } from '../ui/busca.js';
import { ML_QUEM_MAX, ML_MAX_FOTOS, ML_TXT_MAX, ML_LOCAL_MAX, ML_OBS_MAX, chaveNovaML, pidFotoML, fotosML, validarML, melhoriasDoPeriodo, segundaDe, diaK, periodosML } from '../contas/melhorias.js';
import { fotosCarregando } from '../ui/padrao.js';

const nomeArea = a => AREA_S[a] || a;
const conjDe = doc => setDaArea(doc.area) || SK;
const diaTxt = dt => { const k = diaK(dt); return `${DAYS[k]} ${ddmm(dt)}`; };
const addDia = (dt, n) => { const d = new Date(dt + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const legFoto = x => `${x.porNome || ''}${x.at ? ' · ' + x.at.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : ''}`;
const abrirFoto = (doc, x) => (statusFoto(x) === 'arquivada' ? verFotoGrande(async () => x.thumb, x.thumb, 'Foto da melhoria (miniatura)', legFoto(x) + ' · arquivada fora do banco')
  : verFotoGrande(() => DB.abrirEvidencia(x.id, conjDe(doc)), x.thumb, 'Foto da melhoria', legFoto(x)));
// Apagar foto: o administrador e quem aponta na área (só a foto ainda não exportada), como nas fotos das atividades.
const podeApagarFoto = (doc, x) => isAdmin() || (canEdit(doc.area) && statusFoto(x) === 'banco');
// Relatório: quem registra na área e quem acompanha (supervisor, coordenador, gestor e administrador).
const podeRelatorio = area => canEdit(area) || isAdmin() || ['supervisor', 'coordenador', 'gestor'].includes(perfil('operacao'));

/* ---------------- a aba ---------------- */
export function vMelhorias(area) {
  const edit = canEdit(area);
  // as semanas do mês (a semana que vira o mês fica inteira no mês dela, como no resto do Apontar)
  const lista = melhoriasDoPeriodo(docsFor({ mes: UI.mes, area }), '0000-00-00', '9999-99-99', [area]);
  const nf = lista.reduce((n, x) => n + fotosML(x.v), 0);
  let h = `<section class="card mlcab" aria-label="Melhorias"><div class="body">
    <p class="m0">Registre aqui cada <b>melhoria</b> feita na área (não precisa estar na programação), com o local e as fotos do <b>antes</b> e do <b>depois</b>. Delas sai o relatório fotográfico de melhorias.</p>
    <div class="row-gap">${edit ? `<button type="button" class="btn pri sm" data-act="mlNovo">${I.plus} Registrar melhoria</button>` : ''}${podeRelatorio(area) ? `<button type="button" class="btn sm" data-act="mlRelatorio">${I.file} Relatório fotográfico</button>` : ''}</div>
    ${edit ? '' : '<p class="muted small m0">Somente leitura nesta área.</p>'}</div></section>`;
  h += `<div class="row-between mltopo"><b>${esc(monthLabel(UI.mes))} · ${esc(nomeArea(area))}</b><span class="muted small num">${lista.length} melhoria${lista.length === 1 ? '' : 's'} · ${nf} foto${nf === 1 ? '' : 's'}</span></div>`;
  if (!docsFor({ mes: UI.mes, area }).length) return h + `<div class="card"><div class="empty">${esc(monthLabel(UI.mes))} ainda não foi gerado para ${esc(nomeArea(area))}.</div></div>`;
  if (!lista.length) return h + `<div class="card"><div class="empty">Nenhuma melhoria registrada neste mês.${edit ? ' Toque em “Registrar melhoria” quando fizer uma.' : ''}</div></div>`;
  h += '<div class="qzlista mllista">';
  for (const x of lista) {
    const v = x.v; const n = fotosML(v);
    const cam = n ? ` <span class="qzcam" title="${n} foto${n > 1 ? 's' : ''}">${I.cam}<span class="num">${n}</span></span>` : ' <span class="semt small">sem foto</span>';
    const det = [v.l, v.r, v.n ? title(v.n) : ''].filter(Boolean).map(esc).join(' · ');
    const corpo = `<span class="mldia num">${esc(diaTxt(x.dt))}</span><b>${esc(v.t)}${cam}</b>${det ? `<span class="muted small">${det}</span>` : ''}${v.o ? `<span class="small">${esc(v.o)}</span>` : ''}`;
    const dk = esc(x.wid + '#' + x.key);
    h += edit ? `<button type="button" class="qzitem mlitem" data-act="mlEditar" data-k="${dk}" aria-label="Abrir a melhoria: ${esc(v.t)}">${corpo}</button>`
      : n ? `<button type="button" class="qzitem mlitem" data-act="mlVer" data-k="${dk}" aria-label="Ver as fotos da melhoria: ${esc(v.t)}">${corpo}</button>` : `<div class="qzitem mlitem">${corpo}</div>`;
  }
  return h + '</div>';
}
const areaAtual = () => (AREAS.includes(UI.apArea) ? UI.apArea : AREAS[0]);
const acharReg = k => { const [wid, key] = String(k || '').split('#'); const doc = DB.cache.semanas[wid]; return doc && (doc.ml || {})[key] ? { doc, key, k: +key.split('|')[1] } : null; };
acoes.mlNovo = () => { const a = areaAtual(); if (canEdit(a)) editarML(a, null); };
acoes.mlEditar = (t, d) => { const r = acharReg(d.k); if (r && canEdit(r.doc.area)) editarML(r.doc.area, r); };
acoes.mlVer = (t, d) => { const r = acharReg(d.k); if (r) verFotosML(r); };
acoes.mlRelatorio = () => abrirRelatorioML(areaAtual());

/* ---------------- fotos do antes e do depois ---------------- */
const FASES = [['antes', 'Antes'], ['depois', 'Depois']];
const blocoFotos = () => `<div class="qzfotos mlfotos" id="mlFotos"><div class="row-between"><b>Fotos</b><span class="muted small" id="mlFCont" aria-live="polite"></span></div>
  <p class="muted small m0">Pelo menos 1 foto. O ideal é uma do <b>antes</b> e uma do <b>depois</b>, tiradas do mesmo ponto.</p>
  ${FASES.map(([f, n]) => `<div class="mlfase"><span class="mlfase-t ${f}">${n}</span><div class="sgfotos" id="mlFL-${f}"></div>
    <div class="row-gap"><label class="btn sm fadd" for="mlFIn-${f}" id="mlFAdd-${f}">${I.cam} Foto do ${n.toLowerCase()}</label><label class="btn sm" for="mlFInG-${f}" id="mlFAddG-${f}">Galeria</label>${botaoColar(`id="mlFCol-${f}" data-mlcol="${f}"`, true)}</div>
    <input type="file" id="mlFIn-${f}" data-fase="${f}" accept="image/*" capture="environment" multiple hidden><input type="file" id="mlFInG-${f}" data-fase="${f}" accept="image/*" multiple hidden></div>`).join('')}
  <span class="muted small" id="mlFProc" aria-live="polite"></span></div>`;
// Liga o bloco. reg = { doc, key, k } da melhoria (ou null, nova). Devolve o estado das fotos.
function ligarFotos(reg) {
  const max = ML_MAX_FOTOS; const novas = []; let salvas = []; const v0 = reg ? reg.doc.ml[reg.key] : null;
  let tem = fotosML(v0); let ocupado = 0; let carregou = !tem;
  const pintar = () => {
    if (!$('mlFotos')) return;
    for (const [f] of FASES) {
      const velhas = salvas.filter(x => (x.fase || 'antes') === f).map(x => `<div class="sgfth"><button type="button" class="sgmini" data-mlfv="${esc(x.id)}" aria-label="Ver a foto">${x.thumb ? `<img src="${x.thumb}" alt="">` : 'Ver'}</button>${podeApagarFoto(reg.doc, x) ? `<button type="button" class="btn sm ghost" data-mlfa="${esc(x.id)}" aria-label="Apagar esta foto">${I.lixo}</button>` : ''}</div>`).join('');
      const nov = novas.map((x, i) => [x, i]).filter(([x]) => x.fase === f).map(([x, i]) => `<div class="sgfth"><img src="${x.thumb}" alt="Foto nova do ${f}"><button type="button" class="btn sm ghost" data-mlfr="${i}" aria-label="Tirar esta foto nova">✕</button></div>`).join('');
      $('mlFL-' + f).innerHTML = velhas + nov || (carregou ? '<p class="muted small m0">Nenhuma foto.</p>' : fotosCarregando());
    }
    const cabe = max - tem - novas.length - ocupado;
    $('mlFCont').textContent = `${tem + novas.length} de até ${max}`;
    for (const [f] of FASES) {
      for (const id of ['mlFAdd-' + f, 'mlFAddG-' + f, 'mlFCol-' + f]) { const b = $(id); if (!b) continue; b.classList.toggle('dis', cabe <= 0); b.setAttribute('aria-disabled', String(cabe <= 0)); }
      for (const id of ['mlFIn-' + f, 'mlFInG-' + f]) $(id).disabled = cabe <= 0;
    }
    $('mlFProc').textContent = ocupado ? `Preparando ${ocupado} foto${ocupado > 1 ? 's' : ''}…` : '';
  };
  const escolher = async ev => {
    const fase = ev.target.dataset.fase; const fs = [...(ev.target.files || [])]; ev.target.value = ''; if (!fs.length) return;
    const cabe = Math.max(0, max - tem - novas.length - ocupado);
    if (fs.length > cabe) toast(`No máximo ${max} fotos por melhoria`);
    const usar = fs.slice(0, cabe); ocupado += usar.length; pintar();
    for (const f of usar) {
      try { const x = await reduzirFotoAtividade(f); x.fase = fase; if (x.sha && novas.some(y => y.sha === x.sha)) toast('Esta foto já foi escolhida'); else novas.push(x); }
      catch (err) { toast(err.message || 'Não foi possível usar esta foto'); }
      ocupado--; pintar();
    }
  };
  for (const [f] of FASES) { $('mlFIn-' + f).addEventListener('change', escolher); $('mlFInG-' + f).addEventListener('change', escolher); }
  $('mlFotos').addEventListener('click', e => {
    const col = e.target.closest('[data-mlcol]');
    if (col) { if (max - tem - novas.length - ocupado > 0) fotosColadas().then(fs => escolher(eventoColado(fs, { fase: col.dataset.mlcol }))).catch(err => toast(err.message)); return; }
    const r = e.target.closest('[data-mlfr]'); if (r) { novas.splice(+r.dataset.mlfr, 1); pintar(); return; }
    const v = e.target.closest('[data-mlfv]'); if (v) { const x = salvas.find(y => y.id === v.dataset.mlfv); if (x) abrirFoto(reg.doc, x); return; }
    const a = e.target.closest('[data-mlfa]'); if (!a) return;
    const x = salvas.find(y => y.id === a.dataset.mlfa); if (!x) return;
    if (!a.dataset.conf) { a.dataset.conf = '1'; a.innerHTML = 'Apagar?'; a.classList.add('danger'); return; }
    a.disabled = true;
    DB.apagarFotosML(reg.doc.id, reg.doc.area, reg.key, [x]).then(() => {
      salvas = salvas.filter(y => y.id !== x.id); tem = Math.max(0, tem - 1);
      const vv = (reg.doc.ml || {})[reg.key]; if (vv) vv.f = tem;
      DB.log(`Melhoria · ${nomeArea(reg.doc.area)} · ${diaTxt(diasDe(reg.doc)[reg.k])} → foto apagada`, 'operacao'); toast('Foto apagada'); pintar();
    }).catch(() => { a.disabled = false; toast('Não deu para apagar a foto agora. Confira o sinal e tente de novo.'); });
  });
  if (tem) DB.listarFotosCel(reg.doc.id, pidFotoML(reg.key), reg.k, conjDe(reg.doc)).then(l => { salvas = l; carregou = true; pintar(); }).catch(() => { carregou = true; pintar(); });
  pintar();
  return { novas: () => novas.slice(), tem: () => tem, salvas: () => salvas, carregou: () => carregou, pronto: () => !ocupado };
}

/* ---------------- registrar ou corrigir ---------------- */
// Locais da área (do plano padrão) para a busca; dá para escrever outro.
const locaisDa = area => [...new Set(((DB.cache.plano || {})[area] || []).map(p => String(p.local || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
// "Quem fez" (opcional): colaboradores da área; cada um ganha ponto no Gestão › Reconhecimento.
function blocoQuem(area, marcados) {
  const ids = new Set(marcados.map(String));
  const ps = COLABS.filter(c => c && c.area === area).sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt-BR'));
  if (!ps.length) return '';
  return `<details class="ml-quem" id="mlQuem"${ids.size ? ' open' : ''}><summary>Quem fez (opcional${ids.size ? ` · ${ids.size} marcado${ids.size > 1 ? 's' : ''}` : ''})</summary><p class="muted small m0">Até ${ML_QUEM_MAX} pessoas. Cada uma ganha ponto no Reconhecimento.</p><div class="ml-quem-l">${ps.map(c => `<label class="chk"><input type="checkbox" value="${esc(c.id)}" ${ids.has(String(c.id)) ? 'checked' : ''}> ${esc(title(c.nome || ''))}</label>`).join('')}</div></details>`;
}
function editarML(area, reg) {
  const v0 = reg ? reg.doc.ml[reg.key] : null;
  const rotas = rotasDa(area).filter(x => x.carga > 0).map(x => x.rota);
  if (v0 && v0.r && !rotas.includes(v0.r)) rotas.unshift(v0.r);
  const locais = locaisDa(area);
  const min = addDia(TODAY, -30);
  const dtCampo = reg ? `<p class="muted small m0">Dia: <b>${esc(diaTxt(diasDe(reg.doc)[reg.k]))}</b></p>`
    : `<label class="sel"><span>Dia da melhoria</span><input class="in" type="date" id="mlDia" value="${TODAY}" min="${min}" max="${TODAY}"></label>`;
  formSheet(reg ? 'Melhoria' : 'Registrar melhoria', `${esc(nomeArea(area))}${v0 && v0.n ? ` · registrada por ${esc(title(v0.n))}` : ''}`, `${dtCampo}
    <label class="sel"><span>O que foi feito</span><textarea class="in" id="mlTxt" rows="2" maxlength="${ML_TXT_MAX}" placeholder="Ex.: pintura do guarda-corpo e da faixa de pedestre">${esc((v0 && v0.t) || '')}</textarea></label>
    <div class="sel"><span>Local</span>${campoBusca('mlLoc', (v0 && v0.l) || '', () => locais.map(x => ({ v: x, t: x })), { livre: true, placeholder: 'Digite para buscar ou escrever o local' })}</div>
    <label class="sel"><span>Rota (opcional)</span><select class="in" id="mlRota"><option value="">Sem rota</option>${rotas.map(r => `<option ${v0 && v0.r === r ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select></label>
    ${blocoQuem(area, (v0 && v0.q) || [])}
    <label class="sel"><span>Observação (opcional)</span><input class="in" id="mlObs" maxlength="${ML_OBS_MAX}" autocomplete="off" placeholder="Ex.: pedido da Arcelor na inspeção" value="${esc((v0 && v0.o) || '')}"></label>
    ${blocoFotos()}${reg ? `<button type="button" class="btn sm danger" id="mlApagar">${I.lixo} Apagar esta melhoria</button>` : ''}`, 'Salvar', async () => {
    if (!fts.pronto()) throw new Error('Espere as fotos ficarem prontas.');
    const loc = (($('mlLoc_q') || {}).value || ($('mlLoc') || {}).value || '').slice(0, ML_LOCAL_MAX + 20);
    const quem = [...document.querySelectorAll('#mlQuem input[type=checkbox]:checked')].map(x => x.value);
    const r = validarML({ t: $('mlTxt').value, l: loc, r: $('mlRota').value, o: $('mlObs').value, q: quem }); if (r.erro) throw new Error(r.erro);
    const imgs = fts.novas(); const nf = fts.tem() + imgs.length;
    if (!nf) throw new Error('Junte pelo menos 1 foto (o ideal é a do antes e a do depois).');
    let doc, k, key;
    if (reg) ({ doc, k, key } = reg);
    else {
      const dt = ($('mlDia').value || '').slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dt) || dt > TODAY || dt < min) throw new Error('Escolha um dia de hoje até 30 dias atrás.');
      doc = DB.cache.semanas[area + '|' + segundaDe(dt)];
      if (!doc) throw new Error('A semana desse dia não está aberta aqui: troque o mês no alto da tela para o mês do dia e tente de novo.');
      k = diaK(dt); key = chaveNovaML(k);
    }
    const novo = { ...r.v, n: (v0 && v0.n) || ME.nome || ME.login || '', f: nf };
    const fotos = imgs.map(img => {
      const meta = metaFoto({ semana: doc.id, area: doc.area, conj: conjDe(doc), rota: novo.r || '', dia: diasDe(doc)[k], k, sit: '', itens: [{ pid: pidFotoML(key), ativ: `Melhoria: ${novo.t}`, local: novo.l }], img, por: ME.uid, porNome: ME.nome || ME.login || '' });
      delete meta.por; delete meta.porNome; return { meta, dados: img.dados };
    });
    if (!fotos.length && v0 && JSON.stringify(novo) === JSON.stringify(v0)) return;
    doc.ml = doc.ml || {}; doc.ml[key] = novo;
    Promise.resolve(DB.salvarMelhoria(doc.id, doc.area, key, novo, fotos)).catch(() => toast('Não foi possível gravar a melhoria'));
    DB.log(`Melhoria · ${nomeArea(doc.area)} · ${diaTxt(diasDe(doc)[k])} → ${reg ? 'corrigida' : 'registrada'}: ${novo.t} (${novo.l})${fotos.length ? ` + ${fotos.length} foto${fotos.length > 1 ? 's' : ''}` : ''}`, 'operacao');
    toast(reg ? 'Melhoria salva' : `Melhoria registrada${fotos.length ? ` · ${fotos.length} foto${fotos.length > 1 ? 's' : ''}` : ''}`); render();
  });
  const fts = ligarFotos(reg);
  const ap = $('mlApagar');
  if (ap) ap.addEventListener('click', () => {
    const erro = t => { const e = $('shErr'); e.textContent = t; e.hidden = false; };
    if (fts.tem() && !fts.carregou()) return erro('Espere carregar as fotos (precisa de sinal).');
    const l = fts.salvas();
    if (l.length < fts.tem() || !l.every(x => podeApagarFoto(reg.doc, x))) return erro('Esta melhoria tem foto já exportada: só o administrador pode apagar.');
    if (!ap.dataset.conf) { ap.dataset.conf = '1'; ap.innerHTML = `${I.lixo} Confirmar: apagar${l.length ? ` com ${l.length} foto${l.length > 1 ? 's' : ''}` : ''}`; return; }
    ap.disabled = true;
    DB.apagarFotosML(reg.doc.id, reg.doc.area, reg.key, l, true).then(() => {
      delete reg.doc.ml[reg.key]; DB.log(`Melhoria · ${nomeArea(reg.doc.area)} · ${diaTxt(diasDe(reg.doc)[reg.k])} → apagada (com ${l.length} foto${l.length === 1 ? '' : 's'})`, 'operacao');
      $('layer').innerHTML = ''; toast('Melhoria apagada'); render();
    }).catch(() => { ap.disabled = false; erro('Não deu para apagar agora. Confira o sinal e tente de novo.'); });
  });
}

// Só ver as fotos (quem não registra na área).
async function verFotosML(reg) {
  const v = reg.doc.ml[reg.key]; const L = $('layer');
  L.innerHTML = `<div class="scrim" id="scrim"><div class="sheet fotosheet" role="dialog" aria-modal="true" aria-label="Fotos da melhoria"><h3>Fotos da melhoria</h3><div class="sub">${esc(v.t)}<br>${esc(v.l || '')} · ${esc(diaTxt(diasDe(reg.doc)[reg.k]))}</div>
    <div class="sgfotos fgrade" id="mlVer">${fotosCarregando()}</div><div class="row-gap"><button class="btn" type="button" data-close>Fechar</button></div></div></div>`;
  let lista = [];
  $('scrim').onclick = e => {
    e.stopPropagation(); if (e.target.id === 'scrim' || e.target.closest('[data-close]')) { L.innerHTML = ''; return; }
    const b = e.target.closest('[data-mlfv]'); const x = b && lista.find(y => y.id === b.dataset.mlfv); if (x) abrirFoto(reg.doc, x);
  };
  try {
    lista = await DB.listarFotosCel(reg.doc.id, pidFotoML(reg.key), reg.k, conjDe(reg.doc));
    const el = $('mlVer'); if (!el) return;
    el.innerHTML = lista.length ? lista.map(x => `<button type="button" class="sgmini fmini${x.fase === 'depois' ? ' depois' : ''}" data-mlfv="${esc(x.id)}" aria-label="Ver a foto${x.fase ? ' do ' + x.fase : ''}">${x.thumb ? `<img src="${x.thumb}" alt="">` : 'Ver'}</button>`).join('') : '<p class="muted small m0">As fotos ainda não chegaram a este aparelho (sem sinal).</p>';
  } catch (err) { const el = $('mlVer'); if (el) el.innerHTML = '<p class="muted small m0">Sem sinal: não deu para carregar as fotos agora.</p>'; }
}

/* ---------------- relatório fotográfico de melhorias ---------------- */
// Lê só as fotos das melhorias do período (uma busca por melhoria), não as fotos de todas as atividades.
let ultimo = null;
function abrirRelatorioML(area0) {
  const k = SK;
  const areas = myArea() ? myAreas() : AREAS;
  if (!areas.length) return toast('Nenhuma área no seu cadastro');
  const pers = periodosML(TODAY);
  const u = ultimo || { per: 'mes', area: areas.includes(area0) ? area0 : areas[0], resp: title(ME.nome || ME.login || '') };
  const opts = (l, v) => l.map(([val, t]) => `<option value="${esc(val)}" ${val === v ? 'selected' : ''}>${esc(t)}</option>`).join('');
  const areaOpts = [...(areas.length > 1 ? [['', 'Todas as áreas']] : []), ...areas.map(a => [a, nomeArea(a)])];
  formSheet('Relatório fotográfico de melhorias', `${esc(SETS[k].nome)} · PowerPoint no modelo da Dikma, com as fotos do antes e do depois. Não muda nada no banco.`, `
    <label class="sel"><span>Período</span><select class="in" id="mlrPer">${opts(pers.map(p => [p.id, `${p.nome} (${ddmm(p.de)} a ${ddmm(p.ate)})`]), u.per)}</select></label>
    <label class="sel"><span>Área</span><select class="in" id="mlrArea">${opts(areaOpts, u.area)}</select></label>
    <label class="sel"><span>Responsável na capa</span><input class="in" id="mlrResp" maxlength="60" value="${esc(u.resp)}"></label>
    <p class="small muted m0" id="mlrMsg" role="status"></p>`, 'Gerar relatório (.pptx)', async () => {
    if (!navigator.onLine && !DEMO) throw new Error('Sem sinal: o relatório precisa ler as fotos do servidor.');
    const esc2 = { per: $('mlrPer').value, area: $('mlrArea').value, resp: $('mlrResp').value };
    if (esc2.area && !areas.includes(esc2.area)) throw new Error('Área fora do seu acesso.');
    ultimo = esc2;
    const p = pers.find(x => x.id === esc2.per) || pers[0]; const ate = p.ate < TODAY ? p.ate : TODAY;
    const msg = $('mlrMsg'); const progresso = (f, t, txt) => { if (msg) msg.textContent = txt || (t ? `${f} de ${t}` : ''); };
    progresso(0, 0, 'Lendo as melhorias do período…');
    const { mesesDasSemanas } = await import('../contas/fotos-arquivo.js');
    const semanas = await DB.semanasPeriodo(k, mesesDasSemanas(p.de, ate));
    const sel = esc2.area ? [esc2.area] : areas;
    const lista = melhoriasDoPeriodo(semanas, p.de, ate, sel).filter(x => fotosML(x.v) > 0);
    if (!lista.length) throw new Error('Nenhuma melhoria com foto nesse período e nessa área.');
    progresso(0, 0, `Lendo as fotos de ${lista.length} melhoria${lista.length > 1 ? 's' : ''}…`);
    const fotos = (await Promise.all(lista.map(x => DB.listarFotosCel(x.wid, pidFotoML(x.key), x.k, k)))).flat();
    const { gerarMelhorias } = await import('./fotos-relatorio.js');
    const r = await gerarMelhorias({ k, de: p.de, ate: p.ate, area: esc2.area, areas: sel, fotos, semanas, responsavel: esc2.resp, progresso });
    toast(`Relatório baixado: ${lista.length} melhoria${lista.length > 1 ? 's' : ''}, ${r.lim.total - r.lim.fora} fotos`);
  });
}
