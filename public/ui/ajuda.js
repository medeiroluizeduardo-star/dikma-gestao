// Ajuda da aba (28/12/2026): o botão "?" ao lado do título abre 3 linhas sobre a tela e o vídeo do manual do assunto.
// Não lê nada do banco. Para mudar um texto, edite AJUDA (a chave é o id da aba em nucleo/navegacao.js › VIEWS).
import { esc, $ } from '../nucleo/base.js';

// Vídeos do manual (entregues junto da apostila; o nome é o que a pessoa procura no arquivo).
const VID = {
  ini: '01 · Primeiros passos', lider: '02 · Líder', sup: '03 · Supervisor', seg: '04 · Segurança',
  rh: '05 · RH', ind: '06 · Gestor e Indicadores', adm: '07 · Administrador'
};
// [o que é, como usar, dica] e o vídeo do manual.
export const AJUDA = {
  notif: ['Sua tela de entrada: os atalhos da sua função e o que precisa de você hoje, em todos os seus módulos.', 'Toque num atalho para ir direto à tela, ou em Abrir num item da lista. Abre sozinha na primeira vez do dia.', 'Conta com os dados já abertos neste aparelho, sem gastar leituras do banco.', 'ini'],
  meuturno: ['Sua tela de entrada: o resumo do turno e a passagem para o próximo líder.', 'Use os 3 botões para a Chamada, o Apontar e as Pendências. Antes de sair, deixe o recado na Passagem de turno.', 'Esquecidas: o mesmo local ficou sem fazer nas últimas 3 vezes em que estava programado.', 'lider'],
  apontar: ['Marca o que foi feito em cada local da rota e acompanha a aprovação, num lugar só.', 'Escolha a rota e o dia, toque no local e marque Feito ou Não feito (com o motivo). As fotos entram no mesmo passo. Em Aprovação: Pendentes, Reprovadas, Aprovadas e Histórico.', 'Só o supervisor, o técnico de processo e o administrador aprovam ou reprovam (com o motivo). Reprovada volta para o líder corrigir.', 'lider'],
  pend: ['O que ficou para trás: atividades não feitas, dias sem apontamento e devoluções.', 'Toque no item para ir direto à tela onde se resolve.', 'Local "não feito" 3 dias seguidos aparece no topo, com aviso ao supervisor.', 'sup'],
  oms: ['Solicitações de OM (bloqueio e liberação de equipamento do cliente).', 'O líder abre, o Técnico de Processo aprova e envia, o cliente libera e o eletricista finaliza.', 'A aba Atrasadas mostra o que passou do prazo.', 'lider'],
  quedazero: ['Registro das quedas de material e da limpeza (Queda zero).', 'Escolha o local, registre a ocorrência com foto e marque quando limpar.', 'O relatório fotográfico sai em PowerPoint pelo botão do topo.', 'lider'],
  elanc: ['Lançamentos do dia e paradas de cada equipamento.', 'Lance o equipamento, o operador e o horário; registre a parada com a causa e a hora, e libere quando voltar.', 'Parada sem liberação há mais de 2 horas gera aviso no celular.', 'lider'],
  eequipe: ['Quem opera cada equipamento e a frota de cada área.', 'Toque no equipamento da Frota para definir a área, o local e a revisão por horas de uso.', 'O quadro Revisão por horas de uso fica amarelo a partir de 90% e vermelho quando passou.', 'lider'],
  epreuso: ['Checklist de pré-uso do equipamento, feito pelo operador no celular.', 'Leia o QR do crachá e o do equipamento e responda os itens.', 'Item crítico reprovado pede a confirmação da parada.', 'lider'],
  segpreuso: ['Pré-uso dos equipamentos: o checklist que o operador faz no celular de campo antes de usar a máquina.', 'Painel mostra o dia; Não conformidades acompanha cada problema até concluir (ação, responsável e prazo).', 'Equipamentos mostra quem mais falha. Reprovado pede o visto e a confirmação da parada.', 'seg'],
  einsp: ['Inspeção 5S de cada equipamento.', 'Escolha o equipamento, responda os itens e salve a nota.', '', 'lider'],
  esdia: ['Quem veio, quem faltou e onde cada um está hoje.', 'Toque na pessoa para mudar a situação (falta, atestado, hora extra...). No fim, envie o dia para o RH validar.', 'Antes de sair, use a Passagem de turno para deixar o recado ao próximo líder.', 'lider'],
  opmes: ['Escala do mês: em que rota cada pessoa trabalha.', 'Confira o quadro por rota e aprove ou devolva o que foi enviado.', '', 'sup'],
  esdim: ['Quantas pessoas cada rota precisa e quantas tem.', 'Compare o necessário com o que está na escala.', 'O quadro "Próximos 30 dias" mostra os dias que vão ficar abaixo do necessário por férias e atestados.', 'ind'],
  esbal: ['Balanço do mês: presenças, faltas, férias e afastamentos por área.', 'Use o filtro de área e o mês no topo.', '', 'ind'],
  esfun: ['Efetivo por função comparado com o contratado da Medição.', 'Veja onde sobra ou falta gente de cada função.', '', 'ind'],
  esmes: ['Escala do mês: em que rota cada pessoa trabalha.', 'Monte o rascunho, envie para aprovação e acompanhe a resposta.', 'O RH faz os ajustes depois de aprovada.', 'sup'],
  gcolab: ['Ficha de acompanhamento de cada colaborador.', 'Busque a pessoa e registre conversas, elogios e advertências.', 'O sinal ⚑ marca quem teve 3 ou mais faltas ou atestados em 60 dias: vale uma conversa.', 'sup'],
  greco: ['Programa de reconhecimento: pontos de cada colaborador no mês.', 'Veja o pódio, o extrato de cada pessoa e feche a folha no fim do mês.', '', 'ind'],
  gagenda: ['Sua agenda: compromissos, tarefas e anotações. Só você vê.', 'Toque em + para incluir e marque como feito quando terminar.', '', 'ini'],
  eaval: ['Avaliação mensal dos equipamentos.', 'Dê a nota de cada item no mês.', '', 'ind'],
  rcolab: ['Cadastro dos colaboradores (ficha do RH).', 'Busque pelo nome ou matrícula; o filtro escolhe a unidade.', 'O quadro Vencimentos dos próximos 30 dias junta, por data, fim de experiência, início e volta das férias e a data limite das férias.', 'rh'],
  rferias: ['Férias: marcadas, vencendo e o plano do ano.', 'Marque as férias na ficha da pessoa e confira o calendário.', '', 'rh'],
  afreq: ['Folha de frequência de 16 a 15.', 'Confira o dia a dia de cada pessoa e corrija o que for preciso.', '', 'rh'],
  eshe: ['Horas extras lançadas no período.', 'Confira, ajuste e exporte para a folha.', 'Quem passou do limite de hora extra aparece em vermelho no topo.', 'rh'],
  esjus: ['Justificativas de faltas e atrasos.', 'Busque pelo nome, confira o motivo e o documento.', '', 'rh'],
  ratest: ['Atestados e declarações lançados na Escala e na Frequência.', 'Confira a foto, marque o original recebido e o INSS quando passar de 15 dias.', '', 'rh'],
  aponto: ['Folha de ponto: o ponto da empresa comparado com a escala do dia.', 'O líder corrige a escala e o RH valida o que vale.', '', 'rh'],
  aimport: ['Importar planilhas do RH (ponto, fichas, frequência).', 'Escolha o tipo, selecione o arquivo e confira a prévia antes de gravar.', '', 'rh'],
  ivisao: ['Os indicadores do contrato: resultado, meta e os últimos meses.', 'Toque no indicador para ver o detalhe.', 'Os meses passados vêm do histórico guardado; só o mês atual é calculado na hora.', 'ind'],
  painel: ['Indicadores das atividades: feito, não feito e aprovação por área.', 'Escolha o mês e a área; o Excel e o relatório fotográfico saem pelos botões.', '', 'ind'],
  epainel: ['Disponibilidade e paradas dos equipamentos.', 'Escolha o mês; ▲▼ comparam com o mês anterior.', '', 'ind'],
  qpainel: ['Indicadores da Queda zero.', 'Escolha o período e a área.', '', 'ind'],
  ompainel: ['Indicadores das OMs: prazo, resposta do cliente e recusas.', '', '', 'ind'],
  fpainel: ['Indicadores de frequência de 16 a 15.', 'Presença, ocorrências e férias por área.', '', 'ind'],
  ihist: ['Evolução dos indicadores em 12 meses.', '', '', 'ind'],
  mpainel: ['Painel da Medição do mês e fechamento com trava.', 'Confira o realizado, a glosa e a previsão; feche o mês quando estiver certo.', 'O quadro "Onde estamos perdendo" mostra os 5 maiores motivos de glosa.', 'ind'],
  mconf: ['Conferência da Medição: escala e ponto lado a lado.', 'Confira cada dia e valide.', '', 'ind'],
  gmed: ['Grade do contrato: efetivo real e equipamentos.', '', '', 'ind'],
  cfgeral: ['Ajustes de todos os módulos num lugar só.', '', '', 'adm'],
  cfsaude: ['Saúde do sistema: cópia de segurança, cota do banco e erros.', '', 'Quando a cota do dia passa de 80% (40 mil leituras), o administrador recebe aviso no celular.', 'adm'],
  cfuso: ['Quanto do plano grátis do banco está sendo usado hoje.', '', '', 'adm'],
  usuarios: ['Quem acessa o sistema e o perfil em cada módulo.', 'Toque na pessoa para mudar o perfil ou esconder abas só dela.', '', 'adm'],
  perfis: ['Quais abas cada perfil vê e o que pode fazer.', '', '', 'adm'],
  avisos: ['Avisos no celular, mesmo com o sistema fechado.', 'Ligue neste aparelho e escolha o que quer receber.', 'O Resumo da semana chega às segundas, 7h.', 'ini']
};

