// Testes da conversão do acesso por módulo (public/contas/acessos.js): cadastro antigo → modelo novo → campos antigos.
// Não precisa do emulador: node --test testes/acessos.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { legadoDoAcesso, acessoDe, selosAcesso, MODULOS_ACESSO, modsHistorico, veHistorico, areasDoCadastro, conjsInd, eqInd, areasInd, temIndU, perfilNome, temMedU } from '../public/contas/acessos.js';
import { acessoDoLegado, modulosDe } from './legado.mjs';
import { supConjs, temSeg, veRegSeg, trataAnom, editaProprio, registraSeg, listasSeg, indicadoresSeg, vencidaSeg, comigoSeg, painelSeg, noPrazoSeg } from '../public/contas/segcalc.js';
import { areasFichaDe } from '../public/contas/pessoas.js';

const ord = l => [...l].sort();
// Ida e volta: o que as telas e as regras de hoje enxergam (papel e módulos efetivos) não muda.
function idaEVolta(u) {
  const n = acessoDoLegado(u);
  const v = legadoDoAcesso(n.acesso, n.escopos, { fichas: n.fichas, area: u.area, area2: u.area2 });
  return { n, v, efetivo: ord(modulosDe({ ...u, ...v })) };
}

test('líder do Pátio: Operação · Líder com escopo Pátio, sem Gestão', () => {
  const r = acessoDoLegado({ papel: 'lider', area: 'RECEBIMENTO', modulos: ['operacao'] });
  assert.deepEqual(r.acesso, { operacao: 'lider' });
  assert.deepEqual(r.escopos, ['patio']);
});
test('líder com Fichas ganha Gestão · Líder', () => {
  const r = acessoDoLegado({ papel: 'lider', area: 'RECEBIMENTO', modulos: ['operacao', 'gestao'] });
  assert.deepEqual(r.acesso, { operacao: 'lider', gestao: 'lider' });
  assert.equal(r.fichas, true);
});
test('supervisor, coordenador e gestor com Pátio/Bateria ganham Gestão com o mesmo perfil', () => {
  for (const papel of ['supervisor', 'coordenador', 'gestor']) {
    const r = acessoDoLegado({ papel, modulos: ['operacao', 'bateria'] });
    assert.equal(r.acesso.operacao, papel); assert.equal(r.acesso.gestao, papel);
    assert.deepEqual(r.escopos, ['patio', 'bateria']); assert.equal(r.fichas, false);
  }
});
test('gestor ganha Administração dos módulos; o administrador ganha tudo', () => {
  assert.equal(acessoDoLegado({ papel: 'gestor', modulos: ['operacao'] }).acesso.administracao, 'modulo');
  const a = acessoDoLegado({ papel: 'admin' });
  assert.deepEqual(Object.keys(a.acesso).sort(), MODULOS_ACESSO.map(m => m.k).sort());
  assert.equal(a.acesso.administracao, 'admin');
  assert.deepEqual(a.escopos, ['patio', 'bateria', 'sinter', 'equipamentos']);
});
test('só Equipamentos: Operação com escopo Equipamentos, sem Gestão automática', () => {
  const r = acessoDoLegado({ papel: 'supervisor', modulos: ['equipamentos'] });
  assert.deepEqual(r.acesso, { operacao: 'supervisor' });
  assert.deepEqual(r.escopos, ['equipamentos']);
});
test('só Fichas: Gestão com o perfil de hoje', () => {
  assert.deepEqual(acessoDoLegado({ papel: 'supervisor', modulos: ['gestao'] }).acesso, { gestao: 'supervisor' });
  assert.deepEqual(acessoDoLegado({ papel: 'coordenador', modulos: ['gestao'] }).acesso, { gestao: 'coordenador' });
});
test('Frequência ou papel Administrativo → RH', () => {
  assert.deepEqual(acessoDoLegado({ papel: 'supervisor', modulos: ['frequencia'] }).acesso, { rh: 'administrativo' });
  assert.deepEqual(acessoDoLegado({ papel: 'administrativo', modulos: ['operacao', 'gestao', 'frequencia'] }).acesso, { operacao: 'leitor', gestao: 'administrativo', rh: 'administrativo' });
  assert.deepEqual(acessoDoLegado({ papel: 'supervisor', modulos: [], acessos: ['administrativo'] }).acesso, { rh: 'administrativo' }, 'antigo acesso Administrativo');
});
test('somente leitura fica leitor nos módulos que tinha', () => {
  const r = acessoDoLegado({ papel: 'leitor', modulos: ['operacao', 'frequencia'] });
  assert.deepEqual(r.acesso, { operacao: 'leitor', gestao: 'leitor', rh: 'leitor' });
  assert.deepEqual(acessoDoLegado({ papel: 'leitor', modulos: ['gestao'] }).acesso, { gestao: 'leitor' });
});
test('Segurança: ninguém ganha na conversão', () => {
  for (const papel of ['admin', 'gestor', 'coordenador', 'supervisor', 'lider', 'administrativo', 'leitor']) {
    const r = acessoDoLegado({ papel, modulos: ['operacao', 'bateria', 'equipamentos', 'gestao', 'frequencia'] });
    if (papel !== 'admin') assert.equal(r.acesso.seguranca, undefined, papel);
  }
});
test('bloqueado fica sem acesso', () => {
  assert.deepEqual(acessoDoLegado({ papel: 'bloqueado', modulos: ['operacao'] }), { acesso: {}, escopos: [], fichas: false });
});
test('usuário antigo sem o campo modulos = Atividades Pátio', () => {
  assert.deepEqual(acessoDoLegado({ papel: 'lider', area: 'RECEBIMENTO' }), { acesso: { operacao: 'lider' }, escopos: ['patio'], fichas: false });
});

