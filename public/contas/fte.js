// Dikma Gestão — FTE do dia (conta sem tela): quantas pessoas trabalharam de fato no dia, em duas linhas.
//   total:     todos os presentes (do coordenador ao operador)
//   operacao:  só quem executa (líderes, operadores e demais colaboradores), sem técnicos, coordenação e supervisão
// Presente = P, atraso e saída antecipada (a pessoa veio). Hora extra fica FORA do FTE e aparece à parte
// (regra da medição: dia só com hora extra conta nas horas extras, não no FTE). Férias, folga e desligado não contam.
import { presente } from './situacao.js';

const semAc = s => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
// Funções que não entram no FTE da operação: técnicos (segurança, processo, enfermagem...), coordenação e supervisão.
export const foraDoFteOperacao = funcao => { const f = semAc(funcao); return /COORDEN|SUPERVIS/.test(f) || /\bTEC(NICO|NICA|\b)/.test(f) || /\bTST\b/.test(f); };

// lista de pessoas ({ funcao }) · sitDe(pessoa) → código do dia ('P', 'FT', 'HE'...)
export function contarFte(lista, sitDe) {
  const r = { total: 0, operacao: 0, he: 0, heOperacao: 0, foraOperacao: 0 };
  for (const p of lista || []) {
    const v = sitDe(p);
    if (v === 'HE') { r.he++; if (!foraDoFteOperacao(p.funcao)) r.heOperacao++; continue; }
    if (!presente(v)) continue;
    r.total++;
    if (foraDoFteOperacao(p.funcao)) r.foraOperacao++; else r.operacao++;
  }
  return r;
}

// Média de vários dias (só os dias já passados ou hoje): soma ÷ número de dias, com uma casa decimal.
export const mediaFte = valores => { const l = (valores || []).filter(v => v != null); return l.length ? Math.round(l.reduce((a, b) => a + b, 0) / l.length * 10) / 10 : null; };
