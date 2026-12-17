// Relatório fotográfico de LIMPEZA (atividades) em PowerPoint — modelo de 28/11/2026, só com as fotos.
// Pedido do Eduardo: cada registro mostra as fotos, o local, a data e o que foi feito segundo o cronograma da rota,
// só com as atividades que o líder marcou como feitas (Realizada ou Extra; contas/fotos-arquivo.js › registrosFeitos).
// Sem painéis, tabelas ou anexos. Ordem: capa (mosaico com fotos do período) → para cada rota, uma abertura e os
// registros (um por slide) → encerramento. Os relatórios da Queda zero e das OMs continuam em telas/fotos-pptx.js.
// O relatório de MELHORIAS (Apontar › Melhorias, contas/melhorias.js › registrosMelhorias) usa este mesmo modelo com
// modo 'melhorias': uma seção por área e, em cada registro, o que foi melhorado (e a observação) no lugar das atividades.
// O relatório da QUEDA ZERO (contas/queda-zero.js › registrosQZ, 07/12/2026) também: modo 'qz', uma seção por área,
// em cada registro o motivo, as toneladas recolhidas, os equipamentos e a observação; a Queda da semana leva o selo ★.
import { MESES_L, AREA_S } from '../contas/cal.js';
import * as FA from '../contas/fotos-arquivo.js';
import { carregarBiblioteca } from './fotos-pptx.js';