test('legadoDoAcesso: papel = perfil mais alto e módulos tirados dos escopos', () => {
  const v = legadoDoAcesso({ operacao: 'lider', gestao: 'supervisor' }, ['patio'], { area: 'RECEBIMENTO', area2: 'PREPARAÇÃO' });
  assert.equal(v.papel, 'supervisor');
  assert.deepEqual(v.modulos, ['operacao', 'gestao']);
  assert.equal(v.area, 'RECEBIMENTO'); assert.equal(v.area2, 'PREPARAÇÃO');
  const l = legadoDoAcesso({ operacao: 'lider', gestao: 'lider' }, ['patio'], { area: 'RECEBIMENTO', area2: 'PREPARAÇÃO' });
  assert.equal(l.papel, 'lider'); assert.equal(l.area2, null, 'líder tem uma área só');
  assert.deepEqual(l.modulos, ['operacao', 'gestao']);
  assert.deepEqual(legadoDoAcesso({ operacao: 'gestor' }, ['patio'], { area: 'RECEBIMENTO' }).area, null, 'gestor vê todas as áreas');
});
test('legadoDoAcesso e areasDoCadastro: supervisor com várias áreas; líder fica com uma', () => {
  const v = legadoDoAcesso({ operacao: 'supervisor', gestao: 'supervisor' }, ['patio', 'bateria'], { areas: ['RECEBIMENTO', 'PREPARAÇÃO', 'BATERIA 1', 'BATERIA 2'] });
  assert.deepEqual(v.areas, ['RECEBIMENTO', 'PREPARAÇÃO', 'BATERIA 1', 'BATERIA 2']);
  assert.equal(v.area, 'RECEBIMENTO'); assert.equal(v.area2, 'PREPARAÇÃO', 'area e area2 = as duas primeiras (cadastro antigo)');
  const l = legadoDoAcesso({ operacao: 'lider' }, ['patio'], { areas: ['RECEBIMENTO', 'PREPARAÇÃO'] });
  assert.deepEqual(l.areas, ['RECEBIMENTO']); assert.equal(l.area2, null);
  assert.deepEqual(legadoDoAcesso({ operacao: 'gestor' }, ['patio'], { areas: ['RECEBIMENTO'] }).areas, [], 'gestor vê todas');
  assert.deepEqual(areasDoCadastro({ area: 'RECEBIMENTO', area2: 'BATERIA 1' }, true), ['RECEBIMENTO', 'BATERIA 1'], 'cadastro antigo (sem a lista)');
  assert.deepEqual(areasDoCadastro({ area: 'RECEBIMENTO', area2: 'PREPARAÇÃO', areas: ['RECEBIMENTO', 'PREPARAÇÃO', 'CDQ'] }, true), ['RECEBIMENTO', 'PREPARAÇÃO', 'CDQ']);
  assert.deepEqual(areasDoCadastro({ area: 'RECEBIMENTO', areas: ['RECEBIMENTO', 'CDQ'] }, false), ['RECEBIMENTO'], 'líder: só a area');
  const sup = { area: 'RECEBIMENTO', areas: ['RECEBIMENTO', 'BATERIA 1'], acesso: { operacao: 'supervisor', gestao: 'supervisor' }, escopos: ['patio', 'bateria'], modulos: ['operacao', 'bateria', 'gestao'], papel: 'supervisor' };
  assert.deepEqual(supConjs(sup), ['patio', 'bateria']);
  assert.deepEqual(areasFichaDe(sup), ['RECEBIMENTO', 'BATERIA 1']);
});
test('legadoDoAcesso: Gestão sem Fichas não marca o módulo das fichas', () => {
  assert.deepEqual(legadoDoAcesso({ operacao: 'supervisor', gestao: 'supervisor' }, ['bateria'], { fichas: false }).modulos, ['bateria']);
});
test('legadoDoAcesso: Administração e RH', () => {
  assert.equal(legadoDoAcesso({ administracao: 'admin' }, []).papel, 'admin');
  assert.equal(legadoDoAcesso({ operacao: 'lider', administracao: 'modulo' }, ['patio']).papel, 'gestor');
  assert.deepEqual(legadoDoAcesso({ rh: 'leitor' }, []), { papel: 'leitor', modulos: ['frequencia'], acessos: ['operacao'], area: null, area2: null, areas: [] });
  assert.equal(legadoDoAcesso({ operacao: 'lider', rh: 'administrativo' }, ['patio']).papel, 'lider');
});
test('legadoDoAcesso: só Segurança não abre nenhum módulo de hoje', () => {
  const v = legadoDoAcesso({ seguranca: 'registra' }, []);
  assert.equal(v.papel, 'leitor');
  assert.deepEqual(modulosDe({ ...v }).filter(m => m !== 'seguranca'), []);
  assert.equal(legadoDoAcesso({ seguranca: 'gestor', operacao: 'lider' }, ['patio']).papel, 'lider', 'gestor da Segurança não vira gestor do resto');
});
test('legadoDoAcesso: bloqueado guarda o acesso e bloqueia pelo papel', () => {
  assert.equal(legadoDoAcesso({ operacao: 'lider' }, ['patio'], { bloqueado: true }).papel, 'bloqueado');
  assert.equal(legadoDoAcesso({ administracao: 'admin' }, [], { bloqueado: true }).papel, 'bloqueado');
});

