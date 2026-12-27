# Domínio: Operação (`src/domains/operacao/`)

Responsável na **Fase 3** por toda a jornada operacional de Engenharia de Avaliações e Perícias Imobiliárias com páginas e URLs próprias (`/operacao/*`):

- Clientes e empresas atendidas
- Projetos e vínculo com clientes
- Imóveis e caracterização física/documental
- Trabalhos técnicos (avaliação urbana/rural, vistorias, perícias)
- Dossiê do imóvel (identificação, evidências, histórico e gestão documental)
- Pesquisa de mercado e saneamento amostral
- Vistorias, laudos, pareceres e exportações determinísticas (PDF/ZIP)
- Fluxo de campo mobile com fila offline

## Estado atual (Fase 2 concluída)
- `OperationPhaseBoundary.tsx`: fronteira explícita exibida enquanto a nova interface operacional não é construída na Fase 3.
- Motores e módulos preservados como referência fora deste diretório: `src/engine/*`, `src/server/marketResearch*`, `src/components/InspectionWorkspace.tsx`, `src/components/ValuationWorkspace.tsx`, `src/components/ReportWorkspace.tsx`, `src/components/MarketResearchPanel.tsx`, `src/components/PropertyMarketResearchSection.tsx`, `src/components/FirstAccessOnboarding.tsx` e `src/components/JobCreationOnboarding.tsx`.
