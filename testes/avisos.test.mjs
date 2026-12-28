// Testes de quem recebe qual aviso no celular (integracao/avisos/planejar.mjs). Não precisa do emulador.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { acessoDoLegado } from './legado.mjs';

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
let planejar, weekOf;
before(async () => {
  // a rotina copia as contas do site para lib/ antes de rodar; aqui faz o mesmo
  const lib = path.join(raiz, 'integracao', 'avisos', 'lib');
  const { copiarDoSite } = await import(path.join(raiz, 'integracao', 'avisos', 'lib-site.mjs'));
  copiarDoSite(['cal', 'hoje', 'escala', 'pessoas', 'aprovacao', 'situacao', 'acessos', 'planilhas-adm', 'segcalc', 'feriados', 'treinos', 'efetivo-dia', 'processos', 'oms', 'oms-programacao', 'agenda', 'atestados', 'reconhecimento', 'medicao-visao'], lib);
  ({ planejar } = await import(path.join(raiz, 'integracao', 'avisos', 'planejar.mjs')));
  ({ weekOf } = await import(path.join(lib, 'cal.mjs')));
});

const HOJE = '2026-10-14'; // quarta-feira
// Usuários escritos no cadastro antigo ganham o acesso por módulo como a conversão gravou nos reais.
const conv = us => Object.fromEntries(Object.entries(us).map(([k, u]) => [k, u.acesso ? u : { ...u, ...acessoDoLegado(u) }]));
const tok = { tokens: ['t'] };
const usuarios = conv({
  admin: { papel: 'admin', nome: 'Administrador' },
  liderRec: { papel: 'lider', area: 'RECEBIMENTO', modulos: ['operacao', 'gestao'], nome: 'Ana Líder' },
  liderPrep: { papel: 'lider', area: 'PREPARAÇÃO', modulos: ['operacao', 'gestao'], nome: 'Beto Líder' },
  leitor: { papel: 'leitor', modulos: ['gestao'], nome: 'Leitor' },
  semAviso: { papel: 'lider', area: 'RECEBIMENTO', modulos: ['operacao', 'gestao'], nome: 'Sem Aviso' }
});
const avisos = { admin: tok, liderRec: tok, liderPrep: tok, leitor: tok, semAviso: { tokens: [] } };
const ocorr = [
  { id: 'o1', status: 'pendente', data: '2026-10-01', area: 'RECEBIMENTO', recolhe: 'ANA LÍDER', nome: 'FULANO DA SILVA' },
  { id: 'o2', status: 'pendente', data: '2026-10-02', area: 'RECEBIMENTO', recolhe: '', nome: 'CICLANO SOUZA' },
  { id: 'o3', status: 'pendente', data: '2026-10-02', area: 'PREPARAÇÃO', recolhe: 'BETO LÍDER', nome: 'BELTRANO LIMA' },
  { id: 'o4', status: 'pendente', data: '2026-10-13', area: 'RECEBIMENTO', recolhe: 'ANA LÍDER', nome: 'RECENTE' }
];
function setPatio() {
  const ini = weekOf(HOJE);
  const plano = [{ id: 'R1', rota: 'RECEBIMENTO' }, { id: 'R2', rota: 'MELHORIAS' }, { id: 'P1', rota: 'TOPO DO SILO' }];
  return {
    plano, colabs: [], sit: {}, rotas: [],
    semanas: {
      [`RECEBIMENTO|${ini}`]: { area: 'RECEBIMENTO', ini, ids: ['R1', 'R2'], s: { R1: 'PPPPP__', R2: 'RRPPP__' } },
      [`PREPARAÇÃO|${ini}`]: { area: 'PREPARAÇÃO', ini, ids: ['P1'], s: { P1: 'RRRRR__' } }
    }
  };
}
const rodar = (hora, extra = {}) => planejar({ usuarios, avisos, paradas: [], ocorr, sets: { patio: setPatio() }, enviados: {}, agora: new Date(`${HOJE}T${String(hora).padStart(2, '0')}:30:00`), hoje: HOJE, ...extra });
const de = (r, uid, tag) => r.msgs.filter(m => m.uid === uid && m.tag === tag);

test('assinaturas: cada um recebe só as dele; quem vê tudo recebe o total; sem nomes de colaboradores', () => {
  const r = rodar(8);
  const ana = de(r, 'liderRec', 'assinaturas');
  assert.equal(ana.length, 1);
  assert.equal(ana[0].titulo, '2 assinaturas pendentes há mais de 7 dias'); // o1 (com ela) + o2 (área dela, sem responsável)
  assert.match(ana[0].corpo, /1 com você/);
  const beto = de(r, 'liderPrep', 'assinaturas');
  assert.equal(beto[0].titulo, '1 assinatura com você há mais de 7 dias');
  assert.equal(de(r, 'admin', 'assinaturas')[0].titulo, '3 assinaturas pendentes há mais de 7 dias');
  assert.equal(de(r, 'leitor', 'assinaturas').length, 0, 'somente leitura não recolhe assinatura');
  assert.equal(de(r, 'semAviso', 'assinaturas').length, 0, 'sem aparelho, sem aviso');
  for (const m of r.msgs) for (const n of ['FULANO', 'CICLANO', 'BELTRANO', 'Fulano', 'Ciclano', 'Beltrano']) assert.ok(!(m.titulo + m.corpo).includes(n), 'nome de colaborador no aviso');
  assert.ok(r.marcar.includes('ass|' + HOJE));
  assert.equal(rodar(7).msgs.filter(m => m.tag === 'assinaturas').length, 0, 'antes das 8h não avisa');
  assert.equal(rodar(9, { enviados: { ['ass|' + HOJE]: HOJE } }).msgs.filter(m => m.tag === 'assinaturas').length, 0, 'uma vez por dia');
});

test('atividades sem apontar: às 15h, só líder e supervisor, só a área deles, uma vez por dia', () => {
  const r = rodar(15);
  const ana = de(r, 'liderRec', 'atividades');
  assert.equal(ana.length, 1);
  assert.equal(ana[0].titulo, 'Recebimento: 2 atividades sem apontar hoje');
  assert.match(ana[0].url, /m=operacao&v=apontar/);
  assert.equal(de(r, 'liderPrep', 'atividades').length, 0, 'Preparação já apontou tudo');
  assert.equal(de(r, 'admin', 'atividades').length, 0, 'administrador não recebe');
  assert.equal(rodar(14).msgs.filter(m => m.tag === 'atividades').length, 0, 'antes das 15h não avisa');
  assert.equal(rodar(16, { enviados: { [`apo|liderRec|${HOJE}`]: HOJE } }).msgs.filter(m => m.uid === 'liderRec' && m.tag === 'atividades').length, 0);
  const desligado = planejar({ usuarios, avisos: { ...avisos, liderRec: { tokens: ['t'], prefs: { atividades: false } } }, paradas: [], ocorr: [], sets: { patio: setPatio() }, enviados: {}, agora: new Date(`${HOJE}T15:30:00`), hoje: HOJE });
  assert.equal(de(desligado, 'liderRec', 'atividades').length, 0, 'respeita a preferência');
});