export const temAjuda = id => Object.hasOwn(AJUDA, id);
export const botaoAjuda = id => temAjuda(id) ? `<button type="button" class="ajudabtn" data-act="ajuda" data-aba="${esc(id)}" aria-label="Ajuda desta tela">?</button>` : '';

export function abrirAjuda(id, nome) {
  const a = AJUDA[id]; if (!a) return;
  const [oque, como, dica, vid] = a;
  const L = $('layer');
  L.innerHTML = `<div class="scrim" id="scrim"><div class="sheet ajuda" role="dialog" aria-modal="true" aria-label="Ajuda: ${esc(nome)}"><h3>${esc(nome)}</h3><p><b>O que é:</b> ${esc(oque)}</p>${como ? `<p><b>Como usar:</b> ${esc(como)}</p>` : ''}${dica ? `<p class="ajuda-dica"><b>Dica:</b> ${esc(dica)}</p>` : ''}${VID[vid] ? `<p class="small muted">Vídeo do manual: <b>${esc(VID[vid])}</b></p>` : ''}<button class="btn center" data-o="x">Entendi</button></div></div>`;
  const kd = e => { if (e.key === 'Escape') close(); };
  const close = () => { L.innerHTML = ''; document.removeEventListener('keydown', kd); };
  document.addEventListener('keydown', kd);
  $('scrim').onclick = e => { e.stopPropagation(); if (e.target.id === 'scrim' || e.target.closest('[data-o]')) close(); };
  L.querySelector('[data-o]').focus();
}
