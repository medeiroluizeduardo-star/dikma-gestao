// Dikma Gestão — Folha de ponto, parte do líder (Operação › Escala do dia e Chamada do turno): as diferenças entre o ponto
// do Senior dos últimos dias e a Escala do dia da equipe. Para cada uma o líder corrige (abre o mesmo lançamento da
// Escala do dia) ou diz que a escala está certa, com o motivo (situacao.pt['PESSOA|DATA']). O RH vê a resposta em
// RH › Folha de ponto e valida o dia na Frequência, como já faz.
// O líder vê só o código do dia e a hora de entrada (pontoLider/{conjunto}); as outras batidas ficam com o RH.
import { AREA_S, ddmm } from '../contas/cal.js';
import { difsLider, nomeCod, TIPOS_DIF, MOTIVOS_PONTO } from '../contas/ponto.js';
import { DB, TODAY, esc, title, $ } from '../nucleo/base.js';
import { ME, COLABS, SK } from '../nucleo/estado.js';
import { acoes } from '../nucleo/acoes.js';
import { sitDia, fichaDe } from '../calc/presenca.js';
import { etiqueta } from '../ui/padrao.js';
import { formSheet } from '../ui/janelas.js';
import { render } from '../ui/shell.js';
import { editaDia, lancarEfetivo } from './efetivo.js';

const DIA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const diaTxt = dt => `${DIA[new Date(dt + 'T12:00:00').getDay()]} ${ddmm(dt)}`;
const resposta = chave => ((DB.sitExtraMes(chave.split('|')[1].slice(0, 7)) || {}).pt || {})[chave] || null;

// Diferenças das pessoas da área (ou de todas as áreas que a pessoa lança, com 'TODAS') nos dias que ela ainda pode mexer.
export function difsDaEquipe(area = 'TODAS') {
  if (!DB.pontoLiderWatch) return [];
  DB.pontoLiderWatch(SK);
  const docL = (DB.cache.pontoLider || {})[SK];
  // sem matrícula nas Atividades, vale a da ficha do RH (mesma ligação da Escala do dia)
  const pessoas = COLABS.filter(c => area === 'TODAS' || c.area === area).map(c => (c.mat ? c : { ...c, mat: (fichaDe(c) || {}).mat || '' }));
  // Já validada pelo RH na Folha de ponto (vale o ponto / vale a escala): sai da lista do líder
  return difsLider(pessoas, docL, { sitDe: (c, dt) => sitDia(c, dt), pode: (c, dt) => editaDia(c.area, dt), resposta, hoje: TODAY }).filter(x => !(x.resp && x.resp.rh));
}

export function cardPontoLider(area = 'TODAS') {
  const l = difsDaEquipe(area); if (!l.length) return '';
  const pend = l.filter(x => !x.resp), feitos = l.filter(x => x.resp);
  const linha = x => `<div class="chrow"><div class="minw"><b>${esc(title(x.c.nome))}</b><span class="muted small">${esc(diaTxt(x.dt))} · ${esc(AREA_S[x.c.area] || x.c.area)} · Ponto: ${esc(nomeCod(x.ponto && x.ponto.cod))}${x.ponto && x.ponto.e ? ' (entrada ' + esc(x.ponto.e) + ')' : ''} · Escala: ${esc(nomeCod(sitDia(x.c, x.dt).v))}</span></div>
    <div class="chbt"><button type="button" class="btn sm" data-act="ptlCorrigir" data-k="${esc(x.chave)}">Corrigir</button><button type="button" class="btn sm" data-act="ptlCerta" data-k="${esc(x.chave)}">A escala está certa</button></div></div>`;
  const linhaF = x => `<div class="chrow feito"><div class="minw"><b>${esc(title(x.c.nome))}</b> ${etiqueta('Escala certa · ' + (x.resp.mot || ''), 'ok')}<span class="muted small">${esc(diaTxt(x.dt))} · ${esc(TIPOS_DIF[x.dif.tipo] || '')}</span></div><button type="button" class="btn ghost link" data-act="ptlDesfazer" data-k="${esc(x.chave)}">desfazer</button></div>`;
  return `<div class="card chcard ptlider"><header><h2>O ponto diz diferente${pend.length ? ` · ${pend.length}` : ''}</h2><p>Ponto do Senior dos últimos dias × Escala do dia. Corrija a escala ou diga que ela está certa; o RH confere e valida.</p></header>
    ${pend.slice(0, 6).map(linha).join('')}${pend.length > 6 ? `<details class="chveio"><summary>mais ${pend.length - 6} · ver</summary>${pend.slice(6).map(linha).join('')}</details>` : ''}
    ${feitos.length ? `<details class="chveio"><summary>${feitos.length} já respondida${feitos.length === 1 ? '' : 's'} · ver</summary>${feitos.map(linhaF).join('')}</details>` : ''}</div>`;
}

const achar = k => { const [id, dt] = String(k || '').split('|'); const c = COLABS.find(x => x.id === id); return c && dt ? { c, dt } : null; };
acoes.ptlCorrigir = (t, d) => lancarEfetivo(d.k);
acoes.ptlCerta = (t, d) => {
  const a = achar(d.k); if (!a) return;
  if (!editaDia(a.c.area, a.dt)) return;
  const op = MOTIVOS_PONTO.map(m => `<option>${esc(m)}</option>`).join('');
  formSheet(`A escala está certa · ${title(a.c.nome)}`, esc(diaTxt(a.dt)),
    `<label class="sel"><span>Por que o ponto está diferente?</span><select class="in" id="ptlMot">${op}</select></label><label class="sel"><span>Detalhe (opcional)</span><input class="in" id="ptlObs" maxlength="150" placeholder="Ex.: bateu no relógio da portaria 2"></label>`,
    'Salvar', async () => {
      const mot = $('ptlMot').value; const obs = $('ptlObs').value.trim();
      if (mot === 'Outro' && !obs) throw new Error('Escreva o detalhe.');
      const r0 = resposta(d.k); await DB.setSitExtra('pt', d.k, { ...(r0 && r0.rh ? { rh: r0.rh } : {}), ok: 'escala', mot, obs, por: ME.uid, nome: ME.nome || '', em: new Date().toISOString() });
      render();
    });
};
acoes.ptlDesfazer = async (t, d) => { const a = achar(d.k); if (!a || !editaDia(a.c.area, a.dt)) return; const r0 = resposta(d.k); await DB.setSitExtra('pt', d.k, r0 && r0.rh ? { rh: r0.rh } : null); render(); };