test('resumo da semana: segunda às 7h, só administrador, gestor e coordenador, sem nomes, uma vez', () => {
  const SEG = '2026-10-19'; const ini = '2026-10-12';
  const S = { plano: [{ id: 'R1', rota: 'RECEBIMENTO' }], rotas: [], colabs: [{ id: 'C1', area: 'RECEBIMENTO', rota: 'RECEBIMENTO', nome: 'FULANO DA SILVA' }],
    sit: { 'C1|2026-10-13': 'FT', 'C1|2026-10-14': 'AT', 'C1|2026-10-15': 'AT' },
    semanas: { [`RECEBIMENTO|${ini}`]: { area: 'RECEBIMENTO', ini, ids: ['R1', 'R2'], s: { R1: 'RRRRN__', R2: 'RRRPE__' } } } };
  const us = { ...usuarios, ...conv({ gest: { papel: 'gestor', modulos: ['operacao', 'gestao'], nome: 'Gestor' } }) };
  const av = { ...avisos, gest: tok };
  const r = planejar({ usuarios: us, avisos: av, paradas: [], ocorr, sets: { patio: S }, enviados: {}, agora: new Date(`${SEG}T07:10:00`), hoje: SEG });
  const g = de(r, 'gest', 'semanal');
  assert.equal(g.length, 1);
  assert.equal(g[0].titulo, 'Resumo da semana (12/10 a 18/10)');
  assert.match(g[0].corpo, /Pátio: 78% realizado \(7 de 9\) · 1 não realizada · 1 falta, 2 atestados/);
  assert.match(g[0].corpo, /Efetivo: 4 assinaturas pendentes/);
  assert.equal(de(r, 'admin', 'semanal').length, 1);
  assert.equal(de(r, 'liderRec', 'semanal').length, 0, 'líder não recebe');
  assert.ok(!g[0].corpo.includes('FULANO'));
  assert.ok(r.marcar.includes(`sem|gest|${SEG}`));
  const terca = planejar({ usuarios: us, avisos: av, paradas: [], ocorr, sets: { patio: S }, enviados: {}, agora: new Date('2026-10-20T07:10:00'), hoje: '2026-10-20' });
  assert.equal(terca.msgs.filter(m => m.tag === 'semanal').length, 0, 'só na segunda');
  const cedo = planejar({ usuarios: us, avisos: av, paradas: [], ocorr, sets: { patio: S }, enviados: {}, agora: new Date(`${SEG}T06:30:00`), hoje: SEG });
  assert.equal(cedo.msgs.filter(m => m.tag === 'semanal').length, 0, 'antes das 7h não');
  const ja = planejar({ usuarios: us, avisos: av, paradas: [], ocorr, sets: { patio: S }, enviados: { [`sem|gest|${SEG}`]: SEG }, agora: new Date(`${SEG}T09:10:00`), hoje: SEG });
  assert.equal(de(ja, 'gest', 'semanal').length, 0, 'uma vez');
});

test('aprovação: líder recebe o que foi devolvido (uma vez); supervisor recebe o que espera há mais de 1 dia (uma vez por dia)', () => {
  const H = '2026-10-21'; const ini = '2026-10-19';
  const S = { plano: [{ id: 'R1', rota: 'RECEBIMENTO' }, { id: 'R2', rota: 'RECEBIMENTO' }], rotas: [], colabs: [], sit: {},
    semanas: { [`RECEBIMENTO|${ini}`]: { area: 'RECEBIMENTO', ini, ids: ['R1', 'R2'], s: { R1: 'RNP____', R2: 'RPP____' } } },
    aprov: { [`RECEBIMENTO|${ini}`]: { 'R2|0': { s: 'A', c: 'R' }, 'R2|1': { s: 'D', c: 'P', mot: 'Não foi feita', em: 'e1' } } } };
  const us = { ...usuarios, ...conv({ supRec: { papel: 'supervisor', area: 'RECEBIMENTO', modulos: ['operacao'], nome: 'Sup' } }), tec: { papel: 'leitor', modulos: ['operacao'], acesso: { operacao: 'tecnico' }, escopos: ['patio'], nome: 'Tec' } };
  const av = { ...avisos, supRec: tok, tec: tok };
  const r = planejar({ usuarios: us, avisos: av, paradas: [], ocorr: [], sets: { patio: S }, enviados: {}, agora: new Date(`${H}T08:10:00`), hoje: H });
  const ana = de(r, 'liderRec', 'aprovacao');
  assert.equal(ana.length, 1); assert.equal(ana[0].titulo, 'O supervisor devolveu 1 atividade'); assert.match(ana[0].corpo, /Não foi feita/);
  assert.equal(de(r, 'liderPrep', 'aprovacao').length, 0, 'outra área não recebe');
  const sup = de(r, 'supRec', 'aprovacao');
  assert.equal(sup.length, 1); assert.equal(sup[0].titulo, '1 apontamento esperando aprovação há mais de 1 dia'); // R1 de segunda; o de terça ainda está no prazo
  const tec = de(r, 'tec', 'aprovacao');
  assert.equal(tec.length, 1, 'o Técnico de Processo também recebe (todas as áreas do Pátio)'); assert.equal(tec[0].titulo, '1 apontamento esperando aprovação há mais de 1 dia');
  const env = Object.fromEntries(r.marcar.map(k => [k, H]));
  const r2 = planejar({ usuarios: us, avisos: av, paradas: [], ocorr: [], sets: { patio: S }, enviados: env, agora: new Date(`${H}T09:10:00`), hoje: H });
  assert.equal(r2.msgs.filter(m => m.tag === 'aprovacao').length, 0, 'não repete');
});

test('Processos e rotina: dia útil, 7h tarefas do dia e atrasadas; 16h o que ficou em aberto; só quem cuida da rotina', () => {
  const painel = {
    admin: {
      tasks: [
        { pid: 'P07', title: 'Gestão operacional', due: HOJE, status: 'aberta', diaria: true },
        { pid: 'P04', title: 'Planejamento · Pátio', due: '2026-10-13', status: 'andamento', diaria: true },
        { pid: 'P06', title: 'Queda Zero', due: '2026-10-13', status: 'aberta', diaria: false },
        { pid: 'P02', title: 'Relatório fotográfico · Pátio', due: '2026-10-15', status: 'aberta', diaria: false },
        { pid: 'P08', title: 'Gestão administrativa', due: HOJE, status: 'feita', diaria: true }
      ]
    }
  };
  const manha = de(rodar(7, { painel }), 'admin', 'painel');
  assert.equal(manha.length, 1);
  assert.equal(manha[0].titulo, 'Rotina: 1 tarefa para hoje', 'a feita não conta');
  assert.match(manha[0].corpo, /Gestão operacional/);
  assert.match(manha[0].corpo, /1 atrasada/, 'a diária de ontem não é atrasada');
  assert.match(manha[0].corpo, /Amanhã: Relatório fotográfico · Pátio/);
  assert.equal(manha[0].url, '/?m=administracao&v=cfproc');
  assert.equal(de(rodar(7, { painel, enviados: { [`pnl-m|admin|${HOJE}`]: HOJE } }), 'admin', 'painel').length, 0, 'uma vez por dia');
  const tarde = de(rodar(16, { painel, enviados: { [`pnl-m|admin|${HOJE}`]: HOJE } }), 'admin', 'painel');
  assert.equal(tarde.length, 1);
  assert.equal(tarde[0].titulo, 'Rotina: 2 tarefas ainda em aberto');
  assert.equal(de(rodar(7, { painel }), 'liderRec', 'painel').length, 0, 'quem não cuida da rotina não recebe');
  assert.equal(de(rodar(9, { painel, hoje: '2026-10-17', agora: new Date('2026-10-17T09:30:00') }), 'admin', 'painel').length, 0, 'sábado: sem aviso');
  assert.equal(de(rodar(7, { painel, avisos: { ...avisos, admin: { tokens: ['t'], prefs: { painel: false } } } }), 'admin', 'painel').length, 0, 'preferência desligada');
});

