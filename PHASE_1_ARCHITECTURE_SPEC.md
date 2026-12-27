# Especificação Arquitetural — Fase 1 (LaudoImob / BaseTécnica)

Este documento consolida formalmente as decisões estruturais da **Fase 1** que orientam a reconstrução concluída na **Fase 2** (`PHASE_2_REMOVAL_INVENTORY.md`) e a implementação da **Fase 3** neste workspace.

## 1. Domínios e limites de responsabilidade

| Domínio | Diretório | Responsabilidade |
| --- | --- | --- |
| **Operação** | `src/domains/operacao/` | Clientes, projetos, imóveis, trabalhos técnicos, documentação e dossiês |
| **Conhecimento** | `src/domains/conhecimento/` | Biblioteca de modelos, referências normativas, fontes e indexação (RAG na Fase 4) |
| **Inteligência** | `src/domains/inteligencia/` | Agentes especializados, departamentos, tarefas, aprovações e orquestração |
| **Administração** | `src/domains/administracao/` | Organização, equipe, papéis RBAC, convites, configurações e auditoria |
| **Academia** | `src/domains/academia/` | Cursos, tutoriais e documentação técnica pública/interna |

Camadas transversais:
- `src/shared/`: tipos, utilitários puros, catálogos e primitivas de interface (`Breadcrumbs`, `DesignSystem`).
- `src/infrastructure/`: adaptadores Supabase, armazenamento, fila offline e servidor Express.

## 2. Modelo de dados operacional

Hierarquia de negócio sobre o esquema Supabase existente (sem criação de tabelas concorrentes):

`Empresa (organizations) → Cliente (clients) ↔ Projeto (business_projects via business_project_clients) → Imóveis (properties.project_id) e Trabalhos técnicos (jobs.project_id) → Documentação (documents / property_evidence / reports)`

- **Cardinalidades preservadas**:
  - `organizations` 1:N `clients`, `business_projects`, `properties`, `jobs`.
  - `business_projects` N:M `clients` através de `business_project_clients (project_id, client_id, organization_id, relationship)`.
  - `business_projects` 1:N `properties`, `jobs`, `documents`, `property_evidence`, `property_history_events`, `reports` via coluna opcional `project_id`.
  - Registros legados com `project_id = NULL` permanecem acessíveis e identificáveis sem inferência automática destrutiva.
- **Distinção explícita de estados**:
  - *Situação do projeto*: `planning | active | on_hold | completed | cancelled | archived`.
  - *Situação do trabalho técnico*: `planejamento | campo | analise | revisao | aprovado | emitido | retificado`.
  - *Modalidade do serviço*: `avaliacao_urbana | avaliacao_rural | vistoria_constatacao | vistoria_conformidade | vistoria_causalidade | exame_tecnico | pericia`.

## 3. Mapa de rotas permanentes (`/dominio/pagina`)

### Rotas públicas
- `/` — Landing page
- `/documentacao` — Central pública de documentação
- `/documentacao/tutoriais` e `/documentacao/tutoriais/:slug` — Cursos e tutoriais públicos
- `/documentacao/guias/:slug` — Guias técnicos
- `/entrar` e `/cadastro` — Autenticação

### Rotas autenticadas da plataforma
- `/app` — Redireciona automaticamente para `/operacao/visao-geral` (ou painel Super Admin)
- `/operacao/visao-geral` — Visão executiva da operação, projetos ativos, prazos e indicadores
- `/operacao/clientes` — Lista com busca, filtro PF/PJ e paginação via URL
- `/operacao/clientes/novo` — Cadastro de cliente
- `/operacao/clientes/:clienteId` — Detalhe do cliente, edição, projetos vinculados e abertura de novo projeto
- `/operacao/projetos/:projetoId` — Workspace unificado do projeto (`?aba=visao_geral|imoveis|trabalhos|documentos|dossie`)
- `/operacao/imoveis/:imovelId` — Ficha e dossiê do imóvel (`?aba=visao_geral|identificacao|caracterizacao|documentacao|pesquisa|dossie|historico`)
- `/operacao/trabalhos/:trabalhoId` — Execução do trabalho técnico (`?aba=resumo|vistoria|avaliacao|laudo`)
- `/conhecimento/biblioteca` — Biblioteca de modelos e referências normativas
- `/inteligencia/conversas`, `/inteligencia/agentes`, `/inteligencia/atividades`, `/inteligencia/aprovacoes`, `/inteligencia/historico`
- `/administracao/equipe` — Equipe, convites e auditoria
- `/administracao/configuracoes` — Configurações da organização e modelos
- `/academia/cursos` — Academia interna

## 4. Separação determinístico vs. IA

- **Determinístico (executado pelo sistema/motores)**: CRUD, vinculação de entidades, validações RBAC, cálculos estatísticos e avaliatórios (`src/engine/valuationEngine.ts`), pesquisa estruturada (`src/engine/marketResearchEngine.ts`), prontidão e geração de PDF/laudo (`src/engine/reportPdfEngine.ts`, `src/engine/dossierIntelligence.ts`), versionamento e trilha de auditoria.
- **Assistido por IA com supervisão humana**: interpretação de textos, organização de minutas, sugestão metodológica, triagem de evidências e orquestração multiagente (integração profunda consolidada na **Fase 4**).

## 5. Contratos e critérios de aceitação da Fase 3

- Cada rota `/dominio/pagina` responde diretamente pela History API, mantém estado de abas/filtros em query params, atualiza breadcrumbs e suporta voltar/avançar do navegador.
- Deve ser possível cadastrar cliente, abrir projeto vinculado ao cliente, cadastrar imóvel dentro do projeto, criar trabalho técnico, registrar documentos, consultar o dossiê consolidado, executar vistoria/avaliação/minuta de laudo e navegar por todo o fluxo sem depender de nenhum módulo removido na Fase 2.
- Permissões RBAC (`hasPermission`) e isolamento por `organization_id` são mantidos em todas as telas e chamadas de serviço.
