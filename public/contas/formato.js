// Dikma Gestão — formatos comuns (datas, porcentagem, plural, texto sem acento), usados por telas e contas.
// Antes, cada tela tinha a sua cópia (14 cópias de dBR, 9 de ddmm...); juntado em 08/12/2026.

/** 'AAAA-MM-DD' → 'DD/MM/AAAA' (vazio → `vazio`). @param {string} s @param {string} [vazio] */
export const dBR = (s, vazio = '') => (s ? `${String(s).slice(8, 10)}/${String(s).slice(5, 7)}/${String(s).slice(0, 4)}` : vazio);
/** 'AAAA-MM-DD' → 'DD/MM'. @param {string} s @param {string} [vazio] */
export const ddmm = (s, vazio = '') => (s ? `${String(s).slice(8, 10)}/${String(s).slice(5, 7)}` : vazio);
/** Porcentagem inteira (sem total: 0). @param {number} a @param {number} b */
export const pct = (a, b) => (b ? Math.round(a / b * 100) : 0);
/** Número com separador de milhar do Brasil. @param {number} v */
export const n0 = v => Number(v || 0).toLocaleString('pt-BR');
/** "1 pessoa" / "3 pessoas". @param {number} n @param {string} um @param {string} varios */
export const plural = (n, um, varios) => `${n0(n)} ${n === 1 ? um : varios}`;
/** Texto sem acento, em maiúsculas e com espaços simples (para comparar nomes). @param {any} s */
export const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
/** Dois dígitos. @param {number} n */
export const pad = n => String(n).padStart(2, '0');
