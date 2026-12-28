# Domínio: Operação (`src/domains/operacao/`)

Responsável pela jornada operacional de Engenharia de Avaliações e Perícias Imobiliárias, com URLs próprias em `/operacao/*`.

## Implementação presente na main

- Visão geral operacional e indicadores.
- Cadastro, listagem, busca, paginação e detalhe de clientes.
- Projetos, workspace e relacionamento N:N entre projetos e clientes.
- Criação atômica de projeto com cliente vinculado por RPC.
- Cadastro e caracterização de imóveis.
- Documentos, evidências, histórico e checklist de completude do dossiê.
- Exportação do dossiê do imóvel em PDF consolidado e ZIP com documentos, evidências e artefatos dos trabalhos técnicos.
- Trabalhos técnicos, vistoria, constatações, fotografias, avaliação, pesquisa de mercado, cálculos e laudos.
- Download de prévia do laudo em PDF e download do laudo emitido.
- Armazenamento de PDF de emissão com hash de saída e proveniência antes da criação da versão imutável.
- Tratamento explícito de falhas parciais de carregamento, sem converter erro de consulta em lista vazia.
- Rotas desconhecidas retornam página não encontrada em vez de redirecionar silenciosamente para a visão geral.

## Arquivos principais

- `OperacaoOverviewPage.tsx`
- `ClientesListPage.tsx`
- `ClienteFormPage.tsx`
- `ClienteDetailPage.tsx`
- `ProjetoWorkspacePage.tsx`
- `ImovelDetailPage.tsx`
- `TrabalhoDetailPage.tsx`
- `operacaoModel.ts`
- `projectService.ts`

Os motores compartilhados permanecem em `src/engine/*`; os workspaces de vistoria, avaliação e laudo permanecem em `src/components/*` e são consumidos pelo domínio Operação. Essa localização compartilhada é intencional: não representa, por si só, uma implementação legada concorrente.

## Validação ainda necessária

A presença do código não equivale a homologação integral. Os fluxos devem ser validados com dados reais e perfis distintos, especialmente geração/download de PDF e ZIP, acesso a arquivos no Supabase Storage, emissão e retificação de laudos, isolamento por organização e comportamento mobile/offline. A suíte completa é executada por `npm test` no workflow de CI.
