// Janela "Envios" (toque no selo de sincronização do topo): o que ainda não chegou ao servidor e o que o servidor recusou.
import { DB, DEMO, esc } from '../nucleo/base.js';
import { sheet } from './janelas.js';
import { aba } from '../nucleo/navegacao.js';
import { resumoFila, haQuanto } from '../contas/fila-envio.js';

const nomeAba = id => (id && aba(id) && aba(id).nome) || 'Outras telas';

export function enviosSheet() {
  const { fila, falhas } = DB.filaEnvio(); const off = !navigator.onLine; const agora = Date.now();
  const grupos = resumoFila(fila);
  const situacao = DEMO ? 'No modo demonstração nada é enviado: os dados ficam só neste navegador.'
    : off ? 'Sem sinal agora. O que você salvou está guardado neste aparelho e sobe sozinho quando o sinal voltar.'
      : fila.length ? 'Enviando para o servidor…' : 'Tudo o que você salvou já está no servidor.';
  const lista = grupos.length ? `<ul class="envlista">${grupos.map(g => `<li><span><b>${esc(nomeAba(g.aba))}</b><small>${g.n === 1 ? '1 alteração' : `${g.n} alterações`} · ${haQuanto(g.desde, agora)}${g.antigo ? ' · de antes de reabrir o app' : ''}</small></span><span class="pill ${off ? 'warn' : 'neu'}">${off ? 'Aguardando sinal' : 'Enviando'}</span></li>`).join('')}</ul>`
    : `<div class="empty ok"><b>Nada aguardando envio.</b></div>`;
  const recusas = falhas.length ? `<h4 class="envtit">Não foram salvas</h4><p class="mut">O servidor recusou. Confira a tela e faça de novo, se precisar.</p>
    <ul class="envlista">${falhas.map(f => `<li><span><b>${esc(nomeAba(f.aba))}</b><small>${esc(f.msg)} · ${haQuanto(f.t, agora)}</small></span><span class="pill bad">Não salvo</span></li>`).join('')}</ul>` : '';
  const html = `<div class="envios"><p class="mut" role="status">${situacao}</p>${lista}${recusas}
    ${fila.length && !DEMO ? '<p class="mut">Não saia do sistema nem limpe os dados do navegador antes de enviar tudo.</p>' : ''}</div>`;
  sheet('Envios', html, [], () => {}, { fechar: 'Fechar' });
}
