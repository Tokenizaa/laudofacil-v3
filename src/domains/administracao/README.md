# Domínio: Administração (`src/domains/administracao/`)

Responsável por governança multi-tenant, acessos e administração da plataforma:

- Equipe, membros, papéis, convites e auditoria da organização
- Configurações da empresa, modelos de laudo e preferências
- Painel Super Admin (empresas, clientes da plataforma, projetos, usuários, agentes, convites, cobrança e auditoria)

## Estado atual (Fase 2 concluída)
- Módulos ativos preservados: `src/components/TeamAndAuditView.tsx`, `src/components/SettingsView.tsx`, `src/components/SuperAdminWorkspace.tsx`, `src/components/PlatformClientsView.tsx`, `src/components/PlatformProjectsView.tsx`, `src/components/PlatformAgentOperationsView.tsx`, `src/lib/rbac.ts`, `src/lib/governance.ts` e `src/lib/platformNavigation.ts`.
