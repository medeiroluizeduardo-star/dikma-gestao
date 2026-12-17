// Atividade fora da programação: o porquê, quem pediu, horário e o que fazer (sem tela; usada pelo Apontar,
// pela Aprovação, pela Programação e pelo Excel de Indicadores › Atividades).
// Gravado na semana em fp['pid|dia'] = { por, nome, em, mot, sol, hr, urg, obs, ed?, edNome? }.
// Registros antigos (antes de 12/2026) têm só { por, nome, em }: continuam valendo, sem os detalhes.

export const MOTIVOS_FP = [
  { k: 'cliente', t: 'Pedido do cliente', d: 'A Arcelor pediu', pedeQuem: true },
  { k: 'lideranca', t: 'Pedido da liderança', d: 'Supervisor, coordenador ou gestor', pedeQuem: true },
  { k: 'emergencia', t: 'Emergência / ocorrência', d: 'Derramamento, vazamento, acidente' },
  { k: 'retrabalho', t: 'Retrabalho / reclamação', d: 'Refazer algo que ficou ruim' },
  { k: 'adiantar', t: 'Adiantar serviço', d: 'Equipe disponível no dia' },
  { k: 'outro', t: 'Outro motivo', d: 'Explique nos detalhes', pedeObs: true },
];
const MOTIVO = Object.fromEntries(MOTIVOS_FP.map(m => [m.k, m]));
export const nomeMotivoFP = k => (MOTIVO[k] ? MOTIVO[k].t : '');
export const MAX_OBS_FP = 300;
const limpa = (s, max) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

// Confere o que foi preenchido e devolve { erro } ou { info } (os campos de detalhe, sem por/nome/em).
// v = { mot, sol, hr, urg, obs, n } · n = quantas atividades foram escolhidas (0 = editar detalhes de uma já incluída)
export function montarDetalhesFP(v, exigeAtividade = true) {
  if (exigeAtividade && !(v.n > 0)) return { erro: 'Escolha pelo menos uma atividade.' };
  const m = MOTIVO[v.mot]; if (!m) return { erro: 'Escolha o motivo.' };
  const obs = limpa(v.obs, MAX_OBS_FP); const sol = limpa(v.sol, 60);
  const hr = /^([01]\d|2[0-3]):[0-5]\d$/.test(String(v.hr || '')) ? v.hr : '';
  if (v.hr && !hr) return { erro: 'Horário inválido (use hh:mm).' };
  if (m.pedeObs && obs.length < 5) return { erro: 'Explique nos detalhes o que precisa ser feito (pelo menos 5 letras).' };
  const info = { mot: m.k }; if (sol) info.sol = sol; if (hr) info.hr = hr; if (v.urg) info.urg = true; if (obs) info.obs = obs;
  return { info };
}

// Partes do resumo, prontas para a tela (cada uma em texto puro).
export function partesFP(fp) {
  if (!fp || typeof fp !== 'object') return { motivo: '', quem: '', hora: '', urg: false, obs: '' };
  return { motivo: nomeMotivoFP(fp.mot), quem: fp.sol || '', hora: fp.hr || '', urg: !!fp.urg, obs: fp.obs || '' };
}
// Uma linha: "Pedido do cliente · pedido por Carlos · 14:00 · urgente · Limpar a canaleta…"
export function textoFP(fp, { comObs = true } = {}) {
  const p = partesFP(fp);
  return [p.motivo, p.quem && `pedido por ${p.quem}`, p.hora && `às ${p.hora}`, p.urg && 'urgente', comObs && p.obs].filter(Boolean).join(' · ');
}
export const temDetalhesFP = fp => !!(fp && typeof fp === 'object' && fp.mot);
