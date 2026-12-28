// Decide quem recebe qual aviso agora. Função pura: recebe os dados já lidos e devolve as mensagens.
// Usa as mesmas contas do site (public/contas/hoje.js), copiadas para esta pasta na hora de rodar.
import { SETS, SET_KEYS, AREA_S, add, today, areasDoSet } from './lib/cal.mjs';
import { resumoAtividades, resumoSemana, paradasAbertas, assinaturasPendentes, esquecidas, ESQUECIDA_VEZES } from './lib/hoje.mjs';
import { veTodasFichas, areasFichaDe } from './lib/pessoas.mjs';
import { estadoAprov, aprovaPapel } from './lib/aprovacao.mjs';
import { JUS_CODS, CODIGOS, contagemDia } from './lib/situacao.mjs';
import { avisosSeg, STATUS_SEG } from './lib/segcalc.mjs';
import { usuarioEm, areasDoCadastro } from './lib/acessos.mjs';
import { EF_DESDE, idEf, aguardandoEf, horasEf } from './lib/efetivo-dia.mjs';
import { resumoTreinos, ANTECEDENCIA } from './lib/treinos.mjs';
import { avisosOms, resumo7h, foraDoPrazo } from './lib/oms.mjs';
import { avisosProgramacao } from './lib/oms-programacao.mjs';
import { avisosAgenda } from './lib/agenda.mjs';
import { avisosAtestados } from './lib/atestados.mjs';
import { avisosReconhecimento } from './lib/reconhecimento.mjs';
import { vagasSemLancamento } from './lib/medicao-visao.mjs';

// Cota grátis do Firestore: 50 mil leituras por dia; o aviso sai a partir de 80% (item 16).
export const COTA_DIA = 50000, COTA_AVISO = 40000;
const ATIVOS = ['admin', 'gestor', 'coordenador', 'supervisor', 'lider', 'administrativo', 'leitor'];
const PREFS_PADRAO = { paradas: true, assinaturas: true, deficit: true, atividades: true, semanal: true, aprovacao: true, painel: true, justificativas: true, seguranca: true, treinos: true, oms: true, efetivo: true, efetivoRH: true, agenda: true, atestados: true, reconhecimento: true };
// Administração › Processos e rotina (a rotina do analista, que antes vinha do Meu painel).
export const ROTINA_URL = '/?m=administracao&v=cfproc';
const up = s => String(s || '').toUpperCase();
const fmtH = h => h.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const mods = u => (u.papel === 'admin' ? ['operacao', 'bateria', 'sinter', 'equipamentos', 'gestao'] : (u.modulos && u.modulos.length ? u.modulos : ['operacao']));
const todas = (u, m) => u.papel === 'admin' || (['gestor', 'coordenador', 'tecnico', 'administrativo', 'leitor'].includes(u.papel) && mods(u).includes(m));
function areasDe(u, k) {
  if (!mods(u).includes(SETS[k].mod)) return [];
  if (todas(u, SETS[k].mod)) return SETS[k].areas;
  return areasDoCadastro(u, u.papel === 'supervisor').filter(a => SETS[k].areas.includes(a));
}

// Efetivo do dia: áreas da pessoa (líder: a dela; supervisor: as dele) que têm gente na Presença do conjunto.
function areasEfDe(u, k, S) {
  if (!mods(u).includes(SETS[k].mod) || !['lider', 'supervisor'].includes(u.papel)) return [];
  const tem = new Set((S.colabs || []).map(c => c.area));
  return areasDoCadastro(u, u.papel === 'supervisor').filter(a => areasDoSet(k).includes(a) && tem.has(a));
}
// A área trabalha no dia: alguém escalado (sem folga, férias ou desligamento). Domingo de área administrativa não cobra.
const trabalhaNoDia = (S, area, dt) => contagemDia((S.colabs || []).filter(c => c.area === area), dt, { sitDe: (c, d) => ({ v: (S.sitDe ? S.sitDe(c, d) : (S.sit || {})[c.id + '|' + d]) || 'P' }) }).escalados > 0;