// Ida e volta com todos os perfis e combinações de módulos de hoje.
const PAPEIS = ['gestor', 'coordenador', 'supervisor', 'lider', 'administrativo', 'leitor'];
const COMBOS = [['operacao'], ['bateria'], ['operacao', 'bateria'], ['equipamentos'], ['gestao'], ['frequencia'], ['operacao', 'gestao'], ['operacao', 'frequencia'],
  ['operacao', 'bateria', 'equipamentos', 'gestao', 'frequencia'], ['gestao', 'equipamentos'], ['bateria', 'gestao', 'frequencia'], ['equipamentos', 'frequencia']];
test('ida e volta (legado → novo → legado) mantém papel e módulos', () => {
  let n = 0;
  for (const papel of PAPEIS) for (const modulos of COMBOS) {
    const u = { papel, modulos, area: ['lider', 'supervisor'].includes(papel) ? 'RECEBIMENTO' : null, area2: papel === 'supervisor' ? 'BATERIA 1' : null };
    const { v, efetivo } = idaEVolta(u);
    const antes = ord(modulosDe(u));
    assert.deepEqual(efetivo, antes, `${papel} ${modulos}`);
    // Única troca de papel aceita: quem só tem RH (sem Operação nem Gestão) volta como Administrativo (mesmas permissões).
    const soRh = modulos.every(m => m === 'frequencia'); n++;
    if (soRh && !['leitor', 'administrativo', 'gestor'].includes(papel)) { assert.equal(v.papel, 'administrativo', `${papel} ${modulos}`); assert.equal(v.area, null); continue; }
    assert.equal(v.papel, papel, `${papel} ${modulos}`);
    assert.equal(v.area, u.area); assert.equal(v.area2, u.area2);
  }
  assert.equal(n, PAPEIS.length * COMBOS.length);
});
test('ida e volta: administrador, bloqueado, sem modulos e antigo acesso Administrativo', () => {
  const adm = idaEVolta({ papel: 'admin', modulos: ['operacao'] });
  assert.equal(adm.v.papel, 'admin');
  assert.deepEqual(adm.efetivo, ord(['operacao', 'bateria', 'sinter', 'equipamentos', 'gestao', 'frequencia']));
  const semMod = idaEVolta({ papel: 'lider', area: 'RECEBIMENTO' });
  assert.deepEqual(semMod.v.modulos, ['operacao']); assert.equal(semMod.v.papel, 'lider');
  const antigo = idaEVolta({ papel: 'leitor', acessos: ['administrativo'] });
  assert.equal(antigo.v.papel, 'leitor'); assert.deepEqual(antigo.efetivo, ['frequencia']);
  const gestorG = idaEVolta({ papel: 'gestor', modulos: ['gestao'] });
  assert.equal(gestorG.v.papel, 'gestor'); assert.deepEqual(gestorG.v.modulos, ['gestao']);
});
test('acessoDe: usa só o modelo novo; cadastro sem o campo acesso fica sem nenhum módulo', () => {
  const novo = acessoDe({ papel: 'lider', modulos: ['operacao'], acesso: { operacao: 'lider', seguranca: 'registra' }, escopos: ['patio'] });
  assert.equal(novo.convertido, true); assert.equal(novo.acesso.seguranca, 'registra'); assert.equal(novo.fichas, false);
  assert.equal(acessoDe({ papel: 'lider', modulos: ['operacao', 'gestao'], acesso: { gestao: 'lider' }, escopos: ['patio'] }).fichas, true, "Fichas = 'gestao' em modulos");
  const velho = acessoDe({ papel: 'lider', modulos: ['operacao'] });
  assert.equal(velho.convertido, false); assert.deepEqual(velho.acesso, {}); assert.deepEqual(velho.escopos, []);
  assert.deepEqual(selosAcesso({ operacao: 'lider', gestao: 'supervisor', administracao: 'modulo' }), [['Operação', 'Líder', 'operacao'], ['Gestão', 'Supervisor', 'gestao'], ['Administração', 'Dos módulos', 'administracao']]);
});

