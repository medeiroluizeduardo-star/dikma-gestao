// Operação › Fotos da rota (perfil Executante, 30/12/2026): o liderado manda as fotos das atividades de hoje da área
// dele. Não marca feito/não feito: o líder continua apontando e vê as fotos no Apontar, com o nome de quem mandou.
// Tela leve: lê só a semana e o plano da área (DB.execDia, 2 leituras) e as fotos que a pessoa mandou no dia
// (DB.execMinhasFotos). As fotos vão para as mesmas coleções e no mesmo tamanho das do líder, dentro do máximo por
// local (config/fotos). As regras do banco (firestore.rules › execDa) só deixam gravar na área da pessoa, de hoje ou ontem.
import { AREA_S, DAYS, add, ddmm, weekOf, setDaArea } from '../contas/cal.js';
import { DB, TODAY, esc, title } from '../nucleo/base.js';
import { ME } from '../nucleo/estado.js';
import { acoes } from '../nucleo/acoes.js';
import { I } from '../ui/icones.js';
import { toast } from '../ui/janelas.js';
import { render } from '../ui/shell.js';
import { ESQUELETO } from '../ui/movimento.js';
import { passoFotos, cfgF } from './fotos.js';
import { metaFoto, MAX_REFS } from '../contas/fotos.js';
import { semanaComPlano } from '../contas/planoaplica.js';
import { agruparLocais } from '../contas/execucao.js';

const ROTA_LS = 'dikma-exec-rota';
const X = { chave: '', dados: null, erro: '', fotos: null, dia: 'hoje', apagando: '' };
const diaDe = q => (q === 'ontem' ? add(TODAY, -1) : TODAY);
const conjDe = area => setDaArea(area || '') || 'patio';

function carregar(area, dia) {
  const conj = conjDe(area); const ini = weekOf(dia); const chave = `${area}|${dia}`;
  if (X.chave === chave && (X.dados || X.erro)) return;
  X.chave = chave; X.dados = null; X.erro = ''; X.fotos = null;
  Promise.all([DB.execDia(conj, area, ini), DB.execMinhasFotos(conj, dia)]).then(([d, f]) => {
    if (X.chave !== chave) return;
    if (d.sem) semanaComPlano(d.sem, d.plano, { hoje: TODAY }); // o plano padrão vale na hora, como no Apontar do líder
    X.dados = { ...d, conj, k: Math.round((new Date(dia + 'T12:00:00') - new Date(ini + 'T12:00:00')) / 864e5) };
    X.fotos = f; render();
  }, e => { if (X.chave !== chave) return; X.erro = (e && (e.code || e.message)) || 'erro'; render(); });
}
const recarregar = () => { X.chave = ''; render(); };