// d = { usuarios: {uid: perfil}, avisos: {uid: {tokens, prefs}}, paradas[], ocorr[], sets: {k: dadosDoConjunto}, enviados: {chave: true}, agora: Date,
//       sets[k].ef = { id: doc do efetivoDia } (mês atual e anterior), avisosCfg = config/avisos (horas do efetivo),
//       seg: { anom[] } (anomalias da Segurança em aberto, com em em milissegundos), treinos[] (RH: treinamentos, NRs e ASO) }
export function planejar(d) {
  const agora = d.agora || new Date(); const hoje = d.hoje || today(); const hora = agora.getHours();
  const msgs = [], marcar = new Set();
  const alvo = Object.entries(d.avisos).filter(([uid, a]) => (a.tokens || []).length && d.usuarios[uid] && ATIVOS.includes(d.usuarios[uid].papel))
    .map(([uid, a]) => { const u = d.usuarios[uid];
      // Cada aviso usa o perfil do módulo onde o assunto fica (igual ao site, contas/acessos.js): op = Operação, ge = Gestão.
      return { uid, u, op: usuarioEm(u, 'operacao'), ge: usuarioEm(u, 'gestao'), prefs: { ...PREFS_PADRAO, ...(a.prefs || {}) } }; });

  // 1) Paradas sem liberação há mais de 2 horas (uma vez por parada)
  const longas = paradasAbertas(d.paradas || [], agora).filter(p => p.horas >= 2);
  const novas = longas.filter(p => !d.enviados['par|' + p.id]);
  if (novas.length) {
    const titulo = novas.length === 1 ? `Parada sem liberação há ${fmtH(novas[0].horas)} h` : `${novas.length} paradas sem liberação há mais de 2 h`;
    const corpo = novas.slice(0, 3).map(p => `${p.eq} · ${(p.causa || 'sem causa').toLowerCase()} · desde ${p.data.slice(8)}/${p.data.slice(5, 7)} ${p.ini}`).join('\n') + (novas.length > 3 ? `\n+ ${novas.length - 3}` : '');
    for (const x of alvo) if (x.prefs.paradas && mods(x.op).includes('equipamentos')) msgs.push({ uid: x.uid, titulo, corpo, tag: 'paradas', url: '/?m=equipamentos&v=epar' });
    novas.forEach(p => marcar.add('par|' + p.id));
  }

  // 2) Assinaturas pendentes há mais de 7 dias (resumo uma vez por dia, a partir das 8h).
  //    Cada pessoa recebe só as dela: as que vai recolher e, se for responsável pela área, as da área sem responsável.
  //    Quem vê todas as áreas (administrador, gestor, coordenador) recebe o total. Sem nomes na tela bloqueada.
  if (hora >= 8 && !d.enviados['ass|' + hoje]) {
    const a = assinaturasPendentes(d.ocorr || [], hoje);
    if (a.velhas.length) {
      for (const x of alvo) {
        const g = x.ge; if (!x.prefs.assinaturas || !mods(g).includes('gestao') || ['leitor', 'sem'].includes(g.papel)) continue;
        const eu = up(g.nome);
        const comigo = a.velhas.filter(o => o.recolhe && up(o.recolhe) === eu);
        const todas = veTodasFichas(g);
        const areas = areasFichaDe(g);
        const daArea = a.velhas.filter(o => !comigo.includes(o) && (todas || (areas.includes(o.area) && (!o.recolhe || g.papel === 'supervisor'))));
        const n = comigo.length + daArea.length; if (!n) continue;
        const s = n > 1 ? 's' : '';
        const titulo = comigo.length === n ? `${n} assinatura${s} com você há mais de 7 dias` : `${n} assinatura${s} pendente${s} há mais de 7 dias`;
        const corpo = comigo.length && comigo.length < n ? `${comigo.length} com você para recolher. Toque para ver.` : 'Toque para ver.';
        msgs.push({ uid: x.uid, titulo, corpo, tag: 'assinaturas', url: '/?m=gestao&v=gocorr' });
      }
    }
    marcar.add('ass|' + hoje);
  }

  // 4) Atividades do dia ainda sem apontar (às 15h, uma vez por dia), para líder e supervisor, só nas áreas deles
  if (hora >= 15) {
    for (const x of alvo) {
      const chave = `apo|${x.uid}|${hoje}`; if (!x.prefs.atividades || d.enviados[chave] || !['lider', 'supervisor'].includes(x.op.papel)) continue;
      const partes = []; let total = 0, mod = null;
      for (const k of SET_KEYS) {
        const areas = areasDe(x.op, k); const S = d.sets[k]; if (!areas.length || !S) continue;
        for (const area of areas) {
          const r = resumoAtividades({ ...S, areas: [area], hoje });
          if (!r.hoje.P) continue;
          total += r.hoje.P; mod = mod || SETS[k].mod;
          partes.push({ area, P: r.hoje.P, rotas: r.rotas.filter(y => y.P).slice(0, 2).map(y => `${y.rota.toLowerCase()} ${y.P}`) });
        }
      }
      if (total) {
        const titulo = partes.length === 1 ? `${AREA_S[partes[0].area]}: ${total} atividade${total > 1 ? 's' : ''} sem apontar hoje` : `${total} atividades sem apontar hoje`;
        const corpo = (partes.length === 1 ? partes[0].rotas.join(' · ') : partes.map(p => `${AREA_S[p.area]} ${p.P}`).join(' · ')) + '\nToque para apontar.';
        msgs.push({ uid: x.uid, titulo, corpo, tag: 'atividades', url: `/?m=${mod}&v=apontar` });
      }
      marcar.add(chave);
    }
  }

  // 8) Faltas, atrasos e atestados de hoje ainda sem justificativa (às 16h, uma vez por dia),
  //    para supervisor, coordenador e gestor, só nas áreas deles. Mostra contagens por área, nunca nomes.
  if (hora >= 16) {
    for (const x of alvo) {
      const chave = `jus|${x.uid}|${hoje}`;
      if (!x.prefs.justificativas || d.enviados[chave] || !['supervisor', 'coordenador', 'gestor', 'admin'].includes(x.op.papel)) continue;
      const por = {}; let total = 0;
      for (const k of SET_KEYS) {
        const areas = areasDe(x.op, k); const S = d.sets[k]; if (!areas.length || !S) continue;
        for (const c of S.colabs || []) {
          if (!areas.includes(c.area)) continue;
          const key = c.id + '|' + hoje; const v = (S.sit || {})[key]; if (!JUS_CODS.includes(v)) continue;
          const j = (S.jus || {})[key]; if (j && j.cod === v) continue;
          total++; por[c.area] = (por[c.area] || 0) + 1;
        }
      }
      if (total) msgs.push({ uid: x.uid, titulo: total === 1 ? '1 falta ou atraso sem justificativa hoje' : `${total} faltas e atrasos sem justificativa hoje`, corpo: Object.entries(por).map(([a, n]) => `${AREA_S[a] || a} ${n}`).join(' · ') + '\nToque para justificar.', tag: 'justificativas', url: '/?m=gestao&v=esjus' });
      marcar.add(chave);
    }
  }
  // 11) Efetivo do dia (contas/efetivo-dia.js). Só contagens e áreas, nunca nomes (o motivo da devolução fica na tela).
  //     a) líder e supervisor: área que trabalha hoje e ainda não enviou (às 9h ou o horário configurado, uma vez por dia);
  //     b) líder e supervisor: o RH devolveu o efetivo de um dia (na rodada seguinte, uma vez por devolução, até 10 dias);
  //     c) RH · Administrativo (e administrador): efetivos enviados esperando validação (às 11h ou o configurado, uma vez por dia).
  if (hoje >= EF_DESDE) {
    const HE = horasEf(d.avisosCfg); // padrão 9h e 11h; o administrador muda em Avisos no celular
    const devJa = new Set();
    for (const x of alvo) {
      if (!x.prefs.efetivo) continue;
      const chave = `efp|${x.uid}|${hoje}`; const pend = [], devs = []; let mod = null;
      for (const k of SET_KEYS) {
        const S = d.sets[k]; if (!S) continue; const areas = areasEfDe(x.op, k, S); if (!areas.length) continue;
        const ef = S.ef || {};
        for (const a of areas) {
          const doc = ef[idEf(hoje, a)];
          if (!(doc && ['enviado', 'validado'].includes(doc.st)) && trabalhaNoDia(S, a, hoje)) { pend.push(a); mod = mod || SETS[k].mod; }
        }
        for (const [id, doc] of Object.entries(ef)) {
          if (!doc || doc.st !== 'devolvido' || !areas.includes(doc.area) || doc.data < add(hoje, -10)) continue;
          const h = (doc.hist || [])[(doc.hist || []).length - 1] || {};
          const ch = `efd|${k}|${id}|${h.em || ''}`; if (d.enviados[ch]) continue;
          devs.push({ ...doc, ch }); devJa.add(ch); mod = mod || SETS[k].mod;
        }
      }
      if (hora >= HE.efLider && !d.enviados[chave]) {
        if (pend.length) msgs.push({ uid: x.uid, titulo: pend.length === 1 ? `Efetivo de hoje não enviado: ${AREA_S[pend[0]] || pend[0]}` : `${pend.length} áreas sem enviar o efetivo de hoje`, corpo: (pend.length > 1 ? pend.map(a => AREA_S[a] || a).join(' · ') + '\n' : '') + 'Confira a Presença e envie ao RH.', tag: 'efetivo', url: `/?m=${mod}&v=esdia` });
        marcar.add(chave);
      }
      if (devs.length) {
        const dm = s => `${s.slice(8)}/${s.slice(5, 7)}`;
        msgs.push({ uid: x.uid, titulo: devs.length === 1 ? `O RH devolveu o efetivo de ${dm(devs[0].data)} (${AREA_S[devs[0].area] || devs[0].area})` : `O RH devolveu ${devs.length} efetivos`, corpo: (devs.length > 1 ? devs.slice(0, 4).map(z => `${dm(z.data)} ${AREA_S[z.area] || z.area}`).join(' · ') + '\n' : '') + 'Veja o motivo na Presença, corrija e envie de novo.', tag: 'efetivo', url: `/?m=${mod}&v=esdia` });
      }
    }
    devJa.forEach(ch => marcar.add(ch));
    if (hora >= HE.efRH) {
      const por = SET_KEYS.map(k => [k, d.sets[k] ? aguardandoEf(d.sets[k].ef).length : 0]).filter(([, n]) => n);
      const total = por.reduce((n, [, v]) => n + v, 0);
      for (const x of alvo) {
        const chave = `efr|${x.uid}|${hoje}`;
        if (!x.prefs.efetivoRH || d.enviados[chave] || !['admin', 'administrativo'].includes(usuarioEm(x.u, 'rh').papel)) continue;
        marcar.add(chave);
        if (total) msgs.push({ uid: x.uid, titulo: `${total} efetivo${total > 1 ? 's' : ''} aguardando validação do RH`, corpo: por.map(([k, n]) => `${SETS[k].curto} ${n}`).join(' · ') + '\nToque para conferir e validar na Frequência.', tag: 'efetivo', url: '/?m=rh&v=afreq' });
      }
    }
  }
  // 2b) Folha de ponto (sets[k].pontoDifs, de avisos.mjs): diferenças do ponto do Senior × Escala do dia.
  //     Líder e supervisor: a partir das 11h, as das áreas dele ainda sem resposta (uma vez por dia, quando houver).
  //     RH · Administrativo (e administrador): a partir das 15h, as que os líderes ainda não responderam.
  if (hora >= 11) {
    for (const x of alvo) {
      const chave = `ptl|${x.uid}|${hoje}`; if (!x.prefs.efetivo || d.enviados[chave]) continue;
      let n = 0, mod = null;
      for (const k of SET_KEYS) {
        const S = d.sets[k]; if (!S || !(S.pontoDifs || []).length) continue; const areas = areasEfDe(x.op, k, S); if (!areas.length) continue;
        const m = S.pontoDifs.filter(z => !z.resp && areas.includes(z.area)).length; if (m) { n += m; mod = mod || SETS[k].mod; }
      }
      if (!n) continue;
      marcar.add(chave);
      msgs.push({ uid: x.uid, titulo: `${n} diferença${n > 1 ? 's' : ''} do ponto para conferir`, corpo: 'O ponto do Senior não bate com a Escala do dia. Corrija a escala ou diga que ela está certa.', tag: 'ponto', url: `/?m=${mod}&v=esdia` });
    }
  }
  if (hora >= 15) {
    const por = SET_KEYS.map(k => [k, d.sets[k] ? (d.sets[k].pontoDifs || []).filter(z => !z.resp).length : 0]).filter(([, n]) => n);
    const total = por.reduce((n, [, v]) => n + v, 0);
    if (total) for (const x of alvo) {
      const chave = `ptr|${x.uid}|${hoje}`;
      if (!x.prefs.efetivoRH || d.enviados[chave] || !['admin', 'administrativo'].includes(usuarioEm(x.u, 'rh').papel)) continue;
      marcar.add(chave);
      msgs.push({ uid: x.uid, titulo: `${total} diferença${total > 1 ? 's' : ''} do ponto sem resposta dos líderes`, corpo: por.map(([k, n]) => `${SETS[k].curto} ${n}`).join(' · ') + '\nToque para ver na Folha de ponto.', tag: 'ponto', url: '/?m=rh&v=aponto' });
    }
  }
  // 2c) Medição › Equipamentos: vagas do contrato sem lançamento no último dia útil (d.eqOntem = { dt, cfg, frota, lanc },
  //     de avisos.mjs). Líder e supervisor com Equipamentos no conjunto, das 7h às 12h, uma vez por dia. Sem lançamento,
  //     a vaga sai sem horas na medição do cliente.
  if (hora >= 7 && hora < 12 && d.eqOntem && d.eqOntem.dt) {
    const E = d.eqOntem; const falta = vagasSemLancamento({ cfg: E.cfg, frota: E.frota, lanc: E.lanc, dt: E.dt, statusHE: E.statusHE || [] });
    for (const x of alvo) {
      const chave = `eqsl|${x.uid}|${hoje}`; if (!x.prefs.paradas || d.enviados[chave] || !['lider', 'supervisor'].includes(x.op.papel) || !mods(x.op).includes('equipamentos')) continue;
      const ls = SET_KEYS.filter(k => falta[k] && mods(x.op).includes(SETS[k].mod)).flatMap(k => falta[k].map(v => ({ k, ...v })));
      if (!ls.length) continue;
      const n = ls.reduce((s, v) => s + v.falta, 0); const dtBR = `${E.dt.slice(8)}/${E.dt.slice(5, 7)}`;
      marcar.add(chave);
      msgs.push({ uid: x.uid, titulo: `${n} equipamento${n > 1 ? 's' : ''} do contrato sem lançamento em ${dtBR}`, corpo: ls.slice(0, 4).map(v => `${v.nome}: ${v.lanc} de ${v.qtd}`).join('\n') + '\nSem lançamento a vaga sai sem horas na medição. Toque para lançar.', tag: 'equipamentos', url: '/?m=operacao&v=elanc' });
    }
  }
  // 3) Déficit de efetivo amanhã (uma vez por dia por pessoa, a partir das 17h), só nas áreas da pessoa
  if (hora >= 17) {
    for (const x of alvo) {
      const chave = `def|${x.uid}|${hoje}`; if (!x.prefs.deficit || d.enviados[chave]) continue;
      const linhas = [];
      for (const k of SET_KEYS) {
        const areas = [...new Set([...areasDe(x.op, k), ...areasDe(x.ge, k)])]; const S = d.sets[k]; if (!areas.length || !S) continue;
        const r = resumoAtividades({ ...S, areas, hoje });
        r.deficit.forEach(df => linhas.push(`${df.rota} (${AREA_S[df.area]}): ${df.disp} de ${df.nec}`));
      }
      if (linhas.length) msgs.push({ uid: x.uid, titulo: `Amanhã (${add(hoje, 1).slice(8)}/${add(hoje, 1).slice(5, 7)}): ${linhas.length} rota${linhas.length > 1 ? 's' : ''} com déficit de efetivo`, corpo: linhas.slice(0, 4).join('\n') + (linhas.length > 4 ? `\n+ ${linhas.length - 4}` : ''), tag: 'deficit', url: '/?m=gestao&v=esdia' });
      marcar.add(chave);
    }
  }
  // 4b) Atividade esquecida (28/12/2026): o mesmo local "não feito" ou sem apontar nas últimas 3 vezes em que estava
  // programado. Às 8h, uma vez por dia, para o supervisor das áreas (usa as semanas que a rotina já leu: nenhuma leitura a mais).
  if (hora >= 8) {
    for (const x of alvo) {
      const chave = `esq|${x.uid}|${hoje}`; if (!x.prefs.atividades || d.enviados[chave] || x.op.papel !== 'supervisor') continue;
      const partes = []; let total = 0, mod = null;
      for (const k of SET_KEYS) {
        const areas = areasDe(x.op, k); const S = d.sets[k]; if (!areas.length || !S || !S.semanas) continue;
        const PLk = new Map((S.plano || []).map(p => [p.id, p]));
        const l = esquecidas(S.semanas, { areas, hoje }); if (!l.length) continue;
        total += l.length; mod = mod || SETS[k].mod;
        const rotas = [...new Set(l.map(e => (PLk.get(e.pid) || {}).rota).filter(Boolean))].slice(0, 3).map(r => r.toLowerCase());
        partes.push(`${SETS[k].curto}: ${l.length}${rotas.length ? ' (' + rotas.join(', ') + ')' : ''}`);
      }
      if (total) msgs.push({ uid: x.uid, titulo: `${total} atividade${total > 1 ? 's' : ''} esquecida${total > 1 ? 's' : ''} (${ESQUECIDA_VEZES} vezes seguidas sem fazer)`, corpo: partes.join('\n') + '\nToque para ver em Pendências.', tag: 'atividades', url: `/?m=${mod}&v=pend` });
      marcar.add(chave);
    }
  }

  // 5) Resumo da semana que passou (segunda-feira, a partir das 7h), para administrador, gestor e coordenador.
  if (hora >= 7 && new Date(hoje + 'T12:00:00').getDay() === 1) {
    const ini = add(hoje, -7); const dm = s => `${s.slice(8)}/${s.slice(5, 7)}`;
    const nomeAus = c => (CODIGOS[c] && CODIGOS[c].plural) || [c, c]; // tabela única (situacao.js)
    const pend = assinaturasPendentes(d.ocorr || [], hoje).total;
    const abertas = paradasAbertas(d.paradas || [], agora).length;
    for (const x of alvo) {
      const chave = `sem|${x.uid}|${hoje}`;
      if (!x.prefs.semanal || d.enviados[chave] || !['admin', 'gestor', 'coordenador'].includes(x.ge.papel)) continue;
      const linhas = []; let mod = null;
      for (const k of SET_KEYS) {
        const areas = areasDe(x.ge, k); const S = d.sets[k]; if (!areas.length || !S) continue;
        const r = resumoSemana({ ...S, areas }, ini); if (!r.prog && !Object.keys(r.aus).length) continue;
        mod = mod || SETS[k].mod;
        const aus = Object.entries(r.aus).map(([c, n]) => `${n} ${nomeAus(c)[n > 1 ? 1 : 0]}`);
        linhas.push(`${SETS[k].curto}: ${r.pct != null ? `${r.pct}% realizado (${r.R} de ${r.prog})` : 'sem programação'}${r.N ? ` · ${r.N} não realizada${r.N > 1 ? 's' : ''}` : ''}${aus.length ? ' · ' + aus.join(', ') : ''}`);
      }
      if (mods(x.ge).includes('gestao') && pend) linhas.push(`Efetivo: ${pend} assinatura${pend > 1 ? 's' : ''} pendente${pend > 1 ? 's' : ''}`);
      if (mods(x.ge).includes('equipamentos') && abertas) linhas.push(`Operação: ${abertas} parada${abertas > 1 ? 's' : ''} sem liberação`);
      // OMs com o cliente fora do prazo (28/12/2026), dos conjuntos que a pessoa acompanha.
      { const fora = (d.oms || []).filter(o => SET_KEYS.includes(o.conj) && areasDe(x.ge, o.conj).length && foraDoPrazo(o, d.omsCfg || null)).length;
        if (fora) linhas.push(`OMs: ${fora} fora do prazo com o cliente`); }
      if (linhas.length) msgs.push({ uid: x.uid, titulo: `Resumo da semana (${dm(ini)} a ${dm(add(ini, 6))})`, corpo: linhas.join('\n'), tag: 'semanal', url: mod ? `/?m=${mod}&v=resumo&s=${ini}` : '/' });
      marcar.add(chave);
    }
  }
  // 6) Aprovação dos apontamentos (das 7h em diante):
  //    líder → cada atividade devolvida pelo supervisor, assim que for devolvida (uma vez por atividade);
  //    supervisor e acima → uma vez por dia, o que espera aprovação há mais de 1 dia nas áreas dele.
  if (hora >= 7) {
    const celulas = (S, areas, fn) => { for (const [id, doc] of Object.entries(S.semanas || {})) { if (!areas.includes(doc.area)) continue; const ap = (S.aprov || {})[id] || {}; for (const [pid, str] of Object.entries(doc.s || {})) for (let k = 0; k < 7; k++) { const dt = add(doc.ini || id.split('|')[1], k); fn({ id, pid, k, dt, c: str[k], a: ap[pid + '|' + k], m: (doc.m || {})[pid + '|' + k] }); } } };
    for (const x of alvo) {
      if (!x.prefs.aprovacao) continue;
      if (x.op.papel === 'lider') {
        const novas = []; let mod = null;
        for (const k of SET_KEYS) { const areas = areasDe(x.op, k); const S = d.sets[k]; if (!areas.length || !S) continue; celulas(S, areas, z => { if (estadoAprov(z.c, z.dt, z.a, hoje, z.m) !== 'dev') return; const ch = `devi|${k}|${z.id}|${z.pid}|${z.k}|${(z.a && z.a.em) || ''}`; if (d.enviados[ch]) return; novas.push({ ...z, ch }); mod = mod || SETS[k].mod; }); }
        if (novas.length) {
          msgs.push({ uid: x.uid, titulo: novas.length === 1 ? 'O supervisor devolveu 1 atividade' : `O supervisor devolveu ${novas.length} atividades`, corpo: novas.slice(0, 3).map(z => `${z.dt.slice(8)}/${z.dt.slice(5, 7)}: ${(z.a && z.a.mot) || 'sem motivo'}`).join('\n') + '\nToque para corrigir no Apontar.', tag: 'aprovacao', url: `/?m=${mod}&v=apontar` });
          novas.forEach(z => marcar.add(z.ch));
        }
      } else if (aprovaPapel(x.op.papel) && hora >= 8) {
        const chave = `apr|${x.uid}|${hoje}`; if (d.enviados[chave]) continue;
        let n = 0, mod = null; const limite = add(hoje, -1);
        for (const k of SET_KEYS) { const areas = areasDe(x.op, k); const S = d.sets[k]; if (!areas.length || !S) continue; celulas(S, areas, z => { if (z.dt < limite && estadoAprov(z.c, z.dt, z.a, hoje, z.m) === 'pend') { n++; mod = mod || SETS[k].mod; } }); }
        if (n) msgs.push({ uid: x.uid, titulo: `${n} apontamento${n > 1 ? 's' : ''} esperando aprovação há mais de 1 dia`, corpo: 'Toque para aprovar ou devolver.', tag: 'aprovacao', url: `/?m=${mod}&v=aprovar` });
        marcar.add(chave);
      }
    }
  }
  // 7) Processos e rotina (Administração), só em dia útil e só para quem cuida da rotina (d.painel[uid], lido pela rotina
  //    a partir de processos/config e rotina/, contas/processos.js): às 7h, tarefas do dia, atrasadas e entregas de amanhã;
  //    às 16h, o que ficou em aberto. Mostra títulos de processos e contagens, nunca nomes de colaboradores.
  //    A preferência continua com o nome "painel" (já gravada nos aparelhos).
  const dow = new Date(hoje + 'T12:00:00').getDay();
  if (d.painel && dow > 0 && dow < 6) {
    const s = n => (n > 1 ? 's' : '');
    const curto = t => String(t.title || '');
    for (const x of alvo) {
      const P = d.painel[x.uid]; if (!P || !x.prefs.painel) continue;
      const abertas = (P.tasks || []).filter(t => t && t.due && t.status !== 'feita' && t.status !== 'nfeita');
      // rotina diária de dia que já passou não é "atrasada" (na tela ela aparece como "não marcada")
      const doDia = abertas.filter(t => t.due === hoje), atr = abertas.filter(t => t.due < hoje && !t.diaria);
      const cm = `pnl-m|${x.uid}|${hoje}`;
      if (hora >= 7 && !d.enviados[cm]) {
        const amanha = abertas.filter(t => t.due === add(hoje, 1) && !t.diaria);
        if (doDia.length || atr.length || amanha.length) {
          const linhas = [];
          if (doDia.length) linhas.push(doDia.slice(0, 3).map(curto).join(' · ') + (doDia.length > 3 ? ` · +${doDia.length - 3}` : ''));
          if (atr.length) linhas.push(`${atr.length} atrasada${s(atr.length)}`);
          if (amanha.length) linhas.push('Amanhã: ' + amanha.slice(0, 2).map(curto).join(' · '));
          msgs.push({ uid: x.uid, titulo: doDia.length ? `Rotina: ${doDia.length} tarefa${s(doDia.length)} para hoje` : atr.length ? `Rotina: ${atr.length} tarefa${s(atr.length)} atrasada${s(atr.length)}` : 'Rotina: entrega amanhã', corpo: linhas.join('\n'), tag: 'painel', url: ROTINA_URL });
        }
        marcar.add(cm);
      }
      const ct = `pnl-t|${x.uid}|${hoje}`;
      if (hora >= 16 && !d.enviados[ct]) {
        const aberto = doDia.length + atr.length;
        if (aberto) msgs.push({ uid: x.uid, titulo: `Rotina: ${aberto} tarefa${s(aberto)} ainda em aberto`, corpo: [...atr, ...doDia].slice(0, 3).map(curto).join(' · ') + (aberto > 3 ? ` · +${aberto - 3}` : ''), tag: 'painel', url: ROTINA_URL });
        marcar.add(ct);
      }
    }
  }
  // 9) Segurança: anomalia nova na área (até 24 h depois do registro, uma vez por anomalia) → quem trata (Segurança ·
  //    trata ou gestor) e o supervisor da área; prazo do tratamento amanhã e prazo vencido (das 7h em diante, uma vez por
  //    prazo) → o responsável pelo tratamento. Mostra o local e a área, nunca nomes de colaboradores.
  if (d.seg && (d.seg.anom || []).length) {
    const comAviso = new Map(alvo.filter(x => x.prefs.seguranca).map(x => [x.uid, x]));
    const amanha = add(hoje, 1);
    const l = avisosSeg({ anom: d.seg.anom, usuarios: Object.fromEntries(Object.entries(d.usuarios).map(([uid, u]) => [uid, { ...u, uid }])), agoraMs: agora.getTime(), hoje, amanha });
    const porPessoa = new Map();
    for (const x of l) {
      if (d.enviados[x.chave] || (x.tipo !== 'nova' && hora < 7)) continue;
      marcar.add(x.chave);
      if (!comAviso.has(x.uid)) continue;
      const k = x.uid + '|' + x.tipo; if (!porPessoa.has(k)) porPessoa.set(k, { uid: x.uid, tipo: x.tipo, l: [] });
      if (!porPessoa.get(k).l.some(a => a.id === x.a.id)) porPessoa.get(k).l.push(x.a);
    }
    const onde = a => `${a.local} (${String(a.area || '').toLowerCase()})`;
    for (const { uid, tipo, l: as } of porPessoa.values()) {
      const n = as.length, s = n > 1 ? 's' : '';
      const titulo = tipo === 'nova' ? (n === 1 ? `Anomalia nova: ${as[0].local}` : `${n} anomalias novas na sua área`)
        : tipo === 'amanha' ? `Prazo amanhã: ${n} anomalia${s} com você` : `Prazo vencido: ${n} anomalia${s} com você`;
      const corpo = as.slice(0, 3).map(a => tipo === 'nova' ? `${onde(a)} · ${String(a.desc || '').slice(0, 60)}` : `${onde(a)} · ${STATUS_SEG[a.status] || a.status} · prazo ${a.trat.prazo.slice(8)}/${a.trat.prazo.slice(5, 7)}`).join('\n') + (n > 3 ? `\n+ ${n - 3}` : '');
      msgs.push({ uid, titulo, corpo, tag: 'seguranca', url: `/?m=seguranca&v=sganom` });
    }
  }
  // 10) Segurança: treinamentos, NRs e ASO vencidos e vencendo nos próximos 30 dias (segunda-feira, a partir das 7h, uma vez),
  //     para os técnicos de segurança (registra, trata, gestor) e o administrador.
  //     Só números, sem nomes de colaboradores.
  if (hora >= 7 && new Date(hoje + 'T12:00:00').getDay() === 1 && (d.treinos || []).length) {
    const r = resumoTreinos(d.treinos, hoje);
    for (const x of alvo) {
      const chave = `trein|${x.uid}|${hoje}`;
      const sg = usuarioEm(x.u, 'seguranca');
      const temSg = !!(sg && ['registra', 'trata', 'gestor', 'admin'].includes(sg.papel));
      if (!x.prefs.treinos || d.enviados[chave] || !temSg) continue;
      marcar.add(chave);
      if (!r.vencido && !r.vence) continue;
      const partes = [r.vencido && `${r.vencido} vencido${r.vencido > 1 ? 's' : ''}`, r.vence && `${r.vence} vence${r.vence > 1 ? 'm' : ''} em ${ANTECEDENCIA} dias`].filter(Boolean);
      msgs.push({ uid: x.uid, titulo: `Treinamentos e ASO: ${partes.join(', ')}`, corpo: 'Abra Segurança › Treinamentos e ASO para programar as renovações.', tag: 'treinos', url: '/?m=seguranca&v=sgtrein' });
    }
  }
  // 11) Operação › Solicitações de OM: solicitação nova → quem trata no conjunto (Técnico de Processo, coordenador, gestor,
  //     administrador); enviada → o usuário do cliente do conjunto; devolvida e liberada → quem abriu (liberada pelo cliente:
//     também quem trata); recusada ou cancelada pelo cliente → quem abriu e quem trata; fora do prazo com o cliente → o cliente e quem trata. Na hora (rotina de hora em hora), uma vez por mudança.
  if ((d.oms || []).length) {
    const porPessoa = new Map();
    for (const x of avisosOms(d.oms, d.usuarios, hoje, d.omsCfg || null)) {
      if (d.enviados[x.chave]) continue; marcar.add(x.chave);
      const a = alvo.find(y => y.uid === x.uid); if (!a || !a.prefs.oms) continue;
      const k = x.uid + '|' + x.tipo; if (!porPessoa.has(k)) porPessoa.set(k, { uid: x.uid, tipo: x.tipo, l: [] }); porPessoa.get(k).l.push(x.om);
    }
    for (const { uid, tipo, l } of porPessoa.values()) {
      const n = l.length, s = n > 1 ? 's' : '';
      const titulo = tipo === 'nova' ? (n === 1 ? `OM para aprovar: ${l[0].titulo}` : `${n} solicitações de OM para aprovar`)
        : tipo === 'enviada' ? (n === 1 ? `OM do Dikma para liberar: ${l[0].titulo}` : `${n} OMs do Dikma para liberar`)
        : tipo === 'prazo' ? (n === 1 ? `OM fora do prazo com o cliente: ${l[0].titulo}` : `${n} OMs fora do prazo com o cliente`)
        : tipo === 'recusada' ? (n === 1 ? `OM recusada pelo cliente: ${l[0].titulo}` : `${n} OMs recusadas pelo cliente`)
        : tipo === 'cancelada' ? (n === 1 ? `OM cancelada pelo cliente: ${l[0].titulo}` : `${n} OMs canceladas pelo cliente`)
        : tipo === 'devolvida' ? (n === 1 ? `OM devolvida: ${l[0].titulo}` : `${n} OMs devolvidas para corrigir`) : (n === 1 ? `OM liberada: ${l[0].titulo}` : `${n} OMs liberadas para executar`);
      const corpo = l.slice(0, 3).map(o => [o.equip || o.local, ['devolvida', 'recusada', 'cancelada'].includes(tipo) ? o.motivo : o.numero ? 'OM ' + o.numero : ''].filter(Boolean).join(' · ')).join('\n') || 'Toque para abrir.';
      msgs.push({ uid, titulo: titulo.slice(0, 120), corpo, tag: 'oms', url: `/?m=operacao&v=oms` });
    }
  }
  // 12) Programação das OMs da próxima semana: na sexta, a partir das 14h, ao cliente do conjunto e a quem trata as OMs
  //     (só quando há OM na semana). O link abre a semana em Operação › OMs, com o botão do PDF. d.omsProx = OMs com data
  //     prevista na próxima semana (a rotina só lê na sexta).
  if ((d.omsProx || []).length) {
    const porPessoa = new Map();
    for (const x of avisosProgramacao(d.omsProx, d.usuarios, hoje, hora, d.omsCfg || null)) {
      if (d.enviados[x.chave]) continue; marcar.add(x.chave);
      const a = alvo.find(y => y.uid === x.uid); if (!a || !a.prefs.oms) continue;
      if (!porPessoa.has(x.uid)) porPessoa.set(x.uid, []); porPessoa.get(x.uid).push(x);
    }
    for (const [uid, l] of porPessoa) {
      const n = l.reduce((s, x) => s + x.n, 0); const ini = l[0].ini;
      const titulo = `Programação das OMs: ${n} OM${n > 1 ? 's' : ''} na semana de ${ini.slice(8, 10)}/${ini.slice(5, 7)}`;
      const corpo = [...l.map(x => `${SETS[x.conj] ? SETS[x.conj].curto : x.conj}: ${x.n}${x.urgentes ? ` (${x.urgentes} alta ou emergência)` : ''}${x.docsPend ? ` · ${x.docsPend} com documentação pendente` : ''}`), 'Toque para ver e salvar o PDF.'].join('\n');
      msgs.push({ uid, titulo: titulo.slice(0, 120), corpo, tag: 'oms', url: `/?m=operacao&v=oms&conj=${l[0].conj}&omsem=${ini}` });
    }
  }
  // 13) Resumo das OMs das 7h (Operação › OMs): das 7h em diante, uma vez por dia, a cada um só o que é dele (para aprovar,
  //     para solicitar hoje, para executar, para liberar…). Só quando há algo. d.oms7 = OMs lidas só de manhã (7h às 12h).
  if (hora >= 7 && (d.oms7 || []).length) {
    for (const x of resumo7h(d.oms7, d.usuarios, hoje, d.omsCfg || null)) {
      if (d.enviados[x.chave]) continue; marcar.add(x.chave);
      const a = alvo.find(y => y.uid === x.uid); if (!a || !a.prefs.oms) continue;
      msgs.push({ uid: x.uid, titulo: x.titulo, corpo: x.corpo, tag: 'oms', url: '/?m=operacao&v=oms' });
    }
  }
  // 13) Gestão › Minha agenda (só para o dono, d.agenda = itens abertos de quem tem a preferência ligada): às 7h, o dia
  //     (compromissos e tarefas) e as atrasadas, uma vez; compromisso com hora, na rodada em que faltam até 90 minutos.
  if ((d.agenda || []).length && hora >= 6 && hora <= 22) {
    const comAviso = new Set(alvo.filter(x => x.prefs.agenda).map(x => x.uid));
    const s = n => (n > 1 ? 's' : '');
    const curto = it => `${it.hora ? it.hora + ' ' : ''}${String(it.titulo || '').slice(0, 60)}`;
    for (const a of avisosAgenda(d.agenda, hoje, hora * 60 + agora.getMinutes())) {
      if (!comAviso.has(a.uid) || d.enviados[a.chave]) continue;
      if (a.tipo === 'dia') {
        if (hora < 7) continue;
        marcar.add(a.chave);
        const n = a.hoje.length, at = a.atrasadas.length; if (!n && !at) continue;
        const linhas = []; if (n) linhas.push(a.hoje.slice(0, 3).map(curto).join(' · ') + (n > 3 ? ` · +${n - 3}` : '')); if (at) linhas.push(`${at} tarefa${s(at)} atrasada${s(at)}`);
        msgs.push({ uid: a.uid, titulo: n ? `Sua agenda hoje: ${n} item${n > 1 ? 'ns' : ''}` : `Agenda: ${at} tarefa${s(at)} atrasada${s(at)}`, corpo: linhas.join('\n'), tag: 'agenda', url: '/?m=gestao&v=gagenda' });
      } else {
        marcar.add(a.chave);
        msgs.push({ uid: a.uid, titulo: `Às ${a.it.hora}: ${String(a.it.titulo || '').slice(0, 80)}`, corpo: a.falta >= 60 ? `Daqui a cerca de ${Math.round(a.falta / 60)} h.` : `Daqui a ${a.falta} min.`, tag: 'agenda', url: '/?m=gestao&v=gagenda' });
      }
    }
  }
  // Atestados (contas/atestados.js), a partir das 8h, uma vez por dia. Só números: nunca nome, tipo ou observação.
  //   RH · Administrativo e administrador: a conferir (quantos fora do prazo) e pessoas para encaminhar ao INSS;
  //   quem lançou: atestado ainda sem foto (lançado antes de hoje) ou recusado pelo RH.
  if (d.atestados) {
    const r = avisosAtestados({ lista: d.atestados, hoje, hora, cfg: d.atCfg });
    if (r.rh) for (const x of alvo) {
      const chave = `${r.rh.chave}|${x.uid}`;
      if (!x.prefs.atestados || d.enviados[chave] || !['admin', 'administrativo'].includes(usuarioEm(x.u, 'rh').papel)) continue;
      marcar.add(chave);
      const l = []; if (r.rh.prazo) l.push(`${r.rh.prazo} fora do prazo`); if (r.rh.inss) l.push(`${r.rh.inss} pessoa${r.rh.inss > 1 ? 's' : ''} para encaminhar ao INSS`);
      msgs.push({ uid: x.uid, titulo: r.rh.n ? `${r.rh.n} atestado${r.rh.n > 1 ? 's' : ''} a conferir` : 'Atestados: encaminhar ao INSS', corpo: (l.length ? l.join(' · ') + '\n' : '') + 'Toque para abrir RH › Atestados.', tag: 'atestados', url: '/?m=rh&v=ratest' });
    }
    for (const a of r.autores) {
      const x = alvo.find(y => y.uid === a.uid); if (!x || !x.prefs.atestados || d.enviados[a.chave]) continue;
      marcar.add(a.chave);
      const l = []; if (a.recusados) l.push(`${a.recusados} recusado${a.recusados > 1 ? 's' : ''} pelo RH`); if (a.semFoto) l.push(`${a.semFoto} sem foto`);
      msgs.push({ uid: a.uid, titulo: `Atestados que você lançou: ${l.join(' e ')}`, corpo: 'Abra a Escala do dia no dia do atestado e toque na pessoa para juntar a foto ou corrigir.', tag: 'atestados', url: '/?m=operacao&v=esdia' });
    }
  }
  // 15) Gestão › Reconhecimento (contas/reconhecimento.js), às 8h, uma vez por dia:
  //     supervisor (e coordenador/gestor) da área: destaques indicados pelo líder aguardando confirmação;
  //     coordenador, gestor e administrador da Gestão: do dia 16 ao 25, a folha que terminou e ainda não foi fechada.
  if (d.reconh && hora >= 8) {
    const r = avisosReconhecimento({ dest: d.reconh.dest || [], fechados: new Set(d.reconh.fechados || []), hoje });
    for (const x of alvo) {
      if (!x.prefs.reconhecimento || !['admin', 'gestor', 'coordenador', 'supervisor'].includes(x.ge.papel)) continue;
      const n = r.indicados.filter(i => areasDe(x.ge, i.conj).includes(i.area)).reduce((a, i) => a + i.n, 0);
      const ci = `rci|${x.uid}|${hoje}`;
      if (n && !d.enviados[ci]) { marcar.add(ci); msgs.push({ uid: x.uid, titulo: `${n} destaque${n > 1 ? 's' : ''} aguardando sua confirmação`, corpo: 'Os líderes indicaram colaboradores no Reconhecimento. Toque para confirmar ou recusar.', tag: 'reconhecimento', url: '/?m=gestao&v=greco' }); }
      if (!['admin', 'gestor', 'coordenador'].includes(x.ge.papel)) continue;
      const fs = r.fechar.filter(f => areasDe(x.ge, f.conj).length);
      const cf = `rcf|${x.uid}|${hoje}`;
      if (fs.length && !d.enviados[cf]) { marcar.add(cf); msgs.push({ uid: x.uid, titulo: 'Feche a folha no Reconhecimento', corpo: `A folha terminou dia 15 (${fs.map(f => SETS[f.conj].curto).join(', ')}). Feche para congelar o ranking e imprimir os certificados.`, tag: 'reconhecimento', url: '/?m=gestao&v=greco' }); }
    }
  }
  // 16) Cota de leituras do banco perto do fim (28/12/2026): d.cota = { total } (soma de leituras/{hoje}, o que os
  // aparelhos já mandaram; a rotina e o backup não entram, então o real é um pouco maior). Ao passar de COTA_AVISO, uma vez
  // por dia, para o administrador: dá tempo de fechar abas pesadas antes de a cota acabar e as telas ficarem vazias.
  if (d.cota && d.cota.total >= COTA_AVISO) {
    for (const x of alvo) {
      const chave = `cota|${x.uid}|${hoje}`; if (d.enviados[chave] || x.u.papel !== 'admin') continue;
      marcar.add(chave);
      const mil = n => `${Math.round(n / 1000)} mil`;
      msgs.push({ uid: x.uid, titulo: `Cota do banco: ${mil(d.cota.total)} de ${mil(COTA_DIA)} leituras já usadas hoje`, corpo: 'Perto do fim: depois de 50 mil as telas ficam sem dados até 5h. Veja quem está lendo mais em Administração › Uso das abas.', tag: 'cota', url: '/?m=administracao&v=cfabas' });
    }
  }
  return { msgs, marcar: [...marcar] };
}
