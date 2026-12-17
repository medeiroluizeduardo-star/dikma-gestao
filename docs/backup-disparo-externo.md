# Cópia de segurança disparada de fora do GitHub (cron-job.org)

## Por quê

A cota grátis do banco zera às 5h (Brasília). A cópia precisa rodar logo depois, com a cota cheia.
O GitHub atrasa os horários agendados em várias horas: de 07 a 14/12/2026 a cópia só rodou à noite,
com a cota já gasta, e falhou todos os dias.

O site gratuito **cron-job.org** chama o botão "Run workflow" da cópia na hora certa (5h40), todo dia.
Os 4 horários agendados no GitHub continuam como reserva: o primeiro que der certo copia, e os outros
veem que já tem cópia do dia e param sem ler o banco.

## Passo 1: chave do GitHub (só para disparar a cópia)

1. GitHub › foto › **Settings** › **Developer settings** › **Personal access tokens** › **Fine-grained tokens** › **Generate new token**.
2. Nome: `cron-job copia`. Validade: **1 ano** (anote na agenda para renovar).
3. **Repository access**: *Only select repositories* › `dikma-gestao`.
4. **Permissions** › Repository permissions › **Actions: Read and write**. Nada mais.
5. Gere e copie a chave (começa com `github_pat_`). Ela só aparece uma vez. **Não mande a chave para ninguém**, nem no chat.

## Passo 2: tarefa no cron-job.org

1. Crie uma conta grátis em https://cron-job.org e clique em **Create cronjob**.
2. **Title**: `Dikma cópia de segurança`.
3. **URL**: `https://api.github.com/repos/medeiroluizeduardo-star/dikma-gestao/actions/workflows/backup.yml/dispatches`
4. **Execution schedule**: todo dia às **05:40**, fuso **America/Sao_Paulo**.
5. Aba **Advanced**:
   - **Request method**: `POST`
   - **Headers** (3 linhas):
     - `Authorization` = `Bearer ` + a chave do passo 1
     - `Accept` = `application/vnd.github+json`
     - `X-GitHub-Api-Version` = `2022-11-28`
   - **Request body**: `{"ref":"main","inputs":{"automatico":true}}`
6. Salve e use **Test run**: a resposta certa é **204** (sem conteúdo). Em GitHub › Actions › Cópia de segurança aparece uma execução nova.

## Como conferir

- Administração › Painel do sistema › Saúde do sistema mostra a última cópia.
- Se a chave vencer, o cron-job.org mostra erro **401** e manda e-mail; gere outra chave (passo 1) e troque no Header.