test('justificativas: às 16h o supervisor recebe a contagem das faltas e atrasos sem justificativa da área, sem nomes', () => {
  const us = { ...usuarios, ...conv({ sup: { papel: 'supervisor', area: 'RECEBIMENTO', modulos: ['operacao', 'gestao'], nome: 'Sup' } }) };
  const av = { ...avisos, sup: tok };
  const S = setPatio();
  S.colabs = [{ id: 'C1', area: 'RECEBIMENTO', nome: 'FULANO DA SILVA' }, { id: 'C2', area: 'RECEBIMENTO', nome: 'CICLANO SOUZA' }, { id: 'C3', area: 'PREPARAÇÃO', nome: 'BELTRANO LIMA' }];
  S.sit = { [`C1|${HOJE}`]: 'FT', [`C2|${HOJE}`]: 'ATR', [`C3|${HOJE}`]: 'FT' };
  S.jus = { [`C2|${HOJE}`]: { cod: 'ATR', mot: 'Trânsito' } };
  const r = planejar({ usuarios: us, avisos: av, paradas: [], ocorr: [], sets: { patio: S }, enviados: {}, agora: new Date(`${HOJE}T16:10:00`), hoje: HOJE });
  const m = r.msgs.filter(x => x.uid === 'sup' && x.tag === 'justificativas');
  assert.equal(m.length, 1);
  assert.equal(m[0].titulo, '1 falta ou atraso sem justificativa hoje'); // C2 justificado; C3 é de outra área
  assert.ok(!/FULANO|Fulano/.test(m[0].titulo + m[0].corpo));
  assert.equal(r.msgs.filter(x => x.uid === 'liderRec' && x.tag === 'justificativas').length, 0, 'líder não recebe');
  const cedo = planejar({ usuarios: us, avisos: av, paradas: [], ocorr: [], sets: { patio: S }, enviados: {}, agora: new Date(`${HOJE}T15:10:00`), hoje: HOJE });
  assert.equal(cedo.msgs.filter(x => x.tag === 'justificativas').length, 0, 'antes das 16h não avisa');
});

// ---------------- Segurança: anomalia nova e prazo do tratamento ----------------
test('Segurança: anomalia nova avisa quem trata e o supervisor da área (não o autor, nem outra área, nem quem só registra)', () => {
  const us = {
    tec: { papel: 'leitor', nome: 'Técnico', acesso: { seguranca: 'trata' }, escopos: [] },
    reg: { papel: 'leitor', nome: 'Registra', acesso: { seguranca: 'registra' }, escopos: [] },
    supPat: { papel: 'supervisor', nome: 'Sup Pátio', area: 'PREPARAÇÃO', acesso: { operacao: 'supervisor' }, escopos: ['patio'] },
    supBat: { papel: 'supervisor', nome: 'Sup Bateria', area: 'BATERIA 1', acesso: { operacao: 'supervisor' }, escopos: ['bateria'] },
    lider: { papel: 'lider', nome: 'Líder', area: 'PREPARAÇÃO', acesso: { operacao: 'lider' }, escopos: ['patio'] },
    admin: { papel: 'admin', nome: 'Administrador', acesso: { administracao: 'admin' }, escopos: [] }
  };
  const av = Object.fromEntries(Object.keys(us).map(k => [k, tok]));
  const agora = new Date(`${HOJE}T10:00:00`);
  const anom = [{ id: 'a1', status: 'aberta', area: 'PÁTIO DE CARVÃO', conj: 'patio', local: 'CORREIA C1', desc: 'Proteção solta', por: 'reg', em: agora.getTime() - 36e5 },
    { id: 'a0', status: 'aberta', area: 'PÁTIO DE CARVÃO', conj: 'patio', local: 'VELHA', desc: 'x', por: 'reg', em: agora.getTime() - 3 * 864e5 }];
  const r = planejar({ usuarios: us, avisos: av, paradas: [], ocorr: [], sets: {}, enviados: {}, agora, hoje: HOJE, seg: { anom } });
  const seg = uid => r.msgs.filter(m => m.uid === uid && m.tag === 'seguranca');
  assert.equal(seg('tec').length, 1); assert.equal(seg('tec')[0].titulo, 'Anomalia nova: CORREIA C1');
  assert.match(seg('tec')[0].url, /m=seguranca&v=sganom/);
  assert.equal(seg('supPat').length, 1, 'supervisor da área do Pátio');
  assert.equal(seg('supBat').length, 0, 'supervisor de outra área');
  assert.equal(seg('reg').length, 0, 'o autor (e quem só registra) não recebe');
  assert.equal(seg('lider').length, 0); assert.equal(seg('admin').length, 0);
  assert.ok(r.marcar.includes('sga|a1')); assert.ok(!r.marcar.includes('sga|a0'), 'anomalia de dias atrás não é nova');
  const de2 = planejar({ usuarios: us, avisos: av, paradas: [], ocorr: [], sets: {}, enviados: { 'sga|a1': HOJE }, agora, hoje: HOJE, seg: { anom } });
  assert.equal(de2.msgs.filter(m => m.tag === 'seguranca').length, 0, 'uma vez por anomalia');
  const semPref = planejar({ usuarios: us, avisos: { ...av, tec: { tokens: ['t'], prefs: { seguranca: false } } }, paradas: [], ocorr: [], sets: {}, enviados: {}, agora, hoje: HOJE, seg: { anom } });
  assert.equal(semPref.msgs.filter(m => m.uid === 'tec' && m.tag === 'seguranca').length, 0, 'respeita a preferência');
});

