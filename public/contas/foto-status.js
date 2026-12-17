// Situação de cada foto (no banco, exportada, lixeira, arquivada) e a ordem antes/durante/depois. Separado de
// fotos-arquivo.js (08/12/2026) para as telas de lançar fotos não baixarem o arquivo inteiro na abertura do app.
export const LIXEIRA_DIAS = 7;        // a foto fica recuperável na lixeira por 7 dias
export const ms = v => (v == null ? null : typeof v === 'number' ? v : v instanceof Date ? v.getTime() : typeof v.toMillis === 'function' ? v.toMillis() : typeof v === 'string' ? Date.parse(v) : v.ms != null ? v.ms : null);
export const STATUS = Object.freeze({
  banco: { t: 'No banco', c: 'No banco', tom: 'neu', d: 'Ainda não exportada: a foto completa está no banco' },
  exportada: { t: 'Exportada', c: 'Exportada', tom: 'ok', d: 'Já está num arquivo .zip salvo; a foto completa continua no banco' },
  lixeira: { t: 'Na lixeira', c: 'Na lixeira', tom: 'warn', d: `Some das telas; pode ser restaurada (fica ${LIXEIRA_DIAS} dias antes de apagar de vez)` },
  arquivada: { t: 'Arquivada fora do banco', c: 'Arquivada', tom: 'info', d: 'A foto completa foi apagada do banco; fica a miniatura e o registro' }
});
export function statusFoto(f) {
  if (!f) return 'banco';
  if (f.removidaEm) return 'arquivada';
  if (f.lixeiraEm) return 'lixeira';
  if (f.exportadoEm) return 'exportada';
  return 'banco';
}
const ORDEM_FASE = { antes: 0, depois: 2 };
export const ordemFotos = (a, b) => (ORDEM_FASE[a.fase] ?? 1) - (ORDEM_FASE[b.fase] ?? 1) || (ms(a.at) || 0) - (ms(b.at) || 0);
