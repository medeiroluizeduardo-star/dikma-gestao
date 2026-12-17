// Base do relatório fotográfico em PowerPoint (biblioteca, imagens do modelo) e o arquivo .zip das fotos — só no navegador, carregado sob demanda
// (a biblioteca é grande: fica fora do pacote que abre sem sinal). A biblioteca PptxGenJS (com o JSZip dentro) está em
// vendor/pptxgen.bundle.js e entra por uma tag <script> criada aqui (a política de segurança só aceita scripts do
// próprio site; nada inline). Os slides (um modelo só para atividades, melhorias, queda zero e OMs) ficam em telas/fotos-pptx-limpeza.js;
// o modelo antigo das OMs saiu em 08/12/2026 (lote 6 da análise).
import * as FA from '../contas/fotos-arquivo.js';

let carregando = null;
// Carrega a biblioteca uma vez só. Depois ficam window.PptxGenJS e window.JSZip.
export function carregarBiblioteca() {
  if (globalThis.PptxGenJS && globalThis.JSZip) return Promise.resolve();
  if (carregando) return carregando;
  carregando = new Promise((ok, ko) => {
    const s = document.createElement('script'); s.src = 'vendor/pptxgen.bundle.js'; s.async = true;
    s.onload = () => (globalThis.PptxGenJS && globalThis.JSZip ? ok() : ko(new Error('Biblioteca do PowerPoint incompleta')));
    s.onerror = () => { carregando = null; s.remove(); ko(new Error('Não foi possível carregar a biblioteca (sem sinal?)')); };
    document.head.appendChild(s);
  });
  return carregando;
}
// Imagem do próprio site em texto data: (logotipos do relatório).
export async function imagemDoSite(url) {
  const r = await fetch(url); if (!r.ok) throw new Error('Imagem não encontrada: ' + url);
  const b = await r.blob();
  return new Promise((ok, ko) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.onerror = () => ko(fr.error); fr.readAsDataURL(b); });
}
// Bytes do JPEG guardado em texto data:… e o SHA-256 (hex) deles.
export function bytesDeDataUrl(d) { const bin = atob(String(d).split(',')[1] || ''); const u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); return u8; }
export async function sha256(u8) {
  if (!(globalThis.crypto && crypto.subtle)) return '';
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', u8)); return [...h].map(x => x.toString(16).padStart(2, '0')).join('');
}

// Imagens do modelo (img/relatorio/): capa, faixas, logotipos e o fecho. Falta de uma não impede o relatório.
export async function imagensModelo() {
  const nomes = { capa: 'capa.jpg', faixaCapa: 'faixa-capa.png', faixa: 'faixa.png', logos: 'logos.png', fecho: 'final-deco.png', dikma: 'dikma.png' };
  const out = {};
  await Promise.all(Object.entries(nomes).map(async ([k, n]) => { out[k] = await imagemDoSite('img/relatorio/' + n).catch(() => null); }));
  return out;
}

// ---------- arquivo .zip ----------
// o = { fotos (as que podem ser exportadas), itensDe(f), de, ate, lote, carregarFoto(f), progresso(feito, total, texto) }
// Baixa cada foto completa, confere o SHA-256 com o gravado pelo aparelho e monta as pastas + indice.csv.
// Devolve { blob, conf: { id: 'ok'|'divergente'|'sem-sha'|'sem-arquivo' }, incluidas: [ids], divergentes, semArquivo }.
export async function gerarZip(o) {
  await carregarBiblioteca();
  const zip = new globalThis.JSZip(); const conf = {}; const caminhos = {}; const incluidas = [];
  const total = o.fotos.length; let n = 0;
  for (const f of o.fotos) {
    o.progresso && o.progresso(n, total, `Fotos ${n + 1} de ${total}`);
    let dados = null; try { dados = await o.carregarFoto(f); } catch (e) { dados = null; }
    if (!dados) { conf[f.id] = 'sem-arquivo'; caminhos[f.id] = ''; n++; continue; }
    const u8 = bytesDeDataUrl(dados); const sha = await sha256(u8);
    conf[f.id] = FA.conferirSha(f.sha, sha);
    const cam = FA.caminhoZip(f, o.itensDe(f), o.de, o.ate); caminhos[f.id] = cam;
    zip.file(cam, u8, { binary: true, compression: 'STORE', date: new Date(FA.ms(f.at) || Date.now()) });
    incluidas.push(f.id); n++;
  }
  const linhas = FA.linhasIndice(o.fotos, { itensDe: o.itensDe, caminhoDe: f => caminhos[f.id], confDe: f => conf[f.id], lote: o.lote });
  zip.file(`${FA.pastaPeriodo(o.de, o.ate)}/indice.csv`, FA.gerarCsv(linhas));
  const leia = [`Arquivo de fotos das atividades — Dikma Gestão`, `Período: ${FA.dBR(o.de)} a ${FA.dBR(o.ate)} · ${o.nomeConj || ''}${o.rota ? ' · ' + o.rota : ''}`, `Lote: ${o.lote}`, `Fotos: ${incluidas.length}`,
    `Pastas: período / colaborador / ROTA - LOCAL - ATIVIDADE / data_id.jpg (a foto que vale para várias atividades fica numa pasta "VARIAS ATIVIDADES" e aparece em várias linhas do índice).`,
    `indice.csv: separado por ponto e vírgula; a coluna sha256 é a impressão digital gravada pelo celular na hora da foto e a coluna conferencia diz se o arquivo bate com ela.`];
  zip.file(`${FA.pastaPeriodo(o.de, o.ate)}/LEIA-ME.txt`, leia.join('\r\n') + '\r\n');
  o.progresso && o.progresso(total, total, 'Montando o arquivo .zip…');
  const blob = await zip.generateAsync({ type: 'blob', mimeType: 'application/zip' }, m => o.progresso && o.progresso(total, total, `Montando o arquivo .zip… ${Math.round(m.percent)}%`));
  const vals = Object.values(conf);
  return { blob, conf, incluidas, divergentes: vals.filter(x => x === 'divergente').length, semArquivo: vals.filter(x => x === 'sem-arquivo').length };
}
// Entrega o arquivo para o navegador salvar.
export function baixarBlob(blob, nome) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nome;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
}
