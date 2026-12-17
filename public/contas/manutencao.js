// Dikma Gestão — modo atualização (config/manutencao). Enquanto ligado, só quem ligou (o administrador) vê tudo; os
// demais veem o comunicado e só as abas liberadas abaixo, cada um ainda com as permissões de sempre (perfil, áreas,
// exceções). Desligar devolve tudo como era. Só a tela restringe: os dados e as regras do banco não mudam.

// Abas que continuam abertas durante a atualização, por módulo: a Escala do dia (líderes e quem lança a escala) e a
// Folha de frequência do RH (com Importar planilhas, que abre por ela).
export const LIBERADAS = { operacao: ['esdia'], rh: ['afreq', 'aimport'] };

export const MSG_PADRAO = 'O sistema está passando por uma atualização. Algumas funções estão temporariamente indisponíveis. ' +
  'A Escala do dia e a Frequência continuam funcionando normalmente. Avisaremos quando tudo estiver liberado.';

/** @param {any} m config/manutencao */
export const ativa = m => !!(m && m.on);
/** Quem ligou o modo atualização continua vendo tudo. @param {any} m @param {any} u */
export const isento = (m, u) => !!(m && u && m.por && m.por === u.uid);
/** @param {any} m @param {any} u */
export const restrito = (m, u) => ativa(m) && !isento(m, u);
/** Módulos que a pessoa continua vendo (dos que ela já tem). @param {string[]} ms */
export const modsLiberados = ms => (ms || []).filter(x => !!LIBERADAS[x]);
/** @param {string} mod @param {string} id */
export const abaLiberada = (mod, id) => (LIBERADAS[mod] || []).includes(id);
/** Texto do comunicado. @param {any} m */
export const mensagem = m => String((m && m.msg) || '').trim() || MSG_PADRAO;