const COR = { navy: '272662', navyEsc: '1B1A4A', laranja: 'F15A24', creme: 'F7ECDA', cremeClaro: 'FBF6EE', tinta: '16172E', cinza: '666880', cinzaClaro: 'B9BCD0', linha: 'E4D9C6', branco: 'FFFFFF', verde: '1E8A4C', roxo: '7A4FD6' };
const FONTE = 'Red Hat Display', FONTE_FORTE = 'Red Hat Display Heavy';
const W = 13.333, H = 7.5;
const DIAS_L = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
const corta = (s, n) => { const t = String(s || ''); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
const hora = v => { const t = FA.ms(v); if (!t) return ''; const d = new Date(t); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const nTxt = n => Number(n || 0).toLocaleString('pt-BR');
const nomeProprio = s => String(s || '').toLowerCase().replace(/(^|\s)(\S)/g, (m, a, b) => a + b.toUpperCase()).replace(/\b(De|Da|Do|Dos|Das|E)\b/g, w => w.toLowerCase());
const nomeArea = a => AREA_S[a] || nomeProprio(a);
const COR_MARCA = { Antes: COR.laranja, Durante: COR.navy, Depois: COR.verde };

// o = { grupos (FA.registrosFeitos, já com o limite de fotos), capa (fotos de destaque, até 3, vão na capa), fora, nomeConj, local ('Pátio de Carvão'),
//       area (nome da área escolhida ou ''), rota, de, ate, responsavel, geradoEm, img (imagensModelo()),
//       carregarFoto(f) → data:… ou null, progresso(feito, total, texto), modo ('melhorias', 'qz' ou vazio) }. Devolve o Blob do .pptx.
export async function gerarPptxLimpeza(o) {
  await carregarBiblioteca();
  const ML = o.modo === 'melhorias', QZ = o.modo === 'qz', OM = o.modo === 'om', PA = ML || QZ || OM; // PA: uma seção por área
  const img = o.img || {}; const grupos = o.grupos || [];
  const rotas = FA.rotasDosRegistros(grupos);
  const nFotos = grupos.reduce((s, g) => s + g.fotos.length, 0);
  const nLocais = new Set(grupos.flatMap(g => String(g.local || '').split(' · ').filter(Boolean).map(l => g.area + '|' + l))).size;
  const nAtiv = new Set(grupos.flatMap(g => g.feitas.map(x => g.dia + '|' + (x.pid || x.ativ)))).size;
  const pptx = new globalThis.PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE'; pptx.author = o.responsavel || 'Dikma Gestão'; pptx.company = 'Dikma';
  pptx.title = `Relatório fotográfico de ${ML ? 'melhorias' : QZ ? 'queda zero' : OM ? 'OMs' : 'limpeza'} · ${o.nomeConj}`;
  const tonTxt = t => { const n = Number(t) || 0; return `${n.toLocaleString('pt-BR', { maximumFractionDigits: n < 10 ? 3 : 1 })} t`; };
  const nTon = grupos.reduce((s, g) => s + (Number(g.t) || 0), 0); pptx.subject = `Período ${FA.dBR(o.de)} a ${FA.dBR(o.ate)}`;

  const txt = (s, t, x, y, w, h, op = {}) => s.addText(t, { x, y, w, h, fontFace: FONTE, fontSize: 12, color: COR.tinta, margin: 0, valign: 'middle', ...op });
  const ret = (s, x, y, w, h, cor, raio) => s.addShape(raio ? pptx.ShapeType.roundRect : pptx.ShapeType.rect, { x, y, w, h, fill: { color: cor }, line: { color: cor, width: 0 }, ...(raio ? { rectRadius: raio } : {}) });
  // Foto dentro da caixa: preenche cortando as bordas quando o formato é parecido (até 35% de diferença);
  // senão, inteira sobre um fundo creme (foto em pé numa caixa deitada).
  // cortar = true (capa e abertura da rota): sempre preenche.
  const foto = (s, dados, f, cx, alt, cortar) => {
    const pw = f.w || 4, ph = f.h || 3; const r = pw / ph, rc = cx.w / cx.h;
    if (cortar || Math.max(r, rc) / Math.min(r, rc) <= 1.35) {
      s.addImage({ data: dados, x: cx.x, y: cx.y, w: cx.w, h: cx.w / r, sizing: { type: 'cover', w: cx.w, h: cx.h }, altText: alt });
      return cx;
    }
    ret(s, cx.x, cx.y, cx.w, cx.h, COR.cremeClaro);
    const e = FA.encaixar(pw, ph, cx); s.addImage({ data: dados, x: e.x, y: e.y, w: e.w, h: e.h, altText: alt });
    return cx;
  };
  // Lê a foto completa (ou a miniatura, se a completa saiu do banco).
  let feitas = 0;
  const ler = async f => {
    o.progresso && o.progresso(feitas, nFotos, `Fotos ${Math.min(feitas + 1, nFotos)} de ${nFotos}`);
    let d = null;
    try { d = FA.statusFoto(f) === 'arquivada' ? f.thumb : await o.carregarFoto(f); } catch (e) { d = null; }
    return d || f.thumb || null;
  };
  const cache = new Map(); const lerUma = async f => { if (!cache.has(f.id)) cache.set(f.id, await ler(f)); return cache.get(f.id); };

  // ---- capa: mosaico com fotos do período à esquerda e os dados à direita ----
  {
    const s = pptx.addSlide(); s.background = { color: COR.branco };
    // fotos da capa: a 1ª foto "Depois" (ou a última) de registros diferentes, espalhados pelo período
    const cand = (o.capa || []).slice(0, 3); const passo = Math.max(1, Math.floor(grupos.length / 3));
    for (let i = 0; i < grupos.length && cand.length < 3; i += passo) if (!cand.some(f => grupos[i].fotos.includes(f))) { const g = grupos[i]; cand.push(g.fotos.find(f => FA.marcaDaFoto(f, g.fotos) === 'Depois') || g.fotos[g.fotos.length - 1]); }
    const caixas = cand.length >= 3 ? [{ x: 0, y: 0, w: 4.6, h: H }, { x: 4.66, y: 0, w: 2.54, h: H / 2 - 0.03 }, { x: 4.66, y: H / 2 + 0.03, w: 2.54, h: H / 2 - 0.03 }]
      : cand.length === 2 ? [{ x: 0, y: 0, w: 7.2, h: H / 2 - 0.03 }, { x: 0, y: H / 2 + 0.03, w: 7.2, h: H / 2 - 0.03 }] : [{ x: 0, y: 0, w: 7.2, h: H }];
    let pos = 0;
    for (const f of cand) { const d = await lerUma(f); if (d) { foto(s, d, f, caixas[pos], 'Foto do período', true); pos++; } }
    if (!pos) {
      if (img.capa) s.addImage({ data: img.capa, x: 0, y: 0, w: 7.2, h: 7.2 * 916 / 827, sizing: { type: 'cover', w: 7.2, h: H } });
      else ret(s, 0, 0, 7.2, H, COR.navy);
    }
    ret(s, 7.2, 0, 0.09, H, COR.laranja);
    const x = 7.75, w = W - x - 0.5;
    if (img.logos) s.addImage({ data: img.logos, x, y: 0.55, w: 3.1, h: 3.1 * 164 / 765 });
    txt(s, 'RELATÓRIO FOTOGRÁFICO', x, 1.75, w, 0.35, { fontSize: 14, bold: true, color: COR.laranja, charSpacing: 3 });
    txt(s, ML ? 'Melhorias' : QZ ? 'Queda zero' : OM ? 'Solicitações de OM' : 'Limpeza industrial', x, 2.1, w, 0.85, { fontFace: FONTE_FORTE, fontSize: 40, bold: true, color: COR.navy, fit: 'shrink' });
    txt(s, [o.local || o.nomeConj, o.area, o.rota].filter(Boolean).join(' · '), x, 2.95, w, 0.45, { fontSize: 18, color: COR.navy, fit: 'shrink' });
    txt(s, [{ text: FA.periodoExtenso(o.de, o.ate), options: { bold: true, breakLine: true } }, { text: FA.textoSemanas(o.de, o.ate), options: { color: COR.cinza, fontSize: 13 } }],
      x, 3.5, w, 0.75, { fontSize: 16, color: COR.laranja, valign: 'top', fit: 'shrink' });
    s.addShape(pptx.ShapeType.line, { x, y: 4.45, w, h: 0, line: { color: COR.linha, width: 1 } });
    const tres = [[nTxt(nFotos), nFotos === 1 ? 'foto' : 'fotos'], [nTxt(nLocais), nLocais === 1 ? 'local' : 'locais'], ML || OM ? [nTxt(grupos.length), OM ? (grupos.length === 1 ? 'OM' : 'OMs') : grupos.length === 1 ? 'melhoria' : 'melhorias'] : QZ ? [tonTxt(nTon), 'recolhidas'] : [nTxt(nAtiv), nAtiv === 1 ? 'atividade feita' : 'atividades feitas']];
    const cw = w / 3;
    tres.forEach(([v, t], j) => {
      txt(s, v, x + j * cw, 4.6, cw - 0.1, 0.6, { fontFace: FONTE_FORTE, fontSize: 30, bold: true, color: j === 0 ? COR.laranja : COR.navy });
      txt(s, t, x + j * cw, 5.2, cw - 0.1, 0.3, { fontSize: 12, color: COR.cinza, valign: 'top' });
    });
    txt(s, [{ text: 'Responsável: ', options: { bold: true } }, { text: nomeProprio(o.responsavel) || '—' }], x, 5.85, w, 0.35, { fontSize: 13, color: COR.navy, fit: 'shrink' });
    const g = o.geradoEm || new Date();
    txt(s, `${QZ ? `${rotas.length} ${rotas.length === 1 ? 'área' : 'áreas'} · ${nTxt(grupos.length)} ${grupos.length === 1 ? 'queda com foto' : 'quedas com foto'} lançadas na Queda zero` : OM ? `${rotas.length} ${rotas.length === 1 ? 'área' : 'áreas'} · fotos tiradas nas Solicitações de OM` : ML ? `${rotas.length} ${rotas.length === 1 ? 'área' : 'áreas'} · melhorias registradas pelos líderes no Apontar` : `${rotas.length} ${rotas.length === 1 ? 'rota' : 'rotas'} · só as atividades marcadas como feitas no Apontar`}${o.fora ? ` · ${nTxt(o.fora)} fotos fora pelo limite de ${FA.MAX_FOTOS_PPTX}` : ''} · gerado em ${g.toLocaleDateString('pt-BR')} às ${hora(g)}`,
      x, 6.25, w, 0.3, { fontSize: 9.5, color: COR.cinza, fit: 'shrink' });
    if (img.faixaCapa) s.addImage({ data: img.faixaCapa, x: 7.29, y: H - 0.5, w: W - 7.29, h: 0.5, sizing: { type: 'cover', w: W - 7.29, h: 0.5 } });
  }

  // ---- slides internos: cabeçalho fino com os logotipos, a rota e o número da página ----
  const internas = [];
  const interno = (rotaTxt, escuro) => {
    const s = pptx.addSlide(); s.background = { color: escuro ? COR.navy : COR.branco }; internas.push({ s, escuro });
    if (!escuro) {
      if (img.logos) s.addImage({ data: img.logos, x: 0.4, y: 0.14, w: 2.2, h: 2.2 * 164 / 765 });
      txt(s, rotaTxt, 3.0, 0.14, W - 4.6, 0.47, { fontSize: 12, bold: true, color: COR.navy, align: 'right' });
      ret(s, 0, 0.72, W, 0.04, COR.laranja);
    }
    return s;
  };

  if (!grupos.length) {
    const s = interno('');
    txt(s, OM ? 'Nenhuma OM com foto no período.' : ML ? 'Nenhuma melhoria com foto no período.' : QZ ? 'Nenhuma queda zero com foto no período.' : 'Nenhuma foto de atividade marcada como feita no período.', 0.5, 3, W - 1, 0.8, { fontSize: 20, color: COR.cinza, align: 'center' });
  }
  let nReg = 0;
  for (let ir = 0; ir < rotas.length; ir++) {
    const rt = rotas[ir]; const rotaTxt = QZ ? `Queda zero · ${nomeArea(rt.area)}` : OM ? `OMs · ${nomeArea(rt.area)}` : ML ? `Melhorias · ${nomeArea(rt.area)}` : `${rt.rota || 'Sem rota'} · ${nomeArea(rt.area)}`;
    // ---- abertura da rota ----
    {
      const s = interno(rotaTxt, true);
      const g0 = rt.grupos[0]; const f0 = g0 && (g0.fotos.find(f => FA.marcaDaFoto(f, g0.fotos) === 'Depois') || g0.fotos[g0.fotos.length - 1]);
      const d0 = f0 ? await lerUma(f0) : null;
      if (d0) foto(s, d0, f0, { x: 7.4, y: 0, w: W - 7.4, h: H }, `Foto da ${rt.rota}`, true);
      ret(s, 7.32, 0, 0.08, H, COR.laranja);
      txt(s, String(ir + 1).padStart(2, '0'), 0.8, 0.9, 3, 1.1, { fontFace: FONTE_FORTE, fontSize: 66, bold: true, color: COR.laranja });
      txt(s, PA ? nomeArea(rt.area) : rt.rota || 'Sem rota', 0.8, 2.05, 6.2, 0.95, { fontFace: FONTE_FORTE, fontSize: 40, bold: true, color: COR.branco, fit: 'shrink' });
      txt(s, OM ? 'OMs da área' : ML ? 'Melhorias da área' : QZ ? `Queda zero da área · ${tonTxt(rt.grupos.reduce((n, g) => n + (Number(g.t) || 0), 0))} recolhidas` : nomeArea(rt.area), 0.8, 2.95, 6.2, 0.5, { fontSize: 20, color: COR.creme });
      ret(s, 0.8, 3.65, 1.2, 0.05, COR.laranja);
      txt(s, `${nTxt(rt.grupos.length)} ${rt.grupos.length === 1 ? 'registro' : 'registros'} · ${nTxt(rt.fotos)} ${rt.fotos === 1 ? 'foto' : 'fotos'} · ${nTxt(rt.locais.length)} ${rt.locais.length === 1 ? 'local' : 'locais'}`,
        0.8, 3.85, 6.2, 0.4, { fontSize: 15, bold: true, color: COR.branco });
      const locais = rt.locais.slice(0, 12);
      if (locais.length) {
        txt(s, 'LOCAIS REGISTRADOS', 0.8, 4.45, 6.2, 0.3, { fontSize: 10, bold: true, color: COR.laranja, charSpacing: 2 });
        const meio = Math.ceil(locais.length / 2);
        [locais.slice(0, meio), locais.slice(meio)].forEach((col, j) => col.length && txt(s, col.map((l, k) => ({ text: corta(l, 34), options: { bullet: { code: '25A0' }, breakLine: k < col.length - 1 } })),
          0.8 + j * 3.15, 4.8, 3.05, 1.9, { fontSize: 12, color: COR.creme, valign: 'top', paraSpaceAfter: 3, fit: 'shrink' }));
        if (rt.locais.length > locais.length) txt(s, `e mais ${rt.locais.length - locais.length}`, 0.8, 6.75, 6.2, 0.3, { fontSize: 11, color: COR.cinzaClaro });
      }
    }
    // ---- registros da rota ----
    for (const pag of FA.paginasRegistros(rt.grupos, FA.FOTOS_POR_SLIDE)) {
      nReg++;
      const { g, fotos } = pag; const s = interno(rotaTxt);
      const dt = new Date(g.dia + 'T12:00:00');
      const colabs = g.colabs.map(nomeProprio).join(', ');
      const horas = [...new Set(fotos.map(f => hora(f.at)).filter(Boolean))];
      const extra = g.feitas.every(x => x.sit === 'E');
      const lista = g.feitas.map(x => x.ativ).filter(Boolean);
      const mostrar = lista.slice(0, 7).map(t => corta(t, 70));
      const itensTxt = [...mostrar.map((t, k) => ({ text: corta(t, 90), options: { bullet: { code: QZ ? '25A0' : '2713' }, breakLine: k < mostrar.length - 1 || lista.length > mostrar.length } })),
        ...(lista.length > mostrar.length ? [{ text: `e mais ${lista.length - mostrar.length}`, options: { italic: true } }] : []),
        ...(PA && g.obs ? [{ text: corta(g.obs, 160), options: { italic: true } }] : [])];
      if (PA && g.obs && itensTxt.length > 1) itensTxt[itensTxt.length - 2].options.breakLine = true;
      const parte = pag.parte ? ` (parte ${pag.parte[0]} de ${pag.parte[1]})` : '';
      // tamanho das letras pelo tamanho do texto (o PowerPoint só encolhe o texto quando alguém edita a caixa)
      const localTxt = corta(g.local || g.rota || '—', 110) + parte;
      const fsLocal = (grande) => (localTxt.length <= 28 ? (grande ? 20 : 18) : localTxt.length <= 56 ? (grande ? 16 : 14) : 12);
      const fsItens = (grande) => { const n = mostrar.length, longo = mostrar.some(t => t.length > 40); return n <= 3 && !longo ? (grande ? 14 : 13) : n <= 5 ? (grande ? 12.5 : 11.5) : 11; };
      const faixa = FA.fotosEmFaixa(fotos);
      if (faixa) {
        // duas fotos deitadas (Antes e Depois): grandes, lado a lado; os dados numa faixa azul embaixo
        const fy = 5.5, fh = H - fy - 0.3;
        ret(s, 0.4, fy, W - 0.8, fh, COR.navy, 0.06);
        txt(s, String(dt.getDate()).padStart(2, '0'), 0.65, fy + 0.1, 1.05, 0.95, { fontFace: FONTE_FORTE, fontSize: 44, bold: true, color: COR.branco, align: 'center' });
        txt(s, [{ text: `${MESES_L[dt.getMonth()].slice(0, 3).toUpperCase()} ${dt.getFullYear()}`, options: { bold: true, color: COR.laranja, breakLine: true } }, { text: DIAS_L[dt.getDay()], options: { color: COR.creme } }],
          0.65, fy + 1.0, 1.05, 0.55, { fontSize: 10, align: 'center', valign: 'top', fit: 'shrink' });
        ret(s, 1.9, fy + 0.25, 0.03, fh - 0.5, COR.laranja);
        txt(s, [{ text: 'LOCAL', options: { fontSize: 10, bold: true, color: COR.laranja, charSpacing: 2, breakLine: true } }, { text: localTxt, options: { fontSize: fsLocal(false), bold: true, color: COR.branco } }],
          2.15, fy + 0.15, 3.6, fh - 0.3, { valign: 'top', fit: 'shrink' });
        txt(s, [{ text: OM ? 'SERVIÇO DA OM' : ML ? 'MELHORIA REALIZADA' : QZ ? 'QUEDA E RECOLHIMENTO' : extra ? 'ATIVIDADES EXTRAS (FORA DO CRONOGRAMA)' : 'ATIVIDADES REALIZADAS', options: { fontSize: 10, bold: true, color: COR.laranja, charSpacing: 2, breakLine: true } },
          ...itensTxt.map(t => ({ ...t, options: { ...t.options, fontSize: fsItens(false), color: COR.branco } }))], 5.95, fy + 0.15, 4.5, fh - 0.3, { valign: 'top', fit: 'shrink', paraSpaceAfter: 2 });
        txt(s, [{ text: 'REGISTRADO POR', options: { fontSize: 9, bold: true, color: COR.laranja, charSpacing: 2, breakLine: true } }, { text: corta(colabs || '—', 60) + (horas.length ? `\n${horas.join(' · ')}` : ''), options: { fontSize: 11, color: COR.creme } }],
          10.6, fy + 0.15, W - 10.6 - 0.6, fh - 0.3, { valign: 'top', fit: 'shrink' });
        await desenharFotos(s, fotos, g, { x: 0.4, y: 0.95, w: W - 0.8, h: fy - 0.95 - 0.15 });
        seloSemana(s, g, 0.4, 0.95);
      } else {
        // fotos à esquerda e o cartão azul com a data, o local e as atividades à direita
        const px = 9.0, pw = W - px - 0.4, py = 0.95, ph = H - py - 0.3;
        ret(s, px, py, pw, ph, COR.navy, 0.06);
        txt(s, String(dt.getDate()).padStart(2, '0'), px + 0.3, py + 0.2, 1.3, 1.05, { fontFace: FONTE_FORTE, fontSize: 54, bold: true, color: COR.branco });
        txt(s, [{ text: `${MESES_L[dt.getMonth()].toUpperCase()} ${dt.getFullYear()}`, options: { bold: true, color: COR.laranja, breakLine: true } }, { text: DIAS_L[dt.getDay()], options: { color: COR.creme } }],
          px + 1.6, py + 0.35, pw - 1.8, 0.8, { fontSize: 14, valign: 'middle', fit: 'shrink' });
        ret(s, px + 0.3, py + 1.4, pw - 0.6, 0.03, COR.laranja);
        txt(s, [{ text: 'LOCAL', options: { fontSize: 10, bold: true, color: COR.laranja, charSpacing: 2, breakLine: true } }, { text: localTxt, options: { fontSize: fsLocal(true), bold: true, color: COR.branco } }],
          px + 0.3, py + 1.6, pw - 0.6, 1.15, { valign: 'top', fit: 'shrink' });
        txt(s, [{ text: OM ? 'SERVIÇO DA OM' : ML ? 'MELHORIA REALIZADA' : QZ ? 'QUEDA E RECOLHIMENTO' : extra ? 'ATIVIDADES EXTRAS' : 'ATIVIDADES REALIZADAS', options: { fontSize: 10, bold: true, color: COR.laranja, charSpacing: 2, breakLine: true } },
          ...itensTxt.map(t => ({ ...t, options: { ...t.options, fontSize: fsItens(true), color: COR.branco } }))], px + 0.3, py + 2.85, pw - 0.6, 2.75, { valign: 'top', fit: 'shrink', paraSpaceAfter: 4 });
        txt(s, [{ text: 'REGISTRADO POR', options: { fontSize: 9, bold: true, color: COR.laranja, charSpacing: 2, breakLine: true } }, { text: corta(colabs || '—', 70) + (horas.length ? ` · ${horas.join(' · ')}` : ''), options: { fontSize: 11, color: COR.creme } }],
          px + 0.3, py + ph - 0.85, pw - 0.6, 0.7, { valign: 'bottom', fit: 'shrink' });
        await desenharFotos(s, fotos, g, { x: 0.4, y: py, w: px - 0.4 - 0.2, h: ph });
        seloSemana(s, g, 0.4, py);
      }
    }
  }

  // Queda zero: selo laranja "★ Queda da semana" no canto das fotos da principal queda da área na semana.
  function seloSemana(s, g, x, y) {
    if (!QZ || !g.semana) return;
    ret(s, x + 0.15, y + 0.15, 2.45, 0.4, COR.laranja, 0.08);
    txt(s, '★ QUEDA DA SEMANA', x + 0.15, y + 0.15, 2.45, 0.4, { fontSize: 12, bold: true, color: COR.branco, align: 'center', charSpacing: 1 });
  }

  // Fotos na caixa: 1 grande, 2 lado a lado, 3 e 4 em grade; etiqueta Antes / Depois e a hora no canto.
  async function desenharFotos(s, fotos, g, caixa) {
    const pos = FA.gradeFotos(fotos.length, caixa, 0, 0.15);
    for (let j = 0; j < fotos.length; j++) {
      const f = fotos[j]; const cx = { x: pos[j].x, y: pos[j].y, w: pos[j].w, h: pos[j].h };
      const d = await lerUma(f); feitas++;
      if (!d) { ret(s, cx.x, cx.y, cx.w, cx.h, COR.cremeClaro); txt(s, 'Foto não encontrada no banco', cx.x, cx.y, cx.w, cx.h, { fontSize: 12, color: COR.cinza, align: 'center' }); continue; }
      foto(s, d, f, cx, `Foto: ${g.titulo || ''}`);
      const marca = FA.marcaDaFoto(f, g.fotos); const h = hora(f.at);
      const rot = [marca && marca.toUpperCase(), h].filter(Boolean).join('  ·  ');
      if (rot) {
        const lw = Math.min(cx.w - 0.3, 0.35 + rot.length * 0.095);
        ret(s, cx.x + 0.15, cx.y + cx.h - 0.5, lw, 0.34, marca ? COR_MARCA[marca] || COR.navy : COR.navyEsc, 0.08);
        txt(s, rot, cx.x + 0.15, cx.y + cx.h - 0.5, lw, 0.34, { fontSize: 10.5, bold: true, color: COR.branco, align: 'center', charSpacing: 0.5 });
      }
      if (FA.statusFoto(f) === 'arquivada' || d === f.thumb) txt(s, 'miniatura', cx.x + cx.w - 1.1, cx.y + 0.1, 1.0, 0.25, { fontSize: 9, color: COR.branco, align: 'right', italic: true });
    }
  }

  // ---- encerramento ----
  {
    const s = pptx.addSlide(); s.background = { color: COR.creme };
    if (img.fecho) s.addImage({ data: img.fecho, x: 6.05, y: 0, w: W - 6.05, h: H });
    else ret(s, 8.9, 0, W - 8.9, H, COR.navy);
    txt(s, 'Obrigado pela atenção!', 0.75, 2.2, 5.0, 1.4, { fontFace: FONTE_FORTE, fontSize: 40, bold: true, color: COR.navy, fit: 'shrink' });
    txt(s, `${nTxt(nReg)} ${nReg === 1 ? 'registro' : 'registros'} · ${nTxt(nFotos)} ${nFotos === 1 ? 'foto' : 'fotos'} · ${FA.dBR(o.de)} a ${FA.dBR(o.ate)}`, 0.75, 3.6, 5.0, 0.4, { fontSize: 14, color: COR.laranja, bold: true });
    if (img.dikma) s.addImage({ data: img.dikma, x: 0.75, y: 5.4, w: 3.9, h: 1.3 });
  }
  // número da página nos slides internos (a capa é a 1)
  const total = internas.length + 2;
  internas.forEach(({ s, escuro }, j) => txt(s, `${j + 2} / ${total}`, W - 1.35, escuro ? H - 0.5 : 0.14, 0.95, escuro ? 0.35 : 0.47, { fontSize: 11, color: escuro ? COR.creme : COR.cinza, align: 'right' }));

  o.progresso && o.progresso(nFotos, nFotos, 'Montando o arquivo…');
  return pptx.write({ outputType: 'blob' });
}
