// Navegação: abas (VIEWS), os 7 módulos (MODS), barra de baixo do celular e troca de módulo.
// Para mudar o menu, comece por aqui: VIEWS diz em que módulo e grupo cada aba aparece e quem a vê.
import { podeVer } from '../contas/permissoes.js';
import { editaAdm, veHistorico, conjsInd } from '../contas/acessos.js';
import { ME, UI, salvarUI, isAdmin, perfil, admDe, temFichas, modsDe, setsDe, temEquipEm, permCfg, aplicarSet, MODULOS, moduloNovo, SK, manutRestrita } from './estado.js';
import { modsLiberados, abaLiberada } from '../contas/manutencao.js';
import { aprovador, acompanha } from '../calc/atividades.js';
import { trocarTela } from '../ui/shell.js';
import { supConjs } from '../contas/segcalc.js';
import { veTreinos, veOmsU, temMedU } from '../contas/acessos.js';
import { acoes } from './acoes.js';
import { maisUsadas, principais } from './mais-usadas.js';

// Todas as abas do sistema, declaradas uma vez só, já no módulo (mod) e no grupo do menu (grp) em que aparecem.
// mod: all (Avisos no celular, em todos os módulos; abre pelo Mais e pelo menu lateral) · operacao · gestao · seguranca · rh · indicadores · medicao · administracao
// req(): condição pelo usuário logado · reqU(u): condição pelo usuário · ord: ordem na Administração.
// fora: a aba não aparece no menu (abre por um botão da aba pai e por link) · pai: aba que fica marcada no menu.
// livre: todo mundo que tem o módulo vê (não entra em Perfis e permissões).
// desligada: sem nada configurado, nenhum perfil vê (o administrador liga em Perfis ou na exceção da pessoa).
// junto: abas que ocupam um lugar só no menu (o da primeira que a pessoa vê), com um seletor no topo para trocar entre elas.
// sup: aba da Segurança que o supervisor da área vê mesmo sem perfil na Segurança (ele trata as anomalias da área).
// filtros: o que aparece no topo para escolher: m = mês, s = semana, a = área (ex.: 'msa'; sem filtros = nada).
// conj: a aba depende do conjunto (Pátio ou Bateria) e mostra o seletor no topo para quem tem os dois.
// mesDados: a aba precisa das semanas do mês carregadas mesmo sem filtro de mês (Aprovação).
// tela: arquivo que desenha a aba (SG = Segurança, EQ = Equipamentos, GE = fichas, CF = configurações gerais);
//   sem tela, a aba é das Atividades (ou do RH, que tem o próprio arquivo).
// As telas de Equipamentos, fichas e Frequência ficam em equip.js, gestao.js e administrativo.js, carregados quando precisa.
// Pátio e Bateria: o seletor no topo da Operação e da Gestão troca o conjunto (UI.esSet) e mantém a aba.
const opSets = () => setsDe(ME, 'operacao').length > 0;
const geSets = () => setsDe(ME, 'gestao').length > 0;
const opEq = () => temEquipEm(ME, 'operacao');
const geEq = () => temEquipEm(ME, 'gestao');
const temRH = () => !!perfil('rh');
// Horas extras e Justificativas no RH: quem tem o RH e lê as Atividades de algum conjunto (Operação ou Gestão), porque
// as telas usam a presença e o cadastro das Atividades (o banco só entrega a quem tem esse acesso).
const rhSets = () => isAdmin() || (temRH() && setsDe(ME).length > 0);
// Indicadores: conjuntos (Pátio, Bateria) e Equipamentos do escopo de quem tem o módulo.
const indSets = () => setsDe(ME, 'indicadores').length > 0;
const indEq = () => temEquipEm(ME, 'indicadores');
const indConj = () => conjsInd(ME).length > 0;
// Medição: administrador ou perfil no módulo, lendo Pátio ou Bateria (contas/acessos.js › temMedU).
const medOk = () => temMedU(ME);
// Medição por perfil (15/12/2026): Somente leitura do RH (edita a Frequência) só usa a Conferência, para validar os dias;
// os demais de Somente leitura, só o Painel. Gestor, Confere e administrador veem as 3 abas.
const medLeitor = () => !isAdmin() && perfil('medicao') === 'leitor';
const medPainel = () => medOk() && !(medLeitor() && editaAdm(ME));
const medConf = () => medOk() && (!medLeitor() || editaAdm(ME));
const medGrade = () => medOk() && !medLeitor();
export const VIEWS = [
  // Central de avisos (telas/central.js, 29/12/2026): o que precisa da ação da pessoa em todos os módulos dela (pendências,
  // aprovações, prazos e vencimentos). O administrador usa a Central de pendências da Administração (a mesma conta, com tudo).
  // Início por função (31/12/2026): a Central de avisos virou o Início de cada pessoa, com atalhos grandes da função dela
  // (supervisor, técnico, coordenador, gestor, RH, SESMT) antes da lista do que resolver. Abre sozinha na primeira vez do dia.
  { id: 'notif', nome: 'Início', ic: 'sino', grp: 'Conta', mod: 'all', livre: true, tela: 'CT', req: () => !(isAdmin() && UI.modulo === 'administracao') },
  { id: 'avisos', nome: 'Avisos no celular', ic: 'celular', grp: 'Conta', mod: 'all', fora: true, livre: true, sup: true },
  // Histórico de alterações do gestor de cada módulo (só o do módulo dele); o administrador usa o da Administração (cfhist).
  { id: 'historico', nome: 'Registro de alterações', ic: 'relogio', grp: 'Conta', mod: 'all', fora: true, livre: true, req: () => veHistorico(ME) && !isAdmin() },
  // ---- Operação: o dia a dia no campo ----
  // Meu turno (telas/meu-turno.js, 28/12/2026): entrada do líder e do supervisor (Chamada, Apontar, Pendências, resumo e passagem de turno).
  { id: 'meuturno', nome: 'Meu turno', ic: 'presenca', grp: 'Atividades', mod: 'operacao', req: () => opSets() && ['lider', 'supervisor'].includes(perfil('operacao')), conj: true },
  { id: 'apontar', nome: 'Apontar', ic: 'apontar', grp: 'Atividades', mod: 'operacao', req: opSets, filtros: 'ms', conj: true },
  // Aprovação saiu do menu em 29/12/2026: agora é Apontar › Aprovação (link antigo 'aprovar' cai lá, VIEW_NOVA).
  { id: 'pend', nome: 'Pendências', ic: 'pend', grp: 'Atividades', mod: 'operacao', req: opSets, conj: true },
  // OMs (telas/oms.js): o líder abre a solicitação, o Técnico de Processo aprova e envia ao cliente; horas de solicitação, liberação e finalização.
  { id: 'oms', nome: 'Solicitações de OM', ic: 'ficha', grp: 'Atividades', mod: 'operacao', req: () => opSets() && veOmsU(ME, SK), tela: 'OM', conj: true },
  // A aba Apresentação semanal (apres) saiu em 2026-12-01 a pedido; os dados (apres, apub, aresp) e as regras ficaram no banco.
  { id: 'quedazero', nome: 'Queda zero', ic: 'queda', grp: 'Atividades', mod: 'operacao', req: opSets, filtros: 'ms', conj: true },
  { id: 'elanc', nome: 'Lançamentos e paradas', ic: 'lanc', grp: 'Equipamentos', mod: 'operacao', req: opEq, tela: 'EQ', junto: 'opeq' },
  { id: 'eequipe', nome: 'Equipe e frota', ic: 'escala', grp: 'Equipamentos', mod: 'operacao', req: opEq, tela: 'EQ', junto: 'opeq' },
  // Pré-uso (telas/preuso.js, 16/12/2026): o operador faz o checklist no celular de campo (perfil Pré-uso, que só vê
  // esta aba) lendo o QR do crachá e do equipamento. Desde 29/12/2026 a gestão do pré-uso (painel, não conformidades,
  // crachás) fica só em SESMT e Segurança › Pré-uso (segpreuso); aqui sobra só o celular de campo.
  // Executante (30/12/2026): o liderado manda as fotos das atividades da rota de hoje (telas/exec-fotos.js); não aponta.
  { id: 'efotos', nome: 'Fotos da rota', ic: 'cam', grp: 'Atividades', mod: 'operacao', req: () => perfil('operacao') === 'executante', tela: 'XF' },
  { id: 'epreuso', nome: 'Pré-uso', ic: 'ok', grp: 'Equipamentos', mod: 'operacao', req: () => perfil('operacao') === 'preuso', tela: 'PU' },
  { id: 'einsp', nome: 'Inspeção 5S do equipamento', ic: 'capacete', grp: 'Equipamentos', mod: 'operacao', req: opEq, tela: 'EQ', junto: 'opeq' },
  { id: 'esdia', nome: 'Escala do dia', ic: 'presenca', grp: 'Efetivo', mod: 'operacao', req: opSets, filtros: 'msa', conj: true },
  // Escala do mês na Operação (a mesma tela da Gestão): o Técnico de Processo e o coordenador da Operação aprovam ali
  // a escala enviada (aprovação dupla, contas/escala-mes.js).
  { id: 'opmes', nome: 'Escala do mês', ic: 'rota', grp: 'Efetivo', mod: 'operacao', req: () => opSets() && ['tecnico', 'coordenador'].includes(perfil('operacao')), tela: 'EM', conj: true },
  // A aba Atestados da Operação (esatest) saiu em 2026-12-01 a pedido: atestados só no RH › Atestados. O líder continua
  // lançando o atestado (com foto) pela Escala do dia, tocando na pessoa no dia do AT.
  // ---- Gestão: planejar, acompanhar e analisar ----
  { id: 'imprimir', nome: 'Folha do líder', ic: 'print', grp: 'Atividades', mod: 'operacao', req: opSets, fora: true, pai: 'apontar', filtros: 'ms', conj: true },
  { id: 'etiquetas', nome: 'Etiquetas QR das rotas', ic: 'qr', grp: 'Atividades', mod: 'operacao', req: () => opSets() && (acompanha('operacao') || acompanha('gestao') || admDe('ativ')), fora: true, pai: 'apontar', filtros: 'a', conj: true },
  // Efetivo e escala (29/12/2026): as abas Efetivo (Dimensionamento, Balanço, Por função) e Escala do mês viraram uma área
  // só (junto 'efetivo'), com o Calendário do mês na frente: o efetivo completo e a escala de cada pessoa dia a dia
  // (telas/escala-calendario.js, carregada com a Escala do mês).
  { id: 'esmcal', nome: 'Calendário do mês', ic: 'agenda', grp: 'Planejar', mod: 'gestao', req: geSets, filtros: 'ma', conj: true, junto: 'efetivo' },
  // Escala do mês (telas/escala-mes.js): em que rota cada pessoa trabalha no mês, quadro por rota. Supervisor, coordenador
  // e gestor da Gestão montam o rascunho e enviam; o Técnico de Processo e o coordenador aprovam; o RH faz os ajustes.
  { id: 'esmes', nome: 'Escala do mês', ic: 'rota', grp: 'Planejar', mod: 'gestao', req: () => geSets() && (isAdmin() || admDe('ativ') || ['supervisor', 'coordenador', 'gestor'].includes(perfil('gestao'))), tela: 'EM', conj: true, junto: 'efetivo' },
  { id: 'esdim', nome: 'Dimensionamento', ic: 'organograma', grp: 'Planejar', mod: 'gestao', req: geSets, filtros: 'msa', conj: true, junto: 'efetivo' },
  { id: 'esbal', nome: 'Balanço e ausências', ic: 'balanca', grp: 'Planejar', mod: 'gestao', req: geSets, filtros: 'msa', conj: true, junto: 'efetivo' },
  // Por função (21/12/2026): quantitativo de cada função do contrato (executantes, líderes, operadores...) × contratado da Medição.
  { id: 'esfun', nome: 'Efetivo por função', ic: 'organograma', grp: 'Planejar', mod: 'gestao', req: geSets, filtros: 'a', conj: true, junto: 'efetivo' },
  { id: 'gcolab', nome: 'Fichas de acompanhamento', ic: 'ficha', grp: 'Pessoas', mod: 'gestao', req: () => temFichas(ME), tela: 'GE' },
  { id: 'gimpr', nome: 'Impressão das fichas', ic: 'print', grp: 'Pessoas', mod: 'gestao', req: () => temFichas(ME), fora: true, pai: 'gcolab', tela: 'GE' },
  // Minha agenda (telas/agenda.js): compromissos, tarefas e anotações de cada pessoa; só ela vê (firestore.rules › agenda).
  // desligada: começa sem acesso para todos os perfis; o administrador liga em Perfis e permissões ou na exceção da pessoa.
  // As abas Tratativas (gtrat) e Causas e ações (causas) saíram em 2026-11-26; os dados ficaram guardados no banco.
  { id: 'greco', nome: 'Reconhecimento', ic: 'trofeu', grp: 'Pessoas', mod: 'gestao', req: () => geSets() && (isAdmin() || ['gestor', 'coordenador', 'supervisor', 'lider'].includes(perfil('gestao'))), tela: 'RC', conj: true },
  { id: 'gagenda', nome: 'Minha agenda', ic: 'agenda', grp: 'Pessoas', mod: 'gestao', desligada: true, tela: 'AG' },
  // Medição do contrato (era do Meu painel): faltas, horas extras, horas perdidas e ICCC/ICCP do mês, com o "lançado"
  // de todos (telas/medicao.js). Vê: Gestor, Coordenador e Administrativo; marca e digita: Gestor e Coordenador.
  { id: 'eaval', nome: 'Avaliação mensal', ic: 'estrela', grp: 'Pessoas', mod: 'gestao', req: geEq, tela: 'EQ', junto: 'geeq' },
  // ---- SESMT (telas/sesmt.js, contas/sesmt.js): painel, planos de ação de todas as origens, registros do SESMT e o
  // planejamento. Supervisor da área (sup) vê o que é da área dele e executa as ações da área; o responsável por uma
  // ação a vê em Planos de ação. As abas juntas (junto) ocupam um lugar só no menu.
  { id: 'sespainel', nome: 'Painel do SESMT', ic: 'painel', grp: 'SESMT', mod: 'seguranca', sup: true, tela: 'SE' },
  { id: 'sesacoes', nome: 'Planos de ação', ic: 'alvo', grp: 'SESMT', mod: 'seguranca', sup: true, tela: 'SE' },
  { id: 'sessop', nome: 'Anomalias SOPSIF', ic: 'anomalia', grp: 'SESMT', mod: 'seguranca', sup: true, tela: 'SE' },
  { id: 'sesfps', nome: 'Inspeção FPS', ic: 'lupa', grp: 'SESMT', mod: 'seguranca', sup: true, tela: 'SE', junto: 'sesinsp' },
  { id: 'sescant', nome: 'Inspeção de canteiro', ic: 'grade', grp: 'SESMT', mod: 'seguranca', sup: true, tela: 'SE', junto: 'sesinsp' },
  { id: 'sescam', nome: 'Caminhada segura', ic: 'apontar', grp: 'SESMT', mod: 'seguranca', sup: true, tela: 'SE' },
  { id: 'sesdcp', nome: 'DCP', ic: 'nota', grp: 'SESMT', mod: 'seguranca', sup: true, tela: 'SE' },
  { id: 'sescap', nome: 'Troca de capacete', ic: 'capacete', grp: 'SESMT', mod: 'seguranca', sup: true, tela: 'SE' },
  { id: 'sestrab', nome: 'Plano de trabalho', ic: 'agenda', grp: 'SESMT', mod: 'seguranca', sup: true, tela: 'SE', junto: 'sesplan' },
  { id: 'sesplano', nome: 'Plano de segurança', ic: 'plano', grp: 'SESMT', mod: 'seguranca', sup: true, tela: 'SE', junto: 'sesplan' },
  // ---- Segurança: registros de interação e de anomalia (telas/seguranca.js) ----
  { id: 'sginter', nome: 'Interações', ic: 'conversa', grp: 'Registros', mod: 'seguranca', sup: true, tela: 'SG' },
  { id: 'sganom', nome: 'Anomalias', ic: 'anomalia', grp: 'Registros', mod: 'seguranca', sup: true, tela: 'SG' },
  { id: 'sgcartao', nome: 'Cartão Amarelo', ic: 'cartao', grp: 'Registros', mod: 'seguranca', sup: true, tela: 'SG' },
  // Cartão de Segurança com QR (23/12/2026): caixa de entrada do que chega pelo cartão, Eu vi você e os cartões (telas/cartao-seg.js).
  { id: 'sgcart', nome: 'Cartão de segurança', ic: 'qr', grp: 'Registros', mod: 'seguranca', sup: true, tela: 'CS' },
  // Inspeções de 5S, segurança e da área (telas/inspecoes.js; vieram do Campo do Meu painel). Não OK vira anomalia.
  // Pré-uso dos equipamentos (29/12/2026: saiu da Operação e ficou só aqui): painel do dia, não conformidades com
  // tratamento, equipamentos com irregularidade, histórico, crachás e QR. O supervisor da área (sem perfil na
  // Segurança) também vê (sup), para dar o visto e confirmar a parada.
  { id: 'segpreuso', nome: 'Pré-uso', ic: 'ok', grp: 'Registros', mod: 'seguranca', sup: true, tela: 'PU' },
  { id: 'sginsp', nome: 'Inspeções', ic: 'lupa', grp: 'Registros', mod: 'seguranca', sup: true, tela: 'SG' },
  { id: 'sgtrein', nome: 'Treinamentos e ASO', ic: 'capacete', grp: 'Registros', mod: 'seguranca', sup: true, req: () => veTreinos(ME), tela: 'SG' },
  // ---- RH: cadastro dos colaboradores com as férias na ficha (colaboradores.js) e frequência (administrativo.js). Importar abre pela Folha de frequência ----
  { id: 'rcolab', nome: 'Colaboradores', ic: 'users', grp: 'Cadastro', mod: 'rh', req: temRH, tela: 'CO' },
  // Férias: controle do mês, plano do ano e pendências (telas/ferias-plano.js); os períodos continuam na ficha de cada um.
  { id: 'rferias', nome: 'Férias', ic: 'ferias', grp: 'Cadastro', mod: 'rh', req: temRH, tela: 'FP' },
  { id: 'afreq', nome: 'Folha de frequência', ic: 'freq', grp: 'Frequência', mod: 'rh', req: temRH },
  // Horas extras e Justificativas (telas/horas-justificativas.js): vieram da Operação › Efetivo em 2026-12-01. Os dados são
  // os mesmos (presença do mês); o líder continua justificando pela Escala do dia (toque na pessoa › Justificar).
  // conj: Pátio, Bateria ou Sinter (os conjuntos que a pessoa lê nas Atividades).
  { id: 'eshe', nome: 'Banco de horas extras', ic: 'relogio', grp: 'Frequência', mod: 'rh', req: rhSets, filtros: 'ma', conj: true, junto: 'horas' },
  { id: 'esjus', nome: 'Justificativas', ic: 'nota', grp: 'Frequência', mod: 'rh', req: rhSets, filtros: 'ma', conj: true, junto: 'horas' },
  // Atestados lançados pelos líderes (telas/atestados.js): conferir, recusar, original, INSS, lista da folha e indicador.
  // Dado de saúde: só o RH · Administrativo e o administrador (o banco também só entrega a eles e a quem lançou).
  { id: 'ratest', nome: 'Atestados e declarações', ic: 'cam', grp: 'Frequência', mod: 'rh', req: () => editaAdm(ME), tela: 'AT' },
  // Folha de ponto (telas/folha-ponto.js): importa o ponto do Senior toda manhã e mostra as diferenças com a Escala do dia.
  // Batidas são dado pessoal: só o RH · Administrativo e o administrador (o banco também só entrega a eles).
  { id: 'aponto', nome: 'Folha de ponto', ic: 'relogio', grp: 'Frequência', mod: 'rh', req: () => editaAdm(ME) },
  { id: 'aimport', nome: 'Importar planilhas', ic: 'planilha', grp: 'Frequência', mod: 'rh', req: () => editaAdm(ME), fora: true, pai: 'afreq' },
  // ---- Indicadores: os painéis de todos os módulos, só para ver (acesso.indicadores, escolhido por pessoa em Usuários) ----
  // Cada aba usa os dados do escopo da pessoa (Pátio, Bateria, Equipamentos); o "Vê" com área no cadastro vê só a dele.
  // As telas são as mesmas de antes (vinham da Operação, Gestão, Segurança e RH): os ids não mudaram, então links
  // antigos e o que ficou salvo no aparelho caem aqui (ensureModulo leva para o módulo da aba).
  // Visão geral: os 8 indicadores do contrato com meta (telas/contrato.js); Histórico: 12 meses, com Excel.
  { id: 'ivisao', nome: 'Visão geral', ic: 'medidor', grp: 'Indicadores', mod: 'indicadores', req: indSets, tela: 'IC' },
  { id: 'painel', nome: 'Atividades', ic: 'painel', grp: 'Indicadores', mod: 'indicadores', req: indSets, filtros: 'msa', conj: true },
  { id: 'resumo', nome: 'Resumo das atividades', ic: 'print', grp: 'Indicadores', mod: 'indicadores', req: indSets, filtros: 'msa', fora: true, pai: 'painel' },
  { id: 'epainel', nome: 'Equipamentos', ic: 'equip', grp: 'Indicadores', mod: 'indicadores', req: indEq, junto: 'ieq', tela: 'EQ' },
  { id: 'eresumo', nome: 'Resumo dos equipamentos', ic: 'print', grp: 'Indicadores', mod: 'indicadores', req: indEq, fora: true, pai: 'epainel' },
  { id: 'eanal', nome: 'Análises de equipamentos', ic: 'tendencia', grp: 'Indicadores', mod: 'indicadores', req: indEq, tela: 'EQ', junto: 'ieq' },
  { id: 'qpainel', nome: 'Queda zero', ic: 'queda', grp: 'Indicadores', mod: 'indicadores', req: indSets, filtros: 'ma', conj: true },
  // OMs (telas/oms-indicadores.js): aderência à programação, liberação no prazo do cliente, recusas e documentação pronta.
  { id: 'ompainel', nome: 'OMs', ic: 'ficha', grp: 'Indicadores', mod: 'indicadores', req: indConj, tela: 'OI' },
  { id: 'sgpainel', nome: 'Segurança', ic: 'escudo', grp: 'Indicadores', mod: 'indicadores', req: indConj, tela: 'SG' },
  // Pessoas: frequência (dados do RH) e, para quem já tem as Fichas de acompanhamento na Gestão, os indicadores das fichas.
  { id: 'fpainel', nome: 'Frequência', ic: 'percent', grp: 'Indicadores', mod: 'indicadores', req: indConj, junto: 'ipes' },
  { id: 'gpainel', nome: 'Fichas de acompanhamento', ic: 'ficha', grp: 'Indicadores', mod: 'indicadores', req: () => temFichas(ME), tela: 'GE', junto: 'ipes' },
  { id: 'fresumo', nome: 'Resumo da frequência', ic: 'texto', grp: 'Indicadores', mod: 'indicadores', req: indConj, fora: true, pai: 'fpainel' },
  { id: 'ihist', nome: 'Evolução em 12 meses', ic: 'tendencia', grp: 'Indicadores', mod: 'indicadores', req: indSets, tela: 'IC' },
  // ---- Medição (7º módulo): a base do faturamento ao cliente. Tudo em telas/medicao.js (MD), que usa
  // telas/medicao-contrato.js (a grade, com Efetivo real e Equipamentos) e telas/medicao-modulo.js (Painel e fechamento, Conferência).
  // A grade continua com o id gmed (era Gestão › Medição): links antigos abrem aqui.
  { id: 'mpainel', nome: 'Painel e fechamento', ic: 'painel', grp: 'Medição', mod: 'medicao', req: medPainel, tela: 'MD' },
  { id: 'mconf', nome: 'Conferência', ic: 'lupa', grp: 'Medição', mod: 'medicao', req: medConf, tela: 'MD' },
  // Efetivo real e Equipamentos e glosa ficam dentro da grade (recolhidos) desde 15/12/2026: mefetivo/mequip caem no início.
  { id: 'gmed', nome: 'Medição do contrato', ic: 'planilha', grp: 'Medição', mod: 'medicao', req: medGrade, tela: 'MD' },
  // ---- Administração: ajustes de todos os módulos. 'Completa' vê tudo; 'Dos módulos', só os dos módulos em que é Gestor ----
  // Conferência, Consumo do banco, Erros, Uso das abas e Limpeza abrem por botões no topo do Painel do sistema; Gerador de meses, no topo do Plano padrão.
  // Fotos (regras e arquivo), Fichas (tipos e importar) e Acessos (usuários e perfis) ocupam um lugar só no menu, com seletor no topo.
  { id: 'cfgeral', nome: 'Painel do sistema', ic: 'grade', grp: 'Sistema e auditoria', mod: 'administracao', ord: 1, req: () => isAdmin(), tela: 'CF' },
  // Central de pendências (telas/central.js): tudo o que pede ação nos módulos, com responsável, atraso e prioridade.
  { id: 'cfpend', nome: 'Central de pendências', ic: 'alvo', grp: 'Sistema e auditoria', mod: 'administracao', ord: 1.05, req: () => isAdmin(), tela: 'CT' },
  { id: 'cfsaude', nome: 'Saúde do sistema', ic: 'ok', grp: 'Sistema e auditoria', mod: 'administracao', ord: 1.1, req: () => isAdmin(), tela: 'CF', fora: true, pai: 'cfgeral' },
  { id: 'cfconf', nome: 'Conferência do cadastro', ic: 'lupa', grp: 'Sistema e auditoria', mod: 'administracao', ord: 1.2, req: () => isAdmin(), tela: 'CF', fora: true, pai: 'cfgeral' },
  { id: 'cfuso', nome: 'Consumo do banco de dados', ic: 'medidor', grp: 'Sistema e auditoria', mod: 'administracao', ord: 1.4, req: () => isAdmin(), tela: 'CF', fora: true, pai: 'cfgeral' },
  { id: 'cferros', nome: 'Erros nos aparelhos', ic: 'celular', grp: 'Sistema e auditoria', mod: 'administracao', ord: 1.5, req: () => isAdmin(), tela: 'CF', fora: true, pai: 'cfgeral' },
  { id: 'cfabas', nome: 'Uso das abas', ic: 'painel', grp: 'Sistema e auditoria', mod: 'administracao', ord: 1.52, req: () => isAdmin(), tela: 'CF', fora: true, pai: 'cfgeral' },
  { id: 'cfhist', nome: 'Registro de alterações', ic: 'relogio', grp: 'Sistema e auditoria', mod: 'administracao', ord: 1.55, req: () => isAdmin(), tela: 'CF', fora: true, pai: 'cfgeral' },
  { id: 'cflgpd', nome: 'LGPD · descarte por prazo', ic: 'escudo', grp: 'Sistema e auditoria', mod: 'administracao', ord: 1.65, req: () => isAdmin(), tela: 'CF', fora: true, pai: 'cfgeral' },
  { id: 'cflimpa', nome: 'Limpeza de dados', ic: 'lixo', grp: 'Sistema e auditoria', mod: 'administracao', ord: 1.6, req: () => isAdmin(), tela: 'CF', fora: true, pai: 'cfgeral' },
  // Processos e rotina (telas/processos.js): os processos do analista e a rotina do dia (era Processos do Meu painel).
  { id: 'cfproc', nome: 'Processos e rotina', ic: 'prog', grp: 'Regras do negócio', mod: 'administracao', ord: 3.1, req: () => isAdmin(), tela: 'PR' },
  { id: 'cffun', nome: 'Funções', ic: 'etiqueta', grp: 'Pessoas e acessos', mod: 'administracao', ord: 9.5, req: () => isAdmin(), tela: 'FN' },
  { id: 'cfescala', nome: 'Escalas e turnos', ic: 'turno', grp: 'Regras do negócio', mod: 'administracao', ord: 3, req: () => admDe('escala'), tela: 'CF' },
  { id: 'config', nome: 'Rotas e configurações', ic: 'rota', grp: 'Cadastros', mod: 'administracao', ord: 5, req: () => admDe('ativ') },
  { id: 'plano', nome: 'Plano padrão', ic: 'plano', grp: 'Cadastros', mod: 'administracao', ord: 5.1, req: () => admDe('ativ') },
  { id: 'gerador', nome: 'Gerador de meses', ic: 'gerador', grp: 'Cadastros', mod: 'administracao', ord: 5.2, req: () => admDe('ativ'), fora: true, pai: 'plano' },
  { id: 'cffotos', nome: 'Fotos das atividades', ic: 'cam', grp: 'Sistema e auditoria', mod: 'administracao', ord: 1.7, req: () => isAdmin(), tela: 'CF', junto: 'fotos' },
  { id: 'cfarqfotos', nome: 'Relatórios e arquivo de fotos', ic: 'arquivo', grp: 'Sistema e auditoria', mod: 'administracao', ord: 1.71, req: () => isAdmin(), tela: 'CF', junto: 'fotos' },
  { id: 'econfig', nome: 'Equipamentos', ic: 'equip', grp: 'Cadastros', mod: 'administracao', ord: 5.3, req: () => admDe('equip'), tela: 'EQ' },
  { id: 'gtipos', nome: 'Tipos de ocorrência', ic: 'etiqueta', grp: 'Cadastros', mod: 'administracao', ord: 5.4, req: () => admDe('fichas'), tela: 'GE', junto: 'fichas' },
  { id: 'sgconfig', nome: 'Segurança', ic: 'escudo', grp: 'Cadastros', mod: 'administracao', ord: 5.5, req: () => admDe('seg'), tela: 'SG' },
  // Checklists do SESMT (FPS, 5S, NR-18, NR-24): o administrador e o Gestor da Segurança com a Administração 'Dos módulos'.
  { id: 'sescheck', nome: 'Checklists do SESMT', ic: 'texto', grp: 'Cadastros', mod: 'administracao', ord: 5.6, req: () => admDe('seg'), tela: 'SE' },
  { id: 'gimport', nome: 'Importar dados das fichas', ic: 'dl', grp: 'Cadastros', mod: 'administracao', ord: 5.45, req: () => isAdmin(), tela: 'GE', junto: 'fichas' },
  { id: 'usuarios', nome: 'Usuários e acessos', ic: 'users', grp: 'Pessoas e acessos', mod: 'administracao', ord: 9, req: () => isAdmin(), tela: 'CF', junto: 'acessos' },
  { id: 'perfis', nome: 'Perfis e permissões', ic: 'key', grp: 'Pessoas e acessos', mod: 'administracao', ord: 9.1, req: () => isAdmin(), tela: 'CF', junto: 'acessos' }
];
// Subtítulo (topo) das abas de Equipamentos, fichas e Frequência.
export const SUB_E = {
  epainel: 'Produtividade da operação de equipamentos', elanc: 'Alocações do dia e paradas dos equipamentos',
  eequipe: 'Operadores, situação, frota e escala do mês', einsp: 'Checklist de 5S no equipamento e segurança', eaval: 'Notas do mês por operador',
  eanal: 'Evolução mensal e qualidade dos lançamentos', econfig: 'Turnos, metas, pesos, causas e feriados dos equipamentos'
};
export const SUB_G = {
  gpainel: 'Indicadores das fichas de acompanhamento',
  gcolab: 'Integração, ocorrências e assinaturas de cada colaborador',
  gimpr: 'Ficha (Folhas 1 e 2) e via de assinatura',
  gimport: 'Colaboradores e ocorrências a partir de uma planilha',
  gtipos: 'Tipos, texto padrão e o que vai para a Folha 1'
};
export const SUB_A = {
  rcolab: 'Cadastro único: dados, matrículas Dikma e Arcelor, área, rota, liderança e férias',
  rferias: 'Quem sai em cada mês, plano do ano, aviso de 30 dias, data limite e turmas com gente demais',
  afreq: 'Folha de 16 a 15 e o efetivo enviado pelos líderes',
  aponto: 'O ponto do Senior conferido com a Escala do dia',
  aimport: 'Planilhas de frequência e de férias'
};
export const SUB_S = {
  sgtrein: 'NRs, ASO e outros treinamentos: quem está vencido, quem vence em 30 dias e importação por planilha',
  sginter: 'Registros de interação: riscos e desvios vistos em campo',
  sganom: 'O que pede atenção agora e a fila das anomalias: situação, responsável e prazo',
  sginsp: '5S, segurança e limpeza da área, com nota: o que estiver Não OK vira anomalia na fila',
  sgcartao: 'Direito ao Trabalho Seguro: cartões dados em campo e a validação do líder ou da segurança',
  sgcart: 'O que os colaboradores registram pelo cartão com QR, o "Eu vi você fazendo certo" e os cartões',
  sgpainel: 'Os números do mês, a evolução, as áreas e os treinamentos',
  sgconfig: 'Áreas, tipos de atividade, regimes e desvios dos formulários',
  sespainel: 'Prioridades, ações, planejamento, inspeções e caminhadas, com filtros',
  sesacoes: 'Todas as ações do SESMT, de qualquer origem: responsável, prazo, situação e evidência',
  sessop: 'Anomalias registradas no SOPSIF: responsável, plano de ação, prazo e as ações ligadas',
  sesfps: 'Inspeções FPS com o checklist da empresa: o que não estiver conforme vira ação',
  sescant: '5S, NR-18 e NR-24 com checklist e % de conformidade: o que não estiver conforme vira ação',
  sescam: 'Caminhadas de segurança: boas práticas, desvios e as ações geradas',
  sesdcp: 'Divulgação com Participação: a ocorrência, as 5 perguntas, os participantes e as ações',
  sescap: 'Colaboradores novos na área: líder, início, troca do capacete, nota e ranking',
  sestrab: 'Atividades do SESMT programadas na semana e no mês: previstas, realizadas e atrasadas',
  sesplano: 'Planos de segurança em etapas: andamento, prazos, indicadores e metas',
  sescheck: 'Itens das inspeções FPS, 5S, NR-18 e NR-24 e o requisito interno de cada um'
};
// Nome curto oficial de cada aba: o mesmo no menu lateral, na barra de baixo do celular e no "Mais". O título da tela usa o nome completo.
const CURTO = { notif: 'Início', gcolab: 'Fichas', sgtrein: 'Treinamentos', afreq: 'Frequência', esdia: 'Escala', esbal: 'Balanço', esfun: 'Por função', esdim: 'Efetivo', esmcal: 'Calendário', esmes: 'Escala do mês', opmes: 'Escala do mês', eshe: 'Horas extras', etiquetas: 'Etiquetas', elanc: 'Lançamentos', eequipe: 'Equipe', einsp: 'Inspeção 5S', eaval: 'Avaliação', eanal: 'Análises', resumo: 'Resumos', gimpr: 'Impressão', cfsaude: 'Saúde', cfconf: 'Conferência', cfescala: 'Escalas', cfuso: 'Consumo do banco', cferros: 'Erros', cfabas: 'Uso das abas', cflimpa: 'Limpeza', cflgpd: 'LGPD', cfhist: 'Alterações', usuarios: 'Usuários', perfis: 'Perfis', aimport: 'Importar', aponto: 'Ponto', gimport: 'Importar fichas', gtipos: 'Fichas', config: 'Rotas', plano: 'Plano padrão', gerador: 'Gerador de meses', cffotos: 'Fotos', cfarqfotos: 'Arquivo de fotos', sgpainel: 'Segurança', sgconfig: 'Segurança', fresumo: 'Resumo', eresumo: 'Resumo', fpainel: 'Pessoas', painel: 'Atividades', epainel: 'Equipamentos', qpainel: 'Queda zero', gpainel: 'Fichas', ivisao: 'Visão geral', ihist: 'Evolução', gmed: 'Medição do contrato', mpainel: 'Painel', mconf: 'Conferência', mefetivo: 'Efetivo real', mequip: 'Equipamentos', mfecha: 'Fechamento', gagenda: 'Agenda', sespainel: 'Painel SESMT', sesacoes: 'Planos de ação', sessop: 'SOPSIF', sescam: 'Caminhada', sescheck: 'Checklists SESMT', greco: 'Reconhecimento', cfproc: 'Processos', oms: 'OMs', ompainel: 'OMs' };
// Nome no seletor do topo das abas juntas (junto).
export const NOME_JUNTO = { esdia: 'Escala do dia', eshe: 'Horas extras', esjus: 'Justificativas', esatest: 'Atestados', elanc: 'Lançamentos', eequipe: 'Equipe e frota', einsp: 'Inspeção 5S', eaval: 'Avaliação mensal', eanal: 'Análises', usuarios: 'Usuários', perfis: 'Perfis', epainel: 'Indicadores', fpainel: 'Frequência', gpainel: 'Fichas', cffotos: 'Regras das fotos', cfarqfotos: 'Arquivo e relatórios', gtipos: 'Tipos de ocorrência', gimport: 'Importar planilha', esmcal: 'Calendário do mês', esmes: 'Escala do mês (rotas)', esdim: 'Dimensionamento', esbal: 'Balanço da semana', esfun: 'Por função', sesfps: 'FPS', sescant: 'Canteiro (5S, NR-18, NR-24)', sestrab: 'Plano de trabalho', sesplano: 'Plano de segurança' };
// Nome do seletor (leitor de tela) de cada grupo de abas juntas.
export const ROTULO_JUNTO = { ieq: 'Equipamentos', ipes: 'Pessoas', efetivo: 'Efetivo e escala', fotos: 'Fotos', fichas: 'Fichas', horas: 'Horas e justificativas', opeq: 'Equipamentos', geeq: 'Equipamentos', acessos: 'Acessos', sesinsp: 'Inspeções do SESMT', sesplan: 'Planejamento do SESMT' };
// Nome no menu das abas juntas: o mesmo, qualquer que seja a primeira que a pessoa vê.
const MENU_JUNTO = { ieq: 'Equipamentos', ipes: 'Pessoas', efetivo: 'Efetivo e escala', fotos: 'Fotos', fichas: 'Fichas', horas: 'Horas e justificativas', opeq: 'Equipamentos', geeq: 'Equipamentos', acessos: 'Acessos', sesinsp: 'Inspeções SESMT', sesplan: 'Planejamento' };
export const nomeCurto = v => (v && (MENU_JUNTO[v.junto] || CURTO[v.id] || v.nome)) || '';
// Os 6 módulos (seletor de módulo). key = mod das abas; inicio = aba que abre ao entrar no módulo.
export const MODS = {
  operacao: { nome: 'Operação', curto: 'Operação', sub: 'Apontar, aprovação, equipamentos e escala', key: 'operacao', inicio: 'apontar' },
  gestao: { nome: 'Gestão', curto: 'Gestão', sub: 'Escala, efetivo e fichas', key: 'gestao', inicio: 'esmcal' },
  // SESMT e Segurança (era a Segurança, 14/12/2026): abre no Painel do SESMT; o painel antigo da Segurança está em Indicadores.
  seguranca: { nome: 'SESMT e Segurança', curto: 'SESMT', sub: 'SESMT, planos de ação, inspeções, anomalias e treinamentos', key: 'seguranca', inicio: 'sespainel' },
  rh: { nome: 'RH', curto: 'RH', sub: 'Colaboradores, frequência e férias', key: 'rh', inicio: 'afreq' },
  indicadores: { nome: 'Indicadores', curto: 'Indicadores', sub: 'Contrato, atividades, equipamentos e pessoas', key: 'indicadores', inicio: 'ivisao' },
  medicao: { nome: 'Medição', curto: 'Medição', sub: 'Conferência e fechamento da medição do contrato', key: 'medicao', inicio: 'mpainel' },
  administracao: { nome: 'Administração', curto: 'Administração', sub: 'Configurações, usuários e perfis', key: 'administracao', inicio: 'cfgeral' }
};
// Itens do seletor de módulos: os módulos que a pessoa tem.
// No modo atualização, só os módulos com aba liberada (Operação › Escala do dia, RH › Frequência).
export const modsNav = () => (manutRestrita() ? modsLiberados(modsDe(ME)) : modsDe(ME));
export const modsMenu = () => modsNav();
export const mesmoItem = (a, b) => a === b;
export const subMod = m => MODS[m].sub;
// Abas do módulo aberto que esta pessoa vê (Avisos no celular vale em todos).
export const viewsDoModulo = () => {
  const m = UI.modulo;
  // Supervisor da área sem perfil na Segurança: vê as abas marcadas com sup (as anomalias e interações da área dele).
  const supSeg = m === 'seguranca' && !perfil('seguranca') && supConjs(ME).length > 0;
  const l = VIEWS.filter(v => (v.mod === m || v.mod === 'all') && (!v.req || v.req()) && (!v.reqU || v.reqU(ME)) && (supSeg ? !!v.sup : v.soReq || podeVer(ME, v, permCfg(), m)) && (!manutRestrita() || abaLiberada(m, v.id)));
  return m === 'administracao' ? l.sort((a, b) => (a.ord || 0) - (b.ord || 0)) : l;
};
// Indicadores › Pontos de atenção: a pessoa consegue abrir esta aba (no módulo aberto ou em outro módulo que ela tem)?
export function podeAbrir(id) {
  const v = VIEWS.find(x => x.id === id); if (!v) return false;
  if (viewsDoModulo().some(x => x.id === id)) return true;
  return v.mod !== 'all' && modsNav().includes(v.mod) && (!v.req || v.req()) && (!v.reqU || v.reqU(ME)) && (v.soReq || podeVer(ME, v, permCfg(), v.mod));
}
// Início por função (31/12/2026): na primeira abertura do dia, o líder cai no Meu turno e quem resolve coisas de gestão
// (supervisor, técnico, coordenador, gestor, RH, gestor do SESMT ou da Medição) cai no Início (Central de avisos).
// O administrador, o somente leitura, o executante e o pré-uso continuam onde estavam.
const GESTAO_P = ['supervisor', 'tecnico', 'coordenador', 'gestor'];
export function telaInicial() {
  if (!ME || isAdmin() || manutRestrita()) return null;
  const pOp = perfil('operacao');
  if (pOp === 'supervisor' || GESTAO_P.includes(perfil('gestao')) || GESTAO_P.includes(pOp) || perfil('rh') || perfil('seguranca') === 'gestor' || perfil('medicao') === 'gestor') return { view: 'notif' };
  if (pOp === 'lider' && modsNav().includes('operacao')) return { modulo: 'operacao', view: 'meuturno' };
  return null;
}
// Abas que aparecem no menu: sem as que abrem por botão de outra aba e, das juntas, só a primeira que a pessoa vê.
export const abasDoMenu = () => { const vs = new Set(); return viewsDoModulo().filter(v => !v.fora && (!v.junto || (!vs.has(v.junto) && vs.add(v.junto)))); };
// Abas juntas com esta (para o seletor do topo); vazio se não for junta ou se a pessoa só vê uma.
export const juntasDe = v => { if (!v || !v.junto) return []; const l = viewsDoModulo().filter(x => x.junto === v.junto); return l.length > 1 ? l : []; };
// Item do menu que fica marcado com esta aba aberta: a aba pai (Folha do líder → Apontar) ou a junta que está no menu.
export function abaMarcada(id) {
  const v = VIEWS.find(x => x.id === id) || {};
  if (v.pai) return abaMarcada(v.pai);
  if (v.junto) { const m = abasDoMenu().find(x => x.junto === v.junto); if (m) return m.id; }
  return id;
}
// Abas que foram juntadas ou tiradas: links antigos, avisos do celular e o que ficou salvo no aparelho caem na aba nova.
const VIEW_NOVA = { cfpainel: 'cfproc', sgobra: 'sganom', gocorr: 'gcolab', gcontrole: 'gcolab', epar: 'elanc', apainel: 'afreq', relfoto: 'painel', escala: 'esdia', gcomigo: 'gcolab', gnovaoc: 'gcolab', aferias: 'rferias', gtrat: 'apontar', causas: 'apontar', prog: 'apontar', aprovar: 'apontar' };
function normalizarView() {
  const v0 = UI.view; if (!VIEW_NOVA[v0]) return;
  UI.view = VIEW_NOVA[v0];
  if (v0 === 'gocorr' && UI.g) { UI.g.mat = null; UI.g.filtro = 'pend'; }
  if (v0 === 'gcomigo' && UI.g) { UI.g.mat = null; UI.g.filtro = 'comigo'; }
  if (v0 === 'epar' && UI.e) { UI.e.aba = 'par'; UI.e.pf = 'aberta'; }
  // A Programação saiu em 17/12/2026: a mesma visão (programado × realizado) é o Apontar › Semana.
  if (v0 === 'prog') UI.apPer = 'semana';
  // A Aprovação saiu em 29/12/2026: é a aba Aprovação dentro do Apontar.
  if (v0 === 'aprovar') { UI.apPer = 'aprov'; UI.apLocal = null; }
}
// Em que módulo fica a aba (null = Avisos no celular, que existe em todos).
export function moduloDaView(id) {
  const tv = VIEWS.find(v => v.id === id); return !tv || tv.mod === 'all' ? null : tv.mod;
}
// Leva a tela para um lugar válido: módulo antigo → novo; aba de outro módulo → o módulo dela (se a pessoa tem);
// aba que a pessoa não vê → o início do módulo.
export function ensureModulo() {
  normalizarView();
  if (!MODULOS.includes(UI.modulo)) UI.modulo = moduloNovo(UI.modulo, true);
  const ms = modsNav(); if (!ms.length) return;
  // QR do crachá ou do equipamento (pré-uso) lido por quem só tem a Segurança: abre a consulta lá.
  // Desde 29/12/2026 só o celular de campo fica em Operação › Pré-uso: os outros (e os links e favoritos antigos) vão para a Segurança.
  if (UI.view === 'epreuso' && perfil('operacao') !== 'preuso') { UI.view = 'segpreuso'; if (!ms.includes('seguranca')) UI.puLink = null; }
  const alvo = moduloDaView(UI.view);
  if (alvo && alvo !== UI.modulo && ms.includes(alvo)) UI.modulo = alvo;
  if (!ms.includes(UI.modulo)) UI.modulo = ms[0];
  // Aba desligada para o perfil some do menu e não abre nem por link: cai na primeira aba liberada do módulo.
  const vs = viewsDoModulo();
  if (!vs.some(v => v.id === UI.view)) UI.view = vs.some(v => v.id === MODS[UI.modulo].inicio) ? MODS[UI.modulo].inicio : (vs.find(v => !v.fora) || vs[0] || { id: MODS[UI.modulo].inicio }).id;
}
// Declaração da aba pelo id (vazio se não existir).
export const aba = id => VIEWS.find(v => v.id === id) || {};
// Filtros da aba: { mes, semana, area } (true = aparece no topo).
export const filtrosDe = id => { const f = aba(id).filtros || ''; return { mes: f.includes('m'), semana: f.includes('s'), area: f.includes('a') }; };
// Barra de baixo (celular): até 4 atalhos do módulo + Mais, na ordem de uso. Nome e ícone são os do menu lateral.
const BARRA = {
  operacao: () => (aprovador() && !isAdmin() ? ['efotos', 'meuturno', 'apontar', 'pend', 'esdia', 'elanc', 'eequipe'] : ['efotos', 'meuturno', 'apontar', 'pend', 'esdia', 'elanc', 'eequipe', 'einsp']),
  gestao: () => ['esmes', 'gcolab', 'esdim', 'gagenda', 'eaval'],
  seguranca: () => ['sespainel', 'sesacoes', 'sescam', 'sganom', 'sginter', 'sginsp', 'sgcartao', 'sgtrein'],
  rh: () => ['rcolab', 'rferias', 'afreq'],
  indicadores: () => ['ivisao', 'painel', 'epainel', 'qpainel', 'sgpainel', 'fpainel', 'gpainel'],
  medicao: () => ['mpainel', 'mconf', 'gmed'],
  administracao: () => ['cfgeral', 'cfescala', 'usuarios', 'config', 'plano', 'econfig', 'gtipos', 'cffotos']
};
// Menu mais curto (31/12/2026): a barra e o menu lateral trazem as telas que a pessoa mais abre neste aparelho
// (nucleo/mais-usadas.js); sem costume ainda, a ordem padrão de BARRA. O SESMT e Segurança fica como está (pedido de 28/12).
const FIXO = new Set(['seguranca']);
const padraoDe = m => (BARRA[m] || BARRA.administracao)();
const usadasDe = m => (FIXO.has(m) ? [] : maisUsadas(m));
export function barraDe() {
  const menu = abasDoMenu();
  const ids = principais(menu.map(v => v.id), usadasDe(UI.modulo), padraoDe(UI.modulo), 4);
  // Sem costume, a ordem padrão (Apontar no meio etc.); com costume, as 4 mais usadas na ordem do menu.
  const ord = usadasDe(UI.modulo).length ? ids : padraoDe(UI.modulo).filter(id => ids.includes(id));
  const lista = ord.map(id => menu.find(v => v.id === id)).filter(Boolean);
  return [...lista.map(v => [v.id, '', v.ic]), ['__more', 'Mais', 'more']];
}
// Menu lateral: com mais de MENU_LONGO abas, as 6 mais usadas ficam no topo e as outras dentro de "Mais telas".
// Devolve o conjunto das que ficam à vista, ou null quando o menu é curto (ou é o do SESMT e Segurança).
const MENU_LONGO = 8;
export function menuPrincipal() {
  const menu = abasDoMenu();
  if (FIXO.has(UI.modulo) || menu.length <= MENU_LONGO) return null;
  // A Central de avisos (Início) fica sempre à vista.
  const fixas = menu.filter(v => v.mod === 'all').map(v => v.id);
  // Na Administração, a Central de pendências fica entre as padrão (a barra do celular continua a mesma).
  const padrao = UI.modulo === 'administracao' ? ['cfgeral', 'cfpend', ...padraoDe(UI.modulo)] : padraoDe(UI.modulo);
  const ids = principais(menu.filter(v => v.mod !== 'all').map(v => v.id), usadasDe(UI.modulo), padrao, 6);
  return new Set([...fixas, ...ids]);
}
// Atalho para uma tela de outro módulo (ex.: da Programação para o Apontar): troca de módulo mantendo o conjunto.
export function irParaModuloDa(id) {
  if (viewsDoModulo().some(v => v.id === id)) return;
  const alvo = moduloDaView(id);
  if (!alvo || !modsNav().includes(alvo)) return;
  UI.modulo = alvo; UI.modOpen = false; aplicarSet();
}
// Troca de módulo sem recarregar a página (a Administração também: os dados dela chegam ao abrir).
export function trocarModulo(m) {
  const ms = modsNav(); if (!ms.includes(m)) return;
  UI.modulo = m; UI.view = MODS[m].inicio; UI.confirm = null; UI.modOpen = false;
  aplicarSet(); ensureModulo(); salvarUI(); trocarTela(UI.view);
}
// Seletor Pátio | Bateria no topo da Operação e da Gestão: troca o conjunto e fica na mesma aba.
export function trocarConjunto(k) {
  if (k === UI.esSet || !setsDe(ME, UI.modulo).includes(k)) return;
  UI.esSet = k; UI.eRota = '*'; UI.confirm = null;
  // Indicadores: Visão geral, OMs e Evolução passam a abrir no mesmo conjunto (ver seguirConjunto em estado.js).
  if (UI.modulo === 'indicadores') { if (UI.ic) UI.ic.vista = k; if (UI.oi) UI.oi.vista = k; }
  aplicarSet(); ensureModulo(); salvarUI(); trocarTela(UI.view);
}

