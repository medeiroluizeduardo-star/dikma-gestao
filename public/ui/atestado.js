// Dikma Gestão — formulário do atestado (Operação › Escala do dia e RH › Atestados). Contas em contas/atestados.js;
// banco em nucleo/data.js › atSalvar (atestados + atestadosFoto num lote só, sem esperar o sinal).
// Foto no mesmo padrão das fotos das atividades (ui/fotos.js › reduzirFotoAtividade: JPEG 1280 px, ~150 KB, miniatura
// de 240 px), mas guardada à parte: nunca entra no arquivo de fotos, no relatório fotográfico nem no PowerPoint.
// Dado de saúde (LGPD): os detalhes e a foto ficam só com o RH · Administrativo, o administrador e quem lançou.
// PDF (02/12): também dá para juntar o atestado em PDF (até 4 MB), no lugar de uma foto; vai partido no banco
// (contas/atestados.js › partirPdf) e volta inteiro ao abrir ou baixar (agruparArquivos).
import { TIPOS_AT, TIPOS_DECL, ehDecl, LIM, PDF, conferirAt, conferirPdf, partirPdf, agruparArquivos, ehPdf, fimDe } from '../contas/atestados.js';
import { reduzirFotoAtividade, verFotoGrande } from './fotos.js';
import { formSheet, toast } from './janelas.js';
import { DB, TODAY, esc, title } from '../nucleo/base.js';
import { ME } from '../nucleo/estado.js';
import { I } from './icones.js';
import { dBR } from '../contas/formato.js';

const $ = id => /** @type {any} */ (document.getElementById(id));
export const AVISO_LGPD = 'Atestado é dado de saúde. Os detalhes, a foto e o PDF ficam só com o RH, o administrador e quem lançou. Não escreva o CID nem a doença.';

// Registra quem abriu a foto (mesmo registro das fichas: Administração › LGPD › Quem abriu).
export function registrarVista(a) { if (DB.acessoFicha) DB.acessoFicha(String(a.mat || ('c:' + (a.cid || a.id))), a.nome || '', 'atestado'); }

