# Testes automáticos

Rodam sozinhos no GitHub (workflow **Testes automáticos**) em toda proposta de mudança e antes de cada publicação.

- `regras.test.mjs`: regras de segurança do Firestore, perfil por perfil (quem lê e quem altera cada coleção).
- `rotinas.test.mjs`: rotinas de `integracao/admin` (dados de importação, administrador, cópia de segurança e restauração).
- `alarme.test.mjs`: contas do alarme do backup e da cota (`integracao/admin/alarme-contas.mjs`).
- `limpeza.test.mjs`: contas da Limpeza de dados (dispensa das pendências antigas, meses protegidos, lotes) — `node --test testes/limpeza.test.mjs`.
- `feriados.test.mjs`: atividades em feriado sem operação (saem da conta com a marca `fe`, voltam quando o feriado sai; R, N e E não mudam) — `node --test testes/feriados.test.mjs`.
- `fotos.test.mjs`: fotos das atividades (configuração e validação, situação que exige foto, contador, refs compartilhadas, contagem por célula `ft`, indicador e estimativa de armazenamento) — `node --test testes/fotos.test.mjs`.
- `fotos-arquivo.test.mjs`: Parte 2 das fotos — relatório e arquivo (situação de cada foto, o que pode ir para a lixeira e ser apagado de vez, lotes, confirmação digitada, nomes das pastas do .zip, índice CSV, conferência do SHA-256, espaço e conteúdo do relatório em PowerPoint) — `node --test testes/fotos-arquivo.test.mjs`.
- `acessos.test.mjs`: conversão do cadastro antigo para o acesso por módulo e o caminho inverso (não precisa do emulador: `node --test testes/acessos.test.mjs`).
- `banco.test.mjs`: o arquivo do banco **de verdade** (`public/nucleo/data.js` e as partes separadas `data-fotos.js` e `data-seg.js`), que o modo demonstração e a prévia não usam. Monta uma cópia da biblioteca do Firebase que liga no emulador (o site não muda), abre o `data.js` num navegador Chromium, entra com usuário e senha e chama as funções do site: fotos (apontar com foto, listar, abrir, apagar), Segurança (registro com foto), RH (folha, código do dia, férias, treinamento), Gestão (ocorrência), Operação (lançamento) e sair. Confere no emulador o que foi gravado, com as regras de segurança valendo. Serve de rede de proteção para dividir o `data.js` em partes. Roda no job **testar**, junto com as regras (precisa do emulador e do Chromium: `npx playwright install chromium`).
- `telas.test.mjs`: as telas do site. Abre o modo demonstração (`?demo`, dados de exemplo) num navegador Chromium sem janela, entra como administrador e passa por todas as abas dos 5 módulos, no tamanho de computador (1366) e de celular (390). Falha se aparecer erro de JavaScript, bloqueio da política de segurança (ex.: `<script>` dentro do HTML), arquivo faltando, tela em branco ou presa no "Carregando", ou rolagem lateral. Faz ainda uma terceira passada no computador com "dados de invasão": nomes, descrições e observações dos dados de exemplo chegam com um pedaço de HTML no fim; se alguma tela mostrar esse texto como HTML de verdade (faltou `esc()`), o teste acusa. Roda no job **telas**, em paralelo. No computador: `cd testes && npm install && npx playwright install chromium && npm run telas`. Ele espera cada tela ficar pronta (sem pausas de tempo fixo); para conferir que aguenta máquina lenta: `LENTO=6 npm run telas` (simula um processador 6 vezes mais lento).

Para rodar num computador (precisa de Node 20 e Java 21):

```
npm install --prefix integracao/admin
cd testes
npm install
npm run emulador
```

Os testes usam um projeto de teste (`demo-dikma`) no emulador local; não tocam no banco de verdade.