test('Segurança: prazo amanhã e prazo vencido avisam só o responsável pelo tratamento, das 7h em diante, uma vez por prazo', () => {
  const us = {
    tec: { papel: 'leitor', nome: 'Técnico Um', acesso: { seguranca: 'trata' }, escopos: [] },
    outro: { papel: 'leitor', nome: 'Técnico Dois', acesso: { seguranca: 'trata' }, escopos: [] },
    supPat: { papel: 'supervisor', nome: 'Sup Pátio', area: 'PREPARAÇÃO', acesso: { operacao: 'supervisor' }, escopos: ['patio'] }
  };
  const av = Object.fromEntries(Object.keys(us).map(k => [k, tok]));
  const velho = new Date(`${HOJE}T08:00:00`).getTime() - 10 * 864e5;
  const anom = [
    { id: 'p1', status: 'tratamento', area: 'BATERIA', conj: 'bateria', local: 'PORTA 12', por: 'x', em: velho, trat: { resp: 'Técnico Um', respUid: 'tec', prazo: '2026-10-15' } },
    { id: 'p2', status: 'tratamento', area: 'PÁTIO DE CARVÃO', conj: 'patio', local: 'PASSARELA', por: 'x', em: velho, trat: { resp: 'SUP PATIO', prazo: '2026-10-10' } },
    { id: 'p3', status: 'concluida', area: 'BATERIA', conj: 'bateria', local: 'TRILHO', por: 'x', em: velho, trat: { resp: 'Técnico Um', respUid: 'tec', prazo: '2026-10-01' } },
    { id: 'p4', status: 'tratamento', area: 'BATERIA', conj: 'bateria', local: 'CDQ', por: 'x', em: velho, trat: { resp: 'Técnico Um', respUid: 'tec', prazo: '2026-10-20' } }
  ];
  const rodarS = (h, enviados = {}) => planejar({ usuarios: us, avisos: av, paradas: [], ocorr: [], sets: {}, enviados, agora: new Date(`${HOJE}T${String(h).padStart(2, '0')}:30:00`), hoje: HOJE, seg: { anom } });
  const r = rodarS(8);
  const seg = uid => r.msgs.filter(m => m.uid === uid && m.tag === 'seguranca');
  assert.deepEqual(seg('tec').map(m => m.titulo), ['Prazo amanhã: 1 anomalia com você'], 'p1 vence amanhã; p3 concluída e p4 longe não contam');
  assert.match(seg('tec')[0].corpo, /PORTA 12/);
  assert.deepEqual(seg('supPat').map(m => m.titulo), ['Prazo vencido: 1 anomalia com você'], 'responsável achado pelo nome digitado');
  assert.equal(seg('outro').length, 0, 'quem não é o responsável não recebe');
  assert.ok(r.marcar.includes('sgp1|p1|2026-10-15') && r.marcar.includes('sgpv|p2|2026-10-10'));
  assert.equal(rodarS(6).msgs.filter(m => m.tag === 'seguranca').length, 0, 'antes das 7h não avisa prazo');
  assert.equal(rodarS(9, { 'sgp1|p1|2026-10-15': HOJE, 'sgpv|p2|2026-10-10': HOJE }).msgs.filter(m => m.tag === 'seguranca').length, 0, 'uma vez por prazo');
  for (const m of r.msgs) assert.ok(!/FULANO|Fulano/.test(m.titulo + m.corpo));
});

test('perfil por módulo: cada aviso segue o perfil do módulo do assunto, não o cargo antigo (papel)', () => {
  // Gestor na Gestão e Líder na Operação (o papel antigo grava o maior: gestor).
  const misto = { papel: 'gestor', nome: 'Duda Mista', area: 'RECEBIMENTO', modulos: [], acesso: { operacao: 'lider', gestao: 'gestor' }, escopos: ['patio'] };
  // Só Gestão (gestor): não aponta nem aprova na Operação.
  const soGe = { papel: 'gestor', nome: 'Gil Gestão', area: 'RECEBIMENTO', modulos: [], acesso: { gestao: 'gestor' }, escopos: ['patio'] };
  const us = { ...usuarios, misto, soGe };
  const r = planejar({ usuarios: us, avisos: { ...avisos, misto: tok, soGe: tok }, paradas: [], ocorr, sets: { patio: setPatio() }, enviados: {}, agora: new Date(`${HOJE}T15:30:00`), hoje: HOJE });
  assert.equal(de(r, 'misto', 'atividades').length, 1, 'líder na Operação recebe o lembrete de apontar');
  assert.equal(de(r, 'soGe', 'atividades').length, 0, 'sem Operação não recebe o lembrete de apontar');
  const seg = planejar({ usuarios: us, avisos: { ...avisos, misto: tok, soGe: tok }, paradas: [], ocorr, sets: { patio: setPatio() }, enviados: {}, agora: new Date('2026-10-19T07:30:00'), hoje: '2026-10-19' });
  assert.equal(de(seg, 'soGe', 'semanal').length, 1, 'gestor na Gestão recebe o resumo da semana');
});

test('treinamentos e ASO: segunda às 7h, só os técnicos de segurança, só números, uma vez; o RH não recebe mais', () => {
  const SEG = '2026-10-19';
  const us = conv({ rh: { papel: 'supervisor', nome: 'RH', acesso: { rh: 'administrativo' }, escopos: [] }, tec: { papel: 'leitor', nome: 'Técnico', acesso: { seguranca: 'trata' }, escopos: [] }, lider: { papel: 'lider', area: 'RECEBIMENTO', modulos: ['operacao'], nome: 'Líder' } });
  const av = { rh: tok, tec: tok, lider: tok };
  const treinos = [{ id: 'a', nome: 'FULANO DE TAL', mat: '1', tipo: 'ASO', validade: '2026-10-01' }, { id: 'b', nome: 'CICLANO', mat: '2', tipo: 'NR-35', validade: '2026-11-05' }, { id: 'c', nome: 'BELTRANO', mat: '3', tipo: 'NR-10', validade: '2028-01-01' }];
  const base = { usuarios: us, avisos: av, paradas: [], ocorr: [], sets: {}, enviados: {}, treinos };
  const r = planejar({ ...base, agora: new Date(`${SEG}T07:10:00`), hoje: SEG });
  const m = r.msgs.filter(x => x.tag === 'treinos');
  assert.equal(m.length, 1); assert.equal(m[0].uid, 'tec');
  assert.match(m[0].titulo, /1 vencido, 1 vence em 30 dias/);
  assert.ok(!/FULANO|CICLANO/.test(m[0].titulo + m[0].corpo), 'sem nomes de colaboradores');
  assert.equal(planejar({ ...base, agora: new Date('2026-10-20T07:10:00'), hoje: '2026-10-20' }).msgs.filter(x => x.tag === 'treinos').length, 0, 'só na segunda');
  assert.equal(planejar({ ...base, enviados: { [`trein|tec|${SEG}`]: SEG }, agora: new Date(`${SEG}T09:10:00`), hoje: SEG }).msgs.filter(x => x.tag === 'treinos').length, 0, 'uma vez');
  assert.equal(planejar({ ...base, avisos: { tec: { tokens: ['t'], prefs: { treinos: false } } }, agora: new Date(`${SEG}T07:10:00`), hoje: SEG }).msgs.filter(x => x.tag === 'treinos').length, 0, 'desligado');
});
test('treinamentos e ASO: o técnico de segurança também recebe, com o link da Segurança; o leitor da Segurança não', () => {
  const SEG = '2026-10-19';
  const us = conv({ tec: { papel: 'leitor', nome: 'Técnico', acesso: { seguranca: 'registra' }, escopos: [] }, segl: { papel: 'leitor', nome: 'Leitor', acesso: { seguranca: 'leitor' }, escopos: [] } });
  const treinos = [{ id: 'a', nome: 'FULANO DE TAL', mat: '1', tipo: 'ASO', validade: '2026-10-01' }];
  const m = planejar({ usuarios: us, avisos: { tec: tok, segl: tok }, paradas: [], ocorr: [], sets: {}, enviados: {}, treinos, agora: new Date(`${SEG}T07:10:00`), hoje: SEG }).msgs.filter(x => x.tag === 'treinos');
  assert.deepEqual(m.map(x => x.uid), ['tec']);
  assert.equal(m[0].url, '/?m=seguranca&v=sgtrein');
});

