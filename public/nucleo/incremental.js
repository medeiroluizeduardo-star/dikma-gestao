// Coleções grandes que quase não mudam (Treinamentos e ASO: ~1.900 registros; Férias: ~400).
// Antes, cada abertura do sistema relia a coleção inteira no servidor (cada documento = 1 leitura da cota grátis de
// 50 mil por dia): com os Indicadores ligados para todos, 20 pessoas abrindo o sistema algumas vezes estouravam a cota.
// Agora a tela usa a cópia do aparelho (sem leitura) e o servidor manda só o que mudou desde a última vez
// (atualizadoEm maior que o mais novo da cópia). A cada INC_DIAS, ou com a cópia vazia (aparelho novo, outro usuário,
// cópia apagada), relê tudo uma vez.
// Excluir vira "apagado: true" com atualizadoEm (nucleo/data.js), para os outros aparelhos saberem; a lista que a tela
// recebe já vem sem os apagados. A rotina diária dos avisos (integracao/avisos/avisos.mjs) apaga de vez os marcados há
// mais de 45 dias, bem mais que INC_DIAS: nenhum aparelho perde uma exclusão.
export const INC_DIAS = 20;
export const MAX_MUDOU = 60;

const ms = t => (t && t.toMillis ? t.toMillis() : 0);
const guardaPadrao = {
  ler: k => { try { return +localStorage.getItem(k) || 0; } catch (e) { return 0; } },
  gravar: (k, v) => { try { localStorage.setItem(k, String(v)); } catch (e) { /* sem armazenamento: relê tudo da próxima vez */ } }
};

// fb: { onSnapshot, collection, query, where } do Firebase · chave: onde guardar quando foi a última leitura completa.
// fn(lista, pronta): pronta = já tem a resposta do servidor ou uma cópia do aparelho para mostrar.
// col: o nome da coleção, ou { col, filtro: [campo, '==', valor], marcas } para ler só uma parte (ex.: um mês dos
// lançamentos de equipamento). marcas: campos com a hora do servidor usados para achar a cópia mais nova (padrão
// atualizadoEm); o que mudou depois é pedido à coleção inteira só por atualizadoEm (índice simples, sem índice novo):
// vem pouca coisa e o que for de outro mês fica guardado no aparelho para quando a tela pedir.
// campo: o campo com a hora do servidor que toda gravação atualiza, usado nesse pedido (padrão atualizadoEm; o Efetivo
// do dia usa em, que as regras obrigam a ser a hora da gravação).
// Devolve a função que desliga as escutas.
export function ouvirIncremental(fb, db, col, chave, fn, onErr = () => {}, guarda = guardaPadrao) {
  const o = typeof col === 'string' ? { col } : col;
  const marcas = o.marcas || ['atualizadoEm'], campo = o.campo || 'atualizadoEm';
  const ref = fb.collection(db, o.col);
  const base = o.filtro ? fb.query(ref, fb.where(...o.filtro)) : ref;
  const recente = Date.now() - guarda.ler(chave) < INC_DIAS * 864e5;
  let servidor = false, temCopia = false, srv = null, vivo = true, primeira = true, ult = [];
  const local = fb.onSnapshot(base, { source: 'cache' }, qs => {
    if (!vivo) return;
    if (primeira) {
      primeira = false;
      let desde = null;
      if (recente) for (const d of qs.docs) for (const m of marcas) { const t = d.get(m); if (ms(t) > ms(desde)) desde = t; }
      temCopia = !!desde;
      // includeMetadataChanges: sem ele, quando o servidor só confirma o que o aparelho já tem (nada mudou), o Firebase
      // não avisa (só muda o fromCache), e a tela ficava carregando para sempre (aparelho com cópia mas sem a marca).
      const ligar = d => fb.onSnapshot(d ? fb.query(ref, fb.where(campo, '>', d)) : base, { includeMetadataChanges: true }, s => {
        if (s.metadata.fromCache || !vivo) return;
        if (!servidor) { servidor = true; if (!d) guarda.gravar(chave, Date.now()); fn(ult, true); return; }
        // O pedido "mudou desde" cresce ao longo do dia, e cada volta da pausa depois de 30 min cobra o resultado
        // inteiro de novo (ex.: uma importação de 1.900 treinamentos). Passou de MAX_MUDOU, recomeça da mais nova.
        if (d && s.size > MAX_MUDOU) {
          let novo = d; for (const x of s.docs) { const t = x.get(campo); if (ms(t) > ms(novo)) novo = t; }
          if (novo !== d) { const velho = srv; srv = ligar(novo); velho(); }
        }
      }, e => { servidor = true; if (vivo) fn(ult, true); onErr(e); });
      srv = ligar(desde);
    }
    ult = qs.docs.map(d => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) })).filter(x => !x.apagado);
    fn(ult, servidor || temCopia);
  }, e => onErr(e));
  return () => { vivo = false; local(); if (srv) srv(); };
}
