# Fase 4 — Integração da Biblioteca, Agentes e Inteligência

## 1. Resumo Executivo

A Fase 4 conectou integralmente os três pilares existentes na plataforma sem criar tabelas paralelas nem alterar o esquema do banco Supabase preservado (`feokrnmcqfgumlhqdaov`):

1. **Conhecimento (RAG técnico e jurídico/judicial)**: rotas de servidor montadas, protegidas por autenticação e RBAC, com validação de URLs públicas HTTPS e tratamento gracioso (`503`) quando o Supabase administrativo não está configurado.
2. **Cliente autenticado de biblioteca**: `src/domains/conhecimento/knowledgeClient.ts` centraliza chamadas autenticadas (`Authorization: Bearer` + `x-org-id`) e respostas tipadas.
3. **Workspace unificado de Conhecimento**: `src/domains/conhecimento/ConhecimentoLibraryPage.tsx` organizado em três abas: **Modelos de laudo**, **Base técnica (RAG)** e **Base jurídica e cruzada**.
4. **Ponte contextual com Operação e Inteligência**: `src/domains/inteligencia/ContextualAssistantCard.tsx` integrado às páginas `ProjetoWorkspacePage`, `ImovelDetailPage` e `TrabalhoDetailPage`.

## 2. Rotas RAG Montadas em `server.ts`

### Base Documental Técnica (`/api/knowledge/*`)
- `GET /api/knowledge/sources` (`READ_ROLES`)
- `POST /api/knowledge/sources` (`ADMIN_ROLES`)
- `PATCH /api/knowledge/sources/:sourceId` (`ADMIN_ROLES`)
- `GET /api/knowledge/documents` (`READ_ROLES`)
- `GET /api/knowledge/documents/:documentId` (`READ_ROLES`)
- `GET /api/knowledge/documents/:documentId/signed-url` (`READ_ROLES`)
- `POST /api/knowledge/documents/:documentId/reindex` (`ADMIN_ROLES`)
- `DELETE /api/knowledge/documents/:documentId` (`ADMIN_ROLES`)
- `POST /api/knowledge/search` (`READ_ROLES`)
- `POST /api/knowledge/crawl/run` (`ADMIN_ROLES`)
- `GET /api/knowledge/crawl/status` (`ADMIN_ROLES`)

### Base Jurídica e Cruzada (`/api/legal/*`)
- `GET /api/legal/sources` (`READ_ROLES`)
- `POST /api/legal/sources` (`ADMIN_ROLES`)
- `PATCH /api/legal/sources/:sourceId` (`ADMIN_ROLES`)
- `GET /api/legal/documents` (`READ_ROLES`)
- `GET /api/legal/documents/:documentId` (`READ_ROLES`)
- `GET /api/legal/documents/:documentId/versions` (`READ_ROLES`)
- `GET /api/legal/documents/:documentId/signed-url` (`READ_ROLES`)
- `POST /api/legal/documents/:documentId/reindex` (`ADMIN_ROLES`)
- `DELETE /api/legal/documents/:documentId` (`ADMIN_ROLES`)
- `POST /api/legal/search` (`READ_ROLES`)
- `POST /api/legal/cross-search` (`READ_ROLES`)
- `POST /api/legal/crawl/run` (`ADMIN_ROLES`)
- `GET /api/legal/crawl/status` (`ADMIN_ROLES`)

Rotas de coleção e busca possuem proteção explícita de método HTTP (`405 Method Not Allowed`).

## 3. Separação entre Determinismo e IA Assistida

| Camada | Natureza | Regra |
| --- | --- | --- |
| Cálculos de avaliação, saneamento amostral e validações NBR | Determinística | Executados por código auditável no motor de avaliação, sem delegação ao LLM. |
| Busca documental técnica e jurídica (RAG) | Recuperação indexada | Retorna trechos rastreáveis às fontes indexadas no Supabase; sem dados fictícios. |
| Agentes especializados / orquestração | IA assistida | Apoia síntese, revisão e organização com supervisão humana obrigatória. |
| Assinatura e emissão de laudo | Humana | Nenhum agente emite, aprova ou assina laudos automaticamente. |

## 4. Integração Contextual na Operação

O componente `ContextualAssistantCard` foi inserido nas telas principais de execução:
- **Projeto** (`ProjetoWorkspacePage`, aba `visao_geral`)
- **Imóvel** (`ImovelDetailPage`, aba `visao_geral`)
- **Trabalho técnico** (`TrabalhoDetailPage`, aba `resumo`)

Ele permite disparar consulta cruzada (técnica + jurídica) com base no contexto do registro aberto e navegar diretamente para a Biblioteca ou para a Central de Inteligência.

## 5. Dependências Externas para Operação Completa em Produção

Para que as consultas RAG, indexação e coleta de fontes retornem acervos reais:
- Configurar `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`.
- Garantir as tabelas de conhecimento e o bucket privado `knowledge-documents` no projeto Supabase `feokrnmcqfgumlhqdaov`.
- Configurar `NVIDIA_API_KEY` (prioritário) e/ou `GEMINI_API_KEY` (fallback) no ambiente servidor.