// ---------------- Efetivo do dia: não enviado, devolvido e esperando o RH ----------------
test('Efetivo do dia: líder às 9h (área que trabalha e não enviou), devolução na hora e RH às 11h, sem nomes', () => {
  const D = '2026-11-18'; // quarta-feira, depois que o Efetivo do dia entrou no ar
  const us = {
    lider: { papel: 'lider', nome: 'Líder', area: 'RECEBIMENTO', acesso: { operacao: 'lider' }, escopos: ['patio'] },
    sup: { papel: 'supervisor', nome: 'Sup', area: 'PREPARAÇÃO', areas: ['RECEBIMENTO', 'FINAL DO PÁTIO'], acesso: { operacao: 'supervisor' }, escopos: ['patio'] },
    rh: { papel: 'administrativo', nome: 'RH', acesso: { rh: 'administrativo' }, escopos: [] },
    leitorRh: { papel: 'leitor', nome: 'Leitor RH', acesso: { rh: 'leitor' }, escopos: [] }
  };
  const av = { lider: tok, sup: tok, rh: tok, leitorRh: tok };
  const S = { plano: [], semanas: {}, rotas: [], sit: { [`C3|${D}`]: 'F' }, colabs: [
    { id: 'C1', area: 'RECEBIMENTO', nome: 'FULANO DA SILVA' }, { id: 'C2', area: 'PREPARAÇÃO', nome: 'CICLANO SOUZA' }, { id: 'C3', area: 'FINAL DO PÁTIO', nome: 'BELTRANO LIMA' }] };
  S.ef = {
    [`${D}_PREPARAÇÃO`]: { area: 'PREPARAÇÃO', data: D, mes: D.slice(0, 7), st: 'enviado', hist: [{ st: 'enviado', em: `${D}T08:00:00Z` }] },
    [`2026-11-17_RECEBIMENTO`]: { area: 'RECEBIMENTO', data: '2026-11-17', mes: '2026-11', st: 'devolvido', mot: 'falta do Fulano', hist: [{ st: 'enviado', em: '2026-11-17T09:00:00Z' }, { st: 'devolvido', em: '2026-11-18T07:00:00Z', mot: 'falta do Fulano' }] }
  };
  const run = (h, enviados = {}) => planejar({ usuarios: us, avisos: av, paradas: [], ocorr: [], sets: { patio: S }, enviados, agora: new Date(`${D}T${String(h).padStart(2, '0')}:05:00`), hoje: D });
  const r8 = run(8);
  assert.equal(r8.msgs.filter(m => /não enviado|sem enviar/.test(m.titulo)).length, 0, 'antes das 9h não cobra o envio');
  const dev = r8.msgs.filter(m => m.uid === 'lider' && m.tag === 'efetivo');
  assert.equal(dev.length, 1); assert.equal(dev[0].titulo, 'O RH devolveu o efetivo de 17/11 (Recebimento)');
  assert.equal(r8.msgs.filter(m => m.uid === 'sup' && /devolveu/.test(m.titulo)).length, 1, 'o supervisor da área também recebe');
  const chDev = r8.marcar.find(k => k.startsWith('efd|'));
  assert.ok(chDev); assert.equal(run(9, { [chDev]: D }).msgs.filter(m => /devolveu/.test(m.titulo)).length, 0, 'uma vez por devolução');
  const r9 = run(9, { [chDev]: D });
  assert.equal(r9.msgs.find(m => m.uid === 'lider').titulo, 'Efetivo de hoje não enviado: Recebimento');
  assert.match(r9.msgs.find(m => m.uid === 'lider').url, /m=operacao&v=esdia/);
  // supervisor: Preparação já enviou; Final do Pátio está de folga hoje; sobra Recebimento
  assert.equal(r9.msgs.find(m => m.uid === 'sup').titulo, 'Efetivo de hoje não enviado: Recebimento');
  assert.ok(r9.marcar.includes(`efp|lider|${D}`));
  assert.equal(run(10, { [chDev]: D, [`efp|lider|${D}`]: D }).msgs.filter(m => m.uid === 'lider').length, 0, 'uma vez por dia');
  assert.equal(r9.msgs.filter(m => m.uid === 'rh').length, 0, 'RH só a partir das 11h');
  const r11 = run(11, { [chDev]: D });
  const rh = r11.msgs.filter(m => m.uid === 'rh');
  assert.equal(rh.length, 1); assert.equal(rh[0].titulo, '1 efetivo aguardando validação do RH'); assert.match(rh[0].corpo, /Pátio 1/); assert.equal(rh[0].url, '/?m=rh&v=afreq');
  assert.equal(r11.msgs.filter(m => m.uid === 'leitorRh').length, 0, 'quem só consulta o RH não recebe');
  for (const m of [...r8.msgs, ...r9.msgs, ...r11.msgs]) assert.ok(!/FULANO|Fulano|CICLANO|BELTRANO/.test(m.titulo + m.corpo), 'nome no aviso');
  const desl = planejar({ usuarios: us, avisos: { ...av, lider: { tokens: ['t'], prefs: { efetivo: false } } }, paradas: [], ocorr: [], sets: { patio: S }, enviados: {}, agora: new Date(`${D}T09:05:00`), hoje: D });
  assert.equal(desl.msgs.filter(m => m.uid === 'lider').length, 0, 'aviso desligado nas preferências');
  assert.equal(run(9).msgs.filter(m => m.uid === 'lider' && m.tag === 'efetivo').length, 2, 'devolução e envio pendente na mesma rodada');
  // horários configurados pelo administrador (config/avisos.horas): líder às 14h e RH às 8h
  const cfg = { horas: { efLider: 14, efRH: 8 } };
  const h = (hr) => planejar({ avisosCfg: cfg, usuarios: us, avisos: av, paradas: [], ocorr: [], sets: { patio: S }, enviados: { [chDev]: D }, agora: new Date(`${D}T${String(hr).padStart(2, '0')}:05:00`), hoje: D });
  assert.equal(h(13).msgs.filter(m => m.uid === 'lider').length, 0, 'antes do horário configurado não cobra');
  assert.equal(h(14).msgs.filter(m => m.uid === 'lider').length, 1);
  assert.equal(h(8).msgs.filter(m => m.uid === 'rh').length, 1, 'RH no horário configurado');
  assert.equal(planejar({ avisosCfg: { horas: { efLider: 3 } }, usuarios: us, avisos: av, paradas: [], ocorr: [], sets: { patio: S }, enviados: { [chDev]: D }, agora: new Date(`${D}T08:05:00`), hoje: D }).msgs.filter(m => m.uid === 'lider').length, 0, 'horário fora da rotina volta ao padrão (9h)');
});

