// Fotos das atividades (telas): passo de fotos antes de concluir o apontamento, fotos de uma atividade (miniaturas e
// foto grande), selo 📷 nas listas e a configuração (Administração › Fotos das atividades, só o administrador).
// As contas ficam em fotos.js; a gravação (um lote só com o apontamento), em data.js › apontarComFotos.
import { DAYS, SETS, ddmm, setDaArea } from '../contas/cal.js';
import { DB, TODAY, esc, title, n0, $ } from '../nucleo/base.js';
import { ME, PL, UI, SK, canEdit, isAdmin, setsDe } from '../nucleo/estado.js';
import { acoes } from '../nucleo/acoes.js';
import { I } from '../ui/icones.js';
import { sheet, toast } from '../ui/janelas.js';
import { render } from '../ui/shell.js';
import { reduzirFotoAtividade, verFotoGrande, botaoColar, fotosColadas, eventoColado } from '../ui/fotos.js';
import { cfgFotos, contador, exigeFoto, fotosDaCel, metaFoto, validarCfgFotos, estimativaFotos, resumoFotos, FASES_FOTO, SITUACOES_FOTO, MAX_FOTOS, MAX_REFS, FOTOS_DESDE_PADRAO } from '../contas/fotos.js';
import { gravarApont, diasDe, estAprov, aprovDe, valFotosDe, validaFotos, validarFotos } from '../calc/atividades.js';
import { aprovacaoAtividadesLocal, validacaoFotosLocal } from '../contas/aprovacao.js';
import { statusFoto, STATUS, ordemFotos } from '../contas/foto-status.js';
import { fotosCarregando } from '../ui/padrao.js';

// Configuração em vigor (config/fotos ou o padrão).
export const cfgF = () => cfgFotos(DB.cache.fotosCfg);
const fpDe = (doc, pid, k) => !!(doc.fp && doc.fp[pid + '|' + k]);
// A célula precisa do passo de fotos ao receber a situação v? (só quem aponta; as fotos que já tem contam)
export function precisaFotos(doc, i, k, v) {
  const cfg = cfgF(); const pid = doc.ids[i];
  if (!exigeFoto(cfg, v, fpDe(doc, pid, k))) return false;
  if (doc.d[i][k] === v) return false; // mesma situação (ex.: só trocar a justificativa)
  return fotosDaCel(doc, pid, k) < cfg.min;
}

// Fotos prontas para gravar: [{ meta, dados }]. Cada foto vale para todas as células `is` (mesmo dia e rota);
// com mais de 100 atividades, a foto é repetida em partes de 100 (limite de refs).
export function montarFotos(doc, k, is, imgs, sit) {
  const itens = is.map(i => { const p = PL.get(doc.ids[i]) || {}; return { pid: doc.ids[i], ativ: p.ativ || '', local: p.local || '' }; });
  const p0 = PL.get(doc.ids[is[0]]) || {}; const out = [];
  for (const img of imgs) for (let a = 0; a < itens.length; a += MAX_REFS) {
    const meta = metaFoto({ semana: doc.id, area: doc.area, conj: setDaArea(doc.area) || SK, rota: p0.rota || '', dia: diasDe(doc)[k], k, sit, itens: itens.slice(a, a + MAX_REFS), img, por: ME.uid, porNome: ME.nome || ME.login || '' });
    delete meta.por; delete meta.porNome; // quem grava é o data.js (por = quem está logado)
    out.push({ meta, dados: img.dados });
  }
  return out;
}

