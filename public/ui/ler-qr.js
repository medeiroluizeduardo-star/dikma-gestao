// Ler QR com a câmera, dentro do site: BarcodeDetector onde existe (Android/Chrome); nos outros (iPhone) a imagem da
// câmera vai para o jsQR (vendor/jsqr.js, baixado só quando precisa e guardado pelo service worker para funcionar sem
// sinal). Usado no Pré-uso (telas/preuso.js) e no Cartão de Segurança (ui/cartao-publico.js).
import { $ } from '../nucleo/base.js';
import { toast } from './janelas.js';

export function temCamera() { return typeof navigator !== 'undefined' && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia); }
let jsqrPronto = null;
function carregarJsqr() {
  if (!jsqrPronto) jsqrPronto = import('../vendor/jsqr.js').then(() => /** @type {any} */ (window).jsQR).catch(e => { jsqrPronto = null; throw e; });
  return jsqrPronto;
}
async function leitor(v) {
  if ('BarcodeDetector' in window) {
    try { const det = new /** @type {any} */ (window).BarcodeDetector({ formats: ['qr_code'] }); return async () => { const c = await det.detect(v); return c.length ? c[0].rawValue : ''; }; } catch (e) { /* cai no jsQR */ }
  }
  const jsQR = await carregarJsqr(); const cv = document.createElement('canvas'); const ctx = cv.getContext('2d', { willReadFrequently: true });
  return async () => {
    const w = v.videoWidth, h = v.videoHeight; if (!w || !h) return '';
    const k = Math.min(1, 640 / Math.max(w, h)); cv.width = Math.round(w * k); cv.height = Math.round(h * k);
    ctx.drawImage(v, 0, 0, cv.width, cv.height); const img = ctx.getImageData(0, 0, cv.width, cv.height);
    const r = jsQR(img.data, cv.width, cv.height, { inversionAttempts: 'dontInvert' }); return r ? r.data : '';
  };
}
// Abre a câmera numa janela e chama aoLer(texto) com o primeiro QR lido (a janela fecha sozinha).
export async function lerQr(aoLer) {
  let fluxo = null; const L = $('layer');
  try { fluxo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }); } catch (e) { toast('Sem acesso à câmera: libere a câmera para este site nos ajustes do celular'); return; }
  L.innerHTML = '<div class="scrim" id="scrim"><div class="sheet pu-scan" role="dialog" aria-modal="true" aria-label="Ler QR"><h3>Aponte para o QR</h3><video id="puVid" playsinline muted autoplay></video><button class="btn center" data-puscanx="1">Cancelar</button></div></div>';
  const v = /** @type {HTMLVideoElement} */ ($('puVid')); v.srcObject = fluxo; await v.play().catch(() => {});
  let vivo = true;
  const parar = () => { vivo = false; fluxo.getTracks().forEach(x => x.stop()); L.innerHTML = ''; };
  /** @type {HTMLElement} */ (L.querySelector('[data-puscanx]')).onclick = parar;
  let ler = null;
  try { ler = await leitor(v); } catch (e) { parar(); toast('Não foi possível abrir o leitor de QR. Tente de novo.'); return; }
  const passo = async () => {
    if (!vivo) return;
    try { const txt = await ler(); if (txt) { parar(); aoLer(txt); return; } } catch (e) { /* tenta de novo */ }
    setTimeout(passo, 250);
  };
  passo();
}
// Código do crachá dentro do texto lido (link ?pu=CÓDIGO), ou '' se não for um QR de crachá.
export function codigoDoQr(txt) { try { return new URL(txt).searchParams.get('pu') || ''; } catch (e) { return ''; } }