test('solicitações de OM: nova vai para o Técnico de Processo do conjunto; devolvida para quem abriu; uma vez', () => {
  const us = conv({ lider: { papel: 'lider', nome: 'Líder', area: 'RECEBIMENTO', acesso: { operacao: 'lider' }, escopos: ['patio'] }, tec: { papel: 'leitor', nome: 'Técnico', acesso: { operacao: 'tecnico' }, escopos: ['patio'] }, tecB: { papel: 'leitor', nome: 'Técnico B', acesso: { operacao: 'tecnico' }, escopos: ['bateria'] } });
  const av = { lider: tok, tec: tok, tecB: tok };
  const oms = [{ id: 'o1', conj: 'patio', area: 'RECEBIMENTO', titulo: 'Troca de rolete', equip: 'TC-03', status: 'solicitada', solPor: 'lider', hSol: '2026-10-19T07:40', hist: [{ s: 'solicitada', em: '2026-10-19T07:40' }] },
    { id: 'o2', conj: 'patio', area: 'RECEBIMENTO', titulo: 'Vazamento', local: 'Britador', status: 'devolvida', motivo: 'Falta o ponto', solPor: 'lider', hSol: '2026-10-19T06:00', hist: [{ s: 'devolvida', em: '2026-10-19T08:00' }] }];
  const base = { usuarios: us, avisos: av, paradas: [], ocorr: [], sets: {}, enviados: {}, oms };
  const r = planejar({ ...base, agora: new Date('2026-10-19T08:10:00'), hoje: '2026-10-19' });
  const m = r.msgs.filter(x => x.tag === 'oms');
  assert.deepEqual(m.map(x => x.uid).sort(), ['lider', 'tec']);
  assert.match(m.find(x => x.uid === 'tec').titulo, /OM para aprovar: Troca de rolete/);
  assert.match(m.find(x => x.uid === 'lider').titulo, /OM devolvida/);
  const enviados = Object.fromEntries(r.marcar.map(k => [k, '2026-10-19']));
  assert.equal(planejar({ ...base, enviados, agora: new Date('2026-10-19T09:10:00'), hoje: '2026-10-19' }).msgs.filter(x => x.tag === 'oms').length, 0, 'uma vez');
});

test('solicitações de OM: enviada ao cliente avisa o usuário do cliente do conjunto', () => {
  const us = conv({ cli: { papel: 'leitor', nome: 'Usuário Pátio', acesso: { operacao: 'leitor' }, escopos: ['patio'] } });
  const oms = [{ id: 'o3', conj: 'patio', area: 'RECEBIMENTO', titulo: 'Troca de rolete', equip: 'TC-03', numero: '4500123', status: 'enviada', clienteUid: 'cli', cliente: 'Usuário Pátio', solPor: 'x', hSol: '2026-10-19T07:40', hist: [{ s: 'enviada', em: '2026-10-19T08:00' }] }];
  const m = planejar({ usuarios: us, avisos: { cli: tok }, paradas: [], ocorr: [], sets: {}, enviados: {}, oms, agora: new Date('2026-10-19T08:10:00'), hoje: '2026-10-19' }).msgs.filter(x => x.tag === 'oms');
  assert.deepEqual(m.map(x => x.uid), ['cli']);
  assert.match(m[0].titulo, /OM do Dikma para liberar: Troca de rolete/);
  assert.match(m[0].corpo, /OM 4500123/);
});

test('programação das OMs: na sexta às 14h, um aviso por pessoa com o link da semana', () => {
  const us = conv({ tec: { papel: 'leitor', nome: 'Técnico', acesso: { operacao: 'tecnico' }, escopos: ['patio'] }, cli: { papel: 'leitor', nome: 'Usuário Pátio', acesso: { operacao: 'leitor' }, escopos: ['patio'] } });
  const omsProx = [{ id: 'p1', conj: 'patio', area: 'RECEBIMENTO', titulo: 'Troca de rolete', status: 'planejada', dPrev: '2026-11-24', prio: 'alta' },
    { id: 'p2', conj: 'patio', area: 'RECEBIMENTO', titulo: 'Limpeza do chute', status: 'planejada', dPrev: '2026-11-25', docs: { pt: 'pend' } }];
  const base = { usuarios: us, avisos: { tec: tok, cli: tok }, paradas: [], ocorr: [], sets: {}, enviados: {}, omsProx, omsCfg: { clientes: { patio: { uid: 'cli', nome: 'Usuário Pátio' } } }, hoje: '2026-11-20' };
  assert.equal(planejar({ ...base, agora: new Date('2026-11-20T13:05:00') }).msgs.filter(x => x.tag === 'oms').length, 0, 'antes das 14h');
  const r = planejar({ ...base, agora: new Date('2026-11-20T14:05:00') });
  const m = r.msgs.filter(x => x.tag === 'oms');
  assert.deepEqual(m.map(x => x.uid).sort(), ['cli', 'tec']);
  assert.match(m[0].titulo, /Programação das OMs: 2 OMs na semana de 23\/11/);
  assert.match(m[0].corpo, /Pátio: 2 \(1 alta ou emergência\) · 1 com documentação pendente/);
  assert.equal(m[0].url, '/?m=operacao&v=oms&conj=patio&omsem=2026-11-23');
  const enviados = Object.fromEntries(r.marcar.map(k => [k, '2026-11-20']));
  assert.equal(planejar({ ...base, enviados, agora: new Date('2026-11-20T15:05:00') }).msgs.filter(x => x.tag === 'oms').length, 0, 'uma vez');
});

