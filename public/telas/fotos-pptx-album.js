// Relatório fotográfico em PowerPoint — MODELO ÁLBUM (alternativa de 30/12/2026 ao modelo de um registro por página,
// telas/fotos-pptx-limpeza.js). Mesmos dados e as mesmas opções (atividades, melhorias, queda zero e OMs: modo igual);
// muda a organização, pensada para ler rápido e imprimir:
//   capa (dados à esquerda, mosaico de 4 fotos à direita) → "Como ler" com o sumário das seções → páginas com DOIS
//   registros cada (dados à esquerda, fotos Antes/Depois lado a lado à direita) → fechamento com o quadro por seção e
//   espaço para as assinaturas (Dikma e cliente).
// Menos páginas que o modelo atual (cerca de metade) e um arquivo mais leve, com as mesmas fotos.
import { MESES_L, AREA_S } from '../contas/cal.js';
import * as FA from '../contas/fotos-arquivo.js';
import { carregarBiblioteca } from './fotos-pptx.js';

const COR = { navy: '272662', laranja: 'F15A24', creme: 'F7ECDA', cremeClaro: 'FBF6EE', tinta: '16172E', cinza: '666880', linha: 'E4D9C6', branco: 'FFFFFF', verde: '1E8A4C', fundo: 'F5F6FA' };
const FONTE = 'Red Hat Display', FONTE_FORTE = 'Red Hat Display Heavy';
const W = 13.333, H = 7.5;
// O espaço de cada registro segue quantas fotos (validadas) ele tem: até 3 fotos = meia página (dois registros por
// página, fotos lado a lado); 4 a 8 = página inteira, fotos em grade; mais de 8 continua na página seguinte.
const MEIA_ATE = 3, INTEIRA_ATE = 8;
const DIAS_C = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const COR_MARCA = { Antes: COR.laranja, Durante: COR.navy, Depois: COR.verde };
const corta = (s, n) => { const t = String(s || ''); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
const nTxt = n => Number(n || 0).toLocaleString('pt-BR');
const pl = (n, um, varios) => `${nTxt(n)} ${n === 1 ? um : varios}`;
const nomeProprio = s => String(s || '').toLowerCase().replace(/(^|\s)(\S)/g, (m, a, b) => a + b.toUpperCase()).replace(/\b(De|Da|Do|Dos|Das|E)\b/g, w => w.toLowerCase());
const nomeArea = a => AREA_S[a] || nomeProprio(a);
const hora = v => { const t = FA.ms(v); if (!t) return ''; const d = new Date(t); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

// Páginas do álbum, na ordem dos registros e sem misturar seções: registros de até MEIA_ATE fotos vão de dois em dois;
// os maiores ganham a página inteira (partidos de INTEIRA_ATE em INTEIRA_ATE fotos).
export function paginasAlbum(secoes) {
  const out = [];
  secoes.forEach((rt, is) => {
    let meia = null;
    for (const g of rt.grupos) {
      const n = g.fotos.length;
      if (n <= MEIA_ATE) {
        const reg = { g, fotos: g.fotos, parte: null };
        if (meia) { meia.regs.push(reg); meia = null; } else { meia = { secao: is, regs: [reg] }; out.push(meia); }
        continue;
      }
      meia = null;
      const partes = Math.ceil(n / INTEIRA_ATE), por = Math.ceil(n / partes); // 11 fotos = 6 + 5, não 8 + 3
      for (let i = 0; i < partes; i++) out.push({ secao: is, inteira: true, regs: [{ g, fotos: g.fotos.slice(i * por, (i + 1) * por), parte: partes > 1 ? [i + 1, partes] : null }] });
    }
  });
  return out;
}
// Grade das fotos na caixa: lado a lado (meia página) ou 2 × 2, 3 × 2 e 4 × 2 (página inteira).
export function gradeAlbum(n, cx, inteira, gap = 0.12) {
  const cols = !inteira ? Math.max(1, n) : n <= 4 ? 2 : n <= 6 ? 3 : 4; const rows = !inteira ? 1 : Math.ceil(n / cols);
  const w = (cx.w - gap * (cols - 1)) / cols, h = (cx.h - gap * (rows - 1)) / rows;
  return Array.from({ length: n }, (_, i) => ({ x: cx.x + (i % cols) * (w + gap), y: cx.y + Math.floor(i / cols) * (h + gap), w, h }));
}

// o: as mesmas opções de gerarPptxLimpeza (grupos, capa, nomeConj, local, area, rota, de, ate, responsavel, img,
// carregarFoto, progresso, modo). Devolve o Blob do .pptx.
export async function gerarPptxAlbum(o) {
  await carregarBiblioteca();
  const ML = o.modo === 'melhorias', QZ = o.modo === 'qz', OM = o.modo === 'om', PA = ML || QZ || OM;
  const img = o.img || {}; const grupos = o.grupos || [];
  const secoes = FA.rotasDosRegistros(grupos);
  const nFotos = grupos.reduce((s, g) => s + g.fotos.length, 0);
  const nLocais = new Set(grupos.flatMap(g => String(g.local || '').split(' · ').filter(Boolean).map(l => g.area + '|' + l))).size;
  const assunto = ML ? 'Melhorias' : QZ ? 'Queda zero' : OM ? 'Solicitações de OM' : 'Limpeza industrial';
  const nomeSecao = rt => (PA ? nomeArea(rt.area) : `${rt.rota || 'Sem rota'} · ${nomeArea(rt.area)}`);
  const pptx = new globalThis.PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE'; pptx.author = o.responsavel || 'Dikma Gestão'; pptx.company = 'Dikma';
  pptx.title = `Relatório fotográfico (álbum) · ${assunto} · ${o.nomeConj}`; pptx.subject = `Período ${FA.dBR(o.de)} a ${FA.dBR(o.ate)}`;

  const txt = (s, t, x, y, w, h, op = {}) => s.addText(t, { x, y, w, h, fontFace: FONTE, fontSize: 12, color: COR.tinta, margin: 0, valign: 'middle', ...op });
  const ret = (s, x, y, w, h, cor, raio) => s.addShape(raio ? pptx.ShapeType.roundRect : pptx.ShapeType.rect, { x, y, w, h, fill: { color: cor }, line: { color: cor, width: 0 }, ...(raio ? { rectRadius: raio } : {}) });
  const foto = (s, dados, f, cx, alt, cortar) => {
    const pw = f.w || 4, ph = f.h || 3; const r = pw / ph, rc = cx.w / cx.h;
    if (cortar || Math.max(r, rc) / Math.min(r, rc) <= 1.35) { s.addImage({ data: dados, x: cx.x, y: cx.y, w: cx.w, h: cx.w / r, sizing: { type: 'cover', w: cx.w, h: cx.h }, altText: alt }); return; }
    ret(s, cx.x, cx.y, cx.w, cx.h, COR.cremeClaro);
    const e = FA.encaixar(pw, ph, cx); s.addImage({ data: dados, x: e.x, y: e.y, w: e.w, h: e.h, altText: alt });
  };
  let feitas = 0;
  const ler = async f => {
    o.progresso && o.progresso(feitas, nFotos, `Fotos ${Math.min(feitas + 1, nFotos)} de ${nFotos}`);
    let d = null; try { d = FA.statusFoto(f) === 'arquivada' ? f.thumb : await o.carregarFoto(f); } catch (e) { d = null; }
    return d || f.thumb || null;
  };
  const cache = new Map(); const lerUma = async f => { if (!cache.has(f.id)) cache.set(f.id, await ler(f)); return cache.get(f.id); };
  const depoisDe = g => g.fotos.find(f => FA.marcaDaFoto(f, g.fotos) === 'Depois') || g.fotos[g.fotos.length - 1];
  const paginas = [];
  const topo = (s, titulo, sub) => {
    ret(s, 0, 0, W, 0.62, COR.navy);
    if (img.logos) { ret(s, 0.3, 0.1, 2.0, 0.42, COR.branco, 0.05); s.addImage({ data: img.logos, x: 0.36, y: 0.13, w: 1.88, h: 1.88 * 164 / 765 }); }
    txt(s, titulo, 2.55, 0.06, W - 4.4, 0.5, { fontSize: 15, bold: true, color: COR.branco, fit: 'shrink' });
    if (sub) txt(s, sub, 2.55, 0.06, W - 4.4, 0.5, { fontSize: 11, color: COR.creme, align: 'right' });
    ret(s, 0, 0.62, W, 0.05, COR.laranja);
    paginas.push(s);
  };

  // ---- capa ----
  {
    const s = pptx.addSlide(); s.background = { color: COR.branco };
    ret(s, 0, 0, 5.6, H, COR.navy); ret(s, 5.6, 0, 0.07, H, COR.laranja);
    if (img.logos) { ret(s, 0.6, 0.55, 3.3, 0.8, COR.branco, 0.06); s.addImage({ data: img.logos, x: 0.7, y: 0.62, w: 3.1, h: 3.1 * 164 / 765 }); }
    txt(s, 'RELATÓRIO FOTOGRÁFICO', 0.6, 1.75, 4.7, 0.35, { fontSize: 13, bold: true, color: COR.laranja, charSpacing: 3 });
    txt(s, assunto, 0.6, 2.1, 4.7, 0.9, { fontFace: FONTE_FORTE, fontSize: 36, bold: true, color: COR.branco, fit: 'shrink' });
    txt(s, [o.local || o.nomeConj, o.area, o.rota].filter(Boolean).join(' · '), 0.6, 3.0, 4.7, 0.45, { fontSize: 15, color: COR.creme, fit: 'shrink' });
    txt(s, FA.periodoExtenso(o.de, o.ate), 0.6, 3.5, 4.7, 0.4, { fontSize: 15, bold: true, color: COR.laranja, fit: 'shrink' });
    const tres = [[nTxt(nFotos), PA ? (nFotos === 1 ? 'foto' : 'fotos') : (nFotos === 1 ? 'foto validada' : 'fotos validadas')], [nTxt(grupos.length), grupos.length === 1 ? 'registro' : 'registros'], [nTxt(nLocais), nLocais === 1 ? 'local' : 'locais']];
    tres.forEach(([v, t], j) => {
      ret(s, 0.6 + j * 1.6, 4.25, 1.45, 1.15, '33326F', 0.06);
      txt(s, v, 0.6 + j * 1.6, 4.32, 1.45, 0.65, { fontFace: FONTE_FORTE, fontSize: 26, bold: true, color: j === 0 ? COR.laranja : COR.branco, align: 'center' });
      txt(s, t, 0.6 + j * 1.6, 4.95, 1.45, 0.35, { fontSize: 11, color: COR.creme, align: 'center' });
    });
    txt(s, [{ text: 'Responsável: ', options: { bold: true } }, { text: nomeProprio(o.responsavel) || '—' }], 0.6, 5.85, 4.7, 0.35, { fontSize: 12, color: COR.branco, fit: 'shrink' });
    const g = o.geradoEm || new Date();
    txt(s, `Gerado em ${g.toLocaleDateString('pt-BR')} às ${g.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} · Dikma Gestão`, 0.6, 6.25, 4.7, 0.3, { fontSize: 9.5, color: 'B9BCD0' });
    // mosaico 2 × 2 com fotos de registros diferentes
    const cand = (o.capa || []).slice(0, 4); const passo = Math.max(1, Math.floor(grupos.length / 4));
    for (let i = 0; i < grupos.length && cand.length < 4; i += passo) { const f = depoisDe(grupos[i]); if (f && !cand.includes(f)) cand.push(f); }
    const mx = 5.67, mw = W - mx, gap = 0.06; const cw = (mw - gap) / 2, ch = (H - gap) / 2;
    const caixas = cand.length >= 4 ? [0, 1, 2, 3].map(i => ({ x: mx + (i % 2) * (cw + gap), y: Math.floor(i / 2) * (ch + gap), w: cw, h: ch }))
      : cand.length >= 2 ? [{ x: mx, y: 0, w: mw, h: ch }, { x: mx, y: ch + gap, w: mw, h: ch }] : [{ x: mx, y: 0, w: mw, h: H }];
    let pos = 0;
    for (const f of cand.slice(0, caixas.length)) { const d = await lerUma(f); if (d) { foto(s, d, f, caixas[pos], 'Foto do período', true); pos++; } }
    if (!pos) ret(s, mx, 0, mw, H, COR.creme);
  }

  // ---- Como ler + sumário ----
  {
    const s = pptx.addSlide(); s.background = { color: COR.branco };
    topo(s, 'Como ler este relatório', FA.periodoExtenso(o.de, o.ate));
    const passos = [
      ['1', 'O espaço segue as fotos.', `Até ${MEIA_ATE} fotos: dois registros por página. Com mais fotos${PA ? '' : ' validadas'}, o registro ganha a página inteira.`],
      ['2', 'À esquerda, os dados.', 'Data, local, o que foi feito e quem registrou.'],
      ['3', 'À direita, as fotos.', 'Etiqueta laranja = antes · verde = depois, com a hora da foto.'],
      ['4', 'No fim, o resumo e as assinaturas.', 'Quadro por seção e espaço para Dikma e cliente assinarem.']];
    passos.forEach(([n, t, d], i) => {
      const y = 1.1 + i * 1.3;
      ret(s, 0.6, y, 0.6, 0.6, COR.laranja, 0.3); txt(s, n, 0.6, y, 0.6, 0.6, { fontSize: 18, bold: true, color: COR.branco, align: 'center' });
      txt(s, [{ text: t, options: { bold: true, fontSize: 15, color: COR.navy, breakLine: true } }, { text: d, options: { fontSize: 12, color: COR.cinza } }], 1.4, y - 0.1, 4.6, 0.95, { valign: 'top', fit: 'shrink' });
    });
    // sumário: seções com registros, fotos, locais e a página onde começam
    const pags = paginasAlbum(secoes); const inicio = secoes.map((_, i) => pags.findIndex(p => p.secao === i) + 3);
    txt(s, 'SUMÁRIO', 6.6, 0.95, 6.1, 0.35, { fontSize: 12, bold: true, color: COR.laranja, charSpacing: 3 });
    const cab = ['Seção', 'Registros', 'Fotos', 'Página'].map(t => ({ text: t, options: { bold: true, color: COR.branco, fill: { color: COR.navy } } }));
    const linhas = secoes.slice(0, 14).map((rt, i) => [corta(nomeSecao(rt), 42), nTxt(rt.grupos.length), nTxt(rt.fotos), String(inicio[i])].map((t, j) => ({ text: t, options: { fill: { color: i % 2 ? COR.fundo : COR.branco }, align: j ? 'center' : 'left' } })));
    s.addTable([cab, ...linhas], { x: 6.6, y: 1.35, w: 6.1, colW: [3.4, 0.9, 0.8, 1.0], fontFace: FONTE, fontSize: 11, color: COR.tinta, border: { type: 'solid', pt: 0.5, color: COR.linha }, rowH: 0.36, margin: 0.06 });
    if (secoes.length > 14) txt(s, `e mais ${secoes.length - 14} seções`, 6.6, 1.35 + 15 * 0.36 + 0.1, 6.1, 0.3, { fontSize: 10, italic: true, color: COR.cinza });
    if (!grupos.length) txt(s, 'Nenhuma foto no período escolhido.', 6.6, 2.0, 6.1, 0.5, { fontSize: 16, color: COR.cinza });
  }

  // ---- páginas com dois registros ----
  const rotulo = (g) => (OM ? 'SERVIÇO DA OM' : ML ? 'MELHORIA' : QZ ? 'QUEDA E RECOLHIMENTO' : g.feitas.every(x => x.sit === 'E') ? 'ATIVIDADES EXTRAS' : 'O QUE FOI FEITO');
  for (const pg of paginasAlbum(secoes)) {
    const rt = secoes[pg.secao]; const s = pptx.addSlide(); s.background = { color: COR.branco };
    topo(s, nomeSecao(rt), `Seção ${pg.secao + 1} de ${secoes.length}`);
    for (let j = 0; j < pg.regs.length; j++) {
      const { g, fotos, parte } = pg.regs[j]; const y = 0.85 + j * 3.3, hh = pg.inteira ? H - 0.85 - 0.3 : 3.1;
      const dt = new Date(g.dia + 'T12:00:00');
      // cartão de dados
      ret(s, 0.4, y, 3.7, hh, COR.fundo, 0.05); ret(s, 0.4, y, 0.08, hh, COR.laranja);
      txt(s, String(dt.getDate()).padStart(2, '0'), 0.65, y + 0.12, 0.85, 0.7, { fontFace: FONTE_FORTE, fontSize: 32, bold: true, color: COR.navy });
      txt(s, [{ text: `${MESES_L[dt.getMonth()].slice(0, 3).toUpperCase()} ${dt.getFullYear()}`, options: { bold: true, color: COR.laranja, breakLine: true } }, { text: DIAS_C[dt.getDay()], options: { color: COR.cinza } }], 1.5, y + 0.17, 2.4, 0.6, { fontSize: 11, valign: 'middle' });
      const local = corta(g.local || g.rota || '—', 80) + (parte ? ` (parte ${parte[0]} de ${parte[1]})` : '');
      txt(s, [{ text: 'LOCAL', options: { fontSize: 9, bold: true, color: COR.laranja, charSpacing: 2, breakLine: true } }, { text: local, options: { fontSize: local.length > 40 ? 11 : 13, bold: true, color: COR.navy } }], 0.65, y + 0.9, 3.3, 0.75, { valign: 'top', fit: 'shrink' });
      const lista = g.feitas.map(x => x.ativ).filter(Boolean); const mostrar = lista.slice(0, pg.inteira ? 10 : 4);
      const itens = [...mostrar.map((t, k) => ({ text: corta(t, 60), options: { bullet: { code: QZ ? '25A0' : '2713' }, breakLine: k < mostrar.length - 1 || lista.length > mostrar.length || (PA && !!g.obs) } })),
        ...(lista.length > mostrar.length ? [{ text: `e mais ${lista.length - mostrar.length}`, options: { italic: true, breakLine: PA && !!g.obs } }] : []), ...(PA && g.obs ? [{ text: corta(g.obs, 110), options: { italic: true } }] : [])];
      txt(s, [{ text: rotulo(g), options: { fontSize: 9, bold: true, color: COR.laranja, charSpacing: 2, breakLine: true } }, ...itens.map(t => ({ ...t, options: { fontSize: 10.5, color: COR.tinta, ...t.options } }))], 0.65, y + 1.7, 3.3, hh - 2.15, { valign: 'top', fit: 'shrink', paraSpaceAfter: 1 });
      const horas = [...new Set(fotos.map(f => hora(f.at)).filter(Boolean))];
      txt(s, `Registrado por ${corta(g.colabs.map(nomeProprio).join(', ') || '—', 48)}${horas.length ? ' · ' + horas.join(' · ') : ''}`, 0.65, y + hh - 0.38, 3.3, 0.3, { fontSize: 9, color: COR.cinza, fit: 'shrink' });
      // fotos lado a lado
      const fx = 4.3, fw = W - fx - 0.4; const grade = gradeAlbum(fotos.length, { x: fx, y, w: fw, h: hh }, pg.inteira);
      if (pg.inteira) txt(s, `${pl(g.fotos.length, PA ? 'foto' : 'foto validada', PA ? 'fotos' : 'fotos validadas')} neste registro`, 0.65, y + hh - 0.7, 3.3, 0.28, { fontSize: 9, bold: true, color: COR.navy });
      for (let i = 0; i < fotos.length; i++) {
        const f = fotos[i]; const cx = grade[i];
        const d = await lerUma(f); feitas++;
        if (!d) { ret(s, cx.x, cx.y, cx.w, cx.h, COR.cremeClaro); txt(s, 'Foto não encontrada', cx.x, cx.y, cx.w, cx.h, { fontSize: 11, color: COR.cinza, align: 'center' }); continue; }
        foto(s, d, f, cx, `Foto: ${g.titulo || g.local || ''}`);
        const marca = FA.marcaDaFoto(f, g.fotos); const h = hora(f.at); const rot = [marca && marca.toUpperCase(), h].filter(Boolean).join(' · ');
        if (rot) { const lw = Math.min(cx.w - 0.2, 0.3 + rot.length * 0.09); ret(s, cx.x + 0.1, cx.y + cx.h - 0.42, lw, 0.3, marca ? COR_MARCA[marca] || COR.navy : COR.navy, 0.06); txt(s, rot, cx.x + 0.1, cx.y + cx.h - 0.42, lw, 0.3, { fontSize: 9.5, bold: true, color: COR.branco, align: 'center' }); }
        if (QZ && g.semana && i === 0) { ret(s, cx.x + 0.1, cx.y + 0.1, 2.1, 0.34, COR.laranja, 0.06); txt(s, '★ QUEDA DA SEMANA', cx.x + 0.1, cx.y + 0.1, 2.1, 0.34, { fontSize: 10, bold: true, color: COR.branco, align: 'center' }); }
      }
      if (!fotos.length) { ret(s, fx, y, fw, hh, COR.cremeClaro); txt(s, 'Sem foto', fx, y, fw, hh, { fontSize: 12, color: COR.cinza, align: 'center' }); }
    }
  }

  // ---- fechamento: quadro por seção e assinaturas ----
  {
    const s = pptx.addSlide(); s.background = { color: COR.branco };
    topo(s, 'Resumo do período', FA.periodoExtenso(o.de, o.ate));
    const cab = [PA ? 'Área' : 'Rota · área', 'Registros', 'Fotos', 'Locais'].map(t => ({ text: t, options: { bold: true, color: COR.branco, fill: { color: COR.navy } } }));
    const linhas = secoes.slice(0, 12).map((rt, i) => [corta(nomeSecao(rt), 50), nTxt(rt.grupos.length), nTxt(rt.fotos), nTxt(rt.locais.length)].map((t, j) => ({ text: t, options: { fill: { color: i % 2 ? COR.fundo : COR.branco }, align: j ? 'center' : 'left' } })));
    const tot = ['Total', nTxt(grupos.length), nTxt(nFotos), nTxt(nLocais)].map((t, j) => ({ text: t, options: { bold: true, fill: { color: COR.creme }, align: j ? 'center' : 'left' } }));
    s.addTable([cab, ...linhas, tot], { x: 0.6, y: 1.05, w: 7.4, colW: [4.4, 1.0, 1.0, 1.0], fontFace: FONTE, fontSize: 11, color: COR.tinta, border: { type: 'solid', pt: 0.5, color: COR.linha }, rowH: 0.36, margin: 0.06 });
    txt(s, 'CONFERÊNCIA', 8.6, 1.05, 4.2, 0.35, { fontSize: 12, bold: true, color: COR.laranja, charSpacing: 3 });
    [['Responsável Dikma', nomeProprio(o.responsavel)], ['Cliente · ArcelorMittal', '']].forEach(([t, nome], i) => {
      const y = 2.2 + i * 1.9;
      s.addShape(pptx.ShapeType.line, { x: 8.6, y: y + 0.6, w: 4.2, h: 0, line: { color: COR.navy, width: 1 } });
      txt(s, [{ text: t, options: { bold: true, color: COR.navy, breakLine: true } }, { text: nome || 'Nome e data', options: { color: COR.cinza } }], 8.6, y + 0.7, 4.2, 0.6, { fontSize: 11, valign: 'top' });
    });
    if (img.dikma) s.addImage({ data: img.dikma, x: 8.6, y: 6.05, w: 2.4, h: 0.8 });
  }
  const total = paginas.length + 1;
  paginas.forEach((s, j) => txt(s, `${j + 2} / ${total}`, W - 1.3, 0.06, 0.95, 0.5, { fontSize: 11, color: COR.creme, align: 'right' }));
  o.progresso && o.progresso(nFotos, nFotos, 'Montando o arquivo…');
  return pptx.write({ outputType: 'blob' });
}
