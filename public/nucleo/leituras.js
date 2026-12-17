// Medidor de leituras do banco (14/12/2026): a cota grátis do Firestore (50 mil leituras por dia) passou a acabar todo
// dia e o console do Firebase só mostra o total. Aqui o aparelho soma quantos documentos vieram do servidor, separados
// por "aba aberta · parte do banco" (coleção ou documento), e nucleo/uso.js manda a soma de tempos em tempos para
// leituras/{AAAA-MM-DD} (só o administrador lê, em Administração › Uso das abas). Sem nomes: aba, coleção e o uid.
// Sem importar nada, para o nucleo/data.js poder usar sem ciclo.
const CHAVE = 'dikma-leituras';
const MAX_CHAVES = 120; // por aparelho e por dia (a regra do banco aceita até 400 no documento do dia)
let aba = 'inicio';
const hoje = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const ler = () => { try { return JSON.parse(localStorage.getItem(CHAVE) || 'null'); } catch (e) { return null; } };
const guardar = v => { try { if (v) localStorage.setItem(CHAVE, JSON.stringify(v)); else localStorage.removeItem(CHAVE); } catch (e) { /* sem espaço ou modo privado */ } };
// Em memória e guardado de vez em quando (contar acontece muitas vezes por segundo quando algo dá errado).
let fila = ler(), sujo = 0;
const persistir = () => { if (!sujo) sujo = setTimeout(() => { sujo = 0; guardar(fila); }, 3000); };

// Nome da chave: só letras, números, traço, barra e sublinhado (vira campo de um mapa no banco).
export const chaveLeitura = (a, parte) => `${a || 'inicio'}·${parte || 'consulta'}`.replace(/[^\w\-/·|]/g, '_').slice(0, 80);

// A aba que está aberta (ui/shell.js › render, junto com o contador de uso das abas).
export function abaLeituras(v) { if (v) aba = String(v); }

// n documentos chegaram do servidor para esta parte do banco.
export function contarLeitura(parte, n = 1) {
  if (!(n > 0)) return;
  const d = hoje();
  if (!fila || fila.d !== d) fila = { d, c: {}, t: 0, ...(fila && fila.t ? { antes: { d: fila.d, c: fila.c, t: fila.t } } : {}) };
  let k = chaveLeitura(aba, parte);
  if (!(k in fila.c) && Object.keys(fila.c).length >= MAX_CHAVES) k = chaveLeitura(aba, 'outras');
  fila.c[k] = (fila.c[k] || 0) + n; fila.t += n;
  persistir();
}

// Tira a fila para enviar (a do dia anterior primeiro, se ficou). null = nada a enviar.
export function tirarLeituras() {
  if (!fila) return null;
  if (fila.antes) { const a = fila.antes; delete fila.antes; guardar(fila); return a.t ? { d: a.d, c: a.c, t: a.t } : null; }
  if (!fila.t) return null;
  const f = { d: fila.d, c: fila.c, t: fila.t }; fila = { d: fila.d, c: {}, t: 0 }; guardar(fila); return f;
}
// Não deu para enviar: devolve somando ao que chegou depois.
export function devolverLeituras(f) {
  if (!f) return;
  if (!fila) { fila = { d: f.d, c: { ...f.c }, t: f.t }; persistir(); return; }
  if (fila.d !== f.d) { if (!fila.antes) { fila.antes = f; persistir(); } return; } // de outro dia: guarda uma só
  for (const [k, n] of Object.entries(f.c)) fila.c[k] = (fila.c[k] || 0) + n;
  fila.t += f.t; persistir();
}