// ---- Fase 2: o perfil de cada módulo vale nas telas ----
import { perfilDe, escoposDe, temFichasU, marcasDe, usuarioEm, ehAdminU } from '../public/contas/acessos.js';
import { podeVer, doPerfil, podeItemU, valorCfg, configuravel } from '../public/contas/permissoes.js';
test('perfilDe: cada módulo tem o seu perfil; administrador é admin em tudo; bloqueado não tem nada', () => {
  const misto = { papel: 'lider', area: 'RECEBIMENTO', modulos: ['operacao'], acesso: { operacao: 'lider', gestao: 'leitor' }, escopos: ['patio'] };
  assert.equal(perfilDe(misto, 'operacao'), 'lider');
  assert.equal(perfilDe(misto, 'gestao'), 'leitor');
  assert.equal(perfilDe(misto, 'rh'), null);
  assert.equal(temFichasU(misto), false, 'Gestão sem as Fichas');
  assert.deepEqual(marcasDe(misto), ['operacao']);
  assert.equal(perfilDe({ papel: 'admin', acesso: { administracao: 'admin' } }, 'seguranca'), 'admin');
  assert.equal(ehAdminU({ papel: 'admin' }), false, 'papel admin sem o acesso por módulo não é administrador');
  assert.equal(ehAdminU({ papel: 'gestor', acesso: { administracao: 'admin' } }), true);
  assert.equal(perfilDe({ papel: 'bloqueado', acesso: { operacao: 'gestor' }, escopos: ['patio'] }, 'operacao'), null);
  assert.deepEqual(escoposDe({ papel: 'bloqueado', acesso: { operacao: 'gestor' }, escopos: ['patio'] }), []);
  // cadastro antigo (sem acesso): não vale mais nada
  assert.equal(perfilDe({ papel: 'supervisor', modulos: ['frequencia'] }, 'rh'), null);
  assert.equal(perfilDe({ papel: 'gestor', modulos: ['operacao'] }, 'administracao'), null);
  assert.deepEqual(marcasDe({ papel: 'gestor', modulos: ['operacao', 'bateria'] }), []);
});
test('usuarioEm: a pessoa vista no módulo tem o papel do módulo (usado pelas telas de Equipamentos, Fichas e Frequência)', () => {
  const u = { papel: 'supervisor', area: 'RECEBIMENTO', area2: 'PREPARAÇÃO', modulos: ['operacao', 'gestao'], acesso: { operacao: 'lider', gestao: 'supervisor', rh: 'leitor' }, escopos: ['patio'] };
  assert.equal(usuarioEm(u, 'operacao').papel, 'lider');
  assert.equal(usuarioEm(u, 'gestao').papel, 'supervisor');
  assert.equal(usuarioEm(u, 'rh').papel, 'leitor');
  assert.equal(usuarioEm(u, 'gestao'), usuarioEm(u, 'gestao'), 'guardado enquanto o cadastro não muda');
});
test('permissões por módulo: a configuração antiga (por perfil) vale para o mesmo perfil em cada módulo; a nova (módulo|perfil) manda', () => {
  const v = { id: 'causas', mod: 'gestao' }, ap = { id: 'apontar', mod: 'operacao' }, adm = { id: 'plano', mod: 'administracao' };
  const antigo = { lider: { causas: false, apontar: true }, gestor: { plano: false } };
  assert.equal(doPerfil('gestao', 'lider', v, antigo), false, 'formato antigo lido');
  assert.equal(doPerfil('operacao', 'lider', ap, antigo), true);
  assert.equal(doPerfil('administracao', 'modulo', adm, antigo), false, 'o Gestor antigo vale para a Administração Dos módulos');
  const novo = { ...antigo, 'gestao|lider': { causas: true } };
  assert.equal(valorCfg(novo, 'gestao', 'lider', 'causas'), true, 'a chave nova vence a antiga');
  assert.equal(configuravel('administracao', 'lider', adm), false);
  const misto = { papel: 'lider', area: 'RECEBIMENTO', modulos: ['operacao'], acesso: { operacao: 'lider', gestao: 'leitor' }, escopos: ['patio'] };
  assert.equal(podeVer(misto, v, { 'gestao|leitor': { causas: false } }), false, 'vale o perfil da Gestão (leitor), não o da Operação');
  assert.equal(podeVer(misto, v, { 'gestao|lider': { causas: false } }), true);
  assert.equal(podeVer(misto, { id: 'meudia', mod: 'all' }, {}, 'gestao'), true);
  // itens: apontar é da Operação; exportar existe em cada módulo
  assert.equal(podeItemU(misto, 'i_apontar', {}), true);
  assert.equal(podeItemU(misto, 'i_apontar', { 'operacao|lider': { i_apontar: false } }), false);
  assert.equal(podeItemU(misto, 'i_exportar', { 'gestao|leitor': { i_exportar_gestao: false } }, 'gestao'), false);
  assert.equal(podeItemU(misto, 'i_exportar', { 'gestao|leitor': { i_exportar_gestao: false } }, 'operacao'), true);
  assert.equal(podeItemU(misto, 'i_exportar', { leitor: { i_exportar: false } }, 'gestao'), false, 'item antigo lido no módulo');
});

