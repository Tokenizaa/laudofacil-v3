# Inventário de Remoção e Limpeza — Fase 2 (LaudoImob / BaseTécnica)

Este documento registra exatamente o que foi **removido**, **alterado**, **preservado** e **verificado** neste workspace na conclusão da Fase 2 (**Desmontagem e limpeza da arquitetura antiga**).

## 1. Módulos operacionais legados removidos definitivamente (9 arquivos)

Todos os 9 componentes foram excluídos fisicamente do repositório local (não apenas ocultados em menus):

1. `src/components/ClientsView.tsx`
2. `src/components/PropertiesView.tsx`
3. `src/components/JobsListView.tsx`
4. `src/components/JobDetailView.tsx`
5. `src/components/PropertyDossierView.tsx` (incluindo `DOSSIER_TABS` e `DossierTab`)
6. `src/components/DocumentCenterView.tsx`
7. `src/components/PropertyOnboardingModal.tsx`
8. `src/components/CreationFlow.tsx`
9. `src/components/FieldMobileMode.tsx`

Confirmado via busca estática em `src/` (excluindo `__tests__`) que não restam imports nem referências funcionais a nenhum desses componentes.

## 2. Limpeza da shell principal e fronteira explícita para a Fase 3

- **`src/App.tsx`**:
  - Removidos imports de todos os componentes legados acima, ícones Lucide não utilizados e `triggerPropertyAutoResearch`.
  - Removidas chaves legadas de `NavKey`: `'properties'`, `'jobs'`, `'field'` e `'documents'`.
  - Removidos estados e fluxos exclusivos da arquitetura antiga: `selectedJob`, `selectedProperty`, `dossierTab`, `showCreationFlow`, `clientCreateRequest`, `propertyCreateRequest`, `startWorkCreation`, `startClientCreation`, `startPropertyCreation`, `startDocumentCreation` e `handleCreateJobForProperty`.
  - Removido o submenu legado `DOSSIER_TABS` da barra lateral desktop.
  - Removidos todos os ramos JSX que renderizavam `<JobDetailView>`, `<DocumentCenterView>`, `<PropertyDossierView>`, `<PropertiesView>`, `<FieldMobileMode>`, `<ClientsView>`, `<JobsListView>` e `<CreationFlow>`.
  - A navegação operacional (`clients`) passou a renderizar a fronteira explícita `src/domains/operacao/OperationPhaseBoundary.tsx`, exibindo contagens reais da organização carregada (clientes, imóveis, trabalhos, documentos e evidências) e atalhos para o assistente preservado (`JobCreationOnboarding`), Central de Inteligência e Academia.
  - Cliques em prazos do painel (`DashboardView`) ou em atalhos de dossiê da Central de Inteligência encaminham à fronteira da Fase 3 com aviso contextual claro.
- **`src/components/DashboardView.tsx`**:
  - Acessos rápidos atualizados para refletir honestamente a fronteira de transição da Fase 2 → Fase 3 (sem links enganosos para telas removidas).
- **`src/domains/operacao/OperationPhaseBoundary.tsx`**:
  - Novo componente mínimo e explícito que marca a fronteira da Fase 2 até a reconstrução em `/operacao/*` na Fase 3.

## 3. Estrutura de domínios preparada

Diretórios consolidados em `src/domains/` (removidos os diretórios vazios legados `ia/`, `engenharia/` e `onboarding/`):

- `src/domains/operacao/` (`README.md` + `OperationPhaseBoundary.tsx`)
- `src/domains/conhecimento/` (`README.md`)
- `src/domains/inteligencia/` (`README.md`)
- `src/domains/administracao/` (`README.md`)
- `src/domains/academia/` (`README.md`)
- `src/shared/` (`README.md`)
- `src/infrastructure/` (`README.md`)

## 4. Módulos e contratos preservados para a Fase 3 / Fase 4

