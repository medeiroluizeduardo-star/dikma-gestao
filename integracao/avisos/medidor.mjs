// Medidor de leituras da rotina de Avisos (28/12/2026): conta quanto cada rodada lê do banco, por coleção,
// e mostra no fim do registro da execução. Só conta; não muda o que é lido nem os avisos.
// Regra de cobrança do Firestore: cada documento devolvido = 1 leitura; consulta que não devolve nada = 1 leitura.
import { Query, DocumentReference } from 'firebase-admin/firestore';

const porColecao = new Map();
const soma = (col, n) => porColecao.set(col, (porColecao.get(col) || 0) + n);
// Coleção de topo (b_efetivoDia/xyz → b_efetivoDia). Nomes de coleção não têm dado pessoal (repositório público).
const colecao = path => String(path || '').split('/')[0] || '?';

export function ligarMedidor() {
  const qGet = Query.prototype.get;
  Query.prototype.get = async function (...a) {
    const r = await qGet.apply(this, a);
    const col = this._queryOptions ? this._queryOptions.collectionId : (this.id || '?');
    soma(col || '?', Math.max(1, r.size));
    return r;
  };
  const dGet = DocumentReference.prototype.get;
  DocumentReference.prototype.get = async function (...a) {
    const r = await dGet.apply(this, a);
    soma(colecao(this.path), 1);
    return r;
  };
  process.on('exit', () => {
    const lista = [...porColecao].sort((x, y) => y[1] - x[1]);
    const total = lista.reduce((n, [, v]) => n + v, 0);
    console.log(`::notice::Leituras do banco nesta rodada: ${total}.`);
    console.log(`Leituras por coleção: ${lista.map(([c, v]) => `${c} ${v}`).join(' · ')}`);
  });
}

export const leituras = () => Object.fromEntries(porColecao);