// Locais da rota no dia, com as atividades programadas e quantas fotos o local já tem (o maior ft das atividades).
function locaisDoDia(d, rota) {
  const { sem, plano, k } = d; const pl = new Map(plano.map(p => [p.id, p]));
  const itens = sem.ids.map((id, i) => ({ i, p: pl.get(id) })).filter(x => x.p && x.p.rota === rota && sem.d[x.i][k] !== '_')
    .map(x => ({ ...x.p, pid: x.p.id, i: x.i }));
  return agruparLocais(itens).map(g => ({ ...g, fotos: Math.max(0, ...g.itens.map(x => (sem.ft && sem.ft[x.pid + '|' + k]) || 0)) }));
}
function rotasDoDia(d) {
  const { sem, plano, k } = d; const pl = new Map(plano.map(p => [p.id, p])); const out = [];
  sem.ids.forEach((id, i) => { const p = pl.get(id); if (p && p.rota && sem.d[i][k] !== '_' && !out.includes(p.rota)) out.push(p.rota); });
  return out.sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

export function vExecFotos() {
  const area = ME && ME.area;
  if (!area) return '<div class="card"><div class="empty">Seu cadastro ainda não tem a área. Peça ao administrador para marcar a sua área em Usuários.</div></div>';
  const dia = diaDe(X.dia); carregar(area, dia);
  const nome = title(String(ME.nome || ME.login || '').split(' ')[0] || '');
  const dsem = DAYS[(new Date(dia + 'T12:00:00').getDay() + 6) % 7];
  let h = `<div class="card"><div class="body"><p class="m0"><b>${nome ? `Olá, ${esc(nome)}.` : 'Olá.'}</b> Área <b>${esc(AREA_S[area] || area)}</b>.</p>
    <p class="muted small m0">Tire as fotos do serviço em cada local da sua rota. Quem marca feito ou não feito é o líder: ele vê as suas fotos no Apontar, com o seu nome.</p></div></div>`;
  h += `<div class="seg" role="tablist" aria-label="Dia" style="grid-template-columns:repeat(2,1fr)">${[['hoje', 'Hoje'], ['ontem', 'Ontem']].map(([v, t]) => `<button type="button" role="tab" data-act="xfDia" data-k="${v}" aria-selected="${X.dia === v}">${t} · ${ddmm(diaDe(v))}</button>`).join('')}</div>`;
  if (X.erro) return h + `<div class="card"><div class="empty">Não foi possível ler a sua rota agora (${esc(X.erro)}). Confira o sinal. <button class="btn sm" data-act="xfRecarregar">Tentar de novo</button></div></div>`;
  if (!X.dados) return h + ESQUELETO;
  const d = X.dados;
  if (!d.sem) return h + `<div class="card"><div class="empty">A programação de ${esc(dsem)} ${ddmm(dia)} ainda não foi gerada para esta área. Avise o seu líder.</div></div>`;
  const rotas = rotasDoDia(d);
  if (!rotas.length) return h + `<div class="card"><div class="empty">Nada programado na área em ${esc(dsem)} ${ddmm(dia)}.</div></div>`;
  let rota = ''; try { rota = localStorage.getItem(ROTA_LS) || ''; } catch (e) { /* sem armazenamento */ }
  if (!rotas.includes(rota)) rota = rotas[0];
  h += `<div class="rchips linha" role="group" aria-label="Sua rota">${rotas.map(r => `<button class="rchip" data-act="xfRota" data-k="${esc(r)}" aria-pressed="${r === rota}">${esc(r)}</button>`).join('')}</div>`;
  const max = cfgF().max;
  const locais = locaisDoDia(d, rota);
  h += `<div class="card"><header><h2>${esc(rota)}</h2><p>${esc(dsem)} ${ddmm(dia)} · ${locais.length} loca${locais.length === 1 ? 'l' : 'is'} · até ${max} foto${max > 1 ? 's' : ''} por local</p></header><div class="body"><div class="plist">`;
  h += locais.map(g => {
    const cheio = g.fotos >= max;
    return `<div class="pitem"><div class="minw"><div class="t">${esc(g.local)}</div><div class="l">${g.itens.length} atividade${g.itens.length > 1 ? 's' : ''}: ${esc(g.itens.map(x => x.ativ).slice(0, 3).join('; '))}${g.itens.length > 3 ? '…' : ''}</div><div class="l">${g.fotos ? `<span class="pill ${cheio ? 'ok' : 'neu'}">${I.cam} ${g.fotos} de ${max}</span>` : '<span class="muted small">sem foto ainda</span>'}</div></div><div class="bt">${cheio ? '<span class="muted small">Fotos completas</span>' : `<button class="btn sm" data-act="xfFoto" data-k="${esc(g.local)}">${I.cam} Tirar foto</button>`}</div></div>`;
  }).join('');
  h += '</div></div></div>';
  // As fotos que a pessoa mandou no dia: dá para apagar a que saiu errada (antes de o administrador exportar).
  const fs = X.fotos || [];
  h += `<div class="card"><header><h2>Minhas fotos de ${X.dia === 'ontem' ? 'ontem' : 'hoje'}</h2><p>${fs.length} enviada${fs.length === 1 ? '' : 's'}</p></header><div class="body">${fs.length ? `<div class="sgfotos">${fs.map(f => `<div class="sgfth"><img src="${f.thumb}" alt="${esc(f.local || 'Foto')}"><button type="button" class="btn sm ghost" data-act="xfApagar" data-k="${esc(f.id)}" aria-label="Apagar a foto de ${esc(f.local || '')}" ${f.exportadoEm || X.apagando === f.id ? 'disabled' : ''}>✕</button></div>`).join('')}</div>` : '<p class="muted small m0">Nenhuma foto enviada ainda.</p>'}</div></div>`;
  return h;
}

acoes.xfDia = (t, d) => { X.dia = d.k === 'ontem' ? 'ontem' : 'hoje'; render(); };
acoes.xfRota = (t, d) => { try { localStorage.setItem(ROTA_LS, d.k); } catch (e) { /* sem armazenamento */ } render(); };
acoes.xfRecarregar = () => recarregar();
acoes.xfFoto = (t, d) => {
  const D = X.dados; if (!D || !D.sem) return;
  let rota = ''; try { rota = localStorage.getItem(ROTA_LS) || ''; } catch (e) { /* sem armazenamento */ }
  const rotas = rotasDoDia(D); if (!rotas.includes(rota)) rota = rotas[0];
  const g = locaisDoDia(D, rota).find(x => x.local === d.k); if (!g) return;
  const cfg = cfgF(); const tem = g.fotos;
  passoFotos({
    titulo: g.local, sub: `${esc(rota)} · ${g.itens.length} atividade${g.itens.length > 1 ? 's' : ''}. A foto vale para todas as atividades deste local.`,
    cfg: { obrig: true, min: 1, max: cfg.max }, tem, rotuloOk: 'Enviar as fotos', fase: true,
    aoConfirmar: imgs => {
      const { sem, k, conj } = D; const dia = add(sem.ini, k);
      const fotos = [];
      for (const img of imgs) for (let a = 0; a < g.itens.length; a += MAX_REFS) {
        const meta = metaFoto({ semana: sem.id, area: sem.area, conj, rota, dia, k, sit: '', itens: g.itens.slice(a, a + MAX_REFS), img, por: ME.uid, porNome: ME.nome || ME.login || '' });
        delete meta.por; delete meta.porNome; // quem grava é o data.js (por = quem está logado)
        fotos.push({ meta, dados: img.dados });
      }
      try { DB.apontarComFotos(sem.id, [], fotos); } catch (e) { toast('Não foi possível enviar: ' + (e.message || e)); return; }
      // conta na hora, sem ler o banco de novo
      sem.ft = sem.ft || {};
      for (const f of fotos) for (const r of f.meta.refs) { const key = r.split('|').slice(-2).join('|'); sem.ft[key] = (sem.ft[key] || 0) + 1; }
      X.fotos = [...(X.fotos || []), ...fotos.map((f, j) => ({ ...f.meta, id: 'novo' + Date.now() + j, novo: true }))];
      toast(`${imgs.length} foto${imgs.length > 1 ? 's' : ''} enviada${imgs.length > 1 ? 's' : ''}. O líder já vê no Apontar.`);
      render();
      // os ids reais chegam do banco (para poder apagar)
      DB.execMinhasFotos(conj, dia).then(l => { if (X.dados === D) { X.fotos = l; render(); } }, () => {});
    }
  });
};
acoes.xfApagar = async (t, d) => {
  const f = (X.fotos || []).find(x => x.id === d.k); if (!f || f.novo || f.exportadoEm) { if (f && f.novo) toast('Espere a foto terminar de subir para apagar'); return; }
  if (X.apagando) return; X.apagando = f.id; render();
  try {
    await DB.apagarFotoAtividade(f, conjDe(f.area));
    const D = X.dados; if (D && D.sem && D.sem.ft) for (const r of f.refs || []) { const key = r.split('|').slice(-2).join('|'); D.sem.ft[key] = Math.max(0, (D.sem.ft[key] || 0) - 1); }
    X.fotos = (X.fotos || []).filter(x => x.id !== f.id); toast('Foto apagada');
  } catch (e) { toast('Não foi possível apagar: ' + (e.message || e)); }
  X.apagando = ''; render();
};
