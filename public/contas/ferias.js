// Dikma Gestão — férias de cada colaborador (sem tela): usadas pela ficha e pelos filtros de RH › Colaboradores.
// Os períodos ficam em ferias/{id} ({ mat, nome, inicio, dias, termino, retorno, limite, mesPlanejado, substituto }).
// Liga o período à pessoa pela matrícula Dikma; sem matrícula, pelo nome (sem acento, maiúsculas).
import { normNome } from './planilhas-adm.js';

const somar = (s, n) => { const d = new Date(s + 'T12:00:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };

// Índice: c (do cadastro) → períodos dele, os planejados sem data primeiro, depois do mais novo para o mais antigo.
// Pela matrícula; pelo nome só o período sem matrícula ou com matrícula que não está no cadastro.
export function indiceFeriasPessoa(lista, cadastro = []) {
  const mats = new Set(cadastro.map(c => String(c.mat)));
  const porMat = new Map(), porNome = new Map();
  const por = (m, k, f) => { const l = m.get(k) || []; l.push(f); m.set(k, l); };
  for (const f of lista || []) {
    if (f.mat && (mats.has(String(f.mat)) || !cadastro.length)) por(porMat, String(f.mat), f);
    else if (f.nome) por(porNome, normNome(f.nome), f);
  }
  return c => {
    if (!c) return [];
    const l = [...(porMat.get(String(c.mat)) || []), ...(porNome.get(normNome(c.nome)) || [])];
    return l.sort((a, b) => String(b.inicio || '9999').localeCompare(String(a.inicio || '9999')));
  };
}

// Situação de um período hoje.
export function situacaoPeriodo(f, hoje) {
  if (!f.inicio) return { t: 'Sem data', s: 'neutro' };
  if (f.termino && f.termino < hoje) return { t: 'Realizada', s: 'ok' };
  if (f.st === 'pendente' && f.inicio > hoje) return { t: 'Pendente de aprovação', s: 'atencao' };
  if (f.inicio <= hoje) return { t: 'Em férias', s: 'atencao' };
  const n = Math.round((+new Date(f.inicio + 'T12:00:00') - +new Date(hoje + 'T12:00:00')) / 864e5);
  return { t: n === 1 ? 'Começa amanhã' : `Começa em ${n} dias`, s: n <= 15 ? 'atencao' : 'info' };
}

// Resumo das férias de uma pessoa: o período de agora, o próximo marcado e a data limite que ainda pede férias marcadas
// (a mesma conta da antiga aba Férias: limite sem férias marcadas a partir do mês atual).
export function resumoFeriasPessoa(periodos, hoje) {
  const atual = periodos.find(f => f.inicio && f.inicio <= hoje && (f.termino || '') >= hoje) || null;
  const proxima = periodos.filter(f => f.inicio && f.inicio > hoje).sort((a, b) => (a.inicio < b.inicio ? -1 : 1))[0] || null;
  const marcada = periodos.some(f => f.inicio && f.inicio >= hoje.slice(0, 7) + '-01');
  const limites = periodos.map(f => f.limite).filter(Boolean).sort();
  const limite = marcada ? null : (limites.find(l => l >= hoje) || limites[limites.length - 1] || null);
  return { atual, proxima, limite, marcada };
}

// Filtros da lista de Colaboradores.
export const deFeriasHoje = (periodos, hoje) => !!resumoFeriasPessoa(periodos, hoje).atual;
export const feriasEmBreve = (periodos, hoje, dias = 60) => { const p = resumoFeriasPessoa(periodos, hoje).proxima; return !!p && p.inicio <= somar(hoje, dias); };
// Data limite vencida ou nos próximos dias, sem férias marcadas.
export const limiteProximo = (periodos, hoje, dias = 60) => { const l = resumoFeriasPessoa(periodos, hoje).limite; return !!l && l <= somar(hoje, dias); };

// Períodos de férias que não acham ninguém no cadastro (nem pela matrícula, nem pelo nome).
export function feriasSemCadastro(lista, cadastro) {
  const mats = new Set((cadastro || []).map(c => String(c.mat))), nomes = new Set((cadastro || []).map(c => normNome(c.nome)));
  return (lista || []).filter(f => !(f.mat && mats.has(String(f.mat))) && !nomes.has(normNome(f.nome)));
}

// ---- Período aquisitivo, concessivo e saldo (17/12/2026) ----
// A cada 12 meses de casa (período aquisitivo) a pessoa ganha 30 dias, que precisam começar até o fim dos 12 meses
// seguintes (período concessivo, a "data limite"). Os gozos (períodos com início) pagam o aquisitivo mais antigo
// em aberto. Sem descontar faltas (o RH ajusta na ficha, se for o caso).
const anoMais = (d, n) => { const [a, m, dd] = d.split('-').map(Number); const x = new Date(Date.UTC(a + n, m - 1, dd)); if (x.getUTCDate() !== dd) x.setUTCDate(0); return x.toISOString().slice(0, 10); };
export const SIT_SALDO = { vencido: 'Vencidas', logo: 'Vencem em 90 dias', gozar: 'A gozar', aquisicao: 'Em aquisição', quitado: 'Quitadas' };
// adm = 'AAAA-MM-DD' · periodos = [{ inicio, dias }] · hoje. Devolve os aquisitivos (do mais antigo ao mais novo):
// [{ ini, fim, lim, gozados, saldo, sit }] (sit em SIT_SALDO).
export function saldoFerias(adm, periodos, hoje) {
  if (!adm || !/^\d{4}-\d{2}-\d{2}$/.test(adm) || adm > hoje) return [];
  const aq = [];
  for (let ini = adm, n = 0; ini <= hoje && n < 60; ini = anoMais(adm, ++n)) {
    const fim = somar(anoMais(adm, n + 1), -1); aq.push({ ini, fim, lim: somar(anoMais(adm, n + 2), -1), gozados: 0 });
  }
  const gozos = (periodos || []).filter(f => f && f.inicio && +f.dias > 0 && !f.apagado).sort((a, b) => (a.inicio < b.inicio ? -1 : 1));
  for (const g of gozos) {
    let resto = +g.dias;
    for (const a of aq) { if (resto <= 0) break; const livre = 30 - a.gozados; if (livre <= 0) continue; const u = Math.min(livre, resto); a.gozados += u; resto -= u; }
  }
  const em90 = somar(hoje, 90);
  return aq.map(a => {
    const saldo = 30 - a.gozados;
    const sit = saldo <= 0 ? 'quitado' : a.fim >= hoje ? 'aquisicao' : a.lim < hoje ? 'vencido' : a.lim <= em90 ? 'logo' : 'gozar';
    return { ...a, saldo: Math.max(0, saldo), sit };
  });
}
// Resumo da pessoa: o aquisitivo que manda (o mais antigo com saldo já adquirido; senão o em aquisição) e o saldo total adquirido.
export function resumoSaldo(aqs) {
  const abertos = (aqs || []).filter(a => a.saldo > 0 && a.sit !== 'aquisicao');
  const atual = abertos[0] || (aqs || []).find(a => a.sit === 'aquisicao') || null;
  return { atual, saldo: abertos.reduce((s, a) => s + a.saldo, 0), sit: atual ? atual.sit : 'quitado', nVencidos: abertos.filter(a => a.sit === 'vencido').length };
}