test('resumo das OMs às 7h: uma vez por dia, só a quem tem algo a fazer', () => {
  const us = conv({ tec: { papel: 'leitor', nome: 'Técnico', acesso: { operacao: 'tecnico' }, escopos: ['patio'] }, cli: { papel: 'leitor', nome: 'Usuário Pátio', acesso: { operacao: 'leitor' }, escopos: ['patio'] } });
  const oms7 = [{ id: 'a', conj: 'patio', area: 'RECEBIMENTO', titulo: 'Troca de rolete', status: 'solicitada', solPor: 'x', hSol: '2026-11-23T15:00', hist: [] }];
  const base = { usuarios: us, avisos: { tec: tok, cli: tok }, paradas: [], ocorr: [], sets: {}, enviados: {}, oms7, hoje: '2026-11-24' };
  assert.equal(planejar({ ...base, agora: new Date('2026-11-24T06:30:00') }).msgs.filter(x => x.tag === 'oms').length, 0, 'antes das 7h');
  const r = planejar({ ...base, agora: new Date('2026-11-24T07:05:00') });
  const m = r.msgs.filter(x => x.tag === 'oms');
  assert.deepEqual(m.map(x => x.uid), ['tec']); assert.match(m[0].titulo, /OMs hoje: 1 para aprovar/);
  const enviados = Object.fromEntries(r.marcar.map(k => [k, '2026-11-24']));
  assert.equal(planejar({ ...base, enviados, agora: new Date('2026-11-24T08:05:00') }).msgs.filter(x => x.tag === 'oms').length, 0, 'uma vez por dia');
});

test('Minha agenda: às 7h o dia e as atrasadas; compromisso com hora na rodada antes dele; só para o dono e uma vez', () => {
  const agenda = [
    { id: 'a1', uid: 'liderRec', tipo: 'compromisso', titulo: 'Reunião com o cliente', data: HOJE, hora: '08:00' },
    { id: 'a2', uid: 'liderRec', tipo: 'tarefa', titulo: 'Conferir justificativas', data: '2026-10-12' },
    { id: 'a3', uid: 'liderRec', tipo: 'tarefa', titulo: 'Feita', data: HOJE, feito: true },
    { id: 'a4', uid: 'liderRec', tipo: 'nota', titulo: 'Anotação' },
    { id: 'a5', uid: 'semAviso', tipo: 'tarefa', titulo: 'Sem aparelho', data: HOJE },
    { id: 'a6', uid: 'liderPrep', tipo: 'compromisso', titulo: 'DDS', data: '2026-10-07', hora: '07:45', rep: 'semana' }
  ];
  const ag = (hora, min = 5, extra = {}) => planejar({ usuarios, avisos, paradas: [], ocorr: [], sets: {}, enviados: {}, agenda, agora: new Date(`${HOJE}T${String(hora).padStart(2, '0')}:${String(min).padStart(2, '0')}:00`), hoje: HOJE, ...extra });
  const de = (r, uid) => r.msgs.filter(m => m.uid === uid && m.tag === 'agenda');
  const r7 = ag(7);
  const dia = de(r7, 'liderRec');
  assert.equal(dia.length, 2, 'o dia e o compromisso das 8h (faltam 55 min)');
  assert.match(dia[0].titulo, /Sua agenda hoje: 1 item/);
  assert.match(dia[0].corpo, /08:00 Reunião com o cliente/);
  assert.match(dia[0].corpo, /1 tarefa atrasada/);
  assert.equal(dia[1].titulo, 'Às 08:00: Reunião com o cliente');
  assert.equal(de(r7, 'semAviso').length, 0, 'sem aparelho, nada');
  assert.ok(de(r7, 'liderPrep').some(m => m.titulo === 'Às 07:45: DDS'), 'compromisso repetido toda semana cai hoje');
  const r6 = ag(6);
  assert.equal(de(r6, 'liderRec').filter(m => /Sua agenda/.test(m.titulo)).length, 0, 'antes das 7h, sem o resumo do dia');
  const env = Object.fromEntries(r7.marcar.map(k => [k, HOJE]));
  assert.equal(de(ag(7, 30, { enviados: env }), 'liderRec').length, 0, 'não repete');
  const off = planejar({ usuarios, avisos: { ...avisos, liderRec: { tokens: ['t'], prefs: { agenda: false } } }, paradas: [], ocorr: [], sets: {}, enviados: {}, agenda, agora: new Date(`${HOJE}T07:05:00`), hoje: HOJE });
  assert.equal(de(off, 'liderRec').length, 0, 'preferência desligada');
});

test('Atestados: RH recebe "a conferir" e INSS; quem lançou, sem foto ou recusado; só números, uma vez por dia', () => {
  const us = conv({ ...usuarios, rh: { papel: 'administrativo', modulos: ['frequencia'], acesso: { rh: 'administrativo' }, escopos: [], nome: 'RH' } });
  const av = { ...avisos, rh: tok };
  const atestados = [
    { id: 'a1', nome: 'FULANO DA SILVA', tipo: 'Atestado médico', ini: '2026-10-13', dias: 1, fim: '2026-10-13', emis: '2026-10-13', diaLanc: '2026-10-13', st: 'conferir', nf: 0, por: 'liderRec' },
    { id: 'a2', nome: 'CICLANO SOUZA', tipo: 'Atestado médico', ini: '2026-10-10', dias: 1, fim: '2026-10-10', emis: '2026-10-10', diaLanc: '2026-10-10', st: 'recusado', nf: 1, por: 'liderPrep' }
  ];
  const at = (hora, enviados = {}) => planejar({ usuarios: us, avisos: av, paradas: [], ocorr: [], sets: {}, enviados, atestados, agora: new Date(`${HOJE}T${String(hora).padStart(2, '0')}:10:00`), hoje: HOJE });
  assert.equal(at(7).msgs.filter(m => m.tag === 'atestados').length, 0, 'antes das 8h não avisa');
  const r = at(9); const m = r.msgs.filter(x => x.tag === 'atestados');
  const rh = m.filter(x => x.uid === 'rh'); assert.equal(rh.length, 1); assert.match(rh[0].titulo, /1 atestado a conferir/); assert.equal(rh[0].url, '/?m=rh&v=ratest');
  assert.ok(m.some(x => x.uid === 'admin'), 'o administrador também recebe');
  assert.match(m.find(x => x.uid === 'liderRec').titulo, /1 sem foto/);
  assert.match(m.find(x => x.uid === 'liderPrep').titulo, /1 recusado pelo RH/);
  assert.ok(!m.some(x => x.uid === 'leitor'), 'quem não é do RH nem lançou não recebe');
  assert.ok(!JSON.stringify(m).match(/FULANO|CICLANO|médico/i), 'sem nomes e sem o tipo');
  const env = Object.fromEntries(r.marcar.map(k => [k, true]));
  assert.equal(at(10, env).msgs.filter(x => x.tag === 'atestados').length, 0, 'uma vez por dia');
});