// Da ficha de acompanhamento (Gestão) para o cadastro da mesma pessoa (RH › Colaboradores), e de volta.
function abrirEm(mod, view, ajustar) {
  if (!modsNav().includes(mod)) return;
  UI.modulo = mod; UI.modOpen = false; UI.confirm = null; UI.more = 0; aplicarSet(); UI.view = view; ajustar();
  salvarUI(); trocarTela(view);
}
// Atalho para uma aba de outro módulo, quando a pessoa pode ver (ex.: do Gerador de meses para a Folha do líder).
export const veAba = id => { const v = aba(id); return !!v.id && modsNav().includes(v.mod) && (!v.req || !!v.req()); };
export const irPara = (id, ajustar = () => {}) => { const v = aba(id); if (veAba(id)) abrirEm(v.mod, id, ajustar); };
acoes.irCadastro = (t, d) => abrirEm('rh', 'rcolab', () => { UI.co.mat = d.mat || null; UI.co.aba = 'dados'; });
// Cadastros repetidos (aviso da Frequência): abre RH › Colaboradores já no filtro "Cadastro repetido".
acoes.irDuplicados = () => abrirEm('rh', 'rcolab', () => { UI.co.mat = null; UI.co.f = 'dup'; UI.co.q = ''; UI.co.fa = ''; });
acoes.irFicha = (t, d) => abrirEm('gestao', 'gcolab', () => { UI.g.mat = d.mat || null; });