/* ---------------- passo de fotos ---------------- */
// o = { titulo, sub, cfg ({ obrig, min, max }), tem (fotos que já tem), rotuloOk, aoConfirmar(imgs), aoCancelar(),
//       fase (true, 'antes' ou 'depois': quem tira escolhe se a foto é do Antes ou do Depois, começando pela
//       indicada; cada img leva img.fase) }
// A atividade só é marcada no Confirmar; Cancelar (ou fechar) não marca nada.
export function passoFotos(o) {
  const L = $('layer'); const imgs = []; let ocupado = 0;
  const cfg = o.cfg || cfgF(); const tem = o.tem || 0;
  // Antes / Depois: começa no Antes quando ainda não há foto e no Depois quando já há; quem tira pode trocar antes
  // (botões) e depois (tocando na marca da miniatura).
  let fase = FASES_FOTO[o.fase] ? o.fase : o.fase ? (tem ? 'depois' : 'antes') : '';
  const escolhaFase = () => `<div class="ffaseesc" role="group" aria-label="A próxima foto é do"><span class="small">A foto é do:</span>${Object.entries(FASES_FOTO).map(([k, t]) => `<button type="button" class="rchip" data-fse="${k}" aria-pressed="${fase === k}">${t}</button>`).join('')}</div>`;
  L.innerHTML = `<div class="scrim" id="scrim"><div class="sheet fotosheet" role="dialog" aria-modal="true" aria-label="${esc(o.titulo)}">
    <h3>${esc(o.titulo)}</h3>${o.sub ? `<div class="sub">${o.sub}</div>` : ''}
    <p class="fcont" id="fCont" role="status" aria-live="polite"></p>
    <div class="sgfotos" id="fLista"></div>
    ${fase ? `<div id="fFase">${escolhaFase()}</div>` : ''}
    <div class="row-gap"><label class="btn fadd" for="fIn" id="fAdd">${I.cam} Tirar foto</label><label class="btn" for="fInG" id="fAddG">Galeria</label>${botaoColar('id="fCol"')}<span class="muted small" id="fProc" aria-live="polite"></span></div>
    <input type="file" id="fIn" accept="image/*" capture="environment" multiple hidden><input type="file" id="fInG" accept="image/*" multiple hidden>
    <p class="muted small m0">${o.lote ? `As mesmas fotos valem para as ${o.lote} atividades (ficam guardadas uma vez só). ` : ''}A foto é reduzida no aparelho e sobe com o apontamento; sem sinal, sobe quando a conexão voltar.</p>
    <p class="muted small m0">Foto que veio do WhatsApp: no WhatsApp, toque e segure a foto › <b>Copiar</b> e aqui toque em <b>Colar foto</b>. Na galeria do iPhone ela fica na data em que foi tirada (não no topo); ache em <b>Coleções</b>.</p>
    <p class="err" id="fErr" role="alert" hidden></p>
    <div class="row-gap"><button class="btn pri" type="button" id="fOk" disabled>${esc(o.rotuloOk || 'Confirmar')}</button><button class="btn" type="button" data-close>Cancelar</button></div>
  </div></div>`;
  const erro = t => { const e = $('fErr'); if (!e) return; e.textContent = t || ''; e.hidden = !t; };
  function pintar() {
    if (!$('fLista')) return;
    const c = contador(cfg, imgs.length, tem);
    const p = $('fCont'); p.textContent = c.txt; p.className = 'fcont ' + c.tom;
    $('fLista').innerHTML = imgs.map((f, i) => `<div class="sgfth"><img src="${f.thumb}" alt="Foto ${i + 1}"><button type="button" class="btn sm ghost" data-frm="${i}" aria-label="Remover a foto ${i + 1}">✕</button>${f.fase ? `<button type="button" class="ffase ${f.fase}" data-ftg="${i}" aria-label="Foto ${i + 1}: ${FASES_FOTO[f.fase]}. Tocar para trocar" title="Tocar para trocar">${FASES_FOTO[f.fase]}</button>` : ''}</div>`).join('') || '<p class="muted small m0">Nenhuma foto ainda.</p>';
    if ($('fFase')) $('fFase').innerHTML = escolhaFase();
    const cheio = c.cabe <= 0 || ocupado > 0;
    for (const id of ['fAdd', 'fAddG', 'fCol']) { const b = $(id); if (b) { b.classList.toggle('dis', cheio); b.setAttribute('aria-disabled', String(cheio)); } }
    for (const id of ['fIn', 'fInG']) { const b = $(id); if (b) b.disabled = cheio; }
    $('fOk').disabled = !c.ok || ocupado > 0;
    $('fProc').textContent = ocupado ? `Preparando ${ocupado} foto${ocupado > 1 ? 's' : ''}…` : '';
  }
  const kd = e => { if (e.key === 'Escape' && !document.querySelector('.sgfoto')) cancelar(); };
  const fechar = () => { L.innerHTML = ''; document.removeEventListener('keydown', kd); };
  const cancelar = () => { fechar(); if (o.aoCancelar) o.aoCancelar(); };
  document.addEventListener('keydown', kd);
  $('scrim').onclick = e => {
    e.stopPropagation();
    if (e.target.id === 'scrim' || e.target.closest('[data-close]')) return cancelar();
    const rm = e.target.closest('[data-frm]'); if (rm) { imgs.splice(+rm.dataset.frm, 1); erro(''); pintar(); return; }
    const fs = e.target.closest('[data-fse]'); if (fs) { fase = fs.dataset.fse; pintar(); return; }
    const tg = e.target.closest('[data-ftg]'); if (tg) { const f = imgs[+tg.dataset.ftg]; if (f) f.fase = f.fase === 'antes' ? 'depois' : 'antes'; pintar(); return; }
    if (e.target.closest('#fCol')) {
      const c = contador(cfg, imgs.length, tem); if (c.cabe - ocupado <= 0) return;
      fotosColadas().then(fs => escolher(eventoColado(fs))).catch(err => erro(err.message)); return;
    }
    if (e.target.closest('#fOk')) {
      const c = contador(cfg, imgs.length, tem);
      if (!c.ok) { erro(imgs.length > c.max ? `No máximo ${c.max} foto${c.max > 1 ? 's' : ''}.` : `Falta${c.min - imgs.length > 1 ? 'm' : ''} ${c.min - imgs.length} foto${c.min - imgs.length > 1 ? 's' : ''}.`); return; }
      fechar(); o.aoConfirmar(imgs.slice());
    }
  };
  const escolher = async ev => {
    const fs = [...(ev.target.files || [])]; ev.target.value = ''; if (!fs.length) return;
    const c = contador(cfg, imgs.length, tem); const cabe = Math.max(0, c.cabe - ocupado);
    if (fs.length > cabe) { erro(`No máximo ${c.max} foto${c.max > 1 ? 's' : ''}: ${fs.length - cabe === 1 ? '1 foto não entrou' : `${fs.length - cabe} fotos não entraram`}.`); toast(`No máximo ${c.max} foto${c.max > 1 ? 's' : ''} por apontamento`); }
    else erro('');
    const usar = fs.slice(0, cabe); ocupado += usar.length;
    const fx0 = fase; pintar();
    for (const f of usar) {
      const fx = fx0; // a escolha no momento em que a foto foi pedida
      try { const x = await reduzirFotoAtividade(f); if (x.sha && imgs.some(y => y.sha === x.sha)) toast('Esta foto já foi escolhida'); else { if (fx) x.fase = fx; imgs.push(x); } }
      catch (err) { toast(err.message || 'Não foi possível usar esta foto'); }
      ocupado--; if (!$('fLista')) return; pintar();
    }
  };
  $('fIn').addEventListener('change', escolher); $('fInG').addEventListener('change', escolher);
  pintar();
  const a = $('fAdd'); if (a) a.focus();
}
// Passo de fotos de uma atividade (sit = situação que vai receber).
export function passoFotosCel(doc, i, k, sit, ok, cancelar) {
  const p = PL.get(doc.ids[i]) || {}; const cfg = cfgF(); const tem = fotosDaCel(doc, doc.ids[i], k);
  passoFotos({ titulo: 'Fotos da atividade', sub: `<b>${esc(p.ativ || doc.ids[i])}</b><br>${esc(p.rota || '')} · ${DAYS[k]} ${ddmm(diasDe(doc)[k])} · ${{ R: 'Realizada', N: 'Não realizada', E: 'Extra' }[sit] || ''}`, cfg, tem, rotuloOk: { R: 'Marcar como realizada', N: 'Marcar como não realizada', E: 'Registrar' }[sit] || 'Confirmar', fase: true, aoConfirmar: ok, aoCancelar: cancelar });
}