test('Reconhecimento: supervisor da área recebe destaques indicados; coordenador recebe "feche a folha" do dia 16 ao 25', () => {
  const us = conv({ ...usuarios,
    supRec: { papel: 'supervisor', nome: 'Sup', area: 'RECEBIMENTO', modulos: ['operacao', 'gestao'] },
    coord: { papel: 'coordenador', nome: 'Coord', modulos: ['operacao', 'gestao'] } });
  const av = { ...avisos, supRec: tok, coord: tok, liderRec: tok };
  const dest = [
    { id: 'd1', comp: '2026-11', conj: 'patio', area: 'RECEBIMENTO', st: 'indicado', nome: 'FULANO' },
    { id: 'd2', comp: '2026-11', conj: 'patio', area: 'RECEBIMENTO', st: 'ok' },
    { id: 'd3', comp: '2026-11', conj: 'patio', area: 'PREPARAÇÃO', st: 'indicado' }
  ];
  const rc = (dia, hora, fechados = [], enviados = {}) => planejar({ usuarios: us, avisos: av, paradas: [], ocorr: [], sets: {}, enviados, reconh: { dest, fechados },
    agora: new Date(`${dia}T${String(hora).padStart(2, '0')}:10:00`), hoje: dia }).msgs.filter(m => m.tag === 'reconhecimento');
  assert.equal(rc('2026-11-18', 7).length, 0, 'antes das 8h não avisa');
  const m = rc('2026-11-18', 9);
  assert.match(m.find(x => x.uid === 'supRec').titulo, /^1 destaque aguardando/, 'supervisor só conta a área dele');
  assert.ok(!m.some(x => x.uid === 'liderRec'), 'líder não recebe');
  const c = m.filter(x => x.uid === 'coord');
  assert.match(c.find(x => /destaques aguardando/.test(x.titulo)).titulo, /^2 destaques/);
  assert.ok(c.some(x => /Feche a folha/.test(x.titulo)), 'coordenador: folha de outubro (16/10 a 15/11) para fechar');
  assert.ok(!m.some(x => x.uid === 'supRec' && /Feche/.test(x.titulo)), 'supervisor não fecha a folha');
  assert.ok(!JSON.stringify(m).includes('FULANO'), 'sem nomes');
  assert.ok(!rc('2026-11-18', 9, ['patio_2026-11', 'bateria_2026-11', 'sinter_2026-11']).some(x => /Feche/.test(x.titulo)), 'folha fechada não avisa');
  assert.ok(!rc('2026-11-28', 9).some(x => /Feche/.test(x.titulo)), 'depois do dia 25 não avisa');
  const env = Object.fromEntries(planejarMarcas());
  function planejarMarcas() { return planejar({ usuarios: us, avisos: av, paradas: [], ocorr: [], sets: {}, enviados: {}, reconh: { dest, fechados: [] }, agora: new Date('2026-11-18T09:10:00'), hoje: '2026-11-18' }).marcar.map(k => [k, true]); }
  assert.equal(rc('2026-11-18', 10, [], env).length, 0, 'uma vez por dia');
});

test('folha de ponto: líder às 11h recebe as diferenças da área sem resposta; RH às 15h as que faltam responder', () => {
  const S = setPatio();
  S.colabs = [{ id: 'C1', area: 'RECEBIMENTO', nome: 'FULANO DA SILVA' }, { id: 'C3', area: 'PREPARAÇÃO', nome: 'BELTRANO LIMA' }];
  S.pontoDifs = [{ area: 'RECEBIMENTO', dt: '2026-10-13', resp: false }, { area: 'RECEBIMENTO', dt: '2026-10-12', resp: true }, { area: 'PREPARAÇÃO', dt: '2026-10-13', resp: false }];
  const r = h => planejar({ usuarios, avisos, paradas: [], ocorr: [], sets: { patio: S }, enviados: {}, agora: new Date(`${HOJE}T${h}:10:00`), hoje: HOJE });
  assert.equal(r(10).msgs.filter(x => x.tag === 'ponto').length, 0, 'antes das 11h não avisa');
  const m = r(11).msgs.filter(x => x.tag === 'ponto');
  const rec = m.filter(x => x.uid === 'liderRec');
  assert.equal(rec.length, 1); assert.equal(rec[0].titulo, '1 diferença do ponto para conferir'); assert.match(rec[0].url, /v=esdia/);
  assert.ok(!/FULANO|Fulano/.test(rec[0].titulo + rec[0].corpo), 'sem nomes');
  assert.equal(m.filter(x => x.uid === 'admin').length, 0, 'RH só à tarde');
  const t = r(15).msgs.filter(x => x.tag === 'ponto' && x.uid === 'admin');
  assert.equal(t.length, 1); assert.equal(t[0].titulo, '2 diferenças do ponto sem resposta dos líderes'); assert.equal(t[0].url, '/?m=rh&v=aponto');
  const ja = planejar({ usuarios, avisos, paradas: [], ocorr: [], sets: { patio: S }, enviados: { [`ptl|liderRec|${HOJE}`]: HOJE }, agora: new Date(`${HOJE}T12:10:00`), hoje: HOJE });
  assert.equal(ja.msgs.filter(x => x.tag === 'ponto' && x.uid === 'liderRec').length, 0, 'uma vez por dia');
  S.pontoDifs = [];
  assert.equal(r(15).msgs.filter(x => x.tag === 'ponto').length, 0, 'sem diferença, sem aviso');
});

test('vagas de equipamento do contrato sem lançamento: líder com Equipamentos, de manhã', () => {
  const us = conv({ ...usuarios, liderEq: { papel: 'lider', area: 'RECEBIMENTO', modulos: ['operacao', 'equipamentos'], nome: 'Caio Líder' } });
  const av = { ...avisos, liderEq: tok };
  const eqOntem = { dt: '2026-10-13', cfg: {}, frota: [{ id: 'C1', tipo: 'Caminhão média pressão', area: 'PÁTIO' }], lanc: [{ eq: 'C1' }], statusHE: [] };
  const r = planejar({ usuarios: us, avisos: av, paradas: [], ocorr, sets: { patio: setPatio() }, enviados: {}, agora: new Date(`${HOJE}T08:10:00`), hoje: HOJE, eqOntem });
  const m = r.msgs.filter(x => x.tag === 'equipamentos');
  assert.deepEqual(m.map(x => x.uid), ['liderEq']);
  assert.match(m[0].titulo, /5 equipamentos do contrato sem lançamento em 13\/10/);
  const tarde = planejar({ usuarios: us, avisos: av, paradas: [], ocorr, sets: { patio: setPatio() }, enviados: {}, agora: new Date(`${HOJE}T14:10:00`), hoje: HOJE, eqOntem });
  assert.equal(tarde.msgs.filter(x => x.tag === 'equipamentos').length, 0);
});

test('Cota do banco: a partir de 40 mil leituras, um aviso por dia só para o administrador', () => {
  const base = { usuarios, avisos, paradas: [], ocorr: [], sets: {}, enviados: {}, hoje: HOJE, agora: new Date(HOJE + 'T10:00:00') };
  const r = planejar({ ...base, cota: { total: 41200 } });
  const c = r.msgs.filter(m => m.tag === 'cota');
  assert.deepEqual(c.map(m => m.uid), ['admin']);
  assert.match(c[0].titulo, /41 mil de 50 mil/);
  assert.equal(planejar({ ...base, cota: { total: 39000 } }).msgs.filter(m => m.tag === 'cota').length, 0);
  assert.equal(planejar({ ...base, cota: { total: 45000 }, enviados: { [`cota|admin|${HOJE}`]: true } }).msgs.filter(m => m.tag === 'cota').length, 0);
});