// ---------------- Segurança (public/contas/segcalc.js): as mesmas contas das regras ----------------
test('Segurança: quem vê e quem trata cada registro', () => {
  const reg = { uid: 'r', papel: 'leitor', acesso: { seguranca: 'registra' }, escopos: [] };
  const tra = { uid: 't', papel: 'leitor', acesso: { seguranca: 'trata' }, escopos: [] };
  const lei = { uid: 'l', papel: 'leitor', acesso: { seguranca: 'leitor' }, escopos: [] };
  const sup = { uid: 's', papel: 'supervisor', area: 'PREPARAÇÃO', acesso: { operacao: 'supervisor' }, escopos: ['patio'] };
  const supAntigo = { uid: 's2', papel: 'supervisor', area: 'RECEBIMENTO', area2: 'BATERIA 1', modulos: ['operacao', 'bateria'] };
  const lider = { uid: 'd', papel: 'lider', area: 'PREPARAÇÃO', acesso: { operacao: 'lider' }, escopos: ['patio'] };
  assert.deepEqual(supConjs(sup), ['patio']); assert.deepEqual(supConjs(supAntigo), [], 'cadastro antigo (sem acesso) não conta'); assert.deepEqual(supConjs(lider), []);
  assert.ok(temSeg(sup) && temSeg(reg) && !temSeg(lider));
  const a = { por: 'r', conj: 'patio', status: 'aberta', em: 1000 }, b = { por: 'x', conj: 'bateria', status: 'aberta', em: 1000 };
  assert.ok(veRegSeg(reg, a) && !veRegSeg(reg, b), 'quem registra vê só os próprios');
  assert.ok(veRegSeg(tra, b) && veRegSeg(lei, b));
  assert.ok(veRegSeg(sup, a) && !veRegSeg(sup, b), 'supervisor: só a área dele');
  assert.ok(trataAnom(tra, b) && trataAnom(sup, a) && !trataAnom(sup, b) && !trataAnom(lei, a) && !trataAnom(reg, a));
  assert.ok(registraSeg(tra) && !registraSeg(lei) && !registraSeg(sup));
  assert.ok(editaProprio(reg, a, 1000 + 23 * 36e5, true) && !editaProprio(reg, a, 1000 + 25 * 36e5, true), '24 horas');
  assert.ok(!editaProprio(reg, { ...a, status: 'tratamento' }, 2000, true), 'anomalia só enquanto aberta');
  assert.ok(comigoSeg({ uid: 'z', nome: 'José da Silva' }, { trat: { resp: 'JOSE DA SILVA' } }), 'pelo nome, sem acento');
  assert.ok(vencidaSeg({ status: 'tratamento', trat: { prazo: '2026-10-01' } }, '2026-10-02') && !vencidaSeg({ status: 'concluida', trat: { prazo: '2026-10-01' } }, '2026-10-02'));
});
test('Segurança: listas padrão dos formulários e contas do painel', () => {
  const l = listasSeg(null);
  assert.deepEqual(l.areas.map(a => a.nome), ['PÁTIO DE CARVÃO', 'BATERIA', 'SINTER']); assert.deepEqual(l.tipos, ['ROTINA', 'PARADA']); assert.deepEqual(l.regimes, ['ADM', 'TURNO']);
  assert.equal(l.desvios.length, 18); assert.equal(l.desvios[l.desvios.length - 1], 'OUTROS');
  assert.equal(listasSeg({ desvios: ['outros', 'epi'] }).desvios.join(), 'EPI,OUTROS', 'OUTROS sempre por último');
  const inter = [{ mes: '2026-10', resp: 'Ana', desvios: ['EPI', 'GÁS'], area: 'BATERIA' }, { mes: '2026-10', resp: 'ANA', desvios: ['EPI'], area: 'BATERIA' }, { mes: '2026-09', resp: 'Beto', desvios: [] }];
  const em = Date.parse('2026-10-01T08:00:00');
  const anom = [{ mes: '2026-10', status: 'concluida', em, conclEm: '2026-10-03T08:00:00', area: 'BATERIA' }, { mes: '2026-10', status: 'aberta', em, area: 'BATERIA', trat: { prazo: '2026-10-05' } }];
  const r = indicadoresSeg({ inter, anom, mes: '2026-10', meses: ['2026-09', '2026-10'], hoje: '2026-10-10', areas: ['BATERIA'] });
  assert.equal(r.interMes, 2); assert.equal(r.comDesvio, 2); assert.deepEqual(r.desvios[0], ['EPI', 2]);
  assert.deepEqual(r.porPessoa, [['Ana', 2]], 'mesmo nome com grafias diferentes');
  assert.equal(r.anomMes, 2); assert.equal(r.concluidasNoMes, 1); assert.equal(r.vencidas, 1); assert.equal(Math.round(r.tempoMedio), 2);
  assert.deepEqual(r.porMes.map(x => x.inter), [1, 2]);
  assert.deepEqual(r.porArea[0], { area: 'BATERIA', inter: 2, abertas: 1, concluidas: 1 });
});

