// Partes comuns das rotinas de administração (rodam no GitHub Actions com a chave de serviço).
import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

export async function conectar() {
  const sa = process.env.FIREBASE_SERVICE_ACCOUNT;
  const { initializeApp, cert } = await import('firebase-admin/app');
  const fs_ = await import('firebase-admin/firestore');
  const { getAuth } = await import('firebase-admin/auth');
  // Nos testes automáticos (emulador do Firebase), não há chave: usa o projeto de teste.
  if (!sa && process.env.FIRESTORE_EMULATOR_HOST) {
    const projeto = process.env.GCLOUD_PROJECT || 'demo-dikma';
    initializeApp({ projectId: projeto });
    return { db: fs_.getFirestore(), auth: getAuth(), F: fs_, projeto };
  }
  if (!sa) { console.error('::error::Falta o segredo FIREBASE_SERVICE_ACCOUNT.'); process.exit(1); }
  const credencial = JSON.parse(sa);
  initializeApp({ credential: cert(credencial) });
  return { db: fs_.getFirestore(), auth: getAuth(), F: fs_, projeto: credencial.project_id };
}

// Resumo que aparece na página da execução no GitHub.
export function resumo(md) {
  console.log(md.replace(/[*`]/g, ''));
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md + '\n');
}

// Resumo com nomes, matrículas ou senhas. O repositório é público: tudo o que aparece na página da execução
// fica visível para qualquer pessoa. Então o texto vai para a pasta sigilo/, que a rotina guarda cifrada
// (pacote "detalhes", abre com 7-Zip e a senha do segredo COPIA_SENHA). Na página só aparece o aviso.
export function resumoSigiloso(md) {
  // fora de uma execução do GitHub (computador, testes), mostra normalmente
  if (!process.env.GITHUB_STEP_SUMMARY) { console.log(md.replace(/[*`]/g, '')); return; }
  const pasta = process.env.SIGILO_PASTA || 'sigilo';
  fs.mkdirSync(pasta, { recursive: true });
  fs.appendFileSync(path.join(pasta, 'resultado.md'), md + '\n');
  const aviso = 'Resultado com dados pessoais guardado no pacote cifrado "detalhes" desta execução (abrir com 7-Zip e a senha da cópia).';
  console.log(aviso);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, aviso + '\n');
}

// ---- cópia de segurança: JSON que guarda também os tipos do Firestore (data/hora, referência, bytes, ponto) ----
export function codificar(v, F) {
  if (v === null || typeof v !== 'object') return v;
  if (v instanceof F.Timestamp) return { __tipo: 'data', s: v.seconds, n: v.nanoseconds };
  if (v instanceof F.DocumentReference) return { __tipo: 'ref', p: v.path };
  if (v instanceof F.GeoPoint) return { __tipo: 'ponto', lat: v.latitude, lng: v.longitude };
  if (Buffer.isBuffer(v) || v instanceof Uint8Array) return { __tipo: 'bytes', b64: Buffer.from(v).toString('base64') };
  if (Array.isArray(v)) return v.map(x => codificar(x, F));
  const o = {};
  for (const [k, x] of Object.entries(v)) o[k] = codificar(x, F);
  return o;
}
export function decodificar(v, F, db) {
  if (v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map(x => decodificar(x, F, db));
  switch (v.__tipo) {
    case 'data': return new F.Timestamp(v.s, v.n);
    case 'ref': return db.doc(v.p);
    case 'ponto': return new F.GeoPoint(v.lat, v.lng);
    case 'bytes': return Buffer.from(v.b64, 'base64');
  }
  const o = {};
  for (const [k, x] of Object.entries(v)) o[k] = decodificar(x, F, db);
  return o;
}

// Nome do arquivo de uma coleção no pacote da cópia: subcoleção painel/UID/tasks vira painel~UID~tasks.
export const arquivoDe = c => c.replaceAll('/', '~');
export const gravarGz = (arq, obj) => fs.writeFileSync(arq, zlib.gzipSync(JSON.stringify(obj)));
export const lerGz = arq => JSON.parse(zlib.gunzipSync(fs.readFileSync(arq)).toString('utf8'));
export const tamanho = b => (b > 1048576 ? (b / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB');
