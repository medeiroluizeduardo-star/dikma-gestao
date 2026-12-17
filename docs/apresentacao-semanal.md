# Apresentação semanal ao cliente

Pedido de 28/11/2026: trocar o vai e vem de PowerPoint e Excel por uma apresentação dentro do sistema, aprovada pela
Dikma e depois pelo gerente da Arcelor.

## Caminho

1. Os líderes apontam as atividades (como sempre).
2. Na sexta-feira, a semana que terminou na quinta (sexta a quinta) aparece em **Operação › Apresentação semanal**.
   O **Técnico de Processo** confere, tira fotos ruins (botão *Tirar*), escreve a observação e envia ao coordenador.
   Nessa hora os números e as fotos ficam **congelados**.
3. O **coordenador** (perfil Coordenador da Operação) aprova (volta para o técnico) ou devolve com o motivo.
4. O técnico clica em **Enviar ao cliente**: o sistema guarda uma cópia pronta da semana (sem dados pessoais) e cria
   o link `/cliente/?c=CÓDIGO` (32 letras e números sorteados). O link vale 30 dias e pode ser cancelado.
5. O gerente abre o link (sem login), vê números, gráficos, o que não foi feito com o motivo e as fotos, e clica em
   **Aprovar** ou **Recusar** (recusar pede comentário). Basta uma resposta. A página mostra só "gerente", nunca nomes.
6. Aprovada: na aba aparece **Relatório fotográfico final (.pptx)** (o mesmo modelo de Indicadores › Atividades, sem
   as fotos que o técnico tirou). Recusada: volta ao técnico com o comentário, e passa de novo pelo coordenador.

## O que a apresentação mostra

- Resumo: anel com o % cumprido, comparação com a semana anterior (▲/▼ em pontos), frases prontas e 4 números.
- Destaques: até 6 fotos marcadas com ★ pelo técnico (campo `dest` do documento); sem escolha, o sistema sugere até 4 de rotas diferentes.
- Dia a dia e "Últimas 8 semanas" (a aba lê a programação das 7 semanas anteriores para a tendência e a comparação).
- Por área (com ▲/▼) e não realizadas por motivo.
- Fotos (30/11): separadas por área e rota, um cartão por atividade com o antes e o depois lado a lado; filtros "Todas as áreas / cada área" e "Antes e depois / Só antes / Só depois" (na aba e no link do cliente). O limite de 60 fotos leva o par de cada atividade (contas/apresentacao.js › limitarPares), não só a 1ª foto.
- Modo apresentação (botão "▶ Modo apresentação", na aba e na página do cliente): tela cheia, uma parte por vez; setas do teclado, deslizar o dedo, Esc para sair.

## Banco (firestore.rules, bloco "Apresentação semanal")

| Onde | O que | Quem |
| --- | --- | --- |
| `apres/{conj_de}` (`b_apres`, `s_apres`) | andamento: status, observação, fotos tiradas, dados congelados, histórico, código do link | técnico grava; coordenador só aprova/devolve; técnico, coordenador e gestor da Operação leem |
| `apub/{código}` | cópia pronta que o link abre | lida **sem login**, só pelo código (nunca em lista), enquanto vale e não foi cancelada |
| `apub/{código}/p/{n}` | fotos da cópia em pacotes (~850 mil caracteres cada; até 60 fotos, lado maior 1024 px) | mesma condição |
| `aresp/{código}` | resposta do gerente `{ dec: 'A'/'R', com, em }` | gravada uma vez pela página do cliente; não muda |

Cota: cada abertura do link lê 1 documento da cópia, a resposta e os pacotes de fotos (normalmente 5 a 10 leituras).
A página do cliente usa a API REST do Firestore (sem a biblioteca do Firebase) e fica em `public/cliente/`.

## Arquivos

- `public/contas/apresentacao.js` — contas (período, caminho, dados sem nomes, pacotes, código). Teste: `testes/apresentacao.test.mjs`.
- `public/ui/apresentacao-vista.js` e `public/ui/apresentacao.css` — o desenho (igual na aba e na página do cliente).
- `public/telas/apresentacoes.js` — a aba. `public/nucleo/data-apres.js` — banco (a demonstração em `data-mock.js`).
- `public/cliente/` — a página do cliente.

## Depois (parte 2)

E-mail automático aos gerentes com o PDF e o link (precisa de uma conta de e-mail para o envio).