test('Painel da Segurança: no prazo, Cartão Amarelo, pendências, reincidência e filtro de área', () => {
  const em = Date.parse('2026-10-01T08:00:00');
  const inter = [1, 2, 3].map(i => ({ mes: '2026-10', area: 'BATERIA', desvios: ['EPI'], resp: 'Ana' + i })).concat([{ mes: '2026-10', area: 'PÁTIO', desvios: [] }]);
  const anom = [
    { mes: '2026-10', area: 'BATERIA', status: 'concluida', em, conclEm: '2026-10-04T12:00:00', trat: { prazo: '2026-10-05', resp: 'X' } },
    { mes: '2026-10', area: 'BATERIA', status: 'concluida', em, conclEm: '2026-10-08T12:00:00', trat: { prazo: '2026-10-05', resp: 'X' } },
    { mes: '2026-10', area: 'PÁTIO', status: 'concluida', em, conclEm: '2026-10-08T12:00:00' },
    { mes: '2026-09', area: 'BATERIA', status: 'aberta', em, trat: { prazo: '2026-10-01' } }];
  const cartao = [{ mes: '2026-10', area: 'BATERIA', status: 'validado', faltou: ['O AMBIENTE ESTÁ SEGURO?'] }, { mes: '2026-09', area: 'PÁTIO', status: 'pendente', faltou: [] }];
  const r = painelSeg({ inter, anom, cartao, mes: '2026-10', meses: ['2026-09', '2026-10'], hoje: '2026-10-10', areas: ['BATERIA', 'PÁTIO'] });
  assert.equal(noPrazoSeg(anom[0]), true); assert.equal(noPrazoSeg(anom[1]), false); assert.equal(noPrazoSeg(anom[2]), null);
  assert.deepEqual(r.prazo, { concluidas: 2, noPrazo: 1, pct: 50, semPrazo: 1 });
  assert.equal(r.semResp, 1); assert.equal(r.vencidas, 1);
  assert.equal(r.cartaoMes, 1); assert.equal(r.cartaoValidados, 1); assert.equal(r.cartaoPendentes, 1, 'pendente de outro mês também conta');
  assert.deepEqual(r.porMes.map(x => x.cartao), [1, 1]);
  assert.deepEqual(r.repetidos, [{ area: 'BATERIA', desvio: 'EPI', vezes: 3 }]);
  assert.equal(r.porArea[0].area, 'BATERIA', 'área com vencida vem primeiro');
  assert.equal(r.porArea[0].comDesvio, 100); assert.equal(r.porArea[1].comDesvio, 0);
  const p = painelSeg({ inter, anom, cartao, mes: '2026-10', meses: ['2026-10'], hoje: '2026-10-10', areas: ['BATERIA', 'PÁTIO'], area: 'PÁTIO' });
  assert.equal(p.interMes, 1); assert.equal(p.cartaoPendentes, 1); assert.equal(p.vencidas, 0); assert.deepEqual(p.porArea.map(x => x.area), ['PÁTIO']);
});

