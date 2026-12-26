# Garciloga · pt-BR · preparação de saída de beta (2026-10-30)

Escopo: idioma **Português (Brasil)**, sem alterar espanhol, inglês, francês, permissões, Stripe, dados privados ou conteúdo de alunos.

## Diagnóstico verificado em `main`

- O idioma já está integrado ao seletor, cookies/metadados, tradução de servidor, pacotes por seção, conteúdos de currículo e capítulos Prisma.
- O seletor marcava todos os idiomas diferentes de espanhol como beta, independentemente do estado real.
- A validação estrutural anterior detectou **zero traduções ativas ausentes** (evidência em `docs/operations/ZONA_PRISMA_LOCALIZATION_20261028.md`), porém isso **não equivale** a revisão de qualidade semântica.
- A comparação dos catálogos revelou rótulos ainda em espanhol e erros de tradução automática que mudavam o sentido de instruções/perguntas.

## Implementação nesta alteração

- `lib/localization/pt-br-release-overrides.json`: **430 correções contextuais e terminológicas** de português brasileiro, incluindo prompts de exercícios, perguntas de decisões, termos de CRM, instruções técnicas, suporte, marca e normalização lexical específica do português brasileiro.
- O pacote de correções tem prioridade máxima na tradução do servidor e do currículo, bem como nos pacotes de interface gerados por seção.
- O seletor remove o indicador `beta` **somente** de `pt`; inglês e francês continuam com beta.
- A verificação automatizada protege integridade de placeholders, números e exemplos SQL; novos testes verificam a ligação do pacote e o estado do seletor.
- Nenhuma migração SQL, mudança de permissões ou modificação em pagamentos.

## Gate de qualidade ainda aberto

**Não registrar como revisão linguística integral aprovada.** A compilação dos catálogos e a retirada do selo beta não provam equivalência semântica de todos os exercícios, avaliações e decisões. Os 23 pacotes narrativos em rascunho continuam com aprovação humana pendente e não são publicados por esta mudança.

Antes de declarar o lançamento público completamente validado, realizar revisão independente por falante nativo de pt-BR (com atenção a negações, termos comerciais e dificuldade de alternativas), QA real de desktop/Android, validação do conteúdo acessível conforme permissões, CI/build, deployment READY e smoke público com persistência de idioma. Documentar evidências e falhas no controle de QA existente.

Esta atualização prepara a saída do **rótulo** beta no código; a saída comercial e a certificação editorial não devem ser presumidas sem esses gates.

## Validação adicional de 30 de outubro

- As correções agora incluem negações críticas, comunicação de risco, critérios de avaliação, confidencialidade de entrevistadores, informação de cobrança/certificados e dados canônicos de Conta Faro.
- A integridade estrutural de 430 entradas foi verificada comparando chaves existentes, variáveis, números e exemplos SQL.
- O projeto prosseguiu em paralelo com novas funcionalidades de Prisma: reconciliar o `package.json` com `main` antes da integração final.
- A revisão editorial independente integral e os testes autenticados em dispositivos reais não foram registrados como concluídos.

- A auditoria de amostras de avaliações identificou e corrigiu **84 perguntas de situação real** cujo português apresentava resíduos do espanhol ou redação inadequada.