- **Motor de avaliação e cálculos**: `src/engine/*`
- **Pesquisa de mercado e coletores**: `src/server/marketResearch*`, `src/server/portalCollectors*`, `src/components/MarketResearchPanel.tsx`, `src/components/PropertyMarketResearchSection.tsx`
- **Referências de workspace técnico**: `src/components/InspectionWorkspace.tsx`, `src/components/ValuationWorkspace.tsx`, `src/components/ReportWorkspace.tsx`
- **Biblioteca técnica e RAG**: `src/server/knowledge*`, `src/server/ragEngine.ts`, `src/components/TemplatesLibraryView.tsx`, `src/data/nativeTemplates.ts`
- **Agentes especializados e orquestração**: `src/agents/*`, `src/server/agent*`, `src/server/ai*`, `src/components/IntelligenceCenterView.tsx`, `src/components/intelligence/*`, `src/components/PlatformChatWorkspace.tsx`
- **Autenticação, RBAC, equipe, configurações e Super Admin**: `src/components/AuthGate.tsx`, `src/components/EmailVerificationScreen.tsx`, `src/components/TeamAndAuditView.tsx`, `src/components/SettingsView.tsx`, `src/components/SuperAdminWorkspace.tsx`, `src/components/PlatformClientsView.tsx`, `src/components/PlatformProjectsView.tsx`, `src/components/PlatformAgentOperationsView.tsx`, `src/lib/rbac.ts` (mantido compatível com testes e permissões de domínio), `src/lib/governance.ts`, `src/lib/platformNavigation.ts`
- **Onboarding e áreas públicas**: `src/components/FirstAccessOnboarding.tsx`, `src/components/JobCreationOnboarding.tsx`, `src/components/LandingPageView.tsx`, `src/components/PublicDocsCenterView.tsx`, `src/components/TutorialsView.tsx`
- **Persistência, fila offline e servidor Express**: `src/lib/supabase.ts`, `src/lib/dataService.ts`, `src/lib/offlineSync.ts`, `src/lib/offlineSyncWorker.ts`, `server.ts`

## 5. Resultados de verificação neste workspace

- **Build (`vite build` / `compile_applet`)**: aprovado sem erros.
- **Type-check (`tsc --noEmit` / `lint_applet`)**: aprovado sem erros.
- **Testes automatizados (`npx vitest run`)**: **274 aprovados / 7 falharam** (32 arquivos: 27 aprovados, 5 com falha).
  - Testes de navegação e RBAC (`navigationAndDossierContext.test.ts`, `platformNavigation.test.ts`, `rbacAndTemplates.test.ts`): **todos aprovados**.
  - Falhas pré-existentes / de ambiente (não causadas pela remoção da Fase 2):
    - `src/__tests__/agentConstitution.test.ts` (1 falha): documentos operacionais ausentes em `docs/agent-workspaces/`.
    - `src/__tests__/onboardingGuideAndOperations.test.ts` (1 falha): documentos ausentes em `docs/agent-workspaces/onboarding_guide/`.
    - `src/__tests__/publicRoutesAndDemoImages.test.ts` (1 falha): `public/robots.txt` / `public/sitemap.xml` ausentes neste ambiente.
    - `src/__tests__/onboardingDemoFill.test.ts` (3 falhas): checagens textuais estritas em `FirstAccessOnboarding.tsx` (arquivo não alterado na Fase 2; diferença de quebra de linha/formatação).
    - `src/__tests__/apiRoutesAudit.test.ts` (1 falha): `valida integração real das rotas de agentes e orquestração (/api/agents/*)` (`execOk.data.ok` retornou `false` em vez de `true`).
- **Runtime local (`http://localhost:3000`)**:
  - Dev server reiniciado com sucesso.
  - `GET /` → HTTP `200`
  - `GET /api/health` → HTTP `200` (`status: "ok"`, `aiProvidersConfigured: true`, `supabaseConfigured: false`)
  - Renderização visual em navegador headless (`1440x900`): página inicial (`LandingPageView`) carregada corretamente; único erro de console é o esperado pela ausência de credenciais Supabase no container.

## 6. Limitações externas deste ambiente

Não há neste container repositório Git (`.git`), acesso ao GitHub (`Tokenizaa/LaudoImob`, commit `f7ce2b8` ou GitHub Actions), acesso à Vercel nem credenciais do projeto Supabase de produção. Portanto:

- Nenhuma alteração foi enviada para repositórios remotos ou pipelines de deploy.
- Nenhum dado, tabela, RLS ou bucket do Supabase real foi consultado ou alterado neste ambiente.
- O estado validado refere-se exclusivamente ao código e runtime locais deste workspace.