test('Histórico de alterações: o administrador vê todos os módulos; o gestor de cada módulo só o dele; os outros, nada', () => {
  const u = (acesso, x = {}) => ({ papel: 'leitor', acesso, escopos: ['patio'], ...x });
  assert.deepEqual(modsHistorico(u({ administracao: 'admin' }, { papel: 'admin' })), ['operacao', 'gestao', 'seguranca', 'rh', 'medicao', 'administracao']);
  assert.deepEqual(modsHistorico(u({ medicao: 'gestor', operacao: 'lider' })), ['medicao'], 'Gestor da Medição vê o histórico da Medição');
  assert.deepEqual(modsHistorico(u({ operacao: 'gestor', gestao: 'lider' })), ['operacao']);
  assert.deepEqual(modsHistorico(u({ gestao: 'gestor', administracao: 'modulo' })), ['gestao'], 'Administração Dos módulos não vê a da Administração');
  assert.deepEqual(modsHistorico(u({ seguranca: 'gestor', rh: 'administrativo' })), ['seguranca', 'rh'], 'no RH, o Administrativo');
  for (const a of [{ operacao: 'lider' }, { operacao: 'coordenador', gestao: 'supervisor' }, { rh: 'leitor' }, { seguranca: 'trata' }, {}]) assert.equal(veHistorico(u(a)), false, JSON.stringify(a));
  assert.equal(veHistorico(u({ operacao: 'gestor' }, { papel: 'bloqueado' })), false, 'bloqueado');
  assert.equal(veHistorico(null), false);
});