/* ---------------- selo 📷 e fotos de uma atividade ---------------- */
// Selo da célula na lista: 📷n (abre as fotos) ou "sem foto" (discreto quando é de antes da regra).
export function seloFotos(doc, i, k) {
  const pid = doc.ids[i]; const n = fotosDaCel(doc, pid, k); const c = doc.d[i][k]; const ref = `${esc(doc.id)}|${i}|${k}`;
  if (n) return ` · <button type="button" class="fotob" data-act="verFotos" data-k="${ref}" aria-label="Ver ${n} foto${n > 1 ? 's' : ''}" title="Ver as fotos">${I.cam}<span class="num">${n}</span></button>`;
  if (!'RNE'.includes(c)) return '';
  const cfg = cfgF(); const pede = exigeFoto(cfg, c, fpDe(doc, pid, k)) && diasDe(doc)[k] >= cfg.desde;
  if (pede) return canEdit(doc.area) ? ` · <button type="button" class="fotob falta" data-act="verFotos" data-k="${ref}">sem foto · adicionar</button>` : ' · <span class="semfoto">sem foto</span>';
  // Foto não obrigatória aqui: quem aponta ainda pode juntar fotos, se quiser.
  if (canEdit(doc.area)) return ` · <button type="button" class="fotob" data-act="verFotos" data-k="${ref}" aria-label="Adicionar foto (opcional)" title="Foto opcional">${I.cam}<span>foto</span></button>`;
  if (cfg.obrig && exigeFoto(cfg, c, fpDe(doc, pid, k))) return ' · <span class="semfoto antiga" title="Apontada antes da foto obrigatória">sem foto</span>';
  return '';
}
const achar = ref => { const p = String(ref).split('|'); const k = +p.pop(), i = +p.pop(); const doc = DB.cache.semanas[p.join('|')]; return doc && doc.ids[i] ? { doc, i, k } : null; };
acoes.verFotos = (t, d) => { const x = achar(d.k); if (x) verFotosCel(x.doc, x.i, x.k); };
// Pode juntar fotos a um apontamento já feito (até o máximo): quem aponta na área.
const podeJuntar = (doc, i, k) => canEdit(doc.area) && 'RNE'.includes(doc.d[i][k]) && fotosDaCel(doc, doc.ids[i], k) < cfgF().max;
// Apagar foto (com confirmação): o administrador e quem aponta na área (líder, supervisor, coordenador, gestor); quem
// aponta só a foto que ainda não foi exportada (a exportada faz parte do arquivo da empresa). As regras conferem o mesmo.
const podeApagarFoto = (doc, x) => isAdmin() || (canEdit(doc.area) && statusFoto(x) === 'banco');
export const verFotosCel = (doc, i, k) => verFotosGrupo(doc, [i], k);
// Fotos do local/equipamento (Apontar por local): as fotos de todas as atividades do local no dia, sem repetir.
export const verFotosLocal = (doc, is, k, local) => verFotosGrupo(doc, is, k, local);
// A janela mostra as fotos grandes, separadas em Antes e Depois. Apagar é por seleção: "Apagar fotos", marca uma ou
// várias e confirma uma vez. No topo, duas validações separadas: as atividades (aprovação do supervisor, a mesma da aba
// Aprovação) e as fotos (o Técnico de Processo valida ali mesmo, botão "Validar as fotos"; fica em aprov/{id}.vf).
async function verFotosGrupo(doc, is, k, local) {
  const i = is[0]; const p = PL.get(doc.ids[i]) || {}; const L = $('layer'); const n = Math.max(0, ...is.map(j => fotosDaCel(doc, doc.ids[j], k)));
  const conj = setDaArea(doc.area) || SK; const juntar = local ? canEdit(doc.area) && n < cfgF().max : is.some(j => podeJuntar(doc, j, k));
  const nome = local || p.ativ || doc.ids[i]; const tit = local ? 'Fotos do local' : 'Fotos da atividade'; const dt = diasDe(doc)[k];
  L.innerHTML = `<div class="scrim" id="scrim"><div class="sheet fotosheet ampla" role="dialog" aria-modal="true" aria-label="${tit}"><div class="fs-topo"><div><h3>${tit}</h3><div class="sub"><b>${esc(nome)}</b><br>${esc(p.rota || '')} · ${DAYS[k]} ${ddmm(dt)}<span id="fN">${n ? ` · ${n} foto${n > 1 ? 's' : ''}` : ''}</span></div></div><button type="button" class="btn sm ghost fs-x" data-close aria-label="Fechar">✕</button></div>
    <div class="fs-val" id="fVal"></div>
    <div id="fVer">${fotosCarregando()}</div><p class="muted small m0" id="fVerInfo"></p>
    <div class="fs-barra" id="fApagar" hidden></div>
    <div class="row-gap fs-acoes" id="fAcoes">${juntar ? `<button class="btn" type="button" id="fJuntar">${I.cam} Adicionar foto</button>` : ''}<button class="btn" type="button" id="fSel" hidden>${I.lixo} Apagar fotos</button><span class="sp"></span><button class="btn" type="button" data-close>Fechar</button></div></div></div>`;
  const kd = e => { if (e.key === 'Escape' && !document.querySelector('.sgfoto')) fechar(); };
  const fechar = () => { L.innerHTML = ''; document.removeEventListener('keydown', kd); };
  document.addEventListener('keydown', kd);
  let lista = []; let sel = null; // sel = Set dos ids marcados para apagar (null = fora do modo apagar)
  let recusando = false; // "Não validar" aberto: pede o motivo
  // Atividades (supervisor) e fotos (técnico de processo): cada uma com a sua linha
  const itensVal = () => is.map(j => ({ est: estAprov(doc, j, k), a: aprovDe(doc, doc.ids[j], k) }));
  const comFoto = () => { const t = is.map(j => doc.ids[j]); const c = t.filter(pid => fotosDaCel(doc, pid, k) > 0); return c.length ? c : lista.length ? t : []; };
  const linhaVal = (rot, v, extra = '') => `<div class="fs-vl"><span class="fs-vr">${rot}</span>${v ? `<span class="pill ${v.tom}">${v.tom === 'ok' ? '✓ ' : ''}${esc(v.texto)}</span>` : ''}${extra}</div>`;
  const desenharVal = () => {
    const el = $('fVal'); if (!el) return;
    const at = aprovacaoAtividadesLocal(itensVal());
    const pids = comFoto(); const vals = pids.map(pid => valFotosDe(doc, pid, k)); const vf = validacaoFotosLocal(vals);
    const falta = pids.filter((_, x) => !vals[x]); const pode = validaFotos(doc.area);
    const bt = !pode || !pids.length ? ''
      : recusando && falta.length ? `<span class="fs-rec"><input class="in" id="fMot" maxlength="140" placeholder="Por que não valida? (ex.: foto não mostra o local)" aria-label="Motivo de não validar as fotos"><button type="button" class="btn sm danger" id="fRecOk">Não validar</button><button type="button" class="btn sm" id="fRecNao">Voltar</button></span>`
        : falta.length ? `<button type="button" class="btn sm pri" id="fValidar">${I.ok || '✓'} Validar as fotos</button><button type="button" class="btn sm" id="fRecusar">✕ Não validar</button>` : '<button type="button" class="btn sm ghost" id="fDesval">Desfazer</button>';
    el.innerHTML = (at ? linhaVal('Atividades · supervisor', at) : '') + (vf ? linhaVal('Fotos · técnico de processo', vf, bt) : '');
    el.hidden = !el.innerHTML;
  };
  const apagaveis = () => lista.filter(x => podeApagarFoto(doc, x));
  const celula = (x, j) => {
    const st = statusFoto(x); const pode = sel && podeApagarFoto(doc, x); const marcada = sel && sel.has(x.id);
    const selo = st === 'banco' && !isAdmin() ? '' : `<span class="fstat ${st}">${esc(STATUS[st].c)}</span>`;
    const rot = sel ? (pode ? `${marcada ? 'Desmarcar' : 'Marcar'} a foto ${j + 1} para apagar` : `A foto ${j + 1} não pode ser apagada`) : `Abrir a foto ${j + 1}${FASES_FOTO[x.fase] ? ` (${FASES_FOTO[x.fase].toLowerCase()})` : ''} (${STATUS[st].t})`;
    return `<button type="button" class="fs-foto${st === 'arquivada' ? ' arq' : ''}${sel && !pode ? ' bloq' : ''}${marcada ? ' marcada' : ''}" data-fid="${esc(x.id)}" aria-label="${esc(rot)}"${sel ? ` aria-pressed="${!!marcada}"` : ''} title="${esc(STATUS[st].d)}">${x.thumb ? `<img src="${x.thumb}" alt="">` : '<span class="muted">Ver</span>'}${FASES_FOTO[x.fase] ? `<span class="ffase ${x.fase}">${FASES_FOTO[x.fase]}</span>` : ''}${selo}${sel && pode ? `<span class="fs-chk" aria-hidden="true">${marcada ? '✓' : ''}</span>` : ''}</button>`;
  };
  const desenharFotos = () => {
    const v = $('fVer'); if (!v) return;
    if (!lista.length) { v.innerHTML = `<p class="muted small m0">${n ? 'As fotos ainda não chegaram a este aparelho (sem sinal) ou estão na lixeira da administração.' : (local ? 'Nenhuma foto neste local.' : 'Nenhuma foto nesta atividade.')}</p>`; return; }
    const grupos = [['antes', 'Antes'], ['depois', 'Depois'], ['', lista.some(x => FASES_FOTO[x.fase]) ? 'Outras fotos' : 'Fotos']].map(([f, t]) => [t, lista.filter(x => (FASES_FOTO[x.fase] ? x.fase : '') === f)]).filter(([, l]) => l.length);
    v.innerHTML = grupos.map(([t, l]) => `<section class="fs-sec"><h4>${esc(t)} <span class="muted">(${l.length})</span></h4><div class="fs-grade">${l.map(x => celula(x, lista.indexOf(x))).join('')}</div></section>`).join('');
    const bS = $('fSel'); if (bS) bS.hidden = !!sel || !apagaveis().length;
    const bar = $('fApagar'); const ac = $('fAcoes');
    if (sel) { bar.hidden = false; ac.hidden = true;
      bar.innerHTML = `<span class="small"><b>${sel.size}</b> ${sel.size === 1 ? 'foto marcada' : 'fotos marcadas'} · toque nas fotos para marcar</span><span class="sp"></span><button type="button" class="btn sm" data-todas>${sel.size === apagaveis().length ? 'Desmarcar todas' : 'Marcar todas'}</button><button type="button" class="btn sm danger" data-apagar${sel.size ? '' : ' disabled'}>${I.lixo} Apagar${sel.size ? ` ${sel.size}` : ''}</button><button type="button" class="btn sm" data-nao>Cancelar</button>`;
    } else { bar.hidden = true; ac.hidden = false; }
  };
  $('scrim').onclick = e => {
    e.stopPropagation();
    if (e.target.id === 'scrim' || e.target.closest('[data-close]')) return fechar();
    if (e.target.closest('#fRecusar')) { recusando = true; desenharVal(); const m = $('fMot'); if (m) m.focus(); return; }
    if (e.target.closest('#fRecNao')) { recusando = false; desenharVal(); return; }
    if (e.target.closest('#fRecOk')) {
      if (!validaFotos(doc.area)) return; const mot = String(($('fMot') || {}).value || '').trim();
      if (!mot) { toast('Escreva o motivo para não validar'); const m = $('fMot'); if (m) m.focus(); return; }
      const pids = comFoto().filter(pid => !valFotosDe(doc, pid, k)); if (!pids.length) return;
      validarFotos(doc, pids, k, false, { s: 'R', mot }); recusando = false;
      DB.log(`${nome} · ${DAYS[k]} ${ddmm(dt)} → fotos não validadas pelo técnico de processo: ${mot}`, 'operacao');
      toast('Fotos marcadas como não validadas: ficam fora do relatório'); desenharVal(); render(); return;
    }
    if (e.target.closest('#fValidar') || e.target.closest('#fDesval')) {
      if (!validaFotos(doc.area)) return; const des = !!e.target.closest('#fDesval');
      const pids = comFoto().filter(pid => des === !!valFotosDe(doc, pid, k)); if (!pids.length) return;
      validarFotos(doc, pids, k, des); DB.log(`${nome} · ${DAYS[k]} ${ddmm(dt)} → fotos ${des ? 'voltaram a aguardar a validação' : 'validadas pelo técnico de processo'}`, 'operacao');
      toast(des ? 'Validação das fotos desfeita' : 'Fotos validadas'); desenharVal(); render(); return;
    }
    const f = e.target.closest('[data-fid]');
    if (f) {
      const x = lista.find(y => y.id === f.dataset.fid); if (!x) return;
      if (sel) { if (!podeApagarFoto(doc, x)) return; if (sel.has(x.id)) sel.delete(x.id); else sel.add(x.id); desenharFotos(); return; }
      const st = statusFoto(x); const fase = FASES_FOTO[x.fase] ? `Foto do ${x.fase}` : 'Foto da atividade'; const leg = `${FASES_FOTO[x.fase] ? `${FASES_FOTO[x.fase]} · ` : ''}${title(x.porNome || '')} · ${x.at ? x.at.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : ''}${(x.refs || []).length > 1 ? ` · vale para ${x.refs.length} atividades` : ''}`;
      // arquivada fora do banco: só a miniatura (a foto completa está no .zip do lote)
      if (st === 'arquivada') verFotoGrande(async () => x.thumb, x.thumb, `${fase} (miniatura)`, `${leg} · ${STATUS.arquivada.t}${x.exportLote ? ` (lote ${x.exportLote})` : ''}: aparece só a miniatura`);
      else verFotoGrande(() => DB.abrirEvidencia(x.id, conj), x.thumb, fase, `${leg}${st === 'exportada' ? ` · ${STATUS.exportada.t}${x.exportLote ? ` (lote ${x.exportLote})` : ''}` : ''}`);
      return;
    }
    if (e.target.closest('#fJuntar')) { fechar(); juntarFotos(doc, local ? is : is.filter(j => 'RNE'.includes(doc.d[j][k])), k, local); return; }
    if (e.target.closest('#fSel')) { sel = new Set(); desenharFotos(); return; }
    if (e.target.closest('[data-nao]')) { sel = null; desenharFotos(); return; }
    if (e.target.closest('[data-todas]')) { const ap = apagaveis(); sel = sel.size === ap.length ? new Set() : new Set(ap.map(x => x.id)); desenharFotos(); return; }
    if (e.target.closest('[data-apagar]') && sel && sel.size) {
      const varias = lista.filter(x => sel.has(x.id) && (x.refs || []).length > 1).length;
      $('fApagar').innerHTML = `<span class="small"><b>Apagar ${sel.size === 1 ? 'a foto marcada' : `as ${sel.size} fotos marcadas`}?</b> ${sel.size === 1 ? 'Ela sai' : 'Elas saem'} do sistema e não dá para desfazer.${varias ? ' Foto que vale para várias atividades sai de todas.' : ''}</span><span class="sp"></span><button class="btn sm perigo" type="button" data-sim>${I.lixo} Sim, apagar</button><button class="btn sm" type="button" data-voltar>Voltar</button>`;
      return;
    }
    if (e.target.closest('[data-voltar]')) { desenharFotos(); return; }
    const sim = e.target.closest('[data-sim]');
    if (sim && sel) {
      const alvo = lista.filter(x => sel.has(x.id)); sim.disabled = true; sim.textContent = 'Apagando…';
      (async () => {
        let ok = 0;
        for (const x of alvo) { try { await DB.apagarFotoAtividade(x, conj); ok++; } catch { /* conta abaixo */ } }
        if (ok) DB.log(`${nome} · ${DAYS[k]} ${ddmm(dt)} → ${ok} foto${ok > 1 ? 's' : ''} apagada${ok > 1 ? 's' : ''}`, 'operacao');
        toast(ok === alvo.length ? (ok > 1 ? `${ok} fotos apagadas` : 'Foto apagada') : `Apagadas ${ok} de ${alvo.length}. Confira o sinal e tente de novo.`);
        fechar(); render();
      })();
    }
  };
  desenharVal();
  try {
    const vistos = new Set(); lista = [];
    // Economia de leituras (28/12/2026): pergunta ao banco só pelas atividades que o contador da semana diz ter foto
    // (antes eram 2 consultas por atividade do local, mesmo sem foto nenhuma). Sem contador nenhum, pergunta por todas.
    const temCont = !!(doc.ft || doc.ev);
    const pedir = temCont ? is.filter(j => fotosDaCel(doc, doc.ids[j], k) > 0) : is;
    const antigo = j => !temCont || !!(doc.ev && doc.ev[doc.ids[j] + '|' + k]);
    for (const l of await Promise.all(pedir.map(j => DB.listarFotosCel(doc.id, doc.ids[j], k, conj, antigo(j))))) for (const x of l) if (!vistos.has(x.id)) { vistos.add(x.id); lista.push(x); }
    lista.sort(ordemFotos);
    if (!$('fVer')) return;
    desenharFotos(); desenharVal();
    const nA = lista.filter(x => x.fase === 'antes').length; const nD = lista.filter(x => x.fase === 'depois').length; const nO = lista.length - nA - nD;
    const fN = $('fN'); if (fN && lista.length) fN.textContent = ` · ${lista.length} foto${lista.length > 1 ? 's' : ''}${nA || nD ? `: ${[nA && `${nA} de antes`, nD && `${nD} de depois`, nO && `${nO} sem fase`].filter(Boolean).join(', ').replace(/, ([^,]*)$/, ' e $1')}` : ''}`;
    const comp = lista.filter(x => (x.refs || []).length > 1).length;
    const arq = lista.filter(x => statusFoto(x) === 'arquivada').length;
    $('fVerInfo').textContent = lista.length ? `Toque numa foto para ver em tela cheia.${comp ? ` ${comp === 1 ? 'Uma foto vale' : `${comp} fotos valem`} para várias atividades${local ? ' do local' : ' da rota'}.` : ''}${arq ? ` ${arq === 1 ? 'Uma foto foi arquivada' : `${arq} fotos foram arquivadas`} fora do banco (fica a miniatura).` : ''}` : '';
  } catch { const v = $('fVer'); if (v) v.innerHTML = '<p class="muted small m0">Sem sinal: não deu para carregar as fotos agora.</p>'; }
}
// Juntar fotos a um apontamento já feito (ex.: realizada antes da regra, ou foto que faltou).
function juntarFotos(doc, is, k, local) {
  if (!is.length) return;
  const i = is[0]; const cfg = cfgF(); const tem = Math.max(0, ...is.map(j => fotosDaCel(doc, doc.ids[j], k))); const sit = local ? 'R' : doc.d[i][k];
  const nome = local || (PL.get(doc.ids[i]) || {}).ativ || '';
  passoFotos({ titulo: 'Adicionar foto', sub: `<b>${esc(nome)}</b><br>${DAYS[k]} ${ddmm(diasDe(doc)[k])}`, cfg: { obrig: true, min: Math.max(tem + 1, cfg.min), max: cfg.max }, tem, rotuloOk: 'Salvar as fotos', lote: is.length > 1 ? is.length : 0, fase: true,
    aoConfirmar: imgs => { if (!canEdit(doc.area)) return toast('Seu perfil não pode apontar nesta área'); gravarApont(doc, [], montarFotos(doc, k, is, imgs, sit)); DB.log(`${nome || doc.ids[i]} · ${DAYS[k]} ${ddmm(diasDe(doc)[k])} → ${imgs.length} foto${imgs.length > 1 ? 's' : ''} anexada${imgs.length > 1 ? 's' : ''}`, 'operacao'); toast(imgs.length > 1 ? `${imgs.length} fotos salvas` : 'Foto salva'); render(); } });
}
// Fotos da atividade na semana (Programação): abre o primeiro dia com foto; os outros dias ficam no seletor.
acoes.verFotosSem = (t, d) => {
  const p = String(d.k).split('|'); const i = +p.pop(); const doc = DB.cache.semanas[p.join('|')]; if (!doc) return;
  const ks = DAYS.map((_, k) => k).filter(k => fotosDaCel(doc, doc.ids[i], k) > 0);
  if (ks.length === 1) return verFotosCel(doc, i, ks[0]);
  sheet((PL.get(doc.ids[i]) || {}).ativ || 'Fotos', 'Fotos da semana · escolha o dia', ks.map(k => { const n = fotosDaCel(doc, doc.ids[i], k); return { t: `${DAYS[k]} ${ddmm(diasDe(doc)[k])}`, d: `${n} foto${n > 1 ? 's' : ''}`, k }; }), o => verFotosCel(doc, i, o.k));
};
export const fotosSemana = (doc, i) => DAYS.reduce((n, _, k) => n + fotosDaCel(doc, doc.ids[i], k), 0);

