# Domínio: Conhecimento (`src/domains/conhecimento/`)

Responsável pela gestão e consumo da base técnica e documental da plataforma (integração consolidada na **Fase 4**):

- Biblioteca técnica (normas NBR 14653, manuais, legislações, modelos de referência)
- Ingestão, indexação e versionamento de documentos e chunks
- Busca semântica / RAG e citações rastreáveis
- Governança de fontes públicas vs. privadas por organização

## Estado atual (Fase 2 concluída)
- Serviços preservados para reutilização: `src/server/knowledge*`, `src/server/ragEngine.ts`, `src/components/TemplatesLibraryView.tsx` e `src/data/nativeTemplates.ts`.