// Abre a foto completa de um atestado (i = posição). rh = quem é do RH lê todas; os outros, as que eles puseram.
export async function abrirFotoAt(a, i, rh) {
  const mini = (a.minis || [])[i] || '';
  if (ehPdf(mini)) { abrirPdfAt(a, i, rh); return; }
  registrarVista(a);
  verFotoGrande(async () => { const g = agruparArquivos(await DB.atFotos(a.id, rh))[i]; return g && !g.pdf ? g.dados : null; }, mini, 'Foto do atestado', `${title(a.nome || '')} · ${dBR(a.ini)}`);
}
const nomeBase = a => `atestado_${String(a.nome || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'colaborador'}_${a.ini || TODAY}`;
// data:...;base64 → Blob (o PDF pode ter alguns MB; link de blob funciona melhor que data: no celular).
function blobDe(dados) {
  const [cab, b64] = String(dados).split(','); const bin = atob(b64 || ''); const u = new Uint8Array(bin.length);
  for (let k = 0; k < bin.length; k++) u[k] = bin.charCodeAt(k);
  return new Blob([u], { type: (cab.match(/^data:([^;]+)/) || [])[1] || 'application/octet-stream' });
}
function salvarArq(dados, nome) {
  const url = URL.createObjectURL(blobDe(dados)); const el = document.createElement('a');
  el.href = url; el.download = nome; document.body.appendChild(el); el.click(); el.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
// Abre o PDF: o aparelho mostra no leitor de PDF dele (baixa o arquivo). Registra como "abriu" (LGPD).
export async function abrirPdfAt(a, i, rh) {
  toast('Abrindo o PDF…');
  let g = null;
  try { g = agruparArquivos(await DB.atFotos(a.id, rh))[i]; } catch (e) { toast(e && e.code === 'permission-denied' ? 'Sem permissão para abrir este atestado' : 'Não foi possível abrir agora'); return; }
  if (!g || !g.pdf || !g.dados) { toast('O PDF ainda não chegou inteiro. Tente de novo em instantes.'); return; }
  registrarVista(a);
  salvarArq(g.dados, `${nomeBase(a)}.pdf`);
  DB.log(`Atestado aberto (PDF): ${title(a.nome || '')} · ${dBR(a.ini)}`, rh ? 'rh' : 'operacao');
}

// Baixa as fotos (JPEG, como foram guardadas) e os PDFs do atestado. Só quem pode ver a foto consegue (regras do banco);
// fica registrado como "abriu" (Administração › LGPD › Quem abriu) e no histórico, sem o tipo nem a observação.
export async function baixarAtestado(a, rh) {
  let l = [];
  try { l = await DB.atFotos(a.id, rh); } catch (e) { toast(e && e.code === 'permission-denied' ? 'Sem permissão para baixar este atestado' : 'Não foi possível baixar agora'); return; }
  const gs = agruparArquivos(l).filter(g => g.dados);
  if (!gs.length) { toast('Este atestado está sem foto nem PDF'); return; }
  registrarVista(a);
  const base = nomeBase(a);
  gs.forEach((g, i) => setTimeout(() => salvarArq(g.dados, `${base}${gs.length > 1 ? '_' + (i + 1) : ''}.${g.pdf ? 'pdf' : 'jpg'}`), i * 400));
  DB.log(`Atestado baixado: ${title(a.nome || '')} · ${dBR(a.ini)}`, rh ? 'rh' : 'operacao');
  toast(gs.length > 1 ? `Baixando os ${gs.length} arquivos do atestado` : gs[0].pdf ? 'Baixando o PDF do atestado' : 'Baixando a foto do atestado');
}

// o = { c: { id, area, nome, mat }, conj, dt (1º dia sugerido), atual (atestado já lançado ou null), titulo,
//       decl (true = só os tipos de declaração: atraso/saída com declaração), dias (sugestão de quantos dias),
//       rh (quem lança é do RH: o atestado novo já fica conferido), aoSalvar(at, dias, diasAntes) depois de gravar, aoCancelar() }
export function abrirAtestado(o) {
  const a = o.atual || null; const c = o.c;
  const soDecl = !!o.decl;
  const tipos = soDecl ? TIPOS_DECL : TIPOS_AT;
  const x = a || { tipo: tipos[0], ini: o.dt || TODAY, emis: o.dt || TODAY, dias: Math.max(1, Math.min(LIM.diasMax, Math.round(+o.dias || 1))), horas: null, obs: '', minis: [], nf: 0 };
  const nomeDoc = () => (ehDecl($('atTipo') ? $('atTipo').value : x.tipo) ? 'declaração' : 'atestado');
  const tem = (a && a.nf) || 0; const cabe = Math.max(0, LIM.fotos - tem);
  const novas = []; let ocupado = 0;
  const html = `<div class="p-form at-form">
    <p class="aviso small m0" role="note">${esc(AVISO_LGPD)}</p>
    <label class="sel"><span>Tipo</span><select class="in" id="atTipo">${tipos.map(t => `<option ${t === x.tipo ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>
    <div class="row2"><label class="sel"><span class="at-ini-rot">${ehDecl(x.tipo) ? 'Dia' : 'Primeiro dia'}</span><input class="in" type="date" id="atIni" value="${esc(x.ini)}"></label>
      <label class="sel"><span>Data de emissão</span><input class="in" type="date" id="atEmis" value="${esc(x.emis || x.ini)}" max="${TODAY}"></label></div>
    <div class="row2"><label class="sel at-dias"><span>Quantos dias</span><input class="in" type="number" id="atDias" min="1" max="${LIM.diasMax}" inputmode="numeric" value="${esc(x.dias || 1)}"></label>
      <label class="sel at-horas"><span>Horas fora (declaração)</span><input class="in" type="text" id="atHoras" inputmode="decimal" placeholder="Ex.: 3 ou 2,5" value="${x.horas != null ? esc(String(x.horas).replace('.', ',')) : ''}"></label></div>
    <p class="muted small m0" id="atAte" aria-live="polite"></p>
    <label class="sel"><span>Observação (opcional · sem CID e sem a doença)</span><textarea class="in" id="atObs" rows="2" maxlength="${LIM.obs}" placeholder="Ex.: entregou a cópia, o original fica com o RH">${esc(x.obs || '')}</textarea></label>
    <div class="at-fotos"><span class="ag-rot">Foto ou PDF do documento${cabe ? ` (até ${LIM.fotos})` : ''}</span>
      <div class="sgfotos" id="atLista"></div>
      ${cabe ? `<div class="row-gap"><label class="btn" for="atIn" id="atAdd">${I.cam} Tirar foto</label><label class="btn ghost sm" for="atInG">Da galeria</label><label class="btn ghost sm" for="atInP" id="atAddP">${I.file} Arquivo PDF</label><span class="muted small" id="atProc" aria-live="polite"></span></div>
      <input type="file" id="atIn" accept="image/*" capture="environment" hidden><input type="file" id="atInG" accept="image/*" multiple hidden><input type="file" id="atInP" accept="application/pdf,.pdf" hidden>` : '<p class="muted small m0">Já tem o máximo de arquivos. Para trocar, apague um no atestado.</p>'}
      <p class="muted small m0">A foto é reduzida no aparelho; o PDF vai como está (até 4 MB). Sobem com o atestado; sem sinal, sobem quando a conexão voltar. Ficam fora do arquivo e dos relatórios de fotos.</p></div>
  </div>`;
  const sub = `${esc(title(c.nome))}${a ? ` · ${a.st === 'recusado' ? 'recusado pelo RH: corrija e salve de novo' : 'editar'}` : ''}`;
  const nd = ehDecl(x.tipo) ? 'declaração' : 'atestado';
  formSheet(o.titulo || (a ? (nd === 'declaração' ? 'Declaração' : 'Atestado') : `Lançar ${nd}`), sub, html, a ? 'Salvar' : `Lançar ${nd}`, async () => {
    if (ocupado) throw new Error('Espere o arquivo terminar de preparar.');
    const r = conferirAt({ tipo: $('atTipo').value, ini: $('atIni').value, emis: $('atEmis').value, dias: $('atDias').value, horas: $('atHoras').value, obs: $('atObs').value }, TODAY);
    if (!r.ok) throw new Error(r.erro);
    const it = r.item;
    const minis = [...((a && a.minis) || []), ...novas.map(f => f.thumb)].slice(0, LIM.fotos);
    const dados = { ...it, nf: minis.length, minis };
    const id = a ? a.id : DB.atNovoId();
    const fotos = novas.flatMap((f, i) => f.pdf ? f.partes.map(p => ({ ...p, ordem: tem + i, arq: f.arq })) : [{ dados: f.dados, ordem: tem + i }]);
    const nPdf = novas.filter(f => f.pdf).length, nFoto = novas.length - nPdf;
    if (a) { if (a.st === 'recusado') Object.assign(dados, { st: 'conferir', motRec: '' }); }
    else Object.assign(dados, { conj: o.conj, area: c.area, cid: String(c.id || ''), mat: String(c.mat || ''), nome: String(c.nome || '').slice(0, LIM.nome), diaLanc: TODAY });
    const diasAntes = a ? { ini: a.ini, dias: a.dias } : null;
    const erro = e => toast(e && e.code === 'permission-denied' ? 'Sem permissão para gravar este atestado' : 'Não foi possível salvar o atestado agora');
    DB.atSalvar(id, dados, !a, fotos).catch(erro);
    // Lançado pelo RH (Atestados e declarações): já fica conferido, sem passar pela conferência.
    const conf = !a && o.rh && ME ? { st: 'conferido', motRec: '', orig: false, confPor: ME.uid, confNome: ME.nome || ME.login || '', confEm: new Date().toISOString() } : null;
    if (conf) { DB.atSalvar(id, conf).catch(erro); Object.assign(dados, conf); }
    DB.log(`${nomeDoc() === 'declaração' ? 'Declaração' : 'Atestado'} ${a ? 'alterad' + (nomeDoc() === 'declaração' ? 'a' : 'o') : 'lançad' + (nomeDoc() === 'declaração' ? 'a' : 'o')}: ${title(c.nome)} · ${dBR(it.ini)}${it.dias > 1 ? ` a ${dBR(it.fim)}` : ''}${nFoto ? ` · ${nFoto} foto${nFoto > 1 ? 's' : ''}` : ''}${nPdf ? ' · PDF' : ''}`, 'operacao'); // sem tipo nem observação (todos do módulo leem o histórico)
    if (!minis.length) toast(`${nomeDoc() === 'declaração' ? 'Declaração lançada' : 'Atestado lançado'} sem foto · junte a foto ou o PDF depois em Atestados e declarações`);
    if (o.aoSalvar) o.aoSalvar({ ...(a || {}), id, ...dados }, it, diasAntes);
  }, { cancelarTxt: 'Cancelar', aoCancelar: o.aoCancelar });
  const ajusta = () => {
    const decl = ehDecl($('atTipo').value); const f = document.querySelector('.at-form'); if (!f) return;
    /** @type {any} */ (f.querySelector('.at-dias')).hidden = decl; /** @type {any} */ (f.querySelector('.at-horas')).hidden = !decl;
    /** @type {any} */ (f.querySelector('.at-ini-rot')).textContent = decl ? 'Dia' : 'Primeiro dia';
    const ini = $('atIni').value; const n = Math.max(1, Math.min(LIM.diasMax, Math.round(+$('atDias').value || 1)));
    $('atAte').textContent = !ini ? '' : decl ? (soDecl ? `Declaração de ${dBR(ini)}, junto do atraso ou da saída antecipada.` : `Vale só para ${dBR(ini)} (lança AT neste dia).`) : n === 1 ? `AT só em ${dBR(ini)}.` : `AT de ${dBR(ini)} a ${dBR(fimDe(ini, n))} (${n} dias corridos), lançado sozinho na Escala do dia.`;
  };
  const pinta = () => {
    const box = $('atLista'); if (!box) return;
    const ant = ((a && a.minis) || []).map((m, i) => ehPdf(m) ? `<div class="sgfth"><span class="at-pdf" data-atver="${i}" tabindex="0" role="button" aria-label="Abrir o PDF ${i + 1} do atestado">${I.file}<b>PDF</b></span></div>` : `<div class="sgfth"><img src="${m}" alt="Foto ${i + 1} do atestado" data-atver="${i}" tabindex="0" role="button"></div>`);
    box.innerHTML = [...ant, ...novas.map((f, i) => `<div class="sgfth">${f.pdf ? `<span class="at-pdf" title="${esc(f.nome)}">${I.file}<b>PDF</b><small>${esc(f.tam)}</small></span>` : `<img src="${f.thumb}" alt="Foto nova ${i + 1}">`}<button type="button" class="btn sm ghost" data-atrm="${i}" aria-label="Tirar ${f.pdf ? 'o PDF novo' : 'a foto nova'} ${i + 1}">✕</button></div>`)].join('');
    const cheio = tem + novas.length >= LIM.fotos || ocupado > 0;
    for (const id of ['atIn', 'atInG', 'atInP']) { const b = $(id); if (b) b.disabled = cheio; }
    for (const id of ['atAdd', 'atAddP']) { const ad = $(id); if (ad) { ad.classList.toggle('dis', cheio); ad.setAttribute('aria-disabled', String(cheio)); } }
    const p = $('atProc'); if (p) p.textContent = ocupado ? 'Preparando…' : '';
  };
  const lerArq = async files => {
    for (const file of [...files]) {
      if (tem + novas.length + ocupado >= LIM.fotos) break;
      ocupado++; pinta();
      try { novas.push(await reduzirFotoAtividade(file)); } catch (e) { toast((e && e.message) || 'Não foi possível abrir esta imagem.'); }
      ocupado--; pinta();
    }
  };
  // PDF: confere tamanho e o começo do arquivo (%PDF), lê como base64 e parte para o banco.
  const lerPdf = async file => {
    if (!file || tem + novas.length + ocupado >= LIM.fotos) return;
    ocupado++; pinta();
    try {
      const erro = conferirPdf(file.size, await file.slice(0, 5).text());
      if (erro) throw new Error(erro);
      const url = await new Promise((ok, falha) => { const r = new FileReader(); r.onload = () => ok(String(r.result || '')); r.onerror = () => falha(new Error('Não foi possível ler o PDF.')); r.readAsDataURL(file); });
      const b64 = url.slice(url.indexOf(',') + 1);
      novas.push({ pdf: true, thumb: PDF.mini, nome: file.name || 'atestado.pdf', tam: `${Math.max(1, Math.round(file.size / 1024))} KB`, arq: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), partes: partirPdf(b64) });
    } catch (e) { toast((e && e.message) || 'Não foi possível abrir este PDF.'); }
    ocupado--; pinta();
  };
  for (const id of ['atIn', 'atInG']) { const el = $(id); if (el) el.addEventListener('change', e => { const t = /** @type {any} */ (e.target); lerArq(t.files || []); t.value = ''; }); }
  { const el = $('atInP'); if (el) el.addEventListener('change', e => { const t = /** @type {any} */ (e.target); lerPdf((t.files || [])[0]); t.value = ''; }); }
  const f = $('fSheet');
  if (f) f.addEventListener('click', e => {
    const t = /** @type {any} */ (e.target);
    const rm = t.closest('[data-atrm]'); if (rm) { novas.splice(+rm.dataset.atrm, 1); pinta(); return; }
    const v = t.closest('[data-atver]'); if (v && a) abrirFotoAt(a, +v.dataset.atver, !!o.rh);
  });
  for (const id of ['atTipo', 'atIni', 'atDias']) { const el = $(id); if (el) el.addEventListener('input', ajusta); }
  ajusta(); pinta();
}

// Ver ou corrigir a declaração presa a um atraso ou saída antecipada (jus.at), sem mexer nos códigos dos dias.
export function verDeclaracao(c, conj, jus, rh) {
  if (DB.atWatch) DB.atWatch(rh);
  const a = jus && jus.at ? ((DB.cache.atest && DB.cache.atest.d) || {})[jus.at] : null;
  if (!a) { toast(DB.cache.atest && DB.cache.atest.loaded ? 'Declaração não encontrada (pode ter sido apagada ou ser de outra pessoa)' : 'Carregando a declaração… toque de novo em instantes'); return; }
  abrirAtestado({ c, conj, dt: a.ini, atual: a, decl: true, rh, aoSalvar: () => toast('Declaração atualizada') });
}
