// Contador de uso das abas (contas/uso-abas.js): cada troca de aba soma 1 numa fila guardada no aparelho; a fila sobe
// para o banco (uso/{AAAA-MM}) de vez em quando, numa gravação só: ao esconder o app e, com o app aberto, a cada 15 min.
// Assim o contador quase não gasta a cota do plano grátis. Sem nome de ninguém: só números por aba.
import { DB, DEMO } from './base.js';
import { contarAbertura, filaVazia } from '../contas/uso-abas.js';
import { abaLeituras, tirarLeituras, devolverLeituras } from './leituras.js';

const CHAVE = 'dikma-uso-abas', CHAVE_VISTAS = 'dikma-uso-vistas', A_CADA = 15 * 60000;
const ler = (k, padrao) => { try { return JSON.parse(localStorage.getItem(k) || 'null') || padrao; } catch (e) { return padrao; } };
const guardar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* sem espaço ou modo privado: só não guarda */ } };
const mesHoje = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };

let enviando = false, timer = 0;
// Chamado a cada troca de aba (ui/shell.js › render).
export function contarAba(aba, uid) {
  abaLeituras(aba);
  if (!aba || !uid) return;
  const mes = mesHoje();
  let fila = ler(CHAVE, null);
  if (fila && fila.mes !== mes) { enviar(); fila = ler(CHAVE, null); } // virou o mês com fila do mês passado: manda antes
  // Só as marcas do mês atual ficam guardadas (a lista não cresce para sempre).
  const vistas = new Set(ler(CHAVE_VISTAS, []).filter(k => String(k).split('|')[1] === mes));
  const nova = contarAbertura(fila && fila.mes === mes ? fila : null, { aba, uid, mes, vistas });
  guardar(CHAVE, nova); guardar(CHAVE_VISTAS, [...vistas]);
  if (!timer) timer = setTimeout(() => { timer = 0; enviar(); }, A_CADA);
}
// Sobe a fila numa gravação só. Falhou (sem sinal, sem permissão): a fila volta e vai na próxima vez.
export async function enviar() {
  if (enviando || DEMO || !DB.usoGravar) return;
  const fila = ler(CHAVE, null); if (filaVazia(fila)) return;
  enviando = true; guardar(CHAVE, null);
  try { await DB.usoGravar(fila.mes, fila.a, fila.p); } catch (e) {
    const agora = ler(CHAVE, null); const junta = { mes: fila.mes, a: { ...fila.a }, p: { ...fila.p } };
    if (agora && agora.mes === fila.mes) for (const c of ['a', 'p']) for (const [k, n] of Object.entries(agora[c] || {})) junta[c][k] = (junta[c][k] || 0) + n;
    guardar(CHAVE, agora && agora.mes !== fila.mes ? agora : junta);
  } finally { enviando = false; }
}
// Medidor de leituras (nucleo/leituras.js): sobe a soma do dia a cada 10 min e ao esconder o app, numa gravação só.
let enviandoL = false;
export async function enviarLeituras() {
  if (enviandoL || DEMO || !DB.leiturasGravar) return;
  const f = tirarLeituras(); if (!f) return;
  enviandoL = true;
  try { await DB.leiturasGravar(f.d, f.c, f.t); } catch (e) { devolverLeituras(f); } finally { enviandoL = false; }
}
setInterval(enviarLeituras, 10 * 60000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { enviar(); enviarLeituras(); } });