/* ---------------- indicadores ---------------- */
// Atividades com foto no período (Painel de Atividades): realizadas/extras desde a regra.
export const indicadorFotos = (docs, areas) => resumoFotos(docs, { areas, hoje: TODAY, cfg: cfgF() });

/* ---------------- Administração › Fotos das atividades ---------------- */
const rascF = () => { if (!UI.fotoR) { const c = cfgF(); UI.fotoR = { ...c, situacoes: [...c.situacoes] }; } return UI.fotoR; };
function lerForm() {
  const R = rascF(); const v = id => ($(id) || {});
  if ($('cfFtObrig')) R.obrig = v('cfFtObrig').checked;
  if ($('cfFtMin')) R.min = v('cfFtMin').value === '' ? NaN : Number(v('cfFtMin').value);
  if ($('cfFtMax')) R.max = v('cfFtMax').value === '' ? NaN : Number(v('cfFtMax').value);
  if ($('cfFtMaxOM')) R.maxOM = v('cfFtMaxOM').value === '' ? NaN : Number(v('cfFtMaxOM').value);
  if ($('cfFtMaxQZ')) R.maxQZ = v('cfFtMaxQZ').value === '' ? NaN : Number(v('cfFtMaxQZ').value);
  if ($('cfFtDesde')) R.desde = v('cfFtDesde').value || R.desde;
  R.situacoes = SITUACOES_FOTO.map(s => s[0]).filter(s => { const c = $('cfFtSit' + s); return c ? c.checked : R.situacoes.includes(s); });
  return R;
}
function textoEstimativa(R) {
  const lista = setsDe(ME).map(k => DB.dados(k).semanas || {});
  const e = estimativaFotos(lista, { hoje: TODAY, dias: 14, cfg: { ...R, min: Number.isInteger(R.min) ? R.min : 1 } });
  if (!R.obrig) return 'Com a foto opcional, o armazenamento depende de quanto as equipes fotografarem.';
  if (!e.apontDia) return 'Sem apontamentos nos últimos 14 dias para estimar.';
  const mb = e.mbDia >= 10 ? n0(Math.round(e.mbDia)) : e.mbDia.toFixed(1).replace('.', ',');
  return `~${n0(e.fotosDia)} fotos/dia × ~${e.kbFoto} KB ≈ ${mb} MB/dia; o plano gratuito tem 1 GB${e.diasAte1GB != null ? ` (enche em ~${n0(e.diasAte1GB)} dias sem exportar e limpar)` : ''}. Média de ${n0(e.apontDia)} apontamentos/dia nos últimos 14 dias (${setsDe(ME).map(k => SETS[k].curto).join(' + ')}); com “Marcar restantes” uma foto vale para a rota toda e o uso cai.`;
}
export function vCfFotos() {
  if (!isAdmin()) return '<div class="card"><div class="empty">Só o administrador altera a configuração das fotos.</div></div>';
  const R = rascF(); const salvo = cfgF(); const raw = DB.cache.fotosCfg;
  const mudou = JSON.stringify([R.obrig, R.min, R.max, R.maxQZ, R.maxOM, R.situacoes, R.desde]) !== JSON.stringify([salvo.obrig, salvo.min, salvo.max, salvo.maxQZ, salvo.maxOM, salvo.situacoes, salvo.desde]);
  const erro = validarCfgFotos(R);
  return `<div class="card" id="cfFotos"><header><h2>Fotos das atividades</h2><p>Foto tirada no Apontar para comprovar a atividade. Vale para Pátio e Bateria.</p></header><div class="body stackcol">
    <label class="mchip"><input type="checkbox" id="cfFtObrig" ${R.obrig ? 'checked' : ''}><span><b>Foto obrigatória</b> ao apontar nas situações marcadas abaixo</span></label>
    <div class="form cffotos">
      <label class="sel"><span>Mínimo de fotos</span><input class="in num" type="number" id="cfFtMin" min="${R.obrig ? 1 : 0}" max="${MAX_FOTOS}" step="1" value="${Number.isFinite(R.min) ? R.min : ''}"></label>
      <label class="sel"><span>Contar "sem foto" a partir de</span><input class="in" type="date" id="cfFtDesde" value="${esc(R.desde)}"></label>
    </div>
    <fieldset class="cfsit"><legend>Quantidade máxima de fotos por tela</legend><div class="form cffotos">
      <label class="sel"><span>Atividades (Apontar)</span><input class="in num" type="number" id="cfFtMax" min="1" max="${MAX_FOTOS}" step="1" value="${Number.isFinite(R.max) ? R.max : ''}"></label>
      <label class="sel"><span>Queda zero</span><input class="in num" type="number" id="cfFtMaxQZ" min="1" max="${MAX_FOTOS}" step="1" value="${Number.isFinite(R.maxQZ) ? R.maxQZ : ''}"></label>
      <label class="sel"><span>OMs (solicitação do líder)</span><input class="in num" type="number" id="cfFtMaxOM" min="1" max="${MAX_FOTOS}" step="1" value="${Number.isFinite(R.maxOM) ? R.maxOM : ''}"></label>
    </div><p class="muted small m0">De 1 a ${MAX_FOTOS} fotos em cada tela. Na queda zero e nas OMs a foto é sempre opcional.</p></fieldset>
    <fieldset class="cfsit"><legend>Situações que exigem foto</legend>${SITUACOES_FOTO.map(([s, t]) => `<label class="mchip"><input type="checkbox" id="cfFtSit${s}" ${R.situacoes.includes(s) ? 'checked' : ''}><span>${esc(t)}</span></label>`).join('')}</fieldset>
    <p class="err m0" id="cfFtErr" role="alert"${erro ? '' : ' hidden'}>${esc(erro)}</p>
    <div class="cfest"><b>Efeito previsto no armazenamento</b><p class="m0 small" id="cfFtEst">${esc(textoEstimativa(R))}</p></div>
    <p class="muted small m0">As atividades apontadas antes da regra não pedem foto (aparecem com “sem foto” discreto). Uma foto pode valer para várias atividades do mesmo dia e rota (“Marcar restantes”). ${raw && raw.por ? `Última alteração: ${esc(title(raw.por))}.` : 'Ainda no padrão do sistema (obrigatória, 1 a 10 fotos nas atividades e até 2 na queda zero e nas OMs, Realizada e Extra).'}</p>
    <div class="row-gap"><button class="btn pri" data-act="cfFotosSalvar" ${mudou && !erro ? '' : 'disabled'}>Salvar</button>${mudou ? '<button class="btn" data-act="cfFotosDesfazer">Desfazer</button>' : ''}<button class="btn ghost" data-act="cfFotosPadrao">Voltar ao padrão</button></div>
  </div></div>`;
}
// Atualiza só o erro, a estimativa e os botões enquanto digita (sem redesenhar a tela inteira).
function aoMexer(e) {
  if (!e.target.closest || !e.target.closest('#cfFotos')) return;
  const R = lerForm(); const er = validarCfgFotos(R); const p = $('cfFtErr'); if (p) { p.textContent = er; p.hidden = !er; }
  const est = $('cfFtEst'); if (est) est.textContent = textoEstimativa(R);
  const mn = $('cfFtMin'); if (mn) mn.min = R.obrig ? 1 : 0;
  const s = cfgF(); const mudou = JSON.stringify([R.obrig, R.min, R.max, R.maxQZ, R.maxOM, R.situacoes, R.desde]) !== JSON.stringify([s.obrig, s.min, s.max, s.maxQZ, s.maxOM, s.situacoes, s.desde]);
  const b = document.querySelector('[data-act="cfFotosSalvar"]'); if (b) b.disabled = !mudou || !!er;
}
document.addEventListener('input', aoMexer); document.addEventListener('change', aoMexer);
acoes.cfFotosSalvar = async () => {
  if (!isAdmin()) return toast('Só o administrador altera a configuração das fotos');
  const R = lerForm(); const er = validarCfgFotos(R); if (er) return toast(er);
  await DB.salvarCfgFotos(R);
  DB.log(`Fotos das atividades: ${R.obrig ? `obrigatória, ${R.min} a ${R.max} fotos (${R.situacoes.map(s => SITUACOES_FOTO.find(x => x[0] === s)[1]).join(', ')})` : `opcional, até ${R.max} fotos`} · queda zero até ${R.maxQZ} · OMs até ${R.maxOM}`, 'administracao');
  UI.fotoR = null; toast('Configuração das fotos salva'); render();
};
acoes.cfFotosDesfazer = () => { UI.fotoR = null; render(); };
acoes.cfFotosPadrao = () => { UI.fotoR = { ...cfgFotos(null), desde: cfgF().desde || FOTOS_DESDE_PADRAO }; render(); toast('Padrão carregado. Salve para aplicar'); };
