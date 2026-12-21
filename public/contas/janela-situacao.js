// Dikma Gestão — contas da janela de situação da Escala do dia (ui/janela-situacao.js): grupos de botões por perfil,
// o que cada situação quer dizer, a sugestão que vem do ponto do Senior, os minutos de atraso/saída, o resumo dos
// últimos 7 dias e "quem mudou". Funções puras (sem banco e sem tela).
import { NOMES_CODIGO } from './situacao.js';
import { compararDia, nomeCod } from './ponto.js';

// Os botões em grupos. Presente fica à parte (botão largo no topo).
// Afastado, Abono, Suspensão e Desligado são decisões do RH: o líder não vê (a não ser a que já está marcada).
export const GRUPOS = [
  { id: 'veio', titulo: 'Veio', cods: ['ATR', 'SA', 'HE'] },
  { id: 'nao', titulo: 'Não veio', cods: ['FT', 'AT', 'F', 'TR', 'ASO'] },
  { id: 'rh', titulo: 'RH', cods: ['AF', 'AB', 'SP', 'DS'], rh: true }
];
// O que cada situação quer dizer (segurar o botão ou "O que significa cada uma")
export const DICA = {
  P: 'Veio e trabalhou o turno normal.',
  ATR: 'Veio, mas chegou depois do horário de entrada. Informe a hora que chegou.',
  SA: 'Veio, mas saiu antes do fim do turno. Informe a hora que saiu.',
  HE: 'Trabalhou além do turno ou num dia de folga, a pedido da Dikma ou da ArcelorMittal.',
  FT: 'Não veio e não trouxe atestado. Pede o motivo e, se precisar, quem cobre.',
  ASO: 'Não pode trabalhar porque o ASO (exame médico) está vencido. Na Medição conta como falta.',
  AT: 'Não veio e trouxe atestado ou declaração. Abre o atestado para a foto ou o PDF.',
  F: 'Folga fora da escala (troca, folga combinada). A folga da escala já aparece sozinha.',
  TR: 'Está em treinamento ou integração e não trabalha na rota.',
  AF: 'Afastado pelo INSS, acidente ou licença. Lançado pelo RH.',
  AB: 'Ausência paga autorizada (abono do gestor, banco de horas, doação de sangue).',
  SP: 'Suspensão disciplinar aplicada pelo RH.',
  DS: 'Saiu da empresa. A partir deste dia não entra mais na escala.'
};

// Grupos que a pessoa vê. lider = perfil líder (sem RH e sem administrador); atual = código marcado hoje.
// Para o líder, o grupo RH some, mas a situação já marcada continua à vista (no grupo "Não veio").
export function gruposDoPerfil({ lider = false, atual = '', varios = false } = {}) {
  return GRUPOS.map(g => {
    let cods = g.cods.filter(c => !(varios && c === 'AT')); // atestado é de uma pessoa só (foto, dias)
    if (g.rh && lider) cods = cods.filter(c => c === atual);
    return { ...g, cods };
  }).filter(g => g.cods.length);
}

// Minutos entre duas horas 'HH:MM' (b - a), virando a meia-noite. Mais de 12 h ou hora inválida = null.
const minDe = t => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(t || '').trim()); return m && +m[1] < 24 && +m[2] < 60 ? +m[1] * 60 + +m[2] : null; };
export function minutosEntre(a, b) {
  const x = minDe(a), y = minDe(b); if (x == null || y == null) return null;
  const d = (y - x + 1440) % 1440; return d > 0 && d <= 720 ? d : null;
}
// Atraso: da entrada do turno até a hora que chegou. Saída antecipada: da hora que saiu até o fim do turno.
export const minutosAtraso = (entradaTurno, chegou) => minutosEntre(entradaTurno, chegou);
export const minutosSaida = (saiu, fimTurno) => minutosEntre(saiu, fimTurno);

// O ponto do Senior do dia (pontoLider: { cod, e, conf }) comparado com a escala ({ v, auto }).
// Devolve { texto, alerta, sugestao: { cod, chegada } | null } ou null quando não há ponto do dia.
// Sugere só códigos que a pessoa pode lançar (codigos) e só quando o ponto e a escala dizem coisas diferentes.
export function lerPonto(ponto, sis, codigos = []) {
  if (!ponto) return null;
  const e = ponto.e || '';
  const texto = `${ponto.cod ? nomeCod(ponto.cod) : 'sem registro'}${e ? ` · entrada ${e}` : ''}`;
  const dif = compararDia({ cod: ponto.cod, conf: ponto.conf, he: 0, sits: [] }, sis);
  if (!dif) return { texto, alerta: '', sugestao: null };
  const alerta = ponto.conf ? 'Batida com problema no ponto: confira' : `O ponto diz ${nomeCod(ponto.cod)}, a escala diz ${nomeCod(sis && sis.v)}`;
  const cod = ponto.cod;
  const ok = !ponto.conf && cod && cod !== (sis && sis.v) && codigos.includes(cod) && cod !== 'AT';
  return { texto, alerta, sugestao: ok ? { cod, chegada: cod === 'ATR' ? e : '', nome: NOMES_CODIGO[cod] || cod } : null };
}

// Últimos 7 dias (do mais antigo até o dia) e as faltas do mês até o dia.
// sitDe(dt) → { v, auto }; datas = os 7 dias em ordem; mes = os dias do mês até o dia.
export function resumoDias(sitDe, datas, mes = []) {
  const dias = datas.map(dt => { const x = sitDe(dt) || {}; return { dt, v: x.v || '', auto: !!x.auto }; });
  const faltas = mes.filter(dt => { const x = sitDe(dt) || {}; return !x.auto && x.v === 'FT'; }).length;
  return { dias, faltas };
}

// Quem mudou a situação do dia (situacao.qm['PESSOA|DATA'] = 'Nome|AAAA-MM-DDTHH:MM|código').
export const marcaQuem = (nome, iso, cod) => [String(nome || '').replace(/\|/g, ' ').trim().slice(0, 60) || 'alguém', String(iso || '').slice(0, 16), cod || ''].join('|');
// Data e hora do aparelho (Brasília no uso normal), no formato 'AAAA-MM-DDTHH:MM'
export const agoraLocal = (d = new Date()) => { const p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };
export function lerQuem(s) {
  if (!s || typeof s !== 'string') return null;
  const [nome = '', em = '', cod = ''] = s.split('|');
  return { nome, em, cod, dia: em.slice(8, 10) + '/' + em.slice(5, 7), hora: em.slice(11, 16) };
}