test('Indicadores: escolhido por pessoa (Vê ou Gestor); vê os conjuntos do escopo; o Vê com área fica com as dele', () => {
  const u = (acesso, escopos, extra = {}) => ({ papel: 'leitor', acesso, escopos, ...extra });
  assert.equal(temIndU(u({ operacao: 'gestor' }, ['patio'])), false, 'ter a Operação não dá os Indicadores');
  assert.deepEqual(conjsInd(u({ operacao: 'gestor' }, ['patio'])), []);
  assert.deepEqual(conjsInd(u({ indicadores: 've' }, ['patio', 'equipamentos'])), ['patio']);
  assert.equal(eqInd(u({ indicadores: 've' }, ['patio', 'equipamentos'])), true);
  assert.equal(eqInd(u({ indicadores: 've' }, ['bateria'])), false);
  assert.deepEqual(conjsInd(u({ administracao: 'admin' }, [], { papel: 'admin' })), ['patio', 'bateria', 'sinter'], 'administrador: os três');
  assert.deepEqual(conjsInd(u({ indicadores: 'gestor' }, ['patio'], { papel: 'bloqueado' })), [], 'bloqueado não vê');
  // áreas: o Vê com área de líder/supervisor fica com as dele; o Gestor vê todas
  assert.deepEqual(areasInd(u({ operacao: 'lider', indicadores: 've' }, ['patio'], { area: 'RECEBIMENTO' })), ['RECEBIMENTO']);
  assert.deepEqual(areasInd(u({ operacao: 'supervisor', indicadores: 've' }, ['patio'], { area: 'RECEBIMENTO', areas: ['RECEBIMENTO', 'PREPARAÇÃO'] })), ['RECEBIMENTO', 'PREPARAÇÃO']);
  assert.deepEqual(areasInd(u({ operacao: 'lider', indicadores: 'gestor' }, ['patio'], { area: 'RECEBIMENTO' })), []);
  assert.deepEqual(areasInd(u({ indicadores: 've' }, ['patio'])), [], 'sem área no cadastro: todas');
  assert.ok(MODULOS_ACESSO.some(m => m.k === 'indicadores' && m.perfis.join() === 've,gestor'));
  assert.equal(perfilNome('indicadores', 've'), 'Vê');
  // só Indicadores: os campos antigos não ganham Operação nem Gestão
  const v = legadoDoAcesso({ indicadores: 've' }, ['patio'], {});
  assert.deepEqual(v.modulos, ['seguranca']); assert.equal(v.papel, 'leitor');
});


test('Medição (7º módulo): perfil no módulo + Pátio ou Bateria lidos pela Operação ou Gestão; o administrador sempre', () => {
  const u = (acesso, escopos, x = {}) => ({ papel: 'leitor', acesso, escopos, ...x });
  assert.equal(temMedU(u({ administracao: 'admin' }, [], { papel: 'admin' })), true, 'administrador');
  assert.equal(temMedU(u({ medicao: 'gestor', gestao: 'leitor' }, ['patio'])), true, 'Gestor da Medição com a Gestão no Pátio');
  assert.equal(temMedU(u({ medicao: 'confere', operacao: 'tecnico' }, ['bateria'])), true, 'Confere com a Operação na Bateria');
  assert.equal(temMedU(u({ medicao: 'gestor' }, ['patio'])), false, 'sem Operação nem Gestão não lê os dados');
  assert.equal(temMedU(u({ medicao: 'gestor', gestao: 'gestor' }, ['equipamentos'])), false, 'sem Pátio nem Bateria');
  assert.equal(temMedU(u({ gestao: 'gestor' }, ['patio'])), false, 'Gestão sozinha não dá a Medição');
  assert.equal(temMedU(u({ medicao: 'gestor', gestao: 'gestor' }, ['patio'], { papel: 'bloqueado' })), false, 'bloqueado');
  assert.equal(perfilNome('medicao', 'gestor'), 'Gestor (fecha o mês)');
  assert.ok(MODULOS_ACESSO.some(m => m.k === 'medicao' && m.perfis.join() === 'gestor,confere,leitor'));
});
